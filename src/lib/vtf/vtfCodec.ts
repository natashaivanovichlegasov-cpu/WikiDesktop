/**
 * Zero-dependency Valve Texture Format (VTF) v7.1–v7.5 binary encoder & decoder
 * in pure TypeScript. Includes native DXT1 / DXT3 / DXT5 (S3TC / BC1-BC3) block
 * compression & decompression, mipmap chain generation, low-res thumbnails,
 * fading spray mipmap overrides, animation frames, resource directories (v7.3+),
 * and VMT shader script generation.
 */

export const VTF_SIGNATURE = [0x56, 0x54, 0x46, 0x00] as const; // "VTF\0"

export type VtfMinorVersion = 1 | 2 | 3 | 4 | 5;
export type VtfVersionString = '7.1' | '7.2' | '7.3' | '7.4' | '7.5';

export enum VtfImageFormat {
  NONE = -1,
  RGBA8888 = 0,
  ABGR8888 = 1,
  RGB888 = 2,
  BGR888 = 3,
  RGB565 = 4,
  I8 = 5,
  IA88 = 6,
  A8 = 8,
  RGB888_BLUESCREEN = 9,
  BGR888_BLUESCREEN = 10,
  ARGB8888 = 11,
  BGRA8888 = 12,
  DXT1 = 13,
  DXT3 = 14,
  DXT5 = 15,
  BGRX8888 = 16,
  BGR565 = 17,
  BGRX5551 = 18,
  BGRA4444 = 19,
  DXT1_ONEBITALPHA = 20,
  BGRA5551 = 21,
}

export interface VtfFormatInfo {
  id: VtfImageFormat;
  name: string;
  shortLabel: string;
  description: string;
  hasAlpha: boolean;
  compressed: boolean;
  bitsPerPixel: number;
}

export const VTF_FORMAT_LIST: VtfFormatInfo[] = [
  {
    id: VtfImageFormat.DXT5,
    name: 'DXT5 (BC3)',
    shortLabel: 'DXT5',
    description: 'Compactado com alfa suave interpolado (ideal para sprays com transparência).',
    hasAlpha: true,
    compressed: true,
    bitsPerPixel: 8,
  },
  {
    id: VtfImageFormat.DXT1,
    name: 'DXT1 (BC1)',
    shortLabel: 'DXT1',
    description: 'Mais compacto (4 bpp), ideal para texturas opacas e sprays sem transparência suave.',
    hasAlpha: false,
    compressed: true,
    bitsPerPixel: 4,
  },
  {
    id: VtfImageFormat.DXT1_ONEBITALPHA,
    name: 'DXT1 (1-bit Alpha)',
    shortLabel: 'DXT1α',
    description: 'Compactado (4 bpp) com transparência binária recortada (ligado/desligado).',
    hasAlpha: true,
    compressed: true,
    bitsPerPixel: 4,
  },
  {
    id: VtfImageFormat.DXT3,
    name: 'DXT3 (BC2)',
    shortLabel: 'DXT3',
    description: 'Compactado (8 bpp) com alfa explícito de 4 bits (bordas nítidas).',
    hasAlpha: true,
    compressed: true,
    bitsPerPixel: 8,
  },
  {
    id: VtfImageFormat.RGBA8888,
    name: 'RGBA8888',
    shortLabel: 'RGBA8888',
    description: 'Sem perda (32 bpp) — máxima qualidade com transparência completa.',
    hasAlpha: true,
    compressed: false,
    bitsPerPixel: 32,
  },
  {
    id: VtfImageFormat.BGRA8888,
    name: 'BGRA8888',
    shortLabel: 'BGRA8888',
    description: 'Sem perda (32 bpp) em ordem BGRA nativa de DirectX/Source.',
    hasAlpha: true,
    compressed: false,
    bitsPerPixel: 32,
  },
  {
    id: VtfImageFormat.BGRX8888,
    name: 'BGRX8888',
    shortLabel: 'BGRX8888',
    description: 'Sem perda opaco (32 bpp) com canal alfa ignorado.',
    hasAlpha: false,
    compressed: false,
    bitsPerPixel: 32,
  },
  {
    id: VtfImageFormat.RGB888,
    name: 'RGB888',
    shortLabel: 'RGB888',
    description: 'Sem perda opaco (24 bpp) — sem canal alfa.',
    hasAlpha: false,
    compressed: false,
    bitsPerPixel: 24,
  },
  {
    id: VtfImageFormat.BGR888,
    name: 'BGR888',
    shortLabel: 'BGR888',
    description: 'Sem perda opaco (24 bpp) — clássico para normal maps.',
    hasAlpha: false,
    compressed: false,
    bitsPerPixel: 24,
  },
  {
    id: VtfImageFormat.ABGR8888,
    name: 'ABGR8888',
    shortLabel: 'ABGR8888',
    description: 'Sem perda (32 bpp) em ordem ABGR.',
    hasAlpha: true,
    compressed: false,
    bitsPerPixel: 32,
  },
  {
    id: VtfImageFormat.RGB565,
    name: 'RGB565',
    shortLabel: 'RGB565',
    description: '16 bpp sem alfa, menor tamanho sem blocos DXT.',
    hasAlpha: false,
    compressed: false,
    bitsPerPixel: 16,
  },
  {
    id: VtfImageFormat.IA88,
    name: 'IA88',
    shortLabel: 'IA88',
    description: 'Escala de cinza + alfa (16 bpp) para máscaras.',
    hasAlpha: true,
    compressed: false,
    bitsPerPixel: 16,
  },
  {
    id: VtfImageFormat.I8,
    name: 'I8',
    shortLabel: 'I8',
    description: 'Apenas luminância em 8 bpp (máscaras e mapas de altura).',
    hasAlpha: false,
    compressed: false,
    bitsPerPixel: 8,
  },
  {
    id: VtfImageFormat.A8,
    name: 'A8',
    shortLabel: 'A8',
    description: 'Apenas canal alfa em 8 bpp.',
    hasAlpha: true,
    compressed: false,
    bitsPerPixel: 8,
  },
];

export const VTF_FORMAT_MAP = new Map<VtfImageFormat, VtfFormatInfo>(
  VTF_FORMAT_LIST.map((info) => [info.id, info])
);

const EXTRA_DECODE_FORMATS = new Set<VtfImageFormat>([
  VtfImageFormat.RGB888_BLUESCREEN,
  VtfImageFormat.BGR888_BLUESCREEN,
  VtfImageFormat.ARGB8888,
  VtfImageFormat.BGR565,
  VtfImageFormat.BGRX5551,
  VtfImageFormat.BGRA4444,
  VtfImageFormat.BGRA5551,
]);

export function getVtfFormatLabel(format: VtfImageFormat): string {
  const info = VTF_FORMAT_MAP.get(format);
  if (info) return info.shortLabel;
  switch (format) {
    case VtfImageFormat.ARGB8888:
      return 'ARGB8888';
    case VtfImageFormat.BGR565:
      return 'BGR565';
    case VtfImageFormat.BGRX5551:
      return 'BGRX5551';
    case VtfImageFormat.BGRA4444:
      return 'BGRA4444';
    case VtfImageFormat.BGRA5551:
      return 'BGRA5551';
    case VtfImageFormat.RGB888_BLUESCREEN:
      return 'RGB888_BS';
    case VtfImageFormat.BGR888_BLUESCREEN:
      return 'BGR888_BS';
    default:
      return String(format);
  }
}

export const VTF_FLAGS = {
  POINTSAMPLE: 0x00000001,
  TRILINEAR: 0x00000002,
  CLAMPS: 0x00000004,
  CLAMPT: 0x00000008,
  ANISOTROPIC: 0x00000010,
  HINT_DXT5: 0x00000020,
  SRGB: 0x00000040,
  NORMAL: 0x00000080,
  NOMIP: 0x00000100,
  NOLOD: 0x00000200,
  MINMIP: 0x00000400,
  PROCEDURAL: 0x00000800,
  ONEBITALPHA: 0x00001000,
  EIGHTBITALPHA: 0x00002000,
  ENVMAP: 0x00004000,
  RENDERTARGET: 0x00008000,
  DEPTHRENDERTARGET: 0x00010000,
  NODEBUGOVERRIDE: 0x00020000,
  SINGLECOPY: 0x00040000,
  NODEPTHBUFFER: 0x00800000,
  CLAMPU: 0x02000000,
  VERTEXTEXTURE: 0x04000000,
  SSBUMP: 0x08000000,
  BORDER: 0x20000000,
} as const;

export interface VtfFlagMeta {
  bit: number;
  name: string;
  label: string;
  description: string;
}

export const VTF_FLAG_LIST: VtfFlagMeta[] = [
  { bit: VTF_FLAGS.POINTSAMPLE, name: 'POINTSAMPLE', label: 'Point Sample', description: 'Filtragem pixelada (sem suavização bilinear).' },
  { bit: VTF_FLAGS.TRILINEAR, name: 'TRILINEAR', label: 'Trilinear', description: 'Filtragem suave entre níveis de mipmap.' },
  { bit: VTF_FLAGS.CLAMPS, name: 'CLAMPS', label: 'Clamp S', description: 'Evita repetição horizontal (eixo X / U).' },
  { bit: VTF_FLAGS.CLAMPT, name: 'CLAMPT', label: 'Clamp T', description: 'Evita repetição vertical (eixo Y / V).' },
  { bit: VTF_FLAGS.CLAMPU, name: 'CLAMPU', label: 'Clamp U', description: 'Evita repetição no eixo de profundidade (3D).' },
  { bit: VTF_FLAGS.ANISOTROPIC, name: 'ANISOTROPIC', label: 'Anisotropic', description: 'Melhora nitidez em ângulos inclinados.' },
  { bit: VTF_FLAGS.HINT_DXT5, name: 'HINT_DXT5', label: 'Hint DXT5', description: 'Sugere compressão DXT5 nas ferramentas Valve.' },
  { bit: VTF_FLAGS.SRGB, name: 'SRGB', label: 'sRGB', description: 'Interpreta as cores no espaço gama sRGB.' },
  { bit: VTF_FLAGS.NORMAL, name: 'NORMAL', label: 'Normal Map', description: 'Identifica a textura como mapa de normais.' },
  { bit: VTF_FLAGS.NOMIP, name: 'NOMIP', label: 'No Mipmap', description: 'Desativa geração de mipmaps (apenas resolução base).' },
  { bit: VTF_FLAGS.NOLOD, name: 'NOLOD', label: 'No Level of Detail', description: 'Ignora redução de qualidade das configs de vídeo.' },
  { bit: VTF_FLAGS.MINMIP, name: 'MINMIP', label: 'No Minimum Mipmap', description: 'Evita uso do menor mipmap.' },
  { bit: VTF_FLAGS.PROCEDURAL, name: 'PROCEDURAL', label: 'Procedural', description: 'Textura modificada dinamicamente pelo motor.' },
  { bit: VTF_FLAGS.ONEBITALPHA, name: 'ONEBITALPHA', label: 'One Bit Alpha', description: 'Transparência recortada (1 bit).' },
  { bit: VTF_FLAGS.EIGHTBITALPHA, name: 'EIGHTBITALPHA', label: 'Eight Bit Alpha', description: 'Transparência suave de 8 bits.' },
  { bit: VTF_FLAGS.ENVMAP, name: 'ENVMAP', label: 'Environment Map', description: 'Marca como cubemap (6 faces).' },
  { bit: VTF_FLAGS.RENDERTARGET, name: 'RENDERTARGET', label: 'Render Target', description: 'Superfície de renderização dinâmica.' },
  { bit: VTF_FLAGS.NODEBUGOVERRIDE, name: 'NODEBUGOVERRIDE', label: 'No Debug Override', description: 'Ignora comandos de debug visual.' },
  { bit: VTF_FLAGS.SINGLECOPY, name: 'SINGLECOPY', label: 'Single Copy', description: 'Otimização de cópia única.' },
  { bit: VTF_FLAGS.SSBUMP, name: 'SSBUMP', label: 'SSBump', description: 'Mapa de relevo autossombreado.' },
  { bit: VTF_FLAGS.BORDER, name: 'BORDER', label: 'Border', description: 'Usa cor de borda fora de 0..1.' },
];

export const VTF_DEFAULT_SPRAY_FLAGS =
  VTF_FLAGS.CLAMPS |
  VTF_FLAGS.CLAMPT |
  VTF_FLAGS.NOLOD |
  VTF_FLAGS.EIGHTBITALPHA;

export const VTF_POW2_SIZES = [16, 32, 64, 128, 256, 512, 1024, 2048] as const;

export const MAX_VTF_DIMENSION = 2048;
export const MAX_VTF_FRAMES = 128;
export const MAX_VTF_DECODE_PIXELS = 64 * 1024 * 1024; // defensive cap against OOM bombs

export type MipmapFilterMode = 'box' | 'bilinear' | 'nearest';

export interface VtfResourceEntry {
  tag: string;
  tagBytes: [number, number, number];
  flags: number;
  offsetOrData: number;
}

export interface VtfHeader {
  versionMajor: number;
  versionMinor: number;
  versionString: string;
  headerSize: number;
  width: number;
  height: number;
  flags: number;
  frames: number;
  firstFrame: number;
  reflectivity: [number, number, number];
  bumpmapScale: number;
  highResFormat: VtfImageFormat;
  mipmapCount: number;
  lowResFormat: VtfImageFormat;
  lowResWidth: number;
  lowResHeight: number;
  depth: number;
  numResources: number;
  resources: VtfResourceEntry[];
}

export interface DecodedVtfMipLevel {
  level: number; // 0 = largest (full res), higher = smaller
  width: number;
  height: number;
  frames: Uint8ClampedArray[]; // RGBA per frame
}

export interface DecodedVtf {
  header: VtfHeader;
  mips: DecodedVtfMipLevel[];
  lowResRgba: Uint8ClampedArray | null;
  faceCount: number;
  warnings: string[];
}

export interface EncodeVtfFrame {
  rgba: Uint8ClampedArray;
  /** Optional custom mipmap overrides keyed by mip level (0 = full, 1 = half, ...). Used for Fading Sprays! */
  mipOverrides?: Record<number, Uint8ClampedArray>;
}

export interface EncodeVtfOptions {
  version?: VtfVersionString;
  width: number;
  height: number;
  format: VtfImageFormat;
  flags: number;
  frames: EncodeVtfFrame[];
  firstFrame?: number;
  reflectivity?: [number, number, number];
  bumpmapScale?: number;
  generateMipmaps?: boolean;
  mipmapFilter?: MipmapFilterMode;
  includeLowRes?: boolean;
  /** Optional explicit mipmap count (capped to valid chain length). */
  maxMipmapCount?: number;
  /** Propagates RGB from visible pixels into alpha=0 pixels to prevent dark/white halos during DXT compression & filtering. */
  bleedAlpha?: boolean;
  /** Automatically renormalizes tangent-space normal vectors on downsampled mipmap levels when NORMAL flag is set. */
  normalizeNormalMips?: boolean;
}

export function isPowerOfTwo(n: number): boolean {
  return n >= 1 && (n & (n - 1)) === 0;
}

export function nearestPowerOfTwo(n: number, min = 16, max = MAX_VTF_DIMENSION): number {
  const safe = Math.max(min, Math.min(max, Math.round(n || min)));
  const lower = 1 << Math.floor(Math.log2(safe));
  const upper = Math.min(max, lower << 1);
  if (lower < min) return min;
  return safe - lower <= upper - safe ? lower : upper;
}

export function computeMipmapCount(width: number, height: number): number {
  let count = 1;
  let w = Math.max(1, width);
  let h = Math.max(1, height);
  while (w > 1 || h > 1) {
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
    count += 1;
  }
  return count;
}

export function computeMipmapSize(
  baseWidth: number,
  baseHeight: number,
  level: number
): { width: number; height: number } {
  return {
    width: Math.max(1, baseWidth >> level),
    height: Math.max(1, baseHeight >> level),
  };
}

export function computeImageByteSize(
  width: number,
  height: number,
  format: VtfImageFormat
): number {
  if (width <= 0 || height <= 0 || format === VtfImageFormat.NONE) return 0;
  switch (format) {
    case VtfImageFormat.DXT1:
    case VtfImageFormat.DXT1_ONEBITALPHA: {
      const bx = Math.max(1, Math.ceil(width / 4));
      const by = Math.max(1, Math.ceil(height / 4));
      return bx * by * 8;
    }
    case VtfImageFormat.DXT3:
    case VtfImageFormat.DXT5: {
      const bx = Math.max(1, Math.ceil(width / 4));
      const by = Math.max(1, Math.ceil(height / 4));
      return bx * by * 16;
    }
    case VtfImageFormat.RGBA8888:
    case VtfImageFormat.ABGR8888:
    case VtfImageFormat.ARGB8888:
    case VtfImageFormat.BGRA8888:
    case VtfImageFormat.BGRX8888:
      return width * height * 4;
    case VtfImageFormat.RGB888:
    case VtfImageFormat.BGR888:
    case VtfImageFormat.RGB888_BLUESCREEN:
    case VtfImageFormat.BGR888_BLUESCREEN:
      return width * height * 3;
    case VtfImageFormat.RGB565:
    case VtfImageFormat.BGR565:
    case VtfImageFormat.BGRX5551:
    case VtfImageFormat.BGRA4444:
    case VtfImageFormat.BGRA5551:
    case VtfImageFormat.IA88:
      return width * height * 2;
    case VtfImageFormat.I8:
    case VtfImageFormat.A8:
      return width * height;
    default:
      return 0;
  }
}

export function computeLowResDimensions(width: number, height: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 16, height: 16 };
  if (width >= height) {
    const lw = Math.min(16, nearestPowerOfTwo(width, 4, 16));
    const lh = Math.max(4, Math.min(16, nearestPowerOfTwo((height / width) * lw, 4, 16)));
    return { width: lw, height: lh };
  }
  const lh = Math.min(16, nearestPowerOfTwo(height, 4, 16));
  const lw = Math.max(4, Math.min(16, nearestPowerOfTwo((width / height) * lh, 4, 16)));
  return { width: lw, height: lh };
}

export function estimateVtfFileSize(params: {
  width: number;
  height: number;
  format: VtfImageFormat;
  frames: number;
  mipmapCount: number;
  version?: VtfVersionString;
  includeLowRes?: boolean;
}): number {
  const minor = parseMinorVersion(params.version ?? '7.2');
  const includeLowRes = params.includeLowRes !== false;
  const numResources = minor >= 3 ? (includeLowRes ? 2 : 1) : 0;
  const headerSize = minor <= 1 ? 64 : 80 + numResources * 8;
  const lowResDim = computeLowResDimensions(params.width, params.height);
  const lowResSize = includeLowRes
    ? computeImageByteSize(lowResDim.width, lowResDim.height, VtfImageFormat.DXT1)
    : 0;
  let highResSize = 0;
  const frameCount = Math.max(1, params.frames);
  const mipCount = Math.max(1, params.mipmapCount);
  for (let level = 0; level < mipCount; level++) {
    const { width, height } = computeMipmapSize(params.width, params.height, level);
    highResSize += computeImageByteSize(width, height, params.format) * frameCount;
  }
  return headerSize + lowResSize + highResSize;
}

function parseMinorVersion(version: VtfVersionString): VtfMinorVersion {
  switch (version) {
    case '7.1':
      return 1;
    case '7.2':
      return 2;
    case '7.3':
      return 3;
    case '7.5':
      return 5;
    case '7.4':
    default:
      return 4;
  }
}

export function computeAverageReflectivity(rgba: Uint8ClampedArray): [number, number, number] {
  const pxCount = Math.floor(rgba.length / 4);
  if (pxCount === 0) return [0.5, 0.5, 0.5];
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let weightSum = 0;
  for (let i = 0; i < pxCount * 4; i += 4) {
    const w = rgba[i + 3] / 255;
    if (w <= 0) continue;
    // Approximate sRGB -> linear
    rSum += Math.pow(rgba[i] / 255, 2.2) * w;
    gSum += Math.pow(rgba[i + 1] / 255, 2.2) * w;
    bSum += Math.pow(rgba[i + 2] / 255, 2.2) * w;
    weightSum += w;
  }
  if (weightSum <= 0) return [0.5, 0.5, 0.5];
  return [
    Number((rSum / weightSum).toFixed(4)),
    Number((gSum / weightSum).toFixed(4)),
    Number((bSum / weightSum).toFixed(4)),
  ];
}

export function resampleRgba(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  mode: MipmapFilterMode = 'box'
): Uint8ClampedArray {
  if (srcW === dstW && srcH === dstH) {
    return new Uint8ClampedArray(src);
  }
  const dst = new Uint8ClampedArray(dstW * dstH * 4);
  if (mode === 'nearest') {
    for (let y = 0; y < dstH; y++) {
      const sy = Math.min(srcH - 1, Math.floor(((y + 0.5) * srcH) / dstH));
      for (let x = 0; x < dstW; x++) {
        const sx = Math.min(srcW - 1, Math.floor(((x + 0.5) * srcW) / dstW));
        const si = (sy * srcW + sx) * 4;
        const di = (y * dstW + x) * 4;
        dst[di] = src[si];
        dst[di + 1] = src[si + 1];
        dst[di + 2] = src[si + 2];
        dst[di + 3] = src[si + 3];
      }
    }
    return dst;
  }

  if (mode === 'box' && dstW <= srcW && dstH <= srcH) {
    const scaleX = srcW / dstW;
    const scaleY = srcH / dstH;
    for (let y = 0; y < dstH; y++) {
      const y0 = Math.floor(y * scaleY);
      const y1 = Math.min(srcH, Math.max(y0 + 1, Math.ceil((y + 1) * scaleY)));
      for (let x = 0; x < dstW; x++) {
        const x0 = Math.floor(x * scaleX);
        const x1 = Math.min(srcW, Math.max(x0 + 1, Math.ceil((x + 1) * scaleX)));
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        let count = 0;
        let alphaWeight = 0;
        for (let sy = y0; sy < y1; sy++) {
          for (let sx = x0; sx < x1; sx++) {
            const si = (sy * srcW + sx) * 4;
            const pa = src[si + 3];
            // Alpha-weighted RGB averaging avoids dark fringes on transparent sprites
            r += src[si] * pa;
            g += src[si + 1] * pa;
            b += src[si + 2] * pa;
            a += pa;
            alphaWeight += pa;
            count += 1;
          }
        }
        const di = (y * dstW + x) * 4;
        if (alphaWeight > 0) {
          dst[di] = Math.round(r / alphaWeight);
          dst[di + 1] = Math.round(g / alphaWeight);
          dst[di + 2] = Math.round(b / alphaWeight);
        }
        dst[di + 3] = Math.round(a / Math.max(1, count));
      }
    }
    return dst;
  }

  // Alpha-weighted bilinear resampling prevents dark/white halos around transparent edges
  for (let y = 0; y < dstH; y++) {
    const gy = ((y + 0.5) * srcH) / dstH - 0.5;
    const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(gy)));
    const y1 = Math.max(0, Math.min(srcH - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, gy - y0));
    for (let x = 0; x < dstW; x++) {
      const gx = ((x + 0.5) * srcW) / dstW - 0.5;
      const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(gx)));
      const x1 = Math.max(0, Math.min(srcW - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, gx - x0));
      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const a00 = src[i00 + 3];
      const a10 = src[i10 + 3];
      const a01 = src[i01 + 3];
      const a11 = src[i11 + 3];
      const alphaSum = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      const di = (y * dstW + x) * 4;

      if (alphaSum > 0.0001) {
        const wa00 = a00 * w00;
        const wa10 = a10 * w10;
        const wa01 = a01 * w01;
        const wa11 = a11 * w11;
        dst[di] = Math.round((src[i00] * wa00 + src[i10] * wa10 + src[i01] * wa01 + src[i11] * wa11) / alphaSum);
        dst[di + 1] = Math.round((src[i00 + 1] * wa00 + src[i10 + 1] * wa10 + src[i01 + 1] * wa01 + src[i11 + 1] * wa11) / alphaSum);
        dst[di + 2] = Math.round((src[i00 + 2] * wa00 + src[i10 + 2] * wa10 + src[i01 + 2] * wa01 + src[i11 + 2] * wa11) / alphaSum);
      } else {
        dst[di] = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11);
        dst[di + 1] = Math.round(src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11);
        dst[di + 2] = Math.round(src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11);
      }
      dst[di + 3] = Math.round(alphaSum);
    }
  }
  return dst;
}

/**
 * Propagates RGB values from visible pixels (alpha > 0) into adjacent fully
 * transparent pixels (alpha === 0). Leaves alpha and all visible pixels untouched.
 * Eliminates dark/white fringe halos during mipmapping, bilinear filtering, and DXT compression.
 */
export function bleedAlphaColors(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  iterations = 4
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const pxCount = width * height;
  if (pxCount === 0 || out.length < pxCount * 4) return out;

  // Quick exit if no transparent or no visible pixels
  let hasZero = false;
  let hasVisible = false;
  for (let i = 3; i < pxCount * 4; i += 4) {
    if (out[i] === 0) hasZero = true;
    else hasVisible = true;
    if (hasZero && hasVisible) break;
  }
  if (!hasZero || !hasVisible) return out;

  const filled = new Uint8Array(pxCount);
  for (let i = 0; i < pxCount; i++) {
    if (out[i * 4 + 3] > 0) filled[i] = 1;
  }
  const nextFilled = new Uint8Array(filled);
  const temp = new Uint8ClampedArray(out);
  const maxPass = Math.max(1, Math.min(16, Math.round(iterations)));

  for (let pass = 0; pass < maxPass; pass++) {
    let changed = false;
    for (let y = 0; y < height; y++) {
      const yMin = y > 0 ? y - 1 : 0;
      const yMax = y < height - 1 ? y + 1 : height - 1;
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (filled[idx]) continue;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let n = 0;
        const xMin = x > 0 ? x - 1 : 0;
        const xMax = x < width - 1 ? x + 1 : width - 1;
        for (let ny = yMin; ny <= yMax; ny++) {
          for (let nx = xMin; nx <= xMax; nx++) {
            const ni = ny * width + nx;
            if (!filled[ni]) continue;
            const np = ni * 4;
            rSum += out[np];
            gSum += out[np + 1];
            bSum += out[np + 2];
            n += 1;
          }
        }
        if (n > 0) {
          const p = idx * 4;
          temp[p] = Math.round(rSum / n);
          temp[p + 1] = Math.round(gSum / n);
          temp[p + 2] = Math.round(bSum / n);
          temp[p + 3] = 0;
          nextFilled[idx] = 1;
          changed = true;
        }
      }
    }
    if (!changed) break;
    out.set(temp);
    filled.set(nextFilled);
  }

  return out;
}

/**
 * Renormalizes tangent-space normal map pixels so vector length stays 1.0
 * after downsampling/filtering. Preserves the alpha channel (e.g. height/gloss).
 */
export function normalizeNormalMapRgba(rgba: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  for (let i = 0; i < out.length; i += 4) {
    const nx = out[i] / 127.5 - 1;
    const ny = out[i + 1] / 127.5 - 1;
    const nz = out[i + 2] / 127.5 - 1;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-4) {
      out[i] = 128;
      out[i + 1] = 128;
      out[i + 2] = 255;
    } else {
      out[i] = Math.max(0, Math.min(255, Math.round((nx / len) * 127.5 + 127.5)));
      out[i + 1] = Math.max(0, Math.min(255, Math.round((ny / len) * 127.5 + 127.5)));
      out[i + 2] = Math.max(0, Math.min(255, Math.round((nz / len) * 127.5 + 127.5)));
    }
  }
  return out;
}

export function generateMipmapChain(
  baseRgba: Uint8ClampedArray,
  width: number,
  height: number,
  mipmapCount: number,
  filter: MipmapFilterMode = 'box',
  overrides?: Record<number, Uint8ClampedArray>,
  normalizeNormals = false
): Uint8ClampedArray[] {
  const levels: Uint8ClampedArray[] = [];
  for (let lvl = 0; lvl < mipmapCount; lvl++) {
    const dim = computeMipmapSize(width, height, lvl);
    const expectedLen = dim.width * dim.height * 4;
    const custom = overrides?.[lvl];
    if (custom && custom.length === expectedLen) {
      levels.push(new Uint8ClampedArray(custom));
    } else if (lvl === 0) {
      levels.push(new Uint8ClampedArray(baseRgba));
    } else {
      const prevDim = computeMipmapSize(width, height, lvl - 1);
      const down = resampleRgba(levels[lvl - 1], prevDim.width, prevDim.height, dim.width, dim.height, filter);
      levels.push(normalizeNormals ? normalizeNormalMapRgba(down) : down);
    }
  }
  return levels;
}

// ---------- RGB565 & DXT1 / DXT3 / DXT5 Codec ----------

function packRgb565(r: number, g: number, b: number): number {
  const r5 = Math.round((Math.max(0, Math.min(255, r)) * 31) / 255);
  const g6 = Math.round((Math.max(0, Math.min(255, g)) * 63) / 255);
  const b5 = Math.round((Math.max(0, Math.min(255, b)) * 31) / 255);
  return (r5 << 11) | (g6 << 5) | b5;
}

function unpackRgb565(value: number): [number, number, number] {
  const r5 = (value >> 11) & 0x1f;
  const g6 = (value >> 5) & 0x3f;
  const b5 = value & 0x1f;
  return [
    (r5 << 3) | (r5 >> 2),
    (g6 << 2) | (g6 >> 4),
    (b5 << 3) | (b5 >> 2),
  ];
}

function perceptualColorDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Weighted RGB sensitivity matching human eye luminance response (green sharpest)
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
}

function encodeDxtColorBlock(
  pixels: Uint8ClampedArray,
  out: Uint8Array,
  offset: number,
  oneBitAlpha: boolean
): void {
  // Collect visible pixels: skip a < 128 for DXT1α, and skip a === 0 for DXT3/DXT5
  // so garbage RGB hidden inside fully transparent regions never pollutes the palette.
  let hasTransparent = false;
  const visIdx: number[] = [];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let minR = 255;
  let minG = 255;
  let minB = 255;
  let maxR = 0;
  let maxG = 0;
  let maxB = 0;

  for (let i = 0; i < 16; i++) {
    const p = i * 4;
    const a = pixels[p + 3];
    if (oneBitAlpha && a < 128) {
      hasTransparent = true;
      continue;
    }
    if (!oneBitAlpha && a === 0) {
      continue;
    }
    const r = pixels[p];
    const g = pixels[p + 1];
    const b = pixels[p + 2];
    visIdx.push(i);
    sumR += r;
    sumG += g;
    sumB += b;
    if (r < minR) minR = r;
    if (g < minG) minG = g;
    if (b < minB) minB = b;
    if (r > maxR) maxR = r;
    if (g > maxG) maxG = g;
    if (b > maxB) maxB = b;
  }

  if (visIdx.length === 0) {
    if (oneBitAlpha) {
      // Fully transparent block in DXT1 alpha mode
      out[offset] = 0;
      out[offset + 1] = 0;
      out[offset + 2] = 0;
      out[offset + 3] = 0;
      out[offset + 4] = 0xff;
      out[offset + 5] = 0xff;
      out[offset + 6] = 0xff;
      out[offset + 7] = 0xff;
      return;
    }
    // DXT3/DXT5 fully transparent block: fall back to raw pixel RGB
    for (let i = 0; i < 16; i++) {
      const p = i * 4;
      const r = pixels[p];
      const g = pixels[p + 1];
      const b = pixels[p + 2];
      visIdx.push(i);
      sumR += r;
      sumG += g;
      sumB += b;
      if (r < minR) minR = r;
      if (g < minG) minG = g;
      if (b < minB) minB = b;
      if (r > maxR) maxR = r;
      if (g > maxG) maxG = g;
      if (b > maxB) maxB = b;
    }
  }

  let end0R = maxR;
  let end0G = maxG;
  let end0B = maxB;
  let end1R = minR;
  let end1G = minG;
  let end1B = minB;

  // Principal-axis (PCA via covariance power iteration) endpoint selection avoids
  // magenta/black hue shifts on contrasting blocks (e.g. red + blue edges).
  if (visIdx.length > 1 && (maxR !== minR || maxG !== minG || maxB !== minB)) {
    const count = visIdx.length;
    const mR = sumR / count;
    const mG = sumG / count;
    const mB = sumB / count;
    let cRR = 0, cRG = 0, cRB = 0, cGG = 0, cGB = 0, cBB = 0;
    for (let k = 0; k < count; k++) {
      const p = visIdx[k] * 4;
      const dR = pixels[p] - mR;
      const dG = pixels[p + 1] - mG;
      const dB = pixels[p + 2] - mB;
      cRR += dR * dR;
      cRG += dR * dG;
      cRB += dR * dB;
      cGG += dG * dG;
      cGB += dG * dB;
      cBB += dB * dB;
    }

    // Seed with the visible pixel farthest from the mean so power iteration
    // can never start orthogonal to the true principal axis (e.g. red vs blue).
    let ax = 0;
    let ay = 0;
    let az = 0;
    let bestDistSq = -1;
    for (let k = 0; k < count; k++) {
      const p = visIdx[k] * 4;
      const dR = pixels[p] - mR;
      const dG = pixels[p + 1] - mG;
      const dB = pixels[p + 2] - mB;
      const d2 = dR * dR + dG * dG + dB * dB;
      if (d2 > bestDistSq) {
        bestDistSq = d2;
        ax = dR;
        ay = dG;
        az = dB;
      }
    }
    const len = Math.hypot(ax, ay, az);
    if (len > 1e-6) {
      ax /= len;
      ay /= len;
      az /= len;
      for (let it = 0; it < 6; it++) {
        const nx = cRR * ax + cRG * ay + cRB * az;
        const ny = cRG * ax + cGG * ay + cGB * az;
        const nz = cRB * ax + cGB * ay + cBB * az;
        const nLen = Math.hypot(nx, ny, nz);
        if (nLen < 1e-6) break;
        ax = nx / nLen;
        ay = ny / nLen;
        az = nz / nLen;
      }

      let minProj = Infinity;
      let maxProj = -Infinity;
      for (let k = 0; k < count; k++) {
        const p = visIdx[k] * 4;
        const proj = (pixels[p] - mR) * ax + (pixels[p + 1] - mG) * ay + (pixels[p + 2] - mB) * az;
        if (proj < minProj) {
          minProj = proj;
          end1R = pixels[p];
          end1G = pixels[p + 1];
          end1B = pixels[p + 2];
        }
        if (proj > maxProj) {
          maxProj = proj;
          end0R = pixels[p];
          end0G = pixels[p + 1];
          end0B = pixels[p + 2];
        }
      }
    }
  }

  let c0 = packRgb565(end0R, end0G, end0B);
  let c1 = packRgb565(end1R, end1G, end1B);

  if (oneBitAlpha && hasTransparent) {
    if (c0 > c1) {
      const tmp = c0;
      c0 = c1;
      c1 = tmp;
    }
  } else if (c0 < c1) {
    const tmp = c0;
    c0 = c1;
    c1 = tmp;
  } else if (c0 === c1 && !oneBitAlpha) {
    // Guarantee strict 4-color mode (c0 > c1) so DXT1 never creates accidental transparent holes
    if (c0 > 0) c1 = c0 - 1;
    else c0 = 1;
  }

  out[offset] = c0 & 0xff;
  out[offset + 1] = (c0 >> 8) & 0xff;
  out[offset + 2] = c1 & 0xff;
  out[offset + 3] = (c1 >> 8) & 0xff;

  const p0 = unpackRgb565(c0);
  const p1 = unpackRgb565(c1);
  const palette: Array<[number, number, number]> =
    c0 > c1
      ? [
          p0,
          p1,
          [
            Math.round((2 * p0[0] + p1[0]) / 3),
            Math.round((2 * p0[1] + p1[1]) / 3),
            Math.round((2 * p0[2] + p1[2]) / 3),
          ],
          [
            Math.round((p0[0] + 2 * p1[0]) / 3),
            Math.round((p0[1] + 2 * p1[1]) / 3),
            Math.round((p0[2] + 2 * p1[2]) / 3),
          ],
        ]
      : [
          p0,
          p1,
          [
            (p0[0] + p1[0]) >> 1,
            (p0[1] + p1[1]) >> 1,
            (p0[2] + p1[2]) >> 1,
          ],
          [0, 0, 0],
        ];

  let indices = 0;
  const searchCount = c0 > c1 ? 4 : 3;
  for (let i = 0; i < 16; i++) {
    const pi = i * 4;
    let bestIdx = 0;
    if (oneBitAlpha && c0 <= c1 && pixels[pi + 3] < 128) {
      bestIdx = 3;
    } else {
      const r = pixels[pi];
      const g = pixels[pi + 1];
      const b = pixels[pi + 2];
      let bestDist = Infinity;
      for (let k = 0; k < searchCount; k++) {
        const d = perceptualColorDistSq(r, g, b, palette[k][0], palette[k][1], palette[k][2]);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = k;
        }
      }
    }
    indices |= (bestIdx & 3) << (i * 2);
  }

  out[offset + 4] = indices & 0xff;
  out[offset + 5] = (indices >>> 8) & 0xff;
  out[offset + 6] = (indices >>> 16) & 0xff;
  out[offset + 7] = (indices >>> 24) & 0xff;
}

function encodeDxt5AlphaBlock(
  pixels: Uint8ClampedArray,
  out: Uint8Array,
  offset: number
): void {
  let minA = 255;
  let maxA = 0;
  for (let i = 0; i < 16; i++) {
    const a = pixels[i * 4 + 3];
    if (a < minA) minA = a;
    if (a > maxA) maxA = a;
  }

  const a0 = maxA;
  const a1 = minA;
  out[offset] = a0;
  out[offset + 1] = a1;

  const alphaPalette: number[] = [a0, a1];
  if (a0 > a1) {
    for (let k = 1; k <= 6; k++) {
      alphaPalette.push(Math.round(((7 - k) * a0 + k * a1) / 7));
    }
  } else {
    for (let k = 1; k <= 4; k++) {
      alphaPalette.push(Math.round(((5 - k) * a0 + k * a1) / 5));
    }
    alphaPalette.push(0, 255);
  }

  // Pack 16 × 3-bit indices into 6 bytes (little-endian 48-bit integer)
  let bits = 0n;
  for (let i = 0; i < 16; i++) {
    const a = pixels[i * 4 + 3];
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let k = 0; k < 8; k++) {
      const diff = Math.abs(a - alphaPalette[k]);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = k;
      }
    }
    bits |= BigInt(bestIdx & 7) << BigInt(i * 3);
  }
  for (let b = 0; b < 6; b++) {
    out[offset + 2 + b] = Number((bits >> BigInt(b * 8)) & 0xffn);
  }
}

function encodeDxt3AlphaBlock(
  pixels: Uint8ClampedArray,
  out: Uint8Array,
  offset: number
): void {
  for (let row = 0; row < 4; row++) {
    const i0 = row * 4;
    const q0 = Math.round((pixels[i0 * 4 + 3] * 15) / 255) & 0xf;
    const q1 = Math.round((pixels[(i0 + 1) * 4 + 3] * 15) / 255) & 0xf;
    const q2 = Math.round((pixels[(i0 + 2) * 4 + 3] * 15) / 255) & 0xf;
    const q3 = Math.round((pixels[(i0 + 3) * 4 + 3] * 15) / 255) & 0xf;
    out[offset + row * 2] = q0 | (q1 << 4);
    out[offset + row * 2 + 1] = q2 | (q3 << 4);
  }
}

function extractBlock(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  bx: number,
  by: number,
  blockBuf: Uint8ClampedArray
): void {
  for (let py = 0; py < 4; py++) {
    const sy = Math.min(height - 1, by * 4 + py);
    for (let px = 0; px < 4; px++) {
      const sx = Math.min(width - 1, bx * 4 + px);
      const si = (sy * width + sx) * 4;
      const di = (py * 4 + px) * 4;
      blockBuf[di] = rgba[si];
      blockBuf[di + 1] = rgba[si + 1];
      blockBuf[di + 2] = rgba[si + 2];
      blockBuf[di + 3] = rgba[si + 3];
    }
  }
}

export function encodePixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  format: VtfImageFormat
): Uint8Array {
  const byteSize = computeImageByteSize(width, height, format);
  const out = new Uint8Array(byteSize);
  const pxCount = width * height;

  switch (format) {
    case VtfImageFormat.RGBA8888:
      out.set(rgba.subarray(0, pxCount * 4));
      return out;
    case VtfImageFormat.ABGR8888:
      for (let i = 0; i < pxCount * 4; i += 4) {
        out[i] = rgba[i + 3];
        out[i + 1] = rgba[i + 2];
        out[i + 2] = rgba[i + 1];
        out[i + 3] = rgba[i];
      }
      return out;
    case VtfImageFormat.BGRA8888:
      for (let i = 0; i < pxCount * 4; i += 4) {
        out[i] = rgba[i + 2];
        out[i + 1] = rgba[i + 1];
        out[i + 2] = rgba[i];
        out[i + 3] = rgba[i + 3];
      }
      return out;
    case VtfImageFormat.BGRX8888:
      for (let i = 0; i < pxCount * 4; i += 4) {
        out[i] = rgba[i + 2];
        out[i + 1] = rgba[i + 1];
        out[i + 2] = rgba[i];
        out[i + 3] = 255;
      }
      return out;
    case VtfImageFormat.RGB888:
      for (let i = 0, o = 0; i < pxCount * 4; i += 4, o += 3) {
        out[o] = rgba[i];
        out[o + 1] = rgba[i + 1];
        out[o + 2] = rgba[i + 2];
      }
      return out;
    case VtfImageFormat.BGR888:
      for (let i = 0, o = 0; i < pxCount * 4; i += 4, o += 3) {
        out[o] = rgba[i + 2];
        out[o + 1] = rgba[i + 1];
        out[o + 2] = rgba[i];
      }
      return out;
    case VtfImageFormat.RGB565:
      for (let i = 0, o = 0; i < pxCount * 4; i += 4, o += 2) {
        const v = packRgb565(rgba[i], rgba[i + 1], rgba[i + 2]);
        out[o] = v & 0xff;
        out[o + 1] = (v >> 8) & 0xff;
      }
      return out;
    case VtfImageFormat.I8:
      for (let i = 0, o = 0; i < pxCount * 4; i += 4, o += 1) {
        out[o] = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
      }
      return out;
    case VtfImageFormat.IA88:
      for (let i = 0, o = 0; i < pxCount * 4; i += 4, o += 2) {
        out[o] = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
        out[o + 1] = rgba[i + 3];
      }
      return out;
    case VtfImageFormat.A8:
      for (let i = 0, o = 0; i < pxCount * 4; i += 4, o += 1) {
        out[o] = rgba[i + 3];
      }
      return out;
    case VtfImageFormat.DXT1:
    case VtfImageFormat.DXT1_ONEBITALPHA: {
      const blocksX = Math.max(1, Math.ceil(width / 4));
      const blocksY = Math.max(1, Math.ceil(height / 4));
      const blockBuf = new Uint8ClampedArray(64);
      const oneBit = format === VtfImageFormat.DXT1_ONEBITALPHA;
      let offset = 0;
      for (let by = 0; by < blocksY; by++) {
        for (let bx = 0; bx < blocksX; bx++) {
          extractBlock(rgba, width, height, bx, by, blockBuf);
          encodeDxtColorBlock(blockBuf, out, offset, oneBit);
          offset += 8;
        }
      }
      return out;
    }
    case VtfImageFormat.DXT3: {
      const blocksX = Math.max(1, Math.ceil(width / 4));
      const blocksY = Math.max(1, Math.ceil(height / 4));
      const blockBuf = new Uint8ClampedArray(64);
      let offset = 0;
      for (let by = 0; by < blocksY; by++) {
        for (let bx = 0; bx < blocksX; bx++) {
          extractBlock(rgba, width, height, bx, by, blockBuf);
          encodeDxt3AlphaBlock(blockBuf, out, offset);
          encodeDxtColorBlock(blockBuf, out, offset + 8, false);
          offset += 16;
        }
      }
      return out;
    }
    case VtfImageFormat.DXT5: {
      const blocksX = Math.max(1, Math.ceil(width / 4));
      const blocksY = Math.max(1, Math.ceil(height / 4));
      const blockBuf = new Uint8ClampedArray(64);
      let offset = 0;
      for (let by = 0; by < blocksY; by++) {
        for (let bx = 0; bx < blocksX; bx++) {
          extractBlock(rgba, width, height, bx, by, blockBuf);
          encodeDxt5AlphaBlock(blockBuf, out, offset);
          encodeDxtColorBlock(blockBuf, out, offset + 8, false);
          offset += 16;
        }
      }
      return out;
    }
    default:
      throw new Error(`Formato VTF não suportado para gravação (código ${format}).`);
  }
}

function decodeDxtColorBlock(
  src: Uint8Array,
  offset: number,
  outRgb: Uint8ClampedArray,
  outAlpha: Uint8ClampedArray,
  allowOneBitAlpha: boolean
): void {
  const c0 = src[offset] | (src[offset + 1] << 8);
  const c1 = src[offset + 2] | (src[offset + 3] << 8);
  const p0 = unpackRgb565(c0);
  const p1 = unpackRgb565(c1);

  const palette: Array<[number, number, number, number]> =
    c0 > c1 || !allowOneBitAlpha
      ? [
          [p0[0], p0[1], p0[2], 255],
          [p1[0], p1[1], p1[2], 255],
          [
            Math.round((2 * p0[0] + p1[0]) / 3),
            Math.round((2 * p0[1] + p1[1]) / 3),
            Math.round((2 * p0[2] + p1[2]) / 3),
            255,
          ],
          [
            Math.round((p0[0] + 2 * p1[0]) / 3),
            Math.round((p0[1] + 2 * p1[1]) / 3),
            Math.round((p0[2] + 2 * p1[2]) / 3),
            255,
          ],
        ]
      : [
          [p0[0], p0[1], p0[2], 255],
          [p1[0], p1[1], p1[2], 255],
          [(p0[0] + p1[0]) >> 1, (p0[1] + p1[1]) >> 1, (p0[2] + p1[2]) >> 1, 255],
          [0, 0, 0, 0],
        ];

  const indices =
    (src[offset + 4] |
      (src[offset + 5] << 8) |
      (src[offset + 6] << 16) |
      (src[offset + 7] << 24)) >>>
    0;

  for (let i = 0; i < 16; i++) {
    const idx = (indices >>> (i * 2)) & 3;
    const col = palette[idx];
    outRgb[i * 3] = col[0];
    outRgb[i * 3 + 1] = col[1];
    outRgb[i * 3 + 2] = col[2];
    outAlpha[i] = col[3];
  }
}

export function decodePixels(
  src: Uint8Array,
  offset: number,
  width: number,
  height: number,
  format: VtfImageFormat
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const pxCount = width * height;
  const needed = computeImageByteSize(width, height, format);
  if (offset < 0 || offset + needed > src.byteLength) {
    return out;
  }

  switch (format) {
    case VtfImageFormat.RGBA8888:
      out.set(src.subarray(offset, offset + pxCount * 4));
      return out;
    case VtfImageFormat.ABGR8888:
      for (let i = 0; i < pxCount * 4; i += 4) {
        out[i] = src[offset + i + 3];
        out[i + 1] = src[offset + i + 2];
        out[i + 2] = src[offset + i + 1];
        out[i + 3] = src[offset + i];
      }
      return out;
    case VtfImageFormat.ARGB8888:
      for (let i = 0; i < pxCount * 4; i += 4) {
        out[i] = src[offset + i + 1];
        out[i + 1] = src[offset + i + 2];
        out[i + 2] = src[offset + i + 3];
        out[i + 3] = src[offset + i];
      }
      return out;
    case VtfImageFormat.BGRA8888:
      for (let i = 0; i < pxCount * 4; i += 4) {
        out[i] = src[offset + i + 2];
        out[i + 1] = src[offset + i + 1];
        out[i + 2] = src[offset + i];
        out[i + 3] = src[offset + i + 3];
      }
      return out;
    case VtfImageFormat.BGRX8888:
      for (let i = 0; i < pxCount * 4; i += 4) {
        out[i] = src[offset + i + 2];
        out[i + 1] = src[offset + i + 1];
        out[i + 2] = src[offset + i];
        out[i + 3] = 255;
      }
      return out;
    case VtfImageFormat.RGB888:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 3) {
        out[i] = src[s];
        out[i + 1] = src[s + 1];
        out[i + 2] = src[s + 2];
        out[i + 3] = 255;
      }
      return out;
    case VtfImageFormat.RGB888_BLUESCREEN:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 3) {
        const r = src[s];
        const g = src[s + 1];
        const b = src[s + 2];
        out[i] = r;
        out[i + 1] = g;
        out[i + 2] = b;
        out[i + 3] = r === 0 && g === 0 && b === 255 ? 0 : 255;
      }
      return out;
    case VtfImageFormat.BGR888:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 3) {
        out[i] = src[s + 2];
        out[i + 1] = src[s + 1];
        out[i + 2] = src[s];
        out[i + 3] = 255;
      }
      return out;
    case VtfImageFormat.BGR888_BLUESCREEN:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 3) {
        const b = src[s];
        const g = src[s + 1];
        const r = src[s + 2];
        out[i] = r;
        out[i + 1] = g;
        out[i + 2] = b;
        out[i + 3] = r === 0 && g === 0 && b === 255 ? 0 : 255;
      }
      return out;
    case VtfImageFormat.RGB565:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 2) {
        const val = src[s] | (src[s + 1] << 8);
        const [r, g, b] = unpackRgb565(val);
        out[i] = r;
        out[i + 1] = g;
        out[i + 2] = b;
        out[i + 3] = 255;
      }
      return out;
    case VtfImageFormat.BGR565:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 2) {
        const val = src[s] | (src[s + 1] << 8);
        const [b, g, r] = unpackRgb565(val);
        out[i] = r;
        out[i + 1] = g;
        out[i + 2] = b;
        out[i + 3] = 255;
      }
      return out;
    case VtfImageFormat.BGRA4444:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 2) {
        const val = src[s] | (src[s + 1] << 8);
        out[i] = ((val >> 8) & 0xf) * 17;
        out[i + 1] = ((val >> 4) & 0xf) * 17;
        out[i + 2] = (val & 0xf) * 17;
        out[i + 3] = ((val >> 12) & 0xf) * 17;
      }
      return out;
    case VtfImageFormat.BGRA5551:
    case VtfImageFormat.BGRX5551:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 2) {
        const val = src[s] | (src[s + 1] << 8);
        const b5 = val & 0x1f;
        const g5 = (val >> 5) & 0x1f;
        const r5 = (val >> 10) & 0x1f;
        const a1 = format === VtfImageFormat.BGRA5551 ? ((val >> 15) & 1) * 255 : 255;
        out[i] = (r5 << 3) | (r5 >> 2);
        out[i + 1] = (g5 << 3) | (g5 >> 2);
        out[i + 2] = (b5 << 3) | (b5 >> 2);
        out[i + 3] = a1;
      }
      return out;
    case VtfImageFormat.I8:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 1) {
        const lum = src[s];
        out[i] = lum;
        out[i + 1] = lum;
        out[i + 2] = lum;
        out[i + 3] = 255;
      }
      return out;
    case VtfImageFormat.IA88:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 2) {
        const lum = src[s];
        out[i] = lum;
        out[i + 1] = lum;
        out[i + 2] = lum;
        out[i + 3] = src[s + 1];
      }
      return out;
    case VtfImageFormat.A8:
      for (let i = 0, s = offset; i < pxCount * 4; i += 4, s += 1) {
        out[i] = 255;
        out[i + 1] = 255;
        out[i + 2] = 255;
        out[i + 3] = src[s];
      }
      return out;
    case VtfImageFormat.DXT1:
    case VtfImageFormat.DXT1_ONEBITALPHA: {
      const blocksX = Math.max(1, Math.ceil(width / 4));
      const blocksY = Math.max(1, Math.ceil(height / 4));
      const rgb = new Uint8ClampedArray(48);
      const alpha = new Uint8ClampedArray(16);
      let cursor = offset;
      for (let by = 0; by < blocksY; by++) {
        for (let bx = 0; bx < blocksX; bx++) {
          decodeDxtColorBlock(src, cursor, rgb, alpha, true);
          for (let py = 0; py < 4; py++) {
            const dy = by * 4 + py;
            if (dy >= height) continue;
            for (let px = 0; px < 4; px++) {
              const dx = bx * 4 + px;
              if (dx >= width) continue;
              const bi = py * 4 + px;
              const di = (dy * width + dx) * 4;
              out[di] = rgb[bi * 3];
              out[di + 1] = rgb[bi * 3 + 1];
              out[di + 2] = rgb[bi * 3 + 2];
              out[di + 3] = alpha[bi];
            }
          }
          cursor += 8;
        }
      }
      return out;
    }
    case VtfImageFormat.DXT3: {
      const blocksX = Math.max(1, Math.ceil(width / 4));
      const blocksY = Math.max(1, Math.ceil(height / 4));
      const rgb = new Uint8ClampedArray(48);
      const unusedAlpha = new Uint8ClampedArray(16);
      let cursor = offset;
      for (let by = 0; by < blocksY; by++) {
        for (let bx = 0; bx < blocksX; bx++) {
          decodeDxtColorBlock(src, cursor + 8, rgb, unusedAlpha, false);
          for (let py = 0; py < 4; py++) {
            const dy = by * 4 + py;
            if (dy >= height) continue;
            const lo = src[cursor + py * 2];
            const hi = src[cursor + py * 2 + 1];
            const alphas = [
              (lo & 0xf) * 17,
              ((lo >> 4) & 0xf) * 17,
              (hi & 0xf) * 17,
              ((hi >> 4) & 0xf) * 17,
            ];
            for (let px = 0; px < 4; px++) {
              const dx = bx * 4 + px;
              if (dx >= width) continue;
              const bi = py * 4 + px;
              const di = (dy * width + dx) * 4;
              out[di] = rgb[bi * 3];
              out[di + 1] = rgb[bi * 3 + 1];
              out[di + 2] = rgb[bi * 3 + 2];
              out[di + 3] = alphas[px];
            }
          }
          cursor += 16;
        }
      }
      return out;
    }
    case VtfImageFormat.DXT5: {
      const blocksX = Math.max(1, Math.ceil(width / 4));
      const blocksY = Math.max(1, Math.ceil(height / 4));
      const rgb = new Uint8ClampedArray(48);
      const unusedAlpha = new Uint8ClampedArray(16);
      const alphaPalette = new Uint8ClampedArray(8);
      let cursor = offset;
      for (let by = 0; by < blocksY; by++) {
        for (let bx = 0; bx < blocksX; bx++) {
          const a0 = src[cursor];
          const a1 = src[cursor + 1];
          alphaPalette[0] = a0;
          alphaPalette[1] = a1;
          if (a0 > a1) {
            for (let k = 1; k <= 6; k++) {
              alphaPalette[k + 1] = Math.round(((7 - k) * a0 + k * a1) / 7);
            }
          } else {
            for (let k = 1; k <= 4; k++) {
              alphaPalette[k + 1] = Math.round(((5 - k) * a0 + k * a1) / 5);
            }
            alphaPalette[6] = 0;
            alphaPalette[7] = 255;
          }
          let bits = 0n;
          for (let b = 0; b < 6; b++) {
            bits |= BigInt(src[cursor + 2 + b]) << BigInt(b * 8);
          }

          decodeDxtColorBlock(src, cursor + 8, rgb, unusedAlpha, false);
          for (let py = 0; py < 4; py++) {
            const dy = by * 4 + py;
            if (dy >= height) continue;
            for (let px = 0; px < 4; px++) {
              const dx = bx * 4 + px;
              if (dx >= width) continue;
              const bi = py * 4 + px;
              const aIdx = Number((bits >> BigInt(bi * 3)) & 7n);
              const di = (dy * width + dx) * 4;
              out[di] = rgb[bi * 3];
              out[di + 1] = rgb[bi * 3 + 1];
              out[di + 2] = rgb[bi * 3 + 2];
              out[di + 3] = alphaPalette[aIdx];
            }
          }
          cursor += 16;
        }
      }
      return out;
    }
    default:
      return out;
  }
}

// ---------- VTF Encoder & Decoder ----------

export function encodeVtf(options: EncodeVtfOptions): Uint8Array {
  const version: VtfVersionString = options.version ?? '7.2';
  const minor = parseMinorVersion(version);
  const width = nearestPowerOfTwo(options.width, 16, MAX_VTF_DIMENSION);
  const height = nearestPowerOfTwo(options.height, 16, MAX_VTF_DIMENSION);
  const format = options.format;
  // Team Fortress 2 / classic VTFEdit (VTFLib) expect DXT1 (13) + TEXTUREFLAGS_ONEBITALPHA on disk
  const serializedFormat =
    format === VtfImageFormat.DXT1_ONEBITALPHA ? VtfImageFormat.DXT1 : format;
  if (!options.frames || options.frames.length === 0) {
    throw new Error('Nenhum quadro disponível para codificar o arquivo VTF.');
  }
  const frameCount = Math.max(1, Math.min(MAX_VTF_FRAMES, options.frames.length));
  const useMipmaps =
    options.generateMipmaps !== undefined
      ? options.generateMipmaps
      : (options.flags & VTF_FLAGS.NOMIP) === 0;
  const fullMipCount = useMipmaps ? computeMipmapCount(width, height) : 1;
  const mipmapCount = options.maxMipmapCount
    ? Math.max(1, Math.min(fullMipCount, options.maxMipmapCount))
    : fullMipCount;
  const includeLowRes = options.includeLowRes !== false;
  const lowResDim = computeLowResDimensions(width, height);
  const lowResFormat = includeLowRes ? VtfImageFormat.DXT1 : VtfImageFormat.NONE;

  // Validate frame dimensions explicitly instead of silently writing blank pixels
  const expectedPxLen = width * height * 4;
  let hasTranslucentAlpha = false;
  for (let f = 0; f < frameCount; f++) {
    const rgba = options.frames[f].rgba;
    if (!rgba || rgba.length !== expectedPxLen) {
      throw new Error(
        `Dimensão inconsistente no quadro ${f + 1}: esperado ${width}×${height} (${expectedPxLen} bytes), recebido ${rgba?.length ?? 0} bytes.`
      );
    }
    if (!hasTranslucentAlpha) {
      for (let i = 3; i < rgba.length; i += 4) {
        if (rgba[i] < 255) {
          hasTranslucentAlpha = true;
          break;
        }
      }
    }
  }

  let flags = options.flags >>> 0;
  if (mipmapCount <= 1) {
    flags |= VTF_FLAGS.NOMIP;
  } else {
    flags &= ~VTF_FLAGS.NOMIP;
  }
  const formatInfo = VTF_FORMAT_MAP.get(format);
  if (format === VtfImageFormat.DXT1_ONEBITALPHA) {
    flags |= VTF_FLAGS.ONEBITALPHA;
    flags &= ~VTF_FLAGS.EIGHTBITALPHA;
  } else if (formatInfo && !formatInfo.hasAlpha) {
    flags &= ~(VTF_FLAGS.ONEBITALPHA | VTF_FLAGS.EIGHTBITALPHA);
  } else if (formatInfo && formatInfo.hasAlpha && hasTranslucentAlpha) {
    if ((flags & VTF_FLAGS.ONEBITALPHA) === 0) {
      flags |= VTF_FLAGS.EIGHTBITALPHA;
    }
  }

  const firstFrame = Math.max(0, Math.min(frameCount - 1, options.firstFrame ?? 0));
  const rawReflectivity =
    options.reflectivity ?? computeAverageReflectivity(options.frames[0].rgba);
  const reflectivity: [number, number, number] = [
    Number.isFinite(rawReflectivity[0]) ? Math.max(0, Math.min(1, rawReflectivity[0])) : 0.5,
    Number.isFinite(rawReflectivity[1]) ? Math.max(0, Math.min(1, rawReflectivity[1])) : 0.5,
    Number.isFinite(rawReflectivity[2]) ? Math.max(0, Math.min(1, rawReflectivity[2])) : 0.5,
  ];
  const bumpmapScale = Number.isFinite(options.bumpmapScale) ? Number(options.bumpmapScale) : 1.0;

  // Build mip chains per frame (index 0 = full res, mipmapCount-1 = smallest)
  const isNormalMap = (flags & VTF_FLAGS.NORMAL) !== 0;
  const shouldNormalizeNormals = options.normalizeNormalMips ?? isNormalMap;
  const shouldBleedAlpha = Boolean(options.bleedAlpha) && !isNormalMap && hasTranslucentAlpha;
  const mipFilter: MipmapFilterMode = options.mipmapFilter ?? 'box';
  const frameMipChains: Uint8ClampedArray[][] = [];
  for (let f = 0; f < frameCount; f++) {
    const srcFrame = options.frames[f];
    const baseRgba = shouldBleedAlpha ? bleedAlphaColors(srcFrame.rgba, width, height, 4) : srcFrame.rgba;
    frameMipChains.push(
      generateMipmapChain(
        baseRgba,
        width,
        height,
        mipmapCount,
        mipFilter,
        srcFrame.mipOverrides,
        shouldNormalizeNormals
      )
    );
  }

  // Low-res thumbnail (DXT1, <= 16x16)
  const lowResBytes = includeLowRes
    ? encodePixels(
        resampleRgba(frameMipChains[0][0], width, height, lowResDim.width, lowResDim.height, 'box'),
        lowResDim.width,
        lowResDim.height,
        VtfImageFormat.DXT1
      )
    : new Uint8Array(0);

  // Encode high-res data in Valve order: smallest mip -> largest mip, frames 0..N-1
  const highResChunks: Uint8Array[] = [];
  let highResTotal = 0;
  for (let lvl = mipmapCount - 1; lvl >= 0; lvl--) {
    const dim = computeMipmapSize(width, height, lvl);
    for (let f = 0; f < frameCount; f++) {
      const encoded = encodePixels(frameMipChains[f][lvl], dim.width, dim.height, format);
      highResChunks.push(encoded);
      highResTotal += encoded.byteLength;
    }
  }

  const numResources = minor >= 3 ? (includeLowRes ? 2 : 1) : 0;
  const headerSize = minor <= 1 ? 64 : 80 + numResources * 8;
  const lowResOffset = headerSize;
  const highResOffset = headerSize + lowResBytes.byteLength;
  const totalSize = highResOffset + highResTotal;

  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  // Signature "VTF\0"
  out[0] = VTF_SIGNATURE[0];
  out[1] = VTF_SIGNATURE[1];
  out[2] = VTF_SIGNATURE[2];
  out[3] = VTF_SIGNATURE[3];

  view.setUint32(0x04, 7, true);
  view.setUint32(0x08, minor, true);
  view.setUint32(0x0c, headerSize, true);
  view.setUint16(0x10, width, true);
  view.setUint16(0x12, height, true);
  view.setUint32(0x14, flags, true);
  view.setUint16(0x18, frameCount, true);
  view.setUint16(0x1a, firstFrame, true);
  // 0x1c..0x1f padding0
  view.setFloat32(0x20, reflectivity[0], true);
  view.setFloat32(0x24, reflectivity[1], true);
  view.setFloat32(0x28, reflectivity[2], true);
  // 0x2c..0x2f padding1
  view.setFloat32(0x30, bumpmapScale, true);
  view.setInt32(0x34, serializedFormat, true);
  view.setUint8(0x38, mipmapCount);
  view.setInt32(0x39, lowResFormat, true);
  view.setUint8(0x3d, includeLowRes ? lowResDim.width : 0);
  view.setUint8(0x3e, includeLowRes ? lowResDim.height : 0);

  if (minor >= 2) {
    view.setUint16(0x3f, 1, true); // depth = 1
  }
  if (minor >= 3) {
    view.setUint32(0x44, numResources, true);
    let entryOffset = 0x50;
    if (includeLowRes) {
      out[entryOffset] = 0x01;
      out[entryOffset + 1] = 0x00;
      out[entryOffset + 2] = 0x00;
      out[entryOffset + 3] = 0x00;
      view.setUint32(entryOffset + 4, lowResOffset, true);
      entryOffset += 8;
    }
    out[entryOffset] = 0x30;
    out[entryOffset + 1] = 0x00;
    out[entryOffset + 2] = 0x00;
    out[entryOffset + 3] = 0x00;
    view.setUint32(entryOffset + 4, highResOffset, true);
  }

  if (lowResBytes.byteLength > 0) {
    out.set(lowResBytes, lowResOffset);
  }

  let cursor = highResOffset;
  for (const chunk of highResChunks) {
    out.set(chunk, cursor);
    cursor += chunk.byteLength;
  }

  return out;
}

function resourceTagToLabel(b0: number, b1: number, b2: number): string {
  if (b0 === 0x01 && b1 === 0x00 && b2 === 0x00) return 'LOW_RES';
  if (b0 === 0x30 && b1 === 0x00 && b2 === 0x00) return 'HIGH_RES';
  if (b0 === 0x10 && b1 === 0x00 && b2 === 0x00) return 'PARTICLE_SHEET';
  const ascii = [b0, b1, b2]
    .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : ''))
    .join('');
  return ascii.length === 3 ? ascii : `0x${b0.toString(16).padStart(2, '0')}`;
}

export function decodeVtf(input: Uint8Array): DecodedVtf {
  if (input.byteLength < 64) {
    throw new Error('Arquivo VTF inválido ou truncado (menor que 64 bytes).');
  }
  if (
    input[0] !== VTF_SIGNATURE[0] ||
    input[1] !== VTF_SIGNATURE[1] ||
    input[2] !== VTF_SIGNATURE[2] ||
    input[3] !== VTF_SIGNATURE[3]
  ) {
    throw new Error('Assinatura inválida: o arquivo não começa com "VTF\\0".');
  }

  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const versionMajor = view.getUint32(0x04, true);
  const versionMinor = view.getUint32(0x08, true);
  if (versionMajor !== 7 || versionMinor > 6) {
    throw new Error(`Versão VTF não suportada: ${versionMajor}.${versionMinor}.`);
  }

  const headerSize = view.getUint32(0x0c, true);
  const width = view.getUint16(0x10, true);
  const height = view.getUint16(0x12, true);
  const flags = view.getUint32(0x14, true);
  const frames = Math.max(1, view.getUint16(0x18, true));
  const firstFrame = view.getUint16(0x1a, true);
  const reflectivity: [number, number, number] = [
    view.getFloat32(0x20, true),
    view.getFloat32(0x24, true),
    view.getFloat32(0x28, true),
  ];
  const bumpmapScale = view.getFloat32(0x30, true);
  const highResFormat = view.getInt32(0x34, true) as VtfImageFormat;
  const mipmapCount = Math.max(1, view.getUint8(0x38));
  const lowResFormat = view.getInt32(0x39, true) as VtfImageFormat;
  const lowResWidth = view.getUint8(0x3d);
  const lowResHeight = view.getUint8(0x3e);
  const depth = versionMinor >= 2 && input.byteLength >= 0x41 ? Math.max(1, view.getUint16(0x3f, true)) : 1;
  const numResources = versionMinor >= 3 && input.byteLength >= 0x48 ? view.getUint32(0x44, true) : 0;

  if (width === 0 || height === 0 || width > 4096 || height > 4096) {
    throw new Error(`Dimensões VTF inválidas: ${width}×${height}.`);
  }
  if (frames * width * height > MAX_VTF_DECODE_PIXELS) {
    throw new Error(`Textura excede o limite seguro de decodificação em memória (${width}×${height}, ${frames} quadros).`);
  }
  if (!VTF_FORMAT_MAP.has(highResFormat) && !EXTRA_DECODE_FORMATS.has(highResFormat)) {
    throw new Error(`Formato interno VTF não suportado (código ${highResFormat}).`);
  }

  const warnings: string[] = [];
  const resources: VtfResourceEntry[] = [];
  let lowResOffset = -1;
  let highResOffset = -1;

  if (versionMinor >= 3 && numResources > 0) {
    const safeCount = Math.min(numResources, 64);
    if (numResources > 64) {
      warnings.push(`Diretório de recursos truncado para 64 entradas (encontrado: ${numResources}).`);
    }
    let dirPos = 0x50;
    for (let i = 0; i < safeCount && dirPos + 8 <= input.byteLength; i++) {
      const b0 = input[dirPos];
      const b1 = input[dirPos + 1];
      const b2 = input[dirPos + 2];
      const rFlags = input[dirPos + 3];
      const offsetOrData = view.getUint32(dirPos + 4, true);
      const tag = resourceTagToLabel(b0, b1, b2);
      resources.push({ tag, tagBytes: [b0, b1, b2], flags: rFlags, offsetOrData });
      const isOffsetEntry = (rFlags & 0x02) === 0;
      if (isOffsetEntry && offsetOrData >= 64 && offsetOrData < input.byteLength) {
        if (tag === 'LOW_RES') lowResOffset = offsetOrData;
        if (tag === 'HIGH_RES') highResOffset = offsetOrData;
      }
      dirPos += 8;
    }
  }

  const minHeader = versionMinor <= 1 ? 64 : 80;
  const fallbackStart =
    headerSize >= minHeader && headerSize < input.byteLength ? headerSize : minHeader;
  const lowResSize =
    lowResFormat !== VtfImageFormat.NONE && lowResWidth > 0 && lowResHeight > 0
      ? computeImageByteSize(lowResWidth, lowResHeight, lowResFormat)
      : 0;

  if (lowResOffset < 0 && lowResSize > 0) {
    lowResOffset = fallbackStart;
  }
  if (highResOffset < 0) {
    highResOffset = fallbackStart + lowResSize;
  }

  let lowResRgba: Uint8ClampedArray | null = null;
  if (
    lowResSize > 0 &&
    lowResOffset >= 0 &&
    lowResOffset + lowResSize <= input.byteLength &&
    (VTF_FORMAT_MAP.has(lowResFormat) || EXTRA_DECODE_FORMATS.has(lowResFormat))
  ) {
    lowResRgba = decodePixels(input, lowResOffset, lowResWidth, lowResHeight, lowResFormat);
  }

  // Determine cubemap face count
  let faceCount = 1;
  if ((flags & VTF_FLAGS.ENVMAP) !== 0) {
    faceCount = versionMinor < 5 ? 7 : 6;
    if (faceCount > 1) {
      warnings.push('Cubemap detectado: exibindo a primeira face (+X) na prévia.');
    }
  }
  if (depth > 1) {
    warnings.push(`Textura volumétrica (depth=${depth}): exibindo a fatia Z=0.`);
  }

  const mips: DecodedVtfMipLevel[] = new Array(mipmapCount);
  let cursor = highResOffset;

  for (let lvl = mipmapCount - 1; lvl >= 0; lvl--) {
    const dim = computeMipmapSize(width, height, lvl);
    const sliceBytes = computeImageByteSize(dim.width, dim.height, highResFormat);
    const decodedFrames: Uint8ClampedArray[] = [];

    for (let f = 0; f < frames; f++) {
      if (cursor + sliceBytes <= input.byteLength) {
        decodedFrames.push(decodePixels(input, cursor, dim.width, dim.height, highResFormat));
      } else {
        warnings.push(`Dados incompletos no mipmap nível ${lvl}, quadro ${f + 1}.`);
        decodedFrames.push(new Uint8ClampedArray(dim.width * dim.height * 4));
      }
      cursor += sliceBytes * faceCount * depth;
    }

    mips[lvl] = {
      level: lvl,
      width: dim.width,
      height: dim.height,
      frames: decodedFrames,
    };
  }

  return {
    header: {
      versionMajor,
      versionMinor,
      versionString: `${versionMajor}.${versionMinor}`,
      headerSize,
      width,
      height,
      flags,
      frames,
      firstFrame,
      reflectivity,
      bumpmapScale,
      highResFormat,
      mipmapCount,
      lowResFormat,
      lowResWidth,
      lowResHeight,
      depth,
      numResources,
      resources,
    },
    mips,
    lowResRgba,
    faceCount,
    warnings,
  };
}

export type VmtShaderKind =
  | 'UnlitGeneric'
  | 'LightmappedGeneric'
  | 'VertexLitGeneric'
  | 'WorldVertexTransition'
  | 'DecalModulate'
  | 'Modulate'
  | 'Sprite'
  | 'Cable';

export interface VmtOptions {
  shader: VmtShaderKind;
  texturePath: string;
  translucent: boolean;
  alphaTest: boolean;
  alphaTestReference?: number;
  noCull: boolean;
  noDecal: boolean;
  ignoreZ: boolean;
  additive: boolean;
  surfaceProp?: string;
  /** Optional Hammer Texture Browser search keywords (comma-separated). */
  keywords?: string;
  /** Optional paired normal/bump map path (e.g. "custom/parede_normal"). */
  bumpMapPath?: string;
  /** Emit "$envmap" "env_cubemap" reflection parameter. */
  envMap?: boolean;
  /** Emit "$selfillum" "1" glowing mask parameter. */
  selfIllum?: boolean;
  /** Emit "$decal" "1" for world decals. */
  decal?: boolean;
  /** Emit "$model" "1" for prop/model materials. */
  model?: boolean;
  /** Emit Portal 2 "%noportal" "1". */
  noPortal?: boolean;
  /** Emit "$phong" "1" (+ exponent/boost) for VertexLitGeneric. */
  phong?: boolean;
  phongExponent?: number;
  phongBoost?: number;
  /** Optional Source "$color2" tint, e.g. "{255 200 120}" or "{1.00 0.80 0.50}". */
  color2?: string;
  /** When > 1, emits an AnimatedTexture proxy matching TF2/Source conventions. */
  animatedFrameCount?: number;
  /** Playback rate in frames per second for AnimatedTexture proxy. */
  animatedFps?: number;
  /** Optional TextureScroll proxy rate (0 disables). */
  scrollRate?: number;
  /** Optional TextureScroll proxy angle in degrees (0..360). */
  scrollAngle?: number;
}

export function normalizeVmtTexturePath(rawPath: string, fallback = 'custom/textura'): string {
  const cleaned = rawPath
    .trim()
    .replace(/\\/g, '/')
    .replace(/\.vtf$/i, '')
    .replace(/^.*\/materials\//i, '')
    .replace(/^materials\//i, '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/')
    .replace(/[^a-zA-Z0-9_\-./]/g, '');
  return cleaned || fallback;
}

export function generateVmtContent(opts: VmtOptions): string {
  const cleanPath = normalizeVmtTexturePath(opts.texturePath, 'custom/meu_spray');

  const lines: string[] = [
    `"${opts.shader}"`,
    '{',
    `\t"$basetexture" "${cleanPath}"`,
  ];
  if (opts.bumpMapPath && opts.bumpMapPath.trim()) {
    const cleanBump = normalizeVmtTexturePath(opts.bumpMapPath, '');
    if (cleanBump) lines.push(`\t"$bumpmap" "${cleanBump}"`);
  }
  if (opts.translucent) lines.push('\t"$translucent" "1"');
  if (opts.alphaTest) {
    lines.push('\t"$alphatest" "1"');
    if (opts.alphaTestReference !== undefined && Number.isFinite(opts.alphaTestReference)) {
      const ref = Math.max(0.05, Math.min(0.95, opts.alphaTestReference)).toFixed(2);
      if (ref !== '0.50') lines.push(`\t"$alphatestreference" "${ref}"`);
    }
  }
  if (opts.noCull) lines.push('\t"$nocull" "1"');
  if (opts.noDecal) lines.push('\t"$nodecal" "1"');
  if (opts.decal) lines.push('\t"$decal" "1"');
  if (opts.model) lines.push('\t"$model" "1"');
  if (opts.ignoreZ) lines.push('\t"$ignorez" "1"');
  if (opts.additive) lines.push('\t"$additive" "1"');
  if (opts.selfIllum) lines.push('\t"$selfillum" "1"');
  if (opts.envMap) lines.push('\t"$envmap" "env_cubemap"');
  if (opts.noPortal) lines.push('\t"%noportal" "1"');
  if (opts.color2 && opts.color2.trim()) {
    const safeColor = opts.color2.trim().replace(/[^0-9.\s{}]/g, '');
    if (safeColor) lines.push(`\t"$color2" "${safeColor}"`);
  }
  if (opts.phong) {
    lines.push('\t"$phong" "1"');
    const exp = Math.max(1, Math.min(150, Math.round(opts.phongExponent ?? 20)));
    const boost = Math.max(0.1, Math.min(20, Number((opts.phongBoost ?? 1).toFixed(2))));
    lines.push(`\t"$phongexponent" "${exp}"`);
    lines.push(`\t"$phongboost" "${boost}"`);
  }
  if (opts.surfaceProp && opts.surfaceProp.trim()) {
    const safeProp = opts.surfaceProp.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (safeProp) lines.push(`\t"$surfaceprop" "${safeProp}"`);
  }
  if (opts.keywords && opts.keywords.trim()) {
    const safeKw = opts.keywords.trim().replace(/["\r\n]/g, '').slice(0, 80);
    if (safeKw) lines.push(`\t"%keywords" "${safeKw}"`);
  }

  const hasAnimProxy = Boolean(opts.animatedFrameCount && opts.animatedFrameCount > 1);
  const hasScrollProxy = Boolean(opts.scrollRate && Math.abs(opts.scrollRate) > 0.001);
  if (hasAnimProxy || hasScrollProxy) {
    lines.push('\t"Proxies"');
    lines.push('\t{');
    if (hasAnimProxy) {
      const fps = Math.max(1, Math.min(60, Math.round(opts.animatedFps ?? 10)));
      lines.push('\t\t"AnimatedTexture"');
      lines.push('\t\t{');
      lines.push('\t\t\t"animatedTextureVar" "$basetexture"');
      lines.push('\t\t\t"animatedTextureFrameNumVar" "$frame"');
      lines.push(`\t\t\t"animatedTextureFrameRate" "${fps}"`);
      lines.push('\t\t}');
    }
    if (hasScrollProxy) {
      const rate = Number((opts.scrollRate ?? 0).toFixed(2));
      const angle = Math.round(opts.scrollAngle ?? 0);
      lines.push('\t\t"TextureScroll"');
      lines.push('\t\t{');
      lines.push('\t\t\t"textureScrollVar" "$basetexturetransform"');
      lines.push(`\t\t\t"textureScrollRate" "${rate}"`);
      lines.push(`\t\t\t"textureScrollAngle" "${angle}"`);
      lines.push('\t\t}');
    }
    lines.push('\t}');
  }
  lines.push('}');
  return lines.join('\n') + '\n';
}

export type RgbaAlphaMode = 'opaque' | 'binary' | 'smooth';

export interface RgbaAlphaStats {
  mode: RgbaAlphaMode;
  totalPixels: number;
  transparentPixels: number;
  partialPixels: number;
  allWhite: boolean;
  allBlank: boolean;
}

export function analyzeRgbaAlpha(rgba: Uint8ClampedArray): RgbaAlphaStats {
  const totalPixels = Math.floor(rgba.length / 4);
  if (totalPixels === 0) {
    return {
      mode: 'opaque',
      totalPixels: 0,
      transparentPixels: 0,
      partialPixels: 0,
      allWhite: false,
      allBlank: true,
    };
  }
  let transparentPixels = 0;
  let partialPixels = 0;
  let allWhite = true;
  let allBlank = true;

  for (let i = 0; i < totalPixels * 4; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];
    if (a > 0) allBlank = false;
    if (a === 0) {
      transparentPixels += 1;
    } else if (a < 255) {
      partialPixels += 1;
    }
    if (allWhite && (r < 250 || g < 250 || b < 250 || a < 250)) {
      allWhite = false;
    }
  }

  let mode: RgbaAlphaMode = 'opaque';
  if (partialPixels > 0) mode = 'smooth';
  else if (transparentPixels > 0) mode = 'binary';

  return { mode, totalPixels, transparentPixels, partialPixels, allWhite, allBlank };
}

export type VtfDiagnosticSeverity = 'error' | 'warn' | 'ok';

export interface VtfDiagnosticIssue {
  id: string;
  severity: VtfDiagnosticSeverity;
  title: string;
  detail: string;
}

export interface VtfDiagnosticsInput {
  fileName: string;
  width: number;
  height: number;
  format: VtfImageFormat;
  version: VtfVersionString;
  flags: number;
  frameCount: number;
  generateMipmaps: boolean;
  estimatedBytes: number;
  vmtShader: VmtShaderKind;
  vmtPath: string;
  vmtTranslucent: boolean;
  vmtAlphaTest: boolean;
  vmtPhong?: boolean;
  vmtModel?: boolean;
  vmtNoPortal?: boolean;
  includeAnimatedProxy: boolean;
  alphaStats: RgbaAlphaStats;
  /** Optional target Source game constraints for multi-game validation. */
  gameName?: string;
  recommendedVersion?: VtfVersionString;
  supportedVersions?: VtfVersionString[];
  maxRecommendedDim?: number;
  sprayLimitBytes?: number | null;
  supportsNoPortal?: boolean;
}

export function runVtfDiagnostics(input: VtfDiagnosticsInput): VtfDiagnosticIssue[] {
  const issues: VtfDiagnosticIssue[] = [];
  const gameLabel = input.gameName ?? 'TF2 / Hammer';
  const recVersion = input.recommendedVersion ?? '7.2';
  const supportedVersions = input.supportedVersions ?? ['7.1', '7.2'];
  const maxDim = input.maxRecommendedDim ?? 2048;
  const sprayLimit = input.sprayLimitBytes !== undefined ? input.sprayLimitBytes : 512 * 1024;
  const cleanBaseName =
    input.fileName.trim().replace(/\.vtf$/i, '').replace(/[^a-zA-Z0-9_\-]/g, '_') || 'textura';
  const normalizedPath = normalizeVmtTexturePath(input.vmtPath, '');
  const pathSegments = normalizedPath.split('/').filter(Boolean);
  const pathBaseName = pathSegments[pathSegments.length - 1] ?? '';

  if (input.alphaStats.allBlank) {
    issues.push({
      id: 'blank-image',
      severity: 'error',
      title: 'Imagem completamente transparente',
      detail: `Todos os pixels possuem alfa 0 — ficará invisível em ${gameLabel}.`,
    });
  } else if (input.alphaStats.allWhite) {
    issues.push({
      id: 'all-white',
      severity: 'warn',
      title: 'Imagem totalmente branca',
      detail: 'Todos os pixels visíveis estão quase brancos (#FFFFFF). Confirme se importou a imagem correta.',
    });
  }

  if (!isPowerOfTwo(input.width) || !isPowerOfTwo(input.height)) {
    issues.push({
      id: 'non-pow2',
      severity: 'error',
      title: 'Dimensão não é potência de 2',
      detail: `O Source Engine exige potências de 2 (ex.: 256×256, 512×512). Atual: ${input.width}×${input.height}.`,
    });
  } else if (input.width > maxDim || input.height > maxDim) {
    issues.push({
      id: 'dim-over-limit',
      severity: 'warn',
      title: `Resolução acima do recomendado para ${gameLabel}`,
      detail: `Dimensão atual ${input.width}×${input.height} supera o limite recomendado (${maxDim}×${maxDim}).`,
    });
  }

  if (!normalizedPath) {
    issues.push({
      id: 'vmt-empty-path',
      severity: 'error',
      title: 'Caminho $basetexture vazio no .VMT',
      detail: 'Sem $basetexture válido, o Hammer exibe quadrado branco (64×64) ou xadrez preto e rosa.',
    });
  } else {
    if (/\.vtf$/i.test(input.vmtPath) || /(^|\/)materials\//i.test(input.vmtPath.replace(/\\/g, '/'))) {
      issues.push({
        id: 'vmt-path-prefix',
        severity: 'warn',
        title: 'Prefixo "materials/" ou extensão ".vtf" no $basetexture',
        detail: 'Use apenas "pasta/nome" (o exportador normaliza automaticamente, mas evite digitar).',
      });
    }
    if (/\s/.test(input.vmtPath)) {
      issues.push({
        id: 'vmt-spaces',
        severity: 'error',
        title: 'Espaços no caminho do material',
        detail: `Evite espaços no nome da pasta ou arquivo .vtf/.vmt para compatibilidade com ${gameLabel}.`,
      });
    }
    if (pathBaseName && pathBaseName.toLowerCase() !== cleanBaseName.toLowerCase()) {
      issues.push({
        id: 'vmt-name-mismatch',
        severity: 'error',
        title: 'Nome no .VMT difere do arquivo .VTF',
        detail: `O .VTF se chama "${cleanBaseName}.vtf", mas $basetexture aponta para "${normalizedPath}". Isso causa textura branca 64×64 ou xadrez preto/rosa no Hammer.`,
      });
    }
    if (input.vmtShader === 'LightmappedGeneric' && normalizedPath.toLowerCase().startsWith('vgui/logos/')) {
      issues.push({
        id: 'hammer-logos-path',
        severity: 'warn',
        title: 'Shader LightmappedGeneric apontando para vgui/logos/',
        detail: 'Para texturas de mapa no Hammer, use uma pasta própria (ex.: custom/ ou wzzm/) igual ao diretório real.',
      });
    }
  }

  const fmtInfo = VTF_FORMAT_MAP.get(input.format);
  if (input.alphaStats.mode !== 'opaque' && fmtInfo && !fmtInfo.hasAlpha) {
    issues.push({
      id: 'alpha-dropped',
      severity: 'warn',
      title: `Transparência perdida no formato ${fmtInfo.shortLabel}`,
      detail: 'A imagem possui transparência, mas este formato é opaco. Use DXT5 (alfa suave) ou DXT1 (1-bit Alpha).',
    });
  }

  if (input.alphaStats.mode === 'opaque' && input.vmtTranslucent) {
    issues.push({
      id: 'unneeded-translucent',
      severity: 'warn',
      title: '$translucent "1" em imagem opaca',
      detail: 'Pode causar artefatos de ordenação ou preview branco no Hammer quando o arquivo falta. Desative $translucent para texturas opacas.',
    });
  }

  if (input.vmtTranslucent && input.vmtAlphaTest) {
    issues.push({
      id: 'alpha-flag-conflict',
      severity: 'warn',
      title: '$translucent e $alphatest ativos juntos',
      detail: 'No Source Engine, use apenas um deles: $translucent (bordas suaves) ou $alphatest (recorte duro).',
    });
  }

  if (
    input.alphaStats.mode === 'binary' &&
    input.vmtTranslucent &&
    input.format === VtfImageFormat.DXT1_ONEBITALPHA
  ) {
    issues.push({
      id: 'onebit-use-alphatest',
      severity: 'warn',
      title: 'Use $alphatest com DXT1 (1-bit Alpha)',
      detail: 'DXT1α funciona melhor com "$alphatest" "1" em vez de "$translucent" "1".',
    });
  }

  if (input.vmtPhong && input.vmtShader !== 'VertexLitGeneric') {
    issues.push({
      id: 'phong-shader',
      severity: 'warn',
      title: '$phong exige VertexLitGeneric',
      detail: 'Troque o shader para VertexLitGeneric (ou desative $phong) para reflexos especulares funcionarem em modelos.',
    });
  }

  if (input.vmtModel && input.vmtShader !== 'VertexLitGeneric') {
    issues.push({
      id: 'model-shader',
      severity: 'warn',
      title: '$model "1" com shader de mapa',
      detail: 'Use VertexLitGeneric para props/modelos no GMod, SFM ou TF2.',
    });
  }

  if (input.vmtNoPortal && input.supportsNoPortal === false) {
    issues.push({
      id: 'noportal-game',
      severity: 'warn',
      title: '%noportal é exclusivo de Portal / Portal 2',
      detail: `Ignorado ou desnecessário em ${gameLabel}.`,
    });
  }

  if (
    (!input.generateMipmaps || (input.flags & VTF_FLAGS.NOMIP) !== 0) &&
    (input.flags & VTF_FLAGS.TRILINEAR) !== 0
  ) {
    issues.push({
      id: 'nomip-trilinear',
      severity: 'warn',
      title: 'TRILINEAR ativo sem Mipmaps',
      detail: `Ative mipmaps ou desmarque TRILINEAR para evitar filtragem inconsistente em ${gameLabel}.`,
    });
  }

  if (input.frameCount > 1 && !input.includeAnimatedProxy) {
    issues.push({
      id: 'anim-no-proxy',
      severity: 'warn',
      title: 'Textura animada sem proxy no .VMT',
      detail: 'Para animar os quadros no jogo/Hammer, ative o proxy "AnimatedTexture" no gerador .VMT.',
    });
  }

  if (!supportedVersions.includes(input.version)) {
    issues.push({
      id: 'version-compat',
      severity: 'warn',
      title: `Versão VTF ${input.version} não é ideal para ${gameLabel}`,
      detail: `Recomendado VTF v${recVersion} (suportadas: ${supportedVersions.join(', ')}).`,
    });
  }

  if (
    sprayLimit !== null &&
    input.estimatedBytes > sprayLimit &&
    normalizedPath.toLowerCase().startsWith('vgui/logos/')
  ) {
    issues.push({
      id: 'spray-size',
      severity: 'warn',
      title: `Acima do limite de ${formatVtfBytes(sprayLimit)} para sprays`,
      detail: `Tamanho estimado: ${formatVtfBytes(input.estimatedBytes)}. Reduza para 256×256 ou use DXT1.`,
    });
  }

  if (issues.length === 0) {
    issues.push({
      id: 'all-good',
      severity: 'ok',
      title: `Pronto para ${gameLabel}`,
      detail: `Cabeçalho v${input.version}, dimensões, flags e caminho $basetexture consistentes.`,
    });
  }

  return issues;
}

// ---------- Pure TypeScript ZIP Builder (STORE, CRC-32) ----------

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  data: Uint8Array;
}

export function createZipArchive(entries: ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const prepared = entries.map((e) => {
    const cleanName = e.name.replace(/\\/g, '/').replace(/^\/+/, '');
    return {
      nameBytes: encoder.encode(cleanName),
      data: e.data,
      crc: crc32(e.data),
      offset: 0,
    };
  });

  let localTotal = 0;
  let centralTotal = 0;
  for (const item of prepared) {
    item.offset = localTotal;
    localTotal += 30 + item.nameBytes.length + item.data.length;
    centralTotal += 46 + item.nameBytes.length;
  }

  const out = new Uint8Array(localTotal + centralTotal + 22);
  const view = new DataView(out.buffer);
  let pos = 0;

  // Local file headers + file payloads
  for (const item of prepared) {
    view.setUint32(pos, 0x04034b50, true); // local header signature
    view.setUint16(pos + 4, 20, true); // version needed
    view.setUint16(pos + 6, 0x0800, true); // UTF-8 flag
    view.setUint16(pos + 8, 0, true); // compression: STORE
    view.setUint16(pos + 10, 0, true); // mod time
    view.setUint16(pos + 12, 0x5421, true); // mod date
    view.setUint32(pos + 14, item.crc, true);
    view.setUint32(pos + 18, item.data.length, true);
    view.setUint32(pos + 22, item.data.length, true);
    view.setUint16(pos + 26, item.nameBytes.length, true);
    view.setUint16(pos + 28, 0, true);
    pos += 30;
    out.set(item.nameBytes, pos);
    pos += item.nameBytes.length;
    out.set(item.data, pos);
    pos += item.data.length;
  }

  const centralOffset = pos;
  for (const item of prepared) {
    view.setUint32(pos, 0x02014b50, true); // central header signature
    view.setUint16(pos + 4, 20, true); // version made by
    view.setUint16(pos + 6, 20, true); // version needed
    view.setUint16(pos + 8, 0x0800, true); // UTF-8 flag
    view.setUint16(pos + 10, 0, true); // STORE
    view.setUint16(pos + 12, 0, true);
    view.setUint16(pos + 14, 0x5421, true);
    view.setUint32(pos + 16, item.crc, true);
    view.setUint32(pos + 20, item.data.length, true);
    view.setUint32(pos + 24, item.data.length, true);
    view.setUint16(pos + 28, item.nameBytes.length, true);
    view.setUint16(pos + 30, 0, true);
    view.setUint16(pos + 32, 0, true);
    view.setUint16(pos + 34, 0, true);
    view.setUint16(pos + 36, 0, true);
    view.setUint32(pos + 38, 0, true);
    view.setUint32(pos + 42, item.offset, true);
    pos += 46;
    out.set(item.nameBytes, pos);
    pos += item.nameBytes.length;
  }

  // End of central directory
  view.setUint32(pos, 0x06054b50, true);
  view.setUint16(pos + 4, 0, true);
  view.setUint16(pos + 6, 0, true);
  view.setUint16(pos + 8, prepared.length, true);
  view.setUint16(pos + 10, prepared.length, true);
  view.setUint32(pos + 12, centralTotal, true);
  view.setUint32(pos + 16, centralOffset, true);
  view.setUint16(pos + 20, 0, true);

  return out;
}

export function formatVtfBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ---------- Image Quality Metrics & Strict Binary Verification ----------

export type VtfQualityRating = 'excellent' | 'good' | 'fair' | 'poor';

export interface VtfQualityMetrics {
  /** Peak signal-to-noise ratio in dB across RGB (Infinity when lossless). */
  psnrDb: number;
  /** Mean squared error across RGB (0..65025). */
  mse: number;
  /** Root mean squared error in 0..255 channel units. */
  rmseRgb: number;
  /** Worst single-pixel RGB channel difference (0..255). */
  maxChannelError: number;
  /** Worst single-pixel alpha difference (0..255). */
  maxAlphaError: number;
  /** Qualitative grade matching human-perceived texture fidelity. */
  rating: VtfQualityRating;
}

export function computeImageQualityMetrics(
  original: Uint8ClampedArray,
  decoded: Uint8ClampedArray
): VtfQualityMetrics {
  const pxCount = Math.min(Math.floor(original.length / 4), Math.floor(decoded.length / 4));
  if (pxCount <= 0) {
    return {
      psnrDb: 0,
      mse: 0,
      rmseRgb: 0,
      maxChannelError: 0,
      maxAlphaError: 0,
      rating: 'poor',
    };
  }

  let sqSum = 0;
  let maxChannelError = 0;
  let maxAlphaError = 0;
  let comparedSamples = 0;

  for (let i = 0; i < pxCount * 4; i += 4) {
    const oa = original[i + 3];
    const da = decoded[i + 3];
    const alphaErr = Math.abs(oa - da);
    if (alphaErr > maxAlphaError) maxAlphaError = alphaErr;

    // Ignore RGB error only when both original and decoded pixels are completely invisible
    if (oa === 0 && da === 0) continue;
    const dr = Math.abs(original[i] - decoded[i]);
    const dg = Math.abs(original[i + 1] - decoded[i + 1]);
    const db = Math.abs(original[i + 2] - decoded[i + 2]);
    if (dr > maxChannelError) maxChannelError = dr;
    if (dg > maxChannelError) maxChannelError = dg;
    if (db > maxChannelError) maxChannelError = db;
    sqSum += dr * dr + dg * dg + db * db;
    comparedSamples += 3;
  }

  if (comparedSamples === 0) {
    const lossless = maxAlphaError === 0;
    return {
      psnrDb: lossless ? Infinity : 0,
      mse: 0,
      rmseRgb: 0,
      maxChannelError: 0,
      maxAlphaError,
      rating: lossless ? 'excellent' : 'fair',
    };
  }

  const mse = sqSum / comparedSamples;
  const rmseRgb = Math.sqrt(mse);
  const psnrDb = mse <= 1e-6 ? Infinity : 10 * Math.log10((255 * 255) / mse);

  let rating: VtfQualityRating = 'excellent';
  if (psnrDb < 26 || maxAlphaError > 96) rating = 'poor';
  else if (psnrDb < 32 || maxAlphaError > 48) rating = 'fair';
  else if (psnrDb < 38 || maxAlphaError > 16) rating = 'good';

  return {
    psnrDb,
    mse,
    rmseRgb,
    maxChannelError,
    maxAlphaError,
    rating,
  };
}

/**
 * Generates an amplified RGB+Alpha difference heatmap between source and decoded VTF
 * so users can visually spot DXT compression banding, color shifts, or alpha loss.
 */
export function buildDiffHeatmapRgba(
  original: Uint8ClampedArray,
  decoded: Uint8ClampedArray,
  gain = 4
): Uint8ClampedArray {
  const len = Math.min(original.length, decoded.length);
  const out = new Uint8ClampedArray(len);
  const safeGain = Math.max(1, gain);
  for (let i = 0; i < len; i += 4) {
    const da = Math.abs(original[i + 3] - decoded[i + 3]);
    const dr = Math.abs(original[i] - decoded[i]);
    const dg = Math.abs(original[i + 1] - decoded[i + 1]);
    const db = Math.abs(original[i + 2] - decoded[i + 2]);
    const mag = Math.min(255, Math.round(Math.max(dr, dg, db, da) * safeGain));
    if (mag < 8) {
      // Near-exact match -> subtle deep slate
      out[i] = 10;
      out[i + 1] = 22;
      out[i + 2] = 36;
    } else if (mag < 85) {
      out[i] = 0;
      out[i + 1] = Math.round(mag * 3);
      out[i + 2] = 255 - mag * 2;
    } else if (mag < 170) {
      const t = mag - 85;
      out[i] = Math.round(t * 3);
      out[i + 1] = 255;
      out[i + 2] = 0;
    } else {
      const t = mag - 170;
      out[i] = 255;
      out[i + 1] = Math.max(0, 255 - Math.round(t * 3));
      out[i + 2] = Math.min(255, Math.round(da * safeGain));
    }
    out[i + 3] = 255;
  }
  return out;
}

export interface VtfBinaryVerificationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  decoded: DecodedVtf | null;
  expectedByteSize: number;
  actualByteSize: number;
}

export interface VtfBinaryExpectations {
  width?: number;
  height?: number;
  frames?: number;
  version?: VtfVersionString;
  rejectAllBlank?: boolean;
}

/**
 * Performs strict post-encode verification on a VTF binary buffer before export.
 * Checks signature, header size, resource directory offsets, exact payload size,
 * mipmap integrity, and optional expected metadata.
 */
export function verifyVtfBinary(
  bytes: Uint8Array,
  expected?: VtfBinaryExpectations
): VtfBinaryVerificationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let decoded: DecodedVtf | null = null;
  let expectedByteSize = 0;

  try {
    decoded = decodeVtf(bytes);
  } catch (err) {
    return {
      ok: false,
      errors: [err instanceof Error ? err.message : 'Falha desconhecida ao decodificar VTF.'],
      warnings,
      decoded: null,
      expectedByteSize: 0,
      actualByteSize: bytes.byteLength,
    };
  }

  const h = decoded.header;
  if (h.versionMinor < 1 || h.versionMinor > 5) {
    warnings.push(`Versão VTF ${h.versionString} fora do intervalo recomendado (7.1–7.5).`);
  }
  if (!isPowerOfTwo(h.width) || !isPowerOfTwo(h.height)) {
    errors.push(`Dimensões ${h.width}×${h.height} não são potência de 2.`);
  }
  const minHeader = h.versionMinor <= 1 ? 64 : 80 + h.numResources * 8;
  if (h.headerSize < minHeader || h.headerSize > bytes.byteLength) {
    errors.push(`Tamanho de cabeçalho inválido (${h.headerSize} B, mínimo ${minHeader} B).`);
  }

  const expectedLowRes =
    h.lowResFormat !== VtfImageFormat.NONE && h.lowResWidth > 0 && h.lowResHeight > 0
      ? computeImageByteSize(h.lowResWidth, h.lowResHeight, h.lowResFormat)
      : 0;
  let expectedHighRes = 0;
  for (let lvl = 0; lvl < h.mipmapCount; lvl++) {
    const dim = computeMipmapSize(h.width, h.height, lvl);
    expectedHighRes += computeImageByteSize(dim.width, dim.height, h.highResFormat) * h.frames * decoded.faceCount * h.depth;
  }
  expectedByteSize = h.headerSize + expectedLowRes + expectedHighRes;

  if (bytes.byteLength < expectedByteSize) {
    errors.push(`Arquivo truncado: esperado ${expectedByteSize} B, encontrado ${bytes.byteLength} B.`);
  } else if (bytes.byteLength > expectedByteSize) {
    warnings.push(`Bytes extras ao final do arquivo (${bytes.byteLength - expectedByteSize} B além do esperado).`);
  }

  if (decoded.warnings.length > 0) {
    for (const w of decoded.warnings) {
      if (w.includes('incompletos')) errors.push(w);
      else warnings.push(w);
    }
  }

  if (expected) {
    if (expected.width !== undefined && h.width !== expected.width) {
      errors.push(`Largura divergente no cabeçalho (${h.width} ≠ ${expected.width}).`);
    }
    if (expected.height !== undefined && h.height !== expected.height) {
      errors.push(`Altura divergente no cabeçalho (${h.height} ≠ ${expected.height}).`);
    }
    if (expected.frames !== undefined && h.frames !== expected.frames) {
      errors.push(`Contagem de quadros divergente (${h.frames} ≠ ${expected.frames}).`);
    }
    if (expected.version !== undefined && h.versionString !== expected.version) {
      errors.push(`Versão divergente no cabeçalho (v${h.versionString} ≠ v${expected.version}).`);
    }
  }

  if (expected?.rejectAllBlank !== false) {
    const firstMip = decoded.mips[0];
    if (firstMip && firstMip.frames.length > 0) {
      const anyVisible = firstMip.frames.some((frame) => {
        for (let i = 3; i < frame.length; i += 4) {
          if (frame[i] > 0) return true;
        }
        return false;
      });
      if (!anyVisible) {
        errors.push('Todos os quadros decodificados estão completamente transparentes (alfa 0).');
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    decoded,
    expectedByteSize,
    actualByteSize: bytes.byteLength,
  };
}
