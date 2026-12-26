export type SourceMapId = 'c17_plaza' | 'canal_sector' | 'arena_dm';

export type WeaponId = 'crowbar' | 'pistol' | 'smg' | 'gravitygun';

export type GameModeState = 'menu' | 'playing' | 'paused' | 'dead' | 'victory';

export interface WeaponDef {
  id: WeaponId;
  slot: 1 | 2 | 3 | 4;
  name: string;
  shortName: string;
  damage: number;
  fireRate: number; // shots/sec
  magSize: number; // 0 for melee / grav gun
  reloadTime: number; // sec
  spread: number;
  range: number;
  auto: boolean;
  recoil: number;
}

export const WEAPON_DEFS: Record<WeaponId, WeaponDef> = {
  crowbar: {
    id: 'crowbar',
    slot: 1,
    name: 'Pé de Cabra',
    shortName: 'PÉ-DE-CABRA',
    damage: 34,
    fireRate: 2.3,
    magSize: 0,
    reloadTime: 0,
    spread: 0,
    range: 3.4,
    auto: true,
    recoil: 0.015,
  },
  pistol: {
    id: 'pistol',
    slot: 2,
    name: 'Pistola 9mm USP',
    shortName: '9MM PISTOL',
    damage: 24,
    fireRate: 4.5,
    magSize: 18,
    reloadTime: 1.15,
    spread: 0.012,
    range: 95,
    auto: false,
    recoil: 0.032,
  },
  smg: {
    id: 'smg',
    slot: 3,
    name: 'SMG MP7',
    shortName: 'MP7 SMG',
    damage: 14,
    fireRate: 11.5,
    magSize: 45,
    reloadTime: 1.45,
    spread: 0.038,
    range: 80,
    auto: true,
    recoil: 0.02,
  },
  gravitygun: {
    id: 'gravitygun',
    slot: 4,
    name: 'Arma de Gravidade',
    shortName: 'GRAVITY GUN',
    damage: 45,
    fireRate: 2.0,
    magSize: 0,
    reloadTime: 0,
    spread: 0,
    range: 14,
    auto: false,
    recoil: 0.045,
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
  volume: number;
}

export const DEFAULT_CVARS: SourceCVars = {
  sv_cheats: false,
  sv_gravity: 21.5,
  sv_accelerate: 10.0,
  sv_airaccelerate: 14.0,
  sv_friction: 5.2,
  sv_stopspeed: 2.6,
  sv_maxspeed: 8.4,
  fov_desired: 78,
  sensitivity: 1.0,
  cl_showfps: true,
  mat_wireframe: false,
  god: false,
  noclip: false,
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
      'Praça aberta sob a sombra da Cidadela. Enfrente soldados Combine, utilize barris explosivos e a Arma de Gravidade.',
    modeLabel: 'Campanha / Combate',
  },
  {
    id: 'canal_sector',
    name: 'Canal Industrial — Rota 17',
    subtitle: 'Setor 04 · Passarela',
    codeName: 'd1_canals_04',
    description:
      'Complexo industrial com passarela elevada, contêineres metálicos e pontos de emboscada com torretas.',
    modeLabel: 'Tático / Ondas',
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
  reloading: boolean;
  holdingPropLabel: string | null;
  score: number;
  kills: number;
  wave: number;
  enemiesAlive: number;
  speedU: number;
  fps: number;
  showFps: boolean;
  noclip: boolean;
  god: boolean;
  pointerLocked: boolean;
  hitMarkerAlpha: number;
  damageFlash: number;
  pickupNotice: string | null;
  killfeed: KillfeedItem[];
  bestScore: number;
  bestWave: number;
}

export interface SourceRecords {
  bestScore: number;
  bestWave: number;
  totalKills: number;
}

export const SOURCE_RECORDS_KEY = 'wazzima_source_records_v1';

export function loadSourceRecords(): SourceRecords {
  try {
    const raw = window.localStorage.getItem(SOURCE_RECORDS_KEY);
    if (!raw) return { bestScore: 0, bestWave: 1, totalKills: 0 };
    const parsed = JSON.parse(raw) as Partial<SourceRecords>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestWave: typeof parsed.bestWave === 'number' ? parsed.bestWave : 1,
      totalKills: typeof parsed.totalKills === 'number' ? parsed.totalKills : 0,
    };
  } catch {
    return { bestScore: 0, bestWave: 1, totalKills: 0 };
  }
}

export function saveSourceRecords(rec: SourceRecords): void {
  try {
    window.localStorage.setItem(SOURCE_RECORDS_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage quota errors
  }
}
