import React, { useEffect, useRef } from 'react';
import {
  Activity,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  Check,
  Copy,
  Crop,
  Download,
  Gauge,
  Maximize2,
  Minimize2,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  ALPHA_PLAYER_FULL_NAME,
  COLOR_GRADE_PRESETS,
  DEFAULT_AUDIO_DYNAMICS,
  DEFAULT_BORDER,
  DEFAULT_COLOR_GRADE,
  DEFAULT_CROP,
  DEFAULT_MASK,
  DEFAULT_SHADOW,
  MASK_SHAPE_LABELS,
  SPEED_CURVE_LABELS,
  analyzeProjectDiagnostics,
  evaluateSpeedCurveProgress,
  formatMarkersAsCsv,
  formatMarkersAsYouTubeChapters,
  linearToDbLabel,
  type CompositionGuideMode,
} from '../lib/alphaPlayerV1/proEngine';
import { formatBytes } from '../lib/alphaPlayerV1/exporter';
import type {
  ClipAudioDynamics,
  ClipBorderSettings,
  ClipColorGrade,
  ClipCropSettings,
  ClipItem,
  ClipMaskSettings,
  ClipShadowSettings,
  CustomTrackDef,
  MaskShapeId,
  SpeedCurveId,
  TimelineMarker,
} from '../lib/alphaPlayerV1/types';

/* ── Live RGB Histogram Scope ─────────────────────────────────────────────── */
export const AlphaLiveScopeCanvas: React.FC<{
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  playhead: number;
  revisionKey: string;
}> = ({ canvasRef, playhead, revisionKey }) => {
  const scopeRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const src = canvasRef.current;
    const dst = scopeRef.current;
    if (!src || !dst || src.width === 0 || src.height === 0) return;

    const dctx = dst.getContext('2d');
    if (!dctx) return;

    // Sample downscaled frame for fast 60fps-friendly RGB histogram
    const sw = 96;
    const sh = 54;
    const tmp = document.createElement('canvas');
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    if (!tctx) return;

    try {
      tctx.drawImage(src, 0, 0, sw, sh);
      const data = tctx.getImageData(0, 0, sw, sh).data;
      const bins = 64;
      const rHist = new Uint32Array(bins);
      const gHist = new Uint32Array(bins);
      const bHist = new Uint32Array(bins);
      const lHist = new Uint32Array(bins);

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const l = Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b));
        rHist[r >> 2] += 1;
        gHist[g >> 2] += 1;
        bHist[b >> 2] += 1;
        lHist[l >> 2] += 1;
      }

      let maxVal = 1;
      for (let i = 1; i < bins - 1; i++) {
        if (rHist[i] > maxVal) maxVal = rHist[i];
        if (gHist[i] > maxVal) maxVal = gHist[i];
        if (bHist[i] > maxVal) maxVal = bHist[i];
        if (lHist[i] > maxVal) maxVal = lHist[i];
      }

      const w = dst.width;
      const h = dst.height;
      dctx.clearRect(0, 0, w, h);
      dctx.fillStyle = '#0c0d14';
      dctx.fillRect(0, 0, w, h);

      // Subtle IRE grid lines
      dctx.strokeStyle = 'rgba(255,255,255,0.06)';
      dctx.lineWidth = 1;
      for (const f of [0.25, 0.5, 0.75]) {
        dctx.beginPath();
        dctx.moveTo(w * f, 0);
        dctx.lineTo(w * f, h);
        dctx.stroke();
        dctx.beginPath();
        dctx.moveTo(0, h * f);
        dctx.lineTo(w, h * f);
        dctx.stroke();
      }

      const drawChannel = (arr: Uint32Array, stroke: string, fill: string) => {
        dctx.beginPath();
        dctx.moveTo(0, h);
        for (let i = 0; i < bins; i++) {
          const x = (i / (bins - 1)) * w;
          const norm = Math.min(1, arr[i] / maxVal);
          const y = h - norm * (h - 4);
          dctx.lineTo(x, y);
        }
        dctx.lineTo(w, h);
        dctx.closePath();
        dctx.fillStyle = fill;
        dctx.fill();
        dctx.strokeStyle = stroke;
        dctx.lineWidth = 1;
        dctx.stroke();
      };

      dctx.globalCompositeOperation = 'screen';
      drawChannel(rHist, 'rgba(248,113,113,0.9)', 'rgba(239,68,68,0.22)');
      drawChannel(gHist, 'rgba(74,222,128,0.9)', 'rgba(34,197,94,0.22)');
      drawChannel(bHist, 'rgba(96,165,250,0.9)', 'rgba(59,130,246,0.22)');
      dctx.globalCompositeOperation = 'source-over';
      drawChannel(lHist, 'rgba(248,250,252,0.55)', 'rgba(255,255,255,0.06)');
    } catch {
      // Cross-origin frame taint safely ignored
    }
  }, [canvasRef, playhead, revisionKey]);

  return (
    <div className="flex flex-col gap-1 rounded-md border border-[#2d3040] bg-[#12131b] p-2">
      <div className="flex items-center justify-between text-[10px]">
        <span className="flex items-center gap-1 font-semibold text-[#c4b5fd]">
          <Activity className="h-3 w-3" />
          Escopo RGB ao vivo
        </span>
        <span className="font-mono text-[9px] text-[#7f8498]">Luma / R / G / B</span>
      </div>
      <canvas
        ref={scopeRef}
        width={224}
        height={64}
        className="h-16 w-full rounded border border-[#222431]"
      />
    </div>
  );
};

/* ── Composition Guide Overlay (Preview-Only) ─────────────────────────────── */
export const AlphaCompositionGuidesOverlay: React.FC<{ mode: CompositionGuideMode }> = ({ mode }) => {
  if (mode === 'off') return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {mode === 'thirds' && (
        <>
          <div className="absolute top-0 bottom-0 left-1/3 w-px bg-white/30" />
          <div className="absolute top-0 bottom-0 left-2/3 w-px bg-white/30" />
          <div className="absolute right-0 left-0 top-1/3 h-px bg-white/30" />
          <div className="absolute right-0 left-0 top-2/3 h-px bg-white/30" />
        </>
      )}
      {mode === 'safe' && (
        <>
          <div className="absolute inset-[5%] border border-dashed border-amber-300/45" />
          <div className="absolute inset-[10%] border border-dashed border-cyan-300/45" />
        </>
      )}
      {mode === 'golden' && (
        <>
          <div className="absolute top-0 bottom-0 left-[38.2%] w-px bg-amber-300/40" />
          <div className="absolute top-0 bottom-0 left-[61.8%] w-px bg-amber-300/40" />
          <div className="absolute right-0 left-0 top-[38.2%] h-px bg-amber-300/40" />
          <div className="absolute right-0 left-0 top-[61.8%] h-px bg-amber-300/40" />
          <div className="absolute left-[38.2%] top-[38.2%] h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-300/70" />
          <div className="absolute left-[61.8%] top-[38.2%] h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-300/70" />
          <div className="absolute left-[38.2%] top-[61.8%] h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-300/70" />
          <div className="absolute left-[61.8%] top-[61.8%] h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-300/70" />
        </>
      )}
      {mode === 'crosshair' && (
        <>
          <div className="absolute top-0 bottom-0 left-1/2 w-px bg-cyan-300/50" />
          <div className="absolute right-0 left-0 top-1/2 h-px bg-cyan-300/50" />
          <div className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-300/60" />
        </>
      )}
    </div>
  );
};

/* ── 1-Click Align & PiP Corner Presets ───────────────────────────────────── */
export const AlphaAlignPipBar: React.FC<{
  clip: ClipItem;
  onUpdate: (patch: Partial<ClipItem>) => void;
}> = ({ clip, onUpdate }) => {
  if (clip.kind === 'audio') return null;

  const applyPipCorner = (posX: number, posY: number) => {
    onUpdate({
      scale: 0.34,
      scaleX: 1,
      scaleY: 1,
      posX,
      posY,
      rotation: 0,
      border: { enabled: true, color: '#ffffff', width: 6, radius: 36 },
      shadow: { enabled: true, color: 'rgba(0,0,0,0.72)', blur: 28, offsetX: 0, offsetY: 10 },
    });
  };

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-[#2d3040] bg-[#161720] p-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold text-[#c4b5fd]">Alinhar & Picture-in-Picture</span>
        <div className="flex gap-1">
          <button
            type="button"
            title="Preencher quadro (Cover 100%)"
            onClick={() =>
              onUpdate({ scale: 1, scaleX: 1, scaleY: 1, posX: 0, posY: 0, rotation: 0 })
            }
            className="rounded border border-[#323544] bg-[#222430] p-1 text-[#cbd5e1] hover:border-[#7c5cff] hover:text-white"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Reduzir para miniatura (50%)"
            onClick={() => onUpdate({ scale: 0.5, scaleX: 1, scaleY: 1 })}
            className="rounded border border-[#323544] bg-[#222430] p-1 text-[#cbd5e1] hover:border-[#7c5cff] hover:text-white"
          >
            <Minimize2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-6 gap-1">
        <button
          type="button"
          title="Alinhar à esquerda"
          onClick={() => onUpdate({ posX: -32 })}
          className="flex items-center justify-center rounded border border-[#323544] bg-[#222430] py-1 text-[#cbd5e1] hover:border-[#7c5cff] hover:text-white"
        >
          <AlignStartHorizontal className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Centralizar horizontal"
          onClick={() => onUpdate({ posX: 0 })}
          className="flex items-center justify-center rounded border border-[#323544] bg-[#222430] py-1 text-[#cbd5e1] hover:border-[#7c5cff] hover:text-white"
        >
          <AlignCenterHorizontal className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Alinhar à direita"
          onClick={() => onUpdate({ posX: 32 })}
          className="flex items-center justify-center rounded border border-[#323544] bg-[#222430] py-1 text-[#cbd5e1] hover:border-[#7c5cff] hover:text-white"
        >
          <AlignEndHorizontal className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Alinhar ao topo"
          onClick={() => onUpdate({ posY: -32 })}
          className="flex items-center justify-center rounded border border-[#323544] bg-[#222430] py-1 text-[#cbd5e1] hover:border-[#7c5cff] hover:text-white"
        >
          <AlignStartVertical className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Centralizar vertical"
          onClick={() => onUpdate({ posY: 0 })}
          className="flex items-center justify-center rounded border border-[#323544] bg-[#222430] py-1 text-[#cbd5e1] hover:border-[#7c5cff] hover:text-white"
        >
          <AlignCenterVertical className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Alinhar à base"
          onClick={() => onUpdate({ posY: 32 })}
          className="flex items-center justify-center rounded border border-[#323544] bg-[#222430] py-1 text-[#cbd5e1] hover:border-[#7c5cff] hover:text-white"
        >
          <AlignEndVertical className="h-3 w-3" />
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1">
        {[
          { label: 'PiP ↖', x: -30, y: -28 },
          { label: 'PiP ↗', x: 30, y: -28 },
          { label: 'PiP ↙', x: -30, y: 28 },
          { label: 'PiP ↘', x: 30, y: 28 },
        ].map((pip) => (
          <button
            key={pip.label}
            type="button"
            onClick={() => applyPipCorner(pip.x, pip.y)}
            className="rounded border border-[#323544] bg-[#20222e] py-1 text-[9px] font-medium text-[#d5d7e0] hover:border-[#7c5cff] hover:text-white"
          >
            {pip.label}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ── Speed Ramp Curve Selector ────────────────────────────────────────────── */
export const AlphaSpeedCurvePanel: React.FC<{
  clip: ClipItem;
  onUpdate: (patch: Partial<ClipItem>) => void;
}> = ({ clip, onUpdate }) => {
  const active: SpeedCurveId = clip.speedCurve ?? 'constant';

  const makeSvgPath = (curve: SpeedCurveId): string => {
    const pts: string[] = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      const yVal = evaluateSpeedCurveProgress(u, curve);
      const x = (u * 48).toFixed(1);
      const y = (22 - yVal * 20).toFixed(1);
      pts.push(`${i === 0 ? 'M' : 'L'}${x},${y}`);
    }
    return pts.join(' ');
  };

  return (
    <div className="flex flex-col gap-2 rounded-md border border-[#2d3040] bg-[#161720] p-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-[10px] font-semibold text-[#38bdf8]">
          <Gauge className="h-3 w-3" />
          Curva de Velocidade (Speed Ramp)
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {(Object.keys(SPEED_CURVE_LABELS) as SpeedCurveId[]).map((id) => {
          const isOn = active === id;
          return (
            <button
              key={id}
              type="button"
              title={SPEED_CURVE_LABELS[id].desc}
              onClick={() => onUpdate({ speedCurve: id })}
              className={`flex flex-col items-center gap-0.5 rounded border px-1 py-1 text-[9px] transition-colors ${
                isOn
                  ? 'border-[#38bdf8] bg-[#152836] text-white'
                  : 'border-[#2f313f] bg-[#1f212c] text-[#9ea3b5] hover:text-white'
              }`}
            >
              <svg viewBox="0 0 48 24" className="h-4 w-full">
                <path
                  d={makeSvgPath(id)}
                  fill="none"
                  stroke={isOn ? '#38bdf8' : '#64748b'}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <span className="truncate">{SPEED_CURVE_LABELS[id].label.split(' ')[0]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ── Crop, Mask, Border & Drop Shadow Panel ───────────────────────────────── */
export const AlphaMaskCropPanel: React.FC<{
  clip: ClipItem;
  onUpdate: (patch: Partial<ClipItem>) => void;
}> = ({ clip, onUpdate }) => {
  const crop: ClipCropSettings = clip.crop ? { ...DEFAULT_CROP, ...clip.crop } : { ...DEFAULT_CROP };
  const mask: ClipMaskSettings = clip.mask ? { ...DEFAULT_MASK, ...clip.mask } : { ...DEFAULT_MASK };
  const shadow: ClipShadowSettings = clip.shadow
    ? { ...DEFAULT_SHADOW, ...clip.shadow }
    : { ...DEFAULT_SHADOW };
  const border: ClipBorderSettings = clip.border
    ? { ...DEFAULT_BORDER, ...clip.border }
    : { ...DEFAULT_BORDER };

  const patchCrop = (p: Partial<ClipCropSettings>) => onUpdate({ crop: { ...crop, ...p } });
  const patchMask = (p: Partial<ClipMaskSettings>) => onUpdate({ mask: { ...mask, ...p } });
  const patchShadow = (p: Partial<ClipShadowSettings>) => onUpdate({ shadow: { ...shadow, ...p } });
  const patchBorder = (p: Partial<ClipBorderSettings>) => onUpdate({ border: { ...border, ...p } });

  return (
    <div className="flex flex-col gap-3">
      {/* Quick Mask Presets */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onUpdate({
              mask: { shape: 'circle', feather: 2, invert: false, scale: 0.9, offsetX: 0, offsetY: 0 },
              border: { enabled: true, color: '#ffffff', width: 6, radius: 0 },
            })
          }
          className="rounded border border-[#323544] bg-[#242632] py-1 text-[10px] text-[#e6e8f0] hover:border-[#7c5cff]"
        >
          Moldura Circular
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdate({
              mask: { shape: 'rounded', feather: 0, invert: false, scale: 1.15, offsetX: 0, offsetY: 0 },
              border: { enabled: true, color: '#7c5cff', width: 5, radius: 0 },
            })
          }
          className="rounded border border-[#323544] bg-[#242632] py-1 text-[10px] text-[#e6e8f0] hover:border-[#7c5cff]"
        >
          Card Arredondado
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdate({
              mask: { shape: 'splitLeft', feather: 6, invert: false, scale: 1, offsetX: 0, offsetY: 0 },
            })
          }
          className="rounded border border-[#323544] bg-[#242632] py-1 text-[10px] text-[#e6e8f0] hover:border-[#7c5cff]"
        >
          Split Tela Esq.
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdate({
              crop: { ...DEFAULT_CROP },
              mask: { ...DEFAULT_MASK },
              border: { ...DEFAULT_BORDER },
              shadow: { ...DEFAULT_SHADOW },
            })
          }
          className="rounded border border-[#323544] bg-[#242632] py-1 text-[10px] text-[#cbd5e1] hover:border-[#f87171]"
        >
          Limpar tudo
        </button>
      </div>

      {/* Geometric Mask */}
      <div className="flex flex-col gap-2 rounded-md border border-[#2d3040] bg-[#161720] p-2.5">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#c4b5fd]">
          <Sparkles className="h-3 w-3" />
          Máscara Geométrica
        </span>
        <div className="grid grid-cols-2 gap-1">
          {(Object.keys(MASK_SHAPE_LABELS) as MaskShapeId[]).map((shape) => (
            <button
              key={shape}
              type="button"
              onClick={() => patchMask({ shape })}
              className={`rounded border px-1.5 py-1 text-[10px] transition-colors ${
                mask.shape === shape
                  ? 'border-[#7c5cff] bg-[#2e274b] text-white'
                  : 'border-[#2f313f] bg-[#1f212c] text-[#a3a7b8] hover:text-white'
              }`}
            >
              {MASK_SHAPE_LABELS[shape]}
            </button>
          ))}
        </div>
        {mask.shape !== 'none' && (
          <div className="flex flex-col gap-2 pt-1">
            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-[10px] text-[#9ea3b5]">
                <span>Escala da máscara</span>
                <span className="tabular-nums">{Math.round(mask.scale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={2.0}
                step={0.05}
                value={mask.scale}
                onChange={(e) => patchMask({ scale: Number(e.target.value) })}
                className="accent-[#7c5cff]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-[10px] text-[#9ea3b5]">
                <span>Suavização (Feather)</span>
                <span className="tabular-nums">{mask.feather}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={mask.feather}
                onChange={(e) => patchMask({ feather: Number(e.target.value) })}
                className="accent-[#7c5cff]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-[#9ea3b5]">Desloc. X ({mask.offsetX}%)</span>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={mask.offsetX}
                  onChange={(e) => patchMask({ offsetX: Number(e.target.value) })}
                  className="accent-[#7c5cff]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-[#9ea3b5]">Desloc. Y ({mask.offsetY}%)</span>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={mask.offsetY}
                  onChange={(e) => patchMask({ offsetY: Number(e.target.value) })}
                  className="accent-[#7c5cff]"
                />
              </label>
            </div>
            <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d5d7e0]">
              <span>Inverter máscara (recorte interno)</span>
              <input
                type="checkbox"
                checked={mask.invert}
                onChange={(e) => patchMask({ invert: e.target.checked })}
                className="accent-[#7c5cff]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Edge Crop */}
      <div className="flex flex-col gap-2 rounded-md border border-[#2d3040] bg-[#161720] p-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e6e8f0]">
            <Crop className="h-3 w-3 text-[#38bdf8]" />
            Recorte de Bordas (Crop)
          </span>
          <button
            type="button"
            onClick={() => onUpdate({ crop: { ...DEFAULT_CROP } })}
            className="text-[10px] text-[#9ea3b5] hover:text-white"
          >
            Zerar
          </button>
        </div>
        {(
          [
            { key: 'top', label: 'Topo' },
            { key: 'bottom', label: 'Base' },
            { key: 'left', label: 'Esquerda' },
            { key: 'right', label: 'Direita' },
          ] as const
        ).map((side) => (
          <label key={side.key} className="flex flex-col gap-0.5">
            <div className="flex justify-between text-[10px] text-[#9ea3b5]">
              <span>{side.label}</span>
              <span className="tabular-nums">{crop[side.key]}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={45}
              value={crop[side.key]}
              onChange={(e) => patchCrop({ [side.key]: Number(e.target.value) })}
              className="accent-[#38bdf8]"
            />
          </label>
        ))}
      </div>

      {/* Border & Rounded Corners */}
      <div className="flex flex-col gap-2 rounded-md border border-[#2d3040] bg-[#161720] p-2.5">
        <label className="flex cursor-pointer items-center justify-between">
          <span className="text-[11px] font-semibold text-[#e6e8f0]">Borda & Cantos</span>
          <input
            type="checkbox"
            checked={border.enabled}
            onChange={(e) => patchBorder({ enabled: e.target.checked })}
            className="accent-[#7c5cff]"
          />
        </label>
        {border.enabled && (
          <div className="flex flex-col gap-2 pt-1">
            <label className="flex items-center justify-between text-[10px] text-[#9ea3b5]">
              <span>Cor da borda</span>
              <input
                type="color"
                value={border.color}
                onChange={(e) => patchBorder({ color: e.target.value })}
                className="h-6 w-12 cursor-pointer rounded border border-[#323544] bg-[#14151c]"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px] text-[#9ea3b5]">
                <span>Espessura</span>
                <span className="tabular-nums">{border.width}px</span>
              </div>
              <input
                type="range"
                min={1}
                max={32}
                value={border.width}
                onChange={(e) => patchBorder({ width: Number(e.target.value) })}
                className="accent-[#7c5cff]"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px] text-[#9ea3b5]">
                <span>Raio dos cantos</span>
                <span className="tabular-nums">{border.radius}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={120}
                value={border.radius}
                onChange={(e) => patchBorder({ radius: Number(e.target.value) })}
                className="accent-[#7c5cff]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Drop Shadow */}
      <div className="flex flex-col gap-2 rounded-md border border-[#2d3040] bg-[#161720] p-2.5">
        <label className="flex cursor-pointer items-center justify-between">
          <span className="text-[11px] font-semibold text-[#e6e8f0]">Sombra Projetada</span>
          <input
            type="checkbox"
            checked={shadow.enabled}
            onChange={(e) => patchShadow({ enabled: e.target.checked })}
            className="accent-[#7c5cff]"
          />
        </label>
        {shadow.enabled && (
          <div className="flex flex-col gap-2 pt-1">
            <label className="flex items-center justify-between text-[10px] text-[#9ea3b5]">
              <span>Cor da sombra</span>
              <input
                type="color"
                value={shadow.color.startsWith('#') ? shadow.color : '#000000'}
                onChange={(e) => patchShadow({ color: e.target.value })}
                className="h-6 w-12 cursor-pointer rounded border border-[#323544] bg-[#14151c]"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px] text-[#9ea3b5]">
                <span>Desfoque (Blur)</span>
                <span className="tabular-nums">{shadow.blur}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                value={shadow.blur}
                onChange={(e) => patchShadow({ blur: Number(e.target.value) })}
                className="accent-[#7c5cff]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] text-[#9ea3b5]">Offset X ({shadow.offsetX})</span>
                <input
                  type="range"
                  min={-60}
                  max={60}
                  value={shadow.offsetX}
                  onChange={(e) => patchShadow({ offsetX: Number(e.target.value) })}
                  className="accent-[#7c5cff]"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] text-[#9ea3b5]">Offset Y ({shadow.offsetY})</span>
                <input
                  type="range"
                  min={-60}
                  max={60}
                  value={shadow.offsetY}
                  onChange={(e) => patchShadow({ offsetY: Number(e.target.value) })}
                  className="accent-[#7c5cff]"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ── Pro Color Grading Panel (Split Toning, Fade Blacks, Grain, Exposure) ── */
export const AlphaColorGradePanel: React.FC<{
  clip: ClipItem;
  onUpdate: (patch: Partial<ClipItem>) => void;
}> = ({ clip, onUpdate }) => {
  const g: ClipColorGrade = clip.colorGrade
    ? { ...DEFAULT_COLOR_GRADE, ...clip.colorGrade }
    : { ...DEFAULT_COLOR_GRADE };

  const patch = (p: Partial<ClipColorGrade>) => onUpdate({ colorGrade: { ...g, ...p } });

  return (
    <div className="flex flex-col gap-2.5 rounded-md border border-[#2d3040] bg-[#161720] p-2.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#fbbf24]">
          <Sliders className="h-3 w-3" />
          Color Grading Cinema
        </span>
        <button
          type="button"
          onClick={() => onUpdate({ colorGrade: { ...DEFAULT_COLOR_GRADE } })}
          className="flex items-center gap-1 text-[10px] text-[#9ea3b5] hover:text-white"
        >
          <RotateCcw className="h-2.5 w-2.5" />
          Zerar
        </button>
      </div>

      {/* Look Presets */}
      <div className="grid grid-cols-2 gap-1.5">
        {COLOR_GRADE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onUpdate({ colorGrade: { ...preset.grade } })}
            className="flex items-center gap-1.5 rounded border border-[#323544] bg-[#21232f] px-1.5 py-1 text-left text-[10px] text-[#e6e8f0] hover:border-[#fbbf24]"
          >
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/20"
              style={{ background: preset.swatch }}
            />
            <span className="truncate">{preset.label}</span>
          </button>
        ))}
      </div>

      {(
        [
          { key: 'exposure', label: 'Exposição', min: -50, max: 50, unit: '' },
          { key: 'fadeBlacks', label: 'Desbotar Pretos (Matte)', min: 0, max: 100, unit: '%' },
          { key: 'sharpen', label: 'Nitidez / Microcontraste', min: 0, max: 100, unit: '%' },
          { key: 'filmGrain', label: 'Grão de Filme 35mm', min: 0, max: 100, unit: '%' },
          { key: 'splitAmount', label: 'Intensidade Split Toning', min: 0, max: 100, unit: '%' },
        ] as const
      ).map((row) => (
        <label key={row.key} className="flex flex-col gap-0.5">
          <div className="flex justify-between text-[10px] text-[#9ea3b5]">
            <span>{row.label}</span>
            <span className="tabular-nums">
              {row.key === 'exposure' && g[row.key] > 0 ? `+${g[row.key]}` : g[row.key]}
              {row.unit}
            </span>
          </div>
          <input
            type="range"
            min={row.min}
            max={row.max}
            value={g[row.key]}
            onChange={(e) => patch({ [row.key]: Number(e.target.value) })}
            className="accent-[#fbbf24]"
          />
        </label>
      ))}

      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <label className="flex flex-col gap-1 text-[10px] text-[#9ea3b5]">
          <span>Tom Sombras</span>
          <input
            type="color"
            value={g.shadowsColor}
            onChange={(e) => patch({ shadowsColor: e.target.value })}
            className="h-6 w-full cursor-pointer rounded border border-[#323544] bg-[#14151c]"
          />
        </label>
        <label className="flex flex-col gap-1 text-[10px] text-[#9ea3b5]">
          <span>Tom Realces</span>
          <input
            type="color"
            value={g.highlightsColor}
            onChange={(e) => patch({ highlightsColor: e.target.value })}
            className="h-6 w-full cursor-pointer rounded border border-[#323544] bg-[#14151c]"
          />
        </label>
      </div>
    </div>
  );
};

/* ── Audio Dynamics & Auto-Ducking Panel ──────────────────────────────────── */
export const AlphaAudioDynamicsPanel: React.FC<{
  clip: ClipItem;
  onUpdate: (patch: Partial<ClipItem>) => void;
  onApplyAutoDucking: () => void;
  onRestoreMusicLevels: () => void;
}> = ({ clip, onUpdate, onApplyAutoDucking, onRestoreMusicLevels }) => {
  const dyn: ClipAudioDynamics = clip.audioDynamics
    ? { ...DEFAULT_AUDIO_DYNAMICS, ...clip.audioDynamics }
    : { ...DEFAULT_AUDIO_DYNAMICS };

  const patchDyn = (p: Partial<ClipAudioDynamics>) => onUpdate({ audioDynamics: { ...dyn, ...p } });

  return (
    <div className="flex flex-col gap-2 rounded-md border border-[#2d3040] bg-[#161720] p-2.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#34d399]">
          <Volume2 className="h-3 w-3" />
          Dinâmica de Estúdio
        </span>
        <span className="font-mono text-[10px] text-[#9ea3b5]">
          {linearToDbLabel(clip.muted ? 0 : clip.volume)}
        </span>
      </div>

      <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d5d7e0]">
        <span>Corte de Graves (High-Pass 90Hz)</span>
        <input
          type="checkbox"
          checked={dyn.lowCut}
          onChange={(e) => patchDyn({ lowCut: e.target.checked })}
          className="accent-[#34d399]"
        />
      </label>
      <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d5d7e0]">
        <span>Compressor de Voz (4:1 · -18dB)</span>
        <input
          type="checkbox"
          checked={dyn.compressor}
          onChange={(e) => patchDyn({ compressor: e.target.checked })}
          className="accent-[#34d399]"
        />
      </label>
      <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#d5d7e0]">
        <span>Normalizar Pico (Exportação)</span>
        <input
          type="checkbox"
          checked={dyn.normalize}
          onChange={(e) => patchDyn({ normalize: e.target.checked })}
          className="accent-[#34d399]"
        />
      </label>

      <div className="grid grid-cols-2 gap-1.5 border-t border-[#262834] pt-2">
        <button
          type="button"
          onClick={onApplyAutoDucking}
          className="rounded border border-[#10b981]/40 bg-[#122620] py-1 text-[10px] font-medium text-[#6ee7b7] hover:bg-[#19332b]"
        >
          Auto-Ducking (30%)
        </button>
        <button
          type="button"
          onClick={onRestoreMusicLevels}
          className="rounded border border-[#323544] bg-[#21232f] py-1 text-[10px] text-[#d5d7e0] hover:text-white"
        >
          Restaurar 100%
        </button>
      </div>
    </div>
  );
};

/* ── Timeline Overview Minimap ────────────────────────────────────────────── */
export const AlphaTimelineMinimap: React.FC<{
  clips: ClipItem[];
  totalDuration: number;
  playhead: number;
  markers: TimelineMarker[];
  onSeek: (time: number) => void;
}> = ({ clips, totalDuration, playhead, markers, onSeek }) => {
  const safeDur = Math.max(5, totalDuration);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    onSeek(frac * safeDur);
  };

  return (
    <div
      onClick={handleClick}
      title="Minimapa da linha do tempo — clique para navegar rapidamente"
      className="relative h-5 w-full shrink-0 cursor-pointer overflow-hidden border-b border-[#262834] bg-[#0f1016]"
    >
      {clips.map((c) => {
        const left = (c.start / safeDur) * 100;
        const width = Math.max(0.8, (c.duration / safeDur) * 100);
        const top =
          c.kind === 'text' ? '10%' : c.kind === 'sticker' ? '32%' : c.kind === 'audio' ? '74%' : '52%';
        return (
          <div
            key={c.id}
            style={{
              left: `${left}%`,
              width: `${width}%`,
              top,
              backgroundColor: c.color || '#7c5cff',
            }}
            className="pointer-events-none absolute h-[3px] rounded-full opacity-80"
          />
        );
      })}
      {markers.map((m) => (
        <div
          key={m.id}
          style={{ left: `${(m.time / safeDur) * 100}%`, backgroundColor: m.color || '#fbbf24' }}
          className="pointer-events-none absolute top-0 h-1.5 w-[2px]"
        />
      ))}
      <div
        style={{ left: `${Math.min(100, (playhead / safeDur) * 100)}%` }}
        className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-[#ff5f7a]"
      />
    </div>
  );
};

/* ── Project Diagnostics & Chapters Modal (V1.007474) ─────────────────────── */
export const AlphaProjectDiagnosticsModal: React.FC<{
  projectName: string;
  aspectRatio: string;
  fps: number;
  totalDuration: number;
  clips: ClipItem[];
  extraTracks: CustomTrackDef[];
  markers: TimelineMarker[];
  estimatedBytes: number;
  onNotify: (msg: string) => void;
  onClose: () => void;
}> = ({
  projectName,
  aspectRatio,
  fps,
  totalDuration,
  clips,
  extraTracks,
  markers,
  estimatedBytes,
  onNotify,
  onClose,
}) => {
  const stats = analyzeProjectDiagnostics(clips);

  const copyChapters = async () => {
    const txt = formatMarkersAsYouTubeChapters(markers);
    try {
      await navigator.clipboard.writeText(txt);
      onNotify('Capítulos YouTube copiados!');
    } catch {
      onNotify('Não foi possível copiar automaticamente');
    }
  };

  const downloadCsv = () => {
    const csv = formatMarkersAsCsv(markers);
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.trim() || 'marcadores'}-capitulos.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Marcadores exportados em CSV');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#323544] bg-[#181922] text-[#f1f2f6] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#2a2c38] px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#34d399]" />
            <div>
              <h3 className="text-sm font-semibold">Diagnóstico do Projeto</h3>
              <p className="text-[10px] text-[#9ea3b5]">{ALPHA_PLAYER_FULL_NAME}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar diagnóstico"
            className="rounded p-1 text-[#9ea3b5] hover:bg-[#252734] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-3 overflow-y-auto p-4 text-xs">
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Projeto', value: projectName || 'Sem título' },
              { label: 'Formato / FPS', value: `${aspectRatio} · ${fps} fps` },
              { label: 'Duração total', value: `${totalDuration.toFixed(1)}s` },
              { label: 'Tamanho estimado (MP4)', value: formatBytes(estimatedBytes) },
              { label: 'Clipes totais', value: String(stats.totalClips) },
              { label: 'Camadas totais', value: String(4 + extraTracks.length) },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-[#2a2c38] bg-[#12131a] p-2.5">
                <p className="text-[10px] text-[#8e92a6]">{item.label}</p>
                <p className="mt-0.5 truncate font-semibold text-white">{item.value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-[#2a2c38] bg-[#12131a] p-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-[#c4b5fd]">
              Processamento ativo na linha do tempo
            </p>
            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <span className="flex items-center justify-between rounded bg-[#1d1f2b] px-2 py-1">
                <span className="text-[#9ea3b5]">FX</span>
                <strong className="text-[#fbbf24]">{stats.fxClips}</strong>
              </span>
              <span className="flex items-center justify-between rounded bg-[#1d1f2b] px-2 py-1">
                <span className="text-[#9ea3b5]">Máscara/Crop</span>
                <strong className="text-[#c4b5fd]">{stats.maskedClips}</strong>
              </span>
              <span className="flex items-center justify-between rounded bg-[#1d1f2b] px-2 py-1">
                <span className="text-[#9ea3b5]">Color Grade</span>
                <strong className="text-[#fb923c]">{stats.gradedClips}</strong>
              </span>
              <span className="flex items-center justify-between rounded bg-[#1d1f2b] px-2 py-1">
                <span className="text-[#9ea3b5]">Keyframes</span>
                <strong className="text-[#38bdf8]">{stats.keyframedClips}</strong>
              </span>
              <span className="flex items-center justify-between rounded bg-[#1d1f2b] px-2 py-1">
                <span className="text-[#9ea3b5]">Speed Ramp</span>
                <strong className="text-[#818cf8]">{stats.speedCurvedClips}</strong>
              </span>
              <span className="flex items-center justify-between rounded bg-[#1d1f2b] px-2 py-1">
                <span className="text-[#9ea3b5]">Áudio Pro</span>
                <strong className="text-[#34d399]">{stats.audioProcessedClips}</strong>
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-[#2a2c38] bg-[#12131a] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-white">
                Capítulos & Marcadores ({markers.length})
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void copyChapters()}
                  className="flex items-center gap-1 rounded border border-[#7c5cff]/50 bg-[#2e274b] px-2 py-1 text-[10px] font-medium text-[#ddd6fe] hover:bg-[#3f3666]"
                >
                  <Copy className="h-3 w-3" />
                  Copiar YouTube
                </button>
                <button
                  type="button"
                  onClick={downloadCsv}
                  className="flex items-center gap-1 rounded border border-[#323544] bg-[#21232f] px-2 py-1 text-[10px] text-[#e6e8f0] hover:bg-[#2a2c38]"
                >
                  <Download className="h-3 w-3" />
                  CSV
                </button>
              </div>
            </div>
            <pre className="max-h-28 overflow-y-auto rounded bg-[#0c0d13] p-2 font-mono text-[10px] text-[#cbd5e1]">
              {formatMarkersAsYouTubeChapters(markers)}
            </pre>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>
              Exportação MP4 inclui automaticamente metadados de autoria e vinheta final de 3s.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
