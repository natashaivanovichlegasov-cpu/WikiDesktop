import { type CadDocument, type CadEntity, type CadLayer, makeCadId } from './types';

function makeLayer(
  name: string,
  color: string,
  aci: number,
  lineWeight = 0.25,
  lineType: CadLayer['lineType'] = 'CONTINUOUS'
): CadLayer {
  return {
    id: `layer-${name}`,
    name,
    color,
    aci,
    visible: true,
    locked: false,
    frozen: false,
    lineWeight,
    lineType,
  };
}

export function createBlankDocument(name = 'Novo Desenho', units: CadDocument['units'] = 'mm'): CadDocument {
  const now = new Date().toISOString();
  return {
    id: makeCadId('doc'),
    name,
    format: 'NEW',
    version: 'AC1015 (R2000)',
    units,
    sourceEngine: 'builtin',
    createdAt: now,
    updatedAt: now,
    layers: [
      makeLayer('0', '#e2e8f0', 7, 0.25),
      makeLayer('CONSTRUCAO', '#64748b', 8, 0.15, 'DASHED'),
      makeLayer('COTAS', '#06b6d4', 4, 0.15),
      makeLayer('ANOTACOES', '#facc15', 2, 0.2),
    ],
    entities: [],
    blocks: [],
    warnings: [],
    headerVars: { '$ACADVER': 'AC1015', '$INSUNITS': units === 'm' ? 6 : 4 },
  };
}

export function createFloorPlanSample(): CadDocument {
  const now = new Date().toISOString();
  const layers: CadLayer[] = [
    makeLayer('0', '#e2e8f0', 7, 0.25),
    makeLayer('PAREDES', '#e2e8f0', 7, 0.5),
    makeLayer('ESQUADRIAS', '#38bdf8', 150, 0.2),
    makeLayer('MOBILIARIO', '#94a3b8', 9, 0.18),
    makeLayer('EIXOS', '#ef4444', 1, 0.13, 'CENTER'),
    makeLayer('COTAS', '#06b6d4', 4, 0.15),
    makeLayer('TEXTOS', '#facc15', 2, 0.2),
  ];

  const e: CadEntity[] = [
    // Structural grid axes
    { id: makeCadId('e'), type: 'LINE', layer: 'EIXOS', start: { x: -1.2, y: 0 }, end: { x: 13.2, y: 0 } },
    { id: makeCadId('e'), type: 'LINE', layer: 'EIXOS', start: { x: -1.2, y: 8.4 }, end: { x: 13.2, y: 8.4 } },
    { id: makeCadId('e'), type: 'LINE', layer: 'EIXOS', start: { x: 0, y: -1.2 }, end: { x: 0, y: 9.6 } },
    { id: makeCadId('e'), type: 'LINE', layer: 'EIXOS', start: { x: 5.4, y: -1.2 }, end: { x: 5.4, y: 9.6 } },
    { id: makeCadId('e'), type: 'LINE', layer: 'EIXOS', start: { x: 12.0, y: -1.2 }, end: { x: 12.0, y: 9.6 } },

    // Axis bubbles
    { id: makeCadId('e'), type: 'CIRCLE', layer: 'EIXOS', center: { x: 0, y: 10.0 }, radius: 0.35 },
    { id: makeCadId('e'), type: 'TEXT', layer: 'EIXOS', position: { x: 0, y: 9.88 }, text: 'A', height: 0.32, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'CIRCLE', layer: 'EIXOS', center: { x: 5.4, y: 10.0 }, radius: 0.35 },
    { id: makeCadId('e'), type: 'TEXT', layer: 'EIXOS', position: { x: 5.4, y: 9.88 }, text: 'B', height: 0.32, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'CIRCLE', layer: 'EIXOS', center: { x: 12.0, y: 10.0 }, radius: 0.35 },
    { id: makeCadId('e'), type: 'TEXT', layer: 'EIXOS', position: { x: 12.0, y: 9.88 }, text: 'C', height: 0.32, rotation: 0, align: 'center' },

    // Exterior double walls (0.20 m)
    { id: makeCadId('e'), type: 'RECT', layer: 'PAREDES', x: 0, y: 0, width: 12.0, height: 8.4 },
    { id: makeCadId('e'), type: 'RECT', layer: 'PAREDES', x: 0.2, y: 0.2, width: 11.6, height: 8.0 },

    // Interior walls
    { id: makeCadId('e'), type: 'RECT', layer: 'PAREDES', x: 5.32, y: 0.2, width: 0.16, height: 3.8 },
    { id: makeCadId('e'), type: 'RECT', layer: 'PAREDES', x: 5.32, y: 5.0, width: 0.16, height: 3.2 },
    { id: makeCadId('e'), type: 'RECT', layer: 'PAREDES', x: 5.48, y: 4.12, width: 6.32, height: 0.16 },
    { id: makeCadId('e'), type: 'RECT', layer: 'PAREDES', x: 8.32, y: 4.28, width: 0.16, height: 3.92 },
    { id: makeCadId('e'), type: 'RECT', layer: 'PAREDES', x: 0.2, y: 4.62, width: 3.5, height: 0.16 },

    // Main Entrance Door (bottom wall)
    { id: makeCadId('e'), type: 'LINE', layer: 'ESQUADRIAS', start: { x: 2.0, y: 0.2 }, end: { x: 2.0, y: 1.2 } },
    { id: makeCadId('e'), type: 'ARC', layer: 'ESQUADRIAS', center: { x: 2.0, y: 0.2 }, radius: 1.0, startAngle: 0, endAngle: Math.PI / 2 },

    // Bedroom 1 Door
    { id: makeCadId('e'), type: 'LINE', layer: 'ESQUADRIAS', start: { x: 5.48, y: 5.0 }, end: { x: 6.28, y: 5.0 } },
    { id: makeCadId('e'), type: 'ARC', layer: 'ESQUADRIAS', center: { x: 5.48, y: 5.0 }, radius: 0.8, startAngle: 0, endAngle: Math.PI / 2 },

    // Suite Door
    { id: makeCadId('e'), type: 'LINE', layer: 'ESQUADRIAS', start: { x: 5.48, y: 4.0 }, end: { x: 6.28, y: 4.0 } },
    { id: makeCadId('e'), type: 'ARC', layer: 'ESQUADRIAS', center: { x: 5.48, y: 4.0 }, radius: 0.8, startAngle: -Math.PI / 2, endAngle: 0 },

    // Windows
    { id: makeCadId('e'), type: 'RECT', layer: 'ESQUADRIAS', x: 0.8, y: 0.04, width: 0.9, height: 0.12 },
    { id: makeCadId('e'), type: 'RECT', layer: 'ESQUADRIAS', x: 6.4, y: 0.04, width: 2.2, height: 0.12 },
    { id: makeCadId('e'), type: 'RECT', layer: 'ESQUADRIAS', x: 9.6, y: 0.04, width: 1.6, height: 0.12 },
    { id: makeCadId('e'), type: 'RECT', layer: 'ESQUADRIAS', x: 6.0, y: 8.24, width: 1.8, height: 0.12 },
    { id: makeCadId('e'), type: 'RECT', layer: 'ESQUADRIAS', x: 9.2, y: 8.24, width: 1.8, height: 0.12 },

    // Living room sofa & coffee table
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 0.65, y: 1.6, width: 0.85, height: 2.4 },
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 2.1, y: 2.1, width: 0.9, height: 1.3 },
    // Dining table & chairs
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 1.4, y: 5.8, width: 2.0, height: 1.1 },
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 1.6, y: 5.45, width: 0.45, height: 0.28 },
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 2.75, y: 5.45, width: 0.45, height: 0.28 },
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 1.6, y: 6.97, width: 0.45, height: 0.28 },
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 2.75, y: 6.97, width: 0.45, height: 0.28 },

    // Kitchen counter
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 0.2, y: 7.55, width: 4.9, height: 0.65 },
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 3.4, y: 7.65, width: 0.7, height: 0.45 },
    { id: makeCadId('e'), type: 'CIRCLE', layer: 'MOBILIARIO', center: { x: 4.5, y: 7.87 }, radius: 0.14 },

    // Suite Bed
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 9.2, y: 1.2, width: 2.0, height: 1.8 },
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 10.65, y: 1.35, width: 0.45, height: 0.65 },
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 10.65, y: 2.2, width: 0.45, height: 0.65 },

    // Bedroom 2 Bed
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 9.5, y: 5.8, width: 1.8, height: 1.35 },
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 10.75, y: 6.0, width: 0.42, height: 0.95 },

    // Bathroom fixtures
    { id: makeCadId('e'), type: 'RECT', layer: 'MOBILIARIO', x: 5.65, y: 7.1, width: 0.95, height: 0.95 },
    { id: makeCadId('e'), type: 'LINE', layer: 'MOBILIARIO', start: { x: 5.65, y: 7.1 }, end: { x: 6.6, y: 8.05 } },
    { id: makeCadId('e'), type: 'LINE', layer: 'MOBILIARIO', start: { x: 6.6, y: 7.1 }, end: { x: 5.65, y: 8.05 } },
    { id: makeCadId('e'), type: 'CIRCLE', layer: 'MOBILIARIO', center: { x: 7.55, y: 7.65 }, radius: 0.25 },

    // Room labels
    { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: 3.1, y: 2.4 }, text: 'SALA DE ESTAR', height: 0.28, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: 3.1, y: 2.0 }, text: '23,8 m²', height: 0.2, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: 2.6, y: 5.15 }, text: 'COZINHA / JANTAR', height: 0.26, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: 7.5, y: 2.0 }, text: 'SUÍTE MASTER', height: 0.28, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: 7.5, y: 1.6 }, text: '24,6 m²', height: 0.2, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: 6.9, y: 6.1 }, text: 'BWC', height: 0.26, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: 10.1, y: 5.2 }, text: 'DORMITÓRIO 02', height: 0.26, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: 0.0, y: -1.85 }, text: 'PLANTA BAIXA — RESIDÊNCIA T2 (ESCALA 1:50)', height: 0.34, rotation: 0, align: 'left' },

    // Dimensions
    { id: makeCadId('e'), type: 'DIMENSION', layer: 'COTAS', p1: { x: 0, y: 0 }, p2: { x: 12.0, y: 0 }, offset: -0.95, textHeight: 0.24 },
    { id: makeCadId('e'), type: 'DIMENSION', layer: 'COTAS', p1: { x: 0, y: 8.4 }, p2: { x: 5.4, y: 8.4 }, offset: 0.85, textHeight: 0.22 },
    { id: makeCadId('e'), type: 'DIMENSION', layer: 'COTAS', p1: { x: 5.4, y: 8.4 }, p2: { x: 12.0, y: 8.4 }, offset: 0.85, textHeight: 0.22 },
    { id: makeCadId('e'), type: 'DIMENSION', layer: 'COTAS', p1: { x: 12.0, y: 0 }, p2: { x: 12.0, y: 8.4 }, offset: -0.9, textHeight: 0.24 },
    { id: makeCadId('e'), type: 'DIMENSION', layer: 'COTAS', p1: { x: 0, y: 0 }, p2: { x: 0, y: 4.7 }, offset: 0.75, textHeight: 0.22 },
    { id: makeCadId('e'), type: 'DIMENSION', layer: 'COTAS', p1: { x: 0, y: 4.7 }, p2: { x: 0, y: 8.4 }, offset: 0.75, textHeight: 0.22 },
  ];

  return {
    id: makeCadId('doc'),
    name: 'Planta_Baixa_Residencia_T2',
    format: 'SAMPLE',
    version: 'AC1015 (R2000)',
    units: 'm',
    sourceEngine: 'builtin',
    createdAt: now,
    updatedAt: now,
    layers,
    entities: e,
    blocks: [
      { name: 'PORTA_80', basePoint: { x: 0, y: 0 }, entityCount: 2, description: 'Porta interna 0,80m' },
      { name: 'PORTA_100', basePoint: { x: 0, y: 0 }, entityCount: 2, description: 'Porta entrada 1,00m' },
      { name: 'EIXO_BUBBLE', basePoint: { x: 0, y: 0 }, entityCount: 2, description: 'Identificador de eixo estrutural' },
    ],
    warnings: [],
    headerVars: { '$ACADVER': 'AC1015', '$INSUNITS': 6, '$LUNITS': 2 },
  };
}

export function createMechanicalFlangeSample(): CadDocument {
  const now = new Date().toISOString();
  const layers: CadLayer[] = [
    makeLayer('0', '#e2e8f0', 7, 0.25),
    makeLayer('CONTORNO', '#e2e8f0', 7, 0.5),
    makeLayer('OCULTAS', '#94a3b8', 9, 0.2, 'DASHED'),
    makeLayer('CENTROS', '#ef4444', 1, 0.14, 'CENTER'),
    makeLayer('COTAS', '#06b6d4', 4, 0.15),
    makeLayer('CARIMBO', '#facc15', 2, 0.22),
  ];

  const e: CadEntity[] = [
    // Concentric flange circles (front view centered at 0,0)
    { id: makeCadId('e'), type: 'CIRCLE', layer: 'CONTORNO', center: { x: 0, y: 0 }, radius: 80 },
    { id: makeCadId('e'), type: 'CIRCLE', layer: 'CONTORNO', center: { x: 0, y: 0 }, radius: 44 },
    { id: makeCadId('e'), type: 'CIRCLE', layer: 'CONTORNO', center: { x: 0, y: 0 }, radius: 26 },
    { id: makeCadId('e'), type: 'CIRCLE', layer: 'CENTROS', center: { x: 0, y: 0 }, radius: 60 },
    // Keyway
    { id: makeCadId('e'), type: 'RECT', layer: 'CONTORNO', x: -6, y: 24, width: 12, height: 8 },

    // Centerlines
    { id: makeCadId('e'), type: 'LINE', layer: 'CENTROS', start: { x: -96, y: 0 }, end: { x: 96, y: 0 } },
    { id: makeCadId('e'), type: 'LINE', layer: 'CENTROS', start: { x: 0, y: -96 }, end: { x: 0, y: 96 } },
  ];

  // 8 bolt holes around BCD Ø120
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    e.push({
      id: makeCadId('e'),
      type: 'CIRCLE',
      layer: 'CONTORNO',
      center: { x: Math.cos(a) * 60, y: Math.sin(a) * 60 },
      radius: 7.5,
    });
  }

  // Side section view A-A shifted to X = 140..195
  e.push(
    { id: makeCadId('e'), type: 'RECT', layer: 'CONTORNO', x: 135, y: -80, width: 22, height: 160 },
    { id: makeCadId('e'), type: 'RECT', layer: 'CONTORNO', x: 157, y: -44, width: 34, height: 88 },
    { id: makeCadId('e'), type: 'RECT', layer: 'OCULTAS', x: 135, y: -26, width: 56, height: 52 },
    { id: makeCadId('e'), type: 'LINE', layer: 'CENTROS', start: { x: 122, y: 0 }, end: { x: 204, y: 0 } },
    // Bolt holes in section
    { id: makeCadId('e'), type: 'RECT', layer: 'OCULTAS', x: 135, y: 52.5, width: 22, height: 15 },
    { id: makeCadId('e'), type: 'RECT', layer: 'OCULTAS', x: 135, y: -67.5, width: 22, height: 15 },
    // Dimensions
    { id: makeCadId('e'), type: 'DIMENSION', layer: 'COTAS', p1: { x: -80, y: 0 }, p2: { x: 80, y: 0 }, offset: -102, textHeight: 6 },
    { id: makeCadId('e'), type: 'DIMENSION', layer: 'COTAS', p1: { x: -60, y: 0 }, p2: { x: 60, y: 0 }, offset: 102, textHeight: 6 },
    { id: makeCadId('e'), type: 'DIMENSION', layer: 'COTAS', p1: { x: 135, y: 80 }, p2: { x: 157, y: 80 }, offset: 18, textHeight: 5.5 },
    { id: makeCadId('e'), type: 'DIMENSION', layer: 'COTAS', p1: { x: 135, y: -80 }, p2: { x: 191, y: -80 }, offset: -22, textHeight: 5.5 },
    // Title block
    { id: makeCadId('e'), type: 'TEXT', layer: 'CARIMBO', position: { x: 0, y: -120 }, text: 'VISTA FRONTAL — Ø160', height: 6.5, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'TEXT', layer: 'CARIMBO', position: { x: 163, y: -120 }, text: 'CORTE A-A', height: 6.5, rotation: 0, align: 'center' },
    { id: makeCadId('e'), type: 'TEXT', layer: 'CARIMBO', position: { x: -85, y: 120 }, text: 'FLANGE ISO PN16 — AÇO CARBONO ASTM A105 (mm)', height: 7.5, rotation: 0, align: 'left' }
  );

  return {
    id: makeCadId('doc'),
    name: 'Flange_ISO_PN16_DN50',
    format: 'SAMPLE',
    version: 'AC1015 (R2000)',
    units: 'mm',
    sourceEngine: 'builtin',
    createdAt: now,
    updatedAt: now,
    layers,
    entities: e,
    blocks: [
      { name: 'FURO_M14', basePoint: { x: 0, y: 0 }, entityCount: 1, description: 'Furo passante Ø15 mm' },
    ],
    warnings: [],
    headerVars: { '$ACADVER': 'AC1015', '$INSUNITS': 4, '$LUNITS': 2 },
  };
}

export function createElectricalDiagramSample(): CadDocument {
  const now = new Date().toISOString();
  const layers: CadLayer[] = [
    makeLayer('0', '#e2e8f0', 7, 0.25),
    makeLayer('BARRAMENTO', '#ef4444', 1, 0.45),
    makeLayer('NEUTRO', '#3b82f6', 5, 0.3),
    makeLayer('TERRA', '#22c55e', 3, 0.25, 'DASHED'),
    makeLayer('CIRCUITOS', '#e2e8f0', 7, 0.22),
    makeLayer('TEXTOS', '#facc15', 2, 0.2),
  ];

  const e: CadEntity[] = [
    // Frame
    { id: makeCadId('e'), type: 'RECT', layer: '0', x: -20, y: -15, width: 280, height: 155 },
    { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: -10, y: 126 }, text: 'DIAGRAMA UNIFILAR — QUADRO DE DISTRIBUIÇÃO QDC-01', height: 5.5, rotation: 0 },

    // Main Busbar
    { id: makeCadId('e'), type: 'LINE', layer: 'BARRAMENTO', start: { x: 10, y: 95 }, end: { x: 230, y: 95 } },
    { id: makeCadId('e'), type: 'TEXT', layer: 'BARRAMENTO', position: { x: 10, y: 100 }, text: 'BARRAMENTO 3F + N (220/380V — 60Hz)', height: 3.8, rotation: 0 },

    // Neutral & Ground buses
    { id: makeCadId('e'), type: 'LINE', layer: 'NEUTRO', start: { x: 10, y: 20 }, end: { x: 105, y: 20 } },
    { id: makeCadId('e'), type: 'TEXT', layer: 'NEUTRO', position: { x: 10, y: 11 }, text: 'BARRAMENTO NEUTRO (N)', height: 3.5, rotation: 0 },
    { id: makeCadId('e'), type: 'LINE', layer: 'TERRA', start: { x: 135, y: 20 }, end: { x: 230, y: 20 } },
    { id: makeCadId('e'), type: 'TEXT', layer: 'TERRA', position: { x: 135, y: 11 }, text: 'ATERRAMENTO (PE)', height: 3.5, rotation: 0 },
    // Ground symbol
    { id: makeCadId('e'), type: 'LINE', layer: 'TERRA', start: { x: 182, y: 20 }, end: { x: 182, y: 2 } },
    { id: makeCadId('e'), type: 'LINE', layer: 'TERRA', start: { x: 170, y: 2 }, end: { x: 194, y: 2 } },
    { id: makeCadId('e'), type: 'LINE', layer: 'TERRA', start: { x: 174, y: -2 }, end: { x: 190, y: -2 } },
    { id: makeCadId('e'), type: 'LINE', layer: 'TERRA', start: { x: 178, y: -6 }, end: { x: 186, y: -6 } },

    // Main breaker incoming
    { id: makeCadId('e'), type: 'LINE', layer: 'CIRCUITOS', start: { x: 10, y: 116 }, end: { x: 10, y: 95 } },
    { id: makeCadId('e'), type: 'RECT', layer: 'CIRCUITOS', x: 5, y: 103, width: 10, height: 10 },
    { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: 20, y: 109 }, text: 'DISJUNTOR GERAL 63A (CURVA C)', height: 3.6, rotation: 0 },
  ];

  const circuits = [
    { x: 32, code: 'C1', label: 'ILUMINAÇÃO', spec: '10A · 1,5mm²' },
    { x: 78, code: 'C2', label: 'TUG SALA', spec: '16A · 2,5mm²' },
    { x: 124, code: 'C3', label: 'TUG COZINHA', spec: '20A · 2,5mm²' },
    { x: 170, code: 'C4', label: 'CHUVEIRO', spec: '32A · 6,0mm²' },
    { x: 216, code: 'C5', label: 'AR-COND.', spec: '25A · 4,0mm²' },
  ];

  for (const c of circuits) {
    e.push(
      { id: makeCadId('e'), type: 'LINE', layer: 'CIRCUITOS', start: { x: c.x, y: 95 }, end: { x: c.x, y: 74 } },
      { id: makeCadId('e'), type: 'ARC', layer: 'CIRCUITOS', center: { x: c.x, y: 66 }, radius: 8, startAngle: Math.PI / 2, endAngle: (3 * Math.PI) / 2 },
      { id: makeCadId('e'), type: 'LINE', layer: 'CIRCUITOS', start: { x: c.x, y: 58 }, end: { x: c.x, y: 40 } },
      { id: makeCadId('e'), type: 'CIRCLE', layer: 'CIRCUITOS', center: { x: c.x, y: 36 }, radius: 4 },
      { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: c.x, y: 51 }, text: c.code, height: 4.2, rotation: 0, align: 'center' },
      { id: makeCadId('e'), type: 'TEXT', layer: 'TEXTOS', position: { x: c.x, y: 45 }, text: c.label, height: 3.0, rotation: 0, align: 'center' },
      { id: makeCadId('e'), type: 'TEXT', layer: 'CIRCUITOS', position: { x: c.x, y: 27 }, text: c.spec, height: 2.8, rotation: 0, align: 'center' }
    );
  }

  return {
    id: makeCadId('doc'),
    name: 'Diagrama_Unifilar_QDC01',
    format: 'SAMPLE',
    version: 'AC1015 (R2000)',
    units: 'mm',
    sourceEngine: 'builtin',
    createdAt: now,
    updatedAt: now,
    layers,
    entities: e,
    blocks: [],
    warnings: [],
    headerVars: { '$ACADVER': 'AC1015', '$INSUNITS': 4 },
  };
}

export const CAD_SAMPLES = [
  { id: 'floorplan', label: 'Planta Baixa T2 (m)', build: createFloorPlanSample },
  { id: 'flange', label: 'Flange ISO Ø160 (mm)', build: createMechanicalFlangeSample },
  { id: 'electrical', label: 'Diagrama Unifilar QDC', build: createElectricalDiagramSample },
  { id: 'blank', label: 'Folha em Branco', build: () => createBlankDocument() },
] as const;
