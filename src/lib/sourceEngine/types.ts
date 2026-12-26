export type SourceMapId = 'c17_plaza' | 'canal_sector' | 'arena_dm' | 'nova_prospekt';

export type WeaponId = 'crowbar' | 'pistol' | 'smg' | 'shotgun' | 'ar2' | 'gravitygun';

export type GameModeState = 'menu' | 'playing' | 'paused' | 'dead' | 'victory';

export interface WeaponDef {
  id: WeaponId;
  slot: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  shortName: string;
  damage: number;
  pellets?: number;
  fireRate: number; // shots/sec
  magSize: number; // 0 for melee / grav gun
  reloadTime: number; // sec
  spread: number;
  range: number;
  auto: boolean;
  recoil: number;
  altFireLabel?: string;
  tracerColor: number;
}

export const WEAPON_ORDER: WeaponId[] = [
  'crowbar',
  'pistol',
  'smg',
  'shotgun',
  'ar2',
  'gravitygun',
];

export const WEAPON_DEFS: Record<WeaponId, WeaponDef> = {
  crowbar: {
    id: 'crowbar',
    slot: 1,
    name: 'Pé de Cabra',
    shortName: 'PÉ-DE-CABRA',
    damage: 38,
    fireRate: 2.5,
    magSize: 0,
    reloadTime: 0,
    spread: 0,
    range: 3.6,
    auto: true,
    recoil: 0.016,
    tracerColor: 0xffd166,
  },
  pistol: {
    id: 'pistol',
    slot: 2,
    name: 'Pistola 9mm USP',
    shortName: '9MM USP',
    damage: 25,
    fireRate: 4.8,
    magSize: 18,
    reloadTime: 1.05,
    spread: 0.01,
    range: 95,
    auto: false,
    recoil: 0.032,
    tracerColor: 0xffd166,
  },
  smg: {
    id: 'smg',
    slot: 3,
    name: 'SMG MP7',
    shortName: 'MP7 SMG',
    damage: 15,
    fireRate: 12.0,
    magSize: 45,
    reloadTime: 1.35,
    spread: 0.036,
    range: 82,
    auto: true,
    recoil: 0.019,
    altFireLabel: 'Granada',
    tracerColor: 0xffd166,
  },
  shotgun: {
    id: 'shotgun',
    slot: 4,
    name: 'Escopeta SPAS-12',
    shortName: 'SPAS-12',
    damage: 17,
    pellets: 7,
    fireRate: 1.35,
    magSize: 6,
    reloadTime: 1.6,
    spread: 0.095,
    range: 46,
    auto: false,
    recoil: 0.088,
    altFireLabel: 'Tiro Duplo',
    tracerColor: 0xffaa44,
  },
  ar2: {
    id: 'ar2',
    slot: 5,
    name: 'Rifle de Pulso AR2',
    shortName: 'AR2 PULSE',
    damage: 26,
    fireRate: 8.5,
    magSize: 30,
    reloadTime: 1.45,
    spread: 0.018,
    range: 110,
    auto: true,
    recoil: 0.024,
    altFireLabel: 'Orbe Energia',
    tracerColor: 0x38bdf8,
  },
  gravitygun: {
    id: 'gravitygun',
    slot: 6,
    name: 'Arma de Gravidade',
    shortName: 'GRAVITY GUN',
    damage: 48,
    fireRate: 2.2,
    magSize: 0,
    reloadTime: 0,
    spread: 0,
    range: 15,
    auto: false,
    recoil: 0.048,
    altFireLabel: 'Puxar / Soltar',
    tracerColor: 0xff9f1c,
  },
};

export interface SourceCVars {
  sv_cheats: boolean;
  sv_gravity: number;
  sv_accelerate: number;
  sv_airaccelerate: number;
  sv_friction: number;
  sv_stopspeed: number;
  sv_maxspeed: number;
  fov_desired: number;
  sensitivity: number;
  cl_showfps: boolean;
  mat_wireframe: boolean;
  god: boolean;
  noclip: boolean;
  timescale: number;
  volume: number;
}

export const DEFAULT_CVARS: SourceCVars = {
  sv_cheats: false,
  sv_gravity: 21.5,
  sv_accelerate: 10.0,
  sv_airaccelerate: 14.0,
  sv_friction: 5.2,
  sv_stopspeed: 2.6,
  sv_maxspeed: 8.6,
  fov_desired: 78,
  sensitivity: 1.0,
  cl_showfps: true,
  mat_wireframe: false,
  god: false,
  noclip: false,
  timescale: 1.0,
  volume: 0.55,
};

export interface SourceMapMeta {
  id: SourceMapId;
  name: string;
  subtitle: string;
  codeName: string;
  description: string;
  modeLabel: string;
}

export const SOURCE_MAPS: SourceMapMeta[] = [
  {
    id: 'c17_plaza',
    name: 'Cidade 17 — Praça da Cidadela',
    subtitle: 'Setor 01 · Campanha',
    codeName: 'd1_plaza_01',
    description:
      'Praça aberta sob a sombra da Cidadela. Use barricadas, barris explosivos e a Arma de Gravidade.',
    modeLabel: 'Campanha / Combate',
  },
  {
    id: 'canal_sector',
    name: 'Canal Industrial — Rota 17',
    subtitle: 'Setor 04 · Passarela',
    codeName: 'd1_canals_04',
    description:
      'Complexo industrial com passarela elevada, rampas, contêineres metálicos e torretas.',
    modeLabel: 'Tático / Ondas',
  },
  {
    id: 'nova_prospekt',
    name: 'Nova Prospekt — Bloco B',
    subtitle: 'Setor 07 · Detenção',
    codeName: 'd2_prison_07',
    description:
      'Pátio fortificado com celas metálicas, farol de alarme e emboscadas de curto alcance para SPAS-12 e AR2.',
    modeLabel: 'Assalto / Curto Alcance',
  },
  {
    id: 'arena_dm',
    name: 'Ravenholm — Arena Sobrevivência',
    subtitle: 'Modo HL2DM',
    codeName: 'dm_ravenholm',
    description:
      'Pátio noturno iluminado por postes de vapor. Ondas progressivas de Headcrabs, Combine e torretas.',
    modeLabel: 'Sobrevivência',
  },
];

export interface ConsoleEntry {
  id: number;
  kind: 'input' | 'out' | 'warn' | 'err';
  text: string;
}

export interface KillfeedItem {
  id: number;
  text: string;
  accent: 'amber' | 'red' | 'cyan';
  expiresAt: number;
}

export interface RadarBlip {
  x: number; // normalized -1..1 relative to player forward/right
  y: number;
  kind: 'enemy' | 'turret' | 'pickup' | 'barrel';
}

export interface TargetInfo {
  name: string;
  hp: number;
  maxHp: number;
  kind: 'combine' | 'headcrab' | 'turret' | 'manhack' | 'zombie' | 'barrel' | 'crate';
}

export interface SourceHudSnapshot {
  mode: GameModeState;
  mapId: SourceMapId;
  mapName: string;
  health: number;
  suit: number;
  auxPower: number; // 0..100 sprint/flashlight energy
  flashlightOn: boolean;
  weapon: WeaponId;
  ammoInMag: number;
  ammoReserve: number;
  altAmmo: number; // SMG grenades / AR2 orbs
  reloading: boolean;
  holdingPropLabel: string | null;
  score: number;
  kills: number;
  headshots: number;
  combo: number;
  wave: number;
  enemiesAlive: number;
  speedU: number;
  fps: number;
  showFps: boolean;
  noclip: boolean;
  god: boolean;
  timescale: number;
  pointerLocked: boolean;
  hitMarkerAlpha: number;
  hitMarkerCrit: boolean;
  damageFlash: number;
  damageAngleRad: number | null; // angle relative to view forward
  pickupNotice: string | null;
  waveBanner: string | null;
  targetInfo: TargetInfo | null;
  radarBlips: RadarBlip[];
  killfeed: KillfeedItem[];
  bestScore: number;
  bestWave: number;
  totalHeadshots: number;
}

export interface SourceRecords {
  bestScore: number;
  bestWave: number;
  totalKills: number;
  totalHeadshots: number;
}

export const SOURCE_RECORDS_KEY = 'wazzima_source_records_v1';

export function loadSourceRecords(): SourceRecords {
  try {
    const raw = window.localStorage.getItem(SOURCE_RECORDS_KEY);
    if (!raw) return { bestScore: 0, bestWave: 1, totalKills: 0, totalHeadshots: 0 };
    const parsed = JSON.parse(raw) as Partial<SourceRecords>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestWave: typeof parsed.bestWave === 'number' ? parsed.bestWave : 1,
      totalKills: typeof parsed.totalKills === 'number' ? parsed.totalKills : 0,
      totalHeadshots: typeof parsed.totalHeadshots === 'number' ? parsed.totalHeadshots : 0,
    };
  } catch {
    return { bestScore: 0, bestWave: 1, totalKills: 0, totalHeadshots: 0 };
  }
}

export function saveSourceRecords(rec: SourceRecords): void {
  try {
    window.localStorage.setItem(SOURCE_RECORDS_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage quota errors
  }
}
