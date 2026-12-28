export type MemoryTier = 'compact' | 'standard' | 'extended' | 'workstation';
export type MemoryPressure = 'normal' | 'elevated' | 'critical';

export interface EditorMemoryProfile {
  /** Reported or estimated system RAM in GB (W3C caps navigator.deviceMemory at 8 GB). */
  deviceMemoryGb: number;
  /** True when the browser reports the W3C cap (>= 8 GB; actual RAM may be 16–64+ GB). */
  deviceMemoryCapped: boolean;
  /** Chromium JS heap limit in MB, if exposed. */
  heapLimitMb: number | null;
  /** Currently used JS heap in MB, if exposed. */
  heapUsedMb: number | null;
  /** Available JS heap budget in MB (conservative estimate). */
  availableHeapMb: number | null;
  /** Used / limit ratio in [0, 1] when exposed. */
  heapUsageRatio: number | null;
  /** Live memory pressure level. */
  pressure: MemoryPressure;
  tier: MemoryTier;
  /** Recommended maximum timeline duration (minutes) for comfortable in-RAM editing. */
  maxRecommendedMinutes: number;
  /** Undo/redo stack depth scaled dynamically to available memory and pressure. */
  maxUndoSteps: number;
  /** Max single-pass OfflineAudioContext stereo buffer duration (seconds). */
  audioWindowSec: number;
  /** File-size threshold (bytes) above which MP4 switches to fragmented streaming. */
  streamThresholdBytes: number;
  /** Whether the browser exposes File System Access API for direct-to-disk MP4 export. */
  supportsDiskStream: boolean;
}

export const TIMELINE_MIN_PX_PER_SEC = 0.25;
export const TIMELINE_MAX_PX_PER_SEC = 160;
/** Safe horizontal CSS width ceiling across Chromium/Firefox/Safari (~1M px). */
export const MAX_TIMELINE_WIDTH_PX = 900_000;

interface PerfMemoryInfo {
  jsHeapSizeLimit: number;
  totalJSHeapSize: number;
  usedJSHeapSize: number;
}

export function supportsDirectDiskExport(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as Window & { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function'
  );
}

export function getEditorMemoryProfile(): EditorMemoryProfile {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number })
      : undefined;
  const rawDeviceGb =
    typeof nav?.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : 4;
  const deviceMemoryCapped = rawDeviceGb >= 8;

  const perfMem =
    typeof performance !== 'undefined'
      ? (performance as Performance & { memory?: PerfMemoryInfo }).memory
      : undefined;

  const heapLimitMb =
    perfMem && perfMem.jsHeapSizeLimit > 0
      ? Math.round(perfMem.jsHeapSizeLimit / (1024 * 1024))
      : null;
  const heapUsedMb =
    perfMem && perfMem.usedJSHeapSize >= 0
      ? Math.round(perfMem.usedJSHeapSize / (1024 * 1024))
      : null;
  const availableHeapMb =
    heapLimitMb !== null && heapUsedMb !== null
      ? Math.max(48, heapLimitMb - heapUsedMb)
      : null;
  const heapUsageRatio =
    heapLimitMb !== null && heapUsedMb !== null && heapLimitMb > 0
      ? Math.min(1, Math.max(0, heapUsedMb / heapLimitMb))
      : null;

  const pressure: MemoryPressure =
    heapUsageRatio === null
      ? 'normal'
      : heapUsageRatio >= 0.85
        ? 'critical'
        : heapUsageRatio >= 0.7
          ? 'elevated'
          : 'normal';

  // Estimate effective RAM tier combining deviceMemory + Chromium JS heap limit
  let effectiveGb = rawDeviceGb;
  if (heapLimitMb !== null) {
    if (heapLimitMb < 1024) effectiveGb = Math.min(effectiveGb, 2);
    else if (heapLimitMb < 2200) effectiveGb = Math.min(effectiveGb, 4);
    else if (heapLimitMb >= 3800 && rawDeviceGb >= 8) effectiveGb = 16;
  }

  const supportsDiskStream = supportsDirectDiskExport();
  const pressureFactor = pressure === 'critical' ? 0.5 : pressure === 'elevated' ? 0.75 : 1;

  if (effectiveGb <= 2) {
    return {
      deviceMemoryGb: rawDeviceGb,
      deviceMemoryCapped,
      heapLimitMb,
      heapUsedMb,
      availableHeapMb,
      heapUsageRatio,
      pressure,
      tier: 'compact',
      maxRecommendedMinutes: 30,
      maxUndoSteps: Math.max(12, Math.round(35 * pressureFactor)),
      audioWindowSec: 120,
      streamThresholdBytes: 48 * 1024 * 1024,
      supportsDiskStream,
    };
  }

  if (effectiveGb <= 4) {
    return {
      deviceMemoryGb: rawDeviceGb,
      deviceMemoryCapped,
      heapLimitMb,
      heapUsedMb,
      availableHeapMb,
      heapUsageRatio,
      pressure,
      tier: 'standard',
      maxRecommendedMinutes: 90,
      maxUndoSteps: Math.max(20, Math.round(70 * pressureFactor)),
      audioWindowSec: 240,
      streamThresholdBytes: 96 * 1024 * 1024,
      supportsDiskStream,
    };
  }

  if (effectiveGb <= 8) {
    return {
      deviceMemoryGb: rawDeviceGb,
      deviceMemoryCapped,
      heapLimitMb,
      heapUsedMb,
      availableHeapMb,
      heapUsageRatio,
      pressure,
      tier: 'extended',
      maxRecommendedMinutes: 240,
      maxUndoSteps: Math.max(30, Math.round(120 * pressureFactor)),
      audioWindowSec: 360,
      streamThresholdBytes: 160 * 1024 * 1024,
      supportsDiskStream,
    };
  }

  return {
    deviceMemoryGb: rawDeviceGb,
    deviceMemoryCapped,
    heapLimitMb,
    heapUsedMb,
    availableHeapMb,
    heapUsageRatio,
    pressure,
    tier: 'workstation',
    // High-heap workstations comfortably edit 8+ hours of timeline metadata
    maxRecommendedMinutes: 480,
    maxUndoSteps: Math.max(40, Math.round(200 * pressureFactor)),
    audioWindowSec: 480,
    streamThresholdBytes: 256 * 1024 * 1024,
    supportsDiskStream,
  };
}

/**
 * Select a safe OfflineAudioContext sample rate so stereo Float32 PCM stays well within RAM.
 * Stereo Float32 = sampleRate * 2 * 4 bytes/sec (~384 KB/s at 48 kHz).
 */
export function getSafeOfflineSampleRate(
  durationSec: number,
  profile: EditorMemoryProfile = getEditorMemoryProfile()
): number {
  const maxWindowBytes =
    profile.tier === 'compact'
      ? 36 * 1024 * 1024
      : profile.tier === 'standard'
        ? 80 * 1024 * 1024
        : profile.tier === 'extended'
          ? 140 * 1024 * 1024
          : 220 * 1024 * 1024;
  const effectiveSec = Math.max(1, Math.min(durationSec, profile.audioWindowSec));
  const candidates = [48000, 44100, 32000, 24000];
  for (const sr of candidates) {
    if (effectiveSec * sr * 2 * 4 <= maxWindowBytes) {
      return sr;
    }
  }
  return 24000;
}

export function estimateExportBytes(
  durationSec: number,
  bitrateMbps: number,
  includeAudio: boolean
): number {
  const videoBps = (bitrateMbps * 1_000_000) / 8;
  const audioBps = includeAudio ? 128_000 / 8 : 0;
  return Math.round((videoBps + audioBps) * Math.max(0.5, durationSec) * 1.05);
}

export function shouldUseFragmentedStream(
  estimatedBytes: number,
  profile: EditorMemoryProfile = getEditorMemoryProfile()
): boolean {
  if (estimatedBytes >= profile.streamThresholdBytes) return true;
  if (profile.availableHeapMb !== null) {
    const estMb = estimatedBytes / (1024 * 1024);
    if (estMb > profile.availableHeapMb * 0.25) return true;
  }
  return false;
}

export function formatCapacityLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = minutes / 60;
  return Number.isInteger(hrs) ? `${hrs}h` : `${hrs.toFixed(1).replace('.', ',')}h`;
}

export function formatRamLabel(profile: EditorMemoryProfile): string {
  return profile.deviceMemoryCapped
    ? `${profile.deviceMemoryGb}+ GB`
    : `${profile.deviceMemoryGb} GB`;
}

/** Ruler timestamp formatter supporting both short (MM:SS) and multi-hour (H:MM:SS) timelines. */
export function formatRulerTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Parse flexible timecode input: "90", "1:30", "01:02:15", "01:02:15;12", "45.5". */
export function parseTimecodeToSeconds(raw: string, fps = 30): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const v = Number(trimmed);
    return Number.isFinite(v) && v >= 0 ? v : null;
  }
  const [mainPart, framePart] = trimmed.split(';');
  const segs = mainPart.split(':').map((s) => Number(s.trim()));
  if (segs.length < 2 || segs.length > 3 || segs.some((n) => !Number.isFinite(n) || n < 0)) {
    return null;
  }
  const sec =
    segs.length === 3
      ? segs[0] * 3600 + segs[1] * 60 + segs[2]
      : segs[0] * 60 + segs[1];
  const frames = framePart ? Number(framePart.trim()) : 0;
  if (framePart && (!Number.isFinite(frames) || frames < 0)) return null;
  return sec + frames / Math.max(1, fps);
}

const NICE_RULER_STEPS = [
  1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400,
];

/** Pick the smallest readable tick interval so ruler labels stay spaced >= 72px apart. */
export function pickRulerStep(pxPerSec: number): number {
  const safePx = Math.max(0.1, pxPerSec);
  for (const step of NICE_RULER_STEPS) {
    if (step * safePx >= 72) return step;
  }
  return 14400;
}

/** Safe maximum zoom so `totalDuration * pxPerSec` never overflows browser CSS canvas limits. */
export function getSafeMaxZoom(totalDurationSec: number): number {
  const safeDur = Math.max(10, totalDurationSec + 8);
  return Math.max(
    TIMELINE_MIN_PX_PER_SEC,
    Math.min(TIMELINE_MAX_PX_PER_SEC, MAX_TIMELINE_WIDTH_PX / safeDur)
  );
}

/** Logarithmic slider mapping (0..100 -> minZoom..maxZoom) for smooth precision on both 10s and 8h edits. */
export function zoomToSlider(pxPerSec: number, minZoom: number, maxZoom: number): number {
  if (maxZoom <= minZoom) return 100;
  const clamped = Math.max(minZoom, Math.min(maxZoom, pxPerSec));
  return Math.round((Math.log(clamped / minZoom) / Math.log(maxZoom / minZoom)) * 100);
}

export function sliderToZoom(pos: number, minZoom: number, maxZoom: number): number {
  if (maxZoom <= minZoom) return minZoom;
  const t = Math.max(0, Math.min(1, pos / 100));
  return Number((minZoom * Math.pow(maxZoom / minZoom, t)).toFixed(3));
}
