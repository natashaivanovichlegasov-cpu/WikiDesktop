import {
  buildMaskPath,
  evaluateSpeedCurveSourceTime,
  hasActiveColorGrade,
  hasActiveCrop,
  hasActiveMask,
} from './proEngine';
import {
  applyFadeCurve,
  FILTER_PRESETS,
  getAllVisualTrackOrder,
  interpolateClipTransform,
  isGeometricShapeKind,
  type BlendModeId,
  type ClipItem,
  type CustomTrackDef,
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

// Reusable scratch canvas for pixel-level effects, masks & chroma key
let fxCanvasA: HTMLCanvasElement | null = null;
let fxCanvasB: HTMLCanvasElement | null = null;
let fxCanvasC: HTMLCanvasElement | null = null;
let grainCanvas: HTMLCanvasElement | null = null;

function getScratchCanvas(slot: 'A' | 'B' | 'C', w: number, h: number): HTMLCanvasElement {
  let c = slot === 'A' ? fxCanvasA : slot === 'B' ? fxCanvasB : fxCanvasC;
  if (!c) {
    c = document.createElement('canvas');
    if (slot === 'A') fxCanvasA = c;
    else if (slot === 'B') fxCanvasB = c;
    else fxCanvasC = c;
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

function getGrainPatternCanvas(): HTMLCanvasElement {
  if (grainCanvas) return grainCanvas;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const gctx = c.getContext('2d');
  if (gctx) {
    const img = gctx.createImageData(c.width, c.height);
    const d = img.data;
    let seed = 74741;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = (seed >>> 24) & 255;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    gctx.putImageData(img, 0, 0);
  }
  grainCanvas = c;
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

  if (sceneId === 'starfield') {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.55, '#070b1a');
    bg.addColorStop(1, '#02040a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle nebula glow
    const neb = ctx.createRadialGradient(
      w * (0.5 + 0.14 * Math.sin(t * 0.3)),
      h * (0.45 + 0.1 * Math.cos(t * 0.25)),
      20,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.55
    );
    neb.addColorStop(0, 'rgba(56,189,248,0.22)');
    neb.addColorStop(0.5, 'rgba(139,92,246,0.12)');
    neb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, w, h);

    // Warp stars radiating outward
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxDist = Math.hypot(cx, cy);
    for (let i = 0; i < 110; i++) {
      const angle = ((i * 137.508) * Math.PI) / 180;
      const speed = 0.22 + (i % 7) * 0.06;
      const depth = ((t * speed + i * 0.097) % 1);
      const dist = Math.pow(depth, 1.9) * maxDist;
      const prevDist = Math.pow(Math.max(0, depth - 0.045), 1.9) * maxDist;
      const x = cx + Math.cos(angle) * dist;
      const y = cy + Math.sin(angle) * dist;
      const px = cx + Math.cos(angle) * prevDist;
      const py = cy + Math.sin(angle) * prevDist;
      const alpha = Math.min(1, depth * 1.4);
      ctx.strokeStyle =
        i % 5 === 0
          ? `rgba(125,211,252,${alpha.toFixed(2)})`
          : `rgba(248,250,252,${(alpha * 0.9).toFixed(2)})`;
      ctx.lineWidth = Math.max(1, depth * 2.8);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    return;
  }

  if (sceneId === 'fireEmbers') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#090404');
    bg.addColorStop(0.55, '#2a0b05');
    bg.addColorStop(0.85, '#7c1d07');
    bg.addColorStop(1, '#c2410c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Pulsing ember glow at bottom
    const glow = ctx.createRadialGradient(
      w * 0.5,
      h * 1.05,
      w * 0.05,
      w * 0.5,
      h * 0.92,
      w * 0.72
    );
    const pulse = 0.34 + 0.1 * Math.sin(t * 3.1);
    glow.addColorStop(0, `rgba(251,146,60,${pulse.toFixed(2)})`);
    glow.addColorStop(0.5, 'rgba(220,38,38,0.16)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 65; i++) {
      const life = ((t * (0.28 + (i % 6) * 0.08) + i * 0.173) % 1);
      const baseX = ((i * 97.3) % w + w) % w;
      const x = baseX + Math.sin(t * 2.1 + i * 1.3) * (18 + (i % 4) * 10);
      const y = h + 20 - life * (h + 60);
      const r = Math.max(1.2, (1 - life * 0.65) * (2.2 + (i % 4) * 1.1));
      const a = Math.sin(life * Math.PI);
      ctx.fillStyle =
        i % 3 === 0
          ? `rgba(254,240,138,${(a * 0.95).toFixed(2)})`
          : `rgba(249,115,22,${(a * 0.85).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (sceneId === 'equalizerBars') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#09091a');
    bg.addColorStop(0.5, '#1b1138');
    bg.addColorStop(1, '#081b2c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const bars = 36;
    const marginX = w * 0.08;
    const usableW = w - marginX * 2;
    const step = usableW / bars;
    const barW = Math.max(3, step * 0.62);
    const cy = h * 0.5;

    for (let i = 0; i < bars; i++) {
      const norm = Math.abs(i - (bars - 1) / 2) / ((bars - 1) / 2);
      const envelope = 1 - norm * 0.58;
      const amp =
        (0.18 +
          0.38 * Math.abs(Math.sin(t * 4.4 + i * 0.48)) +
          0.28 * Math.abs(Math.cos(t * 2.7 - i * 0.31))) *
        envelope;
      const bh = Math.max(8, h * 0.68 * amp);
      const x = marginX + i * step + (step - barW) * 0.5;

      const grad = ctx.createLinearGradient(0, cy - bh * 0.5, 0, cy + bh * 0.5);
      grad.addColorStop(0, '#22d3ee');
      grad.addColorStop(0.5, '#a855f7');
      grad.addColorStop(1, '#ec4899');
      ctx.fillStyle = grad;
      const rad = Math.min(barW / 2, 6);
      ctx.beginPath();
      ctx.roundRect(x, cy - bh * 0.5, barW, bh, rad);
      ctx.fill();
    }

    // Center baseline
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(marginX, cy - 1, usableW, 2);
    return;
  }

  if (sceneId === 'rainGlass') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#071324');
    bg.addColorStop(0.55, '#0f2338');
    bg.addColorStop(1, '#101827');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Out-of-focus city bokeh lights behind glass
    const lights = ['#f59e0b', '#38bdf8', '#f43f5e', '#fde68a', '#818cf8'];
    for (let i = 0; i < 16; i++) {
      const lx = ((i * 193.7) % w + w) % w;
      const ly = h * (0.32 + ((i * 71) % 52) / 100);
      const lr = Math.min(w, h) * (0.045 + (i % 4) * 0.025);
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
      const col = lights[i % lights.length];
      g.addColorStop(0, `${col}55`);
      g.addColorStop(1, `${col}00`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Falling rain streaks
    ctx.strokeStyle = 'rgba(203,213,225,0.34)';
    for (let i = 0; i < 90; i++) {
      const rx = ((i * 73.1 + t * 28) % (w + 60)) - 30;
      const ry = ((i * 119.3 + t * (280 + (i % 5) * 75)) % (h + 90)) - 45;
      const len = 18 + (i % 5) * 10;
      ctx.lineWidth = i % 4 === 0 ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - len * 0.14, ry + len);
      ctx.stroke();
    }
    return;
  }

  if (sceneId === 'lavaLamp') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#140521');
    bg.addColorStop(0.5, '#2d0b44');
    bg.addColorStop(1, '#100c24');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const blobs = [
      { cx: 0.3, cy: 0.4, rx: 0.32, ry: 0.3, sx: 0.45, sy: 0.38, c: '#ec4899' },
      { cx: 0.72, cy: 0.58, rx: 0.3, ry: 0.34, sx: 0.34, sy: 0.48, c: '#f59e0b' },
      { cx: 0.5, cy: 0.65, rx: 0.36, ry: 0.28, sx: 0.52, sy: 0.29, c: '#6366f1' },
      { cx: 0.22, cy: 0.75, rx: 0.26, ry: 0.26, sx: 0.41, sy: 0.55, c: '#06b6d4' },
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      const bx = w * (b.cx + Math.sin(t * b.sx + i * 1.4) * 0.2);
      const by = h * (b.cy + Math.cos(t * b.sy + i * 1.9) * 0.22);
      const br = Math.min(w, h) * (b.rx + 0.05 * Math.sin(t * 0.9 + i));
      const g = ctx.createRadialGradient(bx, by, 10, bx, by, br);
      g.addColorStop(0, `${b.c}cc`);
      g.addColorStop(0.55, `${b.c}55`);
      g.addColorStop(1, `${b.c}00`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (sceneId === 'snowFall') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#08172b');
    bg.addColorStop(0.55, '#133154');
    bg.addColorStop(1, '#2d537a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Soft moonlit horizon glow
    const moon = ctx.createRadialGradient(w * 0.72, h * 0.24, 6, w * 0.72, h * 0.24, Math.min(w, h) * 0.34);
    moon.addColorStop(0, 'rgba(224,242,254,0.6)');
    moon.addColorStop(0.4, 'rgba(125,211,252,0.18)');
    moon.addColorStop(1, 'rgba(125,211,252,0)');
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 85; i++) {
      const speed = 36 + (i % 5) * 18;
      const sway = Math.sin(t * (0.9 + (i % 3) * 0.4) + i * 0.8) * (14 + (i % 4) * 6);
      const sx = ((i * 89.3 + t * 14 + sway) % (w + 40) + (w + 40)) % (w + 40) - 20;
      const sy = ((i * 67.1 + t * speed) % (h + 40)) - 20;
      const sr = 1.4 + (i % 4) * 1.1;
      const alpha = 0.38 + (i % 3) * 0.2;
      ctx.fillStyle = `rgba(241,245,249,${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (sceneId === 'spotlightStage') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#09070d');
    bg.addColorStop(0.7, '#191021');
    bg.addColorStop(1, '#2a160c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const beams = [
      { ox: 0.18, angle: -0.35 + Math.sin(t * 0.7) * 0.28, c: 'rgba(251,191,36,0.22)' },
      { ox: 0.5, angle: Math.sin(t * 0.55 + 1.2) * 0.32, c: 'rgba(244,114,182,0.18)' },
      { ox: 0.82, angle: 0.35 - Math.cos(t * 0.65) * 0.28, c: 'rgba(56,189,248,0.2)' },
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of beams) {
      const x0 = w * b.ox;
      const len = Math.hypot(w, h) * 1.1;
      const spread = 0.14;
      const x1 = x0 + Math.sin(b.angle - spread) * len;
      const y1 = Math.cos(b.angle - spread) * len;
      const x2 = x0 + Math.sin(b.angle + spread) * len;
      const y2 = Math.cos(b.angle + spread) * len;
      const g = ctx.createLinearGradient(x0, 0, (x1 + x2) / 2, h);
      g.addColorStop(0, b.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0 - 10, 0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x0 + 10, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Subtle haze along the floor
    const floor = ctx.createLinearGradient(0, h * 0.72, 0, h);
    floor.addColorStop(0, 'rgba(255,255,255,0)');
    floor.addColorStop(1, 'rgba(251,146,60,0.24)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    return;
  }

  if (sceneId === 'paperCollage') {
    ctx.fillStyle = '#f3ece1';
    ctx.fillRect(0, 0, w, h);

    // Subtle editorial paper grain dots
    ctx.fillStyle = 'rgba(120,104,86,0.06)';
    for (let i = 0; i < 120; i++) {
      const gx = ((i * 113.7) % w + w) % w;
      const gy = ((i * 79.3) % h + h) % h;
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Gentle floating geometric editorial accents
    const drift1 = Math.sin(t * 0.55) * 14;
    const drift2 = Math.cos(t * 0.48) * 12;

    ctx.fillStyle = 'rgba(180,83,9,0.16)';
    ctx.beginPath();
    ctx.arc(w * 0.16 + drift1, h * 0.26, Math.min(w, h) * 0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(w * 0.84 - drift2, h * 0.74);
    ctx.rotate(0.18 + Math.sin(t * 0.35) * 0.04);
    ctx.fillStyle = 'rgba(30,58,138,0.12)';
    const rw = w * 0.28;
    const rh = h * 0.34;
    ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
    ctx.restore();

    // Subtle grid rules
    ctx.strokeStyle = 'rgba(92,77,60,0.08)';
    ctx.lineWidth = 1;
    const step = Math.max(40, Math.round(Math.min(w, h) * 0.09));
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    return;
  }

  if (sceneId === 'cityNight') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#040814');
    sky.addColorStop(0.55, '#121b38');
    sky.addColorStop(1, '#2f1c3b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Moon halo
    const moon = ctx.createRadialGradient(w * 0.78, h * 0.22, 4, w * 0.78, h * 0.22, Math.min(w, h) * 0.22);
    moon.addColorStop(0, 'rgba(254,243,199,0.75)');
    moon.addColorStop(0.35, 'rgba(251,191,36,0.18)');
    moon.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, w, h);

    // Subtle stars
    ctx.fillStyle = 'rgba(248,250,252,0.7)';
    for (let i = 0; i < 40; i++) {
      const sx = ((i * 173.3) % w + w) % w;
      const sy = ((i * 89.7) % (h * 0.48));
      const r = 1 + (i % 2) * 0.8;
      ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(t * 1.4 + i));
      ctx.fillRect(sx, sy, r, r);
    }
    ctx.globalAlpha = 1;

    // Skyline silhouettes & twinkling windows
    const count = 18;
    const bw = w / count;
    for (let i = 0; i < count; i++) {
      const bh = h * (0.24 + ((i * 37) % 34) / 100);
      const bx = i * bw;
      const by = h - bh;
      ctx.fillStyle = i % 2 === 0 ? '#070b14' : '#0b101d';
      ctx.fillRect(bx, by, bw + 1, bh);

      const cols = Math.max(2, Math.floor(bw / 18));
      const rows = Math.max(3, Math.floor(bh / 22));
      for (let r = 1; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const seed = (i * 53 + r * 17 + c * 7) % 11;
          if (seed < 4) {
            const flicker = Math.sin(t * 0.9 + seed + i) > -0.7;
            if (!flicker) continue;
            ctx.fillStyle = seed === 0 ? 'rgba(56,189,248,0.65)' : 'rgba(251,191,36,0.75)';
            ctx.fillRect(bx + 6 + c * (bw / cols), by + r * 20, Math.max(4, bw / cols - 10), 8);
          }
        }
      }
    }
    return;
  }

  if (sceneId === 'confettiParty') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#1e1038');
    bg.addColorStop(0.5, '#3b0764');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const palette = ['#facc15', '#ec4899', '#38bdf8', '#22c55e', '#f97316', '#c084fc'];
    for (let i = 0; i < 80; i++) {
      const speed = 75 + (i % 6) * 26;
      const sway = Math.sin(t * 1.9 + i * 0.9) * 28;
      const cx = ((i * 67.3 + sway) % w + w) % w;
      const cy = ((i * 91.7 + t * speed) % (h + 40)) - 20;
      const rot = t * (2 + (i % 4)) + i;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.scale(1, Math.cos(t * 3 + i) * 0.6 + 0.4);
      ctx.fillStyle = palette[i % palette.length];
      ctx.fillRect(-5, -3, 10 + (i % 3) * 3, 5 + (i % 2) * 3);
      ctx.restore();
    }
    return;
  }

  if (sceneId === 'binaryPulse') {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 8, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#13244a');
    bg.addColorStop(0.55, '#071126');
    bg.addColorStop(1, '#020611');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy) * 0.95;
    for (let i = 0; i < 9; i++) {
      const phase = ((t * 0.34 + i / 9) % 1);
      const r = phase * maxR;
      const alpha = (1 - phase) * 0.68;
      ctx.strokeStyle = i % 2 === 0 ? `rgba(56,189,248,${alpha.toFixed(2)})` : `rgba(129,140,248,${alpha.toFixed(2)})`;
      ctx.lineWidth = Math.max(1.5, (1 - phase) * 5);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Center diamond core
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.5);
    const s = Math.min(w, h) * (0.08 + 0.015 * Math.sin(t * 4));
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(-s, -s, s * 2, s * 2);
    ctx.restore();
    return;
  }

  if (sceneId === 'forestMist') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#041210');
    sky.addColorStop(0.5, '#0b2b26');
    sky.addColorStop(1, '#1c463d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Drifting mist layers
    const mist1 = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.85);
    mist1.addColorStop(0, 'rgba(167,243,208,0)');
    mist1.addColorStop(0.5, 'rgba(167,243,208,0.16)');
    mist1.addColorStop(1, 'rgba(167,243,208,0)');
    ctx.fillStyle = mist1;
    ctx.fillRect(0, h * 0.42 + Math.sin(t * 0.5) * 14, w, h * 0.42);

    // Layered pine silhouettes
    const drawRidge = (baseY: number, color: string, step: number, height: number, offset: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = -step; x <= w + step; x += step) {
        const px = x + ((t * offset) % step);
        const peak = baseY - height * (0.55 + 0.45 * Math.abs(Math.sin(x * 0.03 + offset)));
        ctx.lineTo(px - step * 0.5, baseY);
        ctx.lineTo(px, peak);
        ctx.lineTo(px + step * 0.5, baseY);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    };
    drawRidge(h * 0.72, '#07201c', 72, h * 0.22, 4);
    drawRidge(h * 0.85, '#041411', 56, h * 0.25, 9);

    // Floating soft fireflies
    for (let i = 0; i < 24; i++) {
      const fx = ((i * 131.7 + Math.sin(t * 0.8 + i) * 35) % w + w) % w;
      const fy = h * (0.35 + ((i * 53) % 52) / 100) + Math.cos(t * 1.1 + i) * 18;
      const alpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 1.8 + i * 1.7));
      ctx.fillStyle = `rgba(253,224,71,${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (sceneId === 'northernSea') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#020917');
    sky.addColorStop(0.45, '#0b2545');
    sky.addColorStop(0.56, '#134e6f');
    sky.addColorStop(1, '#041221');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const horizonY = h * 0.56;
    const moonX = w * 0.52;
    const moonY = h * 0.25;
    const moonR = Math.min(w, h) * 0.08;
    const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.3, moonX, moonY, moonR * 3.2);
    halo.addColorStop(0, 'rgba(224,242,254,0.85)');
    halo.addColorStop(0.35, 'rgba(125,211,252,0.22)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, horizonY);

    // Distant iceberg silhouettes
    ctx.fillStyle = '#0f2f4a';
    const peaks = [
      { x: 0.14, w: 0.22, h: 0.14 },
      { x: 0.78, w: 0.26, h: 0.18 },
      { x: 0.38, w: 0.14, h: 0.08 },
    ];
    for (const p of peaks) {
      const px = w * p.x + Math.sin(t * 0.15 + p.x * 10) * 8;
      ctx.beginPath();
      ctx.moveTo(px - w * p.w * 0.5, horizonY);
      ctx.lineTo(px - w * p.w * 0.12, horizonY - h * p.h);
      ctx.lineTo(px + w * p.w * 0.15, horizonY - h * p.h * 0.78);
      ctx.lineTo(px + w * p.w * 0.5, horizonY);
      ctx.closePath();
      ctx.fill();
    }

    // Moon shimmer reflection on arctic water
    for (let i = 0; i < 20; i++) {
      const p = i / 20;
      const ry = horizonY + 8 + p * (h - horizonY - 12);
      const rw = (moonR * 1.1 + p * w * 0.16) * (0.7 + 0.3 * Math.sin(t * 2.2 + i * 0.8));
      const rx = moonX - rw / 2 + Math.sin(t * 1.7 + i * 1.3) * 14;
      ctx.fillStyle = `rgba(186,230,253,${(0.32 * (1 - p * 0.65)).toFixed(2)})`;
      ctx.fillRect(rx, ry, rw, Math.max(2, 4 * p + 1.5));
    }
    return;
  }

  if (sceneId === 'laserGrid') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#04020a');
    bg.addColorStop(0.7, '#110620');
    bg.addColorStop(1, '#1e0a36');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const originX = w * 0.5;
    const originY = h * 0.08;
    const colors = ['#ec4899', '#22d3ee', '#a855f7', '#f43f5e', '#38bdf8'];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const spread = (i - 4.5) * 0.22;
      const angle = spread + Math.sin(t * (1.2 + (i % 3) * 0.4) + i * 0.7) * 0.26;
      const endX = originX + Math.sin(angle) * Math.hypot(w, h) * 1.1;
      const endY = originY + Math.cos(angle) * Math.hypot(w, h) * 1.1;
      const col = colors[i % colors.length];
      ctx.strokeStyle = `${col}99`;
      ctx.lineWidth = Math.max(2.5, w * 0.004);
      ctx.beginPath();
      ctx.moveTo(originX + (i - 4.5) * (w * 0.08), originY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      ctx.strokeStyle = `${col}2e`;
      ctx.lineWidth = Math.max(12, w * 0.018);
      ctx.beginPath();
      ctx.moveTo(originX + (i - 4.5) * (w * 0.08), originY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }
    ctx.restore();

    const haze = ctx.createLinearGradient(0, h * 0.72, 0, h);
    haze.addColorStop(0, 'rgba(0,0,0,0)');
    haze.addColorStop(1, 'rgba(168,85,247,0.3)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    return;
  }

  if (sceneId === 'autumnLeaves') {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#2a1206');
    bg.addColorStop(0.45, '#6b270b');
    bg.addColorStop(0.85, '#b45309');
    bg.addColorStop(1, '#431407');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Warm autumn sunlight glow
    const sun = ctx.createRadialGradient(w * 0.24, h * 0.22, 10, w * 0.24, h * 0.22, Math.max(w, h) * 0.65);
    sun.addColorStop(0, 'rgba(254,240,138,0.42)');
    sun.addColorStop(0.45, 'rgba(249,115,22,0.18)');
    sun.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    const leafColors = ['#f97316', '#ea580c', '#eab308', '#dc2626', '#fbbf24'];
    for (let i = 0; i < 42; i++) {
      const speed = 38 + (i % 5) * 14;
      const sway = Math.sin(t * (1.1 + (i % 3) * 0.35) + i * 1.1) * 44;
      const lx = ((i * 107.3 + t * 22 + sway) % (w + 60) + (w + 60)) % (w + 60) - 30;
      const ly = ((i * 83.7 + t * speed) % (h + 60)) - 30;
      const s = Math.max(8, (i % 4) * 5 + 9);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(t * (0.9 + (i % 3) * 0.4) + i);
      ctx.fillStyle = leafColors[i % leafColors.length];
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.ellipse(0, 0, s, s * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  if (sceneId === 'radarHud') {
    ctx.fillStyle = '#030d12';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.min(w, h) * 0.42;

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(34,211,238,0.08)';
    ctx.lineWidth = 1;
    const step = Math.max(32, Math.round(Math.min(w, h) * 0.08));
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Concentric radar rings
    ctx.strokeStyle = 'rgba(34,211,238,0.28)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (maxR * i) / 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshairs
    ctx.beginPath();
    ctx.moveTo(cx - maxR * 1.12, cy);
    ctx.lineTo(cx + maxR * 1.12, cy);
    ctx.moveTo(cx, cy - maxR * 1.12);
    ctx.lineTo(cx, cy + maxR * 1.12);
    ctx.stroke();

    // Sweeping beam wedge
    const sweep = (t * 1.15) % (Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sweep);
    const beamGrad = ctx.createLinearGradient(0, 0, maxR, -maxR * 0.35);
    beamGrad.addColorStop(0, 'rgba(34,211,238,0.42)');
    beamGrad.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, maxR, -0.45, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(103,232,249,0.92)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(maxR, 0);
    ctx.stroke();
    ctx.restore();

    // Blinking radar targets
    const blips = [
      { a: 0.7, r: 0.48 },
      { a: 2.3, r: 0.72 },
      { a: 4.1, r: 0.36 },
      { a: 5.4, r: 0.81 },
    ];
    for (const b of blips) {
      const diff = ((sweep - b.a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const glow = Math.max(0, 1 - diff / 2.6);
      const bx = cx + Math.cos(b.a) * maxR * b.r;
      const by = cy + Math.sin(b.a) * maxR * b.r;
      ctx.fillStyle = `rgba(103,232,249,${(0.2 + glow * 0.8).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(bx, by, 4 + glow * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (sceneId === 'desertDunes') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#7c2d12');
    sky.addColorStop(0.42, '#ea580c');
    sky.addColorStop(0.68, '#fbbf24');
    sky.addColorStop(1, '#451a03');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Blazing desert sun
    const sx = w * 0.68;
    const sy = h * 0.34;
    const sr = Math.min(w, h) * 0.14;
    const sg = ctx.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr * 2.2);
    sg.addColorStop(0, '#fef9c3');
    sg.addColorStop(0.35, 'rgba(251,191,36,0.7)');
    sg.addColorStop(1, 'rgba(234,88,12,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h * 0.72);

    const dunes = [
      { y: 0.62, amp: 0.055, freq: 0.0042, speed: 0.18, color: '#d97706' },
      { y: 0.72, amp: 0.065, freq: 0.0056, speed: 0.28, color: '#b45309' },
      { y: 0.84, amp: 0.048, freq: 0.0072, speed: 0.42, color: '#78350f' },
    ];
    for (const d of dunes) {
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += Math.max(16, w / 36)) {
        const y = h * d.y + Math.sin(x * d.freq + t * d.speed) * h * d.amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }

    // Drifting golden sand dust
    for (let i = 0; i < 36; i++) {
      const px = ((i * 119.3 + t * (48 + (i % 5) * 14)) % (w + 40)) - 20;
      const py = h * (0.55 + ((i * 37) % 42) / 100) + Math.sin(t * 1.4 + i) * 10;
      ctx.fillStyle = 'rgba(254,243,199,0.28)';
      ctx.beginPath();
      ctx.arc(px, py, 1.5 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (sceneId === 'lightningStorm') {
    const flashPhase = (t * 0.85) % 3.2;
    const isFlash = flashPhase < 0.14 || (flashPhase > 0.22 && flashPhase < 0.3);
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, isFlash ? '#334155' : '#020617');
    sky.addColorStop(0.55, isFlash ? '#1e3a5f' : '#0f172a');
    sky.addColorStop(1, '#090d16');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Dark storm cloud bank
    for (let i = 0; i < 8; i++) {
      const cx = ((i * w) / 7 + Math.sin(t * 0.3 + i) * 24) % (w + 80) - 40;
      const cy = h * (0.14 + (i % 2) * 0.08);
      const r = Math.min(w, h) * (0.18 + (i % 3) * 0.05);
      const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      cg.addColorStop(0, isFlash ? 'rgba(148,163,184,0.34)' : 'rgba(30,41,59,0.55)');
      cg.addColorStop(1, 'rgba(2,6,23,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Slanted rain
    ctx.strokeStyle = 'rgba(186,230,253,0.28)';
    for (let i = 0; i < 80; i++) {
      const rx = ((i * 79.3 + t * 110) % (w + 80)) - 40;
      const ry = ((i * 113.7 + t * (340 + (i % 5) * 65)) % (h + 80)) - 40;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 26);
      ctx.stroke();
    }

    // Jagged lightning bolt during flash
    if (isFlash) {
      const bx0 = w * (0.28 + ((Math.floor(t * 0.85) * 19) % 44) / 100);
      ctx.save();
      ctx.strokeStyle = '#e0f2fe';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx0, 0);
      let bx = bx0;
      for (let s = 1; s <= 7; s++) {
        bx += Math.sin(s * 7.1 + t * 20) * (w * 0.045);
        ctx.lineTo(bx, (h * 0.82 * s) / 7);
      }
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  if (sceneId === 'sakuraDrift') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#2b132b');
    sky.addColorStop(0.5, '#6b2149');
    sky.addColorStop(1, '#f9a8d4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Soft glowing moon
    const mx = w * 0.78;
    const my = h * 0.24;
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, Math.min(w, h) * 0.24);
    mg.addColorStop(0, 'rgba(255,241,242,0.9)');
    mg.addColorStop(0.4, 'rgba(244,114,182,0.22)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(0, 0, w, h);

    // Drifting sakura petals
    const petals = ['#fce7f3', '#fbcfe8', '#f9a8d4', '#f472b6'];
    for (let i = 0; i < 48; i++) {
      const speed = 34 + (i % 5) * 12;
      const sway = Math.sin(t * (1.2 + (i % 3) * 0.3) + i * 0.9) * 40;
      const px = ((i * 97.3 + t * 28 + sway) % (w + 50) + (w + 50)) % (w + 50) - 25;
      const py = ((i * 73.7 + t * speed) % (h + 50)) - 25;
      const rx = 5 + (i % 4) * 2.5;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * (1.1 + (i % 3) * 0.4) + i);
      ctx.fillStyle = petals[i % petals.length];
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, rx * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  if (sceneId === 'prismWaves') {
    ctx.fillStyle = '#070612';
    ctx.fillRect(0, 0, w, h);

    const ribbons = [
      { y: 0.36, freq: 0.0055, speed: 1.1, amp: 0.09, col: '#ec4899' },
      { y: 0.44, freq: 0.0048, speed: -0.9, amp: 0.11, col: '#a855f7' },
      { y: 0.52, freq: 0.0062, speed: 0.85, amp: 0.08, col: '#38bdf8' },
      { y: 0.6, freq: 0.005, speed: -1.15, amp: 0.1, col: '#22d3ee' },
      { y: 0.68, freq: 0.0042, speed: 0.72, amp: 0.075, col: '#facc15' },
    ];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of ribbons) {
      ctx.strokeStyle = `${r.col}aa`;
      ctx.lineWidth = Math.max(4, h * 0.018);
      ctx.beginPath();
      for (let x = 0; x <= w; x += Math.max(12, w / 48)) {
        const y =
          h * r.y +
          Math.sin(x * r.freq + t * r.speed) * h * r.amp +
          Math.cos(x * r.freq * 1.6 - t * r.speed * 0.7) * h * 0.03;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = `${r.col}33`;
      ctx.lineWidth = Math.max(18, h * 0.06);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (sceneId === 'deepOcean') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#042f3f');
    bg.addColorStop(0.5, '#031b2b');
    bg.addColorStop(1, '#010912');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Light shafts from surface
    for (let i = 0; i < 4; i++) {
      const rx = w * (0.18 + i * 0.22) + Math.sin(t * 0.45 + i * 1.4) * 32;
      const shaft = ctx.createLinearGradient(rx, 0, rx + 40, h * 0.85);
      shaft.addColorStop(0, 'rgba(34,211,238,0.18)');
      shaft.addColorStop(1, 'rgba(34,211,238,0)');
      ctx.fillStyle = shaft;
      ctx.beginPath();
      ctx.moveTo(rx - 36, 0);
      ctx.lineTo(rx + 36, 0);
      ctx.lineTo(rx + 120, h * 0.9);
      ctx.lineTo(rx - 70, h * 0.9);
      ctx.closePath();
      ctx.fill();
    }

    // Bioluminescent drifting particles & bubbles
    for (let i = 0; i < 46; i++) {
      const px = ((i * 113.7 + Math.sin(t * 0.9 + i) * 28) % w + w) % w;
      const py = h - (((i * 89.3 + t * (28 + (i % 6) * 10)) % (h + 40)) - 20);
      const r = 1.6 + (i % 5) * 1.4;
      const alpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 1.6 + i * 0.8));
      ctx.fillStyle = i % 3 === 0 ? `rgba(103,232,249,${alpha.toFixed(2)})` : `rgba(165,243,252,${(alpha * 0.7).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (sceneId === 'galaxySpiral') {
    ctx.fillStyle = '#03040c';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy) * 0.85;

    // Warm galactic core glow
    const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.min(w, h) * 0.36);
    core.addColorStop(0, 'rgba(254,240,138,0.62)');
    core.addColorStop(0.32, 'rgba(168,85,247,0.34)');
    core.addColorStop(0.65, 'rgba(14,165,233,0.12)');
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, w, h);

    // Rotating spiral arm stars
    const arms = 3;
    for (let i = 0; i < 160; i++) {
      const frac = (i % 53) / 53;
      const arm = i % arms;
      const angle =
        frac * Math.PI * 4.2 + (arm * Math.PI * 2) / arms - t * 0.22 + (i % 7) * 0.09;
      const dist = frac * maxR * 0.82;
      const x = cx + Math.cos(angle) * dist;
      const y = cy + Math.sin(angle) * dist * 0.62;
      const r = 1.0 + (1 - frac) * 2.2;
      const col =
        i % 3 === 0 ? 'rgba(224,242,254,0.88)' : i % 3 === 1 ? 'rgba(192,132,252,0.75)' : 'rgba(56,189,248,0.78)';
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (sceneId === 'neonRain') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#070314');
    bg.addColorStop(0.65, '#19082b');
    bg.addColorStop(1, '#081e30');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 84; i++) {
      const rx = ((i * 61.3 + t * 44) % (w + 60)) - 30;
      const ry = ((i * 107.9 + t * (280 + (i % 5) * 62)) % (h + 80)) - 40;
      const len = 24 + (i % 4) * 14;
      const col = i % 2 === 0 ? 'rgba(236,72,153,0.58)' : 'rgba(34,211,238,0.58)';
      ctx.strokeStyle = col;
      ctx.lineWidth = i % 3 === 0 ? 2.2 : 1.3;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - len * 0.16, ry + len);
      ctx.stroke();
    }
    ctx.restore();

    // Wet neon floor glow
    const floor = ctx.createLinearGradient(0, h * 0.76, 0, h);
    floor.addColorStop(0, 'rgba(0,0,0,0)');
    floor.addColorStop(1, 'rgba(236,72,153,0.22)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, h * 0.76, w, h * 0.24);
    return;
  }

  if (sceneId === 'goldenSparkles') {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bg.addColorStop(0, '#2c1e0c');
    bg.addColorStop(0.6, '#140e07');
    bg.addColorStop(1, '#080604');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 42; i++) {
      const sx = ((i * 149.3) % w + w) % w;
      const sy = ((i * 91.7 + Math.sin(t * 0.7 + i) * 20) % h + h) % h;
      const pulse = Math.pow(Math.max(0, Math.sin(t * (1.8 + (i % 5) * 0.4) + i * 1.3)), 2);
      const sz = (6 + (i % 4) * 5) * (0.35 + pulse * 0.9);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.globalAlpha = 0.2 + pulse * 0.8;
      ctx.fillStyle = i % 3 === 0 ? '#fef9c3' : '#fbbf24';
      // Four-point diamond sparkle
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * 0.22, -sz * 0.22);
      ctx.lineTo(sz, 0);
      ctx.lineTo(sz * 0.22, sz * 0.22);
      ctx.lineTo(0, sz);
      ctx.lineTo(-sz * 0.22, sz * 0.22);
      ctx.lineTo(-sz, 0);
      ctx.lineTo(-sz * 0.22, -sz * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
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

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  sides: number,
  radius: number,
  startAngle = -Math.PI / 2
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = startAngle + (i * Math.PI * 2) / sides;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawGeometricShape(
  ctx: CanvasRenderingContext2D,
  clip: ClipItem,
  w: number,
  h: number,
  kf: { scale: number; posX: number; posY: number; rotation: number; opacity: number },
  transX: number,
  transScale: number,
  blendMode: BlendModeId
): void {
  const kind = clip.stickerKind!;
  const unit = Math.min(w, h) / 100;
  const r = unit * 16;
  const filled = clip.shapeFilled !== false;
  const fillCol = clip.shapeFill || clip.color || '#7c5cff';
  const strokeCol = clip.shapeStroke || '#ffffff';
  const strokeW = Math.max(0, Number(clip.shapeStrokeWidth ?? (filled ? 0 : 4))) * (unit / 7.2);

  ctx.save();
  ctx.globalCompositeOperation = blendMode;
  ctx.globalAlpha = Math.max(0, Math.min(1, kf.opacity));
  ctx.translate(w * (0.5 + kf.posX / 100) + transX, h * (0.5 + kf.posY / 100));
  ctx.rotate((kf.rotation * Math.PI) / 180);
  const sx = clip.scaleX ?? 1;
  const sy = clip.scaleY ?? 1;
  ctx.scale(
    kf.scale * sx * transScale * (clip.flipH ? -1 : 1),
    kf.scale * sy * transScale * (clip.flipV ? -1 : 1)
  );

  ctx.fillStyle = fillCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = Math.max(1, strokeW || unit * 0.6);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const applyPaint = (isStrokeOnly = false) => {
    if (!isStrokeOnly && filled) ctx.fill();
    if (isStrokeOnly || !filled || (clip.shapeStrokeWidth ?? 0) > 0) {
      if (isStrokeOnly && filled && (clip.shapeStrokeWidth ?? 0) === 0) {
        ctx.strokeStyle = fillCol;
        ctx.lineWidth = Math.max(2, unit * 1.4);
      }
      ctx.stroke();
    }
  };

  switch (kind) {
    case 'shape-rect':
      ctx.beginPath();
      ctx.rect(-r * 1.35, -r * 0.85, r * 2.7, r * 1.7);
      applyPaint();
      break;
    case 'shape-rounded':
      ctx.beginPath();
      ctx.roundRect(-r * 1.35, -r * 0.85, r * 2.7, r * 1.7, r * 0.32);
      applyPaint();
      break;
    case 'shape-circle':
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      applyPaint();
      break;
    case 'shape-ellipse':
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.4, r * 0.82, 0, 0, Math.PI * 2);
      applyPaint();
      break;
    case 'shape-triangle':
      drawPolygonPath(ctx, 3, r * 1.15);
      applyPaint();
      break;
    case 'shape-diamond':
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(r * 0.95, 0);
      ctx.lineTo(0, r * 1.15);
      ctx.lineTo(-r * 0.95, 0);
      ctx.closePath();
      applyPaint();
      break;
    case 'shape-pentagon':
      drawPolygonPath(ctx, 5, r * 1.05);
      applyPaint();
      break;
    case 'shape-hexagon':
      drawPolygonPath(ctx, 6, r * 1.05, 0);
      applyPaint();
      break;
    case 'shape-star': {
      const outer = r * 1.12;
      const inner = r * 0.48;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? outer : inner;
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      applyPaint();
      break;
    }
    case 'shape-heart': {
      ctx.beginPath();
      const s = r * 0.95;
      ctx.moveTo(0, s * 0.92);
      ctx.bezierCurveTo(-s * 1.4, s * 0.15, -s * 1.25, -s * 0.95, 0, -s * 0.3);
      ctx.bezierCurveTo(s * 1.25, -s * 0.95, s * 1.4, s * 0.15, 0, s * 0.92);
      ctx.closePath();
      applyPaint();
      break;
    }
    case 'shape-arrow':
      ctx.beginPath();
      ctx.moveTo(-r * 1.25, -r * 0.35);
      ctx.lineTo(r * 0.25, -r * 0.35);
      ctx.lineTo(r * 0.25, -r * 0.85);
      ctx.lineTo(r * 1.25, 0);
      ctx.lineTo(r * 0.25, r * 0.85);
      ctx.lineTo(r * 0.25, r * 0.35);
      ctx.lineTo(-r * 1.25, r * 0.35);
      ctx.closePath();
      applyPaint();
      break;
    case 'shape-line':
      ctx.beginPath();
      ctx.moveTo(-r * 1.4, 0);
      ctx.lineTo(r * 1.4, 0);
      applyPaint(true);
      break;
    default:
      break;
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
  let offsetX = 0;
  let offsetY = 0;
  let scale = kfTransform.scale;
  let visibleText = fullText;
  let blurPx = 0;

  if (anim === 'fade') {
    alpha *= applyFadeCurve(Math.min(1, localT / 0.35), clip.fadeCurve);
  } else if (anim === 'slideUp') {
    const p = Math.min(1, localT / 0.42);
    const ease = 1 - Math.pow(1 - p, 3);
    offsetY = (1 - ease) * (h * 0.08);
    alpha *= p;
  } else if (anim === 'slideDown') {
    const p = Math.min(1, localT / 0.42);
    const ease = 1 - Math.pow(1 - p, 3);
    offsetY = -(1 - ease) * (h * 0.08);
    alpha *= p;
  } else if (anim === 'pop') {
    const p = Math.min(1, localT / 0.32);
    scale *= p < 0.7 ? (p / 0.7) * 1.1 : 1.1 - ((p - 0.7) / 0.3) * 0.1;
  } else if (anim === 'zoomBlur') {
    const p = Math.min(1, localT / 0.45);
    const ease = 1 - Math.pow(1 - p, 3);
    scale *= 1.35 - 0.35 * ease;
    alpha *= ease;
    blurPx = (1 - ease) * 8;
  } else if (anim === 'glitch') {
    const intro = localT < 0.55 ? 1 - localT / 0.55 : 0;
    const pulse = Math.sin(localT * 38) > 0.88 ? 0.5 : 0;
    const amt = Math.max(intro, pulse * 0.4);
    offsetX = Math.sin(localT * 97) * amt * 10;
    offsetY = Math.cos(localT * 73) * amt * 3;
    alpha *= localT < 0.08 ? 0.7 : 1;
  } else if (anim === 'wave') {
    offsetY = Math.sin(localT * 3.4) * (h * 0.012);
    alpha *= Math.min(1, localT / 0.25);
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
  if (blurPx > 0.25) {
    ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  }
  if (clip.shadow?.enabled) {
    ctx.shadowColor = clip.shadow.color || '#000000';
    ctx.shadowBlur = clip.shadow.blur ?? 20;
    ctx.shadowOffsetX = clip.shadow.offsetX ?? 0;
    ctx.shadowOffsetY = clip.shadow.offsetY ?? 6;
  }
  const cx = w * (0.5 + kfTransform.posX / 100) + offsetX;
  const cy = h * (0.5 + kfTransform.posY / 100) + offsetY;
  ctx.translate(cx, cy);
  ctx.rotate((kfTransform.rotation * Math.PI) / 180);
  ctx.scale(scale * (clip.scaleX ?? 1), scale * (clip.scaleY ?? 1));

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
  const grade = clip.colorGrade;
  const expMult = grade?.exposure ? 1 + grade.exposure / 100 : 1;
  const sharpContrast = grade?.sharpen ? (grade.sharpen / 100) * 18 : 0;
  const finalBrightness = Math.max(10, Math.round(a.brightness * expMult));
  const finalContrast = Math.max(10, Math.round(a.contrast + sharpContrast));
  if (finalBrightness !== 100) parts.push(`brightness(${finalBrightness}%)`);
  if (finalContrast !== 100) parts.push(`contrast(${finalContrast}%)`);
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
  extraTracks?: CustomTrackDef[];
  letterbox?: boolean;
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

  const trackOrder: TrackId[] = getAllVisualTrackOrder(media.extraTracks);
  for (const track of trackOrder) {
    const blendMode: BlendModeId = media.trackSettings?.[track]?.blendMode ?? 'source-over';
    const trackClipsAll = clips.filter((c) => c.track === track);
    const activeClips = trackClipsAll
      .filter((c) => time >= c.start && time < c.start + c.duration)
      .sort((a, b) => a.start - b.start);

    for (const clip of activeClips) {
      const localT = time - clip.start;
      const sourceT = evaluateSpeedCurveSourceTime(clip, localT);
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

      // Transition out transform (symmetric exit transition)
      const transOut = clip.transitionOut ?? 'none';
      const remaining = clip.duration - localT;
      if (transOut !== 'none' && remaining < tDur && remaining >= 0) {
        const p = Math.max(0, Math.min(1, remaining / Math.max(0.01, tDur)));
        const ease = 1 - Math.pow(1 - p, 3);
        if (transOut === 'fade' || transOut === 'dissolve') {
          alpha *= ease;
        } else if (transOut === 'slideLeft') {
          transX -= (1 - ease) * width;
        } else if (transOut === 'slideRight') {
          transX += (1 - ease) * width;
        } else if (transOut === 'zoomIn') {
          transScale *= 1 + (1 - ease) * 0.25;
          alpha *= ease;
        } else if (transOut === 'flash') {
          flashAlpha = Math.max(flashAlpha, Math.max(0, 1 - p * 1.4));
        }
      }

      if (clip.kind === 'text') {
        drawTextOverlay(ctx, clip, width, height, localT, { ...kf, opacity: alpha }, blendMode);
        continue;
      }

      if (clip.kind === 'sticker' && clip.stickerKind) {
        if (isGeometricShapeKind(clip.stickerKind)) {
          drawGeometricShape(
            ctx,
            clip,
            width,
            height,
            { ...kf, opacity: alpha },
            transX,
            transScale,
            blendMode
          );
        } else {
          ctx.save();
          ctx.globalCompositeOperation = blendMode;
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          drawSticker(ctx, clip.stickerKind, width, height, localT, clip.duration);
          ctx.restore();
        }
        continue;
      }

      const vfx = clip.vegasFx;
      const hasCrop = hasActiveCrop(clip.crop);
      const hasMask = hasActiveMask(clip.mask);
      const hasGrade = hasActiveColorGrade(clip.colorGrade);
      const hasShadow = Boolean(clip.shadow?.enabled);
      const hasBorder = Boolean(clip.border?.enabled);
      const needsScratch = Boolean(
        (vfx && (vfx.chromaKey?.enabled || vfx.pixelate > 0 || vfx.rgbSplit > 0)) ||
          hasCrop ||
          hasMask ||
          hasBorder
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

      const applyCropAndBorderToScratch = (
        targetCtx: CanvasRenderingContext2D,
        tw: number,
        th: number
      ) => {
        const crop = clip.crop;
        const left = crop ? (Math.max(0, Math.min(45, crop.left)) / 100) * tw : 0;
        const right = crop ? (Math.max(0, Math.min(45, crop.right)) / 100) * tw : 0;
        const top = crop ? (Math.max(0, Math.min(45, crop.top)) / 100) * th : 0;
        const bottom = crop ? (Math.max(0, Math.min(45, crop.bottom)) / 100) * th : 0;
        const cw = Math.max(4, tw - left - right);
        const ch = Math.max(4, th - top - bottom);
        const radius = clip.border?.enabled ? Math.max(0, Math.min(Math.min(cw, ch) / 2, clip.border.radius ?? 0)) : 0;

        if (hasCrop || (hasBorder && radius > 0)) {
          const maskC = getScratchCanvas('C', tw, th);
          const mctx = maskC.getContext('2d');
          if (mctx) {
            mctx.clearRect(0, 0, tw, th);
            mctx.fillStyle = '#ffffff';
            mctx.beginPath();
            if (radius > 0) {
              mctx.roundRect(left, top, cw, ch, radius);
            } else {
              mctx.rect(left, top, cw, ch);
            }
            mctx.fill();
            targetCtx.save();
            targetCtx.globalCompositeOperation = 'destination-in';
            targetCtx.drawImage(maskC, 0, 0);
            targetCtx.restore();
          }
        }

        if (hasMask && clip.mask) {
          const maskC = getScratchCanvas('C', tw, th);
          const mctx = maskC.getContext('2d');
          if (mctx) {
            mctx.save();
            mctx.clearRect(0, 0, tw, th);
            if ((clip.mask.feather ?? 0) > 0) {
              mctx.filter = `blur(${Math.round(clip.mask.feather)}px)`;
            }
            mctx.fillStyle = '#ffffff';
            buildMaskPath(
              mctx,
              clip.mask.shape,
              tw,
              th,
              clip.mask.scale ?? 1,
              clip.mask.offsetX ?? 0,
              clip.mask.offsetY ?? 0
            );
            mctx.fill();
            mctx.restore();

            targetCtx.save();
            targetCtx.globalCompositeOperation = clip.mask.invert ? 'destination-out' : 'destination-in';
            targetCtx.drawImage(maskC, 0, 0);
            targetCtx.restore();
          }
        }

        if (hasBorder && clip.border) {
          const bw = Math.max(1, clip.border.width || 4);
          targetCtx.save();
          targetCtx.strokeStyle = clip.border.color || '#ffffff';
          targetCtx.lineWidth = bw;
          targetCtx.beginPath();
          if (hasMask && clip.mask && clip.mask.shape !== 'none' && !clip.mask.invert) {
            buildMaskPath(
              targetCtx,
              clip.mask.shape,
              tw,
              th,
              clip.mask.scale ?? 1,
              clip.mask.offsetX ?? 0,
              clip.mask.offsetY ?? 0
            );
          } else if (radius > 0) {
            targetCtx.roundRect(left + bw / 2, top + bw / 2, Math.max(2, cw - bw), Math.max(2, ch - bw), Math.max(0, radius - bw / 2));
          } else {
            targetCtx.rect(left + bw / 2, top + bw / 2, Math.max(2, cw - bw), Math.max(2, ch - bw));
          }
          targetCtx.stroke();
          targetCtx.restore();
        }
      };

      if (needsScratch) {
        // Render into scratch canvas so Chroma Key / Pixelate / RGB Split / Crop / Mask / Border act cleanly per-layer
        const scA = getScratchCanvas('A', width, height);
        const sctx = scA.getContext('2d');
        if (sctx) {
          sctx.save();
          sctx.clearRect(0, 0, width, height);
          sctx.filter = buildFilterString(clip);
          sctx.translate(width * (0.5 + kf.posX / 100) + transX, height * (0.5 + kf.posY / 100));
          sctx.rotate((kf.rotation * Math.PI) / 180);
          sctx.scale(
            kf.scale * (clip.scaleX ?? 1) * transScale * (clip.flipH ? -1 : 1),
            kf.scale * (clip.scaleY ?? 1) * transScale * (clip.flipV ? -1 : 1)
          );
          drawVisualContent(sctx, width, height);
          sctx.restore();

          if (vfx && vfx.pixelate > 0) {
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

          if (vfx && vfx.chromaKey?.enabled) {
            applyChromaKey(scA, vfx.chromaKey.color, vfx.chromaKey.tolerance, vfx.chromaKey.softness);
          }

          if (hasCrop || hasMask || hasBorder) {
            applyCropAndBorderToScratch(sctx, width, height);
          }

          ctx.save();
          ctx.globalCompositeOperation = blendMode;
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          if (hasShadow && clip.shadow) {
            ctx.shadowColor = clip.shadow.color || '#000000';
            ctx.shadowBlur = clip.shadow.blur ?? 24;
            ctx.shadowOffsetX = clip.shadow.offsetX ?? 0;
            ctx.shadowOffsetY = clip.shadow.offsetY ?? 10;
          }
          if (vfx && vfx.rgbSplit > 0) {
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
        if (hasShadow && clip.shadow) {
          ctx.shadowColor = clip.shadow.color || '#000000';
          ctx.shadowBlur = clip.shadow.blur ?? 24;
          ctx.shadowOffsetX = clip.shadow.offsetX ?? 0;
          ctx.shadowOffsetY = clip.shadow.offsetY ?? 10;
        }
        ctx.translate(width * (0.5 + kf.posX / 100) + transX, height * (0.5 + kf.posY / 100));
        ctx.rotate((kf.rotation * Math.PI) / 180);
        ctx.scale(
          kf.scale * (clip.scaleX ?? 1) * transScale * (clip.flipH ? -1 : 1),
          kf.scale * (clip.scaleY ?? 1) * transScale * (clip.flipV ? -1 : 1)
        );
        drawVisualContent(ctx, width, height);
        ctx.restore();
      }

      // Alpha Player V1.007474 Pro Color Grading (Split Toning, Fade Blacks, Film Grain)
      if (hasGrade && clip.colorGrade) {
        const g = clip.colorGrade;
        if (g.splitAmount > 0) {
          const str = (g.splitAmount / 100) * 0.28;
          ctx.save();
          ctx.globalCompositeOperation = 'soft-light';
          ctx.globalAlpha = str;
          const sg = ctx.createLinearGradient(0, height, 0, 0);
          sg.addColorStop(0, g.shadowsColor || '#1e3a5f');
          sg.addColorStop(0.5, 'rgba(128,128,128,0)');
          sg.addColorStop(1, g.highlightsColor || '#f59e0b');
          ctx.fillStyle = sg;
          ctx.fillRect(0, 0, width, height);
          ctx.restore();
        }
        if (g.fadeBlacks > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighten';
          ctx.fillStyle = `rgba(38,40,48,${((g.fadeBlacks / 100) * 0.42).toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
          ctx.restore();
        }
        if (g.filmGrain > 0) {
          const grain = getGrainPatternCanvas();
          ctx.save();
          ctx.globalCompositeOperation = 'overlay';
          ctx.globalAlpha = (g.filmGrain / 100) * 0.28;
          const pat = ctx.createPattern(grain, 'repeat');
          if (pat) {
            const ox = Math.floor((time * 24 * 37) % grain.width);
            const oy = Math.floor((time * 24 * 53) % grain.height);
            ctx.translate(-ox, -oy);
            ctx.fillStyle = pat;
            ctx.fillRect(ox, oy, width, height);
          }
          ctx.restore();
        }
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

  // Authentic 2.39:1 Anamorphic Cinema Letterbox bars
  if (media.letterbox) {
    const targetH = width / 2.39;
    if (height > targetH + 4) {
      const barH = Math.round((height - targetH) / 2);
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);
      ctx.restore();
    }
  }

  ctx.restore();
}
