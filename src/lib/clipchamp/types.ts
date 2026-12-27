export type AspectRatioId = '16:9' | '9:16' | '1:1' | '4:5' | '21:9';

export type TrackId = 'text' | 'video' | 'overlay' | 'audio';

export type FilterPresetId =
  | 'none'
  | 'cinematic'
  | 'bw'
  | 'sepia'
  | 'vivid'
  | 'cool'
  | 'retro'
  | 'noir';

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
  | 'sunset';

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

export interface ClipItem {
  id: string;
  track: TrackId;
  name: string;
  kind: 'video' | 'image' | 'audio' | 'scene' | 'text' | 'sticker';
  start: number; // seconds on timeline
  duration: number; // visible duration on timeline (seconds)
  trimStart: number; // source offset in seconds
  assetId?: string;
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
  // Transitions & color
  fadeIn: number;
  fadeOut: number;
  transitionIn: TransitionId;
  filter: FilterPresetId;
  adjustments: ClipAdjustments;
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
}

export const DEFAULT_ADJUSTMENTS: ClipAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hueRotate: 0,
  blur: 0,
  vignette: 0,
};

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
  { label: string; css: string; preview: string }
> = {
  none: { label: 'Original', css: '', preview: 'linear-gradient(135deg,#334155,#64748b)' },
  cinematic: {
    label: 'Cinema',
    css: 'contrast(1.16) saturate(0.88) sepia(0.14)',
    preview: 'linear-gradient(135deg,#1e3a5f,#d97706)',
  },
  bw: {
    label: 'P&B',
    css: 'grayscale(1) contrast(1.15)',
    preview: 'linear-gradient(135deg,#18181b,#d4d4d8)',
  },
  sepia: {
    label: 'Sépia',
    css: 'sepia(0.85) contrast(1.06)',
    preview: 'linear-gradient(135deg,#451a03,#d6a874)',
  },
  vivid: {
    label: 'Vívido',
    css: 'saturate(1.55) contrast(1.12)',
    preview: 'linear-gradient(135deg,#ec4899,#6366f1)',
  },
  cool: {
    label: 'Frio',
    css: 'hue-rotate(190deg) saturate(0.9) brightness(1.04)',
    preview: 'linear-gradient(135deg,#0c4a6e,#38bdf8)',
  },
  retro: {
    label: 'Retrô VHS',
    css: 'sepia(0.32) saturate(1.25) contrast(0.94) brightness(1.06)',
    preview: 'linear-gradient(135deg,#7c2d12,#f59e0b)',
  },
  noir: {
    label: 'Noir',
    css: 'grayscale(1) contrast(1.5) brightness(0.92)',
    preview: 'linear-gradient(135deg,#09090b,#52525b)',
  },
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

export function uid(prefix = 'clip'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;
}
