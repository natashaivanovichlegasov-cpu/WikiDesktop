export type AspectRatioId = '16:9' | '9:16' | '1:1' | '4:5' | '21:9';

export type BaseTrackId = 'text' | 'video' | 'overlay' | 'audio';

export type TrackId = BaseTrackId | (string & {});

export interface CustomTrackDef {
  id: string;
  label: string;
  kind: BaseTrackId;
}

export type BlendModeId = 'source-over' | 'lighter' | 'multiply' | 'screen' | 'overlay';

export type FadeCurveId = 'linear' | 'fast' | 'slow' | 'smooth' | 'sharp';

export type FilterCategoryId = 'todos' | 'cinema' | 'vintage' | 'cor' | 'pb' | 'criativo';

export type FilterPresetId =
  | 'none'
  | 'cinematic'
  | 'tealOrange'
  | 'goldenHour'
  | 'bleachBypass'
  | 'nordic'
  | 'cyberpunk'
  | 'vaporwave'
  | 'emerald'
  | 'bw'
  | 'silverGelatin'
  | 'noir'
  | 'sepia'
  | 'vintage70'
  | 'kodakGold'
  | 'fujiVelvia'
  | 'matteFade'
  | 'vivid'
  | 'warmSunset'
  | 'cool'
  | 'arctic'
  | 'dreamy'
  | 'retro'
  | 'infrared'
  | 'blockbuster'
  | 'thrillerDark'
  | 'indieWarm'
  | 'polaroid'
  | 'super8'
  | 'sepiaNoir'
  | 'sunsetGlow'
  | 'oceanic'
  | 'tropical'
  | 'highKey'
  | 'charcoal'
  | 'duotoneNeon'
  | 'hyperSpace'
  | 'moodyTeal'
  | 'bleachWarm'
  | 'agfaVista'
  | 'faded70s'
  | 'sepiaWarm'
  | 'warmHoney'
  | 'crispStudio'
  | 'coralSunset'
  | 'dramaticInk'
  | 'silverMist'
  | 'synthwave80'
  | 'cinemaTeal'
  | 'stageAmber'
  | 'neoTokyo'
  | 'linenFade'
  | 'daguerreotype'
  | 'polaroidWarm'
  | 'champagneGold'
  | 'glacialBlue'
  | 'mintFresh'
  | 'graphite'
  | 'moonlightBW'
  | 'prismGlow'
  | 'cyberAmber'
  | 'thrillerSlate'
  | 'goldCinema'
  | 'fadedKodak'
  | 'sepiaFilm'
  | 'vintageRose'
  | 'partyPop'
  | 'carbonBlue'
  | 'cobaltPro'
  | 'emeraldMist'
  | 'roseDusk'
  | 'classicSilver'
  | 'arcticDrama'
  | 'goldenNoir'
  | 'crimsonCine'
  | 'vintage80'
  | 'burntFilm'
  | 'sepiaSoft'
  | 'autumnAmber'
  | 'electricBlue'
  | 'peachGlow'
  | 'darkMatteBW'
  | 'acidLime'
  | 'ultraviolet'
  | 'desertGold'
  | 'stormBlue'
  | 'velvetNoir'
  | 'kodakEktar'
  | 'chrome60s'
  | 'parchment'
  | 'sakuraPink'
  | 'sunsetBronze'
  | 'emeraldGlow'
  | 'newspaperBW'
  | 'cyberViolet'
  | 'solarFlare'
  | 'abyssalBlue'
  | 'royalGold'
  | 'tokyoRain'
  | 'polaroidCool'
  | 'sepiaAntique'
  | 'fadeCinema'
  | 'biolumCyan'
  | 'crimsonRose'
  | 'summerGold'
  | 'obsidianBW'
  | 'neonMagenta'
  | 'galaxyTeal';

export type TransitionId =
  | 'none'
  | 'fade'
  | 'dissolve'
  | 'slideLeft'
  | 'slideRight'
  | 'zoomIn'
  | 'flash';

export type TextAnimId =
  | 'none'
  | 'fade'
  | 'slideUp'
  | 'slideDown'
  | 'pop'
  | 'typewriter'
  | 'zoomBlur'
  | 'glitch'
  | 'wave';

export type MaskShapeId =
  | 'none'
  | 'rect'
  | 'rounded'
  | 'circle'
  | 'ellipse'
  | 'diamond'
  | 'heart'
  | 'star'
  | 'splitLeft'
  | 'splitRight';

export type SpeedCurveId = 'constant' | 'rampIn' | 'rampOut' | 'hero' | 'pulse' | 'freezeEnd';

export interface ClipCropSettings {
  top: number; // 0..45 (%)
  right: number; // 0..45 (%)
  bottom: number; // 0..45 (%)
  left: number; // 0..45 (%)
}

export interface ClipMaskSettings {
  shape: MaskShapeId;
  feather: number; // 0..40 px
  invert: boolean;
  scale: number; // 0.2..2.2
  offsetX: number; // -50..50 (%)
  offsetY: number; // -50..50 (%)
}

export interface ClipColorGrade {
  exposure: number; // -50..50
  fadeBlacks: number; // 0..100
  shadowsColor: string;
  highlightsColor: string;
  splitAmount: number; // 0..100
  filmGrain: number; // 0..100
  sharpen: number; // 0..100
}

export interface ClipShadowSettings {
  enabled: boolean;
  color: string;
  blur: number; // 0..80
  offsetX: number; // -60..60
  offsetY: number; // -60..60
}

export interface ClipBorderSettings {
  enabled: boolean;
  color: string;
  width: number; // 1..40
  radius: number; // 0..120
}

export interface ClipAudioDynamics {
  compressor: boolean;
  lowCut: boolean;
  normalize: boolean;
}

export type ProceduralSceneId =
  | 'gradient'
  | 'particles'
  | 'countdown'
  | 'cybergrid'
  | 'sunset'
  | 'aurora'
  | 'neonTunnel'
  | 'filmGrain'
  | 'waveform'
  | 'matrixRain'
  | 'oceanWaves'
  | 'bokehGold'
  | 'starfield'
  | 'fireEmbers'
  | 'equalizerBars'
  | 'rainGlass'
  | 'lavaLamp'
  | 'snowFall'
  | 'spotlightStage'
  | 'paperCollage'
  | 'cityNight'
  | 'confettiParty'
  | 'binaryPulse'
  | 'forestMist'
  | 'northernSea'
  | 'laserGrid'
  | 'autumnLeaves'
  | 'radarHud'
  | 'desertDunes'
  | 'lightningStorm'
  | 'sakuraDrift'
  | 'prismWaves'
  | 'deepOcean'
  | 'galaxySpiral'
  | 'neonRain'
  | 'goldenSparkles';

export type AudioSynthId =
  | 'electronic'
  | 'lofi'
  | 'ambient'
  | 'epic'
  | 'whoosh'
  | 'pop'
  | 'ding'
  | 'boom';

export type StickerKind =
  | 'badge-live'
  | 'cta-subscribe'
  | 'frame-cinema'
  | 'arrow-right'
  | 'star-burst'
  | 'progress-bar'
  | 'shape-rect'
  | 'shape-rounded'
  | 'shape-circle'
  | 'shape-ellipse'
  | 'shape-triangle'
  | 'shape-diamond'
  | 'shape-pentagon'
  | 'shape-hexagon'
  | 'shape-star'
  | 'shape-heart'
  | 'shape-arrow'
  | 'shape-line';

export function isGeometricShapeKind(kind?: StickerKind): boolean {
  return Boolean(kind && kind.startsWith('shape-'));
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'video' | 'image' | 'audio' | 'scene';
  duration: number;
  url?: string;
  sceneId?: ProceduralSceneId;
  synthId?: AudioSynthId;
  width?: number;
  height?: number;
  color: string;
  waveform?: number[];
}

export interface ClipAdjustments {
  brightness: number; // 0..200 (100 normal)
  contrast: number; // 0..200 (100 normal)
  saturation: number; // 0..200 (100 normal)
  hueRotate: number; // -180..180
  blur: number; // 0..10
  vignette: number; // 0..100
}

export interface ChromaKeySettings {
  enabled: boolean;
  color: string; // hex e.g. #00ff00
  tolerance: number; // 5..95
  softness: number; // 0..40
}

export interface VegasFxSettings {
  chromaKey: ChromaKeySettings;
  rgbSplit: number; // 0..24 px chromatic aberration
  scanlines: number; // 0..100 % CRT/VHS scanlines
  pixelate: number; // 0..24 px mosaic block size
  glow: number; // 0..100 % highlight bloom
  temperature: number; // -100..100 (cool to warm)
}

export interface AudioFxSettings {
  pan: number; // -1 (L) .. 0 (C) .. 1 (R)
  eqLow: number; // -12..12 dB
  eqMid: number; // -12..12 dB
  eqHigh: number; // -12..12 dB
  pitch: number; // -12..12 semitones (for synth/playback rate feel)
}

export interface ClipKeyframe {
  id: string;
  time: number; // seconds relative to clip start (0..duration)
  scale: number;
  posX: number;
  posY: number;
  rotation: number;
  opacity: number;
}

export interface TimelineMarker {
  id: string;
  time: number;
  label: string;
  color: string;
}

export interface TrackSettings {
  muted: boolean;
  solo: boolean;
  locked: boolean;
  volume: number; // 0..1.5
  blendMode: BlendModeId;
}

export interface ClipItem {
  id: string;
  track: TrackId;
  name: string;
  kind: 'video' | 'image' | 'audio' | 'scene' | 'text' | 'sticker';
  start: number; // seconds on timeline
  duration: number; // visible duration on timeline (seconds)
  trimStart: number; // source offset in seconds
  assetId?: string;
  sourceUrl?: string;
  sceneId?: ProceduralSceneId;
  synthId?: AudioSynthId;
  stickerKind?: StickerKind;
  color: string;
  // Transform & playback
  scale: number; // 0.15..4
  scaleX?: number; // independent horizontal squash/stretch multiplier (default 1)
  scaleY?: number; // independent vertical squash/stretch multiplier (default 1)
  posX: number; // -100..100 (% of frame)
  posY: number; // -100..100 (% of frame)
  rotation: number; // degrees
  flipH: boolean;
  flipV?: boolean;
  opacity: number; // 0..1
  speed: number; // 0.25..4
  volume: number; // 0..1.5
  muted: boolean;
  // Transitions, curves & color
  fadeIn: number;
  fadeOut: number;
  fadeCurve?: FadeCurveId;
  transitionIn: TransitionId;
  transitionOut?: TransitionId;
  filter: FilterPresetId;
  adjustments: ClipAdjustments;
  // Sony Vegas Pro extensions
  keyframes?: ClipKeyframe[];
  vegasFx?: VegasFxSettings;
  audioFx?: AudioFxSettings;
  // Alpha Player V1.007474 Pro extensions
  crop?: ClipCropSettings;
  mask?: ClipMaskSettings;
  colorGrade?: ClipColorGrade;
  shadow?: ClipShadowSettings;
  border?: ClipBorderSettings;
  speedCurve?: SpeedCurveId;
  audioDynamics?: ClipAudioDynamics;
  // Text styling
  text?: string;
  subText?: string;
  fontSize?: number;
  textColor?: string;
  bgColor?: string;
  textStyle?: 'clean' | 'box' | 'lowerThird' | 'outline' | 'boldTitle';
  textAlign?: 'left' | 'center' | 'right';
  textAnim?: TextAnimId;
  // Geometric shape styling
  shapeFill?: string;
  shapeStroke?: string;
  shapeStrokeWidth?: number;
  shapeFilled?: boolean;
  waveform?: number[];
}

export interface AlphaPlayerProject {
  id: string;
  name: string;
  aspectRatio: AspectRatioId;
  bgColor: string;
  fps: number;
  letterbox?: boolean;
  updatedAt: number;
  clips: ClipItem[];
  markers?: TimelineMarker[];
  loopStart?: number | null;
  loopEnd?: number | null;
  trackSettings?: Record<TrackId, TrackSettings>;
  extraTracks?: CustomTrackDef[];
}

export const DEFAULT_ADJUSTMENTS: ClipAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hueRotate: 0,
  blur: 0,
  vignette: 0,
};

export const DEFAULT_VEGAS_FX: VegasFxSettings = {
  chromaKey: {
    enabled: false,
    color: '#00d26a',
    tolerance: 38,
    softness: 12,
  },
  rgbSplit: 0,
  scanlines: 0,
  pixelate: 0,
  glow: 0,
  temperature: 0,
};

export const DEFAULT_AUDIO_FX: AudioFxSettings = {
  pan: 0,
  eqLow: 0,
  eqMid: 0,
  eqHigh: 0,
  pitch: 0,
};

export const BASE_TRACK_IDS: BaseTrackId[] = ['text', 'overlay', 'video', 'audio'];

export const DEFAULT_TRACK_SETTING: TrackSettings = {
  muted: false,
  solo: false,
  locked: false,
  volume: 1,
  blendMode: 'source-over',
};

export const DEFAULT_TRACK_SETTINGS: Record<TrackId, TrackSettings> = {
  text: { ...DEFAULT_TRACK_SETTING },
  overlay: { ...DEFAULT_TRACK_SETTING },
  video: { ...DEFAULT_TRACK_SETTING },
  audio: { ...DEFAULT_TRACK_SETTING },
};

export function getTrackKind(trackId: TrackId, extraTracks?: CustomTrackDef[]): BaseTrackId {
  if (trackId === 'text' || trackId === 'overlay' || trackId === 'video' || trackId === 'audio') {
    return trackId as BaseTrackId;
  }
  const found = extraTracks?.find((t) => t.id === trackId);
  if (found) return found.kind;
  if (trackId.startsWith('text')) return 'text';
  if (trackId.startsWith('overlay')) return 'overlay';
  if (trackId.startsWith('audio')) return 'audio';
  return 'video';
}

export function isAudioTrack(trackId: TrackId, extraTracks?: CustomTrackDef[]): boolean {
  return getTrackKind(trackId, extraTracks) === 'audio';
}

/** Returns visual tracks in bottom-to-top render order (video -> overlay -> text). */
export function getAllVisualTrackOrder(extraTracks?: CustomTrackDef[]): TrackId[] {
  const extras = extraTracks ?? [];
  const videoExtras = extras.filter((t) => t.kind === 'video').map((t) => t.id);
  const overlayExtras = extras.filter((t) => t.kind === 'overlay').map((t) => t.id);
  const textExtras = extras.filter((t) => t.kind === 'text').map((t) => t.id);
  return ['video', ...videoExtras, 'overlay', ...overlayExtras, 'text', ...textExtras];
}

export const BLEND_MODE_LABELS: Record<BlendModeId, string> = {
  'source-over': 'Normal',
  lighter: 'Adicionar (Add)',
  multiply: 'Multiplicar',
  screen: 'Tela (Screen)',
  overlay: 'Sobrepor',
};

export const FADE_CURVE_LABELS: Record<FadeCurveId, string> = {
  linear: 'Linear',
  fast: 'Rápida',
  slow: 'Lenta',
  smooth: 'Suave (S)',
  sharp: 'Acentuada',
};

export function applyFadeCurve(progress: number, curve: FadeCurveId = 'linear'): number {
  const p = Math.max(0, Math.min(1, progress));
  switch (curve) {
    case 'fast':
      return 1 - Math.pow(1 - p, 2.5);
    case 'slow':
      return Math.pow(p, 2.5);
    case 'smooth':
      return p * p * (3 - 2 * p);
    case 'sharp':
      return Math.pow(p, 4);
    default:
      return p;
  }
}

export function interpolateClipTransform(
  clip: ClipItem,
  localT: number
): { scale: number; posX: number; posY: number; rotation: number; opacity: number } {
  const kfs = clip.keyframes;
  if (!kfs || kfs.length === 0) {
    return {
      scale: clip.scale,
      posX: clip.posX,
      posY: clip.posY,
      rotation: clip.rotation,
      opacity: clip.opacity,
    };
  }
  const sorted = [...kfs].sort((a, b) => a.time - b.time);
  if (localT <= sorted[0].time) {
    const f = sorted[0];
    return { scale: f.scale, posX: f.posX, posY: f.posY, rotation: f.rotation, opacity: f.opacity };
  }
  const last = sorted[sorted.length - 1];
  if (localT >= last.time) {
    return { scale: last.scale, posX: last.posX, posY: last.posY, rotation: last.rotation, opacity: last.opacity };
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (localT >= a.time && localT <= b.time) {
      const span = Math.max(0.0001, b.time - a.time);
      const raw = (localT - a.time) / span;
      const t = raw * raw * (3 - 2 * raw); // smoothstep Vegas keyframe curve
      return {
        scale: a.scale + (b.scale - a.scale) * t,
        posX: a.posX + (b.posX - a.posX) * t,
        posY: a.posY + (b.posY - a.posY) * t,
        rotation: a.rotation + (b.rotation - a.rotation) * t,
        opacity: a.opacity + (b.opacity - a.opacity) * t,
      };
    }
  }
  return {
    scale: clip.scale,
    posX: clip.posX,
    posY: clip.posY,
    rotation: clip.rotation,
    opacity: clip.opacity,
  };
}

export const ASPECT_RATIOS: Record<
  AspectRatioId,
  { label: string; desc: string; w: number; h: number }
> = {
  '16:9': { label: '16:9', desc: 'YouTube / Widescreen', w: 1280, h: 720 },
  '9:16': { label: '9:16', desc: 'Reels / Shorts / TikTok', w: 720, h: 1280 },
  '1:1': { label: '1:1', desc: 'Feed Quadrado', w: 900, h: 900 },
  '4:5': { label: '4:5', desc: 'Retrato Social', w: 800, h: 1000 },
  '21:9': { label: '21:9', desc: 'Cinema Ultrawide', w: 1260, h: 540 },
};

export const FILTER_PRESETS: Record<
  FilterPresetId,
  { label: string; category: Exclude<FilterCategoryId, 'todos'>; css: string; preview: string }
> = {
  none: {
    label: 'Original',
    category: 'cinema',
    css: '',
    preview: 'linear-gradient(135deg,#334155,#64748b)',
  },
  cinematic: {
    label: 'Cinema',
    category: 'cinema',
    css: 'contrast(1.16) saturate(0.88) sepia(0.14)',
    preview: 'linear-gradient(135deg,#1e3a5f,#d97706)',
  },
  tealOrange: {
    label: 'Teal & Orange',
    category: 'cinema',
    css: 'contrast(1.22) saturate(1.3) hue-rotate(-8deg) sepia(0.18)',
    preview: 'linear-gradient(135deg,#0f766e,#ea580c)',
  },
  goldenHour: {
    label: 'Hora Dourada',
    category: 'cinema',
    css: 'brightness(1.06) contrast(1.08) saturate(1.28) sepia(0.28)',
    preview: 'linear-gradient(135deg,#7c2d12,#f59e0b,#fef08a)',
  },
  bleachBypass: {
    label: 'Bleach Bypass',
    category: 'cinema',
    css: 'contrast(1.42) saturate(0.45) brightness(0.96)',
    preview: 'linear-gradient(135deg,#0f172a,#64748b,#cbd5e1)',
  },
  nordic: {
    label: 'Nórdico Frio',
    category: 'cinema',
    css: 'contrast(1.08) saturate(0.68) brightness(1.04) hue-rotate(175deg)',
    preview: 'linear-gradient(135deg,#1e293b,#475569,#93c5fd)',
  },
  emerald: {
    label: 'Esmeralda Sci-Fi',
    category: 'cinema',
    css: 'contrast(1.24) saturate(1.05) hue-rotate(78deg) brightness(0.94)',
    preview: 'linear-gradient(135deg,#022c22,#059669,#6ee7b7)',
  },
  sepia: {
    label: 'Sépia',
    category: 'vintage',
    css: 'sepia(0.85) contrast(1.06)',
    preview: 'linear-gradient(135deg,#451a03,#d6a874)',
  },
  vintage70: {
    label: 'Anos 70',
    category: 'vintage',
    css: 'sepia(0.45) contrast(0.9) saturate(1.15) brightness(1.08)',
    preview: 'linear-gradient(135deg,#92400e,#fde68a)',
  },
  kodakGold: {
    label: 'Filme Kodak',
    category: 'vintage',
    css: 'sepia(0.24) contrast(1.12) saturate(1.26) brightness(1.03)',
    preview: 'linear-gradient(135deg,#78350f,#fbbf24,#fef3c7)',
  },
  fujiVelvia: {
    label: 'Fuji Velvia',
    category: 'vintage',
    css: 'contrast(1.18) saturate(1.48) brightness(0.98) hue-rotate(-6deg)',
    preview: 'linear-gradient(135deg,#064e3b,#0284c7,#a855f7)',
  },
  matteFade: {
    label: 'Matte Fade',
    category: 'vintage',
    css: 'contrast(0.84) brightness(1.1) saturate(0.82) sepia(0.1)',
    preview: 'linear-gradient(135deg,#3f3f46,#a1a1aa,#e4e4e7)',
  },
  retro: {
    label: 'Retrô VHS',
    category: 'vintage',
    css: 'sepia(0.32) saturate(1.25) contrast(0.94) brightness(1.06)',
    preview: 'linear-gradient(135deg,#7c2d12,#f59e0b)',
  },
  vivid: {
    label: 'Vívido',
    category: 'cor',
    css: 'saturate(1.55) contrast(1.12)',
    preview: 'linear-gradient(135deg,#ec4899,#6366f1)',
  },
  warmSunset: {
    label: 'Sunset Quente',
    category: 'cor',
    css: 'sepia(0.36) saturate(1.52) hue-rotate(-14deg) brightness(1.04)',
    preview: 'linear-gradient(135deg,#9a3412,#f97316,#f43f5e)',
  },
  cool: {
    label: 'Frio',
    category: 'cor',
    css: 'hue-rotate(190deg) saturate(0.9) brightness(1.04)',
    preview: 'linear-gradient(135deg,#0c4a6e,#38bdf8)',
  },
  arctic: {
    label: 'Ártico',
    category: 'cor',
    css: 'brightness(1.12) contrast(1.08) saturate(0.75) hue-rotate(182deg)',
    preview: 'linear-gradient(135deg,#0369a1,#7dd3fc,#f0f9ff)',
  },
  bw: {
    label: 'P&B Clássico',
    category: 'pb',
    css: 'grayscale(1) contrast(1.15)',
    preview: 'linear-gradient(135deg,#18181b,#d4d4d8)',
  },
  silverGelatin: {
    label: 'P&B Prata',
    category: 'pb',
    css: 'grayscale(1) contrast(1.36) brightness(1.04)',
    preview: 'linear-gradient(135deg,#09090b,#71717a,#f4f4f5)',
  },
  noir: {
    label: 'Noir Dramático',
    category: 'pb',
    css: 'grayscale(1) contrast(1.58) brightness(0.88)',
    preview: 'linear-gradient(135deg,#020617,#334155)',
  },
  cyberpunk: {
    label: 'Cyberpunk',
    category: 'criativo',
    css: 'contrast(1.28) saturate(1.75) hue-rotate(25deg)',
    preview: 'linear-gradient(135deg,#db2777,#06b6d4)',
  },
  vaporwave: {
    label: 'Vaporwave',
    category: 'criativo',
    css: 'contrast(1.14) saturate(1.65) hue-rotate(-38deg) brightness(1.08)',
    preview: 'linear-gradient(135deg,#c026d3,#818cf8,#22d3ee)',
  },
  dreamy: {
    label: 'Sonho Pastel',
    category: 'criativo',
    css: 'brightness(1.14) contrast(0.88) saturate(1.18) blur(0.4px)',
    preview: 'linear-gradient(135deg,#fbcfe8,#c4b5fd,#bae6fd)',
  },
  infrared: {
    label: 'Infravermelho',
    category: 'criativo',
    css: 'hue-rotate(285deg) saturate(1.6) contrast(1.22)',
    preview: 'linear-gradient(135deg,#831843,#f472b6,#fef2f2)',
  },
  blockbuster: {
    label: 'Blockbuster Azul',
    category: 'cinema',
    css: 'contrast(1.3) saturate(1.18) brightness(0.95) hue-rotate(12deg)',
    preview: 'linear-gradient(135deg,#0f172a,#0284c7,#f59e0b)',
  },
  thrillerDark: {
    label: 'Suspense Sombrio',
    category: 'cinema',
    css: 'contrast(1.38) saturate(0.58) brightness(0.84) hue-rotate(165deg)',
    preview: 'linear-gradient(135deg,#020617,#1e293b,#334155)',
  },
  indieWarm: {
    label: 'Indie Quente',
    category: 'cinema',
    css: 'contrast(0.95) saturate(1.08) sepia(0.28) brightness(1.05)',
    preview: 'linear-gradient(135deg,#451a03,#b45309,#fde68a)',
  },
  polaroid: {
    label: 'Polaroid',
    category: 'vintage',
    css: 'contrast(0.92) brightness(1.12) saturate(0.88) sepia(0.22)',
    preview: 'linear-gradient(135deg,#d6d3d1,#a8a29e,#fef3c7)',
  },
  super8: {
    label: 'Super 8mm',
    category: 'vintage',
    css: 'sepia(0.52) contrast(1.16) saturate(0.92) brightness(0.96)',
    preview: 'linear-gradient(135deg,#292524,#92400e,#d97706)',
  },
  sepiaNoir: {
    label: 'Sépia Noir',
    category: 'vintage',
    css: 'sepia(0.68) contrast(1.42) brightness(0.88)',
    preview: 'linear-gradient(135deg,#1c1917,#57534e,#a8a29e)',
  },
  sunsetGlow: {
    label: 'Brilho Poente',
    category: 'cor',
    css: 'saturate(1.62) contrast(1.1) sepia(0.22) hue-rotate(-18deg) brightness(1.06)',
    preview: 'linear-gradient(135deg,#7f1d1d,#f97316,#fde047)',
  },
  oceanic: {
    label: 'Oceânico',
    category: 'cor',
    css: 'saturate(1.28) contrast(1.1) hue-rotate(155deg) brightness(1.02)',
    preview: 'linear-gradient(135deg,#083344,#0891b2,#67e8f9)',
  },
  tropical: {
    label: 'Tropical',
    category: 'cor',
    css: 'saturate(1.7) contrast(1.14) brightness(1.06) hue-rotate(6deg)',
    preview: 'linear-gradient(135deg,#047857,#14b8a6,#facc15)',
  },
  highKey: {
    label: 'P&B High-Key',
    category: 'pb',
    css: 'grayscale(1) brightness(1.24) contrast(1.22)',
    preview: 'linear-gradient(135deg,#71717a,#e4e4e7,#ffffff)',
  },
  charcoal: {
    label: 'Carvão Fosco',
    category: 'pb',
    css: 'grayscale(1) contrast(1.28) brightness(0.9)',
    preview: 'linear-gradient(135deg,#09090b,#27272a,#52525b)',
  },
  duotoneNeon: {
    label: 'Duotone Roxo',
    category: 'criativo',
    css: 'sepia(1) hue-rotate(235deg) saturate(2.1) contrast(1.2)',
    preview: 'linear-gradient(135deg,#3b0764,#9333ea,#22d3ee)',
  },
  hyperSpace: {
    label: 'Hiperespaço',
    category: 'cinema',
    css: 'contrast(1.36) saturate(1.22) brightness(0.92) hue-rotate(205deg)',
    preview: 'linear-gradient(135deg,#020617,#1d4ed8,#38bdf8)',
  },
  moodyTeal: {
    label: 'Teal Sombrio',
    category: 'cinema',
    css: 'contrast(1.28) saturate(0.76) brightness(0.9) hue-rotate(142deg)',
    preview: 'linear-gradient(135deg,#042f2e,#0f766e,#475569)',
  },
  bleachWarm: {
    label: 'Bleach Quente',
    category: 'cinema',
    css: 'contrast(1.44) saturate(0.62) sepia(0.22) brightness(0.95)',
    preview: 'linear-gradient(135deg,#1c1917,#78350f,#d6d3d1)',
  },
  agfaVista: {
    label: 'Agfa Vista',
    category: 'vintage',
    css: 'contrast(1.14) saturate(1.32) sepia(0.18) hue-rotate(-4deg)',
    preview: 'linear-gradient(135deg,#0f766e,#ca8a04,#dc2626)',
  },
  faded70s: {
    label: 'Desbotado 70s',
    category: 'vintage',
    css: 'contrast(0.82) brightness(1.14) saturate(0.78) sepia(0.3)',
    preview: 'linear-gradient(135deg,#78716c,#d6b88d,#fef3c7)',
  },
  sepiaWarm: {
    label: 'Sépia Âmbar',
    category: 'vintage',
    css: 'sepia(0.72) saturate(1.28) contrast(1.08) brightness(1.02)',
    preview: 'linear-gradient(135deg,#431407,#b45309,#fde68a)',
  },
  warmHoney: {
    label: 'Mel Dourado',
    category: 'cor',
    css: 'saturate(1.36) brightness(1.08) sepia(0.2) contrast(1.06)',
    preview: 'linear-gradient(135deg,#92400e,#f59e0b,#fef9c3)',
  },
  crispStudio: {
    label: 'Estúdio Nítido',
    category: 'cor',
    css: 'contrast(1.18) saturate(1.12) brightness(1.05)',
    preview: 'linear-gradient(135deg,#1e293b,#64748b,#f8fafc)',
  },
  coralSunset: {
    label: 'Coral Tropical',
    category: 'cor',
    css: 'saturate(1.58) hue-rotate(-24deg) contrast(1.1) brightness(1.04)',
    preview: 'linear-gradient(135deg,#be123c,#fb7185,#fed7aa)',
  },
  dramaticInk: {
    label: 'P&B Nanquim',
    category: 'pb',
    css: 'grayscale(1) contrast(1.75) brightness(0.92)',
    preview: 'linear-gradient(135deg,#000000,#18181b,#e4e4e7)',
  },
  silverMist: {
    label: 'Névoa Prata',
    category: 'pb',
    css: 'grayscale(1) contrast(0.9) brightness(1.18)',
    preview: 'linear-gradient(135deg,#52525b,#a1a1aa,#f4f4f5)',
  },
  synthwave80: {
    label: 'Synthwave 80s',
    category: 'criativo',
    css: 'contrast(1.26) saturate(1.9) hue-rotate(-28deg) brightness(1.02)',
    preview: 'linear-gradient(135deg,#4c1d95,#ec4899,#22d3ee)',
  },
  cinemaTeal: {
    label: 'Teal Cinema Pro',
    category: 'cinema',
    css: 'contrast(1.26) saturate(1.12) hue-rotate(14deg) brightness(0.95)',
    preview: 'linear-gradient(135deg,#083344,#0e7490,#f59e0b)',
  },
  stageAmber: {
    label: 'Palco Âmbar',
    category: 'cinema',
    css: 'contrast(1.3) saturate(1.34) sepia(0.26) brightness(0.94)',
    preview: 'linear-gradient(135deg,#1c1917,#b45309,#fde047)',
  },
  neoTokyo: {
    label: 'Neo Tóquio',
    category: 'cinema',
    css: 'contrast(1.34) saturate(1.56) hue-rotate(42deg) brightness(0.92)',
    preview: 'linear-gradient(135deg,#0f172a,#7e22ce,#22d3ee)',
  },
  linenFade: {
    label: 'Linho Suave',
    category: 'vintage',
    css: 'contrast(0.88) brightness(1.1) saturate(0.76) sepia(0.24)',
    preview: 'linear-gradient(135deg,#d6d3d1,#e7e5e4,#fef3c7)',
  },
  daguerreotype: {
    label: 'Daguerreótipo',
    category: 'vintage',
    css: 'sepia(0.92) contrast(1.32) brightness(0.9) grayscale(0.2)',
    preview: 'linear-gradient(135deg,#292524,#78716c,#d6b88d)',
  },
  polaroidWarm: {
    label: 'Polaroid Quente',
    category: 'vintage',
    css: 'contrast(0.95) brightness(1.08) saturate(1.14) sepia(0.32)',
    preview: 'linear-gradient(135deg,#92400e,#d97706,#fef3c7)',
  },
  champagneGold: {
    label: 'Champanhe',
    category: 'cor',
    css: 'brightness(1.1) contrast(1.08) saturate(1.18) sepia(0.22)',
    preview: 'linear-gradient(135deg,#78350f,#eab308,#fef9c3)',
  },
  glacialBlue: {
    label: 'Azul Glacial',
    category: 'cor',
    css: 'brightness(1.12) contrast(1.1) saturate(0.88) hue-rotate(188deg)',
    preview: 'linear-gradient(135deg,#0c4a6e,#38bdf8,#e0f2fe)',
  },
  mintFresh: {
    label: 'Menta Fresca',
    category: 'cor',
    css: 'brightness(1.06) contrast(1.06) saturate(1.22) hue-rotate(96deg)',
    preview: 'linear-gradient(135deg,#065f46,#34d399,#d1fae5)',
  },
  graphite: {
    label: 'Grafite',
    category: 'pb',
    css: 'grayscale(1) contrast(1.22) brightness(0.96)',
    preview: 'linear-gradient(135deg,#18181b,#52525b,#a1a1aa)',
  },
  moonlightBW: {
    label: 'Luar P&B',
    category: 'pb',
    css: 'grayscale(1) contrast(1.48) brightness(0.84)',
    preview: 'linear-gradient(135deg,#020617,#1e293b,#94a3b8)',
  },
  prismGlow: {
    label: 'Prisma Neon',
    category: 'criativo',
    css: 'contrast(1.2) saturate(1.88) hue-rotate(-52deg) brightness(1.06)',
    preview: 'linear-gradient(135deg,#a21caf,#f59e0b,#06b6d4)',
  },
  cyberAmber: {
    label: 'Âmbar Noturno',
    category: 'cinema',
    css: 'contrast(1.28) saturate(1.22) sepia(0.3) hue-rotate(-10deg) brightness(0.92)',
    preview: 'linear-gradient(135deg,#0f172a,#b45309,#fbbf24)',
  },
  thrillerSlate: {
    label: 'Ardósia Suspense',
    category: 'cinema',
    css: 'contrast(1.36) saturate(0.54) brightness(0.86) hue-rotate(192deg)',
    preview: 'linear-gradient(135deg,#020617,#334155,#64748b)',
  },
  goldCinema: {
    label: 'Ouro Cinema',
    category: 'cinema',
    css: 'contrast(1.22) saturate(1.32) sepia(0.34) brightness(1.02)',
    preview: 'linear-gradient(135deg,#451a03,#d97706,#fef08a)',
  },
  fadedKodak: {
    label: 'Kodak Desbotado',
    category: 'vintage',
    css: 'contrast(0.86) brightness(1.1) saturate(0.86) sepia(0.26)',
    preview: 'linear-gradient(135deg,#78716c,#d97706,#fef3c7)',
  },
  sepiaFilm: {
    label: 'Filme Sépia 60s',
    category: 'vintage',
    css: 'sepia(0.78) contrast(1.12) brightness(0.96)',
    preview: 'linear-gradient(135deg,#292524,#92400e,#e7d8c3)',
  },
  vintageRose: {
    label: 'Rosa Vintage',
    category: 'vintage',
    css: 'sepia(0.32) saturate(0.96) hue-rotate(-18deg) brightness(1.06) contrast(0.92)',
    preview: 'linear-gradient(135deg,#881337,#fda4af,#fef3c7)',
  },
  partyPop: {
    label: 'Festa Vibrante',
    category: 'cor',
    css: 'saturate(1.72) contrast(1.16) brightness(1.08)',
    preview: 'linear-gradient(135deg,#db2777,#facc15,#06b6d4)',
  },
  carbonBlue: {
    label: 'Carbono Azul',
    category: 'cor',
    css: 'contrast(1.26) saturate(1.05) brightness(0.94) hue-rotate(196deg)',
    preview: 'linear-gradient(135deg,#020617,#0369a1,#38bdf8)',
  },
  cobaltPro: {
    label: 'Cobalto Pro',
    category: 'cor',
    css: 'contrast(1.2) saturate(1.38) hue-rotate(172deg) brightness(1.02)',
    preview: 'linear-gradient(135deg,#1e1b4b,#2563eb,#60a5fa)',
  },
  emeraldMist: {
    label: 'Esmeralda Névoa',
    category: 'cor',
    css: 'contrast(1.04) saturate(1.16) brightness(1.04) hue-rotate(84deg)',
    preview: 'linear-gradient(135deg,#064e3b,#10b981,#a7f3d0)',
  },
  roseDusk: {
    label: 'Crepúsculo Rosa',
    category: 'cor',
    css: 'saturate(1.28) hue-rotate(-26deg) brightness(1.02) contrast(1.08)',
    preview: 'linear-gradient(135deg,#3b0764,#be185d,#fdba74)',
  },
  classicSilver: {
    label: 'Prata Clássico',
    category: 'pb',
    css: 'grayscale(1) contrast(1.3) brightness(1.02)',
    preview: 'linear-gradient(135deg,#111827,#6b7280,#f3f4f6)',
  },
  arcticDrama: {
    label: 'Ártico Dramático',
    category: 'cinema',
    css: 'contrast(1.32) saturate(0.72) brightness(0.96) hue-rotate(184deg)',
    preview: 'linear-gradient(135deg,#082f49,#0284c7,#e0f2fe)',
  },
  goldenNoir: {
    label: 'Noir Dourado',
    category: 'cinema',
    css: 'contrast(1.42) saturate(0.68) sepia(0.32) brightness(0.88)',
    preview: 'linear-gradient(135deg,#09090b,#78350f,#fbbf24)',
  },
  crimsonCine: {
    label: 'Carmesim Cinema',
    category: 'cinema',
    css: 'contrast(1.34) saturate(1.44) hue-rotate(-32deg) brightness(0.92)',
    preview: 'linear-gradient(135deg,#1f060a,#b91c1c,#fb7185)',
  },
  vintage80: {
    label: 'Anos 80 Pop',
    category: 'vintage',
    css: 'sepia(0.22) contrast(1.12) saturate(1.46) hue-rotate(-14deg) brightness(1.05)',
    preview: 'linear-gradient(135deg,#4c1d95,#ec4899,#fbbf24)',
  },
  burntFilm: {
    label: 'Filme Queimado',
    category: 'vintage',
    css: 'sepia(0.6) contrast(1.26) saturate(1.18) brightness(0.94)',
    preview: 'linear-gradient(135deg,#271307,#b45309,#f97316)',
  },
  sepiaSoft: {
    label: 'Sépia Suave',
    category: 'vintage',
    css: 'sepia(0.48) contrast(0.94) brightness(1.08) saturate(0.92)',
    preview: 'linear-gradient(135deg,#57534e,#d6b88d,#fef9c3)',
  },
  autumnAmber: {
    label: 'Âmbar de Outono',
    category: 'cor',
    css: 'saturate(1.48) sepia(0.28) hue-rotate(-16deg) contrast(1.1) brightness(1.03)',
    preview: 'linear-gradient(135deg,#7c2d12,#ea580c,#facc15)',
  },
  electricBlue: {
    label: 'Azul Elétrico',
    category: 'cor',
    css: 'saturate(1.66) contrast(1.22) hue-rotate(195deg) brightness(1.04)',
    preview: 'linear-gradient(135deg,#1e1b4b,#0284c7,#22d3ee)',
  },
  peachGlow: {
    label: 'Pêssego Solar',
    category: 'cor',
    css: 'brightness(1.08) saturate(1.32) sepia(0.22) hue-rotate(-22deg) contrast(1.04)',
    preview: 'linear-gradient(135deg,#be123c,#fb923c,#fef3c7)',
  },
  darkMatteBW: {
    label: 'P&B Fosco Escuro',
    category: 'pb',
    css: 'grayscale(1) contrast(1.12) brightness(0.84)',
    preview: 'linear-gradient(135deg,#020617,#27272a,#71717a)',
  },
  acidLime: {
    label: 'Lima Ácido',
    category: 'criativo',
    css: 'contrast(1.28) saturate(1.82) hue-rotate(62deg) brightness(1.04)',
    preview: 'linear-gradient(135deg,#052e16,#65a30d,#bef264)',
  },
  ultraviolet: {
    label: 'Ultravioleta',
    category: 'criativo',
    css: 'contrast(1.26) saturate(1.92) hue-rotate(255deg) brightness(1.02)',
    preview: 'linear-gradient(135deg,#1e1b4b,#7e22ce,#e879f9)',
  },
  desertGold: {
    label: 'Ouro do Deserto',
    category: 'cinema',
    css: 'contrast(1.24) saturate(1.34) sepia(0.38) brightness(1.02)',
    preview: 'linear-gradient(135deg,#451a03,#d97706,#fcd34d)',
  },
  stormBlue: {
    label: 'Tempestade Azul',
    category: 'cinema',
    css: 'contrast(1.38) saturate(0.68) brightness(0.88) hue-rotate(196deg)',
    preview: 'linear-gradient(135deg,#020617,#1e3a5f,#60a5fa)',
  },
  velvetNoir: {
    label: 'Veludo Sombrio',
    category: 'cinema',
    css: 'contrast(1.46) saturate(0.52) brightness(0.84) sepia(0.14)',
    preview: 'linear-gradient(135deg,#09090b,#3f1d2e,#78716c)',
  },
  kodakEktar: {
    label: 'Kodak Ektar',
    category: 'vintage',
    css: 'contrast(1.2) saturate(1.48) sepia(0.16) hue-rotate(-5deg)',
    preview: 'linear-gradient(135deg,#7c2d12,#ef4444,#f59e0b)',
  },
  chrome60s: {
    label: 'Cromo Anos 60',
    category: 'vintage',
    css: 'sepia(0.36) contrast(1.18) saturate(0.82) brightness(1.02)',
    preview: 'linear-gradient(135deg,#292524,#64748b,#fde68a)',
  },
  parchment: {
    label: 'Pergaminho',
    category: 'vintage',
    css: 'sepia(0.64) contrast(0.92) brightness(1.1) saturate(0.86)',
    preview: 'linear-gradient(135deg,#78350f,#d6b88d,#fef3c7)',
  },
  sakuraPink: {
    label: 'Rosa Sakura',
    category: 'cor',
    css: 'brightness(1.08) saturate(1.26) hue-rotate(-32deg) contrast(1.04)',
    preview: 'linear-gradient(135deg,#9d174d,#f472b6,#fce7f3)',
  },
  sunsetBronze: {
    label: 'Bronze Solar',
    category: 'cor',
    css: 'sepia(0.3) saturate(1.42) contrast(1.16) brightness(0.98)',
    preview: 'linear-gradient(135deg,#431407,#b45309,#fdba74)',
  },
  emeraldGlow: {
    label: 'Brilho Esmeralda',
    category: 'cor',
    css: 'saturate(1.46) contrast(1.14) hue-rotate(88deg) brightness(1.04)',
    preview: 'linear-gradient(135deg,#022c22,#10b981,#6ee7b7)',
  },
  newspaperBW: {
    label: 'Jornal P&B',
    category: 'pb',
    css: 'grayscale(1) contrast(1.52) brightness(1.06)',
    preview: 'linear-gradient(135deg,#18181b,#a1a1aa,#fafafa)',
  },
  cyberViolet: {
    label: 'Violeta Cyber',
    category: 'criativo',
    css: 'contrast(1.3) saturate(1.85) hue-rotate(268deg) brightness(1.04)',
    preview: 'linear-gradient(135deg,#312e81,#7c3aed,#22d3ee)',
  },
  solarFlare: {
    label: 'Explosão Solar',
    category: 'criativo',
    css: 'contrast(1.28) saturate(1.94) hue-rotate(-18deg) brightness(1.08)',
    preview: 'linear-gradient(135deg,#9a3412,#f97316,#fde047)',
  },
  abyssalBlue: {
    label: 'Azul Abissal',
    category: 'cinema',
    css: 'contrast(1.32) saturate(1.18) brightness(0.9) hue-rotate(174deg)',
    preview: 'linear-gradient(135deg,#020617,#0e7490,#22d3ee)',
  },
  royalGold: {
    label: 'Ouro Real',
    category: 'cinema',
    css: 'contrast(1.28) saturate(1.36) sepia(0.32) brightness(1.04)',
    preview: 'linear-gradient(135deg,#1c1917,#b45309,#fef08a)',
  },
  tokyoRain: {
    label: 'Chuva de Tóquio',
    category: 'cinema',
    css: 'contrast(1.36) saturate(1.52) hue-rotate(28deg) brightness(0.92)',
    preview: 'linear-gradient(135deg,#0f172a,#ec4899,#06b6d4)',
  },
  polaroidCool: {
    label: 'Polaroid Fria',
    category: 'vintage',
    css: 'contrast(0.9) brightness(1.1) saturate(0.84) hue-rotate(165deg)',
    preview: 'linear-gradient(135deg,#334155,#94a3b8,#e0f2fe)',
  },
  sepiaAntique: {
    label: 'Sépia Antigo',
    category: 'vintage',
    css: 'sepia(0.9) contrast(1.14) brightness(0.94)',
    preview: 'linear-gradient(135deg,#292524,#78350f,#d6b88d)',
  },
  fadeCinema: {
    label: 'Cinema Desbotado',
    category: 'vintage',
    css: 'contrast(0.88) brightness(1.06) saturate(0.8) sepia(0.18)',
    preview: 'linear-gradient(135deg,#27272a,#71717a,#d4d4d8)',
  },
  biolumCyan: {
    label: 'Ciano Biolum',
    category: 'cor',
    css: 'saturate(1.62) contrast(1.18) hue-rotate(162deg) brightness(1.06)',
    preview: 'linear-gradient(135deg,#083344,#06b6d4,#a5f3fc)',
  },
  crimsonRose: {
    label: 'Rosa Carmim',
    category: 'cor',
    css: 'saturate(1.48) contrast(1.16) hue-rotate(-36deg) brightness(1.02)',
    preview: 'linear-gradient(135deg,#4c0519,#e11d48,#fda4af)',
  },
  summerGold: {
    label: 'Ouro de Verão',
    category: 'cor',
    css: 'saturate(1.44) brightness(1.1) sepia(0.24) contrast(1.08)',
    preview: 'linear-gradient(135deg,#92400e,#f59e0b,#fef9c3)',
  },
  obsidianBW: {
    label: 'Obsidiana P&B',
    category: 'pb',
    css: 'grayscale(1) contrast(1.66) brightness(0.82)',
    preview: 'linear-gradient(135deg,#000000,#27272a,#71717a)',
  },
  neonMagenta: {
    label: 'Magenta Neon',
    category: 'criativo',
    css: 'contrast(1.3) saturate(1.95) hue-rotate(-46deg) brightness(1.06)',
    preview: 'linear-gradient(135deg,#3b0764,#db2777,#f472b6)',
  },
  galaxyTeal: {
    label: 'Galáxia Teal',
    category: 'criativo',
    css: 'contrast(1.32) saturate(1.72) hue-rotate(138deg) brightness(1.02)',
    preview: 'linear-gradient(135deg,#0f172a,#0d9488,#a855f7)',
  },
};

export const FILTER_CATEGORY_LABELS: Record<FilterCategoryId, string> = {
  todos: 'Todos',
  cinema: 'Cinema',
  vintage: 'Vintage',
  cor: 'Cor',
  pb: 'P&B',
  criativo: 'Criativo',
};

export const TRANSITION_LABELS: Record<TransitionId, string> = {
  none: 'Nenhuma',
  fade: 'Fade preto',
  dissolve: 'Dissolver',
  slideLeft: 'Deslizar esq.',
  slideRight: 'Deslizar dir.',
  zoomIn: 'Zoom suave',
  flash: 'Flash branco',
};

export const TEXT_ANIM_LABELS: Record<TextAnimId, string> = {
  none: 'Estático',
  fade: 'Fade',
  slideUp: 'Subir',
  slideDown: 'Descer',
  pop: 'Pop',
  typewriter: 'Digitação',
  zoomBlur: 'Zoom suave',
  glitch: 'Glitch',
  wave: 'Onda',
};

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

/** Sony Vegas Pro SMPTE timecode: HH:MM:SS;FF */
export function formatTimecodeSMPTE(sec: number, fps = 30): string {
  const safe = Math.max(0, sec);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const frame = Math.floor((safe - Math.floor(safe)) * fps);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')};${String(frame).padStart(2, '0')}`;
}

export function uid(prefix = 'clip'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;
}
