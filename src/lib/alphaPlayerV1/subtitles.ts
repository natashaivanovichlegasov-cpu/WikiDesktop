import {
  ASPECT_RATIOS,
  BASE_TRACK_IDS,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_TRACK_SETTING,
  DEFAULT_TRACK_SETTINGS,
  uid,
  type AlphaPlayerProject,
  type AspectRatioId,
  type BaseTrackId,
  type ClipItem,
  type CustomTrackDef,
  type TimelineMarker,
  type TrackId,
  type TrackSettings,
} from './types';

export interface ParsedSubtitleCue {
  start: number;
  end: number;
  text: string;
}

const VALID_BASE_TRACKS = new Set<BaseTrackId>(BASE_TRACK_IDS);
const VALID_KINDS = new Set<ClipItem['kind']>([
  'video',
  'image',
  'audio',
  'scene',
  'text',
  'sticker',
]);

export function parseSubtitleTimestamp(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 3) {
    const [h, m, s] = parts;
    return h * 3600 + m * 60 + s;
  }
  if (parts.length === 2) {
    const [m, s] = parts;
    return m * 60 + s;
  }
  return null;
}

export function formatSrtTimestamp(sec: number): string {
  const clamped = Math.max(0, sec);
  const totalMs = Math.round(clamped * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function stripSubtitleMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\{\\[^}]+\}/g, '')
    .trim();
}

/** Parses SubRip (.srt) and WebVTT (.vtt) content into normalized subtitle cues. */
export function parseSubtitleFile(content: string): ParsedSubtitleCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const cues: ParsedSubtitleCue[] = [];

  for (const rawBlock of blocks) {
    const lines = rawBlock
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) continue;

    const firstUpper = lines[0].trim().toUpperCase();
    if (
      firstUpper.startsWith('WEBVTT') ||
      firstUpper.startsWith('NOTE') ||
      firstUpper.startsWith('STYLE') ||
      firstUpper.startsWith('REGION')
    ) {
      continue;
    }

    let timeLineIdx = -1;
    for (let i = 0; i < Math.min(2, lines.length); i++) {
      if (lines[i].includes('-->')) {
        timeLineIdx = i;
        break;
      }
    }
    if (timeLineIdx < 0) continue;

    const [rawStart, rawEndRest] = lines[timeLineIdx].split('-->');
    if (!rawStart || !rawEndRest) continue;
    const rawEnd = rawEndRest.trim().split(/\s+/)[0] ?? '';

    const start = parseSubtitleTimestamp(rawStart);
    const end = parseSubtitleTimestamp(rawEnd);
    if (start === null || end === null || end <= start) continue;

    const textLines = lines
      .slice(timeLineIdx + 1)
      .map((l) => stripSubtitleMarkup(l))
      .filter(Boolean);
    if (textLines.length === 0) continue;

    cues.push({
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      text: textLines.join('\n'),
    });
  }

  return cues.sort((a, b) => a.start - b.start);
}

/** Builds timeline text clips styled as readable bottom subtitles. */
export function buildSubtitleClipsFromCues(
  cues: ParsedSubtitleCue[],
  options?: { fontSize?: number; textColor?: string; bgColor?: string; posY?: number }
): ClipItem[] {
  const fontSize = options?.fontSize ?? 34;
  const textColor = options?.textColor ?? '#ffffff';
  const bgColor = options?.bgColor ?? 'rgba(10,12,18,0.72)';
  const posY = options?.posY ?? 34;

  return cues.map((cue, index) => {
    const duration = Math.max(0.4, Number((cue.end - cue.start).toFixed(2)));
    const label = cue.text.replace(/\s+/g, ' ').slice(0, 26);
    return {
      id: uid('sub'),
      track: 'text',
      name: `Legenda ${index + 1}: ${label}`,
      kind: 'text',
      start: Number(Math.max(0, cue.start).toFixed(2)),
      duration,
      trimStart: 0,
      color: '#3b82f6',
      scale: 1,
      posX: 0,
      posY,
      rotation: 0,
      flipH: false,
      flipV: false,
      opacity: 1,
      speed: 1,
      volume: 1,
      muted: false,
      fadeIn: 0.12,
      fadeOut: 0.12,
      fadeCurve: 'linear',
      transitionIn: 'none',
      filter: 'none',
      adjustments: { ...DEFAULT_ADJUSTMENTS },
      text: cue.text,
      fontSize,
      textColor,
      bgColor,
      textStyle: 'box',
      textAlign: 'center',
      textAnim: 'fade',
    };
  });
}

/** Generates sequential subtitle clips from plain lines starting at `startAtSec`. */
export function buildSubtitleClipsFromLines(
  linesText: string,
  startAtSec: number,
  durationPerCue = 2.5,
  gapSec = 0.15
): ClipItem[] {
  const safeDur = Math.max(0.5, Math.min(20, Number(durationPerCue) || 2.5));
  const safeGap = Math.max(0, Math.min(5, Number(gapSec) || 0));
  const lines = linesText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let cursor = Math.max(0, startAtSec);
  const cues: ParsedSubtitleCue[] = lines.map((text) => {
    const start = cursor;
    const end = cursor + safeDur;
    cursor = end + safeGap;
    return { start, end, text };
  });

  return buildSubtitleClipsFromCues(cues);
}

/** Exports all text clips on the timeline into a standard UTF-8 SubRip (.srt) string. */
export function exportClipsToSrt(clips: ClipItem[]): string {
  const textClips = clips
    .filter((c) => c.kind === 'text' && (c.text ?? '').trim().length > 0)
    .sort((a, b) => a.start - b.start);

  return textClips
    .map((clip, i) => {
      const startStr = formatSrtTimestamp(clip.start);
      const endStr = formatSrtTimestamp(clip.start + Math.max(0.2, clip.duration));
      const body = (clip.text ?? '').trim();
      return `${i + 1}\n${startStr} --> ${endStr}\n${body}`;
    })
    .join('\n\n')
    .concat(textClips.length > 0 ? '\n' : '');
}

/** Validates and normalizes an imported `.alpha.json` project backup payload. */
export function validateImportedProject(raw: unknown): AlphaPlayerProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.clips)) return null;

  const rawRatio = typeof obj.aspectRatio === 'string' ? obj.aspectRatio : '16:9';
  const aspectRatio: AspectRatioId =
    rawRatio in ASPECT_RATIOS ? (rawRatio as AspectRatioId) : '16:9';

  const name =
    typeof obj.name === 'string' && obj.name.trim().length > 0
      ? obj.name.trim().slice(0, 120)
      : 'Projeto Importado';

  const bgColor =
    typeof obj.bgColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.bgColor.trim())
      ? obj.bgColor.trim()
      : '#09090b';

  const fpsNum = Number(obj.fps);
  const fps = Number.isFinite(fpsNum) && fpsNum >= 12 && fpsNum <= 120 ? Math.round(fpsNum) : 30;

  const extraTracks: CustomTrackDef[] = [];
  const validTrackIds = new Set<string>(BASE_TRACK_IDS);
  if (Array.isArray(obj.extraTracks)) {
    for (const rawTrack of obj.extraTracks) {
      if (!rawTrack || typeof rawTrack !== 'object') continue;
      const t = rawTrack as Record<string, unknown>;
      const id = typeof t.id === 'string' ? t.id.trim() : '';
      const kind = typeof t.kind === 'string' ? (t.kind as BaseTrackId) : null;
      if (!id || validTrackIds.has(id) || !kind || !VALID_BASE_TRACKS.has(kind)) continue;
      const label =
        typeof t.label === 'string' && t.label.trim().length > 0
          ? t.label.trim().slice(0, 40)
          : `${kind} ${extraTracks.length + 2}`;
      extraTracks.push({ id, label, kind });
      validTrackIds.add(id);
    }
  }

  const clips: ClipItem[] = [];
  for (const item of obj.clips) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const track = typeof c.track === 'string' && validTrackIds.has(c.track)
      ? (c.track as TrackId)
      : null;
    const kind = typeof c.kind === 'string' && VALID_KINDS.has(c.kind as ClipItem['kind'])
      ? (c.kind as ClipItem['kind'])
      : null;
    const start = Number(c.start);
    const duration = Number(c.duration);
    if (!track || !kind || !Number.isFinite(start) || !Number.isFinite(duration)) continue;

    // Note: blob: URLs from another session cannot be recovered; skip broken blob links only warning via null? Keep clip metadata safely.
    const adjRaw = (c.adjustments && typeof c.adjustments === 'object'
      ? (c.adjustments as Partial<ClipItem['adjustments']>)
      : {}) as Partial<ClipItem['adjustments']>;

    clips.push({
      ...(c as unknown as ClipItem),
      id: typeof c.id === 'string' && c.id.trim() ? c.id : uid('imp'),
      track,
      kind,
      name: typeof c.name === 'string' && c.name.trim() ? c.name : 'Clipe',
      start: Math.max(0, Number(start.toFixed(3))),
      duration: Math.max(0.2, Number(duration.toFixed(3))),
      trimStart: Math.max(0, Number(c.trimStart) || 0),
      color: typeof c.color === 'string' && c.color ? c.color : '#7c5cff',
      scale: Number.isFinite(Number(c.scale)) ? Number(c.scale) : 1,
      posX: Number.isFinite(Number(c.posX)) ? Number(c.posX) : 0,
      posY: Number.isFinite(Number(c.posY)) ? Number(c.posY) : 0,
      rotation: Number.isFinite(Number(c.rotation)) ? Number(c.rotation) : 0,
      flipH: Boolean(c.flipH),
      flipV: Boolean(c.flipV),
      opacity:
        Number.isFinite(Number(c.opacity)) ? Math.max(0, Math.min(1, Number(c.opacity))) : 1,
      speed:
        Number.isFinite(Number(c.speed)) ? Math.max(0.25, Math.min(4, Number(c.speed))) : 1,
      volume:
        Number.isFinite(Number(c.volume)) ? Math.max(0, Math.min(1.5, Number(c.volume))) : 1,
      muted: Boolean(c.muted),
      fadeIn: Math.max(0, Number(c.fadeIn) || 0),
      fadeOut: Math.max(0, Number(c.fadeOut) || 0),
      transitionIn: typeof c.transitionIn === 'string' ? (c.transitionIn as ClipItem['transitionIn']) : 'none',
      filter: typeof c.filter === 'string' ? (c.filter as ClipItem['filter']) : 'none',
      adjustments: {
        ...DEFAULT_ADJUSTMENTS,
        ...adjRaw,
      },
    });
  }

  const markers: TimelineMarker[] = [];
  if (Array.isArray(obj.markers)) {
    for (const m of obj.markers) {
      if (!m || typeof m !== 'object') continue;
      const mk = m as Record<string, unknown>;
      const t = Number(mk.time);
      if (!Number.isFinite(t) || t < 0) continue;
      markers.push({
        id: typeof mk.id === 'string' && mk.id ? mk.id : uid('mk'),
        time: Number(t.toFixed(2)),
        label: typeof mk.label === 'string' && mk.label.trim() ? mk.label.trim() : `M${markers.length + 1}`,
        color: typeof mk.color === 'string' && mk.color ? mk.color : '#f59e0b',
      });
    }
    markers.sort((a, b) => a.time - b.time);
  }

  const loopStart =
    typeof obj.loopStart === 'number' && Number.isFinite(obj.loopStart) && obj.loopStart >= 0
      ? obj.loopStart
      : null;
  const loopEnd =
    typeof obj.loopEnd === 'number' &&
    Number.isFinite(obj.loopEnd) &&
    loopStart !== null &&
    obj.loopEnd > loopStart
      ? obj.loopEnd
      : null;

  const trackSettings: Record<TrackId, TrackSettings> = {
    text: { ...DEFAULT_TRACK_SETTINGS.text },
    overlay: { ...DEFAULT_TRACK_SETTINGS.overlay },
    video: { ...DEFAULT_TRACK_SETTINGS.video },
    audio: { ...DEFAULT_TRACK_SETTINGS.audio },
  };
  for (const et of extraTracks) {
    trackSettings[et.id] = { ...DEFAULT_TRACK_SETTING };
  }
  if (obj.trackSettings && typeof obj.trackSettings === 'object') {
    const rawTs = obj.trackSettings as Partial<Record<TrackId, Partial<TrackSettings>>>;
    for (const tr of validTrackIds) {
      if (rawTs[tr] && typeof rawTs[tr] === 'object') {
        trackSettings[tr] = {
          ...(trackSettings[tr] ?? DEFAULT_TRACK_SETTING),
          ...rawTs[tr],
        };
      }
    }
  }

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : uid('proj'),
    name,
    aspectRatio,
    bgColor,
    fps,
    letterbox: Boolean(obj.letterbox),
    updatedAt: Date.now(),
    clips,
    markers,
    loopStart,
    loopEnd,
    extraTracks,
    trackSettings,
  };
}
