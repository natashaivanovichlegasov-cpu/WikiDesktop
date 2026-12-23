import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pencil,
  Brush,
  Eraser,
  PaintBucket,
  Pipette,
  Type,
  Minus,
  Square,
  Circle,
  BoxSelect,
  Undo2,
  Redo2,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Trash2,
  Upload,
  Download,
  FileJson,
  Save,
  Library,
  Maximize2,
  Copy,
  Check,
  ZoomIn,
  ZoomOut,
  X,
  Lock,
  Unlock,
  Plus,
  Image as ImageIcon,
  FolderOpen,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { encodeImageDataToGifBlob } from '../lib/gifEncoder';
import {
  clampPaintHeight,
  clampPaintWidth,
  createEmptyPaintProject,
  drawOperationOnContext,
  formatByteSize,
  getUtf8ByteLength,
  MS_PAINT_PALETTE,
  normalizePaintFileName,
  PAINT_BRUSH_SIZES,
  PAINT_CANVAS_PRESETS,
  PAINT_FONT_FAMILIES,
  PAINT_MAX_HEIGHT,
  PAINT_MAX_WIDTH,
  PAINT_MIN_HEIGHT,
  PAINT_MIN_WIDTH,
  parseImportedPaintJson,
  renderPaintProjectToCanvas,
  resizeCanvasInPlace,
  sanitizePaintHexColor,
  WAZZIMA_PAINT_JSON_SCHEMA,
  WIKI_IMAGE_MAX_JSON_BYTES,
  type PaintOperation,
  type PaintResizeAnchor,
  type PaintResizeMode,
  type PaintShapeFillMode,
  type PaintToolId,
  type WazzimaPaintProjectV1,
} from '../lib/paintProject';
import {
  collectAvailableImageCategories,
  DEFAULT_IMAGE_CATEGORY_ID,
  formatDescriptionWithImageCategory,
  getAssetCategory,
  getAssetCleanDescription,
  getImageCategoryBadgeClass,
  getImageCategoryLabel,
  normalizeImageCategoryId,
  parseImageCategoryFromDescription,
} from '../lib/imageCategories';
import { isInternalSystemImageAsset } from '../lib/userAvatarJson';
import {
  deleteWikiImageAsset,
  saveWikiImageAsset,
  updateWikiImageCategory,
} from '../services/wikiImagesService';
import { useWikiImages } from '../contexts/WikiImagesContext';
import type { PublicUser, WikiImageAsset } from '../types/wiki';

interface PaintEditorWindowProps {
  user: User;
  publicUser: PublicUser | null;
  canManageAll: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}

interface SelectionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SnapshotEntry {
  dataUrl: string;
  width: number;
  height: number;
  operations: PaintOperation[];
  hasRasterBase: boolean;
}

const MAX_UNDO = 28;
const ZOOM_STEPS = [50, 75, 100, 125, 150, 200, 300] as const;

const TOOL_BUTTONS: Array<{
  id: PaintToolId;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'pencil', label: 'Lápis', icon: <Pencil className="h-3.5 w-3.5" /> },
  { id: 'brush', label: 'Pincel', icon: <Brush className="h-3.5 w-3.5" /> },
  { id: 'eraser', label: 'Borracha', icon: <Eraser className="h-3.5 w-3.5" /> },
  { id: 'fill', label: 'Balde de tinta', icon: <PaintBucket className="h-3.5 w-3.5" /> },
  { id: 'eyedropper', label: 'Conta-gotas', icon: <Pipette className="h-3.5 w-3.5" /> },
  { id: 'text', label: 'Texto', icon: <Type className="h-3.5 w-3.5" /> },
  { id: 'line', label: 'Linha', icon: <Minus className="h-3.5 w-3.5 -rotate-45" /> },
  { id: 'rect', label: 'Retângulo', icon: <Square className="h-3.5 w-3.5" /> },
  { id: 'ellipse', label: 'Elipse', icon: <Circle className="h-3.5 w-3.5" /> },
  { id: 'select', label: 'Selecionar área', icon: <BoxSelect className="h-3.5 w-3.5" /> },
];

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function LibraryThumbnail({ asset }: { asset: WikiImageAsset }) {
  const { getDataUrl, ensureRendered } = useWikiImages();
  const dataUrl = getDataUrl(asset.imageId);

  useEffect(() => {
    if (!dataUrl) {
      ensureRendered(asset.imageId);
    }
  }, [asset.imageId, dataUrl, ensureRendered]);

  if (!dataUrl) {
    return (
      <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800">
        <ImageIcon className="h-4 w-4" />
      </div>
    );
  }
  return (
    <img
      src={dataUrl}
      alt={asset.title}
      referrerPolicy="no-referrer"
      className="h-12 w-16 shrink-0 rounded border border-slate-200 bg-white object-contain dark:border-slate-700 dark:bg-slate-950"
    />
  );
}

export function PaintEditorWindow({
  user,
  publicUser,
  canManageAll,
  onDirtyChange,
}: PaintEditorWindowProps) {
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);
  const { wikiImages } = useWikiImages();
  const authorName = publicUser?.displayName || user.displayName || 'Colaborador Wiki';

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const importImageInputRef = useRef<HTMLInputElement>(null);
  const importJsonInputRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const [projectTitle, setProjectTitle] = useState('Desenho_Wiki');
  const [projectId, setProjectId] = useState(() => `paint_${Date.now().toString(36)}`);
  const [attachedImageId, setAttachedImageId] = useState<string | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(800);
  const [canvasHeight, setCanvasHeight] = useState(540);
  const [hasRasterBase, setHasRasterBase] = useState(false);
  const operationsRef = useRef<PaintOperation[]>([]);
  const [opCount, setOpCount] = useState(0);

  const [tool, setTool] = useState<PaintToolId>('brush');
  const [primaryColor, setPrimaryColor] = useState('#0f172a');
  const [secondaryColor, setSecondaryColor] = useState('#ffffff');
  const [activeColorSlot, setActiveColorSlot] = useState<1 | 2>(1);
  const [brushSize, setBrushSize] = useState<number>(4);
  const [fillMode, setFillMode] = useState<PaintShapeFillMode>('outline');
  const [fontFamily, setFontFamily] = useState<string>('Arial');
  const [fontSizePx, setFontSizePx] = useState(24);
  const [fontBold, setFontBold] = useState(false);
  const [zoomPercent, setZoomPercent] = useState<number>(100);

  const [cursorCoords, setCursorCoords] = useState<{ x: number; y: number } | null>(null);
  const [selection, setSelection] = useState<SelectionRect | null>(null);

  const [undoStack, setUndoStack] = useState<SnapshotEntry[]>([]);
  const [redoStack, setRedoStack] = useState<SnapshotEntry[]>([]);

  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState('');
  const [libraryCategoryFilter, setLibraryCategoryFilter] = useState<string>('all');
  const [updatingCategoryId, setUpdatingCategoryId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Resize modal state
  const [showResizeModal, setShowResizeModal] = useState(false);
  const [resizeWidth, setResizeWidth] = useState(800);
  const [resizeHeight, setResizeHeight] = useState(540);
  const [resizeLockRatio, setResizeLockRatio] = useState(true);
  const [resizeMode, setResizeMode] = useState<PaintResizeMode>('scale');
  const [resizeAnchor, setResizeAnchor] = useState<PaintResizeAnchor>('top-left');

  // Attach to Firestore modal state
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveTitle, setSaveTitle] = useState('Desenho_Wiki');
  const [saveDescription, setSaveDescription] = useState('');
  const [saveCategory, setSaveCategory] = useState<string>(DEFAULT_IMAGE_CATEGORY_ID);
  const [saveCustomCategory, setSaveCustomCategory] = useState('');
  const [savePublished, setSavePublished] = useState(true);
  const [saveAsNew, setSaveAsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSavedSyntax, setLastSavedSyntax] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inline text placement prompt
  const [textPlacement, setTextPlacement] = useState<{ x: number; y: number; value: string } | null>(
    null
  );

  // Status banner
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const drawingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    points: Array<[number, number]>;
    button: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    points: [],
    button: 0,
  });

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((cur) => (cur?.text === text ? null : cur));
    }, 4500);
  }, []);

  // Initialize blank white canvas once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = 800;
    canvas.height = 540;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  // Close export dropdown on outside click
  useEffect(() => {
    if (!showExportMenu) return;
    const handler = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, [showExportMenu]);

  const captureSnapshot = useCallback((): SnapshotEntry | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    try {
      return {
        dataUrl: canvas.toDataURL('image/png'),
        width: canvas.width,
        height: canvas.height,
        operations: [...operationsRef.current],
        hasRasterBase,
      };
    } catch {
      return null;
    }
  }, [hasRasterBase]);

  const restoreSnapshot = useCallback(async (entry: SnapshotEntry) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = entry.width;
    canvas.height = entry.height;
    setCanvasWidth(entry.width);
    setCanvasHeight(entry.height);
    setHasRasterBase(entry.hasRasterBase);
    operationsRef.current = [...entry.operations];
    setOpCount(entry.operations.length);
    setSelection(null);

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = entry.dataUrl;
    });
  }, []);

  const pushUndoSnapshot = useCallback(() => {
    const snap = captureSnapshot();
    if (!snap) return;
    setUndoStack((prev) => [...prev.slice(-(MAX_UNDO - 1)), snap]);
    setRedoStack([]);
    setHasUnsavedChanges(true);
  }, [captureSnapshot]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      const currentSnap = captureSnapshot();
      if (currentSnap) {
        setRedoStack((r) => [...r.slice(-(MAX_UNDO - 1)), currentSnap]);
      }
      void restoreSnapshot(target);
      return prev.slice(0, -1);
    });
  }, [captureSnapshot, restoreSnapshot]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      const currentSnap = captureSnapshot();
      if (currentSnap) {
        setUndoStack((u) => [...u.slice(-(MAX_UNDO - 1)), currentSnap]);
      }
      void restoreSnapshot(target);
      return prev.slice(0, -1);
    });
  }, [captureSnapshot, restoreSnapshot]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Delete' && selection) {
        e.preventDefault();
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d', { willReadFrequently: true });
        if (!canvas || !ctx) return;
        pushUndoSnapshot();
        const op: PaintOperation = {
          kind: 'clear-rect',
          color: secondaryColor,
          x: selection.x,
          y: selection.y,
          w: selection.w,
          h: selection.h,
        };
        drawOperationOnContext(ctx, op);
        operationsRef.current = [...operationsRef.current, op];
        setOpCount(operationsRef.current.length);
        setSelection(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleRedo, handleUndo, pushUndoSnapshot, secondaryColor, selection]);

  const buildCurrentProject = useCallback((): WazzimaPaintProjectV1 => {
    const now = new Date().toISOString();
    const canvas = canvasRef.current;
    const base: WazzimaPaintProjectV1 = {
      schema: WAZZIMA_PAINT_JSON_SCHEMA,
      id: projectId,
      title: projectTitle.trim() || 'Desenho_Wiki',
      author: authorName,
      width: canvas?.width ?? canvasWidth,
      height: canvas?.height ?? canvasHeight,
      backgroundColor: secondaryColor,
      createdAtIso: now,
      updatedAtIso: now,
      operations: hasRasterBase ? [] : [...operationsRef.current],
    };
    if (hasRasterBase && canvas) {
      base.rasterSnapshotDataUrl = canvas.toDataURL('image/png');
    }
    return base;
  }, [authorName, canvasHeight, canvasWidth, hasRasterBase, projectId, projectTitle, secondaryColor]);

  const estimatedBytes = useMemo(() => {
    // Cheap estimate for status bar without re-serializing huge PNG on every pointer tick
    if (hasRasterBase) {
      return Math.round((canvasWidth * canvasHeight) / 3);
    }
    return getUtf8ByteLength(
      JSON.stringify({
        schema: WAZZIMA_PAINT_JSON_SCHEMA,
        id: projectId,
        title: projectTitle,
        width: canvasWidth,
        height: canvasHeight,
        operations: operationsRef.current,
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasHeight, canvasWidth, hasRasterBase, opCount, projectId, projectTitle]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: Math.max(0, Math.min(canvas.width, Math.round((e.clientX - rect.left) * scaleX))),
      y: Math.max(0, Math.min(canvas.height, Math.round((e.clientY - rect.top) * scaleY))),
    };
  };

  const clearOverlay = useCallback(() => {
    const ov = overlayCanvasRef.current;
    if (!ov) return;
    const octx = ov.getContext('2d');
    octx?.clearRect(0, 0, ov.width, ov.height);
  }, []);

  const drawOverlaySelection = useCallback((rect: SelectionRect | null) => {
    const ov = overlayCanvasRef.current;
    if (!ov) return;
    const octx = ov.getContext('2d');
    if (!octx) return;
    octx.clearRect(0, 0, ov.width, ov.height);
    if (!rect) return;
    octx.save();
    octx.strokeStyle = '#0284c7';
    octx.lineWidth = Math.max(1, Math.round(1.5 / (zoomPercent / 100)));
    octx.setLineDash([6, 4]);
    octx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    octx.fillStyle = 'rgba(2, 132, 199, 0.08)';
    octx.fillRect(rect.x, rect.y, rect.w, rect.h);
    octx.restore();
  }, [zoomPercent]);

  useEffect(() => {
    drawOverlaySelection(selection);
  }, [drawOverlaySelection, selection]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    const pt = getCanvasPoint(e);
    setCursorCoords(pt);

    const activeColor = e.button === 2 ? secondaryColor : primaryColor;

    if (tool === 'eyedropper') {
      const pixel = ctx.getImageData(
        Math.min(canvas.width - 1, pt.x),
        Math.min(canvas.height - 1, pt.y),
        1,
        1
      ).data;
      const hex = `#${pixel[0].toString(16).padStart(2, '0')}${pixel[1]
        .toString(16)
        .padStart(2, '0')}${pixel[2].toString(16).padStart(2, '0')}`;
      if (activeColorSlot === 2 || e.button === 2) setSecondaryColor(hex);
      else setPrimaryColor(hex);
      showToast('ok', `Cor capturada: ${hex.toUpperCase()}`);
      return;
    }

    if (tool === 'fill') {
      pushUndoSnapshot();
      const op: PaintOperation = { kind: 'fill', color: activeColor, x: pt.x, y: pt.y };
      drawOperationOnContext(ctx, op);
      operationsRef.current = [...operationsRef.current, op];
      setOpCount(operationsRef.current.length);
      return;
    }

    if (tool === 'text') {
      setTextPlacement({ x: pt.x, y: pt.y, value: '' });
      return;
    }

    if (tool === 'pencil' || tool === 'brush' || tool === 'eraser') {
      pushUndoSnapshot();
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = {
      active: true,
      startX: pt.x,
      startY: pt.y,
      lastX: pt.x,
      lastY: pt.y,
      points: [[pt.x, pt.y]],
      button: e.button,
    };

    if (tool === 'pencil' || tool === 'brush' || tool === 'eraser') {
      const strokeColor = tool === 'eraser' ? secondaryColor : activeColor;
      const size = tool === 'pencil' ? Math.max(1, Math.min(4, brushSize)) : brushSize;
      ctx.save();
      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    setCursorCoords(pt);

    const state = drawingRef.current;
    if (!state.active) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    const activeColor = state.button === 2 ? secondaryColor : primaryColor;

    if (tool === 'pencil' || tool === 'brush' || tool === 'eraser') {
      const strokeColor = tool === 'eraser' ? secondaryColor : activeColor;
      const size = tool === 'pencil' ? Math.max(1, Math.min(4, brushSize)) : brushSize;
      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = size;
      ctx.lineCap = tool === 'pencil' ? 'square' : 'round';
      ctx.lineJoin = tool === 'pencil' ? 'miter' : 'round';
      ctx.beginPath();
      ctx.moveTo(state.lastX, state.lastY);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      ctx.restore();
      state.lastX = pt.x;
      state.lastY = pt.y;
      state.points.push([pt.x, pt.y]);
      return;
    }

    const ov = overlayCanvasRef.current;
    const octx = ov?.getContext('2d');
    if (!ov || !octx) return;
    octx.clearRect(0, 0, ov.width, ov.height);

    if (tool === 'line') {
      drawOperationOnContext(octx, {
        kind: 'line',
        color: activeColor,
        size: brushSize,
        x1: state.startX,
        y1: state.startY,
        x2: pt.x,
        y2: pt.y,
      });
    } else if (tool === 'rect') {
      drawOperationOnContext(octx, {
        kind: 'rect',
        color: primaryColor,
        fillColor: secondaryColor,
        size: brushSize,
        fillMode,
        x: Math.min(state.startX, pt.x),
        y: Math.min(state.startY, pt.y),
        w: Math.abs(pt.x - state.startX),
        h: Math.abs(pt.y - state.startY),
      });
    } else if (tool === 'ellipse') {
      drawOperationOnContext(octx, {
        kind: 'ellipse',
        color: primaryColor,
        fillColor: secondaryColor,
        size: brushSize,
        fillMode,
        x: Math.min(state.startX, pt.x),
        y: Math.min(state.startY, pt.y),
        w: Math.abs(pt.x - state.startX),
        h: Math.abs(pt.y - state.startY),
      });
    } else if (tool === 'select') {
      drawOverlaySelection({
        x: Math.min(state.startX, pt.x),
        y: Math.min(state.startY, pt.y),
        w: Math.abs(pt.x - state.startX),
        h: Math.abs(pt.y - state.startY),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const state = drawingRef.current;
    if (!state.active) return;
    state.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }

    const pt = getCanvasPoint(e);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;

    const activeColor = state.button === 2 ? secondaryColor : primaryColor;

    if (tool === 'pencil' || tool === 'brush' || tool === 'eraser') {
      const strokeColor = tool === 'eraser' ? secondaryColor : activeColor;
      const size = tool === 'pencil' ? Math.max(1, Math.min(4, brushSize)) : brushSize;
      const op: PaintOperation = {
        kind: 'stroke',
        tool,
        color: strokeColor,
        size,
        points: state.points,
      };
      operationsRef.current = [...operationsRef.current, op];
      setOpCount(operationsRef.current.length);
      return;
    }

    clearOverlay();

    if (tool === 'line') {
      pushUndoSnapshot();
      const op: PaintOperation = {
        kind: 'line',
        color: activeColor,
        size: brushSize,
        x1: state.startX,
        y1: state.startY,
        x2: pt.x,
        y2: pt.y,
      };
      drawOperationOnContext(ctx, op);
      operationsRef.current = [...operationsRef.current, op];
      setOpCount(operationsRef.current.length);
    } else if (tool === 'rect' || tool === 'ellipse') {
      const x = Math.min(state.startX, pt.x);
      const y = Math.min(state.startY, pt.y);
      const w = Math.abs(pt.x - state.startX);
      const h = Math.abs(pt.y - state.startY);
      if (w < 2 && h < 2) return;
      pushUndoSnapshot();
      const op: PaintOperation = {
        kind: tool,
        color: primaryColor,
        fillColor: secondaryColor,
        size: brushSize,
        fillMode,
        x,
        y,
        w,
        h,
      };
      drawOperationOnContext(ctx, op);
      operationsRef.current = [...operationsRef.current, op];
      setOpCount(operationsRef.current.length);
    } else if (tool === 'select') {
      const w = Math.abs(pt.x - state.startX);
      const h = Math.abs(pt.y - state.startY);
      if (w >= 4 && h >= 4) {
        setSelection({
          x: Math.min(state.startX, pt.x),
          y: Math.min(state.startY, pt.y),
          w,
          h,
        });
      } else {
        setSelection(null);
      }
    }
  };

  const commitTextPlacement = () => {
    if (!textPlacement || !textPlacement.value.trim()) {
      setTextPlacement(null);
      return;
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) {
      setTextPlacement(null);
      return;
    }
    pushUndoSnapshot();
    const op: PaintOperation = {
      kind: 'text',
      color: primaryColor,
      fontFamily,
      fontSizePx,
      bold: fontBold,
      text: textPlacement.value,
      x: textPlacement.x,
      y: textPlacement.y,
    };
    drawOperationOnContext(ctx, op);
    operationsRef.current = [...operationsRef.current, op];
    setOpCount(operationsRef.current.length);
    setTextPlacement(null);
  };

  const applyTransform = (action: 'rotate-cw' | 'flip-h' | 'flip-v') => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;
    pushUndoSnapshot();
    const op: PaintOperation = { kind: 'transform', action };
    drawOperationOnContext(ctx, op);
    setCanvasWidth(canvas.width);
    setCanvasHeight(canvas.height);
    operationsRef.current = [...operationsRef.current, op];
    setOpCount(operationsRef.current.length);
    setSelection(null);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) return;
    pushUndoSnapshot();
    const op: PaintOperation = { kind: 'clear', color: secondaryColor };
    drawOperationOnContext(ctx, op);
    setHasRasterBase(false);
    operationsRef.current = [op];
    setOpCount(1);
    setSelection(null);
  };

  const startNewCanvas = () => {
    const fresh = createEmptyPaintProject(authorName, 800, 540);
    setProjectId(fresh.id);
    setProjectTitle('Desenho_Wiki');
    setAttachedImageId(null);
    setSaveDescription('');
    setSaveCategory(DEFAULT_IMAGE_CATEGORY_ID);
    setSaveCustomCategory('');
    setSaveAsNew(false);
    setLastSavedSyntax(null);
    setUndoStack([]);
    setRedoStack([]);
    setSelection(null);
    setHasRasterBase(false);
    operationsRef.current = [];
    setOpCount(0);
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = fresh.width;
      canvas.height = fresh.height;
      setCanvasWidth(fresh.width);
      setCanvasHeight(fresh.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
    showToast('ok', 'Nova tela em branco criada (800 × 540 px).');
  };

  // --- Resize Dialog Logic ---
  const openResizeModal = () => {
    setResizeWidth(canvasWidth);
    setResizeHeight(canvasHeight);
    setShowResizeModal(true);
  };

  const handleResizeWidthChange = (raw: number) => {
    const nextW = Math.max(1, Math.round(raw || 0));
    setResizeWidth(nextW);
    if (resizeLockRatio && canvasWidth > 0) {
      setResizeHeight(clampPaintHeight((nextW * canvasHeight) / canvasWidth));
    }
  };

  const handleResizeHeightChange = (raw: number) => {
    const nextH = Math.max(1, Math.round(raw || 0));
    setResizeHeight(nextH);
    if (resizeLockRatio && canvasHeight > 0) {
      setResizeWidth(clampPaintWidth((nextH * canvasWidth) / canvasHeight));
    }
  };

  const applyResizePercent = (pct: number) => {
    setResizeWidth(clampPaintWidth((canvasWidth * pct) / 100));
    setResizeHeight(clampPaintHeight((canvasHeight * pct) / 100));
  };

  const handleApplyResize = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const targetW = clampPaintWidth(resizeWidth);
    const targetH = clampPaintHeight(resizeHeight);
    if (targetW === canvas.width && targetH === canvas.height) {
      setShowResizeModal(false);
      return;
    }
    pushUndoSnapshot();
    resizeCanvasInPlace(
      canvas,
      targetW,
      targetH,
      resizeMode,
      resizeAnchor,
      secondaryColor
    );
    setCanvasWidth(targetW);
    setCanvasHeight(targetH);
    const resizeOp: PaintOperation = {
      kind: 'resize',
      width: targetW,
      height: targetH,
      mode: resizeMode,
      anchor: resizeAnchor,
      backgroundColor: secondaryColor,
    };
    operationsRef.current = [...operationsRef.current, resizeOp];
    setOpCount(operationsRef.current.length);
    setSelection(null);
    setShowResizeModal(false);
    showToast(
      'ok',
      `${resizeMode === 'scale' ? 'Imagem escalada' : 'Tela redimensionada'} para ${targetW} × ${targetH} px.`
    );
  };

  // --- Imports ---
  const handleImportImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        pushUndoSnapshot();
        // Fit down politely if larger than max canvas dimensions while keeping aspect ratio
        let targetW = img.naturalWidth || 800;
        let targetH = img.naturalHeight || 540;
        if (targetW > PAINT_MAX_WIDTH || targetH > PAINT_MAX_HEIGHT) {
          const ratio = Math.min(PAINT_MAX_WIDTH / targetW, PAINT_MAX_HEIGHT / targetH);
          targetW = Math.round(targetW * ratio);
          targetH = Math.round(targetH * ratio);
        }
        targetW = clampPaintWidth(targetW);
        targetH = clampPaintHeight(targetH);
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.fillStyle = secondaryColor;
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);
        setCanvasWidth(targetW);
        setCanvasHeight(targetH);
        setHasRasterBase(true);
        operationsRef.current = [];
        setOpCount(0);
        setProjectTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 100) || 'Imagem_Importada');
        setAttachedImageId(null);
        showToast('ok', `Imagem importada (${targetW} × ${targetH} px). Use Redimensionar se precisar ajustar.`);
      };
      img.onerror = () => showToast('err', 'Não foi possível decodificar a imagem selecionada.');
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const loadProjectIntoEditor = useCallback(
    async (project: WazzimaPaintProjectV1, linkedImageId: string | null, description = '') => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      await renderPaintProjectToCanvas(canvas, project);
      setProjectId(project.id);
      setProjectTitle(project.title);
      setAttachedImageId(linkedImageId);
      const parsedDesc = parseImageCategoryFromDescription(description);
      setSaveTitle(project.title);
      setSaveDescription(parsedDesc.description);
      setSaveCategory(parsedDesc.category);
      setSaveCustomCategory('');
      setSaveAsNew(false);
      setCanvasWidth(canvas.width);
      setCanvasHeight(canvas.height);
      setSecondaryColor(sanitizePaintHexColor(project.backgroundColor, '#ffffff'));
      setHasRasterBase(Boolean(project.rasterSnapshotDataUrl));
      operationsRef.current = project.rasterSnapshotDataUrl ? [] : [...project.operations];
      setOpCount(operationsRef.current.length);
      setUndoStack([]);
      setRedoStack([]);
      setSelection(null);
      setHasUnsavedChanges(false);
    },
    []
  );

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = parseImportedPaintJson(
        text,
        file.name.replace(/\.json$/i, '') || 'Modelo_Importado'
      );
      if (!parsed.ok) {
        showToast('err', parsed.error);
        return;
      }
      void loadProjectIntoEditor(parsed.project, null).then(() => {
        showToast(
          'ok',
          `Projeto JSON importado (${parsed.project.width} × ${parsed.project.height} px).`
        );
      });
    };
    reader.readAsText(file);
  };

  // --- Exports ---
  const handleExport = (format: 'json' | 'png' | 'jpg' | 'gif') => {
    setShowExportMenu(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const filename = normalizePaintFileName(projectTitle, format);

    if (format === 'json') {
      const project = buildCurrentProject();
      const blob = new Blob([JSON.stringify(project, null, 2)], {
        type: 'application/json',
      });
      triggerDownload(blob, filename);
      showToast('ok', `Exportado ${filename} (${formatByteSize(blob.size)}).`);
      return;
    }

    if (format === 'gif') {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const blob = encodeImageDataToGifBlob(imgData);
      triggerDownload(blob, filename);
      showToast('ok', `Exportado ${filename} (${formatByteSize(blob.size)}).`);
      return;
    }

    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          showToast('err', 'Falha ao exportar imagem.');
          return;
        }
        triggerDownload(blob, filename);
        showToast('ok', `Exportado ${filename} (${formatByteSize(blob.size)}).`);
      },
      mime,
      format === 'jpg' ? 0.92 : undefined
    );
  };

  // --- Save / Attach JSON to Firestore ---
  const openSaveModal = () => {
    setSaveTitle(projectTitle.trim() || 'Desenho_Wiki');
    setSaveAsNew(false);
    setLastSavedSyntax(null);
    setShowSaveModal(true);
  };

  const handleSaveToDatabase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveTitle.trim()) return;
    setSaving(true);
    try {
      const project = buildCurrentProject();
      const targetExistingId = attachedImageId && !saveAsNew ? attachedImageId : undefined;
      const chosenCategory =
        saveCategory === '__custom__'
          ? normalizeImageCategoryId(saveCustomCategory)
          : saveCategory;
      const result = await saveWikiImageAsset({
        actor: user,
        actorName: authorName,
        existingId: targetExistingId,
        title: saveTitle.trim(),
        description: formatDescriptionWithImageCategory(chosenCategory, saveDescription),
        published: savePublished,
        project,
        canvas: canvasRef.current,
      });
      setAttachedImageId(result.imageId);
      setProjectTitle(saveTitle.trim());
      setHasUnsavedChanges(false);
      const syntax = `![${saveTitle.trim()}|${Math.min(result.width, 640)}](wiki-img://${result.imageId})`;
      setLastSavedSyntax(syntax);
      showToast(
        'ok',
        result.compressed
          ? `Anexado com compressão otimizada (${formatByteSize(result.sizeBytes)}, ${result.width}×${result.height} px).`
          : `Anexado no banco Firestore (${formatByteSize(result.sizeBytes)}).`
      );
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Erro ao anexar imagem no banco de dados.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopySyntax = (asset: WikiImageAsset) => {
    const syntax = `![${asset.title}|${Math.min(asset.width, 640)}](wiki-img://${asset.imageId})`;
    void navigator.clipboard?.writeText(syntax).then(() => {
      setCopiedId(asset.imageId);
      window.setTimeout(() => setCopiedId((cur) => (cur === asset.imageId ? null : cur)), 1800);
    });
  };

  const handleOpenFromLibrary = (asset: WikiImageAsset) => {
    const parsed = parseImportedPaintJson(asset.payloadJson, asset.title);
    if (!parsed.ok) {
      showToast('err', parsed.error);
      return;
    }
    void loadProjectIntoEditor(parsed.project, asset.imageId, asset.description).then(() => {
      setSavePublished(asset.published);
      setShowLibrary(false);
      showToast('ok', `Aberto "${asset.title}" do banco de dados.`);
    });
  };

  const handleDeleteFromLibrary = async (asset: WikiImageAsset) => {
    try {
      await deleteWikiImageAsset(asset.imageId);
      if (attachedImageId === asset.imageId) {
        setAttachedImageId(null);
      }
      setConfirmDeleteId(null);
      showToast('ok', `Anexo "${asset.title}" removido do banco de dados.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao excluir anexo.');
    }
  };

  const handleQuickCategoryChange = async (asset: WikiImageAsset, nextCategory: string) => {
    setUpdatingCategoryId(asset.imageId);
    try {
      await updateWikiImageCategory(
        asset.imageId,
        nextCategory,
        getAssetCleanDescription(asset)
      );
      showToast(
        'ok',
        `Categoria de "${asset.title}" alterada para "${getImageCategoryLabel(nextCategory)}".`
      );
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Falha ao atualizar categoria da imagem.'
      );
    } finally {
      setUpdatingCategoryId(null);
    }
  };

  const libraryWikiImages = useMemo(
    () => wikiImages.filter((img) => !isInternalSystemImageAsset(img)),
    [wikiImages]
  );

  const libraryCategoryOptions = useMemo(
    () => collectAvailableImageCategories(libraryWikiImages),
    [libraryWikiImages]
  );

  const filteredLibrary = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    return libraryWikiImages.filter((img) => {
      const cat = getAssetCategory(img);
      if (libraryCategoryFilter !== 'all' && cat !== libraryCategoryFilter) return false;
      if (!q) return true;
      const cleanDesc = getAssetCleanDescription(img).toLowerCase();
      return (
        img.title.toLowerCase().includes(q) ||
        cleanDesc.includes(q) ||
        getImageCategoryLabel(cat).toLowerCase().includes(q) ||
        img.imageId.toLowerCase().includes(q)
      );
    });
  }, [libraryQuery, libraryCategoryFilter, libraryWikiImages]);

  const zoomScale = zoomPercent / 100;
  const displayedW = Math.round(canvasWidth * zoomScale);
  const displayedH = Math.round(canvasHeight * zoomScale);

  const btnBase =
    'inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';

  return (
    <div className="relative flex h-full flex-col bg-slate-100 text-slate-900 dark:bg-[#0d1420] dark:text-slate-100">
      {/* Hidden File Inputs */}
      <input
        ref={importImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={handleImportImageFile}
      />
      <input
        ref={importJsonInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportJsonFile}
      />

      {/* Top Action Bar */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <input
          type="text"
          value={projectTitle}
          onChange={(e) => setProjectTitle(e.target.value)}
          maxLength={120}
          aria-label="Título da imagem"
          placeholder="Título da imagem"
          className="h-7 w-40 rounded-md border border-slate-300 bg-slate-50 px-2 text-xs font-medium focus:border-sky-500 focus:outline-none sm:w-48 dark:border-slate-700 dark:bg-slate-950"
        />

        <button type="button" onClick={startNewCanvas} className={btnBase} title="Nova tela">
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Novo</span>
        </button>

        <button
          type="button"
          onClick={() => importImageInputRef.current?.click()}
          className={btnBase}
          title="Importar PNG, JPG, WebP ou GIF"
        >
          <Upload className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Imagem</span>
        </button>

        <button
          type="button"
          onClick={() => importJsonInputRef.current?.click()}
          className={btnBase}
          title="Importar projeto JSON (wazzima-paint-json/v1)"
        >
          <FileJson className="h-3.5 w-3.5 text-amber-500" />
          <span className="hidden md:inline">Abrir .json</span>
        </button>

        <button
          type="button"
          onClick={openResizeModal}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-sky-400/60 bg-sky-50 px-2.5 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
          title="Redimensionar imagem ou tela"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span>Redimensionar</span>
        </button>

        <div ref={exportMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setShowExportMenu((v) => !v)}
            className={btnBase}
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exportar</span>
          </button>
          {showExportMenu && (
            <div className="absolute top-full left-0 z-30 mt-1 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => handleExport('json')}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <FileJson className="h-3.5 w-3.5 text-amber-500" />
                <span>Projeto JSON (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('png')}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ImageIcon className="h-3.5 w-3.5 text-sky-500" />
                <span>Imagem PNG (.png)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('jpg')}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
                <span>Imagem JPEG (.jpg)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('gif')}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ImageIcon className="h-3.5 w-3.5 text-indigo-500" />
                <span>Imagem GIF (.gif)</span>
              </button>
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowLibrary((v) => !v)}
            className={`${btnBase} ${showLibrary ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300' : ''}`}
          >
            <Library className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Biblioteca</span>
            <span className="tabular-nums opacity-75">({libraryWikiImages.length})</span>
          </button>

          <button
            type="button"
            onClick={openSaveModal}
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-sky-600 px-2.5 text-xs font-medium text-white transition-colors hover:bg-sky-500"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{attachedImageId ? 'Atualizar Anexo' : 'Anexar no Banco'}</span>
          </button>
        </div>
      </div>

      {/* Tool & Options Ribbon */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900/70">
        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Desfazer (Ctrl+Z)"
            aria-label="Desfazer"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200 disabled:opacity-35 dark:hover:bg-slate-800"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Refazer (Ctrl+Y)"
            aria-label="Refazer"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200 disabled:opacity-35 dark:hover:bg-slate-800"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-5 w-px bg-slate-300 dark:bg-slate-700" />

        {/* Drawing Tools */}
        <div className="flex flex-wrap items-center gap-0.5">
          {TOOL_BUTTONS.map((t) => (
            <button
              key={t.id}
              type="button"
              title={t.label}
              aria-label={t.label}
              onClick={() => setTool(t.id)}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                tool === t.id
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {t.icon}
            </button>
          ))}
        </div>

        <div className="h-5 w-px bg-slate-300 dark:bg-slate-700" />

        {/* Brush Size */}
        <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
          <span>Traço</span>
          <select
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
            aria-label="Espessura do traço"
            className="h-7 rounded-md border border-slate-300 bg-white px-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
          >
            {PAINT_BRUSH_SIZES.map((sz) => (
              <option key={sz} value={sz}>
                {sz} px
              </option>
            ))}
          </select>
        </label>

        {/* Contextual Shape / Text Options */}
        {(tool === 'rect' || tool === 'ellipse') && (
          <select
            value={fillMode}
            onChange={(e) => setFillMode(e.target.value as PaintShapeFillMode)}
            aria-label="Modo de preenchimento da forma"
            className="h-7 rounded-md border border-slate-300 bg-white px-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="outline">Contorno</option>
            <option value="filled">Preenchido</option>
            <option value="both">Contorno + Fundo</option>
          </select>
        )}

        {tool === 'text' && (
          <div className="flex items-center gap-1">
            <select
              value={fontFamily}
              onChange={(e) => setFontFamily(e.target.value)}
              aria-label="Fonte do texto"
              className="h-7 rounded-md border border-slate-300 bg-white px-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              {PAINT_FONT_FAMILIES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={8}
              max={120}
              value={fontSizePx}
              onChange={(e) => setFontSizePx(Math.min(120, Math.max(8, Number(e.target.value) || 20)))}
              aria-label="Tamanho da fonte"
              className="h-7 w-14 rounded-md border border-slate-300 bg-white px-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={() => setFontBold((b) => !b)}
              className={`h-7 w-7 rounded-md text-xs font-bold ${
                fontBold
                  ? 'bg-sky-600 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
              title="Negrito"
            >
              N
            </button>
          </div>
        )}

        <div className="h-5 w-px bg-slate-300 dark:bg-slate-700" />

        {/* Transforms */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => applyTransform('rotate-cw')}
            title="Girar 90° horário"
            aria-label="Girar 90 graus"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyTransform('flip-h')}
            title="Espelhar horizontalmente"
            aria-label="Espelhar horizontalmente"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyTransform('flip-v')}
            title="Espelhar verticalmente"
            aria-label="Espelhar verticalmente"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <FlipVertical2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={clearCanvas}
            title="Limpar tela com a Cor 2"
            aria-label="Limpar tela"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              const idx = ZOOM_STEPS.indexOf(zoomPercent as (typeof ZOOM_STEPS)[number]);
              if (idx > 0) setZoomPercent(ZOOM_STEPS[idx - 1]);
              else setZoomPercent(50);
            }}
            aria-label="Reduzir zoom"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <select
            value={zoomPercent}
            onChange={(e) => setZoomPercent(Number(e.target.value))}
            aria-label="Zoom"
            className="h-7 rounded-md border border-slate-300 bg-white px-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
          >
            {ZOOM_STEPS.map((z) => (
              <option key={z} value={z}>
                {z}%
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              const idx = ZOOM_STEPS.indexOf(zoomPercent as (typeof ZOOM_STEPS)[number]);
              if (idx >= 0 && idx < ZOOM_STEPS.length - 1) setZoomPercent(ZOOM_STEPS[idx + 1]);
              else setZoomPercent(300);
            }}
            aria-label="Aumentar zoom"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Palette Row */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveColorSlot(1)}
            className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              activeColorSlot === 1
                ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            <span
              className="h-3.5 w-3.5 rounded-xs border border-black/25"
              style={{ backgroundColor: primaryColor }}
            />
            Cor 1
          </button>
          <button
            type="button"
            onClick={() => setActiveColorSlot(2)}
            className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              activeColorSlot === 2
                ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            <span
              className="h-3.5 w-3.5 rounded-xs border border-black/25"
              style={{ backgroundColor: secondaryColor }}
            />
            Cor 2
          </button>
          <input
            type="color"
            aria-label="Cor personalizada"
            value={activeColorSlot === 1 ? primaryColor : secondaryColor}
            onChange={(e) => {
              if (activeColorSlot === 1) setPrimaryColor(e.target.value);
              else setSecondaryColor(e.target.value);
            }}
            className="h-6 w-7 cursor-pointer rounded border border-slate-300 bg-transparent p-0 dark:border-slate-700"
          />
        </div>

        <div className="grid grid-cols-14 gap-1">
          {MS_PAINT_PALETTE.map((hex) => (
            <button
              key={hex}
              type="button"
              title={hex.toUpperCase()}
              aria-label={`Cor ${hex}`}
              onClick={() => {
                if (activeColorSlot === 1) setPrimaryColor(hex);
                else setSecondaryColor(hex);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setSecondaryColor(hex);
              }}
              className="h-4 w-4 rounded-xs border border-slate-400/70 transition-transform hover:scale-110"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>

      {/* Inline Feedback Toast */}
      {feedback && (
        <div
          className={`flex shrink-0 items-center justify-between border-b px-3 py-1.5 text-xs ${
            feedback.kind === 'ok'
              ? 'border-emerald-300/60 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200'
              : 'border-rose-300/60 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Workspace: Canvas + Optional Library Sidebar */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Scrollable Canvas Viewport */}
        <div className="relative flex min-w-0 flex-1 overflow-auto bg-slate-200/80 p-6 dark:bg-[#090e17]">
          <div
            className="relative m-auto shrink-0 border border-slate-400/80 bg-white shadow-lg dark:border-slate-700"
            style={{ width: displayedW, height: displayedH }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={() => setCursorCoords(null)}
              onContextMenu={(e) => e.preventDefault()}
              className={`block h-full w-full touch-none ${
                tool === 'eyedropper'
                  ? 'cursor-crosshair'
                  : tool === 'text'
                  ? 'cursor-text'
                  : tool === 'fill'
                  ? 'cursor-cell'
                  : 'cursor-crosshair'
              }`}
              style={{ imageRendering: zoomPercent >= 200 ? 'pixelated' : 'auto' }}
            />
            <canvas
              ref={overlayCanvasRef}
              width={canvasWidth}
              height={canvasHeight}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />

            {/* Floating Text Placement Input */}
            {textPlacement && (
              <div
                style={{
                  left: Math.min(Math.max(4, textPlacement.x * zoomScale), Math.max(4, displayedW - 220)),
                  top: Math.min(Math.max(4, textPlacement.y * zoomScale), Math.max(4, displayedH - 64)),
                }}
                className="absolute z-20 flex flex-col gap-1 rounded-lg border border-sky-500 bg-white p-1.5 shadow-xl dark:bg-slate-900"
              >
                <input
                  type="text"
                  autoFocus
                  value={textPlacement.value}
                  onChange={(e) =>
                    setTextPlacement((cur) => (cur ? { ...cur, value: e.target.value } : null))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitTextPlacement();
                    } else if (e.key === 'Escape') {
                      setTextPlacement(null);
                    }
                  }}
                  placeholder="Digite o texto e Enter..."
                  className="w-48 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setTextPlacement(null)}
                    className="rounded px-2 py-0.5 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={commitTextPlacement}
                    className="rounded bg-sky-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-sky-500"
                  >
                    Aplicar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Attached JSON Images Library Sidebar */}
        {showLibrary && (
          <aside className="flex w-72 shrink-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold">Biblioteca JSON (Banco)</p>
                <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {libraryWikiImages.length} anexos no Firestore
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLibrary(false)}
                className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-1.5 border-b border-slate-200 p-2 dark:border-slate-800">
              <input
                type="search"
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
                placeholder="Buscar imagem anexada..."
                className="w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <select
                aria-label="Filtrar biblioteca por categoria"
                value={libraryCategoryFilter}
                onChange={(e) => setLibraryCategoryFilter(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="all">Todas as categorias ({libraryWikiImages.length})</option>
                {libraryCategoryOptions.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label} ({cat.count})
                  </option>
                ))}
              </select>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {filteredLibrary.length === 0 ? (
                <div className="space-y-2 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  <p>
                    {libraryCategoryFilter !== 'all'
                      ? `Nenhuma imagem na categoria "${getImageCategoryLabel(
                          libraryCategoryFilter
                        )}".`
                      : 'Nenhuma imagem JSON anexada ainda. Clique em “Anexar no Banco” para salvar este desenho.'}
                  </p>
                  {libraryCategoryFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setLibraryCategoryFilter('all')}
                      className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Mostrar todas
                    </button>
                  )}
                </div>
              ) : (
                <ul className="space-y-2">
                  {filteredLibrary.map((asset) => {
                    const canEdit = canManageAll || asset.authorId === user.uid;
                    const catId = getAssetCategory(asset);
                    const cleanDesc = getAssetCleanDescription(asset);
                    return (
                      <li
                        key={asset.imageId}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <div className="flex items-start gap-2">
                          <LibraryThumbnail asset={asset} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold">{asset.title}</p>
                            <p className="font-mono-wiki text-[10px] text-slate-500 tabular-nums">
                              {asset.width}×{asset.height} · {formatByteSize(asset.sizeBytes)}
                            </p>
                            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                              {asset.published ? 'Pública' : 'Privada'} · {asset.authorName}
                            </p>
                            {cleanDesc && (
                              <p className="mt-0.5 truncate text-[10px] text-slate-500/90 dark:text-slate-400">
                                {cleanDesc}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          {canEdit ? (
                            <select
                              aria-label={`Categoria de ${asset.title}`}
                              disabled={updatingCategoryId === asset.imageId}
                              value={catId}
                              onChange={(e) =>
                                void handleQuickCategoryChange(asset, e.target.value)
                              }
                              className="w-full rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              {libraryCategoryOptions.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-medium ${getImageCategoryBadgeClass(
                                catId
                              )}`}
                            >
                              {getImageCategoryLabel(catId)}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenFromLibrary(asset)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                          >
                            <FolderOpen className="h-3 w-3" />
                            Abrir
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopySyntax(asset)}
                            title="Copiar código para colar em artigos"
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                          >
                            {copiedId === asset.imageId ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-500" />
                                Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Sintaxe
                              </>
                            )}
                          </button>
                          {canEdit &&
                            (confirmDeleteId === asset.imageId ? (
                              <button
                                type="button"
                                onClick={() => void handleDeleteFromLibrary(asset)}
                                className="rounded bg-rose-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-rose-500"
                              >
                                OK
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(asset.imageId)}
                                title="Excluir do banco"
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Status Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-1 text-[11px] text-slate-500 tabular-nums dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <span>
            {canvasWidth} × {canvasHeight} px
          </span>
          <span>
            {cursorCoords ? `X: ${cursorCoords.x}, Y: ${cursorCoords.y}` : 'Cursor fora da tela'}
          </span>
          {selection && (
            <span className="text-sky-600 dark:text-sky-400">
              Seleção: {selection.w} × {selection.h} (Del limpa)
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono-wiki">wazzima-paint-json/v1</span>
          <span
            className={
              estimatedBytes > WIKI_IMAGE_MAX_JSON_BYTES
                ? 'font-medium text-amber-600 dark:text-amber-400'
                : ''
            }
          >
            ~{formatByteSize(estimatedBytes)} / {formatByteSize(WIKI_IMAGE_MAX_JSON_BYTES)}
          </span>
          {attachedImageId && (
            <span className="text-emerald-600 dark:text-emerald-400">
              Anexado: {attachedImageId}
            </span>
          )}
        </div>
      </div>

      {/* Resize Modal */}
      {showResizeModal && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-300 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Redimensionar imagem / tela</h3>
                <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  Atual: {canvasWidth} × {canvasHeight} px
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowResizeModal(false)}
                className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Mode Switch */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setResizeMode('scale')}
                  className={`rounded-md py-1.5 font-medium transition-colors ${
                    resizeMode === 'scale'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  Escalar imagem
                </button>
                <button
                  type="button"
                  onClick={() => setResizeMode('canvas')}
                  className={`rounded-md py-1.5 font-medium transition-colors ${
                    resizeMode === 'canvas'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  Redimensionar tela
                </button>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {resizeMode === 'scale'
                  ? 'Redimensiona todos os pixels proporcional ou livremente (ideal para diminuir o tamanho do JSON).'
                  : 'Expande ou recorta a área de desenho sem esticar o conteúdo existente.'}
              </p>

              {/* Width & Height Inputs */}
              <div className="flex items-end gap-2">
                <label className="flex-1 space-y-1">
                  <span className="text-[11px] font-medium">Largura (px)</span>
                  <input
                    type="number"
                    min={PAINT_MIN_WIDTH}
                    max={PAINT_MAX_WIDTH}
                    value={resizeWidth}
                    onChange={(e) => handleResizeWidthChange(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setResizeLockRatio((v) => !v)}
                  title={resizeLockRatio ? 'Desbloquear proporção' : 'Manter proporção'}
                  className={`mb-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                    resizeLockRatio
                      ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                      : 'border-slate-300 text-slate-500 dark:border-slate-700'
                  }`}
                >
                  {resizeLockRatio ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                </button>

                <label className="flex-1 space-y-1">
                  <span className="text-[11px] font-medium">Altura (px)</span>
                  <input
                    type="number"
                    min={PAINT_MIN_HEIGHT}
                    max={PAINT_MAX_HEIGHT}
                    value={resizeHeight}
                    onChange={(e) => handleResizeHeightChange(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
              </div>

              {/* Canvas Anchor when cropping/expanding */}
              {resizeMode === 'canvas' && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Âncora:
                  </span>
                  <button
                    type="button"
                    onClick={() => setResizeAnchor('top-left')}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                      resizeAnchor === 'top-left'
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Superior esquerdo
                  </button>
                  <button
                    type="button"
                    onClick={() => setResizeAnchor('center')}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                      resizeAnchor === 'center'
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Centralizado
                  </button>
                </div>
              )}

              {/* Percentage quick buttons */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Escala percentual
                </p>
                <div className="grid grid-cols-6 gap-1">
                  {[25, 50, 75, 100, 150, 200].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyResizePercent(pct)}
                      className="rounded-md border border-slate-300 bg-slate-50 py-1 text-[11px] font-medium tabular-nums hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Preset sizes */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Dimensões predefinidas
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {PAINT_CANVAS_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setResizeWidth(preset.width);
                        setResizeHeight(preset.height);
                      }}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-left text-[11px] hover:border-sky-400 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-800/70 dark:hover:bg-sky-500/10"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 tabular-nums">
                  Limites: {PAINT_MIN_WIDTH}–{PAINT_MAX_WIDTH} × {PAINT_MIN_HEIGHT}–{PAINT_MAX_HEIGHT}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowResizeModal(false)}
                    className={btnBase}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyResize}
                    className="rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
                  >
                    Aplicar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Attach JSON to Database Modal */}
      {showSaveModal && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => void handleSaveToDatabase(e)}
            className="w-full max-w-md space-y-3 rounded-xl border border-slate-300 bg-white p-5 text-xs shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Anexar imagem JSON no banco</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Salvo em <span className="font-mono-wiki">/wikiImages</span> no formato{' '}
                  <span className="font-mono-wiki">wazzima-paint-json/v1</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium">Título da imagem</span>
              <input
                type="text"
                required
                maxLength={120}
                value={saveTitle}
                onChange={(e) => setSaveTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <div className="space-y-1.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium">Categoria da imagem</span>
                <select
                  value={saveCategory}
                  onChange={(e) => setSaveCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                >
                  {libraryCategoryOptions.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                  <option value="__custom__">+ Nova categoria personalizada...</option>
                </select>
              </label>
              {saveCategory === '__custom__' && (
                <input
                  type="text"
                  maxLength={32}
                  value={saveCustomCategory}
                  onChange={(e) => setSaveCustomCategory(e.target.value)}
                  placeholder="Ex.: Arquitetura, Esquemas, Mapas antigos"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
              )}
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium">Descrição / legenda (opcional)</span>
              <textarea
                rows={2}
                maxLength={260}
                value={saveDescription}
                onChange={(e) => setSaveDescription(e.target.value)}
                placeholder="Contexto ou crédito para uso nos artigos..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={savePublished}
                onChange={(e) => setSavePublished(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Publicar para todos os colaboradores da wiki</span>
            </label>

            {attachedImageId && (
              <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={saveAsNew}
                  onChange={(e) => setSaveAsNew(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Salvar como novo anexo em vez de atualizar "{attachedImageId}"</span>
              </label>
            )}

            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 tabular-nums dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              Dimensões atuais: <strong>{canvasWidth} × {canvasHeight} px</strong>. Arquivos
              acima de {formatByteSize(WIKI_IMAGE_MAX_JSON_BYTES)} são compactados
              automaticamente em WebP/JPEG para caber no Firestore.
            </p>

            {lastSavedSyntax && (
              <div className="space-y-1.5 rounded-lg border border-emerald-300/70 bg-emerald-50/80 p-2.5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-200">
                  Pronto para usar em qualquer artigo:
                </p>
                <div className="flex items-center gap-1.5">
                  <code className="min-w-0 flex-1 truncate rounded bg-white px-2 py-1 font-mono-wiki text-[10px] dark:bg-slate-950">
                    {lastSavedSyntax}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(lastSavedSyntax);
                      showToast('ok', 'Sintaxe wiki copiada para a área de transferência.');
                    }}
                    className="rounded bg-emerald-600 px-2 py-1 text-[10px] font-medium text-white hover:bg-emerald-500"
                  >
                    Copiar
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className={btnBase}
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={saving || !saveTitle.trim()}
                className="rounded-md bg-sky-600 px-3.5 py-1.5 font-medium text-white hover:bg-sky-500 disabled:opacity-45"
              >
                {saving
                  ? 'Anexando...'
                  : attachedImageId && !saveAsNew
                  ? 'Atualizar no Banco'
                  : 'Anexar no Banco'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
