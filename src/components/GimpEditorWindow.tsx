import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MousePointer2,
  Square,
  Circle,
  Lasso,
  Wand2,
  Crop,
  Paintbrush,
  Pencil,
  Eraser,
  PaintBucket,
  Pipette,
  Stamp,
  Droplets,
  Type,
  Minus,
  ZoomIn,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Plus,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  Layers,
  Undo2,
  Redo2,
  Download,
  FolderOpen,
  FilePlus,
  Save,
  Maximize2,
  Grid3x3,
  Ruler,
  FlipHorizontal,
  FlipVertical,
  RotateCw,
  RotateCcw,
  ArrowLeftRight,
  Blend,
  BarChart3,
  History,
  Palette,
  Merge,
  X,
  Check,
  Image as ImageIcon,
} from 'lucide-react';
import {
  applySelectionClip,
  buildSelectionMaskCanvas,
  cloneCanvas,
  compositeLayersToCanvas,
  computeHistogram,
  computeMagicWandMask,
  createCanvas,
  createEmptyLayer,
  createSnapshot,
  DEFAULT_ADJUSTMENT_PARAMS,
  deserializeGimpProject,
  duplicateLayer,
  exportCanvasAsBlob,
  floodFillLayer,
  GIMP_BLEND_MODES,
  GIMP_CANVAS_PRESETS,
  GIMP_SWATCHES,
  hexToRgba,
  loadImageFileToCanvas,
  makeLayerId,
  processAdjustment,
  processAutoLevels,
  processEdgeDetect,
  processEmboss,
  processGrayscale,
  processInvert,
  processSepia,
  restoreSnapshot,
  rgbaToHex,
  rgbToHsl,
  seedWelcomeLayer,
  serializeGimpProject,
  triggerDownload,
  type GimpAdjustmentKind,
  type GimpAdjustmentParams,
  type GimpBlendMode,
  type GimpLayer,
  type GimpSelection,
  type GimpSnapshot,
  type GimpTool,
} from '../lib/gimpEngine';

interface GimpEditorWindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

type MenuId = 'file' | 'edit' | 'select' | 'image' | 'layer' | 'colors' | 'filters' | 'view' | null;
type RightTab = 'layers' | 'colors' | 'history' | 'histogram';
type DialogId = 'none' | 'new' | 'resize' | 'export' | 'text' | 'adjust';

const EMPTY_SELECTION: GimpSelection = { kind: 'none', x: 0, y: 0, w: 0, h: 0 };

const TOOL_DEFS: {
  id: GimpTool;
  label: string;
  shortcut: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'move', label: 'Mover Camada', shortcut: 'M', icon: MousePointer2 },
  { id: 'select-rect', label: 'Seleção Retangular', shortcut: 'R', icon: Square },
  { id: 'select-ellipse', label: 'Seleção Elíptica', shortcut: 'E', icon: Circle },
  { id: 'select-lasso', label: 'Seleção Livre (Laço)', shortcut: 'L', icon: Lasso },
  { id: 'select-wand', label: 'Seleção Difusa (Varinha)', shortcut: 'W', icon: Wand2 },
  { id: 'crop', label: 'Cortar Imagem', shortcut: 'C', icon: Crop },
  { id: 'brush', label: 'Pincel', shortcut: 'B', icon: Paintbrush },
  { id: 'pencil', label: 'Lápis (Nítido)', shortcut: 'P', icon: Pencil },
  { id: 'eraser', label: 'Borracha', shortcut: 'X', icon: Eraser },
  { id: 'bucket', label: 'Preenchimento (Balde)', shortcut: 'G', icon: PaintBucket },
  { id: 'gradient', label: 'Degradê', shortcut: 'D', icon: Blend },
  { id: 'eyedropper', label: 'Conta-Gotas', shortcut: 'I', icon: Pipette },
  { id: 'clone', label: 'Carimbo / Clone (Alt+clique origem)', shortcut: 'S', icon: Stamp },
  { id: 'blur', label: 'Desfocar Localmente', shortcut: 'U', icon: Droplets },
  { id: 'text', label: 'Ferramenta de Texto', shortcut: 'T', icon: Type },
  { id: 'shape-line', label: 'Linha', shortcut: '', icon: Minus },
  { id: 'shape-rect', label: 'Retângulo', shortcut: '', icon: Square },
  { id: 'shape-ellipse', label: 'Elipse', shortcut: '', icon: Circle },
  { id: 'zoom', label: 'Zoom (Alt reduz)', shortcut: 'Z', icon: ZoomIn },
];

const ADJUSTMENT_LABELS: Record<GimpAdjustmentKind, string> = {
  'brightness-contrast': 'Brilho e Contraste',
  'hue-saturation': 'Matiz, Saturação e Luminosidade',
  levels: 'Níveis e Gama',
  posterize: 'Posterizar',
  threshold: 'Limiar (Preto e Branco)',
  blur: 'Desfoque Gaussiano',
  sharpen: 'Nitidez (Máscara)',
  noise: 'Adicionar Ruído',
  pixelate: 'Pixelizar / Mosaico',
  vignette: 'Vinheta',
};

const FONT_OPTIONS = [
  'system-ui, -apple-system, sans-serif',
  'Georgia, serif',
  '"Courier New", monospace',
  'Impact, sans-serif',
  '"Trebuchet MS", sans-serif',
  'Verdana, sans-serif',
];

const MAX_HISTORY = 24;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawSoftDab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colorHex: string,
  hardness: number, // 0..100
  opacity: number // 0..1
): void {
  const [r, g, b] = hexToRgba(colorHex, 255);
  const hNorm = clamp(hardness / 100, 0, 1);
  if (hNorm >= 0.96 || radius <= 1.2) {
    ctx.fillStyle = `rgba(${r},${g},${b},${opacity})`;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.5, radius), 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const grad = ctx.createRadialGradient(x, y, radius * hNorm * 0.85, x, y, radius);
  grad.addColorStop(0, `rgba(${r},${g},${b},${opacity})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

const CHECKER_STYLE: React.CSSProperties = {
  backgroundColor: '#3a3d42',
  backgroundImage:
    'linear-gradient(45deg, #4f545c 25%, transparent 25%), linear-gradient(-45deg, #4f545c 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #4f545c 75%), linear-gradient(-45deg, transparent 75%, #4f545c 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
};

function LayerThumb({
  layer,
  version,
  docW,
  docH,
}: {
  layer: GimpLayer;
  version: number;
  docW: number;
  docH: number;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const tw = 36;
    const th = 28;
    c.width = tw;
    c.height = th;
    ctx.clearRect(0, 0, tw, th);
    const scale = Math.min(tw / Math.max(1, docW), th / Math.max(1, docH));
    const dw = layer.canvas.width * scale;
    const dh = layer.canvas.height * scale;
    const ox = (tw - dw) / 2 + layer.offsetX * scale;
    const oy = (th - dh) / 2 + layer.offsetY * scale;
    ctx.drawImage(layer.canvas, ox, oy, dw, dh);
  }, [layer, version, docW, docH]);

  return (
    <canvas
      ref={ref}
      className="h-7 w-9 shrink-0 rounded-[2px] border border-zinc-600/80"
      style={CHECKER_STYLE}
    />
  );
}

export function GimpEditorWindow({ onDirtyChange }: GimpEditorWindowProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileOpenInputRef = useRef<HTMLInputElement | null>(null);
  const projectOpenInputRef = useRef<HTMLInputElement | null>(null);
  const importLayerInputRef = useRef<HTMLInputElement | null>(null);

  const [docName, setDocName] = useState('Sem título');
  const [docW, setDocW] = useState(960);
  const [docH, setDocH] = useState(640);
  const [layers, setLayers] = useState<GimpLayer[]>(() => seedWelcomeLayer(960, 640));
  const [activeLayerId, setActiveLayerId] = useState<string>('');
  const [renderTick, setRenderTick] = useState(0);
  const [dirty, setDirty] = useState(false);

  // Sync initial active layer id
  useEffect(() => {
    if (!activeLayerId && layers.length > 0) {
      setActiveLayerId(layers[layers.length - 1].id);
    }
  }, [activeLayerId, layers]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // History stack
  const [history, setHistory] = useState<GimpSnapshot[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current || layers.length === 0) return;
    initializedRef.current = true;
    const initial = createSnapshot('Abrir documento', docW, docH, layers[layers.length - 1].id, layers);
    setHistory([initial]);
    setHistoryIdx(0);
  }, [layers, docW, docH]);

  // Active tools & options
  const [tool, setTool] = useState<GimpTool>('brush');
  const [fgColor, setFgColor] = useState('#0ea5e9');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [brushSize, setBrushSize] = useState(14);
  const [brushHardness, setBrushHardness] = useState(75);
  const [brushOpacity, setBrushOpacity] = useState(100);
  const [tolerance, setTolerance] = useState(32);
  const [contiguous, setContiguous] = useState(true);
  const [shapeFill, setShapeFill] = useState(false);
  const [gradientType, setGradientType] = useState<'linear' | 'radial'>('linear');
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);

  // View state
  const [zoom, setZoom] = useState(0.85);
  const [showGrid, setShowGrid] = useState(false);
  const [showRulers, setShowRulers] = useState(true);
  const [openMenu, setOpenMenu] = useState<MenuId>(null);
  const [rightTab, setRightTab] = useState<RightTab>('layers');
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

  // Selection
  const [selection, setSelection] = useState<GimpSelection>(EMPTY_SELECTION);
  const dashOffsetRef = useRef(0);
  const clipboardRef = useRef<HTMLCanvasElement | null>(null);

  // Dialogs
  const [dialog, setDialog] = useState<DialogId>('none');
  const [newW, setNewW] = useState(1024);
  const [newH, setNewH] = useState(768);
  const [newBgMode, setNewBgMode] = useState<'white' | 'transparent' | 'fg' | 'bg'>('white');
  const [newName, setNewName] = useState('Nova Imagem');

  const [resizeW, setResizeW] = useState(960);
  const [resizeH, setResizeH] = useState(640);
  const [resizeMode, setResizeMode] = useState<'scale' | 'canvas'>('scale');
  const [lockRatio, setLockRatio] = useState(true);

  const [exportFormat, setExportFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [exportQuality, setExportQuality] = useState(92);
  const [exportFlattenWhite, setExportFlattenWhite] = useState(false);
  const [exportFileName, setExportFileName] = useState('arte-gimp');

  const [textDraft, setTextDraft] = useState('Texto da camada');
  const [textPos, setTextPos] = useState({ x: 120, y: 140 });
  const [textSize, setTextSize] = useState(42);
  const [textFont, setTextFont] = useState(FONT_OPTIONS[0]);
  const [textBold, setTextBold] = useState(true);
  const [textItalic, setTextItalic] = useState(false);

  // Non-destructive Adjustment / Filter preview
  const [adjKind, setAdjKind] = useState<GimpAdjustmentKind>('brightness-contrast');
  const [adjParams, setAdjParams] = useState<GimpAdjustmentParams>(DEFAULT_ADJUSTMENT_PARAMS);
  const adjOriginalRef = useRef<ImageData | null>(null);
  const adjLayerIdRef = useRef<string | null>(null);

  // Drawing interaction refs
  const drawingRef = useRef(false);
  const spaceDownRef = useRef(false);
  const panStartRef = useRef<{ sx: number; sy: number; sl: number; st: number } | null>(null);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);
  const layerStartOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lassoPtsRef = useRef<{ x: number; y: number }[]>([]);
  const strokeCanvasBackupRef = useRef<HTMLCanvasElement | null>(null);
  const cloneSnapshotRef = useRef<HTMLCanvasElement | null>(null);
  const cloneAnchorRef = useRef<{ dx: number; dy: number } | null>(null);
  const previewShapeRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  const histogramCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeLayer = useMemo(
    () => layers.find((l) => l.id === activeLayerId) ?? layers[layers.length - 1] ?? null,
    [layers, activeLayerId]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const bump = useCallback(() => setRenderTick((t) => t + 1), []);

  const pushHistory = useCallback(
    (label: string, nextLayers?: GimpLayer[], nextW?: number, nextH?: number, nextActiveId?: string) => {
      const targetLayers = nextLayers ?? layers;
      const w = nextW ?? docW;
      const h = nextH ?? docH;
      const aid = nextActiveId ?? activeLayerId;
      const snap = createSnapshot(label, w, h, aid, targetLayers);
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        const merged = [...sliced, snap];
        if (merged.length > MAX_HISTORY) {
          return merged.slice(merged.length - MAX_HISTORY);
        }
        return merged;
      });
      setHistoryIdx((prev) => Math.min(MAX_HISTORY - 1, prev + 1));
      setDirty(true);
    },
    [layers, docW, docH, activeLayerId, historyIdx]
  );

  // Composite main display canvas whenever layers or tick change
  useEffect(() => {
    const c = displayCanvasRef.current;
    if (!c) return;
    compositeLayersToCanvas(c, layers, docW, docH);
  }, [layers, docW, docH, renderTick]);

  // Draw overlay (grid, marching ants selection, shape/crop/gradient preview, brush cursor)
  const renderOverlay = useCallback(() => {
    const oc = overlayCanvasRef.current;
    if (!oc) return;
    if (oc.width !== docW) oc.width = docW;
    if (oc.height !== docH) oc.height = docH;
    const ctx = oc.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, docW, docH);

    // Optional grid
    if (showGrid) {
      const step = zoom < 0.5 ? 64 : zoom < 1.2 ? 32 : 16;
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = Math.max(1 / Math.max(0.25, zoom), 0.5);
      ctx.beginPath();
      for (let x = 0; x <= docW; x += step) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, docH);
      }
      for (let y = 0; y <= docH; y += step) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(docW, y + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Active marching ants selection
    if (selection.kind !== 'none') {
      const lineW = Math.max(1, 1.25 / Math.max(0.25, zoom));
      const dash = 5 / Math.max(0.25, zoom);
      ctx.save();
      ctx.lineWidth = lineW;

      const drawSelPath = () => {
        if (selection.kind === 'rect') {
          ctx.beginPath();
          ctx.rect(selection.x, selection.y, selection.w, selection.h);
        } else if (selection.kind === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(
            selection.x + selection.w / 2,
            selection.y + selection.h / 2,
            Math.max(1, Math.abs(selection.w) / 2),
            Math.max(1, Math.abs(selection.h) / 2),
            0,
            0,
            Math.PI * 2
          );
        } else if (selection.kind === 'lasso' && selection.points && selection.points.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(selection.points[0].x, selection.points[0].y);
          for (let i = 1; i < selection.points.length; i++) {
            ctx.lineTo(selection.points[i].x, selection.points[i].y);
          }
          ctx.closePath();
        }
      };

      if (selection.kind === 'mask' && selection.mask && selection.maskW === docW && selection.maskH === docH) {
        const mask = selection.mask;
        const blink = Math.floor(dashOffsetRef.current) % 2 === 0;
        ctx.fillStyle = 'rgba(14, 165, 233, 0.08)';
        for (let y = 0; y < docH; y++) {
          for (let x = 0; x < docW; x++) {
            const p = y * docW + x;
            if (!mask[p]) continue;
            const isEdge =
              x === 0 ||
              y === 0 ||
              x === docW - 1 ||
              y === docH - 1 ||
              !mask[p - 1] ||
              !mask[p + 1] ||
              !mask[p - docW] ||
              !mask[p + docW];
            if (isEdge) {
              ctx.fillStyle = (x + y + Math.floor(dashOffsetRef.current * 2)) % 8 < 4 ? '#ffffff' : '#000000';
              ctx.fillRect(x, y, Math.max(1, 1 / Math.max(0.5, zoom)), Math.max(1, 1 / Math.max(0.5, zoom)));
            } else if (blink && (x + y) % 10 === 0) {
              ctx.fillStyle = 'rgba(14, 165, 233, 0.06)';
              ctx.fillRect(x, y, 2, 2);
            }
          }
        }
      } else {
        drawSelPath();
        ctx.strokeStyle = '#000000';
        ctx.setLineDash([dash, dash]);
        ctx.lineDashOffset = -dashOffsetRef.current / Math.max(0.25, zoom);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.setLineDash([dash, dash]);
        ctx.lineDashOffset = (-dashOffsetRef.current + 5) / Math.max(0.25, zoom);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Active drag previews (crop, shape, gradient)
    const pv = previewShapeRef.current;
    if (pv) {
      const x = Math.min(pv.x1, pv.x2);
      const y = Math.min(pv.y1, pv.y2);
      const w = Math.abs(pv.x2 - pv.x1);
      const h = Math.abs(pv.y2 - pv.y1);
      ctx.save();
      if (tool === 'crop') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(0, 0, docW, y);
        ctx.fillRect(0, y + h, docW, docH - (y + h));
        ctx.fillRect(0, y, x, h);
        ctx.fillRect(x + w, y, docW - (x + w), h);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = Math.max(1.5, 1.5 / zoom);
        ctx.strokeRect(x, y, w, h);
      } else if (tool === 'gradient') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = Math.max(1.2, 1.4 / zoom);
        ctx.setLineDash([4 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.moveTo(pv.x1, pv.y1);
        ctx.lineTo(pv.x2, pv.y2);
        ctx.stroke();
      } else if (tool === 'shape-line') {
        ctx.strokeStyle = fgColor;
        ctx.globalAlpha = brushOpacity / 100;
        ctx.lineWidth = brushSize;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pv.x1, pv.y1);
        ctx.lineTo(pv.x2, pv.y2);
        ctx.stroke();
      } else if (tool === 'shape-rect') {
        ctx.globalAlpha = brushOpacity / 100;
        if (shapeFill) {
          ctx.fillStyle = fgColor;
          ctx.fillRect(x, y, w, h);
        } else {
          ctx.strokeStyle = fgColor;
          ctx.lineWidth = brushSize;
          ctx.strokeRect(x, y, w, h);
        }
      } else if (tool === 'shape-ellipse') {
        ctx.globalAlpha = brushOpacity / 100;
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
        if (shapeFill) {
          ctx.fillStyle = fgColor;
          ctx.fill();
        } else {
          ctx.strokeStyle = fgColor;
          ctx.lineWidth = brushSize;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Clone source crosshair
    if (tool === 'clone' && cloneSource) {
      const r = 7 / Math.max(0.3, zoom);
      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = Math.max(1, 1.3 / zoom);
      ctx.beginPath();
      ctx.arc(cloneSource.x, cloneSource.y, r, 0, Math.PI * 2);
      ctx.moveTo(cloneSource.x - r * 1.4, cloneSource.y);
      ctx.lineTo(cloneSource.x + r * 1.4, cloneSource.y);
      ctx.moveTo(cloneSource.x, cloneSource.y - r * 1.4);
      ctx.lineTo(cloneSource.x, cloneSource.y + r * 1.4);
      ctx.stroke();
      ctx.restore();
    }

    // Brush/eraser/blur cursor outline
    if (
      cursorPos &&
      ['brush', 'pencil', 'eraser', 'blur', 'clone'].includes(tool)
    ) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(1, 1 / Math.max(0.3, zoom));
      ctx.beginPath();
      ctx.arc(cursorPos.x, cursorPos.y, Math.max(1.5, brushSize / 2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.setLineDash([2 / zoom, 2 / zoom]);
      ctx.stroke();
      ctx.restore();
    }
  }, [docW, docH, showGrid, zoom, selection, tool, fgColor, brushOpacity, brushSize, shapeFill, cursorPos, cloneSource]);

  useEffect(() => {
    renderOverlay();
  }, [renderOverlay, renderTick]);

  // Animate marching ants only when a selection exists
  useEffect(() => {
    if (selection.kind === 'none') return;
    let raf = 0;
    let last = 0;
    const step = (ts: number) => {
      if (ts - last > 85) {
        dashOffsetRef.current = (dashOffsetRef.current + 1) % 10;
        renderOverlay();
        last = ts;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [selection.kind, renderOverlay]);

  // Render live histogram when tab or adjustment dialog is open
  useEffect(() => {
    if (rightTab !== 'histogram' && !(dialog === 'adjust' && adjKind === 'levels')) return;
    const hc = histogramCanvasRef.current;
    if (!hc || !activeLayer) return;
    const ctx = hc.getContext('2d');
    if (!ctx) return;
    const hist = computeHistogram(activeLayer.canvas);
    const w = hc.width;
    const h = hc.height;
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((w * i) / 4, 0);
      ctx.lineTo((w * i) / 4, h);
      ctx.stroke();
    }

    const drawChannel = (arr: Uint32Array, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * w;
        const y = h - (arr[i] / hist.max) * (h - 6);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    };

    drawChannel(hist.r, 'rgba(239, 68, 68, 0.35)');
    drawChannel(hist.g, 'rgba(34, 197, 94, 0.35)');
    drawChannel(hist.b, 'rgba(59, 130, 246, 0.35)');
    drawChannel(hist.l, 'rgba(226, 232, 240, 0.45)');
  }, [rightTab, activeLayer, renderTick, dialog, adjKind]);

  // History actions
  const undo = useCallback(() => {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    const restored = restoreSnapshot(history[nextIdx]);
    setDocW(restored.width);
    setDocH(restored.height);
    setLayers(restored.layers);
    setActiveLayerId(restored.activeLayerId);
    setHistoryIdx(nextIdx);
    bump();
    showToast(`Desfeito: ${history[historyIdx]?.label ?? ''}`);
  }, [history, historyIdx, bump, showToast]);

  const redo = useCallback(() => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    const restored = restoreSnapshot(history[nextIdx]);
    setDocW(restored.width);
    setDocH(restored.height);
    setLayers(restored.layers);
    setActiveLayerId(restored.activeLayerId);
    setHistoryIdx(nextIdx);
    bump();
    showToast(`Refeito: ${history[nextIdx]?.label ?? ''}`);
  }, [history, historyIdx, bump, showToast]);

  const jumpHistory = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= history.length) return;
      const restored = restoreSnapshot(history[idx]);
      setDocW(restored.width);
      setDocH(restored.height);
      setLayers(restored.layers);
      setActiveLayerId(restored.activeLayerId);
      setHistoryIdx(idx);
      bump();
    },
    [history, bump]
  );

  // Convert pointer event to document coordinates
  const getDocPoint = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
      const rect = e.currentTarget.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) / zoom,
        y: (e.clientY - rect.top) / zoom,
      };
    },
    [zoom]
  );

  const fitZoom = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const pad = showRulers ? 56 : 32;
    const zw = (vp.clientWidth - pad) / Math.max(1, docW);
    const zh = (vp.clientHeight - pad) / Math.max(1, docH);
    setZoom(clamp(Math.min(zw, zh, 2), 0.1, 4));
  }, [docW, docH, showRulers]);

  // Stroke helper on active layer
  const paintSegment = useCallback(
    (
      layer: GimpLayer,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      mode: 'brush' | 'pencil' | 'eraser' | 'blur' | 'clone'
    ) => {
      const ctx = layer.canvas.getContext('2d');
      if (!ctx) return;
      const lx1 = x1 - layer.offsetX;
      const ly1 = y1 - layer.offsetY;
      const lx2 = x2 - layer.offsetX;
      const ly2 = y2 - layer.offsetY;
      const radius = Math.max(0.5, brushSize / 2);
      const op = clamp(brushOpacity / 100, 0.01, 1);

      ctx.save();
      if (selection.kind !== 'none' && selection.kind !== 'mask') {
        applySelectionClip(ctx, selection, layer.offsetX, layer.offsetY);
      }

      if (mode === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        const dist = Math.hypot(lx2 - lx1, ly2 - ly1);
        const step = Math.max(1, radius * 0.25);
        const count = Math.max(1, Math.ceil(dist / step));
        for (let i = 0; i <= count; i++) {
          const t = i / count;
          drawSoftDab(
            ctx,
            lx1 + (lx2 - lx1) * t,
            ly1 + (ly2 - ly1) * t,
            radius,
            '#000000',
            brushHardness,
            op
          );
        }
      } else if (mode === 'pencil') {
        ctx.globalAlpha = op;
        ctx.strokeStyle = fgColor;
        ctx.fillStyle = fgColor;
        ctx.lineWidth = Math.max(1, Math.round(brushSize));
        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';
        ctx.beginPath();
        ctx.moveTo(Math.round(lx1) + 0.5, Math.round(ly1) + 0.5);
        ctx.lineTo(Math.round(lx2) + 0.5, Math.round(ly2) + 0.5);
        ctx.stroke();
      } else if (mode === 'brush') {
        const dist = Math.hypot(lx2 - lx1, ly2 - ly1);
        const step = Math.max(1, radius * 0.22);
        const count = Math.max(1, Math.ceil(dist / step));
        for (let i = 0; i <= count; i++) {
          const t = i / count;
          drawSoftDab(
            ctx,
            lx1 + (lx2 - lx1) * t,
            ly1 + (ly2 - ly1) * t,
            radius,
            fgColor,
            brushHardness,
            op * (brushHardness < 90 ? 0.55 : 1)
          );
        }
      } else if (mode === 'blur') {
        const sz = Math.max(8, Math.round(brushSize));
        const half = Math.floor(sz / 2);
        const sx = clamp(Math.floor(lx2 - half), 0, layer.canvas.width - 1);
        const sy = clamp(Math.floor(ly2 - half), 0, layer.canvas.height - 1);
        const sw = Math.min(sz, layer.canvas.width - sx);
        const sh = Math.min(sz, layer.canvas.height - sy);
        if (sw > 2 && sh > 2) {
          const tmp = createCanvas(sw, sh);
          const tctx = tmp.getContext('2d');
          if (tctx) {
            tctx.filter = `blur(${Math.max(1.5, Math.min(6, radius * 0.25))}px)`;
            tctx.drawImage(layer.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
            ctx.beginPath();
            ctx.arc(lx2, ly2, radius, 0, Math.PI * 2);
            ctx.clip();
            ctx.globalAlpha = Math.max(0.25, op * 0.6);
            ctx.drawImage(tmp, sx, sy);
          }
        }
      } else if (mode === 'clone' && cloneSnapshotRef.current && cloneAnchorRef.current) {
        const src = cloneSnapshotRef.current;
        const anc = cloneAnchorRef.current;
        const dist = Math.hypot(lx2 - lx1, ly2 - ly1);
        const step = Math.max(1, radius * 0.35);
        const count = Math.max(1, Math.ceil(dist / step));
        for (let i = 0; i <= count; i++) {
          const t = i / count;
          const dx = lx1 + (lx2 - lx1) * t;
          const dy = ly1 + (ly2 - ly1) * t;
          const sx = dx + anc.dx;
          const sy = dy + anc.dy;
          ctx.save();
          ctx.beginPath();
          ctx.arc(dx, dy, radius, 0, Math.PI * 2);
          ctx.clip();
          ctx.globalAlpha = op;
          ctx.drawImage(
            src,
            sx - radius,
            sy - radius,
            radius * 2,
            radius * 2,
            dx - radius,
            dy - radius,
            radius * 2,
            radius * 2
          );
          ctx.restore();
        }
      }

      ctx.restore();
      bump();
    },
    [brushSize, brushOpacity, brushHardness, fgColor, selection, bump]
  );

  // Restore mask protection after stroke if mask selection is active
  const enforceMaskAfterStroke = useCallback(
    (layer: GimpLayer) => {
      if (selection.kind !== 'mask' || !selection.mask || !strokeCanvasBackupRef.current) return;
      if (selection.maskW !== docW || selection.maskH !== docH) return;
      const ctx = layer.canvas.getContext('2d');
      const bctx = strokeCanvasBackupRef.current.getContext('2d');
      if (!ctx || !bctx) return;
      const w = layer.canvas.width;
      const h = layer.canvas.height;
      const after = ctx.getImageData(0, 0, w, h);
      const before = bctx.getImageData(0, 0, w, h);
      const ad = after.data;
      const bd = before.data;
      const mask = selection.mask;
      for (let y = 0; y < h; y++) {
        const dy = y + layer.offsetY;
        for (let x = 0; x < w; x++) {
          const dx = x + layer.offsetX;
          const inside = dx >= 0 && dy >= 0 && dx < docW && dy < docH && mask[dy * docW + dx];
          if (!inside) {
            const i = (y * w + x) * 4;
            ad[i] = bd[i];
            ad[i + 1] = bd[i + 1];
            ad[i + 2] = bd[i + 2];
            ad[i + 3] = bd[i + 3];
          }
        }
      }
      ctx.putImageData(after, 0, 0);
      bump();
    },
    [selection, docW, docH, bump]
  );

  // Pointer handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || spaceDownRef.current) {
      const vp = viewportRef.current;
      if (vp) {
        panStartRef.current = {
          sx: e.clientX,
          sy: e.clientY,
          sl: vp.scrollLeft,
          st: vp.scrollTop,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }
    if (e.button !== 0) return;

    setOpenMenu(null);
    const pt = getDocPoint(e);
    setCursorPos({ x: Math.round(pt.x), y: Math.round(pt.y) });

    if (tool === 'zoom') {
      setZoom((z) => clamp(e.altKey ? z / 1.25 : z * 1.25, 0.1, 6));
      return;
    }

    if (tool === 'eyedropper') {
      const comp = displayCanvasRef.current;
      if (!comp) return;
      const ctx = comp.getContext('2d');
      if (!ctx) return;
      const px = clamp(Math.floor(pt.x), 0, docW - 1);
      const py = clamp(Math.floor(pt.y), 0, docH - 1);
      const d = ctx.getImageData(px, py, 1, 1).data;
      const hex = rgbaToHex(d[0], d[1], d[2]);
      if (e.altKey) setBgColor(hex);
      else setFgColor(hex);
      showToast(`Cor capturada: ${hex.toUpperCase()}`);
      return;
    }

    if (tool === 'text') {
      setTextPos({ x: Math.round(pt.x), y: Math.round(pt.y) });
      setDialog('text');
      return;
    }

    if (tool === 'select-wand') {
      const comp = displayCanvasRef.current;
      if (!comp) return;
      const mask = computeMagicWandMask(comp, pt.x, pt.y, tolerance, contiguous);
      setSelection({ kind: 'mask', x: 0, y: 0, w: docW, h: docH, mask, maskW: docW, maskH: docH });
      showToast('Seleção difusa aplicada.');
      return;
    }

    if (!activeLayer) return;

    if (tool === 'clone' && e.altKey) {
      setCloneSource({ x: Math.round(pt.x), y: Math.round(pt.y) });
      showToast('Origem do Carimbo definida.');
      return;
    }

    if (activeLayer.locked && !['select-rect', 'select-ellipse', 'select-lasso', 'crop'].includes(tool)) {
      showToast('A camada ativa está bloqueada.');
      return;
    }

    if (tool === 'bucket') {
      const selMask = buildSelectionMaskCanvas(selection, docW, docH);
      const localMask =
        selMask && (activeLayer.offsetX !== 0 || activeLayer.offsetY !== 0)
          ? (() => {
              const lm = new Uint8Array(activeLayer.canvas.width * activeLayer.canvas.height);
              for (let y = 0; y < activeLayer.canvas.height; y++) {
                const dy = y + activeLayer.offsetY;
                for (let x = 0; x < activeLayer.canvas.width; x++) {
                  const dx = x + activeLayer.offsetX;
                  if (dx >= 0 && dy >= 0 && dx < docW && dy < docH) {
                    lm[y * activeLayer.canvas.width + x] = selMask[dy * docW + dx];
                  }
                }
              }
              return lm;
            })()
          : selMask;
      const ok = floodFillLayer(
        activeLayer.canvas,
        pt.x - activeLayer.offsetX,
        pt.y - activeLayer.offsetY,
        e.altKey ? bgColor : fgColor,
        tolerance,
        brushOpacity / 100,
        localMask
      );
      if (ok) {
        bump();
        pushHistory('Preenchimento');
      }
      return;
    }

    drawingRef.current = true;
    lastPtRef.current = pt;
    startPtRef.current = pt;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'move') {
      layerStartOffsetRef.current = { x: activeLayer.offsetX, y: activeLayer.offsetY };
    } else if (tool === 'select-lasso') {
      lassoPtsRef.current = [pt];
      setSelection({ kind: 'lasso', x: 0, y: 0, w: 0, h: 0, points: [pt] });
    } else if (tool === 'select-rect' || tool === 'select-ellipse') {
      setSelection({
        kind: tool === 'select-rect' ? 'rect' : 'ellipse',
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
      });
    } else if (tool === 'crop' || tool === 'gradient' || tool === 'shape-line' || tool === 'shape-rect' || tool === 'shape-ellipse') {
      previewShapeRef.current = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
    } else if (['brush', 'pencil', 'eraser', 'blur', 'clone'].includes(tool)) {
      if (selection.kind === 'mask') {
        strokeCanvasBackupRef.current = cloneCanvas(activeLayer.canvas);
      } else {
        strokeCanvasBackupRef.current = null;
      }
      if (tool === 'clone') {
        if (!cloneSource) {
          showToast('Segure Alt e clique para definir a origem do Clone.');
          drawingRef.current = false;
          return;
        }
        cloneSnapshotRef.current = cloneCanvas(activeLayer.canvas);
        cloneAnchorRef.current = {
          dx: cloneSource.x - pt.x,
          dy: cloneSource.y - pt.y,
        };
      }
      paintSegment(activeLayer, pt.x, pt.y, pt.x, pt.y, tool as 'brush' | 'pencil' | 'eraser' | 'blur' | 'clone');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panStartRef.current && viewportRef.current) {
      const ps = panStartRef.current;
      viewportRef.current.scrollLeft = ps.sl - (e.clientX - ps.sx);
      viewportRef.current.scrollTop = ps.st - (e.clientY - ps.sy);
      return;
    }

    const pt = getDocPoint(e);
    setCursorPos({ x: Math.round(pt.x), y: Math.round(pt.y) });

    if (!drawingRef.current || !startPtRef.current) return;

    if (tool === 'move' && activeLayer) {
      const dx = Math.round(pt.x - startPtRef.current.x);
      const dy = Math.round(pt.y - startPtRef.current.y);
      setLayers((prev) =>
        prev.map((l) =>
          l.id === activeLayer.id
            ? { ...l, offsetX: layerStartOffsetRef.current.x + dx, offsetY: layerStartOffsetRef.current.y + dy }
            : l
        )
      );
      return;
    }

    if (tool === 'select-rect' || tool === 'select-ellipse') {
      const x = Math.min(startPtRef.current.x, pt.x);
      const y = Math.min(startPtRef.current.y, pt.y);
      const w = Math.abs(pt.x - startPtRef.current.x);
      const h = Math.abs(pt.y - startPtRef.current.y);
      setSelection({ kind: tool === 'select-rect' ? 'rect' : 'ellipse', x, y, w, h });
      return;
    }

    if (tool === 'select-lasso') {
      lassoPtsRef.current.push(pt);
      setSelection({ kind: 'lasso', x: 0, y: 0, w: 0, h: 0, points: [...lassoPtsRef.current] });
      return;
    }

    if (tool === 'crop' || tool === 'gradient' || tool === 'shape-line' || tool === 'shape-rect' || tool === 'shape-ellipse') {
      previewShapeRef.current = {
        x1: startPtRef.current.x,
        y1: startPtRef.current.y,
        x2: pt.x,
        y2: pt.y,
      };
      renderOverlay();
      return;
    }

    if (activeLayer && lastPtRef.current && ['brush', 'pencil', 'eraser', 'blur', 'clone'].includes(tool)) {
      paintSegment(
        activeLayer,
        lastPtRef.current.x,
        lastPtRef.current.y,
        pt.x,
        pt.y,
        tool as 'brush' | 'pencil' | 'eraser' | 'blur' | 'clone'
      );
      lastPtRef.current = pt;
    }
  };

  const handlePointerUp = () => {
    if (panStartRef.current) {
      panStartRef.current = null;
      return;
    }
    if (!drawingRef.current) return;
    drawingRef.current = false;

    const pv = previewShapeRef.current;
    previewShapeRef.current = null;

    if (tool === 'move') {
      pushHistory('Mover camada');
    } else if (tool === 'select-rect' || tool === 'select-ellipse') {
      if (selection.w < 3 || selection.h < 3) setSelection(EMPTY_SELECTION);
    } else if (tool === 'select-lasso') {
      if (lassoPtsRef.current.length < 3) setSelection(EMPTY_SELECTION);
    } else if (tool === 'crop' && pv) {
      const cx = Math.max(0, Math.round(Math.min(pv.x1, pv.x2)));
      const cy = Math.max(0, Math.round(Math.min(pv.y1, pv.y2)));
      const cw = Math.min(docW - cx, Math.round(Math.abs(pv.x2 - pv.x1)));
      const ch = Math.min(docH - cy, Math.round(Math.abs(pv.y2 - pv.y1)));
      if (cw >= 8 && ch >= 8) {
        const nextLayers = layers.map((l) => {
          const nc = createCanvas(cw, ch);
          const nctx = nc.getContext('2d');
          if (nctx) nctx.drawImage(l.canvas, l.offsetX - cx, l.offsetY - cy);
          return { ...l, offsetX: 0, offsetY: 0, canvas: nc };
        });
        setDocW(cw);
        setDocH(ch);
        setLayers(nextLayers);
        setSelection(EMPTY_SELECTION);
        pushHistory('Cortar imagem', nextLayers, cw, ch);
        showToast(`Imagem cortada para ${cw}×${ch} px.`);
      }
      renderOverlay();
    } else if (tool === 'gradient' && pv && activeLayer) {
      const ctx = activeLayer.canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        applySelectionClip(ctx, selection, activeLayer.offsetX, activeLayer.offsetY);
        ctx.globalAlpha = brushOpacity / 100;
        const x1 = pv.x1 - activeLayer.offsetX;
        const y1 = pv.y1 - activeLayer.offsetY;
        const x2 = pv.x2 - activeLayer.offsetX;
        const y2 = pv.y2 - activeLayer.offsetY;
        const grad =
          gradientType === 'linear'
            ? ctx.createLinearGradient(x1, y1, x2, y2)
            : ctx.createRadialGradient(x1, y1, 0, x1, y1, Math.max(2, Math.hypot(x2 - x1, y2 - y1)));
        grad.addColorStop(0, fgColor);
        grad.addColorStop(1, bgColor);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, activeLayer.canvas.width, activeLayer.canvas.height);
        ctx.restore();
        bump();
        pushHistory('Degradê');
      }
    } else if (pv && activeLayer && (tool === 'shape-line' || tool === 'shape-rect' || tool === 'shape-ellipse')) {
      const ctx = activeLayer.canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        applySelectionClip(ctx, selection, activeLayer.offsetX, activeLayer.offsetY);
        ctx.globalAlpha = brushOpacity / 100;
        const x1 = pv.x1 - activeLayer.offsetX;
        const y1 = pv.y1 - activeLayer.offsetY;
        const x2 = pv.x2 - activeLayer.offsetX;
        const y2 = pv.y2 - activeLayer.offsetY;
        const x = Math.min(x1, x2);
        const y = Math.min(y1, y2);
        const w = Math.abs(x2 - x1);
        const h = Math.abs(y2 - y1);
        if (tool === 'shape-line') {
          ctx.strokeStyle = fgColor;
          ctx.lineWidth = brushSize;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else if (tool === 'shape-rect') {
          if (shapeFill) {
            ctx.fillStyle = fgColor;
            ctx.fillRect(x, y, w, h);
          } else {
            ctx.strokeStyle = fgColor;
            ctx.lineWidth = brushSize;
            ctx.strokeRect(x, y, w, h);
          }
        } else {
          ctx.beginPath();
          ctx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
          if (shapeFill) {
            ctx.fillStyle = fgColor;
            ctx.fill();
          } else {
            ctx.strokeStyle = fgColor;
            ctx.lineWidth = brushSize;
            ctx.stroke();
          }
        }
        ctx.restore();
        bump();
        pushHistory('Forma geométrica');
      }
    } else if (activeLayer && ['brush', 'pencil', 'eraser', 'blur', 'clone'].includes(tool)) {
      enforceMaskAfterStroke(activeLayer);
      strokeCanvasBackupRef.current = null;
      cloneSnapshotRef.current = null;
      cloneAnchorRef.current = null;
      const labelMap: Record<string, string> = {
        brush: 'Pincelada',
        pencil: 'Traço de lápis',
        eraser: 'Borracha',
        blur: 'Desfoque local',
        clone: 'Carimbo',
      };
      pushHistory(labelMap[tool] ?? 'Edição');
    }

    lastPtRef.current = null;
    startPtRef.current = null;
    renderOverlay();
  };

  // Layer operations
  const addNewLayer = () => {
    const lyr = createEmptyLayer(docW, docH, `Camada ${layers.length + 1}`);
    const next = [...layers, lyr];
    setLayers(next);
    setActiveLayerId(lyr.id);
    pushHistory('Nova camada', next, docW, docH, lyr.id);
  };

  const duplicateActiveLayer = () => {
    if (!activeLayer) return;
    const idx = layers.findIndex((l) => l.id === activeLayer.id);
    const copy = duplicateLayer(activeLayer);
    const next = [...layers.slice(0, idx + 1), copy, ...layers.slice(idx + 1)];
    setLayers(next);
    setActiveLayerId(copy.id);
    pushHistory('Duplicar camada', next, docW, docH, copy.id);
  };

  const deleteActiveLayer = () => {
    if (layers.length <= 1 || !activeLayer) {
      showToast('É necessário manter ao menos uma camada.');
      return;
    }
    const idx = layers.findIndex((l) => l.id === activeLayer.id);
    const next = layers.filter((l) => l.id !== activeLayer.id);
    const nextActive = next[Math.max(0, idx - 1)].id;
    setLayers(next);
    setActiveLayerId(nextActive);
    pushHistory('Excluir camada', next, docW, docH, nextActive);
  };

  const moveLayer = (dir: 'up' | 'down') => {
    if (!activeLayer) return;
    const idx = layers.findIndex((l) => l.id === activeLayer.id);
    const target = dir === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= layers.length) return;
    const next = [...layers];
    [next[idx], next[target]] = [next[target], next[idx]];
    setLayers(next);
    pushHistory(dir === 'up' ? 'Subir camada' : 'Descer camada', next);
  };

  const mergeLayerDown = () => {
    if (!activeLayer) return;
    const idx = layers.findIndex((l) => l.id === activeLayer.id);
    if (idx <= 0) {
      showToast('Não há camada abaixo para mesclar.');
      return;
    }
    const lower = layers[idx - 1];
    const mergedCanvas = createCanvas(docW, docH);
    compositeLayersToCanvas(mergedCanvas, [lower, activeLayer], docW, docH, {
      includeInvisible: true,
    });
    const merged: GimpLayer = {
      ...lower,
      offsetX: 0,
      offsetY: 0,
      opacity: 100,
      blendMode: 'source-over',
      canvas: mergedCanvas,
    };
    const next = [...layers.slice(0, idx - 1), merged, ...layers.slice(idx + 1)];
    setLayers(next);
    setActiveLayerId(merged.id);
    pushHistory('Mesclar abaixo', next, docW, docH, merged.id);
  };

  const flattenImage = () => {
    const flatCanvas = createCanvas(docW, docH);
    compositeLayersToCanvas(flatCanvas, layers, docW, docH, { backgroundColor: bgColor });
    const flat: GimpLayer = {
      id: makeLayerId(),
      name: 'Plano de Fundo',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      offsetX: 0,
      offsetY: 0,
      canvas: flatCanvas,
    };
    setLayers([flat]);
    setActiveLayerId(flat.id);
    pushHistory('Achatar imagem', [flat], docW, docH, flat.id);
    showToast('Todas as camadas foram achatadas.');
  };

  const updateLayerProp = (id: string, patch: Partial<GimpLayer>) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    bump();
  };

  // Selection / Edit helpers
  const clearSelectionPixels = () => {
    if (!activeLayer || activeLayer.locked) return;
    const ctx = activeLayer.canvas.getContext('2d');
    if (!ctx) return;
    if (selection.kind === 'none') {
      ctx.clearRect(0, 0, activeLayer.canvas.width, activeLayer.canvas.height);
    } else if (selection.kind === 'mask' && selection.mask && selection.maskW === docW && selection.maskH === docH) {
      const img = ctx.getImageData(0, 0, activeLayer.canvas.width, activeLayer.canvas.height);
      const d = img.data;
      for (let y = 0; y < img.height; y++) {
        const dy = y + activeLayer.offsetY;
        for (let x = 0; x < img.width; x++) {
          const dx = x + activeLayer.offsetX;
          if (dx >= 0 && dy >= 0 && dx < docW && dy < docH && selection.mask[dy * docW + dx]) {
            d[(y * img.width + x) * 4 + 3] = 0;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    } else {
      ctx.save();
      applySelectionClip(ctx, selection, activeLayer.offsetX, activeLayer.offsetY);
      ctx.clearRect(0, 0, activeLayer.canvas.width, activeLayer.canvas.height);
      ctx.restore();
    }
    bump();
    pushHistory('Limpar pixels');
  };

  const fillSelection = (hex: string) => {
    if (!activeLayer || activeLayer.locked) return;
    const ctx = activeLayer.canvas.getContext('2d');
    if (!ctx) return;
    if (selection.kind === 'mask' && selection.mask && selection.maskW === docW && selection.maskH === docH) {
      const img = ctx.getImageData(0, 0, activeLayer.canvas.width, activeLayer.canvas.height);
      const d = img.data;
      const [fr, fg, fb] = hexToRgba(hex, 255);
      for (let y = 0; y < img.height; y++) {
        const dy = y + activeLayer.offsetY;
        for (let x = 0; x < img.width; x++) {
          const dx = x + activeLayer.offsetX;
          if (dx >= 0 && dy >= 0 && dx < docW && dy < docH && selection.mask[dy * docW + dx]) {
            const i = (y * img.width + x) * 4;
            d[i] = fr;
            d[i + 1] = fg;
            d[i + 2] = fb;
            d[i + 3] = 255;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    } else {
      ctx.save();
      applySelectionClip(ctx, selection, activeLayer.offsetX, activeLayer.offsetY);
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, activeLayer.canvas.width, activeLayer.canvas.height);
      ctx.restore();
    }
    bump();
    pushHistory(`Preencher com ${hex.toUpperCase()}`);
  };

  const invertSelection = () => {
    if (selection.kind === 'none') {
      setSelection({ kind: 'rect', x: 0, y: 0, w: docW, h: docH });
      return;
    }
    const base = buildSelectionMaskCanvas(selection, docW, docH);
    if (!base) return;
    const inv = new Uint8Array(docW * docH);
    for (let i = 0; i < base.length; i++) inv[i] = base[i] ? 0 : 255;
    setSelection({ kind: 'mask', x: 0, y: 0, w: docW, h: docH, mask: inv, maskW: docW, maskH: docH });
    showToast('Seleção invertida.');
  };

  const copySelection = (cut = false) => {
    if (!activeLayer) return;
    const mask = buildSelectionMaskCanvas(selection, docW, docH);
    const out = createCanvas(docW, docH);
    const octx = out.getContext('2d');
    if (!octx) return;
    octx.drawImage(activeLayer.canvas, activeLayer.offsetX, activeLayer.offsetY);
    if (mask) {
      const img = octx.getImageData(0, 0, docW, docH);
      for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) img.data[i * 4 + 3] = 0;
      }
      octx.putImageData(img, 0, 0);
    }
    clipboardRef.current = out;
    if (cut) clearSelectionPixels();
    showToast(cut ? 'Recortado para área de transferência.' : 'Copiado para área de transferência.');
  };

  const pasteClipboard = () => {
    if (!clipboardRef.current) {
      showToast('Nada copiado ainda.');
      return;
    }
    const lyr = createEmptyLayer(docW, docH, `Colado ${layers.length + 1}`);
    const ctx = lyr.canvas.getContext('2d');
    if (ctx) ctx.drawImage(clipboardRef.current, 0, 0);
    const next = [...layers, lyr];
    setLayers(next);
    setActiveLayerId(lyr.id);
    pushHistory('Colar como camada', next, docW, docH, lyr.id);
  };

  // Image transforms
  const flipDocument = (axis: 'h' | 'v') => {
    const nextLayers = layers.map((l) => {
      const nc = createCanvas(l.canvas.width, l.canvas.height);
      const ctx = nc.getContext('2d');
      if (ctx) {
        ctx.save();
        if (axis === 'h') {
          ctx.translate(nc.width, 0);
          ctx.scale(-1, 1);
        } else {
          ctx.translate(0, nc.height);
          ctx.scale(1, -1);
        }
        ctx.drawImage(l.canvas, 0, 0);
        ctx.restore();
      }
      return { ...l, canvas: nc };
    });
    setLayers(nextLayers);
    pushHistory(axis === 'h' ? 'Espelhar horizontal' : 'Espelhar vertical', nextLayers);
  };

  const rotateDocument = (deg: 90 | -90 | 180) => {
    const swap = deg !== 180;
    const nw = swap ? docH : docW;
    const nh = swap ? docW : docH;
    const nextLayers = layers.map((l) => {
      const flat = createCanvas(docW, docH);
      const fctx = flat.getContext('2d');
      if (fctx) fctx.drawImage(l.canvas, l.offsetX, l.offsetY);
      const nc = createCanvas(nw, nh);
      const ctx = nc.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.translate(nw / 2, nh / 2);
        ctx.rotate((deg * Math.PI) / 180);
        ctx.drawImage(flat, -docW / 2, -docH / 2);
        ctx.restore();
      }
      return { ...l, offsetX: 0, offsetY: 0, canvas: nc };
    });
    setDocW(nw);
    setDocH(nh);
    setLayers(nextLayers);
    setSelection(EMPTY_SELECTION);
    pushHistory(`Rotacionar ${deg > 0 ? '+' : ''}${deg}°`, nextLayers, nw, nh);
  };

  const applyResizeDialog = () => {
    const nw = clamp(Math.round(resizeW), 16, 4096);
    const nh = clamp(Math.round(resizeH), 16, 4096);
    const nextLayers = layers.map((l) => {
      const nc = createCanvas(nw, nh);
      const ctx = nc.getContext('2d');
      if (ctx) {
        if (resizeMode === 'scale') {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(l.canvas, l.offsetX, l.offsetY, docW, docH, 0, 0, nw, nh);
        } else {
          ctx.drawImage(l.canvas, l.offsetX, l.offsetY);
        }
      }
      return { ...l, offsetX: 0, offsetY: 0, canvas: nc };
    });
    setDocW(nw);
    setDocH(nh);
    setLayers(nextLayers);
    setSelection(EMPTY_SELECTION);
    setDialog('none');
    pushHistory(resizeMode === 'scale' ? 'Escalar imagem' : 'Tamanho da tela', nextLayers, nw, nh);
    showToast(`Dimensões atualizadas para ${nw}×${nh} px.`);
  };

  // Instant pixel filters
  const applyInstantFilter = (
    label: string,
    fn: (src: ImageData, mask: Uint8Array | null) => ImageData
  ) => {
    if (!activeLayer || activeLayer.locked) {
      showToast('Camada bloqueada ou inexistente.');
      return;
    }
    const ctx = activeLayer.canvas.getContext('2d');
    if (!ctx) return;
    const src = ctx.getImageData(0, 0, activeLayer.canvas.width, activeLayer.canvas.height);
    const selMask = buildSelectionMaskCanvas(selection, docW, docH);
    const result = fn(src, selMask);
    ctx.putImageData(result, 0, 0);
    bump();
    pushHistory(label);
    showToast(`${label} aplicado em "${activeLayer.name}".`);
  };

  // Interactive adjustment dialog with live canvas preview
  const openAdjustmentDialog = (kind: GimpAdjustmentKind) => {
    if (!activeLayer || activeLayer.locked) {
      showToast('Selecione uma camada desbloqueada.');
      return;
    }
    const ctx = activeLayer.canvas.getContext('2d');
    if (!ctx) return;
    adjOriginalRef.current = ctx.getImageData(0, 0, activeLayer.canvas.width, activeLayer.canvas.height);
    adjLayerIdRef.current = activeLayer.id;
    setAdjKind(kind);
    setAdjParams({ ...DEFAULT_ADJUSTMENT_PARAMS });
    setDialog('adjust');
    setOpenMenu(null);
  };

  useEffect(() => {
    if (dialog !== 'adjust' || !adjOriginalRef.current || !adjLayerIdRef.current) return;
    const target = layers.find((l) => l.id === adjLayerIdRef.current);
    if (!target) return;
    const ctx = target.canvas.getContext('2d');
    if (!ctx) return;
    const selMask = buildSelectionMaskCanvas(selection, docW, docH);
    const preview = processAdjustment(adjOriginalRef.current, adjKind, adjParams, selMask);
    ctx.putImageData(preview, 0, 0);
    bump();
  }, [dialog, adjKind, adjParams, layers, selection, docW, docH, bump]);

  const cancelAdjustment = () => {
    if (adjOriginalRef.current && adjLayerIdRef.current) {
      const target = layers.find((l) => l.id === adjLayerIdRef.current);
      const ctx = target?.canvas.getContext('2d');
      if (ctx) ctx.putImageData(adjOriginalRef.current, 0, 0);
      bump();
    }
    adjOriginalRef.current = null;
    adjLayerIdRef.current = null;
    setDialog('none');
  };

  const commitAdjustment = () => {
    const label = ADJUSTMENT_LABELS[adjKind];
    adjOriginalRef.current = null;
    adjLayerIdRef.current = null;
    setDialog('none');
    pushHistory(label);
    showToast(`${label} aplicado.`);
  };

  // Text insertion
  const commitText = () => {
    if (!activeLayer || activeLayer.locked || !textDraft.trim()) {
      setDialog('none');
      return;
    }
    const ctx = activeLayer.canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.fillStyle = fgColor;
    ctx.globalAlpha = brushOpacity / 100;
    ctx.font = `${textItalic ? 'italic ' : ''}${textBold ? 'bold ' : ''}${textSize}px ${textFont}`;
    ctx.textBaseline = 'top';
    const lines = textDraft.split('\n');
    lines.forEach((line, i) => {
      ctx.fillText(line, textPos.x - activeLayer.offsetX, textPos.y - activeLayer.offsetY + i * textSize * 1.2);
    });
    ctx.restore();
    setDialog('none');
    bump();
    pushHistory('Inserir texto');
  };

  // File I/O
  const createNewDocument = () => {
    const w = clamp(Math.round(newW), 32, 4096);
    const h = clamp(Math.round(newH), 32, 4096);
    const fill =
      newBgMode === 'white'
        ? '#ffffff'
        : newBgMode === 'fg'
          ? fgColor
          : newBgMode === 'bg'
            ? bgColor
            : 'transparent';
    const base = createEmptyLayer(w, h, 'Plano de Fundo', fill);
    const nextLayers = [base];
    setDocName(newName.trim() || 'Nova Imagem');
    setDocW(w);
    setDocH(h);
    setLayers(nextLayers);
    setActiveLayerId(base.id);
    setSelection(EMPTY_SELECTION);
    const snap = createSnapshot('Novo documento', w, h, base.id, nextLayers);
    setHistory([snap]);
    setHistoryIdx(0);
    setDirty(false);
    setDialog('none');
    window.setTimeout(fitZoom, 30);
    showToast(`Novo documento criado (${w}×${h} px).`);
  };

  const handleOpenImageFile = async (file: File, asNewLayer = false) => {
    try {
      const { canvas, name } = await loadImageFileToCanvas(file);
      if (asNewLayer) {
        const lyr: GimpLayer = {
          id: makeLayerId(),
          name,
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          offsetX: Math.max(0, Math.round((docW - canvas.width) / 2)),
          offsetY: Math.max(0, Math.round((docH - canvas.height) / 2)),
          canvas,
        };
        const next = [...layers, lyr];
        setLayers(next);
        setActiveLayerId(lyr.id);
        pushHistory(`Importar camada "${name}"`, next, docW, docH, lyr.id);
        showToast(`Camada "${name}" importada.`);
      } else {
        const w = canvas.width;
        const h = canvas.height;
        const lyr: GimpLayer = {
          id: makeLayerId(),
          name,
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          offsetX: 0,
          offsetY: 0,
          canvas,
        };
        const next = [lyr];
        setDocName(name);
        setExportFileName(name);
        setDocW(w);
        setDocH(h);
        setLayers(next);
        setActiveLayerId(lyr.id);
        setSelection(EMPTY_SELECTION);
        const snap = createSnapshot(`Abrir ${name}`, w, h, lyr.id, next);
        setHistory([snap]);
        setHistoryIdx(0);
        setDirty(false);
        window.setTimeout(fitZoom, 30);
        showToast(`Imagem "${file.name}" aberta (${w}×${h} px).`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao abrir imagem.');
    }
  };

  const handleSaveProject = () => {
    const project = serializeGimpProject(docName, docW, docH, activeLayerId, layers);
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const safeName = (docName || 'projeto').toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
    triggerDownload(blob, `${safeName}.gimp.json`);
    setDirty(false);
    showToast('Projeto salvo (.gimp.json com todas as camadas).');
  };

  const handleLoadProjectFile = async (file: File) => {
    try {
      const text = await file.text();
      const loaded = await deserializeGimpProject(text);
      setDocName(loaded.name);
      setDocW(loaded.width);
      setDocH(loaded.height);
      setLayers(loaded.layers);
      setActiveLayerId(loaded.activeLayerId);
      setSelection(EMPTY_SELECTION);
      const snap = createSnapshot(`Abrir projeto ${loaded.name}`, loaded.width, loaded.height, loaded.activeLayerId, loaded.layers);
      setHistory([snap]);
      setHistoryIdx(0);
      setDirty(false);
      window.setTimeout(fitZoom, 30);
      showToast(`Projeto "${loaded.name}" restaurado (${loaded.layers.length} camadas).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao abrir projeto.');
    }
  };

  const handleExport = async () => {
    const flat = createCanvas(docW, docH);
    compositeLayersToCanvas(flat, layers, docW, docH, {
      backgroundColor: exportFlattenWhite || exportFormat === 'image/jpeg' ? '#ffffff' : undefined,
    });
    const blob = await exportCanvasAsBlob(flat, exportFormat, exportQuality / 100);
    const ext = exportFormat === 'image/png' ? 'png' : exportFormat === 'image/jpeg' ? 'jpg' : 'webp';
    const base = (exportFileName || docName || 'imagem').trim().replace(/\.[^.]+$/, '');
    triggerDownload(blob, `${base}.${ext}`);
    setDirty(false);
    setDialog('none');
    showToast(`Exportado como ${base}.${ext} (${Math.max(1, Math.round(blob.size / 1024))} KB).`);
  };

  // Drag-and-drop image import
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.name.endsWith('.json')) {
      void handleLoadProjectFile(file);
    } else if (file.type.startsWith('image/')) {
      void handleOpenImageFile(file, true);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceDownRef.current = true;
      }
      const root = rootRef.current;
      if (!root || !root.contains(document.activeElement) && document.activeElement !== document.body) {
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && key === 'a') {
        e.preventDefault();
        setSelection({ kind: 'rect', x: 0, y: 0, w: docW, h: docH });
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        setSelection(EMPTY_SELECTION);
        return;
      }
      if (mod && key === 'c') {
        e.preventDefault();
        copySelection(false);
        return;
      }
      if (mod && key === 'x') {
        e.preventDefault();
        copySelection(true);
        return;
      }
      if (mod && key === 'v') {
        e.preventDefault();
        pasteClipboard();
        return;
      }
      if (mod && key === 's') {
        e.preventDefault();
        handleSaveProject();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection.kind !== 'none') {
          e.preventDefault();
          clearSelectionPixels();
        }
        return;
      }
      if (e.key === 'Escape') {
        setOpenMenu(null);
        if (dialog === 'adjust') cancelAdjustment();
        else if (dialog !== 'none') setDialog('none');
        return;
      }

      if (!mod && !e.altKey) {
        const match = TOOL_DEFS.find((t) => t.shortcut.toLowerCase() === key);
        if (match) {
          setTool(match.id);
        } else if (key === '[') {
          setBrushSize((s) => Math.max(1, s - 2));
        } else if (key === ']') {
          setBrushSize((s) => Math.min(200, s + 2));
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDownRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  // Wheel zoom
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || tool === 'zoom') {
      e.preventDefault();
      setZoom((z) => clamp(e.deltaY < 0 ? z * 1.12 : z / 1.12, 0.1, 6));
    }
  };

  // Close menus on outside click
  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [openMenu]);

  const activeToolDef = TOOL_DEFS.find((t) => t.id === tool) ?? TOOL_DEFS[0];
  const [fgR, fgG, fgB] = hexToRgba(fgColor);
  const [fgH, fgS, fgL] = rgbToHsl(fgR, fgG, fgB);

  const menuItemClass =
    'flex w-full items-center justify-between gap-6 px-3 py-1.5 text-left text-[12px] text-zinc-200 hover:bg-sky-600 hover:text-white transition-colors whitespace-nowrap';

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      className="flex h-full w-full flex-col overflow-hidden bg-[#1e2024] text-zinc-200 select-none outline-none"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      {/* Hidden File Inputs */}
      <input
        ref={fileOpenInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleOpenImageFile(f, false);
          e.target.value = '';
        }}
      />
      <input
        ref={importLayerInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleOpenImageFile(f, true);
          e.target.value = '';
        }}
      />
      <input
        ref={projectOpenInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleLoadProjectFile(f);
          e.target.value = '';
        }}
      />

      {/* TOP MENU BAR (GIMP Style) */}
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-zinc-800 bg-[#26292f] px-2 text-[12px]">
        <div className="flex items-center gap-0.5" onMouseDown={(e) => e.stopPropagation()}>
          {(
            [
              { id: 'file', label: 'Arquivo' },
              { id: 'edit', label: 'Editar' },
              { id: 'select', label: 'Selecionar' },
              { id: 'image', label: 'Imagem' },
              { id: 'layer', label: 'Camada' },
              { id: 'colors', label: 'Cores' },
              { id: 'filters', label: 'Filtros' },
              { id: 'view', label: 'Visualizar' },
            ] as { id: MenuId; label: string }[]
          ).map((m) => (
            <div key={m.id} className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((cur) => (cur === m.id ? null : m.id))}
                onMouseEnter={() => openMenu && setOpenMenu(m.id)}
                className={`rounded px-2 py-1 whitespace-nowrap transition-colors ${
                  openMenu === m.id
                    ? 'bg-sky-600 text-white'
                    : 'text-zinc-200 hover:bg-zinc-700/70'
                }`}
              >
                {m.label}
              </button>

              {openMenu === m.id && (
                <div className="absolute left-0 top-full z-50 mt-0.5 min-w-[230px] rounded border border-zinc-700 bg-[#2a2e35] py-1 shadow-xl">
                  {m.id === 'file' && (
                    <>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          setDialog('new');
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <FilePlus className="h-3.5 w-3.5" /> Novo...
                        </span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          fileOpenInputRef.current?.click();
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <FolderOpen className="h-3.5 w-3.5" /> Abrir Imagem...
                        </span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          importLayerInputRef.current?.click();
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <Layers className="h-3.5 w-3.5" /> Abrir como Camada...
                        </span>
                      </button>
                      <div className="my-1 h-px bg-zinc-700" />
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          projectOpenInputRef.current?.click();
                        }}
                      >
                        <span>Abrir Projeto (.gimp.json)...</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          handleSaveProject();
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <Save className="h-3.5 w-3.5" /> Salvar Projeto (.json)
                        </span>
                        <span className="text-[10px] text-zinc-400">Ctrl+S</span>
                      </button>
                      <div className="my-1 h-px bg-zinc-700" />
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          setExportFileName(docName || 'imagem');
                          setDialog('export');
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <Download className="h-3.5 w-3.5" /> Exportar como PNG / JPG / WebP...
                        </span>
                      </button>
                    </>
                  )}

                  {m.id === 'edit' && (
                    <>
                      <button
                        type="button"
                        disabled={historyIdx <= 0}
                        className={`${menuItemClass} disabled:opacity-40`}
                        onClick={() => {
                          setOpenMenu(null);
                          undo();
                        }}
                      >
                        <span>Desfazer</span>
                        <span className="text-[10px] text-zinc-400">Ctrl+Z</span>
                      </button>
                      <button
                        type="button"
                        disabled={historyIdx >= history.length - 1}
                        className={`${menuItemClass} disabled:opacity-40`}
                        onClick={() => {
                          setOpenMenu(null);
                          redo();
                        }}
                      >
                        <span>Refazer</span>
                        <span className="text-[10px] text-zinc-400">Ctrl+Y</span>
                      </button>
                      <div className="my-1 h-px bg-zinc-700" />
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          copySelection(true);
                        }}
                      >
                        <span>Recortar</span>
                        <span className="text-[10px] text-zinc-400">Ctrl+X</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          copySelection(false);
                        }}
                      >
                        <span>Copiar</span>
                        <span className="text-[10px] text-zinc-400">Ctrl+C</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          pasteClipboard();
                        }}
                      >
                        <span>Colar como Nova Camada</span>
                        <span className="text-[10px] text-zinc-400">Ctrl+V</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          clearSelectionPixels();
                        }}
                      >
                        <span>Limpar</span>
                        <span className="text-[10px] text-zinc-400">Del</span>
                      </button>
                      <div className="my-1 h-px bg-zinc-700" />
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          fillSelection(fgColor);
                        }}
                      >
                        <span>Preencher com Cor de Frente</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          fillSelection(bgColor);
                        }}
                      >
                        <span>Preencher com Cor de Fundo</span>
                      </button>
                    </>
                  )}

                  {m.id === 'select' && (
                    <>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          setSelection({ kind: 'rect', x: 0, y: 0, w: docW, h: docH });
                        }}
                      >
                        <span>Selecionar Tudo</span>
                        <span className="text-[10px] text-zinc-400">Ctrl+A</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          setSelection(EMPTY_SELECTION);
                        }}
                      >
                        <span>Nenhuma Seleção</span>
                        <span className="text-[10px] text-zinc-400">Ctrl+D</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          invertSelection();
                        }}
                      >
                        <span>Inverter Seleção</span>
                      </button>
                    </>
                  )}

                  {m.id === 'image' && (
                    <>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          setResizeMode('scale');
                          setResizeW(docW);
                          setResizeH(docH);
                          setDialog('resize');
                        }}
                      >
                        <span>Redimensionar / Escalar Imagem...</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          setResizeMode('canvas');
                          setResizeW(docW);
                          setResizeH(docH);
                          setDialog('resize');
                        }}
                      >
                        <span>Tamanho da Tela de Pintura...</span>
                      </button>
                      <div className="my-1 h-px bg-zinc-700" />
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          flipDocument('h');
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <FlipHorizontal className="h-3.5 w-3.5" /> Espelhar Horizontalmente
                        </span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          flipDocument('v');
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <FlipVertical className="h-3.5 w-3.5" /> Espelhar Verticalmente
                        </span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          rotateDocument(90);
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <RotateCw className="h-3.5 w-3.5" /> Rotacionar 90° Horário
                        </span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          rotateDocument(-90);
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <RotateCcw className="h-3.5 w-3.5" /> Rotacionar 90° Anti-horário
                        </span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          rotateDocument(180);
                        }}
                      >
                        <span>Rotacionar 180°</span>
                      </button>
                      <div className="my-1 h-px bg-zinc-700" />
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          flattenImage();
                        }}
                      >
                        <span>Achatar Imagem</span>
                      </button>
                    </>
                  )}

                  {m.id === 'layer' && (
                    <>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          addNewLayer();
                        }}
                      >
                        <span>Nova Camada</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          duplicateActiveLayer();
                        }}
                      >
                        <span>Duplicar Camada</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          mergeLayerDown();
                        }}
                      >
                        <span>Mesclar Abaixo</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          moveLayer('up');
                        }}
                      >
                        <span>Mover Acima</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          moveLayer('down');
                        }}
                      >
                        <span>Mover Abaixo</span>
                      </button>
                      <div className="my-1 h-px bg-zinc-700" />
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          deleteActiveLayer();
                        }}
                      >
                        <span>Excluir Camada</span>
                      </button>
                    </>
                  )}

                  {m.id === 'colors' && (
                    <>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => openAdjustmentDialog('brightness-contrast')}
                      >
                        <span>Brilho e Contraste...</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => openAdjustmentDialog('hue-saturation')}
                      >
                        <span>Matiz e Saturação...</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => openAdjustmentDialog('levels')}
                      >
                        <span>Níveis e Gama...</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          applyInstantFilter('Níveis Automáticos', processAutoLevels);
                        }}
                      >
                        <span>Níveis Automáticos</span>
                      </button>
                      <div className="my-1 h-px bg-zinc-700" />
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          applyInstantFilter('Inverter Cores', processInvert);
                        }}
                      >
                        <span>Inverter Cores</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          applyInstantFilter('Dessaturar', processGrayscale);
                        }}
                      >
                        <span>Dessaturar (Escala de Cinza)</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          applyInstantFilter('Sépia', processSepia);
                        }}
                      >
                        <span>Tom Sépia</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => openAdjustmentDialog('posterize')}
                      >
                        <span>Posterizar...</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => openAdjustmentDialog('threshold')}
                      >
                        <span>Limiar...</span>
                      </button>
                    </>
                  )}

                  {m.id === 'filters' && (
                    <>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => openAdjustmentDialog('blur')}
                      >
                        <span>Desfoque Gaussiano...</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => openAdjustmentDialog('sharpen')}
                      >
                        <span>Nitidez...</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          applyInstantFilter('Relevo', processEmboss);
                        }}
                      >
                        <span>Relevo (Emboss)</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          applyInstantFilter('Detectar Bordas', processEdgeDetect);
                        }}
                      >
                        <span>Detectar Bordas (Sobel)</span>
                      </button>
                      <div className="my-1 h-px bg-zinc-700" />
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => openAdjustmentDialog('noise')}
                      >
                        <span>Adicionar Ruído...</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => openAdjustmentDialog('pixelate')}
                      >
                        <span>Pixelizar / Mosaico...</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => openAdjustmentDialog('vignette')}
                      >
                        <span>Vinheta...</span>
                      </button>
                    </>
                  )}

                  {m.id === 'view' && (
                    <>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          fitZoom();
                        }}
                      >
                        <span>Ajustar à Janela</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          setZoom(1);
                        }}
                      >
                        <span>Zoom 100%</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          setZoom(2);
                        }}
                      >
                        <span>Zoom 200%</span>
                      </button>
                      <div className="my-1 h-px bg-zinc-700" />
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          setShowGrid((g) => !g);
                        }}
                      >
                        <span>{showGrid ? 'Ocultar Grade' : 'Mostrar Grade'}</span>
                      </button>
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          setOpenMenu(null);
                          setShowRulers((r) => !r);
                        }}
                      >
                        <span>{showRulers ? 'Ocultar Réguas' : 'Mostrar Réguas'}</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Right Quick Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            disabled={historyIdx <= 0}
            title="Desfazer (Ctrl+Z)"
            className="rounded p-1 text-zinc-300 hover:bg-zinc-700 disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={historyIdx >= history.length - 1}
            title="Refazer (Ctrl+Y)"
            className="rounded p-1 text-zinc-300 hover:bg-zinc-700 disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <div className="mx-1 h-4 w-px bg-zinc-700" />
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            title="Alternar Grade"
            className={`rounded p-1 transition-colors ${showGrid ? 'bg-sky-600 text-white' : 'text-zinc-300 hover:bg-zinc-700'}`}
          >
            <Grid3x3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowRulers((r) => !r)}
            title="Alternar Réguas"
            className={`rounded p-1 transition-colors ${showRulers ? 'bg-sky-600 text-white' : 'text-zinc-300 hover:bg-zinc-700'}`}
          >
            <Ruler className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={fitZoom}
            title="Ajustar à Janela"
            className="rounded p-1 text-zinc-300 hover:bg-zinc-700"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <div className="mx-1 h-4 w-px bg-zinc-700" />
          <button
            type="button"
            onClick={() => {
              setExportFileName(docName || 'imagem');
              setDialog('export');
            }}
            className="flex items-center gap-1.5 rounded bg-sky-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-sky-500 transition-colors whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            Exportar
          </button>
        </div>
      </div>

      {/* MAIN 3-COLUMN GIMP WORKSPACE */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT DOCK: Toolbox + Tool Options */}
        <aside className="flex w-[206px] shrink-0 flex-col border-r border-zinc-800 bg-[#25282e]">
          {/* Toolbox Grid */}
          <div className="border-b border-zinc-800 p-2">
            <div className="grid grid-cols-5 gap-1">
              {TOOL_DEFS.map((t) => {
                const Icon = t.icon;
                const active = tool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTool(t.id)}
                    title={`${t.label}${t.shortcut ? ` (${t.shortcut})` : ''}`}
                    className={`flex h-8 w-full items-center justify-center rounded-[3px] border transition-colors ${
                      active
                        ? 'border-sky-500 bg-sky-600/30 text-sky-200'
                        : 'border-transparent bg-zinc-800/60 text-zinc-300 hover:border-zinc-600 hover:bg-zinc-700/70'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>

            {/* Foreground / Background color chips */}
            <div className="mt-2.5 flex items-center justify-between px-1">
              <div className="relative h-10 w-12">
                <button
                  type="button"
                  title={`Cor de Fundo: ${bgColor.toUpperCase()}`}
                  onClick={() => setRightTab('colors')}
                  className="absolute bottom-0 right-0 h-6 w-6 rounded-[2px] border border-zinc-400 shadow"
                  style={{ backgroundColor: bgColor }}
                />
                <button
                  type="button"
                  title={`Cor de Frente: ${fgColor.toUpperCase()}`}
                  onClick={() => setRightTab('colors')}
                  className="absolute left-0 top-0 h-6 w-6 rounded-[2px] border border-white shadow"
                  style={{ backgroundColor: fgColor }}
                />
              </div>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  title="Trocar frente e fundo"
                  onClick={() => {
                    setFgColor(bgColor);
                    setBgColor(fgColor);
                  }}
                  className="flex items-center gap-1 rounded bg-zinc-700/70 px-1.5 py-0.5 text-[10px] text-zinc-200 hover:bg-zinc-600"
                >
                  <ArrowLeftRight className="h-3 w-3" /> Inverter
                </button>
                <button
                  type="button"
                  title="Restaurar preto e branco"
                  onClick={() => {
                    setFgColor('#000000');
                    setBgColor('#ffffff');
                  }}
                  className="rounded bg-zinc-700/70 px-1.5 py-0.5 text-[10px] text-zinc-200 hover:bg-zinc-600"
                >
                  P / B
                </button>
              </div>
            </div>
          </div>

          {/* Tool Options */}
          <div className="flex-1 space-y-3 overflow-y-auto p-2.5 text-[11px]">
            <div>
              <div className="font-semibold text-zinc-100">{activeToolDef.label}</div>
              <div className="text-[10px] text-zinc-400">
                {activeToolDef.shortcut ? `Atalho: ${activeToolDef.shortcut}` : 'Ferramenta de desenho'}
              </div>
            </div>

            {['brush', 'pencil', 'eraser', 'blur', 'clone', 'shape-line', 'shape-rect', 'shape-ellipse'].includes(tool) && (
              <label className="block space-y-1">
                <div className="flex justify-between text-zinc-300 tabular-nums">
                  <span>Tamanho</span>
                  <span>{brushSize} px</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={180}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </label>
            )}

            {['brush', 'eraser'].includes(tool) && (
              <label className="block space-y-1">
                <div className="flex justify-between text-zinc-300 tabular-nums">
                  <span>Dureza</span>
                  <span>{brushHardness}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={brushHardness}
                  onChange={(e) => setBrushHardness(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </label>
            )}

            {['brush', 'pencil', 'eraser', 'bucket', 'gradient', 'blur', 'clone', 'text', 'shape-line', 'shape-rect', 'shape-ellipse'].includes(tool) && (
              <label className="block space-y-1">
                <div className="flex justify-between text-zinc-300 tabular-nums">
                  <span>Opacidade</span>
                  <span>{brushOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={brushOpacity}
                  onChange={(e) => setBrushOpacity(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </label>
            )}

            {['bucket', 'select-wand'].includes(tool) && (
              <>
                <label className="block space-y-1">
                  <div className="flex justify-between text-zinc-300 tabular-nums">
                    <span>Tolerância</span>
                    <span>{tolerance}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={255}
                    value={tolerance}
                    onChange={(e) => setTolerance(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
                {tool === 'select-wand' && (
                  <label className="flex items-center gap-2 text-zinc-300">
                    <input
                      type="checkbox"
                      checked={contiguous}
                      onChange={(e) => setContiguous(e.target.checked)}
                      className="accent-sky-500"
                    />
                    <span>Apenas região contígua</span>
                  </label>
                )}
              </>
            )}

            {['shape-rect', 'shape-ellipse'].includes(tool) && (
              <label className="flex items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={shapeFill}
                  onChange={(e) => setShapeFill(e.target.checked)}
                  className="accent-sky-500"
                />
                <span>Preencher forma</span>
              </label>
            )}

            {tool === 'gradient' && (
              <div className="space-y-1">
                <div className="text-zinc-300">Tipo de degradê</div>
                <div className="grid grid-cols-2 gap-1">
                  {(['linear', 'radial'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGradientType(g)}
                      className={`rounded py-1 text-[11px] transition-colors ${
                        gradientType === g
                          ? 'bg-sky-600 text-white'
                          : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                      }`}
                    >
                      {g === 'linear' ? 'Linear' : 'Radial'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tool === 'clone' && (
              <div className="rounded border border-zinc-700 bg-zinc-800/60 p-2 text-[10px] leading-relaxed text-zinc-300">
                {cloneSource
                  ? `Origem definida em X:${cloneSource.x} Y:${cloneSource.y}. Arraste para clonar.`
                  : 'Segure Alt e clique na imagem para marcar o ponto de origem do carimbo.'}
              </div>
            )}

            <div className="border-t border-zinc-800 pt-2.5">
              <div className="mb-1.5 text-[10px] font-medium text-zinc-400">Zoom da visualização</div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => clamp(z / 1.2, 0.1, 6))}
                  className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-200 hover:bg-zinc-700"
                >
                  −
                </button>
                <span className="flex-1 text-center text-[11px] tabular-nums text-zinc-200">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => clamp(z * 1.2, 0.1, 6))}
                  className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-200 hover:bg-zinc-700"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* CENTER CANVAS VIEWPORT */}
        <div
          ref={viewportRef}
          onWheel={handleWheel}
          className={`relative flex flex-1 overflow-auto bg-[#17191c] ${isDragOver ? 'ring-2 ring-inset ring-sky-500' : ''}`}
        >
          <div className="relative m-auto p-6">
            {/* Optional Rulers */}
            {showRulers && (
              <>
                <div
                  className="pointer-events-none absolute -top-4 left-6 flex h-4 items-end overflow-hidden border-b border-zinc-700 bg-[#23262b] text-[9px] text-zinc-400 tabular-nums"
                  style={{ width: Math.round(docW * zoom) }}
                >
                  {Array.from({ length: Math.ceil(docW / 100) + 1 }).map((_, idx) => (
                    <span
                      key={idx}
                      className="absolute bottom-0 border-l border-zinc-500 pl-0.5"
                      style={{ left: Math.round(idx * 100 * zoom) }}
                    >
                      {idx * 100}
                    </span>
                  ))}
                </div>
                <div
                  className="pointer-events-none absolute -left-5 top-6 w-5 overflow-hidden border-r border-zinc-700 bg-[#23262b] text-[8px] text-zinc-400 tabular-nums"
                  style={{ height: Math.round(docH * zoom) }}
                >
                  {Array.from({ length: Math.ceil(docH / 100) + 1 }).map((_, idx) => (
                    <span
                      key={idx}
                      className="absolute right-0.5 border-t border-zinc-500 pt-0.5"
                      style={{ top: Math.round(idx * 100 * zoom) }}
                    >
                      {idx * 100}
                    </span>
                  ))}
                </div>
              </>
            )}

            <div
              className="relative shadow-2xl ring-1 ring-black/60"
              style={{
                ...CHECKER_STYLE,
                width: Math.round(docW * zoom),
                height: Math.round(docH * zoom),
              }}
            >
              <canvas
                ref={displayCanvasRef}
                className="block h-full w-full"
                style={{ imageRendering: zoom >= 2 ? 'pixelated' : 'auto' }}
              />
              <canvas
                ref={overlayCanvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={() => {
                  setCursorPos(null);
                  if (drawingRef.current) handlePointerUp();
                }}
                className={`absolute inset-0 h-full w-full ${
                  tool === 'move'
                    ? 'cursor-move'
                    : tool === 'eyedropper'
                      ? 'cursor-crosshair'
                      : tool === 'zoom'
                        ? 'cursor-zoom-in'
                        : tool === 'text'
                          ? 'cursor-text'
                          : 'cursor-crosshair'
                }`}
              />
            </div>
          </div>

          {isDragOver && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-sky-950/60 backdrop-blur-[1px]">
              <div className="flex items-center gap-2 rounded border border-sky-400 bg-zinc-900/90 px-4 py-2 text-sm text-sky-200 shadow-lg">
                <ImageIcon className="h-4 w-4" /> Solte para importar como nova camada
              </div>
            </div>
          )}
        </div>

        {/* RIGHT DOCK: Layers, Colors, History, Histogram */}
        <aside className="flex w-[256px] shrink-0 flex-col border-l border-zinc-800 bg-[#25282e]">
          {/* Dock Tabs */}
          <div className="flex border-b border-zinc-800 bg-[#202328]">
            {(
              [
                { id: 'layers', label: 'Camadas', icon: Layers },
                { id: 'colors', label: 'Cores', icon: Palette },
                { id: 'history', label: 'Histórico', icon: History },
                { id: 'histogram', label: 'Níveis', icon: BarChart3 },
              ] as { id: RightTab; label: string; icon: React.FC<{ className?: string }> }[]
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRightTab(tab.id)}
                  title={tab.label}
                  className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] transition-colors ${
                    rightTab === tab.id
                      ? 'border-b-2 border-sky-500 bg-[#25282e] text-sky-300'
                      : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB: LAYERS */}
          {rightTab === 'layers' && (
            <div className="flex min-h-0 flex-1 flex-col">
              {/* Active Layer Blend + Opacity */}
              <div className="space-y-2 border-b border-zinc-800 p-2.5 text-[11px]">
                <label className="flex items-center gap-2">
                  <span className="w-10 text-zinc-400">Modo</span>
                  <select
                    value={activeLayer?.blendMode ?? 'source-over'}
                    disabled={!activeLayer}
                    onChange={(e) => {
                      if (!activeLayer) return;
                      updateLayerProp(activeLayer.id, { blendMode: e.target.value as GimpBlendMode });
                      pushHistory('Modo de mesclagem');
                    }}
                    className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1 text-[11px] text-zinc-100 outline-none focus:border-sky-500"
                  >
                    {GIMP_BLEND_MODES.map((bm) => (
                      <option key={bm.value} value={bm.value}>
                        {bm.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-zinc-300 tabular-nums">
                    <span>Opacidade</span>
                    <span>{activeLayer?.opacity ?? 100}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    disabled={!activeLayer}
                    value={activeLayer?.opacity ?? 100}
                    onChange={(e) => {
                      if (!activeLayer) return;
                      updateLayerProp(activeLayer.id, { opacity: Number(e.target.value) });
                    }}
                    onMouseUp={() => activeLayer && pushHistory('Opacidade da camada')}
                    className="w-full accent-sky-500"
                  />
                </label>
              </div>

              {/* Layer Stack (top-to-bottom visually) */}
              <div className="flex-1 space-y-1 overflow-y-auto p-1.5">
                {[...layers].reverse().map((lyr) => {
                  const isActive = lyr.id === activeLayer?.id;
                  return (
                    <div
                      key={lyr.id}
                      onClick={() => setActiveLayerId(lyr.id)}
                      className={`flex items-center gap-1.5 rounded-[3px] border px-1.5 py-1.5 transition-colors cursor-pointer ${
                        isActive
                          ? 'border-sky-500/80 bg-sky-600/20'
                          : 'border-transparent bg-zinc-800/40 hover:bg-zinc-800'
                      }`}
                    >
                      <button
                        type="button"
                        title={lyr.visible ? 'Ocultar camada' : 'Mostrar camada'}
                        onClick={(e) => {
                          e.stopPropagation();
                          updateLayerProp(lyr.id, { visible: !lyr.visible });
                        }}
                        className="p-0.5 text-zinc-300 hover:text-white"
                      >
                        {lyr.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-zinc-500" />}
                      </button>

                      <LayerThumb layer={lyr} version={renderTick} docW={docW} docH={docH} />

                      <div className="min-w-0 flex-1">
                        {renamingId === lyr.id ? (
                          <input
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onBlur={() => {
                              if (renameDraft.trim()) updateLayerProp(lyr.id, { name: renameDraft.trim() });
                              setRenamingId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                if (renameDraft.trim()) updateLayerProp(lyr.id, { name: renameDraft.trim() });
                                setRenamingId(null);
                              }
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            className="w-full rounded bg-zinc-900 px-1 text-[11px] text-white outline-none ring-1 ring-sky-500"
                          />
                        ) : (
                          <div
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setRenamingId(lyr.id);
                              setRenameDraft(lyr.name);
                            }}
                            className="truncate text-[11px] font-medium text-zinc-100"
                          >
                            {lyr.name}
                          </div>
                        )}
                        <div className="truncate text-[9px] text-zinc-400 tabular-nums">
                          {GIMP_BLEND_MODES.find((b) => b.value === lyr.blendMode)?.label ?? 'Normal'} · {lyr.opacity}%
                        </div>
                      </div>

                      <button
                        type="button"
                        title={lyr.locked ? 'Desbloquear camada' : 'Bloquear camada'}
                        onClick={(e) => {
                          e.stopPropagation();
                          updateLayerProp(lyr.id, { locked: !lyr.locked });
                        }}
                        className="p-0.5 text-zinc-400 hover:text-white"
                      >
                        {lyr.locked ? <Lock className="h-3 w-3 text-amber-400" /> : <Unlock className="h-3 w-3" />}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Layer Action Buttons */}
              <div className="flex items-center justify-between border-t border-zinc-800 bg-[#202328] px-1.5 py-1.5">
                <button type="button" onClick={addNewLayer} title="Nova Camada" className="rounded p-1.5 text-zinc-300 hover:bg-zinc-700 hover:text-white">
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={duplicateActiveLayer} title="Duplicar Camada" className="rounded p-1.5 text-zinc-300 hover:bg-zinc-700 hover:text-white">
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => moveLayer('up')} title="Subir Camada" className="rounded p-1.5 text-zinc-300 hover:bg-zinc-700 hover:text-white">
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => moveLayer('down')} title="Descer Camada" className="rounded p-1.5 text-zinc-300 hover:bg-zinc-700 hover:text-white">
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={mergeLayerDown} title="Mesclar Abaixo" className="rounded p-1.5 text-zinc-300 hover:bg-zinc-700 hover:text-white">
                  <Merge className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={deleteActiveLayer} title="Excluir Camada" className="rounded p-1.5 text-rose-400 hover:bg-rose-900/50 hover:text-rose-200">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* TAB: COLORS */}
          {rightTab === 'colors' && (
            <div className="flex-1 space-y-3 overflow-y-auto p-2.5 text-[11px]">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={fgColor}
                  onChange={(e) => setFgColor(e.target.value)}
                  className="h-10 w-12 cursor-pointer rounded border border-zinc-600 bg-transparent p-0"
                />
                <div className="flex-1 space-y-1">
                  <input
                    type="text"
                    value={fgColor.toUpperCase()}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      if (/^#?[0-9a-fA-F]{6}$/.test(val)) {
                        setFgColor(val.startsWith('#') ? val : `#${val}`);
                      }
                    }}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-[11px] text-zinc-100 outline-none focus:border-sky-500"
                  />
                  <div className="text-[10px] text-zinc-400 tabular-nums">
                    H:{Math.round(fgH)}° S:{Math.round(fgS)}% L:{Math.round(fgL)}%
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {(
                  [
                    { label: 'R', val: fgR, color: 'accent-red-500', ch: 0 },
                    { label: 'G', val: fgG, color: 'accent-green-500', ch: 1 },
                    { label: 'B', val: fgB, color: 'accent-blue-500', ch: 2 },
                  ] as const
                ).map((c) => (
                  <label key={c.label} className="flex items-center gap-2">
                    <span className="w-3 font-mono text-zinc-400">{c.label}</span>
                    <input
                      type="range"
                      min={0}
                      max={255}
                      value={c.val}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        const rgb = [fgR, fgG, fgB];
                        rgb[c.ch] = v;
                        setFgColor(rgbaToHex(rgb[0], rgb[1], rgb[2]));
                      }}
                      className={`flex-1 ${c.color}`}
                    />
                    <span className="w-7 text-right font-mono tabular-nums text-zinc-300">{c.val}</span>
                  </label>
                ))}
              </div>

              <div>
                <div className="mb-1.5 text-[10px] text-zinc-400">Paleta (clique esq: frente · dir: fundo)</div>
                <div className="grid grid-cols-8 gap-1">
                  {GIMP_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex.toUpperCase()}
                      onClick={() => setFgColor(hex)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setBgColor(hex);
                      }}
                      className={`h-5 w-full rounded-[2px] border transition-transform hover:scale-110 ${
                        fgColor.toLowerCase() === hex ? 'border-white ring-1 ring-sky-400' : 'border-zinc-700'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: HISTORY */}
          {rightTab === 'history' && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-1 overflow-y-auto p-1.5">
                {history.map((snap, idx) => (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() => jumpHistory(idx)}
                    className={`flex w-full items-center justify-between rounded-[3px] px-2 py-1.5 text-left text-[11px] transition-colors ${
                      idx === historyIdx
                        ? 'bg-sky-600/30 text-sky-200 ring-1 ring-sky-500/60'
                        : idx > historyIdx
                          ? 'text-zinc-500 hover:bg-zinc-800/60'
                          : 'text-zinc-200 hover:bg-zinc-800'
                    }`}
                  >
                    <span className="truncate">{snap.label}</span>
                    <span className="ml-2 text-[9px] tabular-nums text-zinc-400">#{idx + 1}</span>
                  </button>
                ))}
              </div>
              <div className="flex gap-1 border-t border-zinc-800 bg-[#202328] p-1.5">
                <button
                  type="button"
                  onClick={undo}
                  disabled={historyIdx <= 0}
                  className="flex flex-1 items-center justify-center gap-1 rounded bg-zinc-700 py-1 text-[11px] text-zinc-100 hover:bg-zinc-600 disabled:opacity-35"
                >
                  <Undo2 className="h-3 w-3" /> Desfazer
                </button>
                <button
                  type="button"
                  onClick={redo}
                  disabled={historyIdx >= history.length - 1}
                  className="flex flex-1 items-center justify-center gap-1 rounded bg-zinc-700 py-1 text-[11px] text-zinc-100 hover:bg-zinc-600 disabled:opacity-35"
                >
                  <Redo2 className="h-3 w-3" /> Refazer
                </button>
              </div>
            </div>
          )}

          {/* TAB: HISTOGRAM */}
          {rightTab === 'histogram' && (
            <div className="space-y-3 p-2.5 text-[11px]">
              <div className="text-zinc-300">Histograma RGB &amp; Luminância</div>
              <canvas
                ref={histogramCanvasRef}
                width={230}
                height={120}
                className="w-full rounded border border-zinc-700 bg-[#181a1f]"
              />
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => openAdjustmentDialog('levels')}
                  className="w-full rounded bg-zinc-700 py-1.5 text-[11px] text-zinc-100 hover:bg-zinc-600"
                >
                  Ajustar Níveis e Gama...
                </button>
                <button
                  type="button"
                  onClick={() => applyInstantFilter('Níveis Automáticos', processAutoLevels)}
                  className="w-full rounded bg-zinc-800 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                >
                  Auto Níveis
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* STATUS BAR */}
      <div className="flex h-6 shrink-0 items-center justify-between border-t border-zinc-800 bg-[#1f2227] px-2.5 text-[11px] text-zinc-400 tabular-nums">
        <div className="flex items-center gap-3 overflow-hidden">
          <span className="truncate font-medium text-zinc-200">{docName}</span>
          <span>·</span>
          <span>{docW} × {docH} px</span>
          <span>·</span>
          <span>{cursorPos ? `X: ${cursorPos.x}  Y: ${cursorPos.y}` : 'X: —  Y: —'}</span>
          {activeLayer && (
            <>
              <span>·</span>
              <span className="truncate max-w-[160px] text-zinc-300">{activeLayer.name}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {toast && <span className="text-sky-300">{toast}</span>}
          {selection.kind !== 'none' && <span className="text-amber-300">Seleção ativa</span>}
          <span>{Math.round(zoom * 100)}%</span>
        </div>
      </div>

      {/* INLINE MODALS */}
      {dialog === 'new' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded border border-zinc-700 bg-[#26292f] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-100">Criar Nova Imagem</h3>
              <button type="button" onClick={() => setDialog('none')} className="text-zinc-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-zinc-300">Nome</span>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:border-sky-500"
                />
              </label>

              <div>
                <div className="mb-1 text-zinc-300">Modelos</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {GIMP_CANVAS_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setNewW(p.width);
                        setNewH(p.height);
                      }}
                      className={`rounded border px-2 py-1 text-left transition-colors ${
                        newW === p.width && newH === p.height
                          ? 'border-sky-500 bg-sky-600/25 text-sky-200'
                          : 'border-zinc-700 bg-zinc-800/70 text-zinc-200 hover:bg-zinc-700'
                      }`}
                    >
                      <div className="font-medium">{p.label}</div>
                      <div className="text-[10px] text-zinc-400 tabular-nums">{p.note}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-zinc-300">Largura (px)</span>
                  <input
                    type="number"
                    min={32}
                    max={4096}
                    value={newW}
                    onChange={(e) => setNewW(Number(e.target.value))}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 tabular-nums text-zinc-100 outline-none focus:border-sky-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-300">Altura (px)</span>
                  <input
                    type="number"
                    min={32}
                    max={4096}
                    value={newH}
                    onChange={(e) => setNewH(Number(e.target.value))}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 tabular-nums text-zinc-100 outline-none focus:border-sky-500"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-zinc-300">Preenchimento inicial</span>
                <select
                  value={newBgMode}
                  onChange={(e) => setNewBgMode(e.target.value as 'white' | 'transparent' | 'fg' | 'bg')}
                  className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none focus:border-sky-500"
                >
                  <option value="white">Branco</option>
                  <option value="transparent">Transparente</option>
                  <option value="fg">Cor de Frente ({fgColor.toUpperCase()})</option>
                  <option value="bg">Cor de Fundo ({bgColor.toUpperCase()})</option>
                </select>
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDialog('none')}
                className="rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={createNewDocument}
                className="rounded bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
              >
                Criar
              </button>
            </div>
          </div>
        </div>
      )}

      {dialog === 'resize' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded border border-zinc-700 bg-[#26292f] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-100">
                {resizeMode === 'scale' ? 'Escalar Imagem' : 'Tamanho da Tela de Pintura'}
              </h3>
              <button type="button" onClick={() => setDialog('none')} className="text-zinc-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-zinc-300">Largura (px)</span>
                  <input
                    type="number"
                    min={16}
                    max={4096}
                    value={resizeW}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setResizeW(val);
                      if (lockRatio && docW > 0) setResizeH(Math.max(16, Math.round((val * docH) / docW)));
                    }}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 tabular-nums text-zinc-100 outline-none focus:border-sky-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-300">Altura (px)</span>
                  <input
                    type="number"
                    min={16}
                    max={4096}
                    value={resizeH}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setResizeH(val);
                      if (lockRatio && docH > 0) setResizeW(Math.max(16, Math.round((val * docW) / docH)));
                    }}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 tabular-nums text-zinc-100 outline-none focus:border-sky-500"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={lockRatio}
                  onChange={(e) => setLockRatio(e.target.checked)}
                  className="accent-sky-500"
                />
                <span>Manter proporção original</span>
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDialog('none')} className="rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800">
                Cancelar
              </button>
              <button type="button" onClick={applyResizeDialog} className="rounded bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500">
                Aplicar
              </button>
            </div>
          </div>
        </div>
      )}

      {dialog === 'text' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded border border-zinc-700 bg-[#26292f] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-100">Inserir Texto</h3>
              <button type="button" onClick={() => setDialog('none')} className="text-zinc-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <textarea
                rows={3}
                autoFocus
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                className="w-full rounded border border-zinc-700 bg-zinc-900 p-2 text-zinc-100 outline-none focus:border-sky-500"
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-zinc-300">Fonte</span>
                  <select
                    value={textFont}
                    onChange={(e) => setTextFont(e.target.value)}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100 outline-none"
                  >
                    <option value={FONT_OPTIONS[0]}>Sans-Serif</option>
                    <option value={FONT_OPTIONS[1]}>Georgia</option>
                    <option value={FONT_OPTIONS[2]}>Monospace</option>
                    <option value={FONT_OPTIONS[3]}>Impact</option>
                    <option value={FONT_OPTIONS[4]}>Trebuchet</option>
                    <option value={FONT_OPTIONS[5]}>Verdana</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-300">Tamanho (px)</span>
                  <input
                    type="number"
                    min={8}
                    max={260}
                    value={textSize}
                    onChange={(e) => setTextSize(Number(e.target.value))}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 tabular-nums text-zinc-100 outline-none"
                  />
                </label>
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-1.5 text-zinc-300">
                  <input type="checkbox" checked={textBold} onChange={(e) => setTextBold(e.target.checked)} className="accent-sky-500" />
                  <span>Negrito</span>
                </label>
                <label className="flex items-center gap-1.5 text-zinc-300">
                  <input type="checkbox" checked={textItalic} onChange={(e) => setTextItalic(e.target.checked)} className="accent-sky-500" />
                  <span>Itálico</span>
                </label>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDialog('none')} className="rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800">
                Cancelar
              </button>
              <button type="button" onClick={commitText} className="rounded bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500">
                Aplicar Texto
              </button>
            </div>
          </div>
        </div>
      )}

      {dialog === 'adjust' && (
        <div className="absolute right-6 top-12 z-50 w-72 rounded border border-zinc-600 bg-[#26292f]/95 p-3.5 shadow-2xl backdrop-blur">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-zinc-100">{ADJUSTMENT_LABELS[adjKind]}</h3>
            <button type="button" onClick={cancelAdjustment} className="text-zinc-400 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-2.5 text-[11px]">
            {adjKind === 'brightness-contrast' && (
              <>
                <label className="block space-y-1">
                  <div className="flex justify-between tabular-nums"><span>Brilho</span><span>{adjParams.brightness}</span></div>
                  <input type="range" min={-100} max={100} value={adjParams.brightness} onChange={(e) => setAdjParams((p) => ({ ...p, brightness: Number(e.target.value) }))} className="w-full accent-sky-500" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between tabular-nums"><span>Contraste</span><span>{adjParams.contrast}</span></div>
                  <input type="range" min={-100} max={100} value={adjParams.contrast} onChange={(e) => setAdjParams((p) => ({ ...p, contrast: Number(e.target.value) }))} className="w-full accent-sky-500" />
                </label>
              </>
            )}

            {adjKind === 'hue-saturation' && (
              <>
                <label className="block space-y-1">
                  <div className="flex justify-between tabular-nums"><span>Matiz</span><span>{adjParams.hue}°</span></div>
                  <input type="range" min={-180} max={180} value={adjParams.hue} onChange={(e) => setAdjParams((p) => ({ ...p, hue: Number(e.target.value) }))} className="w-full accent-sky-500" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between tabular-nums"><span>Saturação</span><span>{adjParams.saturation}</span></div>
                  <input type="range" min={-100} max={100} value={adjParams.saturation} onChange={(e) => setAdjParams((p) => ({ ...p, saturation: Number(e.target.value) }))} className="w-full accent-sky-500" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between tabular-nums"><span>Luminosidade</span><span>{adjParams.lightness}</span></div>
                  <input type="range" min={-100} max={100} value={adjParams.lightness} onChange={(e) => setAdjParams((p) => ({ ...p, lightness: Number(e.target.value) }))} className="w-full accent-sky-500" />
                </label>
              </>
            )}

            {adjKind === 'levels' && (
              <>
                <canvas ref={histogramCanvasRef} width={250} height={80} className="w-full rounded border border-zinc-700 bg-[#181a1f]" />
                <label className="block space-y-1">
                  <div className="flex justify-between tabular-nums"><span>Ponto Preto</span><span>{adjParams.blackPoint}</span></div>
                  <input type="range" min={0} max={250} value={adjParams.blackPoint} onChange={(e) => setAdjParams((p) => ({ ...p, blackPoint: Number(e.target.value) }))} className="w-full accent-sky-500" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between tabular-nums"><span>Gama</span><span>{adjParams.gamma.toFixed(2)}</span></div>
                  <input type="range" min={0.2} max={3} step={0.05} value={adjParams.gamma} onChange={(e) => setAdjParams((p) => ({ ...p, gamma: Number(e.target.value) }))} className="w-full accent-sky-500" />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between tabular-nums"><span>Ponto Branco</span><span>{adjParams.whitePoint}</span></div>
                  <input type="range" min={5} max={255} value={adjParams.whitePoint} onChange={(e) => setAdjParams((p) => ({ ...p, whitePoint: Number(e.target.value) }))} className="w-full accent-sky-500" />
                </label>
              </>
            )}

            {adjKind === 'posterize' && (
              <label className="block space-y-1">
                <div className="flex justify-between tabular-nums"><span>Níveis</span><span>{adjParams.posterizeLevels}</span></div>
                <input type="range" min={2} max={16} value={adjParams.posterizeLevels} onChange={(e) => setAdjParams((p) => ({ ...p, posterizeLevels: Number(e.target.value) }))} className="w-full accent-sky-500" />
              </label>
            )}

            {adjKind === 'threshold' && (
              <label className="block space-y-1">
                <div className="flex justify-between tabular-nums"><span>Limiar</span><span>{adjParams.thresholdLevel}</span></div>
                <input type="range" min={0} max={255} value={adjParams.thresholdLevel} onChange={(e) => setAdjParams((p) => ({ ...p, thresholdLevel: Number(e.target.value) }))} className="w-full accent-sky-500" />
              </label>
            )}

            {adjKind === 'blur' && (
              <label className="block space-y-1">
                <div className="flex justify-between tabular-nums"><span>Raio</span><span>{adjParams.blurRadius} px</span></div>
                <input type="range" min={1} max={12} value={adjParams.blurRadius} onChange={(e) => setAdjParams((p) => ({ ...p, blurRadius: Number(e.target.value) }))} className="w-full accent-sky-500" />
              </label>
            )}

            {adjKind === 'sharpen' && (
              <label className="block space-y-1">
                <div className="flex justify-between tabular-nums"><span>Intensidade</span><span>{adjParams.sharpenAmount.toFixed(1)}</span></div>
                <input type="range" min={0.2} max={3} step={0.1} value={adjParams.sharpenAmount} onChange={(e) => setAdjParams((p) => ({ ...p, sharpenAmount: Number(e.target.value) }))} className="w-full accent-sky-500" />
              </label>
            )}

            {adjKind === 'noise' && (
              <>
                <label className="block space-y-1">
                  <div className="flex justify-between tabular-nums"><span>Quantidade</span><span>{adjParams.noiseAmount}</span></div>
                  <input type="range" min={1} max={100} value={adjParams.noiseAmount} onChange={(e) => setAdjParams((p) => ({ ...p, noiseAmount: Number(e.target.value) }))} className="w-full accent-sky-500" />
                </label>
                <label className="flex items-center gap-2 text-zinc-300">
                  <input type="checkbox" checked={adjParams.noiseMono} onChange={(e) => setAdjParams((p) => ({ ...p, noiseMono: e.target.checked }))} className="accent-sky-500" />
                  <span>Monocromático</span>
                </label>
              </>
            )}

            {adjKind === 'pixelate' && (
              <label className="block space-y-1">
                <div className="flex justify-between tabular-nums"><span>Bloco</span><span>{adjParams.pixelSize} px</span></div>
                <input type="range" min={2} max={32} value={adjParams.pixelSize} onChange={(e) => setAdjParams((p) => ({ ...p, pixelSize: Number(e.target.value) }))} className="w-full accent-sky-500" />
              </label>
            )}

            {adjKind === 'vignette' && (
              <label className="block space-y-1">
                <div className="flex justify-between tabular-nums"><span>Força</span><span>{adjParams.vignetteStrength}%</span></div>
                <input type="range" min={5} max={100} value={adjParams.vignetteStrength} onChange={(e) => setAdjParams((p) => ({ ...p, vignetteStrength: Number(e.target.value) }))} className="w-full accent-sky-500" />
              </label>
            )}
          </div>
          <div className="mt-3 flex justify-between gap-2">
            <button type="button" onClick={() => setAdjParams({ ...DEFAULT_ADJUSTMENT_PARAMS })} className="rounded border border-zinc-700 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800">
              Resetar
            </button>
            <div className="flex gap-1.5">
              <button type="button" onClick={cancelAdjustment} className="rounded border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800">
                Cancelar
              </button>
              <button type="button" onClick={commitAdjustment} className="flex items-center gap-1 rounded bg-sky-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-sky-500">
                <Check className="h-3 w-3" /> Aplicar
              </button>
            </div>
          </div>
        </div>
      )}

      {dialog === 'export' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded border border-zinc-700 bg-[#26292f] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-100">Exportar Imagem</h3>
              <button type="button" onClick={() => setDialog('none')} className="text-zinc-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-zinc-300">Nome do arquivo</span>
                <input
                  value={exportFileName}
                  onChange={(e) => setExportFileName(e.target.value)}
                  className="w-full rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:border-sky-500"
                />
              </label>
              <div className="space-y-1">
                <div className="text-zinc-300">Formato</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'image/png', label: 'PNG' },
                      { id: 'image/jpeg', label: 'JPEG' },
                      { id: 'image/webp', label: 'WebP' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setExportFormat(f.id)}
                      className={`rounded border py-1.5 font-medium transition-colors ${
                        exportFormat === f.id
                          ? 'border-sky-500 bg-sky-600/30 text-sky-200'
                          : 'border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              {exportFormat !== 'image/png' && (
                <label className="block space-y-1">
                  <div className="flex justify-between tabular-nums text-zinc-300">
                    <span>Qualidade</span>
                    <span>{exportQuality}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={exportQuality}
                    onChange={(e) => setExportQuality(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
              )}
              {exportFormat === 'image/png' && (
                <label className="flex items-center gap-2 text-zinc-300">
                  <input
                    type="checkbox"
                    checked={exportFlattenWhite}
                    onChange={(e) => setExportFlattenWhite(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span>Achatar sobre fundo branco</span>
                </label>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDialog('none')} className="rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800">
                Cancelar
              </button>
              <button type="button" onClick={() => void handleExport()} className="flex items-center gap-1.5 rounded bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500">
                <Download className="h-3.5 w-3.5" /> Exportar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
