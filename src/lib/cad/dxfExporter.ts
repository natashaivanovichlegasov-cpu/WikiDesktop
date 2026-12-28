import { computeExtents, getDimensionEndpoints } from './geometry';
import {
  type CadDocument,
  type CadEntity,
  type CadLayer,
  hexToAci,
  resolveEntityColor,
} from './types';

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Number(n.toFixed(6)).toString();
}

function radToDeg(r: number): number {
  return (r * 180) / Math.PI;
}

const UNITS_TO_INSUNITS: Record<string, number> = {
  in: 1,
  ft: 2,
  mm: 4,
  cm: 5,
  m: 6,
};

function dxfEntityCommon(ent: CadEntity, handleHex: string): string[] {
  const lines = [
    '5', handleHex,
    '100', 'AcDbEntity',
    '8', ent.layer || '0',
  ];
  if (ent.lineType && ent.lineType !== 'CONTINUOUS') {
    lines.push('6', ent.lineType);
  }
  if (ent.color) {
    const aci = ent.aci && ent.aci !== 256 ? ent.aci : hexToAci(ent.color);
    lines.push('62', String(aci));
  }
  if (typeof ent.lineWeight === 'number' && ent.lineWeight > 0) {
    lines.push('370', String(Math.round(ent.lineWeight * 100)));
  }
  return lines;
}

export function exportToDxf(doc: CadDocument): string {
  const out: string[] = [];
  const push = (...pairs: string[]) => out.push(...pairs);

  const extents = computeExtents(doc.entities) ?? { minX: 0, minY: 0, maxX: 100, maxY: 100 };

  // HEADER
  push(
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1015',
    '9', '$INSUNITS', '70', String(UNITS_TO_INSUNITS[doc.units] ?? 4),
    '9', '$EXTMIN', '10', fmt(extents.minX), '20', fmt(extents.minY), '30', '0',
    '9', '$EXTMAX', '10', fmt(extents.maxX), '20', fmt(extents.maxY), '30', '0',
    '0', 'ENDSEC'
  );

  // TABLES
  push('0', 'SECTION', '2', 'TABLES');

  // LTYPE table
  push(
    '0', 'TABLE', '2', 'LTYPE', '5', '5', '100', 'AcDbSymbolTable', '70', '4',
    '0', 'LTYPE', '5', '14', '100', 'AcDbSymbolTableRecord', '100', 'AcDbLinetypeTableRecord',
    '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0',
    '0', 'LTYPE', '5', '15', '100', 'AcDbSymbolTableRecord', '100', 'AcDbLinetypeTableRecord',
    '2', 'DASHED', '70', '0', '3', 'Dashed __ __ __', '72', '65', '73', '2', '40', '0.75', '49', '0.5', '74', '0', '49', '-0.25', '74', '0',
    '0', 'LTYPE', '5', '16', '100', 'AcDbSymbolTableRecord', '100', 'AcDbLinetypeTableRecord',
    '2', 'CENTER', '70', '0', '3', 'Center ____ _ ____', '72', '65', '73', '4', '40', '2', '49', '1.25', '74', '0', '49', '-0.25', '74', '0', '49', '0.25', '74', '0', '49', '-0.25', '74', '0',
    '0', 'LTYPE', '5', '17', '100', 'AcDbSymbolTableRecord', '100', 'AcDbLinetypeTableRecord',
    '2', 'DOT', '70', '0', '3', 'Dot . . .', '72', '65', '73', '2', '40', '0.25', '49', '0.0', '74', '0', '49', '-0.25', '74', '0',
    '0', 'ENDTAB'
  );

  // LAYER table
  let handleSeq = 0x40;
  const nextHandle = () => {
    const h = handleSeq.toString(16).toUpperCase();
    handleSeq += 1;
    return h;
  };

  push('0', 'TABLE', '2', 'LAYER', '5', '2', '100', 'AcDbSymbolTable', '70', String(doc.layers.length));
  for (const layer of doc.layers) {
    const flags = (layer.frozen ? 1 : 0) | (layer.locked ? 4 : 0);
    const aci = Math.abs(layer.aci || hexToAci(layer.color)) || 7;
    const signedAci = layer.visible ? aci : -aci;
    push(
      '0', 'LAYER',
      '5', nextHandle(),
      '100', 'AcDbSymbolTableRecord',
      '100', 'AcDbLayerTableRecord',
      '2', layer.name,
      '70', String(flags),
      '62', String(signedAci),
      '6', layer.lineType || 'CONTINUOUS',
      '370', String(Math.round((layer.lineWeight || 0.25) * 100))
    );
  }
  push('0', 'ENDTAB');
  push('0', 'ENDSEC');

  // ENTITIES
  push('0', 'SECTION', '2', 'ENTITIES');

  for (const ent of doc.entities) {
    switch (ent.type) {
      case 'LINE':
        push(
          '0', 'LINE', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbLine',
          '10', fmt(ent.start.x), '20', fmt(ent.start.y), '30', '0',
          '11', fmt(ent.end.x), '21', fmt(ent.end.y), '31', '0'
        );
        break;

      case 'POLYLINE':
      case 'SPLINE':
        if (ent.points.length < 2) break;
        push(
          '0', 'LWPOLYLINE', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbPolyline',
          '90', String(ent.points.length),
          '70', ent.closed ? '1' : '0'
        );
        for (const p of ent.points) {
          push('10', fmt(p.x), '20', fmt(p.y));
        }
        break;

      case 'RECT':
        push(
          '0', 'LWPOLYLINE', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbPolyline',
          '90', '4',
          '70', '1',
          '10', fmt(ent.x), '20', fmt(ent.y),
          '10', fmt(ent.x + ent.width), '20', fmt(ent.y),
          '10', fmt(ent.x + ent.width), '20', fmt(ent.y + ent.height),
          '10', fmt(ent.x), '20', fmt(ent.y + ent.height)
        );
        break;

      case 'CIRCLE':
        push(
          '0', 'CIRCLE', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbCircle',
          '10', fmt(ent.center.x), '20', fmt(ent.center.y), '30', '0',
          '40', fmt(Math.abs(ent.radius))
        );
        break;

      case 'ARC':
        push(
          '0', 'ARC', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbCircle',
          '10', fmt(ent.center.x), '20', fmt(ent.center.y), '30', '0',
          '40', fmt(Math.abs(ent.radius)),
          '100', 'AcDbArc',
          '50', fmt(radToDeg(ent.startAngle)),
          '51', fmt(radToDeg(ent.endAngle))
        );
        break;

      case 'ELLIPSE': {
        const majorX = Math.cos(ent.rotation) * ent.radiusX;
        const majorY = Math.sin(ent.rotation) * ent.radiusX;
        const ratio = Math.max(0.01, Math.min(1, Math.abs(ent.radiusY / Math.max(1e-6, ent.radiusX))));
        push(
          '0', 'ELLIPSE', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbEllipse',
          '10', fmt(ent.center.x), '20', fmt(ent.center.y), '30', '0',
          '11', fmt(majorX), '21', fmt(majorY), '31', '0',
          '40', fmt(ratio),
          '41', fmt(ent.startAngle),
          '42', fmt(ent.endAngle)
        );
        break;
      }

      case 'POINT':
        push(
          '0', 'POINT', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbPoint',
          '10', fmt(ent.position.x), '20', fmt(ent.position.y), '30', '0'
        );
        break;

      case 'TEXT':
        push(
          '0', 'TEXT', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbText',
          '10', fmt(ent.position.x), '20', fmt(ent.position.y), '30', '0',
          '40', fmt(Math.max(0.05, ent.height)),
          '1', ent.text.replace(/\r?\n/g, ' '),
          '50', fmt(radToDeg(ent.rotation))
        );
        break;

      case 'DIMENSION': {
        const { d1, d2, textPos, length, angle } = getDimensionEndpoints(ent);
        const h = ent.textHeight ?? Math.max(0.18, length * 0.06);
        const label = ent.overrideText || length.toFixed(doc.units === 'm' ? 2 : 1);
        push(
          '0', 'LINE', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbLine', '10', fmt(ent.p1.x), '20', fmt(ent.p1.y), '30', '0', '11', fmt(d1.x), '21', fmt(d1.y), '31', '0',
          '0', 'LINE', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbLine', '10', fmt(ent.p2.x), '20', fmt(ent.p2.y), '30', '0', '11', fmt(d2.x), '21', fmt(d2.y), '31', '0',
          '0', 'LINE', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbLine', '10', fmt(d1.x), '20', fmt(d1.y), '30', '0', '11', fmt(d2.x), '21', fmt(d2.y), '31', '0',
          '0', 'TEXT', ...dxfEntityCommon(ent, nextHandle()),
          '100', 'AcDbText', '10', fmt(textPos.x), '20', fmt(textPos.y), '30', '0',
          '40', fmt(h), '1', label, '50', fmt(radToDeg(angle))
        );
        break;
      }
    }
  }

  push('0', 'ENDSEC', '0', 'EOF');
  return `${out.join('\r\n')}\r\n`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportToSvg(doc: CadDocument, isLightCanvas: boolean): string {
  const extents = computeExtents(doc.entities) ?? { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const w = Math.max(extents.maxX - extents.minX, 1);
  const h = Math.max(extents.maxY - extents.minY, 1);
  const pad = Math.max(w, h) * 0.08;
  const vx = extents.minX - pad;
  const vy = -(extents.maxY + pad);
  const vw = w + pad * 2;
  const vh = h + pad * 2;
  const strokeBase = Math.max(vw, vh) / 900;

  const layerMap = new Map<string, CadLayer>(doc.layers.map((l) => [l.name, l]));
  const bg = isLightCanvas ? '#f8fafc' : '#0f141c';
  const els: string[] = [];

  for (const ent of doc.entities) {
    const layer = layerMap.get(ent.layer);
    if (layer && (!layer.visible || layer.frozen)) continue;
    const stroke = resolveEntityColor(ent, layerMap, isLightCanvas);
    const sw = strokeBase * Math.max(0.7, (ent.lineWeight ?? layer?.lineWeight ?? 0.25) * 3.5);
    const lt = ent.lineType ?? layer?.lineType ?? 'CONTINUOUS';
    const dash =
      lt === 'DASHED'
        ? ` stroke-dasharray="${fmt(sw * 6)} ${fmt(sw * 3)}"`
        : lt === 'CENTER'
          ? ` stroke-dasharray="${fmt(sw * 9)} ${fmt(sw * 3)} ${fmt(sw * 2)} ${fmt(sw * 3)}"`
          : lt === 'DOT'
            ? ` stroke-dasharray="${fmt(sw * 1.5)} ${fmt(sw * 3)}"`
            : '';

    switch (ent.type) {
      case 'LINE':
        els.push(
          `<line x1="${fmt(ent.start.x)}" y1="${fmt(-ent.start.y)}" x2="${fmt(ent.end.x)}" y2="${fmt(-ent.end.y)}" stroke="${stroke}" stroke-width="${fmt(sw)}"${dash} stroke-linecap="round"/>`
        );
        break;
      case 'POLYLINE':
      case 'SPLINE': {
        const d = ent.points.map((p) => `${fmt(p.x)},${fmt(-p.y)}`).join(' ');
        const tag = ent.closed ? 'polygon' : 'polyline';
        els.push(
          `<${tag} points="${d}" fill="none" stroke="${stroke}" stroke-width="${fmt(sw)}"${dash} stroke-linejoin="round" stroke-linecap="round"/>`
        );
        break;
      }
      case 'RECT':
        els.push(
          `<rect x="${fmt(Math.min(ent.x, ent.x + ent.width))}" y="${fmt(-Math.max(ent.y, ent.y + ent.height))}" width="${fmt(Math.abs(ent.width))}" height="${fmt(Math.abs(ent.height))}" fill="none" stroke="${stroke}" stroke-width="${fmt(sw)}"${dash}/>`
        );
        break;
      case 'CIRCLE':
        els.push(
          `<circle cx="${fmt(ent.center.x)}" cy="${fmt(-ent.center.y)}" r="${fmt(Math.abs(ent.radius))}" fill="none" stroke="${stroke}" stroke-width="${fmt(sw)}"${dash}/>`
        );
        break;
      case 'ARC': {
        const r = Math.abs(ent.radius);
        const sx = ent.center.x + Math.cos(ent.startAngle) * r;
        const sy = -(ent.center.y + Math.sin(ent.startAngle) * r);
        const ex = ent.center.x + Math.cos(ent.endAngle) * r;
        const ey = -(ent.center.y + Math.sin(ent.endAngle) * r);
        let sweep = ent.endAngle - ent.startAngle;
        while (sweep < 0) sweep += Math.PI * 2;
        const largeArc = sweep > Math.PI ? 1 : 0;
        els.push(
          `<path d="M ${fmt(sx)} ${fmt(sy)} A ${fmt(r)} ${fmt(r)} 0 ${largeArc} 0 ${fmt(ex)} ${fmt(ey)}" fill="none" stroke="${stroke}" stroke-width="${fmt(sw)}"${dash} stroke-linecap="round"/>`
        );
        break;
      }
      case 'ELLIPSE':
        els.push(
          `<ellipse cx="${fmt(ent.center.x)}" cy="${fmt(-ent.center.y)}" rx="${fmt(Math.abs(ent.radiusX))}" ry="${fmt(Math.abs(ent.radiusY))}" transform="rotate(${fmt(-radToDeg(ent.rotation))} ${fmt(ent.center.x)} ${fmt(-ent.center.y)})" fill="none" stroke="${stroke}" stroke-width="${fmt(sw)}"${dash}/>`
        );
        break;
      case 'POINT':
        els.push(
          `<circle cx="${fmt(ent.position.x)}" cy="${fmt(-ent.position.y)}" r="${fmt(sw * 2.5)}" fill="${stroke}"/>`
        );
        break;
      case 'TEXT':
        els.push(
          `<text x="${fmt(ent.position.x)}" y="${fmt(-ent.position.y)}" fill="${stroke}" font-family="JetBrains Mono, monospace" font-size="${fmt(ent.height)}" text-anchor="${ent.align === 'center' ? 'middle' : ent.align === 'right' ? 'end' : 'start'}" transform="rotate(${fmt(-radToDeg(ent.rotation))} ${fmt(ent.position.x)} ${fmt(-ent.position.y)})">${escapeXml(ent.text)}</text>`
        );
        break;
      case 'DIMENSION': {
        const { d1, d2, textPos, length, angle } = getDimensionEndpoints(ent);
        const h = ent.textHeight ?? Math.max(strokeBase * 12, length * 0.05);
        const label = ent.overrideText || length.toFixed(doc.units === 'm' ? 2 : 1);
        els.push(
          `<line x1="${fmt(ent.p1.x)}" y1="${fmt(-ent.p1.y)}" x2="${fmt(d1.x)}" y2="${fmt(-d1.y)}" stroke="${stroke}" stroke-width="${fmt(sw * 0.7)}"/>`,
          `<line x1="${fmt(ent.p2.x)}" y1="${fmt(-ent.p2.y)}" x2="${fmt(d2.x)}" y2="${fmt(-d2.y)}" stroke="${stroke}" stroke-width="${fmt(sw * 0.7)}"/>`,
          `<line x1="${fmt(d1.x)}" y1="${fmt(-d1.y)}" x2="${fmt(d2.x)}" y2="${fmt(-d2.y)}" stroke="${stroke}" stroke-width="${fmt(sw * 0.85)}"/>`,
          `<text x="${fmt(textPos.x)}" y="${fmt(-textPos.y - h * 0.25)}" fill="${stroke}" font-family="JetBrains Mono, monospace" font-size="${fmt(h)}" text-anchor="middle" transform="rotate(${fmt(-radToDeg(angle))} ${fmt(textPos.x)} ${fmt(-textPos.y)})">${escapeXml(label)}</text>`
        );
        break;
      }
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(vx)} ${fmt(vy)} ${fmt(vw)} ${fmt(vh)}" width="1200" height="${Math.round((1200 * vh) / vw)}" style="background:${bg}">\n${els.join('\n')}\n</svg>`;
}

export function exportToJson(doc: CadDocument): string {
  return JSON.stringify(doc, null, 2);
}

export function triggerDownload(content: Blob | string, filename: string, mimeType: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
