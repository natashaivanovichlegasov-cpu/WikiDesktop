import type { AudioFxSettings, AudioSynthId } from './types';

export interface AudioSynthDef {
  id: AudioSynthId;
  name: string;
  category: 'music' | 'sfx';
  duration: number;
  bpm?: number;
  color: string;
  waveform: number[];
}

function makeWave(count: number, seed: number, shape: 'beat' | 'pad' | 'sfx'): number[] {
  const out: number[] = [];
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    if (shape === 'beat') {
      const pulse = i % 4 === 0 ? 0.95 : i % 2 === 0 ? 0.6 : 0.35;
      out.push(Math.min(1, Math.max(0.18, pulse * (0.65 + rand() * 0.4))));
    } else if (shape === 'pad') {
      out.push(Math.min(0.9, 0.32 + Math.sin(t * Math.PI) * 0.42 + rand() * 0.16));
    } else {
      const env = Math.sin(t * Math.PI);
      out.push(Math.min(1, 0.15 + env * 0.85 * (0.6 + rand() * 0.4)));
    }
  }
  return out;
}

export const AUDIO_SYNTH_LIBRARY: AudioSynthDef[] = [
  {
    id: 'electronic',
    name: 'Pulso Eletrônico',
    category: 'music',
    duration: 12,
    bpm: 120,
    color: '#6d4aff',
    waveform: makeWave(48, 101, 'beat'),
  },
  {
    id: 'lofi',
    name: 'Café Lo-Fi',
    category: 'music',
    duration: 12,
    bpm: 84,
    color: '#0ea5e9',
    waveform: makeWave(48, 202, 'pad'),
  },
  {
    id: 'ambient',
    name: 'Horizonte Ambiente',
    category: 'music',
    duration: 15,
    bpm: 70,
    color: '#14b8a6',
    waveform: makeWave(52, 303, 'pad'),
  },
  {
    id: 'epic',
    name: 'Tema Épico Synth',
    category: 'music',
    duration: 12,
    bpm: 110,
    color: '#ec4899',
    waveform: makeWave(48, 404, 'beat'),
  },
  {
    id: 'whoosh',
    name: 'Whoosh Transição',
    category: 'sfx',
    duration: 1.2,
    color: '#f59e0b',
    waveform: makeWave(20, 505, 'sfx'),
  },
  {
    id: 'pop',
    name: 'Pop UI',
    category: 'sfx',
    duration: 0.45,
    color: '#10b981',
    waveform: makeWave(14, 606, 'sfx'),
  },
  {
    id: 'ding',
    name: 'Sino Notificação',
    category: 'sfx',
    duration: 1.1,
    color: '#38bdf8',
    waveform: makeWave(18, 707, 'sfx'),
  },
  {
    id: 'boom',
    name: 'Impacto Grave',
    category: 'sfx',
    duration: 1.4,
    color: '#ef4444',
    waveform: makeWave(22, 808, 'sfx'),
  },
];

/** Schedule a single synth burst on any BaseAudioContext (live or OfflineAudioContext for MP4 export). */
export function scheduleSynthBurst(
  ctx: BaseAudioContext,
  destination: AudioNode,
  id: AudioSynthId,
  startTime: number,
  volume = 0.45,
  fx?: Partial<AudioFxSettings>,
  trackNodes?: AudioNode[]
): void {
  const safeVol = Math.max(0.001, Math.min(1.5, volume)) * 0.3;
  const master = ctx.createGain();
  master.gain.setValueAtTime(safeVol, startTime);

  // Sony Vegas 3-Band EQ + Stereo Panner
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

  let outNode: AudioNode = master;
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, fx?.pan ?? 0));
    master.connect(low).connect(mid).connect(high).connect(panner).connect(destination);
    outNode = master;
  } else {
    master.connect(low).connect(mid).connect(high).connect(destination);
  }
  trackNodes?.push(outNode);

  const pitchMult = Math.pow(2, (fx?.pitch ?? 0) / 12);

  if (id === 'whoosh') {
    const bufSize = Math.max(1, Math.floor(ctx.sampleRate * 0.85));
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220 * pitchMult, startTime);
    filter.frequency.exponentialRampToValueAtTime(2200 * pitchMult, startTime + 0.35);
    filter.frequency.exponentialRampToValueAtTime(280 * pitchMult, startTime + 0.82);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, startTime);
    g.gain.linearRampToValueAtTime(1, startTime + 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.82);
    src.connect(filter).connect(g).connect(master);
    src.start(startTime);
    src.stop(startTime + 0.85);
    trackNodes?.push(src);
    return;
  }

  if (id === 'pop') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320 * pitchMult, startTime);
    osc.frequency.exponentialRampToValueAtTime(860 * pitchMult, startTime + 0.08);
    g.gain.setValueAtTime(0.9, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);
    osc.connect(g).connect(master);
    osc.start(startTime);
    osc.stop(startTime + 0.16);
    trackNodes?.push(osc);
    return;
  }

  if (id === 'ding') {
    for (const [freq, decay] of [
      [880, 0.9],
      [1318.5, 0.7],
    ]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * pitchMult, startTime);
      g.gain.setValueAtTime(0.6, startTime);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + decay);
      osc.connect(g).connect(master);
      osc.start(startTime);
      osc.stop(startTime + decay + 0.05);
      trackNodes?.push(osc);
    }
    return;
  }

  if (id === 'boom') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 * pitchMult, startTime);
    osc.frequency.exponentialRampToValueAtTime(36 * pitchMult, startTime + 0.72);
    g.gain.setValueAtTime(1, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.85);
    osc.connect(g).connect(master);
    osc.start(startTime);
    osc.stop(startTime + 0.9);
    trackNodes?.push(osc);
    return;
  }

  const chords: Record<'electronic' | 'lofi' | 'ambient' | 'epic', number[]> = {
    electronic: [220, 261.63, 329.63, 440],
    lofi: [196, 246.94, 293.66, 369.99],
    ambient: [174.61, 220, 261.63, 329.63],
    epic: [146.83, 220, 293.66, 349.23],
  };
  const notes = chords[id];
  const wave: OscillatorType = id === 'electronic' ? 'sawtooth' : id === 'epic' ? 'square' : 'sine';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(id === 'ambient' ? 680 : 1200, startTime);
  filter.connect(master);

  notes.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(f * pitchMult, startTime);
    const t0 = startTime + (id === 'electronic' ? idx * 0.18 : 0);
    const dur = id === 'electronic' ? 0.45 : 1.8;
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.24, t0 + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(filter);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    trackNodes?.push(osc);
  });
}

export class AlphaPlayerAudioEngine {
  private ctx: AudioContext | null = null;
  private activeNodes: AudioNode[] = [];
  private activeLoopTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public stopAll(): void {
    if (this.activeLoopTimer !== null) {
      window.clearInterval(this.activeLoopTimer);
      this.activeLoopTimer = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // node may already have stopped
      }
    }
    this.activeNodes = [];
  }

  public triggerOnce(id: AudioSynthId, volume = 0.45, fx?: Partial<AudioFxSettings>): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    scheduleSynthBurst(ctx, ctx.destination, id, ctx.currentTime, volume, fx, this.activeNodes);
  }

  public startLoop(id: AudioSynthId, volume = 0.4, fx?: Partial<AudioFxSettings>): void {
    this.stopAll();
    this.triggerOnce(id, volume, fx);
    const ms = id === 'electronic' || id === 'epic' ? 950 : id === 'lofi' || id === 'ambient' ? 1900 : 1400;
    if (id === 'electronic' || id === 'lofi' || id === 'ambient' || id === 'epic') {
      this.activeLoopTimer = window.setInterval(() => {
        this.triggerOnce(id, volume, fx);
      }, ms);
    }
  }

  public dispose(): void {
    this.stopAll();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
