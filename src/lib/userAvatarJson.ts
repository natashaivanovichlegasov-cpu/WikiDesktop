import {
  formatByteSize,
  getUtf8ByteLength,
  sanitizeImageDocId,
  WAZZIMA_PAINT_JSON_SCHEMA,
  WIKI_IMAGE_MAX_JSON_BYTES,
  type WazzimaPaintProjectV1,
} from './paintProject';
import { isShortcutIconAsset } from './shortcutIconJson';
import type { WikiImageAsset } from '../types/wiki';

export const USER_AVATAR_DESC_PREFIX = 'user-avatar:';
export const USER_AVATAR_ID_PREFIX = 'uavatar_';
/** Safe ceiling strictly below 1 MiB (1 048 576 B) leaving margin for Firestore document fields */
export const USER_AVATAR_MAX_JSON_BYTES = WIKI_IMAGE_MAX_JSON_BYTES;
export const USER_AVATAR_ONE_MB_BYTES = 1_048_576;
export const USER_AVATAR_MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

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
 * uniquely bound to the user's UID.
 */
export function makeUserAvatarImageId(uid: string): string {
  const hash = fnv1aHex(`avatar:${uid}`);
  const uidPart = slugPart(uid, 24) || 'usr';
  return sanitizeImageDocId(`${USER_AVATAR_ID_PREFIX}${hash}_${uidPart}`);
}

export function buildUserAvatarDescription(uid: string): string {
  return `${USER_AVATAR_DESC_PREFIX}${uid}`.slice(0, 300);
}

export function isUserAvatarAsset(
  asset: Pick<WikiImageAsset, 'imageId' | 'description'>
): boolean {
  return (
    asset.description.startsWith(USER_AVATAR_DESC_PREFIX) ||
    asset.imageId.startsWith(USER_AVATAR_ID_PREFIX)
  );
}

/** True for system-managed JSON images (shortcut icons & user avatars) hidden from article pickers. */
export function isInternalSystemImageAsset(
  asset: Pick<WikiImageAsset, 'imageId' | 'description'>
): boolean {
  return isShortcutIconAsset(asset) || isUserAvatarAsset(asset);
}

/**
 * Finds the custom avatar JSON asset belonging strictly to the specified user UID.
 * Verifies authorId === uid to prevent cross-user spoofing.
 */
export function findUserAvatarAsset(
  wikiImages: WikiImageAsset[],
  uid?: string
): WikiImageAsset | undefined {
  if (!uid) return undefined;
  const expectedDesc = buildUserAvatarDescription(uid);
  const expectedId = makeUserAvatarImageId(uid);
  return wikiImages.find(
    (img) =>
      img.authorId === uid &&
      (img.description === expectedDesc || img.imageId === expectedId)
  );
}

export interface EncodedUserAvatarResult {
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

function drawCoverSquareCanvas(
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
  // Center-crop square (cover) for crisp circular profile avatars
  const side = Math.min(natW, natH);
  const sx = (natW - side) / 2;
  const sy = (natH - side) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
  return canvas;
}

/**
 * Converts an uploaded image file into a compact wazzima-paint-json/v1 JSON asset
 * strictly under USER_AVATAR_MAX_JSON_BYTES (700 KB < 1 MB).
 */
export async function encodeImageFileToAvatarJson(
  file: File,
  opts: {
    uid: string;
    authorName: string;
  }
): Promise<EncodedUserAvatarResult> {
  if (!file) {
    throw new Error('Nenhum arquivo selecionado.');
  }
  const mime = (file.type || '').toLowerCase();
  const hasImageExt = /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
  if (!ACCEPTED_MIME_TYPES.has(mime) && !hasImageExt) {
    throw new Error('Formato inválido. Envie uma imagem PNG, JPG, WebP, GIF ou SVG.');
  }
  if (file.size === 0) {
    throw new Error('O arquivo de imagem está vazio.');
  }
  if (file.size > USER_AVATAR_MAX_UPLOAD_BYTES) {
    throw new Error(
      `O arquivo enviado excede o limite de upload (${formatByteSize(USER_AVATAR_MAX_UPLOAD_BYTES)}).`
    );
  }

  const img = await loadImageElement(file);
  const docId = makeUserAvatarImageId(opts.uid);
  const nowIso = new Date().toISOString();

  const attempts: Array<{
    size: number;
    mime: 'image/webp' | 'image/jpeg' | 'image/png';
    quality: number;
    opaqueBg?: string;
  }> = [
    { size: 256, mime: 'image/webp', quality: 0.9 },
    { size: 256, mime: 'image/webp', quality: 0.78 },
    { size: 256, mime: 'image/jpeg', quality: 0.85, opaqueBg: '#0f172a' },
    { size: 192, mime: 'image/webp', quality: 0.82 },
    { size: 192, mime: 'image/jpeg', quality: 0.8, opaqueBg: '#0f172a' },
    { size: 128, mime: 'image/webp', quality: 0.82 },
    { size: 128, mime: 'image/png', quality: 1 },
    { size: 128, mime: 'image/jpeg', quality: 0.78, opaqueBg: '#0f172a' },
    { size: 96, mime: 'image/webp', quality: 0.75 },
    { size: 96, mime: 'image/jpeg', quality: 0.74, opaqueBg: '#0f172a' },
    { size: 64, mime: 'image/jpeg', quality: 0.7, opaqueBg: '#0f172a' },
  ];

  for (const step of attempts) {
    const canvas = drawCoverSquareCanvas(img, step.size, step.opaqueBg);
    const dataUrl =
      step.mime === 'image/png'
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL(step.mime, step.quality);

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
      title: `Avatar: ${opts.authorName || 'Colaborador'}`.slice(0, 120),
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

    if (sizeBytes <= USER_AVATAR_MAX_JSON_BYTES && sizeBytes < USER_AVATAR_ONE_MB_BYTES) {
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
    `Não foi possível compactar a foto em um JSON menor que ${formatByteSize(
      USER_AVATAR_MAX_JSON_BYTES
    )}. Tente enviar uma imagem mais simples.`
  );
}

/** Downloads the stored avatar JSON asset for inspection or backup. */
export function downloadUserAvatarJson(asset: WikiImageAsset, displayName?: string): void {
  const blob = new Blob([asset.payloadJson], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `avatar_${slugPart(displayName || 'usuario', 24) || 'usuario'}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
