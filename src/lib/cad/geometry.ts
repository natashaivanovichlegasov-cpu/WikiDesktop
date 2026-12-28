import {
  type CadBoundingBox,
  type CadEntity,
  type CadGrip,
  type CadPoint2D,
  type CadUnits,
  type SnapCandidate,
  makeCadId,
} from './types';

export function dist2D(a: CadPoint2D, b: CadPoint2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function midpoint2D(a: CadPoint2D, b: CadPoint2D): CadPoint2D {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function distToSegment(p: CadPoint2D, a: CadPoint2D, b: CadPoint2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return dist2D(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function normalizeAngle(rad: number): number {
  const twoPi = Math.PI * 2;
  let a = rad % twoPi;
  if (a < 0) a += twoPi;
  return a;
}

export function isAngleInArc(angle: number, start: number, end: number): boolean {
  const a = normalizeAngle(angle);
  const s = normalizeAngle(start);
  const e = normalizeAngle(end);
  if (s <= e) return a >= s && a <= e;
  return a >= s || a <= e;
}

export function getDimensionEndpoints(ent: {
  p1: CadPoint2D;
  p2: CadPoint2D;
  offset: number;
}): {
  d1: CadPoint2D;
  d2: CadPoint2D;
  nx: number;
  ny: number;
  tx: number;
  ty: number;
  length: number;
  textPos: CadPoint2D;
  angle: number;
} {
  const dx = ent.p2.x - ent.p1.x;
  const dy = ent.p2.y - ent.p1.y;
  const length = Math.hypot(dx, dy);
  const tx = length > 1e-9 ? dx / length : 1;
  const ty = length > 1e-9 ? dy / length : 0;
  const nx = -ty;
  const ny = tx;
  const d1 = { x: ent.p1.x + nx * ent.offset, y: ent.p1.y + ny * ent.offset };
  const d2 = { x: ent.p2.x + nx * ent.offset, y: ent.p2.y + ny * ent.offset };
  const textPos = midpoint2D(d1, d2);
  let angle = Math.atan2(dy, dx);
  if (angle > Math.PI / 2) angle -= Math.PI;
  if (angle < -Math.PI / 2) angle += Math.PI;
  return { d1, d2, nx, ny, tx, ty, length, textPos, angle };
}

export function getPolygonArea(points: CadPoint2D[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function getEntityLength(ent: CadEntity): number {
  switch (ent.type) {
    case 'LINE':
      return dist2D(ent.start, ent.end);
    case 'POLYLINE':
    case 'SPLINE':
    case 'HATCH': {
      let total = 0;
      for (let i = 0; i < ent.points.length - 1; i += 1) {
        total += dist2D(ent.points[i], ent.points[i + 1]);
      }
      const isClosed = ent.type === 'HATCH' ? true : ent.closed;
      if (isClosed && ent.points.length > 2) {
        total += dist2D(ent.points[ent.points.length - 1], ent.points[0]);
      }
      return total;
    }
    case 'RECT':
      return 2 * (Math.abs(ent.width) + Math.abs(ent.height));
    case 'CIRCLE':
      return 2 * Math.PI * Math.abs(ent.radius);
    case 'ARC': {
      let sweep = normalizeAngle(ent.endAngle - ent.startAngle);
      if (sweep < 1e-6) sweep = Math.PI * 2;
      return Math.abs(ent.radius) * sweep;
    }
    case 'ELLIPSE': {
      const a = Math.abs(ent.radiusX);
      const b = Math.abs(ent.radiusY);
      const h = ((a - b) * (a - b)) / Math.max(1e-9, (a + b) * (a + b));
      return Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
    }
    case 'DIMENSION':
      return dist2D(ent.p1, ent.p2);
    default:
      return 0;
  }
}

export function getEntityArea(ent: CadEntity): number {
  switch (ent.type) {
    case 'RECT':
      return Math.abs(ent.width * ent.height);
    case 'CIRCLE':
      return Math.PI * ent.radius * ent.radius;
    case 'ELLIPSE':
      return Math.PI * Math.abs(ent.radiusX * ent.radiusY);
    case 'POLYLINE':
    case 'SPLINE':
      return ent.closed ? getPolygonArea(ent.points) : 0;
    case 'HATCH':
      return getPolygonArea(ent.points);
    default:
      return 0;
  }
}

export function getEntityBounds(ent: CadEntity): CadBoundingBox | null {
  switch (ent.type) {
    case 'LINE':
      return {
        minX: Math.min(ent.start.x, ent.end.x),
        minY: Math.min(ent.start.y, ent.end.y),
        maxX: Math.max(ent.start.x, ent.end.x),
        maxY: Math.max(ent.start.y, ent.end.y),
      };
    case 'POLYLINE':
    case 'SPLINE':
    case 'HATCH': {
      if (ent.points.length === 0) return null;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of ent.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return { minX, minY, maxX, maxY };
    }
    case 'RECT': {
      const x1 = ent.x;
      const y1 = ent.y;
      const x2 = ent.x + ent.width;
      const y2 = ent.y + ent.height;
      return {
        minX: Math.min(x1, x2),
        minY: Math.min(y1, y2),
        maxX: Math.max(x1, x2),
        maxY: Math.max(y1, y2),
      };
    }
    case 'CIRCLE':
      return {
        minX: ent.center.x - Math.abs(ent.radius),
        minY: ent.center.y - Math.abs(ent.radius),
        maxX: ent.center.x + Math.abs(ent.radius),
        maxY: ent.center.y + Math.abs(ent.radius),
      };
    case 'ARC': {
      const r = Math.abs(ent.radius);
      const pts: CadPoint2D[] = [
        { x: ent.center.x + Math.cos(ent.startAngle) * r, y: ent.center.y + Math.sin(ent.startAngle) * r },
        { x: ent.center.x + Math.cos(ent.endAngle) * r, y: ent.center.y + Math.sin(ent.endAngle) * r },
      ];
      for (const card of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
        if (isAngleInArc(card, ent.startAngle, ent.endAngle)) {
          pts.push({ x: ent.center.x + Math.cos(card) * r, y: ent.center.y + Math.sin(card) * r });
        }
      }
      return {
        minX: Math.min(...pts.map((p) => p.x)),
        minY: Math.min(...pts.map((p) => p.y)),
        maxX: Math.max(...pts.map((p) => p.x)),
        maxY: Math.max(...pts.map((p) => p.y)),
      };
    }
    case 'ELLIPSE': {
      const rx = Math.abs(ent.radiusX);
      const ry = Math.abs(ent.radiusY);
      const c = Math.cos(ent.rotation);
      const s = Math.sin(ent.rotation);
      const hw = Math.hypot(rx * c, ry * s);
      const hh = Math.hypot(rx * s, ry * c);
      return {
        minX: ent.center.x - hw,
        minY: ent.center.y - hh,
        maxX: ent.center.x + hw,
        maxY: ent.center.y + hh,
      };
    }
    case 'POINT':
      return {
        minX: ent.position.x,
        minY: ent.position.y,
        maxX: ent.position.x,
        maxY: ent.position.y,
      };
    case 'TEXT': {
      const w = Math.max(ent.text.length, 1) * ent.height * 0.6;
      const h = ent.height * 1.2;
      const ox = ent.align === 'center' ? -w / 2 : ent.align === 'right' ? -w : 0;
      const cos = Math.cos(ent.rotation);
      const sin = Math.sin(ent.rotation);
      const corners = [
        { x: ox, y: 0 },
        { x: ox + w, y: 0 },
        { x: ox + w, y: h },
        { x: ox, y: h },
      ].map((p) => ({
        x: ent.position.x + p.x * cos - p.y * sin,
        y: ent.position.y + p.x * sin + p.y * cos,
      }));
      return {
        minX: Math.min(...corners.map((p) => p.x)),
        minY: Math.min(...corners.map((p) => p.y)),
        maxX: Math.max(...corners.map((p) => p.x)),
        maxY: Math.max(...corners.map((p) => p.y)),
      };
    }
    case 'DIMENSION': {
      const { d1, d2 } = getDimensionEndpoints(ent);
      const xs = [ent.p1.x, ent.p2.x, d1.x, d2.x];
      const ys = [ent.p1.y, ent.p2.y, d1.y, d2.y];
      return {
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys),
      };
    }
  }
}

export function computeExtents(entities: CadEntity[]): CadBoundingBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;
  for (const ent of entities) {
    const b = getEntityBounds(ent);
    if (!b || !Number.isFinite(b.minX) || !Number.isFinite(b.maxX)) continue;
    found = true;
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return found ? { minX, minY, maxX, maxY } : null;
}

export function hitTestEntity(ent: CadEntity, pt: CadPoint2D, tolWorld: number): boolean {
  switch (ent.type) {
    case 'LINE':
      return distToSegment(pt, ent.start, ent.end) <= tolWorld;
    case 'POLYLINE':
    case 'SPLINE':
    case 'HATCH': {
      for (let i = 0; i < ent.points.length - 1; i += 1) {
        if (distToSegment(pt, ent.points[i], ent.points[i + 1]) <= tolWorld) return true;
      }
      const isClosed = ent.type === 'HATCH' ? true : ent.closed;
      if (isClosed && ent.points.length > 2) {
        if (distToSegment(pt, ent.points[ent.points.length - 1], ent.points[0]) <= tolWorld) {
          return true;
        }
      }
      if (ent.type === 'HATCH' && ent.points.length >= 3) {
        let inside = false;
        for (let i = 0, j = ent.points.length - 1; i < ent.points.length; j = i, i += 1) {
          const xi = ent.points[i].x;
          const yi = ent.points[i].y;
          const xj = ent.points[j].x;
          const yj = ent.points[j].y;
          if (yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi) {
            inside = !inside;
          }
        }
        return inside;
      }
      return false;
    }
    case 'RECT': {
      const a = { x: ent.x, y: ent.y };
      const b = { x: ent.x + ent.width, y: ent.y };
      const c = { x: ent.x + ent.width, y: ent.y + ent.height };
      const d = { x: ent.x, y: ent.y + ent.height };
      return (
        distToSegment(pt, a, b) <= tolWorld ||
        distToSegment(pt, b, c) <= tolWorld ||
        distToSegment(pt, c, d) <= tolWorld ||
        distToSegment(pt, d, a) <= tolWorld
      );
    }
    case 'CIRCLE':
      return Math.abs(dist2D(pt, ent.center) - Math.abs(ent.radius)) <= tolWorld;
    case 'ARC': {
      const d = dist2D(pt, ent.center);
      if (Math.abs(d - Math.abs(ent.radius)) > tolWorld) return false;
      const ang = Math.atan2(pt.y - ent.center.y, pt.x - ent.center.x);
      return isAngleInArc(ang, ent.startAngle, ent.endAngle);
    }
    case 'ELLIPSE': {
      const cos = Math.cos(-ent.rotation);
      const sin = Math.sin(-ent.rotation);
      const lx = (pt.x - ent.center.x) * cos - (pt.y - ent.center.y) * sin;
      const ly = (pt.x - ent.center.x) * sin + (pt.y - ent.center.y) * cos;
      const rx = Math.max(Math.abs(ent.radiusX), 1e-6);
      const ry = Math.max(Math.abs(ent.radiusY), 1e-6);
      const norm = Math.hypot(lx / rx, ly / ry);
      const avgR = (rx + ry) / 2;
      return Math.abs(norm - 1) * avgR <= tolWorld * 1.4;
    }
    case 'POINT':
      return dist2D(pt, ent.position) <= tolWorld * 1.6;
    case 'TEXT': {
      const b = getEntityBounds(ent);
      if (!b) return false;
      return (
        pt.x >= b.minX - tolWorld &&
        pt.x <= b.maxX + tolWorld &&
        pt.y >= b.minY - tolWorld &&
        pt.y <= b.maxY + tolWorld
      );
    }
    case 'DIMENSION': {
      const { d1, d2 } = getDimensionEndpoints(ent);
      return (
        distToSegment(pt, d1, d2) <= tolWorld ||
        distToSegment(pt, ent.p1, d1) <= tolWorld ||
        distToSegment(pt, ent.p2, d2) <= tolWorld
      );
    }
  }
}

export function getEntityGrips(ent: CadEntity): CadGrip[] {
  switch (ent.type) {
    case 'LINE':
      return [
        { key: 'start', point: ent.start, kind: 'endpoint' },
        { key: 'end', point: ent.end, kind: 'endpoint' },
      ];
    case 'POLYLINE':
    case 'SPLINE':
    case 'HATCH':
      return ent.points.map((point, idx) => ({
        key: `v:${idx}`,
        point,
        kind: 'vertex',
      }));
    case 'RECT':
      return [
        { key: 'c0', point: { x: ent.x, y: ent.y }, kind: 'corner' },
        { key: 'c1', point: { x: ent.x + ent.width, y: ent.y }, kind: 'corner' },
        { key: 'c2', point: { x: ent.x + ent.width, y: ent.y + ent.height }, kind: 'corner' },
        { key: 'c3', point: { x: ent.x, y: ent.y + ent.height }, kind: 'corner' },
      ];
    case 'CIRCLE':
      return [
        { key: 'center', point: ent.center, kind: 'center' },
        {
          key: 'radius',
          point: { x: ent.center.x + ent.radius, y: ent.center.y },
          kind: 'radius',
        },
      ];
    case 'ARC':
      return [
        { key: 'center', point: ent.center, kind: 'center' },
        {
          key: 'start',
          point: {
            x: ent.center.x + Math.cos(ent.startAngle) * ent.radius,
            y: ent.center.y + Math.sin(ent.startAngle) * ent.radius,
          },
          kind: 'endpoint',
        },
        {
          key: 'end',
          point: {
            x: ent.center.x + Math.cos(ent.endAngle) * ent.radius,
            y: ent.center.y + Math.sin(ent.endAngle) * ent.radius,
          },
          kind: 'endpoint',
        },
      ];
    case 'ELLIPSE':
      return [
        { key: 'center', point: ent.center, kind: 'center' },
        {
          key: 'rx',
          point: {
            x: ent.center.x + Math.cos(ent.rotation) * ent.radiusX,
            y: ent.center.y + Math.sin(ent.rotation) * ent.radiusX,
          },
          kind: 'radius',
        },
      ];
    case 'POINT':
    case 'TEXT':
      return [{ key: 'pos', point: ent.position, kind: 'center' }];
    case 'DIMENSION': {
      const { textPos } = getDimensionEndpoints(ent);
      return [
        { key: 'p1', point: ent.p1, kind: 'endpoint' },
        { key: 'p2', point: ent.p2, kind: 'endpoint' },
        { key: 'offset', point: textPos, kind: 'offset' },
      ];
    }
  }
}

export function moveEntityGrip(ent: CadEntity, gripKey: string, target: CadPoint2D): CadEntity {
  switch (ent.type) {
    case 'LINE':
      if (gripKey === 'start') return { ...ent, start: { ...target } };
      if (gripKey === 'end') return { ...ent, end: { ...target } };
      return ent;
    case 'POLYLINE':
    case 'SPLINE':
    case 'HATCH': {
      if (!gripKey.startsWith('v:')) return ent;
      const idx = Number(gripKey.slice(2));
      if (!Number.isInteger(idx) || idx < 0 || idx >= ent.points.length) return ent;
      const points = ent.points.slice();
      points[idx] = { ...target };
      return { ...ent, points };
    }
    case 'RECT': {
      const x1 = ent.x;
      const y1 = ent.y;
      const x2 = ent.x + ent.width;
      const y2 = ent.y + ent.height;
      if (gripKey === 'c0') return { ...ent, x: target.x, y: target.y, width: x2 - target.x, height: y2 - target.y };
      if (gripKey === 'c1') return { ...ent, y: target.y, width: target.x - x1, height: y2 - target.y };
      if (gripKey === 'c2') return { ...ent, width: target.x - x1, height: target.y - y1 };
      if (gripKey === 'c3') return { ...ent, x: target.x, width: x2 - target.x, height: target.y - y1 };
      return ent;
    }
    case 'CIRCLE':
      if (gripKey === 'center') return { ...ent, center: { ...target } };
      if (gripKey === 'radius') return { ...ent, radius: Math.max(0.01, dist2D(ent.center, target)) };
      return ent;
    case 'ARC':
      if (gripKey === 'center') return { ...ent, center: { ...target } };
      if (gripKey === 'start') {
        return {
          ...ent,
          radius: Math.max(0.01, dist2D(ent.center, target)),
          startAngle: Math.atan2(target.y - ent.center.y, target.x - ent.center.x),
        };
      }
      if (gripKey === 'end') {
        return {
          ...ent,
          radius: Math.max(0.01, dist2D(ent.center, target)),
          endAngle: Math.atan2(target.y - ent.center.y, target.x - ent.center.x),
        };
      }
      return ent;
    case 'ELLIPSE':
      if (gripKey === 'center') return { ...ent, center: { ...target } };
      if (gripKey === 'rx') {
        return {
          ...ent,
          radiusX: Math.max(0.01, dist2D(ent.center, target)),
          rotation: Math.atan2(target.y - ent.center.y, target.x - ent.center.x),
        };
      }
      return ent;
    case 'POINT':
    case 'TEXT':
      return { ...ent, position: { ...target } };
    case 'DIMENSION': {
      if (gripKey === 'p1') return { ...ent, p1: { ...target } };
      if (gripKey === 'p2') return { ...ent, p2: { ...target } };
      if (gripKey === 'offset') {
        const { nx, ny } = getDimensionEndpoints(ent);
        const offset = (target.x - ent.p1.x) * nx + (target.y - ent.p1.y) * ny;
        return { ...ent, offset };
      }
      return ent;
    }
  }
}

export function translateEntity(ent: CadEntity, dx: number, dy: number): CadEntity {
  switch (ent.type) {
    case 'LINE':
      return {
        ...ent,
        start: { x: ent.start.x + dx, y: ent.start.y + dy },
        end: { x: ent.end.x + dx, y: ent.end.y + dy },
      };
    case 'POLYLINE':
    case 'SPLINE':
    case 'HATCH':
      return { ...ent, points: ent.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
    case 'RECT':
      return { ...ent, x: ent.x + dx, y: ent.y + dy };
    case 'CIRCLE':
    case 'ARC':
    case 'ELLIPSE':
      return { ...ent, center: { x: ent.center.x + dx, y: ent.center.y + dy } };
    case 'POINT':
    case 'TEXT':
      return { ...ent, position: { x: ent.position.x + dx, y: ent.position.y + dy } };
    case 'DIMENSION':
      return {
        ...ent,
        p1: { x: ent.p1.x + dx, y: ent.p1.y + dy },
        p2: { x: ent.p2.x + dx, y: ent.p2.y + dy },
      };
  }
}

function rotatePoint(p: CadPoint2D, origin: CadPoint2D, angleRad: number): CadPoint2D {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const rx = p.x - origin.x;
  const ry = p.y - origin.y;
  return {
    x: origin.x + rx * cos - ry * sin,
    y: origin.y + rx * sin + ry * cos,
  };
}

export function rotateEntity(ent: CadEntity, origin: CadPoint2D, angleRad: number): CadEntity {
  switch (ent.type) {
    case 'LINE':
      return {
        ...ent,
        start: rotatePoint(ent.start, origin, angleRad),
        end: rotatePoint(ent.end, origin, angleRad),
      };
    case 'POLYLINE':
    case 'SPLINE':
    case 'HATCH':
      return { ...ent, points: ent.points.map((p) => rotatePoint(p, origin, angleRad)) };
    case 'RECT': {
      const pts = [
        { x: ent.x, y: ent.y },
        { x: ent.x + ent.width, y: ent.y },
        { x: ent.x + ent.width, y: ent.y + ent.height },
        { x: ent.x, y: ent.y + ent.height },
      ].map((p) => rotatePoint(p, origin, angleRad));
      return {
        id: ent.id,
        layer: ent.layer,
        color: ent.color,
        aci: ent.aci,
        lineType: ent.lineType,
        lineWeight: ent.lineWeight,
        type: 'POLYLINE',
        points: pts,
        closed: true,
      };
    }
    case 'CIRCLE':
      return { ...ent, center: rotatePoint(ent.center, origin, angleRad) };
    case 'ARC':
      return {
        ...ent,
        center: rotatePoint(ent.center, origin, angleRad),
        startAngle: ent.startAngle + angleRad,
        endAngle: ent.endAngle + angleRad,
      };
    case 'ELLIPSE':
      return {
        ...ent,
        center: rotatePoint(ent.center, origin, angleRad),
        rotation: ent.rotation + angleRad,
      };
    case 'POINT':
      return { ...ent, position: rotatePoint(ent.position, origin, angleRad) };
    case 'TEXT':
      return {
        ...ent,
        position: rotatePoint(ent.position, origin, angleRad),
        rotation: ent.rotation + angleRad,
      };
    case 'DIMENSION':
      return {
        ...ent,
        p1: rotatePoint(ent.p1, origin, angleRad),
        p2: rotatePoint(ent.p2, origin, angleRad),
      };
  }
}

export function mirrorEntity(ent: CadEntity, a: CadPoint2D, b: CadPoint2D): CadEntity {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return ent;
  const reflect = (p: CadPoint2D): CadPoint2D => {
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
    const fx = a.x + t * dx;
    const fy = a.y + t * dy;
    return { x: 2 * fx - p.x, y: 2 * fy - p.y };
  };
  const axisAngle = Math.atan2(dy, dx);
  switch (ent.type) {
    case 'LINE':
      return { ...ent, start: reflect(ent.start), end: reflect(ent.end) };
    case 'POLYLINE':
    case 'SPLINE':
    case 'HATCH':
      return { ...ent, points: ent.points.map(reflect) };
    case 'RECT': {
      const p1 = reflect({ x: ent.x, y: ent.y });
      const p2 = reflect({ x: ent.x + ent.width, y: ent.y + ent.height });
      return {
        ...ent,
        x: Math.min(p1.x, p2.x),
        y: Math.min(p1.y, p2.y),
        width: Math.abs(p2.x - p1.x),
        height: Math.abs(p2.y - p1.y),
      };
    }
    case 'CIRCLE':
      return { ...ent, center: reflect(ent.center) };
    case 'ARC': {
      const ns = 2 * axisAngle - ent.endAngle;
      const ne = 2 * axisAngle - ent.startAngle;
      return { ...ent, center: reflect(ent.center), startAngle: ns, endAngle: ne };
    }
    case 'ELLIPSE':
      return { ...ent, center: reflect(ent.center), rotation: 2 * axisAngle - ent.rotation };
    case 'POINT':
    case 'TEXT':
      return { ...ent, position: reflect(ent.position) };
    case 'DIMENSION':
      return { ...ent, p1: reflect(ent.p1), p2: reflect(ent.p2), offset: -ent.offset };
  }
}

export function scaleEntity(ent: CadEntity, origin: CadPoint2D, factor: number): CadEntity {
  const f = Math.max(0.01, Math.min(100, factor));
  const sp = (p: CadPoint2D): CadPoint2D => ({
    x: origin.x + (p.x - origin.x) * f,
    y: origin.y + (p.y - origin.y) * f,
  });
  switch (ent.type) {
    case 'LINE':
      return { ...ent, start: sp(ent.start), end: sp(ent.end) };
    case 'POLYLINE':
    case 'SPLINE':
    case 'HATCH':
      return { ...ent, points: ent.points.map(sp) };
    case 'RECT': {
      const p0 = sp({ x: ent.x, y: ent.y });
      return { ...ent, x: p0.x, y: p0.y, width: ent.width * f, height: ent.height * f };
    }
    case 'CIRCLE':
    case 'ARC':
      return { ...ent, center: sp(ent.center), radius: Math.max(0.005, ent.radius * f) };
    case 'ELLIPSE':
      return {
        ...ent,
        center: sp(ent.center),
        radiusX: Math.max(0.005, ent.radiusX * f),
        radiusY: Math.max(0.005, ent.radiusY * f),
      };
    case 'POINT':
      return { ...ent, position: sp(ent.position) };
    case 'TEXT':
      return { ...ent, position: sp(ent.position), height: Math.max(0.05, ent.height * f) };
    case 'DIMENSION':
      return {
        ...ent,
        p1: sp(ent.p1),
        p2: sp(ent.p2),
        offset: ent.offset * f,
        textHeight: ent.textHeight ? ent.textHeight * f : undefined,
      };
  }
}

export function duplicateEntity(ent: CadEntity, offset = 0): CadEntity {
  const cloned = JSON.parse(JSON.stringify(ent)) as CadEntity;
  cloned.id = makeCadId('ent');
  delete cloned.handle;
  return offset !== 0 ? translateEntity(cloned, offset, offset) : cloned;
}

export function applyOrtho(base: CadPoint2D, target: CadPoint2D): CadPoint2D {
  const dx = Math.abs(target.x - base.x);
  const dy = Math.abs(target.y - base.y);
  return dx >= dy ? { x: target.x, y: base.y } : { x: base.x, y: target.y };
}

export function findSnapCandidate(
  worldPt: CadPoint2D,
  entities: CadEntity[],
  visibleLayers: Set<string>,
  tolWorld: number,
  options: { osnap: boolean; gridSnap: boolean; gridStep: number }
): SnapCandidate | null {
  let best: SnapCandidate | null = null;
  let bestDist = tolWorld;

  if (options.osnap) {
    const test = (point: CadPoint2D, kind: SnapCandidate['kind'], entityId: string, priorityBonus = 0) => {
      const d = dist2D(worldPt, point) - priorityBonus;
      if (d < bestDist) {
        bestDist = d;
        best = { point, kind, entityId };
      }
    };

    for (const ent of entities) {
      if (!visibleLayers.has(ent.layer)) continue;
      // Fast bbox reject
      const b = getEntityBounds(ent);
      if (
        !b ||
        worldPt.x < b.minX - tolWorld ||
        worldPt.x > b.maxX + tolWorld ||
        worldPt.y < b.minY - tolWorld ||
        worldPt.y > b.maxY + tolWorld
      ) {
        continue;
      }

      switch (ent.type) {
        case 'LINE':
          test(ent.start, 'endpoint', ent.id, tolWorld * 0.15);
          test(ent.end, 'endpoint', ent.id, tolWorld * 0.15);
          test(midpoint2D(ent.start, ent.end), 'midpoint', ent.id, tolWorld * 0.08);
          break;
        case 'POLYLINE':
        case 'SPLINE':
        case 'HATCH':
          for (let i = 0; i < ent.points.length; i += 1) {
            test(ent.points[i], 'endpoint', ent.id, tolWorld * 0.15);
            if (i < ent.points.length - 1) {
              test(midpoint2D(ent.points[i], ent.points[i + 1]), 'midpoint', ent.id, tolWorld * 0.08);
            }
          }
          if ((ent.type === 'HATCH' || ent.closed) && ent.points.length > 2) {
            test(
              midpoint2D(ent.points[ent.points.length - 1], ent.points[0]),
              'midpoint',
              ent.id,
              tolWorld * 0.08
            );
          }
          break;
        case 'RECT': {
          const c0 = { x: ent.x, y: ent.y };
          const c1 = { x: ent.x + ent.width, y: ent.y };
          const c2 = { x: ent.x + ent.width, y: ent.y + ent.height };
          const c3 = { x: ent.x, y: ent.y + ent.height };
          test(c0, 'endpoint', ent.id, tolWorld * 0.15);
          test(c1, 'endpoint', ent.id, tolWorld * 0.15);
          test(c2, 'endpoint', ent.id, tolWorld * 0.15);
          test(c3, 'endpoint', ent.id, tolWorld * 0.15);
          test(midpoint2D(c0, c1), 'midpoint', ent.id, tolWorld * 0.08);
          test(midpoint2D(c1, c2), 'midpoint', ent.id, tolWorld * 0.08);
          test(midpoint2D(c2, c3), 'midpoint', ent.id, tolWorld * 0.08);
          test(midpoint2D(c3, c0), 'midpoint', ent.id, tolWorld * 0.08);
          test({ x: ent.x + ent.width / 2, y: ent.y + ent.height / 2 }, 'center', ent.id, tolWorld * 0.05);
          break;
        }
        case 'CIRCLE':
          test(ent.center, 'center', ent.id, tolWorld * 0.12);
          test({ x: ent.center.x + ent.radius, y: ent.center.y }, 'quadrant', ent.id);
          test({ x: ent.center.x - ent.radius, y: ent.center.y }, 'quadrant', ent.id);
          test({ x: ent.center.x, y: ent.center.y + ent.radius }, 'quadrant', ent.id);
          test({ x: ent.center.x, y: ent.center.y - ent.radius }, 'quadrant', ent.id);
          break;
        case 'ARC':
          test(ent.center, 'center', ent.id, tolWorld * 0.12);
          test(
            {
              x: ent.center.x + Math.cos(ent.startAngle) * ent.radius,
              y: ent.center.y + Math.sin(ent.startAngle) * ent.radius,
            },
            'endpoint',
            ent.id,
            tolWorld * 0.15
          );
          test(
            {
              x: ent.center.x + Math.cos(ent.endAngle) * ent.radius,
              y: ent.center.y + Math.sin(ent.endAngle) * ent.radius,
            },
            'endpoint',
            ent.id,
            tolWorld * 0.15
          );
          break;
        case 'ELLIPSE':
          test(ent.center, 'center', ent.id, tolWorld * 0.12);
          break;
        case 'POINT':
        case 'TEXT':
          test(ent.position, 'endpoint', ent.id, tolWorld * 0.12);
          break;
        case 'DIMENSION':
          test(ent.p1, 'endpoint', ent.id, tolWorld * 0.15);
          test(ent.p2, 'endpoint', ent.id, tolWorld * 0.15);
          break;
      }
    }
  }

  if (!best && options.gridSnap && options.gridStep > 0) {
    const gx = Math.round(worldPt.x / options.gridStep) * options.gridStep;
    const gy = Math.round(worldPt.y / options.gridStep) * options.gridStep;
    return { point: { x: gx, y: gy }, kind: 'grid' };
  }

  return best;
}

export function pickGridStep(zoomPxPerUnit: number): number {
  const targetPx = 42;
  const raw = targetPx / Math.max(zoomPxPerUnit, 1e-9);
  const exp = Math.floor(Math.log10(raw));
  const pow = Math.pow(10, exp);
  const frac = raw / pow;
  if (frac <= 1.5) return pow;
  if (frac <= 3.5) return 2 * pow;
  if (frac <= 7.5) return 5 * pow;
  return 10 * pow;
}

export function formatCoord(n: number, units: CadUnits): string {
  const decimals = units === 'm' ? 3 : units === 'cm' ? 2 : 1;
  return n.toFixed(decimals);
}

export function formatMeasure(value: number, units: CadUnits): string {
  const decimals = units === 'm' ? 2 : 1;
  return `${value.toFixed(decimals)} ${units}`;
}

export function formatArea(value: number, units: CadUnits): string {
  const decimals = units === 'm' ? 2 : 1;
  return `${value.toFixed(decimals)} ${units}²`;
}

export function entityTypeLabelPt(type: CadEntity['type']): string {
  switch (type) {
    case 'LINE':
      return 'Linha';
    case 'POLYLINE':
      return 'Polilinha';
    case 'RECT':
      return 'Retângulo';
    case 'CIRCLE':
      return 'Círculo';
    case 'ARC':
      return 'Arco';
    case 'ELLIPSE':
      return 'Elipse';
    case 'POINT':
      return 'Ponto';
    case 'TEXT':
      return 'Texto';
    case 'DIMENSION':
      return 'Cota';
    case 'SPLINE':
      return 'Spline';
    case 'HATCH':
      return 'Hachura';
  }
}

export function entitiesInBox(
  entities: CadEntity[],
  box: CadBoundingBox,
  crossing: boolean
): string[] {
  const ids: string[] = [];
  for (const ent of entities) {
    const b = getEntityBounds(ent);
    if (!b) continue;
    if (crossing) {
      if (b.maxX >= box.minX && b.minX <= box.maxX && b.maxY >= box.minY && b.minY <= box.maxY) {
        ids.push(ent.id);
      }
    } else if (b.minX >= box.minX && b.maxX <= box.maxX && b.minY >= box.minY && b.maxY <= box.maxY) {
      ids.push(ent.id);
    }
  }
  return ids;
}
