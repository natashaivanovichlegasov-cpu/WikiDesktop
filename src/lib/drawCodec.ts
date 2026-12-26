export type DrawShapeKind =
  | 'rect'
  | 'roundrect'
  | 'ellipse'
  | 'diamond'
  | 'triangle'
  | 'line'
  | 'arrow'
  | 'text'
  | 'note';

export interface DrawShape {
  id: string;
  kind: DrawShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  dashed: boolean;
  opacity: number; // 0.1..1
  label: string;
  textColor: string;
  fontSize: number;
  visible: boolean;
  locked: boolean;
}

export interface DrawDocument {
  id: string;
  title: string;
  width: number;
  height: number;
  background: string;
  gridSnap: boolean;
  shapes: DrawShape[];
  createdAt: string;
  updatedAt: string;
}

export const DRAW_STORAGE_KEY = 'wazzima_draw_studio_v1';

export const DRAW_SHAPE_LABELS: Record<DrawShapeKind, string> = {
  rect: 'Retângulo',
  roundrect: 'Retângulo arredondado',
  ellipse: 'Elipse',
  diamond: 'Losango (Decisão)',
  triangle: 'Triângulo',
  line: 'Linha',
  arrow: 'Seta',
  text: 'Texto',
  note: 'Nota adesiva',
};

export function makeDrawId(prefix = 'shp'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createShape(kind: DrawShapeKind, x = 140, y = 120): DrawShape {
  const defaults: Record<DrawShapeKind, Partial<DrawShape>> = {
    rect: { w: 150, h: 72, fill: '#dbeafe', stroke: '#1d4ed8', label: 'Etapa', textColor: '#1e3a8a' },
    roundrect: { w: 160, h: 68, fill: '#dcfce7', stroke: '#15803d', label: 'Início / Fim', textColor: '#14532d' },
    ellipse: { w: 120, h: 80, fill: '#fef3c7', stroke: '#b45309', label: 'Estado', textColor: '#78350f' },
    diamond: { w: 150, h: 96, fill: '#fce7f3', stroke: '#be185d', label: 'Decisão?', textColor: '#831843' },
    triangle: { w: 120, h: 100, fill: '#e0e7ff', stroke: '#4338ca', label: 'Alerta', textColor: '#312e81' },
    line: { w: 160, h: 2, fill: 'transparent', stroke: '#334155', label: '', textColor: '#0f172a', strokeWidth: 2.5 },
    arrow: { w: 160, h: 2, fill: 'transparent', stroke: '#0f172a', label: '', textColor: '#0f172a', strokeWidth: 2.5 },
    text: { w: 180, h: 40, fill: 'transparent', stroke: 'transparent', label: 'Rótulo de texto', textColor: '#0f172a', fontSize: 16 },
    note: { w: 160, h: 110, fill: '#fef08a', stroke: '#ca8a04', label: 'Anotação do diagrama', textColor: '#713f12', fontSize: 13 },
  };
  const d = defaults[kind];
  return {
    id: makeDrawId('shp'),
    kind,
    x,
    y,
    w: d.w ?? 140,
    h: d.h ?? 70,
    fill: d.fill ?? '#dbeafe',
    stroke: d.stroke ?? '#1d4ed8',
    strokeWidth: d.strokeWidth ?? 2,
    dashed: false,
    opacity: 1,
    label: d.label ?? '',
    textColor: d.textColor ?? '#0f172a',
    fontSize: d.fontSize ?? 14,
    visible: true,
    locked: false,
  };
}

export function createStarterDraw(title = 'Fluxograma Inicial'): DrawDocument {
  const now = new Date().toISOString();
  return {
    id: makeDrawId('drw'),
    title,
    width: 960,
    height: 600,
    background: '#ffffff',
    gridSnap: true,
    shapes: [
      { ...createShape('roundrect', 120, 80), label: 'Início do Fluxo' },
      { ...createShape('arrow', 280, 114), w: 90, h: 0 },
      { ...createShape('rect', 370, 78), label: 'Validar Dados' },
      { ...createShape('arrow', 520, 114), w: 90, h: 0 },
      { ...createShape('diamond', 610, 66), label: 'Aprovado?' },
      { ...createShape('rect', 610, 240), fill: '#dcfce7', stroke: '#15803d', textColor: '#14532d', label: 'Publicar (.fodt)' },
      { ...createShape('note', 120, 240), label: 'Dica: arraste as formas, use o canto azul para redimensionar e exporte em SVG, PNG ou FODG.' },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export function loadStoredDraws(): DrawDocument[] {
  try {
    const raw = window.localStorage.getItem(DRAW_STORAGE_KEY);
    if (!raw) return [createStarterDraw()];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return [createStarterDraw()];
    const valid = parsed.filter(
      (d): d is DrawDocument =>
        Boolean(d && typeof d === 'object' && typeof (d as DrawDocument).id === 'string' && Array.isArray((d as DrawDocument).shapes))
    );
    return valid.length > 0 ? valid : [createStarterDraw()];
  } catch {
    return [createStarterDraw()];
  }
}

export function saveStoredDraws(docs: DrawDocument[]): void {
  try {
    window.localStorage.setItem(DRAW_STORAGE_KEY, JSON.stringify(docs));
  } catch {
    // ignore storage quota errors
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeFilename(title: string, ext: string): string {
  const slug =
    title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'diagrama';
  return `${slug}.${ext}`;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildDrawSvgString(doc: DrawDocument): string {
  const body = doc.shapes
    .filter((s) => s.visible)
    .map((s) => {
      const dash = s.dashed ? ' stroke-dasharray="7 4"' : '';
      const common = `fill="${escapeXml(s.fill)}" stroke="${escapeXml(s.stroke)}" stroke-width="${s.strokeWidth}" opacity="${s.opacity}"${dash}`;
      const cx = s.x + s.w / 2;
      const cy = s.y + s.h / 2;
      const textEl = s.label
        ? `<text x="${cx}" y="${cy}" fill="${escapeXml(s.textColor)}" font-family="Arial, sans-serif" font-size="${s.fontSize}" text-anchor="middle" dominant-baseline="central">${escapeXml(s.label)}</text>`
        : '';
      if (s.kind === 'rect' || s.kind === 'note') {
        return `<g><rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.kind === 'note' ? 3 : 4}" ${common}/>${textEl}</g>`;
      }
      if (s.kind === 'roundrect') {
        return `<g><rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${Math.min(s.h / 2, 22)}" ${common}/>${textEl}</g>`;
      }
      if (s.kind === 'ellipse') {
        return `<g><ellipse cx="${cx}" cy="${cy}" rx="${s.w / 2}" ry="${s.h / 2}" ${common}/>${textEl}</g>`;
      }
      if (s.kind === 'diamond') {
        const pts = `${cx},${s.y} ${s.x + s.w},${cy} ${cx},${s.y + s.h} ${s.x},${cy}`;
        return `<g><polygon points="${pts}" ${common}/>${textEl}</g>`;
      }
      if (s.kind === 'triangle') {
        const pts = `${cx},${s.y} ${s.x + s.w},${s.y + s.h} ${s.x},${s.y + s.h}`;
        return `<g><polygon points="${pts}" ${common}/>${textEl}</g>`;
      }
      if (s.kind === 'line') {
        return `<line x1="${s.x}" y1="${s.y}" x2="${s.x + s.w}" y2="${s.y + s.h}" stroke="${escapeXml(s.stroke)}" stroke-width="${s.strokeWidth}" opacity="${s.opacity}"${dash}/>`;
      }
      if (s.kind === 'arrow') {
        return `<line x1="${s.x}" y1="${s.y}" x2="${s.x + s.w}" y2="${s.y + s.h}" stroke="${escapeXml(s.stroke)}" stroke-width="${s.strokeWidth}" opacity="${s.opacity}" marker-end="url(#draw-arrow)"${dash}/>`;
      }
      return `<text x="${s.x}" y="${s.y + s.fontSize}" fill="${escapeXml(s.textColor)}" font-family="Arial, sans-serif" font-size="${s.fontSize}" opacity="${s.opacity}">${escapeXml(s.label)}</text>`;
    })
    .join('\n  ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">
  <defs>
    <marker id="draw-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#0f172a"/>
    </marker>
  </defs>
  <rect width="100%" height="100%" fill="${escapeXml(doc.background)}"/>
  ${body}
</svg>`;
}

export function exportDrawAsSvg(doc: DrawDocument): void {
  downloadBlob(
    new Blob([buildDrawSvgString(doc)], { type: 'image/svg+xml;charset=utf-8' }),
    safeFilename(doc.title, 'svg')
  );
}

export function exportDrawAsPng(doc: DrawDocument): void {
  const svgStr = buildDrawSvgString(doc);
  const img = new Image();
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = doc.width;
    canvas.height = doc.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = doc.background;
      ctx.fillRect(0, 0, doc.width, doc.height);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) downloadBlob(pngBlob, safeFilename(doc.title, 'png'));
        URL.revokeObjectURL(url);
      }, 'image/png');
    } else {
      URL.revokeObjectURL(url);
    }
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

export function exportDrawAsJson(doc: DrawDocument): void {
  downloadBlob(
    new Blob(
      [JSON.stringify({ schema: 'wazzima-draw-json/v1', exportedAt: new Date().toISOString(), drawing: doc }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    ),
    safeFilename(doc.title, 'json')
  );
}

/**
 * Exports as Flat OpenDocument Drawing (.fodg), compatible with LibreOffice Draw.
 */
export function exportDrawAsFodg(doc: DrawDocument): void {
  const pxToCm = (px: number) => `${(px / 37.8).toFixed(2)}cm`;
  const shapesXml = doc.shapes
    .filter((s) => s.visible)
    .map((s) => {
      if (s.kind === 'line' || s.kind === 'arrow') {
        return `<draw:line svg:x1="${pxToCm(s.x)}" svg:y1="${pxToCm(s.y)}" svg:x2="${pxToCm(s.x + s.w)}" svg:y2="${pxToCm(s.y + s.h)}"/>`;
      }
      if (s.kind === 'text') {
        return `<draw:frame svg:x="${pxToCm(s.x)}" svg:y="${pxToCm(s.y)}" svg:width="${pxToCm(s.w)}" svg:height="${pxToCm(s.h)}"><draw:text-box><text:p>${escapeXml(s.label)}</text:p></draw:text-box></draw:frame>`;
      }
      if (s.kind === 'ellipse') {
        return `<draw:ellipse svg:x="${pxToCm(s.x)}" svg:y="${pxToCm(s.y)}" svg:width="${pxToCm(s.w)}" svg:height="${pxToCm(s.h)}"><text:p>${escapeXml(s.label)}</text:p></draw:ellipse>`;
      }
      return `<draw:rect svg:x="${pxToCm(s.x)}" svg:y="${pxToCm(s.y)}" svg:width="${pxToCm(s.w)}" svg:height="${pxToCm(s.h)}"><text:p>${escapeXml(s.label)}</text:p></draw:rect>`;
    })
    .join('\n      ');

  const fodg = `<?xml version="1.0" encoding="UTF-8"?>
<office:document
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"
  office:version="1.3"
  office:mimetype="application/vnd.oasis.opendocument.graphics">
  <office:meta>
    <dc:title>${escapeXml(doc.title)}</dc:title>
    <meta:generator>WazzimaGiygg Draw (LibreOffice FODG)</meta:generator>
    <dc:date>${escapeXml(doc.updatedAt)}</dc:date>
  </office:meta>
  <office:automatic-styles>
    <style:page-layout style:name="pm1">
      <style:page-layout-properties fo:page-width="${pxToCm(doc.width)}" fo:page-height="${pxToCm(doc.height)}"/>
    </style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Default" style:page-layout-name="pm1"/>
  </office:master-styles>
  <office:body>
    <office:drawing>
      <draw:page draw:name="Pagina_1" draw:master-page-name="Default">
        ${shapesXml}
      </draw:page>
    </office:drawing>
  </office:body>
</office:document>`;

  downloadBlob(
    new Blob([fodg], { type: 'application/vnd.oasis.opendocument.graphics;charset=utf-8' }),
    safeFilename(doc.title, 'fodg')
  );
}

export async function importDrawFile(file: File): Promise<DrawDocument> {
  const raw = await file.text();
  const baseTitle = file.name.replace(/\.[^.]+$/, '') || 'Diagrama importado';
  const parsed = JSON.parse(raw) as { drawing?: DrawDocument } & Partial<DrawDocument>;
  const d = parsed.drawing ?? parsed;
  if (!d || !Array.isArray(d.shapes)) {
    throw new Error('Arquivo JSON de diagrama inválido.');
  }
  const now = new Date().toISOString();
  return {
    id: makeDrawId('drw'),
    title: typeof d.title === 'string' && d.title.trim() ? d.title : baseTitle,
    width: typeof d.width === 'number' ? d.width : 960,
    height: typeof d.height === 'number' ? d.height : 600,
    background: typeof d.background === 'string' ? d.background : '#ffffff',
    gridSnap: d.gridSnap !== false,
    shapes: d.shapes.map((s) => ({
      ...createShape(
        s.kind && s.kind in DRAW_SHAPE_LABELS ? s.kind : 'rect',
        Number(s.x) || 40,
        Number(s.y) || 40
      ),
      ...s,
      id: makeDrawId('shp'),
      visible: s.visible !== false,
      locked: Boolean(s.locked),
    })),
    createdAt: now,
    updatedAt: now,
  };
}
