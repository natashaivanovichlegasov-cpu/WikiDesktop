import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Drum, Play, RotateCcw, Sliders, Sparkles, Waves, X } from 'lucide-react';
import { midiSynth } from '../lib/midiSynth';
import {
  cloneSynthPatch,
  DELAY_SUBDIVISION_DEFS,
  DRUM_KIT_DEFS,
  MASTER_FX_PRESETS,
  REVERB_SPACE_DEFS,
  SYNTH_PRESETS,
  type DelaySubdivision,
  type DrumKitId,
  type MasterFxState,
  type ReverbSpace,
  type SynthFilterType,
  type SynthLfoTarget,
  type SynthPatch,
} from '../lib/synthPresets';
import type { MidiTrack } from '../lib/midiCodec';

interface SynthRackPanelProps {
  activeTrack: MidiTrack | undefined;
  bpm: number;
  masterFx: MasterFxState;
  onUpdateTrackPatch: (patch: SynthPatch | undefined) => void;
  onUpdateTrackDrumKit: (kit: DrumKitId) => void;
  onUpdateMasterFx: (next: MasterFxState) => void;
  onAuditionNote: (pitch: number) => void;
  onClose: () => void;
}

const WAVE_OPTIONS: Array<{ value: OscillatorType; label: string }> = [
  { value: 'sine', label: 'Senoidal' },
  { value: 'triangle', label: 'Triangular' },
  { value: 'sawtooth', label: 'Dente de serra' },
  { value: 'square', label: 'Quadrada' },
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

const CATEGORIES = ['Todos', 'Teclas', 'Baixo', 'Leads', 'Pads', 'Plucks', 'Retro'] as const;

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
    <svg viewBox="0 0 160 42" className="h-10 w-full rounded border border-slate-200 bg-slate-950/90 dark:border-slate-700">
      <path d={path} fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LiveOscilloscope() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const buf = new Float32Array(new ArrayBuffer(1024 * 4));
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#020617';
          ctx.fillRect(0, 0, w, h);

          ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          const active = midiSynth.readWaveformData(buf);
          ctx.strokeStyle = active ? '#38bdf8' : '#334155';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const len = buf.length;
          const step = w / len;
          for (let i = 0; i < len; i++) {
            const v = active ? buf[i] : 0;
            const y = h / 2 - Math.max(-1, Math.min(1, v * 1.9)) * (h * 0.42);
            if (i === 0) ctx.moveTo(0, y);
            else ctx.lineTo(i * step, y);
          }
          ctx.stroke();
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={132}
      height={24}
      aria-label="Osciloscópio ao vivo"
      className="hidden rounded border border-slate-700 bg-slate-950 sm:block"
    />
  );
}

export function SynthRackPanel({
  activeTrack,
  bpm,
  masterFx,
  onUpdateTrackPatch,
  onUpdateTrackDrumKit,
  onUpdateMasterFx,
  onAuditionNote,
  onClose,
}: SynthRackPanelProps) {
  const [tab, setTab] = useState<'synth' | 'fx'>('synth');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('Todos');

  const isDrum = activeTrack?.channel === 9;
  const patch = activeTrack?.synthPatch;

  const filteredPresets = useMemo(
    () => (category === 'Todos' ? SYNTH_PRESETS : SYNTH_PRESETS.filter((p) => p.category === category)),
    [category]
  );

  const ensureEditablePatch = (): SynthPatch =>
    patch ? cloneSynthPatch(patch) : cloneSynthPatch(SYNTH_PRESETS[0].patch);

  const updatePatchField = <K extends keyof SynthPatch>(key: K, value: SynthPatch[K]) => {
    const next = ensureEditablePatch();
    next[key] = value;
    onUpdateTrackPatch(next);
  };

  const updateFx = (partial: Partial<MasterFxState>) => {
    onUpdateMasterFx({ ...masterFx, ...partial });
  };

  return (
    <div className="shrink-0 border-t border-slate-300 bg-slate-100 select-none dark:border-slate-700 dark:bg-slate-950">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-1.5">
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
              Faixa: {activeTrack.name}
              {!isDrum && patch ? ` · ${patch.name}` : !isDrum ? ' · GM Padrão' : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <LiveOscilloscope />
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
            onClick={onClose}
            title="Fechar rack de sintetizador e efeitos"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Rack body */}
      <div className="max-h-56 overflow-y-auto p-3 text-xs">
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
            {/* Preset browser bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-1 pr-1">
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
                  </button>
                ))}
              </div>
              <div className="h-3.5 w-px bg-slate-300 dark:bg-slate-700" />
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
              {filteredPresets.map((pr) => {
                const selected = patch?.presetId === pr.id;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => {
                      onUpdateTrackPatch(cloneSynthPatch(pr.patch));
                      window.setTimeout(() => onAuditionNote(60), 15);
                    }}
                    className={`rounded border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      selected
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {pr.name}
                  </button>
                );
              })}
            </div>

            {/* 4 studio parameter cards */}
            {(() => {
              const p = patch ?? SYNTH_PRESETS[0].patch;
              const disabledNote = !patch;
              return (
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
                  {/* Oscillators + Unison */}
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-indigo-600 uppercase dark:text-indigo-400">
                      <span>Osciladores & Unison</span>
                      {disabledNote && (
                        <span className="font-normal normal-case text-slate-400">ajuste p/ ativar</span>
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
                    <SliderRow
                      label="Detune O2"
                      value={p.osc2Detune}
                      min={-50}
                      max={50}
                      step={1}
                      display={`${p.osc2Detune}c`}
                      onChange={(v) => updatePatchField('osc2Detune', v)}
                      accent="accent-indigo-500"
                    />
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-500 dark:text-slate-400">Vozes Unison</span>
                      <div className="flex gap-1">
                        {([1, 2, 3, 5] as const).map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => updatePatchField('unisonVoices', n)}
                            className={`rounded border px-1.5 py-0.5 font-mono-wiki text-[10px] font-semibold ${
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
                      label="Sub / Ruído"
                      value={p.subLevel}
                      min={0}
                      max={1}
                      step={0.02}
                      display={`${Math.round(p.subLevel * 100)}%`}
                      onChange={(v) => updatePatchField('subLevel', v)}
                      accent="accent-indigo-500"
                    />
                  </div>

                  {/* Filter + Drive */}
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-amber-600 uppercase dark:text-amber-400">
                      <span>Filtro & Saturação</span>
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
                    <SliderRow
                      label="Corte"
                      value={p.filterCutoff}
                      min={120}
                      max={14000}
                      step={20}
                      display={p.filterCutoff >= 1000 ? `${(p.filterCutoff / 1000).toFixed(1)}k` : `${p.filterCutoff}Hz`}
                      onChange={(v) => updatePatchField('filterCutoff', v)}
                      accent="accent-amber-500"
                    />
                    <SliderRow
                      label="Ress. (Q)"
                      value={p.filterResonance}
                      min={0.3}
                      max={14}
                      step={0.1}
                      display={p.filterResonance.toFixed(1)}
                      onChange={(v) => updatePatchField('filterResonance', v)}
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
                  </div>

                  {/* ADSR Envelope */}
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="text-[10px] font-bold tracking-wide text-sky-600 uppercase dark:text-sky-400">
                      Envelope ADSR
                    </div>
                    <AdsrPreview patch={p} />
                    <SliderRow
                      label="Ataque"
                      value={p.attack}
                      min={0.002}
                      max={1.8}
                      step={0.005}
                      display={`${p.attack < 0.1 ? Math.round(p.attack * 1000) + 'ms' : p.attack.toFixed(2) + 's'}`}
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
                  </div>

                  {/* LFO & Glide */}
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-emerald-600 uppercase dark:text-emerald-400">
                      <span className="inline-flex items-center gap-1">
                        <Activity className="h-3 w-3" /> LFO & Glide
                      </span>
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
                      label="Taxa LFO"
                      value={p.lfoRate}
                      min={0.1}
                      max={16}
                      step={0.1}
                      display={`${p.lfoRate.toFixed(1)}Hz`}
                      onChange={(v) => updatePatchField('lfoRate', v)}
                      accent="accent-emerald-500"
                    />
                    <SliderRow
                      label="Intens."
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
                    <SliderRow
                      label="Ganho"
                      value={p.gainTrim}
                      min={0.35}
                      max={1.4}
                      step={0.02}
                      display={`${Math.round(p.gainTrim * 100)}%`}
                      onChange={(v) => updatePatchField('gainTrim', v)}
                      accent="accent-emerald-500"
                    />
                  </div>
                </div>
              );
            })()}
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
                  Reverb Estéreo
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(Object.entries(REVERB_SPACE_DEFS) as Array<[ReverbSpace, { label: string }]>).map(
                    ([k, v]) => (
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
                    )
                  )}
                </div>
                <SliderRow
                  label="Mistura"
                  value={masterFx.reverbMix}
                  min={0}
                  max={0.75}
                  step={0.02}
                  display={`${Math.round(masterFx.reverbMix * 100)}%`}
                  onChange={(v) => updateFx({ reverbMix: v })}
                  accent="accent-indigo-500"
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

              {/* Chorus + Tape Drive */}
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="text-[10px] font-bold tracking-wide text-emerald-600 uppercase dark:text-emerald-400">
                  Chorus & Calor Tape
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
                  label="Taxa"
                  value={masterFx.chorusRate}
                  min={0.2}
                  max={5}
                  step={0.1}
                  display={`${masterFx.chorusRate.toFixed(1)}Hz`}
                  onChange={(v) => updateFx({ chorusRate: v })}
                  accent="accent-emerald-500"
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
