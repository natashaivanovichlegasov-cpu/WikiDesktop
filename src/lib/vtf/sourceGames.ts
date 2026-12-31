/**
 * Source Engine game export profiles & addon metadata helpers.
 * Supports exporting VTF/VMT packages for TF2, HL2, CS:S, GMod, L4D2,
 * Portal 2, CS:GO, SFM, DoD:S, Black Mesa, Alien Swarm, and Universal Source v7.2.
 */

import type { VmtShaderKind, VtfVersionString } from './vtfCodec';

export type SourceGameId =
  | 'universal'
  | 'tf2'
  | 'hl2'
  | 'css'
  | 'gmod'
  | 'l4d2'
  | 'portal2'
  | 'csgo'
  | 'sfm'
  | 'dods'
  | 'bms'
  | 'alienswarm';

export interface SourceGameProfile {
  id: SourceGameId;
  name: string;
  shortName: string;
  modFolder: string;
  installPathHint: string;
  recommendedVersion: VtfVersionString;
  supportedVersions: VtfVersionString[];
  defaultShader: VmtShaderKind;
  maxRecommendedDim: number;
  sprayLimitBytes: number | null;
  suggestedFolders: string[];
  defaultFolder: string;
  addonFormat: 'none' | 'gmod-json' | 'l4d2-txt';
  supportsNoPortal?: boolean;
  supportsPhong?: boolean;
  notes: string;
}

export const SOURCE_SURFACE_PROPS = [
  '',
  'default',
  'concrete',
  'metal',
  'metalgrate',
  'wood',
  'brick',
  'plaster',
  'tile',
  'glass',
  'plastic',
  'rubber',
  'dirt',
  'grass',
  'gravel',
  'sand',
  'snow',
  'ice',
  'mud',
  'carpet',
  'flesh',
  'no_decal',
] as const;

export const SOURCE_GAME_PROFILES: SourceGameProfile[] = [
  {
    id: 'universal',
    name: 'Source Universal (Todos os Jogos)',
    shortName: 'Universal',
    modFolder: '<jogo>',
    installPathHint: 'steamapps\\common\\<Jogo>\\<mod>\\materials\\',
    recommendedVersion: '7.2',
    supportedVersions: ['7.1', '7.2'],
    defaultShader: 'LightmappedGeneric',
    maxRecommendedDim: 1024,
    sprayLimitBytes: 512 * 1024,
    suggestedFolders: ['custom', 'wzzm', 'vgui/logos', 'decals'],
    defaultFolder: 'custom',
    addonFormat: 'none',
    supportsPhong: true,
    notes: 'Usa VTF v7.2 sem tabela de recursos — abre em qualquer jogo Source, Hammer e VTFEdit.',
  },
  {
    id: 'tf2',
    name: 'Team Fortress 2',
    shortName: 'TF2',
    modFolder: 'tf',
    installPathHint: 'Team Fortress 2\\tf\\materials\\',
    recommendedVersion: '7.2',
    supportedVersions: ['7.1', '7.2', '7.3', '7.4'],
    defaultShader: 'LightmappedGeneric',
    maxRecommendedDim: 2048,
    sprayLimitBytes: 512 * 1024,
    suggestedFolders: ['custom', 'wzzm', 'vgui/logos', 'decals'],
    defaultFolder: 'custom',
    addonFormat: 'none',
    supportsPhong: true,
    notes: 'Sprays em vgui/logos/ têm limite de 512 KB. Para mapas no Hammer use LightmappedGeneric e pasta igual ao $basetexture.',
  },
  {
    id: 'hl2',
    name: 'Half-Life 2 / Ep1 / Ep2',
    shortName: 'HL2',
    modFolder: 'hl2',
    installPathHint: 'Half-Life 2\\hl2\\custom\\meu_pacote\\materials\\',
    recommendedVersion: '7.2',
    supportedVersions: ['7.1', '7.2', '7.3', '7.4'],
    defaultShader: 'LightmappedGeneric',
    maxRecommendedDim: 2048,
    sprayLimitBytes: 512 * 1024,
    suggestedFolders: ['custom', 'decals', 'vgui/logos', 'concrete'],
    defaultFolder: 'custom',
    addonFormat: 'none',
    supportsPhong: false,
    notes: 'Ideal para HL2 e episódios. Coloque em hl2/custom/<pasta>/materials/ ou hl2/materials/.',
  },
  {
    id: 'css',
    name: 'Counter-Strike: Source',
    shortName: 'CS:S',
    modFolder: 'cstrike',
    installPathHint: 'Counter-Strike Source\\cstrike\\custom\\meu_pacote\\materials\\',
    recommendedVersion: '7.2',
    supportedVersions: ['7.1', '7.2', '7.3', '7.4'],
    defaultShader: 'LightmappedGeneric',
    maxRecommendedDim: 2048,
    sprayLimitBytes: 512 * 1024,
    suggestedFolders: ['custom', 'vgui/logos', 'de_custom', 'decals'],
    defaultFolder: 'custom',
    addonFormat: 'none',
    supportsPhong: true,
    notes: 'Suporta VTF v7.2–7.4. Para sprays personalizados mantenha abaixo de 512 KB.',
  },
  {
    id: 'gmod',
    name: "Garry's Mod",
    shortName: "GMod",
    modFolder: 'garrysmod',
    installPathHint: 'GarrysMod\\garrysmod\\addons\\meu_addon\\materials\\',
    recommendedVersion: '7.4',
    supportedVersions: ['7.1', '7.2', '7.3', '7.4', '7.5'],
    defaultShader: 'VertexLitGeneric',
    maxRecommendedDim: 4096,
    sprayLimitBytes: 512 * 1024,
    suggestedFolders: ['models/custom', 'custom', 'vgui/entities', 'vgui/logos'],
    defaultFolder: 'custom',
    addonFormat: 'gmod-json',
    supportsPhong: true,
    notes: 'Inclui addon.json pronto para colocar dentro de garrysmod/addons/<nome>/.',
  },
  {
    id: 'l4d2',
    name: 'Left 4 Dead 2',
    shortName: 'L4D2',
    modFolder: 'left4dead2',
    installPathHint: 'Left 4 Dead 2\\left4dead2\\addons\\meu_addon\\materials\\',
    recommendedVersion: '7.5',
    supportedVersions: ['7.2', '7.3', '7.4', '7.5'],
    defaultShader: 'LightmappedGeneric',
    maxRecommendedDim: 2048,
    sprayLimitBytes: 512 * 1024,
    suggestedFolders: ['custom', 'vgui/logos', 'decals', 'models/custom'],
    defaultFolder: 'custom',
    addonFormat: 'l4d2-txt',
    supportsPhong: true,
    notes: 'Gera addoninfo.txt no ZIP para empacotamento rápido em left4dead2/addons/ (.vpk).',
  },
  {
    id: 'portal2',
    name: 'Portal 2',
    shortName: 'Portal 2',
    modFolder: 'portal2',
    installPathHint: 'Portal 2\\portal2\\materials\\',
    recommendedVersion: '7.5',
    supportedVersions: ['7.2', '7.3', '7.4', '7.5'],
    defaultShader: 'LightmappedGeneric',
    maxRecommendedDim: 2048,
    sprayLimitBytes: null,
    suggestedFolders: ['custom', 'signage', 'metal', 'concrete'],
    defaultFolder: 'custom',
    addonFormat: 'none',
    supportsNoPortal: true,
    supportsPhong: true,
    notes: 'Ative %noportal "1" no VMT caso a parede não deva aceitar portais.',
  },
  {
    id: 'csgo',
    name: 'CS:GO (Legacy Source)',
    shortName: 'CS:GO',
    modFolder: 'csgo',
    installPathHint: 'Counter-Strike Global Offensive\\csgo\\materials\\',
    recommendedVersion: '7.5',
    supportedVersions: ['7.2', '7.3', '7.4', '7.5'],
    defaultShader: 'LightmappedGeneric',
    maxRecommendedDim: 2048,
    sprayLimitBytes: null,
    suggestedFolders: ['custom', 'de_custom', 'overlays', 'decals'],
    defaultFolder: 'custom',
    addonFormat: 'none',
    supportsPhong: true,
    notes: 'Recomendado VTF v7.5 e DXT1 para paredes opacas (ou DXT5 para overlays).',
  },
  {
    id: 'sfm',
    name: 'Source Filmmaker (SFM)',
    shortName: 'SFM',
    modFolder: 'usermod',
    installPathHint: 'SourceFilmmaker\\game\\usermod\\materials\\',
    recommendedVersion: '7.4',
    supportedVersions: ['7.1', '7.2', '7.3', '7.4', '7.5'],
    defaultShader: 'VertexLitGeneric',
    maxRecommendedDim: 4096,
    sprayLimitBytes: null,
    suggestedFolders: ['models/custom', 'custom', 'effects', 'overlays'],
    defaultFolder: 'models/custom',
    addonFormat: 'none',
    supportsPhong: true,
    notes: 'Para máxima nitidez em renders/posters, use RGBA8888 ou DXT5 + $phong e Normal Map.',
  },
  {
    id: 'dods',
    name: 'Day of Defeat: Source',
    shortName: 'DoD:S',
    modFolder: 'dod',
    installPathHint: 'Day of Defeat Source\\dod\\custom\\meu_pacote\\materials\\',
    recommendedVersion: '7.2',
    supportedVersions: ['7.1', '7.2', '7.3', '7.4'],
    defaultShader: 'LightmappedGeneric',
    maxRecommendedDim: 2048,
    sprayLimitBytes: 512 * 1024,
    suggestedFolders: ['custom', 'vgui/logos', 'decals', 'signs'],
    defaultFolder: 'custom',
    addonFormat: 'none',
    supportsPhong: false,
    notes: 'Compatibilidade máxima em VTF v7.2 para Hammer e servidor dedicado.',
  },
  {
    id: 'bms',
    name: 'Black Mesa',
    shortName: 'Black Mesa',
    modFolder: 'bms',
    installPathHint: 'Black Mesa\\bms\\custom\\meu_pacote\\materials\\',
    recommendedVersion: '7.5',
    supportedVersions: ['7.2', '7.3', '7.4', '7.5'],
    defaultShader: 'LightmappedGeneric',
    maxRecommendedDim: 4096,
    sprayLimitBytes: null,
    suggestedFolders: ['custom', 'xen', 'decals', 'models/custom'],
    defaultFolder: 'custom',
    addonFormat: 'none',
    supportsPhong: true,
    notes: 'Suporta texturas de alta resolução e normal maps (_normal.vtf) com $bumpmap.',
  },
  {
    id: 'alienswarm',
    name: 'Alien Swarm: Reactive Drop',
    shortName: 'AS:RD',
    modFolder: 'reactivedrop',
    installPathHint: 'Alien Swarm Reactive Drop\\reactivedrop\\addons\\meu_addon\\materials\\',
    recommendedVersion: '7.5',
    supportedVersions: ['7.2', '7.3', '7.4', '7.5'],
    defaultShader: 'LightmappedGeneric',
    maxRecommendedDim: 2048,
    sprayLimitBytes: null,
    suggestedFolders: ['custom', 'decals', 'overlays', 'models/custom'],
    defaultFolder: 'custom',
    addonFormat: 'l4d2-txt',
    supportsPhong: true,
    notes: 'Inclui addoninfo.txt para empacotar como add-on no Workshop.',
  },
];

export const SOURCE_GAME_MAP = new Map<SourceGameId, SourceGameProfile>(
  SOURCE_GAME_PROFILES.map((g) => [g.id, g])
);

export function getSourceGameProfile(id: SourceGameId): SourceGameProfile {
  return SOURCE_GAME_MAP.get(id) ?? SOURCE_GAME_PROFILES[0];
}

export function generateGmodAddonJson(title: string): string {
  const safeTitle = title.trim().replace(/"/g, "'") || 'Pacote de Texturas VTF';
  return (
    JSON.stringify(
      {
        title: safeTitle,
        type: 'effects',
        tags: ['build', 'realism'],
        ignore: ['*.psd', '*.vcproj', '*.svn*'],
      },
      null,
      2
    ) + '\n'
  );
}

export function generateL4d2AddonInfoTxt(title: string, description: string): string {
  const safeTitle = title.trim().replace(/"/g, "'") || 'Pacote VTF';
  const safeDesc = description.trim().replace(/"/g, "'") || 'Textura VTF/VMT exportada pelo editor Source.';
  return [
    '"AddonInfo"',
    '{',
    '\taddonSteamAppID\t\t550',
    `\taddontitle\t\t"${safeTitle}"`,
    '\taddonversion\t\t"1.0"',
    `\taddonDescription\t"${safeDesc}"`,
    '\taddonauthor\t\t"WazzimaGiygg VTF Editor"',
    '\taddonContent_Skin\t1',
    '}',
    '',
  ].join('\n');
}

export function hexToSourceColor2(hex: string): string | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = (((n >> 16) & 0xff) / 255).toFixed(2);
  const g = (((n >> 8) & 0xff) / 255).toFixed(2);
  const b = ((n & 0xff) / 255).toFixed(2);
  return `{${r} ${g} ${b}}`;
}
