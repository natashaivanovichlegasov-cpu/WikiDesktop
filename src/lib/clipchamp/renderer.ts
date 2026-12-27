import {
  FILTER_PRESETS,
  type ClipItem,
  type MediaAsset,
  type ProceduralSceneId,
  type StickerKind,
} from './types';

function drawProceduralScene(
  ctx: CanvasRenderingContext2D,
  sceneId: ProceduralSceneId,
  w: number,
  h: number,
  t: number
): void {
  if (sceneId === 'gradient') {
    const a = t * 0.4;
    const gx = Math.cos(a) * w * 0.25 + w * 0.5;
    const gy = Math.sin(a * 0.8) * h * 0.25 + h * 0.5;
    const grad = ctx.createRadialGradient(gx, gy, w * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    grad.addColorStop(0, '#7c5cff');
    grad.addColorStop(0.45, '#2563eb');
    grad.addColorStop(1, '#0b1020');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle geometric floating glass arcs
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = '#c4b5fd';
    ctx.lineWidth = Math.max(2, w * 0.003);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(
        w * (0.28 + i * 0.22) + Math.sin(t + i) * 24,
        h * 0.5 + Math.cos(t * 0.7 + i) * 18,
        Math.min(w, h) * (0.14 + i * 0.05),
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (sceneId === 'sunset') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1e1b4b');
    sky.addColorStop(0.45, '#c2410c');
    sky.addColorStop(0.76, '#f59e0b');
    sky.addColorStop(1, '#111827');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const sunY = h * (0.58 - Math.sin(t * 0.25) * 0.04);
    const sunR = Math.min(w, h) * 0.16;
    const sg = ctx.createRadialGradient(w / 2, sunY, sunR * 0.2, w / 2, sunY, sunR * 1.4);
    sg.addColorStop(0, '#fef08a');
    sg.addColorStop(0.65, '#f97316');
    sg.addColorStop(1, 'rgba(249,115,22,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(w / 2, sunY, sunR * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Horizon silhouettes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 10) {
      const peak = Math.sin(x * 0.008 + 1.2) * h * 0.06 + Math.cos(x * 0.017) * h * 0.04;
      ctx.lineTo(x, h * 0.72 + peak);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (sceneId === 'particles') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#090f1d');
    bg.addColorStop(1, '#191431');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 42; i++) {
      const px = ((i * 197.3 + t * (28 + (i % 7) * 9)) % (w + 80)) - 40;
      const py = ((i * 113.7 + Math.sin(t + i) * 35) % h + h) % h;
      const r = Math.max(2, (i % 5) * (w * 0.0022) + 2);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(124,92,255,0.65)' : i % 3 === 1 ? 'rgba(56,189,248,0.6)' : 'rgba(244,114,182,0.5)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (sceneId === 'cybergrid') {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, w, h);
    const horizon = h * 0.44;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#0b1024');
    sky.addColorStop(1, '#1e3a5f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon);

    ctx.strokeStyle = 'rgba(56,189,248,0.38)';
    ctx.lineWidth = Math.max(1.5, w * 0.0018);
    // Perspective vertical lines
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * (w * 0.045), horizon);
      ctx.lineTo(w / 2 + i * (w * 0.18), h);
      ctx.stroke();
    }
    // Scrolling horizontal grid lines
    const speed = (t * 0.55) % 1;
    for (let i = 0; i < 10; i++) {
      const p = (i + speed) / 10;
      const y = horizon + p * p * (h - horizon);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    return;
  }

  // countdown
  ctx.fillStyle = '#12131a';
  ctx.fillRect(0, 0, w, h);
  const remain = Math.max(1, Math.ceil(5 - (t % 5)));
  const frac = 1 - (t % 1);
  const r = Math.min(w, h) * 0.28;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = Math.max(6, w * 0.01);
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#7c5cff';
  ctx.lineWidth = Math.max(6, w * 0.01);
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 ${Math.round(r * 1.05)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(remain), w / 2, h / 2 + 4);
}

function drawSticker(
  ctx: CanvasRenderingContext2D,
  kind: StickerKind,
  w: number,
  h: number,
  localT: number,
  dur: number
): void {
  const unit = Math.min(w, h) / 100;
  ctx.save();
  if (kind === 'frame-cinema') {
    const bar = h * 0.11;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
  } else if (kind === 'progress-bar') {
    const pct = Math.min(1, Math.max(0, localT / Math.max(0.01, dur)));
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, h - unit * 1.8, w, unit * 1.8);
    ctx.fillStyle = '#7c5cff';
    ctx.fillRect(0, h - unit * 1.8, w * pct, unit * 1.8);
  } else if (kind === 'badge-live') {
    const bx = unit * 6;
    const by = unit * 6;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(bx, by, unit * 20, unit * 7, unit * 1.4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(unit * 3.8)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AO VIVO', bx + unit * 10, by + unit * 3.6);
  } else if (kind === 'cta-subscribe') {
    const bw = unit * 34;
    const bh = unit * 9.5;
    const bx = w - bw - unit * 6;
    const by = h - bh - unit * 8;
    ctx.fillStyle = '#7c5cff';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, unit * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(unit * 3.8)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('INSCREVA-SE', bx + bw / 2, by + bh / 2 + 1);
  } else if (kind === 'arrow-right') {
    const cx = w * 0.5 + Math.sin(localT * 5) * unit * 2.5;
    const cy = h * 0.5;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(cx - unit * 8, cy - unit * 2.8);
    ctx.lineTo(cx + unit * 2, cy - unit * 2.8);
    ctx.lineTo(cx + unit * 2, cy - unit * 6);
    ctx.lineTo(cx + unit * 10, cy);
    ctx.lineTo(cx + unit * 2, cy + unit * 6);
    ctx.lineTo(cx + unit * 2, cy + unit * 2.8);
    ctx.lineTo(cx - unit * 8, cy + unit * 2.8);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'star-burst') {
    const cx = w * 0.84;
    const cy = h * 0.18;
    const outer = unit * 8;
    const inner = unit * 4.2;
    ctx.translate(cx, cy);
    ctx.rotate(localT * 0.6);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const rr = i % 2 === 0 ? outer : inner;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  clip: ClipItem,
  w: number,
  h: number,
  localT: number
): void {
  const fullText = clip.text || 'Seu título aqui';
  const fontSize = Math.round(((clip.fontSize ?? 52) * Math.min(w, h)) / 720);
  const anim = clip.textAnim ?? 'fade';
  let alpha = clip.opacity;
  let offsetY = 0;
  let scale = clip.scale;
  let visibleText = fullText;

  if (anim === 'fade') {
    alpha *= Math.min(1, localT / 0.35);
  } else if (anim === 'slideUp') {
    const p = Math.min(1, localT / 0.42);
    const ease = 1 - Math.pow(1 - p, 3);
    offsetY = (1 - ease) * (h * 0.08);
    alpha *= p;
  } else if (anim === 'pop') {
    const p = Math.min(1, localT / 0.32);
    scale *= p < 0.7 ? (p / 0.7) * 1.1 : 1.1 - ((p - 0.7) / 0.3) * 0.1;
  } else if (anim === 'typewriter') {
    const chars = Math.max(1, Math.floor(fullText.length * Math.min(1, localT / Math.max(0.4, clip.duration * 0.55))));
    visibleText = fullText.slice(0, chars);
  }

  // Fade out tail
  if (clip.fadeOut > 0 && localT > clip.duration - clip.fadeOut) {
    alpha *= Math.max(0, (clip.duration - localT) / clip.fadeOut);
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const cx = w * (0.5 + clip.posX / 100);
  const cy = h * (0.5 + clip.posY / 100) + offsetY;
  ctx.translate(cx, cy);
  ctx.rotate((clip.rotation * Math.PI) / 180);
  ctx.scale(scale, scale);

  ctx.font = `${clip.textStyle === 'boldTitle' ? 800 : 700} ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = clip.textAlign ?? 'center';
  ctx.textBaseline = 'middle';

  const lines = visibleText.split('\n');
  const lineH = fontSize * 1.2;
  const startY = -((lines.length - 1) * lineH) / 2;

  if (clip.textStyle === 'box') {
    const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const padX = fontSize * 0.45;
    const padY = fontSize * 0.28;
    const boxW = maxW + padX * 2;
    const boxH = lines.length * lineH + padY * 2;
    const bx = clip.textAlign === 'left' ? -padX : clip.textAlign === 'right' ? -boxW + padX : -boxW / 2;
    ctx.fillStyle = clip.bgColor || 'rgba(15,17,26,0.82)';
    ctx.beginPath();
    ctx.roundRect(bx, -boxH / 2, boxW, boxH, fontSize * 0.22);
    ctx.fill();
  } else if (clip.textStyle === 'lowerThird') {
    const maxW = Math.max(
      ...lines.map((l) => ctx.measureText(l).width),
      clip.subText ? ctx.measureText(clip.subText).width * 0.55 : 0
    );
    const boxW = maxW + fontSize * 0.9;
    const boxH = fontSize * (clip.subText ? 2.1 : 1.5);
    ctx.fillStyle = clip.bgColor || 'rgba(18,20,30,0.88)';
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, fontSize * 0.16);
    ctx.fill();
    ctx.fillStyle = '#7c5cff';
    ctx.fillRect(-boxW / 2, -boxH / 2, fontSize * 0.14, boxH);
  }

  lines.forEach((line, idx) => {
    const ly = startY + idx * lineH - (clip.textStyle === 'lowerThird' && clip.subText ? fontSize * 0.25 : 0);
    if (clip.textStyle === 'outline') {
      ctx.lineWidth = Math.max(3, fontSize * 0.12);
      ctx.strokeStyle = '#09090b';
      ctx.strokeText(line, 0, ly);
    } else if (clip.textStyle !== 'box' && clip.textStyle !== 'lowerThird') {
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = Math.max(4, fontSize * 0.2);
      ctx.shadowOffsetY = Math.max(2, fontSize * 0.05);
    }
    ctx.fillStyle = clip.textColor || '#f8fafc';
    ctx.fillText(line, 0, ly);
  });

  if (clip.textStyle === 'lowerThird' && clip.subText) {
    ctx.font = `500 ${Math.round(fontSize * 0.48)}px system-ui, sans-serif`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(clip.subText, 0, fontSize * 0.52);
  }

  ctx.restore();
}

function buildFilterString(clip: ClipItem): string {
  const parts: string[] = [];
  const preset = FILTER_PRESETS[clip.filter]?.css;
  if (preset) parts.push(preset);
  const a = clip.adjustments;
  if (a.brightness !== 100) parts.push(`brightness(${a.brightness}%)`);
  if (a.contrast !== 100) parts.push(`contrast(${a.contrast}%)`);
  if (a.saturation !== 100) parts.push(`saturate(${a.saturation}%)`);
  if (a.hueRotate !== 0) parts.push(`hue-rotate(${a.hueRotate}deg)`);
  if (a.blur > 0) parts.push(`blur(${a.blur}px)`);
  return parts.join(' ') || 'none';
}

export interface RenderContextAssets {
  assets: Map<string, MediaAsset>;
  images: Map<string, HTMLImageElement>;
  videos: Map<string, HTMLVideoElement>;
}

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  clips: ClipItem[],
  bgColor: string,
  time: number,
  media: RenderContextAssets
): void {
  ctx.save();
  ctx.fillStyle = bgColor || '#09090d';
  ctx.fillRect(0, 0, width, height);

  const trackOrder: Array<ClipItem['track']> = ['video', 'overlay', 'text'];
  for (const track of trackOrder) {
    const activeClips = clips.filter(
      (c) => c.track === track && time >= c.start && time < c.start + c.duration
    );

    for (const clip of activeClips) {
      const localT = time - clip.start;
      const sourceT = clip.trimStart + localT * clip.speed;

      // Fade in / out envelope
      let alpha = clip.opacity;
      if (clip.fadeIn > 0 && localT < clip.fadeIn) {
        alpha *= Math.max(0, localT / clip.fadeIn);
      }
      if (clip.fadeOut > 0 && localT > clip.duration - clip.fadeOut) {
        alpha *= Math.max(0, (clip.duration - localT) / clip.fadeOut);
      }

      // Transition in transform
      let transX = 0;
      let transScale = 1;
      let flashAlpha = 0;
      const tDur = Math.min(0.65, clip.duration * 0.4);
      if (clip.transitionIn !== 'none' && localT < tDur) {
        const p = localT / Math.max(0.01, tDur);
        const ease = 1 - Math.pow(1 - p, 3);
        if (clip.transitionIn === 'fade' || clip.transitionIn === 'dissolve') {
          alpha *= ease;
        } else if (clip.transitionIn === 'slideLeft') {
          transX = (1 - ease) * width;
        } else if (clip.transitionIn === 'slideRight') {
          transX = -(1 - ease) * width;
        } else if (clip.transitionIn === 'zoomIn') {
          transScale = 1.25 - 0.25 * ease;
          alpha *= ease;
        } else if (clip.transitionIn === 'flash') {
          flashAlpha = Math.max(0, 1 - p * 1.4);
        }
      }

      if (clip.kind === 'text') {
        drawTextOverlay(ctx, clip, width, height, localT);
        continue;
      }

      if (clip.kind === 'sticker' && clip.stickerKind) {
        drawSticker(ctx, clip.stickerKind, width, height, localT, clip.duration);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.filter = buildFilterString(clip);
      ctx.translate(width * (0.5 + clip.posX / 100) + transX, height * (0.5 + clip.posY / 100));
      ctx.rotate((clip.rotation * Math.PI) / 180);
      ctx.scale(clip.scale * transScale * (clip.flipH ? -1 : 1), clip.scale * transScale);

      if (clip.kind === 'scene' && clip.sceneId) {
        ctx.translate(-width / 2, -height / 2);
        drawProceduralScene(ctx, clip.sceneId, width, height, sourceT);
      } else if (clip.kind === 'image' && clip.assetId) {
        const img = media.images.get(clip.assetId);
        if (img && img.complete && img.naturalWidth > 0) {
          const ir = img.naturalWidth / img.naturalHeight;
          const cr = width / height;
          const dw = ir > cr ? height * ir : width;
          const dh = ir > cr ? height : width / ir;
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        }
      } else if (clip.kind === 'video' && clip.assetId) {
        const vid = media.videos.get(clip.assetId);
        if (vid && vid.readyState >= 2) {
          const vr = (vid.videoWidth || width) / Math.max(1, vid.videoHeight || height);
          const cr = width / height;
          const dw = vr > cr ? height * vr : width;
          const dh = vr > cr ? height : width / vr;
          ctx.drawImage(vid, -dw / 2, -dh / 2, dw, dh);
        } else {
          ctx.fillStyle = clip.color || '#1f2937';
          ctx.fillRect(-width / 2, -height / 2, width, height);
        }
      }

      ctx.restore();

      if (clip.adjustments.vignette > 0) {
        ctx.save();
        const strength = (clip.adjustments.vignette / 100) * 0.85;
        const vg = ctx.createRadialGradient(
          width / 2,
          height / 2,
          Math.min(width, height) * 0.28,
          width / 2,
          height / 2,
          Math.max(width, height) * 0.72
        );
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, `rgba(0,0,0,${strength.toFixed(3)})`);
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      if (flashAlpha > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(255,255,255,${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }
  }

  ctx.restore();
}
