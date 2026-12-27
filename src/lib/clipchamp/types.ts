export type AspectRatioId = '16:9' | '9:16' | '1:1' | '4:5' | '21:9';

export type TrackId = 'text' | 'video' | 'overlay' | 'audio';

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
  | 'duotoneNeon';

export type TransitionId =
  | 'none'
  | 'fade'
  | 'dissolve'
  | 'slideLeft'
  | 'slideRight'
  | 'zoomIn'
  | 'flash';

export type TextAnimId = 'none' | 'fade' | 'slideUp' | 'pop' | 'typewriter';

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
  | 'bokehGold';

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
  | 'progress-bar';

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
  scale: number; // 0.3..3
  posX: number; // -100..100 (% of frame)
  posY: number; // -100..100 (% of frame)
  rotation: number; // degrees
  flipH: boolean;
  opacity: number; // 0..1
  speed: number; // 0.25..4
  volume: number; // 0..1.5
  muted: boolean;
  // Transitions, curves & color
  fadeIn: number;
  fadeOut: number;
  fadeCurve?: FadeCurveId;
  transitionIn: TransitionId;
  filter: FilterPresetId;
  adjustments: ClipAdjustments;
  // Sony Vegas Pro extensions
  keyframes?: ClipKeyframe[];
  vegasFx?: VegasFxSettings;
  audioFx?: AudioFxSettings;
  // Text styling
  text?: string;
  subText?: string;
  fontSize?: number;
  textColor?: string;
  bgColor?: string;
  textStyle?: 'clean' | 'box' | 'lowerThird' | 'outline' | 'boldTitle';
  textAlign?: 'left' | 'center' | 'right';
  textAnim?: TextAnimId;
  waveform?: number[];
}

export interface ClipchampProject {
  id: string;
  name: string;
  aspectRatio: AspectRatioId;
  bgColor: string;
  fps: number;
  updatedAt: number;
  clips: ClipItem[];
  markers?: TimelineMarker[];
  loopStart?: number | null;
  loopEnd?: number | null;
  trackSettings?: Record<TrackId, TrackSettings>;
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

export const DEFAULT_TRACK_SETTINGS: Record<TrackId, TrackSettings> = {
  text: { muted: false, solo: false, locked: false, volume: 1, blendMode: 'source-over' },
  overlay: { muted: false, solo: false, locked: false, volume: 1, blendMode: 'source-over' },
  video: { muted: false, solo: false, locked: false, volume: 1, blendMode: 'source-over' },
  audio: { muted: false, solo: false, locked: false, volume: 1, blendMode: 'source-over' },
};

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
  pop: 'Pop',
  typewriter: 'Digitação',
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
