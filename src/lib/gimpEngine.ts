export type GimpBlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export const GIMP_BLEND_MODES: { value: GimpBlendMode; label: string }[] = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiplicar' },
  { value: 'screen', label: 'Tela (Screen)' },
  { value: 'overlay', label: 'Sobrepor (Overlay)' },
  { value: 'darken', label: 'Escurecer' },
  { value: 'lighten', label: 'Clarear' },
  { value: 'color-dodge', label: 'Subexposição de Cor' },
  { value: 'color-burn', label: 'Superexposição de Cor' },
  { value: 'hard-light', label: 'Luz Forte' },
  { value: 'soft-light', label: 'Luz Suave' },
  { value: 'difference', label: 'Diferença' },
  { value: 'exclusion', label: 'Exclusão' },
  { value: 'hue', label: 'Matiz' },
  { value: 'saturation', label: 'Saturação' },
  { value: 'color', label: 'Cor' },
  { value: 'luminosity', label: 'Luminosidade' },
];

export type GimpTool =
  | 'move'
  | 'select-rect'
  | 'select-ellipse'
  | 'select-lasso'
  | 'select-wand'
  | 'crop'
  | 'brush'
  | 'pencil'
  | 'eraser'
  | 'bucket'
  | 'gradient'
  | 'eyedropper'
  | 'clone'
  | 'blur'
  | 'text'
  | 'shape-line'
  | 'shape-rect'
  | 'shape-ellipse'
  | 'zoom';

export interface GimpLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..100
  blendMode: GimpBlendMode;
  offsetX: number;
  offsetY: number;
  canvas: HTMLCanvasElement;
}

export type GimpSelectionKind = 'none' | 'rect' | 'ellipse' | 'lasso' | 'mask';

export interface GimpSelection {
  kind: GimpSelectionKind;
  x: number;
  y: number;
  w: number;
  h: number;
  points?: { x: number; y: number }[];
  mask?: Uint8Array; // length = docW * docH, 0 or 255
  maskW?: number;
  maskH?: number;
}

export interface GimpSnapshot {
  id: string;
  label: string;
  width: number;
  height: number;
  activeLayerId: string;
  timestamp: number;
  layers: {
    id: string;
    name: string;
    visible: boolean;
    locked: boolean;
    opacity: number;
    blendMode: GimpBlendMode;
    offsetX: number;
    offsetY: number;
    data: ImageData;
  }[];
}

export interface GimpPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  note: string;
}

export const GIMP_CANVAS_PRESETS: GimpPreset[] = [
  { id: 'classic', label: 'Clássico 4:3', width: 800, height: 600, note: '800 × 600 px' },
  { id: 'hd', label: 'HD 720p', width: 1280, height: 720, note: '1280 × 720 px' },
  { id: 'square', label: 'Quadrado Social', width: 1024, height: 1024, note: '1024 × 1024 px' },
  { id: 'banner', label: 'Banner Wiki', width: 1200, height: 400, note: '1200 × 400 px' },
  { id: 'icon', label: 'Ícone / Avatar', width: 512, height: 512, note: '512 × 512 px' },
  { id: 'a4', label: 'Retrato A4', width: 1240, height: 1754, note: '1240 × 1754 px' },
  { id: 'fhd', label: 'Full HD 1080p', width: 1920, height: 1080, note: '1920 × 1080 px' },
];

export const GIMP_SWATCHES = [
  '#000000', '#2b2b2b', '#555555', '#808080', '#b3b3b3', '#d9d9d9', '#ffffff', '#ef4444',
  '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#10b981', '#14b8a6', '#06b6d4',
  '#0ea5e9', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e',
  '#7f1d1d', '#7c2d12', '#78350f', '#365314', '#14532d', '#134e4a', '#1e3a8a', '#581c87',
];

export type GimpAdjustmentKind =
  | 'brightness-contrast'
  | 'hue-saturation'
  | 'levels'
  | 'posterize'
  | 'threshold'
  | 'blur'
  | 'sharpen'
  | 'noise'
  | 'pixelate'
  | 'vignette';

export interface GimpAdjustmentParams {
  brightness: number; // -100..100
  contrast: number; // -100..100
  hue: number; // -180..180
  saturation: number; // -100..100
  lightness: number; // -100..100
  blackPoint: number; // 0..254
  whitePoint: number; // 1..255
  gamma: number; // 0.2..3.0
  posterizeLevels: number; // 2..16
  thresholdLevel: number; // 0..255
  blurRadius: number; // 1..12
  sharpenAmount: number; // 0..3
  noiseAmount: number; // 1..100
  noiseMono: boolean;
  pixelSize: number; // 2..32
  vignetteStrength: number; // 0..100
}

export const DEFAULT_ADJUSTMENT_PARAMS: GimpAdjustmentParams = {
  brightness: 0,
  contrast: 0,
  hue: 0,
  saturation: 0,
  lightness: 0,
  blackPoint: 0,
  whitePoint: 255,
  gamma: 1,
  posterizeLevels: 6,
  thresholdLevel: 128,
  blurRadius: 3,
  sharpenAmount: 1,
  noiseAmount: 24,
  noiseMono: true,
  pixelSize: 10,
  vignetteStrength: 55,
};

export const GIMP_PROJECT_SCHEMA = 'wazzima-gimp-project/v1';

export interface GimpSerializedProject {
  schema: typeof GIMP_PROJECT_SCHEMA;
  name: string;
  width: number;
  height: number;
  activeLayerId: string;
  savedAt: string;
  layers: {
    id: string;
    name: string;
    visible: boolean;
    locked: boolean;
    opacity: number;
    blendMode: GimpBlendMode;
    offsetX: number;
    offsetY: number;
    pngDataUrl: string;
  }[];
}

export function makeLayerId(): string {
  return `lyr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}

export function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = createCanvas(src.width, src.height);
  const ctx = c.getContext('2d');
  if (ctx) ctx.drawImage(src, 0, 0);
  return c;
}

export function createEmptyLayer(
  width: number,
  height: number,
  name: string,
  fillColor?: string
): GimpLayer {
  const canvas = createCanvas(width, height);
  if (fillColor && fillColor !== 'transparent') {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = fillColor;
      ctx.fillRect(0, 0, width, height);
    }
  }
  return {
    id: makeLayerId(),
    name,
    visible: true,
    locked: false,
    opacity: 100,
    blendMode: 'source-over',
    offsetX: 0,
    offsetY: 0,
    canvas,
  };
}

export function duplicateLayer(layer: GimpLayer): GimpLayer {
  return {
    ...layer,
    id: makeLayerId(),
    name: `${layer.name} (cópia)`,
    canvas: cloneCanvas(layer.canvas),
  };
}

export function compositeLayersToCanvas(
  target: HTMLCanvasElement,
  layers: GimpLayer[],
  width: number,
  height: number,
  options?: { backgroundColor?: string; includeInvisible?: boolean }
): void {
  if (target.width !== width) target.width = width;
  if (target.height !== height) target.height = height;
  const ctx = target.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  if (options?.backgroundColor) {
    ctx.fillStyle = options.backgroundColor;
    ctx.fillRect(0, 0, width, height);
  }
  // Layers array is stored bottom-to-top (index 0 = bottom).
  for (const layer of layers) {
    if (!layer.visible && !options?.includeInvisible) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
    ctx.globalCompositeOperation = layer.blendMode;
    ctx.drawImage(layer.canvas, layer.offsetX, layer.offsetY);
    ctx.restore();
  }
}

export function createSnapshot(
  label: string,
  width: number,
  height: number,
  activeLayerId: string,
  layers: GimpLayer[]
): GimpSnapshot {
  return {
    id: `snap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    label,
    width,
    height,
    activeLayerId,
    timestamp: Date.now(),
    layers: layers.map((l) => {
      const ctx = l.canvas.getContext('2d');
      const data = ctx
        ? ctx.getImageData(0, 0, l.canvas.width, l.canvas.height)
        : new ImageData(l.canvas.width, l.canvas.height);
      return {
        id: l.id,
        name: l.name,
        visible: l.visible,
        locked: l.locked,
        opacity: l.opacity,
        blendMode: l.blendMode,
        offsetX: l.offsetX,
        offsetY: l.offsetY,
        data,
      };
    }),
  };
}

export function restoreSnapshot(snap: GimpSnapshot): {
  width: number;
  height: number;
  activeLayerId: string;
  layers: GimpLayer[];
} {
  const layers: GimpLayer[] = snap.layers.map((sl) => {
    const canvas = createCanvas(sl.data.width, sl.data.height);
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.putImageData(sl.data, 0, 0);
    return {
      id: sl.id,
      name: sl.name,
      visible: sl.visible,
      locked: sl.locked,
      opacity: sl.opacity,
      blendMode: sl.blendMode,
      offsetX: sl.offsetX,
      offsetY: sl.offsetY,
      canvas,
    };
  });
  return {
    width: snap.width,
    height: snap.height,
    activeLayerId: snap.activeLayerId,
    layers,
  };
}

export function hexToRgba(hex: string, alpha = 255): [number, number, number, number] {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : cleaned.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return [r, g, b, alpha];
}

export function rgbaToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360 / 360;
  const sn = Math.max(0, Math.min(1, s / 100));
  const ln = Math.max(0, Math.min(1, l / 100));
  if (sn === 0) {
    const v = Math.round(ln * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return [
    Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, hn) * 255),
    Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  ];
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/** Build a boolean-like clipping function for an active selection inside a layer. */
export function buildSelectionMaskCanvas(
  selection: GimpSelection,
  width: number,
  height: number
): Uint8Array | null {
  if (selection.kind === 'none') return null;
  if (selection.kind === 'mask' && selection.mask && selection.maskW === width && selection.maskH === height) {
    return selection.mask;
  }
  const tmp = createCanvas(width, height);
  const ctx = tmp.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fff';
  if (selection.kind === 'rect') {
    ctx.fillRect(selection.x, selection.y, selection.w, selection.h);
  } else if (selection.kind === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(
      selection.x + selection.w / 2,
      selection.y + selection.h / 2,
      Math.max(1, Math.abs(selection.w) / 2),
      Math.max(1, Math.abs(selection.h) / 2),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  } else if (selection.kind === 'lasso' && selection.points && selection.points.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(selection.points[0].x, selection.points[0].y);
    for (let i = 1; i < selection.points.length; i++) {
      ctx.lineTo(selection.points[i].x, selection.points[i].y);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    return null;
  }
  const img = ctx.getImageData(0, 0, width, height).data;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    mask[i] = img[i * 4 + 3] > 127 ? 255 : 0;
  }
  return mask;
}

export function applySelectionClip(
  ctx: CanvasRenderingContext2D,
  selection: GimpSelection,
  offsetX = 0,
  offsetY = 0
): boolean {
  if (selection.kind === 'none') return false;
  if (selection.kind === 'rect') {
    ctx.beginPath();
    ctx.rect(selection.x - offsetX, selection.y - offsetY, selection.w, selection.h);
    ctx.clip();
    return true;
  }
  if (selection.kind === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(
      selection.x - offsetX + selection.w / 2,
      selection.y - offsetY + selection.h / 2,
      Math.max(1, Math.abs(selection.w) / 2),
      Math.max(1, Math.abs(selection.h) / 2),
      0,
      0,
      Math.PI * 2
    );
    ctx.clip();
    return true;
  }
  if (selection.kind === 'lasso' && selection.points && selection.points.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(selection.points[0].x - offsetX, selection.points[0].y - offsetY);
    for (let i = 1; i < selection.points.length; i++) {
      ctx.lineTo(selection.points[i].x - offsetX, selection.points[i].y - offsetY);
    }
    ctx.closePath();
    ctx.clip();
    return true;
  }
  return false;
}

export function computeMagicWandMask(
  canvas: HTMLCanvasElement,
  startX: number,
  startY: number,
  tolerance: number,
  contiguous = true
): Uint8Array {
  const w = canvas.width;
  const h = canvas.height;
  const mask = new Uint8Array(w * h);
  const x0 = Math.floor(startX);
  const y0 = Math.floor(startY);
  if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= h) return mask;
  const ctx = canvas.getContext('2d');
  if (!ctx) return mask;
  const data = ctx.getImageData(0, 0, w, h).data;
  const si = (y0 * w + x0) * 4;
  const sr = data[si];
  const sg = data[si + 1];
  const sb = data[si + 2];
  const sa = data[si + 3];
  const tolSq = tolerance * tolerance * 4;

  const matches = (idx: number) => {
    const i = idx * 4;
    const dr = data[i] - sr;
    const dg = data[i + 1] - sg;
    const db = data[i + 2] - sb;
    const da = data[i + 3] - sa;
    return dr * dr + dg * dg + db * db + da * da <= tolSq;
  };

  if (!contiguous) {
    for (let p = 0; p < w * h; p++) {
      if (matches(p)) mask[p] = 255;
    }
    return mask;
  }

  const visited = new Uint8Array(w * h);
  const stack: number[] = [y0 * w + x0];
  visited[y0 * w + x0] = 1;
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (!matches(curr)) continue;
    mask[curr] = 255;
    const cx = curr % w;
    const cy = (curr - cx) / w;
    if (cx > 0 && !visited[curr - 1]) {
      visited[curr - 1] = 1;
      stack.push(curr - 1);
    }
    if (cx + 1 < w && !visited[curr + 1]) {
      visited[curr + 1] = 1;
      stack.push(curr + 1);
    }
    if (cy > 0 && !visited[curr - w]) {
      visited[curr - w] = 1;
      stack.push(curr - w);
    }
    if (cy + 1 < h && !visited[curr + w]) {
      visited[curr + w] = 1;
      stack.push(curr + w);
    }
  }
  return mask;
}

export function floodFillLayer(
  canvas: HTMLCanvasElement,
  startX: number,
  startY: number,
  hexColor: string,
  tolerance: number,
  opacity = 1,
  selectionMask?: Uint8Array | null
): boolean {
  const w = canvas.width;
  const h = canvas.height;
  const x0 = Math.floor(startX);
  const y0 = Math.floor(startY);
  if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= h) return false;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const fillMask = computeMagicWandMask(canvas, x0, y0, tolerance, true);
  const [fr, fg, fb] = hexToRgba(hexColor, 255);
  const a = Math.max(0, Math.min(1, opacity));
  let changed = false;
  for (let p = 0; p < w * h; p++) {
    if (!fillMask[p]) continue;
    if (selectionMask && !selectionMask[p]) continue;
    const i = p * 4;
    if (a >= 0.999) {
      data[i] = fr;
      data[i + 1] = fg;
      data[i + 2] = fb;
      data[i + 3] = 255;
    } else {
      const dstA = data[i + 3] / 255;
      const outA = a + dstA * (1 - a);
      if (outA > 0) {
        data[i] = clampByte((fr * a + data[i] * dstA * (1 - a)) / outA);
        data[i + 1] = clampByte((fg * a + data[i + 1] * dstA * (1 - a)) / outA);
        data[i + 2] = clampByte((fb * a + data[i + 2] * dstA * (1 - a)) / outA);
        data[i + 3] = clampByte(outA * 255);
      }
    }
    changed = true;
  }
  if (changed) ctx.putImageData(img, 0, 0);
  return changed;
}

export function computeHistogram(canvas: HTMLCanvasElement): {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  l: Uint32Array;
  max: number;
} {
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const l = new Uint32Array(256);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { r, g, b, l, max: 1 };
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const step = Math.max(1, Math.floor((canvas.width * canvas.height) / 40000));
  for (let i = 0; i < data.length; i += 4 * step) {
    if (data[i + 3] < 8) continue;
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];
    const lv = Math.min(255, Math.round(0.299 * rv + 0.587 * gv + 0.114 * bv));
    r[rv]++;
    g[gv]++;
    b[bv]++;
    l[lv]++;
  }
  let max = 1;
  for (let i = 0; i < 256; i++) {
    if (l[i] > max) max = l[i];
    if (r[i] > max) max = r[i];
    if (g[i] > max) max = g[i];
    if (b[i] > max) max = b[i];
  }
  return { r, g, b, l, max };
}

function copyMasked(dst: ImageData, src: ImageData, mask: Uint8Array | null): void {
  if (!mask) return;
  const dd = dst.data;
  const sd = src.data;
  for (let p = 0; p < mask.length; p++) {
    if (!mask[p]) {
      const i = p * 4;
      dd[i] = sd[i];
      dd[i + 1] = sd[i + 1];
      dd[i + 2] = sd[i + 2];
      dd[i + 3] = sd[i + 3];
    }
  }
}

export function processInvert(src: ImageData, mask: Uint8Array | null): ImageData {
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  const d = out.data;
  for (let p = 0; p < src.width * src.height; p++) {
    if (mask && !mask[p]) continue;
    const i = p * 4;
    d[i] = 255 - d[i];
    d[i + 1] = 255 - d[i + 1];
    d[i + 2] = 255 - d[i + 2];
  }
  return out;
}

export function processGrayscale(src: ImageData, mask: Uint8Array | null): ImageData {
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  const d = out.data;
  for (let p = 0; p < src.width * src.height; p++) {
    if (mask && !mask[p]) continue;
    const i = p * 4;
    const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    d[i] = lum;
    d[i + 1] = lum;
    d[i + 2] = lum;
  }
  return out;
}

export function processSepia(src: ImageData, mask: Uint8Array | null): ImageData {
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  const d = out.data;
  for (let p = 0; p < src.width * src.height; p++) {
    if (mask && !mask[p]) continue;
    const i = p * 4;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    d[i] = clampByte(r * 0.393 + g * 0.769 + b * 0.189);
    d[i + 1] = clampByte(r * 0.349 + g * 0.686 + b * 0.168);
    d[i + 2] = clampByte(r * 0.272 + g * 0.534 + b * 0.131);
  }
  return out;
}

export function processAutoLevels(src: ImageData, mask: Uint8Array | null): ImageData {
  const d = src.data;
  let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
  for (let p = 0; p < src.width * src.height; p++) {
    if (mask && !mask[p]) continue;
    const i = p * 4;
    if (d[i + 3] < 8) continue;
    if (d[i] < minR) minR = d[i];
    if (d[i] > maxR) maxR = d[i];
    if (d[i + 1] < minG) minG = d[i + 1];
    if (d[i + 1] > maxG) maxG = d[i + 1];
    if (d[i + 2] < minB) minB = d[i + 2];
    if (d[i + 2] > maxB) maxB = d[i + 2];
  }
  const out = new ImageData(new Uint8ClampedArray(d), src.width, src.height);
  const od = out.data;
  const rngR = Math.max(1, maxR - minR);
  const rngG = Math.max(1, maxG - minG);
  const rngB = Math.max(1, maxB - minB);
  for (let p = 0; p < src.width * src.height; p++) {
    if (mask && !mask[p]) continue;
    const i = p * 4;
    od[i] = clampByte(((d[i] - minR) / rngR) * 255);
    od[i + 1] = clampByte(((d[i + 1] - minG) / rngG) * 255);
    od[i + 2] = clampByte(((d[i + 2] - minB) / rngB) * 255);
  }
  return out;
}

function applyConvolution(
  src: ImageData,
  kernel: number[],
  size: number,
  factor = 1,
  bias = 0,
  mask: Uint8Array | null = null
): ImageData {
  const w = src.width;
  const h = src.height;
  const sd = src.data;
  const out = new ImageData(new Uint8ClampedArray(sd), w, h);
  const dd = out.data;
  const half = Math.floor(size / 2);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (mask && !mask[p]) continue;
      let r = 0, g = 0, b = 0;
      for (let ky = 0; ky < size; ky++) {
        const sy = Math.min(h - 1, Math.max(0, y + ky - half));
        for (let kx = 0; kx < size; kx++) {
          const sx = Math.min(w - 1, Math.max(0, x + kx - half));
          const si = (sy * w + sx) * 4;
          const kv = kernel[ky * size + kx];
          r += sd[si] * kv;
          g += sd[si + 1] * kv;
          b += sd[si + 2] * kv;
        }
      }
      const di = p * 4;
      dd[di] = clampByte(r * factor + bias);
      dd[di + 1] = clampByte(g * factor + bias);
      dd[di + 2] = clampByte(b * factor + bias);
    }
  }
  return out;
}

function applyBoxBlur(src: ImageData, radius: number, mask: Uint8Array | null): ImageData {
  const r = Math.max(1, Math.min(16, Math.round(radius)));
  const w = src.width;
  const h = src.height;
  const cur = new Uint8ClampedArray(src.data);
  const tmp = new Uint8ClampedArray(src.data.length);

  // Two-pass separable box blur approximation of Gaussian
  for (let pass = 0; pass < 2; pass++) {
    // Horizontal
    for (let y = 0; y < h; y++) {
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        let sr = 0, sg = 0, sb = 0, sa = 0, count = 0;
        const xMin = Math.max(0, x - r);
        const xMax = Math.min(w - 1, x + r);
        for (let kx = xMin; kx <= xMax; kx++) {
          const i = (rowOff + kx) * 4;
          sr += cur[i];
          sg += cur[i + 1];
          sb += cur[i + 2];
          sa += cur[i + 3];
          count++;
        }
        const di = (rowOff + x) * 4;
        tmp[di] = sr / count;
        tmp[di + 1] = sg / count;
        tmp[di + 2] = sb / count;
        tmp[di + 3] = sa / count;
      }
    }
    // Vertical
    for (let y = 0; y < h; y++) {
      const yMin = Math.max(0, y - r);
      const yMax = Math.min(h - 1, y + r);
      for (let x = 0; x < w; x++) {
        let sr = 0, sg = 0, sb = 0, sa = 0, count = 0;
        for (let ky = yMin; ky <= yMax; ky++) {
          const i = (ky * w + x) * 4;
          sr += tmp[i];
          sg += tmp[i + 1];
          sb += tmp[i + 2];
          sa += tmp[i + 3];
          count++;
        }
        const di = (y * w + x) * 4;
        cur[di] = sr / count;
        cur[di + 1] = sg / count;
        cur[di + 2] = sb / count;
        cur[di + 3] = sa / count;
      }
    }
  }
  const out = new ImageData(cur, w, h);
  copyMasked(out, src, mask);
  return out;
}

export function processEmboss(src: ImageData, mask: Uint8Array | null): ImageData {
  return applyConvolution(src, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 3, 1, 128, mask);
}

export function processEdgeDetect(src: ImageData, mask: Uint8Array | null): ImageData {
  const w = src.width;
  const h = src.height;
  const sd = src.data;
  const out = new ImageData(new Uint8ClampedArray(sd), w, h);
  const dd = out.data;
  const gxK = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const gyK = [-1, -2, -1, 0, 0, 0, 1, 2, 1];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (mask && !mask[p]) continue;
      let gx = 0, gy = 0;
      for (let ky = -1; ky <= 1; ky++) {
        const sy = Math.min(h - 1, Math.max(0, y + ky));
        for (let kx = -1; kx <= 1; kx++) {
          const sx = Math.min(w - 1, Math.max(0, x + kx));
          const si = (sy * w + sx) * 4;
          const lum = 0.299 * sd[si] + 0.587 * sd[si + 1] + 0.114 * sd[si + 2];
          const kIdx = (ky + 1) * 3 + (kx + 1);
          gx += lum * gxK[kIdx];
          gy += lum * gyK[kIdx];
        }
      }
      const mag = clampByte(Math.sqrt(gx * gx + gy * gy));
      const di = p * 4;
      dd[di] = mag;
      dd[di + 1] = mag;
      dd[di + 2] = mag;
    }
  }
  return out;
}

export function processAdjustment(
  src: ImageData,
  kind: GimpAdjustmentKind,
  params: GimpAdjustmentParams,
  mask: Uint8Array | null
): ImageData {
  const w = src.width;
  const h = src.height;

  if (kind === 'blur') {
    return applyBoxBlur(src, params.blurRadius, mask);
  }
  if (kind === 'sharpen') {
    const a = params.sharpenAmount;
    return applyConvolution(src, [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0], 3, 1, 0, mask);
  }

  const out = new ImageData(new Uint8ClampedArray(src.data), w, h);
  const d = out.data;

  if (kind === 'brightness-contrast') {
    const bOff = (params.brightness / 100) * 128;
    const cVal = (params.contrast / 100) * 255;
    const factor = (259 * (cVal + 255)) / (255 * (259 - cVal));
    for (let p = 0; p < w * h; p++) {
      if (mask && !mask[p]) continue;
      const i = p * 4;
      d[i] = clampByte(factor * (d[i] + bOff - 128) + 128);
      d[i + 1] = clampByte(factor * (d[i + 1] + bOff - 128) + 128);
      d[i + 2] = clampByte(factor * (d[i + 2] + bOff - 128) + 128);
    }
    return out;
  }

  if (kind === 'hue-saturation') {
    for (let p = 0; p < w * h; p++) {
      if (mask && !mask[p]) continue;
      const i = p * 4;
      const [hh, ss, ll] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
      const nh = hh + params.hue;
      const ns = Math.max(0, Math.min(100, ss + params.saturation));
      const nl = Math.max(0, Math.min(100, ll + params.lightness * 0.5));
      const [nr, ng, nb] = hslToRgb(nh, ns, nl);
      d[i] = nr;
      d[i + 1] = ng;
      d[i + 2] = nb;
    }
    return out;
  }

  if (kind === 'levels') {
    const bp = Math.min(254, Math.max(0, params.blackPoint));
    const wp = Math.max(bp + 1, Math.min(255, params.whitePoint));
    const invG = 1 / Math.max(0.15, params.gamma);
    const rng = wp - bp;
    const lut = new Uint8Array(256);
    for (let v = 0; v < 256; v++) {
      const norm = Math.max(0, Math.min(1, (v - bp) / rng));
      lut[v] = clampByte(Math.pow(norm, invG) * 255);
    }
    for (let p = 0; p < w * h; p++) {
      if (mask && !mask[p]) continue;
      const i = p * 4;
      d[i] = lut[d[i]];
      d[i + 1] = lut[d[i + 1]];
      d[i + 2] = lut[d[i + 2]];
    }
    return out;
  }

  if (kind === 'posterize') {
    const levels = Math.max(2, Math.min(16, Math.round(params.posterizeLevels)));
    const step = 255 / (levels - 1);
    for (let p = 0; p < w * h; p++) {
      if (mask && !mask[p]) continue;
      const i = p * 4;
      d[i] = clampByte(Math.round(d[i] / step) * step);
      d[i + 1] = clampByte(Math.round(d[i + 1] / step) * step);
      d[i + 2] = clampByte(Math.round(d[i + 2] / step) * step);
    }
    return out;
  }

  if (kind === 'threshold') {
    const thr = params.thresholdLevel;
    for (let p = 0; p < w * h; p++) {
      if (mask && !mask[p]) continue;
      const i = p * 4;
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = lum >= thr ? 255 : 0;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
    return out;
  }

  if (kind === 'noise') {
    const amt = params.noiseAmount * 1.6;
    for (let p = 0; p < w * h; p++) {
      if (mask && !mask[p]) continue;
      const i = p * 4;
      if (params.noiseMono) {
        const n = (Math.random() - 0.5) * amt;
        d[i] = clampByte(d[i] + n);
        d[i + 1] = clampByte(d[i + 1] + n);
        d[i + 2] = clampByte(d[i + 2] + n);
      } else {
        d[i] = clampByte(d[i] + (Math.random() - 0.5) * amt);
        d[i + 1] = clampByte(d[i + 1] + (Math.random() - 0.5) * amt);
        d[i + 2] = clampByte(d[i + 2] + (Math.random() - 0.5) * amt);
      }
    }
    return out;
  }

  if (kind === 'pixelate') {
    const sz = Math.max(2, Math.min(48, Math.round(params.pixelSize)));
    for (let by = 0; by < h; by += sz) {
      for (let bx = 0; bx < w; bx += sz) {
        let sr = 0, sg = 0, sb = 0, sa = 0, c = 0;
        const yEnd = Math.min(h, by + sz);
        const xEnd = Math.min(w, bx + sz);
        for (let y = by; y < yEnd; y++) {
          for (let x = bx; x < xEnd; x++) {
            const i = (y * w + x) * 4;
            sr += d[i];
            sg += d[i + 1];
            sb += d[i + 2];
            sa += d[i + 3];
            c++;
          }
        }
        const mr = sr / c;
        const mg = sg / c;
        const mb = sb / c;
        const ma = sa / c;
        for (let y = by; y < yEnd; y++) {
          for (let x = bx; x < xEnd; x++) {
            const p = y * w + x;
            if (mask && !mask[p]) continue;
            const i = p * 4;
            d[i] = mr;
            d[i + 1] = mg;
            d[i + 2] = mb;
            d[i + 3] = ma;
          }
        }
      }
    }
    return out;
  }

  if (kind === 'vignette') {
    const strength = params.vignetteStrength / 100;
    const cx = w / 2;
    const cy = h / 2;
    const maxD = Math.sqrt(cx * cx + cy * cy);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (mask && !mask[p]) continue;
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy) / maxD;
        const factor = Math.max(0, 1 - strength * Math.pow(dist, 2.2));
        const i = p * 4;
        d[i] = clampByte(d[i] * factor);
        d[i + 1] = clampByte(d[i + 1] * factor);
        d[i + 2] = clampByte(d[i + 2] * factor);
      }
    }
    return out;
  }

  return out;
}

export function loadImageFileToCanvas(file: File): Promise<{ canvas: HTMLCanvasElement; name: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = createCanvas(img.naturalWidth || img.width, img.naturalHeight || img.height);
      const ctx = c.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      resolve({ canvas: c, name: file.name.replace(/\.[^.]+$/, '') || 'Camada' });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível ler o arquivo de imagem.'));
    };
    img.src = url;
  });
}

export function exportCanvasAsBlob(
  canvas: HTMLCanvasElement,
  mime: 'image/png' | 'image/jpeg' | 'image/webp',
  quality = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Falha ao gerar arquivo exportado.'));
      },
      mime,
      quality
    );
  });
}

export function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function serializeGimpProject(
  name: string,
  width: number,
  height: number,
  activeLayerId: string,
  layers: GimpLayer[]
): GimpSerializedProject {
  return {
    schema: GIMP_PROJECT_SCHEMA,
    name,
    width,
    height,
    activeLayerId,
    savedAt: new Date().toISOString(),
    layers: layers.map((l) => ({
      id: l.id,
      name: l.name,
      visible: l.visible,
      locked: l.locked,
      opacity: l.opacity,
      blendMode: l.blendMode,
      offsetX: l.offsetX,
      offsetY: l.offsetY,
      pngDataUrl: l.canvas.toDataURL('image/png'),
    })),
  };
}

export async function deserializeGimpProject(
  raw: string
): Promise<{
  name: string;
  width: number;
  height: number;
  activeLayerId: string;
  layers: GimpLayer[];
}> {
  const parsed = JSON.parse(raw) as Partial<GimpSerializedProject>;
  if (parsed.schema !== GIMP_PROJECT_SCHEMA || !Array.isArray(parsed.layers) || parsed.layers.length === 0) {
    throw new Error('Arquivo de projeto inválido (esperado wazzima-gimp-project/v1).');
  }
  const width = Math.max(1, Math.min(8192, Number(parsed.width) || 800));
  const height = Math.max(1, Math.min(8192, Number(parsed.height) || 600));
  const layers: GimpLayer[] = [];

  for (const sl of parsed.layers) {
    const canvas = await new Promise<HTMLCanvasElement>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = createCanvas(img.naturalWidth || width, img.naturalHeight || height);
        const ctx = c.getContext('2d');
        if (ctx) ctx.drawImage(img, 0, 0);
        resolve(c);
      };
      img.onerror = () => resolve(createCanvas(width, height));
      img.src = sl.pngDataUrl || '';
    });
    layers.push({
      id: sl.id || makeLayerId(),
      name: sl.name || 'Camada',
      visible: sl.visible !== false,
      locked: Boolean(sl.locked),
      opacity: typeof sl.opacity === 'number' ? Math.max(0, Math.min(100, sl.opacity)) : 100,
      blendMode: sl.blendMode || 'source-over',
      offsetX: Number(sl.offsetX) || 0,
      offsetY: Number(sl.offsetY) || 0,
      canvas,
    });
  }

  return {
    name: parsed.name || 'Projeto sem título',
    width,
    height,
    activeLayerId: parsed.activeLayerId || layers[layers.length - 1].id,
    layers,
  };
}

export function seedWelcomeLayer(width: number, height: number): GimpLayer[] {
  const bg = createEmptyLayer(width, height, 'Plano de Fundo', '#ffffff');
  const art = createEmptyLayer(width, height, 'Camada 1');
  const ctx = art.canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#1d4ed8');
    grad.addColorStop(0.55, '#0f766e');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.08;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;

    // Subtle geometric composition on Camada 1 so the user can immediately test layers/blend/filters
    const cx = width * 0.5;
    const cy = height * 0.48;
    const r = Math.min(width, height) * 0.2;

    const orb = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    orb.addColorStop(0, '#7dd3fc');
    orb.addColorStop(0.5, '#0284c7');
    orb.addColorStop(1, '#0f172a');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = orb;
    ctx.fill();

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(width * 0.12, height * 0.12, width * 0.76, height * 0.76);

    ctx.fillStyle = '#0f172a';
    ctx.font = `600 ${Math.max(16, Math.round(height * 0.036))}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Estúdio Gráfico — Camada Editável', cx, cy + r + Math.max(28, height * 0.06));
    ctx.fillStyle = '#475569';
    ctx.font = `400 ${Math.max(12, Math.round(height * 0.022))}px system-ui, -apple-system, sans-serif`;
    ctx.fillText('Use pincel, seleções, filtros, modos de mesclagem ou importe uma imagem', cx, cy + r + Math.max(52, height * 0.1));
  }
  return [bg, art];
}
