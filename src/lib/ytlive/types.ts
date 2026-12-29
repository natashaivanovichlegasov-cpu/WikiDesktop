export type LiveSceneLayout =
  | 'screen_pip_cam'
  | 'side_by_side'
  | 'screen_only'
  | 'cam_only'
  | 'cam_pip_screen';

export type LivePipCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type LivePipShape = 'rounded' | 'circle' | 'rect';

export interface LiveQualityPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  fps: number;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
}

export const LIVE_QUALITY_PRESETS: ReadonlyArray<LiveQualityPreset> = [
  {
    id: '720p30',
    label: '720p · 30 fps (3000 kbps)',
    width: 1280,
    height: 720,
    fps: 30,
    videoBitrateKbps: 3000,
    audioBitrateKbps: 128,
  },
  {
    id: '720p60',
    label: '720p · 60 fps (4500 kbps)',
    width: 1280,
    height: 720,
    fps: 60,
    videoBitrateKbps: 4500,
    audioBitrateKbps: 160,
  },
  {
    id: '1080p30',
    label: '1080p · 30 fps (5000 kbps)',
    width: 1920,
    height: 1080,
    fps: 30,
    videoBitrateKbps: 5000,
    audioBitrateKbps: 160,
  },
  {
    id: '480p30',
    label: '480p · 30 fps (1500 kbps)',
    width: 854,
    height: 480,
    fps: 30,
    videoBitrateKbps: 1500,
    audioBitrateKbps: 96,
  },
];

export const LIVE_SCENE_OPTIONS: ReadonlyArray<{ id: LiveSceneLayout; label: string; short: string }> = [
  { id: 'screen_pip_cam', label: 'Janela + Câmera (PiP)', short: 'Tela + Cam' },
  { id: 'side_by_side', label: 'Lado a Lado (50/50)', short: 'Split 50/50' },
  { id: 'screen_only', label: 'Somente Janela / Tela', short: 'Só Tela' },
  { id: 'cam_only', label: 'Somente Câmera', short: 'Só Cam' },
  { id: 'cam_pip_screen', label: 'Câmera + Janela (PiP)', short: 'Cam + Tela' },
];

export interface LiveOverlaySettings {
  showLowerThird: boolean;
  headline: string;
  subline: string;
  accentColor: string;
  showLiveBadge: boolean;
  channelName: string;
  mirrorCamera: boolean;
  pipCorner: LivePipCorner;
  pipScale: number; // 0.16..0.38
  pipShape: LivePipShape;
  bgColor: string;
  screenFit: 'contain' | 'cover';
}

export interface LiveIngestServer {
  id: string;
  label: string;
  url: string;
}

export const DEFAULT_LIVE_OVERLAY: LiveOverlaySettings = {
  showLowerThird: true,
  headline: 'Transmissão ao Vivo',
  subline: 'WAZ Live Studio · YouTube',
  accentColor: '#ef4444',
  showLiveBadge: true,
  channelName: 'MEU CANAL',
  mirrorCamera: true,
  pipCorner: 'bottom-right',
  pipScale: 0.24,
  pipShape: 'rounded',
  bgColor: '#0b1017',
  screenFit: 'contain',
};

export function formatBroadcastDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
