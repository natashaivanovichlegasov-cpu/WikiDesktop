import {
  dist2D,
  formatMeasure,
  getEntityArea,
  getEntityBounds,
  getEntityLength,
  normalizeAngle,
  translateEntity,
} from './geometry';
import {
  type CadDocument,
  type CadEntity,
  type CadLayer,
  type CadLineEntity,
  type CadLineType,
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

/** Architectural double-line wall (MLINE) with mitered corners and optional hatch fill */
export function buildMlineWallEntities(
  centerPoints: CadPoint2D[],
  thickness: number,
  layer: string,
  fillCore = false
): CadEntity[] {
  if (centerPoints.length < 2) return [];
  const half = Math.max(0.01, thickness) / 2;
  const n = centerPoints.length;

  const intersectInf = (a1: CadPoint2D, a2: CadPoint2D, b1: CadPoint2D, b2: CadPoint2D): CadPoint2D | null => {
    const rX = a2.x - a1.x;
    const rY = a2.y - a1.y;
    const sX = b2.x - b1.x;
    const sY = b2.y - b1.y;
    const denom = rX * sY - rY * sX;
    if (Math.abs(denom) < 1e-8) return null;
    const t = ((b1.x - a1.x) * sY - (b1.y - a1.y) * sX) / denom;
    return { x: a1.x + t * rX, y: a1.y + t * rY };
  };

  const segNorms: Array<{ nx: number; ny: number }> = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dx = centerPoints[i + 1].x - centerPoints[i].x;
    const dy = centerPoints[i + 1].y - centerPoints[i].y;
    const len = Math.max(1e-9, Math.hypot(dx, dy));
    segNorms.push({ nx: -dy / len, ny: dx / len });
  }

  const leftPts: CadPoint2D[] = [];
  const rightPts: CadPoint2D[] = [];

  for (let i = 0; i < n; i += 1) {
    const p = centerPoints[i];
    if (i === 0) {
      const s = segNorms[0];
      leftPts.push({ x: p.x + s.nx * half, y: p.y + s.ny * half });
      rightPts.push({ x: p.x - s.nx * half, y: p.y - s.ny * half });
    } else if (i === n - 1) {
      const s = segNorms[n - 2];
      leftPts.push({ x: p.x + s.nx * half, y: p.y + s.ny * half });
      rightPts.push({ x: p.x - s.nx * half, y: p.y - s.ny * half });
    } else {
      const prev = centerPoints[i - 1];
      const next = centerPoints[i + 1];
      const s0 = segNorms[i - 1];
      const s1 = segNorms[i];
      const hl = intersectInf(
        { x: prev.x + s0.nx * half, y: prev.y + s0.ny * half },
        { x: p.x + s0.nx * half, y: p.y + s0.ny * half },
        { x: p.x + s1.nx * half, y: p.y + s1.ny * half },
        { x: next.x + s1.nx * half, y: next.y + s1.ny * half }
      );
      const hr = intersectInf(
        { x: prev.x - s0.nx * half, y: prev.y - s0.ny * half },
        { x: p.x - s0.nx * half, y: p.y - s0.ny * half },
        { x: p.x - s1.nx * half, y: p.y - s1.ny * half },
        { x: next.x - s1.nx * half, y: next.y - s1.ny * half }
      );
      leftPts.push(hl && dist2D(p, hl) < thickness * 4 ? hl : { x: p.x + ((s0.nx + s1.nx) / 2) * half, y: p.y + ((s0.ny + s1.ny) / 2) * half });
      rightPts.push(hr && dist2D(p, hr) < thickness * 4 ? hr : { x: p.x - ((s0.nx + s1.nx) / 2) * half, y: p.y - ((s0.ny + s1.ny) / 2) * half });
    }
  }

  const outline: CadPoint2D[] = [...leftPts, ...rightPts.slice().reverse()];
  const out: CadEntity[] = [
    {
      id: makeCadId('ent'),
      type: 'POLYLINE',
      layer,
      points: outline,
      closed: true,
    },
  ];
  if (fillCore && outline.length >= 3) {
    out.unshift({
      id: makeCadId('ent'),
      type: 'HATCH',
      layer,
      pattern: 'ANSI31',
      scale: 0.7,
      opacity: 0.28,
      points: outline.map((p) => ({ ...p })),
    });
  }
  return out;
}

/** Angular dimension (DAN): vertex -> ray1 -> ray2 */
export function buildAngularDimensionEntities(
  vertex: CadPoint2D,
  ray1Pt: CadPoint2D,
  ray2Pt: CadPoint2D,
  units: CadUnits,
  layer: string
): CadEntity[] {
  const a1 = normalizeAngle(Math.atan2(ray1Pt.y - vertex.y, ray1Pt.x - vertex.x));
  const a2 = normalizeAngle(Math.atan2(ray2Pt.y - vertex.y, ray2Pt.x - vertex.x));
  const r = Math.max(units === 'm' ? 0.5 : 10, Math.min(dist2D(vertex, ray1Pt), dist2D(vertex, ray2Pt)) * 0.72);
  let sweep = normalizeAngle(a2 - a1);
  let sa = a1;
  let ea = a2;
  if (sweep > Math.PI) {
    sa = a2;
    ea = a1;
    sweep = normalizeAngle(ea - sa);
  }
  const midAngle = sa + sweep / 2;
  const deg = (sweep * 180) / Math.PI;
  const textH = Math.max(units === 'm' ? 0.16 : 3, r * 0.18);

  return [
    {
      id: makeCadId('ent'),
      type: 'ARC',
      layer,
      center: vertex,
      radius: r,
      startAngle: sa,
      endAngle: ea,
    },
    {
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: vertex,
      end: { x: vertex.x + Math.cos(sa) * (r + textH * 0.5), y: vertex.y + Math.sin(sa) * (r + textH * 0.5) },
    },
    {
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: vertex,
      end: { x: vertex.x + Math.cos(ea) * (r + textH * 0.5), y: vertex.y + Math.sin(ea) * (r + textH * 0.5) },
    },
    {
      id: makeCadId('ent'),
      type: 'TEXT',
      layer,
      position: {
        x: vertex.x + Math.cos(midAngle) * (r + textH * 0.9),
        y: vertex.y + Math.sin(midAngle) * (r + textH * 0.9),
      },
      text: `${deg.toFixed(1)}°`,
      height: textH,
      rotation: 0,
      align: 'center',
    },
  ];
}

export interface StairOptions {
  width: number;
  treadDepth: number;
  steps: number;
  showNumbers: boolean;
}

/** Parametric architectural staircase generator (native DXF entities) */
export function buildStairEntities(origin: CadPoint2D, opts: StairOptions, layer: string): CadEntity[] {
  const steps = Math.max(2, Math.min(40, Math.round(opts.steps)));
  const w = Math.max(0.4, opts.width);
  const d = Math.max(0.15, opts.treadDepth);
  const totalLen = steps * d;

  const out: CadEntity[] = [
    {
      id: makeCadId('ent'),
      type: 'RECT',
      layer,
      x: origin.x,
      y: origin.y,
      width: totalLen,
      height: w,
    },
  ];

  // Step risers
  for (let i = 1; i < steps; i += 1) {
    const x = origin.x + i * d;
    out.push({
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: { x, y: origin.y },
      end: { x, y: origin.y + w },
    });
  }

  // Center walking line + direction arrow
  const cy = origin.y + w / 2;
  const endX = origin.x + totalLen - d * 0.35;
  const arrowSize = Math.min(d * 0.65, w * 0.2);
  out.push(
    {
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: { x: origin.x + d * 0.3, y: cy },
      end: { x: endX, y: cy },
      lineType: 'CENTER',
    },
    {
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: { x: endX, y: cy },
      end: { x: endX - arrowSize, y: cy + arrowSize * 0.65 },
    },
    {
      id: makeCadId('ent'),
      type: 'LINE',
      layer,
      start: { x: endX, y: cy },
      end: { x: endX - arrowSize, y: cy - arrowSize * 0.65 },
    },
    {
      id: makeCadId('ent'),
      type: 'CIRCLE',
      layer,
      center: { x: origin.x + d * 0.3, y: cy },
      radius: Math.max(0.03, arrowSize * 0.28),
    }
  );

  if (opts.showNumbers) {
    const textH = Math.min(d * 0.42, w * 0.16);
    for (let i = 0; i < steps; i += 1) {
      out.push({
        id: makeCadId('ent'),
        type: 'TEXT',
        layer,
        position: { x: origin.x + (i + 0.5) * d, y: origin.y + w * 0.16 },
        text: String(i + 1),
        height: textH,
        rotation: 0,
        align: 'center',
      });
    }
  }

  return out;
}

export interface StructuralGridOptions {
  xSpacings: number[];
  ySpacings: number[];
  overhang: number;
  bubbleRadius: number;
  xLabelStyle: 'letters' | 'numbers';
  yLabelStyle: 'numbers' | 'letters';
}

function gridAxisLabel(index: number, style: 'letters' | 'numbers'): string {
  if (style === 'numbers') return String(index + 1);
  let n = index;
  let label = '';
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

/** Generate parametric structural column grid lines with labeled bubbles (native DXF entities) */
export function buildStructuralGridEntities(
  origin: CadPoint2D,
  opts: StructuralGridOptions,
  layer: string
): CadEntity[] {
  const xSpacings = opts.xSpacings.filter((v) => Number.isFinite(v) && v > 0);
  const ySpacings = opts.ySpacings.filter((v) => Number.isFinite(v) && v > 0);
  const xs: number[] = [0];
  for (const s of xSpacings) xs.push(xs[xs.length - 1] + s);
  const ys: number[] = [0];
  for (const s of ySpacings) ys.push(ys[ys.length - 1] + s);

  const totalW = xs[xs.length - 1];
  const totalH = ys[ys.length - 1];
  const over = Math.max(0.2, opts.overhang);
  const r = Math.max(0.1, opts.bubbleRadius);
  const textH = r * 0.95;

  const out: CadEntity[] = [];

  // Vertical axes (indexed along X)
  for (let i = 0; i < xs.length; i += 1) {
    const x = origin.x + xs[i];
    const yStart = origin.y - over;
    const yEnd = origin.y + totalH + over;
    const label = gridAxisLabel(i, opts.xLabelStyle);
    out.push(
      {
        id: makeCadId('ent'),
        type: 'LINE',
        layer,
        start: { x, y: yStart },
        end: { x, y: yEnd },
        lineType: 'CENTER',
      },
      {
        id: makeCadId('ent'),
        type: 'CIRCLE',
        layer,
        center: { x, y: yEnd + r },
        radius: r,
      },
      {
        id: makeCadId('ent'),
        type: 'TEXT',
        layer,
        position: { x, y: yEnd + r - textH * 0.35 },
        text: label,
        height: textH,
        rotation: 0,
        align: 'center',
      }
    );
  }

  // Horizontal axes (indexed along Y)
  for (let j = 0; j < ys.length; j += 1) {
    const y = origin.y + ys[j];
    const xStart = origin.x - over;
    const xEnd = origin.x + totalW + over;
    const label = gridAxisLabel(j, opts.yLabelStyle);
    out.push(
      {
        id: makeCadId('ent'),
        type: 'LINE',
        layer,
        start: { x: xStart, y },
        end: { x: xEnd, y },
        lineType: 'CENTER',
      },
      {
        id: makeCadId('ent'),
        type: 'CIRCLE',
        layer,
        center: { x: xStart - r, y },
        radius: r,
      },
      {
        id: makeCadId('ent'),
        type: 'TEXT',
        layer,
        position: { x: xStart - r, y: y - textH * 0.35 },
        text: label,
        height: textH,
        rotation: 0,
        align: 'center',
      }
    );
  }

  return out;
}

/** Generate ISO/ANSI centerlines extending 20% beyond radius for circles, arcs, and ellipses */
export function buildCenterMarksForEntities(
  entities: CadEntity[],
  layer: string
): CadEntity[] {
  const out: CadEntity[] = [];
  for (const ent of entities) {
    if (ent.type === 'CIRCLE' || ent.type === 'ARC') {
      const ext = Math.max(0.05, ent.radius * 1.2);
      out.push(
        {
          id: makeCadId('ent'),
          type: 'LINE',
          layer,
          start: { x: ent.center.x - ext, y: ent.center.y },
          end: { x: ent.center.x + ext, y: ent.center.y },
          lineType: 'CENTER',
        },
        {
          id: makeCadId('ent'),
          type: 'LINE',
          layer,
          start: { x: ent.center.x, y: ent.center.y - ext },
          end: { x: ent.center.x, y: ent.center.y + ext },
          lineType: 'CENTER',
        }
      );
    } else if (ent.type === 'ELLIPSE') {
      const ex = Math.max(0.05, ent.radiusX * 1.2);
      const ey = Math.max(0.05, ent.radiusY * 1.2);
      const cos = Math.cos(ent.rotation);
      const sin = Math.sin(ent.rotation);
      out.push(
        {
          id: makeCadId('ent'),
          type: 'LINE',
          layer,
          start: { x: ent.center.x - cos * ex, y: ent.center.y - sin * ex },
          end: { x: ent.center.x + cos * ex, y: ent.center.y + sin * ex },
          lineType: 'CENTER',
        },
        {
          id: makeCadId('ent'),
          type: 'LINE',
          layer,
          start: { x: ent.center.x + sin * ey, y: ent.center.y - cos * ey },
          end: { x: ent.center.x - sin * ey, y: ent.center.y + cos * ey },
          lineType: 'CENTER',
        }
      );
    }
  }
  return out;
}

/** Auto-dimension selected LINE, RECT, CIRCLE, or POLYLINE entities in one shot */
export function buildAutoDimensionsForEntities(
  entities: CadEntity[],
  units: CadUnits,
  layer: string
): CadEntity[] {
  const out: CadEntity[] = [];
  const defaultOffset = units === 'm' ? 0.5 : units === 'cm' ? 20 : 12;
  const textH = units === 'm' ? 0.22 : units === 'cm' ? 8 : 5;

  for (const ent of entities) {
    if (ent.type === 'LINE') {
      const len = dist2D(ent.start, ent.end);
      if (len < 1e-4) continue;
      out.push({
        id: makeCadId('ent'),
        type: 'DIMENSION',
        layer,
        p1: { ...ent.start },
        p2: { ...ent.end },
        offset: defaultOffset,
        textHeight: textH,
      });
    } else if (ent.type === 'RECT') {
      const x1 = ent.x;
      const y1 = ent.y;
      const x2 = ent.x + ent.width;
      const y2 = ent.y + ent.height;
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      if (maxX - minX > 1e-4) {
        out.push({
          id: makeCadId('ent'),
          type: 'DIMENSION',
          layer,
          p1: { x: minX, y: maxY },
          p2: { x: maxX, y: maxY },
          offset: defaultOffset,
          textHeight: textH,
        });
      }
      if (maxY - minY > 1e-4) {
        out.push({
          id: makeCadId('ent'),
          type: 'DIMENSION',
          layer,
          p1: { x: maxX, y: minY },
          p2: { x: maxX, y: maxY },
          offset: -defaultOffset,
          textHeight: textH,
        });
      }
    } else if (ent.type === 'CIRCLE') {
      const ang = Math.PI / 4;
      const rimPt = {
        x: ent.center.x + Math.cos(ang) * ent.radius,
        y: ent.center.y + Math.sin(ang) * ent.radius,
      };
      const radDims = buildRadiusDimensionEntities(ent, rimPt, 'diameter', units, layer);
      if (radDims) out.push(...radDims);
    } else if (ent.type === 'POLYLINE' && ent.points.length >= 2) {
      const segs = ent.closed ? ent.points.length : ent.points.length - 1;
      // Avoid cluttering huge polylines; cap at 24 edges per polyline
      const limit = Math.min(segs, 24);
      for (let i = 0; i < limit; i += 1) {
        const a = ent.points[i];
        const b = ent.points[(i + 1) % ent.points.length];
        if (dist2D(a, b) < 1e-4) continue;
        out.push({
          id: makeCadId('ent'),
          type: 'DIMENSION',
          layer,
          p1: { ...a },
          p2: { ...b },
          offset: defaultOffset * 0.85,
          textHeight: textH * 0.9,
        });
      }
    }
  }
  return out;
}

export interface QuickSelectFilter {
  type: CadEntity['type'] | 'ALL';
  layer: string | 'ALL';
  color: string | 'ALL' | 'BYLAYER';
  lineType: CadLineType | 'ALL' | 'BYLAYER';
  minLength?: number | null;
  maxLength?: number | null;
}

/** Filter CAD entities by type, layer, color, linetype, and optional length bounds */
export function filterEntitiesByCriteria(
  entities: CadEntity[],
  filter: QuickSelectFilter,
  visibleLayers?: Set<string>
): CadEntity[] {
  return entities.filter((ent) => {
    if (visibleLayers && !visibleLayers.has(ent.layer)) return false;
    if (filter.type !== 'ALL' && ent.type !== filter.type) return false;
    if (filter.layer !== 'ALL' && ent.layer !== filter.layer) return false;
    if (filter.color === 'BYLAYER') {
      if (ent.color) return false;
    } else if (filter.color !== 'ALL') {
      if ((ent.color ?? '').toLowerCase() !== filter.color.toLowerCase()) return false;
    }
    if (filter.lineType === 'BYLAYER') {
      if (ent.lineType) return false;
    } else if (filter.lineType !== 'ALL') {
      if (ent.lineType !== filter.lineType) return false;
    }
    if (filter.minLength != null && Number.isFinite(filter.minLength)) {
      if (getEntityLength(ent) < filter.minLength) return false;
    }
    if (filter.maxLength != null && Number.isFinite(filter.maxLength)) {
      if (getEntityLength(ent) > filter.maxLength) return false;
    }
    return true;
  });
}

export type BoundsAlignMode =
  | 'left'
  | 'centerX'
  | 'right'
  | 'top'
  | 'centerY'
  | 'bottom'
  | 'distH'
  | 'distV';

/** Align or evenly distribute selected entities using their 2D bounding boxes */
export function alignEntitiesBounds(
  entities: CadEntity[],
  selectedIds: Set<string>,
  mode: BoundsAlignMode
): CadEntity[] {
  const items = entities
    .filter((e) => selectedIds.has(e.id))
    .map((e) => ({ ent: e, b: getEntityBounds(e) }))
    .filter((x): x is { ent: CadEntity; b: NonNullable<ReturnType<typeof getEntityBounds>> } => x.b !== null);

  if (items.length < 2) return entities;

  const shifts = new Map<string, CadPoint2D>();

  if (mode === 'distH' || mode === 'distV') {
    if (items.length < 3) return entities;
    const sorted = [...items].sort((a, b) =>
      mode === 'distH'
        ? (a.b.minX + a.b.maxX) / 2 - (b.b.minX + b.b.maxX) / 2
        : (a.b.minY + a.b.maxY) / 2 - (b.b.minY + b.b.maxY) / 2
    );
    const firstC =
      mode === 'distH'
        ? (sorted[0].b.minX + sorted[0].b.maxX) / 2
        : (sorted[0].b.minY + sorted[0].b.maxY) / 2;
    const lastC =
      mode === 'distH'
        ? (sorted[sorted.length - 1].b.minX + sorted[sorted.length - 1].b.maxX) / 2
        : (sorted[sorted.length - 1].b.minY + sorted[sorted.length - 1].b.maxY) / 2;
    const step = (lastC - firstC) / (sorted.length - 1);
    for (let i = 1; i < sorted.length - 1; i += 1) {
      const target = firstC + i * step;
      const cur =
        mode === 'distH'
          ? (sorted[i].b.minX + sorted[i].b.maxX) / 2
          : (sorted[i].b.minY + sorted[i].b.maxY) / 2;
      shifts.set(
        sorted[i].ent.id,
        mode === 'distH' ? { x: target - cur, y: 0 } : { x: 0, y: target - cur }
      );
    }
  } else {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const { b } of items) {
      if (b.minX < minX) minX = b.minX;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxY > maxY) maxY = b.maxY;
    }
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    for (const { ent, b } of items) {
      let dx = 0;
      let dy = 0;
      if (mode === 'left') dx = minX - b.minX;
      else if (mode === 'right') dx = maxX - b.maxX;
      else if (mode === 'centerX') dx = midX - (b.minX + b.maxX) / 2;
      else if (mode === 'bottom') dy = minY - b.minY;
      else if (mode === 'top') dy = maxY - b.maxY;
      else if (mode === 'centerY') dy = midY - (b.minY + b.maxY) / 2;
      if (Math.abs(dx) > 1e-9 || Math.abs(dy) > 1e-9) {
        shifts.set(ent.id, { x: dx, y: dy });
      }
    }
  }

  return entities.map((e) => {
    const s = shifts.get(e.id);
    return s ? translateEntity(e, s.x, s.y) : e;
  });
}

/** Move selected entities to the front (rendered last) or back (rendered first) of the drawing order */
export function reorderEntities(
  entities: CadEntity[],
  selectedIds: Set<string>,
  mode: 'front' | 'back'
): CadEntity[] {
  if (selectedIds.size === 0) return entities;
  const sel: CadEntity[] = [];
  const rest: CadEntity[] = [];
  for (const e of entities) {
    if (selectedIds.has(e.id)) sel.push(e);
    else rest.push(e);
  }
  return mode === 'front' ? [...rest, ...sel] : [...sel, ...rest];
}

