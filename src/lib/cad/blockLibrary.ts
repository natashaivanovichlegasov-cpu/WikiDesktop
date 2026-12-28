import { computeExtents, duplicateEntity, rotateEntity, scaleEntity, translateEntity } from './geometry';
import { type CadEntity, type CadPoint2D, type CadUnits, makeCadId } from './types';

export interface CadLibraryBlock {
  id: string;
  name: string;
  category: 'Arquitetura' | 'Mobiliário' | 'Elétrica' | 'Mecânica' | 'Personalizado';
  isCustom?: boolean;
  /** Entities authored normalized around (0,0) in meters scale */
  entities: CadEntity[];
}

const CUSTOM_BLOCKS_KEY = 'wazzima-cad-custom-blocks-v1';

type DistributiveOmit<T, K extends keyof any> = T extends any ? Omit<T, K> : never;
type CadEntityDraft = DistributiveOmit<CadEntity, 'id' | 'layer'>;

function mk(partial: CadEntityDraft): CadEntity {
  return { ...partial, id: makeCadId('blk'), layer: '0' } as CadEntity;
}

export const BUILTIN_CAD_BLOCKS: ReadonlyArray<CadLibraryBlock> = [
  {
    id: 'door-80',
    name: 'Porta 80cm (giro)',
    category: 'Arquitetura',
    entities: [
      mk({ type: 'LINE', start: { x: 0, y: 0 }, end: { x: 0, y: 0.8 } }),
      mk({ type: 'LINE', start: { x: 0, y: 0 }, end: { x: 0.05, y: 0 } }),
      mk({ type: 'ARC', center: { x: 0, y: 0 }, radius: 0.8, startAngle: 0, endAngle: Math.PI / 2 }),
    ],
  },
  {
    id: 'window-120',
    name: 'Janela 120cm',
    category: 'Arquitetura',
    entities: [
      mk({ type: 'RECT', x: -0.6, y: -0.075, width: 1.2, height: 0.15 }),
      mk({ type: 'LINE', start: { x: -0.6, y: 0 }, end: { x: 0.6, y: 0 } }),
      mk({ type: 'LINE', start: { x: -0.6, y: 0.03 }, end: { x: 0.6, y: 0.03 } }),
      mk({ type: 'LINE', start: { x: -0.6, y: -0.03 }, end: { x: 0.6, y: -0.03 } }),
    ],
  },
  {
    id: 'pillar-25',
    name: 'Pilar 25×25',
    category: 'Arquitetura',
    entities: [
      mk({ type: 'RECT', x: -0.125, y: -0.125, width: 0.25, height: 0.25 }),
      mk({ type: 'LINE', start: { x: -0.125, y: -0.125 }, end: { x: 0.125, y: 0.125 } }),
      mk({ type: 'LINE', start: { x: -0.125, y: 0.125 }, end: { x: 0.125, y: -0.125 } }),
    ],
  },
  {
    id: 'north-arrow',
    name: 'Norte Magnético',
    category: 'Arquitetura',
    entities: [
      mk({ type: 'CIRCLE', center: { x: 0, y: 0 }, radius: 0.45 }),
      mk({
        type: 'POLYLINE',
        closed: true,
        points: [
          { x: 0, y: 0.58 },
          { x: -0.18, y: -0.25 },
          { x: 0, y: -0.1 },
          { x: 0.18, y: -0.25 },
        ],
      }),
      mk({ type: 'TEXT', position: { x: 0, y: 0.72 }, text: 'N', height: 0.22, rotation: 0, align: 'center' }),
    ],
  },
  {
    id: 'section-cut',
    name: 'Marca de Corte',
    category: 'Arquitetura',
    entities: [
      mk({ type: 'CIRCLE', center: { x: 0, y: 0 }, radius: 0.3 }),
      mk({ type: 'LINE', start: { x: -0.45, y: 0 }, end: { x: 0.45, y: 0 } }),
      mk({ type: 'TEXT', position: { x: 0, y: 0.06 }, text: 'A', height: 0.18, rotation: 0, align: 'center' }),
      mk({ type: 'TEXT', position: { x: 0, y: -0.2 }, text: '01', height: 0.14, rotation: 0, align: 'center' }),
    ],
  },
  {
    id: 'wc-toilet',
    name: 'Bacia Sanitária',
    category: 'Mobiliário',
    entities: [
      mk({ type: 'RECT', x: -0.22, y: -0.35, width: 0.44, height: 0.2 }),
      mk({ type: 'ELLIPSE', center: { x: 0, y: 0.05 }, radiusX: 0.19, radiusY: 0.24, rotation: 0, startAngle: 0, endAngle: Math.PI * 2 }),
      mk({ type: 'CIRCLE', center: { x: 0, y: 0.02 }, radius: 0.04 }),
    ],
  },
  {
    id: 'sink-counter',
    name: 'Pia / Cuba',
    category: 'Mobiliário',
    entities: [
      mk({ type: 'RECT', x: -0.35, y: -0.25, width: 0.7, height: 0.5 }),
      mk({ type: 'ELLIPSE', center: { x: 0, y: -0.02 }, radiusX: 0.22, radiusY: 0.15, rotation: 0, startAngle: 0, endAngle: Math.PI * 2 }),
      mk({ type: 'CIRCLE', center: { x: 0, y: -0.02 }, radius: 0.03 }),
      mk({ type: 'CIRCLE', center: { x: 0, y: 0.18 }, radius: 0.025 }),
    ],
  },
  {
    id: 'table-4',
    name: 'Mesa 4 Lugares',
    category: 'Mobiliário',
    entities: [
      mk({ type: 'RECT', x: -0.6, y: -0.4, width: 1.2, height: 0.8 }),
      mk({ type: 'RECT', x: -0.42, y: 0.45, width: 0.34, height: 0.26 }),
      mk({ type: 'RECT', x: 0.08, y: 0.45, width: 0.34, height: 0.26 }),
      mk({ type: 'RECT', x: -0.42, y: -0.71, width: 0.34, height: 0.26 }),
      mk({ type: 'RECT', x: 0.08, y: -0.71, width: 0.34, height: 0.26 }),
    ],
  },
  {
    id: 'light-point',
    name: 'Ponto de Luz',
    category: 'Elétrica',
    entities: [
      mk({ type: 'CIRCLE', center: { x: 0, y: 0 }, radius: 0.22 }),
      mk({ type: 'LINE', start: { x: -0.22, y: 0 }, end: { x: 0.22, y: 0 } }),
      mk({ type: 'LINE', start: { x: 0, y: -0.22 }, end: { x: 0, y: 0.22 } }),
    ],
  },
  {
    id: 'outlet-2pt',
    name: 'Tomada 2P+T',
    category: 'Elétrica',
    entities: [
      mk({ type: 'LINE', start: { x: -0.18, y: 0 }, end: { x: 0, y: 0 } }),
      mk({
        type: 'POLYLINE',
        closed: true,
        points: [
          { x: 0, y: 0.14 },
          { x: 0.24, y: 0 },
          { x: 0, y: -0.14 },
        ],
      }),
    ],
  },
  {
    id: 'breaker-box',
    name: 'Quadro Elétrico',
    category: 'Elétrica',
    entities: [
      mk({ type: 'RECT', x: -0.3, y: -0.12, width: 0.6, height: 0.24 }),
      mk({ type: 'LINE', start: { x: -0.3, y: -0.12 }, end: { x: 0.3, y: 0.12 } }),
    ],
  },
  {
    id: 'iso-hole',
    name: 'Furo ISO + Eixo',
    category: 'Mecânica',
    entities: [
      mk({ type: 'CIRCLE', center: { x: 0, y: 0 }, radius: 0.25 }),
      mk({ type: 'CIRCLE', center: { x: 0, y: 0 }, radius: 0.38, lineType: 'DASHED' }),
      mk({ type: 'LINE', start: { x: -0.5, y: 0 }, end: { x: 0.5, y: 0 }, lineType: 'CENTER' }),
      mk({ type: 'LINE', start: { x: 0, y: -0.5 }, end: { x: 0, y: 0.5 }, lineType: 'CENTER' }),
    ],
  },
];

export function loadCustomBlocks(): CadLibraryBlock[] {
  try {
    const raw = localStorage.getItem(CUSTOM_BLOCKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CadLibraryBlock[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomBlocks(blocks: CadLibraryBlock[]): void {
  try {
    localStorage.setItem(CUSTOM_BLOCKS_KEY, JSON.stringify(blocks));
  } catch {
    // Ignore storage quota errors
  }
}

export function createCustomBlockFromEntities(name: string, entities: CadEntity[]): CadLibraryBlock | null {
  if (entities.length === 0) return null;
  const ext = computeExtents(entities);
  const cx = ext ? (ext.minX + ext.maxX) / 2 : 0;
  const cy = ext ? (ext.minY + ext.maxY) / 2 : 0;
  const normalized = entities.map((e) => {
    const clone = translateEntity(duplicateEntity(e), -cx, -cy);
    delete clone.handle;
    return clone;
  });
  return {
    id: makeCadId('cblk'),
    name: name.trim() || 'Bloco',
    category: 'Personalizado',
    isCustom: true,
    entities: normalized,
  };
}

/** Instantiate a library block at world target position with scale & rotation */
export function instantiateBlock(
  block: CadLibraryBlock,
  target: CadPoint2D,
  layer: string,
  units: CadUnits,
  userScale = 1,
  rotationDeg = 0
): CadEntity[] {
  const unitFactor = block.isCustom ? 1 : units === 'mm' ? 20 : units === 'cm' ? 40 : 1;
  const totalScale = Math.max(0.05, unitFactor * userScale);
  const rotRad = (rotationDeg * Math.PI) / 180;
  return block.entities.map((src) => {
    let e = duplicateEntity(src);
    e.layer = layer;
    e.blockName = block.name;
    if (Math.abs(totalScale - 1) > 1e-4) {
      e = scaleEntity(e, { x: 0, y: 0 }, totalScale);
    }
    if (Math.abs(rotRad) > 1e-4) {
      e = rotateEntity(e, { x: 0, y: 0 }, rotRad);
    }
    return translateEntity(e, target.x, target.y);
  });
}
