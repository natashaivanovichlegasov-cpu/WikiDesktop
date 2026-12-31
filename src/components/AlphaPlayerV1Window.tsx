import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeftToLine,
  Camera,
  Captions,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  ClipboardPaste,
  Copy,
  Diamond,
  Download,
  Eraser,
  FileJson,
  Film,
  Flag,
  Folder,
  FolderOpen,
  FolderPlus,
  Grid3x3,
  Keyboard,
  Layers,
  LayoutTemplate,
  Link2,
  Lock,
  Magnet,
  Mic,
  Minimize2,
  Monitor,
  Move,
  Music,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Repeat,
  RotateCcw,
  Save,
  Scissors,
  ShieldCheck,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { AUDIO_SYNTH_LIBRARY, AlphaPlayerAudioEngine } from '../lib/alphaPlayerV1/audio';
import {
  exportProjectToVideo,
  isTrackAudible,
  type ExportFormat,
  type ExportResolution,
  type ExportResult,
} from '../lib/alphaPlayerV1/exporter';
import { renderFrameToCanvas } from '../lib/alphaPlayerV1/renderer';
import {
  duplicateProjectInLibrary,
  listSavedProjects,
  removeProjectFromLibrary,
  summarizeProject,
  upsertProjectInLibrary,
} from '../lib/alphaPlayerV1/projectsLibrary';
import {
  buildSubtitleClipsFromCues,
  buildSubtitleClipsFromLines,
  exportClipsToSrt,
  parseSubtitleFile,
  validateImportedProject,
} from '../lib/alphaPlayerV1/subtitles';
import {
  createDefaultProject,
  GEOMETRIC_SHAPE_PRESETS,
  loadSavedProject,
  makeBaseClip,
  PROCEDURAL_SCENES,
  saveProject,
  SHAPE_COLOR_SWATCHES,
  STICKER_PRESETS,
  TEMPLATE_CATEGORY_LABELS,
  TEXT_PRESETS,
  VIDEO_TEMPLATES,
  type TemplateCategoryId,
} from '../lib/alphaPlayerV1/templates';
import {
  estimateExportBytes,
  formatCapacityLabel,
  formatRamLabel,
  formatRulerTime,
  getEditorMemoryProfile,
  getSafeMaxZoom,
  MAX_TIMELINE_WIDTH_PX,
  parseTimecodeToSeconds,
  pickRulerStep,
  sliderToZoom,
  TIMELINE_MIN_PX_PER_SEC,
  zoomToSlider,
} from '../lib/alphaPlayerV1/memory';
import {
  ASPECT_RATIOS,
  BLEND_MODE_LABELS,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_TRACK_SETTING,
  DEFAULT_TRACK_SETTINGS,
  FADE_CURVE_LABELS,
  FILTER_CATEGORY_LABELS,
  FILTER_PRESETS,
  formatTimecode,
  formatTimecodeSMPTE,
  getAllVisualTrackOrder,
  getTrackKind,
  isAudioTrack,
  isGeometricShapeKind,
  TEXT_ANIM_LABELS,
  TRANSITION_LABELS,
  uid,
  type AspectRatioId,
  type AudioSynthId,
  type BaseTrackId,
  type BlendModeId,
  type AlphaPlayerProject,
  type ClipItem,
  type CustomTrackDef,
  type FadeCurveId,
  type FilterCategoryId,
  type FilterPresetId,
  type MediaAsset,
  type StickerKind,
  type TextAnimId,
  type TimelineMarker,
  type TrackId,
  type TrackSettings,
  type TransitionId,
} from '../lib/alphaPlayerV1/types';
import {
  ALPHA_PLAYER_VERSION,
  COMPOSITION_GUIDE_LABELS,
  computePeakDbfs,
  formatMarkersAsYouTubeChapters,
  type CompositionGuideMode,
} from '../lib/alphaPlayerV1/proEngine';
import {
  AlphaAlignPipBar,
  AlphaAudioDynamicsPanel,
  AlphaColorGradePanel,
  AlphaCompositionGuidesOverlay,
  AlphaLiveScopeCanvas,
  AlphaMaskCropPanel,
  AlphaProjectDiagnosticsModal,
  AlphaSpeedCurvePanel,
  AlphaTimelineMinimap,
} from './AlphaProPanels';
import {
  sanitizeVideoFileName,
  VegasAudioPanel,
  VegasFxPanel,
  VegasKeyframesPanel,
  VegasProjectsModal,
  VegasRenderModal,
  VegasShortcutsModal,
  VegasVuMeter,
} from './VegasInspectorPanels';

export interface AlphaPlayerV1WindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

interface RepoMusicTrack {
  id: string;
  name: string;
  fileName: string;
  folder: string;
  url: string;
  sizeBytes: number;
  modifiedAt: string;
}

function makeTrackWaveform(seed: string, bars = 40): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Array.from({ length: bars }, (_, i) => {
    const x = Math.sin((h >>> 0) * 0.001 + i * 0.72) * 0.5 + 0.5;
    const y = Math.cos(i * 0.35 + ((h >>> 4) % 7)) * 0.5 + 0.5;
    return Number((0.22 + 0.72 * (x * 0.65 + y * 0.35)).toFixed(2));
  });
}

function formatMusicSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type LeftTab =
  | 'media'
  | 'record'
  | 'templates'
  | 'text'
  | 'subtitles'
  | 'transitions'
  | 'filters'
  | 'music'
  | 'elements';

const LEFT_NAV: Array<{ id: LeftTab; label: string; icon: React.ReactNode }> = [
  { id: 'media', label: 'Mídia', icon: <FolderPlus className="h-4 w-4" /> },
  { id: 'record', label: 'Gravar', icon: <Camera className="h-4 w-4" /> },
  { id: 'templates', label: 'Modelos', icon: <LayoutTemplate className="h-4 w-4" /> },
  { id: 'text', label: 'Texto', icon: <Type className="h-4 w-4" /> },
  { id: 'subtitles', label: 'Legendas', icon: <Captions className="h-4 w-4" /> },
  { id: 'transitions', label: 'Transições', icon: <Wand2 className="h-4 w-4" /> },
  { id: 'filters', label: 'Filtros', icon: <Sparkles className="h-4 w-4" /> },
  { id: 'music', label: 'Música', icon: <Music className="h-4 w-4" /> },
  { id: 'elements', label: 'Elementos', icon: <Layers className="h-4 w-4" /> },
];

interface TrackMetaItem {
  id: TrackId;
  kind: BaseTrackId;
  label: string;
  height: number;
  icon: React.ReactNode;
  isCustom?: boolean;
}

const TRACK_KIND_META: Record<
  BaseTrackId,
  { label: string; shortLabel: string; height: number }
> = {
  text: { label: 'Texto', shortLabel: 'Txt', height: 42 },
  overlay: { label: 'Elementos', shortLabel: 'Elem', height: 38 },
  video: { label: 'Vídeo', shortLabel: 'Víd', height: 56 },
  audio: { label: 'Áudio', shortLabel: 'Áud', height: 46 },
};

function getTrackIcon(kind: BaseTrackId): React.ReactNode {
  switch (kind) {
    case 'text':
      return <Type className="h-3.5 w-3.5" />;
    case 'overlay':
      return <Layers className="h-3.5 w-3.5" />;
    case 'audio':
      return <Music className="h-3.5 w-3.5" />;
    default:
      return <Film className="h-3.5 w-3.5" />;
  }
}

const TRACK_META: TrackMetaItem[] = [
  { id: 'text', kind: 'text', label: 'Texto', height: 42, icon: getTrackIcon('text') },
  { id: 'overlay', kind: 'overlay', label: 'Elementos', height: 38, icon: getTrackIcon('overlay') },
  { id: 'video', kind: 'video', label: 'Vídeo', height: 56, icon: getTrackIcon('video') },
  { id: 'audio', kind: 'audio', label: 'Áudio', height: 46, icon: getTrackIcon('audio') },
];

interface DragState {
  clipId: string;
  mode: 'move' | 'trimLeft' | 'trimRight';
  startX: number;
  origStart: number;
  origDuration: number;
  origTrimStart: number;
  origTrack: TrackId;
  clipKind: ClipItem['kind'];
  undoPushed?: boolean;
}

function renderShapeGlyph(kind: StickerKind, color: string, filled: boolean): React.ReactNode {
  const fill = filled && kind !== 'shape-line' ? color : 'none';
  const stroke = filled && kind !== 'shape-line' ? 'rgba(255,255,255,0.22)' : color;
  const sw = filled && kind !== 'shape-line' ? 1.2 : 2.5;
  return (
    <svg viewBox="0 0 32 32" className="h-6 w-6 shrink-0" aria-hidden="true">
      {kind === 'shape-rect' && <rect x="4" y="8" width="24" height="16" fill={fill} stroke={stroke} strokeWidth={sw} />}
      {kind === 'shape-rounded' && <rect x="4" y="8" width="24" height="16" rx="4.5" fill={fill} stroke={stroke} strokeWidth={sw} />}
      {kind === 'shape-circle' && <circle cx="16" cy="16" r="10.5" fill={fill} stroke={stroke} strokeWidth={sw} />}
      {kind === 'shape-ellipse' && <ellipse cx="16" cy="16" rx="12" ry="7.5" fill={fill} stroke={stroke} strokeWidth={sw} />}
      {kind === 'shape-triangle' && <polygon points="16,5 28,26 4,26" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />}
      {kind === 'shape-diamond' && <polygon points="16,4 27,16 16,28 5,16" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />}
      {kind === 'shape-pentagon' && <polygon points="16,4 27,12.5 23,26 9,26 5,12.5" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />}
      {kind === 'shape-hexagon' && <polygon points="27,16 21.5,25.5 10.5,25.5 5,16 10.5,6.5 21.5,6.5" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />}
      {kind === 'shape-star' && <polygon points="16,3.5 19.6,11.6 28.5,12.5 21.8,18.4 23.7,27 16,22.4 8.3,27 10.2,18.4 3.5,12.5 12.4,11.6" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />}
      {kind === 'shape-heart' && <path d="M16 26.5 C5 19 4 8.5 11.5 8.5 C14.2 8.5 15.5 10.2 16 11.5 C16.5 10.2 17.8 8.5 20.5 8.5 C28 8.5 27 19 16 26.5 Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />}
      {kind === 'shape-arrow' && <polygon points="4,12.5 17.5,12.5 17.5,7 28,16 17.5,25 17.5,19.5 4,19.5" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />}
      {kind === 'shape-line' && <line x1="4" y1="16" x2="28" y2="16" stroke={color} strokeWidth={3.5} strokeLinecap="round" />}
    </svg>
  );
}

function getClipBoundsPct(
  clip: ClipItem,
  aspectW: number,
  aspectH: number
): { cx: number; cy: number; halfW: number; halfH: number; isFullFrame: boolean } {
  const cx = 50 + clip.posX;
  const cy = 50 + clip.posY;
  const scale = Math.max(0.15, clip.scale);
  const scaleX = Math.max(0.1, clip.scaleX ?? 1);
  const scaleY = Math.max(0.1, clip.scaleY ?? 1);
  let baseW = 96;
  let baseH = 96;
  let isFullFrame = true;
  if (clip.kind === 'text') {
    isFullFrame = false;
    const txt = clip.text || 'Texto';
    const lines = txt.split('\n');
    const maxLen = Math.max(4, ...lines.map((l) => l.length));
    const fs = clip.fontSize ?? 48;
    baseW = Math.min(92, Math.max(18, ((maxLen * fs * 0.62) / Math.max(1, aspectW)) * 100 + 8));
    baseH = Math.min(82, Math.max(12, ((lines.length * fs * 1.4) / Math.max(1, aspectH)) * 100 + 6));
  } else if (clip.kind === 'sticker') {
    isFullFrame = false;
    if (clip.stickerKind === 'shape-line') {
      baseW = 46;
      baseH = 12;
    } else if (
      clip.stickerKind === 'shape-rect' ||
      clip.stickerKind === 'shape-rounded' ||
      clip.stickerKind === 'shape-ellipse'
    ) {
      baseW = 44;
      baseH = 29;
    } else if (isGeometricShapeKind(clip.stickerKind)) {
      baseW = 34;
      baseH = 34;
    } else {
      baseW = 36;
      baseH = 28;
    }
  }
  return {
    cx,
    cy,
    halfW: (baseW * scale * scaleX) / 2,
    halfH: (baseH * scale * scaleY) / 2,
    isFullFrame,
  };
}

export const AlphaPlayerV1Window: React.FC<AlphaPlayerV1WindowProps> = ({
  onDirtyChange,
}) => {
  const [project, setProject] = useState<AlphaPlayerProject>(() => loadSavedProject());
  const [history, setHistory] = useState<ClipItem[][]>([]);
  const [future, setFuture] = useState<ClipItem[][]>([]);
  const [activeTab, setActiveTab] = useState<LeftTab>('media');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<'edit' | 'color' | 'mask' | 'fx' | 'fade' | 'audio'>('edit');

  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    () => project.clips[0]?.id ?? null
  );
  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [shuttleRate, setShuttleRate] = useState<number>(1);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [globalMuted, setGlobalMuted] = useState(false);
  const [rippleEnabled, setRippleEnabled] = useState(false);
  const [vuLevels, setVuLevels] = useState<{ l: number; r: number }>({ l: 0, r: 0 });
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [pxPerSec, setPxPerSec] = useState(64);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [previewingAudioId, setPreviewingAudioId] = useState<AudioSynthId | null>(null);
  const [repoMusic, setRepoMusic] = useState<RepoMusicTrack[]>([]);
  const [repoMusicLoading, setRepoMusicLoading] = useState(false);
  const [repoMusicError, setRepoMusicError] = useState<string | null>(null);
  const [repoMusicFolder, setRepoMusicFolder] = useState<string>('todas');
  const [repoMusicDurations, setRepoMusicDurations] = useState<Record<string, number>>({});
  const [previewingRepoUrl, setPreviewingRepoUrl] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [templateCategory, setTemplateCategory] = useState<TemplateCategoryId>('todos');
  const [templateQuery, setTemplateQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<FilterCategoryId>('todos');
  const [filterQuery, setFilterQuery] = useState('');
  const [lastPickedFilter, setLastPickedFilter] = useState<FilterPresetId>('none');

  // Sony Vegas Pro "Render As..." Export dialog state (MP4 H.264/AAC & WebM)
  const [exportOpen, setExportOpen] = useState(false);
  const [exportTitle, setExportTitle] = useState('');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('mp4');
  const [exportRes, setExportRes] = useState<ExportResolution>('720p');
  const [exportFps, setExportFps] = useState<24 | 30 | 60>(30);
  const [exportBitrate, setExportBitrate] = useState<number>(6);
  const [exportLoopOnly, setExportLoopOnly] = useState(false);
  const [exportIncludeAudio, setExportIncludeAudio] = useState(true);
  const [exportStreamToDisk, setExportStreamToDisk] = useState(true);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpValue, setJumpValue] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStage, setExportStage] = useState('Preparando…');
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);

  // Recording state
  const [recordingMode, setRecordingMode] = useState<'screen' | 'camera' | 'audio' | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [recordSeconds, setRecordSeconds] = useState(0);

  // Studio enhancement state (guides, subtitles, clipboard & context menu)
  const [showGuides, setShowGuides] = useState<CompositionGuideMode>('off');
  const [batchSubText, setBatchSubText] = useState('');
  const [batchSubDuration, setBatchSubDuration] = useState(2.5);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [clipMenu, setClipMenu] = useState<{ clipId: string; x: number; y: number } | null>(null);
  const [hasClipClipboard, setHasClipClipboard] = useState(false);
  const [hasStyleClipboard, setHasStyleClipboard] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [savedProjects, setSavedProjects] = useState<AlphaPlayerProject[]>(() =>
    listSavedProjects(project)
  );
  const [previewDragMode, setPreviewDragMode] = useState(true);
  const [previewHalfRes, setPreviewHalfRes] = useState(false);
  const [snapGuides, setSnapGuides] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });
  const [isDirtyLocal, setIsDirtyLocal] = useState(false);
  const [addLayerMenu, setAddLayerMenu] = useState<{ x: number; y: number } | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearAlsoMedia, setClearAlsoMedia] = useState(true);
  const [dragOverTrack, setDragOverTrack] = useState<{
    trackId: TrackId;
    allowed: boolean;
    reason?: string;
  } | null>(null);
  const [shapeCustomColor, setShapeCustomColor] = useState('#7c5cff');
  const [shapeCustomFilled, setShapeCustomFilled] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const subtitleFileInputRef = useRef<HTMLInputElement | null>(null);
  const projectJsonInputRef = useRef<HTMLInputElement | null>(null);
  const clipClipboardRef = useRef<ClipItem | null>(null);
  const styleClipboardRef = useRef<Partial<ClipItem> | null>(null);
  const previewDragRef = useRef<{
    clipId: string;
    mode: 'move' | 'resize' | 'squashX' | 'squashY';
    startX: number;
    startY: number;
    origPosX: number;
    origPosY: number;
    origScale: number;
    origScaleX: number;
    origScaleY: number;
    centerX: number;
    centerY: number;
    startDist: number;
    rectW: number;
    rectH: number;
    moved: boolean;
    undoPushed?: boolean;
  } | null>(null);
  const trackLaneRefs = useRef<Map<TrackId, HTMLDivElement>>(new Map());
  const audioEngineRef = useRef<AlphaPlayerAudioEngine | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const videoCacheRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const audioCacheRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const repoPreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const scrubbingRef = useRef(false);
  const exportCancelRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const triggeredSfxRef = useRef<Set<string>>(new Set());
  const playheadRef = useRef(playhead);
  playheadRef.current = playhead;
  const projectRef = useRef(project);
  projectRef.current = project;
  const historyRef = useRef(history);
  historyRef.current = history;
  const futureRef = useRef(future);
  futureRef.current = future;
  const shuttleRateRef = useRef(shuttleRate);
  shuttleRateRef.current = shuttleRate;

  const trackSettings: Record<TrackId, TrackSettings> = useMemo(
    () => project.trackSettings ?? DEFAULT_TRACK_SETTINGS,
    [project.trackSettings]
  );
  const allTracks: TrackMetaItem[] = useMemo(() => {
    const extras = project.extraTracks ?? [];
    const buildGroup = (kind: BaseTrackId): TrackMetaItem[] => {
      const base = TRACK_META.find((t) => t.id === kind)!;
      const customItems: TrackMetaItem[] = extras
        .filter((t) => t.kind === kind)
        .map((t) => ({
          id: t.id,
          kind,
          label: t.label,
          height: TRACK_KIND_META[kind].height,
          icon: getTrackIcon(kind),
          isCustom: true,
        }));
      // Top-to-bottom mirrors canvas stacking (higher layers above base for visual tracks)
      return kind === 'audio' ? [base, ...customItems] : [...customItems.reverse(), base];
    };
    return [
      ...buildGroup('text'),
      ...buildGroup('overlay'),
      ...buildGroup('video'),
      ...buildGroup('audio'),
    ];
  }, [project.extraTracks]);
  const markers: TimelineMarker[] = useMemo(() => project.markers ?? [], [project.markers]);
  const hasLoopRegion =
    typeof project.loopStart === 'number' &&
    typeof project.loopEnd === 'number' &&
    project.loopEnd > project.loopStart + 0.2;

  const [memoryProfile, setMemoryProfile] = useState(() => getEditorMemoryProfile());
  const maxUndoSteps = memoryProfile.maxUndoSteps;
  const [timelineViewport, setTimelineViewport] = useState<{ scrollLeft: number; width: number }>({
    scrollLeft: 0,
    width: 1000,
  });

  // Live heap monitoring: refresh profile periodically & prune undo stack automatically under pressure
  useEffect(() => {
    const refresh = () => {
      const next = getEditorMemoryProfile();
      setMemoryProfile(next);
      if (next.pressure !== 'normal' && historyRef.current.length > next.maxUndoSteps) {
        const trimmed = historyRef.current.slice(-next.maxUndoSteps);
        historyRef.current = trimmed;
        setHistory(trimmed);
      }
      if (next.pressure === 'critical' && futureRef.current.length > 5) {
        const trimmedF = futureRef.current.slice(0, 5);
        futureRef.current = trimmedF;
        setFuture(trimmedF);
      }
    };
    const id = window.setInterval(refresh, 10_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (exportOpen) {
      setMemoryProfile(getEditorMemoryProfile());
    }
  }, [exportOpen]);

  const totalDuration = useMemo(() => {
    const maxEnd = project.clips.reduce((acc, c) => Math.max(acc, c.start + c.duration), 0);
    return Math.max(5, Math.ceil(maxEnd * 10) / 10);
  }, [project.clips]);

  const safeMaxZoom = useMemo(() => getSafeMaxZoom(totalDuration), [totalDuration]);
  const effectivePxPerSec = useMemo(
    () => Math.max(TIMELINE_MIN_PX_PER_SEC, Math.min(safeMaxZoom, pxPerSec)),
    [pxPerSec, safeMaxZoom]
  );

  const timelineWidth = useMemo(() => {
    return Math.min(MAX_TIMELINE_WIDTH_PX, Math.max(920, Math.ceil((totalDuration + 8) * effectivePxPerSec)));
  }, [totalDuration, effectivePxPerSec]);

  useEffect(() => {
    const el = timelineScrollRef.current;
    if (!el) return;
    let raf = 0;
    const sync = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        setTimelineViewport({
          scrollLeft: el.scrollLeft,
          width: el.clientWidth || 1000,
        });
      });
    };
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      el.removeEventListener('scroll', sync);
      ro?.disconnect();
    };
  }, []);

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? null,
    [project.clips, selectedClipId]
  );

  const aspectInfo = ASPECT_RATIOS[project.aspectRatio];

  const notifyStatus = useCallback((msg: string) => {
    setStatusNote(msg);
    window.setTimeout(() => {
      setStatusNote((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Initialize audio engine & cleanup on unmount
  useEffect(() => {
    audioEngineRef.current = new AlphaPlayerAudioEngine();
    return () => {
      audioEngineRef.current?.dispose();
      audioEngineRef.current = null;
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      videoCacheRef.current.forEach((v) => {
        v.pause();
        v.src = '';
      });
      audioCacheRef.current.forEach((a) => {
        a.pause();
        a.src = '';
      });
      if (repoPreviewAudioRef.current) {
        repoPreviewAudioRef.current.pause();
        repoPreviewAudioRef.current.src = '';
        repoPreviewAudioRef.current = null;
      }
    };
  }, []);

  const fetchRepoMusic = useCallback(async (showToast = false) => {
    setRepoMusicLoading(true);
    setRepoMusicError(null);
    try {
      const resp = await fetch('/api/music', { cache: 'no-store' });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as {
        folder?: string;
        total?: number;
        tracks?: RepoMusicTrack[];
      };
      const tracks = Array.isArray(data.tracks) ? data.tracks : [];
      setRepoMusic(tracks);

      // Register MediaAssets + HTMLAudioElement metadata for instant playback/export
      setAssets((prev) => {
        const byId = new Map(prev.map((a) => [a.id, a]));
        let changed = false;
        for (const t of tracks) {
          if (!byId.has(t.id)) {
            byId.set(t.id, {
              id: t.id,
              name: t.name,
              kind: 'audio',
              duration: 12,
              url: t.url,
              color: '#10b981',
              waveform: makeTrackWaveform(t.id),
            });
            changed = true;
          }
        }
        return changed ? Array.from(byId.values()) : prev;
      });

      for (const t of tracks) {
        if (!audioCacheRef.current.has(t.id)) {
          const aud = new Audio();
          aud.preload = 'metadata';
          aud.src = t.url;
          aud.addEventListener('loadedmetadata', () => {
            if (Number.isFinite(aud.duration) && aud.duration > 0) {
              const dur = Number(aud.duration.toFixed(1));
              setRepoMusicDurations((prev) => (prev[t.id] === dur ? prev : { ...prev, [t.id]: dur }));
              setAssets((prev) =>
                prev.map((a) => (a.id === t.id ? { ...a, duration: dur } : a))
              );
            }
          });
          audioCacheRef.current.set(t.id, aud);
        }
      }

      if (showToast) {
        notifyStatus(
          tracks.length === 0
            ? 'Nenhum arquivo MP3 encontrado em public/music'
            : `${tracks.length} ${tracks.length === 1 ? 'música MP3 carregada' : 'músicas MP3 carregadas'} do repositório`
        );
      }
    } catch {
      setRepoMusicError('Não foi possível ler a pasta public/music.');
    } finally {
      setRepoMusicLoading(false);
    }
  }, [notifyStatus]);

  // Automatically scan public/music/*.mp3 when the editor opens
  useEffect(() => {
    void fetchRepoMusic(false);
  }, [fetchRepoMusic]);

  const commitClips = useCallback(
    (updater: (prev: ClipItem[]) => ClipItem[]) => {
      const prevProject = projectRef.current;
      const prevClips = prevProject.clips;
      const nextClips = updater(prevClips);
      const nextProject: AlphaPlayerProject = {
        ...prevProject,
        clips: nextClips,
        updatedAt: Date.now(),
      };
      const nextHistory = [...historyRef.current.slice(-(maxUndoSteps - 1)), prevClips];
      projectRef.current = nextProject;
      historyRef.current = nextHistory;
      futureRef.current = [];
      setProject(nextProject);
      setHistory(nextHistory);
      setFuture([]);
      onDirtyChange?.(true);
    },
    [maxUndoSteps, onDirtyChange]
  );

  const updateClipLive = useCallback((id: string, patch: Partial<ClipItem>) => {
    setProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
    onDirtyChange?.(true);
  }, [onDirtyChange]);

  const handleUndo = useCallback(() => {
    const curHistory = historyRef.current;
    if (curHistory.length === 0) return;
    const previous = curHistory[curHistory.length - 1];
    const nextHistory = curHistory.slice(0, -1);
    const prevProject = projectRef.current;
    const nextFuture = [prevProject.clips, ...futureRef.current.slice(0, maxUndoSteps - 1)];
    const nextProject: AlphaPlayerProject = {
      ...prevProject,
      clips: previous,
      updatedAt: Date.now(),
    };
    historyRef.current = nextHistory;
    futureRef.current = nextFuture;
    projectRef.current = nextProject;
    setHistory(nextHistory);
    setFuture(nextFuture);
    setProject(nextProject);
    onDirtyChange?.(true);
  }, [maxUndoSteps, onDirtyChange]);

  const handleRedo = useCallback(() => {
    const curFuture = futureRef.current;
    if (curFuture.length === 0) return;
    const next = curFuture[0];
    const nextFuture = curFuture.slice(1);
    const prevProject = projectRef.current;
    const nextHistory = [...historyRef.current.slice(-(maxUndoSteps - 1)), prevProject.clips];
    const nextProject: AlphaPlayerProject = {
      ...prevProject,
      clips: next,
      updatedAt: Date.now(),
    };
    futureRef.current = nextFuture;
    historyRef.current = nextHistory;
    projectRef.current = nextProject;
    setFuture(nextFuture);
    setHistory(nextHistory);
    setProject(nextProject);
    onDirtyChange?.(true);
  }, [maxUndoSteps, onDirtyChange]);

  const handleSave = useCallback(() => {
    const saved = { ...projectRef.current, updatedAt: Date.now() };
    saveProject(saved);
    setSavedProjects(upsertProjectInLibrary(saved));
    setIsDirtyLocal(false);
    onDirtyChange?.(false);
    notifyStatus('Projeto salvo localmente');
  }, [notifyStatus, onDirtyChange]);

  const handleOpenLibraryProject = useCallback(
    (id: string) => {
      const target = savedProjects.find((p) => p.id === id);
      if (!target) return;
      saveProject(target);
      setProject(target);
      projectRef.current = target;
      setHistory([]);
      historyRef.current = [];
      setFuture([]);
      futureRef.current = [];
      setPlayhead(0);
      setIsPlaying(false);
      setSelectedClipId(target.clips[0]?.id ?? null);
      setIsDirtyLocal(false);
      onDirtyChange?.(false);
      setProjectsOpen(false);
      notifyStatus(`Projeto aberto: ${target.name}`);
    },
    [notifyStatus, onDirtyChange, savedProjects]
  );

  const handleDuplicateLibraryProject = useCallback(
    (id: string) => {
      const target = savedProjects.find((p) => p.id === id);
      if (!target) return;
      const { clone, list } = duplicateProjectInLibrary(target);
      setSavedProjects(list);
      notifyStatus(`Cópia criada: ${clone.name}`);
    },
    [notifyStatus, savedProjects]
  );

  const handleDeleteLibraryProject = useCallback(
    (id: string) => {
      const next = removeProjectFromLibrary(id);
      setSavedProjects(next);
      notifyStatus('Projeto removido da biblioteca');
    },
    [notifyStatus]
  );

  // Track unsaved edits & auto-save every 10s when dirty
  useEffect(() => {
    if (history.length > 0) setIsDirtyLocal(true);
  }, [history.length]);

  useEffect(() => {
    if (!isDirtyLocal) return;
    const timer = window.setInterval(() => {
      const cur = { ...projectRef.current, updatedAt: Date.now() };
      saveProject(cur);
      setSavedProjects(upsertProjectInLibrary(cur));
      setIsDirtyLocal(false);
      onDirtyChange?.(false);
      const hhmm = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      notifyStatus(`Auto-salvo às ${hhmm}`);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [isDirtyLocal, notifyStatus, onDirtyChange]);

  const updateTrackSetting = useCallback(
    (track: TrackId, patch: Partial<TrackSettings>) => {
      setProject((prev) => {
        const cur = prev.trackSettings ?? DEFAULT_TRACK_SETTINGS;
        const base = cur[track] ?? DEFAULT_TRACK_SETTING;
        return {
          ...prev,
          trackSettings: {
            ...cur,
            [track]: { ...base, ...patch },
          },
          updatedAt: Date.now(),
        };
      });
      onDirtyChange?.(true);
    },
    [onDirtyChange]
  );

  const handleAddTrack = useCallback(
    (kind: BaseTrackId) => {
      const existingOfKind = (projectRef.current.extraTracks ?? []).filter((t) => t.kind === kind);
      let num = existingOfKind.length + 2;
      const usedIds = new Set((projectRef.current.extraTracks ?? []).map((t) => t.id));
      let newId: TrackId = `${kind}_${num}`;
      while (usedIds.has(newId)) {
        num += 1;
        newId = `${kind}_${num}`;
      }
      const newTrack: CustomTrackDef = {
        id: newId,
        kind,
        label: `${TRACK_KIND_META[kind].label} ${num}`,
      };
      setProject((prev) => {
        const curTs = prev.trackSettings ?? DEFAULT_TRACK_SETTINGS;
        return {
          ...prev,
          extraTracks: [...(prev.extraTracks ?? []), newTrack],
          trackSettings: {
            ...curTs,
            [newId]: { ...DEFAULT_TRACK_SETTING },
          },
          updatedAt: Date.now(),
        };
      });
      setAddLayerMenu(null);
      onDirtyChange?.(true);
      notifyStatus(`Camada adicionada: ${newTrack.label}`);
    },
    [notifyStatus, onDirtyChange]
  );

  const handleRemoveTrack = useCallback(
    (trackId: TrackId) => {
      const target = (projectRef.current.extraTracks ?? []).find((t) => t.id === trackId);
      if (!target) return;
      const removedClipsCount = projectRef.current.clips.filter((c) => c.track === trackId).length;
      if (removedClipsCount > 0) {
        setHistory((h) => [...h.slice(-(maxUndoSteps - 1)), projectRef.current.clips]);
        setFuture([]);
      }
      setProject((prev) => {
        const nextTs = { ...(prev.trackSettings ?? DEFAULT_TRACK_SETTINGS) };
        delete nextTs[trackId];
        return {
          ...prev,
          extraTracks: (prev.extraTracks ?? []).filter((t) => t.id !== trackId),
          trackSettings: nextTs,
          clips: prev.clips.filter((c) => c.track !== trackId),
          updatedAt: Date.now(),
        };
      });
      setSelectedClipId((cur) => {
        const sel = projectRef.current.clips.find((c) => c.id === cur);
        return sel?.track === trackId ? null : cur;
      });
      onDirtyChange?.(true);
      notifyStatus(
        removedClipsCount > 0
          ? `Camada ${target.label} removida (${removedClipsCount} clipe${removedClipsCount > 1 ? 's' : ''})`
          : `Camada ${target.label} removida`
      );
    },
    [maxUndoSteps, notifyStatus, onDirtyChange]
  );

  const handleAddMarker = useCallback(() => {
    const t = Number(playheadRef.current.toFixed(2));
    const existing = (projectRef.current.markers ?? []).find((m) => Math.abs(m.time - t) < 0.15);
    if (existing) {
      setProject((prev) => ({
        ...prev,
        markers: (prev.markers ?? []).filter((m) => m.id !== existing.id),
      }));
      notifyStatus('Marcador removido');
      return;
    }
    const idx = (projectRef.current.markers?.length ?? 0) + 1;
    const mk: TimelineMarker = {
      id: uid('mk'),
      time: t,
      label: `M${idx}`,
      color: '#f59e0b',
    };
    setProject((prev) => ({
      ...prev,
      markers: [...(prev.markers ?? []), mk].sort((a, b) => a.time - b.time),
    }));
    onDirtyChange?.(true);
    notifyStatus(`Marcador ${mk.label} em ${formatTimecodeSMPTE(t, projectRef.current.fps)}`);
  }, [notifyStatus, onDirtyChange]);

  const handleRemoveMarker = useCallback(
    (id: string) => {
      setProject((prev) => ({
        ...prev,
        markers: (prev.markers ?? []).filter((m) => m.id !== id),
      }));
      onDirtyChange?.(true);
    },
    [onDirtyChange]
  );

  const handleUpdateMarkerLabel = useCallback(
    (id: string, label: string) => {
      setProject((prev) => ({
        ...prev,
        markers: (prev.markers ?? []).map((m) => (m.id === id ? { ...m, label } : m)),
      }));
      onDirtyChange?.(true);
    },
    [onDirtyChange]
  );

  const handleJumpMarker = useCallback(
    (dir: -1 | 1) => {
      const list = [...(projectRef.current.markers ?? [])].sort((a, b) => a.time - b.time);
      if (list.length === 0) {
        notifyStatus('Nenhum marcador na linha do tempo');
        return;
      }
      const cur = playheadRef.current;
      const target =
        dir > 0
          ? list.find((m) => m.time > cur + 0.08) ?? list[0]
          : [...list].reverse().find((m) => m.time < cur - 0.08) ?? list[list.length - 1];
      setIsPlaying(false);
      setPlayhead(target.time);
      notifyStatus(`Marcador: ${target.label}`);
    },
    [notifyStatus]
  );

  const handlePackTrackClips = useCallback(
    (trackOverride?: TrackId) => {
      const sel = projectRef.current.clips.find((c) => c.id === selectedClipId);
      const targetTrack: TrackId = trackOverride ?? sel?.track ?? 'video';
      const trackClips = projectRef.current.clips.filter((c) => c.track === targetTrack);
      if (trackClips.length === 0) {
        notifyStatus('Trilha vazia — nada para compactar');
        return;
      }
      let cursor = 0;
      const movedMap = new Map<string, number>();
      [...trackClips]
        .sort((a, b) => a.start - b.start)
        .forEach((clip) => {
          movedMap.set(clip.id, Number(cursor.toFixed(2)));
          cursor += clip.duration;
        });
      const changed = trackClips.some(
        (c) => Math.abs((movedMap.get(c.id) ?? c.start) - c.start) > 0.01
      );
      if (!changed) {
        notifyStatus('Sem lacunas nesta trilha');
        return;
      }
      commitClips((prev) =>
        prev.map((c) => (movedMap.has(c.id) ? { ...c, start: movedMap.get(c.id)! } : c))
      );
      const label = allTracks.find((t) => t.id === targetTrack)?.label ?? targetTrack;
      notifyStatus(`Lacunas fechadas na trilha ${label}`);
    },
    [allTracks, commitClips, notifyStatus, selectedClipId]
  );

  const handleSnapshotPng = useCallback(
    (addToMedia = false) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        notifyStatus('Canvas de prévia indisponível');
        return;
      }
      const secTag = `${Math.floor(playheadRef.current)}s`;
      const filename = sanitizeVideoFileName(`${projectRef.current.name || 'quadro'}_${secTag}`, 'png');
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            notifyStatus('Falha ao capturar quadro');
            return;
          }
          const url = URL.createObjectURL(blob);
          if (addToMedia) {
            const id = uid('snap');
            const img = new Image();
            img.src = url;
            imageCacheRef.current.set(id, img);
            setAssets((prev) => [
              {
                id,
                name: filename,
                kind: 'image',
                duration: 5,
                url,
                width: canvas.width,
                height: canvas.height,
                color: '#0ea5e9',
              },
              ...prev,
            ]);
            notifyStatus(`Quadro salvo na Mídia: ${filename}`);
            return;
          }
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
          notifyStatus(`Snapshot exportado: ${filename}`);
        },
        'image/png'
      );
    },
    [notifyStatus]
  );

  const handleImportSubtitleFile = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const text = await file.text();
        const cues = parseSubtitleFile(text);
        if (cues.length === 0) {
          notifyStatus('Nenhuma legenda válida encontrada (.srt / .vtt)');
          return;
        }
        const newClips = buildSubtitleClipsFromCues(cues);
        commitClips((prev) => [...prev, ...newClips]);
        setSelectedClipId(newClips[0]?.id ?? null);
        notifyStatus(`${newClips.length} legendas importadas de ${file.name}`);
      } catch {
        notifyStatus('Erro ao ler arquivo de legenda');
      }
    },
    [commitClips, notifyStatus]
  );

  const handleExportSrt = useCallback(() => {
    const srt = exportClipsToSrt(projectRef.current.clips);
    if (!srt.trim()) {
      notifyStatus('Nenhum clipe de texto/legenda para exportar');
      return;
    }
    const filename = sanitizeVideoFileName(projectRef.current.name || 'legendas', 'srt');
    const blob = new Blob([srt], { type: 'application/x-subrip;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    notifyStatus(`Legendas exportadas: ${filename}`);
  }, [notifyStatus]);

  const handleAddQuickSubtitle = useCallback(() => {
    const start = Number(playheadRef.current.toFixed(2));
    const cues = buildSubtitleClipsFromCues([
      {
        start,
        end: start + Math.max(0.8, batchSubDuration || 2.5),
        text: 'Nova legenda',
      },
    ]);
    commitClips((prev) => [...prev, ...cues]);
    setSelectedClipId(cues[0]?.id ?? null);
    setInspectorTab('edit');
    setInspectorOpen(true);
    notifyStatus('Legenda adicionada na agulha');
  }, [batchSubDuration, commitClips, notifyStatus]);

  const handleGenerateBatchSubtitles = useCallback(() => {
    const newClips = buildSubtitleClipsFromLines(
      batchSubText,
      playheadRef.current,
      batchSubDuration,
      0.15
    );
    if (newClips.length === 0) {
      notifyStatus('Digite pelo menos uma linha de legenda');
      return;
    }
    commitClips((prev) => [...prev, ...newClips]);
    setSelectedClipId(newClips[0]?.id ?? null);
    setBatchSubText('');
    notifyStatus(`${newClips.length} legendas adicionadas na linha do tempo`);
  }, [batchSubDuration, batchSubText, commitClips, notifyStatus]);

  const handleExportProjectJson = useCallback(() => {
    const filename = sanitizeVideoFileName(projectRef.current.name || 'projeto', 'alpha.json');
    const blob = new Blob([JSON.stringify(projectRef.current, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    notifyStatus(`Backup exportado: ${filename}`);
  }, [notifyStatus]);

  const handleImportProjectJson = useCallback(
    async (file: File | null) => {
      if (!file) return;
      try {
        const raw = JSON.parse(await file.text()) as unknown;
        const parsed = validateImportedProject(raw);
        if (!parsed) {
          notifyStatus('Arquivo JSON de projeto inválido');
          return;
        }
        setProject(parsed);
        projectRef.current = parsed;
        setHistory([]);
        historyRef.current = [];
        setFuture([]);
        futureRef.current = [];
        setPlayhead(0);
        setIsPlaying(false);
        setSelectedClipId(parsed.clips[0]?.id ?? null);
        saveProject(parsed);
        onDirtyChange?.(false);
        notifyStatus(`Projeto carregado: ${parsed.name}`);
      } catch {
        notifyStatus('Erro ao importar arquivo JSON');
      }
    },
    [notifyStatus, onDirtyChange]
  );

  const handleSetLoopIn = useCallback(() => {
    const t = Number(playheadRef.current.toFixed(2));
    setProject((prev) => ({
      ...prev,
      loopStart: t,
      loopEnd:
        typeof prev.loopEnd === 'number' && prev.loopEnd > t + 0.25
          ? prev.loopEnd
          : Number((t + 4).toFixed(2)),
    }));
    setLoopEnabled(true);
    onDirtyChange?.(true);
    notifyStatus(`Loop In: ${formatTimecodeSMPTE(t, projectRef.current.fps)}`);
  }, [notifyStatus, onDirtyChange]);

  const handleSetLoopOut = useCallback(() => {
    const t = Number(playheadRef.current.toFixed(2));
    setProject((prev) => ({
      ...prev,
      loopStart:
        typeof prev.loopStart === 'number' && prev.loopStart < t - 0.25 ? prev.loopStart : 0,
      loopEnd: Math.max(0.5, t),
    }));
    setLoopEnabled(true);
    onDirtyChange?.(true);
    notifyStatus(`Loop Out: ${formatTimecodeSMPTE(t, projectRef.current.fps)}`);
  }, [notifyStatus, onDirtyChange]);

  const handleClearLoopRegion = useCallback(() => {
    setProject((prev) => ({ ...prev, loopStart: null, loopEnd: null }));
    setExportLoopOnly(false);
    notifyStatus('Loop Region limpa');
  }, [notifyStatus]);

  const handleSplitAtPlayhead = useCallback(
    (allTracks = false) => {
      const t = playheadRef.current;
      const ts = projectRef.current.trackSettings ?? DEFAULT_TRACK_SETTINGS;

      if (allTracks) {
        const targets = projectRef.current.clips.filter(
          (c) => !(ts[c.track]?.locked) && t > c.start + 0.15 && t < c.start + c.duration - 0.15
        );
        if (targets.length === 0) {
          notifyStatus('Nenhum clipe sob a agulha para dividir');
          return;
        }
        const targetIds = new Set(targets.map((c) => c.id));
        commitClips((prev) =>
          prev.flatMap((c) => {
            if (!targetIds.has(c.id)) return [c];
            const leftDur = Number((t - c.start).toFixed(2));
            const rightDur = Number((c.duration - leftDur).toFixed(2));
            return [
              { ...c, duration: leftDur, fadeOut: 0 },
              {
                ...c,
                id: uid('clip'),
                start: t,
                duration: rightDur,
                trimStart: Number((c.trimStart + leftDur * c.speed).toFixed(2)),
                fadeIn: 0,
                transitionIn: 'none',
              },
            ];
          })
        );
        notifyStatus(`${targets.length} clipes divididos`);
        return;
      }

      const target =
        (selectedClipId &&
          projectRef.current.clips.find(
            (c) =>
              c.id === selectedClipId &&
              !(ts[c.track]?.locked) &&
              t > c.start + 0.15 &&
              t < c.start + c.duration - 0.15
          )) ||
        projectRef.current.clips.find(
          (c) =>
            c.track === 'video' &&
            !(ts.video?.locked) &&
            t > c.start + 0.15 &&
            t < c.start + c.duration - 0.15
        );
      if (!target) {
        notifyStatus('Posicione a agulha dentro de um clipe desbloqueado para dividir');
        return;
      }
      const leftDur = Number((t - target.start).toFixed(2));
      const rightDur = Number((target.duration - leftDur).toFixed(2));
      const secondId = uid('clip');
      commitClips((prev) =>
        prev.flatMap((c) => {
          if (c.id !== target.id) return [c];
          return [
            { ...c, duration: leftDur, fadeOut: 0 },
            {
              ...c,
              id: secondId,
              start: t,
              duration: rightDur,
              trimStart: Number((c.trimStart + leftDur * c.speed).toFixed(2)),
              fadeIn: 0,
              transitionIn: 'none',
            },
          ];
        })
      );
      setSelectedClipId(secondId);
      notifyStatus('Clipe dividido');
    },
    [commitClips, notifyStatus, selectedClipId]
  );

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedClip) return;
    const copyId = uid('clip');
    const clone: ClipItem = {
      ...selectedClip,
      id: copyId,
      start: Number((selectedClip.start + selectedClip.duration).toFixed(2)),
      adjustments: { ...selectedClip.adjustments },
      keyframes: selectedClip.keyframes?.map((k) => ({ ...k, id: uid('kf') })),
    };
    commitClips((prev) => [...prev, clone]);
    setSelectedClipId(copyId);
    notifyStatus('Clipe duplicado');
  }, [commitClips, notifyStatus, selectedClip]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedClipId) return;
    const target = projectRef.current.clips.find((c) => c.id === selectedClipId);
    const ts = projectRef.current.trackSettings ?? DEFAULT_TRACK_SETTINGS;
    if (target && ts[target.track]?.locked) {
      notifyStatus('Esta trilha está bloqueada');
      return;
    }
    commitClips((prev) => {
      const removed = prev.find((c) => c.id === selectedClipId);
      const filtered = prev.filter((c) => c.id !== selectedClipId);
      if (rippleEnabled && removed) {
        return filtered.map((c) =>
          c.track === removed.track && c.start >= removed.start + removed.duration - 0.05
            ? { ...c, start: Math.max(0, Number((c.start - removed.duration).toFixed(2))) }
            : c
        );
      }
      return filtered;
    });
    setSelectedClipId(null);
    notifyStatus(rippleEnabled ? 'Clipe removido (Ripple)' : 'Clipe removido');
  }, [commitClips, notifyStatus, rippleEnabled, selectedClipId]);

  const handleCopyClip = useCallback(
    (clipId?: string) => {
      const targetId = clipId ?? selectedClipId;
      const target = projectRef.current.clips.find((c) => c.id === targetId);
      if (!target) {
        notifyStatus('Selecione um clipe para copiar');
        return;
      }
      clipClipboardRef.current = {
        ...target,
        adjustments: { ...target.adjustments },
        vegasFx: target.vegasFx
          ? {
              ...target.vegasFx,
              chromaKey: { ...target.vegasFx.chromaKey },
            }
          : undefined,
        audioFx: target.audioFx ? { ...target.audioFx } : undefined,
        keyframes: target.keyframes?.map((k) => ({ ...k })),
      };
      setHasClipClipboard(true);
      notifyStatus(`Copiado: ${target.name}`);
    },
    [notifyStatus, selectedClipId]
  );

  const handleCutClip = useCallback(
    (clipId?: string) => {
      const targetId = clipId ?? selectedClipId;
      const target = projectRef.current.clips.find((c) => c.id === targetId);
      if (!target) return;
      const ts = projectRef.current.trackSettings ?? DEFAULT_TRACK_SETTINGS;
      if (ts[target.track]?.locked) {
        notifyStatus('Esta trilha está bloqueada');
        return;
      }
      handleCopyClip(target.id);
      commitClips((prev) => {
        const filtered = prev.filter((c) => c.id !== target.id);
        if (rippleEnabled) {
          return filtered.map((c) =>
            c.track === target.track && c.start >= target.start + target.duration - 0.05
              ? { ...c, start: Math.max(0, Number((c.start - target.duration).toFixed(2))) }
              : c
          );
        }
        return filtered;
      });
      setSelectedClipId(null);
      notifyStatus(`Recortado: ${target.name}`);
    },
    [commitClips, handleCopyClip, notifyStatus, rippleEnabled, selectedClipId]
  );

  const handlePasteClipAtPlayhead = useCallback(() => {
    const source = clipClipboardRef.current;
    if (!source) {
      notifyStatus('Área de transferência vazia');
      return;
    }
    const ts = projectRef.current.trackSettings ?? DEFAULT_TRACK_SETTINGS;
    if (ts[source.track]?.locked) {
      notifyStatus('A trilha de destino está bloqueada');
      return;
    }
    const newId = uid('clip');
    const pasted: ClipItem = {
      ...source,
      id: newId,
      start: Number(Math.max(0, playheadRef.current).toFixed(2)),
      adjustments: { ...source.adjustments },
      vegasFx: source.vegasFx
        ? { ...source.vegasFx, chromaKey: { ...source.vegasFx.chromaKey } }
        : undefined,
      audioFx: source.audioFx ? { ...source.audioFx } : undefined,
      keyframes: source.keyframes?.map((k) => ({ ...k, id: uid('kf') })),
    };
    commitClips((prev) => [...prev, pasted]);
    setSelectedClipId(newId);
    notifyStatus(`Colado na agulha: ${source.name}`);
  }, [commitClips, notifyStatus]);

  const handleCopyAttributes = useCallback(
    (clipId?: string) => {
      const targetId = clipId ?? selectedClipId;
      const target = projectRef.current.clips.find((c) => c.id === targetId);
      if (!target) {
        notifyStatus('Selecione um clipe para copiar atributos');
        return;
      }
      styleClipboardRef.current = {
        filter: target.filter,
        adjustments: { ...target.adjustments },
        vegasFx: target.vegasFx
          ? { ...target.vegasFx, chromaKey: { ...target.vegasFx.chromaKey } }
          : undefined,
        audioFx: target.audioFx ? { ...target.audioFx } : undefined,
        scale: target.scale,
        posX: target.posX,
        posY: target.posY,
        rotation: target.rotation,
        flipH: target.flipH,
        flipV: target.flipV,
        opacity: target.opacity,
        fadeIn: target.fadeIn,
        fadeOut: target.fadeOut,
        fadeCurve: target.fadeCurve,
        transitionIn: target.transitionIn,
        transitionOut: target.transitionOut,
        fontSize: target.fontSize,
        textColor: target.textColor,
        bgColor: target.bgColor,
        textStyle: target.textStyle,
        textAlign: target.textAlign,
        textAnim: target.textAnim,
      };
      setHasStyleClipboard(true);
      notifyStatus('Atributos copiados (Ctrl+Shift+V para colar)');
    },
    [notifyStatus, selectedClipId]
  );

  const handlePasteAttributes = useCallback(
    (clipId?: string) => {
      const attrs = styleClipboardRef.current;
      if (!attrs) {
        notifyStatus('Nenhum atributo copiado ainda');
        return;
      }
      const targetId = clipId ?? selectedClipId;
      const target = projectRef.current.clips.find((c) => c.id === targetId);
      if (!target) {
        notifyStatus('Selecione um clipe para colar atributos');
        return;
      }
      commitClips((prev) =>
        prev.map((c) => {
          if (c.id !== target.id) return c;
          const next: ClipItem = {
            ...c,
            filter: attrs.filter ?? c.filter,
            adjustments: attrs.adjustments ? { ...attrs.adjustments } : c.adjustments,
            vegasFx: attrs.vegasFx
              ? { ...attrs.vegasFx, chromaKey: { ...attrs.vegasFx.chromaKey } }
              : c.vegasFx,
            audioFx: attrs.audioFx ? { ...attrs.audioFx } : c.audioFx,
            fadeIn: attrs.fadeIn ?? c.fadeIn,
            fadeOut: attrs.fadeOut ?? c.fadeOut,
            fadeCurve: attrs.fadeCurve ?? c.fadeCurve,
            transitionIn: attrs.transitionIn ?? c.transitionIn,
            transitionOut: attrs.transitionOut ?? c.transitionOut,
          };
          if (c.kind !== 'audio') {
            next.scale = attrs.scale ?? c.scale;
            next.posX = attrs.posX ?? c.posX;
            next.posY = attrs.posY ?? c.posY;
            next.rotation = attrs.rotation ?? c.rotation;
            next.flipH = attrs.flipH ?? c.flipH;
            next.flipV = attrs.flipV ?? c.flipV;
            next.opacity = attrs.opacity ?? c.opacity;
          }
          if (c.kind === 'text') {
            next.fontSize = attrs.fontSize ?? c.fontSize;
            next.textColor = attrs.textColor ?? c.textColor;
            next.bgColor = attrs.bgColor ?? c.bgColor;
            next.textStyle = attrs.textStyle ?? c.textStyle;
            next.textAlign = attrs.textAlign ?? c.textAlign;
            next.textAnim = attrs.textAnim ?? c.textAnim;
          }
          return next;
        })
      );
      notifyStatus(`Atributos colados em ${target.name}`);
    },
    [commitClips, notifyStatus, selectedClipId]
  );

  const handleFreezeFrame = useCallback(
    (durationSec = 3) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        notifyStatus('Canvas indisponível para congelar quadro');
        return;
      }
      const freezeAt = Number(Math.max(0, playheadRef.current).toFixed(2));
      const dur = Math.max(0.5, durationSec);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            notifyStatus('Falha ao gerar quadro congelado');
            return;
          }
          const url = URL.createObjectURL(blob);
          const id = uid('frz');
          const img = new Image();
          img.src = url;
          imageCacheRef.current.set(id, img);
          const label = `Quadro congelado (${formatTimecode(freezeAt)})`;
          setAssets((prev) => [
            {
              id,
              name: label,
              kind: 'image',
              duration: dur,
              url,
              width: canvas.width,
              height: canvas.height,
              color: '#06b6d4',
            },
            ...prev,
          ]);
          const freezeClip: ClipItem = {
            ...makeBaseClip({
              id: uid('clip'),
              track: 'video',
              name: label,
              kind: 'image',
              start: freezeAt,
              duration: dur,
              assetId: id,
              sourceUrl: url,
              color: '#0891b2',
            }),
          };
          commitClips((prev) => {
            const out: ClipItem[] = [];
            const activeTarget = prev.find(
              (c) =>
                c.track === 'video' &&
                freezeAt > c.start + 0.15 &&
                freezeAt < c.start + c.duration - 0.15
            );
            for (const c of prev) {
              if (activeTarget && c.id === activeTarget.id) {
                const leftDur = Number((freezeAt - c.start).toFixed(2));
                const rightDur = Number((c.duration - leftDur).toFixed(2));
                out.push({ ...c, duration: leftDur, fadeOut: 0 });
                out.push(freezeClip);
                out.push({
                  ...c,
                  id: uid('clip'),
                  start: Number((freezeAt + dur).toFixed(2)),
                  duration: rightDur,
                  trimStart: c.trimStart + leftDur * c.speed,
                  fadeIn: 0,
                  transitionIn: 'none',
                });
              } else if (c.track === 'video' && c.start >= freezeAt - 0.05 && (activeTarget || rippleEnabled)) {
                out.push({ ...c, start: Number((c.start + dur).toFixed(2)) });
              } else {
                out.push(c);
              }
            }
            if (!activeTarget) {
              out.push(freezeClip);
            }
            return out;
          });
          setSelectedClipId(freezeClip.id);
          notifyStatus(`Quadro congelado por ${dur}s na agulha`);
        },
        'image/png'
      );
    },
    [commitClips, notifyStatus, rippleEnabled]
  );

  const handleMoveClipToTrack = useCallback(
    (clipId: string, track: TrackId) => {
      const ts = projectRef.current.trackSettings ?? DEFAULT_TRACK_SETTINGS;
      if (ts[track]?.locked) {
        notifyStatus('A trilha de destino está bloqueada');
        return;
      }
      commitClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, track } : c)));
      const label = allTracks.find((t) => t.id === track)?.label ?? track;
      notifyStatus(`Clipe movido para trilha ${label}`);
    },
    [allTracks, commitClips, notifyStatus]
  );

  const handleSquashToUpperLayers = useCallback(
    (clipIdOverride?: string) => {
      const targetId = clipIdOverride ?? selectedClipId;
      const curProj = projectRef.current;
      const target = curProj.clips.find((c) => c.id === targetId);
      if (!target || target.kind === 'audio') {
        notifyStatus('Selecione um objeto visual para amassar');
        return;
      }
      const ts = curProj.trackSettings ?? DEFAULT_TRACK_SETTINGS;
      if (ts[target.track]?.locked) {
        notifyStatus('Esta trilha está bloqueada');
        return;
      }

      const order = getAllVisualTrackOrder(curProj.extraTracks);
      const myIdx = order.indexOf(target.track);
      if (myIdx < 0) return;

      const upperTrackIds = new Set(order.slice(myIdx + 1));
      const curTime = playheadRef.current;
      const checkTime =
        curTime >= target.start && curTime < target.start + target.duration
          ? curTime
          : target.start + Math.min(0.2, target.duration / 2);

      const upperClips = curProj.clips.filter(
        (c) =>
          c.id !== target.id &&
          upperTrackIds.has(c.track) &&
          c.kind !== 'audio' &&
          isTrackAudible(c.track, ts) &&
          checkTime >= c.start &&
          checkTime < c.start + c.duration
      );

      if (upperClips.length === 0) {
        notifyStatus('Nenhum objeto nas camadas acima neste instante');
        return;
      }

      let freeLeft = 0;
      let freeRight = 100;
      let freeTop = 0;
      let freeBottom = 100;

      for (const u of upperClips) {
        if (u.kind === 'sticker' && u.stickerKind === 'frame-cinema') {
          freeTop = Math.max(freeTop, 11);
          freeBottom = Math.min(freeBottom, 89);
          continue;
        }
        const b = getClipBoundsPct(u, aspectInfo.w, aspectInfo.h);
        const uL = Math.max(0, Math.min(100, b.cx - b.halfW));
        const uR = Math.max(0, Math.min(100, b.cx + b.halfW));
        const uT = Math.max(0, Math.min(100, b.cy - b.halfH));
        const uB = Math.max(0, Math.min(100, b.cy + b.halfH));

        if (uR <= freeLeft || uL >= freeRight || uB <= freeTop || uT >= freeBottom) continue;

        const candidates = [
          { l: freeLeft, r: freeRight, t: freeTop, b: uT },
          { l: freeLeft, r: freeRight, t: uB, b: freeBottom },
          { l: freeLeft, r: uL, t: freeTop, b: freeBottom },
          { l: uR, r: freeRight, t: freeTop, b: freeBottom },
        ]
          .map((rect) => ({
            ...rect,
            area: Math.max(0, rect.r - rect.l) * Math.max(0, rect.b - rect.t),
          }))
          .sort((a, b) => b.area - a.area);

        const best = candidates[0];
        if (best && best.area >= 40) {
          freeLeft = best.l;
          freeRight = best.r;
          freeTop = best.t;
          freeBottom = best.b;
        }
      }

      const freeW = Math.max(8, freeRight - freeLeft);
      const freeH = Math.max(8, freeBottom - freeTop);
      const padX = Math.min(1.5, freeW * 0.05);
      const padY = Math.min(1.5, freeH * 0.05);
      const slotW = Math.max(6, freeW - padX * 2);
      const slotH = Math.max(6, freeH - padY * 2);
      const slotCx = freeLeft + freeW / 2;
      const slotCy = freeTop + freeH / 2;

      const myBase = getClipBoundsPct(
        { ...target, scale: 1, scaleX: 1, scaleY: 1, posX: 0, posY: 0 },
        aspectInfo.w,
        aspectInfo.h
      );
      const baseW = Math.max(8, myBase.halfW * 2);
      const baseH = Math.max(8, myBase.halfH * 2);

      const nextScaleX = Math.max(0.1, Math.min(4, Number((slotW / baseW).toFixed(2))));
      const nextScaleY = Math.max(0.1, Math.min(4, Number((slotH / baseH).toFixed(2))));
      const nextPosX = Math.max(-100, Math.min(100, Math.round(slotCx - 50)));
      const nextPosY = Math.max(-100, Math.min(100, Math.round(slotCy - 50)));

      setHistory((h) => [...h.slice(-(maxUndoSteps - 1)), curProj.clips]);
      setFuture([]);
      updateClipLive(target.id, {
        scale: 1,
        scaleX: nextScaleX,
        scaleY: nextScaleY,
        posX: nextPosX,
        posY: nextPosY,
      });
      notifyStatus(
        `Amassado às camadas acima (${Math.round(nextScaleX * 100)}% × ${Math.round(nextScaleY * 100)}%)`
      );
    },
    [aspectInfo.h, aspectInfo.w, maxUndoSteps, notifyStatus, selectedClipId, updateClipLive]
  );

  const handleSetLoopToClip = useCallback(
    (clipId: string) => {
      const target = projectRef.current.clips.find((c) => c.id === clipId);
      if (!target) return;
      setProject((p) => ({
        ...p,
        loopStart: Number(target.start.toFixed(2)),
        loopEnd: Number((target.start + target.duration).toFixed(2)),
      }));
      setLoopEnabled(true);
      onDirtyChange?.(true);
      notifyStatus(`Loop ajustado para: ${target.name}`);
    },
    [notifyStatus, onDirtyChange]
  );

  const handleApplyColorToAll = useCallback(() => {
    const sel = projectRef.current.clips.find((c) => c.id === selectedClipId);
    if (!sel) return;
    const targets = projectRef.current.clips.filter(
      (c) => c.kind === 'video' || c.kind === 'image' || c.kind === 'scene' || c.kind === 'sticker'
    );
    if (targets.length === 0) return;
    commitClips((prev) =>
      prev.map((c) =>
        c.kind === 'video' || c.kind === 'image' || c.kind === 'scene' || c.kind === 'sticker'
          ? { ...c, filter: sel.filter, adjustments: { ...sel.adjustments } }
          : c
      )
    );
    notifyStatus(`Cor e filtro aplicados em ${targets.length} clipes`);
  }, [commitClips, notifyStatus, selectedClipId]);

  const handleApplyFxToAll = useCallback(() => {
    const sel = projectRef.current.clips.find((c) => c.id === selectedClipId);
    if (!sel || !sel.vegasFx) {
      notifyStatus('Nenhum efeito FX ativo neste clipe');
      return;
    }
    const targets = projectRef.current.clips.filter((c) => c.kind !== 'audio');
    commitClips((prev) =>
      prev.map((c) =>
        c.kind !== 'audio'
          ? {
              ...c,
              vegasFx: {
                ...sel.vegasFx!,
                chromaKey: { ...sel.vegasFx!.chromaKey },
              },
            }
          : c
      )
    );
    notifyStatus(`FX aplicado em ${targets.length} clipes`);
  }, [commitClips, notifyStatus, selectedClipId]);

  const handleApplyFadeToAll = useCallback(() => {
    const sel = projectRef.current.clips.find((c) => c.id === selectedClipId);
    if (!sel) return;
    commitClips((prev) =>
      prev.map((c) => ({
        ...c,
        fadeIn: sel.fadeIn,
        fadeOut: sel.fadeOut,
        fadeCurve: sel.fadeCurve,
        transitionIn: sel.transitionIn,
        transitionOut: sel.transitionOut,
      }))
    );
    notifyStatus('Fade e transição aplicados em todos os clipes');
  }, [commitClips, notifyStatus, selectedClipId]);

  const handleApplyAudioEqToAll = useCallback(() => {
    const sel = projectRef.current.clips.find((c) => c.id === selectedClipId);
    if (!sel || !sel.audioFx) {
      notifyStatus('Ajuste o EQ antes de aplicar em todos');
      return;
    }
    const targets = projectRef.current.clips.filter(
      (c) => c.kind === 'audio' || c.kind === 'video'
    );
    commitClips((prev) =>
      prev.map((c) =>
        c.kind === 'audio' || c.kind === 'video'
          ? { ...c, audioFx: { ...sel.audioFx! } }
          : c
      )
    );
    notifyStatus(`EQ de áudio aplicado em ${targets.length} clipes`);
  }, [commitClips, notifyStatus, selectedClipId]);

  const handleApplyTextStyleToAll = useCallback(() => {
    const sel = projectRef.current.clips.find((c) => c.id === selectedClipId);
    if (!sel || sel.kind !== 'text') return;
    const textTargets = projectRef.current.clips.filter((c) => c.kind === 'text');
    commitClips((prev) =>
      prev.map((c) =>
        c.kind === 'text'
          ? {
              ...c,
              fontSize: sel.fontSize,
              textColor: sel.textColor,
              bgColor: sel.bgColor,
              textStyle: sel.textStyle,
              textAlign: sel.textAlign,
              textAnim: sel.textAnim,
              posY: sel.posY,
            }
          : c
      )
    );
    notifyStatus(`Estilo aplicado em ${textTargets.length} texto(s)/legenda(s)`);
  }, [commitClips, notifyStatus, selectedClipId]);

  const handleFitTimeline = useCallback(() => {
    const availW = Math.max(320, (timelineScrollRef.current?.clientWidth || 1000) - 180);
    const fit = availW / Math.max(5, totalDuration + 4);
    setPxPerSec(Math.max(TIMELINE_MIN_PX_PER_SEC, Math.min(safeMaxZoom, Number(fit.toFixed(2)))));
  }, [safeMaxZoom, totalDuration]);

  // Dismiss clip context menu on global click or Escape
  useEffect(() => {
    if (!clipMenu) return;
    const close = () => setClipMenu(null);
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClipMenu(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onEsc);
    };
  }, [clipMenu]);

  const drawCanvas = useCallback(
    (time: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const assetMap = new Map(assets.map((a) => [a.id, a]));
      const ts = projectRef.current.trackSettings ?? DEFAULT_TRACK_SETTINGS;
      const visibleClips = projectRef.current.clips.filter((c) => isTrackAudible(c.track, ts));
      renderFrameToCanvas(
        ctx,
        canvas.width,
        canvas.height,
        visibleClips,
        projectRef.current.bgColor,
        time,
        {
          assets: assetMap,
          images: imageCacheRef.current,
          videos: videoCacheRef.current,
          trackSettings: ts,
          extraTracks: projectRef.current.extraTracks,
          letterbox: Boolean(projectRef.current.letterbox),
        }
      );
    },
    [assets]
  );

  // Ctrl/Cmd + Mouse Wheel zooms timeline smoothly
  useEffect(() => {
    const scroller = timelineScrollRef.current;
    if (!scroller) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      setPxPerSec((prev) =>
        Math.max(TIMELINE_MIN_PX_PER_SEC, Math.min(safeMaxZoom, Number((prev * factor).toFixed(2))))
      );
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [safeMaxZoom]);

  // Sync HTMLVideoElement & HTMLAudioElement playback positions when scrubbing or playing
  const syncMediaElements = useCallback(
    (time: number, playing: boolean) => {
      const ts = projectRef.current.trackSettings ?? DEFAULT_TRACK_SETTINGS;
      for (const clip of projectRef.current.clips) {
        const audioKey = clip.assetId ?? clip.sourceUrl;
        if (!audioKey) continue;
        const active = time >= clip.start && time < clip.start + clip.duration;
        const targetTime = Math.max(0, clip.trimStart + (time - clip.start) * clip.speed);
        const trackAud = isTrackAudible(clip.track, ts);
        const trackVol = ts[clip.track]?.volume ?? 1;

        if (clip.kind === 'video') {
          if (!clip.assetId) continue;
          const vid = videoCacheRef.current.get(clip.assetId);
          if (!vid) continue;
          vid.muted = globalMuted || !trackAud || clip.muted;
          vid.volume = Math.min(1, Math.max(0, clip.volume * trackVol));
          vid.playbackRate = Math.min(4, Math.max(0.25, clip.speed));
          if (active && playing && shuttleRateRef.current > 0) {
            if (Math.abs(vid.currentTime - targetTime) > 0.35) {
              vid.currentTime = targetTime;
            }
            if (vid.paused) void vid.play().catch(() => {});
          } else {
            if (!vid.paused) vid.pause();
            if (active && Math.abs(vid.currentTime - targetTime) > 0.08) {
              vid.currentTime = targetTime;
            }
          }
        } else if (clip.kind === 'audio') {
          let aud = audioCacheRef.current.get(audioKey);
          if (!aud && clip.sourceUrl && clip.sourceUrl.startsWith('/music/')) {
            aud = new Audio();
            aud.preload = 'metadata';
            aud.src = clip.sourceUrl;
            audioCacheRef.current.set(audioKey, aud);
          }
          if (!aud) continue;
          aud.muted = globalMuted || !trackAud || clip.muted;
          aud.volume = Math.min(1, Math.max(0, clip.volume * trackVol));
          aud.playbackRate = Math.min(4, Math.max(0.25, clip.speed));
          if (active && playing && shuttleRateRef.current > 0) {
            if (Math.abs(aud.currentTime - targetTime) > 0.35) {
              aud.currentTime = targetTime;
            }
            if (aud.paused) void aud.play().catch(() => {});
          } else if (!aud.paused) {
            aud.pause();
          }
        }
      }
    },
    [globalMuted]
  );

  // Redraw canvas whenever non-playback state changes
  useEffect(() => {
    if (!isPlaying) {
      drawCanvas(playhead);
      syncMediaElements(playhead, false);
      setVuLevels({ l: 0, r: 0 });
    }
  }, [drawCanvas, isPlaying, playhead, previewHalfRes, project, syncMediaElements]);

  // Real-time playback loop with Sony Vegas J/K/L shuttle, Loop Region & Stereo VU Meter
  useEffect(() => {
    if (!isPlaying) {
      audioEngineRef.current?.stopAll();
      triggeredSfxRef.current.clear();
      return;
    }

    const ts = projectRef.current.trackSettings ?? DEFAULT_TRACK_SETTINGS;
    const extras = projectRef.current.extraTracks;

    const startMusic = projectRef.current.clips.find(
      (c) =>
        isAudioTrack(c.track, extras) &&
        c.synthId &&
        (c.synthId === 'electronic' ||
          c.synthId === 'lofi' ||
          c.synthId === 'ambient' ||
          c.synthId === 'epic') &&
        !c.muted &&
        !globalMuted &&
        isTrackAudible(c.track, ts) &&
        playheadRef.current >= c.start &&
        playheadRef.current < c.start + c.duration
    );
    if (startMusic && startMusic.synthId && shuttleRateRef.current > 0) {
      audioEngineRef.current?.startLoop(
        startMusic.synthId,
        startMusic.volume * (ts[startMusic.track]?.volume ?? 1),
        startMusic.audioFx
      );
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const rate = shuttleRateRef.current;
      let next = playheadRef.current + dt * rate;

      const curProj = projectRef.current;
      const lStart =
        loopEnabled && typeof curProj.loopStart === 'number' && typeof curProj.loopEnd === 'number' && curProj.loopEnd > curProj.loopStart + 0.2
          ? curProj.loopStart
          : 0;
      const lEnd =
        loopEnabled && typeof curProj.loopStart === 'number' && typeof curProj.loopEnd === 'number' && curProj.loopEnd > curProj.loopStart + 0.2
          ? curProj.loopEnd
          : totalDuration;

      if (rate > 0 && next >= lEnd) {
        if (loopEnabled) {
          next = lStart;
          triggeredSfxRef.current.clear();
        } else {
          next = totalDuration;
          setPlayhead(next);
          drawCanvas(next);
          syncMediaElements(next, false);
          setIsPlaying(false);
          setShuttleRate(1);
          return;
        }
      } else if (rate < 0 && next <= lStart) {
        next = loopEnabled ? lEnd : 0;
        if (!loopEnabled) {
          setPlayhead(0);
          drawCanvas(0);
          syncMediaElements(0, false);
          setIsPlaying(false);
          setShuttleRate(1);
          return;
        }
      }

      // Compute lively stereo VU meter levels from active audible clips
      const curTs = curProj.trackSettings ?? DEFAULT_TRACK_SETTINGS;
      let meterL = 0;
      let meterR = 0;
      if (!globalMuted) {
        const pulse = 0.72 + Math.sin(now * 0.021) * 0.16 + Math.cos(now * 0.037) * 0.12;
        for (const c of curProj.clips) {
          if (
            (c.kind === 'audio' || c.kind === 'video') &&
            !c.muted &&
            isTrackAudible(c.track, curTs) &&
            next >= c.start &&
            next < c.start + c.duration
          ) {
            const base = Math.min(1, c.volume * (curTs[c.track]?.volume ?? 1) * (c.kind === 'video' ? 0.35 : 0.85) * pulse);
            const pan = c.audioFx?.pan ?? 0;
            meterL = Math.max(meterL, base * (pan > 0 ? 1 - pan * 0.75 : 1));
            meterR = Math.max(meterR, base * (pan < 0 ? 1 + pan * 0.75 : 1));
          }
        }
      }
      setVuLevels({ l: meterL, r: meterR });

      // Fire one-shot synth SFX when playhead crosses clip start
      if (rate > 0 && !globalMuted) {
        for (const c of curProj.clips) {
          if (
            isAudioTrack(c.track, curProj.extraTracks) &&
            isTrackAudible(c.track, curTs) &&
            c.synthId &&
            !c.muted &&
            (c.synthId === 'whoosh' ||
              c.synthId === 'pop' ||
              c.synthId === 'ding' ||
              c.synthId === 'boom') &&
            next >= c.start &&
            next < c.start + 0.18 &&
            !triggeredSfxRef.current.has(c.id)
          ) {
            triggeredSfxRef.current.add(c.id);
            audioEngineRef.current?.triggerOnce(
              c.synthId,
              c.volume * (curTs[c.track]?.volume ?? 1),
              c.audioFx
            );
          }
        }
      }

      playheadRef.current = next;
      setPlayhead(next);
      drawCanvas(next);
      syncMediaElements(next, true);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      audioEngineRef.current?.stopAll();
    };
  }, [drawCanvas, globalMuted, isPlaying, loopEnabled, syncMediaElements, totalDuration]);

  // Global keyboard shortcuts (Alpha Player V1 + Sony Vegas Pro J/K/L, I/O, M, Shift+S, Ctrl+L, ←/→)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const lower = e.key.toLowerCase();

      if (e.code === 'Space' || (lower === 'k' && !e.ctrlKey && !e.metaKey)) {
        e.preventDefault();
        setShuttleRate(1);
        setIsPlaying((p) => !p);
      } else if (lower === 'j' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShuttleRate((r) => {
          const next = r > 0 ? -1 : r === -1 ? -2 : r === -2 ? -4 : -4;
          setIsPlaying(true);
          return next;
        });
      } else if (lower === 'l' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShuttleRate((r) => {
          const next = r < 0 ? 1 : r === 1 ? 2 : r === 2 ? 4 : 4;
          setIsPlaying(true);
          return next;
        });
      } else if (lower === 'l' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setRippleEnabled((v) => !v);
        notifyStatus('Modo Auto-Ripple alternado');
      } else if (lower === 'm' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleAddMarker();
      } else if (lower === 'i' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleSetLoopIn();
      } else if (lower === 'o' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleSetLoopOut();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setPlayhead((p) => Math.max(0, Number((p - 1 / (projectRef.current.fps || 30)).toFixed(3))));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setPlayhead((p) => Math.min(totalDuration, Number((p + 1 / (projectRef.current.fps || 30)).toFixed(3))));
      } else if (lower === 's' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleSplitAtPlayhead(e.shiftKey);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedClipId) {
          e.preventDefault();
          handleDeleteSelected();
        }
      } else if ((e.ctrlKey || e.metaKey) && lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'c') {
        e.preventDefault();
        handleCopyClip();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'x') {
        e.preventDefault();
        handleCutClip();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'v') {
        e.preventDefault();
        if (e.shiftKey) handlePasteAttributes();
        else handlePasteClipAtPlayhead();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
      } else if ((e.ctrlKey || e.metaKey) && lower === 's') {
        e.preventDefault();
        handleSave();
      } else if ((e.ctrlKey || e.metaKey) && lower === 'g') {
        e.preventDefault();
        setJumpValue(formatRulerTime(playheadRef.current));
        setJumpOpen(true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setIsPlaying(false);
        setPlayhead(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setIsPlaying(false);
        setPlayhead(totalDuration);
      } else if (lower === 'f' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleFitTimeline();
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape' && shortcutsOpen) {
        setShortcutsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    handleAddMarker,
    handleCopyClip,
    handleCutClip,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleFitTimeline,
    handlePasteAttributes,
    handlePasteClipAtPlayhead,
    handleRedo,
    handleSave,
    handleSetLoopIn,
    handleSetLoopOut,
    handleSplitAtPlayhead,
    handleUndo,
    notifyStatus,
    selectedClipId,
    shortcutsOpen,
    totalDuration,
  ]);

  // Drag / trim timeline clips (cross-layer drag-and-drop + locked tracks + Auto-Ripple)
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const pDrag = previewDragRef.current;
      if (pDrag) {
        if (pDrag.mode === 'resize') {
          const dist = Math.hypot(e.clientX - pDrag.centerX, e.clientY - pDrag.centerY);
          if (Math.abs(dist - pDrag.startDist) > 1.5) {
            if (!pDrag.undoPushed) {
              pDrag.undoPushed = true;
              setHistory((h) => [...h.slice(-(maxUndoSteps - 1)), projectRef.current.clips]);
              setFuture([]);
            }
            pDrag.moved = true;
          }
          const ratio = dist / Math.max(12, pDrag.startDist);
          const nextScale = Math.max(0.15, Math.min(4, Number((pDrag.origScale * ratio).toFixed(2))));
          updateClipLive(pDrag.clipId, { scale: nextScale });
        } else if (pDrag.mode === 'squashX') {
          const distX = Math.max(6, Math.abs(e.clientX - pDrag.centerX));
          if (Math.abs(distX - pDrag.startDist) > 1.5) {
            if (!pDrag.undoPushed) {
              pDrag.undoPushed = true;
              setHistory((h) => [...h.slice(-(maxUndoSteps - 1)), projectRef.current.clips]);
              setFuture([]);
            }
            pDrag.moved = true;
          }
          const ratio = distX / Math.max(10, pDrag.startDist);
          const nextScaleX = Math.max(0.1, Math.min(4, Number((pDrag.origScaleX * ratio).toFixed(2))));
          updateClipLive(pDrag.clipId, { scaleX: nextScaleX });
        } else if (pDrag.mode === 'squashY') {
          const distY = Math.max(6, Math.abs(e.clientY - pDrag.centerY));
          if (Math.abs(distY - pDrag.startDist) > 1.5) {
            if (!pDrag.undoPushed) {
              pDrag.undoPushed = true;
              setHistory((h) => [...h.slice(-(maxUndoSteps - 1)), projectRef.current.clips]);
              setFuture([]);
            }
            pDrag.moved = true;
          }
          const ratio = distY / Math.max(10, pDrag.startDist);
          const nextScaleY = Math.max(0.1, Math.min(4, Number((pDrag.origScaleY * ratio).toFixed(2))));
          updateClipLive(pDrag.clipId, { scaleY: nextScaleY });
        } else {
          const dx = ((e.clientX - pDrag.startX) / pDrag.rectW) * 100;
          const dy = ((e.clientY - pDrag.startY) / pDrag.rectH) * 100;
          if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3) {
            if (!pDrag.undoPushed) {
              pDrag.undoPushed = true;
              setHistory((h) => [...h.slice(-(maxUndoSteps - 1)), projectRef.current.clips]);
              setFuture([]);
            }
            pDrag.moved = true;
          }
          let nx = Math.max(-100, Math.min(100, Math.round(pDrag.origPosX + dx)));
          let ny = Math.max(-100, Math.min(100, Math.round(pDrag.origPosY + dy)));
          const snapThresh = e.shiftKey ? 5 : 2;
          const snapX = Math.abs(nx) <= snapThresh;
          const snapY = Math.abs(ny) <= snapThresh;
          if (snapX) nx = 0;
          if (snapY) ny = 0;
          setSnapGuides((prev) =>
            prev.x === snapX && prev.y === snapY ? prev : { x: snapX, y: snapY }
          );
          updateClipLive(pDrag.clipId, { posX: nx, posY: ny });
        }
        return;
      }

      const st = dragStateRef.current;
      if (st) {
        const dtSec = (e.clientX - st.startX) / effectivePxPerSec;
        const clip = projectRef.current.clips.find((c) => c.id === st.clipId);
        if (!clip) return;
        const ts = projectRef.current.trackSettings ?? DEFAULT_TRACK_SETTINGS;
        if (ts[clip.track]?.locked) return;

        if (st.mode === 'move') {
          if (!st.undoPushed && Math.abs(e.clientX - st.startX) > 3) {
            st.undoPushed = true;
            setHistory((h) => [...h.slice(-(maxUndoSteps - 1)), projectRef.current.clips]);
            setFuture([]);
          }

          let nextStart = Math.max(0, st.origStart + dtSec);
          if (snapEnabled) {
            const snapTargets = [
              0,
              playheadRef.current,
              ...(projectRef.current.markers ?? []).map((m) => m.time),
              ...projectRef.current.clips
                .filter((c) => c.id !== st.clipId)
                .flatMap((c) => [c.start, c.start + c.duration]),
            ];
            for (const target of snapTargets) {
              if (Math.abs(nextStart - target) < 0.16) {
                nextStart = target;
                break;
              }
              if (Math.abs(nextStart + st.origDuration - target) < 0.16) {
                nextStart = Math.max(0, target - st.origDuration);
                break;
              }
            }
          }

          // Cross-layer vertical hit-testing against track lane bounding rects
          let hoveredTrackId: TrackId | null = null;
          trackLaneRefs.current.forEach((el, tid) => {
            const rect = el.getBoundingClientRect();
            if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
              hoveredTrackId = tid;
            }
          });

          let nextTrack: TrackId = clip.track;
          if (hoveredTrackId && hoveredTrackId !== clip.track) {
            const targetKind = getTrackKind(hoveredTrackId, projectRef.current.extraTracks);
            const compatible =
              st.clipKind === 'audio' ? targetKind === 'audio' : targetKind !== 'audio';
            const unlocked = !(ts[hoveredTrackId]?.locked);
            if (!compatible) {
              setDragOverTrack({
                trackId: hoveredTrackId,
                allowed: false,
                reason: st.clipKind === 'audio' ? 'Apenas camadas de áudio' : 'Camada de áudio',
              });
            } else if (!unlocked) {
              setDragOverTrack({
                trackId: hoveredTrackId,
                allowed: false,
                reason: 'Camada bloqueada',
              });
            } else {
              if (!st.undoPushed) {
                st.undoPushed = true;
                setHistory((h) => [...h.slice(-(maxUndoSteps - 1)), projectRef.current.clips]);
                setFuture([]);
              }
              nextTrack = hoveredTrackId;
              setDragOverTrack({ trackId: hoveredTrackId, allowed: true });
            }
          } else {
            setDragOverTrack((prev) => (prev ? null : prev));
          }

          const roundedStart = Number(nextStart.toFixed(2));
          const delta = Number((roundedStart - clip.start).toFixed(2));
          if (rippleEnabled && delta !== 0 && nextTrack === clip.track) {
            setProject((prev) => ({
              ...prev,
              clips: prev.clips.map((c) => {
                if (c.id === st.clipId) return { ...c, start: roundedStart };
                if (c.track === clip.track && c.start >= clip.start + clip.duration - 0.05) {
                  return { ...c, start: Math.max(0, Number((c.start + delta).toFixed(2))) };
                }
                return c;
              }),
            }));
          } else if (nextTrack !== clip.track) {
            updateClipLive(st.clipId, { start: roundedStart, track: nextTrack });
          } else {
            updateClipLive(st.clipId, { start: roundedStart });
          }
        } else if (st.mode === 'trimLeft') {
          const maxShift = st.origDuration - 0.35;
          const shift = Math.max(-st.origStart, Math.min(maxShift, dtSec));
          updateClipLive(st.clipId, {
            start: Number((st.origStart + shift).toFixed(2)),
            duration: Number((st.origDuration - shift).toFixed(2)),
            trimStart: Math.max(0, Number((st.origTrimStart + shift * clip.speed).toFixed(2))),
          });
        } else {
          const nextDur = Math.max(0.35, st.origDuration + dtSec);
          updateClipLive(st.clipId, { duration: Number(nextDur.toFixed(2)) });
        }
        return;
      }

      if (scrubbingRef.current && timelineScrollRef.current) {
        const rect = timelineScrollRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left + timelineScrollRef.current.scrollLeft - 152;
        const sec = Math.max(0, Math.min(totalDuration + 4, x / effectivePxPerSec));
        setPlayhead(sec);
      }
    };

    const onUp = () => {
      if (dragStateRef.current) {
        const st = dragStateRef.current;
        const curClip = projectRef.current.clips.find((c) => c.id === st.clipId);
        if (curClip && curClip.track !== st.origTrack) {
          const destLabel =
            allTracks.find((t) => t.id === curClip.track)?.label ?? curClip.track;
          notifyStatus(`Movido para camada ${destLabel}`);
        }
      }
      previewDragRef.current = null;
      dragStateRef.current = null;
      scrubbingRef.current = false;
      setDragOverTrack(null);
      setSnapGuides((prev) => (prev.x || prev.y ? { x: false, y: false } : prev));
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [
    allTracks,
    effectivePxPerSec,
    maxUndoSteps,
    notifyStatus,
    rippleEnabled,
    snapEnabled,
    totalDuration,
    updateClipLive,
  ]);

  // Register uploaded files into media library
  const ingestFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      Array.from(files).forEach((file) => {
        const url = URL.createObjectURL(file);
        const id = uid('asset');
        if (file.type.startsWith('image/')) {
          const img = new Image();
          img.onload = () => {
            imageCacheRef.current.set(id, img);
            setAssets((prev) => [
              {
                id,
                name: file.name,
                kind: 'image',
                duration: 5,
                url,
                width: img.naturalWidth,
                height: img.naturalHeight,
                color: '#0284c7',
              },
              ...prev,
            ]);
          };
          img.src = url;
        } else if (file.type.startsWith('video/')) {
          const vid = document.createElement('video');
          vid.preload = 'metadata';
          vid.src = url;
          vid.onloadedmetadata = () => {
            videoCacheRef.current.set(id, vid);
            setAssets((prev) => [
              {
                id,
                name: file.name,
                kind: 'video',
                duration: Number(Math.max(1, vid.duration || 8).toFixed(1)),
                url,
                width: vid.videoWidth,
                height: vid.videoHeight,
                color: '#7c5cff',
              },
              ...prev,
            ]);
          };
        } else if (file.type.startsWith('audio/')) {
          const aud = new Audio();
          aud.preload = 'metadata';
          aud.src = url;
          aud.onloadedmetadata = () => {
            audioCacheRef.current.set(id, aud);
            const dur = Number(Math.max(1, aud.duration || 10).toFixed(1));
            const wf = Array.from({ length: 40 }, (_, i) =>
              Math.min(1, 0.25 + Math.abs(Math.sin(i * 0.7)) * 0.65)
            );
            setAssets((prev) => [
              {
                id,
                name: file.name,
                kind: 'audio',
                duration: dur,
                url,
                color: '#10b981',
                waveform: wf,
              },
              ...prev,
            ]);
          };
        }
      });
      notifyStatus('Mídia adicionada à biblioteca');
    },
    [notifyStatus]
  );

  // Add clip helpers
  const appendToTrack = useCallback(
    (track: TrackId): number => {
      const existing = projectRef.current.clips.filter((c) => c.track === track);
      if (existing.length === 0) return 0;
      return Number(
        existing.reduce((acc, c) => Math.max(acc, c.start + c.duration), 0).toFixed(2)
      );
    },
    []
  );

  const addAssetToTimeline = useCallback(
    (asset: MediaAsset) => {
      const track: TrackId = asset.kind === 'audio' ? 'audio' : 'video';
      const start = appendToTrack(track);
      const clip = makeBaseClip({
        track,
        name: asset.name,
        kind: asset.kind === 'scene' ? 'scene' : asset.kind,
        assetId: asset.id,
        sceneId: asset.sceneId,
        start,
        duration: asset.duration,
        color: asset.color,
        waveform: asset.waveform,
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`${asset.name} na linha do tempo`);
    },
    [appendToTrack, commitClips, notifyStatus]
  );

  const addSceneToTimeline = useCallback(
    (sceneId: (typeof PROCEDURAL_SCENES)[number]['id']) => {
      const def = PROCEDURAL_SCENES.find((s) => s.id === sceneId)!;
      const clip = makeBaseClip({
        track: 'video',
        name: def.name,
        kind: 'scene',
        sceneId: def.id,
        start: appendToTrack('video'),
        duration: def.duration,
        color: def.color,
        transitionIn: 'fade',
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`Cena "${def.name}" adicionada`);
    },
    [appendToTrack, commitClips, notifyStatus]
  );

  const addTextPreset = useCallback(
    (preset: (typeof TEXT_PRESETS)[number]) => {
      const clip = makeBaseClip({
        track: 'text',
        name: preset.label,
        kind: 'text',
        start: playheadRef.current,
        duration: 4,
        color: '#8b5cf6',
        text: preset.text,
        subText: preset.subText,
        fontSize: preset.fontSize,
        textStyle: preset.textStyle,
        textAnim: preset.textAnim,
        posY: preset.posY,
        textColor: preset.textColor,
        bgColor: preset.bgColor,
        fadeOut: 0.3,
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`Texto "${preset.label}" inserido`);
    },
    [commitClips, notifyStatus]
  );

  const addStickerPreset = useCallback(
    (preset: (typeof STICKER_PRESETS)[number]) => {
      const clip = makeBaseClip({
        track: 'overlay',
        name: preset.label,
        kind: 'sticker',
        stickerKind: preset.id,
        start: playheadRef.current,
        duration: 4.5,
        color: preset.color,
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`Elemento "${preset.label}" adicionado`);
    },
    [commitClips, notifyStatus]
  );

  const addGeometricShapeToTimeline = useCallback(
    (preset: (typeof GEOMETRIC_SHAPE_PRESETS)[number]) => {
      const clip = makeBaseClip({
        track: 'overlay',
        name: preset.label,
        kind: 'sticker',
        stickerKind: preset.id,
        start: playheadRef.current,
        duration: 4.5,
        color: shapeCustomColor,
        shapeFill: shapeCustomColor,
        shapeStroke: shapeCustomFilled ? '#ffffff' : shapeCustomColor,
        shapeStrokeWidth: shapeCustomFilled ? 0 : 6,
        shapeFilled: shapeCustomFilled,
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`Objeto geométrico "${preset.label}" adicionado`);
    },
    [commitClips, notifyStatus, shapeCustomColor, shapeCustomFilled]
  );

  const addSynthAudioToTimeline = useCallback(
    (id: AudioSynthId) => {
      const def = AUDIO_SYNTH_LIBRARY.find((a) => a.id === id)!;
      const clip = makeBaseClip({
        track: 'audio',
        name: def.name,
        kind: 'audio',
        synthId: def.id,
        start: def.category === 'sfx' ? playheadRef.current : 0,
        duration: def.duration,
        color: def.color,
        volume: def.category === 'sfx' ? 0.55 : 0.42,
        waveform: def.waveform,
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`Áudio "${def.name}" adicionado`);
    },
    [commitClips, notifyStatus]
  );

  const addRepoMusicToTimeline = useCallback(
    (track: RepoMusicTrack) => {
      const dur = repoMusicDurations[track.id] || 12;
      const folderColors: Record<string, string> = {
        lofi: '#0ea5e9',
        eletronica: '#8b5cf6',
        cinema: '#f59e0b',
        ambiente: '#10b981',
      };
      const color = folderColors[track.folder.toLowerCase()] ?? '#10b981';
      const clip = makeBaseClip({
        track: 'audio',
        name: track.name,
        kind: 'audio',
        assetId: track.id,
        sourceUrl: track.url,
        start: 0,
        duration: dur,
        color,
        volume: 0.55,
        fadeOut: Math.min(1.0, dur * 0.15),
        waveform: makeTrackWaveform(track.id),
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`MP3 "${track.name}" adicionado à timeline`);
    },
    [commitClips, notifyStatus, repoMusicDurations]
  );

  const togglePreviewRepoMusic = useCallback(
    (track: RepoMusicTrack) => {
      audioEngineRef.current?.stopAll();
      setPreviewingAudioId(null);

      if (previewingRepoUrl === track.url) {
        repoPreviewAudioRef.current?.pause();
        setPreviewingRepoUrl(null);
        return;
      }

      if (!repoPreviewAudioRef.current) {
        const el = new Audio();
        el.addEventListener('ended', () => setPreviewingRepoUrl(null));
        repoPreviewAudioRef.current = el;
      }
      const el = repoPreviewAudioRef.current;
      el.pause();
      el.src = track.url;
      el.currentTime = 0;
      el.volume = 0.65;
      void el.play().catch(() => {
        setPreviewingRepoUrl(null);
        notifyStatus(`Não foi possível reproduzir "${track.name}"`);
      });
      setPreviewingRepoUrl(track.url);
    },
    [notifyStatus, previewingRepoUrl]
  );

  const applyTemplate = useCallback(
    (tpl: (typeof VIDEO_TEMPLATES)[number]) => {
      setIsPlaying(false);
      const nextClips = tpl.build();
      const prevProject = projectRef.current;
      const nextHistory = [...historyRef.current.slice(-(maxUndoSteps - 1)), prevProject.clips];
      const nextProject: AlphaPlayerProject = {
        ...prevProject,
        name: tpl.name,
        aspectRatio: tpl.aspectRatio,
        clips: nextClips,
        updatedAt: Date.now(),
      };
      historyRef.current = nextHistory;
      futureRef.current = [];
      projectRef.current = nextProject;
      setHistory(nextHistory);
      setFuture([]);
      setProject(nextProject);
      setPlayhead(0);
      setSelectedClipId(nextClips[0]?.id ?? null);
      onDirtyChange?.(true);
      notifyStatus(`Modelo "${tpl.name}" carregado`);
    },
    [maxUndoSteps, notifyStatus, onDirtyChange]
  );

  const applyTransitionToSelected = useCallback(
    (tId: TransitionId) => {
      const target =
        selectedClip ??
        projectRef.current.clips.find(
          (c) => c.track === 'video' && playheadRef.current >= c.start && playheadRef.current < c.start + c.duration
        );
      if (!target) {
        notifyStatus('Selecione um clipe de vídeo primeiro');
        return;
      }
      commitClips((prev) =>
        prev.map((c) => (c.id === target.id ? { ...c, transitionIn: tId } : c))
      );
      setSelectedClipId(target.id);
      notifyStatus(`Transição: ${TRANSITION_LABELS[tId]}`);
    },
    [commitClips, notifyStatus, selectedClip]
  );

  const applyFilterToSelected = useCallback(
    (fId: FilterPresetId) => {
      setLastPickedFilter(fId);
      const target =
        (selectedClip && !isAudioTrack(selectedClip.track, projectRef.current.extraTracks) ? selectedClip : null) ??
        projectRef.current.clips.find(
          (c) =>
            !isAudioTrack(c.track, projectRef.current.extraTracks) &&
            (c.kind === 'video' || c.kind === 'scene' || c.kind === 'image') &&
            playheadRef.current >= c.start &&
            playheadRef.current < c.start + c.duration
        );
      if (!target) {
        notifyStatus('Selecione um clipe de vídeo ou cena');
        return;
      }
      commitClips((prev) =>
        prev.map((c) => (c.id === target.id ? { ...c, filter: fId } : c))
      );
      setSelectedClipId(target.id);
      notifyStatus(`Filtro: ${FILTER_PRESETS[fId].label}`);
    },
    [commitClips, notifyStatus, selectedClip]
  );

  const applyFilterToAllVideoClips = useCallback(
    (fId: FilterPresetId) => {
      const visualClips = projectRef.current.clips.filter(
        (c) => c.kind === 'video' || c.kind === 'image' || c.kind === 'scene'
      );
      if (visualClips.length === 0) {
        notifyStatus('Nenhum clipe de vídeo ou cena na linha do tempo');
        return;
      }
      commitClips((prev) =>
        prev.map((c) =>
          c.kind === 'video' || c.kind === 'image' || c.kind === 'scene'
            ? { ...c, filter: fId }
            : c
        )
      );
      notifyStatus(
        `Filtro "${FILTER_PRESETS[fId].label}" aplicado em ${visualClips.length} ${visualClips.length === 1 ? 'clipe' : 'clipes'}`
      );
    },
    [commitClips, notifyStatus]
  );

  // Real Screen / Camera / Voice Recording via MediaRecorder
  const startRecording = useCallback(
    async (mode: 'screen' | 'camera' | 'audio') => {
      setRecordError(null);
      try {
        let stream: MediaStream;
        if (mode === 'screen') {
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        } else if (mode === 'camera') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        } else {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
        mediaStreamRef.current = stream;
        const mime = mode === 'audio' ? 'audio/webm' : 'video/webm';
        const recorder = new MediaRecorder(
          stream,
          MediaRecorder.isTypeSupported(mime) ? { mimeType: mime } : undefined
        );
        const chunks: Blob[] = [];
        const startedAt = Date.now();
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => {
          const dur = Math.max(1, Number(((Date.now() - startedAt) / 1000).toFixed(1)));
          const blob = new Blob(chunks, { type: mime });
          const url = URL.createObjectURL(blob);
          const id = uid('rec');
          if (mode === 'audio') {
            const aud = new Audio(url);
            audioCacheRef.current.set(id, aud);
            const asset: MediaAsset = {
              id,
              name: `Gravação de Voz (${dur}s)`,
              kind: 'audio',
              duration: dur,
              url,
              color: '#10b981',
              waveform: Array.from({ length: 32 }, () => 0.25 + Math.random() * 0.65),
            };
            setAssets((p) => [asset, ...p]);
            addAssetToTimeline(asset);
          } else {
            const vid = document.createElement('video');
            vid.src = url;
            vid.preload = 'metadata';
            videoCacheRef.current.set(id, vid);
            const asset: MediaAsset = {
              id,
              name: `${mode === 'screen' ? 'Captura de Tela' : 'Webcam'} (${dur}s)`,
              kind: 'video',
              duration: dur,
              url,
              color: '#7c5cff',
            };
            setAssets((p) => [asset, ...p]);
            addAssetToTimeline(asset);
          }
          stream.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
          setRecordingMode(null);
          setRecordSeconds(0);
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
        setRecordingMode(mode);
        setRecordSeconds(0);
      } catch {
        setRecordError('Permissão negada ou dispositivo indisponível neste navegador.');
      }
    },
    [addAssetToTimeline]
  );

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  useEffect(() => {
    if (!recordingMode) return;
    const t = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [recordingMode]);

  // Real client-side MP4 (WebCodecs H.264/AAC) & WebM Exporter (Sony Vegas Render As)
  const runExport = useCallback(async () => {
    setExportError(null);
    setExportResult(null);
    exportCancelRef.current = false;
    setIsPlaying(false);
    setExporting(true);
    setExportProgress(0);
    setExportStage('Iniciando renderizador…');

    try {
      const ratio = ASPECT_RATIOS[projectRef.current.aspectRatio];
      const scaleMap: Record<ExportResolution, number> = {
        '480p': 0.66,
        '720p': 1,
        '1080p': 1.5,
        '1440p': 2,
      };
      const k = scaleMap[exportRes];
      const w = Math.round((ratio.w * k) / 2) * 2;
      const h = Math.round((ratio.h * k) / 2) * 2;

      const cur = projectRef.current;
      const useLoop =
        exportLoopOnly &&
        typeof cur.loopStart === 'number' &&
        typeof cur.loopEnd === 'number' &&
        cur.loopEnd > cur.loopStart + 0.2;
      const startSec = useLoop && cur.loopStart != null ? cur.loopStart : 0;
      const endSec = useLoop && cur.loopEnd != null ? cur.loopEnd : totalDuration;

      const res = await exportProjectToVideo({
        format: exportFormat,
        width: w,
        height: h,
        fps: exportFps,
        bitrateMbps: exportBitrate,
        startSec,
        endSec,
        includeAudio: exportIncludeAudio,
        bgColor: cur.bgColor,
        letterbox: Boolean(cur.letterbox),
        clips: cur.clips,
        assets,
        images: imageCacheRef.current,
        videos: videoCacheRef.current,
        trackSettings: cur.trackSettings ?? DEFAULT_TRACK_SETTINGS,
        extraTracks: cur.extraTracks,
        streamToDisk: exportStreamToDisk,
        suggestedFileName: sanitizeVideoFileName(exportTitle || cur.name, exportFormat),
        onProgress: ({ percent, stage }) => {
          setExportProgress(percent);
          setExportStage(stage);
        },
        shouldCancel: () => exportCancelRef.current,
      });

      setExportResult(res);
      setExporting(false);
      notifyStatus(
        res.savedToDisk
          ? 'MP4 gravado diretamente no disco!'
          : `Vídeo exportado em .${res.ext.toUpperCase()}`
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'EXPORT_CANCELLED') {
        setExporting(false);
        setExportStage('Cancelado');
        return;
      }
      setExportError(err instanceof Error ? err.message : 'Erro ao exportar vídeo.');
      setExporting(false);
    }
  }, [
    assets,
    exportBitrate,
    exportFormat,
    exportFps,
    exportIncludeAudio,
    exportLoopOnly,
    exportRes,
    exportStreamToDisk,
    exportTitle,
    notifyStatus,
    totalDuration,
  ]);

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    scrubbingRef.current = true;
    const scroller = timelineScrollRef.current;
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const x = e.clientX - rect.left + scroller.scrollLeft - 152;
    setPlayhead(Math.max(0, Math.min(totalDuration + 4, x / effectivePxPerSec)));
  };

  const handleNewProject = () => {
    const fresh = createDefaultProject();
    setProject(fresh);
    setSelectedClipId(fresh.clips[0]?.id ?? null);
    setHistory([]);
    setFuture([]);
    setPlayhead(0);
    setIsPlaying(false);
    onDirtyChange?.(false);
    notifyStatus('Novo projeto iniciado');
  };

  const handleClearEditor = useCallback(
    (includeMedia: boolean) => {
      const cur = projectRef.current;
      const cleared: AlphaPlayerProject = {
        ...cur,
        clips: [],
        markers: [],
        loopStart: null,
        loopEnd: null,
        extraTracks: [],
        letterbox: false,
        trackSettings: {
          text: { ...DEFAULT_TRACK_SETTING },
          overlay: { ...DEFAULT_TRACK_SETTING },
          video: { ...DEFAULT_TRACK_SETTING },
          audio: { ...DEFAULT_TRACK_SETTING },
        },
        updatedAt: Date.now(),
      };
      setIsPlaying(false);
      setShuttleRate(1);
      setPlayhead(0);
      setSelectedClipId(null);
      setClipMenu(null);
      setAddLayerMenu(null);
      setHistory([]);
      setFuture([]);
      setClearConfirmOpen(false);
      audioEngineRef.current?.stopAll();
      triggeredSfxRef.current.clear();

      if (includeMedia) {
        setAssets((prev) => {
          const kept = prev.filter((a) => a.kind === 'scene' || (a.url && a.url.startsWith('/music/')));
          const keptIds = new Set(kept.map((a) => a.id));
          prev.forEach((a) => {
            if (!keptIds.has(a.id) && a.url && a.url.startsWith('blob:')) {
              try {
                URL.revokeObjectURL(a.url);
              } catch {
                // ignore
              }
            }
          });
          imageCacheRef.current.forEach((_img, id) => {
            if (!keptIds.has(id)) imageCacheRef.current.delete(id);
          });
          videoCacheRef.current.forEach((vid, id) => {
            if (!keptIds.has(id)) {
              vid.pause();
              vid.src = '';
              videoCacheRef.current.delete(id);
            }
          });
          audioCacheRef.current.forEach((aud, id) => {
            if (!keptIds.has(id)) {
              aud.pause();
              aud.src = '';
              audioCacheRef.current.delete(id);
            }
          });
          return kept;
        });
      }

      setProject(cleared);
      saveProject(cleared);
      setSavedProjects(upsertProjectInLibrary(cleared));
      setIsDirtyLocal(false);
      onDirtyChange?.(false);
      notifyStatus('Editor limpo — pronto para novo projeto');
    },
    [notifyStatus, onDirtyChange]
  );

  const tickMarks = useMemo(() => {
    const step = pickRulerStep(effectivePxPerSec);
    const maxSec = Math.ceil(totalDuration + 8);
    const visibleStart = Math.max(0, (timelineViewport.scrollLeft - 320) / effectivePxPerSec);
    const visibleEnd = Math.min(
      maxSec,
      (timelineViewport.scrollLeft + timelineViewport.width + 320) / effectivePxPerSec
    );
    const firstTick = Math.max(0, Math.floor(visibleStart / step) * step);
    const out: number[] = [];
    for (let s = firstTick; s <= visibleEnd; s += step) out.push(s);
    return out;
  }, [effectivePxPerSec, timelineViewport.scrollLeft, timelineViewport.width, totalDuration]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#14151b] text-[#f1f2f6] select-none">
      {/* Top Studio Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[#2a2c38] bg-[#191a22] px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#7c5cff] text-white">
            <Clapperboard className="h-4 w-4" />
          </div>
          <span
            title={`Alpha Player ${ALPHA_PLAYER_VERSION}`}
            className="hidden shrink-0 rounded bg-[#2a2744] px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-tight text-[#c4b5fd] lg:inline"
          >
            {ALPHA_PLAYER_VERSION}
          </span>
          <input
            type="text"
            value={project.name}
            onChange={(e) => {
              setProject((p) => ({ ...p, name: e.target.value }));
              onDirtyChange?.(true);
            }}
            aria-label="Título do vídeo / nome do projeto"
            title="Título do vídeo (usado como nome padrão do arquivo exportado)"
            placeholder="Título do vídeo…"
            className="w-44 truncate rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-[#f1f2f6] placeholder-[#6b7085] focus:border-[#7c5cff] focus:bg-[#232530] focus:outline-none sm:w-56"
          />
          <button
            type="button"
            onClick={() => {
              setSavedProjects(listSavedProjects(projectRef.current));
              setProjectsOpen(true);
            }}
            title="Abrir Biblioteca de Projetos salvos"
            className="flex shrink-0 items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#c4b5fd] transition-colors hover:bg-[#252734] hover:text-white whitespace-nowrap"
          >
            <Folder className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Projetos</span>
          </button>
          <button
            type="button"
            onClick={handleNewProject}
            title="Novo projeto"
            className="rounded px-2 py-1 text-xs font-medium text-[#a3a7b8] transition-colors hover:bg-[#252734] hover:text-white whitespace-nowrap shrink-0"
          >
            Novo
          </button>
          {statusNote && (
            <span className="hidden text-xs text-[#a5b4fc] md:inline whitespace-nowrap">
              · {statusNote}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Aspect Ratio Picker */}
          <div className="hidden items-center gap-0.5 rounded-md border border-[#2d2f3c] bg-[#14151b] p-0.5 lg:flex">
            {(Object.keys(ASPECT_RATIOS) as AspectRatioId[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => {
                  setProject((p) => ({ ...p, aspectRatio: ratio }));
                  onDirtyChange?.(true);
                }}
                title={ASPECT_RATIOS[ratio].desc}
                className={`rounded px-2 py-1 text-[11px] font-medium tabular-nums transition-colors whitespace-nowrap ${
                  project.aspectRatio === ratio
                    ? 'bg-[#7c5cff] text-white'
                    : 'text-[#a3a7b8] hover:text-white'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Desfazer (Ctrl+Z)"
            className="rounded p-1.5 text-[#c8cbd8] transition-colors hover:bg-[#252734] disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Refazer (Ctrl+Y)"
            className="rounded p-1.5 text-[#c8cbd8] transition-colors hover:bg-[#252734] disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <input
            ref={projectJsonInputRef}
            type="file"
            accept=".json,.alpha.json,application/json"
            onChange={(e) => {
              void handleImportProjectJson(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => projectJsonInputRef.current?.click()}
            title="Importar backup do projeto (.alpha.json)"
            className="hidden rounded p-1.5 text-[#c8cbd8] transition-colors hover:bg-[#252734] hover:text-white sm:inline-flex"
          >
            <FolderOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleExportProjectJson}
            title="Exportar backup do projeto (.alpha.json)"
            className="hidden rounded p-1.5 text-[#c8cbd8] transition-colors hover:bg-[#252734] hover:text-white sm:inline-flex"
          >
            <FileJson className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDiagnosticsOpen(true)}
            title={`Diagnóstico e capítulos (${ALPHA_PLAYER_VERSION})`}
            className="hidden rounded p-1.5 text-[#6ee7b7] transition-colors hover:bg-[#19332b] hover:text-white md:inline-flex"
          >
            <ShieldCheck className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            title="Atalhos de teclado (?)"
            className="hidden rounded p-1.5 text-[#c8cbd8] transition-colors hover:bg-[#252734] hover:text-white md:inline-flex"
          >
            <Keyboard className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleSave}
            title="Salvar localmente (Ctrl+S)"
            className="flex items-center gap-1.5 rounded-md border border-[#323544] bg-[#22242e] px-2.5 py-1.5 text-xs font-medium text-[#e6e8f0] transition-colors hover:bg-[#2b2d3a] whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Salvar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setExportResult(null);
              setExportError(null);
              setExportTitle(project.name || '');
              setExportOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-md bg-[#7c5cff] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#6a48f5] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar MP4</span>
          </button>
        </div>
      </header>

      {/* Main Middle Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Navigation Rail */}
        <nav className="flex w-[68px] shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-[#2a2c38] bg-[#181921] py-2">
          {LEFT_NAV.map((item) => {
            const active = activeTab === item.id && drawerOpen;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (activeTab === item.id && drawerOpen) setDrawerOpen(false);
                  else {
                    setActiveTab(item.id);
                    setDrawerOpen(true);
                  }
                }}
                className={`flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-medium transition-colors ${
                  active
                    ? 'bg-[#2a283d] text-[#c4b5fd]'
                    : 'text-[#9ea3b5] hover:bg-[#22242f] hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Left Contextual Drawer */}
        {drawerOpen && (
          <aside className="flex w-[256px] shrink-0 flex-col border-r border-[#2a2c38] bg-[#1d1e27]">
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#2a2c38] px-3">
              <span className="text-xs font-semibold text-[#e6e8f0]">
                {LEFT_NAV.find((n) => n.id === activeTab)?.label}
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Recolher painel"
                className="rounded p-1 text-[#9ea3b5] hover:bg-[#282a36] hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {activeTab === 'media' && (
                <div className="flex flex-col gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="video/*,image/*,audio/*"
                    onChange={(e) => {
                      ingestFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-md bg-[#7c5cff] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#6a48f5]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Importar mídia</span>
                  </button>
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      ingestFiles(e.dataTransfer.files);
                    }}
                    className="rounded-md border border-dashed border-[#3a3d4d] bg-[#16171f] px-3 py-3 text-center text-[11px] text-[#9ea3b5]"
                  >
                    Arraste vídeos, imagens ou áudios do computador aqui
                  </div>

                  {assets.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <p className="text-[11px] font-medium text-[#8d92a5]">Seus arquivos</p>
                      {assets.map((asset) => (
                        <div
                          key={asset.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-[#2f313f] bg-[#242632] p-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-[#eceef4]">
                              {asset.name}
                            </p>
                            <p className="text-[10px] text-[#9ea3b5] tabular-nums">
                              {asset.kind === 'video' ? 'Vídeo' : asset.kind === 'image' ? 'Imagem' : 'Áudio'} · {asset.duration}s
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => addAssetToTimeline(asset)}
                            title="Adicionar à linha do tempo"
                            className="rounded bg-[#7c5cff] p-1.5 text-white hover:bg-[#6a48f5]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 rounded-md border border-[#2f313f] bg-[#1a1c26] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-[#e6e8f0]">Objetos geométricos</p>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={shapeCustomColor}
                          onChange={(e) => setShapeCustomColor(e.target.value)}
                          title="Cor customizada do objeto geométrico"
                          aria-label="Cor customizada do objeto geométrico"
                          className="h-5 w-7 cursor-pointer rounded border border-[#323544] bg-[#101118]"
                        />
                        <button
                          type="button"
                          onClick={() => setShapeCustomFilled((v) => !v)}
                          title={shapeCustomFilled ? 'Modo preenchido (clique para contorno)' : 'Modo contorno (clique para preenchido)'}
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-medium ${
                            shapeCustomFilled
                              ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                              : 'border-[#323544] bg-[#14151c] text-[#a3a7b8]'
                          }`}
                        >
                          {shapeCustomFilled ? 'Cheio' : 'Borda'}
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {SHAPE_COLOR_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setShapeCustomColor(hex)}
                          title={hex}
                          style={{ backgroundColor: hex }}
                          className={`h-4 w-4 rounded-sm border transition-transform hover:scale-110 ${
                            shapeCustomColor.toLowerCase() === hex.toLowerCase()
                              ? 'border-white ring-1 ring-[#7c5cff]'
                              : 'border-[#323544]'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {GEOMETRIC_SHAPE_PRESETS.map((sh) => (
                        <button
                          key={sh.id}
                          type="button"
                          onClick={() => addGeometricShapeToTimeline(sh)}
                          title={`Adicionar ${sh.label} (${shapeCustomColor})`}
                          className="flex flex-col items-center gap-0.5 rounded border border-[#2f313f] bg-[#232531] px-1 py-1.5 text-[9px] text-[#cfd2df] transition-colors hover:border-[#7c5cff] hover:text-white"
                        >
                          {renderShapeGlyph(sh.id, shapeCustomColor, shapeCustomFilled)}
                          <span className="truncate">{sh.shortLabel}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <p className="text-[11px] font-medium text-[#8d92a5]">Cenas animadas prontas</p>
                    <div className="grid grid-cols-1 gap-2">
                      {PROCEDURAL_SCENES.map((scene) => (
                        <button
                          key={scene.id}
                          type="button"
                          onClick={() => addSceneToTimeline(scene.id)}
                          className="group flex items-center gap-2.5 rounded-md border border-[#2e303e] bg-[#232531] p-1.5 text-left transition-colors hover:border-[#7c5cff]"
                        >
                          <div
                            className="h-10 w-16 shrink-0 rounded"
                            style={{ background: scene.preview }}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-[#f1f2f6]">
                              {scene.name}
                            </p>
                            <p className="text-[10px] text-[#9ea3b5] tabular-nums">
                              {scene.duration}s · Cena
                            </p>
                          </div>
                          <Plus className="h-3.5 w-3.5 shrink-0 text-[#9ea3b5] group-hover:text-white" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'record' && (
                <div className="flex flex-col gap-2.5">
                  <p className="text-xs text-[#a3a7b8]">
                    Capture diretamente no navegador e insira na linha do tempo.
                  </p>
                  {recordingMode ? (
                    <div className="flex flex-col gap-3 rounded-md border border-[#dc2626]/50 bg-[#2a191b] p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#fca5a5]">
                          Gravando {recordingMode === 'screen' ? 'tela' : recordingMode === 'camera' ? 'câmera' : 'áudio'}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-white">
                          {formatTimecode(recordSeconds)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="flex items-center justify-center gap-2 rounded-md bg-[#dc2626] px-3 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c]"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Parar e adicionar</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void startRecording('screen')}
                        className="flex items-center gap-3 rounded-md border border-[#2f3241] bg-[#242632] p-3 text-left transition-colors hover:border-[#7c5cff]"
                      >
                        <Monitor className="h-5 w-5 shrink-0 text-[#a5b4fc]" />
                        <div>
                          <p className="text-xs font-semibold text-white">Gravar tela</p>
                          <p className="text-[11px] text-[#9ea3b5]">Janela, aba ou monitor</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void startRecording('camera')}
                        className="flex items-center gap-3 rounded-md border border-[#2f3241] bg-[#242632] p-3 text-left transition-colors hover:border-[#7c5cff]"
                      >
                        <Camera className="h-5 w-5 shrink-0 text-[#38bdf8]" />
                        <div>
                          <p className="text-xs font-semibold text-white">Gravar câmera</p>
                          <p className="text-[11px] text-[#9ea3b5]">Webcam + microfone</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void startRecording('audio')}
                        className="flex items-center gap-3 rounded-md border border-[#2f3241] bg-[#242632] p-3 text-left transition-colors hover:border-[#7c5cff]"
                      >
                        <Mic className="h-5 w-5 shrink-0 text-[#34d399]" />
                        <div>
                          <p className="text-xs font-semibold text-white">Gravar narração</p>
                          <p className="text-[11px] text-[#9ea3b5]">Áudio para a trilha</p>
                        </div>
                      </button>
                    </>
                  )}
                  {recordError && (
                    <p className="rounded-md border border-[#7f1d1d] bg-[#2a1517] p-2.5 text-[11px] text-[#fca5a5]">
                      {recordError}
                    </p>
                  )}
                </div>
              )}

              {activeTab === 'templates' && (() => {
                const tQuery = templateQuery.trim().toLowerCase();
                const visibleTemplates = VIDEO_TEMPLATES.filter((tpl) => {
                  const matchCat = templateCategory === 'todos' || tpl.category === templateCategory;
                  const matchQuery =
                    !tQuery ||
                    tpl.name.toLowerCase().includes(tQuery) ||
                    tpl.subtitle.toLowerCase().includes(tQuery);
                  return matchCat && matchQuery;
                });
                return (
                  <div className="flex flex-col gap-2.5">
                    <p className="text-[11px] text-[#9ea3b5]">
                      Substitui a linha do tempo por um modelo pronto editável ({VIDEO_TEMPLATES.length} modelos).
                    </p>
                    <input
                      type="text"
                      value={templateQuery}
                      onChange={(e) => setTemplateQuery(e.target.value)}
                      placeholder="Buscar modelo..."
                      className="w-full rounded border border-[#2f313f] bg-[#181922] px-2.5 py-1.5 text-[11px] text-[#f1f2f6] placeholder:text-[#6e7386] focus:border-[#7c5cff] focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(TEMPLATE_CATEGORY_LABELS) as TemplateCategoryId[]).map((cat) => {
                        const active = templateCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setTemplateCategory(cat)}
                            className={`rounded border px-2 py-1 text-[10px] font-medium transition-colors ${
                              active
                                ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                                : 'border-[#2e303e] bg-[#232531] text-[#b4b8c8] hover:border-[#7c5cff]'
                            }`}
                          >
                            {TEMPLATE_CATEGORY_LABELS[cat]}
                          </button>
                        );
                      })}
                    </div>
                    {visibleTemplates.length === 0 ? (
                      <p className="py-6 text-center text-[11px] text-[#8d93a8]">
                        Nenhum modelo encontrado.
                      </p>
                    ) : (
                      visibleTemplates.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => applyTemplate(tpl)}
                          className="group flex flex-col overflow-hidden rounded-md border border-[#2e303e] bg-[#232531] text-left transition-colors hover:border-[#7c5cff]"
                        >
                          <div
                            className="relative flex h-20 w-full items-center justify-center text-sm font-bold text-white"
                            style={{ background: tpl.preview }}
                          >
                            <span className="drop-shadow">{tpl.aspectRatio}</span>
                            <span className="absolute right-1.5 top-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-white/90">
                              {TEMPLATE_CATEGORY_LABELS[tpl.category]}
                            </span>
                          </div>
                          <div className="p-2.5">
                            <p className="text-xs font-semibold text-[#f1f2f6]">{tpl.name}</p>
                            <p className="text-[11px] text-[#9ea3b5]">{tpl.subtitle}</p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                );
              })()}

              {activeTab === 'text' && (
                <div className="flex flex-col gap-2">
                  {TEXT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => addTextPreset(preset)}
                      className="group flex items-center justify-between gap-2 rounded-md border border-[#2f313f] bg-[#242632] p-2.5 text-left transition-colors hover:border-[#7c5cff]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">{preset.label}</p>
                        <p className="truncate text-[11px] text-[#9ea3b5]">
                          {preset.text} · {TEXT_ANIM_LABELS[preset.textAnim]}
                        </p>
                      </div>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-[#9ea3b5] group-hover:text-white" />
                    </button>
                  ))}
                </div>
              )}

              {activeTab === 'transitions' && (
                <div className="flex flex-col gap-2">
                  <p className="text-[11px] text-[#9ea3b5]">
                    Clique para aplicar na entrada do clipe selecionado.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(TRANSITION_LABELS) as TransitionId[]).map((tId) => {
                      const active = selectedClip?.transitionIn === tId;
                      return (
                        <button
                          key={tId}
                          type="button"
                          onClick={() => applyTransitionToSelected(tId)}
                          className={`rounded-md border px-2 py-3 text-center text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                              : 'border-[#2f313f] bg-[#242632] text-[#d5d7e0] hover:border-[#7c5cff]'
                          }`}
                        >
                          {TRANSITION_LABELS[tId]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'filters' && (() => {
                const normalizedQuery = filterQuery.trim().toLowerCase();
                const filteredIds = (Object.keys(FILTER_PRESETS) as FilterPresetId[]).filter((fId) => {
                  const preset = FILTER_PRESETS[fId];
                  const matchCat = filterCategory === 'todos' || preset.category === filterCategory;
                  const matchQuery =
                    !normalizedQuery || preset.label.toLowerCase().includes(normalizedQuery);
                  return matchCat && matchQuery;
                });
                const activeFilterId: FilterPresetId =
                  selectedClip && !isAudioTrack(selectedClip.track, project.extraTracks)
                    ? selectedClip.filter
                    : lastPickedFilter;
                return (
                  <div className="flex flex-col gap-2">
                    <p className="text-[11px] text-[#9ea3b5]">
                      {Object.keys(FILTER_PRESETS).length} filtros e LUTs. Clique para aplicar ao clipe selecionado.
                    </p>
                    <input
                      type="text"
                      value={filterQuery}
                      onChange={(e) => setFilterQuery(e.target.value)}
                      placeholder="Buscar filtro..."
                      className="w-full rounded border border-[#2f313f] bg-[#181922] px-2.5 py-1.5 text-[11px] text-[#f1f2f6] placeholder:text-[#6e7386] focus:border-[#7c5cff] focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(FILTER_CATEGORY_LABELS) as FilterCategoryId[]).map((cat) => {
                        const active = filterCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setFilterCategory(cat)}
                            className={`rounded border px-2 py-1 text-[10px] font-medium transition-colors ${
                              active
                                ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                                : 'border-[#2e303e] bg-[#232531] text-[#b4b8c8] hover:border-[#7c5cff]'
                            }`}
                          >
                            {FILTER_CATEGORY_LABELS[cat]}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => applyFilterToAllVideoClips(activeFilterId)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#4c3aa8] bg-[#2a2346] px-2.5 py-1.5 text-[11px] font-medium text-[#e9e5ff] transition-colors hover:border-[#7c5cff] hover:bg-[#382d61]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Aplicar “{FILTER_PRESETS[activeFilterId].label}” em todos
                    </button>
                    {filteredIds.length === 0 ? (
                      <p className="py-6 text-center text-[11px] text-[#8d93a8]">
                        Nenhum filtro encontrado.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {filteredIds.map((fId) => {
                          const preset = FILTER_PRESETS[fId];
                          const active = selectedClip?.filter === fId;
                          return (
                            <button
                              key={fId}
                              type="button"
                              onClick={() => applyFilterToSelected(fId)}
                              className={`overflow-hidden rounded-md border text-left transition-colors ${
                                active
                                  ? 'border-[#7c5cff] bg-[#2f294a]'
                                  : 'border-[#2f313f] bg-[#242632] hover:border-[#7c5cff]'
                              }`}
                            >
                              <div className="relative h-12 w-full" style={{ background: preset.preview }}>
                                <span className="absolute bottom-1 right-1 rounded bg-black/55 px-1 py-0.5 text-[8px] font-medium uppercase text-white/85">
                                  {FILTER_CATEGORY_LABELS[preset.category]}
                                </span>
                              </div>
                              <p className="truncate px-2 py-1.5 text-[11px] font-medium text-[#eceef4]">
                                {preset.label}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {activeTab === 'music' && (() => {
                const folders = Array.from(new Set(repoMusic.map((m) => m.folder))).sort((a, b) =>
                  a.localeCompare(b, 'pt-BR')
                );
                const visibleRepoTracks = repoMusic.filter(
                  (m) => repoMusicFolder === 'todas' || m.folder === repoMusicFolder
                );
                return (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[#eceef4]">
                            Músicas MP3 do repositório
                          </p>
                          <p className="truncate text-[10px] text-[#9ea3b5]">
                            Pasta: public/music ({repoMusic.length}{' '}
                            {repoMusic.length === 1 ? 'arquivo' : 'arquivos'})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void fetchRepoMusic(true)}
                          disabled={repoMusicLoading}
                          title="Buscar novamente arquivos MP3 na pasta public/music"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#2f313f] bg-[#242632] text-[#d5d7e0] transition-colors hover:border-[#7c5cff] hover:text-white disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${repoMusicLoading ? 'animate-spin' : ''}`}
                          />
                        </button>
                      </div>

                      {folders.length > 1 && (
                        <div className="flex flex-wrap gap-1">
                          {['todas', ...folders].map((f) => {
                            const active = repoMusicFolder === f;
                            return (
                              <button
                                key={f}
                                type="button"
                                onClick={() => setRepoMusicFolder(f)}
                                className={`rounded border px-2 py-0.5 text-[10px] font-medium capitalize transition-colors ${
                                  active
                                    ? 'border-[#10b981] bg-[#14332a] text-[#d1fae5]'
                                    : 'border-[#2e303e] bg-[#232531] text-[#b4b8c8] hover:border-[#10b981]'
                                }`}
                              >
                                {f === 'todas' ? 'Todas' : f}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {repoMusicError && (
                        <p className="rounded border border-[#7f1d1d] bg-[#2a1517] px-2.5 py-2 text-[10px] text-[#fca5a5]">
                          {repoMusicError}
                        </p>
                      )}

                      {repoMusicLoading && repoMusic.length === 0 ? (
                        <p className="py-3 text-center text-[11px] text-[#9ea3b5]">
                          Buscando arquivos MP3…
                        </p>
                      ) : visibleRepoTracks.length === 0 ? (
                        <p className="rounded border border-[#2f313f] bg-[#1d1f29] px-2.5 py-2.5 text-[10px] text-[#9ea3b5]">
                          Nenhum arquivo .mp3 encontrado em <code className="text-[#d5d7e0]">public/music</code>.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          {visibleRepoTracks.map((m) => {
                            const playingThis = previewingRepoUrl === m.url;
                            const dur = repoMusicDurations[m.id];
                            return (
                              <div
                                key={m.id}
                                className="flex items-center gap-2 rounded-md border border-[#2f313f] bg-[#242632] p-2"
                              >
                                <button
                                  type="button"
                                  onClick={() => togglePreviewRepoMusic(m)}
                                  title={playingThis ? 'Parar prévia' : 'Ouvir MP3'}
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded text-white transition-colors ${
                                    playingThis
                                      ? 'bg-[#10b981]'
                                      : 'bg-[#323544] hover:bg-[#10b981]'
                                  }`}
                                >
                                  {playingThis ? (
                                    <Pause className="h-3.5 w-3.5" />
                                  ) : (
                                    <Play className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-medium text-[#eceef4]">
                                    {m.name}
                                  </p>
                                  <p className="truncate text-[10px] text-[#9ea3b5] tabular-nums">
                                    MP3 · {m.folder}
                                    {dur ? ` · ${dur}s` : ''} · {formatMusicSize(m.sizeBytes)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => addRepoMusicToTimeline(m)}
                                  title="Adicionar MP3 à trilha de áudio"
                                  className="rounded bg-[#10b981] p-1.5 text-white hover:bg-[#059669]"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="border-t border-[#2d2f3c] pt-2.5">
                      <p className="mb-1.5 text-[11px] font-semibold text-[#eceef4]">
                        Trilhas e efeitos sintetizados
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {AUDIO_SYNTH_LIBRARY.map((a) => {
                          const playingThis = previewingAudioId === a.id;
                          return (
                            <div
                              key={a.id}
                              className="flex items-center gap-2 rounded-md border border-[#2f313f] bg-[#242632] p-2"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (repoPreviewAudioRef.current) {
                                    repoPreviewAudioRef.current.pause();
                                    setPreviewingRepoUrl(null);
                                  }
                                  if (playingThis) {
                                    audioEngineRef.current?.stopAll();
                                    setPreviewingAudioId(null);
                                  } else {
                                    audioEngineRef.current?.startLoop(a.id, 0.45);
                                    setPreviewingAudioId(a.id);
                                  }
                                }}
                                title={playingThis ? 'Parar prévia' : 'Ouvir prévia'}
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#323544] text-white hover:bg-[#7c5cff]"
                              >
                                {playingThis ? (
                                  <Pause className="h-3.5 w-3.5" />
                                ) : (
                                  <Play className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-medium text-[#eceef4]">{a.name}</p>
                                <p className="text-[10px] text-[#9ea3b5] tabular-nums">
                                  {a.category === 'music' ? `Música · ${a.bpm} BPM` : 'Efeito SFX'} · {a.duration}s
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => addSynthAudioToTimeline(a.id)}
                                title="Adicionar à trilha de áudio"
                                className="rounded bg-[#7c5cff] p-1.5 text-white hover:bg-[#6a48f5]"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {activeTab === 'subtitles' && (() => {
                const textClipCount = project.clips.filter(
                  (c) => c.kind === 'text' && (c.text ?? '').trim().length > 0
                ).length;
                return (
                  <div className="flex flex-col gap-3">
                    <input
                      ref={subtitleFileInputRef}
                      type="file"
                      accept=".srt,.vtt,.txt"
                      onChange={(e) => {
                        void handleImportSubtitleFile(e.target.files?.[0] ?? null);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => subtitleFileInputRef.current?.click()}
                        className="flex items-center justify-center gap-1.5 rounded-md bg-[#7c5cff] px-2 py-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#6a48f5]"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Importar SRT</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportSrt}
                        disabled={textClipCount === 0}
                        className="flex items-center justify-center gap-1.5 rounded-md border border-[#323544] bg-[#242632] px-2 py-2 text-[11px] font-medium text-[#e6e8f0] transition-colors hover:bg-[#2d303f] disabled:opacity-40"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Exportar ({textClipCount})</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddQuickSubtitle}
                      className="flex w-full items-center justify-center gap-1.5 rounded-md border border-[#3a3d4d] bg-[#16171f] px-2.5 py-1.5 text-[11px] font-medium text-[#d5d7e0] hover:border-[#7c5cff] hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Legenda na agulha ({formatTimecode(playhead)})</span>
                    </button>

                    <div className="flex flex-col gap-1.5 rounded-md border border-[#2f313f] bg-[#16171f] p-2.5">
                      <div className="flex items-center justify-between text-[11px] font-medium text-[#c8cbd8]">
                        <span>Gerador em lote</span>
                        <label className="flex items-center gap-1 text-[10px] text-[#9ea3b5]">
                          <span>Seg/linha</span>
                          <input
                            type="number"
                            min={0.5}
                            max={15}
                            step={0.5}
                            value={batchSubDuration}
                            onChange={(e) => setBatchSubDuration(Math.max(0.5, Number(e.target.value) || 2.5))}
                            className="w-12 rounded border border-[#323544] bg-[#101118] px-1 py-0.5 text-center font-mono text-[10px] text-white"
                          />
                        </label>
                      </div>
                      <textarea
                        rows={4}
                        value={batchSubText}
                        onChange={(e) => setBatchSubText(e.target.value)}
                        placeholder={'Uma frase por linha...\nEx.: Bem-vindo ao vídeo!\nConfira os detalhes.'}
                        className="rounded border border-[#323544] bg-[#101118] px-2 py-1.5 text-[11px] text-white placeholder-[#6b7085] focus:border-[#7c5cff] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleGenerateBatchSubtitles}
                        className="rounded bg-[#2f294a] py-1.5 text-[11px] font-semibold text-[#c4b5fd] transition-colors hover:bg-[#3d3461]"
                      >
                        Inserir linhas na linha do tempo
                      </button>
                    </div>

                    <div className="flex flex-col gap-1.5 border-t border-[#2a2c38] pt-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[#e6e8f0]">
                          Marcadores ({markers.length})
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleJumpMarker(-1)}
                            disabled={markers.length === 0}
                            title="Marcador anterior"
                            className="rounded p-1 text-[#9ea3b5] hover:bg-[#252734] hover:text-white disabled:opacity-35"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleJumpMarker(1)}
                            disabled={markers.length === 0}
                            title="Próximo marcador"
                            className="rounded p-1 text-[#9ea3b5] hover:bg-[#252734] hover:text-white disabled:opacity-35"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const txt = formatMarkersAsYouTubeChapters(markers);
                              void navigator.clipboard
                                ?.writeText(txt)
                                .then(() => notifyStatus('Capítulos YouTube copiados!'))
                                .catch(() => notifyStatus('Use o Diagnóstico para copiar'));
                            }}
                            disabled={markers.length === 0}
                            title="Copiar capítulos formatados para YouTube"
                            className="rounded p-1 text-[#9ea3b5] hover:bg-[#252734] hover:text-white disabled:opacity-35"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={handleAddMarker}
                            title="Adicionar marcador na agulha (M)"
                            className="rounded bg-[#2d2518] px-1.5 py-0.5 text-[10px] font-semibold text-[#fbbf24] hover:bg-[#3c301c]"
                          >
                            + M
                          </button>
                        </div>
                      </div>
                      {markers.length === 0 ? (
                        <p className="text-[11px] text-[#7f8498]">
                          Pressione <span className="font-mono text-[#fbbf24]">M</span> para marcar trechos do vídeo.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-1">
                          {markers.map((mk) => (
                            <div
                              key={mk.id}
                              className="flex items-center gap-1.5 rounded border border-[#2f313f] bg-[#242632] px-2 py-1"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setIsPlaying(false);
                                  setPlayhead(mk.time);
                                }}
                                title="Ir para marcador"
                                className="font-mono text-[10px] font-semibold text-[#fbbf24] hover:underline whitespace-nowrap"
                              >
                                {formatTimecode(mk.time)}
                              </button>
                              <input
                                type="text"
                                value={mk.label}
                                onChange={(e) => handleUpdateMarkerLabel(mk.id, e.target.value)}
                                className="min-w-0 flex-1 bg-transparent text-[11px] text-[#eceef4] outline-none focus:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveMarker(mk.id)}
                                title="Remover marcador"
                                className="rounded p-0.5 text-[#8e92a6] hover:text-[#fca5a5]"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {activeTab === 'elements' && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-2 rounded-md border border-[#2f313f] bg-[#1a1c26] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-white">Objetos geométricos</p>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={shapeCustomColor}
                          onChange={(e) => setShapeCustomColor(e.target.value)}
                          title="Escolher cor customizada"
                          aria-label="Cor customizada do objeto"
                          className="h-6 w-8 cursor-pointer rounded border border-[#323544] bg-[#101118]"
                        />
                        <button
                          type="button"
                          onClick={() => setShapeCustomFilled((v) => !v)}
                          className={`rounded border px-2 py-0.5 text-[10px] font-medium ${
                            shapeCustomFilled
                              ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                              : 'border-[#323544] bg-[#14151c] text-[#a3a7b8]'
                          }`}
                        >
                          {shapeCustomFilled ? 'Preenchido' : 'Contorno'}
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {SHAPE_COLOR_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setShapeCustomColor(hex)}
                          title={hex}
                          style={{ backgroundColor: hex }}
                          className={`h-4 w-4 rounded-sm border transition-transform hover:scale-110 ${
                            shapeCustomColor.toLowerCase() === hex.toLowerCase()
                              ? 'border-white ring-1 ring-[#7c5cff]'
                              : 'border-[#323544]'
                          }`}
                        />
                      ))}
                      <span className="ml-auto font-mono text-[9px] uppercase text-[#8e92a6]">
                        {shapeCustomColor}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {GEOMETRIC_SHAPE_PRESETS.map((sh) => (
                        <button
                          key={sh.id}
                          type="button"
                          onClick={() => addGeometricShapeToTimeline(sh)}
                          title={`Adicionar ${sh.label}`}
                          className="flex flex-col items-center gap-1 rounded-md border border-[#2f313f] bg-[#242632] p-2 text-[10px] text-[#e6e8f0] transition-colors hover:border-[#7c5cff] hover:bg-[#2a2d3d]"
                        >
                          {renderShapeGlyph(sh.id, shapeCustomColor, shapeCustomFilled)}
                          <span className="truncate">{sh.shortLabel}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="text-[11px] font-medium text-[#8d92a5]">Selos e destaques</p>
                  {STICKER_PRESETS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => addStickerPreset(st)}
                      className="group flex items-center justify-between gap-2 rounded-md border border-[#2f313f] bg-[#242632] p-2.5 text-left transition-colors hover:border-[#7c5cff]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-6 w-6 shrink-0 rounded"
                          style={{ backgroundColor: st.color }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">{st.label}</p>
                          <p className="truncate text-[11px] text-[#9ea3b5]">{st.desc}</p>
                        </div>
                      </div>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-[#9ea3b5] group-hover:text-white" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Center Video Preview Stage */}
        <main className="flex min-w-0 flex-1 flex-col bg-[#0e0f14]">
          <div className="flex min-h-0 flex-1 items-center justify-center p-4">
            <div className="relative flex max-h-full max-w-full items-center justify-center">
              <canvas
                ref={canvasRef}
                width={Math.max(320, Math.round(aspectInfo.w * (previewHalfRes ? 0.5 : 1)))}
                height={Math.max(180, Math.round(aspectInfo.h * (previewHalfRes ? 0.5 : 1)))}
                onPointerDown={(e) => {
                  if (!previewDragMode || e.button !== 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pxPct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
                  const pyPct = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
                  const curProj = projectRef.current;
                  const ts = curProj.trackSettings ?? DEFAULT_TRACK_SETTINGS;
                  const curTime = playheadRef.current;

                  // Hit-test visible active clips top-to-bottom so clicking any object grabs it directly
                  const orderDesc = [...getAllVisualTrackOrder(curProj.extraTracks)].reverse();
                  let hit: ClipItem | null = null;
                  for (const tid of orderDesc) {
                    if (!isTrackAudible(tid, ts) || ts[tid]?.locked) continue;
                    const candidates = curProj.clips
                      .filter(
                        (c) =>
                          c.track === tid &&
                          c.kind !== 'audio' &&
                          curTime >= c.start &&
                          curTime < c.start + c.duration
                      )
                      .sort((a, b) => b.start - a.start);
                    for (const c of candidates) {
                      const b = getClipBoundsPct(c, aspectInfo.w, aspectInfo.h);
                      if (
                        pxPct >= b.cx - b.halfW &&
                        pxPct <= b.cx + b.halfW &&
                        pyPct >= b.cy - b.halfH &&
                        pyPct <= b.cy + b.halfH
                      ) {
                        hit = c;
                        break;
                      }
                    }
                    if (hit) break;
                  }

                  const target =
                    hit ??
                    (selectedClip &&
                    selectedClip.kind !== 'audio' &&
                    !(ts[selectedClip.track]?.locked)
                      ? selectedClip
                      : null);
                  if (!target) return;
                  if (target.id !== selectedClipId) {
                    setSelectedClipId(target.id);
                  }
                  previewDragRef.current = {
                    clipId: target.id,
                    mode: 'move',
                    startX: e.clientX,
                    startY: e.clientY,
                    origPosX: target.posX,
                    origPosY: target.posY,
                    origScale: target.scale,
                    origScaleX: target.scaleX ?? 1,
                    origScaleY: target.scaleY ?? 1,
                    centerX: rect.left + rect.width * (0.5 + target.posX / 100),
                    centerY: rect.top + rect.height * (0.5 + target.posY / 100),
                    startDist: 1,
                    rectW: Math.max(1, rect.width),
                    rectH: Math.max(1, rect.height),
                    moved: false,
                  };
                }}
                onWheel={(e) => {
                  if (!previewDragMode || !selectedClip || selectedClip.kind === 'audio') return;
                  e.preventDefault();
                  const nextScale = Math.max(
                    0.15,
                    Math.min(4, Number((selectedClip.scale + (e.deltaY < 0 ? 0.05 : -0.05)).toFixed(2)))
                  );
                  updateClipLive(selectedClip.id, { scale: nextScale });
                }}
                onDoubleClick={() => {
                  setIsPlaying((p) => !p);
                }}
                onClick={() => {
                  if (previewDragMode) return;
                  setIsPlaying((p) => !p);
                }}
                className={`max-h-full max-w-full rounded border bg-black shadow-2xl ${
                  previewDragMode && selectedClip && selectedClip.kind !== 'audio'
                    ? 'cursor-move border-[#7c5cff]'
                    : 'cursor-pointer border-[#2a2c38]'
                }`}
                style={{
                  aspectRatio: `${aspectInfo.w} / ${aspectInfo.h}`,
                }}
              />
              {snapGuides.x && (
                <div className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-[1.5px] -translate-x-1/2 bg-[#22d3ee]/90 shadow-[0_0_6px_rgba(34,211,238,0.85)]" />
              )}
              {snapGuides.y && (
                <div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 h-[1.5px] -translate-y-1/2 bg-[#22d3ee]/90 shadow-[0_0_6px_rgba(34,211,238,0.85)]" />
              )}
              {previewDragMode && selectedClip && selectedClip.kind !== 'audio' && (() => {
                const { cx, cy, halfW, halfH } = getClipBoundsPct(
                  selectedClip,
                  aspectInfo.w,
                  aspectInfo.h
                );
                const leftPct = Math.max(1.5, Math.min(92, cx - halfW));
                const rightPct = Math.max(1.5, Math.min(92, 100 - (cx + halfW)));
                const topPct = Math.max(1.5, Math.min(92, cy - halfH));
                const bottomPct = Math.max(1.5, Math.min(92, 100 - (cy + halfH)));

                const startTransformHandle = (
                  mode: 'resize' | 'squashX' | 'squashY',
                  e: React.PointerEvent
                ) => {
                  e.stopPropagation();
                  const canvasEl = canvasRef.current;
                  if (!canvasEl) return;
                  const rect = canvasEl.getBoundingClientRect();
                  const centerX = rect.left + rect.width * (0.5 + selectedClip.posX / 100);
                  const centerY = rect.top + rect.height * (0.5 + selectedClip.posY / 100);
                  const startDist =
                    mode === 'squashX'
                      ? Math.max(10, Math.abs(e.clientX - centerX))
                      : mode === 'squashY'
                        ? Math.max(10, Math.abs(e.clientY - centerY))
                        : Math.max(16, Math.hypot(e.clientX - centerX, e.clientY - centerY));
                  previewDragRef.current = {
                    clipId: selectedClip.id,
                    mode,
                    startX: e.clientX,
                    startY: e.clientY,
                    origPosX: selectedClip.posX,
                    origPosY: selectedClip.posY,
                    origScale: selectedClip.scale,
                    origScaleX: selectedClip.scaleX ?? 1,
                    origScaleY: selectedClip.scaleY ?? 1,
                    centerX,
                    centerY,
                    startDist,
                    rectW: Math.max(1, rect.width),
                    rectH: Math.max(1, rect.height),
                    moved: false,
                  };
                };

                return (
                  <>
                    <div
                      style={{
                        left: `${leftPct}%`,
                        right: `${rightPct}%`,
                        top: `${topPct}%`,
                        bottom: `${bottomPct}%`,
                      }}
                      className="pointer-events-none absolute rounded border border-dashed border-[#a78bfa] shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                    >
                      {/* Corner proportional resize handles */}
                      <div
                        onPointerDown={(e) => startTransformHandle('resize', e)}
                        title="Arrastar para ajustar tamanho proporcional"
                        className="pointer-events-auto absolute -left-1.5 -top-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-[#7c5cff] bg-white shadow"
                      />
                      <div
                        onPointerDown={(e) => startTransformHandle('resize', e)}
                        title="Arrastar para ajustar tamanho proporcional"
                        className="pointer-events-auto absolute -right-1.5 -top-1.5 h-3 w-3 cursor-nesw-resize rounded-sm border border-[#7c5cff] bg-white shadow"
                      />
                      <div
                        onPointerDown={(e) => startTransformHandle('resize', e)}
                        title="Arrastar para ajustar tamanho proporcional"
                        className="pointer-events-auto absolute -bottom-1.5 -left-1.5 h-3 w-3 cursor-nesw-resize rounded-sm border border-[#7c5cff] bg-white shadow"
                      />
                      <div
                        onPointerDown={(e) => startTransformHandle('resize', e)}
                        title="Arrastar para ajustar tamanho proporcional"
                        className="pointer-events-auto absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-[#7c5cff] bg-white shadow"
                      />
                      {/* Edge squash / stretch handles */}
                      <div
                        onPointerDown={(e) => startTransformHandle('squashY', e)}
                        title="Amassar / esticar verticalmente (Altura Y)"
                        className="pointer-events-auto absolute -top-1.5 left-1/2 h-2 w-7 -translate-x-1/2 cursor-ns-resize rounded-full border border-[#7c5cff] bg-[#c4b5fd] shadow"
                      />
                      <div
                        onPointerDown={(e) => startTransformHandle('squashY', e)}
                        title="Amassar / esticar verticalmente (Altura Y)"
                        className="pointer-events-auto absolute -bottom-1.5 left-1/2 h-2 w-7 -translate-x-1/2 cursor-ns-resize rounded-full border border-[#7c5cff] bg-[#c4b5fd] shadow"
                      />
                      <div
                        onPointerDown={(e) => startTransformHandle('squashX', e)}
                        title="Amassar / esticar horizontalmente (Largura X)"
                        className="pointer-events-auto absolute -left-1.5 top-1/2 h-7 w-2 -translate-y-1/2 cursor-ew-resize rounded-full border border-[#7c5cff] bg-[#c4b5fd] shadow"
                      />
                      <div
                        onPointerDown={(e) => startTransformHandle('squashX', e)}
                        title="Amassar / esticar horizontalmente (Largura X)"
                        className="pointer-events-auto absolute -right-1.5 top-1/2 h-7 w-2 -translate-y-1/2 cursor-ew-resize rounded-full border border-[#7c5cff] bg-[#c4b5fd] shadow"
                      />
                      <div className="pointer-events-none absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#7c5cff] bg-white/90" />
                    </div>
                    <div className="pointer-events-none absolute top-2 left-2 rounded bg-[#7c5cff]/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-white shadow">
                      X {selectedClip.posX}% · Y {selectedClip.posY}% · {Math.round(selectedClip.scale * 100)}%
                      {((selectedClip.scaleX ?? 1) !== 1 || (selectedClip.scaleY ?? 1) !== 1) && (
                        <span>
                          {' '}· L{Math.round((selectedClip.scaleX ?? 1) * 100)}%×A
                          {Math.round((selectedClip.scaleY ?? 1) * 100)}%
                        </span>
                      )}
                      <span className="ml-2 font-sans font-normal text-white/80">
                        Arraste para mover · Duplo clique: Play
                      </span>
                    </div>
                  </>
                );
              })()}
              <AlphaCompositionGuidesOverlay mode={showGuides} />
            </div>
          </div>

          {/* Playback Transport Strip (SMPTE + J/K/L Shuttle + Live Stereo VU Meter) */}
          <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-t border-[#262834] bg-[#16171f] px-3">
            <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-[#cfd2df]">
              {jumpOpen ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = parseTimecodeToSeconds(jumpValue, project.fps || 30);
                    if (parsed !== null) {
                      const target = Math.max(0, Math.min(totalDuration, parsed));
                      setPlayhead(target);
                      if (timelineScrollRef.current) {
                        timelineScrollRef.current.scrollLeft = Math.max(
                          0,
                          target * effectivePxPerSec - timelineViewport.width * 0.35
                        );
                      }
                    }
                    setJumpOpen(false);
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    autoFocus
                    type="text"
                    value={jumpValue}
                    onChange={(e) => setJumpValue(e.target.value)}
                    onBlur={() => setJumpOpen(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setJumpOpen(false);
                    }}
                    placeholder="H:MM:SS"
                    className="w-24 rounded border border-[#7c5cff] bg-[#101118] px-1.5 py-0.5 font-mono text-[11px] text-white outline-none"
                  />
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setJumpValue(formatRulerTime(playhead));
                    setJumpOpen(true);
                  }}
                  title="Timecode SMPTE (HH:MM:SS;FF) — clique ou Ctrl+G para ir a um tempo"
                  className="rounded px-1 text-white hover:bg-[#252734]"
                >
                  {formatTimecodeSMPTE(playhead, project.fps || 30)}
                </button>
              )}
              <span className="hidden text-[#6c7082] md:inline">/</span>
              <span className="hidden text-[#8e92a6] md:inline">
                {formatTimecodeSMPTE(totalDuration, project.fps || 30)}
              </span>
              {isPlaying && shuttleRate !== 1 && (
                <span className="rounded bg-[#d97706]/25 px-1.5 py-0.5 text-[10px] font-bold text-[#fbbf24]">
                  {shuttleRate > 0 ? `+${shuttleRate}x` : `${shuttleRate}x`}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setShuttleRate((r) => (r > 0 ? -1 : r === -1 ? -2 : -4));
                  setIsPlaying(true);
                }}
                title="Reverter / Shuttle J"
                className="rounded px-1.5 py-1 font-mono text-[10px] font-bold text-[#a3a7b8] hover:bg-[#252734] hover:text-white"
              >
                J
              </button>
              <button
                type="button"
                onClick={(e) => setPlayhead((p) => Math.max(0, p - (e.shiftKey ? 30 : 5)))}
                title="Voltar 5s (Shift: 30s)"
                className="rounded p-1.5 text-[#c8cbd8] hover:bg-[#252734] hover:text-white"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShuttleRate(1);
                  if (!isPlaying && playhead >= totalDuration - 0.05) setPlayhead(0);
                  setIsPlaying((p) => !p);
                }}
                title="Reproduzir / Pausar (Espaço ou K)"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f1f2f6] text-[#11131a] transition-colors hover:bg-white"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={(e) => setPlayhead((p) => Math.min(totalDuration, p + (e.shiftKey ? 30 : 5)))}
                title="Avançar 5s (Shift: 30s)"
                className="rounded p-1.5 text-[#c8cbd8] hover:bg-[#252734] hover:text-white"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShuttleRate((r) => (r < 0 ? 1 : r === 1 ? 2 : 4));
                  setIsPlaying(true);
                }}
                title="Acelerar / Shuttle L"
                className="rounded px-1.5 py-1 font-mono text-[10px] font-bold text-[#a3a7b8] hover:bg-[#252734] hover:text-white"
              >
                L
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1.5">
                <VegasVuMeter levelL={vuLevels.l} levelR={vuLevels.r} />
                <span
                  title="Pico de áudio estimado (dBFS)"
                  className="hidden font-mono text-[9px] tabular-nums text-[#8e92a6] xl:inline"
                >
                  {computePeakDbfs(vuLevels.l, vuLevels.r)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDragMode((v) => !v)}
                title="Arrastar posição e redimensionar objetos com o mouse direto no vídeo (Duplo clique dá play/pause)"
                className={`flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium transition-colors ${
                  previewDragMode
                    ? 'bg-[#7c5cff] text-white'
                    : 'text-[#9ea3b5] hover:bg-[#252734] hover:text-white'
                }`}
              >
                <Move className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Mover</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewHalfRes((v) => !v)}
                title="Qualidade da prévia (não afeta a resolução da exportação)"
                className={`rounded px-1.5 py-1 font-mono text-[10px] font-bold transition-colors ${
                  previewHalfRes
                    ? 'bg-[#3b2912] text-[#fbbf24]'
                    : 'text-[#9ea3b5] hover:bg-[#252734] hover:text-white'
                }`}
              >
                {previewHalfRes ? '½x' : 'HD'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setShowGuides((g) => {
                    const order: CompositionGuideMode[] = [
                      'off',
                      'thirds',
                      'safe',
                      'golden',
                      'crosshair',
                    ];
                    return order[(order.indexOf(g) + 1) % order.length];
                  })
                }
                title={`Guia de composição: ${COMPOSITION_GUIDE_LABELS[showGuides]} (clique para alternar)`}
                className={`rounded p-1.5 transition-colors ${
                  showGuides !== 'off'
                    ? 'bg-[#2f294a] text-[#38bdf8]'
                    : 'text-[#9ea3b5] hover:bg-[#252734] hover:text-white'
                }`}
              >
                <Grid3x3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => handleSnapshotPng(e.shiftKey)}
                title="Capturar Snapshot PNG do quadro atual (Shift: salvar direto na Mídia)"
                className="rounded p-1.5 text-[#9ea3b5] transition-colors hover:bg-[#252734] hover:text-white"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setLoopEnabled((v) => !v)}
                title={hasLoopRegion ? 'Repetir Loop Region (I/O)' : 'Repetir reprodução'}
                className={`rounded p-1.5 transition-colors ${
                  loopEnabled ? 'bg-[#2f294a] text-[#fbbf24]' : 'text-[#9ea3b5] hover:bg-[#252734] hover:text-white'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setGlobalMuted((v) => !v)}
                title={globalMuted ? 'Ativar áudio' : 'Silenciar tudo'}
                className={`rounded p-1.5 transition-colors ${
                  globalMuted ? 'bg-[#3b1d22] text-[#fca5a5]' : 'text-[#9ea3b5] hover:bg-[#252734] hover:text-white'
                }`}
              >
                {globalMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                title="Alternar painel de propriedades"
                className="rounded p-1.5 text-[#9ea3b5] hover:bg-[#252734] hover:text-white"
              >
                {inspectorOpen ? (
                  <PanelRightClose className="h-3.5 w-3.5" />
                ) : (
                  <PanelRightOpen className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </main>

        {/* Right Contextual Properties Inspector (Sony Vegas Pro FX / Keyframes / Audio EQ) */}
        {inspectorOpen && (
          <aside className="flex w-[268px] shrink-0 flex-col border-l border-[#2a2c38] bg-[#1d1e27]">
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#2a2c38] px-3">
              <span className="truncate text-xs font-semibold text-[#e6e8f0]">
                {selectedClip ? selectedClip.name : 'Propriedades'}
              </span>
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#8e92a6]" />
            </div>

            {selectedClip ? (
              <>
                <div className="flex shrink-0 border-b border-[#2a2c38] px-1 pt-1.5">
                  {(
                    [
                      { id: 'edit', label: 'Editar' },
                      { id: 'color', label: 'Cor' },
                      { id: 'mask', label: 'Másc.' },
                      { id: 'fx', label: 'FX' },
                      { id: 'fade', label: 'Fade' },
                      { id: 'audio', label: 'Áudio' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setInspectorTab(tab.id)}
                      className={`flex-1 border-b-2 pb-1.5 text-[10px] font-semibold transition-colors ${
                        inspectorTab === tab.id
                          ? tab.id === 'fx'
                            ? 'border-[#f59e0b] text-[#fbbf24]'
                            : tab.id === 'audio'
                              ? 'border-[#38bdf8] text-[#7dd3fc]'
                              : 'border-[#7c5cff] text-white'
                          : 'border-transparent text-[#8e92a6] hover:text-[#d5d7e0]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3 text-xs">
                  {inspectorTab === 'edit' && (
                    <>
                      {selectedClip.kind === 'text' && (
                        <>
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] text-[#9ea3b5]">Texto principal</span>
                            <textarea
                              rows={2}
                              value={selectedClip.text ?? ''}
                              onChange={(e) => updateClipLive(selectedClip.id, { text: e.target.value })}
                              className="rounded border border-[#323544] bg-[#14151c] px-2 py-1.5 text-xs text-white focus:border-[#7c5cff] focus:outline-none"
                            />
                          </label>
                          {selectedClip.textStyle === 'lowerThird' && (
                            <label className="flex flex-col gap-1">
                              <span className="text-[11px] text-[#9ea3b5]">Subtítulo</span>
                              <input
                                type="text"
                                value={selectedClip.subText ?? ''}
                                onChange={(e) => updateClipLive(selectedClip.id, { subText: e.target.value })}
                                className="rounded border border-[#323544] bg-[#14151c] px-2 py-1 text-xs text-white focus:border-[#7c5cff] focus:outline-none"
                              />
                            </label>
                          )}
                          <div className="grid grid-cols-2 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="text-[11px] text-[#9ea3b5]">Cor</span>
                              <input
                                type="color"
                                value={selectedClip.textColor ?? '#f8fafc'}
                                onChange={(e) => updateClipLive(selectedClip.id, { textColor: e.target.value })}
                                className="h-7 w-full cursor-pointer rounded border border-[#323544] bg-[#14151c]"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-[11px] text-[#9ea3b5]">Animação</span>
                              <select
                                value={selectedClip.textAnim ?? 'fade'}
                                onChange={(e) =>
                                  updateClipLive(selectedClip.id, { textAnim: e.target.value as TextAnimId })
                                }
                                className="h-7 rounded border border-[#323544] bg-[#14151c] px-1.5 text-[11px] text-white"
                              >
                                {(Object.keys(TEXT_ANIM_LABELS) as TextAnimId[]).map((id) => (
                                  <option key={id} value={id}>
                                    {TEXT_ANIM_LABELS[id]}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Tamanho</span>
                              <span className="tabular-nums">{selectedClip.fontSize ?? 52}px</span>
                            </div>
                            <input
                              type="range"
                              min={18}
                              max={110}
                              value={selectedClip.fontSize ?? 52}
                              onChange={(e) =>
                                updateClipLive(selectedClip.id, { fontSize: Number(e.target.value) })
                              }
                              className="accent-[#7c5cff]"
                            />
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="text-[11px] text-[#9ea3b5]">Estilo</span>
                              <select
                                value={selectedClip.textStyle ?? 'clean'}
                                onChange={(e) =>
                                  updateClipLive(selectedClip.id, {
                                    textStyle: e.target.value as ClipItem['textStyle'],
                                  })
                                }
                                className="h-7 rounded border border-[#323544] bg-[#14151c] px-1.5 text-[11px] text-white"
                              >
                                <option value="clean">Limpo</option>
                                <option value="box">Caixa (Legenda)</option>
                                <option value="lowerThird">Lower Third</option>
                                <option value="outline">Contorno</option>
                                <option value="boldTitle">Título Bold</option>
                              </select>
                            </label>
                            <div className="flex flex-col gap-1">
                              <span className="text-[11px] text-[#9ea3b5]">Alinhamento</span>
                              <div className="grid h-7 grid-cols-3 gap-1">
                                {(
                                  [
                                    { id: 'left', icon: <AlignLeft className="h-3.5 w-3.5" /> },
                                    { id: 'center', icon: <AlignCenter className="h-3.5 w-3.5" /> },
                                    { id: 'right', icon: <AlignRight className="h-3.5 w-3.5" /> },
                                  ] as const
                                ).map((al) => (
                                  <button
                                    key={al.id}
                                    type="button"
                                    onClick={() => updateClipLive(selectedClip.id, { textAlign: al.id })}
                                    className={`flex items-center justify-center rounded border ${
                                      (selectedClip.textAlign ?? 'center') === al.id
                                        ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                                        : 'border-[#323544] bg-[#14151c] text-[#9ea3b5] hover:text-white'
                                    }`}
                                  >
                                    {al.icon}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                          {(selectedClip.textStyle === 'box' || selectedClip.textStyle === 'lowerThird') && (
                            <label className="flex items-center justify-between text-[11px] text-[#9ea3b5]">
                              <span>Cor da caixa</span>
                              <input
                                type="color"
                                value={
                                  selectedClip.bgColor?.startsWith('#')
                                    ? selectedClip.bgColor
                                    : '#0f111a'
                                }
                                onChange={(e) =>
                                  updateClipLive(selectedClip.id, { bgColor: e.target.value })
                                }
                                className="h-6 w-14 cursor-pointer rounded border border-[#323544] bg-[#14151c]"
                              />
                            </label>
                          )}
                          <button
                            type="button"
                            onClick={handleApplyTextStyleToAll}
                            className="flex items-center justify-center gap-1.5 rounded border border-[#7c5cff]/40 bg-[#231f3b] py-1.5 text-[10px] font-medium text-[#ddd6fe] hover:bg-[#2f294a]"
                          >
                            <Copy className="h-3 w-3" />
                            <span>Aplicar estilo em todos os textos</span>
                          </button>
                        </>
                      )}

                      {selectedClip.kind === 'sticker' && isGeometricShapeKind(selectedClip.stickerKind) && (
                        <div className="flex flex-col gap-2 rounded-md border border-[#2f313f] bg-[#16171f] p-2.5">
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[#e6e8f0]">
                            <span>Cor e estilo da forma</span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextFilled = selectedClip.shapeFilled === false;
                                updateClipLive(selectedClip.id, {
                                  shapeFilled: nextFilled,
                                  shapeStrokeWidth: nextFilled
                                    ? 0
                                    : Math.max(4, selectedClip.shapeStrokeWidth ?? 6),
                                  shapeStroke:
                                    selectedClip.shapeStroke ||
                                    (nextFilled ? '#ffffff' : selectedClip.shapeFill || selectedClip.color),
                                });
                              }}
                              className={`rounded border px-2 py-0.5 text-[10px] font-medium ${
                                selectedClip.shapeFilled !== false
                                  ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                                  : 'border-[#323544] bg-[#14151c] text-[#a3a7b8]'
                              }`}
                            >
                              {selectedClip.shapeFilled !== false ? 'Preenchido' : 'Contorno'}
                            </button>
                          </div>

                          <label className="flex items-center justify-between text-[11px] text-[#9ea3b5]">
                            <span>Cor principal</span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[9px] uppercase text-[#8e92a6]">
                                {selectedClip.shapeFill || selectedClip.color}
                              </span>
                              <input
                                type="color"
                                value={selectedClip.shapeFill || selectedClip.color || '#7c5cff'}
                                onChange={(e) => {
                                  const col = e.target.value;
                                  updateClipLive(selectedClip.id, {
                                    shapeFill: col,
                                    color: col,
                                    ...(selectedClip.shapeFilled === false ? { shapeStroke: col } : {}),
                                  });
                                }}
                                className="h-6 w-10 cursor-pointer rounded border border-[#323544] bg-[#14151c]"
                              />
                            </div>
                          </label>

                          <div className="flex flex-wrap gap-1">
                            {SHAPE_COLOR_SWATCHES.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() =>
                                  updateClipLive(selectedClip.id, {
                                    shapeFill: hex,
                                    color: hex,
                                    ...(selectedClip.shapeFilled === false ? { shapeStroke: hex } : {}),
                                  })
                                }
                                style={{ backgroundColor: hex }}
                                title={hex}
                                className={`h-4 w-4 rounded-sm border transition-transform hover:scale-110 ${
                                  (selectedClip.shapeFill || selectedClip.color).toLowerCase() ===
                                  hex.toLowerCase()
                                    ? 'border-white ring-1 ring-[#7c5cff]'
                                    : 'border-[#323544]'
                                }`}
                              />
                            ))}
                          </div>

                          <label className="flex items-center justify-between text-[11px] text-[#9ea3b5]">
                            <span>Cor da borda</span>
                            <input
                              type="color"
                              value={selectedClip.shapeStroke || '#ffffff'}
                              onChange={(e) =>
                                updateClipLive(selectedClip.id, { shapeStroke: e.target.value })
                              }
                              className="h-6 w-10 cursor-pointer rounded border border-[#323544] bg-[#14151c]"
                            />
                          </label>

                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Espessura da borda</span>
                              <span className="tabular-nums">{selectedClip.shapeStrokeWidth ?? 0} px</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={20}
                              step={1}
                              value={selectedClip.shapeStrokeWidth ?? 0}
                              onChange={(e) =>
                                updateClipLive(selectedClip.id, {
                                  shapeStrokeWidth: Number(e.target.value),
                                })
                              }
                              className="accent-[#7c5cff]"
                            />
                          </label>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2 rounded-md border border-[#2f313f] bg-[#16171f] p-2">
                        <label className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-[#9ea3b5]">Início (s)</span>
                          <input
                            type="number"
                            min={0}
                            step={0.1}
                            value={Number(selectedClip.start.toFixed(2))}
                            onChange={(e) =>
                              updateClipLive(selectedClip.id, {
                                start: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="h-7 rounded border border-[#323544] bg-[#101118] px-1.5 font-mono text-[11px] text-white"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-[#9ea3b5]">Duração (s)</span>
                          <input
                            type="number"
                            min={0.2}
                            step={0.1}
                            value={Number(selectedClip.duration.toFixed(2))}
                            onChange={(e) =>
                              updateClipLive(selectedClip.id, {
                                duration: Math.max(0.2, Number(e.target.value) || 0.2),
                              })
                            }
                            className="h-7 rounded border border-[#323544] bg-[#101118] px-1.5 font-mono text-[11px] text-white"
                          />
                        </label>
                      </div>

                      {selectedClip.kind !== 'audio' && (
                        <>
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between text-[11px] text-[#9ea3b5]">
                              <span>Tamanho / Escala</span>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={15}
                                  max={400}
                                  step={5}
                                  value={Math.round(selectedClip.scale * 100)}
                                  onChange={(e) => {
                                    const pct = Number(e.target.value);
                                    if (!Number.isFinite(pct)) return;
                                    updateClipLive(selectedClip.id, {
                                      scale: Math.max(0.15, Math.min(4, Number((pct / 100).toFixed(2)))),
                                    });
                                  }}
                                  className="h-5 w-12 rounded border border-[#323544] bg-[#101118] px-1 text-right font-mono text-[10px] tabular-nums text-white"
                                />
                                <span className="text-[10px] text-[#8e92a6]">%</span>
                              </div>
                            </div>
                            <input
                              type="range"
                              min={0.15}
                              max={4}
                              step={0.05}
                              value={selectedClip.scale}
                              onChange={(e) =>
                                updateClipLive(selectedClip.id, { scale: Number(e.target.value) })
                              }
                              className="accent-[#7c5cff]"
                            />
                            <div className="grid grid-cols-6 gap-1">
                              {[0.25, 0.5, 0.75, 1, 1.5, 2].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => updateClipLive(selectedClip.id, { scale: preset })}
                                  className={`rounded border py-0.5 font-mono text-[9px] transition-colors ${
                                    Math.abs(selectedClip.scale - preset) < 0.01
                                      ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                                      : 'border-[#2f313f] bg-[#181922] text-[#a3a7b8] hover:border-[#7c5cff] hover:text-white'
                                  }`}
                                >
                                  {Math.round(preset * 100)}%
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => setPreviewDragMode(true)}
                              className={`flex items-center justify-center gap-1 rounded border py-1 text-[10px] font-medium transition-colors ${
                                previewDragMode
                                  ? 'border-[#7c5cff] bg-[#2f294a] text-[#e6e8f0]'
                                  : 'border-[#2f313f] bg-[#181922] text-[#c4b5fd] hover:border-[#7c5cff] hover:text-white'
                              }`}
                            >
                              <Move className="h-3 w-3" />
                              <span>
                                {previewDragMode
                                  ? 'Alças ativas na prévia'
                                  : 'Ajustar tamanho na prévia'}
                              </span>
                            </button>
                          </div>
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between text-[11px] text-[#9ea3b5]">
                              <span>Posição X</span>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={-100}
                                  max={100}
                                  value={selectedClip.posX}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    if (!Number.isFinite(v)) return;
                                    updateClipLive(selectedClip.id, {
                                      posX: Math.max(-100, Math.min(100, Math.round(v))),
                                    });
                                  }}
                                  className="h-5 w-12 rounded border border-[#323544] bg-[#101118] px-1 text-right font-mono text-[10px] tabular-nums text-white"
                                />
                                <span className="text-[10px] text-[#8e92a6]">%</span>
                              </div>
                            </div>
                            <input
                              type="range"
                              min={-100}
                              max={100}
                              value={selectedClip.posX}
                              onChange={(e) => updateClipLive(selectedClip.id, { posX: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </div>
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between text-[11px] text-[#9ea3b5]">
                              <span>Posição Y</span>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={-100}
                                  max={100}
                                  value={selectedClip.posY}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    if (!Number.isFinite(v)) return;
                                    updateClipLive(selectedClip.id, {
                                      posY: Math.max(-100, Math.min(100, Math.round(v))),
                                    });
                                  }}
                                  className="h-5 w-12 rounded border border-[#323544] bg-[#101118] px-1 text-right font-mono text-[10px] tabular-nums text-white"
                                />
                                <span className="text-[10px] text-[#8e92a6]">%</span>
                              </div>
                            </div>
                            <input
                              type="range"
                              min={-100}
                              max={100}
                              value={selectedClip.posY}
                              onChange={(e) => updateClipLive(selectedClip.id, { posY: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                            <button
                              type="button"
                              onClick={() => updateClipLive(selectedClip.id, { posX: 0, posY: 0 })}
                              className="rounded border border-[#2f313f] bg-[#181922] py-1 text-[10px] font-medium text-[#c4b5fd] transition-colors hover:border-[#7c5cff] hover:text-white"
                            >
                              Centralizar (X 0% · Y 0%)
                            </button>
                          </div>

                          <div className="flex flex-col gap-1.5 rounded-md border border-[#2f313f] bg-[#16171f] p-2">
                            <div className="flex items-center justify-between text-[11px] font-medium text-[#e6e8f0]">
                              <span>Amassar / Esticar</span>
                              <button
                                type="button"
                                onClick={() => updateClipLive(selectedClip.id, { scaleX: 1, scaleY: 1 })}
                                className="rounded px-1.5 py-0.5 text-[9px] text-[#9ea3b5] hover:bg-[#252734] hover:text-white"
                              >
                                Normal (100%)
                              </button>
                            </div>
                            <label className="flex flex-col gap-0.5">
                              <div className="flex justify-between text-[10px] text-[#9ea3b5]">
                                <span>Largura (X)</span>
                                <span className="font-mono tabular-nums">
                                  {Math.round((selectedClip.scaleX ?? 1) * 100)}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0.1}
                                max={4}
                                step={0.05}
                                value={selectedClip.scaleX ?? 1}
                                onChange={(e) =>
                                  updateClipLive(selectedClip.id, { scaleX: Number(e.target.value) })
                                }
                                className="accent-[#38bdf8]"
                              />
                            </label>
                            <label className="flex flex-col gap-0.5">
                              <div className="flex justify-between text-[10px] text-[#9ea3b5]">
                                <span>Altura (Y)</span>
                                <span className="font-mono tabular-nums">
                                  {Math.round((selectedClip.scaleY ?? 1) * 100)}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0.1}
                                max={4}
                                step={0.05}
                                value={selectedClip.scaleY ?? 1}
                                onChange={(e) =>
                                  updateClipLive(selectedClip.id, { scaleY: Number(e.target.value) })
                                }
                                className="accent-[#38bdf8]"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => handleSquashToUpperLayers(selectedClip.id)}
                              title="Comprime e ajusta automaticamente este objeto no espaço livre deixado pelas camadas acima"
                              className="mt-0.5 flex items-center justify-center gap-1.5 rounded border border-[#7c5cff]/50 bg-[#231f3b] py-1.5 text-[10px] font-semibold text-[#ddd6fe] transition-colors hover:bg-[#312954] hover:text-white"
                            >
                              <Minimize2 className="h-3 w-3" />
                              <span>Amassar às camadas acima</span>
                            </button>
                          </div>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Opacidade</span>
                              <span className="tabular-nums">{Math.round(selectedClip.opacity * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0.05}
                              max={1}
                              step={0.05}
                              value={selectedClip.opacity}
                              onChange={(e) => updateClipLive(selectedClip.id, { opacity: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Rotação</span>
                              <span className="tabular-nums">{selectedClip.rotation}°</span>
                            </div>
                            <input
                              type="range"
                              min={-180}
                              max={180}
                              value={selectedClip.rotation}
                              onChange={(e) => updateClipLive(selectedClip.id, { rotation: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </label>
                        </>
                      )}

                      {(selectedClip.kind === 'video' || selectedClip.kind === 'audio' || selectedClip.kind === 'scene') && (
                        <>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Velocidade</span>
                              <span className="tabular-nums">{selectedClip.speed.toFixed(2)}x</span>
                            </div>
                            <input
                              type="range"
                              min={0.25}
                              max={4}
                              step={0.05}
                              value={selectedClip.speed}
                              onChange={(e) => updateClipLive(selectedClip.id, { speed: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                            <div className="flex items-center gap-1 pt-0.5">
                              {[0.5, 1, 1.5, 2, 3].map((spd) => (
                                <button
                                  key={spd}
                                  type="button"
                                  onClick={() => updateClipLive(selectedClip.id, { speed: spd })}
                                  className={`flex-1 rounded border py-0.5 font-mono text-[10px] transition-colors ${
                                    Math.abs(selectedClip.speed - spd) < 0.03
                                      ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                                      : 'border-[#323544] bg-[#181922] text-[#9ea3b5] hover:text-white'
                                  }`}
                                >
                                  {spd}x
                                </button>
                              ))}
                            </div>
                          </label>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Volume</span>
                              <span className="tabular-nums">{Math.round(selectedClip.volume * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={1.5}
                              step={0.05}
                              value={selectedClip.volume}
                              onChange={(e) => updateClipLive(selectedClip.id, { volume: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </label>
                        </>
                      )}

                      <div className="flex items-center gap-1.5 pt-1">
                        {selectedClip.kind !== 'audio' && (
                          <>
                            <button
                              type="button"
                              onClick={() => updateClipLive(selectedClip.id, { flipH: !selectedClip.flipH })}
                              title="Espelhar horizontalmente"
                              className={`flex-1 rounded border py-1.5 text-[11px] font-medium ${
                                selectedClip.flipH
                                  ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                                  : 'border-[#323544] bg-[#242632] text-[#c8cbd8]'
                              }`}
                            >
                              Esp. H
                            </button>
                            <button
                              type="button"
                              onClick={() => updateClipLive(selectedClip.id, { flipV: !selectedClip.flipV })}
                              title="Espelhar verticalmente"
                              className={`flex-1 rounded border py-1.5 text-[11px] font-medium ${
                                selectedClip.flipV
                                  ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                                  : 'border-[#323544] bg-[#242632] text-[#c8cbd8]'
                              }`}
                            >
                              Esp. V
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => updateClipLive(selectedClip.id, { muted: !selectedClip.muted })}
                          className={`flex-1 rounded border py-1.5 text-[11px] font-medium ${
                            selectedClip.muted
                              ? 'border-[#dc2626] bg-[#3b1d22] text-[#fca5a5]'
                              : 'border-[#323544] bg-[#242632] text-[#c8cbd8]'
                          }`}
                        >
                          {selectedClip.muted ? 'Mudo' : 'Silenciar'}
                        </button>
                      </div>

                      {selectedClip.kind !== 'audio' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateClipLive(selectedClip.id, {
                              scale: 1,
                              posX: 0,
                              posY: 0,
                              rotation: 0,
                              flipH: false,
                              flipV: false,
                              opacity: 1,
                            })
                          }
                          className="flex items-center justify-center gap-1.5 rounded border border-[#323544] bg-[#242632] py-1.5 text-[11px] font-medium text-[#d5d7e0] hover:bg-[#2d303f]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Centralizar / Resetar posição</span>
                        </button>
                      )}

                      {selectedClip.kind !== 'audio' && (
                        <AlphaAlignPipBar
                          clip={selectedClip}
                          onUpdate={(patch) => updateClipLive(selectedClip.id, patch)}
                        />
                      )}

                      {(selectedClip.kind === 'video' || selectedClip.kind === 'scene') && (
                        <AlphaSpeedCurvePanel
                          clip={selectedClip}
                          onUpdate={(patch) => updateClipLive(selectedClip.id, patch)}
                        />
                      )}

                      {selectedClip.kind !== 'audio' && (
                        <VegasKeyframesPanel
                          clip={selectedClip}
                          playhead={playhead}
                          onSeek={(time) => {
                            setIsPlaying(false);
                            setPlayhead(time);
                          }}
                          onUpdate={(patch) => updateClipLive(selectedClip.id, patch)}
                        />
                      )}
                    </>
                  )}

                  {inspectorTab === 'color' && (
                    <>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-[#9ea3b5]">Filtro</span>
                        <select
                          value={selectedClip.filter}
                          onChange={(e) =>
                            updateClipLive(selectedClip.id, { filter: e.target.value as FilterPresetId })
                          }
                          className="h-8 rounded border border-[#323544] bg-[#14151c] px-2 text-xs text-white"
                        >
                          {(Object.keys(FILTER_PRESETS) as FilterPresetId[]).map((id) => (
                            <option key={id} value={id}>
                              {FILTER_PRESETS[id].label}
                            </option>
                          ))}
                        </select>
                      </label>
                      {(
                        [
                          { key: 'brightness', label: 'Brilho', min: 20, max: 200, unit: '%' },
                          { key: 'contrast', label: 'Contraste', min: 20, max: 200, unit: '%' },
                          { key: 'saturation', label: 'Saturação', min: 0, max: 200, unit: '%' },
                          { key: 'hueRotate', label: 'Matiz', min: -180, max: 180, unit: '°' },
                          { key: 'blur', label: 'Desfoque', min: 0, max: 10, unit: 'px' },
                          { key: 'vignette', label: 'Vinheta', min: 0, max: 100, unit: '%' },
                        ] as const
                      ).map((row) => (
                        <label key={row.key} className="flex flex-col gap-1">
                          <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                            <span>{row.label}</span>
                            <span className="tabular-nums">
                              {selectedClip.adjustments[row.key]}
                              {row.unit}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={row.min}
                            max={row.max}
                            value={selectedClip.adjustments[row.key]}
                            onChange={(e) =>
                              updateClipLive(selectedClip.id, {
                                adjustments: {
                                  ...selectedClip.adjustments,
                                  [row.key]: Number(e.target.value),
                                },
                              })
                            }
                            className="accent-[#7c5cff]"
                          />
                        </label>
                      ))}
                      <div className="grid grid-cols-2 gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopyAttributes(selectedClip.id)}
                          className="flex items-center justify-center gap-1 rounded border border-[#323544] bg-[#242632] py-1.5 text-[10px] font-medium text-[#d5d7e0] hover:bg-[#2d303f]"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Copiar estilo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePasteAttributes(selectedClip.id)}
                          disabled={!hasStyleClipboard}
                          className="flex items-center justify-center gap-1 rounded border border-[#323544] bg-[#242632] py-1.5 text-[10px] font-medium text-[#d5d7e0] hover:bg-[#2d303f] disabled:opacity-40"
                        >
                          <ClipboardPaste className="h-3 w-3" />
                          <span>Colar estilo</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyColorToAll}
                        className="flex items-center justify-center gap-1.5 rounded border border-[#7c5cff]/40 bg-[#231f3b] py-1.5 text-[11px] font-medium text-[#ddd6fe] hover:bg-[#2f294a]"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Aplicar cor em todos os clipes</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateClipLive(selectedClip.id, {
                            filter: 'none',
                            adjustments: { ...DEFAULT_ADJUSTMENTS },
                          })
                        }
                        className="flex items-center justify-center gap-1.5 rounded border border-[#323544] bg-[#242632] py-1.5 text-[11px] font-medium text-[#d5d7e0] hover:bg-[#2d303f]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Redefinir cor</span>
                      </button>
                      <AlphaColorGradePanel
                        clip={selectedClip}
                        onUpdate={(patch) => updateClipLive(selectedClip.id, patch)}
                      />

                      <AlphaLiveScopeCanvas
                        canvasRef={canvasRef}
                        playhead={playhead}
                        revisionKey={`${selectedClip.filter}-${selectedClip.adjustments.brightness}-${selectedClip.adjustments.contrast}-${selectedClip.adjustments.saturation}-${selectedClip.colorGrade?.exposure ?? 0}-${selectedClip.colorGrade?.splitAmount ?? 0}-${selectedClip.colorGrade?.fadeBlacks ?? 0}`}
                      />
                    </>
                  )}

                  {inspectorTab === 'mask' && (
                    <AlphaMaskCropPanel
                      clip={selectedClip}
                      onUpdate={(patch) => updateClipLive(selectedClip.id, patch)}
                    />
                  )}

                  {inspectorTab === 'fx' && (
                    <VegasFxPanel
                      clip={selectedClip}
                      onUpdate={(patch) => updateClipLive(selectedClip.id, patch)}
                      onApplyToAll={handleApplyFxToAll}
                    />
                  )}

                  {inspectorTab === 'fade' && (
                    <>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-[#9ea3b5]">Transição de entrada</span>
                        <select
                          value={selectedClip.transitionIn}
                          onChange={(e) =>
                            updateClipLive(selectedClip.id, { transitionIn: e.target.value as TransitionId })
                          }
                          className="h-8 rounded border border-[#323544] bg-[#14151c] px-2 text-xs text-white"
                        >
                          {(Object.keys(TRANSITION_LABELS) as TransitionId[]).map((id) => (
                            <option key={id} value={id}>
                              {TRANSITION_LABELS[id]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-[#9ea3b5]">Transição de saída</span>
                        <select
                          value={selectedClip.transitionOut ?? 'none'}
                          onChange={(e) =>
                            updateClipLive(selectedClip.id, { transitionOut: e.target.value as TransitionId })
                          }
                          className="h-8 rounded border border-[#323544] bg-[#14151c] px-2 text-xs text-white"
                        >
                          {(Object.keys(TRANSITION_LABELS) as TransitionId[]).map((id) => (
                            <option key={id} value={id}>
                              {TRANSITION_LABELS[id]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-[#9ea3b5]">Curva de Fade (Vegas)</span>
                        <select
                          value={selectedClip.fadeCurve ?? 'linear'}
                          onChange={(e) =>
                            updateClipLive(selectedClip.id, { fadeCurve: e.target.value as FadeCurveId })
                          }
                          className="h-8 rounded border border-[#323544] bg-[#14151c] px-2 text-xs text-white"
                        >
                          {(Object.keys(FADE_CURVE_LABELS) as FadeCurveId[]).map((id) => (
                            <option key={id} value={id}>
                              {FADE_CURVE_LABELS[id]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                          <span>Fade In</span>
                          <span className="tabular-nums">{selectedClip.fadeIn.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={selectedClip.fadeIn}
                          onChange={(e) => updateClipLive(selectedClip.id, { fadeIn: Number(e.target.value) })}
                          className="accent-[#7c5cff]"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                          <span>Fade Out</span>
                          <span className="tabular-nums">{selectedClip.fadeOut.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={selectedClip.fadeOut}
                          onChange={(e) => updateClipLive(selectedClip.id, { fadeOut: Number(e.target.value) })}
                          className="accent-[#7c5cff]"
                        />
                      </label>
                      <div className="grid grid-cols-4 gap-1 pt-0.5">
                        {[
                          { label: 'Sem', v: 0 },
                          { label: '0.2s', v: 0.2 },
                          { label: '0.5s', v: 0.5 },
                          { label: '1.2s', v: 1.2 },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => updateClipLive(selectedClip.id, { fadeIn: p.v, fadeOut: p.v })}
                            className="rounded border border-[#323544] bg-[#21232f] py-1 font-mono text-[10px] text-[#d5d7e0] hover:border-[#7c5cff] hover:text-white"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyFadeToAll}
                        className="mt-0.5 flex items-center justify-center gap-1.5 rounded border border-[#7c5cff]/40 bg-[#231f3b] py-1.5 text-[11px] font-medium text-[#ddd6fe] hover:bg-[#2f294a]"
                      >
                        <Copy className="h-3 w-3" />
                        <span>Aplicar fade em todos</span>
                      </button>
                    </>
                  )}

                  {inspectorTab === 'audio' && (
                    <div className="flex flex-col gap-3">
                      <VegasAudioPanel
                        clip={selectedClip}
                        onUpdate={(patch) => updateClipLive(selectedClip.id, patch)}
                        onApplyToAll={handleApplyAudioEqToAll}
                      />
                      <AlphaAudioDynamicsPanel
                        clip={selectedClip}
                        onUpdate={(patch) => updateClipLive(selectedClip.id, patch)}
                        onApplyAutoDucking={() => {
                          commitClips((prev) =>
                            prev.map((c) =>
                              isAudioTrack(c.track, project.extraTracks)
                                ? { ...c, volume: 0.3, fadeIn: Math.max(c.fadeIn, 0.35), fadeOut: Math.max(c.fadeOut, 0.45) }
                                : c
                            )
                          );
                          notifyStatus('Auto-Ducking (30%) aplicado às trilhas de áudio');
                        }}
                        onRestoreMusicLevels={() => {
                          commitClips((prev) =>
                            prev.map((c) =>
                              isAudioTrack(c.track, project.extraTracks) ? { ...c, volume: 1 } : c
                            )
                          );
                          notifyStatus('Volume de áudio restaurado para 100%');
                        }}
                      />
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3 text-xs">
                <p className="text-[11px] leading-relaxed text-[#9ea3b5]">
                  Nenhum clipe selecionado. Ajuste opções globais do projeto ou clique em um clipe na linha do tempo.
                </p>

                <label className="flex flex-col gap-1.5 rounded-md border border-[#2f313f] bg-[#16171f] p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-[#c8cbd8]">
                    <span>Cor de fundo do canvas</span>
                    <span className="font-mono text-[10px] text-[#8e92a6]">{project.bgColor}</span>
                  </div>
                  <input
                    type="color"
                    value={project.bgColor || '#09090b'}
                    onChange={(e) => {
                      setProject((p) => ({ ...p, bgColor: e.target.value, updatedAt: Date.now() }));
                      setIsDirtyLocal(true);
                      onDirtyChange?.(true);
                    }}
                    className="h-7 w-full cursor-pointer rounded border border-[#323544] bg-[#101118]"
                  />
                </label>

                <div className="flex flex-col gap-2 rounded-md border border-[#2f313f] bg-[#16171f] p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-[#c8cbd8]">
                    <span>Taxa de quadros (FPS)</span>
                    <div className="flex items-center gap-1">
                      {([24, 30, 60] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => {
                            setProject((p) => ({ ...p, fps: f, updatedAt: Date.now() }));
                            setExportFps(f);
                            setIsDirtyLocal(true);
                            onDirtyChange?.(true);
                          }}
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                            (project.fps || 30) === f
                              ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                              : 'border-[#323544] bg-[#101118] text-[#9ea3b5]'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#c8cbd8]">
                    <span>Barras de Cinema (2.39:1)</span>
                    <input
                      type="checkbox"
                      checked={Boolean(project.letterbox)}
                      onChange={(e) => {
                        setProject((p) => ({
                          ...p,
                          letterbox: e.target.checked,
                          updatedAt: Date.now(),
                        }));
                        setIsDirtyLocal(true);
                        onDirtyChange?.(true);
                      }}
                      className="accent-[#7c5cff]"
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-1.5 rounded-md border border-[#2f313f] bg-[#16171f] p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-[#c8cbd8]">
                    <span>Marcadores</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleJumpMarker(-1)}
                        disabled={markers.length === 0}
                        className="rounded p-0.5 text-[#9ea3b5] hover:bg-[#252734] disabled:opacity-35"
                      >
                        <ChevronLeft className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleJumpMarker(1)}
                        disabled={markers.length === 0}
                        className="rounded p-0.5 text-[#9ea3b5] hover:bg-[#252734] disabled:opacity-35"
                      >
                        <ChevronRight className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={handleAddMarker}
                        className="rounded bg-[#2d2518] px-1.5 py-0.5 text-[10px] font-semibold text-[#fbbf24]"
                      >
                        + M
                      </button>
                    </div>
                  </div>
                  <div className="text-[10px] text-[#8e92a6]">
                    {markers.length === 0
                      ? 'Nenhum marcador criado.'
                      : `${markers.length} marcador(es) — abra Legendas para renomear.`}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 rounded-md border border-[#2f313f] bg-[#16171f] p-2.5">
                  <span className="text-[11px] font-medium text-[#c8cbd8]">Backup do projeto</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleExportProjectJson}
                      className="flex items-center justify-center gap-1 rounded border border-[#323544] bg-[#242632] py-1.5 text-[10px] font-medium text-[#e6e8f0] hover:bg-[#2d303f]"
                    >
                      <FileJson className="h-3 w-3" />
                      <span>Exportar JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => projectJsonInputRef.current?.click()}
                      className="flex items-center justify-center gap-1 rounded border border-[#323544] bg-[#242632] py-1.5 text-[10px] font-medium text-[#e6e8f0] hover:bg-[#2d303f]"
                    >
                      <FolderOpen className="h-3 w-3" />
                      <span>Importar JSON</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Multi-Track Timeline (Sony Vegas Pro Style) */}
      <section className="flex h-[264px] shrink-0 flex-col border-t border-[#2a2c38] bg-[#171820]">
        {/* Timeline Toolbar */}
        <div className="flex h-9 shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-[#252734] px-2.5">
          <div className="flex items-center gap-0.5 whitespace-nowrap">
            <button
              type="button"
              onClick={() => handleSplitAtPlayhead(false)}
              title="Dividir clipe selecionado na agulha (S)"
              className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#d5d7e0] hover:bg-[#252734] hover:text-white"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Dividir</span>
            </button>
            <button
              type="button"
              onClick={() => handleSplitAtPlayhead(true)}
              title="Dividir todas as trilhas na agulha (Shift+S)"
              className="hidden items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#d5d7e0] hover:bg-[#252734] hover:text-white sm:flex"
            >
              <Scissors className="h-3 w-3 text-[#f59e0b]" />
              <span>Tudo</span>
            </button>
            <button
              type="button"
              onClick={handleDuplicateSelected}
              disabled={!selectedClip}
              title="Duplicar clipe (Ctrl+D)"
              className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#d5d7e0] hover:bg-[#252734] hover:text-white disabled:opacity-35"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              disabled={!selectedClip}
              title="Excluir clipe (Del)"
              className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#fca5a5] hover:bg-[#3b1d22] disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-4 w-[1px] bg-[#2a2c38]" />
            <button
              type="button"
              onClick={handleAddMarker}
              title="Adicionar / remover marcador na agulha (M)"
              className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#fbbf24] hover:bg-[#2d2518]"
            >
              <Flag className="h-3 w-3" />
              <span className="hidden md:inline">Marcador</span>
            </button>
            <button
              type="button"
              onClick={handleSetLoopIn}
              title="Definir Loop Region In (I)"
              className="rounded px-1.5 py-1 font-mono text-[10px] font-bold text-[#fbbf24] hover:bg-[#2d2518]"
            >
              [I
            </button>
            <button
              type="button"
              onClick={handleSetLoopOut}
              title="Definir Loop Region Out (O)"
              className="rounded px-1.5 py-1 font-mono text-[10px] font-bold text-[#fbbf24] hover:bg-[#2d2518]"
            >
              O]
            </button>
            {hasLoopRegion && (
              <button
                type="button"
                onClick={handleClearLoopRegion}
                title="Limpar Loop Region"
                className="rounded px-1.5 py-1 text-[10px] text-[#9ea3b5] hover:bg-[#252734] hover:text-white"
              >
                ×I/O
              </button>
            )}
            <span className="mx-1 h-4 w-[1px] bg-[#2a2c38]" />
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              title="Alinhamento magnético"
              className={`flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium transition-colors ${
                snapEnabled ? 'bg-[#2f294a] text-[#c4b5fd]' : 'text-[#9ea3b5] hover:bg-[#252734]'
              }`}
            >
              <Magnet className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Ímã</span>
            </button>
            <button
              type="button"
              onClick={() => setRippleEnabled((v) => !v)}
              title="Auto-Ripple: mover/excluir desloca clipes seguintes (Ctrl+L)"
              className={`flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium transition-colors ${
                rippleEnabled ? 'bg-[#3b2912] text-[#fbbf24]' : 'text-[#9ea3b5] hover:bg-[#252734]'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Ripple</span>
            </button>
            <button
              type="button"
              onClick={() => handlePackTrackClips()}
              title="Fechar lacunas na trilha do clipe selecionado (ou Vídeo)"
              className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#9ea3b5] transition-colors hover:bg-[#252734] hover:text-white"
            >
              <ArrowLeftToLine className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Compactar</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                if (addLayerMenu) {
                  setAddLayerMenu(null);
                  return;
                }
                const rect = e.currentTarget.getBoundingClientRect();
                setAddLayerMenu({
                  x: Math.max(8, Math.min(window.innerWidth - 180, rect.left)),
                  y: Math.max(8, rect.top - 168),
                });
              }}
              title="Inserir nova camada (Texto, Elementos, Vídeo ou Áudio)"
              className={`flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium transition-colors ${
                addLayerMenu
                  ? 'bg-[#2f294a] text-[#c4b5fd]'
                  : 'text-[#c4b5fd] hover:bg-[#252734] hover:text-white'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Camada</span>
            </button>
            <button
              type="button"
              onClick={() => setClearConfirmOpen(true)}
              title="Limpar todo o editor (clipes, camadas extras, marcadores e opcionalmente mídias)"
              className="flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium text-[#fca5a5] transition-colors hover:bg-[#3b1d22] hover:text-white"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Limpar tudo</span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-[11px] text-[#9ea3b5]">
            <span
              className={`hidden font-mono text-[10px] md:inline ${
                memoryProfile.pressure === 'critical'
                  ? 'text-[#fca5a5]'
                  : memoryProfile.pressure === 'elevated'
                    ? 'text-[#fbbf24]'
                    : 'text-[#8e92a6]'
              }`}
              title={`Memória detectada: ${formatRamLabel(memoryProfile)}${
                memoryProfile.heapUsageRatio !== null
                  ? ` · Heap ${Math.round(memoryProfile.heapUsageRatio * 100)}%`
                  : ''
              } · Histórico: ${memoryProfile.maxUndoSteps} ações${
                memoryProfile.supportsDiskStream ? ' · Stream em disco disponível' : ''
              }`}
            >
              Até ~{formatCapacityLabel(memoryProfile.maxRecommendedMinutes)} ({formatRamLabel(memoryProfile)})
              {memoryProfile.heapUsageRatio !== null
                ? ` · ${Math.round(memoryProfile.heapUsageRatio * 100)}%`
                : ''}
            </span>
            <span className="hidden sm:inline">Zoom</span>
            <input
              type="range"
              min={0}
              max={100}
              value={zoomToSlider(effectivePxPerSec, TIMELINE_MIN_PX_PER_SEC, safeMaxZoom)}
              onChange={(e) =>
                setPxPerSec(sliderToZoom(Number(e.target.value), TIMELINE_MIN_PX_PER_SEC, safeMaxZoom))
              }
              title={`Zoom da linha do tempo (${effectivePxPerSec.toFixed(effectivePxPerSec < 4 ? 2 : 0)} px/s)`}
              className="w-20 accent-[#7c5cff]"
            />
            <button
              type="button"
              onClick={handleFitTimeline}
              title="Ajustar zoom à duração do vídeo (F)"
              className="rounded px-1.5 py-0.5 text-[11px] text-[#d5d7e0] hover:bg-[#252734]"
            >
              Ajustar
            </button>
          </div>
        </div>

        {/* Overview Minimap (V1.007474) */}
        <AlphaTimelineMinimap
          clips={project.clips}
          totalDuration={totalDuration}
          playhead={playhead}
          markers={markers}
          onSeek={(t) => {
            setIsPlaying(false);
            setPlayhead(t);
            const scroller = timelineScrollRef.current;
            if (scroller) {
              scroller.scrollLeft = Math.max(0, t * effectivePxPerSec - scroller.clientWidth * 0.4);
            }
          }}
        />

        {/* Scrollable Tracks Grid */}
        <div
          ref={timelineScrollRef}
          className="relative flex-1 overflow-x-auto overflow-y-auto"
        >
          <div className="relative min-w-full" style={{ width: `${timelineWidth + 152}px` }}>
            {/* Time Ruler Row + Loop Region + Diamond Markers */}
            <div className="sticky top-0 z-20 flex h-7 border-b border-[#262834] bg-[#1a1b24]">
              <div className="sticky left-0 z-30 flex w-[152px] shrink-0 items-center justify-between border-r border-[#262834] bg-[#1a1b24] px-2 text-[10px] font-semibold text-[#8e92a6]">
                <span className="flex items-center gap-1">
                  <span>Trilhas ({allTracks.length})</span>
                </span>
                <div className="flex items-center gap-1">
                  {markers.length > 0 && (
                    <span className="font-mono text-[9px] text-[#fbbf24]">{markers.length} ◆</span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      if (addLayerMenu) {
                        setAddLayerMenu(null);
                        return;
                      }
                      const rect = e.currentTarget.getBoundingClientRect();
                      setAddLayerMenu({
                        x: Math.max(8, Math.min(window.innerWidth - 180, rect.left)),
                        y: Math.max(8, rect.top - 168),
                      });
                    }}
                    title="Adicionar nova camada"
                    className="flex h-4 w-4 items-center justify-center rounded bg-[#262834] text-[#c4b5fd] hover:bg-[#7c5cff] hover:text-white"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <div
                onPointerDown={handleRulerPointerDown}
                className="relative flex-1 cursor-ew-resize"
              >
                {/* Sony Vegas Loop Region Bar */}
                {hasLoopRegion && project.loopStart != null && project.loopEnd != null && (
                  <div
                    style={{
                      left: `${project.loopStart * effectivePxPerSec}px`,
                      width: `${Math.max(6, (project.loopEnd - project.loopStart) * effectivePxPerSec)}px`,
                    }}
                    className="pointer-events-none absolute top-0 h-1.5 bg-[#f59e0b]/90"
                  />
                )}

                {tickMarks.map((s) => (
                  <div
                    key={s}
                    style={{ left: `${s * effectivePxPerSec}px` }}
                    className="absolute top-0 flex h-full flex-col justify-end border-l border-[#303344] pb-0.5 pl-1 text-[9px] tabular-nums text-[#8e92a6]"
                  >
                    <span>{formatRulerTime(s)}</span>
                  </div>
                ))}

                {/* Vegas Diamond Markers */}
                {markers.map((mk) => (
                  <button
                    key={mk.id}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => setPlayhead(mk.time)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleRemoveMarker(mk.id);
                    }}
                    style={{ left: `${mk.time * effectivePxPerSec}px` }}
                    title={`${mk.label} (${formatTimecodeSMPTE(mk.time, project.fps || 30)}) · Clique: ir · Botão dir.: remover`}
                    className="absolute top-0.5 z-30 flex -translate-x-1/2 items-center gap-0.5 rounded bg-[#f59e0b] px-1 py-[1px] text-[8px] font-bold text-black shadow hover:bg-[#fbbf24]"
                  >
                    <span>◆</span>
                    <span>{mk.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Track Rows with Vegas Headers (M/S/Lock + Blend Mode / Volume) */}
            {allTracks.map((track) => {
              const trackClips = project.clips
                .filter((c) => c.track === track.id)
                .sort((a, b) => a.start - b.start);
              const ts = trackSettings[track.id] ?? DEFAULT_TRACK_SETTING;
              const audible = isTrackAudible(track.id, trackSettings);
              const isAudio = track.kind === 'audio';

              // Detect overlapping pairs for Sony Vegas Auto-Crossfade X overlay
              const overlaps: Array<{ id: string; start: number; width: number }> = [];
              for (let i = 0; i < trackClips.length; i++) {
                for (let j = i + 1; j < trackClips.length; j++) {
                  const a = trackClips[i];
                  const b = trackClips[j];
                  const s = Math.max(a.start, b.start);
                  const e = Math.min(a.start + a.duration, b.start + b.duration);
                  if (e > s + 0.05) {
                    overlaps.push({ id: `${a.id}-${b.id}`, start: s, width: e - s });
                  }
                }
              }

              return (
                <div
                  key={track.id}
                  style={{ height: `${Math.max(track.height, 46)}px` }}
                  className="flex border-b border-[#232530]"
                >
                  {/* Vegas Track Control Header */}
                  <div className="sticky left-0 z-20 flex w-[152px] shrink-0 flex-col justify-center gap-1 border-r border-[#262834] bg-[#1b1c26] px-2">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex min-w-0 items-center gap-1 text-[10px] font-semibold text-[#cfd2df]">
                        {track.icon}
                        <span className="truncate">{track.label}</span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => updateTrackSetting(track.id, { muted: !ts.muted })}
                          title="Mute (M)"
                          className={`flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold ${
                            ts.muted ? 'bg-[#dc2626] text-white' : 'bg-[#262834] text-[#9ea3b5] hover:text-white'
                          }`}
                        >
                          M
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTrackSetting(track.id, { solo: !ts.solo })}
                          title="Solo (S)"
                          className={`flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold ${
                            ts.solo ? 'bg-[#d97706] text-white' : 'bg-[#262834] text-[#9ea3b5] hover:text-white'
                          }`}
                        >
                          S
                        </button>
                        <button
                          type="button"
                          onClick={() => updateTrackSetting(track.id, { locked: !ts.locked })}
                          title={ts.locked ? 'Desbloquear trilha' : 'Bloquear trilha'}
                          className={`flex h-4 w-4 items-center justify-center rounded ${
                            ts.locked ? 'bg-[#475569] text-[#fbbf24]' : 'bg-[#262834] text-[#9ea3b5] hover:text-white'
                          }`}
                        >
                          {ts.locked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                        </button>
                        {track.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTrack(track.id)}
                            title={`Remover camada ${track.label}`}
                            className="flex h-4 w-4 items-center justify-center rounded bg-[#262834] text-[#fca5a5] hover:bg-[#dc2626] hover:text-white"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isAudio ? (
                      <div className="flex items-center gap-1.5">
                        <Volume2 className="h-2.5 w-2.5 shrink-0 text-[#8e92a6]" />
                        <input
                          type="range"
                          min={0}
                          max={1.5}
                          step={0.05}
                          value={ts.volume}
                          onChange={(e) =>
                            updateTrackSetting(track.id, { volume: Number(e.target.value) })
                          }
                          className="h-1 flex-1 accent-[#38bdf8]"
                        />
                        <span className="w-7 text-right font-mono text-[8px] tabular-nums text-[#8e92a6]">
                          {Math.round(ts.volume * 100)}%
                        </span>
                      </div>
                    ) : (
                      <select
                        value={ts.blendMode}
                        onChange={(e) =>
                          updateTrackSetting(track.id, {
                            blendMode: e.target.value as BlendModeId,
                          })
                        }
                        title="Modo de composição da trilha (Sony Vegas)"
                        className="h-4 w-full rounded bg-[#14151c] px-1 text-[9px] text-[#b4b9cc] focus:outline-none"
                      >
                        {(Object.keys(BLEND_MODE_LABELS) as BlendModeId[]).map((bm) => (
                          <option key={bm} value={bm}>
                            {BLEND_MODE_LABELS[bm]}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Track Lane */}
                  <div
                    ref={(el) => {
                      if (el) trackLaneRefs.current.set(track.id, el);
                      else trackLaneRefs.current.delete(track.id);
                    }}
                    data-track-id={track.id}
                    className={`relative flex-1 transition-colors ${
                      dragOverTrack?.trackId === track.id
                        ? dragOverTrack.allowed
                          ? 'bg-[#7c5cff]/15 ring-1 ring-inset ring-[#7c5cff]'
                          : 'bg-[#dc2626]/15 ring-1 ring-inset ring-[#dc2626]/70'
                        : 'bg-[#14151b]'
                    } ${!audible ? 'opacity-40' : ''}`}
                    onPointerDown={(e) => {
                      if (e.target === e.currentTarget) {
                        setSelectedClipId(null);
                      }
                    }}
                  >
                    {dragOverTrack?.trackId === track.id && !dragOverTrack.allowed && dragOverTrack.reason && (
                      <div className="pointer-events-none sticky left-2 top-1 z-30 inline-block rounded bg-[#7f1d1d]/90 px-1.5 py-0.5 text-[9px] font-medium text-[#fecaca]">
                        {dragOverTrack.reason}
                      </div>
                    )}
                    {trackClips
                      .filter((clip) => {
                        if (clip.id === selectedClipId) return true;
                        const visStart = Math.max(
                          0,
                          (timelineViewport.scrollLeft - 360) / effectivePxPerSec
                        );
                        const visEnd =
                          (timelineViewport.scrollLeft + timelineViewport.width + 360) /
                          effectivePxPerSec;
                        return clip.start + clip.duration >= visStart && clip.start <= visEnd;
                      })
                      .map((clip) => {
                      const selected = clip.id === selectedClipId;
                      const widthPx = Math.max(20, clip.duration * effectivePxPerSec);
                      const hasVegasFx = Boolean(
                        clip.vegasFx &&
                          (clip.vegasFx.chromaKey.enabled ||
                            clip.vegasFx.rgbSplit > 0 ||
                            clip.vegasFx.scanlines > 0 ||
                            clip.vegasFx.pixelate > 0 ||
                            clip.vegasFx.glow > 0 ||
                            clip.vegasFx.temperature !== 0)
                      );
                      const kfs = clip.keyframes ?? [];

                      return (
                        <div
                          key={clip.id}
                          style={{
                            left: `${clip.start * effectivePxPerSec}px`,
                            width: `${widthPx}px`,
                            backgroundColor: clip.color,
                          }}
                          onPointerDown={(e) => {
                            if (e.button === 2) return;
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                            if (ts.locked) return;
                            dragStateRef.current = {
                              clipId: clip.id,
                              mode: 'move',
                              startX: e.clientX,
                              origStart: clip.start,
                              origDuration: clip.duration,
                              origTrimStart: clip.trimStart,
                              origTrack: clip.track,
                              clipKind: clip.kind,
                            };
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                            const menuW = 224;
                            const menuH = 360;
                            const x = Math.min(e.clientX, window.innerWidth - menuW - 8);
                            const y = Math.min(e.clientY, window.innerHeight - menuH - 8);
                            setClipMenu({ clipId: clip.id, x: Math.max(8, x), y: Math.max(8, y) });
                          }}
                          className={`group absolute top-1 bottom-1 flex flex-col justify-center overflow-hidden rounded-md px-2 ${
                            ts.locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
                          } ${selected ? 'ring-2 ring-white z-10' : 'opacity-90 hover:opacity-100'}`}
                        >
                          {/* Waveform preview for audio clips (skipped when zoomed way out to keep DOM lean) */}
                          {clip.kind === 'audio' && clip.waveform && widthPx >= 48 && (
                            <div className="pointer-events-none absolute inset-0 flex items-center gap-[2px] px-1 opacity-40">
                              {clip.waveform.map((amp, idx) => (
                                <div
                                  key={idx}
                                  style={{ height: `${Math.round(amp * 80)}%` }}
                                  className="min-w-[2px] flex-1 rounded-full bg-white"
                                />
                              ))}
                            </div>
                          )}

                          {/* Vegas Fade In/Out Corner Curves */}
                          {clip.fadeIn > 0 && (
                            <svg
                              className="pointer-events-none absolute top-0 bottom-0 left-0 h-full opacity-40"
                              style={{ width: `${Math.min(widthPx * 0.45, clip.fadeIn * effectivePxPerSec)}px` }}
                              viewBox="0 0 100 100"
                              preserveAspectRatio="none"
                            >
                              <path d="M0,0 L100,0 Q30,25 0,100 Z" fill="#000" />
                            </svg>
                          )}
                          {clip.fadeOut > 0 && (
                            <svg
                              className="pointer-events-none absolute top-0 right-0 bottom-0 h-full opacity-40"
                              style={{ width: `${Math.min(widthPx * 0.45, clip.fadeOut * effectivePxPerSec)}px` }}
                              viewBox="0 0 100 100"
                              preserveAspectRatio="none"
                            >
                              <path d="M0,0 L100,0 L100,100 Q70,25 0,0 Z" fill="#000" />
                            </svg>
                          )}

                          {/* Opacity / Volume Envelope Line */}
                          <div
                            style={{
                              top: `${Math.round((1 - Math.min(1, clip.kind === 'audio' ? clip.volume : clip.opacity)) * 78 + 10)}%`,
                            }}
                            className="pointer-events-none absolute right-0 left-0 h-[1px] bg-white/45"
                          />

                          <div className="relative z-10 flex items-center justify-between gap-1">
                            <span className="truncate text-[10px] font-semibold text-white drop-shadow">
                              {clip.name}
                            </span>
                            <div className="flex shrink-0 items-center gap-0.5">
                              {clip.speed !== 1 && (
                                <span className="rounded bg-black/45 px-1 text-[8px] font-bold text-[#fbbf24]">
                                  {clip.speed.toFixed(1)}x
                                </span>
                              )}
                              {hasVegasFx && (
                                <span className="rounded bg-emerald-500/80 px-1 text-[8px] font-bold text-black">
                                  FX
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="relative z-10 text-[9px] tabular-nums text-white/80">
                            {clip.duration.toFixed(1)}s
                          </span>

                          {/* Keyframe Diamonds ◆ inside clip */}
                          {kfs.map((kf) => (
                            <span
                              key={kf.id}
                              style={{ left: `${(kf.time / Math.max(0.01, clip.duration)) * 100}%` }}
                              className="pointer-events-none absolute bottom-0.5 z-20 -translate-x-1/2 text-[#fbbf24]"
                            >
                              <Diamond className="h-2.5 w-2.5 fill-current" />
                            </span>
                          ))}

                          {/* Left & right trim handles */}
                          {!ts.locked && (
                            <>
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setSelectedClipId(clip.id);
                                  dragStateRef.current = {
                                    clipId: clip.id,
                                    mode: 'trimLeft',
                                    startX: e.clientX,
                                    origStart: clip.start,
                                    origDuration: clip.duration,
                                    origTrimStart: clip.trimStart,
                                    origTrack: clip.track,
                                    clipKind: clip.kind,
                                  };
                                }}
                                title="Aparar início"
                                className="absolute top-0 bottom-0 left-0 w-2 cursor-col-resize bg-white/0 transition-colors hover:bg-white/60"
                              />
                              <div
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setSelectedClipId(clip.id);
                                  dragStateRef.current = {
                                    clipId: clip.id,
                                    mode: 'trimRight',
                                    startX: e.clientX,
                                    origStart: clip.start,
                                    origDuration: clip.duration,
                                    origTrimStart: clip.trimStart,
                                    origTrack: clip.track,
                                    clipKind: clip.kind,
                                  };
                                }}
                                title="Aparar fim"
                                className="absolute top-0 right-0 bottom-0 w-2 cursor-col-resize bg-white/0 transition-colors hover:bg-white/60"
                              />
                            </>
                          )}
                        </div>
                      );
                    })}

                    {/* Sony Vegas Auto-Crossfade X Overlay on Overlapping Events */}
                    {overlaps.map((ov) => (
                      <svg
                        key={ov.id}
                        style={{
                          left: `${ov.start * effectivePxPerSec}px`,
                          width: `${ov.width * effectivePxPerSec}px`,
                        }}
                        className="pointer-events-none absolute top-1 bottom-1 z-20 h-[calc(100%-8px)] rounded border border-[#fbbf24]/70 bg-black/25"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                      >
                        <line x1="0" y1="0" x2="100" y2="100" stroke="#fbbf24" strokeWidth="3" />
                        <line x1="0" y1="100" x2="100" y2="0" stroke="#fbbf24" strokeWidth="3" />
                      </svg>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Playhead Indicator Line */}
            <div
              style={{ left: `${152 + playhead * effectivePxPerSec}px` }}
              className="pointer-events-none absolute top-0 bottom-0 z-30 w-[2px] bg-[#f8fafc]"
            >
              <div className="h-3 w-3 -translate-x-[5px] rounded-b bg-[#f8fafc]" />
            </div>
          </div>
        </div>
      </section>

      {/* Sony Vegas Pro "Renderizar como…" MP4 / WebM Modal */}
      {exportOpen && (
        <VegasRenderModal
          projectName={project.name}
          exportTitle={exportTitle}
          onChangeExportTitle={setExportTitle}
          aspectRatio={project.aspectRatio}
          totalDuration={totalDuration}
          hasLoopRegion={hasLoopRegion}
          loopStart={project.loopStart ?? null}
          loopEnd={project.loopEnd ?? null}
          exportFormat={exportFormat}
          setExportFormat={setExportFormat}
          exportRes={exportRes}
          setExportRes={setExportRes}
          exportFps={exportFps}
          setExportFps={setExportFps}
          exportBitrate={exportBitrate}
          setExportBitrate={setExportBitrate}
          exportLoopOnly={exportLoopOnly}
          setExportLoopOnly={setExportLoopOnly}
          exportIncludeAudio={exportIncludeAudio}
          setExportIncludeAudio={setExportIncludeAudio}
          exportStreamToDisk={exportStreamToDisk}
          setExportStreamToDisk={setExportStreamToDisk}
          exporting={exporting}
          progress={exportProgress}
          stageLabel={exportStage}
          exportError={exportError}
          result={exportResult}
          onStart={() => void runExport()}
          onCancel={() => {
            exportCancelRef.current = true;
          }}
          onClose={() => {
            if (exporting) exportCancelRef.current = true;
            setExportOpen(false);
          }}
          memoryProfile={memoryProfile}
          onResetResult={() => setExportResult(null)}
        />
      )}
      {/* Timeline Clip Context Menu */}
      {clipMenu && (() => {
        const mc = project.clips.find((c) => c.id === clipMenu.clipId);
        if (!mc) return null;
        return (
          <div
            style={{ left: `${clipMenu.x}px`, top: `${clipMenu.y}px` }}
            onPointerDown={(e) => e.stopPropagation()}
            className="fixed z-50 flex w-56 flex-col overflow-hidden rounded-lg border border-[#323544] bg-[#1b1c26] py-1 text-[11px] text-[#e6e8f0] shadow-2xl"
          >
            <div className="truncate border-b border-[#2a2c38] px-3 py-1.5 text-[10px] font-semibold text-[#c4b5fd]">
              {mc.name}
            </div>
            <button
              type="button"
              onClick={() => {
                handleSplitAtPlayhead(false);
                setClipMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 text-left hover:bg-[#2a2d3d]"
            >
              <span className="flex items-center gap-2"><Scissors className="h-3 w-3" />Dividir na agulha</span>
              <span className="font-mono text-[9px] text-[#8e92a6]">S</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleCopyClip(mc.id);
                setClipMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 text-left hover:bg-[#2a2d3d]"
            >
              <span className="flex items-center gap-2"><Copy className="h-3 w-3" />Copiar clipe</span>
              <span className="font-mono text-[9px] text-[#8e92a6]">Ctrl+C</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleCutClip(mc.id);
                setClipMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 text-left hover:bg-[#2a2d3d]"
            >
              <span className="flex items-center gap-2"><Scissors className="h-3 w-3 text-[#f59e0b]" />Recortar clipe</span>
              <span className="font-mono text-[9px] text-[#8e92a6]">Ctrl+X</span>
            </button>
            <button
              type="button"
              disabled={!hasClipClipboard}
              onClick={() => {
                handlePasteClipAtPlayhead();
                setClipMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 text-left hover:bg-[#2a2d3d] disabled:opacity-35"
            >
              <span className="flex items-center gap-2"><ClipboardPaste className="h-3 w-3" />Colar na agulha</span>
              <span className="font-mono text-[9px] text-[#8e92a6]">Ctrl+V</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleDuplicateSelected();
                setClipMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 text-left hover:bg-[#2a2d3d]"
            >
              <span className="flex items-center gap-2"><Copy className="h-3 w-3 text-[#a78bfa]" />Duplicar</span>
              <span className="font-mono text-[9px] text-[#8e92a6]">Ctrl+D</span>
            </button>
            <div className="my-1 border-t border-[#2a2c38]" />
            <button
              type="button"
              onClick={() => {
                handleCopyAttributes(mc.id);
                setClipMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 text-left hover:bg-[#2a2d3d]"
            >
              <span className="flex items-center gap-2"><Sparkles className="h-3 w-3 text-[#38bdf8]" />Copiar atributos</span>
            </button>
            <button
              type="button"
              disabled={!hasStyleClipboard}
              onClick={() => {
                handlePasteAttributes(mc.id);
                setClipMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 text-left hover:bg-[#2a2d3d] disabled:opacity-35"
            >
              <span className="flex items-center gap-2"><ClipboardPaste className="h-3 w-3 text-[#38bdf8]" />Colar atributos</span>
              <span className="font-mono text-[9px] text-[#8e92a6]">⌃⇧V</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleFreezeFrame(3);
                setClipMenu(null);
              }}
              className="flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#2a2d3d]"
            >
              <Snowflake className="h-3 w-3 text-[#22d3ee]" />
              <span>Congelar quadro (3s)</span>
            </button>
            {mc.kind !== 'audio' && (
              <button
                type="button"
                onClick={() => {
                  handleSquashToUpperLayers(mc.id);
                  setClipMenu(null);
                }}
                className="flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#2a2d3d]"
              >
                <Minimize2 className="h-3 w-3 text-[#a78bfa]" />
                <span>Amassar às camadas acima</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                handleSetLoopToClip(mc.id);
                setClipMenu(null);
              }}
              className="flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#2a2d3d]"
            >
              <Repeat className="h-3 w-3 text-[#fbbf24]" />
              <span>Definir loop neste clipe</span>
            </button>
            <div className="flex flex-wrap items-center gap-1 px-3 py-1.5 text-[10px] text-[#9ea3b5]">
              <span>Mover:</span>
              {allTracks
                .filter((tr) => (mc.kind === 'audio' ? tr.kind === 'audio' : tr.kind !== 'audio'))
                .map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    disabled={mc.track === tr.id}
                    onClick={() => {
                      handleMoveClipToTrack(mc.id, tr.id);
                      setClipMenu(null);
                    }}
                    className="rounded border border-[#323544] bg-[#242632] px-1.5 py-0.5 text-[9px] text-[#e6e8f0] hover:border-[#7c5cff] disabled:opacity-35"
                  >
                    {tr.isCustom ? tr.label : TRACK_KIND_META[tr.kind].shortLabel}
                  </button>
                ))}
            </div>
            <div className="my-1 border-t border-[#2a2c38]" />
            <button
              type="button"
              onClick={() => {
                updateClipLive(mc.id, { muted: !mc.muted });
                setClipMenu(null);
              }}
              className="flex items-center gap-2 px-3 py-1.5 text-left hover:bg-[#2a2d3d]"
            >
              {mc.muted ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
              <span>{mc.muted ? 'Ativar áudio do clipe' : 'Silenciar clipe'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleDeleteSelected();
                setClipMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 text-left text-[#fca5a5] hover:bg-[#3b1d22]"
            >
              <span className="flex items-center gap-2"><Trash2 className="h-3 w-3" />Excluir clipe</span>
              <span className="font-mono text-[9px]">Del</span>
            </button>
          </div>
        );
      })()}

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && <VegasShortcutsModal onClose={() => setShortcutsOpen(false)} />}

      {/* Project Diagnostics & YouTube Chapters Modal (V1.007474) */}
      {diagnosticsOpen && (
        <AlphaProjectDiagnosticsModal
          projectName={project.name}
          aspectRatio={project.aspectRatio}
          fps={project.fps}
          totalDuration={totalDuration}
          clips={project.clips}
          extraTracks={project.extraTracks ?? []}
          markers={markers}
          estimatedBytes={estimateExportBytes(totalDuration + 3, exportBitrate, exportIncludeAudio)}
          onNotify={notifyStatus}
          onClose={() => setDiagnosticsOpen(false)}
        />
      )}

      {/* Multi-Project Library Modal */}
      {projectsOpen && (
        <VegasProjectsModal
          activeId={project.id}
          items={savedProjects.map(summarizeProject)}
          onSaveCurrent={() => {
            handleSave();
          }}
          onCreateNew={() => {
            handleNewProject();
            setProjectsOpen(false);
          }}
          onOpen={handleOpenLibraryProject}
          onDuplicate={handleDuplicateLibraryProject}
          onDelete={handleDeleteLibraryProject}
          onClose={() => setProjectsOpen(false)}
        />
      )}

      {/* Clear All Editor Confirmation Modal */}
      {clearConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setClearConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#323544] bg-[#1a1c26] p-5 text-[#f1f2f6] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#3b1d22] text-[#fca5a5]">
                <Eraser className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-white">Limpar todo o editor?</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#a3a7b8]">
                  Todos os clipes ({project.clips.length}), camadas extras (
                  {(project.extraTracks ?? []).length}), marcadores ({markers.length}), loop e
                  histórico de desfazer serão removidos deste projeto.
                </p>
              </div>
            </div>

            <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-lg border border-[#2a2c38] bg-[#14151c] px-3 py-2 text-xs text-[#cfd2df] hover:border-[#3d4054]">
              <input
                type="checkbox"
                checked={clearAlsoMedia}
                onChange={(e) => setClearAlsoMedia(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#dc2626]"
              />
              <span>Também remover mídias importadas do painel Mídia</span>
            </label>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                className="rounded-md border border-[#323544] bg-[#232530] px-3 py-1.5 text-xs font-medium text-[#d5d7e0] transition-colors hover:bg-[#2d3040]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleClearEditor(clearAlsoMedia)}
                className="flex items-center gap-1.5 rounded-md bg-[#dc2626] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#b91c1c]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Limpar tudo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fixed Popover: Add New Layer */}
      {addLayerMenu && (
        <div
          className="fixed inset-0 z-50"
          onPointerDown={() => setAddLayerMenu(null)}
        >
          <div
            style={{ left: `${addLayerMenu.x}px`, top: `${addLayerMenu.y}px` }}
            className="fixed flex w-44 flex-col rounded-lg border border-[#323544] bg-[#1e202b] py-1.5 text-xs text-[#e6e8f0] shadow-2xl"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-1 text-[9px] font-semibold uppercase tracking-wider text-[#8e92a6]">
              Inserir nova camada
            </div>
            {(['text', 'overlay', 'video', 'audio'] as BaseTrackId[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => handleAddTrack(k)}
                className="flex items-center gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[#2a2d3d]"
              >
                {getTrackIcon(k)}
                <span>{TRACK_KIND_META[k].label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
