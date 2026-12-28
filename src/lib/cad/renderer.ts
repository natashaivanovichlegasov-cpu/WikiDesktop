import {
  computeExtents,
  getDimensionEndpoints,
  getEntityGrips,
  getPolygonArea,
  pickGridStep,
} from './geometry';
import {
  type CadBoundingBox,
  type CadEntity,
  type CadHatchEntity,
  type CadLayer,
  type CadLineType,
  type CadPoint2D,
  type CadUnits,
  type CadViewport,
  type SnapCandidate,
  resolveEntityColor,
} from './types';

export interface RenderOptions {
  width: number;
  height: number;
  viewport: CadViewport;
  entities: CadEntity[];
  layers: CadLayer[];
  selectedIds: Set<string>;
  hoveredId: string | null;
  units: CadUnits;
  showGrid: boolean;
  isLightCanvas: boolean;
  snapCandidate: SnapCandidate | null;
  cursorWorld: CadPoint2D | null;
  showCrosshair: boolean;
  selectionBox: { start: CadPoint2D; end: CadPoint2D; crossing: boolean } | null;
  previewEntity: CadEntity | null;
  ghostEntities?: CadEntity[];
  dynamicHud?: string[] | null;
  measureSegment: { p1: CadPoint2D; p2: CadPoint2D } | null;
  areaPoints?: CadPoint2D[];
  polarGuide?: { base: CadPoint2D; angleDeg: number } | null;
  showRulers?: boolean;
  showMinimap?: boolean;
  monochrome?: boolean;
}

export function worldToScreen(
  p: CadPoint2D,
  vp: CadViewport,
  width: number,
  height: number
): CadPoint2D {
  return {
    x: (p.x - vp.centerX) * vp.zoom + width / 2,
    y: height / 2 - (p.y - vp.centerY) * vp.zoom,
  };
}

export function screenToWorld(
  sx: number,
  sy: number,
  vp: CadViewport,
  width: number,
  height: number
): CadPoint2D {
  return {
    x: (sx - width / 2) / vp.zoom + vp.centerX,
    y: (height / 2 - sy) / vp.zoom + vp.centerY,
  };
}

function setLineDash(ctx: CanvasRenderingContext2D, lt: CadLineType): void {
  switch (lt) {
    case 'DASHED':
      ctx.setLineDash([8, 5]);
      break;
    case 'CENTER':
      ctx.setLineDash([16, 4, 3, 4]);
      break;
    case 'DOT':
      ctx.setLineDash([2, 4]);
      break;
    default:
      ctx.setLineDash([]);
      break;
  }
}

export const MINIMAP_RECT = { w: 136, h: 92, padRight: 10, padTop: 10 };

function drawHatchFill(
  ctx: CanvasRenderingContext2D,
  ent: CadHatchEntity,
  vp: CadViewport,
  w: number,
  h: number,
  color: string
): void {
  if (ent.points.length < 3) return;
  const pts = ent.points.map((p) => worldToScreen(p, vp, w, h));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();

  const alpha = ent.opacity ?? 0.3;
  if (ent.pattern === 'SOLID') {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.clip();
    const step = Math.max(6, Math.min(48, (ent.scale || 1) * 10));
    ctx.globalAlpha = Math.max(0.35, alpha + 0.15);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    const span = maxX - minX + (maxY - minY);
    if (ent.pattern === 'ANSI31' || ent.pattern === 'CROSS') {
      ctx.beginPath();
      for (let d = -span; d <= span; d += step) {
        ctx.moveTo(minX + d, minY);
        ctx.lineTo(minX + d + (maxY - minY), maxY);
      }
      if (ent.pattern === 'CROSS') {
        for (let d = -span; d <= span; d += step) {
          ctx.moveTo(minX + d + (maxY - minY), minY);
          ctx.lineTo(minX + d, maxY);
        }
      }
      ctx.stroke();
    } else if (ent.pattern === 'GRID') {
      ctx.beginPath();
      for (let x = minX; x <= maxX; x += step) {
        ctx.moveTo(x, minY);
        ctx.lineTo(x, maxY);
      }
      for (let y = minY; y <= maxY; y += step) {
        ctx.moveTo(minX, y);
        ctx.lineTo(maxX, y);
      }
      ctx.stroke();
    } else if (ent.pattern === 'DOTS') {
      for (let x = minX; x <= maxX; x += step) {
        for (let y = minY; y <= maxY; y += step) {
          ctx.fillRect(x - 1, y - 1, 2, 2);
        }
      }
    }
  }
  ctx.restore();
}

function drawEntity(
  ctx: CanvasRenderingContext2D,
  ent: CadEntity,
  vp: CadViewport,
  w: number,
  h: number,
  color: string,
  lineWidth: number,
  lineType: CadLineType,
  units: CadUnits,
  isLightCanvas: boolean,
  dashedOverride = false
): void {
  const s = (p: CadPoint2D) => worldToScreen(p, vp, w, h);

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dashedOverride) {
    ctx.setLineDash([6, 4]);
  } else {
    setLineDash(ctx, lineType);
  }

  switch (ent.type) {
    case 'LINE': {
      const a = s(ent.start);
      const b = s(ent.end);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      break;
    }

    case 'HATCH': {
      drawHatchFill(ctx, ent, vp, w, h, color);
      if (ent.points.length >= 2) {
        ctx.beginPath();
        const first = s(ent.points[0]);
        ctx.moveTo(first.x, first.y);
        for (let i = 1; i < ent.points.length; i += 1) {
          const p = s(ent.points[i]);
          ctx.lineTo(p.x, p.y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      break;
    }

    case 'POLYLINE':
    case 'SPLINE': {
      if (ent.points.length < 2) break;
      ctx.beginPath();
      const first = s(ent.points[0]);
      ctx.moveTo(first.x, first.y);
      if (ent.type === 'SPLINE' && ent.points.length >= 3) {
        for (let i = 1; i < ent.points.length - 1; i += 1) {
          const curr = s(ent.points[i]);
          const next = s(ent.points[i + 1]);
          ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) / 2, (curr.y + next.y) / 2);
        }
        const last = s(ent.points[ent.points.length - 1]);
        ctx.lineTo(last.x, last.y);
      } else {
        for (let i = 1; i < ent.points.length; i += 1) {
          const p = s(ent.points[i]);
          ctx.lineTo(p.x, p.y);
        }
      }
      if (ent.closed) ctx.closePath();
      ctx.stroke();
      break;
    }

    case 'RECT': {
      const a = s({ x: ent.x, y: ent.y });
      const b = s({ x: ent.x + ent.width, y: ent.y + ent.height });
      ctx.beginPath();
      ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      ctx.stroke();
      break;
    }

    case 'CIRCLE': {
      const c = s(ent.center);
      const r = Math.abs(ent.radius) * vp.zoom;
      if (r < 0.3) return;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'ARC': {
      const c = s(ent.center);
      const r = Math.abs(ent.radius) * vp.zoom;
      if (r < 0.3) return;
      // Canvas Y is inverted, so CCW math angle maps to CW canvas angle negated
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, -ent.startAngle, -ent.endAngle, true);
      ctx.stroke();
      break;
    }

    case 'ELLIPSE': {
      const c = s(ent.center);
      const rx = Math.abs(ent.radiusX) * vp.zoom;
      const ry = Math.abs(ent.radiusY) * vp.zoom;
      if (rx < 0.3 || ry < 0.3) return;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx, ry, -ent.rotation, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'POINT': {
      const p = s(ent.position);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(p.x - 4, p.y - 4);
      ctx.lineTo(p.x + 4, p.y + 4);
      ctx.moveTo(p.x + 4, p.y - 4);
      ctx.lineTo(p.x - 4, p.y + 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'TEXT': {
      const p = s(ent.position);
      const pxSize = Math.max(7, ent.height * vp.zoom);
      if (pxSize > 260) return;
      ctx.save();
      ctx.setLineDash([]);
      ctx.translate(p.x, p.y);
      ctx.rotate(-ent.rotation);
      ctx.font = `500 ${pxSize.toFixed(1)}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = ent.align === 'center' ? 'center' : ent.align === 'right' ? 'right' : 'left';
      ctx.textBaseline = 'bottom';
      const lines = ent.text.split('\n');
      lines.forEach((line, idx) => {
        ctx.fillText(line, 0, -((lines.length - 1 - idx) * pxSize * 1.2));
      });
      ctx.restore();
      break;
    }

    case 'DIMENSION': {
      const { d1, d2, textPos, length, angle, tx, ty, nx, ny } = getDimensionEndpoints(ent);
      const sp1 = s(ent.p1);
      const sp2 = s(ent.p2);
      const sd1 = s(d1);
      const sd2 = s(d2);
      const st = s(textPos);

      ctx.save();
      ctx.setLineDash([]);
      ctx.lineWidth = Math.max(1, lineWidth * 0.85);
      // Extension lines
      ctx.beginPath();
      ctx.moveTo(sp1.x, sp1.y);
      ctx.lineTo(sd1.x, sd1.y);
      ctx.moveTo(sp2.x, sp2.y);
      ctx.lineTo(sd2.x, sd2.y);
      ctx.stroke();
      // Dimension line
      ctx.beginPath();
      ctx.moveTo(sd1.x, sd1.y);
      ctx.lineTo(sd2.x, sd2.y);
      ctx.stroke();
      // Architectural tick arrows
      const tickWorld = 7 / Math.max(vp.zoom, 1e-6);
      const drawTick = (pt: CadPoint2D) => {
        const a = s({ x: pt.x - (tx + nx) * tickWorld * 0.65, y: pt.y - (ty + ny) * tickWorld * 0.65 });
        const b = s({ x: pt.x + (tx + nx) * tickWorld * 0.65, y: pt.y + (ty + ny) * tickWorld * 0.65 });
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      };
      drawTick(d1);
      drawTick(d2);

      // Dimension value text
      const label = ent.overrideText || length.toFixed(units === 'm' ? 2 : 1);
      const fontPx = Math.max(10, Math.min(24, (ent.textHeight ?? length * 0.05) * vp.zoom));
      ctx.translate(st.x, st.y);
      ctx.rotate(-angle);
      ctx.font = `600 ${fontPx.toFixed(1)}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = isLightCanvas ? 'rgba(248,250,252,0.88)' : 'rgba(15,20,28,0.88)';
      ctx.fillRect(-tw / 2 - 3, -fontPx - 3, tw + 6, fontPx + 2);
      ctx.fillStyle = color;
      ctx.fillText(label, 0, -2);
      ctx.restore();
      break;
    }
  }
}

export function renderCadCanvas(
  ctx: CanvasRenderingContext2D,
  opts: RenderOptions
): void {
  const { width, height, viewport, entities, layers, selectedIds, hoveredId, isLightCanvas } = opts;

  // Background
  ctx.fillStyle = isLightCanvas ? '#f8fafc' : '#0f141c';
  ctx.fillRect(0, 0, width, height);

  // Grid
  if (opts.showGrid) {
    const step = pickGridStep(viewport.zoom);
    const majorStep = step * 5;
    const minW = screenToWorld(0, height, viewport, width, height);
    const maxW = screenToWorld(width, 0, viewport, width, height);

    const minorColor = isLightCanvas ? 'rgba(15,23,42,0.06)' : 'rgba(148,163,184,0.075)';
    const majorColor = isLightCanvas ? 'rgba(15,23,42,0.13)' : 'rgba(148,163,184,0.15)';

    const startX = Math.floor(minW.x / step) * step;
    const startY = Math.floor(minW.y / step) * step;

    ctx.save();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.strokeStyle = minorColor;
    for (let x = startX; x <= maxW.x; x += step) {
      const sx = Math.round(worldToScreen({ x, y: 0 }, viewport, width, height).x) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }
    for (let y = startY; y <= maxW.y; y += step) {
      const sy = Math.round(worldToScreen({ x: 0, y }, viewport, width, height).y) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();

    const startMX = Math.floor(minW.x / majorStep) * majorStep;
    const startMY = Math.floor(minW.y / majorStep) * majorStep;
    ctx.beginPath();
    ctx.strokeStyle = majorColor;
    for (let x = startMX; x <= maxW.x; x += majorStep) {
      const sx = Math.round(worldToScreen({ x, y: 0 }, viewport, width, height).x) + 0.5;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
    }
    for (let y = startMY; y <= maxW.y; y += majorStep) {
      const sy = Math.round(worldToScreen({ x: 0, y }, viewport, width, height).y) + 0.5;
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();

    // Origin UCS Axes
    const origin = worldToScreen({ x: 0, y: 0 }, viewport, width, height);
    if (origin.y >= -4 && origin.y <= height + 4) {
      ctx.beginPath();
      ctx.strokeStyle = isLightCanvas ? 'rgba(220,38,38,0.45)' : 'rgba(248,113,113,0.45)';
      ctx.lineWidth = 1.25;
      ctx.moveTo(0, origin.y);
      ctx.lineTo(width, origin.y);
      ctx.stroke();
    }
    if (origin.x >= -4 && origin.x <= width + 4) {
      ctx.beginPath();
      ctx.strokeStyle = isLightCanvas ? 'rgba(22,163,74,0.45)' : 'rgba(74,222,128,0.45)';
      ctx.lineWidth = 1.25;
      ctx.moveTo(origin.x, 0);
      ctx.lineTo(origin.x, height);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Entities
  const layerMap = new Map<string, CadLayer>(layers.map((l) => [l.name, l]));
  for (const ent of entities) {
    const layer = layerMap.get(ent.layer);
    if (layer && (!layer.visible || layer.frozen)) continue;
    const isSel = selectedIds.has(ent.id);
    const isHover = hoveredId === ent.id && !isSel;
    const baseColor = opts.monochrome
      ? isLightCanvas
        ? '#0f172a'
        : '#f8fafc'
      : resolveEntityColor(ent, layerMap, isLightCanvas);
    const lw = Math.max(1, (ent.lineWeight ?? layer?.lineWeight ?? 0.25) * 3.4);
    const lt = ent.lineType ?? layer?.lineType ?? 'CONTINUOUS';

    if (isSel) {
      // Soft selection glow under entity
      drawEntity(
        ctx,
        ent,
        viewport,
        width,
        height,
        isLightCanvas ? 'rgba(2,132,199,0.28)' : 'rgba(56,189,248,0.35)',
        lw + 4,
        'CONTINUOUS',
        opts.units,
        isLightCanvas
      );
      drawEntity(
        ctx,
        ent,
        viewport,
        width,
        height,
        isLightCanvas ? '#0284c7' : '#38bdf8',
        lw + 0.6,
        lt,
        opts.units,
        isLightCanvas
      );
    } else if (isHover) {
      drawEntity(
        ctx,
        ent,
        viewport,
        width,
        height,
        isLightCanvas ? '#0369a1' : '#7dd3fc',
        lw + 1.2,
        lt,
        opts.units,
        isLightCanvas
      );
    } else {
      drawEntity(
        ctx,
        ent,
        viewport,
        width,
        height,
        baseColor,
        lw,
        lt,
        opts.units,
        isLightCanvas
      );
    }
  }

  // Selection Grips (for up to 6 selected entities)
  if (selectedIds.size > 0 && selectedIds.size <= 6) {
    ctx.save();
    ctx.setLineDash([]);
    for (const ent of entities) {
      if (!selectedIds.has(ent.id)) continue;
      const layer = layerMap.get(ent.layer);
      if (layer && (!layer.visible || layer.frozen || layer.locked)) continue;
      const grips = getEntityGrips(ent);
      for (const grip of grips) {
        const gp = worldToScreen(grip.point, viewport, width, height);
        ctx.fillStyle = grip.kind === 'center' ? '#0ea5e9' : '#38bdf8';
        ctx.strokeStyle = isLightCanvas ? '#0f172a' : '#0b1017';
        ctx.lineWidth = 1.2;
        ctx.fillRect(gp.x - 4, gp.y - 4, 8, 8);
        ctx.strokeRect(gp.x - 4, gp.y - 4, 8, 8);
      }
    }
    ctx.restore();
  }

  // Multi-entity translucent ghost preview (Move / Copy / Rotate / Scale / Mirror / Align / MLine)
  if (opts.ghostEntities && opts.ghostEntities.length > 0) {
    ctx.save();
    ctx.globalAlpha = 0.72;
    for (const g of opts.ghostEntities.slice(0, 120)) {
      drawEntity(ctx, g, viewport, width, height, '#38bdf8', 1.25, 'DASHED', opts.units, isLightCanvas, true);
    }
    ctx.restore();
  }

  // Live drawing preview entity
  if (opts.previewEntity) {
    drawEntity(
      ctx,
      opts.previewEntity,
      viewport,
      width,
      height,
      '#22d3ee',
      1.6,
      'CONTINUOUS',
      opts.units,
      isLightCanvas,
      true
    );
  }

  // Live Measure segment
  if (opts.measureSegment) {
    const a = worldToScreen(opts.measureSegment.p1, viewport, width, height);
    const b = worldToScreen(opts.measureSegment.p2, viewport, width, height);
    const d = Math.hypot(opts.measureSegment.p2.x - opts.measureSegment.p1.x, opts.measureSegment.p2.y - opts.measureSegment.p1.y);
    const ang = (Math.atan2(opts.measureSegment.p2.y - opts.measureSegment.p1.y, opts.measureSegment.p2.x - opts.measureSegment.p1.x) * 180) / Math.PI;
    ctx.save();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.7;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(a.x, a.y, 3.5, 0, Math.PI * 2);
    ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    const label = `${d.toFixed(opts.units === 'm' ? 3 : 2)} ${opts.units} (${ang.toFixed(1)}°)`;
    ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 - 10;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(15,20,28,0.92)';
    ctx.fillRect(mx - tw / 2 - 6, my - 13, tw + 12, 18);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx - tw / 2 - 6, my - 13, tw + 12, 18);
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'center';
    ctx.fillText(label, mx, my);
    ctx.restore();
  }

  // Live Area Polygon Overlay
  if (opts.areaPoints && opts.areaPoints.length >= 2) {
    const pts = opts.areaPoints.map((p) => worldToScreen(p, viewport, width, height));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    if (opts.areaPoints.length >= 3) ctx.closePath();
    ctx.fillStyle = 'rgba(16,185,129,0.16)';
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 3]);
    if (opts.areaPoints.length >= 3) ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#10b981';
    for (const p of pts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (opts.areaPoints.length >= 3) {
      const area = getPolygonArea(opts.areaPoints);
      let perim = 0;
      for (let i = 0; i < opts.areaPoints.length; i += 1) {
        const a = opts.areaPoints[i];
        const b = opts.areaPoints[(i + 1) % opts.areaPoints.length];
        perim += Math.hypot(b.x - a.x, b.y - a.y);
      }
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      const dec = opts.units === 'm' ? 2 : 1;
      const txt = `Área: ${area.toFixed(dec)} ${opts.units}²  ·  Perím.: ${perim.toFixed(dec)} ${opts.units}`;
      ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
      const tw = ctx.measureText(txt).width;
      ctx.fillStyle = 'rgba(15,20,28,0.92)';
      ctx.fillRect(cx - tw / 2 - 7, cy - 11, tw + 14, 20);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - tw / 2 - 7, cy - 11, tw + 14, 20);
      ctx.fillStyle = '#34d399';
      ctx.textAlign = 'center';
      ctx.fillText(txt, cx, cy + 3);
    }
    ctx.restore();
  }

  // Polar Tracking guide ray
  if (opts.polarGuide) {
    const bp = worldToScreen(opts.polarGuide.base, viewport, width, height);
    const rad = (opts.polarGuide.angleDeg * Math.PI) / 180;
    const len = Math.max(width, height) * 1.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(34,211,238,0.5)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(bp.x - Math.cos(rad) * len, bp.y + Math.sin(rad) * len);
    ctx.lineTo(bp.x + Math.cos(rad) * len, bp.y - Math.sin(rad) * len);
    ctx.stroke();
    ctx.restore();
  }

  // Selection Window / Crossing Box
  if (opts.selectionBox) {
    const a = worldToScreen(opts.selectionBox.start, viewport, width, height);
    const b = worldToScreen(opts.selectionBox.end, viewport, width, height);
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const bw = Math.abs(b.x - a.x);
    const bh = Math.abs(b.y - a.y);
    ctx.save();
    if (opts.selectionBox.crossing) {
      ctx.fillStyle = 'rgba(34,197,94,0.12)';
      ctx.strokeStyle = '#22c55e';
      ctx.setLineDash([5, 3]);
    } else {
      ctx.fillStyle = 'rgba(56,189,248,0.14)';
      ctx.strokeStyle = '#38bdf8';
      ctx.setLineDash([]);
    }
    ctx.lineWidth = 1.25;
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeRect(x, y, bw, bh);
    ctx.restore();
  }

  // OSNAP Visual Marker
  if (opts.snapCandidate) {
    const sp = worldToScreen(opts.snapCandidate.point, viewport, width, height);
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = opts.snapCandidate.kind === 'grid' ? '#94a3b8' : '#facc15';
    switch (opts.snapCandidate.kind) {
      case 'endpoint':
        ctx.strokeRect(sp.x - 5.5, sp.y - 5.5, 11, 11);
        break;
      case 'midpoint':
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y - 6.5);
        ctx.lineTo(sp.x + 6.5, sp.y + 5);
        ctx.lineTo(sp.x - 6.5, sp.y + 5);
        ctx.closePath();
        ctx.stroke();
        break;
      case 'center':
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 6, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'quadrant':
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y - 6.5);
        ctx.lineTo(sp.x + 6.5, sp.y);
        ctx.lineTo(sp.x, sp.y + 6.5);
        ctx.lineTo(sp.x - 6.5, sp.y);
        ctx.closePath();
        ctx.stroke();
        break;
      case 'intersection':
        ctx.beginPath();
        ctx.moveTo(sp.x - 6, sp.y - 6);
        ctx.lineTo(sp.x + 6, sp.y + 6);
        ctx.moveTo(sp.x + 6, sp.y - 6);
        ctx.lineTo(sp.x - 6, sp.y + 6);
        ctx.stroke();
        break;
      default:
        ctx.beginPath();
        ctx.moveTo(sp.x - 4, sp.y);
        ctx.lineTo(sp.x + 4, sp.y);
        ctx.moveTo(sp.x, sp.y - 4);
        ctx.lineTo(sp.x, sp.y + 4);
        ctx.stroke();
        break;
    }
    ctx.restore();
  }

  // UCS Triad (bottom-left corner)
  const ux = 28;
  const uy = height - 28;
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 1.6;
  // X axis
  ctx.strokeStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(ux, uy);
  ctx.lineTo(ux + 28, uy);
  ctx.stroke();
  // Y axis
  ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(ux, uy);
  ctx.lineTo(ux, uy - 28);
  ctx.stroke();
  ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#ef4444';
  ctx.fillText('X', ux + 32, uy + 3);
  ctx.fillStyle = '#22c55e';
  ctx.fillText('Y', ux - 3, uy - 33);
  ctx.fillStyle = isLightCanvas ? '#475569' : '#94a3b8';
  ctx.fillRect(ux - 2.5, uy - 2.5, 5, 5);
  ctx.restore();

  // Dynamic drafting crosshair
  if (opts.showCrosshair && opts.cursorWorld) {
    const cp = worldToScreen(opts.cursorWorld, viewport, width, height);
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle = isLightCanvas ? 'rgba(15,23,42,0.35)' : 'rgba(226,232,240,0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cp.y + 0.5);
    ctx.lineTo(width, cp.y + 0.5);
    ctx.moveTo(cp.x + 0.5, 0);
    ctx.lineTo(cp.x + 0.5, height);
    ctx.stroke();
    ctx.strokeRect(cp.x - 4, cp.y - 4, 8, 8);
    ctx.restore();
  }

  // Dynamic Input HUD near cursor (AutoCAD F12 DYNMODE)
  if (opts.dynamicHud && opts.dynamicHud.length > 0 && opts.cursorWorld) {
    const cp = worldToScreen(opts.cursorWorld, viewport, width, height);
    ctx.save();
    ctx.setLineDash([]);
    ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
    const maxW = Math.max(...opts.dynamicHud.map((ln) => ctx.measureText(ln).width));
    const padX = 7;
    const lineH = 14;
    const bw = maxW + padX * 2;
    const bh = opts.dynamicHud.length * lineH + 6;
    let bx = cp.x + 16;
    let by = cp.y + 18;
    if (bx + bw > width - 8) bx = cp.x - bw - 14;
    if (by + bh > height - 8) by = cp.y - bh - 12;
    bx = Math.max(6, bx);
    by = Math.max(6, by);

    ctx.fillStyle = isLightCanvas ? 'rgba(255,255,255,0.94)' : 'rgba(11,16,24,0.92)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx, by, bw, bh);

    ctx.fillStyle = isLightCanvas ? '#0f172a' : '#e0f2fe';
    opts.dynamicHud.forEach((ln, idx) => {
      ctx.fillText(ln, bx + padX, by + 13 + idx * lineH);
    });
    ctx.restore();
  }

  // Optional Technical Rulers (top + left)
  if (opts.showRulers) {
    const step = pickGridStep(viewport.zoom) * 2;
    const minW = screenToWorld(0, height, viewport, width, height);
    const maxW = screenToWorld(width, 0, viewport, width, height);
    const rulerBg = isLightCanvas ? 'rgba(241,245,249,0.92)' : 'rgba(15,21,30,0.92)';
    const rulerFg = isLightCanvas ? '#475569' : '#94a3b8';
    const rulerBorder = isLightCanvas ? '#cbd5e1' : 'rgba(255,255,255,0.12)';
    const rSize = 18;

    ctx.save();
    ctx.setLineDash([]);
    ctx.font = '500 9px "JetBrains Mono", ui-monospace, monospace';
    // Top bar
    ctx.fillStyle = rulerBg;
    ctx.fillRect(0, 0, width, rSize);
    ctx.strokeStyle = rulerBorder;
    ctx.beginPath();
    ctx.moveTo(0, rSize + 0.5);
    ctx.lineTo(width, rSize + 0.5);
    ctx.stroke();
    ctx.fillStyle = rulerFg;
    ctx.textAlign = 'left';
    for (let x = Math.floor(minW.x / step) * step; x <= maxW.x; x += step) {
      const sx = worldToScreen({ x, y: 0 }, viewport, width, height).x;
      if (sx < rSize || sx > width - 20) continue;
      ctx.beginPath();
      ctx.moveTo(Math.round(sx) + 0.5, rSize - 6);
      ctx.lineTo(Math.round(sx) + 0.5, rSize);
      ctx.stroke();
      const lbl = opts.units === 'm' ? x.toFixed(1) : Math.round(x).toString();
      ctx.fillText(lbl, sx + 2, 11);
    }
    // Left bar
    ctx.fillStyle = rulerBg;
    ctx.fillRect(0, rSize, rSize, height - rSize);
    ctx.beginPath();
    ctx.moveTo(rSize + 0.5, rSize);
    ctx.lineTo(rSize + 0.5, height);
    ctx.stroke();
    for (let y = Math.floor(minW.y / step) * step; y <= maxW.y; y += step) {
      const sy = worldToScreen({ x: 0, y }, viewport, width, height).y;
      if (sy < rSize + 14 || sy > height - 10) continue;
      ctx.beginPath();
      ctx.moveTo(rSize - 6, Math.round(sy) + 0.5);
      ctx.lineTo(rSize, Math.round(sy) + 0.5);
      ctx.stroke();
      ctx.save();
      ctx.translate(10, sy - 2);
      ctx.rotate(-Math.PI / 2);
      const lbl = opts.units === 'm' ? y.toFixed(1) : Math.round(y).toString();
      ctx.fillStyle = rulerFg;
      ctx.fillText(lbl, 0, 0);
      ctx.restore();
    }
    // Corner box
    ctx.fillStyle = rulerBg;
    ctx.fillRect(0, 0, rSize, rSize);
    ctx.restore();
  }

  // Optional Navigation Minimap (top-right)
  if (opts.showMinimap && entities.length > 0 && width > 420 && height > 260) {
    const ext = computeExtents(entities);
    if (ext) {
      const mw = MINIMAP_RECT.w;
      const mh = MINIMAP_RECT.h;
      const mx = width - mw - MINIMAP_RECT.padRight;
      const my = (opts.showRulers ? 22 : MINIMAP_RECT.padTop);
      const ew = Math.max(ext.maxX - ext.minX, 1);
      const eh = Math.max(ext.maxY - ext.minY, 1);
      const pad = 0.86;
      const mz = Math.min((mw * pad) / ew, (mh * pad) / eh);
      const mvp: CadViewport = {
        centerX: (ext.minX + ext.maxX) / 2,
        centerY: (ext.minY + ext.maxY) / 2,
        zoom: mz,
      };
      const mp = (p: CadPoint2D) => ({
        x: mx + (p.x - mvp.centerX) * mz + mw / 2,
        y: my + mh / 2 - (p.y - mvp.centerY) * mz,
      });

      ctx.save();
      ctx.setLineDash([]);
      ctx.fillStyle = isLightCanvas ? 'rgba(255,255,255,0.9)' : 'rgba(11,15,21,0.88)';
      ctx.strokeStyle = isLightCanvas ? '#94a3b8' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeRect(mx, my, mw, mh);

      ctx.beginPath();
      ctx.rect(mx + 1, my + 1, mw - 2, mh - 2);
      ctx.clip();

      ctx.strokeStyle = isLightCanvas ? '#475569' : '#94a3b8';
      ctx.lineWidth = 0.8;
      for (const ent of entities.slice(0, 400)) {
        const l = layerMap.get(ent.layer);
        if (l && (!l.visible || l.frozen)) continue;
        if (ent.type === 'LINE') {
          const a = mp(ent.start);
          const b = mp(ent.end);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        } else if (ent.type === 'RECT') {
          const a = mp({ x: ent.x, y: ent.y });
          const b = mp({ x: ent.x + ent.width, y: ent.y + ent.height });
          ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        } else if (ent.type === 'CIRCLE' || ent.type === 'ARC') {
          const c = mp(ent.center);
          ctx.beginPath();
          ctx.arc(c.x, c.y, Math.max(0.8, ent.radius * mz), 0, Math.PI * 2);
          ctx.stroke();
        } else if (ent.type === 'POLYLINE' || ent.type === 'SPLINE' || ent.type === 'HATCH') {
          if (ent.points.length >= 2) {
            const f = mp(ent.points[0]);
            ctx.beginPath();
            ctx.moveTo(f.x, f.y);
            for (let i = 1; i < ent.points.length; i += 1) {
              const p = mp(ent.points[i]);
              ctx.lineTo(p.x, p.y);
            }
            if (ent.type === 'HATCH' || ent.closed) ctx.closePath();
            ctx.stroke();
          }
        }
      }

      // Current viewport box
      const vMin = screenToWorld(0, height, viewport, width, height);
      const vMax = screenToWorld(width, 0, viewport, width, height);
      const va = mp(vMin);
      const vb = mp(vMax);
      ctx.fillStyle = 'rgba(56,189,248,0.14)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.fillRect(Math.min(va.x, vb.x), Math.min(va.y, vb.y), Math.abs(vb.x - va.x), Math.abs(vb.y - va.y));
      ctx.strokeRect(Math.min(va.x, vb.x), Math.min(va.y, vb.y), Math.abs(vb.x - va.x), Math.abs(vb.y - va.y));
      ctx.restore();
    }
  }
}

export function fitViewportToBounds(
  bounds: CadBoundingBox | null,
  width: number,
  height: number,
  units: CadUnits
): CadViewport {
  if (!bounds) {
    const defaultZoom = units === 'm' ? 40 : 2.5;
    return { centerX: 0, centerY: 0, zoom: defaultZoom };
  }
  const bw = Math.max(bounds.maxX - bounds.minX, 1e-3);
  const bh = Math.max(bounds.maxY - bounds.minY, 1e-3);
  const padFactor = 0.84;
  const zoom = Math.min((width * padFactor) / bw, (height * padFactor) / bh);
  return {
    centerX: (bounds.minX + bounds.maxX) / 2,
    centerY: (bounds.minY + bounds.maxY) / 2,
    zoom: Number.isFinite(zoom) && zoom > 0 ? zoom : 1,
  };
}
