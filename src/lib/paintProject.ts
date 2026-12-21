export const WAZZIMA_PAINT_JSON_SCHEMA = 'wazzima-paint-json/v1' as const;

export const PAINT_MIN_WIDTH = 32;
export const PAINT_MAX_WIDTH = 2400;
export const PAINT_MIN_HEIGHT = 32;
export const PAINT_MAX_HEIGHT = 1800;

/** Strict limit keeping full Firestore documents safely under 1 MiB */
export const WIKI_IMAGE_MAX_JSON_BYTES = 700_000;
export const PAINT_IMPORT_MAX_JSON_BYTES = 6_000_000;

export type PaintToolId =
  | 'pencil'
  | 'brush'
  | 'eraser'
  | 'fill'
  | 'eyedropper'
  | 'text'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'select';

export type PaintShapeFillMode = 'outline' | 'filled' | 'both';
export type PaintResizeMode = 'scale' | 'canvas';
export type PaintResizeAnchor = 'top-left' | 'center';

export type PaintOperation =
  | {
      kind: 'clear';
      color: string;
    }
  | {
      kind: 'stroke';
      tool: 'pencil' | 'brush' | 'eraser';
      color: string;
      size: number;
      points: Array<[number, number]>;
    }
  | {
      kind: 'line';
      color: string;
      size: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }
  | {
      kind: 'rect';
      color: string;
      fillColor?: string;
      size: number;
      fillMode: PaintShapeFillMode;
      x: number;
      y: number;
      w: number;
      h: number;
    }
  | {
      kind: 'ellipse';
      color: string;
      fillColor?: string;
      size: number;
      fillMode: PaintShapeFillMode;
      x: number;
      y: number;
      w: number;
      h: number;
    }
  | {
      kind: 'fill';
      color: string;
      x: number;
      y: number;
    }
  | {
      kind: 'text';
      color: string;
      fontFamily: string;
      fontSizePx: number;
      bold: boolean;
      text: string;
      x: number;
      y: number;
    }
  | {
      kind: 'clear-rect';
      color: string;
      x: number;
      y: number;
      w: number;
      h: number;
    }
  | {
      kind: 'transform';
      action: 'rotate-cw' | 'flip-h' | 'flip-v';
    }
  | {
      kind: 'resize';
      width: number;
      height: number;
      mode: PaintResizeMode;
      anchor?: PaintResizeAnchor;
      backgroundColor?: string;
    };

export interface WazzimaPaintProjectV1 {
  schema: typeof WAZZIMA_PAINT_JSON_SCHEMA;
  id: string;
  title: string;
  author: string;
  width: number;
  height: number;
  backgroundColor: string;
  createdAtIso: string;
  updatedAtIso: string;
  operations: PaintOperation[];
  rasterSnapshotDataUrl?: string;
}

export const MS_PAINT_PALETTE: string[] = [
  '#000000',
  '#7f7f7f',
  '#880015',
  '#ed1c24',
  '#ff7f27',
  '#fff200',
  '#22b14c',
  '#00a2e8',
  '#3f48cc',
  '#a349a4',
  '#1e293b',
  '#0f766e',
  '#b91c1c',
  '#1d4ed8',
  '#ffffff',
  '#c3c3c3',
  '#b97a57',
  '#ffaec9',
  '#ffc90e',
  '#efe4b0',
  '#b5e61d',
  '#99d9ea',
  '#7092be',
  '#c8bfe7',
  '#e2e8f0',
  '#99f6e4',
  '#fecaca',
  '#bfdbfe',
];

export const PAINT_BRUSH_SIZES = [1, 2, 4, 6, 10, 16, 24] as const;

export const PAINT_FONT_FAMILIES = [
  'Arial',
  'Georgia',
  'Courier New',
  'Verdana',
  'Calibri',
] as const;

export const PAINT_CANVAS_PRESETS: Array<{ label: string; width: number; height: number }> = [
  { label: '320 × 240 (Miniatura)', width: 320, height: 240 },
  { label: '512 × 512 (Ícone / Quadrado)', width: 512, height: 512 },
  { label: '640 × 480 (Clássico)', width: 640, height: 480 },
  { label: '800 × 600 (Padrão)', width: 800, height: 600 },
  { label: '960 × 540 (Widescreen)', width: 960, height: 540 },
  { label: '1280 × 720 (HD)', width: 1280, height: 720 },
];

export function clampPaintWidth(raw: number): number {
  if (!Number.isFinite(raw)) return 800;
  return Math.min(PAINT_MAX_WIDTH, Math.max(PAINT_MIN_WIDTH, Math.round(raw)));
}

export function clampPaintHeight(raw: number): number {
  if (!Number.isFinite(raw)) return 540;
  return Math.min(PAINT_MAX_HEIGHT, Math.max(PAINT_MIN_HEIGHT, Math.round(raw)));
}

export function sanitizePaintHexColor(raw: unknown, fallback = '#000000'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function sanitizePaintDataUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (
    /^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) &&
    trimmed.length <= 4_500_000
  ) {
    return trimmed;
  }
  return undefined;
}

export function createEmptyPaintProject(
  author = 'Colaborador Wiki',
  width = 800,
  height = 540
): WazzimaPaintProjectV1 {
  const now = new Date().toISOString();
  return {
    schema: WAZZIMA_PAINT_JSON_SCHEMA,
    id: `paint_${Date.now().toString(36)}`,
    title: 'Desenho_sem_titulo',
    author: String(author || 'Colaborador Wiki').slice(0, 100),
    width: clampPaintWidth(width),
    height: clampPaintHeight(height),
    backgroundColor: '#ffffff',
    createdAtIso: now,
    updatedAtIso: now,
    operations: [],
  };
}

export function normalizePaintFileName(
  title: string,
  ext: 'json' | 'png' | 'jpg' | 'gif'
): string {
  const base = (title || 'desenho_paint')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.(json|png|jpg|jpeg|gif)$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 95);
  return `${base || 'desenho_paint'}.${ext}`;
}

export function sanitizeImageDocId(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56);
  return cleaned || `img_${Date.now().toString(36)}`;
}

export function isWazzimaPaintPayload(obj: unknown): obj is WazzimaPaintProjectV1 {
  if (!obj || typeof obj !== 'object') return false;
  const rec = obj as Record<string, unknown>;
  return (
    rec.schema === WAZZIMA_PAINT_JSON_SCHEMA &&
    typeof rec.width === 'number' &&
    typeof rec.height === 'number'
  );
}

export function getUtf8ByteLength(str: string): number {
  return new TextEncoder().encode(str).length;
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function hexToRgbaTuple(hex: string): [number, number, number, number] {
  const clean = sanitizePaintHexColor(hex, '#000000');
  return [
    Number.parseInt(clean.slice(1, 3), 16),
    Number.parseInt(clean.slice(3, 5), 16),
    Number.parseInt(clean.slice(5, 7), 16),
    255,
  ];
}

export function floodFillCanvasContext(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillHex: string,
  tolerance = 22
): void {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const startOffset = (sy * width + sx) * 4;
  const tr = data[startOffset];
  const tg = data[startOffset + 1];
  const tb = data[startOffset + 2];
  const ta = data[startOffset + 3];
  const [fr, fg, fb, fa] = hexToRgbaTuple(fillHex);
  if (tr === fr && tg === fg && tb === fb && ta === fa) return;
  const visited = new Uint8Array(width * height);
  const matchesTarget = (pixelIndex: number): boolean => {
    const off = pixelIndex * 4;
    return (
      Math.abs(data[off] - tr) <= tolerance &&
      Math.abs(data[off + 1] - tg) <= tolerance &&
      Math.abs(data[off + 2] - tb) <= tolerance &&
      Math.abs(data[off + 3] - ta) <= tolerance
    );
  };
  const stack: number[] = [sy * width + sx];
  while (stack.length > 0) {
    const idx = stack.pop()!;
    if (visited[idx]) continue;
    if (!matchesTarget(idx)) continue;
    const x = idx % width;
    const y = Math.floor(idx / width);
    let left = x;
    while (left > 0 && !visited[y * width + left - 1] && matchesTarget(y * width + left - 1)) {
      left -= 1;
    }
    let right = x;
    while (
      right < width - 1 &&
      !visited[y * width + right + 1] &&
      matchesTarget(y * width + right + 1)
    ) {
      right += 1;
    }
    for (let xi = left; xi <= right; xi += 1) {
      const p = y * width + xi;
      visited[p] = 1;
      const off = p * 4;
      data[off] = fr;
      data[off + 1] = fg;
      data[off + 2] = fb;
      data[off + 3] = fa;
      if (y > 0) {
        const up = (y - 1) * width + xi;
        if (!visited[up] && matchesTarget(up)) stack.push(up);
      }
      if (y < height - 1) {
        const down = (y + 1) * width + xi;
        if (!visited[down] && matchesTarget(down)) stack.push(down);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Resizes a canvas either by scaling its bitmap smoothly or changing canvas bounds (crop/expand).
 */
export function resizeCanvasInPlace(
  canvas: HTMLCanvasElement,
  nextWidth: number,
  nextHeight: number,
  mode: PaintResizeMode,
  anchor: PaintResizeAnchor = 'top-left',
  backgroundColor = '#ffffff'
): void {
  const safeW = clampPaintWidth(nextWidth);
  const safeH = clampPaintHeight(nextHeight);
  const temp = document.createElement('canvas');
  temp.width = canvas.width;
  temp.height = canvas.height;
  const tctx = temp.getContext('2d');
  if (!tctx) return;
  tctx.drawImage(canvas, 0, 0);

  canvas.width = safeW;
  canvas.height = safeH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  ctx.save();
  ctx.fillStyle = sanitizePaintHexColor(backgroundColor, '#ffffff');
  ctx.fillRect(0, 0, safeW, safeH);

  if (mode === 'scale') {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(temp, 0, 0, safeW, safeH);
  } else {
    const offsetX = anchor === 'center' ? Math.round((safeW - temp.width) / 2) : 0;
    const offsetY = anchor === 'center' ? Math.round((safeH - temp.height) / 2) : 0;
    ctx.drawImage(temp, offsetX, offsetY);
  }
  ctx.restore();
}

export function drawOperationOnContext(
  ctx: CanvasRenderingContext2D,
  op: PaintOperation
): void {
  if (op.kind === 'clear') {
    ctx.save();
    ctx.fillStyle = sanitizePaintHexColor(op.color, '#ffffff');
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
    return;
  }
  if (op.kind === 'clear-rect') {
    ctx.save();
    ctx.fillStyle = sanitizePaintHexColor(op.color, '#ffffff');
    ctx.fillRect(op.x, op.y, op.w, op.h);
    ctx.restore();
    return;
  }
  if (op.kind === 'stroke') {
    if (op.points.length === 0) return;
    ctx.save();
    ctx.strokeStyle = sanitizePaintHexColor(op.color, '#000000');
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = Math.max(1, Math.min(64, op.size));
    ctx.lineCap = op.tool === 'pencil' ? 'square' : 'round';
    ctx.lineJoin = op.tool === 'pencil' ? 'miter' : 'round';
    if (op.points.length === 1) {
      const [px, py] = op.points[0];
      ctx.beginPath();
      ctx.arc(px, py, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(op.points[0][0], op.points[0][1]);
    for (let i = 1; i < op.points.length; i += 1) {
      ctx.lineTo(op.points[i][0], op.points[i][1]);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (op.kind === 'line') {
    ctx.save();
    ctx.strokeStyle = sanitizePaintHexColor(op.color, '#000000');
    ctx.lineWidth = Math.max(1, Math.min(64, op.size));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(op.x1, op.y1);
    ctx.lineTo(op.x2, op.y2);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (op.kind === 'rect') {
    ctx.save();
    const strokeCol = sanitizePaintHexColor(op.color, '#000000');
    const fillCol = sanitizePaintHexColor(op.fillColor, '#ffffff');
    ctx.lineWidth = Math.max(1, Math.min(64, op.size));
    if (op.fillMode === 'filled' || op.fillMode === 'both') {
      ctx.fillStyle = op.fillMode === 'filled' ? strokeCol : fillCol;
      ctx.fillRect(op.x, op.y, op.w, op.h);
    }
    if (op.fillMode === 'outline' || op.fillMode === 'both') {
      ctx.strokeStyle = strokeCol;
      ctx.strokeRect(op.x, op.y, op.w, op.h);
    }
    ctx.restore();
    return;
  }
  if (op.kind === 'ellipse') {
    ctx.save();
    const strokeCol = sanitizePaintHexColor(op.color, '#000000');
    const fillCol = sanitizePaintHexColor(op.fillColor, '#ffffff');
    const cx = op.x + op.w / 2;
    const cy = op.y + op.h / 2;
    const rx = Math.abs(op.w) / 2;
    const ry = Math.abs(op.h) / 2;
    ctx.lineWidth = Math.max(1, Math.min(64, op.size));
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
    if (op.fillMode === 'filled' || op.fillMode === 'both') {
      ctx.fillStyle = op.fillMode === 'filled' ? strokeCol : fillCol;
      ctx.fill();
    }
    if (op.fillMode === 'outline' || op.fillMode === 'both') {
      ctx.strokeStyle = strokeCol;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (op.kind === 'fill') {
    floodFillCanvasContext(ctx, op.x, op.y, sanitizePaintHexColor(op.color, '#000000'));
    return;
  }
  if (op.kind === 'text') {
    ctx.save();
    ctx.fillStyle = sanitizePaintHexColor(op.color, '#000000');
    const safeSize = Math.min(120, Math.max(8, op.fontSizePx || 20));
    const safeFont = PAINT_FONT_FAMILIES.includes(
      op.fontFamily as (typeof PAINT_FONT_FAMILIES)[number]
    )
      ? op.fontFamily
      : 'Arial';
    ctx.font = `${op.bold ? 'bold ' : ''}${safeSize}px "${safeFont}", sans-serif`;
    ctx.textBaseline = 'top';
    const lines = String(op.text || '').split(/\r?\n/);
    lines.forEach((line, idx) => {
      ctx.fillText(line, op.x, op.y + idx * safeSize * 1.25);
    });
    ctx.restore();
    return;
  }
  if (op.kind === 'resize') {
    resizeCanvasInPlace(
      ctx.canvas,
      op.width,
      op.height,
      op.mode === 'canvas' ? 'canvas' : 'scale',
      op.anchor === 'center' ? 'center' : 'top-left',
      op.backgroundColor || '#ffffff'
    );
    return;
  }
  if (op.kind === 'transform') {
    const temp = document.createElement('canvas');
    temp.width = ctx.canvas.width;
    temp.height = ctx.canvas.height;
    const tctx = temp.getContext('2d');
    if (!tctx) return;
    tctx.drawImage(ctx.canvas, 0, 0);
    if (op.action === 'flip-h') {
      ctx.save();
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.translate(ctx.canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(temp, 0, 0);
      ctx.restore();
    } else if (op.action === 'flip-v') {
      ctx.save();
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.translate(0, ctx.canvas.height);
      ctx.scale(1, -1);
      ctx.drawImage(temp, 0, 0);
      ctx.restore();
    } else if (op.action === 'rotate-cw') {
      const nextW = temp.height;
      const nextH = temp.width;
      ctx.canvas.width = nextW;
      ctx.canvas.height = nextH;
      ctx.save();
      ctx.translate(nextW, 0);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(temp, 0, 0);
      ctx.restore();
    }
  }
}

export async function renderPaintProjectToCanvas(
  canvas: HTMLCanvasElement,
  project: WazzimaPaintProjectV1
): Promise<void> {
  const safeW = clampPaintWidth(project.width || 800);
  const safeH = clampPaintHeight(project.height || 540);
  canvas.width = safeW;
  canvas.height = safeH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  ctx.fillStyle = sanitizePaintHexColor(project.backgroundColor, '#ffffff');
  ctx.fillRect(0, 0, safeW, safeH);

  if (project.rasterSnapshotDataUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, safeW, safeH);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = project.rasterSnapshotDataUrl!;
    });
    return;
  }

  for (const op of project.operations) {
    drawOperationOnContext(ctx, op);
  }
}

function sanitizePaintOperations(rawOps: unknown): PaintOperation[] {
  if (!Array.isArray(rawOps)) return [];
  const clean: PaintOperation[] = [];
  for (const item of rawOps.slice(0, 2500)) {
    if (!item || typeof item !== 'object') continue;
    const op = item as Record<string, unknown>;
    const kind = String(op.kind || '');
    if (kind === 'clear') {
      clean.push({ kind: 'clear', color: sanitizePaintHexColor(op.color, '#ffffff') });
    } else if (kind === 'clear-rect') {
      clean.push({
        kind: 'clear-rect',
        color: sanitizePaintHexColor(op.color, '#ffffff'),
        x: Number(op.x) || 0,
        y: Number(op.y) || 0,
        w: Number(op.w) || 0,
        h: Number(op.h) || 0,
      });
    } else if (kind === 'stroke') {
      const tool =
        op.tool === 'pencil' || op.tool === 'eraser' ? op.tool : ('brush' as const);
      const rawPoints = Array.isArray(op.points) ? op.points : [];
      const points: Array<[number, number]> = [];
      for (const pt of rawPoints.slice(0, 4000)) {
        if (Array.isArray(pt) && pt.length >= 2) {
          points.push([Math.round(Number(pt[0]) || 0), Math.round(Number(pt[1]) || 0)]);
        }
      }
      if (points.length > 0) {
        clean.push({
          kind: 'stroke',
          tool,
          color: sanitizePaintHexColor(op.color, '#000000'),
          size: Math.min(64, Math.max(1, Number(op.size) || 2)),
          points,
        });
      }
    } else if (kind === 'line') {
      clean.push({
        kind: 'line',
        color: sanitizePaintHexColor(op.color, '#000000'),
        size: Math.min(64, Math.max(1, Number(op.size) || 2)),
        x1: Number(op.x1) || 0,
        y1: Number(op.y1) || 0,
        x2: Number(op.x2) || 0,
        y2: Number(op.y2) || 0,
      });
    } else if (kind === 'rect' || kind === 'ellipse') {
      const fillMode =
        op.fillMode === 'filled' || op.fillMode === 'both' ? op.fillMode : 'outline';
      clean.push({
        kind,
        color: sanitizePaintHexColor(op.color, '#000000'),
        fillColor: sanitizePaintHexColor(op.fillColor, '#ffffff'),
        size: Math.min(64, Math.max(1, Number(op.size) || 2)),
        fillMode,
        x: Number(op.x) || 0,
        y: Number(op.y) || 0,
        w: Number(op.w) || 0,
        h: Number(op.h) || 0,
      });
    } else if (kind === 'fill') {
      clean.push({
        kind: 'fill',
        color: sanitizePaintHexColor(op.color, '#000000'),
        x: Math.round(Number(op.x) || 0),
        y: Math.round(Number(op.y) || 0),
      });
    } else if (kind === 'text') {
      clean.push({
        kind: 'text',
        color: sanitizePaintHexColor(op.color, '#000000'),
        fontFamily: typeof op.fontFamily === 'string' ? op.fontFamily : 'Arial',
        fontSizePx: Math.min(120, Math.max(8, Number(op.fontSizePx) || 20)),
        bold: Boolean(op.bold),
        text: String(op.text || '').slice(0, 1000),
        x: Number(op.x) || 0,
        y: Number(op.y) || 0,
      });
    } else if (kind === 'resize') {
      clean.push({
        kind: 'resize',
        width: clampPaintWidth(Number(op.width) || 800),
        height: clampPaintHeight(Number(op.height) || 540),
        mode: op.mode === 'canvas' ? 'canvas' : 'scale',
        anchor: op.anchor === 'center' ? 'center' : 'top-left',
        backgroundColor: sanitizePaintHexColor(op.backgroundColor, '#ffffff'),
      });
    } else if (kind === 'transform') {
      const action =
        op.action === 'flip-h' || op.action === 'flip-v' ? op.action : 'rotate-cw';
      clean.push({ kind: 'transform', action });
    }
  }
  return clean;
}

export function parseImportedPaintJson(
  rawTextOrObj: string | unknown,
  fallbackTitle = 'Modelo_Importado'
): { ok: true; project: WazzimaPaintProjectV1 } | { ok: false; error: string } {
  let parsed: unknown = rawTextOrObj;
  if (typeof rawTextOrObj === 'string') {
    const trimmed = rawTextOrObj.trim();
    if (!trimmed) {
      return { ok: false, error: 'O arquivo JSON selecionado está vazio.' };
    }
    if (getUtf8ByteLength(trimmed) > PAINT_IMPORT_MAX_JSON_BYTES) {
      return { ok: false, error: 'O arquivo JSON excede o tamanho máximo suportado (6 MB).' };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { ok: false, error: 'JSON inválido. Selecione um modelo .json válido do editor.' };
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Estrutura JSON inválida para o editor de imagem.' };
  }
  const root = parsed as Record<string, unknown>;
  const candidate =
    root.payload && typeof root.payload === 'object' && isWazzimaPaintPayload(root.payload)
      ? (root.payload as unknown as Record<string, unknown>)
      : root;
  if (candidate.schema !== WAZZIMA_PAINT_JSON_SCHEMA && !Array.isArray(candidate.operations)) {
    return {
      ok: false,
      error: `Formato JSON não reconhecido. Esperado modelo "${WAZZIMA_PAINT_JSON_SCHEMA}".`,
    };
  }
  const now = new Date().toISOString();
  const width = clampPaintWidth(Number(candidate.width) || 800);
  const height = clampPaintHeight(Number(candidate.height) || 540);
  return {
    ok: true,
    project: {
      schema: WAZZIMA_PAINT_JSON_SCHEMA,
      id:
        typeof candidate.id === 'string' && candidate.id.trim()
          ? sanitizeImageDocId(candidate.id.trim())
          : `paint_${Date.now().toString(36)}`,
      title:
        typeof candidate.title === 'string' && candidate.title.trim()
          ? candidate.title.trim().slice(0, 120)
          : fallbackTitle,
      author:
        typeof candidate.author === 'string' && candidate.author.trim()
          ? candidate.author.trim().slice(0, 100)
          : 'Colaborador Wiki',
      width,
      height,
      backgroundColor: sanitizePaintHexColor(candidate.backgroundColor, '#ffffff'),
      createdAtIso:
        typeof candidate.createdAtIso === 'string' && candidate.createdAtIso
          ? candidate.createdAtIso
          : now,
      updatedAtIso:
        typeof candidate.updatedAtIso === 'string' && candidate.updatedAtIso
          ? candidate.updatedAtIso
          : now,
      operations: sanitizePaintOperations(candidate.operations),
      rasterSnapshotDataUrl: sanitizePaintDataUrl(candidate.rasterSnapshotDataUrl),
    },
  };
}

/**
 * Serializes a paint project compactly for Firestore storage (<= WIKI_IMAGE_MAX_JSON_BYTES).
 * When a project uses a raster snapshot or large op list that exceeds the budget,
 * automatically re-encodes the rendered canvas as WebP/JPEG so it fits cleanly.
 */
export function buildFirestorePaintPayload(
  project: WazzimaPaintProjectV1,
  canvas?: HTMLCanvasElement | null
): {
  ok: true;
  json: string;
  sizeBytes: number;
  compressed: boolean;
  finalWidth: number;
  finalHeight: number;
} | { ok: false; error: string } {
  const directJson = JSON.stringify(project);
  const directSize = getUtf8ByteLength(directJson);
  if (directSize <= WIKI_IMAGE_MAX_JSON_BYTES) {
    return {
      ok: true,
      json: directJson,
      sizeBytes: directSize,
      compressed: false,
      finalWidth: project.width,
      finalHeight: project.height,
    };
  }

  if (!canvas) {
    return {
      ok: false,
      error: `O JSON exportado tem ${formatByteSize(directSize)}, acima do limite de ${formatByteSize(
        WIKI_IMAGE_MAX_JSON_BYTES
      )} do Firestore. Redimensione a imagem para reduzir o tamanho.`,
    };
  }

  // Try progressive compression preserving dimensions first, then gentle downscaling
  const scales = [1, 0.85, 0.7, 0.55, 0.4];
  const qualities = [0.86, 0.74, 0.62, 0.5];

  for (const scale of scales) {
    const w = clampPaintWidth(canvas.width * scale);
    const h = clampPaintHeight(canvas.height * scale);
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d');
    if (!tctx) continue;
    tctx.fillStyle = sanitizePaintHexColor(project.backgroundColor, '#ffffff');
    tctx.fillRect(0, 0, w, h);
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(canvas, 0, 0, w, h);

    for (const quality of qualities) {
      const dataUrl = tmp.toDataURL('image/webp', quality);
      const compactProject: WazzimaPaintProjectV1 = {
        ...project,
        width: w,
        height: h,
        operations: [],
        rasterSnapshotDataUrl: dataUrl,
        updatedAtIso: new Date().toISOString(),
      };
      const json = JSON.stringify(compactProject);
      const sizeBytes = getUtf8ByteLength(json);
      if (sizeBytes <= WIKI_IMAGE_MAX_JSON_BYTES) {
        return {
          ok: true,
          json,
          sizeBytes,
          compressed: true,
          finalWidth: w,
          finalHeight: h,
        };
      }
    }

    // Fallback JPEG (older WebViews)
    const jpegUrl = tmp.toDataURL('image/jpeg', 0.72);
    const jpegProject: WazzimaPaintProjectV1 = {
      ...project,
      width: w,
      height: h,
      operations: [],
      rasterSnapshotDataUrl: jpegUrl,
      updatedAtIso: new Date().toISOString(),
    };
    const jpegJson = JSON.stringify(jpegProject);
    const jpegSize = getUtf8ByteLength(jpegJson);
    if (jpegSize <= WIKI_IMAGE_MAX_JSON_BYTES) {
      return {
        ok: true,
        json: jpegJson,
        sizeBytes: jpegSize,
        compressed: true,
        finalWidth: w,
        finalHeight: h,
      };
    }
  }

  return {
    ok: false,
    error: `Não foi possível comprimir a imagem abaixo de ${formatByteSize(
      WIKI_IMAGE_MAX_JSON_BYTES
    )}. Use a ferramenta Redimensionar para diminuir as dimensões.`,
  };
}
