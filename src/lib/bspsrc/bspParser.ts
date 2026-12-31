/**
 * Zero-dependency Source Engine VBSP (.bsp) binary parser & analyzer
 * inspired by ata4/bspsrc (BSPSource).
 * Reads header, 64 lumps, entities, planes, texdata, texture names, texinfo,
 * models, brushes, brushsides, overlays, game lump static props (sprp),
 * embedded pakfile ZIP directory, and runs anti-decompilation heuristics.
 */

export const VBSP_MAGIC = 0x50534256; // "VBSP" LE
export const BSP_HEADER_SIZE = 1036; // 4 + 4 + 64*16 + 4
export const BSP_LUMP_COUNT = 64;

export const BSP_LUMPS = {
  ENTITIES: 0,
  PLANES: 1,
  TEXDATA: 2,
  VERTEXES: 3,
  VISIBILITY: 4,
  NODES: 5,
  TEXINFO: 6,
  FACES: 7,
  LIGHTING: 8,
  OCCLUSION: 9,
  LEAFS: 10,
  FACEIDS: 11,
  EDGES: 12,
  SURFEDGES: 13,
  MODELS: 14,
  WORLDLIGHTS: 15,
  LEAFFACES: 16,
  LEAFBRUSHES: 17,
  BRUSHES: 18,
  BRUSHSIDES: 19,
  AREAS: 20,
  AREAPORTALS: 21,
  PROPCOLLISION: 22,
  PROPHULLS: 23,
  PROPHULLVERTS: 24,
  PROPTRIS: 25,
  DISPINFO: 26,
  ORIGINALFACES: 27,
  PHYSDISP: 28,
  PHYSCOLLIDE: 29,
  VERTNORMALS: 30,
  VERTNORMALINDICES: 31,
  DISP_LIGHTMAP_ALPHAS: 32,
  DISP_VERTS: 33,
  DISP_LIGHTMAP_SAMPLE_POSITIONS: 34,
  GAME_LUMP: 35,
  LEAFWATERDATA: 36,
  PRIMITIVES: 37,
  PRIMVERTS: 38,
  PRIMINDICES: 39,
  PAKFILE: 40,
  CLIPPORTALVERTS: 41,
  CUBEMAPS: 42,
  TEXDATA_STRING_DATA: 43,
  TEXDATA_STRING_TABLE: 44,
  OVERLAYS: 45,
  LEAFMINDISTTOWATER: 46,
  FACE_MACRO_TEXTURE_INFO: 47,
  DISP_TRIS: 48,
  PROP_BLOB: 49,
  WATEROVERLAYS: 50,
  LEAF_AMBIENT_INDEX_HDR: 51,
  LEAF_AMBIENT_INDEX: 52,
  LIGHTING_HDR: 53,
  WORLDLIGHTS_HDR: 54,
  LEAF_AMBIENT_LIGHTING_HDR: 55,
  LEAF_AMBIENT_LIGHTING: 56,
  XZIPPAKFILE: 57,
  FACES_HDR: 58,
  MAP_FLAGS: 59,
  OVERLAY_FADES: 60,
  OVERLAY_SYSTEM_LEVELS: 61,
  PHYSLEVEL: 62,
  DISP_MULTIBLEND: 63,
} as const;

export const BSP_LUMP_NAMES: Record<number, string> = {
  0: 'ENTITIES',
  1: 'PLANES',
  2: 'TEXDATA',
  3: 'VERTEXES',
  4: 'VISIBILITY',
  5: 'NODES',
  6: 'TEXINFO',
  7: 'FACES',
  8: 'LIGHTING',
  9: 'OCCLUSION',
  10: 'LEAFS',
  11: 'FACEIDS',
  12: 'EDGES',
  13: 'SURFEDGES',
  14: 'MODELS',
  15: 'WORLDLIGHTS',
  16: 'LEAFFACES',
  17: 'LEAFBRUSHES',
  18: 'BRUSHES',
  19: 'BRUSHSIDES',
  20: 'AREAS',
  21: 'AREAPORTALS',
  22: 'PROPCOLLISION',
  23: 'PROPHULLS',
  24: 'PROPHULLVERTS',
  25: 'PROPTRIS',
  26: 'DISPINFO',
  27: 'ORIGINALFACES',
  28: 'PHYSDISP',
  29: 'PHYSCOLLIDE',
  30: 'VERTNORMALS',
  31: 'VERTNORMALINDICES',
  32: 'DISP_LIGHTMAP_ALPHAS',
  33: 'DISP_VERTS',
  34: 'DISP_LIGHTMAP_SAMPLE_POSITIONS',
  35: 'GAME_LUMP',
  36: 'LEAFWATERDATA',
  37: 'PRIMITIVES',
  38: 'PRIMVERTS',
  39: 'PRIMINDICES',
  40: 'PAKFILE',
  41: 'CLIPPORTALVERTS',
  42: 'CUBEMAPS',
  43: 'TEXDATA_STRING_DATA',
  44: 'TEXDATA_STRING_TABLE',
  45: 'OVERLAYS',
  46: 'LEAFMINDISTTOWATER',
  47: 'FACE_MACRO_TEXTURE_INFO',
  48: 'DISP_TRIS',
  49: 'PROP_BLOB',
  50: 'WATEROVERLAYS',
  51: 'LEAF_AMBIENT_INDEX_HDR',
  52: 'LEAF_AMBIENT_INDEX',
  53: 'LIGHTING_HDR',
  54: 'WORLDLIGHTS_HDR',
  55: 'LEAF_AMBIENT_LIGHTING_HDR',
  56: 'LEAF_AMBIENT_LIGHTING',
  57: 'XZIPPAKFILE',
  58: 'FACES_HDR',
  59: 'MAP_FLAGS',
  60: 'OVERLAY_FADES',
  61: 'OVERLAY_SYSTEM_LEVELS',
  62: 'PHYSLEVEL',
  63: 'DISP_MULTIBLEND',
};

export const CONTENTS_SOLID = 0x1;
export const CONTENTS_WINDOW = 0x2;
export const CONTENTS_GRATE = 0x8;
export const CONTENTS_WATER = 0x20;
export const CONTENTS_TRANSLUCENT = 0x10000000;
export const CONTENTS_DETAIL = 0x8000000;

export const SURF_LIGHT = 0x0001;
export const SURF_SKY2D = 0x0002;
export const SURF_SKY = 0x0004;
export const SURF_NODRAW = 0x0080;
export const SURF_HINT = 0x0100;
export const SURF_SKIP = 0x0200;
export const SURF_TRIGGER = 0x0040;

export interface BspLumpDirEntry {
  index: number;
  name: string;
  offset: number;
  length: number;
  version: number;
  fourCC: string;
}

export interface BspPlane {
  normal: [number, number, number];
  dist: number;
  type: number;
}

export interface BspTexData {
  reflectivity: [number, number, number];
  nameStringTableId: number;
  name: string;
  width: number;
  height: number;
  viewWidth: number;
  viewHeight: number;
}

export interface BspTexInfo {
  textureVecs: [[number, number, number, number], [number, number, number, number]];
  lightmapVecs: [[number, number, number, number], [number, number, number, number]];
  flags: number;
  texdata: number;
}

export interface BspBrush {
  index: number;
  firstSide: number;
  numSides: number;
  contents: number;
}

export interface BspBrushSide {
  planeNum: number;
  texInfo: number;
  dispInfo: number;
  bevel: number;
}

export interface BspModel {
  index: number;
  mins: [number, number, number];
  maxs: [number, number, number];
  origin: [number, number, number];
  headNode: number;
  firstFace: number;
  numFaces: number;
}

export interface BspEntity {
  index: number;
  classname: string;
  properties: Record<string, string>;
  outputs: Array<{ name: string; value: string }>;
  origin: [number, number, number] | null;
  modelIndex: number | null;
}

export interface BspStaticPropEntry {
  model: string;
  origin: [number, number, number];
  angles: [number, number, number];
  skin: number;
  solid: number;
}

export interface BspPakFileEntry {
  name: string;
  method: number; // 0 = STORE, 8 = DEFLATE
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

export interface BspProtectionAlert {
  severity: 'info' | 'warning' | 'error';
  code: string;
  message: string;
}

export interface ParsedBsp {
  fileName: string;
  byteLength: number;
  version: number;
  mapRevision: number;
  lumps: BspLumpDirEntry[];
  rawEntityText: string;
  entities: BspEntity[];
  planes: BspPlane[];
  texData: BspTexData[];
  texInfo: BspTexInfo[];
  brushes: BspBrush[];
  brushSides: BspBrushSide[];
  models: BspModel[];
  staticPropModels: string[];
  staticProps: BspStaticPropEntry[];
  overlayCount: number;
  pakFileBytes: Uint8Array | null;
  pakEntries: BspPakFileEntry[];
  protectionAlerts: BspProtectionAlert[];
  detectedGameHint: string;
}

const TEXT_DECODER = new TextDecoder('utf-8', { fatal: false });
const TEXT_ENCODER = new TextEncoder();

function readCString(bytes: Uint8Array, start: number, maxLen: number): string {
  const end = Math.min(bytes.byteLength, start + maxLen);
  let cursor = start;
  while (cursor < end && bytes[cursor] !== 0) {
    cursor += 1;
  }
  return TEXT_DECODER.decode(bytes.subarray(start, cursor));
}

function isInside(bytes: Uint8Array, offset: number, length: number): boolean {
  return offset >= 0 && length >= 0 && offset + length <= bytes.byteLength;
}

export function parseEntityLump(rawText: string): BspEntity[] {
  const entities: BspEntity[] = [];
  let idx = 0;
  let cursor = 0;
  const len = rawText.length;

  while (cursor < len) {
    const openBrace = rawText.indexOf('{', cursor);
    if (openBrace < 0) break;
    const closeBrace = rawText.indexOf('}', openBrace + 1);
    if (closeBrace < 0) break;

    const block = rawText.slice(openBrace + 1, closeBrace);
    const properties: Record<string, string> = {};
    const outputs: Array<{ name: string; value: string }> = [];

    const pairRe = /"([^"]*)"\s+"([^"]*)"/g;
    let match: RegExpExecArray | null;
    while ((match = pairRe.exec(block)) !== null) {
      const k = match[1];
      const v = match[2];
      // Source Engine entity outputs are delimited by ESC (0x1B) or comma in modern formats
      if (/^On[A-Z]/.test(k) && (v.includes('\x1b') || v.includes(','))) {
        outputs.push({ name: k, value: v.replace(/\x1b/g, ',') });
      } else {
        properties[k] = v;
      }
    }

    let origin: [number, number, number] | null = null;
    if (properties.origin) {
      const parts = properties.origin.trim().split(/\s+/).map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) {
        origin = [parts[0], parts[1], parts[2]];
      }
    }

    let modelIndex: number | null = null;
    if (properties.model && /^\*\d+$/.test(properties.model.trim())) {
      modelIndex = parseInt(properties.model.trim().slice(1), 10);
    }

    if (properties.classname || Object.keys(properties).length > 0) {
      entities.push({
        index: idx,
        classname: properties.classname || 'unknown',
        properties,
        outputs,
        origin,
        modelIndex,
      });
      idx += 1;
    }

    cursor = closeBrace + 1;
  }

  return entities;
}

function parseZipDirectory(zipBytes: Uint8Array): BspPakFileEntry[] {
  if (zipBytes.byteLength < 22) return [];
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);

  // Locate End of Central Directory (PK\x05\x06) scanning backward up to 65KB
  const minPos = Math.max(0, zipBytes.byteLength - 65557);
  let eocdOffset = -1;
  for (let i = zipBytes.byteLength - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return [];

  const totalEntries = Math.min(view.getUint16(eocdOffset + 10, true), 4096);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (cdOffset >= zipBytes.byteLength) return [];

  const entries: BspPakFileEntry[] = [];
  let pos = cdOffset;
  for (let i = 0; i < totalEntries && pos + 46 <= zipBytes.byteLength; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);

    if (pos + 46 + nameLen > zipBytes.byteLength) break;
    const name = TEXT_DECODER.decode(zipBytes.subarray(pos + 46, pos + 46 + nameLen));
    entries.push({ name, method, compressedSize, uncompressedSize, localHeaderOffset });
    pos += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

/** Extracts an entry from the pakfile ZIP if stored uncompressed (method 0). */
export function extractPakFileEntry(
  zipBytes: Uint8Array,
  entry: BspPakFileEntry
): Uint8Array | null {
  if (entry.method !== 0) return null; // DEFLATE entries can be downloaded via full pakfile.zip
  if (entry.localHeaderOffset + 30 > zipBytes.byteLength) return null;
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  if (view.getUint32(entry.localHeaderOffset, true) !== 0x04034b50) return null;
  const nameLen = view.getUint16(entry.localHeaderOffset + 26, true);
  const extraLen = view.getUint16(entry.localHeaderOffset + 28, true);
  const dataStart = entry.localHeaderOffset + 30 + nameLen + extraLen;
  const dataEnd = dataStart + entry.uncompressedSize;
  if (dataEnd > zipBytes.byteLength) return null;
  return zipBytes.slice(dataStart, dataEnd);
}

function parseGameLumpStaticProps(
  bytes: Uint8Array,
  lumpOffset: number,
  lumpLength: number
): { dict: string[]; props: BspStaticPropEntry[] } {
  if (lumpLength < 4 || !isInside(bytes, lumpOffset, lumpLength)) {
    return { dict: [], props: [] };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = Math.min(view.getInt32(lumpOffset, true), 64);
  if (count <= 0) return { dict: [], props: [] };

  let cursor = lumpOffset + 4;
  for (let i = 0; i < count && cursor + 16 <= lumpOffset + lumpLength; i++) {
    const id = view.getUint32(cursor, true);
    const glVersion = view.getUint16(cursor + 6, true);
    const fileOfs = view.getInt32(cursor + 8, true);
    const fileLen = view.getInt32(cursor + 12, true);
    cursor += 16;

    // 'sprp' little-endian is 0x73707270
    if (id === 0x73707270 && fileLen >= 12 && isInside(bytes, fileOfs, fileLen)) {
      let p = fileOfs;
      const end = fileOfs + fileLen;
      const dictEntries = Math.min(Math.max(0, view.getInt32(p, true)), 4096);
      p += 4;
      const dict: string[] = [];
      for (let d = 0; d < dictEntries && p + 128 <= end; d++) {
        const modelName = readCString(bytes, p, 128).trim();
        dict.push(modelName);
        p += 128;
      }
      if (p + 4 > end) return { dict, props: [] };
      const leafEntries = Math.max(0, view.getInt32(p, true));
      p += 4 + leafEntries * 2;
      if (p + 4 > end) return { dict, props: [] };

      const propCount = Math.min(Math.max(0, view.getInt32(p, true)), 4096);
      p += 4;
      const remaining = end - p;
      const entryStride = propCount > 0 ? Math.floor(remaining / propCount) : 0;
      const props: BspStaticPropEntry[] = [];

      if (entryStride >= 32) {
        for (let k = 0; k < propCount && p + entryStride <= end; k++) {
          const ox = view.getFloat32(p, true);
          const oy = view.getFloat32(p + 4, true);
          const oz = view.getFloat32(p + 8, true);
          const ax = view.getFloat32(p + 12, true);
          const ay = view.getFloat32(p + 16, true);
          const az = view.getFloat32(p + 20, true);
          const propTypeIdx = view.getUint16(p + 24, true);
          const solid = glVersion >= 4 ? bytes[p + 30] : 6;
          const skin = glVersion >= 4 ? view.getInt32(p + 32 <= entryStride ? p + 32 : p + 28, true) : 0;
          const model = dict[propTypeIdx] ?? `models/prop_${propTypeIdx}.mdl`;
          if (Number.isFinite(ox) && Number.isFinite(oy) && Number.isFinite(oz)) {
            props.push({
              model,
              origin: [ox, oy, oz],
              angles: [ax, ay, az],
              skin: Number.isFinite(skin) ? skin : 0,
              solid,
            });
          }
          p += entryStride;
        }
      }
      return { dict, props };
    }
  }

  return { dict: [], props: [] };
}

function detectGameHint(entities: BspEntity[], texData: BspTexData[], version: number): string {
  const classes = new Set(entities.map((e) => e.classname.toLowerCase()));
  if (classes.has('tf_gamerules') || classes.has('info_player_teamspawn') || classes.has('item_teamflag')) {
    return 'Team Fortress 2';
  }
  if (classes.has('prop_portal') || classes.has('trigger_portal_cleanser') || classes.has('prop_weighted_cube')) {
    return version >= 21 ? 'Portal 2' : 'Portal';
  }
  if (classes.has('info_player_terrorist') || classes.has('info_player_counterterrorist') || classes.has('func_bomb_target')) {
    return version >= 21 ? 'Counter-Strike: Global Offensive' : 'Counter-Strike: Source';
  }
  if (classes.has('info_survivor_position') || classes.has('trigger_finale')) {
    return 'Left 4 Dead / L4D2';
  }
  if (classes.has('info_player_combine') || classes.has('info_player_rebel')) {
    return 'Half-Life 2: Deathmatch';
  }
  if (texData.some((t) => t.name.toLowerCase().includes('gm_'))) {
    return "Garry's Mod";
  }
  if (version === 19 || version === 20) return 'Half-Life 2 / Source 2013';
  return `Source Engine (VBSP v${version})`;
}

export function parseBsp(input: Uint8Array, fileName = 'mapa.bsp'): ParsedBsp {
  if (input.byteLength < BSP_HEADER_SIZE) {
    throw new Error(`Arquivo BSP inválido ou truncado (${input.byteLength} bytes < ${BSP_HEADER_SIZE} bytes).`);
  }
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const ident = view.getUint32(0, true);
  if (ident !== VBSP_MAGIC) {
    const tag = readCString(input, 0, 4);
    throw new Error(`Assinatura inválida ("${tag}"): esperado cabeçalho VBSP do Source Engine.`);
  }

  const version = view.getInt32(4, true);
  const protectionAlerts: BspProtectionAlert[] = [];

  if (version < 17 || version > 27) {
    protectionAlerts.push({
      severity: 'warning',
      code: 'UNUSUAL_VERSION',
      message: `Versão VBSP incomum (${version}). Alguns lumps podem ter layout diferente.`,
    });
  }

  const lumps: BspLumpDirEntry[] = [];
  for (let i = 0; i < BSP_LUMP_COUNT; i++) {
    const base = 8 + i * 16;
    const offset = view.getInt32(base, true);
    const length = view.getInt32(base + 4, true);
    const lVer = view.getInt32(base + 8, true);
    const fourCC = String.fromCharCode(
      input[base + 12],
      input[base + 13],
      input[base + 14],
      input[base + 15]
    ).replace(/\0/g, '');
    lumps.push({
      index: i,
      name: BSP_LUMP_NAMES[i] ?? `LUMP_${i}`,
      offset,
      length,
      version: lVer,
      fourCC,
    });
    if (length > 0 && !isInside(input, offset, length)) {
      protectionAlerts.push({
        severity: 'error',
        code: 'INVALID_LUMP_BOUNDS',
        message: `Lump ${BSP_LUMP_NAMES[i] ?? i} aponta fora do arquivo (possível corrupção ou proteção anti-decomp).`,
      });
    }
  }

  const mapRevision = view.getInt32(8 + BSP_LUMP_COUNT * 16, true);

  // 0: ENTITIES
  const entLump = lumps[BSP_LUMPS.ENTITIES];
  const rawEntityText =
    entLump.length > 0 && isInside(input, entLump.offset, entLump.length)
      ? TEXT_DECODER.decode(input.subarray(entLump.offset, entLump.offset + entLump.length)).replace(/\0+$/, '')
      : '';
  const entities = parseEntityLump(rawEntityText);

  // 1: PLANES (20B each)
  const planes: BspPlane[] = [];
  const planeLump = lumps[BSP_LUMPS.PLANES];
  if (planeLump.length >= 20 && isInside(input, planeLump.offset, planeLump.length)) {
    const count = Math.min(Math.floor(planeLump.length / 20), 65536);
    for (let i = 0; i < count; i++) {
      const p = planeLump.offset + i * 20;
      planes.push({
        normal: [view.getFloat32(p, true), view.getFloat32(p + 4, true), view.getFloat32(p + 8, true)],
        dist: view.getFloat32(p + 12, true),
        type: view.getInt32(p + 16, true),
      });
    }
  }

  // 43 & 44: TEXDATA_STRING_DATA + TEXDATA_STRING_TABLE
  const strDataLump = lumps[BSP_LUMPS.TEXDATA_STRING_DATA];
  const strTableLump = lumps[BSP_LUMPS.TEXDATA_STRING_TABLE];
  const texNames: string[] = [];
  if (
    strDataLump.length > 0 &&
    strTableLump.length >= 4 &&
    isInside(input, strDataLump.offset, strDataLump.length) &&
    isInside(input, strTableLump.offset, strTableLump.length)
  ) {
    const count = Math.min(Math.floor(strTableLump.length / 4), 16384);
    for (let i = 0; i < count; i++) {
      const relOfs = view.getInt32(strTableLump.offset + i * 4, true);
      if (relOfs >= 0 && relOfs < strDataLump.length) {
        texNames.push(readCString(input, strDataLump.offset + relOfs, strDataLump.length - relOfs));
      } else {
        texNames.push('');
      }
    }
  }

  // 2: TEXDATA (32B each)
  const texData: BspTexData[] = [];
  const tdLump = lumps[BSP_LUMPS.TEXDATA];
  if (tdLump.length >= 32 && isInside(input, tdLump.offset, tdLump.length)) {
    const count = Math.min(Math.floor(tdLump.length / 32), 16384);
    for (let i = 0; i < count; i++) {
      const p = tdLump.offset + i * 32;
      const nameId = view.getInt32(p + 12, true);
      texData.push({
        reflectivity: [view.getFloat32(p, true), view.getFloat32(p + 4, true), view.getFloat32(p + 8, true)],
        nameStringTableId: nameId,
        name: texNames[nameId] || `unknown_tex_${nameId}`,
        width: view.getInt32(p + 16, true),
        height: view.getInt32(p + 20, true),
        viewWidth: view.getInt32(p + 24, true),
        viewHeight: view.getInt32(p + 28, true),
      });
    }
  }

  // 6: TEXINFO (72B each)
  const texInfo: BspTexInfo[] = [];
  const tiLump = lumps[BSP_LUMPS.TEXINFO];
  if (tiLump.length >= 72 && isInside(input, tiLump.offset, tiLump.length)) {
    const count = Math.min(Math.floor(tiLump.length / 72), 65536);
    for (let i = 0; i < count; i++) {
      const p = tiLump.offset + i * 72;
      texInfo.push({
        textureVecs: [
          [view.getFloat32(p, true), view.getFloat32(p + 4, true), view.getFloat32(p + 8, true), view.getFloat32(p + 12, true)],
          [view.getFloat32(p + 16, true), view.getFloat32(p + 20, true), view.getFloat32(p + 24, true), view.getFloat32(p + 28, true)],
        ],
        lightmapVecs: [
          [view.getFloat32(p + 32, true), view.getFloat32(p + 36, true), view.getFloat32(p + 40, true), view.getFloat32(p + 44, true)],
          [view.getFloat32(p + 48, true), view.getFloat32(p + 52, true), view.getFloat32(p + 56, true), view.getFloat32(p + 60, true)],
        ],
        flags: view.getInt32(p + 64, true),
        texdata: view.getInt32(p + 68, true),
      });
    }
  }

  // 14: MODELS (48B each)
  const models: BspModel[] = [];
  const mdlLump = lumps[BSP_LUMPS.MODELS];
  if (mdlLump.length >= 48 && isInside(input, mdlLump.offset, mdlLump.length)) {
    const count = Math.min(Math.floor(mdlLump.length / 48), 8192);
    for (let i = 0; i < count; i++) {
      const p = mdlLump.offset + i * 48;
      models.push({
        index: i,
        mins: [view.getFloat32(p, true), view.getFloat32(p + 4, true), view.getFloat32(p + 8, true)],
        maxs: [view.getFloat32(p + 12, true), view.getFloat32(p + 16, true), view.getFloat32(p + 20, true)],
        origin: [view.getFloat32(p + 24, true), view.getFloat32(p + 28, true), view.getFloat32(p + 32, true)],
        headNode: view.getInt32(p + 36, true),
        firstFace: view.getInt32(p + 40, true),
        numFaces: view.getInt32(p + 44, true),
      });
    }
  }

  // 18: BRUSHES (12B each)
  const brushes: BspBrush[] = [];
  const brLump = lumps[BSP_LUMPS.BRUSHES];
  if (brLump.length >= 12 && isInside(input, brLump.offset, brLump.length)) {
    const count = Math.min(Math.floor(brLump.length / 12), 32768);
    for (let i = 0; i < count; i++) {
      const p = brLump.offset + i * 12;
      brushes.push({
        index: i,
        firstSide: view.getInt32(p, true),
        numSides: view.getInt32(p + 4, true),
        contents: view.getInt32(p + 8, true),
      });
    }
  }

  // 19: BRUSHSIDES (8B each)
  const brushSides: BspBrushSide[] = [];
  const bsLump = lumps[BSP_LUMPS.BRUSHSIDES];
  if (bsLump.length >= 8 && isInside(input, bsLump.offset, bsLump.length)) {
    const count = Math.min(Math.floor(bsLump.length / 8), 131072);
    for (let i = 0; i < count; i++) {
      const p = bsLump.offset + i * 8;
      brushSides.push({
        planeNum: view.getUint16(p, true),
        texInfo: view.getInt16(p + 2, true),
        dispInfo: view.getInt16(p + 4, true),
        bevel: view.getInt16(p + 6, true),
      });
    }
  }

  // 35: GAME_LUMP (sprp static props)
  const gameLump = lumps[BSP_LUMPS.GAME_LUMP];
  const { dict: staticPropModels, props: staticProps } = parseGameLumpStaticProps(
    input,
    gameLump.offset,
    gameLump.length
  );

  // 40: PAKFILE (embedded ZIP)
  const pakLump = lumps[BSP_LUMPS.PAKFILE];
  const pakFileBytes =
    pakLump.length > 0 && isInside(input, pakLump.offset, pakLump.length)
      ? input.subarray(pakLump.offset, pakLump.offset + pakLump.length)
      : null;
  const pakEntries = pakFileBytes ? parseZipDirectory(pakFileBytes) : [];

  // 45: OVERLAYS (352B each in standard Source)
  const overlayLump = lumps[BSP_LUMPS.OVERLAYS];
  const overlayCount = overlayLump.length > 0 ? Math.floor(overlayLump.length / 352) : 0;

  // Anti-decompilation & protection detection (BSPSRC signature)
  const worldspawn = entities.find((e) => e.classname === 'worldspawn');
  if (!worldspawn) {
    protectionAlerts.push({
      severity: 'warning',
      code: 'MISSING_WORLDSPAWN',
      message: 'Entidade "worldspawn" ausente no LUMP_ENTITIES.',
    });
  } else {
    for (const [k, v] of Object.entries(worldspawn.properties)) {
      if (/no_?decomp|vmex|protect|iid_protect/i.test(k) || /no_?decomp|vmex_protect/i.test(v)) {
        protectionAlerts.push({
          severity: 'warning',
          code: 'ANTI_DECOMP_FLAG',
          message: `Marcador anti-decompilação detectado em worldspawn ("${k}" = "${v}").`,
        });
      }
    }
  }
  if (brushes.length === 0) {
    protectionAlerts.push({
      severity: 'warning',
      code: 'EMPTY_BRUSHES',
      message: 'LUMP_BRUSHES vazio — o mapa pode estar protegido ou usar apenas modelos.',
    });
  }
  if (entities.some((e) => e.classname.toLowerCase() === 'info_no_decomp')) {
    protectionAlerts.push({
      severity: 'warning',
      code: 'INFO_NO_DECOMP',
      message: 'Entidade de proteção "info_no_decomp" encontrada (ignorada na saída .vmf).',
    });
  }
  if (pakEntries.some((e) => e.name.toLowerCase().includes('vmex'))) {
    protectionAlerts.push({
      severity: 'info',
      code: 'PAK_PROTECTION_HINT',
      message: 'Entrada relacionada a proteção encontrada dentro do pakfile.',
    });
  }

  return {
    fileName,
    byteLength: input.byteLength,
    version,
    mapRevision,
    lumps,
    rawEntityText,
    entities,
    planes,
    texData,
    texInfo,
    brushes,
    brushSides,
    models,
    staticPropModels,
    staticProps,
    overlayCount,
    pakFileBytes,
    pakEntries,
    protectionAlerts,
    detectedGameHint: detectGameHint(entities, texData, version),
  };
}

// ---------- Demo VBSP v20 Builder (for instant testing inside the app) ----------

function buildMinimalStoreZip(files: Array<{ name: string; content: Uint8Array }>): Uint8Array {
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = TEXT_ENCODER.encode(f.name);
    const local = new Uint8Array(30 + nameBytes.length + f.content.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(18, f.content.length, true);
    lv.setUint32(22, f.content.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(f.content, 30 + nameBytes.length);
    localParts.push(local);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, f.content.length, true);
    cv.setUint32(24, f.content.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    cdParts.push(cd);

    offset += local.length;
  }

  const cdSize = cdParts.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of [...localParts, ...cdParts, eocd]) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

/** Builds a valid binary VBSP v20 map with room brushes, entities, static props and an embedded ZIP pakfile. */
export function buildDemoBsp(): Uint8Array {
  const entText = [
    '{',
    '"world_maxs" "512 512 256"',
    '"world_mins" "-512 -512 -64"',
    '"skyname" "sky_day01_01"',
    '"mapversion" "1"',
    '"classname" "worldspawn"',
    '}',
    '{',
    '"origin" "0 0 16"',
    '"angles" "0 90 0"',
    '"classname" "info_player_start"',
    '}',
    '{',
    '"origin" "0 0 180"',
    '"_light" "255 244 214 400"',
    '"classname" "light"',
    '}',
    '{',
    '"origin" "160 -120 48"',
    '"targetname" "botao_porta"',
    '"classname" "func_button"',
    '"model" "*1"',
    '"OnPressed" "porta_central\x1bOpen\x1b\x1b0\x1b-1"',
    '}',
    '{',
    '"origin" "220 0 64"',
    '"targetname" "porta_central"',
    '"classname" "func_door"',
    '"speed" "100"',
    '"model" "*2"',
    '}',
    '{',
    '"origin" "-180 140 16"',
    '"classname" "info_player_teamspawn"',
    '"TeamNum" "2"',
    '}',
    '',
  ].join('\n');
  const entBytes = TEXT_ENCODER.encode(entText + '\0');

  // 2 axis-aligned boxes: floor (-256..256, -256..256, -32..0) and pillar (-32..32, 96..160, 0..160)
  const planeDefs: Array<[[number, number, number], number, number]> = [
    // Floor brush (0..5)
    [[1, 0, 0], 256, 0],
    [[-1, 0, 0], 256, 0],
    [[0, 1, 0], 256, 1],
    [[0, -1, 0], 256, 1],
    [[0, 0, 1], 0, 2],
    [[0, 0, -1], 32, 2],
    // Pillar brush (6..11)
    [[1, 0, 0], 32, 0],
    [[-1, 0, 0], 32, 0],
    [[0, 1, 0], 160, 1],
    [[0, -1, 0], -96, 1],
    [[0, 0, 1], 160, 2],
    [[0, 0, -1], 0, 2],
  ];
  const planeBytes = new Uint8Array(planeDefs.length * 20);
  const pv = new DataView(planeBytes.buffer);
  planeDefs.forEach(([n, d, t], idx) => {
    const p = idx * 20;
    pv.setFloat32(p, n[0], true);
    pv.setFloat32(p + 4, n[1], true);
    pv.setFloat32(p + 8, n[2], true);
    pv.setFloat32(p + 12, d, true);
    pv.setInt32(p + 16, t, true);
  });

  // Textures
  const texList = ['CONCRETE/CONCRETEFLOOR001A', 'DEV/DEV_MEASUREWALL01A', 'BRICK/BRICKWALL003A'];
  const strDataParts: number[] = [];
  const strTable: number[] = [];
  for (const name of texList) {
    strTable.push(strDataParts.length);
    const enc = TEXT_ENCODER.encode(name + '\0');
    enc.forEach((b) => strDataParts.push(b));
  }
  const strDataBytes = new Uint8Array(strDataParts);
  const strTableBytes = new Uint8Array(strTable.length * 4);
  const stv = new DataView(strTableBytes.buffer);
  strTable.forEach((ofs, idx) => stv.setInt32(idx * 4, ofs, true));

  const texDataBytes = new Uint8Array(texList.length * 32);
  const tdv = new DataView(texDataBytes.buffer);
  texList.forEach((_, idx) => {
    const p = idx * 32;
    tdv.setFloat32(p, 0.35, true);
    tdv.setFloat32(p + 4, 0.34, true);
    tdv.setFloat32(p + 8, 0.32, true);
    tdv.setInt32(p + 12, idx, true);
    tdv.setInt32(p + 16, 512, true);
    tdv.setInt32(p + 20, 512, true);
    tdv.setInt32(p + 24, 512, true);
    tdv.setInt32(p + 28, 512, true);
  });

  // TexInfo (one per texture)
  const texInfoBytes = new Uint8Array(texList.length * 72);
  const tiv = new DataView(texInfoBytes.buffer);
  texList.forEach((_, idx) => {
    const p = idx * 72;
    tiv.setFloat32(p, 1, true); // s = (1,0,0,0)
    tiv.setFloat32(p + 20, -1, true); // t = (0,-1,0,0)
    tiv.setInt32(p + 64, 0, true);
    tiv.setInt32(p + 68, idx, true);
  });

  // Models (world + 2 brush entities)
  const modelDefs: Array<[[number, number, number], [number, number, number]]> = [
    [[-256, -256, -32], [256, 256, 160]],
    [[144, -136, 32], [176, -104, 64]],
    [[212, -48, 0], [228, 48, 128]],
  ];
  const modelBytes = new Uint8Array(modelDefs.length * 48);
  const mv = new DataView(modelBytes.buffer);
  modelDefs.forEach(([mins, maxs], idx) => {
    const p = idx * 48;
    mv.setFloat32(p, mins[0], true);
    mv.setFloat32(p + 4, mins[1], true);
    mv.setFloat32(p + 8, mins[2], true);
    mv.setFloat32(p + 12, maxs[0], true);
    mv.setFloat32(p + 16, maxs[1], true);
    mv.setFloat32(p + 20, maxs[2], true);
  });

  // Brushes (2) + BrushSides (12)
  const brushBytes = new Uint8Array(2 * 12);
  const brv = new DataView(brushBytes.buffer);
  brv.setInt32(0, 0, true);
  brv.setInt32(4, 6, true);
  brv.setInt32(8, CONTENTS_SOLID, true);
  brv.setInt32(12, 6, true);
  brv.setInt32(16, 6, true);
  brv.setInt32(20, CONTENTS_SOLID, true);

  const sideBytes = new Uint8Array(12 * 8);
  const bsv = new DataView(sideBytes.buffer);
  for (let i = 0; i < 12; i++) {
    const p = i * 8;
    bsv.setUint16(p, i, true);
    bsv.setInt16(p + 2, i < 6 ? 0 : 2, true);
    bsv.setInt16(p + 4, -1, true);
    bsv.setInt16(p + 6, 0, true);
  }

  // Embedded pakfile ZIP
  const pakBytes = buildMinimalStoreZip([
    {
      name: 'materials/custom/demo_wall.vmt',
      content: TEXT_ENCODER.encode('"LightmappedGeneric"\n{\n\t"$basetexture" "brick/brickwall003a"\n}\n'),
    },
    {
      name: 'maps/wazzima_demo_readme.txt',
      content: TEXT_ENCODER.encode('Mapa de demonstracao VBSP v20 gerado para testar o BSPSRC.\n'),
    },
  ]);

  // Game lump with 1 static prop ('sprp')
  const dictModel = 'models/props_c17/oildrum001.mdl';
  const sprpSize = 4 + 128 + 4 + 4 + 40;
  const gameLumpBytes = new Uint8Array(4 + 16 + sprpSize);
  const glv = new DataView(gameLumpBytes.buffer);
  glv.setInt32(0, 1, true); // 1 game lump
  glv.setUint32(4, 0x73707270, true); // 'sprp'
  glv.setUint16(8, 0, true); // flags
  glv.setUint16(10, 5, true); // version 5
  const sprpFileOffsetPlaceholder = 12;
  glv.setInt32(16, sprpSize, true);

  let sp = 20;
  glv.setInt32(sp, 1, true); // dict count
  sp += 4;
  gameLumpBytes.set(TEXT_ENCODER.encode(dictModel), sp);
  sp += 128;
  glv.setInt32(sp, 0, true); // leaf count
  sp += 4;
  glv.setInt32(sp, 1, true); // prop count
  sp += 4;
  glv.setFloat32(sp, -120, true);
  glv.setFloat32(sp + 4, -80, true);
  glv.setFloat32(sp + 8, 0, true);
  glv.setFloat32(sp + 12, 0, true);
  glv.setFloat32(sp + 16, 45, true);
  glv.setFloat32(sp + 20, 0, true);
  glv.setUint16(sp + 24, 0, true); // propType = 0
  glv.setUint8(sp + 30, 6); // solid

  // Assemble all lumps sequentially
  const lumpData = new Map<number, Uint8Array>([
    [BSP_LUMPS.ENTITIES, entBytes],
    [BSP_LUMPS.PLANES, planeBytes],
    [BSP_LUMPS.TEXDATA, texDataBytes],
    [BSP_LUMPS.TEXINFO, texInfoBytes],
    [BSP_LUMPS.MODELS, modelBytes],
    [BSP_LUMPS.BRUSHES, brushBytes],
    [BSP_LUMPS.BRUSHSIDES, sideBytes],
    [BSP_LUMPS.GAME_LUMP, gameLumpBytes],
    [BSP_LUMPS.PAKFILE, pakBytes],
    [BSP_LUMPS.TEXDATA_STRING_DATA, strDataBytes],
    [BSP_LUMPS.TEXDATA_STRING_TABLE, strTableBytes],
  ]);

  let cursor = BSP_HEADER_SIZE;
  const offsets = new Map<number, number>();
  for (const [idx, data] of lumpData.entries()) {
    offsets.set(idx, cursor);
    cursor += data.byteLength;
    // Align 4 bytes
    const pad = (4 - (cursor % 4)) % 4;
    cursor += pad;
  }

  // Patch absolute offset for sprp inside gameLumpBytes
  const gameLumpAbs = offsets.get(BSP_LUMPS.GAME_LUMP) ?? 0;
  glv.setInt32(sprpFileOffsetPlaceholder, gameLumpAbs + 20, true);

  const out = new Uint8Array(cursor);
  const hv = new DataView(out.buffer);
  hv.setUint32(0, VBSP_MAGIC, true);
  hv.setInt32(4, 20, true); // VBSP v20
  hv.setInt32(8 + BSP_LUMP_COUNT * 16, 1, true); // mapRevision

  for (const [idx, data] of lumpData.entries()) {
    const ofs = offsets.get(idx) ?? 0;
    const base = 8 + idx * 16;
    hv.setInt32(base, ofs, true);
    hv.setInt32(base + 4, data.byteLength, true);
    hv.setInt32(base + 8, 0, true);
    out.set(data, ofs);
  }

  return out;
}

export function formatBspBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
