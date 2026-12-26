import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Circle,
  Copy,
  Diamond,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  Grid,
  Lock,
  Minus,
  MousePointer2,
  Redo2,
  Shapes,
  Square,
  StickyNote,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  createShape,
  createStarterDraw,
  DRAW_SHAPE_LABELS,
  exportDrawAsFodg,
  exportDrawAsJson,
  exportDrawAsPng,
  exportDrawAsSvg,
  importDrawFile,
  loadStoredDraws,
  makeDrawId,
  saveStoredDraws,
  type DrawDocument,
  type DrawShape,
  type DrawShapeKind,
} from '../lib/drawCodec';

interface DrawEditorWindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

type DrawTool = 'select' | DrawShapeKind;

const TOOL_ITEMS: Array<{ id: DrawTool; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'select', label: 'Selecionar', icon: MousePointer2 },
  { id: 'rect', label: 'Retângulo', icon: Square },
  { id: 'roundrect', label: 'Arredondado', icon: Square },
  { id: 'ellipse', label: 'Elipse', icon: Circle },
  { id: 'diamond', label: 'Losango', icon: Diamond },
  { id: 'triangle', label: 'Triângulo', icon: Triangle },
  { id: 'line', label: 'Linha', icon: Minus },
  { id: 'arrow', label: 'Seta', icon: ArrowRight },
  { id: 'text', label: 'Texto', icon: Type },
  { id: 'note', label: 'Nota', icon: StickyNote },
];

export function DrawEditorWindow({ onDirtyChange }: DrawEditorWindowProps) {
  const [docs, setDocs] = useState<DrawDocument[]>(() => loadStoredDraws());
  const [activeDocId, setActiveDocId] = useState<string>(() => loadStoredDraws()[0]?.id ?? '');
  const [tool, setTool] = useState<DrawTool>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const [historyPast, setHistoryPast] = useState<DrawShape[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<DrawShape[][]>([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const dragRef = useRef<{
    mode: 'move' | 'resize';
    shapeId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) ?? docs[0],
    [docs, activeDocId]
  );

  const selectedShape = useMemo(
    () => activeDoc?.shapes.find((s) => s.id === selectedId) ?? null,
    [activeDoc, selectedId]
  );

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    saveStoredDraws(docs);
  }, [docs]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const snap = useCallback(
    (v: number) => (activeDoc?.gridSnap ? Math.round(v / 10) * 10 : Math.round(v)),
    [activeDoc?.gridSnap]
  );

  const commitShapes = useCallback(
    (nextShapes: DrawShape[], recordHistory = true) => {
      if (!activeDoc) return;
      if (recordHistory) {
        setHistoryPast((prev) => [...prev.slice(-24), activeDoc.shapes]);
        setHistoryFuture([]);
      }
      onDirtyChange?.(true);
      setDocs((prev) =>
        prev.map((d) =>
          d.id === activeDoc.id
            ? { ...d, shapes: nextShapes, updatedAt: new Date().toISOString() }
            : d
        )
      );
      window.setTimeout(() => onDirtyChange?.(false), 180);
    },
    [activeDoc, onDirtyChange]
  );

  const updateShape = useCallback(
    (id: string, patch: Partial<DrawShape>, recordHistory = true) => {
      if (!activeDoc) return;
      commitShapes(
        activeDoc.shapes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        recordHistory
      );
    },
    [activeDoc, commitShapes]
  );

  const handleUndo = useCallback(() => {
    if (!activeDoc || historyPast.length === 0) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [activeDoc.shapes, ...f.slice(0, 24)]);
    commitShapes(prev, false);
  }, [activeDoc, historyPast, commitShapes]);

  const handleRedo = useCallback(() => {
    if (!activeDoc || historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p.slice(-24), activeDoc.shapes]);
    commitShapes(next, false);
  }, [activeDoc, historyFuture, commitShapes]);

  const handleDuplicate = useCallback(() => {
    if (!activeDoc || !selectedShape) return;
    const copy: DrawShape = {
      ...selectedShape,
      id: makeDrawId('shp'),
      x: selectedShape.x + 20,
      y: selectedShape.y + 20,
      locked: false,
    };
    commitShapes([...activeDoc.shapes, copy]);
    setSelectedId(copy.id);
  }, [activeDoc, selectedShape, commitShapes]);

  const handleDelete = useCallback(() => {
    if (!activeDoc || !selectedId) return;
    commitShapes(activeDoc.shapes.filter((s) => s.id !== selectedId));
    setSelectedId(null);
  }, [activeDoc, selectedId, commitShapes]);

  const handleBringFront = () => {
    if (!activeDoc || !selectedId) return;
    const target = activeDoc.shapes.find((s) => s.id === selectedId);
    if (!target) return;
    commitShapes([...activeDoc.shapes.filter((s) => s.id !== selectedId), target]);
  };

  const handleSendBack = () => {
    if (!activeDoc || !selectedId) return;
    const target = activeDoc.shapes.find((s) => s.id === selectedId);
    if (!target) return;
    commitShapes([target, ...activeDoc.shapes.filter((s) => s.id !== selectedId)]);
  };

  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!activeDoc) return;
    if (tool === 'select') {
      if (e.target === e.currentTarget) setSelectedId(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = zoom / 100;
    const x = snap((e.clientX - rect.left) / scale - 60);
    const y = snap((e.clientY - rect.top) / scale - 30);
    const shape = createShape(tool, Math.max(10, x), Math.max(10, y));
    commitShapes([...activeDoc.shapes, shape]);
    setSelectedId(shape.id);
    setTool('select');
  };

  const startDrag = (
    e: React.MouseEvent,
    shape: DrawShape,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    setSelectedId(shape.id);
    if (shape.locked) return;
    dragRef.current = {
      mode,
      shapeId: shape.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: shape.x,
      origY: shape.y,
      origW: shape.w,
      origH: shape.h,
    };
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag || !activeDoc) return;
      const scale = zoom / 100;
      const dx = (e.clientX - drag.startX) / scale;
      const dy = (e.clientY - drag.startY) / scale;
      setDocs((prev) =>
        prev.map((d) => {
          if (d.id !== activeDoc.id) return d;
          return {
            ...d,
            shapes: d.shapes.map((s) => {
              if (s.id !== drag.shapeId) return s;
              if (drag.mode === 'move') {
                return { ...s, x: snap(drag.origX + dx), y: snap(drag.origY + dy) };
              }
              if (s.kind === 'line' || s.kind === 'arrow') {
                return { ...s, w: snap(drag.origW + dx), h: snap(drag.origH + dy) };
              }
              return {
                ...s,
                w: Math.max(24, snap(drag.origW + dx)),
                h: Math.max(20, snap(drag.origH + dy)),
              };
            }),
          };
        })
      );
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [activeDoc, zoom, snap]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') {
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      handleUndo();
    } else if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      handleRedo();
    } else if (mod && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      handleDuplicate();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selectedId) {
        e.preventDefault();
        handleDelete();
      }
    } else if (e.key === 'Escape') {
      setTool('select');
      setSelectedId(null);
    } else if (selectedShape && !selectedShape.locked) {
      const step = e.shiftKey ? 10 : 2;
      if (e.key === 'ArrowLeft') updateShape(selectedShape.id, { x: selectedShape.x - step }, false);
      if (e.key === 'ArrowRight') updateShape(selectedShape.id, { x: selectedShape.x + step }, false);
      if (e.key === 'ArrowUp') updateShape(selectedShape.id, { y: selectedShape.y - step }, false);
      if (e.key === 'ArrowDown') updateShape(selectedShape.id, { y: selectedShape.y + step }, false);
    }
  };

  const handleNew = () => {
    const next = createStarterDraw(`Diagrama ${docs.length + 1}`);
    setDocs((prev) => [next, ...prev]);
    setActiveDocId(next.id);
    setSelectedId(null);
    setHistoryPast([]);
    setHistoryFuture([]);
    flash('ok', 'Novo diagrama criado.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imported = await importDrawFile(file);
      setDocs((prev) => [imported, ...prev]);
      setActiveDocId(imported.id);
      setSelectedId(null);
      flash('ok', `Importado: ${file.name}`);
    } catch {
      flash('err', 'Arquivo JSON de diagrama inválido.');
    }
  };

  if (!activeDoc) return null;

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="relative flex h-full w-full flex-col overflow-hidden bg-slate-100 text-slate-900 outline-none dark:bg-slate-950 dark:text-slate-100"
    >
      <input
        ref={importRef}
        type="file"
        accept=".json"
        className="hidden"
        onChange={handleImport}
      />

      {/* Top Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-yellow-500 text-slate-950 shadow-sm">
            <Shapes className="h-4 w-4" />
          </div>
          <div>
            <input
              type="text"
              value={activeDoc.title}
              onChange={(e) =>
                setDocs((prev) =>
                  prev.map((d) => (d.id === activeDoc.id ? { ...d, title: e.target.value } : d))
                )
              }
              aria-label="Título do diagrama"
              className="w-48 rounded border border-transparent bg-transparent px-1 py-0.5 text-sm font-semibold hover:border-slate-300 focus:border-amber-500 focus:outline-none dark:hover:border-slate-700"
            />
            <div className="px-1 text-[10px] text-slate-500">
              LibreOffice Draw · {activeDoc.shapes.length} objetos
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 text-[11px]">
          <button type="button" onClick={handleNew} className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
            <FilePlus2 className="h-3.5 w-3.5 text-amber-600" />
            Novo
          </button>
          <button type="button" onClick={() => importRef.current?.click()} className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
            <Upload className="h-3.5 w-3.5" />
            Abrir
          </button>
          <button type="button" onClick={handleUndo} disabled={historyPast.length === 0} title="Desfazer" className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700">
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={handleRedo} disabled={historyFuture.length === 0} title="Refazer" className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700">
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              setDocs((prev) =>
                prev.map((d) => (d.id === activeDoc.id ? { ...d, gridSnap: !d.gridSnap } : d))
              )
            }
            className={`inline-flex h-7 items-center gap-1 rounded border px-2 ${
              activeDoc.gridSnap
                ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            Grade
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.max(50, z - 10))} className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 dark:border-slate-700">
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center font-mono-wiki">{zoom}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(200, z + 10))} className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 dark:border-slate-700">
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded bg-amber-600 px-2.5 font-semibold text-white hover:bg-amber-500"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar
            </button>
            {exportOpen && (
              <div
                className="absolute right-0 z-40 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                onMouseLeave={() => setExportOpen(false)}
              >
                <button type="button" onClick={() => { exportDrawAsFodg(activeDoc); setExportOpen(false); flash('ok', 'Exportado para LibreOffice Draw (.fodg).'); }} className="flex w-full rounded px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                  Draw (.fodg)
                </button>
                <button type="button" onClick={() => { exportDrawAsSvg(activeDoc); setExportOpen(false); flash('ok', 'Exportado em SVG.'); }} className="flex w-full rounded px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                  Vetor (.svg)
                </button>
                <button type="button" onClick={() => { exportDrawAsPng(activeDoc); setExportOpen(false); flash('ok', 'Exportado em PNG.'); }} className="flex w-full rounded px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                  Imagem (.png)
                </button>
                <button type="button" onClick={() => { exportDrawAsJson(activeDoc); setExportOpen(false); flash('ok', 'Exportado em JSON.'); }} className="flex w-full rounded px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
                  JSON (.json)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Tools Palette */}
        <aside className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-slate-200 bg-white py-2 dark:border-slate-800 dark:bg-slate-900">
          {TOOL_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              title={label}
              onClick={() => setTool(id)}
              className={`flex h-9 w-9 items-center justify-center rounded transition-colors ${
                tool === id
                  ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-400 dark:bg-amber-500/20 dark:text-amber-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </aside>

        {/* SVG Canvas */}
        <main className="flex-1 overflow-auto bg-slate-200/70 p-6 dark:bg-slate-950">
          <div
            className="mx-auto origin-top-left shadow-lg"
            style={{
              width: activeDoc.width * (zoom / 100),
              height: activeDoc.height * (zoom / 100),
            }}
          >
            <svg
              width={activeDoc.width}
              height={activeDoc.height}
              viewBox={`0 0 ${activeDoc.width} ${activeDoc.height}`}
              onClick={handleCanvasClick}
              style={{
                transform: `scale(${zoom / 100})`,
                transformOrigin: 'top left',
                backgroundColor: activeDoc.background,
                cursor: tool === 'select' ? 'default' : 'crosshair',
              }}
              className="border border-slate-300 dark:border-slate-700"
            >
              <defs>
                <pattern id="draw-grid-pattern" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e2e8f0" strokeWidth="0.8" />
                </pattern>
                <marker id="draw-canvas-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#0f172a" />
                </marker>
              </defs>
              {activeDoc.gridSnap && <rect width="100%" height="100%" fill="url(#draw-grid-pattern)" />}

              {activeDoc.shapes
                .filter((s) => s.visible)
                .map((s) => {
                  const isSel = s.id === selectedId;
                  const cx = s.x + s.w / 2;
                  const cy = s.y + s.h / 2;
                  const dash = s.dashed ? '7 4' : undefined;
                  return (
                    <g
                      key={s.id}
                      opacity={s.opacity}
                      onMouseDown={(e) => startDrag(e, s, 'move')}
                      style={{ cursor: s.locked ? 'not-allowed' : 'move' }}
                    >
                      {(s.kind === 'rect' || s.kind === 'note') && (
                        <rect
                          x={s.x}
                          y={s.y}
                          width={s.w}
                          height={s.h}
                          rx={s.kind === 'note' ? 3 : 4}
                          fill={s.fill}
                          stroke={isSel ? '#2563eb' : s.stroke}
                          strokeWidth={isSel ? s.strokeWidth + 1 : s.strokeWidth}
                          strokeDasharray={dash}
                        />
                      )}
                      {s.kind === 'roundrect' && (
                        <rect
                          x={s.x}
                          y={s.y}
                          width={s.w}
                          height={s.h}
                          rx={Math.min(s.h / 2, 22)}
                          fill={s.fill}
                          stroke={isSel ? '#2563eb' : s.stroke}
                          strokeWidth={isSel ? s.strokeWidth + 1 : s.strokeWidth}
                          strokeDasharray={dash}
                        />
                      )}
                      {s.kind === 'ellipse' && (
                        <ellipse
                          cx={cx}
                          cy={cy}
                          rx={s.w / 2}
                          ry={s.h / 2}
                          fill={s.fill}
                          stroke={isSel ? '#2563eb' : s.stroke}
                          strokeWidth={isSel ? s.strokeWidth + 1 : s.strokeWidth}
                          strokeDasharray={dash}
                        />
                      )}
                      {s.kind === 'diamond' && (
                        <polygon
                          points={`${cx},${s.y} ${s.x + s.w},${cy} ${cx},${s.y + s.h} ${s.x},${cy}`}
                          fill={s.fill}
                          stroke={isSel ? '#2563eb' : s.stroke}
                          strokeWidth={isSel ? s.strokeWidth + 1 : s.strokeWidth}
                          strokeDasharray={dash}
                        />
                      )}
                      {s.kind === 'triangle' && (
                        <polygon
                          points={`${cx},${s.y} ${s.x + s.w},${s.y + s.h} ${s.x},${s.y + s.h}`}
                          fill={s.fill}
                          stroke={isSel ? '#2563eb' : s.stroke}
                          strokeWidth={isSel ? s.strokeWidth + 1 : s.strokeWidth}
                          strokeDasharray={dash}
                        />
                      )}
                      {(s.kind === 'line' || s.kind === 'arrow') && (
                        <line
                          x1={s.x}
                          y1={s.y}
                          x2={s.x + s.w}
                          y2={s.y + s.h}
                          stroke={isSel ? '#2563eb' : s.stroke}
                          strokeWidth={Math.max(2, s.strokeWidth)}
                          strokeDasharray={dash}
                          markerEnd={s.kind === 'arrow' ? 'url(#draw-canvas-arrow)' : undefined}
                        />
                      )}
                      {s.kind === 'text' ? (
                        <text x={s.x} y={s.y + s.fontSize} fill={s.textColor} fontSize={s.fontSize} fontFamily="Arial, sans-serif">
                          {s.label}
                        </text>
                      ) : (
                        s.label && (
                          <text
                            x={cx}
                            y={cy}
                            fill={s.textColor}
                            fontSize={s.fontSize}
                            fontFamily="Arial, sans-serif"
                            textAnchor="middle"
                            dominantBaseline="central"
                          >
                            {s.label}
                          </text>
                        )
                      )}

                      {isSel && !s.locked && (
                        <rect
                          x={s.x + s.w - 5}
                          y={s.y + s.h - 5}
                          width={10}
                          height={10}
                          fill="#2563eb"
                          stroke="#ffffff"
                          strokeWidth={1.5}
                          onMouseDown={(e) => startDrag(e, s, 'resize')}
                          style={{ cursor: 'nwse-resize' }}
                        />
                      )}
                    </g>
                  );
                })}
            </svg>
          </div>
        </main>

        {/* Right Inspector & Layers */}
        <aside className="flex w-64 shrink-0 flex-col border-l border-slate-200 bg-white text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-3 dark:border-slate-800">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold">Propriedades</span>
              {selectedShape && (
                <div className="flex items-center gap-1">
                  <button type="button" onClick={handleDuplicate} title="Duplicar (Ctrl+D)" className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={handleDelete} title="Excluir (Del)" className="rounded p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {selectedShape ? (
              <div className="space-y-2">
                <div className="text-[10px] font-medium text-slate-500">
                  {DRAW_SHAPE_LABELS[selectedShape.kind]}
                </div>
                <input
                  type="text"
                  value={selectedShape.label}
                  onChange={(e) => updateShape(selectedShape.id, { label: e.target.value }, false)}
                  placeholder="Rótulo do objeto"
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <label className="block">
                    X
                    <input type="number" value={Math.round(selectedShape.x)} onChange={(e) => updateShape(selectedShape.id, { x: Number(e.target.value) })} className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-800" />
                  </label>
                  <label className="block">
                    Y
                    <input type="number" value={Math.round(selectedShape.y)} onChange={(e) => updateShape(selectedShape.id, { y: Number(e.target.value) })} className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-800" />
                  </label>
                  <label className="block">
                    L
                    <input type="number" value={Math.round(selectedShape.w)} onChange={(e) => updateShape(selectedShape.id, { w: Number(e.target.value) })} className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-800" />
                  </label>
                  <label className="block">
                    A
                    <input type="number" value={Math.round(selectedShape.h)} onChange={(e) => updateShape(selectedShape.id, { h: Number(e.target.value) })} className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 dark:border-slate-700 dark:bg-slate-800" />
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                  <label className="block">
                    Preench.
                    <input type="color" value={selectedShape.fill === 'transparent' ? '#ffffff' : selectedShape.fill} onChange={(e) => updateShape(selectedShape.id, { fill: e.target.value })} className="mt-0.5 h-6 w-full cursor-pointer rounded border border-slate-300" />
                  </label>
                  <label className="block">
                    Borda
                    <input type="color" value={selectedShape.stroke === 'transparent' ? '#000000' : selectedShape.stroke} onChange={(e) => updateShape(selectedShape.id, { stroke: e.target.value })} className="mt-0.5 h-6 w-full cursor-pointer rounded border border-slate-300" />
                  </label>
                  <label className="block">
                    Texto
                    <input type="color" value={selectedShape.textColor} onChange={(e) => updateShape(selectedShape.id, { textColor: e.target.value })} className="mt-0.5 h-6 w-full cursor-pointer rounded border border-slate-300" />
                  </label>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={selectedShape.dashed} onChange={(e) => updateShape(selectedShape.id, { dashed: e.target.checked })} />
                    Tracejado
                  </label>
                  <label className="flex items-center gap-1">
                    Fonte
                    <input type="number" min={10} max={48} value={selectedShape.fontSize} onChange={(e) => updateShape(selectedShape.id, { fontSize: Number(e.target.value) })} className="w-12 rounded border border-slate-300 px-1 py-0.5 dark:border-slate-700 dark:bg-slate-800" />
                  </label>
                </div>
                <div className="flex gap-1.5 pt-1">
                  <button type="button" onClick={handleBringFront} className="flex-1 rounded border border-slate-200 py-1 text-[10px] hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                    Frente
                  </button>
                  <button type="button" onClick={handleSendBack} className="flex-1 rounded border border-slate-200 py-1 text-[10px] hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                    Trás
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">
                Selecione uma forma no quadro ou escolha uma ferramenta à esquerda e clique para inserir.
              </p>
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col p-3">
            <span className="mb-1.5 font-semibold">Camadas</span>
            <div className="flex-1 space-y-1 overflow-y-auto">
              {[...activeDoc.shapes].reverse().map((s) => (
                <div
                  key={s.id}
                  onClick={() => setSelectedId(s.id)}
                  className={`flex cursor-pointer items-center justify-between rounded border px-2 py-1 text-[11px] ${
                    s.id === selectedId
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="truncate">{s.label || DRAW_SHAPE_LABELS[s.kind]}</span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); updateShape(s.id, { visible: !s.visible }); }}
                      className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                    >
                      {s.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); updateShape(s.id, { locked: !s.locked }); }}
                      className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                    >
                      {s.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {toast && (
        <div
          className={`pointer-events-none absolute right-4 bottom-4 z-50 rounded-md px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg ${
            toast.kind === 'ok' ? 'bg-slate-900 dark:bg-amber-600' : 'bg-rose-600'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
