import {
  CAD_INSUNITS_MAP,
  type CadBlockDef,
  type CadDocument,
  type CadEntity,
  type CadLayer,
  type CadLineType,
  type CadPoint2D,
  type CadUnits,
  aciToHex,
  makeCadId,
  trueColorToHex,
} from './types';

interface DxfPair {
  code: number;
  value: string;
}

export function stripMTextFormatting(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\\P/g, '\n')
    .replace(/\\~/g, ' ')
    .replace(/\\[fFhHwWcCqQaApPtToOlLkK][^;]*;/g, '')
    .replace(/\\S([^;^#]*)[\^#]([^;]*);/g, '$1/$2')
    .replace(/[{}]/g, '')
    .replace(/%%c/gi, 'Ø')
    .replace(/%%d/gi, '°')
    .replace(/%%p/gi, '±')
    .replace(/%%u/gi, '')
    .replace(/%%o/gi, '')
    .trim();
}

function mapLineType(raw?: string): CadLineType {
  if (!raw) return 'CONTINUOUS';
  const u = raw.toUpperCase();
  if (u.includes('CENTER') || u.includes('DASHDOT')) return 'CENTER';
  if (u.includes('DASH') || u.includes('HIDDEN')) return 'DASHED';
  if (u.includes('DOT')) return 'DOT';
  return 'CONTINUOUS';
}

function toNum(v: string | undefined, fallback = 0): number {
  if (v === undefined) return fallback;
  const n = Number(v.trim());
  return Number.isFinite(n) ? n : fallback;
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function dxfPairs(text: string): DxfPair[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const pairs: DxfPair[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = parseInt(lines[i].trim(), 10);
    if (!Number.isFinite(code)) continue;
    pairs.push({ code, value: lines[i + 1].trim() });
  }
  return pairs;
}

function sampleBulgeArc(p1: CadPoint2D, p2: CadPoint2D, bulge: number): CadPoint2D[] {
  if (Math.abs(bulge) < 1e-4) return [p2];
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-9) return [p2];
  const theta = 4 * Math.atan(bulge);
  const sinHalf = Math.sin(Math.abs(theta) / 2);
  if (sinHalf < 1e-6) return [p2];
  const radius = chord / (2 * sinHalf);
  const sagitta = (bulge * chord) / 2;
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  const nx = -dy / chord;
  const ny = dx / chord;
  const d = radius * Math.cos(theta / 2);
  const sign = bulge > 0 ? 1 : -1;
  const cx = mx + nx * d * sign;
  const cy = my + ny * d * sign;
  // Adjust center using sagitta sign check for large arcs
  const distMid = Math.hypot(mx - cx, my - cy);
  const center =
    Math.abs(sagitta) > radius
      ? { x: mx - nx * distMid * sign, y: my - ny * distMid * sign }
      : { x: cx, y: cy };
  const startA = Math.atan2(p1.y - center.y, p1.x - center.x);
  const steps = Math.max(4, Math.min(24, Math.ceil((Math.abs(theta) / Math.PI) * 16)));
  const pts: CadPoint2D[] = [];
  for (let s = 1; s <= steps; s += 1) {
    const a = startA + (theta * s) / steps;
    pts.push({ x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius });
  }
  pts[pts.length - 1] = p2;
  return pts;
}

function parseDxfEntityGroup(type: string, group: DxfPair[]): CadEntity | null {
  const layer = group.find((p) => p.code === 8)?.value || '0';
  const handle = group.find((p) => p.code === 5)?.value;
  const aciRaw = group.find((p) => p.code === 62)?.value;
  const aci = aciRaw !== undefined ? Math.round(toNum(aciRaw, 256)) : undefined;
  const trueColorRaw = group.find((p) => p.code === 420)?.value;
  const color =
    trueColorRaw !== undefined
      ? trueColorToHex(toNum(trueColorRaw))
      : aci !== undefined && aci !== 256 && aci !== 0
        ? aciToHex(Math.abs(aci))
        : undefined;
  const ltRaw = group.find((p) => p.code === 6)?.value;
  const lineType = ltRaw ? mapLineType(ltRaw) : undefined;
  const lwRaw = group.find((p) => p.code === 370)?.value;
  const lineWeight = lwRaw !== undefined && toNum(lwRaw) > 0 ? toNum(lwRaw) / 100 : undefined;

  const base = {
    id: makeCadId('ent'),
    layer,
    color,
    aci: aci !== 256 ? aci : undefined,
    lineType,
    lineWeight,
    handle,
  };

  const getFirst = (code: number, fallback = 0) =>
    toNum(group.find((p) => p.code === code)?.value, fallback);

  switch (type) {
    case 'LINE':
      return {
        ...base,
        type: 'LINE',
        start: { x: getFirst(10), y: getFirst(20) },
        end: { x: getFirst(11), y: getFirst(21) },
      };

    case 'LWPOLYLINE': {
      const flag = Math.round(getFirst(70, 0));
      const closed = (flag & 1) === 1;
      const verts: Array<{ x: number; y: number; bulge: number }> = [];
      let cur: { x: number; y: number; bulge: number } | null = null;
      for (const p of group) {
        if (p.code === 10) {
          if (cur) verts.push(cur);
          cur = { x: toNum(p.value), y: 0, bulge: 0 };
        } else if (p.code === 20 && cur) {
          cur.y = toNum(p.value);
        } else if (p.code === 42 && cur) {
          cur.bulge = toNum(p.value);
        }
      }
      if (cur) verts.push(cur);
      if (verts.length < 2) return null;
      const points: CadPoint2D[] = [{ x: verts[0].x, y: verts[0].y }];
      for (let i = 0; i < verts.length - 1; i += 1) {
        points.push(...sampleBulgeArc(verts[i], verts[i + 1], verts[i].bulge));
      }
      if (closed && Math.abs(verts[verts.length - 1].bulge) > 1e-4) {
        points.push(...sampleBulgeArc(verts[verts.length - 1], verts[0], verts[verts.length - 1].bulge));
      }
      return { ...base, type: 'POLYLINE', points, closed };
    }

    case 'CIRCLE': {
      const radius = Math.abs(getFirst(40, 1));
      if (radius <= 0) return null;
      return {
        ...base,
        type: 'CIRCLE',
        center: { x: getFirst(10), y: getFirst(20) },
        radius,
      };
    }

    case 'ARC': {
      const radius = Math.abs(getFirst(40, 1));
      if (radius <= 0) return null;
      return {
        ...base,
        type: 'ARC',
        center: { x: getFirst(10), y: getFirst(20) },
        radius,
        startAngle: degToRad(getFirst(50, 0)),
        endAngle: degToRad(getFirst(51, 90)),
      };
    }

    case 'ELLIPSE': {
      const cx = getFirst(10);
      const cy = getFirst(20);
      const mx = getFirst(11, 1);
      const my = getFirst(21, 0);
      const ratio = Math.max(0.01, Math.abs(getFirst(40, 1)));
      const majorLen = Math.max(0.01, Math.hypot(mx, my));
      const rotation = Math.atan2(my, mx);
      return {
        ...base,
        type: 'ELLIPSE',
        center: { x: cx, y: cy },
        radiusX: majorLen,
        radiusY: majorLen * ratio,
        rotation,
        startAngle: getFirst(41, 0),
        endAngle: getFirst(42, Math.PI * 2),
      };
    }

    case 'POINT':
      return {
        ...base,
        type: 'POINT',
        position: { x: getFirst(10), y: getFirst(20) },
      };

    case 'TEXT': {
      const text = stripMTextFormatting(group.find((p) => p.code === 1)?.value || '');
      if (!text) return null;
      const halign = Math.round(getFirst(72, 0));
      const hasAlignPt = group.some((p) => p.code === 11);
      const px = halign > 0 && hasAlignPt ? getFirst(11) : getFirst(10);
      const py = halign > 0 && hasAlignPt ? getFirst(21) : getFirst(20);
      return {
        ...base,
        type: 'TEXT',
        position: { x: px, y: py },
        text,
        height: Math.max(0.05, getFirst(40, 2.5)),
        rotation: degToRad(getFirst(50, 0)),
        align: halign === 1 || halign === 4 ? 'center' : halign === 2 ? 'right' : 'left',
      };
    }

    case 'MTEXT': {
      const chunks = group
        .filter((p) => p.code === 3 || p.code === 1)
        .map((p) => p.value)
        .join('');
      const text = stripMTextFormatting(chunks);
      if (!text) return null;
      const dirX = group.find((p) => p.code === 11)?.value;
      const dirY = group.find((p) => p.code === 21)?.value;
      const rotation =
        dirX !== undefined && dirY !== undefined
          ? Math.atan2(toNum(dirY), toNum(dirX))
          : degToRad(getFirst(50, 0));
      const att = Math.round(getFirst(71, 1));
      const align = att % 3 === 2 ? 'center' : att % 3 === 0 ? 'right' : 'left';
      return {
        ...base,
        type: 'TEXT',
        position: { x: getFirst(10), y: getFirst(20) },
        text,
        height: Math.max(0.05, getFirst(40, 2.5)),
        rotation,
        align,
      };
    }

    case 'SOLID':
    case '3DFACE': {
      const pts: CadPoint2D[] = [
        { x: getFirst(10), y: getFirst(20) },
        { x: getFirst(11), y: getFirst(21) },
        { x: getFirst(13, getFirst(12)), y: getFirst(23, getFirst(22)) },
        { x: getFirst(12), y: getFirst(22) },
      ];
      return { ...base, type: 'POLYLINE', points: pts, closed: true };
    }

    case 'SPLINE': {
      const fitPts: CadPoint2D[] = [];
      const ctrlPts: CadPoint2D[] = [];
      let curFit: CadPoint2D | null = null;
      let curCtrl: CadPoint2D | null = null;
      for (const p of group) {
        if (p.code === 11) {
          if (curFit) fitPts.push(curFit);
          curFit = { x: toNum(p.value), y: 0 };
        } else if (p.code === 21 && curFit) {
          curFit.y = toNum(p.value);
        } else if (p.code === 10) {
          if (curCtrl) ctrlPts.push(curCtrl);
          curCtrl = { x: toNum(p.value), y: 0 };
        } else if (p.code === 20 && curCtrl) {
          curCtrl.y = toNum(p.value);
        }
      }
      if (curFit) fitPts.push(curFit);
      if (curCtrl) ctrlPts.push(curCtrl);
      const pts = fitPts.length >= 2 ? fitPts : ctrlPts;
      if (pts.length < 2) return null;
      const flag = Math.round(getFirst(70, 0));
      return { ...base, type: 'SPLINE', points: pts, closed: (flag & 1) === 1 };
    }

    case 'DIMENSION': {
      const p1 = { x: getFirst(13, getFirst(10)), y: getFirst(23, getFirst(20)) };
      const p2 = { x: getFirst(14, getFirst(11)), y: getFirst(24, getFirst(21)) };
      if (Math.hypot(p2.x - p1.x, p2.y - p1.y) < 1e-6) return null;
      const defPt = { x: getFirst(10), y: getFirst(20) };
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len;
      const ny = dx / len;
      const offset = (defPt.x - p1.x) * nx + (defPt.y - p1.y) * ny;
      const rawText = group.find((p) => p.code === 1)?.value;
      const overrideText = rawText && rawText !== '<>' ? stripMTextFormatting(rawText) : undefined;
      return {
        ...base,
        type: 'DIMENSION',
        p1,
        p2,
        offset: Number.isFinite(offset) && Math.abs(offset) > 1e-4 ? offset : 1,
        overrideText,
      };
    }

    default:
      return null;
  }
}

export function parseAsciiDxf(text: string, fileName: string): CadDocument {
  const pairs = dxfPairs(text);
  const headerVars: Record<string, string | number> = {};
  const layersMap = new Map<string, CadLayer>();
  const entities: CadEntity[] = [];
  const blocks: CadBlockDef[] = [];
  const warnings: string[] = [];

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

  let i = 0;
  let section = '';

  while (i < pairs.length) {
    const p = pairs[i];
    if (p.code === 0 && p.value.toUpperCase() === 'SECTION') {
      const next = pairs[i + 1];
      section = next && next.code === 2 ? next.value.toUpperCase() : '';
      i += 2;
      continue;
    }
    if (p.code === 0 && p.value.toUpperCase() === 'ENDSEC') {
      section = '';
      i += 1;
      continue;
    }

    if (section === 'HEADER') {
      if (p.code === 9) {
        const key = p.value;
        const val = pairs[i + 1];
        if (val && val.code !== 9 && val.code !== 0) {
          const num = Number(val.value);
          headerVars[key] =
            val.code >= 10 && val.code <= 79 && Number.isFinite(num) ? num : val.value;
          i += 2;
          continue;
        }
      }
      i += 1;
      continue;
    }

    if (section === 'TABLES') {
      if (p.code === 0 && p.value.toUpperCase() === 'LAYER') {
        const group: DxfPair[] = [];
        i += 1;
        while (i < pairs.length && pairs[i].code !== 0) {
          group.push(pairs[i]);
          i += 1;
        }
        const name = group.find((g) => g.code === 2)?.value || '';
        if (name) {
          const rawAci = Math.round(toNum(group.find((g) => g.code === 62)?.value, 7));
          const flags = Math.round(toNum(group.find((g) => g.code === 70)?.value, 0));
          const trueCol = group.find((g) => g.code === 420)?.value;
          const color =
            trueCol !== undefined ? trueColorToHex(toNum(trueCol)) || aciToHex(Math.abs(rawAci)) : aciToHex(Math.abs(rawAci));
          const ltRaw = group.find((g) => g.code === 6)?.value;
          const lwRaw = toNum(group.find((g) => g.code === 370)?.value, 25);
          layersMap.set(name, {
            id: `layer-${name}`,
            name,
            color,
            aci: Math.abs(rawAci) || 7,
            visible: rawAci >= 0,
            frozen: (flags & 1) === 1,
            locked: (flags & 4) === 4,
            lineWeight: lwRaw > 0 ? lwRaw / 100 : 0.25,
            lineType: mapLineType(ltRaw),
          });
        }
        continue;
      }
      i += 1;
      continue;
    }

    if (section === 'BLOCKS') {
      if (p.code === 0 && p.value.toUpperCase() === 'BLOCK') {
        const group: DxfPair[] = [];
        i += 1;
        while (i < pairs.length && pairs[i].code !== 0) {
          group.push(pairs[i]);
          i += 1;
        }
        const name = group.find((g) => g.code === 2)?.value || '';
        let entCount = 0;
        while (i < pairs.length && !(pairs[i].code === 0 && pairs[i].value.toUpperCase() === 'ENDBLK')) {
          if (pairs[i].code === 0) entCount += 1;
          i += 1;
        }
        if (name && !name.startsWith('*')) {
          blocks.push({
            name,
            basePoint: {
              x: toNum(group.find((g) => g.code === 10)?.value, 0),
              y: toNum(group.find((g) => g.code === 20)?.value, 0),
            },
            entityCount: entCount,
            description: group.find((g) => g.code === 4)?.value,
          });
        }
        continue;
      }
      i += 1;
      continue;
    }

    if (section === 'ENTITIES' && p.code === 0) {
      const entType = p.value.toUpperCase();
      if (entType === 'EOF') break;

      if (entType === 'POLYLINE') {
        const headGroup: DxfPair[] = [];
        i += 1;
        while (i < pairs.length && pairs[i].code !== 0) {
          headGroup.push(pairs[i]);
          i += 1;
        }
        const verts: CadPoint2D[] = [];
        while (i < pairs.length) {
          if (pairs[i].code === 0 && pairs[i].value.toUpperCase() === 'VERTEX') {
            i += 1;
            let vx = 0;
            let vy = 0;
            while (i < pairs.length && pairs[i].code !== 0) {
              if (pairs[i].code === 10) vx = toNum(pairs[i].value);
              if (pairs[i].code === 20) vy = toNum(pairs[i].value);
              i += 1;
            }
            verts.push({ x: vx, y: vy });
          } else if (pairs[i].code === 0 && pairs[i].value.toUpperCase() === 'SEQEND') {
            i += 1;
            while (i < pairs.length && pairs[i].code !== 0) i += 1;
            break;
          } else {
            break;
          }
        }
        if (verts.length >= 2) {
          const layer = headGroup.find((g) => g.code === 8)?.value || '0';
          const flag = Math.round(toNum(headGroup.find((g) => g.code === 70)?.value, 0));
          const aciRaw = headGroup.find((g) => g.code === 62)?.value;
          const aci = aciRaw !== undefined ? Math.round(toNum(aciRaw, 256)) : undefined;
          entities.push({
            id: makeCadId('ent'),
            type: 'POLYLINE',
            layer,
            aci: aci !== 256 ? aci : undefined,
            color: aci && aci !== 256 ? aciToHex(Math.abs(aci)) : undefined,
            points: verts,
            closed: (flag & 1) === 1,
          });
        }
        continue;
      }

      const group: DxfPair[] = [];
      i += 1;
      while (i < pairs.length && pairs[i].code !== 0) {
        group.push(pairs[i]);
        i += 1;
      }
      const parsed = parseDxfEntityGroup(entType, group);
      if (parsed) {
        entities.push(parsed);
        if (!layersMap.has(parsed.layer)) {
          layersMap.set(parsed.layer, {
            id: `layer-${parsed.layer}`,
            name: parsed.layer,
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
      continue;
    }

    i += 1;
  }

  const insunits = Number(headerVars['$INSUNITS']);
  const units: CadUnits = CAD_INSUNITS_MAP[insunits] ?? 'mm';
  const acadVer = typeof headerVars['$ACADVER'] === 'string' ? headerVars['$ACADVER'] : 'DXF ASCII';
  const now = new Date().toISOString();

  if (entities.length === 0) {
    warnings.push('Nenhuma entidade 2D reconhecida foi encontrada no arquivo DXF.');
  }

  return {
    id: makeCadId('doc'),
    name: fileName.replace(/\.(dxf|dwg)$/i, '') || 'Desenho DXF',
    format: 'DXF',
    version: acadVer,
    units,
    sourceEngine: 'dxf-js',
    createdAt: now,
    updatedAt: now,
    layers: Array.from(layersMap.values()),
    entities,
    blocks,
    warnings,
    headerVars,
  };
}
