import {
  formatByteSize,
  getUtf8ByteLength,
  sanitizeImageDocId,
  WAZZIMA_PAINT_JSON_SCHEMA,
  WIKI_IMAGE_MAX_JSON_BYTES,
  type WazzimaPaintProjectV1,
} from './paintProject';
import type { WikiImageAsset } from '../types/wiki';

export const SHORTCUT_ICON_DESC_PREFIX = 'shortcut-icon:';
export const SHORTCUT_ICON_ID_PREFIX = 'scicon_';
/** Safe hard ceiling below 1 MiB (1 048 576 B) leaving margin for Firestore document fields */
export const SHORTCUT_ICON_MAX_JSON_BYTES = WIKI_IMAGE_MAX_JSON_BYTES;
export const SHORTCUT_ICON_ONE_MB_BYTES = 1_048_576;
export const SHORTCUT_ICON_MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

const ACCEPTED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function slugPart(raw: string, maxLen: number): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

/**
 * Generates a deterministic Firestore doc ID (<= 56 chars, [a-z0-9_-])
 * uniquely bound to (user uid, shortcutId).
 */
export function makeShortcutIconImageId(uid: string, shortcutId: string): string {
  const hash = fnv1aHex(`${uid}:${shortcutId}`);
  const scPart = slugPart(shortcutId, 20) || 'atalho';
  const uidPart = slugPart(uid, 12) || 'usr';
  return sanitizeImageDocId(`${SHORTCUT_ICON_ID_PREFIX}${hash}_${scPart}_${uidPart}`);
}

export function buildShortcutIconDescription(shortcutId: string): string {
  return `${SHORTCUT_ICON_DESC_PREFIX}${shortcutId}`.slice(0, 300);
}

export function isShortcutIconAsset(asset: Pick<WikiImageAsset, 'imageId' | 'description'>): boolean {
  return (
    asset.description.startsWith(SHORTCUT_ICON_DESC_PREFIX) ||
    asset.imageId.startsWith(SHORTCUT_ICON_ID_PREFIX)
  );
}

export function getShortcutIdFromIconAsset(
  asset: WikiImageAsset,
  ownerUid?: string
): string | null {
  if (ownerUid && asset.authorId !== ownerUid) return null;
  if (!asset.description.startsWith(SHORTCUT_ICON_DESC_PREFIX)) return null;
  const shortcutId = asset.description.slice(SHORTCUT_ICON_DESC_PREFIX.length).trim();
  return shortcutId || null;
}

export interface EncodedShortcutIconResult {
  project: WazzimaPaintProjectV1;
  payloadJson: string;
  sizeBytes: number;
  width: number;
  height: number;
  mimeUsed: 'image/webp' | 'image/png' | 'image/jpeg';
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível decodificar o arquivo de imagem selecionado.'));
    };
    img.src = objectUrl;
  });
}

function drawContainedOnSquareCanvas(
  img: HTMLImageElement,
  size: number,
  opaqueBackground?: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto gráfico indisponível neste navegador.');
  }

  if (opaqueBackground) {
    ctx.fillStyle = opaqueBackground;
    ctx.fillRect(0, 0, size, size);
  } else {
    ctx.clearRect(0, 0, size, size);
  }

  const natW = Math.max(1, img.naturalWidth || img.width || size);
  const natH = Math.max(1, img.naturalHeight || img.height || size);
  const scale = Math.min(size / natW, size / natH);
  const drawW = Math.max(1, natW * scale);
  const drawH = Math.max(1, natH * scale);
  const offsetX = (size - drawW) / 2;
  const offsetY = (size - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  return canvas;
}

/**
 * Converts an uploaded image file into a compact wazzima-paint-json/v1 JSON asset
 * guaranteed to be strictly below SHORTCUT_ICON_MAX_JSON_BYTES (700 KB < 1 MB).
 */
export async function encodeImageFileToShortcutJson(
  file: File,
  opts: {
    uid: string;
    authorName: string;
    shortcutId: string;
    shortcutLabel: string;
  }
): Promise<EncodedShortcutIconResult> {
  if (!file) {
    throw new Error('Nenhum arquivo selecionado.');
  }
  const mime = (file.type || '').toLowerCase();
  const hasImageExt = /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
  if (!ACCEPTED_MIME_TYPES.has(mime) && !hasImageExt) {
    throw new Error(
      'Formato inválido. Envie uma imagem PNG, JPG, WebP, GIF ou SVG.'
    );
  }
  if (file.size === 0) {
    throw new Error('O arquivo de imagem está vazio.');
  }
  if (file.size > SHORTCUT_ICON_MAX_UPLOAD_BYTES) {
    throw new Error(
      `O arquivo enviado excede o limite de upload (${formatByteSize(SHORTCUT_ICON_MAX_UPLOAD_BYTES)}).`
    );
  }

  const img = await loadImageElement(file);
  const docId = makeShortcutIconImageId(opts.uid, opts.shortcutId);
  const nowIso = new Date().toISOString();

  // Try transparent WebP first (sharp + tiny), then step down dimensions / quality as needed
  const attempts: Array<{
    size: number;
    mime: 'image/webp' | 'image/jpeg' | 'image/png';
    quality: number;
    opaqueBg?: string;
  }> = [
    { size: 256, mime: 'image/webp', quality: 0.92 },
    { size: 256, mime: 'image/webp', quality: 0.8 },
    { size: 192, mime: 'image/webp', quality: 0.85 },
    { size: 192, mime: 'image/webp', quality: 0.72 },
    { size: 128, mime: 'image/webp', quality: 0.86 },
    { size: 128, mime: 'image/png', quality: 1 },
    { size: 128, mime: 'image/jpeg', quality: 0.82, opaqueBg: '#0f172a' },
    { size: 96, mime: 'image/webp', quality: 0.78 },
    { size: 96, mime: 'image/jpeg', quality: 0.75, opaqueBg: '#0f172a' },
    { size: 64, mime: 'image/webp', quality: 0.72 },
    { size: 64, mime: 'image/jpeg', quality: 0.7, opaqueBg: '#0f172a' },
  ];

  for (const step of attempts) {
    const canvas = drawContainedOnSquareCanvas(img, step.size, step.opaqueBg);
    const dataUrl =
      step.mime === 'image/png'
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL(step.mime, step.quality);

    // Note: if the browser doesn't support WebP encoding, toDataURL returns PNG
    const actualMime: 'image/webp' | 'image/png' | 'image/jpeg' = dataUrl.startsWith(
      'data:image/webp;'
    )
      ? 'image/webp'
      : dataUrl.startsWith('data:image/jpeg;')
      ? 'image/jpeg'
      : 'image/png';

    const project: WazzimaPaintProjectV1 = {
      schema: WAZZIMA_PAINT_JSON_SCHEMA,
      id: docId,
      title: `Ícone: ${opts.shortcutLabel}`.slice(0, 120),
      author: (opts.authorName || 'Colaborador').slice(0, 100),
      width: step.size,
      height: step.size,
      backgroundColor: step.opaqueBg ?? '#0f172a',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      operations: [],
      rasterSnapshotDataUrl: dataUrl,
    };

    const payloadJson = JSON.stringify(project);
    const sizeBytes = getUtf8ByteLength(payloadJson);

    if (sizeBytes <= SHORTCUT_ICON_MAX_JSON_BYTES && sizeBytes < SHORTCUT_ICON_ONE_MB_BYTES) {
      return {
        project,
        payloadJson,
        sizeBytes,
        width: step.size,
        height: step.size,
        mimeUsed: actualMime,
      };
    }
  }

  throw new Error(
    `Não foi possível compactar a imagem em um JSON menor que ${formatByteSize(
      SHORTCUT_ICON_MAX_JSON_BYTES
    )}. Tente enviar uma imagem mais simples.`
  );
}

/** Triggers download of the stored shortcut icon JSON for inspection/backup. */
export function downloadShortcutIconJson(asset: WikiImageAsset, shortcutId: string): void {
  const blob = new Blob([asset.payloadJson], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `icone_${slugPart(shortcutId, 32) || 'atalho'}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
