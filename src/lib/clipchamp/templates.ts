import { AUDIO_SYNTH_LIBRARY } from './audio';
import {
  DEFAULT_ADJUSTMENTS,
  uid,
  type AspectRatioId,
  type ClipchampProject,
  type ClipItem,
  type ProceduralSceneId,
  type StickerKind,
  type TextAnimId,
} from './types';

export interface ScenePresetDef {
  id: ProceduralSceneId;
  name: string;
  duration: number;
  color: string;
  preview: string;
}

export const PROCEDURAL_SCENES: ScenePresetDef[] = [
  {
    id: 'gradient',
    name: 'Gradiente Dinâmico',
    duration: 5,
    color: '#6d4aff',
    preview: 'linear-gradient(135deg,#7c5cff,#2563eb,#0b1020)',
  },
  {
    id: 'sunset',
    name: 'Pôr do Sol Cinema',
    duration: 6,
    color: '#ea580c',
    preview: 'linear-gradient(180deg,#1e1b4b,#c2410c,#f59e0b)',
  },
  {
    id: 'particles',
    name: 'Partículas Bokeh',
    duration: 6,
    color: '#38bdf8',
    preview: 'radial-gradient(circle at 30% 30%,#7c5cff,#090f1d)',
  },
  {
    id: 'cybergrid',
    name: 'Grade Horizonte',
    duration: 6,
    color: '#0ea5e9',
    preview: 'linear-gradient(180deg,#0b1024,#1e3a5f,#0ea5e9)',
  },
  {
    id: 'countdown',
    name: 'Contagem 5s',
    duration: 5,
    color: '#8b5cf6',
    preview: 'radial-gradient(circle,#7c5cff 0%,#12131a 68%)',
  },
];

export interface TextPresetDef {
  id: string;
  label: string;
  text: string;
  subText?: string;
  fontSize: number;
  textStyle: NonNullable<ClipItem['textStyle']>;
  textAnim: TextAnimId;
  posY: number;
  textColor: string;
  bgColor?: string;
}

export const TEXT_PRESETS: TextPresetDef[] = [
  {
    id: 'bold-title',
    label: 'Título Impacto',
    text: 'NOVO VÍDEO',
    fontSize: 68,
    textStyle: 'boldTitle',
    textAnim: 'pop',
    posY: 0,
    textColor: '#f8fafc',
  },
  {
    id: 'lower-third',
    label: 'Terço Inferior',
    text: 'Ana Beatriz Silva',
    subText: 'Apresentadora · Estúdio Wiki',
    fontSize: 40,
    textStyle: 'lowerThird',
    textAnim: 'slideUp',
    posY: 28,
    textColor: '#f8fafc',
    bgColor: 'rgba(18,20,30,0.88)',
  },
  {
    id: 'boxed-caption',
    label: 'Legenda em Caixa',
    text: 'Acompanhe o passo a passo',
    fontSize: 36,
    textStyle: 'box',
    textAnim: 'fade',
    posY: 32,
    textColor: '#f8fafc',
    bgColor: 'rgba(15,17,26,0.82)',
  },
  {
    id: 'outline-hook',
    label: 'Chamada Contorno',
    text: 'ASSISTA ATÉ O FINAL',
    fontSize: 54,
    textStyle: 'outline',
    textAnim: 'pop',
    posY: -12,
    textColor: '#facc15',
  },
  {
    id: 'type-quote',
    label: 'Citação Digitada',
    text: 'Crie sem limites no navegador',
    fontSize: 42,
    textStyle: 'clean',
    textAnim: 'typewriter',
    posY: 0,
    textColor: '#e2e8f0',
  },
];

export interface StickerPresetDef {
  id: StickerKind;
  label: string;
  desc: string;
  color: string;
}

export const STICKER_PRESETS: StickerPresetDef[] = [
  { id: 'badge-live', label: 'Selo AO VIVO', desc: 'Canto superior esquerdo', color: '#dc2626' },
  { id: 'cta-subscribe', label: 'Botão Inscreva-se', desc: 'Canto inferior direito', color: '#7c5cff' },
  { id: 'frame-cinema', label: 'Tarjas Cinema', desc: 'Letterbox 2.39:1', color: '#334155' },
  { id: 'progress-bar', label: 'Barra de Progresso', desc: 'Linha animada na base', color: '#6d4aff' },
  { id: 'arrow-right', label: 'Seta Animada', desc: 'Destaque direcional', color: '#f59e0b' },
  { id: 'star-burst', label: 'Selo Estrela', desc: 'Destaque giratório', color: '#eab308' },
];

export function makeBaseClip(partial: Partial<ClipItem> & Pick<ClipItem, 'track' | 'name' | 'kind' | 'start' | 'duration' | 'color'>): ClipItem {
  return {
    id: uid('clip'),
    trimStart: 0,
    scale: 1,
    posX: 0,
    posY: 0,
    rotation: 0,
    flipH: false,
    opacity: 1,
    speed: 1,
    volume: 0.75,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
    transitionIn: 'none',
    filter: 'none',
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    ...partial,
  };
}

export interface VideoTemplateDef {
  id: string;
  name: string;
  subtitle: string;
  aspectRatio: AspectRatioId;
  preview: string;
  build: () => ClipItem[];
}

export const VIDEO_TEMPLATES: VideoTemplateDef[] = [
  {
    id: 'youtube-intro',
    name: 'Intro YouTube',
    subtitle: '16:9 · 11s · Abertura + trilha',
    aspectRatio: '16:9',
    preview: 'linear-gradient(135deg,#7c5cff,#2563eb)',
    build: () => [
      makeBaseClip({
        track: 'video',
        name: 'Gradiente Dinâmico',
        kind: 'scene',
        sceneId: 'gradient',
        start: 0,
        duration: 5.5,
        color: '#6d4aff',
        transitionIn: 'fade',
        fadeIn: 0.5,
      }),
      makeBaseClip({
        track: 'video',
        name: 'Partículas Bokeh',
        kind: 'scene',
        sceneId: 'particles',
        start: 5.5,
        duration: 5.5,
        color: '#38bdf8',
        transitionIn: 'zoomIn',
        fadeOut: 0.6,
      }),
      makeBaseClip({
        track: 'text',
        name: 'Título Principal',
        kind: 'text',
        start: 0.4,
        duration: 4.5,
        color: '#8b5cf6',
        text: 'BEM-VINDO AO CANAL',
        fontSize: 64,
        textStyle: 'boldTitle',
        textAnim: 'pop',
        posY: 0,
        textColor: '#f8fafc',
        fadeOut: 0.4,
      }),
      makeBaseClip({
        track: 'text',
        name: 'Terço Inferior',
        kind: 'text',
        start: 5.8,
        duration: 4.6,
        color: '#a855f7',
        text: 'Episódio de Hoje',
        subText: 'Inscreva-se para mais novidades',
        fontSize: 38,
        textStyle: 'lowerThird',
        textAnim: 'slideUp',
        posY: 26,
        textColor: '#f8fafc',
        bgColor: 'rgba(18,20,30,0.88)',
        fadeOut: 0.4,
      }),
      makeBaseClip({
        track: 'overlay',
        name: 'Botão Inscreva-se',
        kind: 'sticker',
        stickerKind: 'cta-subscribe',
        start: 6.2,
        duration: 4.4,
        color: '#7c5cff',
      }),
      makeBaseClip({
        track: 'overlay',
        name: 'Barra de Progresso',
        kind: 'sticker',
        stickerKind: 'progress-bar',
        start: 0,
        duration: 11,
        color: '#4f46e5',
      }),
      makeBaseClip({
        track: 'audio',
        name: 'Pulso Eletrônico',
        kind: 'audio',
        synthId: 'electronic',
        start: 0,
        duration: 11,
        color: '#6d4aff',
        volume: 0.45,
        fadeOut: 1.0,
        waveform: AUDIO_SYNTH_LIBRARY[0].waveform,
      }),
    ],
  },
  {
    id: 'reels-vertical',
    name: 'Reels / Shorts',
    subtitle: '9:16 · 10s · Vertical social',
    aspectRatio: '9:16',
    preview: 'linear-gradient(180deg,#1e1b4b,#c2410c,#f59e0b)',
    build: () => [
      makeBaseClip({
        track: 'video',
        name: 'Pôr do Sol Cinema',
        kind: 'scene',
        sceneId: 'sunset',
        start: 0,
        duration: 10,
        color: '#ea580c',
        transitionIn: 'fade',
        fadeIn: 0.4,
        fadeOut: 0.6,
      }),
      makeBaseClip({
        track: 'text',
        name: 'Gancho Inicial',
        kind: 'text',
        start: 0.2,
        duration: 4.6,
        color: '#f59e0b',
        text: '3 DICAS\nRÁPIDAS',
        fontSize: 72,
        textStyle: 'outline',
        textAnim: 'pop',
        posY: -10,
        textColor: '#facc15',
      }),
      makeBaseClip({
        track: 'text',
        name: 'Legenda Final',
        kind: 'text',
        start: 5.0,
        duration: 4.8,
        color: '#f97316',
        text: 'Salve para consultar depois',
        fontSize: 38,
        textStyle: 'box',
        textAnim: 'slideUp',
        posY: 22,
        textColor: '#f8fafc',
        bgColor: 'rgba(15,17,26,0.82)',
      }),
      makeBaseClip({
        track: 'overlay',
        name: 'Barra de Progresso',
        kind: 'sticker',
        stickerKind: 'progress-bar',
        start: 0,
        duration: 10,
        color: '#7c5cff',
      }),
      makeBaseClip({
        track: 'audio',
        name: 'Café Lo-Fi',
        kind: 'audio',
        synthId: 'lofi',
        start: 0,
        duration: 10,
        color: '#0ea5e9',
        volume: 0.42,
        fadeOut: 0.8,
        waveform: AUDIO_SYNTH_LIBRARY[1].waveform,
      }),
    ],
  },
  {
    id: 'news-bumper',
    name: 'Vinheta Notícia',
    subtitle: '16:9 · 8s · Ao vivo + tarjas',
    aspectRatio: '16:9',
    preview: 'linear-gradient(135deg,#0b1024,#1e3a5f,#0ea5e9)',
    build: () => [
      makeBaseClip({
        track: 'video',
        name: 'Grade Horizonte',
        kind: 'scene',
        sceneId: 'cybergrid',
        start: 0,
        duration: 8,
        color: '#0ea5e9',
        transitionIn: 'flash',
        fadeOut: 0.5,
      }),
      makeBaseClip({
        track: 'overlay',
        name: 'Tarjas Cinema',
        kind: 'sticker',
        stickerKind: 'frame-cinema',
        start: 0,
        duration: 8,
        color: '#334155',
      }),
      makeBaseClip({
        track: 'overlay',
        name: 'Selo AO VIVO',
        kind: 'sticker',
        stickerKind: 'badge-live',
        start: 0.5,
        duration: 7.5,
        color: '#dc2626',
      }),
      makeBaseClip({
        track: 'text',
        name: 'Manchete',
        kind: 'text',
        start: 0.8,
        duration: 6.6,
        color: '#0ea5e9',
        text: 'PLANTÃO WIKI DESKTOP',
        subText: 'Atualização especial ao vivo',
        fontSize: 44,
        textStyle: 'lowerThird',
        textAnim: 'slideUp',
        posY: 22,
        textColor: '#f8fafc',
        bgColor: 'rgba(15,23,42,0.9)',
      }),
      makeBaseClip({
        track: 'audio',
        name: 'Tema Épico Synth',
        kind: 'audio',
        synthId: 'epic',
        start: 0,
        duration: 8,
        color: '#ec4899',
        volume: 0.45,
        waveform: AUDIO_SYNTH_LIBRARY[3].waveform,
      }),
    ],
  },
  {
    id: 'countdown-open',
    name: 'Contagem Regressiva',
    subtitle: '16:9 · 5s · Abertura rápida',
    aspectRatio: '16:9',
    preview: 'radial-gradient(circle,#7c5cff 0%,#12131a 70%)',
    build: () => [
      makeBaseClip({
        track: 'video',
        name: 'Contagem 5s',
        kind: 'scene',
        sceneId: 'countdown',
        start: 0,
        duration: 5,
        color: '#8b5cf6',
        fadeIn: 0.25,
        fadeOut: 0.35,
      }),
      makeBaseClip({
        track: 'text',
        name: 'Legenda Abertura',
        kind: 'text',
        start: 0,
        duration: 5,
        color: '#a855f7',
        text: 'COMEÇANDO EM INSTANTES',
        fontSize: 32,
        textStyle: 'clean',
        textAnim: 'fade',
        posY: 36,
        textColor: '#cbd5e1',
      }),
      makeBaseClip({
        track: 'audio',
        name: 'Impacto Grave',
        kind: 'audio',
        synthId: 'boom',
        start: 4.1,
        duration: 0.9,
        color: '#ef4444',
        volume: 0.55,
        waveform: AUDIO_SYNTH_LIBRARY[7].waveform,
      }),
    ],
  },
];

const STORAGE_KEY = 'wazzima-clipchamp-project-v1';

export function createDefaultProject(): ClipchampProject {
  return {
    id: 'proj-default',
    name: 'Projeto sem título',
    aspectRatio: '16:9',
    bgColor: '#0b0c12',
    fps: 30,
    updatedAt: Date.now(),
    clips: VIDEO_TEMPLATES[0].build(),
  };
}

export function loadSavedProject(): ClipchampProject {
  if (typeof window === 'undefined') return createDefaultProject();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProject();
    const parsed = JSON.parse(raw) as ClipchampProject;
    if (!parsed || !Array.isArray(parsed.clips)) return createDefaultProject();
    // Strip transient uploaded media clips whose blob URLs don't survive reload
    return {
      ...parsed,
      clips: parsed.clips.filter(
        (c) => c.kind === 'scene' || c.kind === 'text' || c.kind === 'sticker' || (c.kind === 'audio' && c.synthId)
      ),
    };
  } catch {
    return createDefaultProject();
  }
}

export function saveProject(project: ClipchampProject): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...project, updatedAt: Date.now() })
    );
  } catch {
    // quota full or blocked storage
  }
}
