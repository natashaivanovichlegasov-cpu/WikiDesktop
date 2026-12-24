// Synchronized directly with firebase-blueprint.json constraints
export const BLUEPRINT_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  slugMax: 120,
  slugPattern: /^[a-zA-Z0-9_\-:]+$/,
  displayNameMax: 100,
  photoUrlMax: 500,
  bioMax: 300,
  emailMax: 200,
  titleMax: 160,
  subtitleMax: 240,
  summaryMax: 500,
  contentMax: 120000,
  infoboxTitleMax: 100,
  infoboxTypeMax: 60,
  infoboxStatusMax: 60,
  infoboxOriginMax: 120,
  infoboxEraMax: 80,
  infoboxCodeMax: 40,
  infoboxBannerMax: 240,
  tagItemMax: 60,
  tagsMax: 10,
  categoriesMax: 8,
  topicMax: 140,
  discussionBodyMax: 4000,
  recentSummaryMax: 300,
  notificationTitleMax: 140,
  notificationMessageMax: 400,
  watchlistMax: 50,
  extIdMax: 64,
  extNameMax: 100,
  extFileNameMax: 120,
  extFolderPathMax: 160,
  extVersionMax: 24,
  extCategoryMax: 60,
  extDescriptionMax: 400,
  extConfigJsonMax: 20000,
  extSourceCodeMax: 60000,
  statusReasonMax: 240,
  auditValueMax: 120,
  auditReasonMax: 300,
  botIdMax: 64,
  botNameMax: 100,
  botHandleMax: 60,
  botDescriptionMax: 400,
  botScheduleMax: 80,
  botConfigJsonMax: 20000,
  botLastRunSummaryMax: 400,
  templateIdMax: 64,
  templateNameMax: 100,
  templateSyntaxTagMax: 80,
  templateDescriptionMax: 400,
  templateContentMax: 60000,
} as const;

export function truncate(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function slugify(input: string): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\-:\s_]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  const safe = normalized.slice(0, BLUEPRINT_LIMITS.slugMax);
  return safe || `pagina-${Date.now()}`;
}

export function makeSafeDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'doc';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}-${Date.now()}-${rand}`.slice(0, BLUEPRINT_LIMITS.idMax);
}

export function sanitizeStringList(
  items: string[],
  maxItems: number,
  maxItemLen: number = BLUEPRINT_LIMITS.tagItemMax
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = raw.trim().slice(0, maxItemLen);
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
    if (out.length >= maxItems) break;
  }
  return out;
}

export function parseCsvList(
  raw: string,
  maxItems: number,
  maxItemLen: number = BLUEPRINT_LIMITS.tagItemMax
): string[] {
  return sanitizeStringList(raw.split(','), maxItems, maxItemLen);
}

export function formatSafeBannerUrl(url: string): string {
  const trimmed = url.trim().slice(0, BLUEPRINT_LIMITS.infoboxBannerMax);
  if (!trimmed || /\s/.test(trimmed)) return '';
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  return '';
}

export function formatSafePhotoUrl(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim().slice(0, BLUEPRINT_LIMITS.photoUrlMax);
  if (!trimmed || /\s/.test(trimmed)) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return '';
}
