import type { User } from 'firebase/auth';
import { BLUEPRINT_LIMITS, slugify, truncate } from '../lib/validation';
import type { WikiNamespace, WikiPage, WikiPageStatus } from '../types/wiki';
import { createWikiPage, type CreatePagePayload } from './wikiService';

export interface NewsSourceInfo {
  id: string;
  name: string;
  category: string;
  siteUrl: string;
}

export interface NewsArticleItem {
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

export interface NewsFeedResponse {
  fetchedAt: string;
  cached: boolean;
  total: number;
  activeSources: number;
  failedSources: string[];
  items: NewsArticleItem[];
}

export async function fetchNewsSources(signal?: AbortSignal): Promise<NewsSourceInfo[]> {
  const res = await fetch('/api/news/sources', { signal });
  if (!res.ok) {
    throw new Error('Não foi possível listar as fontes de notícias.');
  }
  const data = (await res.json()) as { sources?: NewsSourceInfo[] };
  return Array.isArray(data.sources) ? data.sources : [];
}

export async function fetchLatestNews(params: {
  source?: string;
  query?: string;
  limit?: number;
  fresh?: boolean;
  signal?: AbortSignal;
}): Promise<NewsFeedResponse> {
  const sp = new URLSearchParams();
  sp.set('source', params.source || 'all');
  if (params.query?.trim()) {
    sp.set('q', params.query.trim().slice(0, 80));
  }
  sp.set('limit', String(params.limit ?? 80));
  if (params.fresh) {
    sp.set('fresh', '1');
  }
  const res = await fetch(`/api/news?${sp.toString()}`, {
    signal: params.signal,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Não foi possível carregar as notícias recentes no momento.');
  }
  return (await res.json()) as NewsFeedResponse;
}

export function isSafeExternalNewsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getNewsCode(item: NewsArticleItem): string {
  const clean = item.id.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();
  return truncate(`NOT-${clean.replace(/^NEWS-/, '')}`, BLUEPRINT_LIMITS.infoboxCodeMax);
}

export function getNewsSlug(item: NewsArticleItem, namespace: WikiNamespace): string {
  const code = item.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 12);
  const titleSlug = slugify(item.title).slice(0, 72);
  return slugify(`${namespace}:noticia-${code}-${titleSlug}`);
}

export function findExistingNewsPage(
  item: NewsArticleItem,
  existingPages: WikiPage[]
): WikiPage | undefined {
  const code = getNewsCode(item);
  const safeTitle = item.title.trim().toLowerCase();
  return existingPages.find(
    (p) =>
      (p.infoboxCode && p.infoboxCode === code) ||
      (p.title.trim().toLowerCase() === safeTitle &&
        p.categories.some((c) => c.toLowerCase() === 'notícias' || c.toLowerCase() === 'noticias'))
  );
}

export function formatNewsRelativeTime(publishedAt: string | null): string {
  if (!publishedAt) return 'Data recente';
  const ts = Date.parse(publishedAt);
  if (!Number.isFinite(ts)) return 'Data recente';
  const diffMs = Date.now() - ts;
  if (diffMs < 60_000) return 'agora mesmo';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ontem';
  if (days < 7) return `há ${days} dias`;
  return new Date(ts).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function buildNewsPagePayload(
  item: NewsArticleItem,
  namespace: WikiNamespace,
  status: WikiPageStatus
): CreatePagePayload {
  const safeDate = item.publishedAt
    ? new Date(item.publishedAt).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleDateString('pt-BR');

  const safeYear = item.publishedAt
    ? String(new Date(item.publishedAt).getFullYear())
    : String(new Date().getFullYear());

  const safeLink = isSafeExternalNewsUrl(item.link) ? item.link : '';
  const code = getNewsCode(item);
  const slugInput = getNewsSlug(item, namespace);

  const sourceTag = slugify(item.sourceName).slice(0, 28) || 'imprensa';
  const categoryTag = slugify(item.category).slice(0, 28) || 'geral';

  const contentLines = [
    '[[info]]',
    `**Notícia importada em tempo real** — Fonte: **${item.sourceName}** | Publicação: **${safeDate}**`,
    '[[/info]]',
    '',
    '== Resumo ==',
    '',
    item.summary,
    '',
    '== Dados da Publicação ==',
    '',
    '|| Campo || Informação ||',
    `|| Título || ${item.title.replace(/\|/g, '—')} ||`,
    `|| Veículo / Fonte || ${item.sourceName.replace(/\|/g, '—')} ||`,
    `|| Editoria || ${item.category.replace(/\|/g, '—')} ||`,
    `|| Data / Hora || ${safeDate} ||`,
    `|| Código de registro || ${code} ||`,
    '',
    '== Fonte Original ==',
    '',
    safeLink
      ? `Leia a matéria completa no veículo original: [Abrir notícia em ${item.sourceName}](${safeLink})`
      : `Publicação originada de ${item.sourceName}.`,
    '',
    '[[tip]]',
    'Esta página pode ser complementada com contexto histórico, links internos (`[[inicio|Wiki Desktop]]`) e revisão editorial.',
    '[[/tip]]',
  ];

  return {
    slugInput,
    namespace,
    title: truncate(item.title, BLUEPRINT_LIMITS.titleMax),
    subtitle: truncate(`${item.sourceName} · ${item.category} · ${safeDate}`, BLUEPRINT_LIMITS.subtitleMax),
    summary: truncate(`Importada de ${item.sourceName}: ${item.summary}`, BLUEPRINT_LIMITS.summaryMax),
    content: contentLines.join('\n'),
    infoboxTitle: truncate(item.title, BLUEPRINT_LIMITS.infoboxTitleMax),
    infoboxType: 'Notícia',
    infoboxStatus: 'Atual',
    infoboxOrigin: truncate(item.sourceName, BLUEPRINT_LIMITS.infoboxOriginMax),
    infoboxEra: safeYear,
    infoboxCode: code,
    infoboxBanner: '',
    tags: ['noticia', 'atualidades', categoryTag, sourceTag],
    categories: ['Notícias', truncate(item.category, 40) || 'Geral'],
    status,
  };
}

export interface ImportNewsResult {
  importedIds: string[];
  createdPageIds: string[];
  skippedCount: number;
  failed: Array<{ title: string; error: string }>;
}

export async function importNewsItems(params: {
  user: User;
  items: NewsArticleItem[];
  existingPages: WikiPage[];
  namespace: WikiNamespace;
  status: WikiPageStatus;
  onProgress?: (current: number, total: number, title: string) => void;
}): Promise<ImportNewsResult> {
  const { user, items, existingPages, namespace, status, onProgress } = params;
  const importedIds: string[] = [];
  const createdPageIds: string[] = [];
  const failed: Array<{ title: string; error: string }> = [];
  let skippedCount = 0;

  // Track newly created codes/titles inside this batch to prevent intra-batch duplicates
  const seenCodes = new Set(existingPages.map((p) => p.infoboxCode).filter(Boolean));
  const seenTitles = new Set(
    existingPages
      .filter((p) => p.categories.some((c) => c.toLowerCase() === 'notícias' || c.toLowerCase() === 'noticias'))
      .map((p) => p.title.trim().toLowerCase())
  );

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    onProgress?.(i + 1, items.length, item.title);
    const code = getNewsCode(item);
    const titleKey = item.title.trim().toLowerCase();
    if (seenCodes.has(code) || seenTitles.has(titleKey)) {
      skippedCount += 1;
      continue;
    }
    try {
      const payload = buildNewsPagePayload(item, namespace, status);
      const pageId = await createWikiPage(user, payload);
      seenCodes.add(code);
      seenTitles.add(titleKey);
      importedIds.push(item.id);
      createdPageIds.push(pageId);
    } catch (err) {
      failed.push({
        title: item.title,
        error: err instanceof Error ? err.message : 'Falha ao gravar notícia no Firestore.',
      });
    }
  }

  return { importedIds, createdPageIds, skippedCount, failed };
}
