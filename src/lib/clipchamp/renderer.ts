import {
  applyFadeCurve,
  FILTER_PRESETS,
  interpolateClipTransform,
  type BlendModeId,
  type ClipItem,
  type MediaAsset,
  type ProceduralSceneId,
  type StickerKind,
  type TrackId,
  type TrackSettings,
} from './types';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 210, 106];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

// Reusable scratch canvas for pixel-level Sony Vegas Chroma Key / Pixelate / RGB Split
let fxCanvasA: HTMLCanvasElement | null = null;
let fxCanvasB: HTMLCanvasElement | null = null;

function getScratchCanvas(slot: 'A' | 'B', w: number, h: number): HTMLCanvasElement {
  let c = slot === 'A' ? fxCanvasA : fxCanvasB;
  if (!c) {
    c = document.createElement('canvas');
    if (slot === 'A') fxCanvasA = c;
    else fxCanvasB = c;
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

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

    ctx.save();
    ctx.globalAlpha = 0.22;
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
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(124,92,255,0.65)'
          : i % 3 === 1
            ? 'rgba(56,189,248,0.6)'
            : 'rgba(244,114,182,0.5)';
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
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * (w * 0.045), horizon);
      ctx.lineTo(w / 2 + i * (w * 0.18), h);
      ctx.stroke();
    }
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

  if (sceneId === 'aurora') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#040714');
    sky.addColorStop(0.55, '#0b1830');
    sky.addColorStop(1, '#08101c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Stars
    ctx.fillStyle = 'rgba(248,250,252,0.75)';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173.1) % w;
      const sy = (i * 71.7) % (h * 0.65);
      const r = (i % 3) * 0.8 + 0.8;
      ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * 1.4 + i));
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Sweeping aurora ribbons
    const bands = [
      { yBase: 0.34, color: 'rgba(16,185,129,0.34)', freq: 0.005, speed: 0.9, amp: 0.07 },
      { yBase: 0.4, color: 'rgba(56,189,248,0.28)', freq: 0.004, speed: -0.7, amp: 0.09 },
      { yBase: 0.28, color: 'rgba(139,92,246,0.26)', freq: 0.006, speed: 0.55, amp: 0.06 },
    ];
    for (const b of bands) {
      const grad = ctx.createLinearGradient(0, h * 0.12, 0, h * 0.66);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, b.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.7);
      for (let x = 0; x <= w; x += Math.max(16, w / 40)) {
        const y =
          h * b.yBase +
          Math.sin(x * b.freq + t * b.speed) * h * b.amp +
          Math.cos(x * b.freq * 1.8 - t * b.speed * 0.6) * h * 0.03;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h * 0.7);
      ctx.closePath();
      ctx.fill();
    }

    // Subtle mountain ridge
    ctx.fillStyle = '#05080f';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 12) {
      ctx.lineTo(x, h * 0.8 + Math.sin(x * 0.011 + 0.8) * h * 0.055 + Math.cos(x * 0.023) * h * 0.025);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (sceneId === 'neonTunnel') {
    ctx.fillStyle = '#070412';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.hypot(cx, cy) * 1.15;
    for (let i = 0; i < 14; i++) {
      const p = ((i / 14 + t * 0.42) % 1);
      const scale = p * p;
      const rw = maxR * scale * 1.35;
      const rh = maxR * scale * 0.82;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.18 + (1 - p) * 0.45);
      ctx.strokeStyle = i % 2 === 0 ? `rgba(236,72,153,${p})` : `rgba(34,211,238,${p})`;
      ctx.lineWidth = Math.max(1.5, scale * (w * 0.01));
      ctx.strokeRect(-rw / 2, -rh / 2, rw, rh);
      ctx.restore();
    }
    const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.min(w, h) * 0.22);
    core.addColorStop(0, 'rgba(244,114,182,0.55)');
    core.addColorStop(1, 'rgba(7,4,18,0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (sceneId === 'filmGrain') {
    const bg = ctx.createRadialGradient(w / 2, h / 2, w * 0.08, w / 2, h / 2, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#3a2d21');
    bg.addColorStop(0.55, '#1e1915');
    bg.addColorStop(1, '#090807');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle film flicker & vertical scratches
    ctx.fillStyle = 'rgba(255,235,205,0.06)';
    for (let i = 0; i < 4; i++) {
      const x = ((Math.sin(t * 7.3 + i * 31) * 0.5 + 0.5) * w);
      ctx.fillRect(x, 0, Math.max(1, w * 0.0015), h);
    }
    for (let i = 0; i < 90; i++) {
      const gx = (Math.sin(i * 12.9898 + t * 23) * 43758.5453) % 1;
      const gy = (Math.sin(i * 78.233 + t * 19) * 19341.23) % 1;
      const px = Math.abs(gx) * w;
      const py = Math.abs(gy) * h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,230,0.09)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect(px, py, 2.5, 2.5);
    }
    return;
  }

  if (sceneId === 'waveform') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#090d1a');
    bg.addColorStop(0.5, '#1a1138');
    bg.addColorStop(1, '#0a192f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const bars = 40;
    const totalW = w * 0.78;
    const startX = (w - totalW) / 2;
    const gap = totalW / bars;
    const barW = Math.max(4, gap * 0.62);

    for (let i = 0; i < bars; i++) {
      const centerDist = 1 - Math.abs(i / (bars - 1) - 0.5) * 1.8;
      const energy =
        (0.28 +
          0.42 * Math.abs(Math.sin(t * 4.2 + i * 0.45)) +
          0.3 * Math.abs(Math.cos(t * 2.7 - i * 0.28))) *
        Math.max(0.25, centerDist + 0.35);
      const bh = Math.max(8, h * 0.46 * energy);
      const bx = startX + i * gap;
      const g = ctx.createLinearGradient(0, h / 2 - bh / 2, 0, h / 2 + bh / 2);
      g.addColorStop(0, '#38bdf8');
      g.addColorStop(0.5, '#8b5cf6');
      g.addColorStop(1, '#ec4899');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(bx, h / 2 - bh / 2, barW, bh, barW / 2);
      ctx.fill();
    }
    return;
  }

  if (sceneId === 'matrixRain') {
    ctx.fillStyle = '#030b08';
    ctx.fillRect(0, 0, w, h);
    const cols = 32;
    const cw = w / cols;
    const fontSize = Math.max(11, Math.round(cw * 0.56));
    ctx.font = `700 ${fontSize}px monospace`;
    ctx.textAlign = 'center';
    const chars = '01WAZIMASRC<>+=';
    for (let i = 0; i < cols; i++) {
      const speed = 0.28 + (i % 7) * 0.08;
      const headY = (((i * 0.37 + t * speed) % 1.35) - 0.15) * h;
      for (let j = 0; j < 12; j++) {
        const y = headY - j * fontSize * 1.15;
        if (y < -fontSize || y > h + fontSize) continue;
        const alpha = Math.max(0, 1 - j / 12);
        ctx.fillStyle = j === 0 ? `rgba(220,252,231,${alpha})` : `rgba(16,185,129,${alpha * 0.85})`;
        const ch = chars[(i * 7 + j * 3 + Math.floor(t * 6)) % chars.length];
        ctx.fillText(ch, i * cw + cw / 2, y);
      }
    }
    return;
  }

  if (sceneId === 'oceanWaves') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0c4a6e');
    sky.addColorStop(0.52, '#0284c7');
    sky.addColorStop(1, '#082f49');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const layers = [
      { y: 0.56, amp: 0.032, speed: 1.0, freq: 0.008, color: 'rgba(125,211,252,0.28)' },
      { y: 0.65, amp: 0.04, speed: -1.25, freq: 0.006, color: 'rgba(14,165,233,0.42)' },
      { y: 0.74, amp: 0.035, speed: 0.85, freq: 0.009, color: 'rgba(3,105,161,0.65)' },
      { y: 0.83, amp: 0.025, speed: -0.7, freq: 0.011, color: 'rgba(8,47,73,0.88)' },
    ];
    for (const l of layers) {
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += Math.max(16, w / 36)) {
        const y = h * l.y + Math.sin(x * l.freq + t * l.speed) * h * l.amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  if (sceneId === 'bokehGold') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#120d08');
    bg.addColorStop(0.5, '#2b180a');
    bg.addColorStop(1, '#140c06');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 28; i++) {
      const px = ((i * 157.3 + Math.sin(t * 0.6 + i) * 45) % w + w) % w;
      const py = h - (((i * 93.7 + t * (20 + (i % 6) * 8)) % (h + 120)) - 60);
      const r = Math.min(w, h) * (0.025 + (i % 5) * 0.018);
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(254,240,138,0.45)' : 'rgba(245,158,11,0.34)');
      g.addColorStop(1, 'rgba(245,158,11,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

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
  localT: number,
  kfTransform: { scale: number; posX: number; posY: number; rotation: number; opacity: number },
  blendMode: BlendModeId
): void {
  const fullText = clip.text || 'Seu título aqui';
  const fontSize = Math.round(((clip.fontSize ?? 52) * Math.min(w, h)) / 720);
  const anim = clip.textAnim ?? 'fade';
  let alpha = kfTransform.opacity;
  let offsetY = 0;
  let scale = kfTransform.scale;
  let visibleText = fullText;

  if (anim === 'fade') {
    alpha *= applyFadeCurve(Math.min(1, localT / 0.35), clip.fadeCurve);
  } else if (anim === 'slideUp') {
    const p = Math.min(1, localT / 0.42);
    const ease = 1 - Math.pow(1 - p, 3);
    offsetY = (1 - ease) * (h * 0.08);
    alpha *= p;
  } else if (anim === 'pop') {
    const p = Math.min(1, localT / 0.32);
    scale *= p < 0.7 ? (p / 0.7) * 1.1 : 1.1 - ((p - 0.7) / 0.3) * 0.1;
  } else if (anim === 'typewriter') {
    const chars = Math.max(
      1,
      Math.floor(fullText.length * Math.min(1, localT / Math.max(0.4, clip.duration * 0.55)))
    );
    visibleText = fullText.slice(0, chars);
  }

  if (clip.fadeIn > 0 && localT < clip.fadeIn) {
    alpha *= applyFadeCurve(localT / clip.fadeIn, clip.fadeCurve);
  }
  if (clip.fadeOut > 0 && localT > clip.duration - clip.fadeOut) {
    alpha *= applyFadeCurve((clip.duration - localT) / clip.fadeOut, clip.fadeCurve);
  }

  ctx.save();
  ctx.globalCompositeOperation = blendMode;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const cx = w * (0.5 + kfTransform.posX / 100);
  const cy = h * (0.5 + kfTransform.posY / 100) + offsetY;
  ctx.translate(cx, cy);
  ctx.rotate((kfTransform.rotation * Math.PI) / 180);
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
    const ly =
      startY +
      idx * lineH -
      (clip.textStyle === 'lowerThird' && clip.subText ? fontSize * 0.25 : 0);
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

function applyChromaKey(
  canvas: HTMLCanvasElement,
  colorHex: string,
  tolerance: number,
  softness: number
): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const [kr, kg, kb] = hexToRgb(colorHex);
  const tol = (tolerance / 100) * 260;
  const soft = Math.max(1, (softness / 100) * 140);
  for (let i = 0; i < d.length; i += 4) {
    const dr = d[i] - kr;
    const dg = d[i + 1] - kg;
    const db = d[i + 2] - kb;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (dist < tol) {
      d[i + 3] = 0;
    } else if (dist < tol + soft) {
      const f = (dist - tol) / soft;
      d[i + 3] = Math.round(d[i + 3] * f);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Calculate Sony Vegas auto-crossfade factor when two clips on the same track overlap. */
function computeOverlapFade(clip: ClipItem, siblings: ClipItem[], time: number): number {
  let factor = 1;
  const clipEnd = clip.start + clip.duration;
  for (const other of siblings) {
    if (other.id === clip.id) continue;
    const otherEnd = other.start + other.duration;
    // Other clip starts inside this clip -> this clip fades out during overlap
    if (other.start > clip.start && other.start < clipEnd && time >= other.start) {
      const overlapDur = Math.max(0.05, Math.min(clipEnd, otherEnd) - other.start);
      factor *= Math.max(0, Math.min(1, (clipEnd - time) / overlapDur));
    }
    // This clip starts inside other clip -> this clip fades in during overlap
    if (clip.start > other.start && clip.start < otherEnd && time <= otherEnd) {
      const overlapDur = Math.max(0.05, Math.min(clipEnd, otherEnd) - clip.start);
      factor *= Math.max(0, Math.min(1, (time - clip.start) / overlapDur));
    }
  }
  return factor;
}

export interface RenderContextAssets {
  assets: Map<string, MediaAsset>;
  images: Map<string, HTMLImageElement>;
  videos: Map<string, HTMLVideoElement>;
  trackSettings?: Record<TrackId, TrackSettings>;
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

  const trackOrder: TrackId[] = ['video', 'overlay', 'text'];
  for (const track of trackOrder) {
    const blendMode: BlendModeId = media.trackSettings?.[track]?.blendMode ?? 'source-over';
    const trackClipsAll = clips.filter((c) => c.track === track);
    const activeClips = trackClipsAll
      .filter((c) => time >= c.start && time < c.start + c.duration)
      .sort((a, b) => a.start - b.start);

    for (const clip of activeClips) {
      const localT = time - clip.start;
      const sourceT = clip.trimStart + localT * clip.speed;
      const kf = interpolateClipTransform(clip, localT);

      // Fade in / out envelope with Sony Vegas fade curves + auto crossfade on overlap
      let alpha = kf.opacity * computeOverlapFade(clip, trackClipsAll, time);
      if (clip.fadeIn > 0 && localT < clip.fadeIn) {
        alpha *= applyFadeCurve(localT / clip.fadeIn, clip.fadeCurve);
      }
      if (clip.fadeOut > 0 && localT > clip.duration - clip.fadeOut) {
        alpha *= applyFadeCurve((clip.duration - localT) / clip.fadeOut, clip.fadeCurve);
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
        drawTextOverlay(ctx, clip, width, height, localT, { ...kf, opacity: alpha }, blendMode);
        continue;
      }

      if (clip.kind === 'sticker' && clip.stickerKind) {
        ctx.save();
        ctx.globalCompositeOperation = blendMode;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        drawSticker(ctx, clip.stickerKind, width, height, localT, clip.duration);
        ctx.restore();
        continue;
      }

      const vfx = clip.vegasFx;
      const needsScratch = Boolean(
        vfx && (vfx.chromaKey?.enabled || vfx.pixelate > 0 || vfx.rgbSplit > 0)
      );

      const drawVisualContent = (targetCtx: CanvasRenderingContext2D, tw: number, th: number) => {
        if (clip.kind === 'scene' && clip.sceneId) {
          targetCtx.translate(-tw / 2, -th / 2);
          drawProceduralScene(targetCtx, clip.sceneId, tw, th, sourceT);
        } else if (clip.kind === 'image' && clip.assetId) {
          const img = media.images.get(clip.assetId);
          if (img && img.complete && img.naturalWidth > 0) {
            const ir = img.naturalWidth / img.naturalHeight;
            const cr = tw / th;
            const dw = ir > cr ? th * ir : tw;
            const dh = ir > cr ? th : tw / ir;
            targetCtx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
          }
        } else if (clip.kind === 'video' && clip.assetId) {
          const vid = media.videos.get(clip.assetId);
          if (vid && vid.readyState >= 2) {
            const vr = (vid.videoWidth || tw) / Math.max(1, vid.videoHeight || th);
            const cr = tw / th;
            const dw = vr > cr ? th * vr : tw;
            const dh = vr > cr ? th : tw / vr;
            targetCtx.drawImage(vid, -dw / 2, -dh / 2, dw, dh);
          } else {
            targetCtx.fillStyle = clip.color || '#1f2937';
            targetCtx.fillRect(-tw / 2, -th / 2, tw, th);
          }
        }
      };

      if (needsScratch && vfx) {
        // Render into scratch canvas first so Chroma Key / Pixelate / RGB Split act cleanly per-layer
        const scA = getScratchCanvas('A', width, height);
        const sctx = scA.getContext('2d');
        if (sctx) {
          sctx.save();
          sctx.clearRect(0, 0, width, height);
          sctx.filter = buildFilterString(clip);
          sctx.translate(width * (0.5 + kf.posX / 100) + transX, height * (0.5 + kf.posY / 100));
          sctx.rotate((kf.rotation * Math.PI) / 180);
          sctx.scale(kf.scale * transScale * (clip.flipH ? -1 : 1), kf.scale * transScale);
          drawVisualContent(sctx, width, height);
          sctx.restore();

          if (vfx.pixelate > 0) {
            const block = Math.max(2, Math.round(vfx.pixelate));
            const sw = Math.max(4, Math.floor(width / block));
            const sh = Math.max(4, Math.floor(height / block));
            const scB = getScratchCanvas('B', sw, sh);
            const bctx = scB.getContext('2d');
            if (bctx) {
              bctx.clearRect(0, 0, sw, sh);
              bctx.drawImage(scA, 0, 0, sw, sh);
              sctx.save();
              sctx.clearRect(0, 0, width, height);
              sctx.imageSmoothingEnabled = false;
              sctx.drawImage(scB, 0, 0, width, height);
              sctx.restore();
            }
          }

          if (vfx.chromaKey?.enabled) {
            applyChromaKey(scA, vfx.chromaKey.color, vfx.chromaKey.tolerance, vfx.chromaKey.softness);
          }

          ctx.save();
          ctx.globalCompositeOperation = blendMode;
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          if (vfx.rgbSplit > 0) {
            const shift = vfx.rgbSplit;
            ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.85));
            ctx.drawImage(scA, -shift, 0);
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.35));
            ctx.drawImage(scA, shift, 0);
            ctx.globalCompositeOperation = blendMode;
            ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.65));
            ctx.drawImage(scA, 0, 0);
          } else {
            ctx.drawImage(scA, 0, 0);
          }
          ctx.restore();
        }
      } else {
        ctx.save();
        ctx.globalCompositeOperation = blendMode;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.filter = buildFilterString(clip);
        ctx.translate(width * (0.5 + kf.posX / 100) + transX, height * (0.5 + kf.posY / 100));
        ctx.rotate((kf.rotation * Math.PI) / 180);
        ctx.scale(kf.scale * transScale * (clip.flipH ? -1 : 1), kf.scale * transScale);
        drawVisualContent(ctx, width, height);
        ctx.restore();
      }

      // Sony Vegas Glow / Bloom FX
      if (vfx && vfx.glow > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = (vfx.glow / 100) * 0.42;
        const glowG = ctx.createRadialGradient(
          width / 2,
          height / 2,
          Math.min(width, height) * 0.1,
          width / 2,
          height / 2,
          Math.max(width, height) * 0.65
        );
        glowG.addColorStop(0, 'rgba(255,250,235,0.85)');
        glowG.addColorStop(1, 'rgba(124,92,255,0)');
        ctx.fillStyle = glowG;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // Color Temperature tint (cool blue <-> warm amber)
      if (vfx && vfx.temperature !== 0) {
        ctx.save();
        const warm = vfx.temperature > 0;
        const str = (Math.abs(vfx.temperature) / 100) * 0.24;
        ctx.globalCompositeOperation = warm ? 'soft-light' : 'color';
        ctx.fillStyle = warm ? `rgba(255,160,60,${str.toFixed(3)})` : `rgba(56,160,255,${str.toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // CRT / VHS Scanlines FX
      if (vfx && vfx.scanlines > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(0,0,0,${((vfx.scanlines / 100) * 0.45).toFixed(3)})`;
        const step = Math.max(3, Math.round(height / 140));
        for (let y = 0; y < height; y += step * 2) {
          ctx.fillRect(0, y, width, step);
        }
        ctx.restore();
      }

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
