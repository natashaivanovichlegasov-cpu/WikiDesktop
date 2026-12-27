import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { scheduleSynthBurst } from './audio';
import { renderFrameToCanvas, type RenderContextAssets } from './renderer';
import {
  DEFAULT_TRACK_SETTINGS,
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

/** Mix all audible synth & uploaded audio clips into a stereo AudioBuffer for MP4/WebM export. */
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
      (c.track === 'audio' || c.kind === 'audio') &&
      !c.muted &&
      isTrackAudible(c.track, trackSettings) &&
      c.start + c.duration > startSec &&
      c.start < endSec
  );
  if (audioClips.length === 0) return null;

  try {
    const totalSamples = Math.max(1, Math.ceil(duration * sampleRate));
    const offline = new OfflineCtx(2, totalSamples, sampleRate);
    const trackGainMult = trackSettings.audio?.volume ?? 1;

    for (const clip of audioClips) {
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
          }
        } else {
          if (clip.start >= startSec && clip.start < endSec) {
            scheduleSynthBurst(
              offline,
              offline.destination,
              clip.synthId,
              relStart,
              clipVol,
              clip.audioFx
            );
          }
        }
      } else if (clip.assetId || clip.sourceUrl) {
        const asset = clip.assetId ? assets.get(clip.assetId) : undefined;
        const audioUrl = asset?.url ?? clip.sourceUrl;
        if (!audioUrl) continue;
        try {
          const resp = await fetch(audioUrl);
          const arr = await resp.arrayBuffer();
          const decoded = await offline.decodeAudioData(arr.slice(0));
          const src = offline.createBufferSource();
          src.buffer = decoded;
          src.playbackRate.value = Math.min(4, Math.max(0.25, clip.speed));
          const gain = offline.createGain();
          gain.gain.setValueAtTime(clipVol, relStart);
          if (clip.fadeIn > 0) {
            gain.gain.setValueAtTime(0.001, relStart);
            gain.gain.linearRampToValueAtTime(clipVol, Math.min(relEnd, relStart + clip.fadeIn));
          }
          if (clip.fadeOut > 0) {
            const fadeAt = Math.max(relStart, relEnd - clip.fadeOut);
            gain.gain.setValueAtTime(clipVol, fadeAt);
            gain.gain.linearRampToValueAtTime(0.001, relEnd);
          }
          const offset = Math.max(0, clip.trimStart + (startSec > clip.start ? (startSec - clip.start) * clip.speed : 0));
          const playDur = (relEnd - relStart) * clip.speed;
          src.connect(gain).connect(offline.destination);
          src.start(relStart, offset, Math.min(decoded.duration - offset, playDur));
        } catch {
          // ignore unreadable audio blob
        }
      }
    }

    return await offline.startRendering();
  } catch {
    return null;
  }
}

async function pickH264Codec(
  width: number,
  height: number,
  bitrate: number,
  fps: number
): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const candidates = [
    'avc1.64002a', // High L4.2 (1080p60)
    'avc1.640028', // High L4.0 (1080p30)
    'avc1.4d002a', // Main L4.2
    'avc1.4d001f', // Main L3.1 (720p30)
    'avc1.42001f', // Baseline L3.1
    'avc1.42001e', // Baseline L3.0
  ];
  for (const codec of candidates) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (res.supported) return codec;
    } catch {
      // try next codec profile
    }
  }
  return null;
}

async function checkAacSupport(sampleRate: number, numberOfChannels: number): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return false;
  try {
    const res = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate,
      numberOfChannels,
      bitrate: 128_000,
    });
    return Boolean(res.supported);
  } catch {
    return false;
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
  const ctx = off.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível para renderização.');

  const assetMap = new Map(opts.assets.map((a) => [a.id, a]));
  const visibleClips = opts.clips.filter((c) => isTrackVisible(c.track, opts.trackSettings));
  const mediaCtx: RenderContextAssets = {
    assets: assetMap,
    images: opts.images,
    videos: opts.videos,
    trackSettings: opts.trackSettings,
  };

  // 1) WebCodecs H.264 (+ optional AAC audio) real MP4 muxing via mp4-muxer
  if (opts.format === 'mp4') {
    const h264Codec = await pickH264Codec(w, h, bitrate, opts.fps);
    if (h264Codec) {
      opts.onProgress({
        percent: 2,
        frame: 0,
        totalFrames,
        stage: 'Preparando áudio e codificador H.264…',
      });

      let audioBuffer: AudioBuffer | null = null;
      let useAudio = false;
      if (opts.includeAudio) {
        audioBuffer = await renderAudioMixOffline(
          opts.clips,
          assetMap,
          opts.trackSettings,
          startSec,
          startSec + duration,
          48000
        );
        if (audioBuffer) {
          useAudio = await checkAacSupport(audioBuffer.sampleRate, audioBuffer.numberOfChannels);
        }
      }

      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: 'avc',
          width: w,
          height: h,
        },
        ...(useAudio && audioBuffer
          ? {
              audio: {
                codec: 'aac',
                numberOfChannels: audioBuffer.numberOfChannels,
                sampleRate: audioBuffer.sampleRate,
              },
            }
          : {}),
        fastStart: 'in-memory',
      });

      let videoEncoderError: Error | null = null;
      const videoEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (e) => {
          videoEncoderError = e instanceof Error ? e : new Error(String(e));
        },
      });
      videoEncoder.configure({
        codec: h264Codec,
        width: w,
        height: h,
        bitrate,
        framerate: opts.fps,
      });

      const frameDurationUs = Math.round(1_000_000 / opts.fps);
      const keyframeEvery = Math.max(1, opts.fps * 2);

      for (let i = 0; i < totalFrames; i++) {
        if (opts.shouldCancel()) {
          videoEncoder.close();
          throw new Error('EXPORT_CANCELLED');
        }
        if (videoEncoderError) {
          videoEncoder.close();
          throw videoEncoderError;
        }

        const t = Math.min(startSec + duration, startSec + i / opts.fps);
        renderFrameToCanvas(ctx, w, h, visibleClips, opts.bgColor, t, mediaCtx);

        const frame = new VideoFrame(off, {
          timestamp: i * frameDurationUs,
          duration: frameDurationUs,
        });
        videoEncoder.encode(frame, { keyFrame: i % keyframeEvery === 0 });
        frame.close();

        // Backpressure so memory stays lean on 1080p/1440p
        if (videoEncoder.encodeQueueSize > 8) {
          await new Promise<void>((resolve) => {
            const check = () => {
              if (videoEncoder.encodeQueueSize <= 3 || opts.shouldCancel()) resolve();
              else window.setTimeout(check, 8);
            };
            check();
          });
        }

        const pct = Math.round(((i + 1) / totalFrames) * (useAudio ? 88 : 96));
        opts.onProgress({
          percent: pct,
          frame: i + 1,
          totalFrames,
          stage: `Codificando MP4 (H.264) · Frame ${i + 1}/${totalFrames}`,
        });

        // Yield occasionally so UI stays buttery smooth
        if (i % 4 === 0) {
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      await videoEncoder.flush();
      videoEncoder.close();

      // Encode AAC audio track if available
      if (useAudio && audioBuffer && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
        opts.onProgress({
          percent: 92,
          frame: totalFrames,
          totalFrames,
          stage: 'Codificando faixa de áudio AAC…',
        });

        const audioEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: () => {
            // keep valid video track even if audio fails
          },
        });
        audioEncoder.configure({
          codec: 'mp4a.40.2',
          sampleRate: audioBuffer.sampleRate,
          numberOfChannels: audioBuffer.numberOfChannels,
          bitrate: 128_000,
        });

        const ch = audioBuffer.numberOfChannels;
        const sr = audioBuffer.sampleRate;
        const totalSamples = audioBuffer.length;
        const chunkFrames = 1024;

        for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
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
          audioEncoder.encode(audioData);
          audioData.close();
        }
        await audioEncoder.flush();
        audioEncoder.close();
      }

      muxer.finalize();
      const blob = new Blob([target.buffer], { type: 'video/mp4' });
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
        encoderLabel: useAudio ? 'WebCodecs H.264 + AAC (.mp4)' : 'WebCodecs H.264 (.mp4)',
        sizeBytes: blob.size,
      };
    }
  }

  // 2) Fallback: MediaRecorder (supports native video/mp4 on Safari/modern Chromium, or video/webm)
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1',
    'video/mp4;codecs=h264',
    'video/mp4',
  ];
  const webmCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const useNativeMp4 =
    opts.format === 'mp4' && mp4Candidates.some((m) => MediaRecorder.isTypeSupported(m));
  const mimeType = useNativeMp4
    ? mp4Candidates.find((m) => MediaRecorder.isTypeSupported(m))!
    : webmCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const ext: 'mp4' | 'webm' = useNativeMp4 ? 'mp4' : 'webm';

  const stream = off.captureStream(opts.fps);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: bitrate,
  });
  const chunks: Blob[] = [];

  const finished = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error(`Falha ao codificar vídeo ${ext.toUpperCase()}.`));
  });

  const frameMs = 1000 / opts.fps;
  recorder.start();
  for (let i = 0; i <= totalFrames; i++) {
    if (opts.shouldCancel()) {
      recorder.stop();
      throw new Error('EXPORT_CANCELLED');
    }
    const t = Math.min(startSec + duration, startSec + i / opts.fps);
    renderFrameToCanvas(ctx, w, h, visibleClips, opts.bgColor, t, mediaCtx);
    opts.onProgress({
      percent: Math.round((i / totalFrames) * 100),
      frame: i,
      totalFrames,
      stage: `Renderizando ${ext.toUpperCase()} · Frame ${i}/${totalFrames}`,
    });
    await new Promise((r) => window.setTimeout(r, Math.max(8, frameMs * 0.65)));
  }
  recorder.stop();
  const blob = await finished;
  const url = URL.createObjectURL(blob);
  return {
    blob,
    url,
    mimeType,
    ext,
    encoderLabel: useNativeMp4 ? 'MediaRecorder Nativo (.mp4)' : 'MediaRecorder VP9/VP8 (.webm)',
    sizeBytes: blob.size,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
