import express, { type NextFunction, type Request, type Response as ExpressResponse } from 'express';
import helmet from 'helmet';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import { REPO_SOURCES, searchRepositories } from './server/repoExplorer';
import { attachLiveStreamServer } from './server/liveRelay';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname);
const REAL_APP_ROOT = (() => {
  try {
    return fs.realpathSync(APP_ROOT);
  } catch {
    return APP_ROOT;
  }
})();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface NewsSourceConfig {
  id: string;
  name: string;
  category: string;
  siteUrl: string;
  feedUrl: string;
}

export interface ParsedNewsItem {
  id: string;
  title: string;
  summary: string;
  link: string;
  sourceId: string;
  sourceName: string;
  category: string;
  publishedAt: string | null;
  publishedMs: number;
  imageUrl: string;
}

// Strict static allowlist of public PT-BR RSS feeds (prevents SSRF)
const NEWS_SOURCES: NewsSourceConfig[] = [
  {
    id: 'google-principais',
    name: 'Google Notícias (Principais)',
    category: 'Geral',
    siteUrl: 'https://news.google.com',
    feedUrl: 'https://news.google.com/rss?hl=pt-BR&gl=BR&ceid=BR:pt-419',
  },
  {
    id: 'google-mundo',
    name: 'Google Notícias (Mundo)',
    category: 'Mundo',
    siteUrl: 'https://news.google.com',
    feedUrl:
      'https://news.google.com/rss/headlines/section/topic/WORLD?hl=pt-BR&gl=BR&ceid=BR:pt-419',
  },
  {
    id: 'google-economia',
    name: 'Google Notícias (Economia)',
    category: 'Economia',
    siteUrl: 'https://news.google.com',
    feedUrl:
      'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=pt-BR&gl=BR&ceid=BR:pt-419',
  },
  {
    id: 'google-tecnologia',
    name: 'Google Notícias (Tecnologia)',
    category: 'Tecnologia',
    siteUrl: 'https://news.google.com',
    feedUrl:
      'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=pt-BR&gl=BR&ceid=BR:pt-419',
  },
  {
    id: 'google-ciencia',
    name: 'Google Notícias (Ciência)',
    category: 'Ciência',
    siteUrl: 'https://news.google.com',
    feedUrl:
      'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=pt-BR&gl=BR&ceid=BR:pt-419',
  },
  {
    id: 'g1',
    name: 'G1',
    category: 'Brasil',
    siteUrl: 'https://g1.globo.com',
    feedUrl: 'https://g1.globo.com/rss/g1/',
  },
  {
    id: 'agencia-brasil',
    name: 'Agência Brasil',
    category: 'Brasil',
    siteUrl: 'https://agenciabrasil.ebc.com.br',
    feedUrl: 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml',
  },
  {
    id: 'bbc-brasil',
    name: 'BBC Brasil',
    category: 'Mundo',
    siteUrl: 'https://www.bbc.com/portuguese',
    feedUrl: 'https://feeds.bbci.co.uk/portuguese/rss.xml',
  },
  {
    id: 'cnn-brasil',
    name: 'CNN Brasil',
    category: 'Geral',
    siteUrl: 'https://www.cnnbrasil.com.br',
    feedUrl: 'https://www.cnnbrasil.com.br/feed/',
  },
  {
    id: 'tecnoblog',
    name: 'Tecnoblog',
    category: 'Tecnologia',
    siteUrl: 'https://tecnoblog.net',
    feedUrl: 'https://tecnoblog.net/feed/',
  },
];

const SOURCE_MAP = new Map(NEWS_SOURCES.map((s) => [s.id, s]));

interface CacheEntry {
  createdAt: number;
  payload: {
    fetchedAt: string;
    total: number;
    activeSources: number;
    failedSources: string[];
    items: ParsedNewsItem[];
  };
}

const CACHE_TTL_MS = 3 * 60 * 1000;
const newsCache = new Map<string, CacheEntry>();

function hashId(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 8);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    .replace(/&lsquo;|&rsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

function stripCdata(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('<![CDATA[') && trimmed.endsWith(']]>')) {
    return trimmed.slice(9, -3);
  }
  return trimmed;
}

function toSafeText(raw: string, maxLen: number): string {
  const unwrapped = decodeHtmlEntities(stripCdata(raw));
  const noTags = unwrapped.replace(/<[^>]+>/g, ' ');
  const cleaned = decodeHtmlEntities(noTags)
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trim()}…` : cleaned;
}

function isBlockedHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  const ipv4Match = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (h.includes(':')) {
    if (
      h === '::1' ||
      h === '::' ||
      h === '0:0:0:0:0:0:0:1' ||
      h.startsWith('fe80:') ||
      h.startsWith('fc') ||
      h.startsWith('fd') ||
      h.startsWith('::ffff:127.') ||
      h.startsWith('::ffff:10.') ||
      h.startsWith('::ffff:169.254.') ||
      h.startsWith('::ffff:192.168.') ||
      /^::ffff:172\.(?:1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return true;
    }
  }
  return false;
}

function toSafeHttpUrl(raw: string): string {
  const cleaned = decodeHtmlEntities(stripCdata(raw)).trim();
  if (!cleaned || cleaned.length > 2048) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    if (parsed.username || parsed.password) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function extractTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(re);
  return match ? match[1] : '';
}

function extractAttrUrl(block: string, tagName: string, attrName: string): string {
  const re = new RegExp(
    `<${tagName}[^>]*\\b${attrName}=["']([^"']+)["'][^>]*>`,
    'i'
  );
  const match = block.match(re);
  return match ? toSafeHttpUrl(match[1]) : '';
}

function extractFirstImgSrc(rawHtml: string): string {
  const decoded = decodeHtmlEntities(stripCdata(rawHtml));
  const match = decoded.match(/<img[^>]+src=["']([^"']+)["']/i);
  return match ? toSafeHttpUrl(match[1]) : '';
}

function parseRssOrAtom(
  xml: string,
  source: NewsSourceConfig,
  maxItemsPerFeed: number
): ParsedNewsItem[] {
  const items: ParsedNewsItem[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const entryMatches =
    itemMatches.length === 0 ? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [] : [];
  const blocks = itemMatches.length > 0 ? itemMatches : entryMatches;

  for (const block of blocks.slice(0, maxItemsPerFeed)) {
    const rawTitle = extractTag(block, 'title');
    let title = toSafeText(rawTitle, 180);
    if (!title) continue;

    // Google News appends " - Veículo" at the end; capture real publisher when present
    let sourceName = source.name;
    const publisherRaw = extractTag(block, 'source');
    if (publisherRaw) {
      const pub = toSafeText(publisherRaw, 60);
      if (pub) {
        sourceName = pub;
        if (title.endsWith(` - ${pub}`)) {
          title = title.slice(0, -(` - ${pub}`.length)).trim();
        }
      }
    }

    let link = toSafeHttpUrl(extractTag(block, 'link'));
    if (!link) {
      link = extractAttrUrl(block, 'link', 'href');
    }
    if (!link) continue;

    const rawDesc =
      extractTag(block, 'description') ||
      extractTag(block, 'content:encoded') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content');
    let summary = toSafeText(rawDesc, 420);
    if (!summary || summary.toLowerCase() === title.toLowerCase()) {
      summary = `Notícia publicada por ${sourceName} na editoria ${source.category}.`;
    }

    const rawDate =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'published') ||
      extractTag(block, 'updated') ||
      extractTag(block, 'dc:date');
    const parsedTime = rawDate ? Date.parse(stripCdata(rawDate).trim()) : NaN;
    const hasValidDate = Number.isFinite(parsedTime) && parsedTime > 0;
    const publishedMs = hasValidDate ? parsedTime : 0;
    const publishedAt = hasValidDate ? new Date(parsedTime).toISOString() : null;

    const imageUrl =
      extractAttrUrl(block, 'media:content', 'url') ||
      extractAttrUrl(block, 'media:thumbnail', 'url') ||
      extractAttrUrl(block, 'enclosure', 'url') ||
      extractFirstImgSrc(rawDesc);

    const canonicalKey = `${link.split('?')[0].toLowerCase()}|${title.toLowerCase()}`;
    items.push({
      id: `news-${hashId(canonicalKey)}`,
      title,
      summary,
      link,
      sourceId: source.id,
      sourceName,
      category: source.category,
      publishedAt,
      publishedMs,
      imageUrl,
    });
  }

  return items;
}

const MAX_FEED_BYTES = 2 * 1024 * 1024;

async function readTextWithLimit(response: Response, maxBytes: number): Promise<string> {
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error('Feed excedeu o limite de tamanho permitido.');
  }
  if (!response.body) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('Feed excedeu o limite de tamanho permitido.');
    }
    return text;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error('Feed excedeu o limite de tamanho permitido.');
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

const MAX_FEED_REDIRECTS = 3;

async function fetchFeed(
  source: NewsSourceConfig,
  maxItemsPerFeed: number
): Promise<ParsedNewsItem[]> {
  let currentUrl = source.feedUrl;
  let response: Response | null = null;
  for (let hop = 0; hop <= MAX_FEED_REDIRECTS; hop += 1) {
    const parsedUrl = new URL(currentUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error('Protocolo de feed não permitido.');
    }
    if (parsedUrl.username || parsedUrl.password || isBlockedHost(parsedUrl.hostname)) {
      throw new Error('Destino de feed não permitido.');
    }
    const res = await fetch(parsedUrl.toString(), {
      headers: {
        'User-Agent': 'WikiDesktop/1.0 (+https://wazzimagiygg.com)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(7000),
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === MAX_FEED_REDIRECTS) {
        throw new Error('Redirecionamento de feed inválido.');
      }
      currentUrl = new URL(location, parsedUrl).toString();
      continue;
    }
    response = res;
    break;
  }
  if (!response || !response.ok) {
    throw new Error(`HTTP ${response?.status ?? 0}`);
  }
  const xml = await readTextWithLimit(response, MAX_FEED_BYTES);
  return parseRssOrAtom(xml, source, maxItemsPerFeed);
}

function normalizeDedupTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 72);
}

function decodePathSafely(rawPath: string): string | null {
  let current = rawPath;
  for (let pass = 0; pass < 3; pass += 1) {
    try {
      const next = decodeURIComponent(current);
      if (next === current) return current;
      current = next;
    } catch {
      return null;
    }
  }
  // Reject suspiciously deeply encoded paths
  try {
    return decodeURIComponent(current) === current ? current : null;
  } catch {
    return null;
  }
}

function isInsideRoot(candidatePath: string, rootDir: string): boolean {
  const resolved = path.resolve(candidatePath);
  const normalizedRoot = path.resolve(rootDir);
  return resolved === normalizedRoot || resolved.startsWith(normalizedRoot + path.sep);
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const API_RATE_WINDOW_MS = 60 * 1000;
const API_RATE_LIMIT = 90;
const API_FRESH_LIMIT = 12;
const apiRateMap = new Map<string, RateBucket>();
const apiFreshRateMap = new Map<string, RateBucket>();

function checkRateLimit(store: Map<string, RateBucket>, key: string, maxRequests: number): boolean {
  const now = Date.now();
  if (store.size > 500) {
    for (const [k, v] of store.entries()) {
      if (v.resetAt <= now) store.delete(k);
    }
    if (store.size > 500) {
      const oldest = store.keys().next().value;
      if (oldest) store.delete(oldest);
    }
  }
  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + API_RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // HTTP security headers via Helmet (iframe-safe for preview & popup-safe for Google Sign-In)
  app.use(
    helmet({
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      dnsPrefetchControl: { allow: false },
      hsts: IS_PROD ? { maxAge: 15552000, includeSubDomains: true } : false,
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "'wasm-unsafe-eval'", 'https:'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          fontSrc: ["'self'", 'data:', 'https:'],
          mediaSrc: ["'self'", 'data:', 'blob:', 'https:'],
          connectSrc: ["'self'", 'https:', 'wss:', 'ws:', 'blob:', 'data:'],
          workerSrc: ["'self'", 'blob:'],
          childSrc: ["'self'", 'blob:', 'https:'],
          frameSrc: ["'self'", 'https:'],
          frameAncestors: ['*'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          upgradeInsecureRequests: IS_PROD ? [] : null,
        },
      },
    })
  );

  // Additional header not managed by Helmet
  app.use((_req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=()'
    );
    next();
  });

  // Hide security rules, blueprints, config, env, keys, tests, and server source from public HTTP access
  const SENSITIVE_SEGMENT_RE =
    /(?:^|\/)(?:\.env(?:\.[^/]*)?|\.git|\.aistudio|\.npmrc|\.htpasswd|server|tests|e2e|firestore\.rules|draft_firestore\.rules|firebase-blueprint\.json|firebase-applet-config\.json|security_spec\.md|package\.json|package-lock\.json|bun\.lockb?|tsconfig\.json|eslint\.config\.[^/]+|vite\.config\.[^/]+|vitest\.config\.[^/]+|playwright\.config\.[^/]+|lighthouserc\.json|metadata\.json|server\.ts)(?:\/|$)/i;
  const SENSITIVE_EXT_RE = /\.(?:rules|pem|key|p12|pfx|crt|cer|bak|swp|log|sql|sqlite3?)$/i;

  app.use((req, res, next) => {
    const rawUrl = req.originalUrl || req.url || '/';
    const rawPathPart = rawUrl.split('?')[0].split('#')[0];
    const decodedRawPath = decodePathSafely(rawPathPart);
    const decodedExpressPath = decodePathSafely(req.path || '/');
    if (decodedRawPath === null || decodedExpressPath === null) {
      res.status(400).type('text/plain').send('Bad Request');
      return;
    }

    const slashRaw = decodedRawPath.replace(/\\/g, '/');
    const slashPath = decodedExpressPath.replace(/\\/g, '/');
    if (
      slashRaw.includes('\0') ||
      slashPath.includes('\0') ||
      hasControlChars(slashRaw) ||
      hasControlChars(slashPath)
    ) {
      res.status(400).type('text/plain').send('Bad Request');
      return;
    }

    // Block raw traversal segments before normalization
    const rawSegments = slashRaw.split('/');
    if (rawSegments.includes('..')) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }

    const normalized = path.posix.normalize(slashPath).replace(/\/+/g, '/');
    const lowerNorm = normalized.toLowerCase();

    // In dev mode, Vite transforms `import firebaseConfig from '../../firebase-applet-config.json'`
    // into `GET /firebase-applet-config.json?import` (JS module). Keep direct downloads & ?raw blocked.
    const isViteFirebaseClientImport =
      !IS_PROD &&
      (req.method === 'GET' || req.method === 'HEAD') &&
      lowerNorm === '/firebase-applet-config.json' &&
      Object.prototype.hasOwnProperty.call(req.query, 'import') &&
      !Object.prototype.hasOwnProperty.call(req.query, 'raw') &&
      !Object.prototype.hasOwnProperty.call(req.query, 'inline') &&
      !Object.prototype.hasOwnProperty.call(req.query, 'url');

    // Enforce directory confinement and sensitive-file checks on Vite /@fs/ requests
    if (lowerNorm.startsWith('/@fs/')) {
      const fsTarget = normalized.slice('/@fs'.length);
      const resolvedFs = path.resolve(fsTarget);
      if (
        !isInsideRoot(resolvedFs, APP_ROOT) ||
        SENSITIVE_SEGMENT_RE.test(resolvedFs.replace(/\\/g, '/')) ||
        SENSITIVE_EXT_RE.test(resolvedFs)
      ) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }
      try {
        const realFs = fs.realpathSync(resolvedFs);
        if (
          !isInsideRoot(realFs, REAL_APP_ROOT) ||
          SENSITIVE_SEGMENT_RE.test(realFs.replace(/\\/g, '/')) ||
          SENSITIVE_EXT_RE.test(realFs)
        ) {
          res.status(404).type('text/plain').send('Not Found');
          return;
        }
      } catch {
        // Non-existent path under APP_ROOT; still safe to fall through to Vite 404
      }
      next();
      return;
    }

    if (
      !isViteFirebaseClientImport &&
      (SENSITIVE_SEGMENT_RE.test(normalized) || SENSITIVE_EXT_RE.test(normalized))
    ) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    next();
  });

  // Strict method guard, no-store headers, and per-IP rate limiting for /api/* routes
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      res.setHeader('Allow', 'GET, HEAD, OPTIONS');
      res.status(405).json({ error: 'Método não permitido neste endpoint.' });
      return;
    }
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(apiRateMap, clientIp, API_RATE_LIMIT)) {
      res.status(429).json({ error: 'Muitas solicitações. Tente novamente em instantes.' });
      return;
    }
    const wantsFresh = req.query.fresh === '1' || req.query.fresh === 'true';
    if (wantsFresh && !checkRateLimit(apiFreshRateMap, clientIp, API_FRESH_LIMIT)) {
      res.status(429).json({ error: 'Limite de atualização imediata atingido. Aguarde um minuto.' });
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/news/sources', (_req, res) => {
    res.json({
      sources: NEWS_SOURCES.map(({ id, name, category, siteUrl }) => ({
        id,
        name,
        category,
        siteUrl,
      })),
    });
  });

  app.get('/api/news', async (req, res) => {
    const rawSource = typeof req.query.source === 'string' ? req.query.source.trim() : 'all';
    const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
    const cleanQuery = rawQuery.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 80);
    const limitParam = Number(req.query.limit);
    const maxTotal =
      Number.isFinite(limitParam) && limitParam >= 1
        ? Math.min(120, Math.floor(limitParam))
        : 60;
    const forceFresh = req.query.fresh === '1' || req.query.fresh === 'true';

    let targetSources: NewsSourceConfig[] = [];
    if (cleanQuery) {
      targetSources = [
        {
          id: 'google-busca',
          name: `Google Notícias (“${cleanQuery}”)`,
          category: 'Busca',
          siteUrl: 'https://news.google.com',
          feedUrl: `https://news.google.com/rss/search?q=${encodeURIComponent(
            cleanQuery
          )}&hl=pt-BR&gl=BR&ceid=BR:pt-419`,
        },
      ];
    } else if (rawSource === 'all') {
      targetSources = NEWS_SOURCES;
    } else {
      const selected = SOURCE_MAP.get(rawSource);
      if (!selected) {
        res.status(400).json({ error: 'Fonte de notícias inválida.' });
        return;
      }
      targetSources = [selected];
    }

    const cacheKey = `${cleanQuery ? `q:${cleanQuery.toLowerCase()}` : `s:${rawSource}`}|${maxTotal}`;
    const existing = newsCache.get(cacheKey);
    if (!forceFresh && existing && Date.now() - existing.createdAt < CACHE_TTL_MS) {
      res.json({ ...existing.payload, cached: true });
      return;
    }

    const perFeedLimit = targetSources.length === 1 ? Math.min(50, maxTotal) : 18;
    const results = await Promise.allSettled(
      targetSources.map((src) => fetchFeed(src, perFeedLimit))
    );

    const collected: ParsedNewsItem[] = [];
    const failedSources: string[] = [];
    let activeSources = 0;

    results.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        activeSources += 1;
        collected.push(...result.value);
      } else {
        failedSources.push(targetSources[idx].name);
      }
    });

    // Deduplicate across feeds by canonical link and normalized title
    const seenLinks = new Set<string>();
    const seenTitles = new Set<string>();
    const unique: ParsedNewsItem[] = [];

    // Sort newest first before dedup so the most recent version wins
    collected.sort((a, b) => b.publishedMs - a.publishedMs);
    for (const item of collected) {
      const linkKey = item.link.split('#')[0].toLowerCase();
      const titleKey = normalizeDedupTitle(item.title);
      if (seenLinks.has(linkKey) || (titleKey.length >= 16 && seenTitles.has(titleKey))) {
        continue;
      }
      seenLinks.add(linkKey);
      if (titleKey.length >= 16) seenTitles.add(titleKey);
      unique.push(item);
      if (unique.length >= maxTotal) break;
    }

    const payload = {
      fetchedAt: new Date().toISOString(),
      total: unique.length,
      activeSources,
      failedSources,
      items: unique,
    };

    if (activeSources > 0) {
      newsCache.set(cacheKey, { createdAt: Date.now(), payload });
      // Bound cache size
      if (newsCache.size > 40) {
        const oldestKey = newsCache.keys().next().value;
        if (oldestKey) newsCache.delete(oldestKey);
      }
    }

    res.json({ ...payload, cached: false });
  });

  app.get('/api/repos/sources', (_req, res) => {
    res.json({ sources: REPO_SOURCES });
  });

  app.get('/api/repos/search', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
    const reposParam = typeof req.query.repo === 'string' ? req.query.repo : 'all';
    const rawGroup = typeof req.query.group === 'string' ? req.query.group.trim().toLowerCase() : 'core';
    const rawField = typeof req.query.field === 'string' ? req.query.field.trim().toLowerCase() : 'all';
    const rawLang = typeof req.query.lang === 'string' ? req.query.lang.trim().toLowerCase() : 'all';
    const rawDocType = typeof req.query.docType === 'string' ? req.query.docType.trim().toLowerCase() : 'all';
    const rawSort = typeof req.query.sort === 'string' ? req.query.sort.trim().toLowerCase() : 'relevance';
    const yearFromRaw = Number(req.query.yearFrom);
    const yearToRaw = Number(req.query.yearTo);
    const limitRaw = Number(req.query.limit);
    const oaOnly = req.query.oaOnly === '1' || req.query.oaOnly === 'true';
    const pdfOnly = req.query.pdfOnly === '1' || req.query.pdfOnly === 'true';
    const fresh = req.query.fresh === '1' || req.query.fresh === 'true';

    const allowedFields = ['all', 'title', 'author', 'abstract'] as const;
    const allowedLangs = ['all', 'pt', 'en', 'es'] as const;
    const allowedDocTypes = ['all', 'artigo', 'preprint', 'tese', 'dataset', 'livro', 'relatorio'] as const;
    const allowedSorts = ['relevance', 'year_desc', 'year_asc', 'title', 'citations'] as const;

    const field = (allowedFields.includes(rawField as (typeof allowedFields)[number])
      ? rawField
      : 'all') as (typeof allowedFields)[number];
    const lang = (allowedLangs.includes(rawLang as (typeof allowedLangs)[number])
      ? rawLang
      : 'all') as (typeof allowedLangs)[number];
    const docType = (allowedDocTypes.includes(rawDocType as (typeof allowedDocTypes)[number])
      ? rawDocType
      : 'all') as (typeof allowedDocTypes)[number];
    const sort = (allowedSorts.includes(rawSort as (typeof allowedSorts)[number])
      ? rawSort
      : 'relevance') as (typeof allowedSorts)[number];

    const yearFrom =
      Number.isFinite(yearFromRaw) && yearFromRaw >= 1500 && yearFromRaw <= 2100
        ? Math.floor(yearFromRaw)
        : null;
    const yearTo =
      Number.isFinite(yearToRaw) && yearToRaw >= 1500 && yearToRaw <= 2100
        ? Math.floor(yearToRaw)
        : null;
    const limit =
      Number.isFinite(limitRaw) && limitRaw >= 1 ? Math.min(100, Math.floor(limitRaw)) : 60;

    try {
      const payload = await searchRepositories({
        query: rawQuery,
        reposParam,
        group: rawGroup,
        field,
        lang,
        docType,
        sort,
        yearFrom,
        yearTo,
        oaOnly,
        pdfOnly,
        limit,
        fresh,
      });
      res.json(payload);
    } catch (err) {
      if (err instanceof Error && err.message === 'INVALID_REPO') {
        res.status(400).json({ error: 'Repositório científico inválido.' });
        return;
      }
      if (err instanceof Error && err.message === 'INVALID_GROUP') {
        res.status(400).json({ error: 'Grupo regional de repositórios inválido.' });
        return;
      }
      res.status(502).json({ error: 'Não foi possível consultar os repositórios científicos.' });
    }
  });

  // Repository MP3 music library (auto-discovered when the video editor opens)
  const MUSIC_DIR = path.resolve(APP_ROOT, 'public', 'music');
  const REAL_MUSIC_DIR = (() => {
    try {
      return fs.realpathSync(MUSIC_DIR);
    } catch {
      return MUSIC_DIR;
    }
  })();

  interface RepoMusicTrack {
    id: string;
    name: string;
    fileName: string;
    folder: string;
    url: string;
    sizeBytes: number;
    modifiedAt: string;
  }

  function formatMusicDisplayName(fileName: string): string {
    const base = fileName.replace(/\.mp3$/i, '');
    return base
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  function scanMusicDir(dir: string, relParts: string[], depth: number, acc: RepoMusicTrack[]): void {
    if (depth > 3 || acc.length >= 200) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    for (const entry of entries) {
      if (acc.length >= 200) break;
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.resolve(dir, entry.name);
      if (!isInsideRoot(fullPath, MUSIC_DIR)) continue;

      let realPath: string;
      try {
        realPath = fs.realpathSync(fullPath);
      } catch {
        continue;
      }
      if (!isInsideRoot(realPath, REAL_MUSIC_DIR)) continue;

      let stat: fs.Stats;
      try {
        stat = fs.statSync(realPath);
      } catch {
        continue;
      }

      if (stat.isDirectory()) {
        scanMusicDir(realPath, [...relParts, entry.name], depth + 1, acc);
      } else if (stat.isFile() && /\.mp3$/i.test(entry.name)) {
        const parts = [...relParts, entry.name];
        const relPath = parts.join('/');
        const folderLabel = relParts.length > 0 ? relParts.join(' / ') : 'geral';
        const url = `/music/${parts.map((seg) => encodeURIComponent(seg)).join('/')}`;
        acc.push({
          id: `mp3-${hashId(relPath.toLowerCase())}`,
          name: formatMusicDisplayName(entry.name),
          fileName: entry.name,
          folder: folderLabel,
          url,
          sizeBytes: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      }
    }
  }

  app.get('/api/music', (_req, res) => {
    const tracks: RepoMusicTrack[] = [];
    if (fs.existsSync(MUSIC_DIR)) {
      scanMusicDir(MUSIC_DIR, [], 0, tracks);
    }
    res.json({
      folder: 'public/music',
      total: tracks.length,
      tracks,
    });
  });

  // Serve only .mp3 files from public/music with strict confinement and HTTP Range support
  app.use('/music', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).type('text/plain').send('Method Not Allowed');
      return;
    }
    const decoded = decodePathSafely(req.path || '/');
    if (!decoded || decoded.includes('\0') || !/\.mp3$/i.test(decoded)) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    const rel = decoded.replace(/^\/+/, '').replace(/\\/g, '/');
    if (rel.split('/').some((seg) => !seg || seg === '.' || seg === '..' || seg.startsWith('.'))) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    const candidate = path.resolve(MUSIC_DIR, rel);
    if (!isInsideRoot(candidate, MUSIC_DIR)) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    let realTarget: string;
    try {
      realTarget = fs.realpathSync(candidate);
    } catch {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    if (!isInsideRoot(realTarget, REAL_MUSIC_DIR)) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    next();
  }, express.static(MUSIC_DIR, { dotfiles: 'deny', index: false, fallthrough: true }));

  // Portuguese dictionary live lookup proxy (Dicionário Aberto public API)
  interface DictApiSense {
    meaning: string;
    register?: string;
  }

  interface DictApiEntry {
    word: string;
    partOfSpeech: string;
    etymology: string;
    definitions: DictApiSense[];
    source: 'dicionario-aberto';
  }

  const dictCache = new Map<string, { createdAt: number; payload: { word: string; found: boolean; entries: DictApiEntry[] } }>();
  const DICT_CACHE_TTL_MS = 15 * 60 * 1000;

  function parseDicionarioAbertoXml(xml: string, fallbackWord: string): DictApiEntry[] {
    const entries: DictApiEntry[] = [];
    const entryMatches = xml.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) ?? (xml.includes('<sense') ? [xml] : []);

    for (const block of entryMatches.slice(0, 6)) {
      const formMatch = block.match(/<orth[^>]*>([\s\S]*?)<\/orth>/i);
      const word = toSafeText(formMatch?.[1] ?? fallbackWord, 80) || fallbackWord;
      const gramMatch = block.match(/<gramGrp[^>]*>([\s\S]*?)<\/gramGrp>/i);
      const partOfSpeech = toSafeText(gramMatch?.[1] ?? '', 80) || 'verbete';
      const etymMatch = block.match(/<etym[^>]*>([\s\S]*?)<\/etym>/i);
      const etymology = toSafeText(etymMatch?.[1] ?? '', 400);

      const senseMatches = block.match(/<sense\b[^>]*>[\s\S]*?<\/sense>/gi) ?? [];
      const definitions: DictApiSense[] = [];

      for (const senseBlock of senseMatches.slice(0, 12)) {
        const usgMatch = senseBlock.match(/<usg[^>]*>([\s\S]*?)<\/usg>/i);
        const register = usgMatch ? toSafeText(usgMatch[1], 60) : '';
        const defMatch = senseBlock.match(/<def[^>]*>([\s\S]*?)<\/def>/i);
        if (!defMatch) continue;
        const rawLines = defMatch[1]
          .split(/\n+/)
          .map((l) => toSafeText(l, 500))
          .filter(Boolean);
        const meaning = rawLines
          .join(' ')
          .replace(/_([^_]+)_/g, '$1')
          .replace(/\s*;\s*$/, '')
          .trim();
        if (meaning) {
          definitions.push(register ? { meaning, register } : { meaning });
        }
      }

      if (definitions.length > 0) {
        entries.push({
          word,
          partOfSpeech,
          etymology,
          definitions,
          source: 'dicionario-aberto',
        });
      }
    }

    return entries;
  }

  app.get('/api/dictionary', async (req, res) => {
    const rawWord = typeof req.query.word === 'string' ? req.query.word.trim().toLowerCase() : '';
    const cleanedWord = rawWord
      .replace(/[^\p{L}-]/gu, '')
      .slice(0, 60);

    if (!cleanedWord || cleanedWord.length < 1) {
      res.status(400).json({ error: 'Informe uma palavra válida em português.' });
      return;
    }

    const cached = dictCache.get(cleanedWord);
    if (cached && Date.now() - cached.createdAt < DICT_CACHE_TTL_MS) {
      res.json({ ...cached.payload, cached: true });
      return;
    }

    try {
      const apiUrl = `https://api.dicionario-aberto.net/word/${encodeURIComponent(cleanedWord)}`;
      const upstream = await fetch(apiUrl, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WikiDesktop-Dictionary/1.0',
        },
        signal: AbortSignal.timeout(6000),
      });

      if (!upstream.ok) {
        res.status(502).json({ error: 'Não foi possível consultar o dicionário online no momento.' });
        return;
      }

      const data = (await upstream.json()) as Array<{ word?: string; xml?: string }>;
      const entries: DictApiEntry[] = [];
      if (Array.isArray(data)) {
        for (const item of data.slice(0, 4)) {
          if (typeof item?.xml === 'string') {
            entries.push(...parseDicionarioAbertoXml(item.xml, item.word || cleanedWord));
          }
        }
      }

      const payload = {
        word: cleanedWord,
        found: entries.length > 0,
        entries: entries.slice(0, 6),
      };

      dictCache.set(cleanedWord, { createdAt: Date.now(), payload });
      if (dictCache.size > 200) {
        const oldestKey = dictCache.keys().next().value;
        if (oldestKey) dictCache.delete(oldestKey);
      }

      res.json({ ...payload, cached: false });
    } catch {
      res.status(502).json({ error: 'Serviço de dicionário online indisponível no momento.' });
    }
  });

  const httpServer = http.createServer(app);
  const cleanupLiveRelay = attachLiveStreamServer(app, httpServer);

  // Explicit JSON 404 for unknown /api/* routes (never fall through to SPA HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint não encontrado.' });
  });

  let vite: ViteDevServer | null = null;

  if (!IS_PROD) {
    vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(APP_ROOT, 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir, { dotfiles: 'deny', index: 'index.html' }));
    app.get('*', (_req, res) => {
      if (!isInsideRoot(indexHtml, distDir)) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  // Centralized error handler: never expose stack traces or internal paths
  app.use((err: Error & { status?: number; type?: string }, req: Request, res: ExpressResponse, _next: NextFunction) => {
    if (res.headersSent) return;
    if (err.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Corpo JSON inválido.' });
      return;
    }
    if (req.path.startsWith('/api')) {
      res.status(err.status && err.status >= 400 && err.status < 600 ? err.status : 500).json({
        error: 'Erro interno ao processar a solicitação.',
      });
      return;
    }
    res.status(500).type('text/plain').send('Internal Server Error');
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      cleanupLiveRelay();
    } catch {
      // Ignore live relay close errors during shutdown
    }
    try {
      await vite?.close();
    } catch {
      // Ignore close errors during shutdown
    }
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.once('SIGTERM', () => {
    void shutdown();
  });
  process.once('SIGINT', () => {
    void shutdown();
  });

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use.`);
    } else {
      console.error('Server error:', err);
    }
    process.exit(1);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Wiki Desktop server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
