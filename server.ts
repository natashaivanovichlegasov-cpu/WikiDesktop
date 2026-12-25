import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import { REPO_SOURCES, searchRepositories } from './server/repoExplorer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

function toSafeHttpUrl(raw: string): string {
  const cleaned = decodeHtmlEntities(stripCdata(raw)).trim();
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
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

async function fetchFeed(
  source: NewsSourceConfig,
  maxItemsPerFeed: number
): Promise<ParsedNewsItem[]> {
  const parsedUrl = new URL(source.feedUrl);
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('Protocolo de feed não permitido.');
  }
  const response = await fetch(source.feedUrl, {
    headers: {
      'User-Agent': 'WikiDesktop/1.0 (+https://wazzimagiygg.com)',
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9',
    },
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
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

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  // Minimal security headers without blocking AI Studio iframe embedding
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), geolocation=(), payment=(), usb=()'
    );
    next();
  });

  // Hide security rules, blueprints, config, env, and server source from public HTTP access
  const BLOCKED_PATH_RE =
    /(?:^|\/)(?:firestore\.rules|draft_firestore\.rules|firebase-blueprint\.json|firebase-applet-config\.json|security_spec\.md|package\.json|package-lock\.json|bun\.lockb?|tsconfig\.json|eslint\.config\.mjs|vite\.config\.ts|metadata\.json|server\.ts|server(?:\/|$)|\.env(?:\.[^/]*)?|\.git(?:\/|$)|\.aistudio(?:\/|$))$/i;
  const BLOCKED_PREFIX_RE =
    /^\/(?:server\/|\.git\/|\.aistudio\/)/i;
  app.use((req, res, next) => {
    let decodedPath = req.path || '/';
    try {
      decodedPath = decodeURIComponent(decodedPath);
    } catch {
      res.status(400).end();
      return;
    }
    const normalized = decodedPath.replace(/\\/g, '/').replace(/\/+/g, '/');

    // In dev mode, Vite transforms `import firebaseConfig from '../../firebase-applet-config.json'`
    // into `/firebase-applet-config.json?import` (JS module). Keep direct downloads blocked.
    const isViteFirebaseClientImport =
      !IS_PROD &&
      normalized.toLowerCase() === '/firebase-applet-config.json' &&
      Object.prototype.hasOwnProperty.call(req.query, 'import');

    if (
      !isViteFirebaseClientImport &&
      (normalized.includes('\0') ||
        BLOCKED_PREFIX_RE.test(normalized) ||
        BLOCKED_PATH_RE.test(normalized) ||
        (normalized.startsWith('/@fs/') &&
          (BLOCKED_PATH_RE.test(normalized) ||
            /\/(?:server|firestore\.rules|firebase-blueprint\.json|security_spec\.md|\.env)/i.test(
              normalized
            ))))
    ) {
      res.status(404).type('text/plain').send('Not Found');
      return;
    }
    next();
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

  const httpServer = http.createServer(app);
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
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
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
