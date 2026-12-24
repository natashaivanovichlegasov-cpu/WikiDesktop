export type AudioExportFormat = 'mp3' | 'wav';

export type Mp3BitrateKbps = 128 | 192 | 256 | 320;

export interface EncodeAudioOptions {
  normalize?: boolean;
  targetPeak?: number;
  bitrateKbps?: Mp3BitrateKbps;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

function computeNormalizationGain(buffer: AudioBuffer, targetPeak = 0.94): number {
  let maxAbs = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > maxAbs) maxAbs = a;
    }
  }
  if (maxAbs < 0.0001) return 1;
  return targetPeak / maxAbs;
}

function floatToInt16Chunk(
  src: Float32Array,
  offset: number,
  length: number,
  gain: number,
  dest: Int16Array
): void {
  for (let i = 0; i < length; i++) {
    const s = src[offset + i] * gain;
    const clamped = s < -1 ? -1 : s > 1 ? 1 : s;
    dest[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }
}

function mergeByteChunks(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out;
}

export async function encodeAudioBufferToMp3(
  buffer: AudioBuffer,
  options: EncodeAudioOptions = {}
): Promise<Blob> {
  const lameModule = await import('@breezystack/lamejs');
  const EncoderCtor =
    lameModule.Mp3Encoder ??
    (lameModule as unknown as { default?: { Mp3Encoder?: typeof lameModule.Mp3Encoder } }).default
      ?.Mp3Encoder;
  if (typeof EncoderCtor !== 'function') {
    throw new Error('Codificador MP3 indisponível neste ambiente.');
  }
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const kbps = options.bitrateKbps ?? 192;
  const gain = options.normalize ? computeNormalizationGain(buffer, options.targetPeak ?? 0.94) : 1;

  const encoder = new EncoderCtor(channels, sampleRate, kbps);
  const leftData = buffer.getChannelData(0);
  const rightData = channels > 1 ? buffer.getChannelData(1) : leftData;

  const totalSamples = buffer.length;
  const blockSize = 1152;
  const leftBuf = new Int16Array(blockSize);
  const rightBuf = new Int16Array(blockSize);
  const mp3Chunks: Uint8Array[] = [];

  let frameCount = 0;
  for (let offset = 0; offset < totalSamples; offset += blockSize) {
    if (options.signal?.aborted) {
      throw new DOMException('Exportação cancelada.', 'AbortError');
    }
    const len = Math.min(blockSize, totalSamples - offset);
    const lView = len === blockSize ? leftBuf : leftBuf.subarray(0, len);
    floatToInt16Chunk(leftData, offset, len, gain, lView);

    let encoded: Uint8Array;
    if (channels === 2) {
      const rView = len === blockSize ? rightBuf : rightBuf.subarray(0, len);
      floatToInt16Chunk(rightData, offset, len, gain, rView);
      encoded = encoder.encodeBuffer(lView, rView);
    } else {
      encoded = encoder.encodeBuffer(lView);
    }

    if (encoded.byteLength > 0) {
      // Copy slice because some encoder implementations reuse internal scratch buffers
      mp3Chunks.push(new Uint8Array(encoded));
    }

    frameCount++;
    if (frameCount % 28 === 0) {
      options.onProgress?.(Math.min(0.98, offset / Math.max(1, totalSamples)));
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }

  const tail = encoder.flush();
  if (tail.byteLength > 0) {
    mp3Chunks.push(new Uint8Array(tail));
  }
  options.onProgress?.(1);

  const merged = mergeByteChunks(mp3Chunks);
  const ab = new ArrayBuffer(merged.byteLength);
  new Uint8Array(ab).set(merged);
  return new Blob([ab], { type: 'audio/mpeg' });
}

export function encodeAudioBufferToWav(
  buffer: AudioBuffer,
  options: Pick<EncodeAudioOptions, 'normalize' | 'targetPeak'> = {}
): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  const gain = options.normalize ? computeNormalizationGain(buffer, options.targetPeak ?? 0.94) : 1;
  const chData: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    chData.push(buffer.getChannelData(ch));
  }

  let writePos = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = chData[ch][i] * gain;
      const clamped = s < -1 ? -1 : s > 1 ? 1 : s;
      view.setInt16(
        writePos,
        clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff),
        true
      );
      writePos += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export function estimateAudioExportBytes(
  durationSec: number,
  format: AudioExportFormat,
  bitrateKbps: Mp3BitrateKbps,
  sampleRate = 44100
): number {
  if (format === 'mp3') {
    return Math.round((durationSec * bitrateKbps * 1000) / 8);
  }
  return Math.round(44 + durationSec * sampleRate * 2 * 2);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function sanitizeAudioFilename(title: string, ext: string): string {
  const safe =
    (title || 'composicao')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/^-|-$/g, '') || 'composicao';
  return `${safe}.${ext}`;
}
