import { Dwg_File_Type, LibreDwg, type DwgDatabase, type DwgEntity, type LibreDwgEx } from '@libredwg-web';
import { parseAsciiDxf, stripMTextFormatting } from './dxfParser';
import {
  CAD_INSUNITS_MAP,
  type CadBlockDef,
  type CadDocument,
  type CadEntity,
  type CadLayer,
  type CadLineType,
  type CadUnits,
  aciToHex,
  makeCadId,
  trueColorToHex,
} from './types';

let libredwgPromise: Promise<LibreDwgEx> | null = null;

export async function getLibreDwg(): Promise<LibreDwgEx> {
  if (!libredwgPromise) {
    libredwgPromise = LibreDwg.create('/wasm').catch((err) => {
      libredwgPromise = null;
      throw err;
    });
  }
  return libredwgPromise;
}

function mapLineType(raw?: string): CadLineType {
  if (!raw) return 'CONTINUOUS';
  const u = raw.toUpperCase();
  if (u.includes('CENTER') || u.includes('DASHDOT')) return 'CENTER';
  if (u.includes('DASH') || u.includes('HIDDEN')) return 'DASHED';
  if (u.includes('DOT')) return 'DOT';
  return 'CONTINUOUS';
}

function extractColor(ent: Record<string, unknown>): { color?: string; aci?: number } {
  const colorVal = typeof ent.color === 'number' ? ent.color : undefined;
  const aciVal = typeof ent.colorIndex === 'number' ? Math.round(ent.colorIndex) : undefined;
  if (colorVal && colorVal > 0 && colorVal <= 0xffffff && aciVal !== 256) {
    return { color: trueColorToHex(colorVal), aci: aciVal };
  }
  if (aciVal !== undefined && aciVal !== 256 && aciVal !== 0) {
    return { color: aciToHex(Math.abs(aciVal)), aci: Math.abs(aciVal) };
  }
  return {};
}

interface InsertTransform {
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  rot: number;
}

function applyInsertTransform(
  x: number,
  y: number,
  tf?: InsertTransform
): { x: number; y: number } {
  if (!tf) return { x, y };
  const px = x * tf.sx;
  const py = y * tf.sy;
  const cos = Math.cos(tf.rot);
  const sin = Math.sin(tf.rot);
  return {
    x: tf.tx + px * cos - py * sin,
    y: tf.ty + px * sin + py * cos,
  };
}

function convertDwgEntity(
  raw: DwgEntity,
  blockRecords: Map<string, DwgEntity[]>,
  depth = 0,
  tf?: InsertTransform,
  parentLayer?: string
): CadEntity[] {
  const rec = raw as unknown as Record<string, unknown>;
  const type = String(raw.type || '').toUpperCase();
  const layer = (raw.layer && raw.layer !== '0' ? raw.layer : parentLayer || raw.layer) || '0';
  const { color, aci } = extractColor(rec);
  const lineType = raw.lineType && raw.lineType !== 'BYLAYER' ? mapLineType(raw.lineType) : undefined;
  const lineWeight = typeof raw.lineweight === 'number' && raw.lineweight > 0 ? raw.lineweight / 100 : undefined;

  const base = {
    id: makeCadId('ent'),
    layer,
    color,
    aci,
    lineType,
    lineWeight,
    handle: raw.handle,
  };

  const pt = (p: unknown): { x: number; y: number } => {
    const obj = p as { x?: number; y?: number } | undefined;
    return applyInsertTransform(Number(obj?.x) || 0, Number(obj?.y) || 0, tf);
  };

  const scaleMag = tf ? (Math.abs(tf.sx) + Math.abs(tf.sy)) / 2 : 1;
  const rotOff = tf ? tf.rot : 0;

  switch (type) {
    case 'LINE':
      return [
        {
          ...base,
          type: 'LINE',
          start: pt(rec.startPoint),
          end: pt(rec.endPoint),
        },
      ];

    case 'LWPOLYLINE': {
      const verts = Array.isArray(rec.vertices) ? (rec.vertices as Array<{ x?: number; y?: number }>) : [];
      if (verts.length < 2) return [];
      const flag = Number(rec.flag) || 0;
      return [
        {
          ...base,
          type: 'POLYLINE',
          points: verts.map((v) => pt(v)),
          closed: (flag & 1) === 1,
        },
      ];
    }

    case 'POLYLINE2D':
    case 'POLYLINE3D': {
      const verts = Array.isArray(rec.vertices)
        ? (rec.vertices as Array<{ x?: number; y?: number; position?: { x?: number; y?: number } }>)
        : [];
      const points = verts.map((v) => pt(v.position ?? v));
      if (points.length < 2) return [];
      const flag = Number(rec.flag) || 0;
      return [
        {
          ...base,
          type: 'POLYLINE',
          points,
          closed: (flag & 1) === 1,
        },
      ];
    }

    case 'CIRCLE': {
      const radius = Math.abs(Number(rec.radius) || 0) * scaleMag;
      if (radius <= 0) return [];
      return [
        {
          ...base,
          type: 'CIRCLE',
          center: pt(rec.center),
          radius,
        },
      ];
    }

    case 'ARC': {
      const radius = Math.abs(Number(rec.radius) || 0) * scaleMag;
      if (radius <= 0) return [];
      return [
        {
          ...base,
          type: 'ARC',
          center: pt(rec.center),
          radius,
          startAngle: (Number(rec.startAngle) || 0) + rotOff,
          endAngle: (Number(rec.endAngle) || Math.PI / 2) + rotOff,
        },
      ];
    }

    case 'ELLIPSE': {
      const major = rec.majorAxisEndPoint as { x?: number; y?: number } | undefined;
      const mx = Number(major?.x) || 1;
      const my = Number(major?.y) || 0;
      const rx = Math.max(0.01, Math.hypot(mx, my) * scaleMag);
      const ratio = Math.max(0.01, Math.abs(Number(rec.axisRatio) || 1));
      return [
        {
          ...base,
          type: 'ELLIPSE',
          center: pt(rec.center),
          radiusX: rx,
          radiusY: rx * ratio,
          rotation: Math.atan2(my, mx) + rotOff,
          startAngle: Number(rec.startAngle) || 0,
          endAngle: Number(rec.endAngle) || Math.PI * 2,
        },
      ];
    }

    case 'POINT':
      return [
        {
          ...base,
          type: 'POINT',
          position: pt(rec.position),
        },
      ];

    case 'TEXT': {
      const text = stripMTextFormatting(String(rec.text || ''));
      if (!text) return [];
      const halign = Number(rec.halign) || 0;
      const posRaw = halign > 0 && rec.endPoint ? rec.endPoint : rec.startPoint;
      return [
        {
          ...base,
          type: 'TEXT',
          position: pt(posRaw),
          text,
          height: Math.max(0.05, (Number(rec.textHeight) || 2.5) * scaleMag),
          rotation: (Number(rec.rotation) || 0) + rotOff,
          align: halign === 1 || halign === 4 ? 'center' : halign === 2 ? 'right' : 'left',
        },
      ];
    }

    case 'MTEXT': {
      const text = stripMTextFormatting(String(rec.text || ''));
      if (!text) return [];
      const att = Number(rec.attachmentPoint) || 1;
      const align = att % 3 === 2 ? 'center' : att % 3 === 0 ? 'right' : 'left';
      return [
        {
          ...base,
          type: 'TEXT',
          position: pt(rec.insertionPoint),
          text,
          height: Math.max(0.05, (Number(rec.textHeight) || 2.5) * scaleMag),
          rotation: (Number(rec.rotation) || 0) + rotOff,
          align,
        },
      ];
    }

    case 'SOLID':
    case '3DFACE': {
      const c1 = pt(rec.corner1);
      const c2 = pt(rec.corner2);
      const c3 = pt(rec.corner3);
      const c4 = rec.corner4 ? pt(rec.corner4) : c3;
      return [
        {
          ...base,
          type: 'POLYLINE',
          points: [c1, c2, c4, c3],
          closed: true,
        },
      ];
    }

    case 'SPLINE': {
      const fitPts = Array.isArray(rec.fitPoints) ? (rec.fitPoints as unknown[]) : [];
      const ctrlPts = Array.isArray(rec.controlPoints) ? (rec.controlPoints as unknown[]) : [];
      const src = fitPts.length >= 2 ? fitPts : ctrlPts;
      if (src.length < 2) return [];
      const flag = Number(rec.flag) || 0;
      return [
        {
          ...base,
          type: 'SPLINE',
          points: src.map((p) => pt(p)),
          closed: (flag & 1) === 1,
        },
      ];
    }

    case 'DIMENSION': {
      const p1Raw = rec.subDefinitionPoint1 ?? rec.definitionPoint;
      const p2Raw = rec.subDefinitionPoint2 ?? rec.textPoint;
      if (p1Raw && p2Raw) {
        const p1 = pt(p1Raw);
        const p2 = pt(p2Raw);
        const defPt = pt(rec.definitionPoint);
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.hypot(dx, dy);
        if (len > 1e-4) {
          const nx = -dy / len;
          const ny = dx / len;
          const offset = (defPt.x - p1.x) * nx + (defPt.y - p1.y) * ny;
          const rawTxt = typeof rec.text === 'string' && rec.text !== '<>' ? stripMTextFormatting(rec.text) : undefined;
          return [
            {
              ...base,
              type: 'DIMENSION',
              p1,
              p2,
              offset: Number.isFinite(offset) && Math.abs(offset) > 1e-4 ? offset : len * 0.15,
              overrideText: rawTxt || undefined,
            },
          ];
        }
      }
      // Fallback: expand anonymous dimension block if present
      const bName = typeof rec.name === 'string' ? rec.name : '';
      if (bName && blockRecords.has(bName) && depth < 2) {
        const items = blockRecords.get(bName) || [];
        return items.flatMap((child) => convertDwgEntity(child, blockRecords, depth + 1, tf, layer));
      }
      return [];
    }

    case 'INSERT': {
      if (depth >= 3) return [];
      const bName = typeof rec.name === 'string' ? rec.name : '';
      if (!bName || !blockRecords.has(bName)) return [];
      const ins = pt(rec.insertionPoint);
      const childTf: InsertTransform = {
        tx: ins.x,
        ty: ins.y,
        sx: (Number(rec.xScale) || 1) * (tf?.sx ?? 1),
        sy: (Number(rec.yScale) || 1) * (tf?.sy ?? 1),
        rot: (Number(rec.rotation) || 0) + rotOff,
      };
      const items = blockRecords.get(bName) || [];
      const out: CadEntity[] = [];
      for (const child of items) {
        out.push(...convertDwgEntity(child, blockRecords, depth + 1, childTf, layer));
      }
      return out;
    }

    default:
      return [];
  }
}

function mapDwgDatabase(
  db: DwgDatabase,
  fileName: string,
  format: 'DWG' | 'DXF',
  versionStr: string,
  extraWarnings: string[]
): CadDocument {
  const layersMap = new Map<string, CadLayer>();
  layersMap.set('0', {
    id: 'layer-0',
    name: '0',
    color: '#e2e8f0',
    aci: 7,
    visible: true,
    locked: false,
    frozen: false,
    lineWeight: 0.25,
    lineType: 'CONTINUOUS',
  });

  const layerEntries = db.tables?.LAYER?.entries ?? [];
  for (const l of layerEntries) {
    if (!l?.name) continue;
    const rawAci = Math.abs(Math.round(l.colorIndex || 7));
    const color =
      l.color && l.color > 0 && l.color <= 0xffffff
        ? trueColorToHex(l.color) || aciToHex(rawAci)
        : aciToHex(rawAci);
    layersMap.set(l.name, {
      id: `layer-${l.name}`,
      name: l.name,
      color,
      aci: rawAci || 7,
      visible: !l.off,
      locked: Boolean(l.locked),
      frozen: Boolean(l.frozen),
      lineWeight: l.lineweight && l.lineweight > 0 ? l.lineweight / 100 : 0.25,
      lineType: mapLineType(l.lineType),
    });
  }

  const blockRecords = new Map<string, DwgEntity[]>();
  const blocks: CadBlockDef[] = [];
  for (const b of db.tables?.BLOCK_RECORD?.entries ?? []) {
    if (!b?.name) continue;
    if (Array.isArray(b.entities)) {
      blockRecords.set(b.name, b.entities);
    }
    if (!b.name.startsWith('*')) {
      blocks.push({
        name: b.name,
        basePoint: { x: Number(b.basePoint?.x) || 0, y: Number(b.basePoint?.y) || 0 },
        entityCount: Array.isArray(b.entities) ? b.entities.length : 0,
        description: b.description,
        xrefPath: b.xrefPath,
      });
    }
  }

  const entities: CadEntity[] = [];
  let skipped = 0;
  for (const raw of db.entities ?? []) {
    const converted = convertDwgEntity(raw, blockRecords);
    if (converted.length === 0) {
      skipped += 1;
      continue;
    }
    for (const ent of converted) {
      entities.push(ent);
      if (!layersMap.has(ent.layer)) {
        layersMap.set(ent.layer, {
          id: `layer-${ent.layer}`,
          name: ent.layer,
          color: '#e2e8f0',
          aci: 7,
          visible: true,
          locked: false,
          frozen: false,
          lineWeight: 0.25,
          lineType: 'CONTINUOUS',
        });
      }
    }
  }

  const headerVars: Record<string, string | number> = {};
  const hdr = (db.header ?? {}) as unknown as Record<string, unknown>;
  for (const key of ['ACADVER', 'DWGCODEPAGE', 'INSUNITS', 'LUNITS', 'MEASUREMENT', 'CLAYER', 'AUTHOR']) {
    const v = hdr[key];
    if (typeof v === 'string' || typeof v === 'number') {
      headerVars[`$${key}`] = v;
    }
  }

  const insunits = Number(hdr.INSUNITS);
  const units: CadUnits = CAD_INSUNITS_MAP[insunits] ?? 'mm';
  const warnings = [...extraWarnings];
  if (skipped > 0) {
    warnings.push(`${skipped} entidade(s) complexa(s) ou não-2D foram ignoradas na visualização.`);
  }

  const now = new Date().toISOString();
  return {
    id: makeCadId('doc'),
    name: fileName.replace(/\.(dwg|dxf|json)$/i, '') || 'Desenho CAD',
    format,
    version: versionStr || String(hdr.ACADVER || format),
    units,
    sourceEngine: 'libredwg',
    createdAt: now,
    updatedAt: now,
    layers: Array.from(layersMap.values()),
    entities,
    blocks,
    warnings,
    headerVars,
  };
}

export async function parseCadFile(file: File): Promise<CadDocument> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text) as CadDocument;
    if (!Array.isArray(parsed.entities) || !Array.isArray(parsed.layers)) {
      throw new Error('Arquivo JSON não corresponde a um projeto CAD válido.');
    }
    return {
      ...parsed,
      format: 'JSON',
      updatedAt: new Date().toISOString(),
    };
  }

  const buffer = await file.arrayBuffer();

  if (lower.endsWith('.dxf')) {
    const headerSlice = new Uint8Array(buffer.slice(0, 24));
    const headerText = new TextDecoder('ascii', { fatal: false }).decode(headerSlice);
    const isBinaryDxf = headerText.startsWith('AutoCAD Binary DXF');

    if (!isBinaryDxf) {
      const asciiText = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
      // Use fast, tolerant JS ASCII DXF parser for deterministic results; fall back to LibreDWG if empty
      const jsDoc = parseAsciiDxf(asciiText, file.name);
      if (jsDoc.entities.length > 0) {
        return jsDoc;
      }
      try {
        const libredwg = await getLibreDwg();
        const ptr = libredwg.dwg_read_data(asciiText, Dwg_File_Type.DXF);
        if (ptr) {
          try {
            const ver = libredwg.dwg_get_version_type(ptr);
            const { database, stats } = libredwg.convertEx(ptr);
            const warns: string[] = [];
            if (stats.unknownEntityCount > 0) {
              warns.push(`${stats.unknownEntityCount} entidade(s) desconhecida(s) pelo LibreDWG.`);
            }
            const doc = mapDwgDatabase(database, file.name, 'DXF', String(ver || 'DXF'), warns);
            if (doc.entities.length > 0) return doc;
          } finally {
            libredwg.dwg_free(ptr);
          }
        }
      } catch {
        // Keep jsDoc result
      }
      return jsDoc;
    }

    // Binary DXF via LibreDWG WASM
    const libredwg = await getLibreDwg();
    const ptr = libredwg.dwg_read_data(buffer, Dwg_File_Type.DXF);
    if (!ptr) {
      throw new Error('Não foi possível ler o arquivo DXF binário com o motor LibreDWG.');
    }
    try {
      const ver = libredwg.dwg_get_version_type(ptr);
      const { database, stats } = libredwg.convertEx(ptr);
      const warns: string[] = [];
      if (stats.unknownEntityCount > 0) {
        warns.push(`${stats.unknownEntityCount} entidade(s) desconhecida(s) pelo LibreDWG.`);
      }
      return mapDwgDatabase(database, file.name, 'DXF', String(ver || 'DXF Binário'), warns);
    } finally {
      libredwg.dwg_free(ptr);
    }
  }

  // Native DWG via LibreDWG WASM
  const libredwg = await getLibreDwg();
  const ptr = libredwg.dwg_read_data(buffer, Dwg_File_Type.DWG);
  if (!ptr) {
    throw new Error('Não foi possível decodificar o arquivo DWG. Verifique se o formato é válido (R13–R2021).');
  }
  try {
    const ver = libredwg.dwg_get_version_type(ptr);
    const { database, stats } = libredwg.convertEx(ptr);
    const warns: string[] = [];
    if (stats.unknownEntityCount > 0) {
      warns.push(`${stats.unknownEntityCount} entidade(s) desconhecida(s) reportada(s) pelo LibreDWG.`);
    }
    if (stats.invalidMeshCount > 0) {
      warns.push(`${stats.invalidMeshCount} malha(s) 3D inválida(s) ignorada(s).`);
    }
    return mapDwgDatabase(database, file.name, 'DWG', String(ver || 'DWG'), warns);
  } finally {
    libredwg.dwg_free(ptr);
  }
}

export async function convertDwgBufferToDxf(buffer: ArrayBuffer): Promise<Uint8Array | null> {
  const libredwg = await getLibreDwg();
  return libredwg.dwg_write_dxf(buffer);
}
