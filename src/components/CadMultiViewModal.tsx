import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Camera,
  Download,
  Grid3X3,
  LayoutGrid,
  Pause,
  Play,
  RotateCcw,
  Square,
  SunMoon,
  X,
} from 'lucide-react';
import {
  type CadDocument,
  type CadEntity,
  type CadLayer,
  type CadPoint2D,
  resolveEntityColor,
} from '../lib/cad/types';
import { computeExtents, getDimensionEndpoints } from '../lib/cad/geometry';

export type MultiViewLayout = 'single' | 'quad' | 'iso4';
export type MultiViewTheme = 'dark' | 'light' | 'blueprint';

interface CameraPreset {
  id: string;
  label: string;
  yawDeg: number;
  pitchDeg: number;
}

const ANGLE_PRESETS: ReadonlyArray<CameraPreset> = [
  { id: 'top', label: 'Topo', yawDeg: 0, pitchDeg: 89.9 },
  { id: 'bottom', label: 'Base', yawDeg: 0, pitchDeg: -89.9 },
  { id: 'front', label: 'Frente', yawDeg: 0, pitchDeg: 0 },
  { id: 'back', label: 'Trás', yawDeg: 180, pitchDeg: 0 },
  { id: 'right', label: 'Dir', yawDeg: 90, pitchDeg: 0 },
  { id: 'left', label: 'Esq', yawDeg: -90, pitchDeg: 0 },
  { id: 'iso_ne', label: 'ISO NE', yawDeg: 45, pitchDeg: 35.26 },
  { id: 'iso_nw', label: 'ISO NO', yawDeg: -45, pitchDeg: 35.26 },
  { id: 'iso_se', label: 'ISO SE', yawDeg: 135, pitchDeg: 35.26 },
  { id: 'iso_sw', label: 'ISO SO', yawDeg: -135, pitchDeg: 35.26 },
];

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Segment3D {
  points: CadPoint2D[];
  closed: boolean;
  color: string;
  lineWidth: number;
  dashed: boolean;
  extrudeHeight: number;
  isText?: boolean;
  text?: string;
  textHeight?: number;
  textPos?: CadPoint2D;
  isFill?: boolean;
  isPoint?: boolean;
}

function getLayerExtrudeFactor(layerName: string, entType: CadEntity['type']): number {
  const n = layerName.toUpperCase();
  if (entType === 'TEXT' || entType === 'DIMENSION' || entType === 'POINT') return 0;
  if (entType === 'HATCH') return 0;
  if (/COTA|DIM|TEXT|ANNO|GRID|EIXO|AXIS|CENTER|HATCH|HACH|PROJ|DEFPOINT/.test(n)) return 0;
  if (/JANELA|WINDOW|VIDRO|GLASS/.test(n)) return 0.55;
  if (/PORTA|DOOR|MOBIL|FURN|EQUIP/.test(n)) return 0.72;
  if (/PAREDE|WALL|ALVEN|ESTRUT|STRUCT|PILAR|COL|VIGA|BEAM|MURO/.test(n)) return 1.0;
  return 0.38;
}

function sampleCircle(cx: number, cy: number, r: number, start = 0, end = Math.PI * 2, segs = 36): CadPoint2D[] {
  let span = end - start;
  if (span <= 0) span += Math.PI * 2;
  const count = Math.max(8, Math.round((segs * Math.abs(span)) / (Math.PI * 2)));
  const pts: CadPoint2D[] = [];
  for (let i = 0; i <= count; i += 1) {
    const a = start + (span * i) / count;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

function sampleEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  start = 0,
  end = Math.PI * 2,
  segs = 36
): CadPoint2D[] {
  let span = end - start;
  if (span <= 0) span += Math.PI * 2;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const pts: CadPoint2D[] = [];
  for (let i = 0; i <= segs; i += 1) {
    const t = start + (span * i) / segs;
    const lx = Math.cos(t) * rx;
    const ly = Math.sin(t) * ry;
    pts.push({
      x: cx + lx * cosR - ly * sinR,
      y: cy + lx * sinR + ly * cosR,
    });
  }
  return pts;
}

function buildGeometryCache(
  doc: CadDocument,
  layerMap: Map<string, CadLayer>,
  isLight: boolean,
  monochrome: boolean,
  showText: boolean,
  extrudeEnabled: boolean,
  extrudeHeight: number
): Segment3D[] {
  const out: Segment3D[] = [];
  for (const ent of doc.entities) {
    const layer = layerMap.get(ent.layer);
    if (layer && (!layer.visible || layer.frozen)) continue;
    const rawColor = resolveEntityColor(ent, layerMap, isLight);
    const color = monochrome ? (isLight ? '#0f172a' : '#e2e8f0') : rawColor;
    const lw = Math.max(0.8, Math.min(2.6, (ent.lineWeight ?? layer?.lineWeight ?? 0.25) * 3.2));
    const lt = ent.lineType ?? layer?.lineType ?? 'CONTINUOUS';
    const dashed = lt === 'DASHED' || lt === 'CENTER' || lt === 'DOT';
    const ext = extrudeEnabled ? extrudeHeight * getLayerExtrudeFactor(ent.layer, ent.type) : 0;

    switch (ent.type) {
      case 'LINE':
        out.push({ points: [ent.start, ent.end], closed: false, color, lineWidth: lw, dashed, extrudeHeight: ext });
        break;
      case 'POLYLINE':
      case 'SPLINE':
        if (ent.points.length >= 2) {
          out.push({
            points: ent.points,
            closed: Boolean(ent.closed),
            color,
            lineWidth: lw,
            dashed,
            extrudeHeight: ext,
          });
        }
        break;
      case 'RECT': {
        const pts: CadPoint2D[] = [
          { x: ent.x, y: ent.y },
          { x: ent.x + ent.width, y: ent.y },
          { x: ent.x + ent.width, y: ent.y + ent.height },
          { x: ent.x, y: ent.y + ent.height },
        ];
        out.push({ points: pts, closed: true, color, lineWidth: lw, dashed, extrudeHeight: ext });
        break;
      }
      case 'CIRCLE':
        out.push({
          points: sampleCircle(ent.center.x, ent.center.y, ent.radius),
          closed: true,
          color,
          lineWidth: lw,
          dashed,
          extrudeHeight: ext,
        });
        break;
      case 'ARC':
        out.push({
          points: sampleCircle(ent.center.x, ent.center.y, ent.radius, ent.startAngle, ent.endAngle, 28),
          closed: false,
          color,
          lineWidth: lw,
          dashed,
          extrudeHeight: ext,
        });
        break;
      case 'ELLIPSE':
        out.push({
          points: sampleEllipse(
            ent.center.x,
            ent.center.y,
            ent.radiusX,
            ent.radiusY,
            ent.rotation,
            ent.startAngle,
            ent.endAngle
          ),
          closed: Math.abs(ent.endAngle - ent.startAngle) >= Math.PI * 1.98,
          color,
          lineWidth: lw,
          dashed,
          extrudeHeight: ext,
        });
        break;
      case 'HATCH':
        if (ent.points.length >= 3) {
          out.push({
            points: ent.points,
            closed: true,
            color,
            lineWidth: 0.7,
            dashed: false,
            extrudeHeight: 0,
            isFill: true,
          });
        }
        break;
      case 'POINT':
        out.push({
          points: [ent.position],
          closed: false,
          color,
          lineWidth: 1.5,
          dashed: false,
          extrudeHeight: 0,
          isPoint: true,
        });
        break;
      case 'DIMENSION': {
        if (!showText) break;
        const { d1, d2 } = getDimensionEndpoints(ent);
        out.push({ points: [ent.p1, d1], closed: false, color, lineWidth: 0.75, dashed: false, extrudeHeight: 0 });
        out.push({ points: [ent.p2, d2], closed: false, color, lineWidth: 0.75, dashed: false, extrudeHeight: 0 });
        out.push({ points: [d1, d2], closed: false, color, lineWidth: 0.9, dashed: false, extrudeHeight: 0 });
        const dist = Math.hypot(ent.p2.x - ent.p1.x, ent.p2.y - ent.p1.y);
        out.push({
          points: [],
          closed: false,
          color,
          lineWidth: 1,
          dashed: false,
          extrudeHeight: 0,
          isText: true,
          text: ent.overrideText || dist.toFixed(2),
          textHeight: ent.textHeight ?? 0.35,
          textPos: { x: (d1.x + d2.x) / 2, y: (d1.y + d2.y) / 2 },
        });
        break;
      }
      case 'TEXT':
        if (!showText) break;
        out.push({
          points: [],
          closed: false,
          color,
          lineWidth: 1,
          dashed: false,
          extrudeHeight: 0,
          isText: true,
          text: ent.text,
          textHeight: ent.height,
          textPos: ent.position,
        });
        break;
    }
  }
  return out;
}

function renderProjectedView(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  title: string,
  segments: Segment3D[],
  center: Vec3,
  span: number,
  yawDeg: number,
  pitchDeg: number,
  zoom: number,
  panX: number,
  panY: number,
  perspective: boolean,
  theme: MultiViewTheme,
  showGrid: boolean,
  showAxes: boolean,
  isActiveBorder: boolean
): void {
  const { x, y, w, h } = rect;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Background
  ctx.fillStyle =
    theme === 'light' ? '#f8fafc' : theme === 'blueprint' ? '#0a2540' : '#0b1017';
  ctx.fillRect(x, y, w, h);

  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  const baseScale = (Math.min(w, h) * 0.72 * zoom) / Math.max(1e-4, span);
  const camDist = span * 2.8;
  const ox = x + w / 2 + panX;
  const oy = y + h / 2 + panY;

  const project = (wx: number, wy: number, wz: number): { sx: number; sy: number; depth: number } => {
    const dx = wx - center.x;
    const dy = wy - center.y;
    const dz = wz - center.z;
    // Rotate around Z (yaw) then X (pitch) so Z is UP!
    const rx = dx * cy - dy * sy;
    const ry = dx * sy + dy * cy;
    const screenY3 = dz * cp - ry * sp;
    const depth = ry * cp + dz * sp;
    const pFactor = perspective ? camDist / Math.max(span * 0.25, camDist - depth) : 1;
    return {
      sx: ox + rx * baseScale * pFactor,
      sy: oy - screenY3 * baseScale * pFactor,
      depth,
    };
  };

  // Ground reference grid (Z = 0)
  if (showGrid) {
    const half = span * 0.75;
    const steps = 10;
    const step = (half * 2) / steps;
    ctx.strokeStyle =
      theme === 'light'
        ? 'rgba(15,23,42,0.08)'
        : theme === 'blueprint'
        ? 'rgba(148,197,255,0.12)'
        : 'rgba(148,163,184,0.09)';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const off = -half + i * step;
      const a = project(center.x + off, center.y - half, 0);
      const b = project(center.x + off, center.y + half, 0);
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      const c = project(center.x - half, center.y + off, 0);
      const d = project(center.x + half, center.y + off, 0);
      ctx.moveTo(c.sx, c.sy);
      ctx.lineTo(d.sx, d.sy);
    }
    ctx.stroke();
  }

  // World XYZ axes gizmo
  if (showAxes) {
    const axLen = span * 0.22;
    const o = project(center.x, center.y, 0);
    const axes: Array<{ p: Vec3; col: string; lbl: string }> = [
      { p: { x: center.x + axLen, y: center.y, z: 0 }, col: '#ef4444', lbl: 'X' },
      { p: { x: center.x, y: center.y + axLen, z: 0 }, col: '#22c55e', lbl: 'Y' },
      { p: { x: center.x, y: center.y, z: axLen }, col: '#38bdf8', lbl: 'Z' },
    ];
    ctx.font = 'bold 10px monospace';
    for (const ax of axes) {
      const e = project(ax.p.x, ax.p.y, ax.p.z);
      ctx.strokeStyle = ax.col;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(o.sx, o.sy);
      ctx.lineTo(e.sx, e.sy);
      ctx.stroke();
      ctx.fillStyle = ax.col;
      ctx.fillText(ax.lbl, e.sx + 4, e.sy - 2);
    }
  }

  // Helper to stroke projected polyline
  const strokePath = (pts: CadPoint2D[], z: number, closed: boolean) => {
    if (pts.length === 0) return;
    ctx.beginPath();
    const p0 = project(pts[0].x, pts[0].y, z);
    ctx.moveTo(p0.sx, p0.sy);
    for (let i = 1; i < pts.length; i += 1) {
      const pi = project(pts[i].x, pts[i].y, z);
      ctx.lineTo(pi.sx, pi.sy);
    }
    if (closed && pts.length > 2) ctx.closePath();
  };

  // Pass 1: Fills (hatch)
  for (const seg of segments) {
    if (!seg.isFill || seg.points.length < 3) continue;
    strokePath(seg.points, 0, true);
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = seg.color;
    ctx.fill();
    ctx.restore();
  }

  // Pass 2: Translucent extruded vertical walls
  const isFlatTop = Math.abs(pitchDeg) > 85;
  if (!isFlatTop) {
    for (const seg of segments) {
      if (seg.extrudeHeight <= 0 || seg.points.length < 2) continue;
      ctx.save();
      ctx.fillStyle = seg.color;
      ctx.globalAlpha = theme === 'light' ? 0.12 : 0.16;
      const n = seg.closed ? seg.points.length : seg.points.length - 1;
      // Limit ribs on dense circles so rendering stays crisp & fast
      const stride = seg.points.length > 20 ? 3 : 1;
      for (let i = 0; i < n; i += stride) {
        const a = seg.points[i];
        const b = seg.points[(i + stride) % seg.points.length];
        if (!seg.closed && i + stride >= seg.points.length) continue;
        const p0 = project(a.x, a.y, 0);
        const p1 = project(b.x, b.y, 0);
        const p2 = project(b.x, b.y, seg.extrudeHeight);
        const p3 = project(a.x, a.y, seg.extrudeHeight);
        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.lineTo(p3.sx, p3.sy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Pass 3: Base wireframe + vertical ribs + top cap edges
  for (const seg of segments) {
    if (seg.isFill || seg.isText) continue;
    if (seg.isPoint && seg.points[0]) {
      const p = project(seg.points[0].x, seg.points[0].y, 0);
      ctx.fillStyle = seg.color;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    if (seg.points.length < 2) continue;

    ctx.strokeStyle = seg.color;
    ctx.lineWidth = seg.lineWidth;
    ctx.setLineDash(seg.dashed ? [5, 4] : []);

    // Base Z = 0
    ctx.save();
    if (seg.extrudeHeight > 0 && !isFlatTop) ctx.globalAlpha = 0.55;
    strokePath(seg.points, 0, seg.closed);
    ctx.stroke();
    ctx.restore();

    if (seg.extrudeHeight > 0 && !isFlatTop) {
      // Top Z = extrudeHeight
      strokePath(seg.points, seg.extrudeHeight, seg.closed);
      ctx.stroke();

      // Corner vertical edges
      ctx.save();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = Math.max(0.7, seg.lineWidth * 0.8);
      const ribStep = seg.points.length > 16 ? Math.max(1, Math.floor(seg.points.length / 8)) : 1;
      ctx.beginPath();
      for (let i = 0; i < seg.points.length; i += ribStep) {
        const pt = seg.points[i];
        const b = project(pt.x, pt.y, 0);
        const t = project(pt.x, pt.y, seg.extrudeHeight);
        ctx.moveTo(b.sx, b.sy);
        ctx.lineTo(t.sx, t.sy);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // Pass 4: Annotations / Dimensions
  ctx.setLineDash([]);
  for (const seg of segments) {
    if (!seg.isText || !seg.text || !seg.textPos) continue;
    const p = project(seg.textPos.x, seg.textPos.y, 0);
    const px = Math.max(8, Math.min(13, (seg.textHeight ?? 0.35) * baseScale * 0.9));
    if (px < 7.5) continue;
    ctx.fillStyle = seg.color;
    ctx.font = `${px.toFixed(0)}px monospace`;
    ctx.fillText(seg.text.slice(0, 28), p.sx + 2, p.sy - 2);
  }

  // Border + View Title Pill
  ctx.strokeStyle = isActiveBorder
    ? '#38bdf8'
    : theme === 'light'
    ? '#cbd5e1'
    : 'rgba(255,255,255,0.14)';
  ctx.lineWidth = isActiveBorder ? 1.8 : 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  const badgeText = `${title}  (${Math.round(yawDeg)}° / ${Math.round(pitchDeg)}°)`;
  ctx.font = 'bold 10px monospace';
  const tw = ctx.measureText(badgeText).width;
  ctx.fillStyle =
    theme === 'light' ? 'rgba(255,255,255,0.88)' : 'rgba(11,16,23,0.82)';
  ctx.fillRect(x + 8, y + 8, tw + 14, 20);
  ctx.strokeStyle = theme === 'light' ? '#cbd5e1' : 'rgba(56,189,248,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 8, y + 8, tw + 14, 20);
  ctx.fillStyle = theme === 'light' ? '#0f172a' : '#7dd3fc';
  ctx.fillText(badgeText, x + 15, y + 21);

  ctx.restore();
}

export interface CadMultiViewModalProps {
  doc: CadDocument;
  onClose: () => void;
}

export function CadMultiViewModal({ doc, onClose }: CadMultiViewModalProps) {
  const [layout, setLayout] = useState<MultiViewLayout>('quad');
  const [theme, setTheme] = useState<MultiViewTheme>('dark');
  const [yawDeg, setYawDeg] = useState(45);
  const [pitchDeg, setPitchDeg] = useState(35.26);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [perspective, setPerspective] = useState(true);
  const [extrudeEnabled, setExtrudeEnabled] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showAxes, setShowAxes] = useState(true);
  const [showText, setShowText] = useState(true);
  const [monochrome, setMonochrome] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);

  const layerMap = useMemo(() => new Map(doc.layers.map((l) => [l.name, l])), [doc.layers]);
  const extents = useMemo(() => {
    const ext = computeExtents(doc.entities);
    if (!ext) return { minX: -10, minY: -10, maxX: 10, maxY: 10 };
    return ext;
  }, [doc.entities]);

  const center = useMemo<Vec3>(() => {
    return {
      x: (extents.minX + extents.maxX) / 2,
      y: (extents.minY + extents.maxY) / 2,
      z: 0,
    };
  }, [extents]);

  const span = useMemo(() => {
    const w = Math.max(1, extents.maxX - extents.minX);
    const h = Math.max(1, extents.maxY - extents.minY);
    return Math.max(w, h);
  }, [extents]);

  const defaultExtrude = useMemo(() => Math.round(span * 0.14 * 100) / 100, [span]);
  const [extrudeHeight, setExtrudeHeight] = useState<number>(() => defaultExtrude);

  useEffect(() => {
    setExtrudeHeight(defaultExtrude);
  }, [defaultExtrude]);

  const segments = useMemo(
    () =>
      buildGeometryCache(
        doc,
        layerMap,
        theme === 'light',
        monochrome,
        showText,
        extrudeEnabled,
        extrudeHeight
      ),
    [doc, layerMap, theme, monochrome, showText, extrudeEnabled, extrudeHeight]
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    mode: 'orbit' | 'pan';
    startX: number;
    startY: number;
    startYaw: number;
    startPitch: number;
    startPanX: number;
    startPanY: number;
  }>({
    active: false,
    mode: 'orbit',
    startX: 0,
    startY: 0,
    startYaw: 45,
    startPitch: 35,
    startPanX: 0,
    startPanY: 0,
  });

  // Turntable auto-rotation
  useEffect(() => {
    if (!autoRotate) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      setYawDeg((y) => ((y + dt * 28 + 180) % 360) - 180);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoRotate]);

  const drawScene = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, wrap.clientWidth);
    const h = Math.max(240, wrap.clientHeight);
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const drawCenter: Vec3 = {
      x: center.x,
      y: center.y,
      z: extrudeEnabled ? extrudeHeight * 0.35 : 0,
    };

    if (layout === 'single') {
      renderProjectedView(
        ctx,
        { x: 0, y: 0, w, h },
        'ÓRBITA 3D',
        segments,
        drawCenter,
        span,
        yawDeg,
        pitchDeg,
        zoom,
        pan.x,
        pan.y,
        perspective,
        theme,
        showGrid,
        showAxes,
        false
      );
    } else if (layout === 'quad') {
      const hw = Math.floor(w / 2);
      const hh = Math.floor(h / 2);
      renderProjectedView(
        ctx,
        { x: 0, y: 0, w: hw, h: hh },
        'TOPO (XY)',
        segments,
        drawCenter,
        span,
        0,
        89.9,
        zoom * 0.92,
        0,
        0,
        false,
        theme,
        showGrid,
        showAxes,
        false
      );
      renderProjectedView(
        ctx,
        { x: hw, y: 0, w: w - hw, h: hh },
        'FRONTAL (XZ)',
        segments,
        drawCenter,
        span,
        0,
        0,
        zoom * 0.92,
        0,
        0,
        false,
        theme,
        showGrid,
        showAxes,
        false
      );
      renderProjectedView(
        ctx,
        { x: 0, y: hh, w: hw, h: h - hh },
        'LATERAL DIR. (YZ)',
        segments,
        drawCenter,
        span,
        90,
        0,
        zoom * 0.92,
        0,
        0,
        false,
        theme,
        showGrid,
        showAxes,
        false
      );
      renderProjectedView(
        ctx,
        { x: hw, y: hh, w: w - hw, h: h - hh },
        'ÓRBITA 3D / ISO',
        segments,
        drawCenter,
        span,
        yawDeg,
        pitchDeg,
        zoom * 0.96,
        pan.x * 0.5,
        pan.y * 0.5,
        perspective,
        theme,
        showGrid,
        showAxes,
        true
      );
    } else {
      const hw = Math.floor(w / 2);
      const hh = Math.floor(h / 2);
      const isoSet: Array<{ title: string; yaw: number; r: { x: number; y: number; w: number; h: number } }> = [
        { title: 'ISO NORDESTE (NE)', yaw: 45, r: { x: 0, y: 0, w: hw, h: hh } },
        { title: 'ISO NOROESTE (NO)', yaw: -45, r: { x: hw, y: 0, w: w - hw, h: hh } },
        { title: 'ISO SUDESTE (SE)', yaw: 135, r: { x: 0, y: hh, w: hw, h: h - hh } },
        { title: 'ISO SUDOESTE (SO)', yaw: -135, r: { x: hw, y: hh, w: w - hw, h: h - hh } },
      ];
      for (const item of isoSet) {
        renderProjectedView(
          ctx,
          item.r,
          item.title,
          segments,
          drawCenter,
          span,
          item.yaw,
          Math.max(12, Math.min(68, pitchDeg)),
          zoom * 0.92,
          0,
          0,
          perspective,
          theme,
          showGrid,
          showAxes,
          false
        );
      }
    }
  }, [
    layout,
    theme,
    yawDeg,
    pitchDeg,
    zoom,
    pan,
    perspective,
    extrudeEnabled,
    extrudeHeight,
    showGrid,
    showAxes,
    segments,
    center,
    span,
  ]);

  useEffect(() => {
    drawScene();
  }, [drawScene]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => drawScene());
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [drawScene]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setAutoRotate(false);
    dragRef.current = {
      active: true,
      mode: e.button === 2 || e.shiftKey || e.button === 1 ? 'pan' : 'orbit',
      startX: e.clientX,
      startY: e.clientY,
      startYaw: yawDeg,
      startPitch: pitchDeg,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (dragRef.current.mode === 'orbit') {
      const nextYaw = ((dragRef.current.startYaw - dx * 0.55 + 180) % 360) - 180;
      const nextPitch = Math.max(-89.9, Math.min(89.9, dragRef.current.startPitch + dy * 0.45));
      setYawDeg(nextYaw);
      setPitchDeg(nextPitch);
    } else {
      setPan({ x: dragRef.current.startPanX + dx, y: dragRef.current.startPanY + dy });
    }
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.2, Math.min(8, z * factor)));
  };

  const handleReset = () => {
    setYawDeg(45);
    setPitchDeg(35.26);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setAutoRotate(false);
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    const suffix = layout === 'quad' ? '4Vistas' : layout === 'iso4' ? '4ISO' : `3D_${Math.round(yawDeg)}_${Math.round(pitchDeg)}`;
    a.download = `${doc.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}_${suffix}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const cycleTheme = () => {
    setTheme((t) => (t === 'dark' ? 'blueprint' : t === 'blueprint' ? 'light' : 'dark'));
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm select-none">
      <div className="flex flex-col w-full h-full max-w-[1440px] max-h-[92vh] rounded-lg border border-sky-400/30 bg-[#0f1620] text-slate-100 shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 bg-[#121a26] shrink-0 overflow-x-auto">
          <div className="flex items-center gap-2 shrink-0">
            <div className="h-6 w-6 rounded bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-400">
              <Box className="h-3.5 w-3.5" />
            </div>
            <div className="leading-tight">
              <div className="text-xs font-semibold text-white">Visualizador Multi-Ângulo 3D</div>
              <div className="text-[9.5px] font-mono text-slate-400 truncate max-w-[180px]">{doc.name}</div>
            </div>
          </div>

          {/* Layouts */}
          <div className="flex items-center gap-1 rounded border border-white/10 bg-black/25 p-0.5 shrink-0 text-[10.5px]">
            <button
              type="button"
              onClick={() => setLayout('single')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded ${layout === 'single' ? 'bg-sky-500 text-slate-950 font-semibold' : 'hover:bg-white/10'}`}
              title="Vista única 3D em órbita livre"
            >
              <Square className="h-3 w-3" /> 1 Vista
            </button>
            <button
              type="button"
              onClick={() => setLayout('quad')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded ${layout === 'quad' ? 'bg-sky-500 text-slate-950 font-semibold' : 'hover:bg-white/10'}`}
              title="4 Vistas simultâneas: Topo, Frontal, Lateral e Órbita 3D"
            >
              <LayoutGrid className="h-3 w-3" /> 4 Vistas
            </button>
            <button
              type="button"
              onClick={() => setLayout('iso4')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded ${layout === 'iso4' ? 'bg-sky-500 text-slate-950 font-semibold' : 'hover:bg-white/10'}`}
              title="Comparar os 4 ângulos isométricos simultaneamente"
            >
              <Camera className="h-3 w-3" /> 4 ISO
            </button>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1 shrink-0 text-[10.5px]">
            <button
              type="button"
              onClick={() => setPerspective((v) => !v)}
              className={`px-2 py-1 rounded border font-mono ${perspective ? 'border-amber-400/50 text-amber-300 bg-amber-500/15' : 'border-white/10 hover:bg-white/10'}`}
              title="Alternar projeção Perspectiva / Ortográfica"
            >
              {perspective ? 'Persp.' : 'Orto.'}
            </button>
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border ${autoRotate ? 'border-emerald-400/50 text-emerald-300 bg-emerald-500/15' : 'border-white/10 hover:bg-white/10'}`}
              title="Girar automaticamente 360°"
            >
              {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              360°
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              className={`p-1.5 rounded border ${showGrid ? 'border-sky-400/50 text-sky-400 bg-sky-500/10' : 'border-transparent hover:bg-white/10 opacity-60'}`}
              title="Grade de referência XY"
            >
              <Grid3X3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={cycleTheme}
              className="p-1.5 rounded border border-white/10 hover:bg-white/10"
              title={`Tema: ${theme === 'dark' ? 'Escuro' : theme === 'blueprint' ? 'Blueprint' : 'Papel'}`}
            >
              <SunMoon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="p-1.5 rounded border border-white/10 hover:bg-white/10"
              title="Resetar câmera"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleExportPng}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400"
              title="Salvar imagem PNG da visualização atual"
            >
              <Download className="h-3.5 w-3.5" />
              PNG
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded hover:bg-white/10 text-slate-300"
              title="Fechar (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Angle Presets + Extrusion Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10 bg-[#0d141e] shrink-0 text-[10px]">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-slate-400 font-mono mr-1">Ângulos:</span>
            {ANGLE_PRESETS.map((p) => {
              const active = Math.abs(yawDeg - p.yawDeg) < 2 && Math.abs(pitchDeg - p.pitchDeg) < 2;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setAutoRotate(false);
                    setYawDeg(p.yawDeg);
                    setPitchDeg(p.pitchDeg);
                  }}
                  className={`px-1.5 py-0.5 rounded font-mono border transition-colors ${
                    active
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'border-white/10 hover:bg-white/10 text-slate-300'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={extrudeEnabled}
                onChange={(e) => setExtrudeEnabled(e.target.checked)}
                className="accent-sky-500"
              />
              <span className="text-slate-300">Extrusão Z</span>
            </label>
            {extrudeEnabled && (
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="range"
                  min={Math.max(0.2, defaultExtrude * 0.15)}
                  max={Math.max(2, defaultExtrude * 3.5)}
                  step={Math.max(0.05, defaultExtrude * 0.05)}
                  value={extrudeHeight}
                  onChange={(e) => setExtrudeHeight(Number(e.target.value))}
                  className="w-24 accent-sky-500"
                />
                <span className="text-sky-300 tabular-nums w-12">
                  {extrudeHeight.toFixed(1)} {doc.units}
                </span>
              </label>
            )}
            <label className="inline-flex items-center gap-1 cursor-pointer text-slate-300">
              <input type="checkbox" checked={showAxes} onChange={(e) => setShowAxes(e.target.checked)} className="accent-amber-500" />
              Eixos
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer text-slate-300">
              <input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} className="accent-amber-500" />
              Cotas/Txt
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer text-slate-300">
              <input type="checkbox" checked={monochrome} onChange={(e) => setMonochrome(e.target.checked)} className="accent-slate-400" />
              CTB
            </label>
          </div>
        </div>

        {/* Interactive Canvas Area */}
        <div ref={wrapRef} className="relative flex-1 min-h-0 overflow-hidden cursor-grab active:cursor-grabbing">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={handleReset}
            onWheel={handleWheel}
            onContextMenu={(e) => e.preventDefault()}
            className="block w-full h-full touch-none"
          />
          <div className="pointer-events-none absolute bottom-2 right-2 px-2.5 py-1 rounded bg-[#0b1017]/80 border border-white/10 font-mono text-[9.5px] text-slate-300">
            Arraste p/ orbitar 360° · Shift+arraste p/ mover · Roda p/ zoom · Duplo clique reseta
          </div>
        </div>
      </div>
    </div>
  );
}
