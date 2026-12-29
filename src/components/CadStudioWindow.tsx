import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Blocks,
  Bookmark,
  Box,
  BoxSelect,
  ChevronDown,
  ChevronUp,
  Circle,
  Cloud,
  Compass,
  Copy,
  Crosshair,
  Divide,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus2,
  Filter,
  FlipHorizontal2,
  FolderOpen,
  Grid2X2,
  Grid3X3,
  Hand,
  Hexagon,
  Info,
  Layers,
  Lock,
  Magnet,
  Map as MapIcon,
  Maximize2,
  Merge,
  Minus,
  MousePointer2,
  Move,
  PaintBucket,
  PenTool,
  Pipette,
  Plus,
  Printer,
  Redo2,
  RotateCw,
  Ruler,
  Scissors,
  ScissorsLineDashed,
  Search,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Spline,
  Square,
  SunMoon,
  Table2,
  Target,
  Terminal,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Unlock,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  applyPolarTracking,
  buildPolarArray,
  buildRectArray,
  buildRegularPolygonPoints,
  chamferTwoLines,
  explodeEntity,
  extendLineAtPoint,
  filletTwoLines,
  findNearbyIntersection,
  joinLinesToPolyline,
  offsetEntity,
  trimEntityAtPoint,
} from '../lib/cad/advancedOps';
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
  getPolygonArea,
  hitTestEntity,
  mirrorEntity,
  moveEntityGrip,
  pickGridStep,
  rotateEntity,
  scaleEntity,
  translateEntity,
} from '../lib/cad/geometry';
import { convertDwgBufferToDxf, parseCadFile } from '../lib/cad/libredwgLoader';
import {
  MINIMAP_RECT,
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
  type CadHatchPattern,
  type CadLayer,
  type CadLineEntity,
  type CadLineType,
  type CadPoint2D,
  type CadTool,
  type CadUnits,
  type CadViewport,
  type SnapCandidate,
  hexToAci,
  makeCadId,
} from '../lib/cad/types';
import {
  type ArrayModalParams,
  CadArrayModal,
  CadPlotModal,
  CadTextModal,
} from './CadModals';
import {
  CadBlockLibraryModal,
  CadFindReplaceModal,
  CadQuickSelectModal,
  CadStairModal,
  CadStructuralGridModal,
  CadTableModal,
  CadTakeoffModal,
} from './CadPowerModals';
import { CadMultiViewModal } from './CadMultiViewModal';
import {
  type CadLibraryBlock,
  createCustomBlockFromEntities,
  instantiateBlock,
  loadCustomBlocks,
  saveCustomBlocks,
} from '../lib/cad/blockLibrary';
import {
  type BoundsAlignMode,
  type StairOptions,
  type TableOptions,
  alignEntitiesBounds,
  alignEntity,
  breakEntityAtPoint,
  buildAngularDimensionEntities,
  buildAutoDimensionsForEntities,
  buildCenterMarksForEntities,
  buildLeaderEntities,
  buildMlineWallEntities,
  buildRadiusDimensionEntities,
  buildRevcloudEntity,
  buildStairEntities,
  buildStructuralGridEntities,
  buildTableEntities,
  buildXLineEntity,
  divideEntity,
  purgeAndAuditDocument,
  reorderEntities,
} from '../lib/cad/powerTools';

interface CadStudioWindowProps {
  onClose?: () => void;
}

interface CadSavedView {
  id: string;
  name: string;
  viewport: CadViewport;
}

interface CadTabState {
  id: string;
  doc: CadDocument;
  rawDwgBuffer: ArrayBuffer | null;
  undoStack: CadEntity[][];
  redoStack: CadEntity[][];
  viewport: CadViewport;
  activeLayer: string;
  selectedIds: string[];
  savedViews?: CadSavedView[];
  layerVisibilitySnapshot?: Record<string, boolean> | null;
}

const MAX_UNDO = 60;
const AUTOSAVE_KEY = 'wazzima-cad-autosave-v1';

const TOOL_ITEMS: ReadonlyArray<{
  id: CadTool;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'nav' | 'draw' | 'measure' | 'mod';
}> = [
  { id: 'select', label: 'Selecionar', shortcut: 'Esc', icon: MousePointer2, group: 'nav' },
  { id: 'pan', label: 'Mover vista (Pan)', shortcut: 'H / Espaço', icon: Hand, group: 'nav' },
  { id: 'line', label: 'Linha', shortcut: 'L', icon: Minus, group: 'draw' },
  { id: 'polyline', label: 'Polilinha', shortcut: 'PL', icon: PenTool, group: 'draw' },
  { id: 'rect', label: 'Retângulo', shortcut: 'REC', icon: Square, group: 'draw' },
  { id: 'polygon', label: 'Polígono regular', shortcut: 'POL', icon: Hexagon, group: 'draw' },
  { id: 'circle', label: 'Círculo', shortcut: 'C', icon: Circle, group: 'draw' },
  { id: 'arc', label: 'Arco', shortcut: 'A', icon: RotateCw, group: 'draw' },
  { id: 'ellipse', label: 'Elipse', shortcut: 'EL', icon: Circle, group: 'draw' },
  { id: 'spline', label: 'Spline', shortcut: 'SPL', icon: Spline, group: 'draw' },
  { id: 'hatch', label: 'Hachura', shortcut: 'H', icon: PaintBucket, group: 'draw' },
  { id: 'revcloud', label: 'Nuvem de revisão', shortcut: 'REV', icon: Cloud, group: 'draw' },
  { id: 'leader', label: 'Chamada / Seta (Leader)', shortcut: 'LE', icon: ArrowUpRight, group: 'draw' },
  { id: 'xline', label: 'Linha auxiliar (XLine)', shortcut: 'XL', icon: Compass, group: 'draw' },
  { id: 'table', label: 'Tabela técnica', shortcut: 'TB', icon: Table2, group: 'draw' },
  { id: 'stair', label: 'Escada paramétrica', shortcut: 'ST', icon: Table2, group: 'draw' },
  { id: 'mline', label: 'Parede dupla (MLine)', shortcut: 'ML', icon: Square, group: 'draw' },
  { id: 'text', label: 'Texto', shortcut: 'T', icon: Type, group: 'draw' },
  { id: 'dimension', label: 'Cota Linear', shortcut: 'DIM', icon: Ruler, group: 'draw' },
  { id: 'radius_dim', label: 'Cota de Raio / Diâmetro', shortcut: 'DRA', icon: Circle, group: 'draw' },
  { id: 'angle_dim', label: 'Cota Angular', shortcut: 'DAN', icon: Compass, group: 'draw' },
  { id: 'point', label: 'Ponto', shortcut: 'PT', icon: Crosshair, group: 'draw' },
  { id: 'block', label: 'Inserir Bloco', shortcut: 'I', icon: Blocks, group: 'draw' },
  { id: 'measure', label: 'Medir distância', shortcut: 'M', icon: Ruler, group: 'measure' },
  { id: 'area', label: 'Medir área/perímetro', shortcut: 'AREA', icon: BoxSelect, group: 'measure' },
  { id: 'move', label: 'Mover', shortcut: 'MV', icon: Move, group: 'mod' },
  { id: 'copy', label: 'Copiar', shortcut: 'CO', icon: Copy, group: 'mod' },
  { id: 'rotate', label: 'Rotacionar', shortcut: 'RO', icon: RotateCw, group: 'mod' },
  { id: 'scale', label: 'Escala', shortcut: 'SC', icon: Maximize2, group: 'mod' },
  { id: 'mirror', label: 'Espelhar', shortcut: 'MI', icon: FlipHorizontal2, group: 'mod' },
  { id: 'align', label: 'Alinhar (2 pontos)', shortcut: 'AL', icon: Compass, group: 'mod' },
  { id: 'offset', label: 'Offset (paralela)', shortcut: 'O', icon: Copy, group: 'mod' },
  { id: 'fillet', label: 'Concordância (Fillet)', shortcut: 'F', icon: RotateCw, group: 'mod' },
  { id: 'chamfer', label: 'Chanfro (Chamfer)', shortcut: 'CHA', icon: Scissors, group: 'mod' },
  { id: 'trim', label: 'Aparar (Trim)', shortcut: 'TR', icon: Scissors, group: 'mod' },
  { id: 'extend', label: 'Estender (Extend)', shortcut: 'EX', icon: Move, group: 'mod' },
  { id: 'break', label: 'Quebrar (Break)', shortcut: 'BR', icon: ScissorsLineDashed, group: 'mod' },
  { id: 'divide', label: 'Dividir (Divide)', shortcut: 'DIV', icon: Divide, group: 'mod' },
  { id: 'matchprop', label: 'Copiar propriedades', shortcut: 'MA', icon: Pipette, group: 'mod' },
  { id: 'array', label: 'Matriz (Array)', shortcut: 'AR', icon: Grid2X2, group: 'mod' },
  { id: 'erase', label: 'Apagar', shortcut: 'E / Del', icon: Eraser, group: 'mod' },
];

const COMMAND_PROMPTS: Record<CadTool, string> = {
  select: 'Clique em uma entidade, arraste para seleção em caixa ou mova os grips azuis.',
  pan: 'Arraste para deslocar o plano de desenho. Roda do mouse aplica zoom.',
  line: 'Especifique o ponto inicial (ou digite x,y, @dx,dy ou distância direta).',
  polyline: 'Clique os vértices da polilinha. Enter/Duplo clique finaliza, C fecha.',
  rect: 'Especifique o primeiro canto do retângulo.',
  polygon: 'Clique no centro e depois no raio do polígono regular.',
  circle: 'Especifique o centro do círculo.',
  arc: 'Especifique o centro, ponto inicial e ângulo final do arco.',
  ellipse: 'Clique no centro e depois no canto que define os raios X e Y.',
  spline: 'Clique os pontos de controle da curva. Enter/Duplo clique finaliza.',
  hatch: 'Clique os vértices do contorno fechado. Enter/Duplo clique aplica a hachura.',
  revcloud: 'Arraste os dois cantos opostos para criar a nuvem de revisão.',
  leader: 'Clique na ponta da seta e depois no ponto do texto da chamada.',
  xline: 'Clique para posicionar a linha auxiliar de construção.',
  table: 'Clique no canto superior esquerdo para posicionar a tabela técnica.',
  stair: 'Clique no desenho para posicionar a escada paramétrica.',
  mline: 'Clique os pontos do eixo da parede dupla (Enter/Duplo clique finaliza).',
  text: 'Clique no ponto de inserção do texto.',
  dimension: 'Especifique 1º ponto, 2º ponto e a posição da linha de cota.',
  radius_dim: 'Clique em um círculo ou arco para cotar o raio ou diâmetro.',
  angle_dim: 'Clique no vértice, depois no 1º raio e no 2º raio do ângulo.',
  point: 'Clique para inserir um ponto de referência.',
  block: 'Clique no desenho para posicionar o bloco selecionado.',
  measure: 'Clique dois pontos para medir distância, ΔX, ΔY e ângulo.',
  area: 'Clique os vértices do polígono para medir área e perímetro (Enter encerra).',
  move: 'Selecione entidades e clique no ponto base e no destino.',
  copy: 'Selecione entidades e clique no ponto base e no destino da cópia.',
  rotate: 'Selecione entidades, clique no pivô e depois na direção angular.',
  scale: 'Selecione entidades e clique no ponto pivô para aplicar o fator de escala.',
  mirror: 'Selecione entidades e defina os 2 pontos do eixo de espelhamento.',
  align: 'Selecione entidades e clique: origem 1, origem 2, destino 1, destino 2.',
  offset: 'Clique na entidade desejada e depois no lado para gerar a paralela.',
  fillet: 'Clique na 1ª linha e depois na 2ª linha para concordância/canto.',
  chamfer: 'Clique na 1ª linha e depois na 2ª linha para aplicar o chanfro.',
  trim: 'Clique diretamente no trecho da linha ou círculo a aparar entre interseções.',
  extend: 'Clique próximo à extremidade da linha para estendê-la até o limite.',
  break: 'Clique no ponto exato da linha ou polilinha aberta para dividi-la em duas.',
  divide: 'Clique em uma linha, arco, círculo ou polilinha para marcar divisões iguais.',
  matchprop: 'Clique na entidade de origem (copiar estilo) e depois nas entidades de destino.',
  array: 'Selecione entidades e ajuste os parâmetros da matriz retangular ou polar.',
  erase: 'Clique em uma entidade para apagá-la (ou Del com seleção ativa).',
};

const SNAP_LABELS: Record<SnapCandidate['kind'], string> = {
  endpoint: 'EXTREMIDADE',
  midpoint: 'PONTO MÉDIO',
  center: 'CENTRO',
  quadrant: 'QUADRANTE',
  intersection: 'INTERSEÇÃO',
  grid: 'GRADE',
  nearest: 'PRÓXIMO',
};

const HATCH_OPTIONS: ReadonlyArray<{ value: CadHatchPattern; label: string }> = [
  { value: 'ANSI31', label: 'ANSI31 (Diagonal)' },
  { value: 'CROSS', label: 'Cruzado' },
  { value: 'GRID', label: 'Grade' },
  { value: 'DOTS', label: 'Pontos' },
  { value: 'SOLID', label: 'Sólido' },
];

function createTab(doc: CadDocument, rawDwgBuffer: ArrayBuffer | null = null): CadTabState {
  return {
    id: makeCadId('tab'),
    doc,
    rawDwgBuffer,
    undoStack: [],
    redoStack: [],
    viewport: { centerX: 6, centerY: 4.2, zoom: 55 },
    activeLayer: doc.layers[1]?.name ?? doc.layers[0]?.name ?? '0',
    selectedIds: [],
  };
}

function getDefaultParamForUnits(units: CadUnits, kind: 'offset' | 'fillet' | 'chamfer' | 'hatch'): number {
  if (units === 'm') {
    if (kind === 'offset') return 0.2;
    if (kind === 'fillet') return 0.4;
    if (kind === 'chamfer') return 0.3;
    return 1;
  }
  if (units === 'cm') {
    if (kind === 'offset') return 15;
    if (kind === 'fillet') return 25;
    if (kind === 'chamfer') return 20;
    return 1.2;
  }
  if (kind === 'offset') return 5;
  if (kind === 'fillet') return 10;
  if (kind === 'chamfer') return 8;
  return 1;
}

export default function CadStudioWindow(_props: CadStudioWindowProps) {
  const [tabs, setTabs] = useState<CadTabState[]>(() => [createTab(createFloorPlanSample())]);
  const [activeTabId, setActiveTabId] = useState<string>(() => '');
  const currentTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  // Ensure activeTabId matches first tab on initial render
  useEffect(() => {
    if (!tabs.some((t) => t.id === activeTabId) && tabs[0]) {
      setActiveTabId(tabs[0].id);
    }
  }, [tabs, activeTabId]);

  const doc = currentTab.doc;
  const rawDwgBuffer = currentTab.rawDwgBuffer;
  const undoStack = currentTab.undoStack;
  const redoStack = currentTab.redoStack;
  const viewport = currentTab.viewport;
  const activeLayer = currentTab.activeLayer;
  const selectedIds = useMemo(() => new Set(currentTab.selectedIds), [currentTab.selectedIds]);

  const [activeTool, setActiveTool] = useState<CadTool>('select');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Drafting toggles
  const [showGrid, setShowGrid] = useState(true);
  const [ortho, setOrtho] = useState(false);
  const [polarTracking, setPolarTracking] = useState(true);
  const [osnap, setOsnap] = useState(true);
  const [gridSnap, setGridSnap] = useState(false);
  const [showRulers, setShowRulers] = useState(true);
  const [showMinimap, setShowMinimap] = useState(true);
  const [dynMode, setDynMode] = useState(true);
  const [monochrome, setMonochrome] = useState(false);
  const [isLightCanvas, setIsLightCanvas] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'props' | 'layers' | 'info'>('layers');

  // Tool contextual parameters
  const [polygonSides, setPolygonSides] = useState(6);
  const [hatchPattern, setHatchPattern] = useState<CadHatchPattern>('ANSI31');
  const [hatchScale, setHatchScale] = useState(1);
  const [offsetDist, setOffsetDist] = useState(() => getDefaultParamForUnits('m', 'offset'));
  const [filletRadius, setFilletRadius] = useState(() => getDefaultParamForUnits('m', 'fillet'));
  const [chamferDist, setChamferDist] = useState(() => getDefaultParamForUnits('m', 'chamfer'));
  const [scaleFactor, setScaleFactor] = useState(1.5);

  // Multi-step interactive state
  const [cursorWorld, setCursorWorld] = useState<CadPoint2D>({ x: 0, y: 0 });
  const [snapCandidate, setSnapCandidate] = useState<SnapCandidate | null>(null);
  const [draftPoints, setDraftPoints] = useState<CadPoint2D[]>([]);
  const [pendingOffsetId, setPendingOffsetId] = useState<string | null>(null);
  const [pendingFirstLineId, setPendingFirstLineId] = useState<string | null>(null);
  const [selectionBox, setSelectionBox] = useState<{
    start: CadPoint2D;
    end: CadPoint2D;
    crossing: boolean;
  } | null>(null);

  // Clipboard & Autosave
  const [clipboard, setClipboard] = useState<CadEntity[]>([]);
  const [savedDraftDoc, setSavedDraftDoc] = useState<CadDocument | null>(() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CadDocument;
      if (parsed && Array.isArray(parsed.entities) && Array.isArray(parsed.layers) && parsed.entities.length > 0) {
        return parsed;
      }
    } catch {
      return null;
    }
    return null;
  });

  // UI state
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showSamplesMenu, setShowSamplesMenu] = useState(false);
  const [showArrayModal, setShowArrayModal] = useState(false);
  const [showPlotModal, setShowPlotModal] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [showTableModal, setShowTableModal] = useState(false);
  const [showTakeoffModal, setShowTakeoffModal] = useState(false);
  const [showFindModal, setShowFindModal] = useState(false);
  const [showStairModal, setShowStairModal] = useState(false);
  const [showQuickSelectModal, setShowQuickSelectModal] = useState(false);
  const [showGridModal, setShowGridModal] = useState(false);
  const [showMultiViewModal, setShowMultiViewModal] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const [mlineThickness, setMlineThickness] = useState(0.15);
  const [mlineFillCore, setMlineFillCore] = useState(true);
  const [pendingStair, setPendingStair] = useState<StairOptions | null>(null);
  const [textModal, setTextModal] = useState<{ pos: CadPoint2D; value: string; height: number } | null>(null);
  const [leaderModal, setLeaderModal] = useState<{ arrow: CadPoint2D; bend: CadPoint2D; value: string; height: number } | null>(null);

  // Power tools state
  const [xlineMode, setXlineMode] = useState<'horizontal' | 'vertical' | 'free'>('horizontal');
  const [revcloudChord, setRevcloudChord] = useState(0.6);
  const [divideCount, setDivideCount] = useState(4);
  const [radiusDimMode, setRadiusDimMode] = useState<'radius' | 'diameter'>('radius');
  const [matchPropSample, setMatchPropSample] = useState<Pick<CadEntity, 'layer' | 'color' | 'aci' | 'lineType' | 'lineWeight'> | null>(null);
  const [customBlocks, setCustomBlocks] = useState<CadLibraryBlock[]>(() => loadCustomBlocks());
  const [pendingBlock, setPendingBlock] = useState<{ block: CadLibraryBlock; scale: number; rotation: number } | null>(null);
  const [pendingTable, setPendingTable] = useState<TableOptions | null>(null);
  const [layerSearch, setLayerSearch] = useState('');
  const [newLayerName, setNewLayerName] = useState('');
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingLayerValue, setEditingLayerValue] = useState('');
  const [cliExpanded, setCliExpanded] = useState(false);

  const [cmdInput, setCmdInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([
    'CAD Studio Pro pronto. Motor LibreDWG WASM disponível para .DWG / .DXF.',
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
  const currentTabRef = useRef(currentTab);
  currentTabRef.current = currentTab;

  const updateCurrentTab = useCallback(
    (updater: (tab: CadTabState) => CadTabState) => {
      const targetId = currentTabRef.current.id;
      setTabs((prev) => prev.map((t) => (t.id === targetId ? updater(t) : t)));
    },
    []
  );

  const setViewport = useCallback(
    (next: CadViewport | ((vp: CadViewport) => CadViewport)) => {
      updateCurrentTab((t) => ({
        ...t,
        viewport: typeof next === 'function' ? next(t.viewport) : next,
      }));
    },
    [updateCurrentTab]
  );

  const setActiveLayer = useCallback(
    (layerName: string) => {
      updateCurrentTab((t) => ({ ...t, activeLayer: layerName }));
    },
    [updateCurrentTab]
  );

  const setSelectedIds = useCallback(
    (next: Set<string> | ((prev: Set<string>) => Set<string>)) => {
      updateCurrentTab((t) => {
        const res = typeof next === 'function' ? next(new Set(t.selectedIds)) : next;
        return { ...t, selectedIds: Array.from(res) };
      });
    },
    [updateCurrentTab]
  );

  const logCmd = useCallback((msg: string) => {
    setCmdHistory((prev) => [...prev.slice(-49), msg]);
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

  const filteredLayers = useMemo(() => {
    const q = layerSearch.trim().toLowerCase();
    if (!q) return doc.layers;
    return doc.layers.filter((l) => l.name.toLowerCase().includes(q));
  }, [doc.layers, layerSearch]);

  const entityTypeCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ent of doc.entities) {
      map.set(ent.type, (map.get(ent.type) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [doc.entities]);

  const selectedEntities = useMemo(
    () => doc.entities.filter((e) => selectedIds.has(e.id)),
    [doc.entities, selectedIds]
  );

  const selectedEntity = selectedEntities.length === 1 ? selectedEntities[0] : null;

  const multiTotals = useMemo(() => {
    let length = 0;
    let area = 0;
    for (const e of selectedEntities) {
      length += getEntityLength(e);
      area += getEntityArea(e);
    }
    return { length, area };
  }, [selectedEntities]);

  const commitEntities = useCallback(
    (updater: (prev: CadEntity[]) => CadEntity[], pushUndo = true) => {
      updateCurrentTab((tab) => ({
        ...tab,
        undoStack: pushUndo ? [...tab.undoStack.slice(-(MAX_UNDO - 1)), tab.doc.entities] : tab.undoStack,
        redoStack: pushUndo ? [] : tab.redoStack,
        doc: {
          ...tab.doc,
          entities: updater(tab.doc.entities),
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [updateCurrentTab]
  );

  const handleUndo = useCallback(() => {
    const tab = currentTabRef.current;
    if (tab.undoStack.length === 0) return;
    const prev = tab.undoStack[tab.undoStack.length - 1];
    updateCurrentTab((t) => ({
      ...t,
      undoStack: t.undoStack.slice(0, -1),
      redoStack: [...t.redoStack, t.doc.entities],
      selectedIds: [],
      doc: { ...t.doc, entities: prev, updatedAt: new Date().toISOString() },
    }));
    logCmd('DESFAZER (UNDO)');
  }, [updateCurrentTab, logCmd]);

  const handleRedo = useCallback(() => {
    const tab = currentTabRef.current;
    if (tab.redoStack.length === 0) return;
    const next = tab.redoStack[tab.redoStack.length - 1];
    updateCurrentTab((t) => ({
      ...t,
      redoStack: t.redoStack.slice(0, -1),
      undoStack: [...t.undoStack, t.doc.entities],
      selectedIds: [],
      doc: { ...t.doc, entities: next, updatedAt: new Date().toISOString() },
    }));
    logCmd('REFAZER (REDO)');
  }, [updateCurrentTab, logCmd]);

  const zoomExtents = useCallback(
    (targetDoc?: CadDocument, targetTabId?: string) => {
      const d = targetDoc ?? currentTabRef.current.doc;
      const vis = new Set(d.layers.filter((l) => l.visible && !l.frozen).map((l) => l.name));
      const visEnts = d.entities.filter((e) => vis.has(e.layer));
      const extents = computeExtents(visEnts.length > 0 ? visEnts : d.entities);
      const { width, height } = canvasSizeRef.current;
      const vp = fitViewportToBounds(extents, Math.max(width, 200), Math.max(height, 200), d.units);
      const id = targetTabId ?? currentTabRef.current.id;
      setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, viewport: vp } : t)));
    },
    []
  );

  // Silent debounced autosave (active tab only, capped at 1500 entities)
  const autosaveDirtyRef = useRef(false);
  useEffect(() => {
    if (!autosaveDirtyRef.current) {
      autosaveDirtyRef.current = true;
      return;
    }
    if (doc.entities.length > 1500) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(doc));
      } catch {
        // Ignore quota errors
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [doc]);

  // Keep contextual defaults sensible when switching units
  useEffect(() => {
    setOffsetDist(getDefaultParamForUnits(doc.units, 'offset'));
    setFilletRadius(getDefaultParamForUnits(doc.units, 'fillet'));
    setChamferDist(getDefaultParamForUnits(doc.units, 'chamfer'));
  }, [doc.units]);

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
      zoomExtents(doc, currentTab.id);
    }
  }, [canvasSize.width, doc, currentTab.id, zoomExtents]);

  // Compute effective cursor with Ortho or Polar tracking
  const { effectiveCursor, polarGuide } = useMemo(() => {
    let pt = snapCandidate?.point ?? cursorWorld;
    let guide: { base: CadPoint2D; angleDeg: number } | null = null;
    const canConstrain =
      draftPoints.length > 0 &&
      ['line', 'polyline', 'dimension', 'measure', 'area', 'move', 'copy', 'mirror', 'spline', 'hatch'].includes(
        activeTool
      );
    if (canConstrain) {
      const base = draftPoints[draftPoints.length - 1];
      if (ortho) {
        pt = applyOrtho(base, pt);
      } else if (polarTracking) {
        const res = applyPolarTracking(base, pt, 45, 6);
        if (res.snappedAngleDeg !== null) {
          pt = res.point;
          guide = { base, angleDeg: res.snappedAngleDeg };
        }
      }
    }
    return { effectiveCursor: pt, polarGuide: guide };
  }, [snapCandidate, cursorWorld, ortho, polarTracking, draftPoints, activeTool]);

  const previewEntity = useMemo<CadEntity | null>(() => {
    if (activeTool === 'offset' && pendingOffsetId) {
      const src = doc.entities.find((e) => e.id === pendingOffsetId);
      if (src) {
        const ghost = offsetEntity(src, offsetDist, effectiveCursor);
        if (ghost) return { ...ghost, id: '__preview__' };
      }
      return null;
    }
    if (draftPoints.length === 0) return null;
    const p0 = draftPoints[0];
    const p1 = effectiveCursor;
    const base = { id: '__preview__', layer: activeLayer };
    switch (activeTool) {
      case 'line':
      case 'move':
      case 'copy':
      case 'mirror':
        return { ...base, type: 'LINE', start: p0, end: p1 };
      case 'polyline':
        return { ...base, type: 'POLYLINE', points: [...draftPoints, p1], closed: false };
      case 'spline':
        return { ...base, type: 'SPLINE', points: [...draftPoints, p1], closed: false };
      case 'hatch':
        if (draftPoints.length >= 2) {
          return {
            ...base,
            type: 'HATCH',
            points: [...draftPoints, p1],
            pattern: hatchPattern,
            scale: hatchScale,
          };
        }
        return { ...base, type: 'LINE', start: p0, end: p1 };
      case 'rect':
        return { ...base, type: 'RECT', x: p0.x, y: p0.y, width: p1.x - p0.x, height: p1.y - p0.y };
      case 'polygon':
        return {
          ...base,
          type: 'POLYLINE',
          points: buildRegularPolygonPoints(p0, p1, polygonSides),
          closed: true,
        };
      case 'circle':
        return { ...base, type: 'CIRCLE', center: p0, radius: Math.max(0.01, dist2D(p0, p1)) };
      case 'ellipse':
        return {
          ...base,
          type: 'ELLIPSE',
          center: p0,
          radiusX: Math.max(0.01, Math.abs(p1.x - p0.x)),
          radiusY: Math.max(0.01, Math.abs(p1.y - p0.y)),
          rotation: 0,
          startAngle: 0,
          endAngle: Math.PI * 2,
        };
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
        const offset = (p1.x - dA.x) * (-dy / len) + (p1.y - dA.y) * (dx / len);
        return { ...base, type: 'DIMENSION', p1: dA, p2: dB, offset };
      }
      case 'revcloud':
        return { ...buildRevcloudEntity(p0, p1, revcloudChord, activeLayer), id: '__preview__' };
      case 'leader':
        return { ...base, type: 'LINE', start: p0, end: p1 };
      case 'align':
        return { ...base, type: 'LINE', start: draftPoints[draftPoints.length - 1], end: p1 };
      default:
        return null;
    }
  }, [
    draftPoints,
    effectiveCursor,
    activeTool,
    activeLayer,
    polygonSides,
    hatchPattern,
    hatchScale,
    pendingOffsetId,
    offsetDist,
    revcloudChord,
    doc.entities,
  ]);

  const measureSegment = useMemo(() => {
    if (activeTool !== 'measure' || draftPoints.length === 0) return null;
    return { p1: draftPoints[0], p2: draftPoints[1] ?? effectiveCursor };
  }, [activeTool, draftPoints, effectiveCursor]);

  const areaPoints = useMemo(() => {
    if (activeTool !== 'area' || draftPoints.length === 0) return undefined;
    return [...draftPoints, effectiveCursor];
  }, [activeTool, draftPoints, effectiveCursor]);

  const ghostEntities = useMemo<CadEntity[]>(() => {
    if (draftPoints.length === 0) return [];
    if (activeTool === 'mline') {
      return buildMlineWallEntities([...draftPoints, effectiveCursor], mlineThickness, activeLayer, mlineFillCore);
    }
    if (selectedEntities.length === 0 || selectedEntities.length > 80) return [];
    const p0 = draftPoints[0];
    const p1 = effectiveCursor;
    if (activeTool === 'move' || activeTool === 'copy') {
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      return selectedEntities.map((e) => translateEntity(e, dx, dy));
    }
    if (activeTool === 'rotate') {
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      return selectedEntities.map((e) => rotateEntity(e, p0, ang));
    }
    if (activeTool === 'mirror') {
      return selectedEntities.map((e) => mirrorEntity(e, p0, p1));
    }
    if (activeTool === 'align' && draftPoints.length === 3) {
      return selectedEntities.map((e) =>
        alignEntity(e, draftPoints[0], draftPoints[1], draftPoints[2], p1, translateEntity, rotateEntity)
      );
    }
    return [];
  }, [activeTool, draftPoints, effectiveCursor, selectedEntities, mlineThickness, mlineFillCore, activeLayer]);

  const dynamicHud = useMemo<string[] | null>(() => {
    if (!dynMode || activeTool === 'pan' || panStateRef.current) return null;
    if (draftPoints.length === 0) {
      if (activeTool === 'scale' && selectedEntities.length > 0) {
        return [`Escala: ×${scaleFactor}`, `${selectedEntities.length} sel.`];
      }
      if (activeTool === 'offset' && pendingOffsetId) {
        return [`Offset: ${formatMeasure(offsetDist, doc.units)}`, 'Clique no lado'];
      }
      return null;
    }
    const base = draftPoints[draftPoints.length - 1];
    const dx = effectiveCursor.x - base.x;
    const dy = effectiveCursor.y - base.y;
    const dist = Math.hypot(dx, dy);
    const ang = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    if (activeTool === 'circle' || activeTool === 'polygon') {
      return [`R = ${formatMeasure(dist, doc.units)}`, `∠ ${ang.toFixed(1)}°`];
    }
    if (activeTool === 'rect' || activeTool === 'revcloud') {
      const w = Math.abs(dx);
      const h = Math.abs(dy);
      return [
        `${formatMeasure(w, doc.units)} × ${formatMeasure(h, doc.units)}`,
        `Área ${formatArea(w * h, doc.units)}`,
      ];
    }
    if (activeTool === 'ellipse') {
      return [`Rx = ${formatMeasure(Math.abs(dx), doc.units)}`, `Ry = ${formatMeasure(Math.abs(dy), doc.units)}`];
    }
    if (activeTool === 'move' || activeTool === 'copy') {
      return [
        `ΔX ${formatCoord(dx, doc.units)}  ΔY ${formatCoord(dy, doc.units)}`,
        `D = ${formatMeasure(dist, doc.units)}`,
      ];
    }
    if (activeTool === 'rotate') {
      return [`∠ ${ang.toFixed(1)}°`, `${selectedEntities.length} entidade(s)`];
    }
    if (activeTool === 'angle_dim' && draftPoints.length === 2) {
      const v = draftPoints[0];
      const a1 = Math.atan2(draftPoints[1].y - v.y, draftPoints[1].x - v.x);
      const a2 = Math.atan2(effectiveCursor.y - v.y, effectiveCursor.x - v.x);
      let sw = Math.abs(((a2 - a1) * 180) / Math.PI) % 360;
      if (sw > 180) sw = 360 - sw;
      return [`∠ ${sw.toFixed(1)}°`];
    }
    if (['line', 'polyline', 'spline', 'mline', 'dimension', 'leader'].includes(activeTool)) {
      return [`L = ${formatMeasure(dist, doc.units)}`, `∠ ${ang.toFixed(1)}°`];
    }
    return null;
  }, [
    dynMode,
    activeTool,
    draftPoints,
    effectiveCursor,
    doc.units,
    selectedEntities.length,
    scaleFactor,
    pendingOffsetId,
    offsetDist,
  ]);

  // Render loop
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
      ghostEntities,
      dynamicHud,
      measureSegment,
      areaPoints,
      polarGuide,
      showRulers,
      showMinimap,
      monochrome,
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
    ghostEntities,
    dynamicHud,
    measureSegment,
    areaPoints,
    polarGuide,
    showRulers,
    showMinimap,
    monochrome,
  ]);

  const switchTool = useCallback(
    (tool: CadTool) => {
      if (tool === 'array') {
        if (currentTabRef.current.selectedIds.length === 0) {
          flashStatus('Selecione primeiro uma ou mais entidades para criar uma matriz.');
          return;
        }
        setShowArrayModal(true);
        return;
      }
      if (tool === 'block') {
        setShowBlockModal(true);
        return;
      }
      if (tool === 'table') {
        setShowTableModal(true);
        return;
      }
      if (tool === 'stair') {
        setShowStairModal(true);
        return;
      }
      setActiveTool(tool);
      setDraftPoints([]);
      setPendingOffsetId(null);
      setPendingFirstLineId(null);
      setMatchPropSample(null);
      setSelectionBox(null);
    },
    [flashStatus]
  );

  const finishMultiPoint = useCallback(
    (close = false) => {
      if (activeTool === 'polyline' && draftPoints.length >= 2) {
        commitEntities((prev) => [
          ...prev,
          { id: makeCadId('ent'), type: 'POLYLINE', layer: activeLayer, points: draftPoints, closed: close },
        ]);
        logCmd(`Polilinha ${close ? 'fechada' : 'aberta'} (${draftPoints.length} vértices).`);
      } else if (activeTool === 'spline' && draftPoints.length >= 2) {
        commitEntities((prev) => [
          ...prev,
          { id: makeCadId('ent'), type: 'SPLINE', layer: activeLayer, points: draftPoints, closed: close },
        ]);
        logCmd(`Spline criada (${draftPoints.length} pontos de controle).`);
      } else if (activeTool === 'hatch' && draftPoints.length >= 3) {
        commitEntities((prev) => [
          ...prev,
          {
            id: makeCadId('ent'),
            type: 'HATCH',
            layer: activeLayer,
            points: draftPoints,
            pattern: hatchPattern,
            scale: hatchScale,
            opacity: 0.35,
          },
        ]);
        logCmd(`Hachura ${hatchPattern} aplicada (${draftPoints.length} vértices).`);
      } else if (activeTool === 'mline' && draftPoints.length >= 2) {
        const wallEnts = buildMlineWallEntities(draftPoints, mlineThickness, activeLayer, mlineFillCore);
        commitEntities((prev) => [...prev, ...wallEnts]);
        logCmd(`Parede dupla criada (${draftPoints.length} vértices, e=${mlineThickness} ${doc.units}).`);
      } else if (activeTool === 'area' && draftPoints.length >= 3) {
        const area = getPolygonArea(draftPoints);
        let perim = 0;
        for (let i = 0; i < draftPoints.length; i += 1) {
          perim += dist2D(draftPoints[i], draftPoints[(i + 1) % draftPoints.length]);
        }
        logCmd(
          `Área medida: ${formatArea(area, doc.units)} · Perímetro: ${formatMeasure(perim, doc.units)}`
        );
      }
      setDraftPoints([]);
    },
    [activeTool, draftPoints, activeLayer, hatchPattern, hatchScale, mlineThickness, mlineFillCore, doc.units, commitEntities, logCmd]
  );

  const deleteSelected = useCallback(() => {
    const ids = new Set(currentTabRef.current.selectedIds);
    if (ids.size === 0) return;
    const lockedLayers = new Set(
      currentTabRef.current.doc.layers.filter((l) => l.locked).map((l) => l.name)
    );
    commitEntities((prev) => prev.filter((e) => !ids.has(e.id) || lockedLayers.has(e.layer)));
    setSelectedIds(new Set());
    logCmd(`${ids.size} entidade(s) removida(s).`);
  }, [commitEntities, setSelectedIds, logCmd]);

  const handleExplode = useCallback(() => {
    const ids = new Set(currentTabRef.current.selectedIds);
    if (ids.size === 0) {
      flashStatus('Selecione entidades compostas (retângulo, polilinha, hachura ou cota).');
      return;
    }
    const locked = new Set(currentTabRef.current.doc.layers.filter((l) => l.locked).map((l) => l.name));
    let created = 0;
    const nextSel = new Set<string>();
    commitEntities((prev) => {
      const out: CadEntity[] = [];
      for (const e of prev) {
        if (ids.has(e.id) && !locked.has(e.layer)) {
          const parts = explodeEntity(e);
          if (parts.length > 1) {
            created += parts.length;
            for (const p of parts) {
              out.push(p);
              nextSel.add(p.id);
            }
          } else {
            out.push(e);
            nextSel.add(e.id);
          }
        } else {
          out.push(e);
        }
      }
      return out;
    });
    setSelectedIds(nextSel);
    logCmd(created > 0 ? `Explodido em ${created} primitivas.` : 'Nenhuma entidade composta para explodir.');
  }, [commitEntities, setSelectedIds, logCmd, flashStatus]);

  const handleJoin = useCallback(() => {
    const ids = new Set(currentTabRef.current.selectedIds);
    const lines = currentTabRef.current.doc.entities.filter(
      (e): e is CadLineEntity => ids.has(e.id) && e.type === 'LINE'
    );
    if (lines.length < 2) {
      flashStatus('Selecione ao menos 2 linhas conectadas para unir (JOIN).');
      return;
    }
    const tol = currentTabRef.current.doc.units === 'm' ? 0.08 : 2;
    const poly = joinLinesToPolyline(lines, tol);
    if (!poly) {
      flashStatus('Não foi possível unir as linhas selecionadas.');
      return;
    }
    const removeIds = new Set(lines.map((l) => l.id));
    commitEntities((prev) => [...prev.filter((e) => !removeIds.has(e.id)), poly]);
    setSelectedIds(new Set([poly.id]));
    logCmd(`${lines.length} linhas unidas em polilinha (${poly.closed ? 'fechada' : 'aberta'}).`);
  }, [commitEntities, setSelectedIds, logCmd, flashStatus]);

  const handleCenterMark = useCallback(() => {
    const ids = new Set(currentTabRef.current.selectedIds);
    const pool =
      ids.size > 0
        ? currentTabRef.current.doc.entities.filter((e) => ids.has(e.id))
        : currentTabRef.current.doc.entities;
    const marks = buildCenterMarksForEntities(pool, currentTabRef.current.activeLayer);
    if (marks.length === 0) {
      flashStatus('Nenhum círculo, arco ou elipse encontrado para marcar o centro.');
      return;
    }
    commitEntities((prev) => [...prev, ...marks]);
    const msg = `Marca de centro: ${marks.length / 2} eixo(s) inserido(s).`;
    logCmd(msg);
    flashStatus(msg);
  }, [commitEntities, logCmd, flashStatus]);

  const handleAutoDim = useCallback(() => {
    const ids = new Set(currentTabRef.current.selectedIds);
    if (ids.size === 0) {
      flashStatus('Selecione linhas, retângulos, círculos ou polilinhas para cotar (QDIM).');
      return;
    }
    const sel = currentTabRef.current.doc.entities.filter((e) => ids.has(e.id));
    const dims = buildAutoDimensionsForEntities(
      sel,
      currentTabRef.current.doc.units,
      currentTabRef.current.activeLayer
    );
    if (dims.length === 0) {
      flashStatus('As entidades selecionadas não suportam cota automática.');
      return;
    }
    commitEntities((prev) => [...prev, ...dims]);
    const msg = `Cota rápida: ${dims.length} anotação(ões) gerada(s).`;
    logCmd(msg);
    flashStatus(msg);
  }, [commitEntities, logCmd, flashStatus]);

  const handleAlignBounds = useCallback(
    (mode: BoundsAlignMode) => {
      const ids = new Set(currentTabRef.current.selectedIds);
      const minNeed = mode === 'distH' || mode === 'distV' ? 3 : 2;
      if (ids.size < minNeed) {
        flashStatus(`Selecione ao menos ${minNeed} entidades para esta operação.`);
        return;
      }
      commitEntities((prev) => alignEntitiesBounds(prev, ids, mode));
      logCmd(`Alinhamento/distribuição aplicado (${mode}).`);
    },
    [commitEntities, logCmd, flashStatus]
  );

  const handleReorder = useCallback(
    (mode: 'front' | 'back') => {
      const ids = new Set(currentTabRef.current.selectedIds);
      if (ids.size === 0) {
        flashStatus('Selecione ao menos 1 entidade para alterar a ordem de desenho.');
        return;
      }
      commitEntities((prev) => reorderEntities(prev, ids, mode));
      logCmd(mode === 'front' ? 'Entidade(s) trazida(s) para frente.' : 'Entidade(s) enviada(s) para trás.');
    },
    [commitEntities, logCmd, flashStatus]
  );

  const handleLayerIsolate = useCallback(() => {
    const ids = new Set(currentTabRef.current.selectedIds);
    if (ids.size === 0) {
      flashStatus('Selecione ao menos 1 entidade para isolar sua camada (LAYISO).');
      return;
    }
    const keepLayers = new Set(
      currentTabRef.current.doc.entities.filter((e) => ids.has(e.id)).map((e) => e.layer)
    );
    updateCurrentTab((t) => {
      const snapshot = t.layerVisibilitySnapshot ?? Object.fromEntries(t.doc.layers.map((l) => [l.name, l.visible]));
      return {
        ...t,
        layerVisibilitySnapshot: snapshot,
        doc: {
          ...t.doc,
          layers: t.doc.layers.map((l) => ({ ...l, visible: keepLayers.has(l.name) })),
        },
      };
    });
    const msg = `Camada(s) isolada(s): ${Array.from(keepLayers).join(', ')}.`;
    logCmd(msg);
    flashStatus(msg);
  }, [updateCurrentTab, logCmd, flashStatus]);

  const handleLayerUnisolate = useCallback(() => {
    updateCurrentTab((t) => {
      const snap = t.layerVisibilitySnapshot;
      return {
        ...t,
        layerVisibilitySnapshot: null,
        doc: {
          ...t.doc,
          layers: t.doc.layers.map((l) => ({ ...l, visible: snap ? (snap[l.name] ?? true) : true })),
        },
      };
    });
    logCmd('Visibilidade das camadas restaurada (LAYUNISO).');
    flashStatus('Visibilidade das camadas restaurada.');
  }, [updateCurrentTab, logCmd, flashStatus]);

  const handleWblockExport = useCallback(() => {
    const ids = new Set(currentTabRef.current.selectedIds);
    if (ids.size === 0) {
      flashStatus('Selecione entidades para exportar como DXF isolado (WBLOCK).');
      return;
    }
    const curDoc = currentTabRef.current.doc;
    const subset = curDoc.entities.filter((e) => ids.has(e.id));
    const usedLayerNames = new Set(subset.map((e) => e.layer));
    const subsetLayers = curDoc.layers.filter((l) => usedLayerNames.has(l.name));
    const blockDoc: CadDocument = {
      ...curDoc,
      id: makeCadId('wblk'),
      name: `${curDoc.name}-bloco`,
      entities: subset,
      layers: subsetLayers.length > 0 ? subsetLayers : curDoc.layers.slice(0, 1),
    };
    const dxf = exportToDxf(blockDoc);
    const safeName = curDoc.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    triggerDownload(dxf, `${safeName}_selecao.dxf`, 'application/dxf');
    const msg = `WBLOCK: ${subset.length} entidade(s) exportada(s) em DXF.`;
    logCmd(msg);
    flashStatus(msg);
  }, [logCmd, flashStatus]);

  const saveNamedView = useCallback(
    (nameRaw?: string) => {
      const tab = currentTabRef.current;
      const existing = tab.savedViews ?? [];
      const name = (nameRaw ?? newViewName).trim() || `Vista ${existing.length + 1}`;
      const view: CadSavedView = {
        id: makeCadId('view'),
        name,
        viewport: { ...tab.viewport },
      };
      updateCurrentTab((t) => ({
        ...t,
        savedViews: [...(t.savedViews ?? []), view],
      }));
      setNewViewName('');
      const msg = `Vista salva: "${name}".`;
      logCmd(msg);
      flashStatus(msg);
    },
    [newViewName, updateCurrentTab, logCmd, flashStatus]
  );

  const jumpToView = useCallback(
    (view: CadSavedView) => {
      setViewport({ ...view.viewport });
      logCmd(`Vista restaurada: "${view.name}".`);
    },
    [setViewport, logCmd]
  );

  const deleteSavedView = useCallback(
    (viewId: string) => {
      updateCurrentTab((t) => ({
        ...t,
        savedViews: (t.savedViews ?? []).filter((v) => v.id !== viewId),
      }));
    },
    [updateCurrentTab]
  );

  const handleHatchFromSelection = useCallback(() => {
    const sel = currentTabRef.current.doc.entities.filter((e) =>
      currentTabRef.current.selectedIds.includes(e.id)
    );
    const hatches: CadEntity[] = [];
    for (const ent of sel) {
      if (ent.type === 'RECT') {
        hatches.push({
          id: makeCadId('ent'),
          type: 'HATCH',
          layer: activeLayer,
          pattern: hatchPattern,
          scale: hatchScale,
          opacity: 0.35,
          points: [
            { x: ent.x, y: ent.y },
            { x: ent.x + ent.width, y: ent.y },
            { x: ent.x + ent.width, y: ent.y + ent.height },
            { x: ent.x, y: ent.y + ent.height },
          ],
        });
      } else if (ent.type === 'POLYLINE' && ent.points.length >= 3) {
        hatches.push({
          id: makeCadId('ent'),
          type: 'HATCH',
          layer: activeLayer,
          pattern: hatchPattern,
          scale: hatchScale,
          opacity: 0.35,
          points: ent.points.map((p) => ({ ...p })),
        });
      }
    }
    if (hatches.length === 0) {
      flashStatus('Selecione um retângulo ou polilinha fechada para hachurar.');
      return;
    }
    commitEntities((prev) => [...prev, ...hatches]);
    logCmd(`${hatches.length} hachura(s) ${hatchPattern} aplicada(s) à seleção.`);
  }, [activeLayer, hatchPattern, hatchScale, commitEntities, logCmd, flashStatus]);

  const handleApplyArray = useCallback(
    (params: ArrayModalParams) => {
      const sel = currentTabRef.current.doc.entities.filter((e) =>
        currentTabRef.current.selectedIds.includes(e.id)
      );
      if (sel.length === 0) return;
      const copies =
        params.mode === 'rect'
          ? buildRectArray(sel, params.rows, params.cols, params.rowSpacing, params.colSpacing, translateEntity)
          : buildPolarArray(
              sel,
              { x: params.centerX, y: params.centerY },
              params.count,
              params.totalAngleDeg,
              rotateEntity
            );
      if (copies.length > 0) {
        commitEntities((prev) => [...prev, ...copies]);
        logCmd(
          `Matriz ${params.mode === 'rect' ? 'retangular' : 'polar'} gerou ${copies.length} cópia(s).`
        );
      }
      setShowArrayModal(false);
    },
    [commitEntities, logCmd]
  );

  // Tab actions
  const openDocInNewTab = useCallback(
    (nextDoc: CadDocument, rawBuf: ArrayBuffer | null = null) => {
      const tab = createTab(nextDoc, rawBuf);
      setTabs((prev) => [...prev, tab]);
      setActiveTabId(tab.id);
      setDraftPoints([]);
      setPendingOffsetId(null);
      setPendingFirstLineId(null);
      setTimeout(() => zoomExtents(nextDoc, tab.id), 30);
    },
    [zoomExtents]
  );

  const closeTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        if (prev.length <= 1) {
          const blank = createTab(createBlankDocument('Novo_Desenho', 'm'));
          setActiveTabId(blank.id);
          setTimeout(() => zoomExtents(blank.doc, blank.id), 30);
          return [blank];
        }
        const idx = prev.findIndex((t) => t.id === tabId);
        const next = prev.filter((t) => t.id !== tabId);
        if (tabId === activeTabId) {
          const fallback = next[Math.max(0, idx - 1)] ?? next[0];
          setActiveTabId(fallback.id);
        }
        return next;
      });
    },
    [activeTabId, zoomExtents]
  );

  const loadSample = useCallback(
    (sampleId: string) => {
      const sample = CAD_SAMPLES.find((s) => s.id === sampleId);
      if (!sample) return;
      const next = sample.build();
      setShowSamplesMenu(false);
      openDocInNewTab(next);
      logCmd(`Modelo aberto em nova aba: ${next.name} (${next.entities.length} entidades).`);
    },
    [openDocInNewTab, logCmd]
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
        openDocInNewTab(parsed, bufferCopy);
        const engineLabel =
          parsed.sourceEngine === 'libredwg'
            ? 'LibreDWG WASM'
            : parsed.sourceEngine === 'dxf-js'
              ? 'DXF ASCII'
              : 'JSON';
        logCmd(
          `Carregado via ${engineLabel}: ${parsed.entities.length} entidades, ${parsed.layers.length} camadas.`
        );
        flashStatus(`Arquivo ${parsed.name}.${parsed.format.toLowerCase()} aberto.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro desconhecido ao abrir o arquivo CAD.';
        logCmd(`Erro: ${msg}`);
        flashStatus(msg);
      } finally {
        setIsLoadingFile(false);
      }
    },
    [openDocInNewTab, logCmd, flashStatus]
  );

  const handleCanvasPoint = useCallback(
    (pt: CadPoint2D) => {
      const tab = currentTabRef.current;
      const layerObj = tab.doc.layers.find((l) => l.name === tab.activeLayer);
      const isDrawTool = [
        'line',
        'polyline',
        'rect',
        'polygon',
        'circle',
        'arc',
        'ellipse',
        'spline',
        'hatch',
        'text',
        'dimension',
        'point',
      ].includes(activeTool);
      if (isDrawTool && layerObj?.locked) {
        flashStatus(`A camada "${tab.activeLayer}" está bloqueada.`);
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
                { id: makeCadId('ent'), type: 'LINE', layer: tab.activeLayer, start: p0, end: pt },
              ]);
              setDraftPoints([pt]);
            }
          }
          break;

        case 'polyline':
        case 'spline':
        case 'hatch':
        case 'area':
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
                  layer: tab.activeLayer,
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

        case 'polygon':
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const pts = buildRegularPolygonPoints(draftPoints[0], pt, polygonSides);
            commitEntities((prev) => [
              ...prev,
              { id: makeCadId('ent'), type: 'POLYLINE', layer: tab.activeLayer, points: pts, closed: true },
            ]);
            logCmd(`Polígono regular (${polygonSides} lados) criado.`);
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
                {
                  id: makeCadId('ent'),
                  type: 'CIRCLE',
                  layer: tab.activeLayer,
                  center: draftPoints[0],
                  radius: r,
                },
              ]);
            }
            setDraftPoints([]);
          }
          break;

        case 'ellipse':
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const p0 = draftPoints[0];
            const rx = Math.abs(pt.x - p0.x);
            const ry = Math.abs(pt.y - p0.y);
            if (rx > 1e-4 && ry > 1e-4) {
              commitEntities((prev) => [
                ...prev,
                {
                  id: makeCadId('ent'),
                  type: 'ELLIPSE',
                  layer: tab.activeLayer,
                  center: p0,
                  radiusX: rx,
                  radiusY: ry,
                  rotation: 0,
                  startAngle: 0,
                  endAngle: Math.PI * 2,
                },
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
              {
                id: makeCadId('ent'),
                type: 'ARC',
                layer: tab.activeLayer,
                center,
                radius: r,
                startAngle: sa,
                endAngle: ea,
              },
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
            const offset = (pt.x - p1.x) * (-dy / len) + (pt.y - p1.y) * (dx / len);
            commitEntities((prev) => [
              ...prev,
              {
                id: makeCadId('ent'),
                type: 'DIMENSION',
                layer: tab.activeLayer,
                p1,
                p2,
                offset,
                textHeight: tab.doc.units === 'm' ? 0.24 : 5,
              },
            ]);
            setDraftPoints([]);
          }
          break;

        case 'text':
          setTextModal({
            pos: pt,
            value: '',
            height: tab.doc.units === 'm' ? 0.3 : 6,
          });
          break;

        case 'point':
          commitEntities((prev) => [
            ...prev,
            { id: makeCadId('ent'), type: 'POINT', layer: tab.activeLayer, position: pt },
          ]);
          break;

        case 'measure':
          if (draftPoints.length === 0 || draftPoints.length >= 2) {
            setDraftPoints([pt]);
          } else {
            const d = dist2D(draftPoints[0], pt);
            const ang = (Math.atan2(pt.y - draftPoints[0].y, pt.x - draftPoints[0].x) * 180) / Math.PI;
            logCmd(
              `Medição: ${formatMeasure(d, tab.doc.units)} · ΔX=${formatCoord(pt.x - draftPoints[0].x, tab.doc.units)} · ΔY=${formatCoord(pt.y - draftPoints[0].y, tab.doc.units)} · Ângulo=${ang.toFixed(1)}°`
            );
            setDraftPoints([draftPoints[0], pt]);
          }
          break;

        case 'move':
        case 'copy': {
          const ids = new Set(tab.selectedIds);
          if (ids.size === 0) {
            flashStatus('Selecione primeiro as entidades a transformar.');
            return;
          }
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const dx = pt.x - draftPoints[0].x;
            const dy = pt.y - draftPoints[0].y;
            const locked = new Set(tab.doc.layers.filter((l) => l.locked).map((l) => l.name));
            if (activeTool === 'move') {
              commitEntities((prev) =>
                prev.map((e) => (ids.has(e.id) && !locked.has(e.layer) ? translateEntity(e, dx, dy) : e))
              );
              logCmd(`Movido Δ(${formatCoord(dx, tab.doc.units)}, ${formatCoord(dy, tab.doc.units)}).`);
            } else {
              const clones: CadEntity[] = [];
              const nextSel = new Set<string>();
              for (const e of tab.doc.entities) {
                if (ids.has(e.id)) {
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
          const ids = new Set(tab.selectedIds);
          if (ids.size === 0) {
            flashStatus('Selecione primeiro as entidades para rotacionar.');
            return;
          }
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const angle = Math.atan2(pt.y - draftPoints[0].y, pt.x - draftPoints[0].x);
            const locked = new Set(tab.doc.layers.filter((l) => l.locked).map((l) => l.name));
            commitEntities((prev) =>
              prev.map((e) =>
                ids.has(e.id) && !locked.has(e.layer) ? rotateEntity(e, draftPoints[0], angle) : e
              )
            );
            logCmd(`Rotacionado em ${((angle * 180) / Math.PI).toFixed(1)}°.`);
            setDraftPoints([]);
          }
          break;
        }

        case 'scale': {
          const ids = new Set(tab.selectedIds);
          if (ids.size === 0) {
            flashStatus('Selecione primeiro as entidades para escalar.');
            return;
          }
          const locked = new Set(tab.doc.layers.filter((l) => l.locked).map((l) => l.name));
          commitEntities((prev) =>
            prev.map((e) =>
              ids.has(e.id) && !locked.has(e.layer) ? scaleEntity(e, pt, scaleFactor) : e
            )
          );
          logCmd(`Escala aplicada: ×${scaleFactor} (${ids.size} entidade(s)).`);
          break;
        }

        case 'mirror': {
          const ids = new Set(tab.selectedIds);
          if (ids.size === 0) {
            flashStatus('Selecione primeiro as entidades para espelhar.');
            return;
          }
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const clones = tab.doc.entities
              .filter((e) => ids.has(e.id))
              .map((e) => mirrorEntity(duplicateEntity(e), draftPoints[0], pt));
            commitEntities((prev) => [...prev, ...clones]);
            logCmd(`${clones.length} entidade(s) espelhada(s).`);
            setDraftPoints([]);
          }
          break;
        }

        case 'offset': {
          if (pendingOffsetId) {
            const src = tab.doc.entities.find((e) => e.id === pendingOffsetId);
            if (src) {
              const copy = offsetEntity(src, offsetDist, pt);
              if (copy) {
                commitEntities((prev) => [...prev, copy]);
                logCmd(`Offset aplicado (${formatMeasure(offsetDist, tab.doc.units)}).`);
              } else {
                flashStatus('Distância inválida para offset nesta entidade.');
              }
            }
            setPendingOffsetId(null);
          }
          break;
        }

        case 'xline': {
          if (xlineMode === 'horizontal' || xlineMode === 'vertical') {
            const span = tab.doc.units === 'm' ? 80 : 1200;
            commitEntities((prev) => [...prev, buildXLineEntity(pt, pt, xlineMode, tab.activeLayer, span)]);
            logCmd(`Linha auxiliar ${xlineMode === 'horizontal' ? 'horizontal' : 'vertical'} criada.`);
          } else if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const span = tab.doc.units === 'm' ? 80 : 1200;
            commitEntities((prev) => [...prev, buildXLineEntity(draftPoints[0], pt, 'free', tab.activeLayer, span)]);
            logCmd('Linha auxiliar inclinada criada.');
            setDraftPoints([]);
          }
          break;
        }

        case 'revcloud': {
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            const cloud = buildRevcloudEntity(draftPoints[0], pt, revcloudChord, tab.activeLayer);
            commitEntities((prev) => [...prev, cloud]);
            logCmd('Nuvem de revisão criada.');
            setDraftPoints([]);
          }
          break;
        }

        case 'leader': {
          if (draftPoints.length === 0) {
            setDraftPoints([pt]);
          } else {
            setLeaderModal({
              arrow: draftPoints[0],
              bend: pt,
              value: '',
              height: tab.doc.units === 'm' ? 0.24 : 5,
            });
            setDraftPoints([]);
          }
          break;
        }

        case 'align': {
          const ids = new Set(tab.selectedIds);
          if (ids.size === 0) {
            flashStatus('Selecione primeiro as entidades para alinhar.');
            return;
          }
          if (draftPoints.length < 3) {
            setDraftPoints((prev) => [...prev, pt]);
            const msgs = ['Clique na origem 2', 'Clique no destino 1', 'Clique no destino 2'];
            logCmd(`Alinhar (${draftPoints.length + 1}/4): ${msgs[draftPoints.length]}`);
          } else {
            const [sA, sB, dA] = draftPoints;
            const locked = new Set(tab.doc.layers.filter((l) => l.locked).map((l) => l.name));
            commitEntities((prev) =>
              prev.map((e) =>
                ids.has(e.id) && !locked.has(e.layer)
                  ? alignEntity(e, sA, sB, dA, pt, translateEntity, rotateEntity)
                  : e
              )
            );
            logCmd(`Alinhamento de ${ids.size} entidade(s) concluído.`);
            setDraftPoints([]);
          }
          break;
        }

        case 'block': {
          if (!pendingBlock) {
            setShowBlockModal(true);
            return;
          }
          const created = instantiateBlock(
            pendingBlock.block,
            pt,
            tab.activeLayer,
            tab.doc.units,
            pendingBlock.scale,
            pendingBlock.rotation
          );
          commitEntities((prev) => [...prev, ...created]);
          logCmd(`Bloco "${pendingBlock.block.name}" inserido (${created.length} entidades).`);
          break;
        }

        case 'table': {
          if (!pendingTable) {
            setShowTableModal(true);
            return;
          }
          const created = buildTableEntities(pt, pendingTable, tab.activeLayer);
          commitEntities((prev) => [...prev, ...created]);
          logCmd(`Tabela "${pendingTable.title || 'Sem título'}" inserida.`);
          setPendingTable(null);
          setActiveTool('select');
          break;
        }

        case 'stair': {
          if (!pendingStair) {
            setShowStairModal(true);
            return;
          }
          const created = buildStairEntities(pt, pendingStair, tab.activeLayer);
          commitEntities((prev) => [...prev, ...created]);
          logCmd(`Escada paramétrica inserida (${pendingStair.steps} degraus).`);
          setPendingStair(null);
          setActiveTool('select');
          break;
        }

        case 'mline': {
          setDraftPoints((prev) => [...prev, pt]);
          break;
        }

        case 'angle_dim': {
          if (draftPoints.length < 2) {
            setDraftPoints((prev) => [...prev, pt]);
          } else {
            const [v, r1] = draftPoints;
            const created = buildAngularDimensionEntities(v, r1, pt, tab.doc.units, tab.activeLayer);
            commitEntities((prev) => [...prev, ...created]);
            logCmd('Cota angular inserida.');
            setDraftPoints([]);
          }
          break;
        }

        default:
          break;
      }
    },
    [
      activeTool,
      draftPoints,
      polygonSides,
      scaleFactor,
      pendingOffsetId,
      offsetDist,
      xlineMode,
      revcloudChord,
      pendingBlock,
      pendingTable,
      pendingStair,
      commitEntities,
      setSelectedIds,
      logCmd,
      flashStatus,
    ]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.code === 'Space' && !inInput) spaceHeldRef.current = true;

      if ((e.ctrlKey || e.metaKey) && !inInput) {
        const key = e.key.toLowerCase();
        if (key === 'z') {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
          return;
        }
        if (key === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
        if (key === 'a') {
          e.preventDefault();
          const visIds = currentTabRef.current.doc.entities
            .filter((ent) => visibleLayerNames.has(ent.layer))
            .map((ent) => ent.id);
          setSelectedIds(new Set(visIds));
          logCmd(`${visIds.length} entidade(s) visível(eis) selecionada(s).`);
          return;
        }
        if (key === 'c') {
          const sel = currentTabRef.current.doc.entities.filter((ent) =>
            currentTabRef.current.selectedIds.includes(ent.id)
          );
          if (sel.length > 0) {
            setClipboard(sel);
            logCmd(`${sel.length} entidade(s) copiada(s) para a área de transferência.`);
          }
          return;
        }
        if (key === 'v') {
          if (clipboard.length > 0) {
            e.preventDefault();
            const shift = currentTabRef.current.doc.units === 'm' ? 0.5 : 10;
            const clones = clipboard.map((ent) => translateEntity(duplicateEntity(ent), shift, shift));
            commitEntities((prev) => [...prev, ...clones]);
            setSelectedIds(new Set(clones.map((c) => c.id)));
            logCmd(`${clones.length} entidade(s) colada(s).`);
          }
          return;
        }
        if (key === 'd') {
          const sel = currentTabRef.current.doc.entities.filter((ent) =>
            currentTabRef.current.selectedIds.includes(ent.id)
          );
          if (sel.length > 0) {
            e.preventDefault();
            const shift = currentTabRef.current.doc.units === 'm' ? 0.4 : 8;
            const clones = sel.map((ent) => translateEntity(duplicateEntity(ent), shift, -shift));
            commitEntities((prev) => [...prev, ...clones]);
            setSelectedIds(new Set(clones.map((c) => c.id)));
            logCmd(`${clones.length} entidade(s) duplicada(s).`);
          }
          return;
        }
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
      if (e.key === 'F10') {
        e.preventDefault();
        setPolarTracking((v) => !v);
        return;
      }
      if (e.key === 'F12') {
        e.preventDefault();
        setDynMode((v) => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowFindModal(true);
        return;
      }

      if (inInput) return;

      if (e.key === 'Escape') {
        if (['polyline', 'spline', 'hatch', 'area', 'mline'].includes(activeTool) && draftPoints.length >= 2) {
          finishMultiPoint(false);
        } else {
          setDraftPoints([]);
          setPendingOffsetId(null);
          setPendingFirstLineId(null);
          setSelectionBox(null);
          setActiveTool('select');
        }
        return;
      }
      if (e.key === 'Enter' && ['polyline', 'spline', 'hatch', 'area', 'mline'].includes(activeTool)) {
        finishMultiPoint(activeTool === 'hatch');
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.size > 0) {
        e.preventDefault();
        deleteSelected();
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'c' && activeTool === 'polyline' && draftPoints.length >= 3) {
        finishMultiPoint(true);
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
      else if (k === 'o') switchTool('offset');
      else if (k === 'f') switchTool('fillet');
      else if (k === 'x') handleExplode();
      else if (k === 'j') handleJoin();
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
    clipboard,
    visibleLayerNames,
    handleUndo,
    handleRedo,
    finishMultiPoint,
    deleteSelected,
    handleExplode,
    handleJoin,
    switchTool,
    zoomExtents,
    commitEntities,
    setSelectedIds,
    logCmd,
  ]);

  const tryMinimapClick = (sx: number, sy: number): boolean => {
    if (!showMinimap || doc.entities.length === 0 || canvasSize.width <= 420 || canvasSize.height <= 260) {
      return false;
    }
    const mw = MINIMAP_RECT.w;
    const mh = MINIMAP_RECT.h;
    const mx = canvasSize.width - mw - MINIMAP_RECT.padRight;
    const my = showRulers ? 22 : MINIMAP_RECT.padTop;
    if (sx < mx || sx > mx + mw || sy < my || sy > my + mh) return false;
    const ext = computeExtents(doc.entities);
    if (!ext) return false;
    const ew = Math.max(ext.maxX - ext.minX, 1);
    const eh = Math.max(ext.maxY - ext.minY, 1);
    const mz = Math.min((mw * 0.86) / ew, (mh * 0.86) / eh);
    const cx = (ext.minX + ext.maxX) / 2;
    const cy = (ext.minY + ext.maxY) / 2;
    const targetX = cx + (sx - (mx + mw / 2)) / mz;
    const targetY = cy - (sy - (my + mh / 2)) / mz;
    setViewport((vp) => ({ ...vp, centerX: targetX, centerY: targetY }));
    return true;
  };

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
    let snap = findSnapCandidate(wPt, doc.entities, visibleLayerNames, snapTolWorld, {
      osnap,
      gridSnap,
      gridStep,
    });
    if (osnap) {
      const inter = findNearbyIntersection(wPt, doc.entities, visibleLayerNames, snapTolWorld);
      if (inter) {
        if (!snap || snap.kind === 'grid' || snap.kind === 'nearest' || dist2D(wPt, inter.point) < dist2D(wPt, snap.point)) {
          snap = { point: inter.point, kind: 'intersection', entityId: inter.entityId };
        }
      }
    }
    setSnapCandidate(snap);
    const targetPt = snap?.point ?? wPt;

    if (gripDragRef.current) {
      const { entityId, gripKey } = gripDragRef.current;
      updateCurrentTab((t) => ({
        ...t,
        doc: {
          ...t.doc,
          entities: t.doc.entities.map((ent) =>
            ent.id === entityId ? moveEntityGrip(ent, gripKey, targetPt) : ent
          ),
        },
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

    if (['select', 'erase', 'offset', 'fillet', 'chamfer', 'trim', 'extend', 'break', 'divide', 'radius_dim', 'matchprop'].includes(activeTool)) {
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

    if (e.button === 0 && tryMinimapClick(sx, sy)) return;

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
      if (['polyline', 'spline', 'hatch', 'area'].includes(activeTool) && draftPoints.length >= 2) {
        finishMultiPoint(activeTool === 'hatch');
      } else {
        setDraftPoints([]);
        setPendingOffsetId(null);
        setPendingFirstLineId(null);
      }
      return;
    }

    const wPt = screenToWorld(sx, sy, viewport, canvasSize.width, canvasSize.height);
    const tol = 9 / Math.max(viewport.zoom, 1e-6);
    const locked = new Set(doc.layers.filter((l) => l.locked).map((l) => l.name));

    const findHit = (): CadEntity | null => {
      for (let i = doc.entities.length - 1; i >= 0; i -= 1) {
        const ent = doc.entities[i];
        if (!visibleLayerNames.has(ent.layer)) continue;
        if (hitTestEntity(ent, wPt, tol)) return ent;
      }
      return null;
    };

    // Grip drag in select mode
    if (activeTool === 'select' && selectedIds.size > 0 && selectedIds.size <= 6) {
      for (const ent of doc.entities) {
        if (!selectedIds.has(ent.id) || locked.has(ent.layer)) continue;
        for (const grip of getEntityGrips(ent)) {
          const gp = worldToScreen(grip.point, viewport, canvasSize.width, canvasSize.height);
          if (Math.hypot(gp.x - sx, gp.y - sy) <= 8) {
            gripDragRef.current = { entityId: ent.id, gripKey: grip.key, snapshot: doc.entities };
            return;
          }
        }
      }
    }

    if (activeTool === 'select') {
      const hit = findHit();
      if (hit) {
        setSelectedIds((prev) => {
          const next = new Set(e.shiftKey ? prev : []);
          if (e.shiftKey && prev.has(hit.id)) next.delete(hit.id);
          else next.add(hit.id);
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
      const hit = findHit();
      if (hit && !locked.has(hit.layer)) {
        commitEntities((prev) => prev.filter((x) => x.id !== hit.id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(hit.id);
          return next;
        });
        logCmd(`${entityTypeLabelPt(hit.type)} apagado(a).`);
      }
      return;
    }

    if (activeTool === 'offset') {
      if (!pendingOffsetId) {
        const hit = findHit();
        if (hit && ['LINE', 'CIRCLE', 'ARC', 'RECT', 'POLYLINE'].includes(hit.type)) {
          setPendingOffsetId(hit.id);
          setSelectedIds(new Set([hit.id]));
          logCmd('Offset: clique no lado desejado para criar a paralela.');
        } else {
          flashStatus('Clique em uma linha, arco, círculo, retângulo ou polilinha.');
        }
      } else {
        handleCanvasPoint(effectiveCursor);
      }
      return;
    }

    if (activeTool === 'fillet' || activeTool === 'chamfer') {
      const hit = findHit();
      if (!hit || hit.type !== 'LINE' || locked.has(hit.layer)) {
        flashStatus('Selecione linhas desbloqueadas para aplicar Fillet/Chamfer.');
        return;
      }
      if (!pendingFirstLineId) {
        setPendingFirstLineId(hit.id);
        setSelectedIds(new Set([hit.id]));
        logCmd(`${activeTool === 'fillet' ? 'Fillet' : 'Chamfer'}: agora clique na 2ª linha.`);
      } else if (hit.id !== pendingFirstLineId) {
        const l1 = doc.entities.find((x): x is CadLineEntity => x.id === pendingFirstLineId && x.type === 'LINE');
        if (l1) {
          if (activeTool === 'fillet') {
            const res = filletTwoLines(l1, hit, filletRadius);
            if (res) {
              commitEntities((prev) => {
                const updated = prev.map((x) =>
                  x.id === l1.id ? res.line1 : x.id === hit.id ? res.line2 : x
                );
                return res.arc ? [...updated, res.arc] : updated;
              });
              logCmd(`Fillet aplicado (R=${filletRadius}).`);
            } else {
              flashStatus('Não foi possível aplicar Fillet com este raio nas linhas escolhidas.');
            }
          } else {
            const res = chamferTwoLines(l1, hit, chamferDist);
            if (res) {
              commitEntities((prev) => [
                ...prev.map((x) => (x.id === l1.id ? res.line1 : x.id === hit.id ? res.line2 : x)),
                res.bevel,
              ]);
              logCmd(`Chanfro aplicado (d=${chamferDist}).`);
            } else {
              flashStatus('Distância de chanfro maior que uma das linhas.');
            }
          }
        }
        setPendingFirstLineId(null);
        setSelectedIds(new Set());
      }
      return;
    }

    if (activeTool === 'trim') {
      const hit = findHit();
      if (!hit || locked.has(hit.layer)) return;
      const res = trimEntityAtPoint(hit, wPt, doc.entities, visibleLayerNames);
      if (res) {
        commitEntities((prev) => [...prev.filter((x) => x.id !== hit.id), ...res]);
        logCmd(`Trecho aparado (${res.length} segmento(s) restante(s)).`);
      } else {
        flashStatus('Nenhuma interseção encontrada para aparar esta entidade.');
      }
      return;
    }

    if (activeTool === 'extend') {
      const hit = findHit();
      if (!hit || hit.type !== 'LINE' || locked.has(hit.layer)) {
        flashStatus('Clique próximo à extremidade de uma linha para estender.');
        return;
      }
      const next = extendLineAtPoint(hit, wPt, doc.entities, visibleLayerNames);
      if (next) {
        commitEntities((prev) => prev.map((x) => (x.id === hit.id ? next : x)));
        logCmd('Linha estendida até o limite mais próximo.');
      } else {
        flashStatus('Nenhuma borda de destino encontrada nesta direção.');
      }
      return;
    }

    if (activeTool === 'break') {
      const hit = findHit();
      if (!hit || locked.has(hit.layer)) return;
      const parts = breakEntityAtPoint(hit, wPt);
      if (parts) {
        commitEntities((prev) => [...prev.filter((x) => x.id !== hit.id), ...parts]);
        logCmd('Entidade quebrada em 2 segmentos.');
      } else {
        flashStatus('Break funciona em linhas ou polilinhas abertas.');
      }
      return;
    }

    if (activeTool === 'divide') {
      const hit = findHit();
      if (!hit) return;
      const pts = divideEntity(hit, divideCount, activeLayer);
      if (pts && pts.length > 0) {
        commitEntities((prev) => [...prev, ...pts]);
        logCmd(`Dividido em ${divideCount} partes (${pts.length} ponto(s) inserido(s)).`);
      } else {
        flashStatus('Clique em uma linha, arco, círculo ou polilinha.');
      }
      return;
    }

    if (activeTool === 'radius_dim') {
      const hit = findHit();
      if (!hit || (hit.type !== 'CIRCLE' && hit.type !== 'ARC')) {
        flashStatus('Clique em um círculo ou arco para cotar raio/diâmetro.');
        return;
      }
      const created = buildRadiusDimensionEntities(hit, wPt, radiusDimMode, doc.units, activeLayer);
      if (created) {
        commitEntities((prev) => [...prev, ...created]);
        logCmd(`Cota de ${radiusDimMode === 'diameter' ? 'diâmetro' : 'raio'} adicionada.`);
      }
      return;
    }

    if (activeTool === 'matchprop') {
      const hit = findHit();
      if (!hit) return;
      if (!matchPropSample) {
        setMatchPropSample({
          layer: hit.layer,
          color: hit.color,
          aci: hit.aci,
          lineType: hit.lineType,
          lineWeight: hit.lineWeight,
        });
        logCmd(`Propriedades copiadas da camada "${hit.layer}". Clique nos destinos.`);
      } else if (!locked.has(hit.layer)) {
        commitEntities((prev) =>
          prev.map((x) => (x.id === hit.id ? ({ ...x, ...matchPropSample } as CadEntity) : x))
        );
        logCmd(`Propriedades aplicadas em ${entityTypeLabelPt(hit.type)}.`);
      }
      return;
    }

    handleCanvasPoint(effectiveCursor);
  };

  const handleMouseUp = () => {
    panStateRef.current = null;

    if (gripDragRef.current) {
      const snap = gripDragRef.current.snapshot;
      updateCurrentTab((t) => ({
        ...t,
        undoStack: [...t.undoStack.slice(-(MAX_UNDO - 1)), snap],
        redoStack: [],
      }));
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

  const applyZoomFactor = (factor: number) => {
    setViewport((prev) => ({
      ...prev,
      zoom: Math.max(0.005, Math.min(5000, prev.zoom * factor)),
    }));
  };

  const executeSingleCommand = (raw: string) => {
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

    // Direct Distance Entry (e.g. typing "4.5" while drawing projects distance along cursor direction)
    const distMatch = raw.match(/^(\d+(?:\.\d+)?)$/);
    if (
      distMatch &&
      draftPoints.length > 0 &&
      ['line', 'polyline', 'circle', 'move', 'copy'].includes(activeTool)
    ) {
      const distVal = Number(distMatch[1]);
      const base = draftPoints[draftPoints.length - 1];
      const dx = effectiveCursor.x - base.x;
      const dy = effectiveCursor.y - base.y;
      const len = Math.hypot(dx, dy);
      const ux = len > 1e-6 ? dx / len : 1;
      const uy = len > 1e-6 ? dy / len : 0;
      handleCanvasPoint({ x: base.x + ux * distVal, y: base.y + uy * distVal });
      return;
    }

    const cmd = raw.toUpperCase();
    switch (cmd) {
      case 'L': case 'LINE': case 'LINHA': switchTool('line'); break;
      case 'PL': case 'PLINE': case 'POLILINHA': switchTool('polyline'); break;
      case 'REC': case 'RECT': case 'RETANGULO': switchTool('rect'); break;
      case 'POL': case 'POLYGON': case 'POLIGONO': switchTool('polygon'); break;
      case 'C': case 'CIRCLE': case 'CIRCULO':
        if (activeTool === 'polyline' && draftPoints.length >= 3) finishMultiPoint(true);
        else switchTool('circle');
        break;
      case 'A': case 'ARC': case 'ARCO': switchTool('arc'); break;
      case 'EL': case 'ELLIPSE': case 'ELIPSE': switchTool('ellipse'); break;
      case 'SPL': case 'SPLINE': switchTool('spline'); break;
      case 'H': case 'HATCH': case 'HACHURA': switchTool('hatch'); break;
      case 'REV': case 'REVCLOUD': switchTool('revcloud'); break;
      case 'LE': case 'LEADER': case 'CHAMADA': switchTool('leader'); break;
      case 'XL': case 'XLINE': switchTool('xline'); break;
      case 'TB': case 'TABLE': case 'TABELA': switchTool('table'); break;
      case 'T': case 'TEXT': case 'TEXTO': switchTool('text'); break;
      case 'DIM': case 'COTA': switchTool('dimension'); break;
      case 'DRA': case 'RAD': case 'RAIO': switchTool('radius_dim'); break;
      case 'QDIM': case 'ADIM': handleAutoDim(); break;
      case 'CM': case 'CENTERMARK': case 'CENTRO': handleCenterMark(); break;
      case 'PT': case 'POINT': switchTool('point'); break;
      case 'I': case 'BLOCK': case 'BLOCO': switchTool('block'); break;
      case 'M': case 'DIST': case 'MEDIR': switchTool('measure'); break;
      case 'AREA': switchTool('area'); break;
      case 'MV': case 'MOVE': case 'MOVER': switchTool('move'); break;
      case 'CO': case 'COPY': case 'COPIAR': switchTool('copy'); break;
      case 'RO': case 'ROTATE': case 'ROTACIONAR': switchTool('rotate'); break;
      case 'SC': case 'SCALE': case 'ESCALA': switchTool('scale'); break;
      case 'MI': case 'MIRROR': case 'ESPELHAR': switchTool('mirror'); break;
      case 'AL': case 'ALIGN': case 'ALINHAR': switchTool('align'); break;
      case 'O': case 'OFFSET': switchTool('offset'); break;
      case 'F': case 'FILLET': switchTool('fillet'); break;
      case 'CHA': case 'CHAMFER': case 'CHANFRO': switchTool('chamfer'); break;
      case 'TR': case 'TRIM': case 'APARAR': switchTool('trim'); break;
      case 'EX': case 'EXTEND': case 'ESTENDER': switchTool('extend'); break;
      case 'BR': case 'BREAK': case 'QUEBRAR': switchTool('break'); break;
      case 'DIV': case 'DIVIDE': case 'DIVIDIR': switchTool('divide'); break;
      case 'MA': case 'MATCHPROP': switchTool('matchprop'); break;
      case 'AR': case 'ARRAY': case 'MATRIZ': switchTool('array'); break;
      case 'X': case 'EXPLODE': case 'EXPLODIR': handleExplode(); break;
      case 'J': case 'JOIN': case 'UNIR': handleJoin(); break;
      case 'FRONT': case 'FRENTE': handleReorder('front'); break;
      case 'BACK': case 'TRAS': handleReorder('back'); break;
      case 'WB': case 'WBLOCK': handleWblockExport(); break;
      case 'QS': case 'QSELECT': case 'FILTRO': setShowQuickSelectModal(true); break;
      case 'EIXOS': case 'GRIDGEN': setShowGridModal(true); break;
      case 'LAYISO': case 'ISOLAR': handleLayerIsolate(); break;
      case 'LAYUNISO': case 'LAYON': handleLayerUnisolate(); break;
      case 'VIEW': case 'VISTA': saveNamedView(); break;
      case 'SS': case 'SELECTSIMILAR': {
        if (selectedEntities.length === 0) {
          logCmd('Selecione ao menos 1 entidade para usar Select Similar.');
        } else {
          const ref = selectedEntities[0];
          const matches = doc.entities
            .filter((ent) => ent.type === ref.type && ent.layer === ref.layer && visibleLayerNames.has(ent.layer))
            .map((ent) => ent.id);
          setSelectedIds(new Set(matches));
          logCmd(`Select Similar: ${matches.length} entidade(s) (${ref.type} em ${ref.layer}).`);
        }
        break;
      }
      case 'PURGE': case 'AUDIT': {
        const res = purgeAndAuditDocument(doc);
        updateCurrentTab((t) => ({
          ...t,
          undoStack: [...t.undoStack.slice(-(MAX_UNDO - 1)), t.doc.entities],
          redoStack: [],
          doc: { ...t.doc, entities: res.entities, layers: res.layers },
        }));
        logCmd(
          `Purge/Auditoria: ${res.removedDegenerate} nula(s), ${res.removedDuplicates} duplicata(s), ${res.removedLayers} camada(s) vazia(s) removida(s).`
        );
        break;
      }
      case 'BOM': case 'QUANTITATIVO': setShowTakeoffModal(true); break;
      case 'ML': case 'MLINE': case 'PAREDE': switchTool('mline'); break;
      case 'DAN': case 'ANGULO': switchTool('angle_dim'); break;
      case 'ST': case 'STAIR': case 'ESCADA': switchTool('stair'); break;
      case 'FIND': case 'BUSCAR': setShowFindModal(true); break;
      case 'DYN': setDynMode((v) => !v); break;
      case 'ZS': {
        const ext = computeExtents(selectedEntities);
        if (ext) {
          setViewport(fitViewportToBounds(ext, Math.max(canvasSizeRef.current.width, 200), Math.max(canvasSizeRef.current.height, 200), doc.units));
          logCmd('Zoom enquadrado na seleção.');
        } else {
          logCmd('Nenhuma entidade selecionada para ZS.');
        }
        break;
      }
      case 'CLRXL': {
        const removed = doc.entities.filter((ent) => ent.lineType === 'DASHED' && ent.color === '#38bdf8' && ent.lineWeight === 0.13).length;
        commitEntities((prev) =>
          prev.filter((ent) => !(ent.lineType === 'DASHED' && ent.color === '#38bdf8' && ent.lineWeight === 0.13))
        );
        logCmd(`${removed} linha(s) auxiliar(es) XLine removida(s).`);
        break;
      }
      case 'E': case 'ERASE': case 'APAGAR':
        if (selectedIds.size > 0) deleteSelected();
        else switchTool('erase');
        break;
      case 'Z': case 'ZOOM': case 'EXTENTS': zoomExtents(); break;
      case 'LIST':
        if (selectedEntities.length === 0) logCmd('Nenhuma entidade selecionada.');
        else {
          logCmd(
            `LIST: ${selectedEntities.length} entidade(s) · Comprimento total=${formatMeasure(multiTotals.length, doc.units)} · Área total=${formatArea(multiTotals.area, doc.units)}`
          );
        }
        break;
      case 'PLOT': case 'PRINT': case 'IMPRIMIR': setShowPlotModal(true); break;
      case '3D': case 'ORBIT': case 'ORBITA': case 'ISO': case 'QUAD': case 'ANGULOS': case 'VISTAS':
        setShowMultiViewModal(true);
        break;
      case 'GRID': case 'GRADE': setShowGrid((v) => !v); break;
      case 'ORTHO': case 'ORTO': setOrtho((v) => !v); break;
      case 'POLAR': setPolarTracking((v) => !v); break;
      case 'OSNAP': case 'SNAP': setOsnap((v) => !v); break;
      case 'RULERS': case 'REGUAS': setShowRulers((v) => !v); break;
      case 'MINIMAP': case 'MINIMAPA': setShowMinimap((v) => !v); break;
      case 'CTB': setMonochrome((v) => !v); break;
      case 'LAYER': case 'CAMADAS': setInspectorTab('layers'); break;
      case 'UNDO': case 'U': handleUndo(); break;
      case 'REDO': handleRedo(); break;
      case 'CLEAR': case 'LIMPAR': setCmdHistory([]); break;
      case 'HELP': case 'AJUDA':
        logCmd('Desenho: L, PL, REC, POL, C, A, EL, SPL, H, REV, LE, XL, TB, ST, ML, EIXOS, T, DIM, DRA, DAN, QDIM, CM, PT, I | Medida: M, AREA | Modificar: MV, CO, RO, SC, MI, AL, O, F, CHA, TR, EX, BR, DIV, MA, AR, X, J, FRONT, BACK, E | Gestão: 3D/ORBIT/QUAD, QS, SS, FIND, LAYISO, LAYUNISO, VIEW, WB, BOM, PURGE, LIST, PLOT, Z, ZS, CLRXL, DYN, GRID, ORTHO, POLAR, OSNAP, CTB | Lote: separe com ";"');
        break;
      default:
        logCmd(`Comando desconhecido: "${raw}". Digite HELP para listar.`);
    }
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cmdInput.trim();
    if (!raw) {
      if (['polyline', 'spline', 'hatch', 'area', 'mline'].includes(activeTool) && draftPoints.length >= 2) {
        finishMultiPoint(activeTool === 'hatch');
      }
      return;
    }
    setCmdInput('');
    logCmd(`> ${raw}`);
    const parts = raw.split(';').map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      executeSingleCommand(part);
    }
  };

  // Layer management
  const updateLayers = (updater: (layers: CadLayer[]) => CadLayer[]) => {
    updateCurrentTab((t) => ({
      ...t,
      doc: { ...t.doc, layers: updater(t.doc.layers) },
    }));
  };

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
    updateLayers((ls) => [...ls, next]);
    setActiveLayer(clean);
    setNewLayerName('');
  };

  const updateLayer = (id: string, patch: Partial<CadLayer>) => {
    updateLayers((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const commitRenameLayer = (layer: CadLayer) => {
    const clean = editingLayerValue.trim().toUpperCase();
    setEditingLayerId(null);
    if (!clean || clean === layer.name || layer.name === '0') return;
    if (doc.layers.some((l) => l.name === clean)) {
      flashStatus(`Camada "${clean}" já existe.`);
      return;
    }
    updateCurrentTab((t) => ({
      ...t,
      activeLayer: t.activeLayer === layer.name ? clean : t.activeLayer,
      doc: {
        ...t.doc,
        layers: t.doc.layers.map((l) => (l.id === layer.id ? { ...l, name: clean } : l)),
        entities: t.doc.entities.map((e) => (e.layer === layer.name ? { ...e, layer: clean } : e)),
      },
    }));
  };

  const deleteLayer = (layer: CadLayer) => {
    if (layer.name === '0' || doc.layers.length <= 1) {
      flashStatus('A camada padrão "0" não pode ser removida.');
      return;
    }
    commitEntities((prev) => prev.map((e) => (e.layer === layer.name ? { ...e, layer: '0' } : e)));
    updateLayers((ls) => ls.filter((l) => l.id !== layer.id));
    if (activeLayer === layer.name) setActiveLayer('0');
  };

  const allLocked = doc.layers.every((l) => l.locked);
  const toggleLockAllLayers = () => {
    updateLayers((ls) => ls.map((l) => ({ ...l, locked: !allLocked })));
  };

  const selectLayerEntities = (layerName: string) => {
    const ids = doc.entities.filter((e) => e.layer === layerName).map((e) => e.id);
    setSelectedIds(new Set(ids));
    setInspectorTab('props');
    logCmd(`${ids.length} entidade(s) da camada ${layerName} selecionada(s).`);
  };

  const updateSelectedEntities = (patch: Partial<CadEntity>) => {
    if (selectedIds.size === 0) return;
    commitEntities((prev) =>
      prev.map((e) => (selectedIds.has(e.id) ? ({ ...e, ...patch } as CadEntity) : e))
    );
  };

  // Exports
  const handleExportDxf = () => {
    setShowExportMenu(false);
    triggerDownload(exportToDxf(doc), `${doc.name}.dxf`, 'application/dxf');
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
    triggerDownload(exportToSvg(doc, isLightCanvas), `${doc.name}.svg`, 'image/svg+xml');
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
    logCmd(`Backup salvo: ${doc.name}.cad.json`);
  };

  const uiSurface = isLightCanvas
    ? 'bg-slate-100 text-slate-900 border-slate-300'
    : 'bg-[#141a24] text-slate-100 border-white/10';
  const uiPanel = isLightCanvas
    ? 'bg-white text-slate-800 border-slate-300'
    : 'bg-[#101620] text-slate-200 border-white/10';
  const uiMuted = isLightCanvas ? 'text-slate-500' : 'text-slate-400';

  const arrayDefaultCenter = useMemo(() => {
    const ext = computeExtents(selectedEntities);
    return ext ? { x: (ext.minX + ext.maxX) / 2, y: (ext.minY + ext.maxY) / 2 } : { x: 0, y: 0 };
  }, [selectedEntities]);

  const showContextStrip = [
    'polygon',
    'hatch',
    'offset',
    'fillet',
    'chamfer',
    'scale',
    'xline',
    'revcloud',
    'divide',
    'radius_dim',
    'matchprop',
    'align',
    'block',
    'table',
    'stair',
    'mline',
  ].includes(activeTool);

  const zoomPercent = useMemo(() => {
    const base = doc.units === 'm' ? 50 : 3;
    return Math.round((viewport.zoom / base) * 100);
  }, [viewport.zoom, doc.units]);

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden select-none text-xs ${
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
      <div className={`flex items-center gap-1.5 px-2.5 py-1.5 border-b shrink-0 overflow-x-auto ${uiSurface}`}>
        <div className="flex items-center gap-2 pr-2 border-r border-white/10 shrink-0">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-sky-500/20 text-sky-400 border border-sky-400/30 font-mono text-[10px] font-bold">
            CAD
          </div>
          <div className="leading-tight">
            <div className="font-semibold text-[11px] truncate max-w-[140px] whitespace-nowrap">
              CAD Studio Pro
            </div>
            <div className={`text-[9.5px] font-mono whitespace-nowrap ${uiMuted}`}>
              {doc.format} · {doc.units}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 whitespace-nowrap shrink-0"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          Abrir
        </button>

        <button
          type="button"
          onClick={() => openDocInNewTab(createBlankDocument(`Projeto_${tabs.length + 1}`, doc.units))}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Nova aba em branco"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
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
            className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap ${
              isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
            Modelos
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {showSamplesMenu && (
            <div className="absolute left-0 top-full mt-1 z-30 w-64 rounded border border-white/15 bg-[#121822] text-slate-100 shadow-xl py-1">
              {CAD_SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => loadSample(s.id)}
                  className="w-full text-left px-3 py-1.5 hover:bg-sky-500/20 flex flex-col"
                >
                  <span className="font-medium text-[11px]">{s.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="h-5 w-px bg-white/10 mx-0.5 shrink-0" />

        {/* Undo / Redo */}
        <button
          type="button"
          disabled={undoStack.length === 0}
          onClick={handleUndo}
          className="p-1.5 rounded hover:bg-white/10 disabled:opacity-30 shrink-0"
          title="Desfazer (Ctrl+Z)"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={redoStack.length === 0}
          onClick={handleRedo}
          className="p-1.5 rounded hover:bg-white/10 disabled:opacity-30 shrink-0"
          title="Refazer (Ctrl+Y)"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <div className="h-5 w-px bg-white/10 mx-0.5 shrink-0" />

        {/* Quick Modify Actions */}
        <button
          type="button"
          onClick={handleExplode}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Explodir entidade composta em linhas/textos (X)"
        >
          <Ungroup className="h-3.5 w-3.5" />
          Explodir
        </button>
        <button
          type="button"
          onClick={handleJoin}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Unir linhas conectadas em polilinha (J)"
        >
          <Merge className="h-3.5 w-3.5" />
          Unir
        </button>
        <button
          type="button"
          onClick={() => switchTool('array')}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Matriz retangular ou polar (AR)"
        >
          <Grid2X2 className="h-3.5 w-3.5" />
          Matriz
        </button>
        <button
          type="button"
          onClick={() => setShowBlockModal(true)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Biblioteca de blocos CAD e símbolos personalizados (I)"
        >
          <Blocks className="h-3.5 w-3.5 text-sky-400" />
          Blocos
        </button>
        <button
          type="button"
          onClick={() => setShowTableModal(true)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Inserir tabela técnica / quadro (TB)"
        >
          <Table2 className="h-3.5 w-3.5" />
          Tabela
        </button>
        <button
          type="button"
          onClick={() => setShowTakeoffModal(true)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Quantitativo / BOM por camada e Purge/Auditoria (BOM)"
        >
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          BOM
        </button>
        <button
          type="button"
          onClick={() => setShowFindModal(true)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Buscar e substituir textos (Ctrl+F / FIND)"
        >
          <Search className="h-3.5 w-3.5" />
          Localizar
        </button>
        <button
          type="button"
          onClick={() => setShowQuickSelectModal(true)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Seleção rápida por tipo, camada, cor e comprimento (QS / QSELECT)"
        >
          <Filter className="h-3.5 w-3.5 text-sky-400" />
          Filtro
        </button>
        <button
          type="button"
          onClick={() => setShowGridModal(true)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Gerador de eixos estruturais com bolhas (EIXOS / GRIDGEN)"
        >
          <Grid3X3 className="h-3.5 w-3.5 text-rose-400" />
          Eixos
        </button>
        <button
          type="button"
          onClick={handleCenterMark}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Marca de centro automática em círculos/arcos/elipses (CM)"
        >
          <Target className="h-3.5 w-3.5 text-amber-400" />
          Centro
        </button>
        <button
          type="button"
          onClick={handleAutoDim}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Cota rápida automática das entidades selecionadas (QDIM)"
        >
          <Ruler className="h-3.5 w-3.5 text-cyan-400" />
          QDim
        </button>

        <div className="flex-1 min-w-[8px]" />

        {/* Active Layer quick picker */}
        <select
          value={activeLayer}
          onChange={(e) => setActiveLayer(e.target.value)}
          className={`px-2 py-1 rounded border text-[11px] font-mono shrink-0 max-w-[130px] focus:outline-none focus:border-sky-400 ${
            isLightCanvas
              ? 'bg-white border-slate-300 text-slate-900'
              : 'bg-[#0b0f15] border-white/10 text-slate-100'
          }`}
          title="Camada ativa de desenho"
        >
          {doc.layers.map((l) => (
            <option key={l.id} value={l.name}>
              {l.name}
            </option>
          ))}
        </select>

        {/* Units */}
        <select
          value={doc.units}
          onChange={(e) =>
            updateCurrentTab((t) => ({ ...t, doc: { ...t.doc, units: e.target.value as CadUnits } }))
          }
          className={`px-1.5 py-1 rounded border text-[11px] font-mono shrink-0 focus:outline-none focus:border-sky-400 ${
            isLightCanvas
              ? 'bg-white border-slate-300 text-slate-900'
              : 'bg-[#0b0f15] border-white/10 text-slate-100'
          }`}
          title="Unidade de medida do desenho"
        >
          {(Object.keys(CAD_UNIT_LABELS) as CadUnits[]).map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setIsLightCanvas((v) => !v)}
          className="p-1.5 rounded hover:bg-white/10 shrink-0"
          title="Alternar tema Blueprint / Papel técnico"
        >
          <SunMoon className="h-3.5 w-3.5" />
        </button>

        {/* Multi-Angle 3D / Quad Viewer button */}
        <button
          type="button"
          onClick={() => setShowMultiViewModal(true)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-sky-400/50 bg-sky-50 text-sky-700 hover:bg-sky-100' : 'border-sky-400/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
          }`}
          title="Visualizar projeto em vários ângulos: Órbita 3D, 4 Vistas e 4 ISO (3D / QUAD)"
        >
          <Box className="h-3.5 w-3.5" />
          Ângulos 3D
        </button>

        {/* ABNT Plot button */}
        <button
          type="button"
          onClick={() => setShowPlotModal(true)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap shrink-0 ${
            isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
          }`}
          title="Exportar prancha ABNT com carimbo técnico (PLOT)"
        >
          <Printer className="h-3.5 w-3.5 text-amber-400" />
          Prancha
        </button>

        {/* Export Menu */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowExportMenu((v) => !v);
              setShowSamplesMenu(false);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border whitespace-nowrap ${
              isLightCanvas ? 'border-slate-300 hover:bg-slate-200' : 'border-white/10 hover:bg-white/10'
            }`}
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            Exportar
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {showExportMenu && (
            <div className="absolute right-0 top-full mt-1 z-30 w-52 rounded border border-white/15 bg-[#121822] text-slate-100 shadow-xl py-1">
              <button type="button" onClick={handleExportDxf} className="w-full text-left px-3 py-1.5 hover:bg-sky-500/20">
                Exportar DXF (AutoCAD R2000)
              </button>
              {rawDwgBuffer && (
                <button
                  type="button"
                  onClick={() => void handleExportDwgToDxfLibreDwg()}
                  className="w-full text-left px-3 py-1.5 hover:bg-sky-500/20"
                >
                  Converter DWG → DXF (LibreDWG)
                </button>
              )}
              <button type="button" onClick={handleExportSvg} className="w-full text-left px-3 py-1.5 hover:bg-sky-500/20">
                Exportar SVG vetorial
              </button>
              <button type="button" onClick={handleExportPng} className="w-full text-left px-3 py-1.5 hover:bg-sky-500/20">
                Exportar imagem PNG
              </button>
              <button type="button" onClick={handleExportJson} className="w-full text-left px-3 py-1.5 hover:bg-sky-500/20">
                Salvar projeto (.cad.json)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Multi-Tab MDI Bar */}
      <div
        className={`flex items-center gap-0.5 px-1.5 py-0.5 border-b shrink-0 overflow-x-auto ${
          isLightCanvas ? 'bg-slate-200/80 border-slate-300' : 'bg-[#0b0f15] border-white/10'
        }`}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === currentTab.id;
          return (
            <div
              key={tab.id}
              onClick={() => {
                setActiveTabId(tab.id);
                setDraftPoints([]);
                setPendingOffsetId(null);
                setPendingFirstLineId(null);
              }}
              className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-t text-[11px] cursor-pointer whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? isLightCanvas
                    ? 'bg-white text-slate-900 border-sky-500 font-medium'
                    : 'bg-[#141a24] text-sky-300 border-sky-400 font-medium'
                  : isLightCanvas
                    ? 'text-slate-600 border-transparent hover:bg-white/60'
                    : 'text-slate-400 border-transparent hover:bg-white/5'
              }`}
            >
              <span className="truncate max-w-[160px]">{tab.doc.name}</span>
              <span className="text-[9.5px] font-mono opacity-60">{tab.doc.entities.length}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
                className="p-0.5 rounded opacity-50 hover:opacity-100 hover:bg-white/15"
                title="Fechar aba"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => openDocInNewTab(createBlankDocument(`Desenho_${tabs.length + 1}`, doc.units))}
          className={`p-1 rounded ml-0.5 shrink-0 ${
            isLightCanvas ? 'hover:bg-slate-300 text-slate-600' : 'hover:bg-white/10 text-slate-400'
          }`}
          title="Abrir nova aba em branco"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        {savedDraftDoc && savedDraftDoc.id !== doc.id && (
          <div className="ml-auto flex items-center gap-1.5 pl-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                openDocInNewTab(savedDraftDoc);
                setSavedDraftDoc(null);
                logCmd(`Rascunho restaurado: ${savedDraftDoc.name}`);
              }}
              className="px-2 py-0.5 rounded border border-sky-400/40 bg-sky-500/15 text-sky-300 text-[10px] hover:bg-sky-500/25 whitespace-nowrap"
            >
              Restaurar rascunho
            </button>
            <button
              type="button"
              onClick={() => {
                setSavedDraftDoc(null);
                try {
                  localStorage.removeItem(AUTOSAVE_KEY);
                } catch {
                  // ignore
                }
              }}
              className="p-0.5 rounded text-slate-500 hover:text-slate-300"
              title="Descartar rascunho salvo"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {/* Contextual Parameter Strip */}
      {showContextStrip && (
        <div
          className={`flex items-center gap-3 px-3 py-1 border-b shrink-0 text-[11px] overflow-x-auto ${
            isLightCanvas
              ? 'bg-sky-50 border-sky-200 text-slate-800'
              : 'bg-sky-950/35 border-sky-500/25 text-sky-100'
          }`}
        >
          <span className="font-mono text-[10px] uppercase tracking-wider text-sky-400 shrink-0">
            {activeTool}
          </span>
          {activeTool === 'polygon' && (
            <label className="flex items-center gap-1.5 shrink-0">
              <span>Lados:</span>
              <input
                type="number"
                min={3}
                max={32}
                value={polygonSides}
                onChange={(e) => setPolygonSides(Math.max(3, Math.min(32, Number(e.target.value) || 6)))}
                className="w-14 px-1.5 py-0.5 rounded bg-black/30 border border-white/15 font-mono tabular-nums"
              />
            </label>
          )}
          {activeTool === 'hatch' && (
            <>
              <label className="flex items-center gap-1.5 shrink-0">
                <span>Padrão:</span>
                <select
                  value={hatchPattern}
                  onChange={(e) => setHatchPattern(e.target.value as CadHatchPattern)}
                  className="px-1.5 py-0.5 rounded bg-[#0c121b] border border-white/15 text-slate-100"
                >
                  {HATCH_OPTIONS.map((h) => (
                    <option key={h.value} value={h.value}>
                      {h.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5 shrink-0">
                <span>Escala:</span>
                <input
                  type="number"
                  min={0.25}
                  max={6}
                  step={0.25}
                  value={hatchScale}
                  onChange={(e) => setHatchScale(Math.max(0.25, Number(e.target.value) || 1))}
                  className="w-16 px-1.5 py-0.5 rounded bg-black/30 border border-white/15 font-mono tabular-nums"
                />
              </label>
              <button
                type="button"
                onClick={handleHatchFromSelection}
                className="px-2 py-0.5 rounded bg-sky-500 text-slate-950 font-semibold hover:bg-sky-400 whitespace-nowrap shrink-0"
              >
                Aplicar na seleção
              </button>
            </>
          )}
          {activeTool === 'offset' && (
            <label className="flex items-center gap-1.5 shrink-0">
              <span>Distância ({doc.units}):</span>
              <input
                type="number"
                min={0.01}
                step="any"
                value={offsetDist}
                onChange={(e) => setOffsetDist(Math.max(0.01, Number(e.target.value) || 0.1))}
                className="w-20 px-1.5 py-0.5 rounded bg-black/30 border border-white/15 font-mono tabular-nums"
              />
              {pendingOffsetId && (
                <span className="text-sky-300 ml-2">→ Clique no lado desejado para confirmar</span>
              )}
            </label>
          )}
          {activeTool === 'fillet' && (
            <label className="flex items-center gap-1.5 shrink-0">
              <span>Raio ({doc.units}, 0 = canto vivo):</span>
              <input
                type="number"
                min={0}
                step="any"
                value={filletRadius}
                onChange={(e) => setFilletRadius(Math.max(0, Number(e.target.value) || 0))}
                className="w-20 px-1.5 py-0.5 rounded bg-black/30 border border-white/15 font-mono tabular-nums"
              />
              {pendingFirstLineId && <span className="text-sky-300 ml-2">→ Clique na 2ª linha</span>}
            </label>
          )}
          {activeTool === 'chamfer' && (
            <label className="flex items-center gap-1.5 shrink-0">
              <span>Chanfro ({doc.units}):</span>
              <input
                type="number"
                min={0.01}
                step="any"
                value={chamferDist}
                onChange={(e) => setChamferDist(Math.max(0.01, Number(e.target.value) || 0.1))}
                className="w-20 px-1.5 py-0.5 rounded bg-black/30 border border-white/15 font-mono tabular-nums"
              />
              {pendingFirstLineId && <span className="text-sky-300 ml-2">→ Clique na 2ª linha</span>}
            </label>
          )}
          {activeTool === 'scale' && (
            <label className="flex items-center gap-1.5 shrink-0">
              <span>Fator de escala:</span>
              <input
                type="number"
                min={0.05}
                max={20}
                step={0.1}
                value={scaleFactor}
                onChange={(e) => setScaleFactor(Math.max(0.05, Number(e.target.value) || 1))}
                className="w-20 px-1.5 py-0.5 rounded bg-black/30 border border-white/15 font-mono tabular-nums"
              />
              <span className="opacity-70">Clique no pivô para aplicar na seleção</span>
            </label>
          )}
          {activeTool === 'xline' && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span>Orientação:</span>
              {(['horizontal', 'vertical', 'free'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setXlineMode(m);
                    setDraftPoints([]);
                  }}
                  className={`px-2 py-0.5 rounded border text-[10.5px] ${
                    xlineMode === m ? 'bg-sky-500/25 border-sky-400 text-sky-200' : 'border-white/15 opacity-70'
                  }`}
                >
                  {m === 'horizontal' ? 'Horizontal' : m === 'vertical' ? 'Vertical' : '2 Pontos'}
                </button>
              ))}
            </div>
          )}
          {activeTool === 'revcloud' && (
            <label className="flex items-center gap-1.5 shrink-0">
              <span>Comprimento do arco ({doc.units}):</span>
              <input
                type="number"
                min={0.1}
                step={0.1}
                value={revcloudChord}
                onChange={(e) => setRevcloudChord(Math.max(0.1, Number(e.target.value) || 0.5))}
                className="w-20 px-1.5 py-0.5 rounded bg-black/30 border border-white/15 font-mono tabular-nums"
              />
            </label>
          )}
          {activeTool === 'divide' && (
            <label className="flex items-center gap-1.5 shrink-0">
              <span>Divisões iguais:</span>
              <input
                type="number"
                min={2}
                max={64}
                value={divideCount}
                onChange={(e) => setDivideCount(Math.max(2, Math.min(64, Number(e.target.value) || 4)))}
                className="w-16 px-1.5 py-0.5 rounded bg-black/30 border border-white/15 font-mono tabular-nums"
              />
            </label>
          )}
          {activeTool === 'radius_dim' && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span>Modo:</span>
              {(['radius', 'diameter'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setRadiusDimMode(m)}
                  className={`px-2 py-0.5 rounded border text-[10.5px] ${
                    radiusDimMode === m ? 'bg-sky-500/25 border-sky-400 text-sky-200' : 'border-white/15 opacity-70'
                  }`}
                >
                  {m === 'radius' ? 'Raio (R)' : 'Diâmetro (Ø)'}
                </button>
              ))}
            </div>
          )}
          {activeTool === 'matchprop' && (
            <span className="shrink-0">
              {matchPropSample
                ? `Estilo ativo: camada "${matchPropSample.layer}" — clique nas entidades de destino`
                : 'Clique na entidade modelo para copiar camada, cor e tipo de linha'}
            </span>
          )}
          {activeTool === 'align' && (
            <span className="shrink-0">
              Passo {draftPoints.length + 1}/4:{' '}
              {['Origem 1', 'Origem 2', 'Destino 1', 'Destino 2'][draftPoints.length] ?? 'Concluir'}
            </span>
          )}
          {activeTool === 'block' && pendingBlock && (
            <div className="flex items-center gap-2 shrink-0">
              <span>
                Bloco ativo: <strong>{pendingBlock.block.name}</strong> ({pendingBlock.scale}× · {pendingBlock.rotation}°)
              </span>
              <button
                type="button"
                onClick={() => setShowBlockModal(true)}
                className="px-2 py-0.5 rounded border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25"
              >
                Trocar bloco
              </button>
            </div>
          )}
          {activeTool === 'table' && pendingTable && (
            <span className="shrink-0">
              Clique no desenho para posicionar &quot;{pendingTable.title || 'Tabela'}&quot;
            </span>
          )}
          {activeTool === 'stair' && pendingStair && (
            <span className="shrink-0">
              Clique no desenho para posicionar escada ({pendingStair.steps} degraus)
            </span>
          )}
          {activeTool === 'mline' && (
            <div className="flex items-center gap-3 shrink-0">
              <label className="flex items-center gap-1.5">
                <span>Espessura ({doc.units}):</span>
                <input
                  type="number"
                  min={0.02}
                  step="any"
                  value={mlineThickness}
                  onChange={(e) => setMlineThickness(Math.max(0.02, Number(e.target.value) || 0.15))}
                  className="w-16 px-1.5 py-0.5 rounded bg-black/30 border border-white/15 font-mono tabular-nums"
                />
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mlineFillCore}
                  onChange={(e) => setMlineFillCore(e.target.checked)}
                  className="accent-sky-500"
                />
                <span>Preencher núcleo (ANSI31)</span>
              </label>
            </div>
          )}
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Vertical Tool Palette */}
        <div
          className={`w-10 shrink-0 flex flex-col items-center gap-0.5 py-1.5 border-r overflow-y-auto ${uiSurface}`}
        >
          {TOOL_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const prevGroup = idx > 0 ? TOOL_ITEMS[idx - 1].group : item.group;
            const active = activeTool === item.id;
            return (
              <React.Fragment key={item.id}>
                {prevGroup !== item.group && <div className="w-6 h-px bg-white/10 my-1 shrink-0" />}
                <button
                  type="button"
                  onClick={() => switchTool(item.id)}
                  title={`${item.label} (${item.shortcut})`}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
                    active
                      ? 'bg-sky-500 text-slate-950'
                      : isLightCanvas
                        ? 'text-slate-600 hover:bg-slate-200'
                        : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Center Canvas Area */}
        <div
          ref={canvasWrapRef}
          className="relative flex-1 min-w-0 min-h-0 overflow-hidden"
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas
            ref={canvasRef}
            className={`block h-full w-full ${
              activeTool === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
            }`}
            onMouseMove={handleMouseMove}
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => {
              panStateRef.current = null;
              setHoveredId(null);
            }}
            onDoubleClick={() => {
              if (['polyline', 'spline', 'hatch', 'area', 'mline'].includes(activeTool) && draftPoints.length >= 2) {
                finishMultiPoint(activeTool === 'hatch');
              }
            }}
            onWheel={handleWheel}
          />

          {/* Top-left subtle hint */}
          <div
            className={`pointer-events-none absolute left-2 top-2 px-2 py-0.5 rounded text-[10.5px] font-mono ${
              showRulers ? 'mt-5 ml-5' : ''
            } ${
              isLightCanvas
                ? 'bg-white/85 text-slate-700 border border-slate-300'
                : 'bg-[#0b0f15]/80 text-slate-300 border border-white/10'
            }`}
          >
            {statusMessage ?? COMMAND_PROMPTS[activeTool]}
          </div>

          {/* Drag-drop overlay */}
          {isDraggingFile && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-sky-950/80 border-2 border-dashed border-sky-400 text-sky-100 pointer-events-none">
              <Upload className="h-10 w-10 mb-2 text-sky-300" />
              <div className="font-semibold text-sm">Solte o arquivo DWG, DXF ou JSON</div>
              <div className="text-xs opacity-75 mt-1">Será aberto em uma nova aba</div>
            </div>
          )}

          {/* Loading overlay */}
          {isLoadingFile && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 text-slate-100">
              <div className="px-4 py-2.5 rounded border border-sky-400/30 bg-[#121822] font-mono text-xs">
                Processando arquivo CAD...
              </div>
            </div>
          )}
        </div>

        {/* Right Inspector Sidebar */}
        <aside className={`w-64 shrink-0 flex flex-col border-l overflow-hidden ${uiPanel}`}>
          <div className="grid grid-cols-3 border-b border-white/10 shrink-0 text-[10.5px] font-medium">
            <button
              type="button"
              onClick={() => setInspectorTab('layers')}
              className={`flex items-center justify-center gap-1 py-2 border-b-2 transition-colors ${
                inspectorTab === 'layers'
                  ? 'border-sky-400 text-sky-400'
                  : 'border-transparent opacity-65 hover:opacity-100'
              }`}
            >
              <Layers className="h-3 w-3" />
              Camadas
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('props')}
              className={`flex items-center justify-center gap-1 py-2 border-b-2 transition-colors ${
                inspectorTab === 'props'
                  ? 'border-sky-400 text-sky-400'
                  : 'border-transparent opacity-65 hover:opacity-100'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              Props
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('info')}
              className={`flex items-center justify-center gap-1 py-2 border-b-2 transition-colors ${
                inspectorTab === 'info'
                  ? 'border-sky-400 text-sky-400'
                  : 'border-transparent opacity-65 hover:opacity-100'
              }`}
            >
              <Info className="h-3 w-3" />
              Info
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
            {inspectorTab === 'layers' && (
              <>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={newLayerName}
                    onChange={(e) => setNewLayerName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addLayer()}
                    placeholder="Nova camada..."
                    className={`flex-1 min-w-0 px-2 py-1 rounded border text-[11px] font-mono ${
                      isLightCanvas ? 'bg-slate-50 border-slate-300' : 'bg-black/30 border-white/10'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={addLayer}
                    className="px-2 rounded bg-sky-500 text-slate-950 font-bold hover:bg-sky-400 shrink-0"
                    title="Criar camada"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <div className="relative flex-1 min-w-0">
                    <Search className="h-3 w-3 opacity-45 absolute left-2 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={layerSearch}
                      onChange={(e) => setLayerSearch(e.target.value)}
                      placeholder="Filtrar..."
                      className={`w-full pl-6 pr-2 py-1 rounded border text-[10.5px] ${
                        isLightCanvas ? 'bg-slate-50 border-slate-300' : 'bg-black/25 border-white/10'
                      }`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      currentTab.layerVisibilitySnapshot ? handleLayerUnisolate() : handleLayerIsolate()
                    }
                    className={`px-1.5 py-1 rounded border text-[10px] whitespace-nowrap shrink-0 ${
                      currentTab.layerVisibilitySnapshot
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                        : isLightCanvas
                        ? 'border-slate-300 hover:bg-slate-100'
                        : 'border-white/10 hover:bg-white/10'
                    }`}
                    title={
                      currentTab.layerVisibilitySnapshot
                        ? 'Restaurar visibilidade anterior (LAYUNISO)'
                        : 'Isolar camada(s) da seleção (LAYISO)'
                    }
                  >
                    {currentTab.layerVisibilitySnapshot ? 'Restaurar' : 'Iso'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateLayers((ls) => ls.map((l) => ({ ...l, visible: true })))}
                    className={`px-1.5 py-1 rounded border text-[10px] whitespace-nowrap shrink-0 ${
                      isLightCanvas ? 'border-slate-300 hover:bg-slate-100' : 'border-white/10 hover:bg-white/10'
                    }`}
                    title="Exibir todas as camadas"
                  >
                    <Eye className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={toggleLockAllLayers}
                    className={`px-1.5 py-1 rounded border text-[10px] whitespace-nowrap shrink-0 ${
                      isLightCanvas ? 'border-slate-300 hover:bg-slate-100' : 'border-white/10 hover:bg-white/10'
                    }`}
                    title={allLocked ? 'Desbloquear todas as camadas' : 'Bloquear todas as camadas'}
                  >
                    {allLocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                  </button>
                </div>

                <div className="space-y-1">
                  {filteredLayers.map((layer) => {
                    const isCurrent = layer.name === activeLayer;
                    const count = layerEntityCounts.get(layer.name) ?? 0;
                    return (
                      <div
                        key={layer.id}
                        className={`rounded border p-1.5 space-y-1 ${
                          isCurrent
                            ? isLightCanvas
                              ? 'border-sky-500 bg-sky-50'
                              : 'border-sky-400/50 bg-sky-500/10'
                            : isLightCanvas
                              ? 'border-slate-200 hover:bg-slate-50'
                              : 'border-white/10 hover:bg-white/5'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={layer.color}
                            onChange={(e) =>
                              updateLayer(layer.id, { color: e.target.value, aci: hexToAci(e.target.value) })
                            }
                            className="h-4 w-4 rounded border-0 bg-transparent cursor-pointer shrink-0 p-0"
                            title="Cor da camada"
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
                              className="flex-1 min-w-0 px-1 py-0.5 rounded bg-black/40 border border-sky-400 font-mono text-[10.5px]"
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
                              className="flex-1 min-w-0 text-left font-mono text-[11px] truncate"
                              title="Clique para ativar · Duplo clique para renomear"
                            >
                              {layer.name}
                            </button>
                          )}
                          <span className={`text-[9.5px] font-mono tabular-nums ${uiMuted}`}>{count}</span>
                        </div>

                        <div className="flex items-center justify-between gap-0.5">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => updateLayer(layer.id, { visible: !layer.visible })}
                              className={`p-1 rounded hover:bg-white/10 ${!layer.visible ? 'opacity-40' : ''}`}
                              title={layer.visible ? 'Ocultar' : 'Mostrar'}
                            >
                              {layer.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => updateLayer(layer.id, { frozen: !layer.frozen })}
                              className={`p-1 rounded hover:bg-white/10 ${layer.frozen ? 'text-sky-400' : 'opacity-60'}`}
                              title={layer.frozen ? 'Descongelar' : 'Congelar'}
                            >
                              <Snowflake className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateLayer(layer.id, { locked: !layer.locked })}
                              className={`p-1 rounded hover:bg-white/10 ${layer.locked ? 'text-amber-400' : 'opacity-60'}`}
                              title={layer.locked ? 'Desbloquear' : 'Bloquear'}
                            >
                              {layer.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => selectLayerEntities(layer.name)}
                              className="p-1 rounded hover:bg-white/10 opacity-70 hover:opacity-100"
                              title="Selecionar todas as entidades desta camada"
                            >
                              <BoxSelect className="h-3 w-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-0.5">
                            <select
                              value={layer.lineType}
                              onChange={(e) => updateLayer(layer.id, { lineType: e.target.value as CadLineType })}
                              className={`text-[9px] px-1 py-0.5 rounded border max-w-[66px] ${
                                isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                              }`}
                            >
                              <option value="CONTINUOUS">Cont.</option>
                              <option value="DASHED">Tracej.</option>
                              <option value="CENTER">Eixo</option>
                              <option value="DOT">Pont.</option>
                            </select>
                            {layer.name !== '0' && (
                              <button
                                type="button"
                                onClick={() => deleteLayer(layer)}
                                className="p-1 rounded hover:bg-rose-500/20 text-rose-400/80"
                                title="Excluir camada"
                              >
                                <Trash2 className="h-3 w-3" />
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

            {inspectorTab === 'props' && (
              <>
                {selectedEntities.length === 0 ? (
                  <div className={`text-[11px] py-6 text-center ${uiMuted}`}>
                    Selecione uma ou mais entidades no desenho para inspecionar e editar propriedades.
                  </div>
                ) : (
                  <div className="space-y-3 text-[11px]">
                    <div className="p-2 rounded border border-white/10 bg-black/15 space-y-1">
                      <div className="font-semibold flex items-center justify-between">
                        <span>
                          {selectedEntity
                            ? entityTypeLabelPt(selectedEntity.type)
                            : `${selectedEntities.length} entidades`}
                        </span>
                        <span className="font-mono text-[10px] text-sky-400">
                          {selectedEntity ? selectedEntity.layer : 'Múltiplas'}
                        </span>
                      </div>
                      <div className={`font-mono text-[10.5px] tabular-nums ${uiMuted}`}>
                        Compr.: {formatMeasure(multiTotals.length, doc.units)}
                        {multiTotals.area > 1e-4 && ` · Área: ${formatArea(multiTotals.area, doc.units)}`}
                      </div>
                    </div>

                    {/* Batch / Single Common Properties */}
                    <div className="space-y-2">
                      <label className="block space-y-0.5">
                        <span className={`text-[10px] ${uiMuted}`}>Camada</span>
                        <select
                          value={selectedEntity?.layer ?? ''}
                          onChange={(e) => e.target.value && updateSelectedEntities({ layer: e.target.value })}
                          className={`w-full px-2 py-1 rounded border font-mono ${
                            isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                          }`}
                        >
                          {!selectedEntity && <option value="">(Manter várias)</option>}
                          {doc.layers.map((l) => (
                            <option key={l.id} value={l.name}>
                              {l.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-0.5">
                          <span className={`text-[10px] ${uiMuted}`}>Cor</span>
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={selectedEntity?.color ?? '#38bdf8'}
                              onChange={(e) =>
                                updateSelectedEntities({
                                  color: e.target.value,
                                  aci: hexToAci(e.target.value),
                                })
                              }
                              className="h-6 w-8 rounded border-0 bg-transparent cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => updateSelectedEntities({ color: undefined, aci: 256 })}
                              className="text-[10px] px-1.5 py-0.5 rounded border border-white/10 hover:bg-white/10"
                            >
                              ByLayer
                            </button>
                          </div>
                        </label>

                        <label className="space-y-0.5">
                          <span className={`text-[10px] ${uiMuted}`}>Espessura (mm)</span>
                          <input
                            type="number"
                            min={0.05}
                            max={2.5}
                            step={0.05}
                            value={selectedEntity?.lineWeight ?? 0.25}
                            onChange={(e) =>
                              updateSelectedEntities({ lineWeight: Number(e.target.value) || 0.25 })
                            }
                            className={`w-full px-2 py-1 rounded border font-mono tabular-nums ${
                              isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                            }`}
                          />
                        </label>
                      </div>

                      <label className="block space-y-0.5">
                        <span className={`text-[10px] ${uiMuted}`}>Tipo de linha</span>
                        <select
                          value={selectedEntity?.lineType ?? 'CONTINUOUS'}
                          onChange={(e) =>
                            updateSelectedEntities({ lineType: e.target.value as CadLineType })
                          }
                          className={`w-full px-2 py-1 rounded border ${
                            isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                          }`}
                        >
                          <option value="CONTINUOUS">Contínua</option>
                          <option value="DASHED">Tracejada</option>
                          <option value="CENTER">Traço-ponto (Eixo)</option>
                          <option value="DOT">Pontilhada</option>
                        </select>
                      </label>
                    </div>

                    {/* Entity-specific properties */}
                    {selectedEntity?.type === 'HATCH' && (
                      <div className="space-y-2 pt-2 border-t border-white/10">
                        <label className="block space-y-0.5">
                          <span className={`text-[10px] ${uiMuted}`}>Padrão da Hachura</span>
                          <select
                            value={selectedEntity.pattern}
                            onChange={(e) =>
                              updateSelectedEntities({ pattern: e.target.value as CadHatchPattern })
                            }
                            className={`w-full px-2 py-1 rounded border ${
                              isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                            }`}
                          >
                            {HATCH_OPTIONS.map((h) => (
                              <option key={h.value} value={h.value}>
                                {h.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="space-y-0.5">
                            <span className={`text-[10px] ${uiMuted}`}>Escala</span>
                            <input
                              type="number"
                              min={0.2}
                              max={8}
                              step={0.2}
                              value={selectedEntity.scale}
                              onChange={(e) =>
                                updateSelectedEntities({ scale: Math.max(0.2, Number(e.target.value) || 1) })
                              }
                              className={`w-full px-2 py-1 rounded border font-mono tabular-nums ${
                                isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                              }`}
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className={`text-[10px] ${uiMuted}`}>Opacidade</span>
                            <input
                              type="number"
                              min={0.1}
                              max={1}
                              step={0.05}
                              value={selectedEntity.opacity ?? 0.35}
                              onChange={(e) =>
                                updateSelectedEntities({
                                  opacity: Math.max(0.1, Math.min(1, Number(e.target.value) || 0.35)),
                                })
                              }
                              className={`w-full px-2 py-1 rounded border font-mono tabular-nums ${
                                isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                              }`}
                            />
                          </label>
                        </div>
                      </div>
                    )}

                    {selectedEntity?.type === 'TEXT' && (
                      <div className="space-y-2 pt-2 border-t border-white/10">
                        <label className="block space-y-0.5">
                          <span className={`text-[10px] ${uiMuted}`}>Texto</span>
                          <input
                            type="text"
                            value={selectedEntity.text}
                            onChange={(e) => updateSelectedEntities({ text: e.target.value })}
                            className={`w-full px-2 py-1 rounded border ${
                              isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                            }`}
                          />
                        </label>
                        <label className="block space-y-0.5">
                          <span className={`text-[10px] ${uiMuted}`}>Altura ({doc.units})</span>
                          <input
                            type="number"
                            min={0.05}
                            step="any"
                            value={selectedEntity.height}
                            onChange={(e) =>
                              updateSelectedEntities({ height: Math.max(0.05, Number(e.target.value) || 0.25) })
                            }
                            className={`w-full px-2 py-1 rounded border font-mono tabular-nums ${
                              isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                            }`}
                          />
                        </label>
                      </div>
                    )}

                    {selectedEntity?.type === 'CIRCLE' && (
                      <div className="pt-2 border-t border-white/10">
                        <label className="block space-y-0.5">
                          <span className={`text-[10px] ${uiMuted}`}>Raio ({doc.units})</span>
                          <input
                            type="number"
                            min={0.01}
                            step="any"
                            value={Number(selectedEntity.radius.toFixed(4))}
                            onChange={(e) =>
                              updateSelectedEntities({ radius: Math.max(0.01, Number(e.target.value) || 0.1) })
                            }
                            className={`w-full px-2 py-1 rounded border font-mono tabular-nums ${
                              isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                            }`}
                          />
                        </label>
                      </div>
                    )}

                    {selectedEntity?.type === 'RECT' && (
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                        <label className="space-y-0.5">
                          <span className={`text-[10px] ${uiMuted}`}>Largura</span>
                          <input
                            type="number"
                            step="any"
                            value={Number(selectedEntity.width.toFixed(4))}
                            onChange={(e) =>
                              updateSelectedEntities({ width: Math.max(0.01, Number(e.target.value) || 0.1) })
                            }
                            className={`w-full px-2 py-1 rounded border font-mono tabular-nums ${
                              isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                            }`}
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className={`text-[10px] ${uiMuted}`}>Altura</span>
                          <input
                            type="number"
                            step="any"
                            value={Number(selectedEntity.height.toFixed(4))}
                            onChange={(e) =>
                              updateSelectedEntities({ height: Math.max(0.01, Number(e.target.value) || 0.1) })
                            }
                            className={`w-full px-2 py-1 rounded border font-mono tabular-nums ${
                              isLightCanvas ? 'bg-white border-slate-300' : 'bg-black/30 border-white/10'
                            }`}
                          />
                        </label>
                      </div>
                    )}

                    {/* Quick Actions */}
                    <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        onClick={handleExplode}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                      >
                        <Ungroup className="h-3 w-3" />
                        Explodir
                      </button>
                      <button
                        type="button"
                        onClick={handleJoin}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                      >
                        <Merge className="h-3 w-3" />
                        Unir
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowArrayModal(true)}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                      >
                        <Grid2X2 className="h-3 w-3" />
                        Matriz
                      </button>
                      <button
                        type="button"
                        onClick={handleHatchFromSelection}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                      >
                        <PaintBucket className="h-3 w-3" />
                        Hachurar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const shift = doc.units === 'm' ? 0.5 : 10;
                          const clones = selectedEntities.map((e) =>
                            translateEntity(duplicateEntity(e), shift, -shift)
                          );
                          commitEntities((prev) => [...prev, ...clones]);
                          setSelectedIds(new Set(clones.map((c) => c.id)));
                        }}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                      >
                        <Copy className="h-3 w-3" />
                        Duplicar
                      </button>
                      <button
                        type="button"
                        onClick={deleteSelected}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-rose-500/30 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3 w-3" />
                        Apagar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const ref = selectedEntities[0];
                          if (!ref) return;
                          const matches = doc.entities
                            .filter((ent) => ent.type === ref.type && ent.layer === ref.layer && visibleLayerNames.has(ent.layer))
                            .map((ent) => ent.id);
                          setSelectedIds(new Set(matches));
                          logCmd(`Select Similar: ${matches.length} entidade(s) (${ref.type} em ${ref.layer}).`);
                        }}
                        className="col-span-2 flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                        title="Selecionar todas as entidades do mesmo tipo e camada (SS)"
                      >
                        <BoxSelect className="h-3 w-3" />
                        Selecionar similares
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReorder('front')}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                        title="Trazer seleção para frente (FRONT)"
                      >
                        <ChevronUp className="h-3 w-3" />
                        Frente
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReorder('back')}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                        title="Enviar seleção para trás (BACK)"
                      >
                        <ChevronDown className="h-3 w-3" />
                        Trás
                      </button>
                      <button
                        type="button"
                        onClick={handleAutoDim}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                        title="Cota rápida automática (QDIM)"
                      >
                        <Ruler className="h-3 w-3" />
                        QDim
                      </button>
                      <button
                        type="button"
                        onClick={handleWblockExport}
                        className="flex items-center justify-center gap-1 py-1.5 rounded border border-white/10 hover:bg-white/10"
                        title="Exportar somente a seleção como DXF (WBLOCK)"
                      >
                        <Download className="h-3 w-3" />
                        WBlock
                      </button>
                    </div>

                    {selectedEntities.length >= 2 && (
                      <div className="space-y-1.5 pt-2 border-t border-white/10">
                        <div className={`text-[10px] uppercase tracking-wider ${uiMuted}`}>
                          Alinhar & Distribuir
                        </div>
                        <div className="grid grid-cols-4 gap-1 text-[10px] font-mono">
                          {(
                            [
                              { mode: 'left', label: 'Esq', title: 'Alinhar à esquerda' },
                              { mode: 'centerX', label: 'CenH', title: 'Centralizar horizontalmente' },
                              { mode: 'right', label: 'Dir', title: 'Alinhar à direita' },
                              { mode: 'distH', label: 'DistH', title: 'Distribuir horizontalmente (3+)' },
                              { mode: 'top', label: 'Topo', title: 'Alinhar ao topo' },
                              { mode: 'centerY', label: 'CenV', title: 'Centralizar verticalmente' },
                              { mode: 'bottom', label: 'Base', title: 'Alinhar à base' },
                              { mode: 'distV', label: 'DistV', title: 'Distribuir verticalmente (3+)' },
                            ] as const
                          ).map((btn) => (
                            <button
                              key={btn.mode}
                              type="button"
                              onClick={() => handleAlignBounds(btn.mode)}
                              title={btn.title}
                              disabled={
                                (btn.mode === 'distH' || btn.mode === 'distV') &&
                                selectedEntities.length < 3
                              }
                              className="py-1 rounded border border-white/10 hover:bg-sky-500/15 hover:border-sky-400/50 disabled:opacity-30"
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {inspectorTab === 'info' && (
              <div className="space-y-3 text-[11px]">
                <div className="space-y-1">
                  <div className={`text-[10px] uppercase tracking-wider ${uiMuted}`}>Documento</div>
                  <div className="font-mono break-all">{doc.name}</div>
                  <div className={`text-[10.5px] font-mono ${uiMuted}`}>
                    {doc.format} · {doc.version} · {doc.sourceEngine}
                  </div>
                  <div className={`text-[10.5px] font-mono tabular-nums ${uiMuted}`}>
                    {doc.entities.length} entidades · {doc.layers.length} camadas
                  </div>
                </div>

                <div className="space-y-1 pt-2 border-t border-white/10">
                  <div className={`text-[10px] uppercase tracking-wider ${uiMuted}`}>
                    Entidades por tipo
                  </div>
                  {entityTypeCounts.map(([type, count]) => (
                    <div key={type} className="flex justify-between font-mono text-[10.5px]">
                      <span>{entityTypeLabelPt(type as CadEntity['type'])}</span>
                      <span className="tabular-nums opacity-75">{count}</span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <div className={`flex items-center justify-between text-[10px] uppercase tracking-wider ${uiMuted}`}>
                    <span className="inline-flex items-center gap-1">
                      <Bookmark className="h-3 w-3 text-sky-400" />
                      Vistas salvas
                    </span>
                    <span className="font-mono tabular-nums">{(currentTab.savedViews ?? []).length}</span>
                  </div>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={newViewName}
                      onChange={(e) => setNewViewName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && saveNamedView()}
                      placeholder="Nome da vista..."
                      className={`flex-1 min-w-0 px-2 py-1 rounded border text-[10.5px] ${
                        isLightCanvas ? 'bg-slate-50 border-slate-300' : 'bg-black/30 border-white/10'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => saveNamedView()}
                      className="px-2 rounded bg-sky-500 text-slate-950 font-bold hover:bg-sky-400 shrink-0"
                      title="Salvar vista atual (VIEW)"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {(currentTab.savedViews ?? []).length > 0 && (
                    <div className="space-y-1">
                      {(currentTab.savedViews ?? []).map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between gap-1 rounded border border-white/10 px-2 py-1 hover:bg-white/5"
                        >
                          <button
                            type="button"
                            onClick={() => jumpToView(v)}
                            className="flex-1 text-left truncate text-[10.5px] hover:text-sky-300"
                            title="Ir para esta vista"
                          >
                            {v.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSavedView(v.id)}
                            className="p-0.5 rounded opacity-50 hover:opacity-100 hover:text-rose-400"
                            title="Remover vista"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1 pt-2 border-t border-white/10">
                  <div className={`text-[10px] uppercase tracking-wider ${uiMuted}`}>Atalhos</div>
                  <div className={`text-[10px] font-mono space-y-0.5 ${uiMuted}`}>
                    <div>Ctrl+A / C / V / D — Seleção/Cópia</div>
                    <div>Ctrl+F — Localizar / Substituir texto</div>
                    <div>O / F / X / J — Offset / Fillet / Explode / Join</div>
                    <div>F3 OSNAP · F7 Grade · F8 Orto · F10 Polar · F12 HUD</div>
                    <div>CLI ";" — Executar vários comandos em lote</div>
                    <div>Espaço — Pan · Roda — Zoom · Z / ZS — Enquadrar</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Expandable CLI History Drawer */}
      {cliExpanded && (
        <div
          className={`max-h-36 overflow-y-auto px-3 py-1.5 border-t font-mono text-[10.5px] space-y-0.5 ${
            isLightCanvas ? 'bg-slate-50 border-slate-300 text-slate-700' : 'bg-[#090d13] border-white/10 text-slate-300'
          }`}
        >
          {cmdHistory.map((line, i) => (
            <div key={i} className="leading-snug break-all">
              {line}
            </div>
          ))}
        </div>
      )}

      {/* Command Bar */}
      <form
        onSubmit={handleCommandSubmit}
        className={`flex items-center gap-2 px-2.5 py-1 border-t shrink-0 font-mono text-[11px] ${uiSurface}`}
      >
        <button
          type="button"
          onClick={() => setCliExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 shrink-0"
          title="Expandir histórico de comandos"
        >
          <Terminal className="h-3.5 w-3.5" />
          {cliExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
        </button>
        <input
          ref={cmdInputRef}
          type="text"
          value={cmdInput}
          onChange={(e) => setCmdInput(e.target.value)}
          placeholder={cmdHistory[cmdHistory.length - 1] ?? 'Digite comando (HELP, L, O, F, TR, EX, AR, PLOT, x,y)...'}
          className="flex-1 min-w-0 bg-transparent focus:outline-none placeholder:opacity-55"
        />
        {snapCandidate && (
          <span className="text-[10px] text-amber-400 shrink-0 tabular-nums">
            {SNAP_LABELS[snapCandidate.kind]}
          </span>
        )}
      </form>

      {/* Status Bar */}
      <div
        className={`flex items-center gap-2 px-2.5 py-1 border-t shrink-0 overflow-x-auto text-[10px] font-mono ${
          isLightCanvas ? 'bg-slate-200 border-slate-300 text-slate-700' : 'bg-[#090d13] border-white/10 text-slate-400'
        }`}
      >
        <span className="tabular-nums whitespace-nowrap shrink-0 min-w-[165px]">
          X:{formatCoord(effectiveCursor.x, doc.units)} &nbsp;Y:{formatCoord(effectiveCursor.y, doc.units)} {doc.units}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          {[
            { label: 'GRADE', active: showGrid, onClick: () => setShowGrid((v) => !v), icon: Grid3X3 },
            { label: 'ORTO', active: ortho, onClick: () => setOrtho((v) => !v) },
            { label: 'POLAR', active: polarTracking, onClick: () => setPolarTracking((v) => !v) },
            { label: 'OSNAP', active: osnap, onClick: () => setOsnap((v) => !v), icon: Magnet },
            { label: 'SNAP', active: gridSnap, onClick: () => setGridSnap((v) => !v) },
            { label: 'DYN', active: dynMode, onClick: () => setDynMode((v) => !v) },
            { label: 'RÉGUAS', active: showRulers, onClick: () => setShowRulers((v) => !v), icon: Ruler },
            { label: 'MAPA', active: showMinimap, onClick: () => setShowMinimap((v) => !v), icon: MapIcon },
            { label: 'CTB', active: monochrome, onClick: () => setMonochrome((v) => !v) },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={btn.onClick}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded whitespace-nowrap border transition-colors ${
                btn.active
                  ? 'bg-sky-500/20 text-sky-400 border-sky-400/40'
                  : 'border-transparent opacity-60 hover:opacity-100 hover:bg-white/5'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex-1" />

        {/* Quick Zoom Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => applyZoomFactor(1 / 1.25)}
            className="p-0.5 rounded hover:bg-white/10"
            title="Reduzir zoom"
          >
            <ZoomOut className="h-3 w-3" />
          </button>
          <span className="tabular-nums min-w-[40px] text-center">{zoomPercent}%</span>
          <button
            type="button"
            onClick={() => applyZoomFactor(1.25)}
            className="p-0.5 rounded hover:bg-white/10"
            title="Aumentar zoom"
          >
            <ZoomIn className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => zoomExtents()}
            className="px-1.5 py-0.5 rounded border border-white/10 hover:bg-white/10 whitespace-nowrap"
            title="Enquadrar desenho (Z)"
          >
            Enquadrar
          </button>
        </div>
      </div>

      {/* Modals */}
      {showArrayModal && (
        <CadArrayModal
          units={doc.units}
          selectedCount={selectedEntities.length}
          defaultCenter={arrayDefaultCenter}
          defaultSpacing={doc.units === 'm' ? 2 : 40}
          onApply={handleApplyArray}
          onClose={() => setShowArrayModal(false)}
        />
      )}

      {showPlotModal && (
        <CadPlotModal
          doc={doc}
          onExported={(filename) => {
            logCmd(`Prancha ABNT exportada: ${filename}`);
            flashStatus(`Prancha ${filename} baixada com sucesso.`);
          }}
          onClose={() => setShowPlotModal(false)}
        />
      )}

      {showMultiViewModal && (
        <CadMultiViewModal
          doc={doc}
          onClose={() => setShowMultiViewModal(false)}
        />
      )}

      {textModal && (
        <CadTextModal
          value={textModal.value}
          height={textModal.height}
          units={doc.units}
          onChangeValue={(value) => setTextModal((m) => (m ? { ...m, value } : null))}
          onChangeHeight={(height) => setTextModal((m) => (m ? { ...m, height } : null))}
          onConfirm={() => {
            if (textModal.value.trim()) {
              commitEntities((prev) => [
                ...prev,
                {
                  id: makeCadId('ent'),
                  type: 'TEXT',
                  layer: activeLayer,
                  position: textModal.pos,
                  text: textModal.value.trim(),
                  height: textModal.height,
                  rotation: 0,
                  align: 'left',
                },
              ]);
            }
            setTextModal(null);
          }}
          onClose={() => setTextModal(null)}
        />
      )}

      {leaderModal && (
        <CadTextModal
          value={leaderModal.value}
          height={leaderModal.height}
          units={doc.units}
          onChangeValue={(value) => setLeaderModal((m) => (m ? { ...m, value } : null))}
          onChangeHeight={(height) => setLeaderModal((m) => (m ? { ...m, height } : null))}
          onConfirm={() => {
            if (leaderModal.value.trim()) {
              const ents = buildLeaderEntities(
                leaderModal.arrow,
                leaderModal.bend,
                leaderModal.value.trim(),
                leaderModal.height,
                activeLayer
              );
              commitEntities((prev) => [...prev, ...ents]);
              logCmd(`Chamada (Leader) inserida: "${leaderModal.value.trim()}".`);
            }
            setLeaderModal(null);
          }}
          onClose={() => setLeaderModal(null)}
        />
      )}

      {showBlockModal && (
        <CadBlockLibraryModal
          customBlocks={customBlocks}
          hasSelection={selectedEntities.length > 0}
          defaultScale={pendingBlock?.scale ?? 1}
          defaultRotation={pendingBlock?.rotation ?? 0}
          onSelectForInsert={(block, scale, rotation) => {
            setPendingBlock({ block, scale, rotation });
            setShowBlockModal(false);
            setActiveTool('block');
            setDraftPoints([]);
            logCmd(`Bloco "${block.name}" pronto. Clique no desenho para inserir.`);
          }}
          onCreateFromSelection={(name) => {
            const blk = createCustomBlockFromEntities(name, selectedEntities);
            if (!blk) return;
            const next = [...customBlocks, blk];
            setCustomBlocks(next);
            saveCustomBlocks(next);
            logCmd(`Bloco personalizado "${blk.name}" salvo (${blk.entities.length} entidades).`);
          }}
          onDeleteCustom={(blockId) => {
            const next = customBlocks.filter((b) => b.id !== blockId);
            setCustomBlocks(next);
            saveCustomBlocks(next);
          }}
          onClose={() => setShowBlockModal(false)}
        />
      )}

      {showTableModal && (
        <CadTableModal
          units={doc.units}
          onConfirm={(opts) => {
            setPendingTable(opts);
            setShowTableModal(false);
            setActiveTool('table');
            setDraftPoints([]);
            logCmd('Clique no desenho para posicionar a tabela técnica.');
          }}
          onClose={() => setShowTableModal(false)}
        />
      )}

      {showTakeoffModal && (
        <CadTakeoffModal
          doc={doc}
          onPurge={() => {
            const res = purgeAndAuditDocument(doc);
            updateCurrentTab((t) => ({
              ...t,
              undoStack: [...t.undoStack.slice(-(MAX_UNDO - 1)), t.doc.entities],
              redoStack: [],
              doc: { ...t.doc, entities: res.entities, layers: res.layers },
            }));
            const msg = `Purge: ${res.removedDegenerate} nula(s), ${res.removedDuplicates} duplicata(s), ${res.removedLayers} camada(s) removida(s).`;
            logCmd(msg);
            flashStatus(msg);
          }}
          onClose={() => setShowTakeoffModal(false)}
        />
      )}

      {showFindModal && (
        <CadFindReplaceModal
          entities={doc.entities}
          onFocusEntity={(entityId) => {
            const ent = doc.entities.find((e) => e.id === entityId);
            if (!ent) return;
            setSelectedIds(new Set([entityId]));
            const ext = computeExtents([ent]);
            if (ext) {
              setViewport((vp) => ({
                ...vp,
                centerX: (ext.minX + ext.maxX) / 2,
                centerY: (ext.minY + ext.maxY) / 2,
              }));
            }
          }}
          onReplaceAll={(findStr, replaceStr, matchCase) => {
            let count = 0;
            const esc = findStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp(esc, matchCase ? 'g' : 'gi');
            commitEntities((prev) =>
              prev.map((ent) => {
                if (ent.type === 'TEXT' && re.test(ent.text)) {
                  re.lastIndex = 0;
                  count += 1;
                  return { ...ent, text: ent.text.replace(re, replaceStr) };
                }
                return ent;
              })
            );
            const msg = `${count} texto(s) substituído(s).`;
            logCmd(msg);
            flashStatus(msg);
            setShowFindModal(false);
          }}
          onClose={() => setShowFindModal(false)}
        />
      )}

      {showStairModal && (
        <CadStairModal
          units={doc.units}
          onConfirm={(opts) => {
            setPendingStair(opts);
            setShowStairModal(false);
            setActiveTool('stair');
            setDraftPoints([]);
            logCmd('Clique no desenho para posicionar a escada paramétrica.');
          }}
          onClose={() => setShowStairModal(false)}
        />
      )}

      {showQuickSelectModal && (
        <CadQuickSelectModal
          doc={doc}
          visibleLayers={visibleLayerNames}
          onApply={(matchedIds, mode) => {
            setSelectedIds((prev) => {
              const next = new Set(mode === 'replace' ? [] : prev);
              if (mode === 'remove') {
                for (const id of matchedIds) next.delete(id);
              } else {
                for (const id of matchedIds) next.add(id);
              }
              return next;
            });
            const msg = `QSELECT (${mode}): ${matchedIds.length} entidade(s) filtrada(s).`;
            logCmd(msg);
            flashStatus(msg);
            setShowQuickSelectModal(false);
          }}
          onClose={() => setShowQuickSelectModal(false)}
        />
      )}

      {showGridModal && (
        <CadStructuralGridModal
          units={doc.units}
          onConfirm={(opts) => {
            const origin = { x: 0, y: 0 };
            const axisLayer = doc.layers.find((l) => l.name === 'EIXOS')?.name ?? activeLayer;
            const created = buildStructuralGridEntities(origin, opts, axisLayer);
            commitEntities((prev) => [...prev, ...created]);
            setSelectedIds(new Set(created.map((e) => e.id)));
            setShowGridModal(false);
            const ext = computeExtents(created);
            if (ext) {
              setViewport(
                fitViewportToBounds(
                  ext,
                  Math.max(canvasSizeRef.current.width, 200),
                  Math.max(canvasSizeRef.current.height, 200),
                  doc.units
                )
              );
            }
            const msg = `Eixos estruturais gerados (${opts.xSpacings.length + 1}×${opts.ySpacings.length + 1}).`;
            logCmd(msg);
            flashStatus(msg);
          }}
          onClose={() => setShowGridModal(false)}
        />
      )}
    </div>
  );
}
