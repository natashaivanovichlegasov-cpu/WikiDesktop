import React from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  Diamond,
  Download,
  Film,
  Keyboard,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  detectBestMp4Engine,
  formatBytes,
  WAZZIMA_OUTRO_DURATION_SEC,
  type ExportFormat,
  type ExportResolution,
  type ExportResult,
} from '../lib/alphaPlayerV1/exporter';
import {
  estimateExportBytes,
  formatCapacityLabel,
  formatRamLabel,
  getEditorMemoryProfile,
  shouldUseFragmentedStream,
  type EditorMemoryProfile,
} from '../lib/alphaPlayerV1/memory';
import {
  DEFAULT_AUDIO_FX,
  DEFAULT_VEGAS_FX,
  formatTimecodeSMPTE,
  interpolateClipTransform,
  uid,
  type AspectRatioId,
  type AudioFxSettings,
  type ClipItem,
  type ClipKeyframe,
  type VegasFxSettings,
} from '../lib/alphaPlayerV1/types';

/* ── Live Stereo VU Meter (Sony Vegas Transport Style) ────────────────────── */
export const VegasVuMeter: React.FC<{ levelL: number; levelR: number }> = ({
  levelL,
  levelR,
}) => {
  const segs = 10;
  const renderBar = (lvl: number, keyPrefix: string) => (
    <div className="flex h-2 items-center gap-[1.5px]">
      {Array.from({ length: segs }, (_, i) => {
        const threshold = (i + 1) / segs;
        const active = lvl >= threshold - 0.04;
        const color =
          i >= 8
            ? active
              ? 'bg-rose-500'
              : 'bg-rose-950/60'
            : i >= 6
              ? active
                ? 'bg-amber-400'
                : 'bg-amber-950/60'
              : active
                ? 'bg-emerald-400'
                : 'bg-emerald-950/60';
        return <span key={`${keyPrefix}-${i}`} className={`h-1.5 w-1.5 rounded-[1px] ${color}`} />;
      })}
    </div>
  );

  return (
    <div
      title="Medidor VU Estéreo (L/R)"
      className="hidden flex-col gap-[2px] rounded border border-[#2a2c38] bg-[#0e0f14] px-1.5 py-1 sm:flex"
    >
      <div className="flex items-center gap-1">
        <span className="w-2 text-[8px] font-bold text-[#7f8498]">L</span>
        {renderBar(levelL, 'L')}
      </div>
      <div className="flex items-center gap-1">
        <span className="w-2 text-[8px] font-bold text-[#7f8498]">R</span>
        {renderBar(levelR, 'R')}
      </div>
    </div>
  );
};

/* ── Sony Vegas Video FX & Chroma Key Panel ───────────────────────────────── */
export const VegasFxPanel: React.FC<{
  clip: ClipItem;
  onUpdate: (patch: Partial<ClipItem>) => void;
  onApplyToAll?: () => void;
}> = ({ clip, onUpdate, onApplyToAll }) => {
  const fx: VegasFxSettings = clip.vegasFx
    ? {
        ...DEFAULT_VEGAS_FX,
        ...clip.vegasFx,
        chromaKey: { ...DEFAULT_VEGAS_FX.chromaKey, ...clip.vegasFx.chromaKey },
      }
    : { ...DEFAULT_VEGAS_FX, chromaKey: { ...DEFAULT_VEGAS_FX.chromaKey } };

  const patchFx = (patch: Partial<VegasFxSettings>) => {
    onUpdate({ vegasFx: { ...fx, ...patch } });
  };

  const patchChroma = (patch: Partial<VegasFxSettings['chromaKey']>) => {
    onUpdate({ vegasFx: { ...fx, chromaKey: { ...fx.chromaKey, ...patch } } });
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Quick Vegas FX Presets */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() =>
            patchFx({ rgbSplit: 6, scanlines: 38, glow: 15, temperature: -10, pixelate: 0 })
          }
          className="rounded border border-[#323544] bg-[#242632] px-2 py-1.5 text-[10px] font-medium text-[#e6e8f0] hover:border-[#f59e0b]"
        >
          Glitch VHS
        </button>
        <button
          type="button"
          onClick={() =>
            patchFx({ glow: 55, temperature: 22, rgbSplit: 0, scanlines: 0, pixelate: 0 })
          }
          className="rounded border border-[#323544] bg-[#242632] px-2 py-1.5 text-[10px] font-medium text-[#e6e8f0] hover:border-[#f59e0b]"
        >
          Glow Cinema
        </button>
        <button
          type="button"
          onClick={() =>
            patchChroma({ enabled: true, color: '#00d26a', tolerance: 40, softness: 14 })
          }
          className="rounded border border-[#323544] bg-[#242632] px-2 py-1.5 text-[10px] font-medium text-[#86efac] hover:border-[#10b981]"
        >
          Green Screen
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdate({
              vegasFx: { ...DEFAULT_VEGAS_FX, chromaKey: { ...DEFAULT_VEGAS_FX.chromaKey } },
            })
          }
          className="rounded border border-[#323544] bg-[#242632] px-2 py-1.5 text-[10px] font-medium text-[#cbd5e1] hover:border-[#7c5cff]"
        >
          Limpar FX
        </button>
      </div>

      {/* Chroma Keyer */}
      <div className="flex flex-col gap-2 rounded-md border border-[#2d3040] bg-[#161720] p-2.5">
        <label className="flex cursor-pointer items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e6e8f0]">
            <Sparkles className="h-3 w-3 text-[#34d399]" />
            Chroma Keyer
          </span>
          <input
            type="checkbox"
            checked={fx.chromaKey.enabled}
            onChange={(e) => patchChroma({ enabled: e.target.checked })}
            className="accent-[#10b981]"
          />
        </label>

        {fx.chromaKey.enabled && (
          <div className="flex flex-col gap-2 pt-1">
            <label className="flex items-center justify-between text-[11px] text-[#9ea3b5]">
              <span>Cor-chave</span>
              <input
                type="color"
                value={fx.chromaKey.color}
                onChange={(e) => patchChroma({ color: e.target.value })}
                className="h-6 w-12 cursor-pointer rounded border border-[#323544] bg-[#14151c]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-[10px] text-[#9ea3b5]">
                <span>Tolerância</span>
                <span className="tabular-nums">{fx.chromaKey.tolerance}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={95}
                value={fx.chromaKey.tolerance}
                onChange={(e) => patchChroma({ tolerance: Number(e.target.value) })}
                className="accent-[#10b981]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-[10px] text-[#9ea3b5]">
                <span>Suavização borda</span>
                <span className="tabular-nums">{fx.chromaKey.softness}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={fx.chromaKey.softness}
                onChange={(e) => patchChroma({ softness: Number(e.target.value) })}
                className="accent-[#10b981]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Vegas FX Sliders */}
      {(
        [
          { key: 'temperature', label: 'Temperatura', min: -100, max: 100, unit: '' },
          { key: 'glow', label: 'Glow / Bloom', min: 0, max: 100, unit: '%' },
          { key: 'rgbSplit', label: 'RGB Split / Aberração', min: 0, max: 24, unit: 'px' },
          { key: 'scanlines', label: 'Scanlines CRT/VHS', min: 0, max: 100, unit: '%' },
          { key: 'pixelate', label: 'Pixelate / Mosaico', min: 0, max: 24, unit: 'px' },
        ] as const
      ).map((row) => (
        <label key={row.key} className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-[#9ea3b5]">
            <span>{row.label}</span>
            <span className="tabular-nums">
              {fx[row.key]}
              {row.unit}
            </span>
          </div>
          <input
            type="range"
            min={row.min}
            max={row.max}
            value={fx[row.key]}
            onChange={(e) => patchFx({ [row.key]: Number(e.target.value) })}
            className="accent-[#f59e0b]"
          />
        </label>
      ))}

      {onApplyToAll && (
        <button
          type="button"
          onClick={onApplyToAll}
          className="mt-1 flex items-center justify-center gap-1.5 rounded border border-[#f59e0b]/40 bg-[#2d2518] py-1.5 text-[11px] font-medium text-[#fde68a] transition-colors hover:bg-[#3c301c]"
        >
          <Copy className="h-3 w-3" />
          <span>Aplicar FX em todos os clipes</span>
        </button>
      )}
    </div>
  );
};

/* ── Sony Vegas Event Pan/Crop Keyframes Panel ────────────────────────────── */
export const VegasKeyframesPanel: React.FC<{
  clip: ClipItem;
  playhead: number;
  onSeek: (time: number) => void;
  onUpdate: (patch: Partial<ClipItem>) => void;
}> = ({ clip, playhead, onSeek, onUpdate }) => {
  const localT = Math.max(0, Math.min(clip.duration, playhead - clip.start));
  const keyframes = [...(clip.keyframes ?? [])].sort((a, b) => a.time - b.time);

  const addOrUpdateKeyframeAtPlayhead = () => {
    const snap = interpolateClipTransform(clip, localT);
    const roundedT = Number(localT.toFixed(2));
    const existing = keyframes.find((k) => Math.abs(k.time - roundedT) < 0.08);
    if (existing) {
      onUpdate({
        keyframes: keyframes.map((k) =>
          k.id === existing.id
            ? {
                ...k,
                scale: clip.scale,
                posX: clip.posX,
                posY: clip.posY,
                rotation: clip.rotation,
                opacity: clip.opacity,
              }
            : k
        ),
      });
    } else {
      const kf: ClipKeyframe = {
        id: uid('kf'),
        time: roundedT,
        scale: keyframes.length === 0 ? clip.scale : snap.scale,
        posX: keyframes.length === 0 ? clip.posX : snap.posX,
        posY: keyframes.length === 0 ? clip.posY : snap.posY,
        rotation: keyframes.length === 0 ? clip.rotation : snap.rotation,
        opacity: keyframes.length === 0 ? clip.opacity : snap.opacity,
      };
      onUpdate({ keyframes: [...keyframes, kf].sort((a, b) => a.time - b.time) });
    }
  };

  const removeKeyframe = (id: string) => {
    onUpdate({ keyframes: keyframes.filter((k) => k.id !== id) });
  };

  const applyMotionPreset = (preset: 'kenburns' | 'zoomout' | 'pan' | 'pulse') => {
    const dur = Math.max(0.5, clip.duration);
    if (preset === 'kenburns') {
      onUpdate({
        keyframes: [
          { id: uid('kf'), time: 0, scale: 1.0, posX: 0, posY: 0, rotation: 0, opacity: 1 },
          { id: uid('kf'), time: dur, scale: 1.28, posX: -4, posY: -3, rotation: 0, opacity: 1 },
        ],
      });
    } else if (preset === 'zoomout') {
      onUpdate({
        keyframes: [
          { id: uid('kf'), time: 0, scale: 1.32, posX: 0, posY: 0, rotation: 0, opacity: 1 },
          { id: uid('kf'), time: dur, scale: 1.0, posX: 0, posY: 0, rotation: 0, opacity: 1 },
        ],
      });
    } else if (preset === 'pan') {
      onUpdate({
        keyframes: [
          { id: uid('kf'), time: 0, scale: 1.18, posX: -8, posY: 0, rotation: 0, opacity: 1 },
          { id: uid('kf'), time: dur, scale: 1.18, posX: 8, posY: 0, rotation: 0, opacity: 1 },
        ],
      });
    } else {
      onUpdate({
        keyframes: [
          { id: uid('kf'), time: 0, scale: 1.0, posX: 0, posY: 0, rotation: 0, opacity: 1 },
          { id: uid('kf'), time: dur * 0.25, scale: 1.12, posX: 0, posY: 0, rotation: 1.5, opacity: 1 },
          { id: uid('kf'), time: dur * 0.5, scale: 1.0, posX: 0, posY: 0, rotation: 0, opacity: 1 },
          { id: uid('kf'), time: dur * 0.75, scale: 1.12, posX: 0, posY: 0, rotation: -1.5, opacity: 1 },
          { id: uid('kf'), time: dur, scale: 1.0, posX: 0, posY: 0, rotation: 0, opacity: 1 },
        ],
      });
    }
  };

  return (
    <div className="flex flex-col gap-2.5 rounded-md border border-[#2d3040] bg-[#161720] p-2.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#fbbf24]">
          <Diamond className="h-3 w-3 fill-current" />
          Pan/Crop Keyframes ({keyframes.length})
        </span>
        <button
          type="button"
          onClick={addOrUpdateKeyframeAtPlayhead}
          title="Adicionar / atualizar keyframe na agulha"
          className="flex items-center gap-1 rounded bg-[#d97706] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#b45309]"
        >
          <Plus className="h-2.5 w-2.5" />
          <span>◆</span>
        </button>
      </div>

      {/* Motion Presets */}
      <div className="grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => applyMotionPreset('kenburns')}
          className="rounded border border-[#323544] bg-[#222430] py-1 text-[10px] text-[#e6e8f0] hover:border-[#f59e0b]"
        >
          Ken Burns In
        </button>
        <button
          type="button"
          onClick={() => applyMotionPreset('zoomout')}
          className="rounded border border-[#323544] bg-[#222430] py-1 text-[10px] text-[#e6e8f0] hover:border-[#f59e0b]"
        >
          Zoom Out
        </button>
        <button
          type="button"
          onClick={() => applyMotionPreset('pan')}
          className="rounded border border-[#323544] bg-[#222430] py-1 text-[10px] text-[#e6e8f0] hover:border-[#f59e0b]"
        >
          Pan Esq→Dir
        </button>
        <button
          type="button"
          onClick={() => applyMotionPreset('pulse')}
          className="rounded border border-[#323544] bg-[#222430] py-1 text-[10px] text-[#e6e8f0] hover:border-[#f59e0b]"
        >
          Pulso Beat
        </button>
      </div>

      {/* Mini Keyframe Rail */}
      <div className="relative h-5 rounded bg-[#0f1016] px-1">
        <div
          style={{ left: `${(localT / Math.max(0.01, clip.duration)) * 100}%` }}
          className="pointer-events-none absolute top-0 bottom-0 w-[1px] bg-white/80"
        />
        {keyframes.map((kf) => (
          <button
            key={kf.id}
            type="button"
            onClick={() => onSeek(clip.start + kf.time)}
            style={{ left: `${(kf.time / Math.max(0.01, clip.duration)) * 100}%` }}
            title={`Ir para ${kf.time.toFixed(1)}s (${Math.round(kf.scale * 100)}%)`}
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[#fbbf24] hover:scale-125"
          >
            <Diamond className="h-3 w-3 fill-current" />
          </button>
        ))}
      </div>

      {keyframes.length > 0 && (
        <div className="flex max-h-24 flex-col gap-1 overflow-y-auto">
          {keyframes.map((kf) => (
            <div
              key={kf.id}
              className="flex items-center justify-between rounded bg-[#21232f] px-2 py-1 text-[10px] text-[#d5d7e0]"
            >
              <button
                type="button"
                onClick={() => onSeek(clip.start + kf.time)}
                className="font-mono tabular-nums text-[#fbbf24] hover:underline"
              >
                {kf.time.toFixed(1)}s
              </button>
              <span className="tabular-nums text-[#9ea3b5]">
                {Math.round(kf.scale * 100)}% · X{kf.posX} Y{kf.posY}
              </span>
              <button
                type="button"
                onClick={() => removeKeyframe(kf.id)}
                className="text-[#9ea3b5] hover:text-[#f87171]"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ── Sony Vegas Audio Bus EQ / Pan / Pitch Panel ──────────────────────────── */
export const VegasAudioPanel: React.FC<{
  clip: ClipItem;
  onUpdate: (patch: Partial<ClipItem>) => void;
  onApplyToAll?: () => void;
}> = ({ clip, onUpdate, onApplyToAll }) => {
  const afx: AudioFxSettings = clip.audioFx
    ? { ...DEFAULT_AUDIO_FX, ...clip.audioFx }
    : { ...DEFAULT_AUDIO_FX };

  const patchAfx = (patch: Partial<AudioFxSettings>) => {
    onUpdate({ audioFx: { ...afx, ...patch } });
  };

  return (
    <div className="flex flex-col gap-2.5 rounded-md border border-[#2d3040] bg-[#161720] p-2.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#38bdf8]">
          <Volume2 className="h-3 w-3" />
          Mixer Áudio & EQ
        </span>
        <button
          type="button"
          onClick={() => onUpdate({ audioFx: { ...DEFAULT_AUDIO_FX } })}
          className="flex items-center gap-1 text-[10px] text-[#9ea3b5] hover:text-white"
        >
          <RotateCcw className="h-2.5 w-2.5" />
          <span>Zerar</span>
        </button>
      </div>

      <label className="flex flex-col gap-1">
        <div className="flex justify-between text-[10px] text-[#9ea3b5]">
          <span>Pan Estéreo</span>
          <span className="tabular-nums">
            {afx.pan === 0
              ? 'Centro'
              : afx.pan < 0
                ? `L ${Math.round(Math.abs(afx.pan) * 100)}%`
                : `R ${Math.round(afx.pan * 100)}%`}
          </span>
        </div>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.05}
          value={afx.pan}
          onChange={(e) => patchAfx({ pan: Number(e.target.value) })}
          className="accent-[#38bdf8]"
        />
      </label>

      {(
        [
          { key: 'eqLow', label: 'EQ Graves (220Hz)' },
          { key: 'eqMid', label: 'EQ Médios (1.1kHz)' },
          { key: 'eqHigh', label: 'EQ Agudos (3.8kHz)' },
        ] as const
      ).map((row) => (
        <label key={row.key} className="flex flex-col gap-1">
          <div className="flex justify-between text-[10px] text-[#9ea3b5]">
            <span>{row.label}</span>
            <span className="tabular-nums">
              {afx[row.key] > 0 ? `+${afx[row.key]}` : afx[row.key]} dB
            </span>
          </div>
          <input
            type="range"
            min={-12}
            max={12}
            step={1}
            value={afx[row.key]}
            onChange={(e) => patchAfx({ [row.key]: Number(e.target.value) })}
            className="accent-[#38bdf8]"
          />
        </label>
      ))}

      <label className="flex flex-col gap-1">
        <div className="flex justify-between text-[10px] text-[#9ea3b5]">
          <span>Pitch (Semitons)</span>
          <span className="tabular-nums">
            {afx.pitch > 0 ? `+${afx.pitch}` : afx.pitch} st
          </span>
        </div>
        <input
          type="range"
          min={-12}
          max={12}
          step={1}
          value={afx.pitch}
          onChange={(e) => patchAfx({ pitch: Number(e.target.value) })}
          className="accent-[#a855f7]"
        />
      </label>

      <div className="flex flex-col gap-1 border-t border-[#262834] pt-2">
        <span className="text-[10px] font-medium text-[#9ea3b5]">Presets rápidos de nível / voz</span>
        <div className="grid grid-cols-2 gap-1">
          {[
            { label: 'Mudo (0%)', volume: 0, muted: true },
            { label: 'Fundo (25%)', volume: 0.25, muted: false },
            { label: 'Normal (100%)', volume: 1, muted: false },
            { label: 'Boost (135%)', volume: 1.35, muted: false },
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onUpdate({ volume: p.volume, muted: p.muted })}
              className="rounded border border-[#323544] bg-[#21232f] py-1 text-[10px] text-[#d5d7e0] transition-colors hover:border-[#38bdf8] hover:text-white"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {onApplyToAll && (
        <button
          type="button"
          onClick={onApplyToAll}
          className="flex items-center justify-center gap-1.5 rounded border border-[#38bdf8]/40 bg-[#14232e] py-1.5 text-[10px] font-medium text-[#bae6fd] transition-colors hover:bg-[#1a3040]"
        >
          <Copy className="h-3 w-3" />
          <span>Aplicar EQ em todos os áudios</span>
        </button>
      )}
    </div>
  );
};

/* ── Keyboard Shortcuts Cheat Sheet Modal ─────────────────────────────────── */
const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string; desc: string }>;
}> = [
  {
    title: 'Reprodução e navegação',
    items: [
      { keys: 'Espaço / K', desc: 'Reproduzir ou pausar' },
      { keys: 'J / L', desc: 'Shuttle reverso / acelerado (-4x a +4x)' },
      { keys: '← / →', desc: 'Avançar ou voltar 1 quadro' },
      { keys: 'Home / End', desc: 'Ir ao início ou fim do projeto' },
      { keys: 'Ctrl + G', desc: 'Ir para timecode específico' },
    ],
  },
  {
    title: 'Linha do tempo',
    items: [
      { keys: 'S', desc: 'Dividir clipe selecionado na agulha' },
      { keys: 'Shift + S', desc: 'Dividir todas as trilhas na agulha' },
      { keys: 'M', desc: 'Adicionar / remover marcador na agulha' },
      { keys: 'I / O', desc: 'Definir início e fim da região de loop' },
      { keys: 'Ctrl + L', desc: 'Alternar modo Auto-Ripple' },
      { keys: 'F', desc: 'Ajustar zoom à duração do vídeo' },
    ],
  },
  {
    title: 'Edição e área de transferência',
    items: [
      { keys: 'Ctrl + C', desc: 'Copiar clipe selecionado' },
      { keys: 'Ctrl + X', desc: 'Recortar clipe selecionado' },
      { keys: 'Ctrl + V', desc: 'Colar clipe na posição da agulha' },
      { keys: 'Ctrl + Shift + V', desc: 'Colar atributos (cor, FX, transform, EQ)' },
      { keys: 'Ctrl + D', desc: 'Duplicar clipe logo após ele' },
      { keys: 'Del / Backspace', desc: 'Excluir clipe selecionado' },
    ],
  },
  {
    title: 'Projeto',
    items: [
      { keys: 'Ctrl + Z / Ctrl + Y', desc: 'Desfazer / Refazer' },
      { keys: 'Ctrl + S', desc: 'Salvar projeto localmente' },
      { keys: '?', desc: 'Abrir ou fechar este guia de atalhos' },
    ],
  },
];

export const VegasShortcutsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    onClick={onClose}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#323544] bg-[#181922] text-[#f1f2f6] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[#2a2c38] px-4 py-3">
        <div className="flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-[#a78bfa]" />
          <h3 className="text-sm font-semibold">Atalhos do Alpha Player V1.007474</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar atalhos"
          className="rounded p-1 text-[#9ea3b5] hover:bg-[#252734] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid gap-4 overflow-y-auto p-4 sm:grid-cols-2">
        {SHORTCUT_GROUPS.map((group) => (
          <div
            key={group.title}
            className="flex flex-col gap-2 rounded-lg border border-[#2a2c38] bg-[#12131a] p-3"
          >
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#c4b5fd]">
              {group.title}
            </h4>
            <div className="flex flex-col gap-1.5">
              {group.items.map((item) => (
                <div key={item.keys} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#c8cbd8]">{item.desc}</span>
                  <kbd className="shrink-0 rounded border border-[#383b4d] bg-[#1e202b] px-1.5 py-0.5 font-mono text-[10px] text-[#fbbf24]">
                    {item.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

/* ── Multi-Project Library Modal ──────────────────────────────────────────── */
export interface ProjectLibraryItem {
  id: string;
  name: string;
  aspectRatio: AspectRatioId;
  fps: number;
  clipCount: number;
  durationSec: number;
  updatedAt: number;
}

export const VegasProjectsModal: React.FC<{
  activeId: string;
  items: ProjectLibraryItem[];
  onSaveCurrent: () => void;
  onCreateNew: () => void;
  onOpen: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}> = ({
  activeId,
  items,
  onSaveCurrent,
  onCreateNew,
  onOpen,
  onDuplicate,
  onDelete,
  onClose,
}) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    onClick={onClose}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#323544] bg-[#181922] text-[#f1f2f6] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[#2a2c38] px-4 py-3">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 text-[#a78bfa]" />
          <h3 className="text-sm font-semibold">Biblioteca de Projetos ({items.length})</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar biblioteca"
          className="rounded p-1 text-[#9ea3b5] hover:bg-[#252734] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-[#262834] bg-[#13141c] px-4 py-2.5">
        <button
          type="button"
          onClick={onSaveCurrent}
          className="flex items-center gap-1.5 rounded-md bg-[#7c5cff] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6a48f5]"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Salvar projeto atual</span>
        </button>
        <button
          type="button"
          onClick={onCreateNew}
          className="flex items-center gap-1.5 rounded-md border border-[#323544] bg-[#22242e] px-3 py-1.5 text-xs font-medium text-[#e6e8f0] hover:bg-[#2c2f3c]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Novo projeto</span>
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
        {items.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#8e92a6]">
            Nenhum projeto salvo ainda. Clique em Salvar projeto atual para iniciar sua biblioteca.
          </p>
        ) : (
          items.map((item) => {
            const isActive = item.id === activeId;
            const dateStr = new Date(item.updatedAt).toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${
                  isActive
                    ? 'border-[#7c5cff] bg-[#231f3b]'
                    : 'border-[#2b2d3b] bg-[#12131a] hover:border-[#3e4257]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-xs font-semibold text-white">{item.name}</span>
                    {isActive && (
                      <span className="shrink-0 rounded bg-[#7c5cff]/30 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#ddd6fe]">
                        Aberto
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-[10px] text-[#9ea3b5]">
                    {item.aspectRatio} · {item.fps} fps · {item.clipCount} clipe(s) · {item.durationSec.toFixed(1)}s · {dateStr}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => onOpen(item.id)}
                      className="rounded border border-[#7c5cff]/50 bg-[#2f294a] px-2.5 py-1 text-[11px] font-medium text-[#e9e5ff] hover:bg-[#3f3666]"
                    >
                      Abrir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDuplicate(item.id)}
                    title="Duplicar projeto"
                    className="rounded border border-[#323544] bg-[#22242e] p-1.5 text-[#c8cbd8] hover:text-white"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    title="Excluir projeto"
                    className="rounded border border-[#3f2328] bg-[#2a171b] p-1.5 text-[#fca5a5] hover:bg-[#3b1d22]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  </div>
);

/**
 * Sanitizes a user-provided video title into a safe cross-platform filename
 * while keeping accents, spaces, hyphens, underscores, and parentheses.
 */
export function sanitizeVideoFileName(rawTitle: string, ext: string): string {
  const cleanExt = ext.replace(/^\.+/, '').toLowerCase() || 'mp4';
  const withoutExt = rawTitle.trim().replace(/\.(mp4|webm|mov|mkv|avi)$/i, '');
  const safeBase = withoutExt
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    .replace(/^[\s.-]+|[\s.-]+$/g, '')
    .slice(0, 120)
    .trim();
  return `${safeBase || 'video'}.${cleanExt}`;
}

/* ── Sony Vegas Pro "Renderizar como…" Export Modal (MP4 H.264/AAC & WebM) ── */
export const VegasRenderModal: React.FC<{
  projectName: string;
  exportTitle: string;
  onChangeExportTitle: (title: string) => void;
  aspectRatio: AspectRatioId;
  totalDuration: number;
  hasLoopRegion: boolean;
  loopStart: number | null;
  loopEnd: number | null;
  exportFormat: ExportFormat;
  setExportFormat: (f: ExportFormat) => void;
  exportRes: ExportResolution;
  setExportRes: (r: ExportResolution) => void;
  exportFps: 24 | 30 | 60;
  setExportFps: (f: 24 | 30 | 60) => void;
  exportBitrate: number;
  setExportBitrate: (b: number) => void;
  exportLoopOnly: boolean;
  setExportLoopOnly: (v: boolean) => void;
  exportIncludeAudio: boolean;
  setExportIncludeAudio: (v: boolean) => void;
  exportStreamToDisk?: boolean;
  setExportStreamToDisk?: (v: boolean) => void;
  exporting: boolean;
  progress: number;
  stageLabel: string;
  exportError: string | null;
  result: ExportResult | null;
  onStart: () => void;
  onCancel: () => void;
  onClose: () => void;
  onResetResult: () => void;
  memoryProfile?: EditorMemoryProfile;
}> = (props) => {
  const mp4Engine = detectBestMp4Engine();
  const memProfile = props.memoryProfile ?? getEditorMemoryProfile();
  const renderDur =
    props.exportLoopOnly && props.hasLoopRegion && props.loopStart != null && props.loopEnd != null
      ? Math.max(0.5, props.loopEnd - props.loopStart)
      : props.totalDuration;
  const totalExportDur = renderDur + WAZZIMA_OUTRO_DURATION_SEC;
  const estBytes = estimateExportBytes(totalExportDur, props.exportBitrate, props.exportIncludeAudio);
  const useStreamMode =
    props.exportFormat === 'mp4' && shouldUseFragmentedStream(estBytes, memProfile);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#343748] bg-[#1b1c25] p-5 text-white shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#7c5cff]/20 text-[#c4b5fd]">
              <Film className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold leading-tight">Renderizar como…</h2>
              <p className="text-[11px] text-[#9ea3b5]">
                {props.exportFormat === 'mp4'
                  ? mp4Engine === 'webcodecs'
                    ? 'Motor H.264 / AAC nativo (WebCodecs + MP4)'
                    : mp4Engine === 'mediarecorder'
                      ? 'Motor MP4 nativo do navegador'
                      : 'MP4 indisponível — fallback automático para WebM'
                  : 'Motor WebM VP9 / VP8'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Fechar"
            className="rounded p-1 text-[#9ea3b5] hover:bg-[#2a2c38] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 flex flex-col gap-3 text-xs">
          {/* Output Video Title / Filename */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="alpha-export-title"
                className="text-[11px] font-medium text-[#9ea3b5]"
              >
                Título do vídeo (nome do arquivo exportado)
              </label>
              {props.exportTitle.trim() !== props.projectName.trim() && props.projectName.trim() && (
                <button
                  type="button"
                  disabled={props.exporting}
                  onClick={() => props.onChangeExportTitle(props.projectName)}
                  className="text-[10px] font-medium text-[#a5b4fc] hover:text-white disabled:opacity-40"
                >
                  Usar nome do projeto
                </button>
              )}
            </div>
            <div className="flex overflow-hidden rounded-md border border-[#343748] bg-[#14151c] focus-within:border-[#7c5cff]">
              <input
                id="alpha-export-title"
                type="text"
                disabled={props.exporting}
                value={props.exportTitle}
                onChange={(e) => props.onChangeExportTitle(e.target.value)}
                placeholder={props.projectName || 'Meu vídeo'}
                maxLength={120}
                className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-xs text-white placeholder-[#6b7085] focus:outline-none disabled:opacity-50"
              />
              <span className="flex shrink-0 items-center border-l border-[#2a2c38] bg-[#1f212d] px-2.5 font-mono text-[11px] text-[#a5b4fc]">
                .{props.exportFormat}
              </span>
            </div>
            <p className="mt-1 truncate text-[10px] text-[#8e92a6]">
              Arquivo final:{' '}
              <span className="font-mono text-[#d5d7e0]">
                {sanitizeVideoFileName(
                  props.exportTitle || props.projectName,
                  props.result?.ext ?? props.exportFormat
                )}
              </span>
            </p>
          </div>

          {/* Format Selector */}
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-[#9ea3b5]">Formato do arquivo</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={props.exporting}
                onClick={() => {
                  props.setExportFormat('mp4');
                  props.onResetResult();
                }}
                className={`flex flex-col items-start rounded-md border p-2.5 text-left transition-colors ${
                  props.exportFormat === 'mp4'
                    ? 'border-[#7c5cff] bg-[#2e274b] text-white'
                    : 'border-[#2f313f] bg-[#242632] text-[#c8cbd8]'
                }`}
              >
                <span className="text-xs font-bold">MP4 (H.264 / AAC)</span>
                <span className="text-[10px] text-[#a5b4fc]">Compatível com todos os players</span>
              </button>
              <button
                type="button"
                disabled={props.exporting}
                onClick={() => {
                  props.setExportFormat('webm');
                  props.onResetResult();
                }}
                className={`flex flex-col items-start rounded-md border p-2.5 text-left transition-colors ${
                  props.exportFormat === 'webm'
                    ? 'border-[#7c5cff] bg-[#2e274b] text-white'
                    : 'border-[#2f313f] bg-[#242632] text-[#c8cbd8]'
                }`}
              >
                <span className="text-xs font-bold">WebM (VP9)</span>
                <span className="text-[10px] text-[#9ea3b5]">Ideal para navegadores web</span>
              </button>
            </div>
          </div>

          {/* Resolution */}
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-[#9ea3b5]">Resolução</p>
            <div className="grid grid-cols-4 gap-2">
              {(['480p', '720p', '1080p', '1440p'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={props.exporting}
                  onClick={() => props.setExportRes(r)}
                  className={`rounded-md border py-1.5 text-xs font-semibold transition-colors ${
                    props.exportRes === r
                      ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                      : 'border-[#2f313f] bg-[#242632] text-[#c8cbd8]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* FPS & Bitrate */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-[#9ea3b5]">Taxa de quadros</p>
              <div className="grid grid-cols-3 gap-1.5">
                {([24, 30, 60] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    disabled={props.exporting}
                    onClick={() => props.setExportFps(f)}
                    className={`rounded-md border py-1.5 text-[11px] font-semibold tabular-nums ${
                      props.exportFps === f
                        ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                        : 'border-[#2f313f] bg-[#242632] text-[#c8cbd8]'
                    }`}
                  >
                    {f}p
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-[#9ea3b5]">Taxa de bits (Bitrate)</p>
              <select
                disabled={props.exporting}
                value={props.exportBitrate}
                onChange={(e) => props.setExportBitrate(Number(e.target.value))}
                className="h-[31px] w-full rounded-md border border-[#2f313f] bg-[#242632] px-2 text-xs text-white"
              >
                <option value={3}>Econômica · 3 Mbps</option>
                <option value={6}>Padrão · 6 Mbps</option>
                <option value={12}>Alta · 12 Mbps</option>
                <option value={20}>Master · 20 Mbps</option>
              </select>
            </div>
          </div>

          {/* Vegas Options */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#2a2c38] bg-[#14151c] px-3 py-2 text-[11px]">
            <label className="flex cursor-pointer items-center gap-2 text-[#d5d7e0]">
              <input
                type="checkbox"
                disabled={props.exporting || !props.hasLoopRegion}
                checked={props.exportLoopOnly && props.hasLoopRegion}
                onChange={(e) => props.setExportLoopOnly(e.target.checked)}
                className="accent-[#f59e0b]"
              />
              <span className={!props.hasLoopRegion ? 'opacity-45' : ''}>
                Renderizar apenas Loop Region (I/O)
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[#d5d7e0]">
              <input
                type="checkbox"
                disabled={props.exporting}
                checked={props.exportIncludeAudio}
                onChange={(e) => props.setExportIncludeAudio(e.target.checked)}
                className="accent-[#7c5cff]"
              />
              <span>Incluir áudio ({props.exportFormat === 'mp4' ? 'AAC' : 'Opus'})</span>
            </label>
            {props.exportFormat === 'mp4' &&
              memProfile.supportsDiskStream &&
              props.setExportStreamToDisk && (
                <label className="flex cursor-pointer items-center gap-2 text-[#d5d7e0]">
                  <input
                    type="checkbox"
                    disabled={props.exporting}
                    checked={Boolean(props.exportStreamToDisk)}
                    onChange={(e) => props.setExportStreamToDisk?.(e.target.checked)}
                    className="accent-[#10b981]"
                  />
                  <span>Salvar direto no disco (vídeos longos / baixa RAM)</span>
                </label>
              )}
          </div>

          {/* Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#14151c] px-3 py-2 text-[11px] text-[#a3a7b8]">
            <span>
              Duração:{' '}
              <strong className="font-mono text-white">
                {formatTimecodeSMPTE(totalExportDur, props.exportFps)}
              </strong>{' '}
              <span className="text-[10px] text-[#8e92a6]">
                (inclui +{WAZZIMA_OUTRO_DURATION_SEC}s logo final)
              </span>{' '}
              · {props.aspectRatio}
            </span>
            <span className="tabular-nums">
              ≈ {formatBytes(estBytes)}
              {useStreamMode ? ' · Stream fMP4' : ''}
            </span>
          </div>
          <p className="text-[10px] text-[#8e92a6]">
            Capacidade estimada nesta máquina: até ~{formatCapacityLabel(memProfile.maxRecommendedMinutes)} ({formatRamLabel(memProfile)} RAM
            {memProfile.heapUsageRatio !== null ? ` · Heap ${Math.round(memProfile.heapUsageRatio * 100)}%` : ''}
            {' '}· blocos de áudio de {Math.round(memProfile.audioWindowSec / 60)} min).
            {useStreamMode ? ' Modo Stream fragmentado O(1) RAM ativado automaticamente.' : ''}
          </p>

          {props.exporting && (
            <div className="flex flex-col gap-1.5 rounded-md border border-[#2f313f] bg-[#14151c] p-3">
              <div className="flex justify-between gap-2 text-[11px] text-[#c8cbd8]">
                <span className="truncate">{props.stageLabel}</span>
                <span className="shrink-0 font-mono tabular-nums text-white">{props.progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#2a2c38]">
                <div
                  className="h-full bg-[#7c5cff] transition-all"
                  style={{ width: `${props.progress}%` }}
                />
              </div>
            </div>
          )}

          {props.exportError && (
            <p className="rounded-md border border-[#7f1d1d] bg-[#2a1517] p-2.5 text-[11px] text-[#fca5a5]">
              {props.exportError}
            </p>
          )}

          {props.result && (
            <div className="flex flex-col gap-2 rounded-md border border-[#166534] bg-[#14291e] p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[#86efac]">
                <span className="flex items-center gap-1.5">
                  <Check className="h-4 w-4" />
                  <span>Renderização concluída!</span>
                </span>
                <span className="font-mono text-[10px] text-[#bbf7d0]">
                  {formatBytes(props.result.sizeBytes)}
                </span>
              </div>
              <p className="text-[10px] text-[#bbf7d0]/80">{props.result.encoderLabel}</p>
              {props.result.savedToDisk ? (
                <p className="rounded-md bg-[#166534]/50 px-3 py-2 text-center text-xs font-medium text-[#dcfce7]">
                  Arquivo{' '}
                  <span className="font-mono">
                    {sanitizeVideoFileName(props.exportTitle || props.projectName, props.result.ext)}
                  </span>{' '}
                  gravado diretamente no disco ({formatBytes(props.result.sizeBytes)}).
                </p>
              ) : (
                <a
                  href={props.result.url}
                  download={sanitizeVideoFileName(
                    props.exportTitle || props.projectName,
                    props.result.ext
                  )}
                  className="flex items-center justify-center gap-2 rounded-md bg-[#16a34a] py-2 text-xs font-semibold text-white hover:bg-[#15803d]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    Baixar{' '}
                    {sanitizeVideoFileName(props.exportTitle || props.projectName, props.result.ext)}
                  </span>
                </a>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={props.exporting ? props.onCancel : props.onClose}
            className="rounded-md border border-[#323544] bg-[#242632] px-3 py-1.5 text-xs font-medium text-[#d5d7e0] hover:bg-[#2d303f]"
          >
            {props.exporting ? 'Cancelar' : 'Fechar'}
          </button>
          {!props.exporting && !props.result && (
            <button
              type="button"
              onClick={props.onStart}
              className="flex items-center gap-1.5 rounded-md bg-[#7c5cff] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#6a48f5]"
            >
              <ChevronRight className="h-3.5 w-3.5" />
              <span>Renderizar {props.exportFormat.toUpperCase()}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
