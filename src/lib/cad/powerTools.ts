import {
  dist2D,
  formatMeasure,
  getEntityArea,
  getEntityLength,
  normalizeAngle,
} from './geometry';
import {
  type CadDocument,
  type CadEntity,
  type CadLayer,
  type CadLineEntity,
  type CadPoint2D,
  type CadPointEntity,
  type CadPolylineEntity,
  type CadUnits,
  makeCadId,
} from './types';

/** Create construction guide line (XLine) spanning generously across the drawing */
export function buildXLineEntity(
  base: CadPoint2D,
  dirPoint: CadPoint2D,
  mode: 'free' | 'horizontal' | 'vertical',
  layer: string,
  span = 200
): CadLineEntity {
  let ux = 1;
  let uy = 0;
  if (mode === 'vertical') {
    ux = 0;
    uy = 1;
  } else if (mode === 'free') {
    const dx = dirPoint.x - base.x;
    const dy = dirPoint.y - base.y;
    const len = Math.hypot(dx, dy);
    if (len > 1e-6) {
      ux = dx / len;
      uy = dy / len;
    }
  }
  return {
    id: makeCadId('ent'),
    type: 'LINE',
    layer,
    lineType: 'DASHED',
    lineWeight: 0.13,
    color: '#38bdf8',
    start: { x: base.x - ux * span, y: base.y - uy * span },
    end: { x: base.x + ux * span, y: base.y + uy * span },
  };
}

/** Generate a scalloped closed revision cloud polyline around rectangle p0 -> p1 */
export function buildRevcloudEntity(
  p0: CadPoint2D,
  p1: CadPoint2D,
  arcChord: number,
  layer: string
): CadPolylineEntity {
  const x1 = Math.min(p0.x, p1.x);
  const y1 = Math.min(p0.y, p1.y);
  const x2 = Math.max(p0.x, p1.x);
  const y2 = Math.max(p0.y, p1.y);
  const chord = Math.max(0.1, arcChord);

  const corners: CadPoint2D[] = [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 },
  ];

  const points: CadPoint2D[] = [];
  for (let side = 0; side < 4; side += 1) {
    const a = corners[side];
    const b = corners[(side + 1) % 4];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) continue;
    const tx = dx / len;
    const ty = dy / len;
    // Outward normal for CCW rectangle
    const nx = ty;
    const ny = -tx;
    const count = Math.max(1, Math.round(len / chord));
    const step = len / count;
    const bulge = step * 0.36;

    for (let i = 0; i < count; i += 1) {
      const s0 = i * step;
      const arcSteps = 5;
      for (let k = 0; k < arcSteps; k += 1) {
        const u = k / arcSteps;
        const dist = s0 + u * step;
        const lift = Math.sin(u * Math.PI) * bulge;
        points.push({
          x: a.x + tx * dist + nx * lift,
          y: a.y + ty * dist + ny * lift,
        });
      }
    }
  }

  return {
    id: makeCadId('ent'),
    type: 'POLYLINE',
    layer,
    color: '#ef4444',
    points,
    closed: true,
  };
}

/** Generate an AutoCAD-style arrow leader / callout */
export function buildLeaderEntities(
  arrowTip: CadPoint2D,
  bendPt: CadPoint2D,
  text: string,
  textHeight: number,
  layer: string
): CadEntity[] {
  const dx = bendPt.x - arrowTip.x;
  const dy = bendPt.y - arrowTip.y;
  const len = Math.max(1e-5, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const arrowLen = Math.max(textHeight * 0.9, Math.min(len * 0.35, textHeight * 1.4));
  const arrowW = arrowLen * 0.32;
  const shoulderLen = Math.max(textHeight * 1.8, Math.min(textHeight * 4, len * 0.4));
  const dirX = bendPt.x >= arrowTip.x ? 1 : -1;
  const shoulderEnd = { x: bendPt.x + dirX * shoulderLen, y: bendPt.y };

  const a1 = { x: arrowTip.x + ux * arrowLen + nx * arrowW, y: arrowTip.y + uy * arrowLen + ny * arrowW };
  const a2 = { x: arrowTip.x + ux * arrowLen - nx * arrowW, y: arrowTip.y + uy * arrowLen - ny * arrowW };

  return [
    { id: makeCadId('ent'), type: 'LINE', layer, start: arrowTip, end: bendPt },
    { id: makeCadId('ent'), type: 'LINE', layer, start: bendPt, end: shoulderEnd },
    { id: makeCadId('ent'), type: 'LINE', layer, start: arrowTip, end: a1 },
    { id: makeCadId('ent'), type: 'LINE', layer, start: arrowTip, end: a2 },
    { id: makeCadId('ent'), type: 'LINE', layer, start: a1, end: a2 },
    {
      id: makeCadId('ent'),
      type: 'TEXT',
      layer,
      position: { x: shoulderEnd.x + dirX * textHeight * 0.35, y: bendPt.y - textHeight * 0.35 },
      text,
      height: textHeight,
      rotation: 0,
      align: dirX >= 0 ? 'left' : 'right',
    },
  ];
}

/** Generate a radial or diameter callout for a CIRCLE or ARC */
export function buildRadiusDimensionEntities(
  ent: CadEntity,
  clickPt: CadPoint2D,
  mode: 'radius' | 'diameter',
  units: CadUnits,
  layer: string
): CadEntity[] | null {
  if (ent.type !== 'CIRCLE' && ent.type !== 'ARC') return null;
  const r = Math.abs(ent.radius);
  if (r < 1e-5) return null;
  const ang = Math.atan2(clickPt.y - ent.center.y, clickPt.x - ent.center.x);
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const edgePt = { x: ent.center.x + ux * r, y: ent.center.y + uy * r };
  const tailPt =
    mode === 'diameter' && ent.type === 'CIRCLE'
      ? { x: ent.center.x - ux * r, y: ent.center.y - uy * r }
      : ent.center;

  const textHeight = Math.max(units === 'm' ? 0.16 : 3, r * 0.16);
  const nx = -uy;
  const ny = ux;
  const arrowLen = Math.min(r * 0.25, textHeight * 0.9);
  const arrowW = arrowLen * 0.3;

  const label =
    mode === 'diameter'
      ? `Ø ${formatMeasure(r * 2, units)}`
      : `R ${formatMeasure(r, units)}`;

  const extEnd = { x: edgePt.x + ux * textHeight * 1.4, y: edgePt.y + uy * textHeight * 1.4 };
  const dirX = ux >= 0 ? 1 : -1;
  const shelfEnd = { x: extEnd.x + dirX * textHeight * 1.6, y: extEnd.y };

  return [
    { id: makeCadId('ent'), type: 'LINE', layer, start: tailPt, end: edgePt },
    { id: makeCadId('ent'), type: 'LINE', layer, start: edgePt, end: extEnd },
    { id: makeCadId('ent'), type: 'LINE', layer, start: extEnd, end: shelfEnd },
    {
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: edgePt,
      end: { x: edgePt.x - ux * arrowLen + nx * arrowW, y: edgePt.y - uy * arrowLen + ny * arrowW },
    },
    {
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: edgePt,
      end: { x: edgePt.x - ux * arrowLen - nx * arrowW, y: edgePt.y - uy * arrowLen - ny * arrowW },
    },
    {
      id: makeCadId('ent'),
      type: 'TEXT',
      layer,
      position: { x: shelfEnd.x + dirX * textHeight * 0.3, y: shelfEnd.y - textHeight * 0.35 },
      text: label,
      height: textHeight,
      rotation: 0,
      align: dirX >= 0 ? 'left' : 'right',
    },
  ];
}

export interface TableOptions {
  title: string;
  colWidth: number;
  rowHeight: number;
  cells: string[][];
}

/** Generate a native CAD technical schedule / table using LINE + TEXT entities */
export function buildTableEntities(
  origin: CadPoint2D,
  opts: TableOptions,
  layer: string
): CadEntity[] {
  const numRows = Math.max(1, opts.cells.length);
  const numCols = Math.max(1, opts.cells[0]?.length ?? 1);
  const cw = Math.max(0.2, opts.colWidth);
  const rh = Math.max(0.1, opts.rowHeight);
  const totalW = numCols * cw;
  const hasTitle = opts.title.trim().length > 0;
  const titleH = hasTitle ? rh * 1.25 : 0;
  const totalH = titleH + numRows * rh;

  const out: CadEntity[] = [];
  const x0 = origin.x;
  const yTop = origin.y;

  // Outer rectangle
  out.push({
    id: makeCadId('ent'),
    type: 'RECT',
    layer,
    x: x0,
    y: yTop - totalH,
    width: totalW,
    height: totalH,
  });

  // Title banner
  if (hasTitle) {
    out.push({
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: { x: x0, y: yTop - titleH },
      end: { x: x0 + totalW, y: yTop - titleH },
    });
    out.push({
      id: makeCadId('ent'),
      type: 'TEXT',
      layer,
      position: { x: x0 + totalW / 2, y: yTop - titleH * 0.65 },
      text: opts.title.trim(),
      height: rh * 0.44,
      rotation: 0,
      align: 'center',
    });
  }

  // Horizontal row lines
  for (let r = 1; r < numRows; r += 1) {
    const y = yTop - titleH - r * rh;
    out.push({
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: { x: x0, y },
      end: { x: x0 + totalW, y },
    });
  }

  // Vertical column lines
  for (let c = 1; c < numCols; c += 1) {
    const x = x0 + c * cw;
    out.push({
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: { x, y: yTop - titleH },
      end: { x, y: yTop - totalH },
    });
  }

  // Cell text
  for (let r = 0; r < numRows; r += 1) {
    for (let c = 0; c < numCols; c += 1) {
      const val = (opts.cells[r]?.[c] ?? '').trim();
      if (!val) continue;
      out.push({
        id: makeCadId('ent'),
        type: 'TEXT',
        layer,
        position: {
          x: x0 + c * cw + cw * 0.08,
          y: yTop - titleH - (r + 0.65) * rh,
        },
        text: val,
        height: rh * (r === 0 ? 0.36 : 0.32),
        rotation: 0,
        align: 'left',
      });
    }
  }

  return out;
}

/** Break a LINE or open POLYLINE at the closest point to breakPt */
export function breakEntityAtPoint(ent: CadEntity, breakPt: CadPoint2D): CadEntity[] | null {
  if (ent.type === 'LINE') {
    const dx = ent.end.x - ent.start.x;
    const dy = ent.end.y - ent.start.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-10) return null;
    const t = Math.max(0.02, Math.min(0.98, ((breakPt.x - ent.start.x) * dx + (breakPt.y - ent.start.y) * dy) / lenSq));
    const mid: CadPoint2D = { x: ent.start.x + t * dx, y: ent.start.y + t * dy };
    return [
      { ...ent, id: makeCadId('ent'), start: ent.start, end: mid },
      { ...ent, id: makeCadId('ent'), start: mid, end: ent.end },
    ];
  }

  if (ent.type === 'POLYLINE' && !ent.closed && ent.points.length >= 2) {
    let bestSeg = -1;
    let bestDist = Infinity;
    let bestPt = breakPt;
    for (let i = 0; i < ent.points.length - 1; i += 1) {
      const a = ent.points[i];
      const b = ent.points[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lenSq = Math.max(1e-12, dx * dx + dy * dy);
      const t = Math.max(0.02, Math.min(0.98, ((breakPt.x - a.x) * dx + (breakPt.y - a.y) * dy) / lenSq));
      const proj = { x: a.x + t * dx, y: a.y + t * dy };
      const d = dist2D(breakPt, proj);
      if (d < bestDist) {
        bestDist = d;
        bestSeg = i;
        bestPt = proj;
      }
    }
    if (bestSeg < 0) return null;
    const firstPts = [...ent.points.slice(0, bestSeg + 1), bestPt];
    const secondPts = [bestPt, ...ent.points.slice(bestSeg + 1)];
    return [
      { ...ent, id: makeCadId('ent'), points: firstPts, closed: false },
      { ...ent, id: makeCadId('ent'), points: secondPts, closed: false },
    ];
  }

  return null;
}

/** Place evenly spaced POINT markers dividing LINE, CIRCLE, ARC, or POLYLINE into `segments` */
export function divideEntity(ent: CadEntity, segments: number, layer: string): CadPointEntity[] | null {
  const n = Math.max(2, Math.min(64, Math.round(segments)));
  const out: CadPointEntity[] = [];
  const makePt = (p: CadPoint2D): CadPointEntity => ({
    id: makeCadId('ent'),
    type: 'POINT',
    layer,
    position: p,
  });

  if (ent.type === 'LINE') {
    for (let i = 1; i < n; i += 1) {
      const t = i / n;
      out.push(
        makePt({
          x: ent.start.x + (ent.end.x - ent.start.x) * t,
          y: ent.start.y + (ent.end.y - ent.start.y) * t,
        })
      );
    }
    return out;
  }

  if (ent.type === 'CIRCLE') {
    for (let i = 0; i < n; i += 1) {
      const a = (i * Math.PI * 2) / n;
      out.push(
        makePt({
          x: ent.center.x + Math.cos(a) * ent.radius,
          y: ent.center.y + Math.sin(a) * ent.radius,
        })
      );
    }
    return out;
  }

  if (ent.type === 'ARC') {
    const sweep = normalizeAngle(ent.endAngle - ent.startAngle) || Math.PI * 2;
    for (let i = 1; i < n; i += 1) {
      const a = ent.startAngle + (sweep * i) / n;
      out.push(
        makePt({
          x: ent.center.x + Math.cos(a) * ent.radius,
          y: ent.center.y + Math.sin(a) * ent.radius,
        })
      );
    }
    return out;
  }

  if (ent.type === 'POLYLINE' && ent.points.length >= 2) {
    const segs: Array<{ a: CadPoint2D; b: CadPoint2D; len: number }> = [];
    let total = 0;
    const count = ent.closed ? ent.points.length : ent.points.length - 1;
    for (let i = 0; i < count; i += 1) {
      const a = ent.points[i];
      const b = ent.points[(i + 1) % ent.points.length];
      const len = dist2D(a, b);
      segs.push({ a, b, len });
      total += len;
    }
    if (total < 1e-6) return null;
    for (let k = 1; k < n; k += 1) {
      let targetDist = (total * k) / n;
      for (const s of segs) {
        if (targetDist <= s.len || s === segs[segs.length - 1]) {
          const t = s.len > 1e-9 ? Math.min(1, targetDist / s.len) : 0;
          out.push(makePt({ x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t }));
          break;
        }
        targetDist -= s.len;
      }
    }
    return out;
  }

  return null;
}

/** 2-point Align transform: translate srcA->dstA and rotate so srcA->srcB aligns with dstA->dstB */
export function alignEntity(
  ent: CadEntity,
  srcA: CadPoint2D,
  srcB: CadPoint2D,
  dstA: CadPoint2D,
  dstB: CadPoint2D,
  translateFn: (e: CadEntity, dx: number, dy: number) => CadEntity,
  rotateFn: (e: CadEntity, origin: CadPoint2D, rad: number) => CadEntity
): CadEntity {
  const translated = translateFn(ent, dstA.x - srcA.x, dstA.y - srcA.y);
  const angSrc = Math.atan2(srcB.y - srcA.y, srcB.x - srcA.x);
  const angDst = Math.atan2(dstB.y - dstA.y, dstB.x - dstA.x);
  const delta = angDst - angSrc;
  if (Math.abs(delta) < 1e-6) return translated;
  return rotateFn(translated, dstA, delta);
}

/** Remove degenerate zero-length lines, exact duplicates, and empty unused layers */
export function purgeAndAuditDocument(doc: CadDocument): {
  entities: CadEntity[];
  layers: CadLayer[];
  removedDegenerate: number;
  removedDuplicates: number;
  removedLayers: number;
} {
  let removedDegenerate = 0;
  let removedDuplicates = 0;
  const seen = new Set<string>();
  const kept: CadEntity[] = [];

  const q = (n: number) => Math.round(n * 1000);
  for (const ent of doc.entities) {
    if (ent.type === 'LINE' && dist2D(ent.start, ent.end) < 1e-4) {
      removedDegenerate += 1;
      continue;
    }
    if (ent.type === 'CIRCLE' && Math.abs(ent.radius) < 1e-4) {
      removedDegenerate += 1;
      continue;
    }
    let sig = '';
    if (ent.type === 'LINE') {
      const a = `${q(ent.start.x)},${q(ent.start.y)}`;
      const b = `${q(ent.end.x)},${q(ent.end.y)}`;
      sig = `L|${ent.layer}|${a < b ? `${a}-${b}` : `${b}-${a}`}`;
    } else if (ent.type === 'CIRCLE') {
      sig = `C|${ent.layer}|${q(ent.center.x)},${q(ent.center.y)}|${q(ent.radius)}`;
    } else if (ent.type === 'RECT') {
      sig = `R|${ent.layer}|${q(ent.x)},${q(ent.y)}|${q(ent.width)},${q(ent.height)}`;
    }
    if (sig) {
      if (seen.has(sig)) {
        removedDuplicates += 1;
        continue;
      }
      seen.add(sig);
    }
    kept.push(ent);
  }

  const usedLayers = new Set(kept.map((e) => e.layer));
  const nextLayers = doc.layers.filter((l) => l.name === '0' || usedLayers.has(l.name));
  const removedLayers = doc.layers.length - nextLayers.length;

  return {
    entities: kept,
    layers: nextLayers.length > 0 ? nextLayers : doc.layers.slice(0, 1),
    removedDegenerate,
    removedDuplicates,
    removedLayers,
  };
}

export interface TakeoffLayerRow {
  layer: string;
  color: string;
  count: number;
  totalLength: number;
  totalArea: number;
  typesSummary: string;
}

/** Compute engineering BOM / Quantitativo grouped by layer */
export function computeTakeoffRows(doc: CadDocument): TakeoffLayerRow[] {
  const layerColors = new Map(doc.layers.map((l) => [l.name, l.color]));
  const buckets = new Map<
    string,
    { count: number; totalLength: number; totalArea: number; types: Map<string, number> }
  >();

  for (const ent of doc.entities) {
    let b = buckets.get(ent.layer);
    if (!b) {
      b = { count: 0, totalLength: 0, totalArea: 0, types: new Map() };
      buckets.set(ent.layer, b);
    }
    b.count += 1;
    b.totalLength += getEntityLength(ent);
    b.totalArea += getEntityArea(ent);
    b.types.set(ent.type, (b.types.get(ent.type) ?? 0) + 1);
  }

  return Array.from(buckets.entries())
    .map(([layer, b]) => ({
      layer,
      color: layerColors.get(layer) ?? '#94a3b8',
      count: b.count,
      totalLength: b.totalLength,
      totalArea: b.totalArea,
      typesSummary: Array.from(b.types.entries())
        .map(([t, c]) => `${c} ${t}`)
        .join(', '),
    }))
    .sort((a, b) => b.count - a.count);
}

export function exportTakeoffCsv(rows: TakeoffLayerRow[], units: CadUnits): string {
  const header = `Camada,Entidades,Comprimento (${units}),Area (${units}2),Tipos`;
  const lines = rows.map(
    (r) =>
      `"${r.layer.replace(/"/g, '""')}",${r.count},${r.totalLength.toFixed(3)},${r.totalArea.toFixed(3)},"${r.typesSummary}"`
  );
  return `${header}\r\n${lines.join('\r\n')}\r\n`;
}
