/**
 * Browser canvas helpers for the VTF Editor:
 * image resizing/centering, animated GIF & video frame extraction,
 * color/filter adjustments, Sobel normal-map generation, and demo templates.
 */

export type VtfFitMode = 'contain' | 'cover' | 'stretch';

export interface VtfImageAdjustments {
  brightness: number; // 0..200 (%)
  contrast: number; // 0..200 (%)
  saturation: number; // 0..200 (%)
  sharpen: number; // 0..100 (%)
  grayscale: boolean;
  invert: boolean;
  flipH: boolean;
  flipV: boolean;
}

export const DEFAULT_VTF_ADJUSTMENTS: VtfImageAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  sharpen: 0,
  grayscale: false,
  invert: false,
  flipH: false,
  flipV: false,
};

export function rgbaToCanvas(rgba: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(canvas.width, canvas.height);
    const len = Math.min(img.data.length, rgba.length);
    img.data.set(rgba.subarray(0, len));
    ctx.putImageData(img, 0, 0);
  }
  return canvas;
}

export function rgbaToDataUrl(rgba: Uint8ClampedArray, width: number, height: number): string {
  return rgbaToCanvas(rgba, width, height).toDataURL('image/png');
}

export function drawSourceToRgba(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  fitMode: VtfFitMode = 'contain',
  bgColor = 'transparent'
): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return new Uint8ClampedArray(dstW * dstH * 4);

  if (bgColor && bgColor !== 'transparent') {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, dstW, dstH);
  } else {
    ctx.clearRect(0, 0, dstW, dstH);
  }

  let drawX = 0;
  let drawY = 0;
  let drawW = dstW;
  let drawH = dstH;

  if (srcW > 0 && srcH > 0) {
    if (fitMode === 'contain') {
      const scale = Math.min(dstW / srcW, dstH / srcH);
      drawW = srcW * scale;
      drawH = srcH * scale;
      drawX = (dstW - drawW) / 2;
      drawY = (dstH - drawH) / 2;
    } else if (fitMode === 'cover') {
      const scale = Math.max(dstW / srcW, dstH / srcH);
      drawW = srcW * scale;
      drawH = srcH * scale;
      drawX = (dstW - drawW) / 2;
      drawY = (dstH - drawH) / 2;
    }
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, drawX, drawY, drawW, drawH);

  return ctx.getImageData(0, 0, dstW, dstH).data;
}

export function resizeRgbaViaCanvas(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  fitMode: VtfFitMode = 'contain',
  bgColor = 'transparent'
): Uint8ClampedArray {
  if (srcW === dstW && srcH === dstH && bgColor === 'transparent') {
    return new Uint8ClampedArray(rgba);
  }
  const srcCanvas = rgbaToCanvas(rgba, srcW, srcH);
  return drawSourceToRgba(srcCanvas, srcW, srcH, dstW, dstH, fitMode, bgColor);
}

export function loadImageBlobToRgba(
  blob: Blob,
  dstW: number,
  dstH: number,
  fitMode: VtfFitMode = 'contain',
  bgColor = 'transparent'
): Promise<{ rgba: Uint8ClampedArray; sourceWidth: number; sourceHeight: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const rgba = drawSourceToRgba(
          img,
          img.naturalWidth,
          img.naturalHeight,
          dstW,
          dstH,
          fitMode,
          bgColor
        );
        resolve({ rgba, sourceWidth: img.naturalWidth, sourceHeight: img.naturalHeight });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível decodificar a imagem selecionada.'));
    };
    img.src = url;
  });
}

export async function extractAnimatedGifFrames(
  file: File,
  dstW: number,
  dstH: number,
  fitMode: VtfFitMode,
  bgColor = 'transparent',
  maxFrames = 32
): Promise<Array<{ rgba: Uint8ClampedArray; durationMs: number }>> {
  // Use native WebCodecs ImageDecoder when available (Chromium / modern browsers)
  const globalAny = globalThis as {
    ImageDecoder?: new (init: { data: BufferSource; type: string }) => {
      tracks: { ready: Promise<void>; selectedTrack?: { frameCount: number } | null };
      decode: (opts: { frameIndex: number }) => Promise<{
        image: VideoFrame & { duration?: number | null };
      }>;
      close: () => void;
    };
  };

  if (typeof globalAny.ImageDecoder === 'function') {
    let decoder: InstanceType<NonNullable<typeof globalAny.ImageDecoder>> | null = null;
    try {
      const buf = await file.arrayBuffer();
      decoder = new globalAny.ImageDecoder({ data: buf, type: file.type || 'image/gif' });
      await decoder.tracks.ready;
      const total = decoder.tracks.selectedTrack?.frameCount ?? 1;
      const step = Math.max(1, Math.ceil(total / maxFrames));
      const frames: Array<{ rgba: Uint8ClampedArray; durationMs: number }> = [];
      for (let i = 0; i < total && frames.length < maxFrames; i += step) {
        const result = await decoder.decode({ frameIndex: i });
        const img = result.image;
        const rgba = drawSourceToRgba(
          img,
          img.displayWidth || dstW,
          img.displayHeight || dstH,
          dstW,
          dstH,
          fitMode,
          bgColor
        );
        const rawDur = typeof img.duration === 'number' ? img.duration / 1000 : 200;
        img.close();
        frames.push({
          rgba,
          durationMs: Math.max(40, Math.min(2000, Math.round(rawDur || 200))),
        });
      }
      if (frames.length > 0) return frames;
    } catch {
      // Fallback to single image frame below
    } finally {
      try {
        decoder?.close();
      } catch {
        // Ignore close error
      }
    }
  }

  const single = await loadImageBlobToRgba(file, dstW, dstH, fitMode, bgColor);
  return [{ rgba: single.rgba, durationMs: 200 }];
}

export function extractVideoFrames(
  file: File,
  dstW: number,
  dstH: number,
  fitMode: VtfFitMode,
  bgColor = 'transparent',
  frameCount = 12
): Promise<Array<{ rgba: Uint8ClampedArray; durationMs: number }>> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('Não foi possível ler este arquivo de vídeo.'));
    };

    video.onloadedmetadata = async () => {
      try {
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
        const count = Math.max(1, Math.min(32, frameCount));
        const step = duration / count;
        const frames: Array<{ rgba: Uint8ClampedArray; durationMs: number }> = [];

        for (let i = 0; i < count; i++) {
          const targetTime = Math.min(duration - 0.02, Math.max(0, i * step));
          await new Promise<void>((res) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              res();
            };
            video.addEventListener('seeked', onSeeked);
            video.currentTime = targetTime;
          });
          const rgba = drawSourceToRgba(
            video,
            video.videoWidth || dstW,
            video.videoHeight || dstH,
            dstW,
            dstH,
            fitMode,
            bgColor
          );
          frames.push({ rgba, durationMs: Math.max(50, Math.round(step * 1000)) });
        }
        cleanup();
        resolve(frames);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    video.src = url;
  });
}

export function applyImageAdjustments(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  adj: VtfImageAdjustments
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const bFactor = adj.brightness / 100;
  const cFactor = adj.contrast / 100;
  const sFactor = adj.saturation / 100;

  for (let y = 0; y < height; y++) {
    const sy = adj.flipV ? height - 1 - y : y;
    for (let x = 0; x < width; x++) {
      const sx = adj.flipH ? width - 1 - x : x;
      const si = (sy * width + sx) * 4;
      const di = (y * width + x) * 4;

      let r = src[si] * bFactor;
      let g = src[si + 1] * bFactor;
      let b = src[si + 2] * bFactor;
      const a = src[si + 3];

      r = (r - 128) * cFactor + 128;
      g = (g - 128) * cFactor + 128;
      b = (b - 128) * cFactor + 128;

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (adj.grayscale) {
        r = lum;
        g = lum;
        b = lum;
      } else if (sFactor !== 1) {
        r = lum + (r - lum) * sFactor;
        g = lum + (g - lum) * sFactor;
        b = lum + (b - lum) * sFactor;
      }

      if (adj.invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }

      out[di] = Math.max(0, Math.min(255, Math.round(r)));
      out[di + 1] = Math.max(0, Math.min(255, Math.round(g)));
      out[di + 2] = Math.max(0, Math.min(255, Math.round(b)));
      out[di + 3] = a;
    }
  }

  if (adj.sharpen > 0 && width >= 3 && height >= 3) {
    const k = (adj.sharpen / 100) * 0.9;
    const base = out.slice();
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) {
          const val =
            base[i + c] * (1 + 4 * k) -
            (base[i - 4 + c] +
              base[i + 4 + c] +
              base[i - width * 4 + c] +
              base[i + width * 4 + c]) *
              k;
          out[i + c] = Math.max(0, Math.min(255, Math.round(val)));
        }
      }
    }
  }

  return out;
}

/** Converts height/luminance data into a tangent-space normal map via Sobel kernel. */
export function generateNormalMapFromRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 2.5
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const lum = (x: number, y: number): number => {
    const cx = (x + width) % width;
    const cy = (y + height) % height;
    const i = (cy * width + cx) * 4;
    return (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) / 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = lum(x - 1, y - 1);
      const t = lum(x, y - 1);
      const tr = lum(x + 1, y - 1);
      const l = lum(x - 1, y);
      const r = lum(x + 1, y);
      const bl = lum(x - 1, y + 1);
      const b = lum(x, y + 1);
      const br = lum(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1;
      const len = Math.hypot(dx, dy, dz) || 1;
      const di = (y * width + x) * 4;
      out[di] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      out[di + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      out[di + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      out[di + 3] = 255;
    }
  }
  return out;
}

export type VtfTemplateId = 'spray-logo' | 'uv-grid' | 'alpha-checker' | 'flat-normal';

export function createProceduralVtfTemplate(
  template: VtfTemplateId,
  width: number,
  height: number
): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8ClampedArray(width * height * 4);

  if (template === 'flat-normal') {
    ctx.fillStyle = '#8080ff';
    ctx.fillRect(0, 0, width, height);
    return ctx.getImageData(0, 0, width, height).data;
  }

  if (template === 'alpha-checker') {
    ctx.clearRect(0, 0, width, height);
    const cell = Math.max(16, Math.round(Math.min(width, height) / 8));
    for (let y = 0; y < height; y += cell) {
      for (let x = 0; x < width; x += cell) {
        const odd = ((x / cell + y / cell) & 1) === 1;
        ctx.fillStyle = odd ? 'rgba(14, 165, 233, 0.85)' : 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(x, y, cell, cell);
      }
    }
    return ctx.getImageData(0, 0, width, height).data;
  }

  if (template === 'uv-grid') {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, width, height);
    const step = Math.max(32, Math.round(Math.min(width, height) / 8));
    const colors = ['#0ea5e9', '#f59e0b', '#10b981', '#ec4899'];
    let idx = 0;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        ctx.fillStyle = ((x / step + y / step) & 1) === 0 ? '#1f2937' : '#334155';
        ctx.fillRect(x, y, step, step);
        ctx.strokeStyle = colors[idx % colors.length];
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
        idx += 1;
      }
    }
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = Math.max(2, Math.round(width / 128));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, height);
    ctx.moveTo(width, 0);
    ctx.lineTo(0, height);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.font = `bold ${Math.max(14, Math.round(Math.min(width, height) * 0.1))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`UV ${width}×${height}`, width / 2, height / 2);
    return ctx.getImageData(0, 0, width, height).data;
  }

  // Default: Source-inspired spray emblem with transparent background
  ctx.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(width, height) * 0.43;

  const grad = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
  grad.addColorStop(0, '#fb923c');
  grad.addColorStop(0.65, '#ea580c');
  grad.addColorStop(1, '#7c2d12');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = Math.max(4, r * 0.11);
  ctx.strokeStyle = '#fef3c7';
  ctx.stroke();

  // Inner crosshair ring
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = Math.max(2, r * 0.04);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#fff7ed';
  ctx.font = `900 ${Math.max(24, Math.round(r * 0.56))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VTF', cx, cy - r * 0.06);

  ctx.fillStyle = '#fde68a';
  ctx.font = `700 ${Math.max(10, Math.round(r * 0.16))}px monospace`;
  ctx.fillText(`${width}×${height} · SOURCE`, cx, cy + r * 0.34);

  return ctx.getImageData(0, 0, width, height).data;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
