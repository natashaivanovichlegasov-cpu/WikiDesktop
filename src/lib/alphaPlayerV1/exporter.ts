import { ArrayBufferTarget, Muxer, StreamTarget } from 'mp4-muxer';
import { scheduleSynthBurst } from './audio';
import {
  estimateExportBytes,
  getEditorMemoryProfile,
  getSafeOfflineSampleRate,
  shouldUseFragmentedStream,
  supportsDirectDiskExport,
} from './memory';
import {
  FragmentedMp4StreamMetadataPatcher,
  WAZZIMA_MP4_METADATA_TEXT,
  injectMp4Metadata,
  injectMp4MetadataIntoBlob,
} from './mp4Metadata';
import { evaluateSpeedCurveSourceTime } from './proEngine';
import { renderFrameToCanvas, type RenderContextAssets } from './renderer';
import {
  DEFAULT_TRACK_SETTINGS,
  isAudioTrack,
  type AudioFxSettings,
  type ClipAudioDynamics,
  type ClipItem,
  type CustomTrackDef,
  type MediaAsset,
  type TrackId,
  type TrackSettings,
} from './types';

export type ExportFormat = 'mp4' | 'webm';
export type ExportResolution = '480p' | '720p' | '1080p' | '1440p';

export const WAZZIMA_OUTRO_DURATION_SEC = 3.0;
const WAZZIMA_OUTRO_LOGO_SRC = '/assets/aistudio/image_b79d9098.png';
const WAZZIMA_OUTRO_TEXT = "Ecossistema WazzimaGiygg. Don't Play fool, Chronus!";

let cachedOutroLogo: HTMLImageElement | null = null;

function loadOutroLogoImage(): Promise<HTMLImageElement | null> {
  if (cachedOutroLogo && cachedOutroLogo.complete && cachedOutroLogo.naturalWidth > 0) {
    return Promise.resolve(cachedOutroLogo);
  }
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null), 4000);
    img.onload = () => {
      cachedOutroLogo = img;
      finish(img);
    };
    img.onerror = () => finish(null);
    img.src = WAZZIMA_OUTRO_LOGO_SRC;
  });
}

function renderWazzimaOutroFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsedSec: number,
  durationSec: number,
  logoImg: HTMLImageElement | null
): void {
  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const safeDur = Math.max(0.5, durationSec);
  const clamped = Math.max(0, Math.min(safeDur, elapsedSec));
  const fadeInSec = Math.min(0.5, safeDur * 0.2);
  const fadeOutSec = Math.min(0.45, safeDur * 0.18);

  let alpha = 1;
  if (clamped < fadeInSec) {
    const p = clamped / Math.max(0.001, fadeInSec);
    alpha = 1 - Math.pow(1 - p, 3);
  } else if (clamped > safeDur - fadeOutSec) {
    const p = (safeDur - clamped) / Math.max(0.001, fadeOutSec);
    alpha = Math.max(0, Math.pow(p, 2));
  }

  const progress = clamped / safeDur;
  const zoom = 0.97 + 0.03 * progress;

  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(w / 2, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-w / 2, -h / 2);

  const minDim = Math.min(w, h);
  const isPortrait = h > w * 1.1;
  const fontSize = Math.max(14, Math.round(minDim * (isPortrait ? 0.052 : 0.044)));
  const maxTextW = Math.round(w * 0.88);
  const lineGap = Math.round(fontSize * 1.28);

  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const singleLineWidth = ctx.measureText(WAZZIMA_OUTRO_TEXT).width;
  const lines =
    singleLineWidth <= maxTextW
      ? [WAZZIMA_OUTRO_TEXT]
      : ['Ecossistema WazzimaGiygg.', "Don't Play fool, Chronus!"];

  const textBlockH = lines.length * lineGap;
  const padY = Math.round(h * 0.07);
  const gapBetween = Math.round(Math.max(14, h * 0.035));

  if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
    const maxLogoW = w * (isPortrait ? 0.78 : 0.56);
    const maxLogoH = Math.max(60, h - padY * 2 - textBlockH - gapBetween);
    const scale = Math.min(maxLogoW / logoImg.naturalWidth, maxLogoH / logoImg.naturalHeight);
    const drawW = Math.round(logoImg.naturalWidth * scale);
    const drawH = Math.round(logoImg.naturalHeight * scale);
    const totalGroupH = drawH + gapBetween + textBlockH;
    const startY = Math.round((h - totalGroupH) / 2);

    ctx.drawImage(logoImg, Math.round((w - drawW) / 2), startY, drawW, drawH);

    const textStartY = startY + drawH + gapBetween + lineGap / 2;
    ctx.fillStyle = '#ffffff';
    lines.forEach((line, idx) => {
      if (idx === 1) {
        ctx.font = `600 ${Math.round(fontSize * 0.9)}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = '#e2e8f0';
      }
      ctx.fillText(line, w / 2, textStartY + idx * lineGap, maxTextW);
    });
  } else {
    const textStartY = (h - textBlockH) / 2 + lineGap / 2;
    ctx.fillStyle = '#ffffff';
    lines.forEach((line, idx) => {
      if (idx === 1) {
        ctx.font = `600 ${Math.round(fontSize * 0.9)}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = '#e2e8f0';
      }
      ctx.fillText(line, w / 2, textStartY + idx * lineGap, maxTextW);
    });
  }

  ctx.restore();
}

export interface ExportOptions {
  format: ExportFormat;
  width: number;
  height: number;
  fps: 24 | 30 | 60;
  bitrateMbps: number;
  startSec: number;
  endSec: number;
  includeAudio: boolean;
  bgColor: string;
  letterbox?: boolean;
  clips: ClipItem[];
  assets: MediaAsset[];
  images: Map<string, HTMLImageElement>;
  videos: Map<string, HTMLVideoElement>;
  trackSettings: Record<TrackId, TrackSettings>;
  extraTracks?: CustomTrackDef[];
  streamToDisk?: boolean;
  suggestedFileName?: string;
  onProgress: (info: { percent: number; frame: number; totalFrames: number; stage: string }) => void;
  shouldCancel: () => boolean;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  mimeType: string;
  ext: 'mp4' | 'webm';
  encoderLabel: string;
  sizeBytes: number;
  savedToDisk?: boolean;
}

export function isTrackAudible(
  track: TrackId,
  settings: Record<TrackId, TrackSettings> = DEFAULT_TRACK_SETTINGS
): boolean {
  const anySolo = (Object.keys(settings) as TrackId[]).some((k) => Boolean(settings[k]?.solo));
  const entry = settings[track];
  if (anySolo) return Boolean(entry?.solo) && !Boolean(entry?.muted);
  return !Boolean(entry?.muted);
}

export function isTrackVisible(
  track: TrackId,
  settings: Record<TrackId, TrackSettings> = DEFAULT_TRACK_SETTINGS
): boolean {
  return isTrackAudible(track, settings);
}

/** Connect a decoded source node through clip fade + optional low-cut/compressor + 3-band EQ + stereo panner. */
function connectAudioFxChain(
  ctx: BaseAudioContext,
  source: AudioNode,
  destination: AudioNode,
  clipVol: number,
  relStart: number,
  relEnd: number,
  fadeIn: number,
  fadeOut: number,
  fx?: Partial<AudioFxSettings>,
  dynamics?: ClipAudioDynamics
): void {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(clipVol, relStart);
  if (fadeIn > 0) {
    const fiEnd = Math.min(relEnd, relStart + fadeIn);
    if (fiEnd > relStart) {
      gain.gain.setValueAtTime(0.001, relStart);
      gain.gain.linearRampToValueAtTime(clipVol, fiEnd);
    }
  }
  if (fadeOut > 0) {
    const foStart = Math.max(relStart, relEnd - fadeOut);
    if (relEnd > foStart) {
      gain.gain.setValueAtTime(clipVol, foStart);
      gain.gain.linearRampToValueAtTime(0.001, relEnd);
    }
  }

  let tail: AudioNode = source.connect(gain);

  if (dynamics?.lowCut) {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 90;
    hp.Q.value = 0.707;
    tail = tail.connect(hp);
  }

  const low = ctx.createBiquadFilter();
  low.type = 'lowshelf';
  low.frequency.value = 220;
  low.gain.value = fx?.eqLow ?? 0;

  const mid = ctx.createBiquadFilter();
  mid.type = 'peaking';
  mid.frequency.value = 1100;
  mid.Q.value = 1.0;
  mid.gain.value = fx?.eqMid ?? 0;

  const high = ctx.createBiquadFilter();
  high.type = 'highshelf';
  high.frequency.value = 3800;
  high.gain.value = fx?.eqHigh ?? 0;

  tail = tail.connect(low).connect(mid).connect(high);

  if (dynamics?.compressor && typeof ctx.createDynamicsCompressor === 'function') {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.01;
    comp.release.value = 0.16;
    tail = tail.connect(comp);
  }

  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, fx?.pan ?? 0));
    tail.connect(panner).connect(destination);
  } else {
    tail.connect(destination);
  }
}

/**
 * Mix all audible synth, library MP3, uploaded audio, AND video clip audio tracks
 * into a stereo AudioBuffer for MP4/WebM export.
 */
async function renderAudioMixOffline(
  clips: ClipItem[],
  assets: Map<string, MediaAsset>,
  trackSettings: Record<TrackId, TrackSettings>,
  startSec: number,
  endSec: number,
  sampleRate = 48000,
  sharedDecodedCache?: Map<string, AudioBuffer | null>
): Promise<AudioBuffer | null> {
  const duration = Math.max(0.25, endSec - startSec);
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtx) return null;

  const audioClips = clips.filter(
    (c) =>
      (isAudioTrack(c.track) || c.kind === 'audio' || c.kind === 'video') &&
      !c.muted &&
      isTrackAudible(c.track, trackSettings) &&
      c.start + c.duration > startSec &&
      c.start < endSec
  );
  if (audioClips.length === 0) return null;

  try {
    const totalSamples = Math.max(1, Math.ceil(duration * sampleRate));
    const offline = new OfflineCtx(2, totalSamples, sampleRate);
    const decodedCache = sharedDecodedCache ?? new Map<string, AudioBuffer | null>();
    let scheduledCount = 0;

    for (const clip of audioClips) {
      const trackGainMult = trackSettings[clip.track]?.volume ?? 1;
      const clipVol = Math.max(0, Math.min(1.5, clip.volume * trackGainMult));
      if (clipVol <= 0.001) continue;

      const relStart = Math.max(0, clip.start - startSec);
      const relEnd = Math.min(duration, clip.start + clip.duration - startSec);
      if (relEnd <= relStart) continue;

      if (clip.synthId) {
        const isLoop =
          clip.synthId === 'electronic' ||
          clip.synthId === 'lofi' ||
          clip.synthId === 'ambient' ||
          clip.synthId === 'epic';
        if (isLoop) {
          const step = clip.synthId === 'electronic' || clip.synthId === 'epic' ? 0.95 : 1.9;
          for (let t = relStart; t < relEnd; t += step) {
            scheduleSynthBurst(offline, offline.destination, clip.synthId, t, clipVol * 0.85, clip.audioFx);
            scheduledCount += 1;
          }
        } else if (clip.start >= startSec && clip.start < endSec) {
          scheduleSynthBurst(
            offline,
            offline.destination,
            clip.synthId,
            relStart,
            clipVol,
            clip.audioFx
          );
          scheduledCount += 1;
        }
      } else if (clip.assetId || clip.sourceUrl) {
        const asset = clip.assetId ? assets.get(clip.assetId) : undefined;
        const audioUrl = asset?.url ?? clip.sourceUrl;
        if (!audioUrl) continue;

        let decoded = decodedCache.get(audioUrl);
        if (decoded === undefined) {
          try {
            const resp = await fetch(audioUrl);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const arr = await resp.arrayBuffer();
            decoded = await offline.decodeAudioData(arr.slice(0));
          } catch {
            // Silent videos (no audio stream) or unreadable blobs are safely skipped
            decoded = null;
          }
          decodedCache.set(audioUrl, decoded);
        }
        if (!decoded) continue;

        const speed = Math.min(4, Math.max(0.25, clip.speed || 1));
        const offset = Math.max(
          0,
          clip.trimStart + (startSec > clip.start ? (startSec - clip.start) * speed : 0)
        );
        const playDur = (relEnd - relStart) * speed;
        const maxReadable = decoded.duration - offset;
        if (offset >= decoded.duration || playDur <= 0.005 || maxReadable <= 0.005) continue;

        let normMult = 1;
        if (clip.audioDynamics?.normalize) {
          let peak = 0;
          for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
            const data = decoded.getChannelData(ch);
            for (let i = 0; i < data.length; i += 8) {
              const abs = Math.abs(data[i]);
              if (abs > peak) peak = abs;
            }
          }
          if (peak > 0.02 && peak < 0.92) {
            normMult = Math.min(3.5, 0.92 / peak);
          }
        }

        const src = offline.createBufferSource();
        src.buffer = decoded;
        src.playbackRate.value = speed;
        connectAudioFxChain(
          offline,
          src,
          offline.destination,
          Math.min(2.0, clipVol * normMult),
          relStart,
          relEnd,
          clip.fadeIn,
          clip.fadeOut,
          clip.audioFx,
          clip.audioDynamics
        );
        src.start(relStart, offset, Math.min(maxReadable, playDur));
        scheduledCount += 1;
      }
    }

    if (scheduledCount === 0) return null;
    return await offline.startRendering();
  } catch {
    return null;
  }
}

/** Wait for a video element to decode at least its initial frame. */
async function waitForVideoReady(vid: HTMLVideoElement, timeoutMs = 4000): Promise<void> {
  if (vid.readyState >= 2) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      vid.removeEventListener('loadeddata', done);
      vid.removeEventListener('canplay', done);
      vid.removeEventListener('error', done);
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);
    vid.addEventListener('loadeddata', done, { once: true });
    vid.addEventListener('canplay', done, { once: true });
    vid.addEventListener('error', done, { once: true });
    try {
      vid.load();
    } catch {
      done();
    }
  });
}

/**
 * Create isolated hidden HTMLVideoElement clones for every video asset used in the export,
 * preventing interference with the live preview and ensuring reliable frame-by-frame seeking.
 */
async function prepareExportVideos(
  clips: ClipItem[],
  assets: Map<string, MediaAsset>,
  fallbackVideos: Map<string, HTMLVideoElement>
): Promise<{ exportVideos: Map<string, HTMLVideoElement>; dispose: () => void }> {
  const exportVideos = new Map<string, HTMLVideoElement>();
  const createdElements: HTMLVideoElement[] = [];

  const neededAssetIds = new Set<string>();
  for (const clip of clips) {
    if (clip.kind === 'video' && clip.assetId) {
      neededAssetIds.add(clip.assetId);
    }
  }

  await Promise.all(
    Array.from(neededAssetIds).map(async (assetId) => {
      const asset = assets.get(assetId);
      const fallback = fallbackVideos.get(assetId);
      const url = asset?.url || fallback?.currentSrc || fallback?.src;
      if (!url) {
        if (fallback) exportVideos.set(assetId, fallback);
        return;
      }

      const vid = document.createElement('video');
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = 'auto';
      vid.src = url;
      createdElements.push(vid);

      await waitForVideoReady(vid);

      // Prime decoder once so seeking immediately paints valid frames on all browsers
      if (vid.readyState >= 2) {
        try {
          await vid.play();
          vid.pause();
        } catch {
          // ignore autoplay rejections; seeked still works for muted videos
        }
      }

      exportVideos.set(assetId, vid.readyState >= 2 ? vid : (fallback ?? vid));
    })
  );

  const dispose = () => {
    for (const vid of createdElements) {
      try {
        vid.pause();
        vid.removeAttribute('src');
        vid.load();
      } catch {
        // ignore cleanup errors
      }
    }
  };

  return { exportVideos, dispose };
}

/** Seek a single HTMLVideoElement to targetTime and wait for the decoded frame to be ready. */
async function seekVideoTo(
  vid: HTMLVideoElement,
  targetTime: number,
  timeoutMs = 1200
): Promise<void> {
  if (vid.readyState < 1) {
    await waitForVideoReady(vid, timeoutMs);
    if (vid.readyState < 1) return;
  }

  const maxTime =
    Number.isFinite(vid.duration) && vid.duration > 0
      ? Math.max(0, vid.duration - 0.015)
      : Number.POSITIVE_INFINITY;
  const clamped = Math.max(0, Math.min(maxTime, targetTime));

  if (Math.abs(vid.currentTime - clamped) < 0.008 && vid.readyState >= 2) {
    return;
  }

  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      vid.removeEventListener('seeked', done);
      vid.removeEventListener('error', done);
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);
    vid.addEventListener('seeked', done, { once: true });
    vid.addEventListener('error', done, { once: true });
    try {
      vid.currentTime = clamped;
    } catch {
      done();
    }
  });
}

/** Seek every active video clip at timeline time `t` so canvas drawImage paints the exact frame. */
async function syncExportVideosForTime(
  visibleClips: ClipItem[],
  exportVideos: Map<string, HTMLVideoElement>,
  time: number
): Promise<void> {
  const activeVideoClips = visibleClips.filter(
    (c) => c.kind === 'video' && c.assetId && time >= c.start && time < c.start + c.duration
  );
  if (activeVideoClips.length === 0) return;

  await Promise.all(
    activeVideoClips.map(async (clip) => {
      const vid = clip.assetId ? exportVideos.get(clip.assetId) : undefined;
      if (!vid) return;
      const localT = time - clip.start;
      const sourceT = evaluateSpeedCurveSourceTime(clip, localT);
      await seekVideoTo(vid, sourceT);
    })
  );
}

async function pickH264Config(
  width: number,
  height: number,
  bitrate: number,
  fps: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const candidates = [
    'avc1.640033', // High L5.1 (1440p60 / 4K30)
    'avc1.640032', // High L5.0 (1440p30)
    'avc1.64002a', // High L4.2 (1080p60)
    'avc1.640028', // High L4.0 (1080p30)
    'avc1.4d0033', // Main L5.1
    'avc1.4d002a', // Main L4.2
    'avc1.4d001f', // Main L3.1 (720p30)
    'avc1.42001f', // Baseline L3.1
    'avc1.42001e', // Baseline L3.0
  ];
  for (const codec of candidates) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate,
      framerate: fps,
      avc: { format: 'avc' },
      hardwareAcceleration: 'no-preference',
    };
    try {
      const res = await VideoEncoder.isConfigSupported(config);
      if (res.supported) return res.config ?? config;
    } catch {
      // try next codec profile
    }
  }
  return null;
}

async function pickAacConfig(
  sampleRate: number,
  numberOfChannels: number
): Promise<AudioEncoderConfig | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return null;
  const config: AudioEncoderConfig = {
    codec: 'mp4a.40.2',
    sampleRate,
    numberOfChannels,
    bitrate: 128_000,
  };
  try {
    const res = await AudioEncoder.isConfigSupported(config);
    if (res.supported) return res.config ?? config;
  } catch {
    // unsupported
  }
  return null;
}

interface EncodedAudioEntry {
  chunk: EncodedAudioChunk;
  meta?: EncodedAudioChunkMetadata;
}

/** Feed a single AudioBuffer into an active AudioEncoder with timestamp offset & backpressure. */
async function feedAudioBufferToEncoder(
  encoder: AudioEncoder,
  audioBuffer: AudioBuffer,
  baseTimestampUs: number,
  getError: () => Error | null,
  shouldCancel: () => boolean
): Promise<boolean> {
  const ch = audioBuffer.numberOfChannels;
  const sr = audioBuffer.sampleRate;
  const totalSamples = audioBuffer.length;
  const chunkFrames = 1024;

  for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
    if (shouldCancel()) {
      throw new Error('EXPORT_CANCELLED');
    }
    if (getError()) return false;

    const frames = Math.min(chunkFrames, totalSamples - offset);
    const planar = new Float32Array(frames * ch);
    for (let c = 0; c < ch; c++) {
      const chanData = audioBuffer.getChannelData(c);
      planar.set(chanData.subarray(offset, offset + frames), c * frames);
    }

    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate: sr,
      numberOfFrames: frames,
      numberOfChannels: ch,
      timestamp: baseTimestampUs + Math.round((offset / sr) * 1_000_000),
      data: planar,
    });
    encoder.encode(audioData);
    audioData.close();

    if (encoder.encodeQueueSize > 16) {
      await new Promise<void>((resolve) => {
        const check = () => {
          if (encoder.encodeQueueSize <= 6 || getError() || shouldCancel()) resolve();
          else window.setTimeout(check, 6);
        };
        check();
      });
    }
  }
  return !getError();
}

/**
 * Mix and encode audio in memory-bounded sliding windows so long multi-hour timelines
 * never allocate a single multi-GB OfflineAudioContext buffer.
 */
async function renderAndEncodeAudioWindowed(
  clips: ClipItem[],
  assets: Map<string, MediaAsset>,
  trackSettings: Record<TrackId, TrackSettings>,
  startSec: number,
  endSec: number,
  windowSec: number,
  preferredSampleRate: number,
  shouldCancel: () => boolean,
  onWindowProgress?: (windowIdx: number, totalWindows: number) => void
): Promise<{
  chunks: Array<EncodedAudioEntry | undefined>;
  sampleRate: number;
  channels: number;
} | null> {
  const duration = Math.max(0.25, endSec - startSec);
  const totalWindows = Math.max(1, Math.ceil(duration / Math.max(30, windowSec)));
  const candidates = Array.from(new Set([preferredSampleRate, 48000, 44100, 32000, 24000])).filter(
    (sr) => sr <= preferredSampleRate || sr === 44100
  );

  let chosenConfig: AudioEncoderConfig | null = null;
  let chosenSr = preferredSampleRate;
  for (const sr of candidates) {
    const cfg = await pickAacConfig(sr, 2);
    if (cfg) {
      chosenConfig = cfg;
      chosenSr = sr;
      break;
    }
  }
  if (!chosenConfig) return null;

  const chunks: Array<EncodedAudioEntry | undefined> = [];
  let encodeError: Error | null = null;
  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      chunks.push({ chunk, meta });
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const sharedDecodedCache = new Map<string, AudioBuffer | null>();

  try {
    encoder.configure(chosenConfig);
    let hasAnyAudio = false;

    for (let wIdx = 0; wIdx < totalWindows; wIdx++) {
      if (shouldCancel()) throw new Error('EXPORT_CANCELLED');
      if (encodeError) return null;

      onWindowProgress?.(wIdx + 1, totalWindows);

      const wStart = startSec + wIdx * windowSec;
      const wEnd = Math.min(endSec, wStart + windowSec);
      const wDur = wEnd - wStart;
      if (wDur <= 0.01) continue;

      let buf = await renderAudioMixOffline(
        clips,
        assets,
        trackSettings,
        wStart,
        wEnd,
        chosenSr,
        sharedDecodedCache
      );

      // Keep timeline audio continuous even if a single middle window is silent
      if (!buf) {
        const OfflineCtx =
          window.OfflineAudioContext ||
          (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
            .webkitOfflineAudioContext;
        if (!OfflineCtx) continue;
        // Skip creating silent buffers until we know the project actually has audible clips
        if (wIdx === 0 && totalWindows === 1) return null;
        const silentSamples = Math.max(1, Math.ceil(wDur * chosenSr));
        buf = new OfflineCtx(2, silentSamples, chosenSr).createBuffer(2, silentSamples, chosenSr);
      } else {
        hasAnyAudio = true;
      }

      const baseUs = Math.round((wStart - startSec) * 1_000_000);
      const ok = await feedAudioBufferToEncoder(
        encoder,
        buf,
        baseUs,
        () => encodeError,
        shouldCancel
      );
      buf = null;
      if (!ok) return null;
    }

    if (!hasAnyAudio) return null;
    await encoder.flush();
    if (encodeError || chunks.length === 0) return null;
    return { chunks, sampleRate: chosenSr, channels: 2 };
  } catch (err) {
    if (err instanceof Error && err.message === 'EXPORT_CANCELLED') throw err;
    return null;
  } finally {
    sharedDecodedCache.clear();
    try {
      if (encoder.state !== 'closed') encoder.close();
    } catch {
      // ignore close errors
    }
  }
}

export function detectBestMp4Engine(): 'webcodecs' | 'mediarecorder' | 'fallback' {
  if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined') {
    return 'webcodecs';
  }
  if (
    typeof MediaRecorder !== 'undefined' &&
    ['video/mp4;codecs=avc1', 'video/mp4;codecs=h264', 'video/mp4'].some((m) =>
      MediaRecorder.isTypeSupported(m)
    )
  ) {
    return 'mediarecorder';
  }
  return 'fallback';
}

function pickMediaRecorderMime(format: ExportFormat, hasAudio: boolean): { mimeType: string; ext: 'mp4' | 'webm' } {
  const mp4WithAudio = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
  ];
  const mp4VideoOnly = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1',
    'video/mp4;codecs=h264',
    'video/mp4',
  ];
  const webmWithAudio = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const webmVideoOnly = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];

  const isSupported = (m: string) =>
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m);

  if (format === 'mp4') {
    const mp4List = hasAudio ? mp4WithAudio : mp4VideoOnly;
    const hitMp4 = mp4List.find(isSupported);
    if (hitMp4) return { mimeType: hitMp4, ext: 'mp4' };
  }

  const webmList = hasAudio ? webmWithAudio : webmVideoOnly;
  const hitWebm = webmList.find(isSupported) || webmVideoOnly.find(isSupported) || 'video/webm';
  return { mimeType: hitWebm, ext: 'webm' };
}

export async function exportProjectToVideo(opts: ExportOptions): Promise<ExportResult> {
  const w = Math.max(16, Math.round(opts.width / 2) * 2);
  const h = Math.max(16, Math.round(opts.height / 2) * 2);
  const startSec = Math.max(0, opts.startSec);
  const duration = Math.max(0.5, opts.endSec - startSec);
  const contentFrames = Math.max(1, Math.ceil(duration * opts.fps));
  const outroFrames = Math.max(1, Math.round(WAZZIMA_OUTRO_DURATION_SEC * opts.fps));
  const totalFrames = contentFrames + outroFrames;
  const bitrate = Math.round(opts.bitrateMbps * 1_000_000);

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Contexto 2D indisponível para renderização.');

  const assetMap = new Map(opts.assets.map((a) => [a.id, a]));
  const visibleClips = opts.clips.filter((c) => isTrackVisible(c.track, opts.trackSettings));

  opts.onProgress({
    percent: 1,
    frame: 0,
    totalFrames,
    stage: 'Preparando vídeos, logotipo final e mixando áudio…',
  });

  const [{ exportVideos, dispose: disposeVideos }, outroLogo] = await Promise.all([
    prepareExportVideos(visibleClips, assetMap, opts.videos),
    loadOutroLogoImage(),
  ]);

  const mediaCtx: RenderContextAssets = {
    assets: assetMap,
    images: opts.images,
    videos: exportVideos,
    trackSettings: opts.trackSettings,
    extraTracks: opts.extraTracks,
    letterbox: opts.letterbox,
  };

  try {
    const memProfile = getEditorMemoryProfile();
    const safeSampleRate = getSafeOfflineSampleRate(duration, memProfile);
    const estimatedBytes = estimateExportBytes(duration, opts.bitrateMbps, opts.includeAudio);
    let useFragmented = shouldUseFragmentedStream(estimatedBytes, memProfile);

    // Optional direct-to-disk streaming via File System Access API (bypasses JS heap limits)
    let diskWritable: FileSystemWritableFileStream | null = null;
    if (opts.format === 'mp4' && opts.streamToDisk && supportsDirectDiskExport()) {
      try {
        const picker = (
          window as Window & {
            showSaveFilePicker?: (options?: {
              suggestedName?: string;
              types?: Array<{ description: string; accept: Record<string, string[]> }>;
            }) => Promise<FileSystemFileHandle>;
          }
        ).showSaveFilePicker;
        if (picker) {
          const handle = await picker({
            suggestedName: opts.suggestedFileName || 'video.mp4',
            types: [{ description: 'Vídeo MP4', accept: { 'video/mp4': ['.mp4'] } }],
          });
          diskWritable = await handle.createWritable();
          useFragmented = true;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw new Error('EXPORT_CANCELLED');
        }
        // In cross-origin iframes or restricted contexts, fall back smoothly to in-memory stream
        diskWritable = null;
      }
    }

    const hasPotentialAudio =
      opts.includeAudio &&
      opts.clips.some(
        (c) =>
          (isAudioTrack(c.track, opts.extraTracks) || c.kind === 'audio' || c.kind === 'video') &&
          !c.muted &&
          isTrackAudible(c.track, opts.trackSettings) &&
          c.start + c.duration > startSec &&
          c.start < startSec + duration
      );

    // 1) WebCodecs H.264 (+ AAC audio) real MP4 muxing via mp4-muxer
    if (opts.format === 'mp4') {
      const h264Config = await pickH264Config(w, h, bitrate, opts.fps);
      if (h264Config) {
        let canUseWebCodecs = true;
        let encodedAudio: {
          chunks: Array<EncodedAudioEntry | undefined>;
          sampleRate: number;
          channels: number;
        } | null = null;

        // Streaming audio config used when `useFragmented` is true (constant O(1) RAM!)
        let streamAudioCfg: { config: AudioEncoderConfig; sampleRate: number } | null = null;

        if (hasPotentialAudio) {
          if (useFragmented) {
            const srCandidates = Array.from(
              new Set([safeSampleRate, 48000, 44100, 32000, 24000])
            ).filter((sr) => sr <= safeSampleRate || sr === 44100);
            for (const sr of srCandidates) {
              const cfg = await pickAacConfig(sr, 2);
              if (cfg) {
                streamAudioCfg = { config: cfg, sampleRate: sr };
                break;
              }
            }
            if (!streamAudioCfg) {
              const hasSynthOrAudioClip = opts.clips.some(
                (c) =>
                  (isAudioTrack(c.track, opts.extraTracks) || c.kind === 'audio') &&
                  !c.muted &&
                  isTrackAudible(c.track, opts.trackSettings) &&
                  c.start + c.duration > startSec &&
                  c.start < startSec + duration
              );
              if (hasSynthOrAudioClip) {
                canUseWebCodecs = false;
              }
            }
          } else {
            opts.onProgress({
              percent: 3,
              frame: 0,
              totalFrames,
              stage:
                duration > memProfile.audioWindowSec
                  ? 'Mixando e codificando áudio AAC em blocos…'
                  : 'Codificando faixa de áudio AAC…',
            });

            encodedAudio = await renderAndEncodeAudioWindowed(
              opts.clips,
              assetMap,
              opts.trackSettings,
              startSec,
              startSec + duration,
              memProfile.audioWindowSec,
              safeSampleRate,
              opts.shouldCancel,
              (wIdx, totalW) => {
                if (totalW > 1) {
                  opts.onProgress({
                    percent: 2 + Math.round((wIdx / totalW) * 6),
                    frame: 0,
                    totalFrames,
                    stage: `Mixando áudio AAC · Bloco ${wIdx}/${totalW}`,
                  });
                }
              }
            );

            // If timeline genuinely contains audio (synth or file) but AAC failed in this browser,
            // fall back to MediaRecorder (with live Opus/AAC audio) rather than exporting muted!
            if (!encodedAudio) {
              const hasSynthOrAudioClip = opts.clips.some(
                (c) =>
                  (isAudioTrack(c.track, opts.extraTracks) || c.kind === 'audio') &&
                  !c.muted &&
                  isTrackAudible(c.track, opts.trackSettings) &&
                  c.start + c.duration > startSec &&
                  c.start < startSec + duration
              );
              if (hasSynthOrAudioClip) {
                canUseWebCodecs = false;
              }
            }
          }
        }

        if (canUseWebCodecs) {
          let diskBytesWritten = 0;
          let diskWriteChain: Promise<void> = Promise.resolve();
          let diskWriteError: Error | null = null;
          let finalizedDisk = false;

          try {
            const streamParts: BlobPart[] = [];
            const diskMetaPatcher = diskWritable
              ? new FragmentedMp4StreamMetadataPatcher(WAZZIMA_MP4_METADATA_TEXT)
              : null;
            const arrayTarget = useFragmented ? null : new ArrayBufferTarget();
            const streamTarget = useFragmented
              ? new StreamTarget({
                  chunked: true,
                  chunkSize: 4 * 1024 * 1024,
                  onData: (data, position) => {
                    const copy = new Uint8Array(data);
                    if (diskWritable && diskMetaPatcher) {
                      const writer = diskWritable;
                      const writes = diskMetaPatcher.transform(copy, position);
                      for (const seg of writes) {
                        diskBytesWritten = Math.max(
                          diskBytesWritten,
                          seg.position + seg.data.byteLength
                        );
                        const segCopy = seg.data.slice();
                        diskWriteChain = diskWriteChain
                          .then(() =>
                            writer.write({ type: 'write', position: seg.position, data: segCopy })
                          )
                          .catch((err) => {
                            diskWriteError = err instanceof Error ? err : new Error(String(err));
                          });
                      }
                    } else {
                      streamParts.push(copy);
                    }
                  },
                })
              : null;
            const target = streamTarget ?? arrayTarget!;

            const useStreamingAudio = Boolean(useFragmented && streamAudioCfg);
            const hasAudioTrack = useStreamingAudio
              ? true
              : Boolean(encodedAudio && encodedAudio.chunks.length > 0);
            const audioSampleRate = useStreamingAudio
              ? streamAudioCfg!.sampleRate
              : (encodedAudio?.sampleRate ?? safeSampleRate);
            const audioChannels = useStreamingAudio ? 2 : (encodedAudio?.channels ?? 2);

            const muxer = new Muxer({
              target,
              video: {
                codec: 'avc',
                width: w,
                height: h,
                frameRate: opts.fps,
              },
              ...(hasAudioTrack
                ? {
                    audio: {
                      codec: 'aac',
                      numberOfChannels: audioChannels,
                      sampleRate: audioSampleRate,
                    },
                  }
                : {}),
              firstTimestampBehavior: 'offset',
              fastStart: useFragmented ? 'fragmented' : 'in-memory',
            });

            // Lazily-fed AudioEncoder queue for O(1)-RAM multi-hour fragmented exports
            const streamAudioQueue: EncodedAudioEntry[] = [];
            const streamDecodedCache = new Map<string, AudioBuffer | null>();
            let streamAudioError: Error | null = null;
            let streamAudioEncoder: AudioEncoder | null = null;
            let nextAudioWindowStart = startSec;
            const endSec = startSec + duration;
            const windowSec = Math.max(30, memProfile.audioWindowSec);

            if (useStreamingAudio && streamAudioCfg) {
              streamAudioEncoder = new AudioEncoder({
                output: (chunk, meta) => {
                  streamAudioQueue.push({ chunk, meta });
                },
                error: (err) => {
                  streamAudioError = err instanceof Error ? err : new Error(String(err));
                },
              });
              streamAudioEncoder.configure(streamAudioCfg.config);
            }

            const pumpAudioWindow = async (): Promise<void> => {
              if (!streamAudioEncoder || !streamAudioCfg || streamAudioError) return;
              if (nextAudioWindowStart >= endSec) return;
              const wStart = nextAudioWindowStart;
              const wEnd = Math.min(endSec, wStart + windowSec);
              nextAudioWindowStart = wEnd;
              const wDur = wEnd - wStart;
              if (wDur <= 0.01) return;

              let buf = await renderAudioMixOffline(
                opts.clips,
                assetMap,
                opts.trackSettings,
                wStart,
                wEnd,
                streamAudioCfg.sampleRate,
                streamDecodedCache
              );
              if (!buf) {
                const OfflineCtx =
                  window.OfflineAudioContext ||
                  (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
                    .webkitOfflineAudioContext;
                if (!OfflineCtx) return;
                const silentSamples = Math.max(1, Math.ceil(wDur * streamAudioCfg.sampleRate));
                buf = new OfflineCtx(
                  2,
                  silentSamples,
                  streamAudioCfg.sampleRate
                ).createBuffer(2, silentSamples, streamAudioCfg.sampleRate);
              }
              const baseUs = Math.round((wStart - startSec) * 1_000_000);
              await feedAudioBufferToEncoder(
                streamAudioEncoder,
                buf,
                baseUs,
                () => streamAudioError,
                opts.shouldCancel
              );
              buf = null;
            };

            let videoEncoderError: Error | null = null;
            let videoChunksWritten = 0;
            const videoEncoder = new VideoEncoder({
              output: (chunk, meta) => {
                videoChunksWritten += 1;
                muxer.addVideoChunk(chunk, meta);
              },
              error: (e) => {
                videoEncoderError = e instanceof Error ? e : new Error(String(e));
              },
            });

            videoEncoder.configure(h264Config);
            const keyframeEvery = Math.max(1, opts.fps * 2);
            let audioIdx = 0;

            try {
              for (let i = 0; i < totalFrames; i++) {
                if (opts.shouldCancel()) {
                  throw new Error('EXPORT_CANCELLED');
                }
                if (videoEncoderError) throw videoEncoderError;
                if (diskWriteError) throw diskWriteError;

                const isOutroFrame = i >= contentFrames;
                const ts = Math.round((i * 1_000_000) / opts.fps);

                if (!isOutroFrame) {
                  const t = Math.min(endSec - 0.0005, startSec + i / opts.fps);

                  // Lazily mix & encode the next audio window just ahead of the current video frame
                  if (
                    useStreamingAudio &&
                    streamAudioEncoder &&
                    !streamAudioError &&
                    nextAudioWindowStart < endSec &&
                    t + 3 >= nextAudioWindowStart
                  ) {
                    await pumpAudioWindow();
                  }

                  await syncExportVideosForTime(visibleClips, exportVideos, t);
                  renderFrameToCanvas(ctx, w, h, visibleClips, opts.bgColor, t, mediaCtx);
                } else {
                  const outroElapsed = (i - contentFrames) / opts.fps;
                  renderWazzimaOutroFrame(
                    ctx,
                    w,
                    h,
                    outroElapsed,
                    WAZZIMA_OUTRO_DURATION_SEC,
                    outroLogo
                  );
                }

                const dur = Math.max(1, Math.round(((i + 1) * 1_000_000) / opts.fps) - ts);
                const frame = new VideoFrame(off, {
                  timestamp: ts,
                  duration: dur,
                });
                videoEncoder.encode(frame, { keyFrame: i % keyframeEvery === 0 });
                frame.close();

                if (useStreamingAudio && streamAudioQueue.length > 0) {
                  let consumed = 0;
                  while (
                    consumed < streamAudioQueue.length &&
                    streamAudioQueue[consumed].chunk.timestamp <= ts
                  ) {
                    muxer.addAudioChunk(
                      streamAudioQueue[consumed].chunk,
                      streamAudioQueue[consumed].meta
                    );
                    consumed += 1;
                  }
                  if (consumed > 0) {
                    streamAudioQueue.splice(0, consumed);
                  }
                } else if (useFragmented && !useStreamingAudio && hasAudioTrack && encodedAudio) {
                  while (audioIdx < encodedAudio.chunks.length) {
                    const entry = encodedAudio.chunks[audioIdx];
                    if (!entry || entry.chunk.timestamp > ts) break;
                    muxer.addAudioChunk(entry.chunk, entry.meta);
                    encodedAudio.chunks[audioIdx] = undefined;
                    audioIdx += 1;
                  }
                }

                if (videoEncoder.encodeQueueSize > 6) {
                  await new Promise<void>((resolve) => {
                    const check = () => {
                      if (
                        videoEncoder.encodeQueueSize <= 2 ||
                        videoEncoderError ||
                        opts.shouldCancel()
                      ) {
                        resolve();
                      } else {
                        window.setTimeout(check, 8);
                      }
                    };
                    check();
                  });
                }

                // Periodically flush pending disk writes so queued buffers stay minimal
                if (diskWritable && i % 60 === 0) {
                  await diskWriteChain;
                  if (diskWriteError) throw diskWriteError;
                }

                const pct = 8 + Math.round(((i + 1) / totalFrames) * 85);
                opts.onProgress({
                  percent: pct,
                  frame: i + 1,
                  totalFrames,
                  stage:
                    i >= contentFrames
                      ? `Adicionando logotipo Ecossistema WazzimaGiygg… (${i - contentFrames + 1}/${outroFrames})`
                      : diskWritable
                        ? `Gravando no disco (MP4) · Frame ${i + 1}/${totalFrames}`
                        : useFragmented
                          ? `MP4 Stream · Frame ${i + 1}/${totalFrames}`
                          : `Codificando MP4 (H.264) · Frame ${i + 1}/${totalFrames}`,
                });

                if (i % 4 === 0) {
                  await new Promise((r) => window.setTimeout(r, 0));
                }
              }

              await videoEncoder.flush();
              if (videoEncoderError) throw videoEncoderError;
              if (videoChunksWritten === 0) {
                throw new Error('Nenhum frame H.264 foi gerado pelo codificador.');
              }
            } finally {
              try {
                if (videoEncoder.state !== 'closed') videoEncoder.close();
              } catch {
                // ignore close errors
              }
            }

            if (useStreamingAudio && streamAudioEncoder) {
              opts.onProgress({
                percent: 96,
                frame: totalFrames,
                totalFrames,
                stage: 'Finalizando faixa de áudio AAC e arquivo MP4…',
              });
              try {
                while (nextAudioWindowStart < endSec && !streamAudioError) {
                  await pumpAudioWindow();
                }
                if (streamAudioEncoder.state !== 'closed') {
                  await streamAudioEncoder.flush();
                }
                for (const item of streamAudioQueue) {
                  muxer.addAudioChunk(item.chunk, item.meta);
                }
                streamAudioQueue.length = 0;
              } finally {
                streamDecodedCache.clear();
                try {
                  if (streamAudioEncoder.state !== 'closed') streamAudioEncoder.close();
                } catch {
                  // ignore
                }
              }
            } else if (hasAudioTrack && encodedAudio) {
              opts.onProgress({
                percent: 96,
                frame: totalFrames,
                totalFrames,
                stage: 'Muxando áudio AAC e finalizando MP4…',
              });
              for (; audioIdx < encodedAudio.chunks.length; audioIdx++) {
                const entry = encodedAudio.chunks[audioIdx];
                if (entry) {
                  muxer.addAudioChunk(entry.chunk, entry.meta);
                  encodedAudio.chunks[audioIdx] = undefined;
                }
              }
            }

            muxer.finalize();

            if (diskWritable) {
              if (diskMetaPatcher) {
                const leftoverWrites = diskMetaPatcher.flush();
                const writer = diskWritable;
                for (const seg of leftoverWrites) {
                  diskBytesWritten = Math.max(
                    diskBytesWritten,
                    seg.position + seg.data.byteLength
                  );
                  const segCopy = seg.data.slice();
                  diskWriteChain = diskWriteChain
                    .then(() =>
                      writer.write({ type: 'write', position: seg.position, data: segCopy })
                    )
                    .catch((err) => {
                      diskWriteError = err instanceof Error ? err : new Error(String(err));
                    });
                }
              }
              await diskWriteChain;
              if (diskWriteError) throw diskWriteError;
              await diskWritable.close();
              finalizedDisk = true;
              opts.onProgress({
                percent: 100,
                frame: totalFrames,
                totalFrames,
                stage: 'MP4 gravado diretamente no disco!',
              });
              return {
                blob: new Blob([], { type: 'video/mp4' }),
                url: '',
                mimeType: 'video/mp4',
                ext: 'mp4',
                encoderLabel: hasAudioTrack
                  ? 'WebCodecs H.264 + AAC · Stream Direto no Disco (.mp4)'
                  : 'WebCodecs H.264 · Stream Direto no Disco (.mp4)',
                sizeBytes: diskBytesWritten,
                savedToDisk: true,
              };
            }

            const blob = useFragmented
              ? await injectMp4MetadataIntoBlob(
                  new Blob(streamParts, { type: 'video/mp4' }),
                  WAZZIMA_MP4_METADATA_TEXT
                )
              : new Blob(
                  [
                    injectMp4Metadata(
                      new Uint8Array(arrayTarget!.buffer),
                      WAZZIMA_MP4_METADATA_TEXT
                    ).slice(),
                  ],
                  { type: 'video/mp4' }
                );
            streamParts.length = 0;

            if (blob.size > 0) {
              const url = URL.createObjectURL(blob);
              opts.onProgress({
                percent: 100,
                frame: totalFrames,
                totalFrames,
                stage: 'MP4 pronto!',
              });
              const modeSuffix = useFragmented ? ' · Stream fMP4' : '';
              return {
                blob,
                url,
                mimeType: 'video/mp4',
                ext: 'mp4',
                encoderLabel: hasAudioTrack
                  ? `WebCodecs H.264 + AAC${modeSuffix} (.mp4)`
                  : `WebCodecs H.264${modeSuffix} (.mp4 · sem áudio na timeline)`,
                sizeBytes: blob.size,
              };
            }
          } catch (err) {
            if (diskWritable && !finalizedDisk) {
              try {
                await diskWritable.abort();
              } catch {
                // ignore abort error
              }
              diskWritable = null;
            }
            if (err instanceof Error && err.message === 'EXPORT_CANCELLED') throw err;
            // Fall through to MediaRecorder fallback so user still gets a playable video with audio
          }
        }
      }
    }

    // 2) MediaRecorder path (WebM VP9/VP8 + Opus, or native MP4 + AAC) with synced audio & frame capture
    let audioBuffer: AudioBuffer | null = null;
    if (hasPotentialAudio) {
      audioBuffer = await renderAudioMixOffline(
        opts.clips,
        assetMap,
        opts.trackSettings,
        startSec,
        startSec + duration,
        safeSampleRate
      );
    }
    const hasAudio = Boolean(audioBuffer);
    const { mimeType, ext } = pickMediaRecorderMime(opts.format, hasAudio);

    const captureFn = off.captureStream?.bind(off);
    if (!captureFn) {
      throw new Error('Este navegador não suporta captura de vídeo via Canvas.');
    }

    // Prefer manual frame capture (0 fps) so every rendered frame is emitted exactly once
    let canvasStream: MediaStream;
    let videoTrack: (MediaStreamTrack & { requestFrame?: () => void }) | undefined;
    try {
      canvasStream = captureFn(0);
      videoTrack = canvasStream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      if (!videoTrack || typeof videoTrack.requestFrame !== 'function') {
        canvasStream.getTracks().forEach((tr) => tr.stop());
        canvasStream = captureFn(opts.fps);
        videoTrack = undefined;
      }
    } catch {
      canvasStream = captureFn(opts.fps);
      videoTrack = undefined;
    }

    let audioCtx: AudioContext | null = null;
    let audioSrc: AudioBufferSourceNode | null = null;
    let combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    let attachedAudio = false;

    if (audioBuffer) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        try {
          audioCtx = new AC({ sampleRate: audioBuffer.sampleRate });
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume().catch(() => {});
          }
          const dest = audioCtx.createMediaStreamDestination();
          audioSrc = audioCtx.createBufferSource();
          audioSrc.buffer = audioBuffer;
          audioSrc.connect(dest);
          const audioTracks = dest.stream.getAudioTracks();
          if (audioTracks.length > 0) {
            combinedTracks = [...combinedTracks, ...audioTracks];
            attachedAudio = true;
          }
        } catch {
          // continue without live audio attachment if AudioContext is unavailable
        }
      }
    }

    const recordStream = new MediaStream(combinedTracks);
    const recorderOpts: MediaRecorderOptions = {
      mimeType,
      videoBitsPerSecond: bitrate,
      ...(attachedAudio ? { audioBitsPerSecond: 128_000 } : {}),
    };
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(recordStream, recorderOpts);
    } catch {
      recorder = new MediaRecorder(recordStream);
    }

    const chunks: Blob[] = [];
    const finished = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }));
      recorder.onerror = () => reject(new Error(`Falha ao codificar vídeo ${ext.toUpperCase()}.`));
    });

    try {
      // Paint frame 0 before starting recorder so the opening frame is never black/blank
      const t0 = Math.min(startSec + duration - 0.0005, startSec);
      await syncExportVideosForTime(visibleClips, exportVideos, t0);
      renderFrameToCanvas(ctx, w, h, visibleClips, opts.bgColor, t0, mediaCtx);

      recorder.start(250);
      videoTrack?.requestFrame?.();

      if (audioSrc && attachedAudio) {
        try {
          audioSrc.start(0);
        } catch {
          // ignore if audio buffer already started
        }
      }

      const loopStartPerf = performance.now();
      const frameMs = 1000 / opts.fps;

      for (let i = 1; i < totalFrames; i++) {
        if (opts.shouldCancel()) {
          if (recorder.state !== 'inactive') recorder.stop();
          throw new Error('EXPORT_CANCELLED');
        }

        const isOutroFrame = i >= contentFrames;
        if (!isOutroFrame) {
          const t = Math.min(startSec + duration - 0.0005, startSec + i / opts.fps);
          await syncExportVideosForTime(visibleClips, exportVideos, t);
          renderFrameToCanvas(ctx, w, h, visibleClips, opts.bgColor, t, mediaCtx);
        } else {
          const outroElapsed = (i - contentFrames) / opts.fps;
          renderWazzimaOutroFrame(
            ctx,
            w,
            h,
            outroElapsed,
            WAZZIMA_OUTRO_DURATION_SEC,
            outroLogo
          );
        }
        videoTrack?.requestFrame?.();

        opts.onProgress({
          percent: Math.min(98, Math.round(((i + 1) / totalFrames) * 100)),
          frame: i + 1,
          totalFrames,
          stage: isOutroFrame
            ? `Adicionando logotipo Ecossistema WazzimaGiygg… (${i - contentFrames + 1}/${outroFrames})`
            : `Renderizando ${ext.toUpperCase()} · Frame ${i + 1}/${totalFrames}`,
        });

        // Pace loop in real time so audio and video maintain exact 1:1 duration & sync
        const targetWall = loopStartPerf + (i + 1) * frameMs;
        const waitMs = targetWall - performance.now();
        if (waitMs > 1) {
          await new Promise((r) => window.setTimeout(r, waitMs));
        } else if (i % 4 === 0) {
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      // Brief tail so final frame & audio samples flush into MediaRecorder
      await new Promise((r) => window.setTimeout(r, Math.max(80, Math.round(frameMs * 2))));
      if (recorder.state !== 'inactive') recorder.stop();

      const rawBlob = await finished;
      const blob =
        ext === 'mp4'
          ? await injectMp4MetadataIntoBlob(rawBlob, WAZZIMA_MP4_METADATA_TEXT)
          : rawBlob;
      const url = URL.createObjectURL(blob);
      const audioLabel = attachedAudio ? (ext === 'mp4' ? ' + AAC' : ' + Opus') : ' · sem áudio';
      opts.onProgress({
        percent: 100,
        frame: totalFrames,
        totalFrames,
        stage: `${ext.toUpperCase()} pronto!`,
      });
      return {
        blob,
        url,
        mimeType: recorder.mimeType || mimeType,
        ext,
        encoderLabel:
          ext === 'mp4'
            ? `MediaRecorder Nativo MP4${audioLabel} (.mp4)`
            : `MediaRecorder VP9/VP8${audioLabel} (.webm)`,
        sizeBytes: blob.size,
      };
    } finally {
      try {
        audioSrc?.stop();
      } catch {
        // ignore if already stopped
      }
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      recordStream.getTracks().forEach((tr) => tr.stop());
      canvasStream.getTracks().forEach((tr) => tr.stop());
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
    }
  } finally {
    disposeVideos();
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
