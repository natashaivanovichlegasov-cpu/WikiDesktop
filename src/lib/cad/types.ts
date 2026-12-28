export interface CadPoint2D {
  x: number;
  y: number;
}

export type CadUnits = 'mm' | 'cm' | 'm' | 'in' | 'ft';

export type CadLineType = 'CONTINUOUS' | 'DASHED' | 'CENTER' | 'DOT';

export type CadTool =
  | 'select'
  | 'pan'
  | 'line'
  | 'polyline'
  | 'rect'
  | 'polygon'
  | 'circle'
  | 'arc'
  | 'ellipse'
  | 'spline'
  | 'hatch'
  | 'revcloud'
  | 'leader'
  | 'xline'
  | 'table'
  | 'stair'
  | 'mline'
  | 'text'
  | 'dimension'
  | 'radius_dim'
  | 'angle_dim'
  | 'point'
  | 'measure'
  | 'area'
  | 'move'
  | 'copy'
  | 'rotate'
  | 'scale'
  | 'mirror'
  | 'align'
  | 'offset'
  | 'fillet'
  | 'chamfer'
  | 'trim'
  | 'extend'
  | 'break'
  | 'divide'
  | 'matchprop'
  | 'block'
  | 'array'
  | 'erase';

export type SnapKind =
  | 'endpoint'
  | 'midpoint'
  | 'center'
  | 'quadrant'
  | 'intersection'
  | 'grid'
  | 'nearest';

export type CadHatchPattern = 'SOLID' | 'ANSI31' | 'CROSS' | 'GRID' | 'DOTS';

export interface SnapCandidate {
  point: CadPoint2D;
  kind: SnapKind;
  entityId?: string;
}

export interface CadLayer {
  id: string;
  name: string;
  color: string;
  aci: number;
  visible: boolean;
  locked: boolean;
  frozen: boolean;
  lineWeight: number;
  lineType: CadLineType;
}

export interface CadBlockDef {
  name: string;
  basePoint: CadPoint2D;
  entityCount: number;
  description?: string;
  xrefPath?: string;
}

export interface CadEntityBase {
  id: string;
  layer: string;
  color?: string; // undefined = BYLAYER
  aci?: number; // undefined or 256 = BYLAYER
  lineWeight?: number; // undefined = BYLAYER (mm * 100 or px scale)
  lineType?: CadLineType;
  handle?: string;
  blockName?: string;
}

export interface CadLineEntity extends CadEntityBase {
  type: 'LINE';
  start: CadPoint2D;
  end: CadPoint2D;
}

export interface CadPolylineEntity extends CadEntityBase {
  type: 'POLYLINE';
  points: CadPoint2D[];
  closed: boolean;
}

export interface CadRectEntity extends CadEntityBase {
  type: 'RECT';
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CadCircleEntity extends CadEntityBase {
  type: 'CIRCLE';
  center: CadPoint2D;
  radius: number;
}

export interface CadArcEntity extends CadEntityBase {
  type: 'ARC';
  center: CadPoint2D;
  radius: number;
  /** Start angle in radians (CCW from +X axis) */
  startAngle: number;
  /** End angle in radians (CCW from +X axis) */
  endAngle: number;
}

export interface CadEllipseEntity extends CadEntityBase {
  type: 'ELLIPSE';
  center: CadPoint2D;
  radiusX: number;
  radiusY: number;
  /** Rotation in radians */
  rotation: number;
  startAngle: number;
  endAngle: number;
}

export interface CadPointEntity extends CadEntityBase {
  type: 'POINT';
  position: CadPoint2D;
}

export interface CadTextEntity extends CadEntityBase {
  type: 'TEXT';
  position: CadPoint2D;
  text: string;
  height: number;
  /** Rotation in radians */
  rotation: number;
  align?: 'left' | 'center' | 'right';
}

export interface CadDimensionEntity extends CadEntityBase {
  type: 'DIMENSION';
  p1: CadPoint2D;
  p2: CadPoint2D;
  /** Offset distance perpendicular to p1->p2 (positive = left side) */
  offset: number;
  overrideText?: string;
  textHeight?: number;
}

export interface CadSplineEntity extends CadEntityBase {
  type: 'SPLINE';
  points: CadPoint2D[];
  closed?: boolean;
}

export interface CadHatchEntity extends CadEntityBase {
  type: 'HATCH';
  points: CadPoint2D[];
  pattern: CadHatchPattern;
  scale: number;
  opacity?: number;
}

export type CadEntity =
  | CadLineEntity
  | CadPolylineEntity
  | CadRectEntity
  | CadCircleEntity
  | CadArcEntity
  | CadEllipseEntity
  | CadPointEntity
  | CadTextEntity
  | CadDimensionEntity
  | CadSplineEntity
  | CadHatchEntity;

export interface CadDocument {
  id: string;
  name: string;
  format: 'DWG' | 'DXF' | 'SAMPLE' | 'NEW' | 'JSON';
  version: string;
  units: CadUnits;
  sourceEngine: 'libredwg' | 'dxf-js' | 'builtin';
  createdAt: string;
  updatedAt: string;
  layers: CadLayer[];
  entities: CadEntity[];
  blocks: CadBlockDef[];
  warnings: string[];
  headerVars: Record<string, string | number>;
}

export interface CadViewport {
  /** World X at screen center */
  centerX: number;
  /** World Y at screen center */
  centerY: number;
  /** Pixels per world unit */
  zoom: number;
}

export interface CadBoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface CadGrip {
  key: string;
  point: CadPoint2D;
  kind: 'endpoint' | 'center' | 'radius' | 'corner' | 'vertex' | 'offset';
}

export const ACI_PALETTE: ReadonlyArray<{ index: number; hex: string; name: string }> = [
  { index: 1, hex: '#ef4444', name: 'Vermelho' },
  { index: 2, hex: '#facc15', name: 'Amarelo' },
  { index: 3, hex: '#22c55e', name: 'Verde' },
  { index: 4, hex: '#06b6d4', name: 'Ciano' },
  { index: 5, hex: '#3b82f6', name: 'Azul' },
  { index: 6, hex: '#d946ef', name: 'Magenta' },
  { index: 7, hex: '#e2e8f0', name: 'Branco/Preto' },
  { index: 8, hex: '#64748b', name: 'Cinza Escuro' },
  { index: 9, hex: '#94a3b8', name: 'Cinza Claro' },
  { index: 30, hex: '#f97316', name: 'Laranja' },
  { index: 40, hex: '#f59e0b', name: 'Âmbar' },
  { index: 90, hex: '#84cc16', name: 'Lima' },
  { index: 130, hex: '#14b8a6', name: 'Turquesa' },
  { index: 150, hex: '#0ea5e9', name: 'Celeste' },
  { index: 190, hex: '#8b5cf6', name: 'Violeta' },
  { index: 220, hex: '#ec4899', name: 'Rosa' },
];

const EXTRA_ACI_MAP: Record<number, string> = {
  10: '#ff0000',
  11: '#ff7f7f',
  12: '#cc0000',
  20: '#ff3f00',
  30: '#f97316',
  31: '#ffb37f',
  40: '#f59e0b',
  50: '#facc15',
  60: '#bef264',
  70: '#86efac',
  80: '#4ade80',
  90: '#84cc16',
  100: '#16a34a',
  110: '#10b981',
  120: '#2dd4bf',
  130: '#14b8a6',
  140: '#22d3ee',
  150: '#0ea5e9',
  160: '#38bdf8',
  170: '#2563eb',
  180: '#6366f1',
  190: '#8b5cf6',
  200: '#a855f7',
  210: '#c084fc',
  220: '#ec4899',
  230: '#f43f5e',
  240: '#fb7185',
  250: '#334155',
  251: '#475569',
  252: '#64748b',
  253: '#94a3b8',
  254: '#cbd5e1',
  255: '#f8fafc',
};

export function aciToHex(aci?: number, isLightCanvas = false): string {
  const abs = typeof aci === 'number' ? Math.abs(Math.round(aci)) : 7;
  if (abs === 7 || abs === 0 || abs === 256) {
    return isLightCanvas ? '#0f172a' : '#e2e8f0';
  }
  const exact = ACI_PALETTE.find((c) => c.index === abs);
  if (exact) return exact.hex;
  if (EXTRA_ACI_MAP[abs]) return EXTRA_ACI_MAP[abs];
  // Bucket unknown ACI indices into hues (10..249)
  if (abs >= 10 && abs <= 249) {
    const hue = Math.round(((abs - 10) / 240) * 360);
    return `hsl(${hue}, 78%, ${isLightCanvas ? 42 : 60}%)`;
  }
  return isLightCanvas ? '#0f172a' : '#e2e8f0';
}

export function hexToAci(hex: string): number {
  const norm = hex.trim().toLowerCase();
  const match = ACI_PALETTE.find((c) => c.hex.toLowerCase() === norm);
  if (match) return match.index;
  if (norm === '#0f172a' || norm === '#000000' || norm === '#ffffff' || norm === '#e2e8f0') {
    return 7;
  }
  // Nearest RGB in ACI_PALETTE
  const m = norm.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/);
  if (!m) return 7;
  const r = parseInt(m[1], 16);
  const g = parseInt(m[2], 16);
  const b = parseInt(m[3], 16);
  let best = 7;
  let bestDist = Infinity;
  for (const item of ACI_PALETTE) {
    const im = item.hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    if (!im) continue;
    const dr = r - parseInt(im[1], 16);
    const dg = g - parseInt(im[2], 16);
    const db = b - parseInt(im[3], 16);
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = item.index;
    }
  }
  return best;
}

export function trueColorToHex(color?: number): string | undefined {
  if (typeof color !== 'number' || !Number.isFinite(color)) return undefined;
  const masked = Math.abs(Math.round(color)) & 0xffffff;
  return `#${masked.toString(16).padStart(6, '0')}`;
}

export function resolveEntityColor(
  entity: CadEntity,
  layerMap: Map<string, CadLayer>,
  isLightCanvas: boolean
): string {
  const raw = entity.color ?? layerMap.get(entity.layer)?.color ?? (isLightCanvas ? '#0f172a' : '#e2e8f0');
  const lower = raw.toLowerCase();
  if (isLightCanvas && (lower === '#e2e8f0' || lower === '#ffffff' || lower === '#f8fafc' || lower === '#f1f5f9')) {
    return '#0f172a';
  }
  if (!isLightCanvas && (lower === '#0f172a' || lower === '#000000' || lower === '#020617' || lower === '#111827')) {
    return '#e2e8f0';
  }
  return raw;
}

export function makeCadId(prefix = 'ent'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const CAD_UNIT_LABELS: Record<CadUnits, string> = {
  mm: 'Milímetros (mm)',
  cm: 'Centímetros (cm)',
  m: 'Metros (m)',
  in: 'Polegadas (in)',
  ft: 'Pés (ft)',
};

export const CAD_INSUNITS_MAP: Record<number, CadUnits> = {
  1: 'in',
  2: 'ft',
  4: 'mm',
  5: 'cm',
  6: 'm',
};
