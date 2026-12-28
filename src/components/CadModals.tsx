import React, { useEffect, useRef, useState } from 'react';
import { Download, Grid2X2, Printer, RotateCw, Type, X } from 'lucide-react';
import {
  type PlotSheetOptions,
  renderPlotSheetCanvas,
  triggerDownload,
} from '../lib/cad/dxfExporter';
import { fitViewportToBounds, renderCadCanvas } from '../lib/cad/renderer';
import { computeExtents } from '../lib/cad/geometry';
import { type CadDocument } from '../lib/cad/types';

export interface ArrayModalParams {
  mode: 'rect' | 'polar';
  rows: number;
  cols: number;
  rowSpacing: number;
  colSpacing: number;
  count: number;
  totalAngleDeg: number;
  centerX: number;
  centerY: number;
}

interface CadArrayModalProps {
  units: string;
  selectedCount: number;
  defaultCenter: { x: number; y: number };
  defaultSpacing: number;
  onApply: (params: ArrayModalParams) => void;
  onClose: () => void;
}

export function CadArrayModal({
  units,
  selectedCount,
  defaultCenter,
  defaultSpacing,
  onApply,
  onClose,
}: CadArrayModalProps) {
  const [mode, setMode] = useState<'rect' | 'polar'>('rect');
  const [rows, setRows] = useState(2);
  const [cols, setCols] = useState(3);
  const [rowSpacing, setRowSpacing] = useState(defaultSpacing);
  const [colSpacing, setColSpacing] = useState(defaultSpacing);
  const [count, setCount] = useState(6);
  const [totalAngleDeg, setTotalAngleDeg] = useState(360);
  const [centerX, setCenterX] = useState(Number(defaultCenter.x.toFixed(2)));
  const [centerY, setCenterY] = useState(Number(defaultCenter.y.toFixed(2)));

  const totalCopies =
    mode === 'rect'
      ? Math.max(0, Math.min(20, rows) * Math.min(20, cols) - 1) * selectedCount
      : Math.max(0, Math.min(64, count) - 1) * selectedCount;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md rounded-lg border border-white/15 bg-[#121822] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 font-semibold text-xs">
            <Grid2X2 className="h-4 w-4 text-sky-400" />
            <span>Matriz (ARRAY) — {selectedCount} entidade(s)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded bg-black/30 border border-white/10">
            <button
              type="button"
              onClick={() => setMode('rect')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded font-medium transition-colors ${
                mode === 'rect'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Grid2X2 className="h-3.5 w-3.5" />
              Retangular
            </button>
            <button
              type="button"
              onClick={() => setMode('polar')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded font-medium transition-colors ${
                mode === 'polar'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <RotateCw className="h-3.5 w-3.5" />
              Polar
            </button>
          </div>

          {mode === 'rect' ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[10.5px] text-slate-400">Linhas (1–20)</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={rows}
                  onChange={(e) => setRows(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums focus:outline-none focus:border-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] text-slate-400">Colunas (1–20)</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={cols}
                  onChange={(e) => setCols(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums focus:outline-none focus:border-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] text-slate-400">Espaço ΔX ({units})</span>
                <input
                  type="number"
                  step="any"
                  value={colSpacing}
                  onChange={(e) => setColSpacing(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums focus:outline-none focus:border-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] text-slate-400">Espaço ΔY ({units})</span>
                <input
                  type="number"
                  step="any"
                  value={rowSpacing}
                  onChange={(e) => setRowSpacing(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums focus:outline-none focus:border-sky-400"
                />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[10.5px] text-slate-400">Total de itens (2–64)</span>
                <input
                  type="number"
                  min={2}
                  max={64}
                  value={count}
                  onChange={(e) => setCount(Math.max(2, Math.min(64, Number(e.target.value) || 2)))}
                  className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums focus:outline-none focus:border-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] text-slate-400">Ângulo total (°)</span>
                <input
                  type="number"
                  min={1}
                  max={360}
                  step="any"
                  value={totalAngleDeg}
                  onChange={(e) =>
                    setTotalAngleDeg(Math.max(1, Math.min(360, Number(e.target.value) || 360)))
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums focus:outline-none focus:border-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] text-slate-400">Centro X ({units})</span>
                <input
                  type="number"
                  step="any"
                  value={centerX}
                  onChange={(e) => setCenterX(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums focus:outline-none focus:border-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10.5px] text-slate-400">Centro Y ({units})</span>
                <input
                  type="number"
                  step="any"
                  value={centerY}
                  onChange={(e) => setCenterY(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums focus:outline-none focus:border-sky-400"
                />
              </label>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <span className="text-[10.5px] font-mono text-slate-400 tabular-nums">
              Serão criadas {totalCopies} cópia(s)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded border border-white/10 text-slate-300 hover:bg-white/5"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={totalCopies === 0}
                onClick={() =>
                  onApply({
                    mode,
                    rows,
                    cols,
                    rowSpacing,
                    colSpacing,
                    count,
                    totalAngleDeg,
                    centerX,
                    centerY,
                  })
                }
                className="px-3 py-1.5 rounded bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 disabled:opacity-40"
              >
                Aplicar matriz
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CadPlotModalProps {
  doc: CadDocument;
  onExported: (filename: string) => void;
  onClose: () => void;
}

export function CadPlotModal({ doc, onExported, onClose }: CadPlotModalProps) {
  const [opts, setOpts] = useState<PlotSheetOptions>({
    paper: 'A3',
    orientation: 'landscape',
    monochrome: true,
    showGrid: false,
    title: doc.name,
    author: 'WikiDesktop CAD Studio',
    scale: 'AUTO',
    sheet: '01/01',
    revision: 'R00',
  });
  const previewRef = useRef<HTMLCanvasElement | null>(null);

  const renderPlot = (target: HTMLCanvasElement, scaleFactor = 1) => {
    const ext = computeExtents(
      doc.entities.filter((e) => {
        const l = doc.layers.find((ly) => ly.name === e.layer);
        return !l || (l.visible && !l.frozen);
      })
    );
    renderPlotSheetCanvas(
      target,
      doc,
      opts,
      (ctx, innerW, innerH, monochrome, showGrid) => {
        const vp = fitViewportToBounds(ext, innerW, innerH * 0.9, doc.units);
        vp.centerY -= (innerH * 0.06) / vp.zoom;
        renderCadCanvas(ctx, {
          width: innerW,
          height: innerH,
          viewport: vp,
          entities: doc.entities,
          layers: doc.layers,
          selectedIds: new Set(),
          hoveredId: null,
          units: doc.units,
          showGrid,
          isLightCanvas: true,
          snapCandidate: null,
          cursorWorld: null,
          showCrosshair: false,
          selectionBox: null,
          previewEntity: null,
          measureSegment: null,
          monochrome,
          showRulers: false,
          showMinimap: false,
        });
      }
    );
    void scaleFactor;
  };

  useEffect(() => {
    const c = previewRef.current;
    if (!c) return;
    renderPlot(c, 1);
  });

  const handleDownload = () => {
    const offscreen = document.createElement('canvas');
    renderPlot(offscreen, 1);
    offscreen.toBlob((blob) => {
      if (!blob) return;
      const filename = `${doc.name}_ABNT_${opts.paper}.png`;
      triggerDownload(blob, filename, 'image/png');
      onExported(filename);
    }, 'image/png');
  };

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4">
      <div className="flex flex-col md:flex-row w-full max-w-4xl max-h-[90%] rounded-lg border border-white/15 bg-[#121822] text-slate-100 shadow-2xl overflow-hidden">
        {/* Preview */}
        <div className="flex-1 flex flex-col items-center justify-center bg-[#0b0f15] p-4 min-h-[260px] overflow-auto">
          <canvas
            ref={previewRef}
            className="max-w-full max-h-[68vh] w-auto h-auto shadow-2xl border border-slate-500/40 bg-white"
          />
        </div>

        {/* Settings */}
        <div className="w-full md:w-72 shrink-0 flex flex-col border-t md:border-t-0 md:border-l border-white/10 bg-[#121822]">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
            <div className="flex items-center gap-2 font-semibold text-xs">
              <Printer className="h-4 w-4 text-sky-400" />
              <span>Prancha ABNT (Plot)</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider">Folha</span>
                <select
                  value={opts.paper}
                  onChange={(e) =>
                    setOpts((o) => ({ ...o, paper: e.target.value as PlotSheetOptions['paper'] }))
                  }
                  className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 text-xs focus:outline-none focus:border-sky-400"
                >
                  <option value="A4">A4</option>
                  <option value="A3">A3</option>
                  <option value="A2">A2</option>
                  <option value="A1">A1</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                  Orientação
                </span>
                <select
                  value={opts.orientation}
                  onChange={(e) =>
                    setOpts((o) => ({
                      ...o,
                      orientation: e.target.value as PlotSheetOptions['orientation'],
                    }))
                  }
                  className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 text-xs focus:outline-none focus:border-sky-400"
                >
                  <option value="landscape">Paisagem</option>
                  <option value="portrait">Retrato</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                Título do Projeto
              </span>
              <input
                type="text"
                value={opts.title}
                onChange={(e) => setOpts((o) => ({ ...o, title: e.target.value }))}
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 focus:outline-none focus:border-sky-400"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                Responsável
              </span>
              <input
                type="text"
                value={opts.author}
                onChange={(e) => setOpts((o) => ({ ...o, author: e.target.value }))}
                className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 focus:outline-none focus:border-sky-400"
              />
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider">Escala</span>
                <input
                  type="text"
                  value={opts.scale}
                  onChange={(e) => setOpts((o) => ({ ...o, scale: e.target.value }))}
                  className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono text-[11px] focus:outline-none focus:border-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider">Folha</span>
                <input
                  type="text"
                  value={opts.sheet}
                  onChange={(e) => setOpts((o) => ({ ...o, sheet: e.target.value }))}
                  className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono text-[11px] focus:outline-none focus:border-sky-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider">Rev.</span>
                <input
                  type="text"
                  value={opts.revision}
                  onChange={(e) => setOpts((o) => ({ ...o, revision: e.target.value }))}
                  className="w-full px-2 py-1.5 rounded bg-black/35 border border-white/10 font-mono text-[11px] focus:outline-none focus:border-sky-400"
                />
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={opts.monochrome}
                  onChange={(e) => setOpts((o) => ({ ...o, monochrome: e.target.checked }))}
                  className="accent-sky-500"
                />
                <span className="text-[11px] text-slate-300">Monocromático (CTB)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={opts.showGrid}
                  onChange={(e) => setOpts((o) => ({ ...o, showGrid: e.target.checked }))}
                  className="accent-sky-500"
                />
                <span className="text-[11px] text-slate-300">Exibir grade de fundo</span>
              </label>
            </div>
          </div>

          <div className="p-3 border-t border-white/10 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded border border-white/10 text-slate-300 hover:bg-white/5"
            >
              Fechar
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CadTextModalProps {
  value: string;
  height: number;
  units: string;
  onChangeValue: (v: string) => void;
  onChangeHeight: (h: number) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export function CadTextModal({
  value,
  height,
  units,
  onChangeValue,
  onChangeHeight,
  onConfirm,
  onClose,
}: CadTextModalProps) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm();
        }}
        className="w-full max-w-sm rounded-lg border border-white/15 bg-[#121822] text-slate-100 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 font-semibold text-xs">
            <Type className="h-4 w-4 text-sky-400" />
            <span>Inserir Anotação</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4 space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="text-[10.5px] text-slate-400">Texto</span>
            <input
              type="text"
              autoFocus
              value={value}
              onChange={(e) => onChangeValue(e.target.value)}
              placeholder="Ex.: SALA DE ESTAR · 28,4 m²"
              className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 focus:outline-none focus:border-sky-400"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10.5px] text-slate-400">Altura da fonte ({units})</span>
            <input
              type="number"
              min={0.05}
              step="any"
              value={height}
              onChange={(e) => onChangeHeight(Math.max(0.05, Number(e.target.value) || 0.25))}
              className="w-full px-2.5 py-1.5 rounded bg-black/35 border border-white/10 font-mono tabular-nums focus:outline-none focus:border-sky-400"
            />
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded border border-white/10 text-slate-300 hover:bg-white/5"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!value.trim()}
              className="px-3 py-1.5 rounded bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 disabled:opacity-40"
            >
              Inserir
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
