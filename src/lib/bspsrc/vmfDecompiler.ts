/**
 * Pure TypeScript Valve Map Format (.vmf) decompiler inspired by ata4/bspsrc.
 * Reconstructs world solids, brush entities, point entities, static props (sprp),
 * entity I/O connections, UV axes from texinfo, and generates a detailed BSPSRC log.
 */

import {
  type BspBrush,
  type BspEntity,
  type BspPlane,
  type ParsedBsp,
  SURF_HINT,
  SURF_NODRAW,
  SURF_SKIP,
  SURF_TRIGGER,
} from './bspParser';

export interface BspSrcOptions {
  writeWorldBrushes: boolean;
  writeBrushEntities: boolean;
  writePointEntities: boolean;
  writeStaticProps: boolean;
  writeOutputs: boolean;
  skipBevels: boolean;
  skipHintSkip: boolean;
  skipNodraw: boolean;
  skipTriggers: boolean;
  fallbackMaterial: string;
  targetGame: string;
  addDecompHeaderComment: boolean;
}

export const DEFAULT_BSPSRC_OPTIONS: BspSrcOptions = {
  writeWorldBrushes: true,
  writeBrushEntities: true,
  writePointEntities: true,
  writeStaticProps: true,
  writeOutputs: true,
  skipBevels: true,
  skipHintSkip: false,
  skipNodraw: false,
  skipTriggers: false,
  fallbackMaterial: 'DEV/DEV_MEASUREGENERIC01',
  targetGame: 'Team Fortress 2 / Source 2013',
  addDecompHeaderComment: true,
};

export interface DecompileLogEntry {
  level: 'info' | 'warning' | 'error';
  message: string;
}

export interface DecompileResult {
  vmf: string;
  logs: DecompileLogEntry[];
  stats: {
    worldBrushesWritten: number;
    pointEntitiesWritten: number;
    brushEntitiesWritten: number;
    staticPropsWritten: number;
    outputsWritten: number;
    durationMs: number;
  };
}

type Vec3 = [number, number, number];

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.abs(n - Math.round(n)) < 0.0005 ? Math.round(n) : Number(n.toFixed(3));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

/**
 * Generates 3 non-collinear points on a plane with clockwise winding as expected
 * by Valve Hammer Editor's `.vmf` `plane` field.
 */
function buildPlaneTriplet(plane: BspPlane): [Vec3, Vec3, Vec3] {
  const n = normalize(plane.normal);
  const center: Vec3 = [n[0] * plane.dist, n[1] * plane.dist, n[2] * plane.dist];
  const refUp: Vec3 = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const u = normalize(cross(refUp, n));
  const v = normalize(cross(n, u));
  const spread = 64;

  const p0: Vec3 = [center[0] - u[0] * spread - v[0] * spread, center[1] - u[1] * spread - v[1] * spread, center[2] - u[2] * spread - v[2] * spread];
  const p1: Vec3 = [center[0] + u[0] * spread - v[0] * spread, center[1] + u[1] * spread - v[1] * spread, center[2] + u[2] * spread - v[2] * spread];
  const p2: Vec3 = [center[0] + v[0] * spread, center[1] + v[1] * spread, center[2] + v[2] * spread];

  // Ensure (p1 - p0) x (p2 - p0) faces opposite to outward normal (Hammer CW rule)
  const e1: Vec3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e2: Vec3 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  if (dot(cross(e1, e2), n) > 0) {
    return [p0, p2, p1];
  }
  return [p0, p1, p2];
}

function escapeVmfValue(val: string): string {
  return val.replace(/[\r\n\0]+/g, ' ').replace(/"/g, "'");
}

function makeAxisString(vec: [number, number, number, number], scale = 0.25): string {
  return `[${fmtNum(vec[0])} ${fmtNum(vec[1])} ${fmtNum(vec[2])} ${fmtNum(vec[3])}] ${fmtNum(scale)}`;
}

function buildBoxSolidLines(
  solidId: number,
  nextSideId: () => number,
  mins: Vec3,
  maxs: Vec3,
  material: string
): string[] {
  const [x0, y0, z0] = mins;
  const [x1, y1, z1] = maxs;
  const faces: Array<{ pts: [Vec3, Vec3, Vec3]; u: string; v: string }> = [
    { pts: [[x0, y1, z1], [x1, y1, z1], [x1, y0, z1]], u: '[1 0 0 0] 0.25', v: '[0 -1 0 0] 0.25' }, // top
    { pts: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0]], u: '[1 0 0 0] 0.25', v: '[0 -1 0 0] 0.25' }, // bottom
    { pts: [[x0, y1, z1], [x0, y0, z1], [x0, y0, z0]], u: '[0 1 0 0] 0.25', v: '[0 0 -1 0] 0.25' }, // left
    { pts: [[x1, y1, z0], [x1, y0, z0], [x1, y0, z1]], u: '[0 1 0 0] 0.25', v: '[0 0 -1 0] 0.25' }, // right
    { pts: [[x1, y1, z1], [x0, y1, z1], [x0, y1, z0]], u: '[1 0 0 0] 0.25', v: '[0 0 -1 0] 0.25' }, // back
    { pts: [[x1, y0, z0], [x0, y0, z0], [x0, y0, z1]], u: '[1 0 0 0] 0.25', v: '[0 0 -1 0] 0.25' }, // front
  ];

  const lines: string[] = ['\tsolid', '\t{', `\t\t"id" "${solidId}"`];
  for (const f of faces) {
    const pStr = f.pts.map((p) => `(${fmtNum(p[0])} ${fmtNum(p[1])} ${fmtNum(p[2])})`).join(' ');
    lines.push(
      '\t\tside',
      '\t\t{',
      `\t\t\t"id" "${nextSideId()}"`,
      `\t\t\t"plane" "${pStr}"`,
      `\t\t\t"material" "${escapeVmfValue(material)}"`,
      `\t\t\t"uaxis" "${f.u}"`,
      `\t\t\t"vaxis" "${f.v}"`,
      '\t\t\t"rotation" "0"',
      '\t\t\t"lightmapscale" "16"',
      '\t\t\t"smoothing_groups" "0"',
      '\t\t}'
    );
  }
  lines.push('\t}');
  return lines;
}

function buildBrushSolidLines(
  bsp: ParsedBsp,
  brush: BspBrush,
  solidId: number,
  nextSideId: () => number,
  opts: BspSrcOptions
): string[] | null {
  const sideLines: string[] = [];
  const end = Math.min(bsp.brushSides.length, brush.firstSide + brush.numSides);

  for (let i = Math.max(0, brush.firstSide); i < end; i++) {
    const bs = bsp.brushSides[i];
    if (opts.skipBevels && bs.bevel !== 0) continue;
    const plane = bsp.planes[bs.planeNum];
    if (!plane) continue;

    let material = opts.fallbackMaterial;
    let uaxis = '[1 0 0 0] 0.25';
    let vaxis = '[0 -1 0 0] 0.25';

    if (bs.texInfo >= 0 && bs.texInfo < bsp.texInfo.length) {
      const ti = bsp.texInfo[bs.texInfo];
      if (opts.skipHintSkip && (ti.flags & (SURF_HINT | SURF_SKIP)) !== 0) return null;
      if (opts.skipNodraw && (ti.flags & SURF_NODRAW) !== 0) continue;
      if (opts.skipTriggers && (ti.flags & SURF_TRIGGER) !== 0) return null;
      const td = bsp.texData[ti.texdata];
      if (td?.name) material = td.name;
      uaxis = makeAxisString(ti.textureVecs[0], 0.25);
      vaxis = makeAxisString(ti.textureVecs[1], 0.25);
    }

    const pts = buildPlaneTriplet(plane);
    const pStr = pts.map((p) => `(${fmtNum(p[0])} ${fmtNum(p[1])} ${fmtNum(p[2])})`).join(' ');
    sideLines.push(
      '\t\tside',
      '\t\t{',
      `\t\t\t"id" "${nextSideId()}"`,
      `\t\t\t"plane" "${pStr}"`,
      `\t\t\t"material" "${escapeVmfValue(material)}"`,
      `\t\t\t"uaxis" "${uaxis}"`,
      `\t\t\t"vaxis" "${vaxis}"`,
      '\t\t\t"rotation" "0"',
      '\t\t\t"lightmapscale" "16"',
      '\t\t\t"smoothing_groups" "0"',
      '\t\t}'
    );
  }

  // A valid convex brush needs at least 4 sides
  if (sideLines.length < 4 * 12) {
    return null;
  }

  return ['\tsolid', '\t{', `\t\t"id" "${solidId}"`, ...sideLines, '\t}'];
}

function appendEntityOutputs(lines: string[], entity: BspEntity): number {
  if (entity.outputs.length === 0) return 0;
  lines.push('\tconnections', '\t{');
  for (const out of entity.outputs) {
    lines.push(`\t\t"${escapeVmfValue(out.name)}" "${escapeVmfValue(out.value)}"`);
  }
  lines.push('\t}');
  return entity.outputs.length;
}

export function decompileBspToVmf(
  bsp: ParsedBsp,
  opts: BspSrcOptions = DEFAULT_BSPSRC_OPTIONS
): DecompileResult {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const logs: DecompileLogEntry[] = [
    { level: 'info', message: `BSPSource (TypeScript) iniciando descompilação de "${bsp.fileName}"` },
    { level: 'info', message: `Formato VBSP v${bsp.version} · Revisão ${bsp.mapRevision} · Jogo estimado: ${bsp.detectedGameHint}` },
  ];

  for (const alert of bsp.protectionAlerts) {
    logs.push({ level: alert.severity, message: `[${alert.code}] ${alert.message}` });
  }

  let nextIdVal = 1;
  const nextId = () => {
    const id = nextIdVal;
    nextIdVal += 1;
    return id;
  };

  let worldBrushesWritten = 0;
  let pointEntitiesWritten = 0;
  let brushEntitiesWritten = 0;
  let staticPropsWritten = 0;
  let outputsWritten = 0;

  const lines: string[] = [];

  if (opts.addDecompHeaderComment) {
    lines.push(
      `// Decompilado por BSPSRC (WazzimaGiygg Core · TypeScript) a partir de ${bsp.fileName}`,
      `// VBSP v${bsp.version} | Rev ${bsp.mapRevision} | Jogo alvo: ${opts.targetGame}`
    );
  }

  lines.push(
    'versioninfo',
    '{',
    '\t"editorversion" "400"',
    '\t"editorbuild" "8869"',
    `\t"mapversion" "${Math.max(1, bsp.mapRevision)}"`,
    '\t"formatversion" "100"',
    '\t"prefab" "0"',
    '}',
    'visgroups',
    '{',
    '}',
    'viewsettings',
    '{',
    '\t"bSnapToGrid" "1"',
    '\t"bShowGrid" "1"',
    '\t"bShowLogicalGrid" "0"',
    '\t"nGridSpacing" "64"',
    '\t"bShow3DGrid" "0"',
    '}'
  );

  // Worldspawn block
  const worldspawn = bsp.entities.find((e) => e.classname === 'worldspawn');
  lines.push('world', '{', `\t"id" "${nextId()}"`, '\t"classname" "worldspawn"');
  if (worldspawn) {
    for (const [k, v] of Object.entries(worldspawn.properties)) {
      if (k === 'classname' || k === 'id') continue;
      lines.push(`\t"${escapeVmfValue(k)}" "${escapeVmfValue(v)}"`);
    }
  } else {
    lines.push('\t"mapversion" "1"', '\t"skyname" "sky_day01_01"');
  }

  if (opts.writeWorldBrushes) {
    for (const brush of bsp.brushes) {
      const solidLines = buildBrushSolidLines(bsp, brush, nextId(), nextId, opts);
      if (solidLines) {
        lines.push(...solidLines);
        worldBrushesWritten += 1;
      }
    }
    logs.push({
      level: 'info',
      message: `${worldBrushesWritten} brush(es) de mundo reconstruído(s) (de ${bsp.brushes.length} no lump).`,
    });
  }
  lines.push('}');

  // Point & brush entities
  for (const entity of bsp.entities) {
    if (entity.classname === 'worldspawn') continue;
    if (entity.classname.toLowerCase() === 'info_no_decomp') {
      logs.push({ level: 'warning', message: 'Ignorada entidade de proteção info_no_decomp.' });
      continue;
    }

    const isBrushEntity = entity.modelIndex !== null;
    if (isBrushEntity && !opts.writeBrushEntities) continue;
    if (!isBrushEntity && !opts.writePointEntities) continue;

    lines.push('entity', '{', `\t"id" "${nextId()}"`, `\t"classname" "${escapeVmfValue(entity.classname)}"`);
    for (const [k, v] of Object.entries(entity.properties)) {
      if (k === 'classname' || k === 'id' || (isBrushEntity && k === 'model')) continue;
      lines.push(`\t"${escapeVmfValue(k)}" "${escapeVmfValue(v)}"`);
    }

    if (opts.writeOutputs) {
      outputsWritten += appendEntityOutputs(lines, entity);
    }

    if (isBrushEntity && entity.modelIndex !== null) {
      const model = bsp.models[entity.modelIndex];
      if (model) {
        const ox = entity.origin?.[0] ?? 0;
        const oy = entity.origin?.[1] ?? 0;
        const oz = entity.origin?.[2] ?? 0;
        const mins: Vec3 = [model.mins[0] + ox, model.mins[1] + oy, model.mins[2] + oz];
        const maxs: Vec3 = [model.maxs[0] + ox, model.maxs[1] + oy, model.maxs[2] + oz];
        const triggerMat = /trigger/i.test(entity.classname)
          ? 'TOOLS/TOOLSTRIGGER'
          : opts.fallbackMaterial;
        lines.push(...buildBoxSolidLines(nextId(), nextId, mins, maxs, triggerMat));
      }
      brushEntitiesWritten += 1;
    } else {
      pointEntitiesWritten += 1;
    }

    lines.push('}');
  }

  // Static props from LUMP_GAME_LUMP ('sprp')
  if (opts.writeStaticProps && bsp.staticProps.length > 0) {
    for (const prop of bsp.staticProps) {
      lines.push(
        'entity',
        '{',
        `\t"id" "${nextId()}"`,
        '\t"classname" "prop_static"',
        `\t"model" "${escapeVmfValue(prop.model)}"`,
        `\t"origin" "${fmtNum(prop.origin[0])} ${fmtNum(prop.origin[1])} ${fmtNum(prop.origin[2])}"`,
        `\t"angles" "${fmtNum(prop.angles[0])} ${fmtNum(prop.angles[1])} ${fmtNum(prop.angles[2])}"`,
        `\t"skin" "${prop.skin}"`,
        `\t"solid" "${prop.solid}"`,
        '}'
      );
      staticPropsWritten += 1;
    }
    logs.push({
      level: 'info',
      message: `${staticPropsWritten} prop_static restaurado(s) do LUMP_GAME_LUMP (sprp).`,
    });
  }

  lines.push(
    'cameras',
    '{',
    '\t"activecamera" "-1"',
    '}',
    'cordon',
    '{',
    '\t"mins" "(-1024 -1024 -1024)"',
    '\t"maxs" "(1024 1024 1024)"',
    '\t"active" "0"',
    '}',
    ''
  );

  const endedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const durationMs = Math.max(1, Math.round(endedAt - startedAt));

  logs.push({
    level: 'info',
    message: `Descompilação concluída em ${durationMs}ms: ${worldBrushesWritten} brushes, ${brushEntitiesWritten} brush entities, ${pointEntitiesWritten} point entities, ${staticPropsWritten} prop_static, ${outputsWritten} conexões I/O.`,
  });

  return {
    vmf: lines.join('\n'),
    logs,
    stats: {
      worldBrushesWritten,
      pointEntitiesWritten,
      brushEntitiesWritten,
      staticPropsWritten,
      outputsWritten,
      durationMs,
    },
  };
}
