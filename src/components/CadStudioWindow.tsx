import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BoxSelect,
  Circle,
  Copy,
  Crosshair,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus2,
  FlipHorizontal2,
  FolderOpen,
  Grid3X3,
  Hand,
  Info,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  Minus,
  MousePointer2,
  Move,
  PenTool,
  Plus,
  Redo2,
  RotateCw,
  Ruler,
  SlidersHorizontal,
  Snowflake,
  Square,
  SunMoon,
  Terminal,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
} from 'lucide-react';
import { exportToDxf, exportToJson, exportToSvg, triggerDownload } from '../lib/cad/dxfExporter';
import {
  applyOrtho,
  computeExtents,
  dist2D,
  duplicateEntity,
  entitiesInBox,
  entityTypeLabelPt,
  findSnapCandidate,
  formatArea,
  formatCoord,
  formatMeasure,
  getEntityArea,
  getEntityGrips,
  getEntityLength,
  hitTestEntity,
  moveEntityGrip,
  pickGridStep,
  rotateEntity,
  mirrorEntity,
  translateEntity,
} from '../lib/cad/geometry';
import { convertDwgBufferToDxf, parseCadFile } from '../lib/cad/libredwgLoader';
import {
  fitViewportToBounds,
  renderCadCanvas,
  screenToWorld,
  worldToScreen,
} from '../lib/cad/renderer';
import { CAD_SAMPLES, createBlankDocument, createFloorPlanSample } from '../lib/cad/samples';
import {
  ACI_PALETTE,
  CAD_UNIT_LABELS,
  type CadDocument,
  type CadEntity,
  type CadLayer,
  type CadLineType,
  type CadPoint2D,
  type CadTool,
  type CadUnits,
  type CadViewport,
  type SnapCandidate,
  hexToAci,
  makeCadId,
} from '../lib/cad/types';

interface CadStudioWindowProps {
  onClose?: () => void;
}

const MAX_UNDO = 60;

const TOOL_ITEMS: ReadonlyArray<{
  id: CadTool;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'nav' | 'draw' | 'mod';
}> = [
  { id: 'select', label: 'Selecionar', shortcut: 'S / Esc', icon: MousePointer2, group: 'nav' },
  { id: 'pan', label: 'Mover vista (Pan)', shortcut: 'H / Espaço', icon: Hand, group: 'nav' },
  { id: 'line', label: 'Linha', shortcut: 'L', icon: Minus, group: 'draw' },
  { id: 'polyline', label: 'Polilinha', shortcut: 'PL', icon: PenTool, group: 'draw' },
  { id: 'rect', label: 'Retângulo', shortcut: 'REC', icon: Square, group: 'draw' },
  { id: 'circle', label: 'Círculo', shortcut: 'C', icon: Circle, group: 'draw' },
  { id: 'arc', label: 'Arco', shortcut: 'A', icon: RotateCw, group: 'draw' },
  { id: 'text', label: 'Texto', shortcut: 'T', icon: Type, group: 'draw' },
  { id: 'dimension', label: 'Cota Linear', shortcut: 'DIM', icon: Ruler, group: 'draw' },
  { id: 'point', label: 'Ponto', shortcut: 'PT', icon: Crosshair, group: 'draw' },
  { id: 'measure', label: 'Medir distância', shortcut: 'M', icon: BoxSelect, group: 'draw' },
  { id: 'move', label: 'Mover', shortcut: 'MV', icon: Move, group: 'mod' },
  { id: 'copy', label: 'Copiar', shortcut: 'CO', icon: Copy, group: 'mod' },
  { id: 'rotate', label: 'Rotacionar', shortcut: 'RO', icon: RotateCw, group: 'mod' },
  { id: 'mirror', label: 'Espelhar', shortcut: 'MI', icon: FlipHorizontal2, group: 'mod' },
  { id: 'erase', label: 'Apagar', shortcut: 'E / Del', icon: Eraser, group: 'mod' },
];

const COMMAND_PROMPTS: Record<CadTool, string> = {
  select: 'Clique em uma entidade, arraste para seleção em caixa ou mova os grips azuis.',
  pan: 'Arraste para deslocar o plano de desenho. Roda do mouse aplica zoom.',
  line: 'Especifique o ponto inicial da linha (ou digite x,y).',
  polyline: 'Clique os vértices da polilinha. Enter/Duplo clique finaliza, C fecha.',
  rect: 'Especifique o primeiro canto do retângulo.',
  circle: 'Especifique o centro do círculo.',
  arc: 'Especifique o centro do arco, depois início e ângulo final.',
  text: 'Clique no ponto de inserção do texto.',
  dimension: 'Especifique o 1º ponto, 2º ponto e a posição da linha de cota.',
  point: 'Clique para inserir um ponto de referência.',
  measure: 'Clique dois pontos para medir distância e ângulo.',
  move: 'Selecione entidades e clique no ponto base e no destino.',
  copy: 'Selecione entidades e clique no ponto base e no destino da cópia.',
  rotate: 'Selecione entidades, clique no pivô e depois na direção angular.',
  mirror: 'Selecione entidades e defina os 2 pontos do eixo de espelhamento.',
  erase: 'Clique em uma entidade para apagá-la (ou Del com seleção ativa).',
};

const SNAP_LABELS: Record<SnapCandidate['kind'], string> = {
  endpoint: 'EXTREMIDADE',
  midpoint: 'PONTO MÉDIO',
  center: 'CENTRO',
  quadrant: 'QUADRANTE',
  grid: 'GRADE',
  nearest: 'PRÓXIMO',
};

function roundNice(n: number, units: CadUnits): number {
  const f = units === 'm' ? 1000 : 100;
  return Math.round(n * f) / f;
}

export default function CadStudioWindow(_props: CadStudioWindowProps) {
  const [doc, setDoc] = useState<CadDocument>(() => createFloorPlanSample());
  const [rawDwgBuffer, setRawDwgBuffer] = useState<ArrayBuffer | null>(null);
  const [undoStack, setUndoStack] = useState<CadEntity[][]>([]);
  const [redoStack, setRedoStack] = useState<CadEntity[][]>([]);

  const [viewport, setViewport] = useState<CadViewport>({ centerX: 6, centerY: 4.2, zoom: 55 });
  const [activeTool, setActiveTool] = useState<CadTool>('select');
  const [activeLayer, setActiveLayer] = useState<string>('PAREDES');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const [showGrid, setShowGrid] = useState(true);
  const [ortho, setOrtho] = useState(false);
  const [osnap, setOsnap] = useState(true);
  const [gridSnap, setGridSnap] = useState(false);
  const [isLightCanvas, setIsLightCanvas] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'props' | 'layers' | 'info'>('layers');

  const [cursorWorld, setCursorWorld] = useState<CadPoint2D>({ x: 0, y: 0 });
  const [snapCandidate, setSnapCandidate] = useState<SnapCandidate | null>(null);
  const [draftPoints, setDraftPoints] = useState<CadPoint2D[]>([]);
  const [selectionBox, setSelectionBox] = useState<{
    start: CadPoint2D;
    end: CadPoint2D;
    crossing: boolean;
  } | null>(null);

  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showSamplesMenu, setShowSamplesMenu] = useState(false);
  const [textModal, setTextModal] = useState<{ pos: CadPoint2D; value: string; height: number } | null>(null);
  const [newLayerName, setNewLayerName] = useState('');
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingLayerValue, setEditingLayerValue] = useState('');

  const [cmdInput, setCmdInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([
    'CAD Studio pronto. Motor LibreDWG WASM disponível para .DWG / .DXF.',
  ]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cmdInputRef = useRef<HTMLInputElement | null>(null);

  const canvasSizeRef = useRef({ width: 800, height: 500 });
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 500 });

  const panStateRef = useRef<{
    startX: number;
    startY: number;
    originCX: number;
    originCY: number;
  } | null>(null);

  const gripDragRef = useRef<{
    entityId: string;
    gripKey: string;
    snapshot: CadEntity[];
  } | null>(null);

  const spaceHeldRef = useRef(false);
  const docRef = useRef(doc);
  docRef.current = doc;

  const logCmd = useCallback((msg: string) => {
    setCmdHistory((prev) => [...prev.slice(-18), msg]);
  }, []);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => {
      setStatusMessage((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  const visibleLayerNames = useMemo(
    () => new Set(doc.layers.filter((l) => l.visible && !l.frozen).map((l) => l.name)),
    [doc.layers]
  );

  const layerEntityCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ent of doc.entities) {
      map.set(ent.layer, (map.get(ent.layer) ?? 0) + 1);
    }
    return map;
  }, [doc.entities]);

  const entityTypeCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ent of doc.entities) {
      map.set(ent.type, (map.get(ent.type) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [doc.entities]);

  const selectedEntity = useMemo(() => {
    if (selectedIds.size !== 1) return null;
    const id = Array.from(selectedIds)[0];
    return doc.entities.find((e) => e.id === id) ?? null;
  }, [doc.entities, selectedIds]);

  const commitEntities = useCallback(
    (updater: (prev: CadEntity[]) => CadEntity[], pushUndo = true) => {
      setDoc((prev) => {
        if (pushUndo) {
          setUndoStack((u) => [...u.slice(-(MAX_UNDO - 1)), prev.entities]);
          setRedoStack([]);
        }
        return {
          ...prev,
          entities: updater(prev.entities),
          updatedAt: new Date().toISOString(),
        };
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setRedoStack((r) => [...r, docRef.current.entities]);
      setDoc((d) => ({ ...d, entities: previous, updatedAt: new Date().toISOString() }));
      setSelectedIds(new Set());
      logCmd('DESFAZER (UNDO)');
      return u.slice(0, -1);
    });
  }, [logCmd]);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setUndoStack((u) => [...u, docRef.current.entities]);
      setDoc((d) => ({ ...d, entities: next, updatedAt: new Date().toISOString() }));
      setSelectedIds(new Set());
      logCmd('REFAZER (REDO)');
      return r.slice(0, -1);
    });
  }, [logCmd]);

  const zoomExtents = useCallback(
    (targetDoc?: CadDocument) => {
      const d = targetDoc ?? docRef.current;
      const vis = new Set(d.layers.filter((l) => l.visible && !l.frozen).map((l) => l.name));
      const visEnts = d.entities.filter((e) => vis.has(e.layer));
      const extents = computeExtents(visEnts.length > 0 ? visEnts : d.entities);
      const { width, height } = canvasSizeRef.current;
      setViewport(fitViewportToBounds(extents, Math.max(width, 200), Math.max(height, 200), d.units));
    },
    []
  );

  // Ensure active layer always exists
  useEffect(() => {
    if (!doc.layers.some((l) => l.name === activeLayer)) {
      setActiveLayer(doc.layers[0]?.name ?? '0');
    }
  }, [doc.layers, activeLayer]);

  // Observe canvas container size
  useEffect(() => {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 10 || rect.height < 10) return;
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      canvasSizeRef.current = { width: w, height: h };
      setCanvasSize({ width: w, height: h });
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // Fit initial blueprint after first layout measurement
  const didInitialFitRef = useRef(false);
  useEffect(() => {
    if (!didInitialFitRef.current && canvasSize.width > 120) {
      didInitialFitRef.current = true;
      zoomExtents(doc);
    }
  }, [canvasSize.width, doc, zoomExtents]);

  const effectiveCursor = useMemo(() => {
    let pt = snapCandidate?.point ?? cursorWorld;
    if (
      ortho &&
      draftPoints.length > 0 &&
      ['line', 'polyline', 'dimension', 'measure', 'move', 'copy', 'mirror'].includes(activeTool)
    ) {
      pt = applyOrtho(draftPoints[draftPoints.length - 1], pt);
    }
    return pt;
  }, [snapCandidate, cursorWorld, ortho, draftPoints, activeTool]);

  const previewEntity = useMemo<CadEntity | null>(() => {
    if (draftPoints.length === 0) return null;
    const p0 = draftPoints[0];
    const p1 = effectiveCursor;
    const base = { id: '__preview__', layer: activeLayer };
    switch (activeTool) {
      case 'line':
        return { ...base, type: 'LINE', start: p0, end: p1 };
      case 'polyline':
        return { ...base, type: 'POLYLINE', points: [...draftPoints, p1], closed: false };
      case 'rect':
        return { ...base, type: 'RECT', x: p0.x, y: p0.y, width: p1.x - p0.x, height: p1.y - p0.y };
      case 'circle':
        return { ...base, type: 'CIRCLE', center: p0, radius: Math.max(0.01, dist2D(p0, p1)) };
      case 'arc': {
        if (draftPoints.length === 1) {
          return { ...base, type: 'LINE', start: p0, end: p1 };
        }
        const r = Math.max(0.01, dist2D(p0, draftPoints[1]));
        const sa = Math.atan2(draftPoints[1].y - p0.y, draftPoints[1].x - p0.x);
        const ea = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        return { ...base, type: 'ARC', center: p0, radius: r, startAngle: sa, endAngle: ea };
      }
      case 'dimension': {
        if (draftPoints.length === 1) {
          return { ...base, type: 'LINE', start: p0, end: p1 };
        }
        const dA = draftPoints[0];
        const dB = draftPoints[1];
        const dx = dB.x - dA.x;
        const dy = dB.y - dA.y;
        const len = Math.max(1e-5, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        const offset = (p1.x - dA.x) * nx + (p1.y - dA.y) * ny;
        return { ...base, type: 'DIMENSION', p1: dA, p2: dB, offset };
      }
      case 'move':
      case 'copy':
      case 'mirror':
        return { ...base, type: 'LINE', start: p0, end: p1 };
      default:
        return null;
    }
  }, [draftPoints, effectiveCursor, activeTool, activeLayer]);

  const measureSegment = useMemo(() => {
    if (activeTool !== 'measure' || draftPoints.length === 0) return null;
    return { p1: draftPoints[0], p2: draftPoints[1] ?? effectiveCursor };
  }, [activeTool, draftPoints, effectiveCursor]);

  // Render loop on state change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = canvasSize;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderCadCanvas(ctx, {
      width,
      height,
      viewport,
      entities: doc.entities,
      layers: doc.layers,
      selectedIds,
      hoveredId,
      units: doc.units,
      showGrid,
      isLightCanvas,
      snapCandidate,
      cursorWorld: effectiveCursor,
      showCrosshair: activeTool !== 'pan' && !panStateRef.current,
      selectionBox,
      previewEntity,
      measureSegment,
    });
  }, [
    canvasSize,
    viewport,
    doc.entities,
    doc.layers,
    doc.units,
    selectedIds,
    hoveredId,
    showGrid,
    isLightCanvas,
    snapCandidate,
    effectiveCursor,
    activeTool,
    selectionBox,
    previewEntity,
    measureSegment,
  ]);

  const switchTool = useCallback((tool: CadTool) => {
    setActiveTool(tool);
    setDraftPoints([]);
    setSelectionBox(null);
  }, []);

  const finishPolyline = useCallback(
    (close = false) => {
      if (draftPoints.length >= 2) {
        const ent: CadEntity = {
          id: makeCadId('ent'),
          type: 'POLYLINE',
          layer: activeLayer,
          points: draftPoints,
          closed: close,
        };
        commitEntities((prev) => [...prev, ent]);
        logCmd(`Polilinha ${close ? 'fechada' : 'aberta'} (${draftPoints.length} vértices).`);
      }
      setDraftPoints([]);
    },
    [draftPoints, activeLayer, commitEntities, logCmd]
  );

  const deleteSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    const lockedLayers = new Set(docRef.current.layers.filter((l) => l.locked).map((l) => l.name));
    commitEntities((prev) =>
      prev.filter((e) => !selectedIds.has(e.id) || lockedLayers.has(e.layer))
    );
    setSelectedIds(new Set());
    logCmd(`${count} entidade(s) removida(s).`);
  }, [selectedIds, commitEntities, logCmd]);

  const loadSample = useCallback(
    (sampleId: string) => {
      const sample = CAD_SAMPLES.find((s) => s.id === sampleId);
      if (!sample) return;
      const next = sample.build();
      setDoc(next);
      setRawDwgBuffer(null);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedIds(new Set());
      setDraftPoints([]);
      setActiveLayer(next.layers[1]?.name ?? next.layers[0]?.name ?? '0');
      setShowSamplesMenu(false);
      zoomExtents(next);
      logCmd(`Modelo carregado: ${next.name} (${next.entities.length} entidades).`);
    },
    [zoomExtents, logCmd]
  );

  const handleFileOpen = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.dwg') && !lower.endsWith('.dxf') && !lower.endsWith('.json')) {
        flashStatus('Formato não suportado. Use .dwg, .dxf ou .json.');
        return;
      }
      setIsLoadingFile(true);
      logCmd(`Abrindo "${file.name}" (${(file.size / 1024).toFixed(1)} KB)...`);
      try {
        const bufferCopy = lower.endsWith('.dwg') ? await file.arrayBuffer() : null;
        const parsed = await parseCadFile(file);
        setDoc(parsed);
        setRawDwgBuffer(bufferCopy);
        setUndoStack([]);
        setRedoStack([]);
        setSelectedIds(new Set());
        setDraftPoints([]);
        setActiveLayer(parsed.layers[0]?.name ?? '0');
        zoomExtents(parsed);
        const engineLabel =
          parsed.sourceEngine === 'libredwg'
            ? 'LibreDWG WASM'
            : parsed.sourceEngine === 'dxf-js'
              ? 'DXF ASCII'
              : 'JSON';
        logCmd(
          `Carregado via ${engineLabel}: ${parsed.entities.length} entidades, ${parsed.layers.length} camadas.`
        );
        if (parsed.warnings.length > 0) {
          logCmd(`Aviso: ${parsed.warnings[0]}`);
        }
        flashStatus(`Arquivo ${parsed.name}.${parsed.format.toLowerCase()} aberto com sucesso.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro desconhecido ao abrir o arquivo CAD.';
        logCmd(`Erro: ${msg}`);
        flashStatus(msg);
      } finally {
        setIsLoadingFile(false);
      }
    },
    [zoomExtents, logCmd, flashStatus]
  );

  const handleCanvasPoint = useCallback(
    (pt: CadPoint2D) => {
      const layerObj = docRef.current.layers.find((l) => l.name === activeLayer);
      if (
        ['line', 'polyline', 'rect', 'circle', 'arc', 'text', 'dimension', 'point'].includes(
          activeTool
        ) &&
        layerObj?.locked
      ) {
        flashStatus(`A camada "${activeLayer}" está bloqueada.`);
        return;
      }

      switch (activeTool) {
        case 'line':
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const p0 = draftPoints[0];
            if (dist2D(p0, pt) > 1e-5) {
              commitEntities((prev) => [
                ...prev,
                { id: makeCadId('ent'), type: 'LINE', layer: activeLayer, start: p0, end: pt },
              ]);
              setDraftPoints([pt]);
            }
          }
          break;

        case 'polyline':
          setDraftPoints((prev) => [...prev, pt]);
          break;

        case 'rect':
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const p0 = draftPoints[0];
            const w = pt.x - p0.x;
            const h = pt.y - p0.y;
            if (Math.abs(w) > 1e-4 && Math.abs(h) > 1e-4) {
              commitEntities((prev) => [
                ...prev,
                {
                  id: makeCadId('ent'),
                  type: 'RECT',
                  layer: activeLayer,
                  x: Math.min(p0.x, pt.x),
                  y: Math.min(p0.y, pt.y),
                  width: Math.abs(w),
                  height: Math.abs(h),
                },
              ]);
            }
            setDraftPoints([]);
          }
          break;

        case 'circle':
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const r = dist2D(draftPoints[0], pt);
            if (r > 1e-4) {
              commitEntities((prev) => [
                ...prev,
                { id: makeCadId('ent'), type: 'CIRCLE', layer: activeLayer, center: draftPoints[0], radius: r },
              ]);
            }
            setDraftPoints([]);
          }
          break;

        case 'arc':
          if (draftPoints.length < 2) {
            setDraftPoints((prev) => [...prev, pt]);
          } else {
            const [center, startPt] = draftPoints;
            const r = Math.max(0.01, dist2D(center, startPt));
            const sa = Math.atan2(startPt.y - center.y, startPt.x - center.x);
            const ea = Math.atan2(pt.y - center.y, pt.x - center.x);
            commitEntities((prev) => [
              ...prev,
              { id: makeCadId('ent'), type: 'ARC', layer: activeLayer, center, radius: r, startAngle: sa, endAngle: ea },
            ]);
            setDraftPoints([]);
          }
          break;

        case 'dimension':
          if (draftPoints.length < 2) {
            setDraftPoints((prev) => [...prev, pt]);
          } else {
            const [p1, p2] = draftPoints;
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.max(1e-5, Math.hypot(dx, dy));
            const nx = -dy / len;
            const ny = dx / len;
            const offset = (pt.x - p1.x) * nx + (pt.y - p1.y) * ny;
            commitEntities((prev) => [
              ...prev,
              {
                id: makeCadId('ent'),
                type: 'DIMENSION',
                layer: activeLayer,
                p1,
                p2,
                offset,
                textHeight: docRef.current.units === 'm' ? 0.24 : 5,
              },
            ]);
            setDraftPoints([]);
          }
          break;

        case 'text':
          setTextModal({
            pos: pt,
            value: '',
            height: docRef.current.units === 'm' ? 0.3 : 6,
          });
          break;

        case 'point':
          commitEntities((prev) => [
            ...prev,
            { id: makeCadId('ent'), type: 'POINT', layer: activeLayer, position: pt },
          ]);
          break;

        case 'measure':
          if (draftPoints.length === 0 || draftPoints.length >= 2) {
            setDraftPoints([pt]);
          } else {
            const d = dist2D(draftPoints[0], pt);
            const ang = (Math.atan2(pt.y - draftPoints[0].y, pt.x - draftPoints[0].x) * 180) / Math.PI;
            logCmd(`Medição: ${formatMeasure(d, docRef.current.units)} · ΔX=${formatCoord(pt.x - draftPoints[0].x, docRef.current.units)} · ΔY=${formatCoord(pt.y - draftPoints[0].y, docRef.current.units)} · Ângulo=${ang.toFixed(1)}°`);
            setDraftPoints([draftPoints[0], pt]);
          }
          break;

        case 'move':
        case 'copy': {
          if (selectedIds.size === 0) {
            flashStatus('Selecione primeiro as entidades a transformar.');
            return;
          }
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const dx = pt.x - draftPoints[0].x;
            const dy = pt.y - draftPoints[0].y;
            const locked = new Set(docRef.current.layers.filter((l) => l.locked).map((l) => l.name));
            if (activeTool === 'move') {
              commitEntities((prev) =>
                prev.map((e) =>
                  selectedIds.has(e.id) && !locked.has(e.layer) ? translateEntity(e, dx, dy) : e
                )
              );
              logCmd(`Movido Δ(${formatCoord(dx, docRef.current.units)}, ${formatCoord(dy, docRef.current.units)}).`);
            } else {
              const clones: CadEntity[] = [];
              const nextSel = new Set<string>();
              for (const e of docRef.current.entities) {
                if (selectedIds.has(e.id)) {
                  const c = translateEntity(duplicateEntity(e), dx, dy);
                  clones.push(c);
                  nextSel.add(c.id);
                }
              }
              commitEntities((prev) => [...prev, ...clones]);
              setSelectedIds(nextSel);
              logCmd(`${clones.length} entidade(s) copiada(s).`);
            }
            setDraftPoints([]);
          }
          break;
        }

        case 'rotate': {
          if (selectedIds.size === 0) {
            flashStatus('Selecione primeiro as entidades para rotacionar.');
            return;
          }
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const angle = Math.atan2(pt.y - draftPoints[0].y, pt.x - draftPoints[0].x);
            const locked = new Set(docRef.current.layers.filter((l) => l.locked).map((l) => l.name));
            commitEntities((prev) =>
              prev.map((e) =>
                selectedIds.has(e.id) && !locked.has(e.layer)
                  ? rotateEntity(e, draftPoints[0], angle)
                  : e
              )
            );
            logCmd(`Rotacionado em ${((angle * 180) / Math.PI).toFixed(1)}°.`);
            setDraftPoints([]);
          }
          break;
        }

        case 'mirror': {
          if (selectedIds.size === 0) {
            flashStatus('Selecione primeiro as entidades para espelhar.');
            return;
          }
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const clones: CadEntity[] = [];
            for (const e of docRef.current.entities) {
              if (selectedIds.has(e.id)) {
                clones.push(mirrorEntity(duplicateEntity(e), draftPoints[0], pt));
              }
            }
            commitEntities((prev) => [...prev, ...clones]);
            logCmd(`${clones.length} entidade(s) espelhada(s).`);
            setDraftPoints([]);
          }
          break;
        }

        default:
          break;
      }
    },
    [activeTool, activeLayer, draftPoints, selectedIds, commitEntities, logCmd, flashStatus]
  );

  // Keyboard shortcuts (AutoCAD-style)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.code === 'Space' && !inInput) {
        spaceHeldRef.current = true;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inInput) {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === 'F3') {
        e.preventDefault();
        setOsnap((v) => !v);
        return;
      }
      if (e.key === 'F7') {
        e.preventDefault();
        setShowGrid((v) => !v);
        return;
      }
      if (e.key === 'F8') {
        e.preventDefault();
        setOrtho((v) => !v);
        return;
      }
      if (e.key === 'F9') {
        e.preventDefault();
        setGridSnap((v) => !v);
        return;
      }

      if (inInput) return;

      if (e.key === 'Escape') {
        if (activeTool === 'polyline' && draftPoints.length >= 2) {
          finishPolyline(false);
        } else {
          setDraftPoints([]);
          setSelectionBox(null);
          setActiveTool('select');
        }
        return;
      }
      if (e.key === 'Enter' && activeTool === 'polyline') {
        finishPolyline(false);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.size > 0) {
        e.preventDefault();
        deleteSelected();
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'c' && activeTool === 'polyline' && draftPoints.length >= 3) {
        finishPolyline(true);
        return;
      }
      if (k === 'l') switchTool('line');
      else if (k === 'c') switchTool('circle');
      else if (k === 'r') switchTool('rect');
      else if (k === 'a') switchTool('arc');
      else if (k === 't') switchTool('text');
      else if (k === 'd') switchTool('dimension');
      else if (k === 'm') switchTool('measure');
      else if (k === 'e') switchTool('erase');
      else if (k === 'h') switchTool('pan');
      else if (k === 'z') zoomExtents();
      else if (k === '/') {
        e.preventDefault();
        cmdInputRef.current?.focus();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    activeTool,
    draftPoints,
    selectedIds,
    handleUndo,
    handleRedo,
    finishPolyline,
    deleteSelected,
    switchTool,
    zoomExtents,
  ]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (panStateRef.current) {
      const dx = e.clientX - panStateRef.current.startX;
      const dy = e.clientY - panStateRef.current.startY;
      setViewport((prev) => ({
        ...prev,
        centerX: panStateRef.current!.originCX - dx / prev.zoom,
        centerY: panStateRef.current!.originCY + dy / prev.zoom,
      }));
      return;
    }

    const wPt = screenToWorld(sx, sy, viewport, canvasSize.width, canvasSize.height);
    setCursorWorld(wPt);

    const gridStep = pickGridStep(viewport.zoom) / 2;
    const snapTolWorld = 12 / Math.max(viewport.zoom, 1e-6);
    const snap = findSnapCandidate(wPt, doc.entities, visibleLayerNames, snapTolWorld, {
      osnap,
      gridSnap,
      gridStep,
    });
    setSnapCandidate(snap);
    const targetPt = snap?.point ?? wPt;

    if (gripDragRef.current) {
      const { entityId, gripKey } = gripDragRef.current;
      setDoc((prev) => ({
        ...prev,
        entities: prev.entities.map((ent) =>
          ent.id === entityId ? moveEntityGrip(ent, gripKey, targetPt) : ent
        ),
      }));
      return;
    }

    if (selectionBox) {
      setSelectionBox({
        start: selectionBox.start,
        end: wPt,
        crossing: wPt.x < selectionBox.start.x,
      });
      return;
    }

    if (activeTool === 'select' || activeTool === 'erase') {
      const tol = 8 / Math.max(viewport.zoom, 1e-6);
      let found: string | null = null;
      for (let i = doc.entities.length - 1; i >= 0; i -= 1) {
        const ent = doc.entities[i];
        if (!visibleLayerNames.has(ent.layer)) continue;
        if (hitTestEntity(ent, wPt, tol)) {
          found = ent.id;
          break;
        }
      }
      setHoveredId(found);
    } else if (hoveredId !== null) {
      setHoveredId(null);
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    // Pan with middle mouse, right-drag, pan tool, or Space
    if (e.button === 1 || activeTool === 'pan' || spaceHeldRef.current) {
      panStateRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        originCX: viewport.centerX,
        originCY: viewport.centerY,
      };
      return;
    }
    if (e.button === 2) {
      if (activeTool === 'polyline' && draftPoints.length >= 2) {
        finishPolyline(false);
      } else {
        setDraftPoints([]);
      }
      return;
    }

    const wPt = screenToWorld(sx, sy, viewport, canvasSize.width, canvasSize.height);

    // Check grip hit first when in select mode
    if (activeTool === 'select' && selectedIds.size > 0 && selectedIds.size <= 6) {
      const locked = new Set(doc.layers.filter((l) => l.locked).map((l) => l.name));
      for (const ent of doc.entities) {
        if (!selectedIds.has(ent.id) || locked.has(ent.layer)) continue;
        for (const grip of getEntityGrips(ent)) {
          const gp = worldToScreen(grip.point, viewport, canvasSize.width, canvasSize.height);
          if (Math.hypot(gp.x - sx, gp.y - sy) <= 8) {
            gripDragRef.current = {
              entityId: ent.id,
              gripKey: grip.key,
              snapshot: doc.entities,
            };
            return;
          }
        }
      }
    }

    if (activeTool === 'select') {
      const tol = 8 / Math.max(viewport.zoom, 1e-6);
      let hitId: string | null = null;
      for (let i = doc.entities.length - 1; i >= 0; i -= 1) {
        const ent = doc.entities[i];
        if (!visibleLayerNames.has(ent.layer)) continue;
        if (hitTestEntity(ent, wPt, tol)) {
          hitId = ent.id;
          break;
        }
      }
      if (hitId) {
        setSelectedIds((prev) => {
          const next = new Set(e.shiftKey ? prev : []);
          if (e.shiftKey && prev.has(hitId!)) next.delete(hitId!);
          else next.add(hitId!);
          return next;
        });
        setInspectorTab('props');
      } else {
        if (!e.shiftKey) setSelectedIds(new Set());
        setSelectionBox({ start: wPt, end: wPt, crossing: false });
      }
      return;
    }

    if (activeTool === 'erase') {
      const tol = 8 / Math.max(viewport.zoom, 1e-6);
      const locked = new Set(doc.layers.filter((l) => l.locked).map((l) => l.name));
      for (let i = doc.entities.length - 1; i >= 0; i -= 1) {
        const ent = doc.entities[i];
        if (!visibleLayerNames.has(ent.layer) || locked.has(ent.layer)) continue;
        if (hitTestEntity(ent, wPt, tol)) {
          commitEntities((prev) => prev.filter((x) => x.id !== ent.id));
          setSelectedIds((prev) => {
            const next = new Set(prev);
            next.delete(ent.id);
            return next;
          });
          logCmd(`${entityTypeLabelPt(ent.type)} apagado(a).`);
          return;
        }
      }
      return;
    }

    handleCanvasPoint(effectiveCursor);
  };

  const handleMouseUp = () => {
    panStateRef.current = null;

    if (gripDragRef.current) {
      const snap = gripDragRef.current.snapshot;
      setUndoStack((u) => [...u.slice(-(MAX_UNDO - 1)), snap]);
      setRedoStack([]);
      gripDragRef.current = null;
      return;
    }

    if (selectionBox) {
      const dist = dist2D(selectionBox.start, selectionBox.end);
      if (dist > 3 / Math.max(viewport.zoom, 1e-6)) {
        const box = {
          minX: Math.min(selectionBox.start.x, selectionBox.end.x),
          minY: Math.min(selectionBox.start.y, selectionBox.end.y),
          maxX: Math.max(selectionBox.start.x, selectionBox.end.x),
          maxY: Math.max(selectionBox.start.y, selectionBox.end.y),
        };
        const visEnts = doc.entities.filter((e) => visibleLayerNames.has(e.layer));
        const ids = entitiesInBox(visEnts, box, selectionBox.crossing);
        if (ids.length > 0) {
          setSelectedIds(new Set(ids));
          setInspectorTab('props');
        }
      }
      setSelectionBox(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const before = screenToWorld(sx, sy, viewport, canvasSize.width, canvasSize.height);
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    const nextZoom = Math.max(0.005, Math.min(5000, viewport.zoom * factor));
    const afterX = before.x - (sx - canvasSize.width / 2) / nextZoom;
    const afterY = before.y - (canvasSize.height / 2 - sy) / nextZoom;
    setViewport({ centerX: afterX, centerY: afterY, zoom: nextZoom });
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cmdInput.trim();
    if (!raw) {
      if (activeTool === 'polyline' && draftPoints.length >= 2) finishPolyline(false);
      return;
    }
    setCmdInput('');
    logCmd(`> ${raw}`);

    // Coordinate input: "x,y" or "@dx,dy"
    const coordMatch = raw.match(/^(@)?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const isRel = Boolean(coordMatch[1]);
      const x = Number(coordMatch[2]);
      const y = Number(coordMatch[3]);
      const base = draftPoints[draftPoints.length - 1] ?? { x: 0, y: 0 };
      const pt = isRel ? { x: base.x + x, y: base.y + y } : { x, y };
      handleCanvasPoint(pt);
      return;
    }

    const cmd = raw.toUpperCase();
    switch (cmd) {
      case 'L':
      case 'LINE':
      case 'LINHA':
        switchTool('line');
        break;
      case 'PL':
      case 'PLINE':
      case 'POLILINHA':
        switchTool('polyline');
        break;
      case 'REC':
      case 'RECT':
      case 'RETANGULO':
        switchTool('rect');
        break;
      case 'C':
      case 'CIRCLE':
      case 'CIRCULO':
        if (activeTool === 'polyline' && draftPoints.length >= 3) finishPolyline(true);
        else switchTool('circle');
        break;
      case 'A':
      case 'ARC':
      case 'ARCO':
        switchTool('arc');
        break;
      case 'T':
      case 'TEXT':
      case 'TEXTO':
        switchTool('text');
        break;
      case 'DIM':
      case 'COTA':
        switchTool('dimension');
        break;
      case 'PT':
      case 'POINT':
        switchTool('point');
        break;
      case 'M':
      case 'DIST':
      case 'MEDIR':
        switchTool('measure');
        break;
      case 'MV':
      case 'MOVE':
      case 'MOVER':
        switchTool('move');
        break;
      case 'CO':
      case 'COPY':
      case 'COPIAR':
        switchTool('copy');
        break;
      case 'RO':
      case 'ROTATE':
        switchTool('rotate');
        break;
      case 'MI':
      case 'MIRROR':
        switchTool('mirror');
        break;
      case 'E':
      case 'ERASE':
      case 'APAGAR':
        if (selectedIds.size > 0) deleteSelected();
        else switchTool('erase');
        break;
      case 'Z':
      case 'ZOOM':
      case 'EXTENTS':
        zoomExtents();
        break;
      case 'GRID':
      case 'GRADE':
        setShowGrid((v) => !v);
        break;
      case 'ORTHO':
      case 'ORTO':
        setOrtho((v) => !v);
        break;
      case 'OSNAP':
      case 'SNAP':
        setOsnap((v) => !v);
        break;
      case 'LAYER':
      case 'CAMADAS':
        setInspectorTab('layers');
        break;
      case 'UNDO':
      case 'U':
        handleUndo();
        break;
      case 'REDO':
        handleRedo();
        break;
      case 'CLEAR':
      case 'LIMPAR':
        setCmdHistory([]);
        break;
      case 'HELP':
      case 'AJUDA':
        logCmd('Comandos: L, PL, REC, C, A, T, DIM, PT, M, MV, CO, RO, MI, E, Z, GRID, ORTHO, OSNAP, UNDO, REDO, x,y, @dx,dy');
        break;
      default:
        logCmd(`Comando desconhecido: "${raw}". Digite HELP para listar.`);
    }
  };

  // Layer management
  const addLayer = () => {
    const clean = newLayerName.trim().toUpperCase();
    if (!clean) return;
    if (doc.layers.some((l) => l.name.toUpperCase() === clean)) {
      flashStatus(`Já existe uma camada chamada "${clean}".`);
      return;
    }
    const preset = ACI_PALETTE[doc.layers.length % 9];
    const next: CadLayer = {
      id: makeCadId('layer'),
      name: clean,
      color: preset.hex,
      aci: preset.index,
      visible: true,
      locked: false,
      frozen: false,
      lineWeight: 0.25,
      lineType: 'CONTINUOUS',
    };
    setDoc((prev) => ({ ...prev, layers: [...prev.layers, next] }));
    setActiveLayer(clean);
    setNewLayerName('');
  };

  const updateLayer = (id: string, patch: Partial<CadLayer>) => {
    setDoc((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const commitRenameLayer = (layer: CadLayer) => {
    const clean = editingLayerValue.trim().toUpperCase();
    setEditingLayerId(null);
    if (!clean || clean === layer.name || layer.name === '0') return;
    if (doc.layers.some((l) => l.name === clean)) {
      flashStatus(`Camada "${clean}" já existe.`);
      return;
    }
    setDoc((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === layer.id ? { ...l, name: clean } : l)),
      entities: prev.entities.map((e) => (e.layer === layer.name ? { ...e, layer: clean } : e)),
    }));
    if (activeLayer === layer.name) setActiveLayer(clean);
  };

  const deleteLayer = (layer: CadLayer) => {
    if (layer.name === '0' || doc.layers.length <= 1) {
      flashStatus('A camada padrão "0" não pode ser removida.');
      return;
    }
    commitEntities((prev) =>
      prev.map((e) => (e.layer === layer.name ? { ...e, layer: '0' } : e))
    );
    setDoc((prev) => ({
      ...prev,
      layers: prev.layers.filter((l) => l.id !== layer.id),
    }));
    if (activeLayer === layer.name) setActiveLayer('0');
  };

  const isolateLayer = (layerName: string) => {
    setDoc((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => ({ ...l, visible: l.name === layerName })),
    }));
  };

  const updateSelectedEntity = (patch: Partial<CadEntity>) => {
    if (!selectedEntity) return;
    commitEntities((prev) =>
      prev.map((e) => (e.id === selectedEntity.id ? ({ ...e, ...patch } as CadEntity) : e))
    );
  };

  // Exports
  const handleExportDxf = () => {
    setShowExportMenu(false);
    const dxf = exportToDxf(doc);
    triggerDownload(dxf, `${doc.name}.dxf`, 'application/dxf');
    logCmd(`Exportado: ${doc.name}.dxf (AutoCAD R2000 / AC1015).`);
  };

  const handleExportDwgToDxfLibreDwg = async () => {
    if (!rawDwgBuffer) return;
    setShowExportMenu(false);
    try {
      const out = await convertDwgBufferToDxf(rawDwgBuffer);
      if (out) {
        triggerDownload(new Blob([new Uint8Array(out)]), `${doc.name}_libredwg.dxf`, 'application/dxf');
        logCmd(`Convertido via LibreDWG: ${doc.name}_libredwg.dxf`);
      } else {
        handleExportDxf();
      }
    } catch {
      handleExportDxf();
    }
  };

  const handleExportSvg = () => {
    setShowExportMenu(false);
    const svg = exportToSvg(doc, isLightCanvas);
    triggerDownload(svg, `${doc.name}.svg`, 'image/svg+xml');
    logCmd(`Exportado: ${doc.name}.svg`);
  };

  const handleExportPng = () => {
    setShowExportMenu(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) {
        triggerDownload(blob, `${doc.name}.png`, 'image/png');
        logCmd(`Exportado: ${doc.name}.png`);
      }
    });
  };

  const handleExportJson = () => {
    setShowExportMenu(false);
    triggerDownload(exportToJson(doc), `${doc.name}.cad.json`, 'application/json');
    logCmd(`Salvo backup: ${doc.name}.cad.json`);
  };

  const uiSurface = isLightCanvas
    ? 'bg-slate-100 text-slate-900 border-slate-300'
    : 'bg-[#141a24] text-slate-100 border-white/10';
  const uiPanel = isLightCanvas
    ? 'bg-white text-slate-800 border-slate-300'
    : 'bg-[#101620] text-slate-200 border-white/10';
  const uiMuted = isLightCanvas ? 'text-slate-500' : 'text-slate-400';

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden select-none text-xs ${
        isLightCanvas ? 'bg-slate-100 text-slate-900' : 'bg-[#0c1017] text-slate-100'
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        const f = e.dataTransfer.files?.[0];
        if (f) void handleFileOpen(f);
      }}
    >
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".dwg,.dxf,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileOpen(f);
          e.target.value = '';
        }}
      />

      {/* Top Ribbon Toolbar */}
      <div
        className={`flex items-center gap-1.5 px-2.5 py-1.5 border-b shrink-0 overflow-x-auto ${uiSurface}`}
      >
        <div className="flex items-center gap-2 pr-2 border-r border-white/10 shrink-0">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-sky-500/20 text-sky-400 border border-sky-400/30 font-mono text-[10px] font-bold">
            CAD
          </div>
          <div className="leading-tight">
            <div className="font-semibold text-[11px] truncate max-w-[170px] whitespace-nowrap">
              {doc.name}
            </div>
            <div className={`text-[9.5px] font-mono whitespace-nowrap ${uiMuted}`}>
              {doc.format} · {doc.version}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium whitespace-nowrap shrink-0 cursor-pointer"
          title="Abrir arquivo .DWG, .DXF ou .JSON"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          Abrir DWG/DXF
        </button>

        <button
          type="button"
          onClick={() => {
            const blank = createBlankDocument('Novo_Desenho', doc.units);
            setDoc(blank);
            setRawDwgBuffer(null);
            setUndoStack([]);
            setRedoStack([]);
            setSelectedIds(new Set());
            setActiveLayer('0');
            zoomExtents(blank);
            logCmd('Novo desenho criado.');
          }}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 cursor-pointer ${
            isLightCanvas
              ? 'border-slate-300 hover:bg-slate-200'
              : 'border-white/10 hover:bg-white/10'
          }`}
          title="Novo desenho em branco"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          Novo
        </button>

        {/* Samples dropdown */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowSamplesMenu((v) => !v);
              setShowExportMenu(false);
            }}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap cursor-pointer ${
              isLightCanvas
                ? 'border-slate-300 hover:bg-slate-200'
                : 'border-white/10 hover:bg-white/10'
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Modelos
          </button>
          {showSamplesMenu && (
            <div
              className={`absolute left-0 top-full mt-1 z-40 w-52 rounded border shadow-xl py-1 ${uiPanel}`}
            >
              {CAD_SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => loadSample(s.id)}
                  className={`w-full text-left px-3 py-1.5 text-[11px] cursor-pointer ${
                    isLightCanvas ? 'hover:bg-slate-100' : 'hover:bg-white/10'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Export dropdown */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowExportMenu((v) => !v);
              setShowSamplesMenu(false);
            }}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap cursor-pointer ${
              isLightCanvas
                ? 'border-slate-300 hover:bg-slate-200'
                : 'border-white/10 hover:bg-white/10'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Exportar
          </button>
          {showExportMenu && (
            <div
              className={`absolute left-0 top-full mt-1 z-40 w-56 rounded border shadow-xl py-1 ${uiPanel}`}
            >
              <button
                type="button"
                onClick={handleExportDxf}
                className={`w-full text-left px-3 py-1.5 text-[11px] cursor-pointer ${
                  isLightCanvas ? 'hover:bg-slate-100' : 'hover:bg-white/10'
                }`}
              >
                AutoCAD DXF R2000 (.dxf)
              </button>
              {rawDwgBuffer && (
                <button
                  type="button"
                  onClick={() => void handleExportDwgToDxfLibreDwg()}
                  className={`w-full text-left px-3 py-1.5 text-[11px] cursor-pointer ${
                    isLightCanvas ? 'hover:bg-slate-100' : 'hover:bg-white/10'
                  }`}
                >
                  Converter DWG original → DXF
                </button>
              )}
              <button
                type="button"
                onClick={handleExportSvg}
                className={`w-full text-left px-3 py-1.5 text-[11px] cursor-pointer ${
                  isLightCanvas ? 'hover:bg-slate-100' : 'hover:bg-white/10'
                }`}
              >
                Vetor SVG (.svg)
              </button>
              <button
                type="button"
                onClick={handleExportPng}
                className={`w-full text-left px-3 py-1.5 text-[11px] cursor-pointer ${
                  isLightCanvas ? 'hover:bg-slate-100' : 'hover:bg-white/10'
                }`}
              >
                Imagem PNG (.png)
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className={`w-full text-left px-3 py-1.5 text-[11px] cursor-pointer ${
                  isLightCanvas ? 'hover:bg-slate-100' : 'hover:bg-white/10'
                }`}
              >
                Projeto CAD (.cad.json)
              </button>
            </div>
          )}
        </div>

        <div className="h-5 w-px bg-white/10 mx-0.5 shrink-0" />

        <button
          type="button"
          onClick={handleUndo}
          disabled={undoStack.length === 0}
          className="p-1 rounded hover:bg-white/10 disabled:opacity-35 cursor-pointer shrink-0"
          title="Desfazer (Ctrl+Z)"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleRedo}
          disabled={redoStack.length === 0}
          className="p-1 rounded hover:bg-white/10 disabled:opacity-35 cursor-pointer shrink-0"
          title="Refazer (Ctrl+Y)"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => zoomExtents()}
          className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
          title="Enquadrar desenho (Z)"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          Enquadrar
        </button>

        <div className="h-5 w-px bg-white/10 mx-0.5 shrink-0" />

        {/* Active Layer quick picker */}
        <label className="flex items-center gap-1.5 shrink-0">
          <span className={`text-[10px] ${uiMuted}`}>Camada:</span>
          <select
            value={activeLayer}
            onChange={(e) => setActiveLayer(e.target.value)}
            className={`px-1.5 py-0.5 rounded border text-[11px] font-mono outline-none max-w-[140px] ${
              isLightCanvas
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-[#0c1017] border-white/15 text-slate-100'
            }`}
          >
            {doc.layers.map((l) => (
              <option key={l.id} value={l.name}>
                {l.name}
              </option>
            ))}
          </select>
        </label>

        <div className="flex-1" />

        {/* Canvas mode toggles */}
        <button
          type="button"
          onClick={() => setShowGrid((v) => !v)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 cursor-pointer ${
            showGrid
              ? 'border-sky-500/50 bg-sky-500/15 text-sky-400'
              : 'border-white/10 text-slate-400'
          }`}
          title="Alternar grade (F7)"
        >
          <Grid3X3 className="w-3.5 h-3.5" />
          Grade
        </button>
        <button
          type="button"
          onClick={() => setOsnap((v) => !v)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 cursor-pointer ${
            osnap
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-400'
              : 'border-white/10 text-slate-400'
          }`}
          title="Snap de objeto (F3)"
        >
          <Magnet className="w-3.5 h-3.5" />
          OSNAP
        </button>
        <button
          type="button"
          onClick={() => setOrtho((v) => !v)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 cursor-pointer ${
            ortho
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
              : 'border-white/10 text-slate-400'
          }`}
          title="Modo ortogonal (F8)"
        >
          ORTO
        </button>
        <button
          type="button"
          onClick={() => setIsLightCanvas((v) => !v)}
          className="p-1.5 rounded border border-white/10 hover:bg-white/10 shrink-0 cursor-pointer"
          title={isLightCanvas ? 'Mudar para prancheta escura' : 'Mudar para papel claro'}
        >
          <SunMoon className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Drafting Tool Rail */}
        <div
          className={`flex flex-col items-center gap-0.5 py-2 px-1 border-r shrink-0 overflow-y-auto w-11 ${uiSurface}`}
        >
          {TOOL_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const prevGroup = idx > 0 ? TOOL_ITEMS[idx - 1].group : item.group;
            const active = activeTool === item.id;
            return (
              <React.Fragment key={item.id}>
                {prevGroup !== item.group && (
                  <div className="w-6 h-px bg-white/10 my-1 shrink-0" />
                )}
                <button
                  type="button"
                  onClick={() => switchTool(item.id)}
                  title={`${item.label} (${item.shortcut})`}
                  className={`flex h-8 w-8 items-center justify-center rounded cursor-pointer transition-colors shrink-0 ${
                    active
                      ? 'bg-sky-600 text-white shadow-sm'
                      : isLightCanvas
                        ? 'text-slate-600 hover:bg-slate-200'
                        : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Center Canvas Viewport */}
        <div
          ref={canvasWrapRef}
          className="relative flex-1 min-w-0 min-h-0 overflow-hidden"
          onClick={() => {
            setShowExportMenu(false);
            setShowSamplesMenu(false);
          }}
        >
          <canvas
            ref={canvasRef}
            onMouseMove={handleMouseMove}
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onDoubleClick={() => {
              if (activeTool === 'polyline' && draftPoints.length >= 2) {
                finishPolyline(false);
              }
            }}
            onContextMenu={(e) => e.preventDefault()}
            onWheel={handleWheel}
            className={`block h-full w-full ${
              activeTool === 'pan' || spaceHeldRef.current
                ? 'cursor-grab active:cursor-grabbing'
                : activeTool === 'select'
                  ? 'cursor-default'
                  : 'cursor-crosshair'
            }`}
          />

          {/* Compact active-tool prompt overlay */}
          <div
            className={`pointer-events-none absolute top-2.5 left-2.5 px-2.5 py-1 rounded border text-[10.5px] font-mono backdrop-blur-sm ${
              isLightCanvas
                ? 'bg-white/85 border-slate-300 text-slate-700'
                : 'bg-[#0c1017]/80 border-white/10 text-slate-300'
            }`}
          >
            {statusMessage ?? COMMAND_PROMPTS[activeTool]}
            {activeTool === 'polyline' && draftPoints.length >= 2 && (
              <span className="ml-2 text-sky-400">[Enter: finalizar · C: fechar]</span>
            )}
          </div>

          {/* Drag-and-drop overlay */}
          {isDraggingFile && (
            <div className="pointer-events-none absolute inset-3 rounded border-2 border-dashed border-sky-400 bg-sky-500/10 flex flex-col items-center justify-center gap-2 backdrop-blur-[2px]">
              <Upload className="w-8 h-8 text-sky-400" />
              <div className="text-sm font-semibold text-sky-200">
                Solte o arquivo .DWG, .DXF ou .JSON para abrir
              </div>
            </div>
          )}

          {/* WASM Parsing Indicator */}
          {isLoadingFile && (
            <div className="absolute inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center z-30">
              <div className={`px-5 py-3.5 rounded border shadow-xl font-mono text-xs ${uiPanel}`}>
                Decodificando desenho via LibreDWG WASM...
              </div>
            </div>
          )}

          {/* Floating Text Creation Modal */}
          {textModal && (
            <div className="absolute inset-0 bg-black/45 flex items-center justify-center z-30 p-4">
              <form
                className={`w-full max-w-sm rounded border p-4 shadow-2xl space-y-3 ${uiPanel}`}
                onSubmit={(e) => {
                  e.preventDefault();
                  const txt = textModal.value.trim();
                  if (txt) {
                    commitEntities((prev) => [
                      ...prev,
                      {
                        id: makeCadId('ent'),
                        type: 'TEXT',
                        layer: activeLayer,
                        position: textModal.pos,
                        text: txt,
                        height: Math.max(0.05, textModal.height),
                        rotation: 0,
                        align: 'left',
                      },
                    ]);
                    logCmd(`Texto inserido: "${txt}"`);
                  }
                  setTextModal(null);
                }}
              >
                <div className="text-xs font-semibold">Inserir Texto Técnico</div>
                <input
                  type="text"
                  autoFocus
                  value={textModal.value}
                  onChange={(e) => setTextModal({ ...textModal, value: e.target.value })}
                  placeholder="Ex.: SALA TÉCNICA 18,5 m²"
                  className={`w-full px-2.5 py-1.5 rounded border text-xs font-mono outline-none ${
                    isLightCanvas
                      ? 'bg-slate-50 border-slate-300'
                      : 'bg-[#0c1017] border-white/15'
                  }`}
                />
                <label className="flex items-center justify-between gap-2 text-[11px]">
                  <span className={uiMuted}>Altura ({doc.units}):</span>
                  <input
                    type="number"
                    step="any"
                    min="0.05"
                    value={textModal.height}
                    onChange={(e) =>
                      setTextModal({ ...textModal, height: Number(e.target.value) || 0.25 })
                    }
                    className={`w-28 px-2 py-1 rounded border text-xs font-mono outline-none ${
                      isLightCanvas
                        ? 'bg-slate-50 border-slate-300'
                        : 'bg-[#0c1017] border-white/15'
                    }`}
                  />
                </label>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setTextModal(null)}
                    className="px-3 py-1 rounded border border-white/15 hover:bg-white/10 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium cursor-pointer"
                  >
                    Inserir
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Snap indicator chip */}
          {snapCandidate && (
            <div className="pointer-events-none absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 font-mono text-[10px]">
              {SNAP_LABELS[snapCandidate.kind]}
            </div>
          )}
        </div>

        {/* Right Inspector Sidebar */}
        <div className={`w-72 border-l flex flex-col shrink-0 min-h-0 ${uiPanel}`}>
          {/* Inspector Tabs */}
          <div className="grid grid-cols-3 border-b border-white/10 shrink-0">
            {[
              { id: 'layers' as const, label: 'Camadas', icon: Layers },
              { id: 'props' as const, label: 'Propried.', icon: SlidersHorizontal },
              { id: 'info' as const, label: 'Projeto', icon: Info },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = inspectorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInspectorTab(tab.id)}
                  className={`flex items-center justify-center gap-1 py-2 text-[10.5px] font-medium border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-500 text-sky-400 bg-sky-500/5'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 min-h-0">
            {/* LAYERS TAB */}
            {inspectorTab === 'layers' && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addLayer();
                  }}
                  className="flex gap-1"
                >
                  <input
                    type="text"
                    value={newLayerName}
                    onChange={(e) => setNewLayerName(e.target.value)}
                    placeholder="Nova camada..."
                    className={`flex-1 min-w-0 px-2 py-1 rounded border text-[11px] font-mono outline-none ${
                      isLightCanvas
                        ? 'bg-slate-50 border-slate-300'
                        : 'bg-[#0c1017] border-white/15'
                    }`}
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
                    title="Criar camada"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </form>

                <div className="flex items-center justify-between text-[10px]">
                  <span className={uiMuted}>{doc.layers.length} camadas</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDoc((prev) => ({
                        ...prev,
                        layers: prev.layers.map((l) => ({ ...l, visible: true, frozen: false })),
                      }))
                    }
                    className="text-sky-400 hover:underline cursor-pointer"
                  >
                    Mostrar todas
                  </button>
                </div>

                <div className="space-y-1">
                  {doc.layers.map((layer) => {
                    const isActive = layer.name === activeLayer;
                    const count = layerEntityCounts.get(layer.name) ?? 0;
                    return (
                      <div
                        key={layer.id}
                        className={`rounded border p-1.5 transition-colors ${
                          isActive
                            ? 'border-sky-500/60 bg-sky-500/10'
                            : isLightCanvas
                              ? 'border-slate-200 hover:bg-slate-50'
                              : 'border-white/10 hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={layer.color.startsWith('#') ? layer.color : '#e2e8f0'}
                            onChange={(e) =>
                              updateLayer(layer.id, {
                                color: e.target.value,
                                aci: hexToAci(e.target.value),
                              })
                            }
                            className="h-4 w-4 rounded border-0 bg-transparent cursor-pointer shrink-0"
                            title="Cor da camada (ACI)"
                          />
                          {editingLayerId === layer.id ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingLayerValue}
                              onChange={(e) => setEditingLayerValue(e.target.value)}
                              onBlur={() => commitRenameLayer(layer)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRenameLayer(layer);
                                if (e.key === 'Escape') setEditingLayerId(null);
                              }}
                              className="flex-1 min-w-0 px-1 py-0.5 rounded border border-sky-500 bg-[#0c1017] text-[10.5px] font-mono outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveLayer(layer.name)}
                              onDoubleClick={() => {
                                if (layer.name !== '0') {
                                  setEditingLayerId(layer.id);
                                  setEditingLayerValue(layer.name);
                                }
                              }}
                              className="flex-1 min-w-0 text-left truncate font-mono text-[10.5px] font-medium cursor-pointer"
                              title="Clique para ativar · Duplo clique para renomear"
                            >
                              {layer.name}
                            </button>
                          )}
                          <span className={`font-mono text-[9.5px] tabular-nums ${uiMuted}`}>
                            {count}
                          </span>
                        </div>

                        <div className="flex items-center justify-between mt-1 pt-1 border-t border-white/5 gap-1">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => updateLayer(layer.id, { visible: !layer.visible })}
                              className={`p-1 rounded hover:bg-white/10 cursor-pointer ${
                                layer.visible ? 'text-sky-400' : 'text-slate-500'
                              }`}
                              title={layer.visible ? 'Ocultar camada' : 'Exibir camada'}
                            >
                              {layer.visible ? (
                                <Eye className="w-3 h-3" />
                              ) : (
                                <EyeOff className="w-3 h-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => updateLayer(layer.id, { frozen: !layer.frozen })}
                              className={`p-1 rounded hover:bg-white/10 cursor-pointer ${
                                layer.frozen ? 'text-cyan-300' : 'text-slate-500'
                              }`}
                              title={layer.frozen ? 'Descongelar' : 'Congelar camada'}
                            >
                              <Snowflake className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateLayer(layer.id, { locked: !layer.locked })}
                              className={`p-1 rounded hover:bg-white/10 cursor-pointer ${
                                layer.locked ? 'text-amber-400' : 'text-slate-500'
                              }`}
                              title={layer.locked ? 'Desbloquear' : 'Bloquear camada'}
                            >
                              {layer.locked ? (
                                <Lock className="w-3 h-3" />
                              ) : (
                                <Unlock className="w-3 h-3" />
                              )}
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <select
                              value={layer.lineType}
                              onChange={(e) =>
                                updateLayer(layer.id, { lineType: e.target.value as CadLineType })
                              }
                              className={`text-[9.5px] font-mono rounded border px-1 py-0.5 outline-none ${
                                isLightCanvas
                                  ? 'bg-slate-50 border-slate-300'
                                  : 'bg-[#0c1017] border-white/10'
                              }`}
                              title="Tipo de linha"
                            >
                              <option value="CONTINUOUS">CONT</option>
                              <option value="DASHED">TRACEJ</option>
                              <option value="CENTER">EIXO</option>
                              <option value="DOT">PONT</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => isolateLayer(layer.name)}
                              className="text-[9.5px] px-1 py-0.5 rounded hover:bg-white/10 text-slate-400 cursor-pointer"
                              title="Isolar esta camada"
                            >
                              ISO
                            </button>
                            {layer.name !== '0' && (
                              <button
                                type="button"
                                onClick={() => deleteLayer(layer)}
                                className="p-0.5 rounded hover:bg-red-500/20 text-slate-400 hover:text-red-400 cursor-pointer"
                                title="Excluir camada"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* PROPERTIES TAB */}
            {inspectorTab === 'props' && (
              <div className="space-y-3">
                {selectedIds.size === 0 ? (
                  <div className={`text-[11px] py-8 text-center ${uiMuted}`}>
                    Selecione uma ou mais entidades na prancheta para inspecionar e editar suas
                    propriedades geométricas.
                  </div>
                ) : selectedIds.size > 1 ? (
                  <div className="space-y-2.5">
                    <div className="font-semibold text-[11px]">
                      {selectedIds.size} entidades selecionadas
                    </div>
                    <label className="block space-y-1">
                      <span className={`text-[10px] ${uiMuted}`}>Mover todas para a camada:</span>
                      <select
                        onChange={(e) => {
                          const targetLayer = e.target.value;
                          if (!targetLayer) return;
                          commitEntities((prev) =>
                            prev.map((ent) =>
                              selectedIds.has(ent.id) ? { ...ent, layer: targetLayer } : ent
                            )
                          );
                        }}
                        defaultValue=""
                        className={`w-full px-2 py-1 rounded border text-[11px] font-mono outline-none ${
                          isLightCanvas
                            ? 'bg-slate-50 border-slate-300'
                            : 'bg-[#0c1017] border-white/15'
                        }`}
                      >
                        <option value="">Escolher camada...</option>
                        {doc.layers.map((l) => (
                          <option key={l.id} value={l.name}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const step = doc.units === 'm' ? 0.5 : 10;
                          const clones = doc.entities
                            .filter((e) => selectedIds.has(e.id))
                            .map((e) => duplicateEntity(e, step));
                          commitEntities((prev) => [...prev, ...clones]);
                          setSelectedIds(new Set(clones.map((c) => c.id)));
                        }}
                        className="flex-1 py-1.5 rounded border border-white/15 hover:bg-white/10 text-[11px] cursor-pointer"
                      >
                        Duplicar
                      </button>
                      <button
                        type="button"
                        onClick={deleteSelected}
                        className="flex-1 py-1.5 rounded bg-red-600/80 hover:bg-red-600 text-white text-[11px] cursor-pointer"
                      >
                        Apagar
                      </button>
                    </div>
                  </div>
                ) : (
                  selectedEntity && (
                    <div className="space-y-2.5 text-[11px]">
                      <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
                        <span className="font-semibold text-sky-400">
                          {entityTypeLabelPt(selectedEntity.type)}
                        </span>
                        <span className={`font-mono text-[9.5px] ${uiMuted}`}>
                          {selectedEntity.handle || selectedEntity.id.slice(-6)}
                        </span>
                      </div>

                      {/* Common Layer / Style */}
                      <label className="block space-y-0.5">
                        <span className={`text-[10px] ${uiMuted}`}>Camada</span>
                        <select
                          value={selectedEntity.layer}
                          onChange={(e) => updateSelectedEntity({ layer: e.target.value })}
                          className={`w-full px-2 py-1 rounded border text-[11px] font-mono outline-none ${
                            isLightCanvas
                              ? 'bg-slate-50 border-slate-300'
                              : 'bg-[#0c1017] border-white/15'
                          }`}
                        >
                          {doc.layers.map((l) => (
                            <option key={l.id} value={l.name}>
                              {l.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-0.5">
                          <span className={`text-[10px] ${uiMuted}`}>Cor</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={
                                selectedEntity.color ??
                                doc.layers.find((l) => l.name === selectedEntity.layer)?.color ??
                                '#e2e8f0'
                              }
                              onChange={(e) =>
                                updateSelectedEntity({
                                  color: e.target.value,
                                  aci: hexToAci(e.target.value),
                                })
                              }
                              className="h-6 w-8 rounded border-0 bg-transparent cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedEntity({ color: undefined, aci: undefined })
                              }
                              className="text-[9.5px] px-1.5 py-0.5 rounded border border-white/10 hover:bg-white/10 cursor-pointer"
                            >
                              PorCamada
                            </button>
                          </div>
                        </label>
                        <label className="block space-y-0.5">
                          <span className={`text-[10px] ${uiMuted}`}>Espessura (mm)</span>
                          <input
                            type="number"
                            step="0.05"
                            min="0.05"
                            max="3"
                            value={
                              selectedEntity.lineWeight ??
                              doc.layers.find((l) => l.name === selectedEntity.layer)?.lineWeight ??
                              0.25
                            }
                            onChange={(e) =>
                              updateSelectedEntity({ lineWeight: Number(e.target.value) || 0.25 })
                            }
                            className={`w-full px-2 py-1 rounded border text-[11px] font-mono outline-none ${
                              isLightCanvas
                                ? 'bg-slate-50 border-slate-300'
                                : 'bg-[#0c1017] border-white/15'
                            }`}
                          />
                        </label>
                      </div>

                      <label className="block space-y-0.5">
                        <span className={`text-[10px] ${uiMuted}`}>Tipo de linha</span>
                        <select
                          value={selectedEntity.lineType ?? ''}
                          onChange={(e) =>
                            updateSelectedEntity({
                              lineType: e.target.value
                                ? (e.target.value as CadLineType)
                                : undefined,
                            })
                          }
                          className={`w-full px-2 py-1 rounded border text-[11px] font-mono outline-none ${
                            isLightCanvas
                              ? 'bg-slate-50 border-slate-300'
                              : 'bg-[#0c1017] border-white/15'
                          }`}
                        >
                          <option value="">Por Camada (ByLayer)</option>
                          <option value="CONTINUOUS">Contínua</option>
                          <option value="DASHED">Tracejada</option>
                          <option value="CENTER">Linha de Centro / Eixo</option>
                          <option value="DOT">Pontilhada</option>
                        </select>
                      </label>

                      {/* Type-specific numeric fields */}
                      {selectedEntity.type === 'LINE' && (
                        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10 font-mono">
                          <label className="space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>X1</span>
                            <input
                              type="number"
                              step="any"
                              value={roundNice(selectedEntity.start.x, doc.units)}
                              onChange={(e) =>
                                updateSelectedEntity({
                                  start: { ...selectedEntity.start, x: Number(e.target.value) || 0 },
                                })
                              }
                              className="w-full px-1.5 py-0.5 rounded border border-white/15 bg-black/20"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>Y1</span>
                            <input
                              type="number"
                              step="any"
                              value={roundNice(selectedEntity.start.y, doc.units)}
                              onChange={(e) =>
                                updateSelectedEntity({
                                  start: { ...selectedEntity.start, y: Number(e.target.value) || 0 },
                                })
                              }
                              className="w-full px-1.5 py-0.5 rounded border border-white/15 bg-black/20"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>X2</span>
                            <input
                              type="number"
                              step="any"
                              value={roundNice(selectedEntity.end.x, doc.units)}
                              onChange={(e) =>
                                updateSelectedEntity({
                                  end: { ...selectedEntity.end, x: Number(e.target.value) || 0 },
                                })
                              }
                              className="w-full px-1.5 py-0.5 rounded border border-white/15 bg-black/20"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>Y2</span>
                            <input
                              type="number"
                              step="any"
                              value={roundNice(selectedEntity.end.y, doc.units)}
                              onChange={(e) =>
                                updateSelectedEntity({
                                  end: { ...selectedEntity.end, y: Number(e.target.value) || 0 },
                                })
                              }
                              className="w-full px-1.5 py-0.5 rounded border border-white/15 bg-black/20"
                            />
                          </label>
                        </div>
                      )}

                      {selectedEntity.type === 'RECT' && (
                        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10 font-mono">
                          <label className="space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>Largura</span>
                            <input
                              type="number"
                              step="any"
                              value={roundNice(selectedEntity.width, doc.units)}
                              onChange={(e) =>
                                updateSelectedEntity({ width: Number(e.target.value) || 0.1 })
                              }
                              className="w-full px-1.5 py-0.5 rounded border border-white/15 bg-black/20"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>Altura</span>
                            <input
                              type="number"
                              step="any"
                              value={roundNice(selectedEntity.height, doc.units)}
                              onChange={(e) =>
                                updateSelectedEntity({ height: Number(e.target.value) || 0.1 })
                              }
                              className="w-full px-1.5 py-0.5 rounded border border-white/15 bg-black/20"
                            />
                          </label>
                        </div>
                      )}

                      {(selectedEntity.type === 'CIRCLE' || selectedEntity.type === 'ARC') && (
                        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-white/10 font-mono">
                          <label className="space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>Centro X</span>
                            <input
                              type="number"
                              step="any"
                              value={roundNice(selectedEntity.center.x, doc.units)}
                              onChange={(e) =>
                                updateSelectedEntity({
                                  center: {
                                    ...selectedEntity.center,
                                    x: Number(e.target.value) || 0,
                                  },
                                })
                              }
                              className="w-full px-1.5 py-0.5 rounded border border-white/15 bg-black/20"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>Centro Y</span>
                            <input
                              type="number"
                              step="any"
                              value={roundNice(selectedEntity.center.y, doc.units)}
                              onChange={(e) =>
                                updateSelectedEntity({
                                  center: {
                                    ...selectedEntity.center,
                                    y: Number(e.target.value) || 0,
                                  },
                                })
                              }
                              className="w-full px-1.5 py-0.5 rounded border border-white/15 bg-black/20"
                            />
                          </label>
                          <label className="col-span-2 space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>Raio ({doc.units})</span>
                            <input
                              type="number"
                              step="any"
                              min="0.01"
                              value={roundNice(selectedEntity.radius, doc.units)}
                              onChange={(e) =>
                                updateSelectedEntity({
                                  radius: Math.max(0.01, Number(e.target.value) || 1),
                                })
                              }
                              className="w-full px-1.5 py-0.5 rounded border border-white/15 bg-black/20"
                            />
                          </label>
                        </div>
                      )}

                      {selectedEntity.type === 'TEXT' && (
                        <div className="space-y-1.5 pt-1 border-t border-white/10">
                          <label className="block space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>Conteúdo</span>
                            <input
                              type="text"
                              value={selectedEntity.text}
                              onChange={(e) => updateSelectedEntity({ text: e.target.value })}
                              className="w-full px-2 py-1 rounded border border-white/15 bg-black/20 font-mono"
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <span className={`text-[9.5px] ${uiMuted}`}>Altura</span>
                            <input
                              type="number"
                              step="any"
                              min="0.05"
                              value={roundNice(selectedEntity.height, doc.units)}
                              onChange={(e) =>
                                updateSelectedEntity({
                                  height: Math.max(0.05, Number(e.target.value) || 0.25),
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-white/15 bg-black/20 font-mono"
                            />
                          </label>
                        </div>
                      )}

                      {selectedEntity.type === 'DIMENSION' && (
                        <label className="block space-y-0.5 pt-1 border-t border-white/10">
                          <span className={`text-[9.5px] ${uiMuted}`}>Texto personalizado (opcional)</span>
                          <input
                            type="text"
                            value={selectedEntity.overrideText ?? ''}
                            placeholder="Automático"
                            onChange={(e) =>
                              updateSelectedEntity({
                                overrideText: e.target.value || undefined,
                              })
                            }
                            className="w-full px-2 py-1 rounded border border-white/15 bg-black/20 font-mono"
                          />
                        </label>
                      )}

                      {/* Geometry metrics */}
                      {(getEntityLength(selectedEntity) > 0 || getEntityArea(selectedEntity) > 0) && (
                        <div className="pt-2 border-t border-white/10 space-y-1 font-mono text-[10.5px] tabular-nums">
                          {getEntityLength(selectedEntity) > 0 && (
                            <div className="flex justify-between">
                              <span className={uiMuted}>Comprimento</span>
                              <span>{formatMeasure(getEntityLength(selectedEntity), doc.units)}</span>
                            </div>
                          )}
                          {getEntityArea(selectedEntity) > 0 && (
                            <div className="flex justify-between">
                              <span className={uiMuted}>Área</span>
                              <span>{formatArea(getEntityArea(selectedEntity), doc.units)}</span>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex gap-1.5 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            const step = doc.units === 'm' ? 0.5 : 10;
                            const clone = duplicateEntity(selectedEntity, step);
                            commitEntities((prev) => [...prev, clone]);
                            setSelectedIds(new Set([clone.id]));
                          }}
                          className="flex-1 py-1.5 rounded border border-white/15 hover:bg-white/10 cursor-pointer"
                        >
                          Duplicar
                        </button>
                        <button
                          type="button"
                          onClick={deleteSelected}
                          className="flex-1 py-1.5 rounded bg-red-600/80 hover:bg-red-600 text-white cursor-pointer"
                        >
                          Apagar
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}

            {/* PROJECT INFO & BLOCKS TAB */}
            {inspectorTab === 'info' && (
              <div className="space-y-3 text-[11px]">
                <div className="space-y-1.5">
                  <div className="font-semibold text-[10.5px] uppercase tracking-wider text-slate-400">
                    Documento
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[10.5px] font-mono">
                    <span className={uiMuted}>Formato</span>
                    <span className="text-right">{doc.format}</span>
                    <span className={uiMuted}>Versão</span>
                    <span className="text-right truncate">{doc.version}</span>
                    <span className={uiMuted}>Motor</span>
                    <span className="text-right">
                      {doc.sourceEngine === 'libredwg'
                        ? 'LibreDWG WASM'
                        : doc.sourceEngine === 'dxf-js'
                          ? 'DXF Parser'
                          : 'Nativo'}
                    </span>
                    <span className={uiMuted}>Entidades</span>
                    <span className="text-right tabular-nums">{doc.entities.length}</span>
                    <span className={uiMuted}>Camadas</span>
                    <span className="text-right tabular-nums">{doc.layers.length}</span>
                  </div>
                </div>

                <label className="block space-y-1 pt-2 border-t border-white/10">
                  <span className={`text-[10px] ${uiMuted}`}>Unidade de Desenho</span>
                  <select
                    value={doc.units}
                    onChange={(e) =>
                      setDoc((prev) => ({ ...prev, units: e.target.value as CadUnits }))
                    }
                    className={`w-full px-2 py-1 rounded border text-[11px] font-mono outline-none ${
                      isLightCanvas
                        ? 'bg-slate-50 border-slate-300'
                        : 'bg-[#0c1017] border-white/15'
                    }`}
                  >
                    {(Object.keys(CAD_UNIT_LABELS) as CadUnits[]).map((u) => (
                      <option key={u} value={u}>
                        {CAD_UNIT_LABELS[u]}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1 pt-2 border-t border-white/10">
                  <div className="font-semibold text-[10.5px] uppercase tracking-wider text-slate-400">
                    Entidades por Tipo
                  </div>
                  {entityTypeCounts.length === 0 ? (
                    <div className={`text-[10.5px] ${uiMuted}`}>Desenho vazio.</div>
                  ) : (
                    <div className="space-y-0.5 font-mono text-[10.5px] tabular-nums">
                      {entityTypeCounts.map(([type, count]) => (
                        <div key={type} className="flex justify-between">
                          <span className={uiMuted}>
                            {entityTypeLabelPt(type as CadEntity['type'])}
                          </span>
                          <span>{count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1 pt-2 border-t border-white/10">
                  <div className="font-semibold text-[10.5px] uppercase tracking-wider text-slate-400">
                    Blocos ({doc.blocks.length})
                  </div>
                  {doc.blocks.length === 0 ? (
                    <div className={`text-[10.5px] ${uiMuted}`}>Nenhum bloco definido.</div>
                  ) : (
                    <div className="space-y-1">
                      {doc.blocks.map((b) => (
                        <div
                          key={b.name}
                          className="rounded border border-white/10 p-1.5 font-mono text-[10px]"
                        >
                          <div className="flex justify-between font-medium">
                            <span className="truncate">{b.name}</span>
                            <span className={uiMuted}>{b.entityCount} ent.</span>
                          </div>
                          {b.description && (
                            <div className={`truncate mt-0.5 ${uiMuted}`}>{b.description}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {doc.warnings.length > 0 && (
                  <div className="space-y-1 pt-2 border-t border-white/10">
                    <div className="font-semibold text-[10.5px] uppercase tracking-wider text-amber-400">
                      Avisos de Importação
                    </div>
                    {doc.warnings.map((w, i) => (
                      <div key={i} className="text-[10.5px] text-amber-300/90 leading-snug">
                        {w}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom AutoCAD Command Line */}
      <div className={`border-t shrink-0 ${uiSurface}`}>
        {cmdHistory.length > 0 && (
          <div className="px-2.5 py-0.5 border-b border-white/5 font-mono text-[10px] text-slate-400 truncate">
            {cmdHistory[cmdHistory.length - 1]}
          </div>
        )}
        <form onSubmit={handleCommandSubmit} className="flex items-center gap-2 px-2.5 py-1">
          <Terminal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="font-mono text-[10.5px] text-sky-400 shrink-0">Comando:</span>
          <input
            ref={cmdInputRef}
            type="text"
            value={cmdInput}
            onChange={(e) => setCmdInput(e.target.value)}
            placeholder="L, PL, REC, C, A, T, DIM, M, MV, CO, Z, x,y, @dx,dy ou HELP..."
            className={`flex-1 min-w-0 bg-transparent font-mono text-[11px] outline-none ${
              isLightCanvas ? 'text-slate-900 placeholder:text-slate-400' : 'text-slate-100 placeholder:text-slate-500'
            }`}
          />
        </form>
      </div>

      {/* Status Bar */}
      <div
        className={`flex items-center justify-between gap-3 px-2.5 py-1 border-t text-[10px] font-mono tabular-nums shrink-0 ${
          isLightCanvas
            ? 'bg-slate-200 border-slate-300 text-slate-700'
            : 'bg-[#0b0f15] border-white/10 text-slate-400'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className={isLightCanvas ? 'text-slate-900' : 'text-slate-200'}>
            X: {formatCoord(effectiveCursor.x, doc.units)} &nbsp; Y:{' '}
            {formatCoord(effectiveCursor.y, doc.units)}
          </span>
          <span className="hidden sm:inline">Unid: {doc.units}</span>
          <span className="hidden md:inline">Zoom: {viewport.zoom.toFixed(1)} px/{doc.units}</span>
          <span className="hidden lg:inline">{doc.entities.length} entidades</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setGridSnap((v) => !v)}
            className={`px-1.5 rounded cursor-pointer ${
              gridSnap ? 'bg-sky-500/20 text-sky-400' : 'hover:text-slate-200'
            }`}
            title="Snap na grade (F9)"
          >
            SNAP
          </button>
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`px-1.5 rounded cursor-pointer ${
              showGrid ? 'bg-sky-500/20 text-sky-400' : 'hover:text-slate-200'
            }`}
          >
            GRID
          </button>
          <button
            type="button"
            onClick={() => setOrtho((v) => !v)}
            className={`px-1.5 rounded cursor-pointer ${
              ortho ? 'bg-emerald-500/20 text-emerald-400' : 'hover:text-slate-200'
            }`}
          >
            ORTHO
          </button>
          <button
            type="button"
            onClick={() => setOsnap((v) => !v)}
            className={`px-1.5 rounded cursor-pointer ${
              osnap ? 'bg-amber-500/20 text-amber-400' : 'hover:text-slate-200'
            }`}
          >
            OSNAP
          </button>
          <span className="pl-2 border-l border-white/10 text-slate-500">
            LibreDWG Web
          </span>
        </div>
      </div>
    </div>
  );
}
