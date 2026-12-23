import type { WikiImageAsset } from '../types/wiki';

export interface ImageCategoryDef {
  id: string;
  label: string;
  badgeClass: string;
}

export const DEFAULT_IMAGE_CATEGORY_ID = 'geral';
export const IMAGE_CATEGORY_PREFIX_REGEX = /^\[cat:([a-z0-9-]{1,32})\]\s*/i;
export const MAX_IMAGE_DESCRIPTION_LENGTH = 300;

export const IMAGE_CATEGORIES: ImageCategoryDef[] = [
  {
    id: 'geral',
    label: 'Geral',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  {
    id: 'fotografias',
    label: 'Fotografias',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  {
    id: 'ilustracoes',
    label: 'Ilustrações',
    badgeClass:
      'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/30',
  },
  {
    id: 'diagramas',
    label: 'Diagramas & Fluxos',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
  },
  {
    id: 'graficos',
    label: 'Gráficos & Dados',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  {
    id: 'capturas',
    label: 'Capturas de Tela',
    badgeClass:
      'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  },
  {
    id: 'mapas',
    label: 'Mapas & Plantas',
    badgeClass:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  },
  {
    id: 'icones',
    label: 'Ícones & Emblemas',
    badgeClass:
      'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
  },
  {
    id: 'documentos',
    label: 'Documentos & Fontes',
    badgeClass:
      'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
  },
  {
    id: 'cientifico',
    label: 'Científico',
    badgeClass:
      'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
  },
];

const BUILTIN_BY_ID = new Map(IMAGE_CATEGORIES.map((c) => [c.id, c]));

const CUSTOM_BADGE_CLASS =
  'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';

/** Normalizes any category name/input to a safe slug id (<= 32 chars, [a-z0-9-]). */
export function normalizeImageCategoryId(raw: string): string {
  const slug = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]+/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return slug || DEFAULT_IMAGE_CATEGORY_ID;
}

/** Extracts `[cat:<id>]` prefix from an image description (backwards-compatible with legacy docs). */
export function parseImageCategoryFromDescription(rawDesc: string): {
  category: string;
  description: string;
} {
  const safe = String(rawDesc || '');
  const match = safe.match(IMAGE_CATEGORY_PREFIX_REGEX);
  if (!match) {
    return {
      category: DEFAULT_IMAGE_CATEGORY_ID,
      description: safe,
    };
  }
  return {
    category: normalizeImageCategoryId(match[1]),
    description: safe.slice(match[0].length).trimStart(),
  };
}

/** Encodes a category prefix cleanly inside the validated Firestore description field (<= 300 chars). */
export function formatDescriptionWithImageCategory(
  category: string,
  description: string
): string {
  const { description: cleanDesc } = parseImageCategoryFromDescription(description);
  const trimmedDesc = cleanDesc.trim();
  const catId = normalizeImageCategoryId(category);
  if (catId === DEFAULT_IMAGE_CATEGORY_ID) {
    return trimmedDesc.slice(0, MAX_IMAGE_DESCRIPTION_LENGTH);
  }
  const prefix = `[cat:${catId}]`;
  if (!trimmedDesc) {
    return prefix.slice(0, MAX_IMAGE_DESCRIPTION_LENGTH);
  }
  const available = MAX_IMAGE_DESCRIPTION_LENGTH - prefix.length - 1;
  return `${prefix} ${trimmedDesc.slice(0, Math.max(0, available))}`;
}

export function getImageCategoryLabel(categoryId: string): string {
  const id = normalizeImageCategoryId(categoryId);
  const builtin = BUILTIN_BY_ID.get(id);
  if (builtin) return builtin.label;
  return id
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function getImageCategoryBadgeClass(categoryId: string): string {
  const id = normalizeImageCategoryId(categoryId);
  return BUILTIN_BY_ID.get(id)?.badgeClass ?? CUSTOM_BADGE_CLASS;
}

export function getAssetCategory(asset: Pick<WikiImageAsset, 'description'>): string {
  return parseImageCategoryFromDescription(asset.description).category;
}

export function getAssetCleanDescription(
  asset: Pick<WikiImageAsset, 'description'>
): string {
  return parseImageCategoryFromDescription(asset.description).description;
}

export interface ImageCategoryOption {
  id: string;
  label: string;
  count: number;
  isCustom: boolean;
}

/**
 * Returns built-in categories plus any custom categories currently used on attached images,
 * each annotated with live item counts.
 */
export function collectAvailableImageCategories(
  images: Array<Pick<WikiImageAsset, 'description'>>
): ImageCategoryOption[] {
  const counts = new Map<string, number>();
  for (const img of images) {
    const id = getAssetCategory(img);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const options: ImageCategoryOption[] = IMAGE_CATEGORIES.map((def) => ({
    id: def.id,
    label: def.label,
    count: counts.get(def.id) ?? 0,
    isCustom: false,
  }));

  const customIds = Array.from(counts.keys())
    .filter((id) => !BUILTIN_BY_ID.has(id))
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  for (const id of customIds) {
    options.push({
      id,
      label: getImageCategoryLabel(id),
      count: counts.get(id) ?? 0,
      isCustom: true,
    });
  }

  return options;
}
