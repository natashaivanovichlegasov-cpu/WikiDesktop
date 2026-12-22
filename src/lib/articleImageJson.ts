import {
  clampPaintHeight,
  clampPaintWidth,
  formatByteSize,
  getUtf8ByteLength,
  sanitizeImageDocId,
  WAZZIMA_PAINT_JSON_SCHEMA,
  WIKI_IMAGE_MAX_JSON_BYTES,
  type WazzimaPaintProjectV1,
} from './paintProject';
import type { WikiImageAsset } from '../types/wiki';

/** Safe hard ceiling strictly below 1 MiB (1 048 576 B) leaving margin for Firestore document fields */
export const ARTICLE_IMAGE_MAX_JSON_BYTES = WIKI_IMAGE_MAX_JSON_BYTES;
export const ARTICLE_IMAGE_ONE_MB_BYTES = 1_048_576;
export const ARTICLE_IMAGE_MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

const ACCEPTED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

function deriveTitleFromFilename(filename: string): string {
  const withoutExt = (filename || 'imagem_artigo').replace(/\.[a-z0-9]+$/i, '');
  const clean = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (clean || 'Imagem do artigo').slice(0, 120);
}

function slugPart(raw: string, maxLen: number): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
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

function computeFittedDimensions(
  natW: number,
  natH: number,
  maxSide: number
): { width: number; height: number } {
  const safeNatW = Math.max(1, natW);
  const safeNatH = Math.max(1, natH);
  const largest = Math.max(safeNatW, safeNatH);
  const scale = largest > maxSide ? maxSide / largest : 1;
  return {
    width: clampPaintWidth(Math.round(safeNatW * scale)),
    height: clampPaintHeight(Math.round(safeNatH * scale)),
  };
}

function drawScaledCanvas(
  img: HTMLImageElement,
  width: number,
  height: number,
  opaqueBackground?: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto gráfico indisponível neste navegador.');
  }

  if (opaqueBackground) {
    ctx.fillStyle = opaqueBackground;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

export interface EncodedArticleImageResult {
  project: WazzimaPaintProjectV1;
  payloadJson: string;
  sizeBytes: number;
  width: number;
  height: number;
  mimeUsed: 'image/webp' | 'image/png' | 'image/jpeg';
  suggestedTitle: string;
  originalWidth: number;
  originalHeight: number;
}

/**
 * Compresses an uploaded image file into a wazzima-paint-json/v1 JSON asset
 * preserving aspect ratio and strictly keeping UTF-8 size <= 700 KB (< 1 MB).
 */
export async function encodeImageFileToArticleJson(
  file: File,
  opts: {
    authorName: string;
    title?: string;
  }
): Promise<EncodedArticleImageResult> {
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
  if (file.size > ARTICLE_IMAGE_MAX_UPLOAD_BYTES) {
    throw new Error(
      `O arquivo enviado excede o limite de upload (${formatByteSize(
        ARTICLE_IMAGE_MAX_UPLOAD_BYTES
      )}).`
    );
  }

  const img = await loadImageElement(file);
  const originalWidth = Math.max(1, img.naturalWidth || img.width || 800);
  const originalHeight = Math.max(1, img.naturalHeight || img.height || 600);
  const suggestedTitle = (opts.title?.trim() || deriveTitleFromFilename(file.name)).slice(
    0,
    120
  );
  const docId = sanitizeImageDocId(`art_${slugPart(suggestedTitle, 24)}_${Date.now().toString(36)}`);
  const nowIso = new Date().toISOString();

  const attempts: Array<{
    maxSide: number;
    mime: 'image/webp' | 'image/jpeg';
    quality: number;
    opaqueBg?: string;
  }> = [
    { maxSide: 1280, mime: 'image/webp', quality: 0.88 },
    { maxSide: 1280, mime: 'image/webp', quality: 0.76 },
    { maxSide: 1280, mime: 'image/webp', quality: 0.62 },
    { maxSide: 1024, mime: 'image/webp', quality: 0.82 },
    { maxSide: 1024, mime: 'image/webp', quality: 0.68 },
    { maxSide: 1024, mime: 'image/jpeg', quality: 0.78, opaqueBg: '#ffffff' },
    { maxSide: 800, mime: 'image/webp', quality: 0.8 },
    { maxSide: 800, mime: 'image/webp', quality: 0.64 },
    { maxSide: 800, mime: 'image/jpeg', quality: 0.74, opaqueBg: '#ffffff' },
    { maxSide: 640, mime: 'image/webp', quality: 0.78 },
    { maxSide: 640, mime: 'image/webp', quality: 0.6 },
    { maxSide: 640, mime: 'image/jpeg', quality: 0.72, opaqueBg: '#ffffff' },
    { maxSide: 480, mime: 'image/webp', quality: 0.74 },
    { maxSide: 480, mime: 'image/jpeg', quality: 0.68, opaqueBg: '#ffffff' },
    { maxSide: 360, mime: 'image/webp', quality: 0.7 },
    { maxSide: 360, mime: 'image/jpeg', quality: 0.65, opaqueBg: '#ffffff' },
    { maxSide: 256, mime: 'image/webp', quality: 0.68 },
    { maxSide: 256, mime: 'image/jpeg', quality: 0.62, opaqueBg: '#ffffff' },
  ];

  for (const step of attempts) {
    const { width, height } = computeFittedDimensions(
      originalWidth,
      originalHeight,
      step.maxSide
    );
    const canvas = drawScaledCanvas(img, width, height, step.opaqueBg);
    const dataUrl = canvas.toDataURL(step.mime, step.quality);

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
      title: suggestedTitle,
      author: (opts.authorName || 'Colaborador').slice(0, 100),
      width,
      height,
      backgroundColor: step.opaqueBg ?? '#ffffff',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      operations: [],
      rasterSnapshotDataUrl: dataUrl,
    };

    const payloadJson = JSON.stringify(project);
    const sizeBytes = getUtf8ByteLength(payloadJson);

    if (sizeBytes <= ARTICLE_IMAGE_MAX_JSON_BYTES && sizeBytes < ARTICLE_IMAGE_ONE_MB_BYTES) {
      return {
        project,
        payloadJson,
        sizeBytes,
        width,
        height,
        mimeUsed: actualMime,
        suggestedTitle,
        originalWidth,
        originalHeight,
      };
    }
  }

  throw new Error(
    `Não foi possível compactar a imagem em um JSON menor que ${formatByteSize(
      ARTICLE_IMAGE_MAX_JSON_BYTES
    )}. Tente enviar uma imagem com dimensões menores.`
  );
}

/** Triggers download of an article image's stored JSON payload for inspection or backup. */
export function downloadArticleImageJson(asset: WikiImageAsset): void {
  const blob = new Blob([asset.payloadJson], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slugPart(asset.title || asset.imageId, 48) || 'imagem_artigo'}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
