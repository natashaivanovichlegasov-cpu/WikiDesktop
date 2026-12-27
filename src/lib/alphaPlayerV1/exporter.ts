import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { scheduleSynthBurst } from './audio';
import { renderFrameToCanvas, type RenderContextAssets } from './renderer';
import {
  DEFAULT_TRACK_SETTINGS,
  type AudioFxSettings,
  type ClipItem,
  type MediaAsset,
  type TrackId,
  type TrackSettings,
} from './types';

export type ExportFormat = 'mp4' | 'webm';
export type ExportResolution = '480p' | '720p' | '1080p' | '1440p';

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
  clips: ClipItem[];
  assets: MediaAsset[];
  images: Map<string, HTMLImageElement>;
  videos: Map<string, HTMLVideoElement>;
  trackSettings: Record<TrackId, TrackSettings>;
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
}

export function isTrackAudible(
  track: TrackId,
  settings: Record<TrackId, TrackSettings> = DEFAULT_TRACK_SETTINGS
): boolean {
  const anySolo = (Object.keys(settings) as TrackId[]).some((k) => settings[k].solo);
  if (anySolo) return settings[track].solo && !settings[track].muted;
  return !settings[track].muted;
}

export function isTrackVisible(
  track: TrackId,
  settings: Record<TrackId, TrackSettings> = DEFAULT_TRACK_SETTINGS
): boolean {
  return isTrackAudible(track, settings);
}

/** Connect a decoded source node through clip fade + 3-band EQ + stereo panner. */
function connectAudioFxChain(
  ctx: BaseAudioContext,
  source: AudioNode,
  destination: AudioNode,
  clipVol: number,
  relStart: number,
  relEnd: number,
  fadeIn: number,
  fadeOut: number,
  fx?: Partial<AudioFxSettings>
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

  source.connect(gain).connect(low).connect(mid).connect(high);
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, fx?.pan ?? 0));
    high.connect(panner).connect(destination);
  } else {
    high.connect(destination);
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
  sampleRate = 48000
): Promise<AudioBuffer | null> {
  const duration = Math.max(0.25, endSec - startSec);
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtx) return null;

  const audioClips = clips.filter(
    (c) =>
      (c.track === 'audio' || c.kind === 'audio' || c.kind === 'video') &&
      !c.muted &&
      isTrackAudible(c.track, trackSettings) &&
      c.start + c.duration > startSec &&
      c.start < endSec
  );
  if (audioClips.length === 0) return null;

  try {
    const totalSamples = Math.max(1, Math.ceil(duration * sampleRate));
    const offline = new OfflineCtx(2, totalSamples, sampleRate);
    const decodedCache = new Map<string, AudioBuffer | null>();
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

        const src = offline.createBufferSource();
        src.buffer = decoded;
        src.playbackRate.value = speed;
        connectAudioFxChain(
          offline,
          src,
          offline.destination,
          clipVol,
          relStart,
          relEnd,
          clip.fadeIn,
          clip.fadeOut,
          clip.audioFx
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
      const sourceT = clip.trimStart + localT * (clip.speed || 1);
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

/** Encode an AudioBuffer into AAC chunks BEFORE creating the MP4 muxer so we never emit an empty audio track. */
async function encodeAudioBufferToAac(
  audioBuffer: AudioBuffer,
  config: AudioEncoderConfig,
  shouldCancel: () => boolean
): Promise<Array<{ chunk: EncodedAudioChunk; meta?: EncodedAudioChunkMetadata }> | null> {
  const chunks: Array<{ chunk: EncodedAudioChunk; meta?: EncodedAudioChunkMetadata }> = [];
  let encodeError: Error | null = null;

  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      chunks.push({ chunk, meta });
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  try {
    encoder.configure(config);
    const ch = audioBuffer.numberOfChannels;
    const sr = audioBuffer.sampleRate;
    const totalSamples = audioBuffer.length;
    const chunkFrames = 1024;

    for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
      if (shouldCancel()) {
        throw new Error('EXPORT_CANCELLED');
      }
      if (encodeError) {
        return null;
      }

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
        timestamp: Math.round((offset / sr) * 1_000_000),
        data: planar,
      });
      encoder.encode(audioData);
      audioData.close();

      if (encoder.encodeQueueSize > 16) {
        await new Promise<void>((resolve) => {
          const check = () => {
            if (encoder.encodeQueueSize <= 6 || encodeError || shouldCancel()) resolve();
            else window.setTimeout(check, 6);
          };
          check();
        });
      }
    }

    await encoder.flush();
    if (encodeError || chunks.length === 0) return null;
    return chunks;
  } catch (err) {
    if (err instanceof Error && err.message === 'EXPORT_CANCELLED') throw err;
    return null;
  } finally {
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
  const totalFrames = Math.max(1, Math.ceil(duration * opts.fps));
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
    stage: 'Preparando vídeos e mixando áudio…',
  });

  const { exportVideos, dispose: disposeVideos } = await prepareExportVideos(
    visibleClips,
    assetMap,
    opts.videos
  );

  const mediaCtx: RenderContextAssets = {
    assets: assetMap,
    images: opts.images,
    videos: exportVideos,
    trackSettings: opts.trackSettings,
  };

  try {
    // Mix audio once for both WebCodecs MP4 and MediaRecorder (WebM / MP4)
    let audioBuffer: AudioBuffer | null = null;
    if (opts.includeAudio) {
      audioBuffer = await renderAudioMixOffline(
        opts.clips,
        assetMap,
        opts.trackSettings,
        startSec,
        startSec + duration,
        48000
      );
    }

    // 1) WebCodecs H.264 (+ AAC audio) real MP4 muxing via mp4-muxer
    if (opts.format === 'mp4') {
      const h264Config = await pickH264Config(w, h, bitrate, opts.fps);
      if (h264Config) {
        let canUseWebCodecs = true;
        let encodedAudioChunks: Array<{
          chunk: EncodedAudioChunk;
          meta?: EncodedAudioChunkMetadata;
        }> | null = null;
        let aacSampleRate = audioBuffer?.sampleRate ?? 48000;
        let aacChannels = audioBuffer?.numberOfChannels ?? 2;

        if (audioBuffer) {
          opts.onProgress({
            percent: 4,
            frame: 0,
            totalFrames,
            stage: 'Codificando faixa de áudio AAC…',
          });

          let aacConfig = await pickAacConfig(audioBuffer.sampleRate, audioBuffer.numberOfChannels);
          if (!aacConfig && audioBuffer.sampleRate !== 44100) {
            const altAudio = await renderAudioMixOffline(
              opts.clips,
              assetMap,
              opts.trackSettings,
              startSec,
              startSec + duration,
              44100
            );
            if (altAudio) {
              const altConfig = await pickAacConfig(altAudio.sampleRate, altAudio.numberOfChannels);
              if (altConfig) {
                audioBuffer = altAudio;
                aacConfig = altConfig;
                aacSampleRate = altAudio.sampleRate;
                aacChannels = altAudio.numberOfChannels;
              }
            }
          }

          if (aacConfig && audioBuffer) {
            encodedAudioChunks = await encodeAudioBufferToAac(
              audioBuffer,
              aacConfig,
              opts.shouldCancel
            );
          }

          // If the project has real audio but AAC encoding failed in this browser,
          // automatically fall back to MediaRecorder (with live Opus/AAC audio) so the file is NOT muted!
          if (!encodedAudioChunks || encodedAudioChunks.length === 0) {
            canUseWebCodecs = false;
          }
        }

        if (canUseWebCodecs) {
          try {
            const target = new ArrayBufferTarget();
            const hasAudioTrack = Boolean(encodedAudioChunks && encodedAudioChunks.length > 0);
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
                      numberOfChannels: aacChannels,
                      sampleRate: aacSampleRate,
                    },
                  }
                : {}),
              firstTimestampBehavior: 'offset',
              fastStart: 'in-memory',
            });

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

            try {
              for (let i = 0; i < totalFrames; i++) {
                if (opts.shouldCancel()) {
                  throw new Error('EXPORT_CANCELLED');
                }
                if (videoEncoderError) {
                  throw videoEncoderError;
                }

                const t = Math.min(startSec + duration - 0.0005, startSec + i / opts.fps);
                await syncExportVideosForTime(visibleClips, exportVideos, t);
                renderFrameToCanvas(ctx, w, h, visibleClips, opts.bgColor, t, mediaCtx);

                const ts = Math.round((i * 1_000_000) / opts.fps);
                const dur = Math.max(1, Math.round(((i + 1) * 1_000_000) / opts.fps) - ts);
                const frame = new VideoFrame(off, {
                  timestamp: ts,
                  duration: dur,
                });
                videoEncoder.encode(frame, { keyFrame: i % keyframeEvery === 0 });
                frame.close();

                if (videoEncoder.encodeQueueSize > 6) {
                  await new Promise<void>((resolve) => {
                    const check = () => {
                      if (videoEncoder.encodeQueueSize <= 2 || videoEncoderError || opts.shouldCancel()) {
                        resolve();
                      } else {
                        window.setTimeout(check, 8);
                      }
                    };
                    check();
                  });
                }

                const pct = 6 + Math.round(((i + 1) / totalFrames) * 86);
                opts.onProgress({
                  percent: pct,
                  frame: i + 1,
                  totalFrames,
                  stage: `Codificando MP4 (H.264) · Frame ${i + 1}/${totalFrames}`,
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

            if (hasAudioTrack && encodedAudioChunks) {
              opts.onProgress({
                percent: 95,
                frame: totalFrames,
                totalFrames,
                stage: 'Muxando áudio AAC e finalizando MP4…',
              });
              for (const item of encodedAudioChunks) {
                muxer.addAudioChunk(item.chunk, item.meta);
              }
            }

            muxer.finalize();
            const blob = new Blob([target.buffer], { type: 'video/mp4' });
            if (blob.size > 0) {
              const url = URL.createObjectURL(blob);
              opts.onProgress({
                percent: 100,
                frame: totalFrames,
                totalFrames,
                stage: 'MP4 pronto!',
              });
              return {
                blob,
                url,
                mimeType: 'video/mp4',
                ext: 'mp4',
                encoderLabel: hasAudioTrack
                  ? 'WebCodecs H.264 + AAC (.mp4)'
                  : 'WebCodecs H.264 (.mp4 · sem áudio na timeline)',
                sizeBytes: blob.size,
              };
            }
          } catch (err) {
            if (err instanceof Error && err.message === 'EXPORT_CANCELLED') throw err;
            // Fall through to MediaRecorder fallback so user still gets a playable video with audio
          }
        }
      }
    }

    // 2) MediaRecorder path (WebM VP9/VP8 + Opus, or native MP4 + AAC) with synced audio & frame capture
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

        const t = Math.min(startSec + duration - 0.0005, startSec + i / opts.fps);
        await syncExportVideosForTime(visibleClips, exportVideos, t);
        renderFrameToCanvas(ctx, w, h, visibleClips, opts.bgColor, t, mediaCtx);
        videoTrack?.requestFrame?.();

        opts.onProgress({
          percent: Math.min(98, Math.round(((i + 1) / totalFrames) * 100)),
          frame: i + 1,
          totalFrames,
          stage: `Renderizando ${ext.toUpperCase()} · Frame ${i + 1}/${totalFrames}`,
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

      const blob = await finished;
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
