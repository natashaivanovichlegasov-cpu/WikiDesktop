import { dist2D, isAngleInArc, normalizeAngle } from './geometry';
import {
  type CadArcEntity,
  type CadCircleEntity,
  type CadEntity,
  type CadLineEntity,
  type CadPoint2D,
  type CadPolylineEntity,
  makeCadId,
} from './types';

export interface Segment2D {
  a: CadPoint2D;
  b: CadPoint2D;
}

/** Extract linear segments from any entity for intersection/trim/extend checks */
export function entityToSegments(ent: CadEntity): Segment2D[] {
  switch (ent.type) {
    case 'LINE':
      return [{ a: ent.start, b: ent.end }];
    case 'RECT': {
      const c0 = { x: ent.x, y: ent.y };
      const c1 = { x: ent.x + ent.width, y: ent.y };
      const c2 = { x: ent.x + ent.width, y: ent.y + ent.height };
      const c3 = { x: ent.x, y: ent.y + ent.height };
      return [
        { a: c0, b: c1 },
        { a: c1, b: c2 },
        { a: c2, b: c3 },
        { a: c3, b: c0 },
      ];
    }
    case 'POLYLINE':
    case 'SPLINE':
    case 'HATCH': {
      const segs: Segment2D[] = [];
      for (let i = 0; i < ent.points.length - 1; i += 1) {
        segs.push({ a: ent.points[i], b: ent.points[i + 1] });
      }
      const isClosed = ent.type === 'HATCH' ? true : Boolean(ent.closed);
      if (isClosed && ent.points.length > 2) {
        segs.push({ a: ent.points[ent.points.length - 1], b: ent.points[0] });
      }
      return segs;
    }
    default:
      return [];
  }
}

/** Infinite line-line intersection returning parameters t (on line1) and u (on line2) */
export function intersectInfiniteLines(
  a1: CadPoint2D,
  a2: CadPoint2D,
  b1: CadPoint2D,
  b2: CadPoint2D
): { point: CadPoint2D; t: number; u: number } | null {
  const rX = a2.x - a1.x;
  const rY = a2.y - a1.y;
  const sX = b2.x - b1.x;
  const sY = b2.y - b1.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-10) return null;
  const qpX = b1.x - a1.x;
  const qpY = b1.y - a1.y;
  const t = (qpX * sY - qpY * sX) / denom;
  const u = (qpX * rY - qpY * rX) / denom;
  return {
    point: { x: a1.x + t * rX, y: a1.y + t * rY },
    t,
    u,
  };
}

/** Bounded segment-segment intersection */
export function intersectSegments(s1: Segment2D, s2: Segment2D, eps = 1e-6): CadPoint2D | null {
  const res = intersectInfiniteLines(s1.a, s1.b, s2.a, s2.b);
  if (!res) return null;
  if (res.t >= -eps && res.t <= 1 + eps && res.u >= -eps && res.u <= 1 + eps) {
    return res.point;
  }
  return null;
}

/** Infinite line with circle intersections returning parameter t along p1->p2 */
export function intersectLineCircle(
  p1: CadPoint2D,
  p2: CadPoint2D,
  center: CadPoint2D,
  radius: number
): Array<{ point: CadPoint2D; t: number }> {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const fx = p1.x - center.x;
  const fy = p1.y - center.y;
  const a = dx * dx + dy * dy;
  if (a < 1e-12) return [];
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < -1e-9) return [];
  if (Math.abs(disc) <= 1e-9) {
    const t = -b / (2 * a);
    return [{ point: { x: p1.x + t * dx, y: p1.y + t * dy }, t }];
  }
  const sq = Math.sqrt(Math.max(0, disc));
  const t1 = (-b - sq) / (2 * a);
  const t2 = (-b + sq) / (2 * a);
  return [
    { point: { x: p1.x + t1 * dx, y: p1.y + t1 * dy }, t: t1 },
    { point: { x: p1.x + t2 * dx, y: p1.y + t2 * dy }, t: t2 },
  ];
}

export function intersectEntityWithLine(
  p1: CadPoint2D,
  p2: CadPoint2D,
  other: CadEntity,
  includeInfiniteRay = false
): Array<{ point: CadPoint2D; t: number }> {
  const out: Array<{ point: CadPoint2D; t: number }> = [];
  const segs = entityToSegments(other);
  for (const seg of segs) {
    const res = intersectInfiniteLines(p1, p2, seg.a, seg.b);
    if (!res) continue;
    if (res.u >= -1e-5 && res.u <= 1 + 1e-5) {
      if (includeInfiniteRay || (res.t >= -1e-5 && res.t <= 1 + 1e-5)) {
        out.push({ point: res.point, t: res.t });
      }
    }
  }
  if (other.type === 'CIRCLE' || other.type === 'ARC') {
    const hits = intersectLineCircle(p1, p2, other.center, Math.abs(other.radius));
    for (const h of hits) {
      if (!includeInfiniteRay && (h.t < -1e-5 || h.t > 1 + 1e-5)) continue;
      if (other.type === 'ARC') {
        const ang = Math.atan2(h.point.y - other.center.y, h.point.x - other.center.x);
        if (!isAngleInArc(ang, other.startAngle, other.endAngle)) continue;
      }
      out.push(h);
    }
  }
  return out;
}

/** Find OSNAP intersections near cursor among visible entities */
export function findNearbyIntersection(
  worldPt: CadPoint2D,
  entities: CadEntity[],
  visibleLayers: Set<string>,
  tolWorld: number
): { point: CadPoint2D; entityId: string } | null {
  const nearbySegs: Array<{ seg: Segment2D; entityId: string }> = [];
  const pad = tolWorld * 3;
  for (const ent of entities) {
    if (!visibleLayers.has(ent.layer)) continue;
    const segs = entityToSegments(ent);
    for (const seg of segs) {
      const minX = Math.min(seg.a.x, seg.b.x) - pad;
      const maxX = Math.max(seg.a.x, seg.b.x) + pad;
      const minY = Math.min(seg.a.y, seg.b.y) - pad;
      const maxY = Math.max(seg.a.y, seg.b.y) + pad;
      if (worldPt.x >= minX && worldPt.x <= maxX && worldPt.y >= minY && worldPt.y <= maxY) {
        nearbySegs.push({ seg, entityId: ent.id });
        if (nearbySegs.length > 80) break;
      }
    }
    if (nearbySegs.length > 80) break;
  }

  let best: { point: CadPoint2D; entityId: string } | null = null;
  let bestDist = tolWorld;
  for (let i = 0; i < nearbySegs.length; i += 1) {
    for (let j = i + 1; j < nearbySegs.length; j += 1) {
      if (nearbySegs[i].entityId === nearbySegs[j].entityId) continue;
      const hit = intersectSegments(nearbySegs[i].seg, nearbySegs[j].seg, 1e-4);
      if (!hit) continue;
      const d = dist2D(worldPt, hit);
      if (d < bestDist) {
        bestDist = d;
        best = { point: hit, entityId: nearbySegs[i].entityId };
      }
    }
  }
  return best;
}

/** Regular polygon generator */
export function buildRegularPolygonPoints(
  center: CadPoint2D,
  edgePoint: CadPoint2D,
  sides: number
): CadPoint2D[] {
  const n = Math.max(3, Math.min(64, Math.round(sides)));
  const r = Math.max(0.01, dist2D(center, edgePoint));
  const baseAngle = Math.atan2(edgePoint.y - center.y, edgePoint.x - center.x);
  const pts: CadPoint2D[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = baseAngle + (i * Math.PI * 2) / n;
    pts.push({
      x: center.x + Math.cos(a) * r,
      y: center.y + Math.sin(a) * r,
    });
  }
  return pts;
}

/** Parallel OFFSET copy towards sidePoint */
export function offsetEntity(
  ent: CadEntity,
  distance: number,
  sidePoint: CadPoint2D
): CadEntity | null {
  const dist = Math.abs(distance);
  if (dist < 1e-5) return null;

  switch (ent.type) {
    case 'LINE': {
      const dx = ent.end.x - ent.start.x;
      const dy = ent.end.y - ent.start.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) return null;
      const nx = -dy / len;
      const ny = dx / len;
      const side = (sidePoint.x - ent.start.x) * nx + (sidePoint.y - ent.start.y) * ny >= 0 ? 1 : -1;
      return {
        ...ent,
        id: makeCadId('ent'),
        handle: undefined,
        start: { x: ent.start.x + nx * dist * side, y: ent.start.y + ny * dist * side },
        end: { x: ent.end.x + nx * dist * side, y: ent.end.y + ny * dist * side },
      };
    }

    case 'CIRCLE': {
      const rCursor = dist2D(ent.center, sidePoint);
      const nextR = rCursor >= ent.radius ? ent.radius + dist : ent.radius - dist;
      if (nextR <= 0.005) return null;
      return { ...ent, id: makeCadId('ent'), handle: undefined, radius: nextR };
    }

    case 'ARC': {
      const rCursor = dist2D(ent.center, sidePoint);
      const nextR = rCursor >= ent.radius ? ent.radius + dist : ent.radius - dist;
      if (nextR <= 0.005) return null;
      return { ...ent, id: makeCadId('ent'), handle: undefined, radius: nextR };
    }

    case 'RECT': {
      const x1 = Math.min(ent.x, ent.x + ent.width);
      const y1 = Math.min(ent.y, ent.y + ent.height);
      const x2 = Math.max(ent.x, ent.x + ent.width);
      const y2 = Math.max(ent.y, ent.y + ent.height);
      const inside = sidePoint.x > x1 && sidePoint.x < x2 && sidePoint.y > y1 && sidePoint.y < y2;
      const delta = inside ? -dist : dist;
      const nw = x2 - x1 + 2 * delta;
      const nh = y2 - y1 + 2 * delta;
      if (nw <= 0.01 || nh <= 0.01) return null;
      return {
        ...ent,
        id: makeCadId('ent'),
        handle: undefined,
        x: x1 - delta,
        y: y1 - delta,
        width: nw,
        height: nh,
      };
    }

    case 'POLYLINE': {
      if (ent.points.length < 2) return null;
      const n = ent.points.length;
      const segNorms: Array<{ nx: number; ny: number }> = [];
      for (let i = 0; i < (ent.closed ? n : n - 1); i += 1) {
        const a = ent.points[i];
        const b = ent.points[(i + 1) % n];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.max(1e-9, Math.hypot(dx, dy));
        segNorms.push({ nx: -dy / len, ny: dx / len });
      }
      // Determine side relative to first segment
      const s0 = segNorms[0];
      const side = (sidePoint.x - ent.points[0].x) * s0.nx + (sidePoint.y - ent.points[0].y) * s0.ny >= 0 ? 1 : -1;
      const outPts: CadPoint2D[] = [];
      for (let i = 0; i < n; i += 1) {
        if (!ent.closed && i === 0) {
          outPts.push({
            x: ent.points[0].x + s0.nx * dist * side,
            y: ent.points[0].y + s0.ny * dist * side,
          });
        } else if (!ent.closed && i === n - 1) {
          const sl = segNorms[segNorms.length - 1];
          outPts.push({
            x: ent.points[n - 1].x + sl.nx * dist * side,
            y: ent.points[n - 1].y + sl.ny * dist * side,
          });
        } else {
          const prevIdx = (i - 1 + segNorms.length) % segNorms.length;
          const nextIdx = i % segNorms.length;
          const pPrev = ent.points[(i - 1 + n) % n];
          const pCurr = ent.points[i];
          const pNext = ent.points[(i + 1) % n];
          const np = segNorms[prevIdx];
          const nn = segNorms[nextIdx];
          const hit = intersectInfiniteLines(
            { x: pPrev.x + np.nx * dist * side, y: pPrev.y + np.ny * dist * side },
            { x: pCurr.x + np.nx * dist * side, y: pCurr.y + np.ny * dist * side },
            { x: pCurr.x + nn.nx * dist * side, y: pCurr.y + nn.ny * dist * side },
            { x: pNext.x + nn.nx * dist * side, y: pNext.y + nn.ny * dist * side }
          );
          if (hit && dist2D(pCurr, hit.point) < dist * 6) {
            outPts.push(hit.point);
          } else {
            outPts.push({
              x: pCurr.x + ((np.nx + nn.nx) / 2) * dist * side,
              y: pCurr.y + ((np.ny + nn.ny) / 2) * dist * side,
            });
          }
        }
      }
      return { ...ent, id: makeCadId('ent'), handle: undefined, points: outPts };
    }

    default:
      return null;
  }
}

/** Trim a LINE, CIRCLE, or ARC around clickPoint using all other visible entities as cutting edges */
export function trimEntityAtPoint(
  target: CadEntity,
  clickPoint: CadPoint2D,
  allEntities: CadEntity[],
  visibleLayers: Set<string>
): CadEntity[] | null {
  const cutters = allEntities.filter((e) => e.id !== target.id && visibleLayers.has(e.layer));
  if (cutters.length === 0) return null;

  if (target.type === 'LINE') {
    const ts: number[] = [0, 1];
    for (const c of cutters) {
      for (const h of intersectEntityWithLine(target.start, target.end, c, false)) {
        if (h.t > 1e-4 && h.t < 1 - 1e-4) ts.push(h.t);
      }
    }
    ts.sort((a, b) => a - b);
    const unique: number[] = [];
    for (const t of ts) {
      if (unique.length === 0 || t - unique[unique.length - 1] > 1e-4) unique.push(t);
    }
    if (unique.length <= 2) return null;

    const dx = target.end.x - target.start.x;
    const dy = target.end.y - target.start.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-12) return null;
    const tClick = Math.max(0, Math.min(1, ((clickPoint.x - target.start.x) * dx + (clickPoint.y - target.start.y) * dy) / lenSq));

    let segIdx = 0;
    for (let i = 0; i < unique.length - 1; i += 1) {
      if (tClick >= unique[i] && tClick <= unique[i + 1]) {
        segIdx = i;
        break;
      }
    }
    const lerp = (t: number): CadPoint2D => ({
      x: target.start.x + t * dx,
      y: target.start.y + t * dy,
    });
    const out: CadEntity[] = [];
    if (segIdx > 0) {
      out.push({
        ...target,
        id: makeCadId('ent'),
        start: lerp(unique[0]),
        end: lerp(unique[segIdx]),
      });
    }
    if (segIdx < unique.length - 2) {
      out.push({
        ...target,
        id: makeCadId('ent'),
        start: lerp(unique[segIdx + 1]),
        end: lerp(unique[unique.length - 1]),
      });
    }
    return out;
  }

  if (target.type === 'CIRCLE' || target.type === 'ARC') {
    const angles: number[] = [];
    for (const c of cutters) {
      for (const seg of entityToSegments(c)) {
        for (const h of intersectLineCircle(seg.a, seg.b, target.center, Math.abs(target.radius))) {
          if (h.t >= -1e-4 && h.t <= 1 + 1e-4) {
            const ang = normalizeAngle(Math.atan2(h.point.y - target.center.y, h.point.x - target.center.x));
            if (target.type === 'CIRCLE' || isAngleInArc(ang, target.startAngle, target.endAngle)) {
              angles.push(ang);
            }
          }
        }
      }
    }
    angles.sort((a, b) => a - b);
    const unique: number[] = [];
    for (const a of angles) {
      if (unique.length === 0 || a - unique[unique.length - 1] > 1e-3) unique.push(a);
    }
    if (target.type === 'CIRCLE') {
      if (unique.length < 2) return null;
      const aClick = normalizeAngle(Math.atan2(clickPoint.y - target.center.y, clickPoint.x - target.center.x));
      let idx = unique.length - 1;
      for (let i = 0; i < unique.length - 1; i += 1) {
        if (aClick >= unique[i] && aClick <= unique[i + 1]) {
          idx = i;
          break;
        }
      }
      const nextStart = unique[(idx + 1) % unique.length];
      const nextEnd = unique[idx];
      const arc: CadArcEntity = {
        id: makeCadId('ent'),
        layer: target.layer,
        color: target.color,
        aci: target.aci,
        lineType: target.lineType,
        lineWeight: target.lineWeight,
        type: 'ARC',
        center: target.center,
        radius: target.radius,
        startAngle: nextStart,
        endAngle: nextEnd,
      };
      return [arc];
    }
  }

  return null;
}

/** Extend closest endpoint of a LINE to the nearest boundary entity */
export function extendLineAtPoint(
  target: CadLineEntity,
  clickPoint: CadPoint2D,
  allEntities: CadEntity[],
  visibleLayers: Set<string>
): CadLineEntity | null {
  const toEnd = dist2D(clickPoint, target.end) <= dist2D(clickPoint, target.start);
  const pFixed = toEnd ? target.start : target.end;
  const pMove = toEnd ? target.end : target.start;
  const dx = pMove.x - pFixed.x;
  const dy = pMove.y - pFixed.y;
  if (Math.hypot(dx, dy) < 1e-9) return null;

  let bestT = Infinity;
  let bestPt: CadPoint2D | null = null;
  for (const other of allEntities) {
    if (other.id === target.id || !visibleLayers.has(other.layer)) continue;
    for (const hit of intersectEntityWithLine(pFixed, pMove, other, true)) {
      if (hit.t > 1 + 1e-4 && hit.t < bestT) {
        bestT = hit.t;
        bestPt = hit.point;
      }
    }
  }
  if (!bestPt) return null;
  return toEnd ? { ...target, end: bestPt } : { ...target, start: bestPt };
}

/** Fillet two LINEs with given radius (0 = sharp corner) */
export function filletTwoLines(
  l1: CadLineEntity,
  l2: CadLineEntity,
  radius: number
): { line1: CadLineEntity; line2: CadLineEntity; arc?: CadArcEntity } | null {
  const inter = intersectInfiniteLines(l1.start, l1.end, l2.start, l2.end);
  if (!inter) return null;
  const c = inter.point;

  // Keep the longer/outer endpoint of each line away from intersection
  const keep1 = dist2D(l1.start, c) >= dist2D(l1.end, c) ? l1.start : l1.end;
  const keep2 = dist2D(l2.start, c) >= dist2D(l2.end, c) ? l2.start : l2.end;

  if (radius <= 1e-5) {
    return {
      line1: { ...l1, start: keep1, end: c },
      line2: { ...l2, start: keep2, end: c },
    };
  }

  const len1 = dist2D(c, keep1);
  const len2 = dist2D(c, keep2);
  if (len1 < 1e-6 || len2 < 1e-6) return null;
  const u1 = { x: (keep1.x - c.x) / len1, y: (keep1.y - c.y) / len1 };
  const u2 = { x: (keep2.x - c.x) / len2, y: (keep2.y - c.y) / len2 };
  const dot = Math.max(-0.9999, Math.min(0.9999, u1.x * u2.x + u1.y * u2.y));
  const halfAngle = Math.acos(dot) / 2;
  const tanDist = radius / Math.tan(halfAngle);
  if (!Number.isFinite(tanDist) || tanDist <= 0 || tanDist > Math.min(len1, len2) * 1.05) {
    return null;
  }

  const t1 = { x: c.x + u1.x * tanDist, y: c.y + u1.y * tanDist };
  const t2 = { x: c.x + u2.x * tanDist, y: c.y + u2.y * tanDist };
  const bisLen = Math.hypot(u1.x + u2.x, u1.y + u2.y);
  if (bisLen < 1e-6) return null;
  const distToCenter = radius / Math.sin(halfAngle);
  const center = {
    x: c.x + ((u1.x + u2.x) / bisLen) * distToCenter,
    y: c.y + ((u1.y + u2.y) / bisLen) * distToCenter,
  };

  let sa = Math.atan2(t1.y - center.y, t1.x - center.x);
  let ea = Math.atan2(t2.y - center.y, t2.x - center.x);
  // Ensure shortest sweep arc
  const sweepCCW = normalizeAngle(ea - sa);
  if (sweepCCW > Math.PI) {
    const tmp = sa;
    sa = ea;
    ea = tmp;
  }

  return {
    line1: { ...l1, start: keep1, end: t1 },
    line2: { ...l2, start: keep2, end: t2 },
    arc: {
      id: makeCadId('ent'),
      layer: l1.layer,
      color: l1.color,
      aci: l1.aci,
      lineType: l1.lineType,
      lineWeight: l1.lineWeight,
      type: 'ARC',
      center,
      radius,
      startAngle: sa,
      endAngle: ea,
    },
  };
}

/** Chamfer two LINEs with bevel distance d */
export function chamferTwoLines(
  l1: CadLineEntity,
  l2: CadLineEntity,
  distance: number
): { line1: CadLineEntity; line2: CadLineEntity; bevel: CadLineEntity } | null {
  const inter = intersectInfiniteLines(l1.start, l1.end, l2.start, l2.end);
  if (!inter) return null;
  const c = inter.point;
  const keep1 = dist2D(l1.start, c) >= dist2D(l1.end, c) ? l1.start : l1.end;
  const keep2 = dist2D(l2.start, c) >= dist2D(l2.end, c) ? l2.start : l2.end;
  const len1 = dist2D(c, keep1);
  const len2 = dist2D(c, keep2);
  const d = Math.max(0.01, distance);
  if (len1 <= d || len2 <= d) return null;
  const p1 = { x: c.x + ((keep1.x - c.x) / len1) * d, y: c.y + ((keep1.y - c.y) / len1) * d };
  const p2 = { x: c.x + ((keep2.x - c.x) / len2) * d, y: c.y + ((keep2.y - c.y) / len2) * d };
  return {
    line1: { ...l1, start: keep1, end: p1 },
    line2: { ...l2, start: keep2, end: p2 },
    bevel: {
      id: makeCadId('ent'),
      layer: l1.layer,
      color: l1.color,
      aci: l1.aci,
      lineType: l1.lineType,
      lineWeight: l1.lineWeight,
      type: 'LINE',
      start: p1,
      end: p2,
    },
  };
}

/** Explode compound entities into primitive LINE / TEXT entities */
export function explodeEntity(ent: CadEntity): CadEntity[] {
  const base = {
    layer: ent.layer,
    color: ent.color,
    aci: ent.aci,
    lineType: ent.lineType,
    lineWeight: ent.lineWeight,
  };
  switch (ent.type) {
    case 'RECT': {
      const c0 = { x: ent.x, y: ent.y };
      const c1 = { x: ent.x + ent.width, y: ent.y };
      const c2 = { x: ent.x + ent.width, y: ent.y + ent.height };
      const c3 = { x: ent.x, y: ent.y + ent.height };
      return [
        { ...base, id: makeCadId('ent'), type: 'LINE', start: c0, end: c1 },
        { ...base, id: makeCadId('ent'), type: 'LINE', start: c1, end: c2 },
        { ...base, id: makeCadId('ent'), type: 'LINE', start: c2, end: c3 },
        { ...base, id: makeCadId('ent'), type: 'LINE', start: c3, end: c0 },
      ];
    }
    case 'POLYLINE':
    case 'HATCH': {
      const out: CadEntity[] = [];
      for (let i = 0; i < ent.points.length - 1; i += 1) {
        out.push({
          ...base,
          id: makeCadId('ent'),
          type: 'LINE',
          start: ent.points[i],
          end: ent.points[i + 1],
        });
      }
      const isClosed = ent.type === 'HATCH' ? true : ent.closed;
      if (isClosed && ent.points.length > 2) {
        out.push({
          ...base,
          id: makeCadId('ent'),
          type: 'LINE',
          start: ent.points[ent.points.length - 1],
          end: ent.points[0],
        });
      }
      return out;
    }
    case 'DIMENSION': {
      const dx = ent.p2.x - ent.p1.x;
      const dy = ent.p2.y - ent.p1.y;
      const len = Math.max(1e-5, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const d1 = { x: ent.p1.x + nx * ent.offset, y: ent.p1.y + ny * ent.offset };
      const d2 = { x: ent.p2.x + nx * ent.offset, y: ent.p2.y + ny * ent.offset };
      return [
        { ...base, id: makeCadId('ent'), type: 'LINE', start: ent.p1, end: d1 },
        { ...base, id: makeCadId('ent'), type: 'LINE', start: ent.p2, end: d2 },
        { ...base, id: makeCadId('ent'), type: 'LINE', start: d1, end: d2 },
        {
          ...base,
          id: makeCadId('ent'),
          type: 'TEXT',
          position: { x: (d1.x + d2.x) / 2, y: (d1.y + d2.y) / 2 },
          text: ent.overrideText || len.toFixed(2),
          height: ent.textHeight ?? Math.max(0.2, len * 0.05),
          rotation: Math.atan2(dy, dx),
          align: 'center',
        },
      ];
    }
    default:
      return [ent];
  }
}

/** Join connected LINE entities into a single POLYLINE */
export function joinLinesToPolyline(lines: CadLineEntity[], tol = 0.05): CadPolylineEntity | null {
  if (lines.length < 2) return null;
  const remaining = lines.slice(1);
  const chain: CadPoint2D[] = [{ ...lines[0].start }, { ...lines[0].end }];

  let progressed = true;
  while (progressed && remaining.length > 0) {
    progressed = false;
    const head = chain[0];
    const tail = chain[chain.length - 1];
    for (let i = 0; i < remaining.length; i += 1) {
      const l = remaining[i];
      if (dist2D(tail, l.start) <= tol) {
        chain.push({ ...l.end });
        remaining.splice(i, 1);
        progressed = true;
        break;
      }
      if (dist2D(tail, l.end) <= tol) {
        chain.push({ ...l.start });
        remaining.splice(i, 1);
        progressed = true;
        break;
      }
      if (dist2D(head, l.end) <= tol) {
        chain.unshift({ ...l.start });
        remaining.splice(i, 1);
        progressed = true;
        break;
      }
      if (dist2D(head, l.start) <= tol) {
        chain.unshift({ ...l.end });
        remaining.splice(i, 1);
        progressed = true;
        break;
      }
    }
  }

  const closed = chain.length >= 3 && dist2D(chain[0], chain[chain.length - 1]) <= tol;
  if (closed) chain.pop();

  return {
    id: makeCadId('ent'),
    layer: lines[0].layer,
    color: lines[0].color,
    aci: lines[0].aci,
    lineType: lines[0].lineType,
    lineWeight: lines[0].lineWeight,
    type: 'POLYLINE',
    points: chain,
    closed,
  };
}

/** Rectangular array generator */
export function buildRectArray(
  sources: CadEntity[],
  rows: number,
  cols: number,
  rowSpacing: number,
  colSpacing: number,
  translateFn: (ent: CadEntity, dx: number, dy: number) => CadEntity
): CadEntity[] {
  const out: CadEntity[] = [];
  const rCount = Math.max(1, Math.min(20, Math.round(rows)));
  const cCount = Math.max(1, Math.min(20, Math.round(cols)));
  for (let r = 0; r < rCount; r += 1) {
    for (let c = 0; c < cCount; c += 1) {
      if (r === 0 && c === 0) continue;
      for (const s of sources) {
        const clone = JSON.parse(JSON.stringify(s)) as CadEntity;
        clone.id = makeCadId('ent');
        delete clone.handle;
        out.push(translateFn(clone, c * colSpacing, r * rowSpacing));
      }
    }
  }
  return out;
}

/** Polar array generator */
export function buildPolarArray(
  sources: CadEntity[],
  center: CadPoint2D,
  count: number,
  totalAngleDeg: number,
  rotateFn: (ent: CadEntity, origin: CadPoint2D, rad: number) => CadEntity
): CadEntity[] {
  const out: CadEntity[] = [];
  const n = Math.max(2, Math.min(64, Math.round(count)));
  const fullCircle = Math.abs(totalAngleDeg - 360) < 0.01;
  const stepRad = ((totalAngleDeg * Math.PI) / 180) / (fullCircle ? n : n - 1);
  for (let i = 1; i < n; i += 1) {
    const ang = stepRad * i;
    for (const s of sources) {
      const clone = JSON.parse(JSON.stringify(s)) as CadEntity;
      clone.id = makeCadId('ent');
      delete clone.handle;
      out.push(rotateFn(clone, center, ang));
    }
  }
  return out;
}

/** Polar tracking angle snap (0°, 45°, 90°, 135°, ...) */
export function applyPolarTracking(
  base: CadPoint2D,
  target: CadPoint2D,
  incrementDeg = 45,
  toleranceDeg = 5
): { point: CadPoint2D; snappedAngleDeg: number | null } {
  const dx = target.x - base.x;
  const dy = target.y - base.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return { point: target, snappedAngleDeg: null };
  const angDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const nearest = Math.round(angDeg / incrementDeg) * incrementDeg;
  if (Math.abs(angDeg - nearest) <= toleranceDeg) {
    const rad = (nearest * Math.PI) / 180;
    return {
      point: { x: base.x + Math.cos(rad) * d, y: base.y + Math.sin(rad) * d },
      snappedAngleDeg: ((nearest % 360) + 360) % 360,
    };
  }
  return { point: target, snappedAngleDeg: null };
}

/** Compute centroid of polygon for Hatch label/grips */
export function polygonCentroid(points: CadPoint2D[]): CadPoint2D {
  if (points.length === 0) return { x: 0, y: 0 };
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

/** Check if point lies inside a polygon (ray casting) */
export function pointInPolygon(pt: CadPoint2D, polygon: CadPoint2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect = yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export type { CadCircleEntity };
