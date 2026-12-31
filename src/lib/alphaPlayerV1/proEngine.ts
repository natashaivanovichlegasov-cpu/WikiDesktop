import type {
  ClipAudioDynamics,
  ClipBorderSettings,
  ClipColorGrade,
  ClipCropSettings,
  ClipItem,
  ClipMaskSettings,
  ClipShadowSettings,
  MaskShapeId,
  SpeedCurveId,
  TimelineMarker,
} from './types';

export const ALPHA_PLAYER_VERSION = 'V1.007474';
export const ALPHA_PLAYER_FULL_NAME = 'Alpha Player V1.007474';

export const DEFAULT_CROP: ClipCropSettings = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

export const DEFAULT_MASK: ClipMaskSettings = {
  shape: 'none',
  feather: 0,
  invert: false,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

export const DEFAULT_COLOR_GRADE: ClipColorGrade = {
  exposure: 0,
  fadeBlacks: 0,
  shadowsColor: '#1e3a5f',
  highlightsColor: '#f59e0b',
  splitAmount: 0,
  filmGrain: 0,
  sharpen: 0,
};

export const DEFAULT_SHADOW: ClipShadowSettings = {
  enabled: false,
  color: '#000000',
  blur: 24,
  offsetX: 0,
  offsetY: 10,
};

export const DEFAULT_BORDER: ClipBorderSettings = {
  enabled: false,
  color: '#ffffff',
  width: 4,
  radius: 16,
};

export const DEFAULT_AUDIO_DYNAMICS: ClipAudioDynamics = {
  compressor: false,
  lowCut: false,
  normalize: false,
};

export const MASK_SHAPE_LABELS: Record<MaskShapeId, string> = {
  none: 'Nenhuma',
  rect: 'Retângulo',
  rounded: 'Arredondado',
  circle: 'Círculo',
  ellipse: 'Oval / Elipse',
  diamond: 'Losango',
  heart: 'Coração',
  star: 'Estrela',
  splitLeft: 'Metade Esq.',
  splitRight: 'Metade Dir.',
};

export const SPEED_CURVE_LABELS: Record<SpeedCurveId, { label: string; desc: string }> = {
  constant: { label: 'Constante', desc: 'Velocidade linear uniforme' },
  rampIn: { label: 'Acelerar (Ramp In)', desc: 'Começa lento e acelera até o fim' },
  rampOut: { label: 'Desacelerar (Ramp Out)', desc: 'Começa rápido e suaviza no fim' },
  hero: { label: 'Hero Slow-Mo', desc: 'Rápido nas pontas, câmera lenta no meio' },
  pulse: { label: 'Pulso Dinâmico', desc: 'Alterna aceleração e desaceleração suave' },
  freezeEnd: { label: 'Congelar Final', desc: 'Reproduz até 75% e segura o quadro final' },
};

export interface ColorGradePreset {
  id: string;
  label: string;
  swatch: string;
  grade: ClipColorGrade;
}

export const COLOR_GRADE_PRESETS: ColorGradePreset[] = [
  {
    id: 'tealOrangePro',
    label: 'Teal & Orange Pro',
    swatch: 'linear-gradient(135deg,#0f4c5c,#e36414)',
    grade: {
      exposure: 4,
      fadeBlacks: 10,
      shadowsColor: '#0e7490',
      highlightsColor: '#f97316',
      splitAmount: 55,
      filmGrain: 14,
      sharpen: 22,
    },
  },
  {
    id: 'kodak2383',
    label: 'Kodak 2383',
    swatch: 'linear-gradient(135deg,#1c1917,#b45309,#fef08a)',
    grade: {
      exposure: 2,
      fadeBlacks: 22,
      shadowsColor: '#292524',
      highlightsColor: '#fbbf24',
      splitAmount: 42,
      filmGrain: 30,
      sharpen: 15,
    },
  },
  {
    id: 'noirSilver',
    label: 'Noir Prata',
    swatch: 'linear-gradient(135deg,#09090b,#52525b,#e4e4e7)',
    grade: {
      exposure: -6,
      fadeBlacks: 18,
      shadowsColor: '#0f172a',
      highlightsColor: '#e2e8f0',
      splitAmount: 35,
      filmGrain: 36,
      sharpen: 40,
    },
  },
  {
    id: 'cyberNeon',
    label: 'Cyber Neon',
    swatch: 'linear-gradient(135deg,#4c1d95,#06b6d4,#ec4899)',
    grade: {
      exposure: 6,
      fadeBlacks: 8,
      shadowsColor: '#312e81',
      highlightsColor: '#ec4899',
      splitAmount: 65,
      filmGrain: 12,
      sharpen: 35,
    },
  },
  {
    id: 'mattePastel',
    label: 'Matte Filme',
    swatch: 'linear-gradient(135deg,#475569,#94a3b8,#fde68a)',
    grade: {
      exposure: 8,
      fadeBlacks: 42,
      shadowsColor: '#334155',
      highlightsColor: '#fed7aa',
      splitAmount: 38,
      filmGrain: 20,
      sharpen: 0,
    },
  },
  {
    id: 'arcticBlue',
    label: 'Azul Ártico',
    swatch: 'linear-gradient(135deg,#082f49,#0284c7,#e0f2fe)',
    grade: {
      exposure: 4,
      fadeBlacks: 12,
      shadowsColor: '#0c4a6e',
      highlightsColor: '#bae6fd',
      splitAmount: 50,
      filmGrain: 8,
      sharpen: 28,
    },
  },
];

/**
 * Evaluates normalized speed-curve integral (0..1 -> 0..1) so both preview and
 * export remap `localT` smoothly with exact 1:1 timing.
 */
export function evaluateSpeedCurveProgress(rawProgress: number, curve: SpeedCurveId = 'constant'): number {
  const u = Math.max(0, Math.min(1, rawProgress));
  switch (curve) {
    case 'rampIn':
      // Quadratic ease-in: slow start, fast finish
      return u * u;
    case 'rampOut':
      // Quadratic ease-out: fast start, slow finish
      return 1 - (1 - u) * (1 - u);
    case 'hero': {
      // Fast edges, ultra-slow middle (monotone S-inverse feel)
      const c = 2 * u - 1;
      return 0.5 + 0.5 * (0.25 * c + 0.75 * c * c * c);
    }
    case 'pulse':
      // Subtle oscillating speed while strictly non-decreasing
      return Math.max(0, Math.min(1, u + 0.065 * Math.sin(u * Math.PI * 4)));
    case 'freezeEnd':
      // Linear playback until 75%, then freezes cleanly on the reached frame
      return u >= 0.75 ? 0.75 : u;
    default:
      return u;
  }
}

export function evaluateSpeedCurveSourceTime(clip: ClipItem, localT: number): number {
  const dur = Math.max(0.001, clip.duration);
  const progress = evaluateSpeedCurveProgress(localT / dur, clip.speedCurve ?? 'constant');
  const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
  return clip.trimStart + progress * dur * speed;
}

/** Formats timeline markers as YouTube-ready chapter timestamps. */
export function formatMarkersAsYouTubeChapters(markers: TimelineMarker[]): string {
  const sorted = [...markers].sort((a, b) => a.time - b.time);
  const lines: string[] = [];
  if (sorted.length === 0 || sorted[0].time > 0.9) {
    lines.push('00:00 Início');
  }
  for (const m of sorted) {
    const safe = Math.max(0, Math.floor(m.time));
    const hrs = Math.floor(safe / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    const secs = safe % 60;
    const stamp =
      hrs > 0
        ? `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const label = (m.label || 'Capítulo').trim().replace(/\s+/g, ' ');
    lines.push(`${stamp} ${label}`);
  }
  return lines.join('\n');
}

/** Formats timeline markers as RFC-4180 CSV. */
export function formatMarkersAsCsv(markers: TimelineMarker[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = ['Tempo (s),Timecode,Rótulo,Cor'];
  for (const m of [...markers].sort((a, b) => a.time - b.time)) {
    const mm = Math.floor(Math.max(0, m.time) / 60);
    const ss = Math.floor(Math.max(0, m.time) % 60);
    rows.push(
      `${m.time.toFixed(2)},${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')},${esc(m.label)},${m.color}`
    );
  }
  return rows.join('\n');
}

export function buildMaskPath(
  ctx: CanvasRenderingContext2D,
  shape: MaskShapeId,
  w: number,
  h: number,
  scale = 1,
  offsetX = 0,
  offsetY = 0
): void {
  const cx = w * (0.5 + offsetX / 100);
  const cy = h * (0.5 + offsetY / 100);
  const s = Math.max(0.15, Math.min(2.5, scale));
  const mw = w * 0.72 * s;
  const mh = h * 0.72 * s;
  const r = Math.min(w, h) * 0.36 * s;

  ctx.beginPath();
  switch (shape) {
    case 'rect':
      ctx.rect(cx - mw / 2, cy - mh / 2, mw, mh);
      break;
    case 'rounded': {
      const x = cx - mw / 2;
      const y = cy - mh / 2;
      const rad = Math.min(mw, mh) * 0.16;
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + mw - rad, y);
      ctx.quadraticCurveTo(x + mw, y, x + mw, y + rad);
      ctx.lineTo(x + mw, y + mh - rad);
      ctx.quadraticCurveTo(x + mw, y + mh, x + mw - rad, y + mh);
      ctx.lineTo(x + rad, y + mh);
      ctx.quadraticCurveTo(x, y + mh, x, y + mh - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
      break;
    }
    case 'circle':
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.closePath();
      break;
    case 'ellipse':
      ctx.ellipse(cx, cy, mw * 0.52, mh * 0.52, 0, 0, Math.PI * 2);
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(cx, cy - mh * 0.55);
      ctx.lineTo(cx + mw * 0.52, cy);
      ctx.lineTo(cx, cy + mh * 0.55);
      ctx.lineTo(cx - mw * 0.52, cy);
      ctx.closePath();
      break;
    case 'star': {
      const outer = r * 1.12;
      const inner = outer * 0.46;
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? outer : inner;
        const ang = (Math.PI / 5) * i - Math.PI / 2;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'heart': {
      const hr = r * 0.92;
      ctx.moveTo(cx, cy + hr * 0.88);
      ctx.bezierCurveTo(cx - hr * 1.35, cy + hr * 0.1, cx - hr * 1.15, cy - hr * 0.95, cx, cy - hr * 0.34);
      ctx.bezierCurveTo(cx + hr * 1.15, cy - hr * 0.95, cx + hr * 1.35, cy + hr * 0.1, cx, cy + hr * 0.88);
      ctx.closePath();
      break;
    }
    case 'splitLeft':
      ctx.rect(0, 0, Math.max(4, Math.min(w, w * (0.5 + offsetX / 100))), h);
      break;
    case 'splitRight': {
      const splitX = Math.max(0, Math.min(w - 4, w * (0.5 + offsetX / 100)));
      ctx.rect(splitX, 0, w - splitX, h);
      break;
    }
    default:
      ctx.rect(0, 0, w, h);
      break;
  }
}

export function hasActiveCrop(crop?: ClipCropSettings): boolean {
  return Boolean(crop && (crop.top > 0 || crop.right > 0 || crop.bottom > 0 || crop.left > 0));
}

export function hasActiveMask(mask?: ClipMaskSettings): boolean {
  return Boolean(mask && mask.shape !== 'none');
}

export function hasActiveColorGrade(grade?: ClipColorGrade): boolean {
  return Boolean(
    grade &&
      (grade.exposure !== 0 ||
        grade.fadeBlacks > 0 ||
        grade.splitAmount > 0 ||
        grade.filmGrain > 0 ||
        grade.sharpen > 0)
  );
}

export function computePeakDbfs(levelL: number, levelR: number): string {
  const peak = Math.max(levelL, levelR);
  if (peak <= 0.004) return '-∞ dB';
  const db = Math.max(-48, Math.min(6, 20 * Math.log10(peak)));
  return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export interface ProjectDiagnosticStats {
  totalClips: number;
  byKind: Record<string, number>;
  fxClips: number;
  maskedClips: number;
  gradedClips: number;
  keyframedClips: number;
  speedCurvedClips: number;
  audioProcessedClips: number;
}

export function analyzeProjectDiagnostics(clips: ClipItem[]): ProjectDiagnosticStats {
  const byKind: Record<string, number> = {};
  let fxClips = 0;
  let maskedClips = 0;
  let gradedClips = 0;
  let keyframedClips = 0;
  let speedCurvedClips = 0;
  let audioProcessedClips = 0;

  for (const c of clips) {
    byKind[c.kind] = (byKind[c.kind] ?? 0) + 1;
    if (
      c.vegasFx &&
      (c.vegasFx.chromaKey?.enabled ||
        c.vegasFx.glow > 0 ||
        c.vegasFx.rgbSplit > 0 ||
        c.vegasFx.scanlines > 0 ||
        c.vegasFx.pixelate > 0 ||
        c.vegasFx.temperature !== 0)
    ) {
      fxClips += 1;
    }
    if (hasActiveCrop(c.crop) || hasActiveMask(c.mask)) maskedClips += 1;
    if (hasActiveColorGrade(c.colorGrade)) gradedClips += 1;
    if (c.keyframes && c.keyframes.length > 0) keyframedClips += 1;
    if (c.speedCurve && c.speedCurve !== 'constant') speedCurvedClips += 1;
    if (
      c.audioDynamics &&
      (c.audioDynamics.compressor || c.audioDynamics.lowCut || c.audioDynamics.normalize)
    ) {
      audioProcessedClips += 1;
    }
  }

  return {
    totalClips: clips.length,
    byKind,
    fxClips,
    maskedClips,
    gradedClips,
    keyframedClips,
    speedCurvedClips,
    audioProcessedClips,
  };
}

/**
 * Generates an inline SVG path for a composition overlay guide.
 */
export type CompositionGuideMode = 'off' | 'thirds' | 'safe' | 'golden' | 'crosshair';

export const COMPOSITION_GUIDE_LABELS: Record<CompositionGuideMode, string> = {
  off: 'Guias off',
  thirds: 'Terços',
  safe: 'Zona segura',
  golden: 'Proporção áurea',
  crosshair: 'Cruz central',
};

export function linearToDbLabel(volume: number): string {
  if (volume <= 0.001) return '-∞ dB';
  const db = 20 * Math.log10(volume);
  return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
}
