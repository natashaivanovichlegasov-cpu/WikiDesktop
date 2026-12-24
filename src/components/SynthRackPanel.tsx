import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Dices,
  Download,
  Drum,
  Grid,
  ListMusic,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Waves,
  X,
} from 'lucide-react';
import { midiSynth } from '../lib/midiSynth';
import {
  ARP_RATE_BEATS,
  cloneSynthPatch,
  DEFAULT_ARP_STATE,
  DELAY_SUBDIVISION_DEFS,
  DRUM_KIT_DEFS,
  DRUM_SEQ_ROWS,
  loadUserPresets,
  MASTER_FX_PRESETS,
  MELODIC_SEQ_ROWS,
  randomizeSynthPatch,
  REVERB_SPACE_DEFS,
  saveUserPresets,
  STEP_SEQ_PRESETS,
  SYNTH_PRESETS,
  type ArpMode,
  type ArpRate,
  type ArpState,
  type DelaySubdivision,
  type DrumKitId,
  type MasterFxState,
  type ReverbSpace,
  type SynthFilterType,
  type SynthLfoTarget,
  type SynthPatch,
  type SynthPresetEntry,
} from '../lib/synthPresets';
import type { MidiTrack } from '../lib/midiCodec';

export interface StepSequenceCommitPayload {
  kind: 'drum' | 'melodic';
  steps: Array<{ stepIndex: number; pitch: number; velocity: number }>;
  swing: number;
  barCount: 1 | 2;
}

interface SynthRackPanelProps {
  activeTrack: MidiTrack | undefined;
  bpm: number;
  masterFx: MasterFxState;
  arpState?: ArpState;
  onUpdateTrackPatch: (patch: SynthPatch | undefined) => void;
  onUpdateTrackDrumKit: (kit: DrumKitId) => void;
  onUpdateMasterFx: (next: MasterFxState) => void;
  onUpdateArp?: (next: ArpState) => void;
  onCommitStepSequence?: (payload: StepSequenceCommitPayload) => void;
  onAuditionNote: (pitch: number) => void;
  onFlash?: (kind: 'ok' | 'err', msg: string) => void;
  onClose: () => void;
}

const WAVE_OPTIONS: Array<{ value: OscillatorType; label: string }> = [
  { value: 'sine', label: 'Senoidal' },
  { value: 'triangle', label: 'Triangular' },
  { value: 'sawtooth', label: 'Dente de serra' },
  { value: 'square', label: 'Quadrada' },
];

const LFO_WAVES: Array<{ value: OscillatorType; label: string }> = [
  { value: 'sine', label: 'Sen' },
  { value: 'triangle', label: 'Tri' },
  { value: 'sawtooth', label: 'Ser' },
  { value: 'square', label: 'Quad' },
];

const NOISE_TYPES: Array<{ value: 'white' | 'pink' | 'vinyl'; label: string }> = [
  { value: 'white', label: 'Branco' },
  { value: 'pink', label: 'Rosa' },
  { value: 'vinyl', label: 'Vinil' },
];

const FILTER_TYPES: Array<{ value: SynthFilterType; label: string }> = [
  { value: 'lowpass', label: 'LP' },
  { value: 'highpass', label: 'HP' },
  { value: 'bandpass', label: 'BP' },
  { value: 'notch', label: 'Notch' },
];

const LFO_TARGETS: Array<{ value: SynthLfoTarget; label: string }> = [
  { value: 'off', label: 'Desl.' },
  { value: 'pitch', label: 'Tom' },
  { value: 'filter', label: 'Filtro' },
  { value: 'amp', label: 'Vol.' },
];

const ARP_MODES: Array<{ value: ArpMode; label: string; desc: string }> = [
  { value: 'up', label: '↑ Subir', desc: 'Da nota mais grave para a mais aguda' },
  { value: 'down', label: '↓ Descer', desc: 'Da nota mais aguda para a mais grave' },
  { value: 'updown', label: '↑↓ Vai e volta', desc: 'Alterna ascendente e descendente' },
  { value: 'random', label: 'Aleatório', desc: 'Ordem aleatória entre as notas pressionadas' },
];

const ARP_RATES = Object.entries(ARP_RATE_BEATS) as Array<
  [ArpRate, { label: string; beats: number }]
>;

const DRUM_PADS: Array<{ pitch: number; label: string }> = [
  { pitch: 36, label: 'Bumbo' },
  { pitch: 38, label: 'Caixa' },
  { pitch: 39, label: 'Palma' },
  { pitch: 42, label: 'Chimbal F.' },
  { pitch: 46, label: 'Chimbal A.' },
  { pitch: 45, label: 'Tom' },
  { pitch: 49, label: 'Prato' },
  { pitch: 56, label: 'Cowbell' },
];

const CATEGORIES = [
  'Todos',
  'Teclas',
  'Baixo',
  'Leads',
  'Pads',
  'Plucks',
  'Retro',
  'FM',
  'Meus',
] as const;

const OCTAVE_OPTIONS: Array<-2 | -1 | 0 | 1 | 2> = [-2, -1, 0, 1, 2];

const MIN_CUT = 120;
const MAX_CUT = 14000;
const LOG_MIN = Math.log10(MIN_CUT);
const LOG_MAX = Math.log10(MAX_CUT);

const freqToNormX = (hz: number) =>
  Math.max(0, Math.min(1, (Math.log10(Math.max(MIN_CUT, Math.min(MAX_CUT, hz))) - LOG_MIN) / (LOG_MAX - LOG_MIN)));
const normXToFreq = (x: number) =>
  Math.round(Math.pow(10, LOG_MIN + Math.max(0, Math.min(1, x)) * (LOG_MAX - LOG_MIN)));
const resToNormY = (q: number) => Math.max(0, Math.min(1, (q - 0.3) / (14 - 0.3)));
const normYToRes = (y: number) => Number((0.3 + Math.max(0, Math.min(1, y)) * (14 - 0.3)).toFixed(1));

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
  accent = 'accent-sky-500',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
  accent?: string;
}) {
  return (
    <label className="flex items-center gap-2 text-[10px]">
      <span className="w-16 shrink-0 truncate text-slate-500 dark:text-slate-400">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`h-1.5 min-w-0 flex-1 cursor-pointer ${accent}`}
      />
      <span className="w-12 shrink-0 text-right font-mono-wiki tabular-nums text-slate-700 dark:text-slate-300">
        {display}
      </span>
    </label>
  );
}

function AdsrPreview({ patch }: { patch: SynthPatch }) {
  const path = useMemo(() => {
    const w = 160;
    const h = 42;
    const pad = 4;
    const total = Math.max(0.4, patch.attack + patch.decay + 0.55 + patch.release);
    const xA = pad + (patch.attack / total) * (w - pad * 2);
    const xD = xA + (patch.decay / total) * (w - pad * 2);
    const xS = xD + (0.55 / total) * (w - pad * 2);
    const xR = Math.min(w - pad, xS + (patch.release / total) * (w - pad * 2));
    const yTop = pad;
    const yBot = h - pad;
    const ySus = yBot - patch.sustain * (yBot - yTop);
    return `M ${pad} ${yBot} L ${xA.toFixed(1)} ${yTop} L ${xD.toFixed(1)} ${ySus.toFixed(1)} L ${xS.toFixed(1)} ${ySus.toFixed(1)} L ${xR.toFixed(1)} ${yBot}`;
  }, [patch.attack, patch.decay, patch.release, patch.sustain]);

  return (
    <svg
      viewBox="0 0 160 42"
      className="h-10 w-full rounded border border-slate-200 bg-slate-950/90 dark:border-slate-700"
    >
      <path
        d={path}
        fill="none"
        stroke="#38bdf8"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Interactive frequency-response filter graph (Serum / Ableton style).
 * Drag X for Cutoff (log 120Hz–14kHz), Y for Resonance (Q 0.3–14).
 */
function FilterCurveEditor({
  type,
  cutoff,
  resonance,
  onChange,
}: {
  type: SynthFilterType;
  cutoff: number;
  resonance: number;
  onChange: (cutoff: number, resonance: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const { curvePath, fillPath, dotX, dotY } = useMemo(() => {
    const w = 180;
    const h = 48;
    const cx = freqToNormX(cutoff) * w;
    const qNorm = resToNormY(resonance);
    const samples = 64;
    const pts: Array<[number, number]> = [];

    for (let i = 0; i <= samples; i++) {
      const nx = i / samples;
      const f = normXToFreq(nx);
      const ratio = f / Math.max(80, cutoff);
      let magDb = 0;
      const peakBoost = qNorm * 14;

      if (type === 'lowpass') {
        const drop = ratio > 1 ? -18 * Math.log2(ratio) : 0;
        const bump = peakBoost * Math.exp(-Math.pow(Math.log2(ratio) * 3.8, 2));
        magDb = Math.max(-24, Math.min(16, drop + bump));
      } else if (type === 'highpass') {
        const drop = ratio < 1 ? 18 * Math.log2(ratio) : 0;
        const bump = peakBoost * Math.exp(-Math.pow(Math.log2(ratio) * 3.8, 2));
        magDb = Math.max(-24, Math.min(16, drop + bump));
      } else if (type === 'bandpass') {
        const spread = 2.6 + qNorm * 3.2;
        const bell = Math.exp(-Math.pow(Math.log2(ratio) * spread, 2));
        magDb = -20 + bell * (22 + peakBoost * 0.65);
      } else {
        const spread = 3.2 + qNorm * 3.6;
        const dip = Math.exp(-Math.pow(Math.log2(ratio) * spread, 2));
        magDb = -dip * (20 + qNorm * 4);
      }

      const x = nx * w;
      const y = h * 0.48 - (magDb / 24) * (h * 0.42);
      pts.push([x, Math.max(3, Math.min(h - 2, y))]);
    }

    const line = pts
      .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
      .join(' ');
    const fill = `${line} L ${w} ${h} L 0 ${h} Z`;
    const dy = Math.max(5, Math.min(h - 5, (1 - qNorm) * (h - 10) + 5));
    return { curvePath: line, fillPath: fill, dotX: cx, dotY: dy };
  }, [type, cutoff, resonance]);

  const applyPointer = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = 1 - (clientY - rect.top) / Math.max(1, rect.height);
    const nextCut = normXToFreq(nx);
    const nextQ = normYToRes(ny);
    midiSynth.setLiveFilterXY(nextCut, nextQ);
    onChange(nextCut, nextQ);
  };

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 180 48"
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        applyPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        applyPointer(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }}
      className="h-12 w-full cursor-crosshair touch-none rounded border border-slate-700 bg-slate-950"
      aria-label="Curva interativa do filtro — arraste para ajustar Corte e Ressonância"
    >
      <title>Arraste horizontalmente para Corte e verticalmente para Ressonância (Q)</title>
      <line x1="0" y1="23" x2="180" y2="23" stroke="rgba(148,163,184,0.16)" strokeWidth="1" />
      <line x1="60" y1="0" x2="60" y2="48" stroke="rgba(148,163,184,0.1)" strokeWidth="1" />
      <line x1="120" y1="0" x2="120" y2="48" stroke="rgba(148,163,184,0.1)" strokeWidth="1" />
      <path d={fillPath} fill="rgba(245,158,11,0.18)" />
      <path d={curvePath} fill="none" stroke="#f59e0b" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx={dotX} cy={dotY} r="4.5" fill="#fbbf24" stroke="#0f172a" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * Kaoss-style XY Expression Pad for live Cutoff ↔ Resonance sweeps.
 */
function FilterXyPad({
  cutoff,
  resonance,
  onChange,
}: {
  cutoff: number;
  resonance: number;
  onChange: (cutoff: number, resonance: number) => void;
}) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const nx = freqToNormX(cutoff);
  const ny = resToNormY(resonance);

  const apply = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / Math.max(1, rect.height)));
    const nextCut = normXToFreq(x);
    const nextQ = normYToRes(y);
    midiSynth.setLiveFilterXY(nextCut, nextQ);
    onChange(nextCut, nextQ);
  };

  return (
    <div
      ref={padRef}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        apply(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        apply(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }}
      title="XY Pad ao vivo: arraste X para Corte e Y para Ressonância"
      className="relative h-14 w-full cursor-crosshair touch-none overflow-hidden rounded border border-violet-500/40 bg-[radial-gradient(circle_at_50%_50%,rgba(124,58,237,0.22),#020617_75%)]"
    >
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-violet-400/15" />
      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-violet-400/15" />
      <span className="pointer-events-none absolute bottom-0.5 left-1 font-mono-wiki text-[8px] text-violet-300/70">
        XY · CORTE
      </span>
      <span className="pointer-events-none absolute top-0.5 right-1 font-mono-wiki text-[8px] text-violet-300/70">
        Q
      </span>
      <div
        className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-fuchsia-400 shadow-[0_0_10px_#e879f9]"
        style={{ left: `${nx * 100}%`, bottom: `${ny * 100}%` }}
      />
    </div>
  );
}

/**
 * Click-to-toggle live Waveform / FFT Spectrum analyzer paired with a peak/RMS LED meter.
 */
function LiveVisualizer() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const meterFillRef = useRef<HTMLDivElement | null>(null);
  const meterPeakRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<'wave' | 'fft'>('wave');
  const modeRef = useRef<'wave' | 'fft'>(mode);
  modeRef.current = mode;

  useEffect(() => {
    const waveBuf = new Float32Array(new ArrayBuffer(1024 * 4));
    const fftBuf = new Uint8Array(new ArrayBuffer(512));
    let rafId = 0;
    let peakHold = 0;

    const draw = () => {
      const { rms, peak } = midiSynth.readLevelMeter(waveBuf);
      peakHold = Math.max(peak, peakHold * 0.94);

      if (meterFillRef.current) {
        meterFillRef.current.style.width = `${Math.round(Math.min(1, rms) * 100)}%`;
      }
      if (meterPeakRef.current) {
        meterPeakRef.current.style.left = `${Math.round(Math.min(0.98, peakHold) * 100)}%`;
        meterPeakRef.current.style.opacity = peakHold > 0.02 ? '1' : '0';
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#020617';
          ctx.fillRect(0, 0, w, h);

          if (modeRef.current === 'wave') {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, h / 2);
            ctx.lineTo(w, h / 2);
            ctx.stroke();

            const active = midiSynth.readWaveformData(waveBuf);
            ctx.strokeStyle = active ? '#38bdf8' : '#334155';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            const len = waveBuf.length;
            const step = w / len;
            for (let i = 0; i < len; i++) {
              const v = active ? waveBuf[i] : 0;
              const y = h / 2 - Math.max(-1, Math.min(1, v * 1.9)) * (h * 0.42);
              if (i === 0) ctx.moveTo(0, y);
              else ctx.lineTo(i * step, y);
            }
            ctx.stroke();
          } else {
            const active = midiSynth.readSpectrumData(fftBuf);
            const bars = 28;
            const barW = w / bars;
            for (let i = 0; i < bars; i++) {
              const bin = Math.min(fftBuf.length - 1, Math.floor(Math.pow(i / bars, 1.65) * 200));
              const mag = active ? fftBuf[bin] / 255 : 0.04;
              const bh = Math.max(1.5, mag * (h - 2));
              const grad = ctx.createLinearGradient(0, h, 0, h - bh);
              grad.addColorStop(0, '#0ea5e9');
              grad.addColorStop(0.65, '#818cf8');
              grad.addColorStop(1, '#f43f5e');
              ctx.fillStyle = active ? grad : '#1e293b';
              ctx.fillRect(i * barW + 0.5, h - bh, Math.max(1.5, barW - 1.2), bh);
            }
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="hidden items-center gap-1.5 sm:flex">
      {/* Live Peak / RMS LED Meter */}
      <div
        title="Medidor de nível de saída (RMS / Pico)"
        className="relative h-2.5 w-16 overflow-hidden rounded-full border border-slate-700 bg-slate-950"
      >
        <div
          ref={meterFillRef}
          className="h-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500 transition-none"
          style={{ width: '0%' }}
        />
        <div
          ref={meterPeakRef}
          className="absolute inset-y-0 w-0.5 bg-white transition-none"
          style={{ left: '0%', opacity: 0 }}
        />
      </div>

      {/* Clickable WAV / FFT Scope */}
      <button
        type="button"
        onClick={() => setMode((m) => (m === 'wave' ? 'fft' : 'wave'))}
        title={
          mode === 'wave'
            ? 'Osciloscópio ao vivo — clique para alternar para Espectro FFT'
            : 'Espectro FFT ao vivo — clique para alternar para Forma de onda'
        }
        className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-950 p-0.5 transition-colors hover:border-sky-500"
      >
        <canvas ref={canvasRef} width={120} height={22} className="rounded-sm" />
        <span className="px-1 font-mono-wiki text-[8px] font-bold uppercase text-sky-400">
          {mode === 'wave' ? 'WAV' : 'FFT'}
        </span>
      </button>
    </div>
  );
}

function sanitizeImportedPatch(raw: unknown): SynthPatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const base = cloneSynthPatch(SYNTH_PRESETS[0].patch);
  const validWaves: OscillatorType[] = ['sine', 'triangle', 'sawtooth', 'square'];
  const validFilters: SynthFilterType[] = ['lowpass', 'highpass', 'bandpass', 'notch'];
  const validLfo: SynthLfoTarget[] = ['off', 'pitch', 'filter', 'amp'];
  const validNoise: Array<'white' | 'pink' | 'vinyl'> = ['white', 'pink', 'vinyl'];
  const validUnison: Array<1 | 2 | 3 | 5> = [1, 2, 3, 5];
  const validOcts: Array<-2 | -1 | 0 | 1 | 2> = [-2, -1, 0, 1, 2];

  const num = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;

  return {
    presetId: `imp-${Date.now().toString(36)}`,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 32) : 'Importado',
    osc1Wave: validWaves.includes(obj.osc1Wave as OscillatorType)
      ? (obj.osc1Wave as OscillatorType)
      : base.osc1Wave,
    osc2Wave: validWaves.includes(obj.osc2Wave as OscillatorType)
      ? (obj.osc2Wave as OscillatorType)
      : base.osc2Wave,
    osc2Mix: num(obj.osc2Mix, 0, 1, base.osc2Mix),
    osc2Octave: validOcts.includes(obj.osc2Octave as -2 | -1 | 0 | 1 | 2)
      ? (obj.osc2Octave as -2 | -1 | 0 | 1 | 2)
      : base.osc2Octave,
    osc2Detune: num(obj.osc2Detune, -50, 50, base.osc2Detune),
    unisonVoices: validUnison.includes(obj.unisonVoices as 1 | 2 | 3 | 5)
      ? (obj.unisonVoices as 1 | 2 | 3 | 5)
      : base.unisonVoices,
    unisonSpread: num(obj.unisonSpread, 0, 60, base.unisonSpread),
    unisonWidth: num(obj.unisonWidth, 0, 1, 0.72),
    subLevel: num(obj.subLevel, 0, 1, base.subLevel),
    subOctave: obj.subOctave === -2 ? -2 : -1,
    monoMode: Boolean(obj.monoMode),
    noiseLevel: num(obj.noiseLevel, 0, 0.45, base.noiseLevel),
    noiseType: validNoise.includes(obj.noiseType as 'white' | 'pink' | 'vinyl')
      ? (obj.noiseType as 'white' | 'pink' | 'vinyl')
      : 'white',
    fmAmount: num(obj.fmAmount, 0, 1, 0),
    fmRatio: num(obj.fmRatio, 0.5, 8, 2),
    filterType: validFilters.includes(obj.filterType as SynthFilterType)
      ? (obj.filterType as SynthFilterType)
      : base.filterType,
    filterCutoff: num(obj.filterCutoff, 120, 14000, base.filterCutoff),
    filterResonance: num(obj.filterResonance, 0.3, 14, base.filterResonance),
    filterEnvAmount: num(obj.filterEnvAmount, -4000, 8000, base.filterEnvAmount),
    filterAttack: num(obj.filterAttack, 0.002, 2.0, 0.004),
    filterDecay: num(obj.filterDecay, 0.025, 2.5, base.decay),
    filterKeyTrack: num(obj.filterKeyTrack, 0, 1, 0),
    velToFilter: num(obj.velToFilter, 0, 1, 0),
    attack: num(obj.attack, 0.002, 2.2, base.attack),
    decay: num(obj.decay, 0.02, 2.5, base.decay),
    sustain: num(obj.sustain, 0.04, 1, base.sustain),
    release: num(obj.release, 0.03, 3.5, base.release),
    lfoTarget: validLfo.includes(obj.lfoTarget as SynthLfoTarget)
      ? (obj.lfoTarget as SynthLfoTarget)
      : base.lfoTarget,
    lfoWave: validWaves.includes(obj.lfoWave as OscillatorType)
      ? (obj.lfoWave as OscillatorType)
      : 'sine',
    lfoRate: num(obj.lfoRate, 0.1, 16, base.lfoRate),
    lfoDepth: num(obj.lfoDepth, 0, 1, base.lfoDepth),
    glideSec: num(obj.glideSec, 0, 0.35, base.glideSec),
    drive: num(obj.drive, 0, 1, base.drive),
    gainTrim: num(obj.gainTrim, 0.35, 1.4, base.gainTrim),
  };
}

function makeEmptyGrid(rows: number): boolean[][] {
  return Array.from({ length: rows }, () => Array.from({ length: 16 }, () => false));
}

export function SynthRackPanel({
  activeTrack,
  bpm,
  masterFx,
  arpState = DEFAULT_ARP_STATE,
  onUpdateTrackPatch,
  onUpdateTrackDrumKit,
  onUpdateMasterFx,
  onUpdateArp,
  onCommitStepSequence,
  onAuditionNote,
  onFlash,
  onClose,
}: SynthRackPanelProps) {
  const [tab, setTab] = useState<'synth' | 'seq' | 'arp' | 'fx'>('synth');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('Todos');
  const [userPresets, setUserPresets] = useState<SynthPresetEntry[]>(() => loadUserPresets());
  const [savingOpen, setSavingOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [pitchBend, setPitchBend] = useState(0);
  const [modWheel, setModWheel] = useState(0);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // 16-Step Pattern Sequencer state
  const isDrum = activeTrack?.channel === 9;
  const [seqKind, setSeqKind] = useState<'drum' | 'melodic'>(() => (isDrum ? 'drum' : 'melodic'));
  const [drumGrid, setDrumGrid] = useState<boolean[][]>(() =>
    STEP_SEQ_PRESETS[0].steps.map((r) => [...r])
  );
  const [melodicGrid, setMelodicGrid] = useState<boolean[][]>(() =>
    STEP_SEQ_PRESETS[3].steps.map((r) => [...r])
  );
  const [seqPlaying, setSeqPlaying] = useState(false);
  const [seqStep, setSeqStep] = useState(-1);
  const [seqSwing, setSeqSwing] = useState(0);
  const seqTimerRef = useRef<number | null>(null);
  const seqTrackRef = useRef(activeTrack);
  seqTrackRef.current = activeTrack;
  const drumGridRef = useRef(drumGrid);
  drumGridRef.current = drumGrid;
  const melodicGridRef = useRef(melodicGrid);
  melodicGridRef.current = melodicGrid;
  const seqKindRef = useRef(seqKind);
  seqKindRef.current = seqKind;

  useEffect(() => {
    setSeqKind(isDrum ? 'drum' : 'melodic');
  }, [isDrum]);

  const stopSeq = useCallback(() => {
    if (seqTimerRef.current !== null) {
      window.clearTimeout(seqTimerRef.current);
      seqTimerRef.current = null;
    }
    setSeqPlaying(false);
    setSeqStep(-1);
  }, []);

  useEffect(() => {
    if (!seqPlaying) return;
    let step = 0;
    const baseMs = Math.max(55, (60 / Math.max(20, bpm)) * 250);

    const tick = () => {
      setSeqStep(step);
      const trk = seqTrackRef.current;
      const kind = seqKindRef.current;
      const rows = kind === 'drum' ? DRUM_SEQ_ROWS : MELODIC_SEQ_ROWS;
      const grid = kind === 'drum' ? drumGridRef.current : melodicGridRef.current;

      rows.forEach((row, rIdx) => {
        if (grid[rIdx]?.[step]) {
          midiSynth.previewNote(
            kind === 'drum' ? 9 : (trk?.channel ?? 0),
            trk?.program ?? 81,
            row.pitch,
            step % 4 === 0 ? 112 : 94,
            kind === 'drum' ? 0.28 : Math.max(0.08, (baseMs / 1000) * 0.85),
            trk?.volume ?? 100,
            trk?.pan ?? 64,
            kind === 'drum' ? undefined : trk?.synthPatch,
            trk?.drumKit
          );
        }
      });

      const swingShift = step % 2 === 0 ? 1 + seqSwing * 0.45 : 1 - seqSwing * 0.45;
      const delay = Math.max(40, Math.round(baseMs * swingShift));
      step = (step + 1) % 16;
      seqTimerRef.current = window.setTimeout(tick, delay);
    };

    tick();
    return () => {
      if (seqTimerRef.current !== null) {
        window.clearTimeout(seqTimerRef.current);
        seqTimerRef.current = null;
      }
    };
  }, [seqPlaying, bpm, seqSwing]);

  useEffect(() => {
    return () => {
      midiSynth.setPitchBend(0);
      if (seqTimerRef.current !== null) {
        window.clearTimeout(seqTimerRef.current);
      }
    };
  }, []);

  const patch = activeTrack?.synthPatch;

  const allPresets = useMemo<SynthPresetEntry[]>(
    () => [...userPresets, ...SYNTH_PRESETS],
    [userPresets]
  );

  const filteredPresets = useMemo(() => {
    if (category === 'Todos') return allPresets;
    if (category === 'Meus') return userPresets;
    return SYNTH_PRESETS.filter((p) => p.category === category);
  }, [allPresets, category, userPresets]);

  const ensureEditablePatch = (): SynthPatch =>
    patch ? cloneSynthPatch(patch) : cloneSynthPatch(SYNTH_PRESETS[0].patch);

  const updatePatchField = <K extends keyof SynthPatch>(key: K, value: SynthPatch[K]) => {
    const next = ensureEditablePatch();
    next[key] = value;
    onUpdateTrackPatch(next);
  };

  const updatePatchMultiple = (partial: Partial<SynthPatch>) => {
    const next = { ...ensureEditablePatch(), ...partial };
    onUpdateTrackPatch(next);
  };

  const updateFx = (partial: Partial<MasterFxState>) => {
    onUpdateMasterFx({ ...masterFx, ...partial });
  };

  const handleSaveUserPreset = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = saveName.trim();
    if (!trimmed) return;
    const base = ensureEditablePatch();
    const id = `usr-${Date.now().toString(36)}`;
    const entry: SynthPresetEntry = {
      id,
      name: trimmed.slice(0, 28),
      category: 'FM',
      isUser: true,
      patch: { ...base, presetId: id, name: trimmed.slice(0, 28) },
    };
    const next = [entry, ...userPresets];
    setUserPresets(next);
    saveUserPresets(next);
    onUpdateTrackPatch(cloneSynthPatch(entry.patch));
    setSaveName('');
    setSavingOpen(false);
    onFlash?.('ok', `Preset "${entry.name}" salvo na biblioteca pessoal.`);
  };

  const handleDeleteUserPreset = (id: string, name: string) => {
    const next = userPresets.filter((p) => p.id !== id);
    setUserPresets(next);
    saveUserPresets(next);
    onFlash?.('ok', `Preset "${name}" removido.`);
  };

  const handleRandomize = () => {
    const rnd = randomizeSynthPatch();
    onUpdateTrackPatch(rnd);
    window.setTimeout(() => onAuditionNote(60), 20);
    onFlash?.('ok', 'Novo timbre aleatório gerado!');
  };

  const handleExportJson = () => {
    const data = ensureEditablePatch();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName =
      data.name
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'synth-patch';
    a.href = url;
    a.download = `${safeName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onFlash?.('ok', `Preset exportado (${safeName}.json).`);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const sanitized = sanitizeImportedPatch(parsed);
      if (!sanitized) {
        onFlash?.('err', 'Arquivo JSON inválido para preset de sintetizador.');
        return;
      }
      onUpdateTrackPatch(sanitized);
      window.setTimeout(() => onAuditionNote(60), 20);
      onFlash?.('ok', `Preset "${sanitized.name}" importado!`);
    } catch {
      onFlash?.('err', 'Não foi possível ler o arquivo JSON do preset.');
    }
  };

  const handlePitchBendChange = (val: number) => {
    setPitchBend(val);
    midiSynth.setPitchBend(val);
  };

  const releasePitchBend = () => {
    setPitchBend(0);
    midiSynth.setPitchBend(0);
  };

  const handleModWheelChange = (val: number) => {
    setModWheel(val);
    midiSynth.setModWheel(val);
  };

  const toggleGridCell = (rIdx: number, cIdx: number) => {
    if (seqKind === 'drum') {
      setDrumGrid((prev) =>
        prev.map((row, r) => (r === rIdx ? row.map((v, c) => (c === cIdx ? !v : v)) : row))
      );
      if (!drumGrid[rIdx]?.[cIdx]) {
        midiSynth.previewNote(9, 0, DRUM_SEQ_ROWS[rIdx].pitch, 108, 0.25, 110, 64, undefined, activeTrack?.drumKit);
      }
    } else {
      setMelodicGrid((prev) =>
        prev.map((row, r) => (r === rIdx ? row.map((v, c) => (c === cIdx ? !v : v)) : row))
      );
      if (!melodicGrid[rIdx]?.[cIdx]) {
        onAuditionNote(MELODIC_SEQ_ROWS[rIdx].pitch);
      }
    }
  };

  const handleCommitSeq = () => {
    if (!onCommitStepSequence) return;
    const rows = seqKind === 'drum' ? DRUM_SEQ_ROWS : MELODIC_SEQ_ROWS;
    const grid = seqKind === 'drum' ? drumGrid : melodicGrid;
    const steps: Array<{ stepIndex: number; pitch: number; velocity: number }> = [];
    rows.forEach((row, rIdx) => {
      for (let c = 0; c < 16; c++) {
        if (grid[rIdx]?.[c]) {
          steps.push({ stepIndex: c, pitch: row.pitch, velocity: c % 4 === 0 ? 112 : 94 });
        }
      }
    });
    if (steps.length === 0) {
      onFlash?.('err', 'Ative pelo menos um passo antes de enviar para a timeline.');
      return;
    }
    onCommitStepSequence({ kind: seqKind, steps, swing: seqSwing, barCount: 1 });
  };

  const activeSeqRows = seqKind === 'drum' ? DRUM_SEQ_ROWS : MELODIC_SEQ_ROWS;
  const activeSeqGrid = seqKind === 'drum' ? drumGrid : melodicGrid;

  return (
    <div className="shrink-0 border-t border-slate-300 bg-slate-100 select-none dark:border-slate-700 dark:bg-slate-950">
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportJson}
      />

      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('synth')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              tab === 'synth'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {isDrum ? <Drum className="h-3.5 w-3.5" /> : <Waves className="h-3.5 w-3.5" />}
            {isDrum ? 'Kit de Bateria' : 'Sintetizador Pro'}
          </button>

          <button
            type="button"
            onClick={() => setTab('seq')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              tab === 'seq'
                ? 'bg-emerald-600 text-white'
                : seqPlaying
                  ? 'bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            Sequenciador
            {seqPlaying && <span className="ml-0.5 h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />}
          </button>

          {!isDrum && onUpdateArp && (
            <button
              type="button"
              onClick={() => setTab('arp')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                tab === 'arp'
                  ? 'bg-violet-600 text-white'
                  : arpState.enabled
                    ? 'bg-violet-500/15 text-violet-700 hover:bg-violet-500/25 dark:text-violet-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <ListMusic className="h-3.5 w-3.5" />
              Arpegiador
              {arpState.enabled && (
                <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setTab('fx')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              tab === 'fx'
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Efeitos & Master FX
          </button>

          {activeTrack && (
            <span className="ml-1 hidden truncate rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 md:inline dark:bg-slate-800 dark:text-slate-300">
              {activeTrack.name}
              {!isDrum && patch ? ` · ${patch.name}` : !isDrum ? ' · GM' : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <LiveVisualizer />
          {!isDrum && (
            <button
              type="button"
              onClick={() => onAuditionNote(60)}
              title="Tocar nota de teste (C4)"
              className="inline-flex items-center gap-1 rounded border border-indigo-500/40 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
            >
              <Play className="h-3 w-3" />
              Ouvir
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopSeq();
              onClose();
            }}
            title="Fechar rack de sintetizador e efeitos"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Rack body */}
      <div className="max-h-64 overflow-y-auto p-3 text-xs">
        {tab === 'synth' && isDrum && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Kit selecionado:
              </span>
              {DRUM_KIT_DEFS.map((k) => {
                const active = (activeTrack?.drumKit ?? 'acoustic') === k.id;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      onUpdateTrackDrumKit(k.id);
                      window.setTimeout(() => onAuditionNote(36), 20);
                    }}
                    title={k.desc}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {k.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {DRUM_PADS.map((pad) => (
                <button
                  key={pad.pitch}
                  type="button"
                  onMouseDown={() => onAuditionNote(pad.pitch)}
                  className="flex flex-col items-center justify-center rounded-lg border border-slate-300 bg-white py-3 text-[11px] font-semibold text-slate-800 shadow-sm active:scale-95 active:bg-indigo-500 active:text-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
                >
                  <span>{pad.label}</span>
                  <span className="mt-0.5 font-mono-wiki text-[9px] font-normal text-slate-400">
                    MIDI {pad.pitch}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'synth' && !isDrum && (
          <div className="space-y-2.5">
            {/* Preset browser + User Library + Randomizer + JSON IO */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                      category === cat
                        ? 'bg-slate-800 text-white dark:bg-sky-500 dark:text-slate-950'
                        : 'text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cat}
                    {cat === 'Meus' && userPresets.length > 0 ? ` (${userPresets.length})` : ''}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {savingOpen ? (
                  <form onSubmit={handleSaveUserPreset} className="flex items-center gap-1">
                    <input
                      type="text"
                      value={saveName}
                      onChange={(e) => setSaveName(e.target.value)}
                      placeholder="Nome do preset..."
                      autoFocus
                      maxLength={28}
                      className="w-32 rounded border border-indigo-400 bg-white px-1.5 py-0.5 text-[10px] focus:outline-none dark:bg-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-indigo-500"
                    >
                      OK
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSavingOpen(false);
                        setSaveName('');
                      }}
                      className="rounded px-1 py-0.5 text-[10px] text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                    >
                      ✕
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSaveName(patch?.name ? `${patch.name} (cópia)` : 'Meu Timbre');
                      setSavingOpen(true);
                    }}
                    title="Salvar timbre atual na biblioteca pessoal"
                    className="inline-flex items-center gap-1 rounded border border-indigo-400/50 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300"
                  >
                    <Save className="h-3 w-3" /> Salvar
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRandomize}
                  title="Gerar timbre aleatório"
                  className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                >
                  <Dices className="h-3 w-3" /> Aleatório
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  title="Exportar timbre atual como arquivo .json"
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  <Download className="h-3 w-3" /> JSON
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  title="Importar timbre de arquivo .json"
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  <Upload className="h-3 w-3" /> Importar
                </button>
              </div>
            </div>

            {/* Preset pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateTrackPatch(undefined)}
                className={`rounded border px-2 py-0.5 text-[10px] font-medium ${
                  !patch
                    ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                }`}
              >
                GM Padrão
              </button>
              {filteredPresets.length === 0 && category === 'Meus' && (
                <span className="text-[10px] italic text-slate-400">
                  Nenhum preset salvo ainda — clique em &ldquo;Salvar&rdquo; para guardar o seu!
                </span>
              )}
              {filteredPresets.map((pr) => {
                const selected = patch?.presetId === pr.id;
                return (
                  <div key={pr.id} className="inline-flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateTrackPatch(cloneSynthPatch(pr.patch));
                        window.setTimeout(() => onAuditionNote(60), 15);
                      }}
                      className={`border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                        pr.isUser ? 'rounded-l border-r-0' : 'rounded'
                      } ${
                        selected
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : pr.isUser
                            ? 'border-violet-300 bg-violet-50 text-violet-700 hover:border-violet-500 dark:border-violet-700 dark:bg-violet-950/40 dark:text-violet-300'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {pr.isUser ? '★ ' : ''}
                      {pr.name}
                    </button>
                    {pr.isUser && (
                      <button
                        type="button"
                        onClick={() => handleDeleteUserPreset(pr.id, pr.name)}
                        title={`Excluir preset "${pr.name}"`}
                        className="rounded-r border border-violet-300 bg-violet-50 px-1 py-0.5 text-rose-500 hover:bg-rose-500 hover:text-white dark:border-violet-700 dark:bg-violet-950/40"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 4 studio parameter cards */}
            {(() => {
              const p = patch ?? SYNTH_PRESETS[0].patch;
              const disabledNote = !patch;
              const fmAmount = p.fmAmount ?? 0;
              const fmRatio = p.fmRatio ?? 2;
              const unisonWidth = p.unisonWidth ?? 0.72;
              const subOctave = p.subOctave ?? -1;
              const monoMode = Boolean(p.monoMode);
              const noiseType = p.noiseType ?? 'white';
              const lfoWave = p.lfoWave ?? 'sine';
              return (
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
                  {/* Oscillators + FM + Stereo Unison */}
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-indigo-600 uppercase dark:text-indigo-400">
                      <span>Osciladores, FM & Unison</span>
                      {disabledNote ? (
                        <span className="font-normal normal-case text-slate-400">ajuste p/ ativar</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => updatePatchField('monoMode', !monoMode)}
                          title="Modo Mono / Legato (ideal para 808 glides e baixos Acid 303)"
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold normal-case ${
                            monoMode
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {monoMode ? 'MONO' : 'POLI'}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={p.osc1Wave}
                        onChange={(e) => updatePatchField('osc1Wave', e.target.value as OscillatorType)}
                        className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-800"
                      >
                        {WAVE_OPTIONS.map((w) => (
                          <option key={w.value} value={w.value}>
                            O1: {w.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={p.osc2Wave}
                        onChange={(e) => updatePatchField('osc2Wave', e.target.value as OscillatorType)}
                        className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-800"
                      >
                        {WAVE_OPTIONS.map((w) => (
                          <option key={w.value} value={w.value}>
                            O2: {w.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-500 dark:text-slate-400">Oitava O2</span>
                      <div className="flex gap-0.5">
                        {OCTAVE_OPTIONS.map((oct) => (
                          <button
                            key={oct}
                            type="button"
                            onClick={() => updatePatchField('osc2Octave', oct)}
                            className={`rounded border px-1.5 py-0.5 font-mono-wiki text-[9px] font-semibold ${
                              p.osc2Octave === oct
                                ? 'border-indigo-500 bg-indigo-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {oct > 0 ? `+${oct}` : oct}
                          </button>
                        ))}
                      </div>
                    </div>
                    <SliderRow
                      label="Mix Osc 2"
                      value={p.osc2Mix}
                      min={0}
                      max={1}
                      step={0.02}
                      display={`${Math.round(p.osc2Mix * 100)}%`}
                      onChange={(v) => updatePatchField('osc2Mix', v)}
                      accent="accent-indigo-500"
                    />
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-500 dark:text-slate-400">Unison</span>
                      <div className="flex gap-1">
                        {([1, 2, 3, 5] as const).map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => updatePatchField('unisonVoices', n)}
                            className={`rounded border px-1.5 py-0.5 font-mono-wiki text-[9px] font-semibold ${
                              p.unisonVoices === n
                                ? 'border-indigo-500 bg-indigo-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {n}×
                          </button>
                        ))}
                      </div>
                    </div>
                    <SliderRow
                      label="Spread"
                      value={p.unisonSpread}
                      min={0}
                      max={60}
                      step={1}
                      display={`${p.unisonSpread}c`}
                      onChange={(v) => updatePatchField('unisonSpread', v)}
                      accent="accent-indigo-500"
                    />
                    <SliderRow
                      label="Largura L/R"
                      value={unisonWidth}
                      min={0}
                      max={1}
                      step={0.02}
                      display={`${Math.round(unisonWidth * 100)}%`}
                      onChange={(v) => updatePatchField('unisonWidth', v)}
                      accent="accent-indigo-500"
                    />
                    <SliderRow
                      label="FM Amt"
                      value={fmAmount}
                      min={0}
                      max={1}
                      step={0.02}
                      display={`${Math.round(fmAmount * 100)}%`}
                      onChange={(v) => updatePatchField('fmAmount', v)}
                      accent="accent-fuchsia-500"
                    />
                    <SliderRow
                      label="FM Ratio"
                      value={fmRatio}
                      min={0.5}
                      max={8}
                      step={0.5}
                      display={`${fmRatio.toFixed(1)}×`}
                      onChange={(v) => updatePatchField('fmRatio', v)}
                      accent="accent-fuchsia-500"
                    />
                  </div>

                  {/* Interactive Filter Curve + Drive + Noise + Sub */}
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-amber-600 uppercase dark:text-amber-400">
                      <span>Filtro Interativo</span>
                      <div className="flex gap-0.5">
                        {FILTER_TYPES.map((ft) => (
                          <button
                            key={ft.value}
                            type="button"
                            onClick={() => updatePatchField('filterType', ft.value)}
                            className={`rounded px-1 py-0.5 text-[9px] font-bold ${
                              p.filterType === ft.value
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                            }`}
                          >
                            {ft.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <FilterCurveEditor
                      type={p.filterType}
                      cutoff={p.filterCutoff}
                      resonance={p.filterResonance}
                      onChange={(nextCut, nextQ) =>
                        updatePatchMultiple({ filterCutoff: nextCut, filterResonance: nextQ })
                      }
                    />
                    <SliderRow
                      label="Corte"
                      value={p.filterCutoff}
                      min={120}
                      max={14000}
                      step={20}
                      display={
                        p.filterCutoff >= 1000
                          ? `${(p.filterCutoff / 1000).toFixed(1)}k`
                          : `${p.filterCutoff}Hz`
                      }
                      onChange={(v) => {
                        midiSynth.setLiveFilterXY(v, p.filterResonance);
                        updatePatchField('filterCutoff', v);
                      }}
                      accent="accent-amber-500"
                    />
                    <SliderRow
                      label="Ress. (Q)"
                      value={p.filterResonance}
                      min={0.3}
                      max={14}
                      step={0.1}
                      display={p.filterResonance.toFixed(1)}
                      onChange={(v) => {
                        midiSynth.setLiveFilterXY(p.filterCutoff, v);
                        updatePatchField('filterResonance', v);
                      }}
                      accent="accent-amber-500"
                    />
                    <SliderRow
                      label="Env. Filtro"
                      value={p.filterEnvAmount}
                      min={-4000}
                      max={8000}
                      step={100}
                      display={`${p.filterEnvAmount >= 0 ? '+' : ''}${p.filterEnvAmount}`}
                      onChange={(v) => updatePatchField('filterEnvAmount', v)}
                      accent="accent-amber-500"
                    />
                    <SliderRow
                      label="Drive"
                      value={p.drive}
                      min={0}
                      max={1}
                      step={0.02}
                      display={`${Math.round(p.drive * 100)}%`}
                      onChange={(v) => updatePatchField('drive', v)}
                      accent="accent-rose-500"
                    />
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="text-slate-500 dark:text-slate-400">Sub / Ruído</span>
                      <div className="flex gap-0.5">
                        {([-1, -2] as const).map((oct) => (
                          <button
                            key={oct}
                            type="button"
                            onClick={() => updatePatchField('subOctave', oct)}
                            className={`rounded border px-1 py-0.5 font-mono-wiki text-[8px] font-bold ${
                              subOctave === oct
                                ? 'border-indigo-500 bg-indigo-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                            }`}
                          >
                            {oct}o
                          </button>
                        ))}
                        {NOISE_TYPES.map((nt) => (
                          <button
                            key={nt.value}
                            type="button"
                            onClick={() => updatePatchField('noiseType', nt.value)}
                            className={`rounded border px-1 py-0.5 text-[8px] font-semibold ${
                              noiseType === nt.value
                                ? 'border-amber-500 bg-amber-500 text-slate-950'
                                : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                            }`}
                          >
                            {nt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* ADSR Envelope + Filter Envelope + Tracking */}
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="text-[10px] font-bold tracking-wide text-sky-600 uppercase dark:text-sky-400">
                      Envelope ADSR & Dinâmica
                    </div>
                    <AdsrPreview patch={p} />
                    <SliderRow
                      label="Ataque"
                      value={p.attack}
                      min={0.002}
                      max={1.8}
                      step={0.005}
                      display={
                        p.attack < 0.1
                          ? `${Math.round(p.attack * 1000)}ms`
                          : `${p.attack.toFixed(2)}s`
                      }
                      onChange={(v) => updatePatchField('attack', v)}
                    />
                    <SliderRow
                      label="Decaim."
                      value={p.decay}
                      min={0.02}
                      max={2.0}
                      step={0.02}
                      display={`${p.decay.toFixed(2)}s`}
                      onChange={(v) => updatePatchField('decay', v)}
                    />
                    <SliderRow
                      label="Sustent."
                      value={p.sustain}
                      min={0.04}
                      max={1}
                      step={0.02}
                      display={`${Math.round(p.sustain * 100)}%`}
                      onChange={(v) => updatePatchField('sustain', v)}
                    />
                    <SliderRow
                      label="Soltura"
                      value={p.release}
                      min={0.03}
                      max={2.8}
                      step={0.02}
                      display={`${p.release.toFixed(2)}s`}
                      onChange={(v) => updatePatchField('release', v)}
                    />
                    <SliderRow
                      label="Sub Bass"
                      value={p.subLevel}
                      min={0}
                      max={1}
                      step={0.02}
                      display={`${Math.round(p.subLevel * 100)}%`}
                      onChange={(v) => updatePatchField('subLevel', v)}
                      accent="accent-indigo-500"
                    />
                    <SliderRow
                      label="Ruído"
                      value={p.noiseLevel}
                      min={0}
                      max={0.45}
                      step={0.01}
                      display={`${Math.round(p.noiseLevel * 100)}%`}
                      onChange={(v) => updatePatchField('noiseLevel', v)}
                      accent="accent-amber-500"
                    />
                    <SliderRow
                      label="Vel→Filtro"
                      value={p.velToFilter ?? 0}
                      min={0}
                      max={1}
                      step={0.05}
                      display={`${Math.round((p.velToFilter ?? 0) * 100)}%`}
                      onChange={(v) => updatePatchField('velToFilter', v)}
                      accent="accent-sky-500"
                    />
                  </div>

                  {/* LFO, Glide, XY Pad & Performance Wheels */}
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-emerald-600 uppercase dark:text-emerald-400">
                      <span className="inline-flex items-center gap-1">
                        <Activity className="h-3 w-3" /> LFO & XY Pad
                      </span>
                      <div className="flex gap-0.5">
                        {LFO_WAVES.map((lw) => (
                          <button
                            key={lw.value}
                            type="button"
                            onClick={() => updatePatchField('lfoWave', lw.value)}
                            className={`rounded px-1 py-0.5 text-[8px] font-bold normal-case ${
                              lfoWave === lw.value
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                            }`}
                          >
                            {lw.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {LFO_TARGETS.map((t) => (
                        <button
                          key={t.value}
                          type="button"
                          onClick={() => updatePatchField('lfoTarget', t.value)}
                          className={`rounded border py-0.5 text-[10px] font-semibold ${
                            p.lfoTarget === t.value
                              ? 'border-emerald-500 bg-emerald-600 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <SliderRow
                      label="Taxa / Int."
                      value={p.lfoRate}
                      min={0.1}
                      max={16}
                      step={0.1}
                      display={`${p.lfoRate.toFixed(1)}Hz`}
                      onChange={(v) => updatePatchField('lfoRate', v)}
                      accent="accent-emerald-500"
                    />
                    <SliderRow
                      label="Profund."
                      value={p.lfoDepth}
                      min={0}
                      max={1}
                      step={0.02}
                      display={`${Math.round(p.lfoDepth * 100)}%`}
                      onChange={(v) => updatePatchField('lfoDepth', v)}
                      accent="accent-emerald-500"
                    />
                    <SliderRow
                      label="Glide"
                      value={p.glideSec}
                      min={0}
                      max={0.35}
                      step={0.005}
                      display={`${Math.round(p.glideSec * 1000)}ms`}
                      onChange={(v) => updatePatchField('glideSec', v)}
                      accent="accent-emerald-500"
                    />

                    {/* Live Kaoss XY Expression Pad */}
                    <FilterXyPad
                      cutoff={p.filterCutoff}
                      resonance={p.filterResonance}
                      onChange={(nextCut, nextQ) =>
                        updatePatchMultiple({ filterCutoff: nextCut, filterResonance: nextQ })
                      }
                    />

                    {/* Pitch-Bend & Mod Wheel */}
                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <label className="flex flex-col gap-0.5 text-[9px]">
                        <span className="flex justify-between font-semibold text-violet-600 dark:text-violet-400">
                          <span>Bend</span>
                          <span className="font-mono-wiki">
                            {pitchBend >= 0 ? `+${pitchBend.toFixed(1)}` : pitchBend.toFixed(1)}
                          </span>
                        </span>
                        <input
                          type="range"
                          min={-2}
                          max={2}
                          step={0.05}
                          value={pitchBend}
                          onChange={(e) => handlePitchBendChange(Number(e.target.value))}
                          onMouseUp={releasePitchBend}
                          onTouchEnd={releasePitchBend}
                          onPointerUp={releasePitchBend}
                          onKeyUp={releasePitchBend}
                          className="h-1.5 w-full cursor-pointer accent-violet-500"
                        />
                      </label>
                      <label className="flex flex-col gap-0.5 text-[9px]">
                        <span className="flex justify-between font-semibold text-violet-600 dark:text-violet-400">
                          <span>Mod</span>
                          <span className="font-mono-wiki">{Math.round(modWheel * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          value={modWheel}
                          onChange={(e) => handleModWheelChange(Number(e.target.value))}
                          className="h-1.5 w-full cursor-pointer accent-violet-500"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* 16-Step Pattern Sequencer (Drums + Melodic Synth!) */}
        {tab === 'seq' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => (seqPlaying ? stopSeq() : setSeqPlaying(true))}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[10px] font-bold text-white transition-colors ${
                    seqPlaying
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {seqPlaying ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
                  {seqPlaying ? 'Parar' : `Tocar (${bpm} BPM)`}
                </button>

                <div className="flex rounded border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setSeqKind('drum')}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      seqKind === 'drum' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                    }`}
                  >
                    Bateria
                  </button>
                  <button
                    type="button"
                    onClick={() => setSeqKind('melodic')}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      seqKind === 'melodic' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                    }`}
                  >
                    Melódico
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1 pl-1">
                  {STEP_SEQ_PRESETS.filter((gp) => gp.kind === seqKind).map((gp) => (
                    <button
                      key={gp.id}
                      type="button"
                      onClick={() => {
                        const copy = gp.steps.map((r) => [...r]);
                        if (seqKind === 'drum') setDrumGrid(copy);
                        else setMelodicGrid(copy);
                      }}
                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      {gp.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <label className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                  Swing
                  <input
                    type="range"
                    min={0}
                    max={0.6}
                    step={0.05}
                    value={seqSwing}
                    onChange={(e) => setSeqSwing(Number(e.target.value))}
                    className="h-1.5 w-16 accent-emerald-500"
                  />
                  <span className="w-7 font-mono-wiki">{Math.round(seqSwing * 100)}%</span>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    const density = seqKind === 'drum' ? 0.28 : 0.16;
                    const rand = activeSeqRows.map((_, r) =>
                      Array.from({ length: 16 }, (_, c) =>
                        seqKind === 'drum' && r === 0
                          ? c % 4 === 0 || Math.random() < 0.12
                          : Math.random() < density
                      )
                    );
                    if (seqKind === 'drum') setDrumGrid(rand);
                    else setMelodicGrid(rand);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                >
                  <Dices className="h-3 w-3" /> Gerar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const empty = makeEmptyGrid(activeSeqRows.length);
                    if (seqKind === 'drum') setDrumGrid(empty);
                    else setMelodicGrid(empty);
                  }}
                  className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  Limpar
                </button>
                {onCommitStepSequence && (
                  <button
                    type="button"
                    onClick={handleCommitSeq}
                    className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-sky-500"
                  >
                    <Plus className="h-3 w-3" /> Enviar p/ Timeline
                  </button>
                )}
              </div>
            </div>

            {/* 16-Step Matrix */}
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
              <div className="min-w-[540px] space-y-1">
                {activeSeqRows.map((row, rIdx) => (
                  <div key={row.pitch} className="flex items-center gap-1">
                    <span className="w-16 shrink-0 truncate pr-1 text-right font-mono-wiki text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {row.label}
                    </span>
                    <div className="grid flex-1 grid-cols-16 gap-1">
                      {Array.from({ length: 16 }, (_, cIdx) => {
                        const on = Boolean(activeSeqGrid[rIdx]?.[cIdx]);
                        const isBeat = cIdx % 4 === 0;
                        const isCurrent = seqStep === cIdx;
                        return (
                          <button
                            key={cIdx}
                            type="button"
                            onClick={() => toggleGridCell(rIdx, cIdx)}
                            className={`h-5 rounded-sm border transition-all ${
                              on
                                ? isCurrent
                                  ? 'scale-105 border-white bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                                  : seqKind === 'drum'
                                    ? 'border-emerald-500 bg-emerald-500 dark:bg-emerald-500'
                                    : 'border-indigo-500 bg-indigo-500 dark:bg-indigo-500'
                                : isCurrent
                                  ? 'border-sky-400 bg-sky-500/25'
                                  : isBeat
                                    ? 'border-slate-300 bg-slate-200/80 hover:border-slate-400 dark:border-slate-600 dark:bg-slate-800'
                                    : 'border-slate-200 bg-slate-100 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'arp' && !isDrum && onUpdateArp && (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {/* Enable & Mode */}
            <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold tracking-wide text-violet-600 uppercase dark:text-violet-400">
                  Arpegiador ao Vivo
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateArp({ ...arpState, enabled: !arpState.enabled })}
                  className={`rounded-md px-2.5 py-0.5 text-[10px] font-bold transition-colors ${
                    arpState.enabled
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'bg-slate-200 text-slate-600 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {arpState.enabled ? 'ATIVO' : 'DESLIGADO'}
                </button>
              </div>
              <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                Segure teclas ou acordes no teclado/piano inferior para arpejar automaticamente
                sincronizado a{' '}
                <strong className="text-slate-700 dark:text-slate-200">{bpm} BPM</strong>.
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {ARP_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    title={m.desc}
                    onClick={() => onUpdateArp({ ...arpState, mode: m.value })}
                    className={`rounded border py-1 text-[10px] font-semibold transition-colors ${
                      arpState.mode === m.value
                        ? 'border-violet-500 bg-violet-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-violet-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Rate & Octaves */}
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[10px] font-bold tracking-wide text-indigo-600 uppercase dark:text-indigo-400">
                Ritmo & Alcance
              </div>
              <div className="space-y-1">
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  Subdivisão (Sync BPM)
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {ARP_RATES.map(([key, def]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onUpdateArp({ ...arpState, rate: key })}
                      className={`rounded border py-1 font-mono-wiki text-[10px] font-semibold ${
                        arpState.rate === key
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {def.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] text-slate-500 dark:text-slate-400">Oitavas</span>
                <div className="grid grid-cols-3 gap-1">
                  {([1, 2, 3] as const).map((oct) => (
                    <button
                      key={oct}
                      type="button"
                      onClick={() => onUpdateArp({ ...arpState, octaves: oct })}
                      className={`rounded border py-1 font-mono-wiki text-[10px] font-semibold ${
                        arpState.octaves === oct
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {oct} {oct === 1 ? 'oitava' : 'oitavas'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Gate & Reset */}
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-sky-600 uppercase dark:text-sky-400">
                <span>Duração (Gate)</span>
                <button
                  type="button"
                  onClick={() => onUpdateArp({ ...DEFAULT_ARP_STATE, enabled: arpState.enabled })}
                  className="inline-flex items-center gap-0.5 text-[9px] font-medium normal-case text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <RotateCcw className="h-2.5 w-2.5" /> Padrão
                </button>
              </div>
              <SliderRow
                label="Gate"
                value={arpState.gate}
                min={0.2}
                max={0.95}
                step={0.05}
                display={`${Math.round(arpState.gate * 100)}%`}
                onChange={(v) => onUpdateArp({ ...arpState, gate: v })}
                accent="accent-violet-500"
              />
              <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10px] text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                Passo atual:{' '}
                <strong className="font-mono-wiki text-slate-700 dark:text-slate-200">
                  {Math.round(
                    (60 / Math.max(20, bpm)) * ARP_RATE_BEATS[arpState.rate].beats * 1000
                  )}
                  ms
                </strong>{' '}
                · Duração da nota:{' '}
                <strong className="font-mono-wiki text-slate-700 dark:text-slate-200">
                  {Math.round(
                    (60 / Math.max(20, bpm)) *
                      ARP_RATE_BEATS[arpState.rate].beats *
                      arpState.gate *
                      1000
                  )}
                  ms
                </strong>
              </div>
            </div>
          </div>
        )}

        {tab === 'fx' && (
          <div className="space-y-2.5">
            {/* Master FX presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                <Sparkles className="h-3 w-3 text-amber-500" />
                Masterização:
              </span>
              {MASTER_FX_PRESETS.map((mp) => (
                <button
                  key={mp.id}
                  type="button"
                  onClick={() => onUpdateMasterFx({ ...mp.fx })}
                  className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:border-sky-400 hover:bg-sky-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  {mp.label}
                </button>
              ))}
              <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={masterFx.limiterEnabled}
                  onChange={(e) => updateFx({ limiterEnabled: e.target.checked })}
                  className="accent-sky-500"
                />
                Limiter Anti-Clip
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
              {/* Reverb */}
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[10px] font-bold tracking-wide text-indigo-600 uppercase dark:text-indigo-400">
                  Reverb & Phaser 4-Stg
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    Object.entries(REVERB_SPACE_DEFS) as Array<[ReverbSpace, { label: string }]>
                  ).map(([k, v]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => updateFx({ reverbSize: k })}
                      className={`rounded border py-0.5 text-[10px] font-semibold ${
                        masterFx.reverbSize === k
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
                <SliderRow
                  label="Reverb"
                  value={masterFx.reverbMix}
                  min={0}
                  max={0.75}
                  step={0.02}
                  display={`${Math.round(masterFx.reverbMix * 100)}%`}
                  onChange={(v) => updateFx({ reverbMix: v })}
                  accent="accent-indigo-500"
                />
                <SliderRow
                  label="Phaser"
                  value={masterFx.phaserMix ?? 0}
                  min={0}
                  max={0.75}
                  step={0.02}
                  display={`${Math.round((masterFx.phaserMix ?? 0) * 100)}%`}
                  onChange={(v) => updateFx({ phaserMix: v })}
                  accent="accent-violet-500"
                />
                <SliderRow
                  label="Taxa Phs"
                  value={masterFx.phaserRate ?? 0.55}
                  min={0.1}
                  max={4}
                  step={0.05}
                  display={`${(masterFx.phaserRate ?? 0.55).toFixed(2)}Hz`}
                  onChange={(v) => updateFx({ phaserRate: v })}
                  accent="accent-violet-500"
                />
              </div>

              {/* Delay */}
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-sky-600 uppercase dark:text-sky-400">
                  <span>Delay / Eco</span>
                  <button
                    type="button"
                    onClick={() => updateFx({ delaySync: !masterFx.delaySync })}
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold normal-case ${
                      masterFx.delaySync
                        ? 'bg-sky-500 text-white'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {masterFx.delaySync ? `Sync ${bpm} BPM` : 'Livre'}
                  </button>
                </div>
                <SliderRow
                  label="Mistura"
                  value={masterFx.delayMix}
                  min={0}
                  max={0.65}
                  step={0.02}
                  display={`${Math.round(masterFx.delayMix * 100)}%`}
                  onChange={(v) => updateFx({ delayMix: v })}
                />
                <SliderRow
                  label="Feedback"
                  value={masterFx.delayFeedback}
                  min={0}
                  max={0.72}
                  step={0.02}
                  display={`${Math.round(masterFx.delayFeedback * 100)}%`}
                  onChange={(v) => updateFx({ delayFeedback: v })}
                />
                {masterFx.delaySync ? (
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      Object.entries(DELAY_SUBDIVISION_DEFS) as Array<
                        [DelaySubdivision, { label: string }]
                      >
                    ).map(([k, v]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => updateFx({ delaySubdivision: k })}
                        className={`rounded border py-0.5 font-mono-wiki text-[9px] font-semibold ${
                          masterFx.delaySubdivision === k
                            ? 'border-sky-500 bg-sky-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <SliderRow
                    label="Tempo"
                    value={masterFx.delayTimeSec}
                    min={0.08}
                    max={0.85}
                    step={0.01}
                    display={`${Math.round(masterFx.delayTimeSec * 1000)}ms`}
                    onChange={(v) => updateFx({ delayTimeSec: v })}
                  />
                )}
              </div>

              {/* Chorus, Bitcrush Lo-Fi, Tape Drive, Sidechain Pump & Mid-Side */}
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[10px] font-bold tracking-wide text-emerald-600 uppercase dark:text-emerald-400">
                  Chorus, Lo-Fi & Pump
                </div>
                <SliderRow
                  label="Chorus"
                  value={masterFx.chorusMix}
                  min={0}
                  max={0.75}
                  step={0.02}
                  display={`${Math.round(masterFx.chorusMix * 100)}%`}
                  onChange={(v) => updateFx({ chorusMix: v })}
                  accent="accent-emerald-500"
                />
                <SliderRow
                  label="Bitcrush"
                  value={masterFx.bitcrushAmount ?? 0}
                  min={0}
                  max={1}
                  step={0.02}
                  display={`${Math.round((masterFx.bitcrushAmount ?? 0) * 100)}%`}
                  onChange={(v) => updateFx({ bitcrushAmount: v })}
                  accent="accent-rose-500"
                />
                <SliderRow
                  label="Saturação"
                  value={masterFx.driveAmount}
                  min={0}
                  max={0.85}
                  step={0.02}
                  display={`${Math.round(masterFx.driveAmount * 100)}%`}
                  onChange={(v) => updateFx({ driveAmount: v })}
                  accent="accent-rose-500"
                />
                <SliderRow
                  label="Sidechain"
                  value={masterFx.sidechainAmount ?? 0}
                  min={0}
                  max={0.85}
                  step={0.02}
                  display={`${Math.round((masterFx.sidechainAmount ?? 0) * 100)}%`}
                  onChange={(v) => updateFx({ sidechainAmount: v })}
                  accent="accent-fuchsia-500"
                />
                <SliderRow
                  label="Estéreo M/S"
                  value={masterFx.stereoWidth ?? 1.12}
                  min={0}
                  max={1.8}
                  step={0.02}
                  display={`${Math.round((masterFx.stereoWidth ?? 1.12) * 100)}%`}
                  onChange={(v) => updateFx({ stereoWidth: v })}
                  accent="accent-cyan-500"
                />
              </div>

              {/* 3-Band EQ */}
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-amber-600 uppercase dark:text-amber-400">
                  <span>EQ 3 Bandas</span>
                  <button
                    type="button"
                    onClick={() => updateFx({ eqLowDb: 0, eqMidDb: 0, eqHighDb: 0 })}
                    className="inline-flex items-center gap-0.5 text-[9px] font-medium normal-case text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <RotateCcw className="h-2.5 w-2.5" /> Zerar
                  </button>
                </div>
                <SliderRow
                  label="Graves"
                  value={masterFx.eqLowDb}
                  min={-12}
                  max={12}
                  step={0.5}
                  display={`${masterFx.eqLowDb >= 0 ? '+' : ''}${masterFx.eqLowDb.toFixed(1)}dB`}
                  onChange={(v) => updateFx({ eqLowDb: v })}
                  accent="accent-amber-500"
                />
                <SliderRow
                  label="Médios"
                  value={masterFx.eqMidDb}
                  min={-12}
                  max={12}
                  step={0.5}
                  display={`${masterFx.eqMidDb >= 0 ? '+' : ''}${masterFx.eqMidDb.toFixed(1)}dB`}
                  onChange={(v) => updateFx({ eqMidDb: v })}
                  accent="accent-amber-500"
                />
                <SliderRow
                  label="Agudos"
                  value={masterFx.eqHighDb}
                  min={-12}
                  max={12}
                  step={0.5}
                  display={`${masterFx.eqHighDb >= 0 ? '+' : ''}${masterFx.eqHighDb.toFixed(1)}dB`}
                  onChange={(v) => updateFx({ eqHighDb: v })}
                  accent="accent-amber-500"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
