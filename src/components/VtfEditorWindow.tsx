import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Eye,
  FileCode2,
  FlipHorizontal,
  FlipVertical,
  FolderOpen,
  Grid3x3,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pause,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Save,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Wand2,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  analyzeRgbaAlpha,
  buildDiffHeatmapRgba,
  computeAverageReflectivity,
  computeImageQualityMetrics,
  computeMipmapCount,
  computeMipmapSize,
  createZipArchive,
  decodeVtf,
  encodeVtf,
  estimateVtfFileSize,
  formatVtfBytes,
  generateMipmapChain,
  generateVmtContent,
  getVtfFormatLabel,
  type MipmapFilterMode,
  normalizeVmtTexturePath,
  runVtfDiagnostics,
  verifyVtfBinary,
  type VmtShaderKind,
  type VtfDiagnosticIssue,
  type VtfQualityRating,
  VTF_DEFAULT_SPRAY_FLAGS,
  VTF_FLAG_LIST,
  VTF_FLAGS,
  VTF_FORMAT_LIST,
  VTF_FORMAT_MAP,
  VTF_POW2_SIZES,
  VtfImageFormat,
  type VtfResourceEntry,
  type VtfVersionString,
} from '../lib/vtf/vtfCodec';
import {
  generateGmodAddonJson,
  generateL4d2AddonInfoTxt,
  getSourceGameProfile,
  hexToSourceColor2,
  SOURCE_GAME_PROFILES,
  SOURCE_SURFACE_PROPS,
  type SourceGameId,
} from '../lib/vtf/sourceGames';
import {
  applyImageAdjustments,
  createProceduralVtfTemplate,
  DEFAULT_VTF_ADJUSTMENTS,
  extractAnimatedGifFrames,
  extractVideoFrames,
  generateNormalMapFromRgba,
  loadImageBlobToRgba,
  resizeRgbaViaCanvas,
  rgbaToCanvas,
  rgbaToDataUrl,
  triggerBlobDownload,
  type VtfFitMode,
  type VtfImageAdjustments,
  type VtfTemplateId,
} from '../lib/vtf/canvasHelpers';

interface VtfEditorWindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

interface VtfFrameItem {
  id: string;
  label: string;
  rgba: Uint8ClampedArray;
  mipOverrides: Record<number, Uint8ClampedArray>;
}

type InspectorTab = 'format' | 'mipmaps' | 'flags' | 'adjust' | 'diagnose';
type PreviewBgMode = 'checker' | 'dark' | 'light' | 'concrete';
type ChannelViewMode = 'rgba' | 'r' | 'g' | 'b' | 'a';
type ComparePreviewMode = 'single' | 'split' | 'diff';

const QUALITY_RATING_META: Record<VtfQualityRating, { label: string; cls: string }> = {
  excellent: { label: 'Excelente', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-600/50' },
  good: { label: 'Boa', cls: 'bg-sky-500/20 text-sky-300 border-sky-600/50' },
  fair: { label: 'Atenção', cls: 'bg-amber-500/20 text-amber-300 border-amber-600/50' },
  poor: { label: 'Perda alta', cls: 'bg-red-500/20 text-red-300 border-red-600/50' },
};

const TF2_SPRAY_LIMIT_BYTES = 512 * 1024;
const MAX_HISTORY = 16;

let frameIdSeq = 1;
function nextFrameId(): string {
  frameIdSeq += 1;
  return `vtf-frame-${Date.now()}-${frameIdSeq}`;
}

function makeInitialFrame(width = 512, height = 512): VtfFrameItem {
  return {
    id: nextFrameId(),
    label: 'Quadro 1',
    rgba: createProceduralVtfTemplate('spray-logo', width, height),
    mipOverrides: {},
  };
}

function cloneFrames(list: VtfFrameItem[]): VtfFrameItem[] {
  return list.map((f) => ({
    ...f,
    rgba: new Uint8ClampedArray(f.rgba),
    mipOverrides: Object.fromEntries(
      Object.entries(f.mipOverrides).map(([k, v]) => [Number(k), new Uint8ClampedArray(v)])
    ),
  }));
}

interface StatusBanner {
  tone: 'info' | 'ok' | 'warn' | 'error';
  text: string;
}

interface VtfPreset {
  id: string;
  label: string;
  subtitle: string;
  width: number;
  height: number;
  format: VtfImageFormat;
  flags: number;
  generateMipmaps: boolean;
  version: VtfVersionString;
}

const VTF_PRESETS: VtfPreset[] = [
  {
    id: 'hammer-tf2',
    label: 'Textura Hammer (TF2)',
    subtitle: '512×512 · DXT1 · v7.2',
    width: 512,
    height: 512,
    format: VtfImageFormat.DXT1,
    flags: VTF_FLAGS.TRILINEAR | VTF_FLAGS.SRGB,
    generateMipmaps: true,
    version: '7.2',
  },
  {
    id: 'tf2-spray',
    label: 'Spray TF2 / Source',
    subtitle: '512×512 · DXT5 · 8-bit α',
    width: 512,
    height: 512,
    format: VtfImageFormat.DXT5,
    flags: VTF_DEFAULT_SPRAY_FLAGS,
    generateMipmaps: true,
    version: '7.2',
  },
  {
    id: 'tf2-spray-hd',
    label: 'Spray HD (Retangular)',
    subtitle: '1024×512 · DXT5',
    width: 1024,
    height: 512,
    format: VtfImageFormat.DXT5,
    flags: VTF_DEFAULT_SPRAY_FLAGS,
    generateMipmaps: true,
    version: '7.2',
  },
  {
    id: 'classic-spray',
    label: 'Spray Clássico',
    subtitle: '256×256 · DXT5 · leve',
    width: 256,
    height: 256,
    format: VtfImageFormat.DXT5,
    flags: VTF_DEFAULT_SPRAY_FLAGS,
    generateMipmaps: true,
    version: '7.2',
  },
  {
    id: 'world-texture',
    label: 'Textura de Mapa',
    subtitle: '512×512 · DXT1 · sRGB',
    width: 512,
    height: 512,
    format: VtfImageFormat.DXT1,
    flags: VTF_FLAGS.TRILINEAR | VTF_FLAGS.SRGB,
    generateMipmaps: true,
    version: '7.2',
  },
  {
    id: 'normal-map',
    label: 'Normal Map',
    subtitle: '512×512 · BGR888 · Normal',
    width: 512,
    height: 512,
    format: VtfImageFormat.BGR888,
    flags: VTF_FLAGS.NORMAL | VTF_FLAGS.TRILINEAR,
    generateMipmaps: true,
    version: '7.4',
  },
  {
    id: 'lossless',
    label: 'Sem Perda (HQ)',
    subtitle: '512×512 · RGBA8888',
    width: 512,
    height: 512,
    format: VtfImageFormat.RGBA8888,
    flags: VTF_FLAGS.CLAMPS | VTF_FLAGS.CLAMPT | VTF_FLAGS.EIGHTBITALPHA | VTF_FLAGS.NOLOD,
    generateMipmaps: true,
    version: '7.4',
  },
];

const PREVIEW_BG_STYLE: Record<PreviewBgMode, React.CSSProperties> = {
  checker: {
    backgroundImage:
      'linear-gradient(45deg, #334155 25%, transparent 25%), linear-gradient(-45deg, #334155 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #334155 75%), linear-gradient(-45deg, transparent 75%, #334155 75%)',
    backgroundSize: '20px 20px',
    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
    backgroundColor: '#1e293b',
  },
  dark: { backgroundColor: '#090d16' },
  light: { backgroundColor: '#e2e8f0' },
  concrete: {
    backgroundImage:
      'radial-gradient(circle at 20% 25%, rgba(255,255,255,0.06), transparent 45%), radial-gradient(circle at 80% 75%, rgba(0,0,0,0.28), transparent 55%), repeating-linear-gradient(0deg, rgba(255,255,255,0.02) 0px, rgba(255,255,255,0.02) 2px, transparent 2px, transparent 6px)',
    backgroundColor: '#52525b',
  },
};

export function VtfEditorWindow({ onDirtyChange }: VtfEditorWindowProps) {
  const [fileName, setFileName] = useState('meu_spray');
  const [version, setVersion] = useState<VtfVersionString>('7.2');
  const [width, setWidth] = useState(512);
  const [height, setHeight] = useState(512);
  const [format, setFormat] = useState<VtfImageFormat>(VtfImageFormat.DXT5);
  const [flags, setFlags] = useState<number>(VTF_DEFAULT_SPRAY_FLAGS);
  const [fitMode, setFitMode] = useState<VtfFitMode>('contain');
  const [bgFill, setBgFill] = useState<string>('transparent');
  const [generateMipmaps, setGenerateMipmaps] = useState(true);
  const [mipmapFilter, setMipmapFilter] = useState<MipmapFilterMode>('box');
  const [includeLowRes, setIncludeLowRes] = useState(true);
  const [firstFrame, setFirstFrame] = useState(0);
  const [bumpmapScale, setBumpmapScale] = useState(1.0);
  const [reflectivity, setReflectivity] = useState<[number, number, number]>([0.55, 0.34, 0.16]);
  const [loadedResources, setLoadedResources] = useState<VtfResourceEntry[]>([]);

  const [frames, setFrames] = useState<VtfFrameItem[]>(() => [makeInitialFrame(512, 512)]);
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [activeMipLevel, setActiveMipLevel] = useState(0);
  const [frameDurationMs, setFrameDurationMs] = useState(200);
  const [isPlaying, setIsPlaying] = useState(false);

  const [undoStack, setUndoStack] = useState<VtfFrameItem[][]>([]);
  const [redoStack, setRedoStack] = useState<VtfFrameItem[][]>([]);
  const [dirty, setDirty] = useState(false);

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('format');
  const [previewBg, setPreviewBg] = useState<PreviewBgMode>('checker');
  const [channelView, setChannelView] = useState<ChannelViewMode>('rgba');
  const [verifyPreview, setVerifyPreview] = useState(false);
  const [compareMode, setCompareMode] = useState<ComparePreviewMode>('single');
  const [splitPercent, setSplitPercent] = useState(50);
  const [bleedAlpha, setBleedAlpha] = useState(true);
  const [normalizeNormalMips, setNormalizeNormalMips] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusBanner | null>({
    tone: 'info',
    text: 'Baseado no VTF-Editor (Mishcatt): arraste imagens, GIFs, vídeos ou um .vtf. Use a aba TF2/Check para validar antes de abrir no Hammer.',
  });

  // Adjustments state
  const [adjustments, setAdjustments] = useState<VtfImageAdjustments>({ ...DEFAULT_VTF_ADJUSTMENTS });
  const [normalStrength, setNormalStrength] = useState(2.5);

  // Source Game target profile
  const [targetGameId, setTargetGameId] = useState<SourceGameId>('universal');
  const targetGame = useMemo(() => getSourceGameProfile(targetGameId), [targetGameId]);

  // VMT Generator state
  const [vmtShader, setVmtShader] = useState<VmtShaderKind>('UnlitGeneric');
  const [vmtFolder, setVmtFolder] = useState('custom');
  const [vmtPath, setVmtPath] = useState('custom/meu_spray');
  const [vmtTranslucent, setVmtTranslucent] = useState(true);
  const [vmtAlphaTest, setVmtAlphaTest] = useState(false);
  const [vmtAlphaTestRef, setVmtAlphaTestRef] = useState(0.5);
  const [vmtNoCull, setVmtNoCull] = useState(true);
  const [vmtNoDecal, setVmtNoDecal] = useState(false);
  const [vmtDecal, setVmtDecal] = useState(false);
  const [vmtModel, setVmtModel] = useState(false);
  const [vmtIgnoreZ, setVmtIgnoreZ] = useState(false);
  const [vmtAdditive, setVmtAdditive] = useState(false);
  const [vmtSelfIllum, setVmtSelfIllum] = useState(false);
  const [vmtEnvMap, setVmtEnvMap] = useState(false);
  const [vmtNoPortal, setVmtNoPortal] = useState(false);
  const [vmtPhong, setVmtPhong] = useState(false);
  const [vmtPhongExp, setVmtPhongExp] = useState(20);
  const [vmtPhongBoost, setVmtPhongBoost] = useState(1.0);
  const [vmtUseTint, setVmtUseTint] = useState(false);
  const [vmtTintHex, setVmtTintHex] = useState('#ffffff');
  const [vmtKeywords, setVmtKeywords] = useState('');
  const [vmtAnimatedProxy, setVmtAnimatedProxy] = useState(true);
  const [vmtScrollRate, setVmtScrollRate] = useState(0);
  const [vmtScrollAngle, setVmtScrollAngle] = useState(0);
  const [vmtSurfaceProp, setVmtSurfaceProp] = useState('');
  const [includePairedNormal, setIncludePairedNormal] = useState(false);
  const [vmtCopied, setVmtCopied] = useState(false);

  const openVtfInputRef = useRef<HTMLInputElement | null>(null);
  const addImagesInputRef = useRef<HTMLInputElement | null>(null);
  const mipOverrideInputRef = useRef<HTMLInputElement | null>(null);
  const pendingMipLevelRef = useRef<number>(0);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const safeFrameIdx = Math.min(activeFrameIdx, Math.max(0, frames.length - 1));
  const activeFrame = frames[safeFrameIdx] ?? frames[0];

  const maxMipCount = useMemo(
    () => (generateMipmaps && (flags & VTF_FLAGS.NOMIP) === 0 ? computeMipmapCount(width, height) : 1),
    [generateMipmaps, flags, width, height]
  );

  const safeMipLevel = Math.min(activeMipLevel, Math.max(0, maxMipCount - 1));

  // Push history before mutating frames
  const pushUndo = useCallback((snapshot: VtfFrameItem[]) => {
    setUndoStack((prev) => [...prev.slice(-(MAX_HISTORY - 1)), cloneFrames(snapshot)]);
    setRedoStack([]);
    setDirty(true);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), cloneFrames(frames)]);
      setFrames(last);
      setActiveFrameIdx((idx) => Math.min(idx, Math.max(0, last.length - 1)));
      setStatus({ tone: 'info', text: 'Ação desfeita.' });
      return prev.slice(0, -1);
    });
  }, [frames]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), cloneFrames(frames)]);
      setFrames(next);
      setActiveFrameIdx((idx) => Math.min(idx, Math.max(0, next.length - 1)));
      setStatus({ tone: 'info', text: 'Ação refeita.' });
      return prev.slice(0, -1);
    });
  }, [frames]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      } else if (e.key === ' ' && frames.length > 1) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, frames.length]);

  // Animation playback timer
  useEffect(() => {
    if (!isPlaying || frames.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveFrameIdx((idx) => (idx + 1) % frames.length);
    }, Math.max(40, Math.min(2000, frameDurationMs)));
    return () => window.clearInterval(timer);
  }, [isPlaying, frames.length, frameDurationMs]);

  // Compute mip chain for active frame
  const activeMipChain = useMemo(() => {
    if (!activeFrame) return [];
    const normMips = normalizeNormalMips && (flags & VTF_FLAGS.NORMAL) !== 0;
    return generateMipmapChain(
      activeFrame.rgba,
      width,
      height,
      maxMipCount,
      mipmapFilter,
      activeFrame.mipOverrides,
      normMips
    );
  }, [activeFrame, width, height, maxMipCount, mipmapFilter, normalizeNormalMips, flags]);

  // Live alpha stats of the active frame
  const activeAlphaStats = useMemo(
    () => analyzeRgbaAlpha(activeFrame?.rgba ?? new Uint8ClampedArray(0)),
    [activeFrame]
  );

  // Real-time binary round-trip verification when "Prévia VTF Real", compare mode, or Diagnose tab is active
  const verifiedRoundTrip = useMemo(() => {
    const needsRoundTrip = verifyPreview || compareMode !== 'single' || inspectorTab === 'diagnose';
    if (!needsRoundTrip || !activeFrame) return null;
    try {
      const bytes = encodeVtf({
        version,
        width,
        height,
        format,
        flags,
        frames: [{ rgba: activeFrame.rgba, mipOverrides: activeFrame.mipOverrides }],
        firstFrame: 0,
        reflectivity,
        bumpmapScale,
        generateMipmaps,
        mipmapFilter,
        includeLowRes,
        maxMipmapCount: maxMipCount,
        bleedAlpha,
        normalizeNormalMips,
      });
      const verification = verifyVtfBinary(bytes, { width, height, frames: 1, version });
      const decoded = verification.decoded;
      if (!decoded) {
        return {
          ok: false as const,
          bytes,
          decoded: null,
          verification,
          metrics: null,
          headerHex: '',
          error: verification.errors[0] ?? 'Falha na verificação binária.',
        };
      }
      const refMip = activeMipChain[safeMipLevel] ?? activeFrame.rgba;
      const decMip = decoded.mips[safeMipLevel]?.frames[0] ?? decoded.mips[0]?.frames[0] ?? refMip;
      const metrics = computeImageQualityMetrics(refMip, decMip);
      const headerHex = Array.from(bytes.slice(0, Math.min(80, decoded.header.headerSize)))
        .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
        .join(' ');
      return {
        ok: verification.ok,
        bytes,
        decoded,
        verification,
        metrics,
        headerHex,
        error: verification.errors[0] ?? null,
      };
    } catch (err) {
      return {
        ok: false as const,
        bytes: null,
        decoded: null,
        verification: null,
        metrics: null,
        headerHex: '',
        error: err instanceof Error ? err.message : 'Falha na verificação binária.',
      };
    }
  }, [
    verifyPreview,
    compareMode,
    inspectorTab,
    activeFrame,
    activeMipChain,
    safeMipLevel,
    version,
    width,
    height,
    format,
    flags,
    reflectivity,
    bumpmapScale,
    generateMipmaps,
    mipmapFilter,
    includeLowRes,
    maxMipCount,
    bleedAlpha,
    normalizeNormalMips,
  ]);

  // Draw active mip level (original, decoded VTF, split compare, or diff heatmap) + channel filter
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || activeMipChain.length === 0) return;
    const mipDim = computeMipmapSize(width, height, safeMipLevel);
    const originalData = activeMipChain[safeMipLevel] ?? activeMipChain[0];
    const decodedMip = verifiedRoundTrip?.decoded?.mips[safeMipLevel]?.frames[0] ?? null;

    const applyChannel = (src: Uint8ClampedArray): Uint8ClampedArray => {
      if (channelView === 'rgba') return src;
      const filtered = new Uint8ClampedArray(src.length);
      for (let i = 0; i < src.length; i += 4) {
        if (channelView === 'r') {
          filtered[i] = src[i];
          filtered[i + 1] = 0;
          filtered[i + 2] = 0;
          filtered[i + 3] = 255;
        } else if (channelView === 'g') {
          filtered[i] = 0;
          filtered[i + 1] = src[i + 1];
          filtered[i + 2] = 0;
          filtered[i + 3] = 255;
        } else if (channelView === 'b') {
          filtered[i] = 0;
          filtered[i + 1] = 0;
          filtered[i + 2] = src[i + 2];
          filtered[i + 3] = 255;
        } else {
          const a = src[i + 3];
          filtered[i] = a;
          filtered[i + 1] = a;
          filtered[i + 2] = a;
          filtered[i + 3] = 255;
        }
      }
      return filtered;
    };

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    const isPoint = (flags & VTF_FLAGS.POINTSAMPLE) !== 0 || mipmapFilter === 'nearest';
    ctx.imageSmoothingEnabled = !isPoint;

    if (compareMode === 'diff' && decodedMip) {
      const heatmap = buildDiffHeatmapRgba(originalData, decodedMip, 5);
      ctx.drawImage(rgbaToCanvas(heatmap, mipDim.width, mipDim.height), 0, 0, width, height);
      return;
    }

    if (compareMode === 'split' && decodedMip) {
      const splitX = Math.round((Math.max(5, Math.min(95, splitPercent)) / 100) * width);
      const origCanvas = rgbaToCanvas(applyChannel(originalData), mipDim.width, mipDim.height);
      const decCanvas = rgbaToCanvas(applyChannel(decodedMip), mipDim.width, mipDim.height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, height);
      ctx.clip();
      ctx.drawImage(origCanvas, 0, 0, width, height);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, 0, width - splitX, height);
      ctx.clip();
      ctx.drawImage(decCanvas, 0, 0, width, height);
      ctx.restore();
      return;
    }

    const baseData = verifyPreview && decodedMip ? decodedMip : originalData;
    ctx.drawImage(rgbaToCanvas(applyChannel(baseData), mipDim.width, mipDim.height), 0, 0, width, height);
  }, [
    activeMipChain,
    width,
    height,
    safeMipLevel,
    flags,
    mipmapFilter,
    channelView,
    verifyPreview,
    compareMode,
    splitPercent,
    verifiedRoundTrip,
  ]);

  // Thumbnails for frame strip
  const frameThumbUrls = useMemo(() => {
    return frames.map((f) => {
      const thumbW = 64;
      const thumbH = Math.max(16, Math.round((height / Math.max(1, width)) * 64));
      const resized = resizeRgbaViaCanvas(f.rgba, width, height, thumbW, thumbH, 'contain');
      return rgbaToDataUrl(resized, thumbW, thumbH);
    });
  }, [frames, width, height]);

  // Thumbnails for mipmaps inspector
  const mipThumbUrls = useMemo(() => {
    if (inspectorTab !== 'mipmaps') return [];
    return activeMipChain.map((data, lvl) => {
      const dim = computeMipmapSize(width, height, lvl);
      const previewDim = Math.min(48, Math.max(16, dim.width));
      const previewH = Math.min(48, Math.max(16, dim.height));
      const scaled = resizeRgbaViaCanvas(data, dim.width, dim.height, previewDim, previewH, 'stretch');
      return rgbaToDataUrl(scaled, previewDim, previewH);
    });
  }, [inspectorTab, activeMipChain, width, height]);

  // Estimated final VTF file size
  const estimatedBytes = useMemo(
    () =>
      estimateVtfFileSize({
        width,
        height,
        format,
        frames: frames.length,
        mipmapCount: maxMipCount,
        version,
        includeLowRes,
      }),
    [width, height, format, frames.length, maxMipCount, version, includeLowRes]
  );

  const animatedFps = useMemo(
    () => Math.max(1, Math.min(60, Math.round(1000 / Math.max(40, frameDurationMs)))),
    [frameDurationMs]
  );

  const pairedBumpPath = useMemo(() => {
    if (!includePairedNormal) return '';
    const base = normalizeVmtTexturePath(vmtPath, 'custom/textura');
    return `${base}_normal`;
  }, [includePairedNormal, vmtPath]);

  const vmtColor2 = useMemo(
    () => (vmtUseTint ? hexToSourceColor2(vmtTintHex) ?? undefined : undefined),
    [vmtUseTint, vmtTintHex]
  );

  const vmtPreview = useMemo(
    () =>
      generateVmtContent({
        shader: vmtShader,
        texturePath: vmtPath,
        bumpMapPath: pairedBumpPath || undefined,
        translucent: vmtTranslucent,
        alphaTest: vmtAlphaTest,
        alphaTestReference: vmtAlphaTestRef,
        noCull: vmtNoCull,
        noDecal: vmtNoDecal,
        decal: vmtDecal,
        model: vmtModel,
        ignoreZ: vmtIgnoreZ,
        additive: vmtAdditive,
        selfIllum: vmtSelfIllum,
        envMap: vmtEnvMap,
        noPortal: vmtNoPortal,
        phong: vmtPhong,
        phongExponent: vmtPhongExp,
        phongBoost: vmtPhongBoost,
        color2: vmtColor2,
        surfaceProp: vmtSurfaceProp,
        keywords: vmtKeywords,
        animatedFrameCount: vmtAnimatedProxy ? frames.length : undefined,
        animatedFps,
        scrollRate: vmtScrollRate > 0 ? vmtScrollRate : undefined,
        scrollAngle: vmtScrollAngle,
      }),
    [
      vmtShader,
      vmtPath,
      pairedBumpPath,
      vmtTranslucent,
      vmtAlphaTest,
      vmtAlphaTestRef,
      vmtNoCull,
      vmtNoDecal,
      vmtDecal,
      vmtModel,
      vmtIgnoreZ,
      vmtAdditive,
      vmtSelfIllum,
      vmtEnvMap,
      vmtNoPortal,
      vmtPhong,
      vmtPhongExp,
      vmtPhongBoost,
      vmtColor2,
      vmtSurfaceProp,
      vmtKeywords,
      vmtAnimatedProxy,
      frames.length,
      animatedFps,
      vmtScrollRate,
      vmtScrollAngle,
    ]
  );

  const diagnostics: VtfDiagnosticIssue[] = useMemo(
    () =>
      runVtfDiagnostics({
        fileName,
        width,
        height,
        format,
        version,
        flags,
        frameCount: frames.length,
        generateMipmaps,
        estimatedBytes,
        vmtShader,
        vmtPath,
        vmtTranslucent,
        vmtAlphaTest,
        vmtPhong,
        vmtModel,
        vmtNoPortal,
        includeAnimatedProxy: vmtAnimatedProxy,
        alphaStats: activeAlphaStats,
        gameName: targetGame.name,
        recommendedVersion: targetGame.recommendedVersion,
        supportedVersions: targetGame.supportedVersions,
        maxRecommendedDim: targetGame.maxRecommendedDim,
        sprayLimitBytes: targetGame.sprayLimitBytes,
        supportsNoPortal: targetGame.supportsNoPortal ?? false,
      }),
    [
      fileName,
      width,
      height,
      format,
      version,
      flags,
      frames.length,
      generateMipmaps,
      estimatedBytes,
      vmtShader,
      vmtPath,
      vmtTranslucent,
      vmtAlphaTest,
      vmtPhong,
      vmtModel,
      vmtNoPortal,
      vmtAnimatedProxy,
      activeAlphaStats,
      targetGame,
    ]
  );

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = diagnostics.filter((d) => d.severity === 'warn').length;

  // Resize all existing frames & mip overrides when dimensions change
  const applyDimensions = useCallback(
    (newW: number, newH: number) => {
      if (newW === width && newH === height) return;
      pushUndo(frames);
      setFrames((prev) =>
        prev.map((f) => {
          const newRgba = resizeRgbaViaCanvas(f.rgba, width, height, newW, newH, fitMode, bgFill);
          return { ...f, rgba: newRgba, mipOverrides: {} };
        })
      );
      setWidth(newW);
      setHeight(newH);
      setActiveMipLevel(0);
      setStatus({
        tone: 'info',
        text: `Dimensão ajustada para ${newW}×${newH} px (overrides de mipmap reiniciados).`,
      });
    },
    [width, height, frames, fitMode, bgFill, pushUndo]
  );

  const applyPreset = (preset: VtfPreset) => {
    setVersion(preset.version);
    setFormat(preset.format);
    setFlags(preset.flags);
    setGenerateMipmaps(preset.generateMipmaps);
    if (preset.width !== width || preset.height !== height) {
      applyDimensions(preset.width, preset.height);
    }
    const cleanBase = fileName.trim().replace(/\.vtf$/i, '') || 'textura';
    if (preset.id === 'normal-map' || preset.id === 'world-texture' || preset.id === 'hammer-tf2') {
      setVmtShader('LightmappedGeneric');
      setVmtTranslucent(false);
      setVmtAlphaTest(false);
      setVmtNoCull(false);
      const nextFolder = vmtFolder === 'vgui/logos' ? 'custom' : vmtFolder || 'custom';
      setVmtFolder(nextFolder);
      setVmtPath(normalizeVmtTexturePath(`${nextFolder}/${cleanBase}`));
    } else {
      setVmtShader('UnlitGeneric');
      setVmtTranslucent(activeAlphaStats.mode === 'smooth');
      setVmtAlphaTest(activeAlphaStats.mode === 'binary');
      setVmtNoCull(true);
      setVmtFolder('vgui/logos');
      setVmtPath(normalizeVmtTexturePath(`vgui/logos/${cleanBase}`));
    }
    setStatus({ tone: 'ok', text: `Preset aplicado: ${preset.label} (v${preset.version}).` });
  };

  const handleLoadTemplate = (template: VtfTemplateId) => {
    pushUndo(frames);
    const rgba = createProceduralVtfTemplate(template, width, height);
    const labels: Record<VtfTemplateId, string> = {
      'spray-logo': 'Spray VTF',
      'uv-grid': 'Grade UV',
      'alpha-checker': 'Xadrez Alfa',
      'flat-normal': 'Normal Plano',
    };
    const next: VtfFrameItem = {
      id: nextFrameId(),
      label: labels[template],
      rgba,
      mipOverrides: {},
    };
    setFrames([next]);
    setActiveFrameIdx(0);
    setActiveMipLevel(0);
    setLoadedResources([]);
    setReflectivity(computeAverageReflectivity(rgba));
    setStatus({ tone: 'ok', text: `Modelo "${labels[template]}" gerado em ${width}×${height} px.` });
  };

  const handleOpenVtfFile = useCallback(
    async (file: File) => {
      setBusyMessage(`Decodificando ${file.name}…`);
      try {
        const buf = await file.arrayBuffer();
        const decoded = decodeVtf(new Uint8Array(buf));
        const h = decoded.header;

        const baseName = file.name.replace(/\.vtf$/i, '') || 'textura';
        const decodedFrames: VtfFrameItem[] = [];
        for (let f = 0; f < h.frames; f++) {
          const baseRgba = decoded.mips[0]?.frames[f] ?? new Uint8ClampedArray(h.width * h.height * 4);
          decodedFrames.push({
            id: nextFrameId(),
            label: `Quadro ${f + 1}`,
            rgba: new Uint8ClampedArray(baseRgba),
            mipOverrides: {},
          });
        }

        // Preserve loaded mip levels >= 1 as overrides if they exist (e.g. fading sprays!)
        for (let lvl = 1; lvl < decoded.mips.length; lvl++) {
          const mip = decoded.mips[lvl];
          if (!mip) continue;
          for (let f = 0; f < decodedFrames.length; f++) {
            if (mip.frames[f]) {
              decodedFrames[f].mipOverrides[lvl] = new Uint8ClampedArray(mip.frames[f]);
            }
          }
        }

        const safeVersion = (['7.1', '7.2', '7.3', '7.4', '7.5'].includes(h.versionString)
          ? h.versionString
          : '7.2') as VtfVersionString;

        setFileName(baseName);
        setVmtPath(normalizeVmtTexturePath(`${vmtFolder || 'custom'}/${baseName}`));
        setVersion(safeVersion);
        setWidth(h.width);
        setHeight(h.height);
        const isWritableFormat = VTF_FORMAT_MAP.has(h.highResFormat);
        const editorFormat = isWritableFormat ? h.highResFormat : VtfImageFormat.RGBA8888;
        setFormat(editorFormat);
        setFlags(h.flags);
        setFirstFrame(h.firstFrame);
        setBumpmapScale(Number.isFinite(h.bumpmapScale) ? Number(h.bumpmapScale.toFixed(2)) : 1.0);
        setReflectivity([
          Number(h.reflectivity[0].toFixed(4)),
          Number(h.reflectivity[1].toFixed(4)),
          Number(h.reflectivity[2].toFixed(4)),
        ]);
        setGenerateMipmaps(h.mipmapCount > 1 && (h.flags & VTF_FLAGS.NOMIP) === 0);
        setIncludeLowRes(h.lowResFormat !== VtfImageFormat.NONE && h.lowResWidth > 0);
        setLoadedResources(h.resources);
        setFrames(decodedFrames);
        setActiveFrameIdx(0);
        setActiveMipLevel(0);
        setUndoStack([]);
        setRedoStack([]);
        setDirty(false);
        setIsPlaying(decodedFrames.length > 1);

        const formatName = getVtfFormatLabel(h.highResFormat);
        const formatNote = isWritableFormat
          ? ''
          : ' — convertido para RGBA8888 ao salvar';
        const warnText = decoded.warnings.length > 0 ? ` (${decoded.warnings[0]})` : '';
        setStatus({
          tone: decoded.warnings.length > 0 || !isWritableFormat ? 'warn' : 'ok',
          text: `VTF v${h.versionString} aberto: ${h.width}×${h.height}, ${formatName}${formatNote}, ${h.frames} quadro(s), ${h.mipmapCount} mipmap(s).${warnText}`,
        });
      } catch (err) {
        setStatus({
          tone: 'error',
          text: err instanceof Error ? err.message : 'Falha ao abrir o arquivo VTF.',
        });
      } finally {
        setBusyMessage(null);
      }
    },
    [vmtFolder]
  );

  const handleImportMediaFiles = useCallback(
    async (fileList: FileList | File[], replaceAll = false) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const vtfFile = files.find((f) => /\.vtf$/i.test(f.name));
      if (vtfFile && files.length === 1) {
        await handleOpenVtfFile(vtfFile);
        return;
      }

      setBusyMessage(`Processando ${files.length} arquivo(s)…`);
      try {
        const imported: VtfFrameItem[] = [];
        let suggestedDur: number | null = null;

        for (const file of files) {
          if (/\.vtf$/i.test(file.name)) {
            const buf = await file.arrayBuffer();
            const decoded = decodeVtf(new Uint8Array(buf));
            for (let f = 0; f < decoded.header.frames; f++) {
              const raw = decoded.mips[0]?.frames[f];
              if (!raw) continue;
              const resized = resizeRgbaViaCanvas(
                raw,
                decoded.header.width,
                decoded.header.height,
                width,
                height,
                fitMode,
                bgFill
              );
              imported.push({
                id: nextFrameId(),
                label: `${file.name} #${f + 1}`,
                rgba: resized,
                mipOverrides: {},
              });
            }
          } else if (/^video\//i.test(file.type) || /\.(mp4|webm|mov)$/i.test(file.name)) {
            const videoFrames = await extractVideoFrames(file, width, height, fitMode, bgFill, 12);
            videoFrames.forEach((vf, idx) => {
              imported.push({
                id: nextFrameId(),
                label: `${file.name.replace(/\.[^.]+$/, '')} #${idx + 1}`,
                rgba: vf.rgba,
                mipOverrides: {},
              });
            });
            if (videoFrames[0]) suggestedDur = videoFrames[0].durationMs;
          } else if (/image\/gif/i.test(file.type) || /\.gif$/i.test(file.name)) {
            const gifFrames = await extractAnimatedGifFrames(file, width, height, fitMode, bgFill, 32);
            gifFrames.forEach((gf, idx) => {
              imported.push({
                id: nextFrameId(),
                label: gifFrames.length > 1 ? `GIF #${idx + 1}` : file.name.replace(/\.[^.]+$/, ''),
                rgba: gf.rgba,
                mipOverrides: {},
              });
            });
            if (gifFrames.length > 1) suggestedDur = gifFrames[0].durationMs;
          } else {
            const img = await loadImageBlobToRgba(file, width, height, fitMode, bgFill);
            imported.push({
              id: nextFrameId(),
              label: file.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Quadro',
              rgba: img.rgba,
              mipOverrides: {},
            });
          }
        }

        if (imported.length === 0) {
          setStatus({ tone: 'warn', text: 'Nenhum quadro válido encontrado nos arquivos selecionados.' });
          return;
        }

        pushUndo(frames);
        let alphaNote = '';
        if (replaceAll) {
          const baseName = files[0].name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_\-]/g, '_') || 'meu_spray';
          setFileName(baseName);
          setVmtPath(normalizeVmtTexturePath(`${vmtFolder || 'custom'}/${baseName}`));
          setFrames(imported);
          setActiveFrameIdx(0);
          setActiveMipLevel(0);
          setFirstFrame(0);
          setLoadedResources([]);
          setReflectivity(computeAverageReflectivity(imported[0].rgba));

          // Smart alpha auto-configuration to prevent blank/translucent glitches in Hammer
          const alphaInfo = analyzeRgbaAlpha(imported[0].rgba);
          if (alphaInfo.mode === 'opaque') {
            setVmtTranslucent(false);
            setVmtAlphaTest(false);
            setFormat(VtfImageFormat.DXT1);
            setFlags((prev) => prev & ~(VTF_FLAGS.EIGHTBITALPHA | VTF_FLAGS.ONEBITALPHA));
            alphaNote = ' Imagem opaca detectada: DXT1 + $translucent desativado.';
          } else if (alphaInfo.mode === 'binary') {
            setVmtTranslucent(false);
            setVmtAlphaTest(true);
            setFormat(VtfImageFormat.DXT1_ONEBITALPHA);
            setFlags((prev) => (prev & ~VTF_FLAGS.EIGHTBITALPHA) | VTF_FLAGS.ONEBITALPHA);
            alphaNote = ' Alfa recortado (1-bit) detectado: DXT1α + $alphatest ativado.';
          } else {
            setVmtTranslucent(true);
            setVmtAlphaTest(false);
            setFormat(VtfImageFormat.DXT5);
            setFlags((prev) => (prev & ~VTF_FLAGS.ONEBITALPHA) | VTF_FLAGS.EIGHTBITALPHA);
            alphaNote = ' Transparência suave detectada: DXT5 + $translucent ativado.';
          }
        } else {
          setFrames((prev) => [...prev, ...imported]);
          setActiveFrameIdx(frames.length);
        }

        if (suggestedDur !== null) setFrameDurationMs(suggestedDur);
        if (imported.length > 1) {
          setIsPlaying(true);
          setVmtAnimatedProxy(true);
        }

        setStatus({
          tone: 'ok',
          text: `${imported.length} quadro(s) importado(s) para ${width}×${height} px.${alphaNote}`,
        });
      } catch (err) {
        setStatus({
          tone: 'error',
          text: err instanceof Error ? err.message : 'Erro ao importar arquivo de mídia.',
        });
      } finally {
        setBusyMessage(null);
      }
    },
    [width, height, fitMode, bgFill, frames, vmtFolder, handleOpenVtfFile, pushUndo]
  );

  const handleSetMipOverride = async (file: File, level: number) => {
    const dim = computeMipmapSize(width, height, level);
    setBusyMessage(`Aplicando imagem ao mipmap nível ${level} (${dim.width}×${dim.height})…`);
    try {
      const loaded = await loadImageBlobToRgba(file, dim.width, dim.height, fitMode, bgFill);
      pushUndo(frames);
      setFrames((prev) =>
        prev.map((f, idx) => {
          if (idx !== safeFrameIdx) return f;
          if (level === 0) {
            return { ...f, rgba: loaded.rgba };
          }
          return {
            ...f,
            mipOverrides: {
              ...f.mipOverrides,
              [level]: loaded.rgba,
            },
          };
        })
      );
      setActiveMipLevel(level);
      setStatus({
        tone: 'ok',
        text: `Mipmap nível ${level} (${dim.width}×${dim.height}) substituído — fading spray ativo!`,
      });
    } catch (err) {
      setStatus({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao substituir mipmap.',
      });
    } finally {
      setBusyMessage(null);
    }
  };

  const clearMipOverride = (level: number) => {
    pushUndo(frames);
    setFrames((prev) =>
      prev.map((f, idx) => {
        if (idx !== safeFrameIdx) return f;
        const copy = { ...f.mipOverrides };
        delete copy[level];
        return { ...f, mipOverrides: copy };
      })
    );
    setStatus({ tone: 'info', text: `Mipmap nível ${level} restaurado para geração automática.` });
  };

  const handleApplyAdjustments = (allFrames: boolean) => {
    pushUndo(frames);
    setFrames((prev) =>
      prev.map((f, idx) => {
        if (!allFrames && idx !== safeFrameIdx) return f;
        return {
          ...f,
          rgba: applyImageAdjustments(f.rgba, width, height, adjustments),
        };
      })
    );
    setAdjustments({ ...DEFAULT_VTF_ADJUSTMENTS });
    setStatus({
      tone: 'ok',
      text: allFrames
        ? 'Ajustes aplicados a todos os quadros.'
        : `Ajustes aplicados ao quadro ${safeFrameIdx + 1}.`,
    });
  };

  const handleGenerateNormalMap = () => {
    pushUndo(frames);
    setFrames((prev) =>
      prev.map((f, idx) =>
        idx === safeFrameIdx
          ? { ...f, rgba: generateNormalMapFromRgba(f.rgba, width, height, normalStrength) }
          : f
      )
    );
    setFlags((f) => f | VTF_FLAGS.NORMAL);
    setStatus({ tone: 'ok', text: `Normal map (Sobel ${normalStrength.toFixed(1)}×) gerado no quadro atual.` });
  };

  const handleExportVtf = () => {
    setBusyMessage('Codificando e verificando arquivo .vtf…');
    // Allow spinner paint before synchronous DXT compression on large textures
    window.setTimeout(() => {
      try {
        const bytes = encodeVtf({
          version,
          width,
          height,
          format,
          flags,
          frames: frames.map((f) => ({ rgba: f.rgba, mipOverrides: f.mipOverrides })),
          firstFrame,
          reflectivity,
          bumpmapScale,
          generateMipmaps,
          mipmapFilter,
          includeLowRes,
          maxMipmapCount: maxMipCount,
          bleedAlpha,
          normalizeNormalMips,
        });
        // Verificação binária estrita antes do download para impedir VTF defeituoso
        const check = verifyVtfBinary(bytes, { width, height, frames: frames.length, version });
        if (!check.ok || !check.decoded) {
          throw new Error(`Exportação bloqueada por integridade: ${check.errors.join(' ')}`);
        }
        const firstDec = check.decoded.mips[0]?.frames[0];
        const psnrText = firstDec
          ? (() => {
              const q = computeImageQualityMetrics(frames[0].rgba, firstDec);
              return Number.isFinite(q.psnrDb) ? `${q.psnrDb.toFixed(1)} dB` : 'Sem perda';
            })()
          : 'OK';
        const cleanName = fileName.trim().replace(/[^a-zA-Z0-9_\-.]/g, '_') || 'textura';
        const finalName = cleanName.toLowerCase().endsWith('.vtf') ? cleanName : `${cleanName}.vtf`;
        triggerBlobDownload(new Blob([bytes.slice()], { type: 'application/octet-stream' }), finalName);
        setDirty(false);
        setStatus({
          tone: check.warnings.length > 0 ? 'warn' : 'ok',
          text: `Exportado ${finalName} (${formatVtfBytes(bytes.byteLength)}, VTF v${version}, ${frames.length} quadro(s), qualidade ${psnrText}${check.warnings.length > 0 ? `, aviso: ${check.warnings[0]}` : ''}).`,
        });
      } catch (err) {
        setStatus({
          tone: 'error',
          text: err instanceof Error ? err.message : 'Erro ao codificar o arquivo .vtf.',
        });
      } finally {
        setBusyMessage(null);
      }
    }, 16);
  };

  const handleExportPng = () => {
    if (!activeFrame) return;
    const dim = computeMipmapSize(width, height, safeMipLevel);
    const data = activeMipChain[safeMipLevel] ?? activeFrame.rgba;
    const canvas = rgbaToCanvas(data, dim.width, dim.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      triggerBlobDownload(blob, `${fileName}_f${safeFrameIdx + 1}_m${safeMipLevel}.png`);
      setStatus({ tone: 'ok', text: 'Quadro exportado em PNG.' });
    }, 'image/png');
  };

  const handleExportSpriteSheet = () => {
    if (frames.length === 0) return;
    const cols = Math.ceil(Math.sqrt(frames.length));
    const rows = Math.ceil(frames.length / cols);
    const sheet = document.createElement('canvas');
    sheet.width = cols * width;
    sheet.height = rows * height;
    const ctx = sheet.getContext('2d');
    if (!ctx) return;
    frames.forEach((f, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      ctx.drawImage(rgbaToCanvas(f.rgba, width, height), col * width, row * height);
    });
    sheet.toBlob((blob) => {
      if (!blob) return;
      triggerBlobDownload(blob, `${fileName}_spritesheet.png`);
      setStatus({ tone: 'ok', text: `Sprite sheet (${cols}×${rows}) exportada em PNG.` });
    }, 'image/png');
  };

  const handleSelectGameProfile = (gameId: SourceGameId) => {
    const profile = getSourceGameProfile(gameId);
    setTargetGameId(gameId);
    setVersion(profile.recommendedVersion);
    if (!profile.supportsNoPortal) setVmtNoPortal(false);
    if (profile.defaultShader === 'VertexLitGeneric' && vmtShader === 'LightmappedGeneric') {
      setVmtShader('VertexLitGeneric');
    } else if (profile.defaultShader === 'LightmappedGeneric' && vmtShader === 'VertexLitGeneric') {
      setVmtShader('LightmappedGeneric');
    }
    const cleanBase = fileName.trim().replace(/\.vtf$/i, '') || 'textura';
    const nextFolder =
      profile.suggestedFolders.includes(vmtFolder) ? vmtFolder : profile.defaultFolder;
    setVmtFolder(nextFolder);
    setVmtPath(normalizeVmtTexturePath(`${nextFolder}/${cleanBase}`));
    setStatus({
      tone: 'ok',
      text: `Perfil alterado para ${profile.name} (VTF v${profile.recommendedVersion}, pasta "${nextFolder}/").`,
    });
  };

  const handleAutoFixForTf2 = () => {
    const cleanBase = fileName.trim().replace(/\.vtf$/i, '').replace(/[^a-zA-Z0-9_\-]/g, '_') || 'textura';
    const cleanFolder = normalizeVmtTexturePath(vmtFolder || targetGame.defaultFolder, 'custom');
    const syncedPath = `${cleanFolder}/${cleanBase}`;
    setFileName(cleanBase);
    setVmtFolder(cleanFolder);
    setVmtPath(syncedPath);
    setVersion(targetGame.recommendedVersion);
    setGenerateMipmaps(true);
    setIncludeLowRes(true);
    if (activeAlphaStats.mode === 'opaque') {
      setFormat(VtfImageFormat.DXT1);
      setFlags((prev) => prev & ~(VTF_FLAGS.NOMIP | VTF_FLAGS.EIGHTBITALPHA | VTF_FLAGS.ONEBITALPHA));
      setVmtTranslucent(false);
      setVmtAlphaTest(false);
    } else if (activeAlphaStats.mode === 'binary') {
      setFormat(VtfImageFormat.DXT1_ONEBITALPHA);
      setFlags((prev) => (prev & ~(VTF_FLAGS.NOMIP | VTF_FLAGS.EIGHTBITALPHA)) | VTF_FLAGS.ONEBITALPHA);
      setVmtTranslucent(false);
      setVmtAlphaTest(true);
    } else {
      setFormat(VtfImageFormat.DXT5);
      setFlags((prev) => (prev & ~(VTF_FLAGS.NOMIP | VTF_FLAGS.ONEBITALPHA)) | VTF_FLAGS.EIGHTBITALPHA);
      setVmtTranslucent(true);
      setVmtAlphaTest(false);
    }
    if (vmtPhong || vmtModel) setVmtShader('VertexLitGeneric');
    if (!targetGame.supportsNoPortal) setVmtNoPortal(false);
    if (frames.length > 1) setVmtAnimatedProxy(true);
    setDirty(true);
    setStatus({
      tone: 'ok',
      text: `Auto-correção aplicada para ${targetGame.shortName}: v${targetGame.recommendedVersion}, "${syncedPath}" e flags/alfa sincronizados.`,
    });
  };

  const handleExportZipBundle = () => {
    setBusyMessage(`Empacotando pacote ${targetGame.shortName} (.ZIP)…`);
    window.setTimeout(() => {
      try {
        const cleanBase =
          fileName.trim().replace(/\.vtf$/i, '').replace(/[^a-zA-Z0-9_\-]/g, '_') || 'textura';
        const cleanFolder = normalizeVmtTexturePath(vmtFolder || targetGame.defaultFolder, 'custom');
        const syncedPath = `${cleanFolder}/${cleanBase}`;
        const vtfBytes = encodeVtf({
          version,
          width,
          height,
          format,
          flags,
          frames: frames.map((f) => ({ rgba: f.rgba, mipOverrides: f.mipOverrides })),
          firstFrame,
          reflectivity,
          bumpmapScale,
          generateMipmaps,
          mipmapFilter,
          includeLowRes,
          maxMipmapCount: maxMipCount,
          bleedAlpha,
          normalizeNormalMips,
        });
        const check = verifyVtfBinary(vtfBytes, { width, height, frames: frames.length, version });
        if (!check.ok || !check.decoded) {
          throw new Error(`Falha na verificação binária do .VTF: ${check.errors.join(' ')}`);
        }

        const zipEntries: Array<{ name: string; data: Uint8Array }> = [
          { name: `materials/${syncedPath}.vtf`, data: vtfBytes },
        ];

        const bumpPathForVmt = includePairedNormal && activeFrame ? `${syncedPath}_normal` : undefined;
        if (includePairedNormal && activeFrame) {
          const normalRgba = generateNormalMapFromRgba(activeFrame.rgba, width, height, normalStrength);
          const normalBytes = encodeVtf({
            version,
            width,
            height,
            format: VtfImageFormat.BGR888,
            flags: VTF_FLAGS.NORMAL | (generateMipmaps ? VTF_FLAGS.TRILINEAR : VTF_FLAGS.NOMIP),
            frames: [{ rgba: normalRgba }],
            bumpmapScale,
            generateMipmaps,
            mipmapFilter,
            includeLowRes,
            maxMipmapCount: maxMipCount,
            normalizeNormalMips: true,
          });
          const normalCheck = verifyVtfBinary(normalBytes, { width, height, frames: 1, version });
          if (!normalCheck.ok) {
            throw new Error(`Normal Map inválido: ${normalCheck.errors.join(' ')}`);
          }
          zipEntries.push({ name: `materials/${syncedPath}_normal.vtf`, data: normalBytes });
        }

        const vmtText = generateVmtContent({
          shader: vmtShader,
          texturePath: syncedPath,
          bumpMapPath: bumpPathForVmt,
          translucent: vmtTranslucent,
          alphaTest: vmtAlphaTest,
          alphaTestReference: vmtAlphaTestRef,
          noCull: vmtNoCull,
          noDecal: vmtNoDecal,
          decal: vmtDecal,
          model: vmtModel,
          ignoreZ: vmtIgnoreZ,
          additive: vmtAdditive,
          selfIllum: vmtSelfIllum,
          envMap: vmtEnvMap,
          noPortal: vmtNoPortal,
          phong: vmtPhong,
          phongExponent: vmtPhongExp,
          phongBoost: vmtPhongBoost,
          color2: vmtColor2,
          surfaceProp: vmtSurfaceProp,
          keywords: vmtKeywords,
          animatedFrameCount: vmtAnimatedProxy ? frames.length : undefined,
          animatedFps,
          scrollRate: vmtScrollRate > 0 ? vmtScrollRate : undefined,
          scrollAngle: vmtScrollAngle,
        });

        const enc = new TextEncoder();
        zipEntries.push({ name: `materials/${syncedPath}.vmt`, data: enc.encode(vmtText) });

        if (targetGame.addonFormat === 'gmod-json') {
          zipEntries.push({
            name: 'addon.json',
            data: enc.encode(generateGmodAddonJson(cleanBase)),
          });
        } else if (targetGame.addonFormat === 'l4d2-txt') {
          zipEntries.push({
            name: 'addoninfo.txt',
            data: enc.encode(
              generateL4d2AddonInfoTxt(cleanBase, `Pacote ${targetGame.name} (${width}x${height}).`)
            ),
          });
        }

        const multiGameGuide =
          targetGameId === 'universal'
            ? `\r\nPastas de instalacao para cada jogo Source:\r\n` +
              SOURCE_GAME_PROFILES.filter((g) => g.id !== 'universal')
                .map((g) => `- ${g.name}: ${g.installPathHint}`)
                .join('\r\n') +
              '\r\n'
            : `Destino recomendado:\r\n${targetGame.installPathHint}\r\n`;

        const readmeText =
          `Pacote gerado para: ${targetGame.name}\r\n` +
          `Extraia a pasta "materials/" dentro do diretorio do jogo/addon.\r\n\r\n` +
          multiGameGuide +
          `\r\nArquivos incluidos:\r\n` +
          zipEntries.map((e) => `- ${e.name}`).join('\r\n') +
          `\r\n\r\nDetalhes: ${width}x${height}, VTF v${version}, ${getVtfFormatLabel(format)}, $basetexture "${syncedPath}"\r\n`;
        zipEntries.push({ name: 'LEIA-ME.txt', data: enc.encode(readmeText) });

        const zipBytes = createZipArchive(zipEntries);
        const zipFileName = `${cleanBase}_${targetGame.id}.zip`;
        triggerBlobDownload(new Blob([zipBytes.slice()], { type: 'application/zip' }), zipFileName);
        setVmtPath(syncedPath);
        setDirty(false);
        setStatus({
          tone: 'ok',
          text: `Pacote ${zipFileName} baixado (${zipEntries.length} arquivos verificados para ${targetGame.shortName})!`,
        });
      } catch (err) {
        setStatus({
          tone: 'error',
          text: err instanceof Error ? err.message : 'Erro ao gerar pacote ZIP Source.',
        });
      } finally {
        setBusyMessage(null);
      }
    }, 16);
  };

  const handleDownloadVmt = () => {
    const cleanName = fileName.trim().replace(/\.vtf$/i, '') || 'meu_spray';
    triggerBlobDownload(new Blob([vmtPreview], { type: 'text/plain;charset=utf-8' }), `${cleanName}.vmt`);
    setStatus({ tone: 'ok', text: `Arquivo ${cleanName}.vmt baixado ($basetexture "${normalizeVmtTexturePath(vmtPath)}").` });
  };

  const handleCopyVmt = async () => {
    try {
      await navigator.clipboard.writeText(vmtPreview);
      setVmtCopied(true);
      window.setTimeout(() => setVmtCopied(false), 1800);
    } catch {
      setStatus({ tone: 'warn', text: 'Não foi possível copiar automaticamente.' });
    }
  };

  const moveFrame = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= frames.length) return;
    pushUndo(frames);
    setFrames((prev) => {
      const next = prev.slice();
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    setActiveFrameIdx(target);
  };

  const duplicateFrame = (index: number) => {
    const src = frames[index];
    if (!src) return;
    pushUndo(frames);
    const copy: VtfFrameItem = {
      id: nextFrameId(),
      label: `${src.label} (cópia)`,
      rgba: new Uint8ClampedArray(src.rgba),
      mipOverrides: Object.fromEntries(
        Object.entries(src.mipOverrides).map(([k, v]) => [Number(k), new Uint8ClampedArray(v)])
      ),
    };
    setFrames((prev) => {
      const next = prev.slice();
      next.splice(index + 1, 0, copy);
      return next;
    });
    setActiveFrameIdx(index + 1);
  };

  const removeFrame = (index: number) => {
    if (frames.length <= 1) return;
    pushUndo(frames);
    setFrames((prev) => prev.filter((_, i) => i !== index));
    setActiveFrameIdx((idx) => Math.max(0, Math.min(idx, frames.length - 2)));
  };

  const toggleFlag = (bit: number) => {
    setFlags((prev) => (prev & bit ? prev & ~bit : prev | bit));
    setDirty(true);
  };

  const overSprayLimit = estimatedBytes > TF2_SPRAY_LIMIT_BYTES;
  const activeMipDim = computeMipmapSize(width, height, safeMipLevel);

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden bg-slate-950 text-slate-100 select-none"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (e.dataTransfer.files?.length) {
          const shouldReplace = !dirty && frames.length === 1;
          void handleImportMediaFiles(e.dataTransfer.files, shouldReplace);
        }
      }}
    >
      {/* Hidden file inputs */}
      <input
        ref={openVtfInputRef}
        type="file"
        accept=".vtf,image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files?.length) void handleImportMediaFiles(files, true);
          e.target.value = '';
        }}
      />
      <input
        ref={addImagesInputRef}
        type="file"
        accept="image/*,video/*,.vtf"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files?.length) void handleImportMediaFiles(files, false);
          e.target.value = '';
        }}
      />
      <input
        ref={mipOverrideInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleSetMipOverride(file, pendingMipLevelRef.current);
          e.target.value = '';
        }}
      />

      {/* Top toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 bg-slate-900/95 px-2.5 py-2">
        <button
          type="button"
          onClick={() => openVtfInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
          title="Abrir arquivo .vtf, imagem, GIF ou vídeo (substitui o projeto atual)"
        >
          <FolderOpen className="h-3.5 w-3.5 text-orange-400" />
          Abrir
        </button>

        <button
          type="button"
          onClick={() => addImagesInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
          title="Adicionar imagens, GIF animado ou vídeo como quadros de animação"
        >
          <Upload className="h-3.5 w-3.5 text-sky-400" />
          + Quadro(s)
        </button>

        <div className="mx-1 h-5 w-px bg-slate-700/80" />

        <input
          type="text"
          value={fileName}
          onChange={(e) => {
            const v = e.target.value;
            setFileName(v);
            const cleanFolder = normalizeVmtTexturePath(vmtFolder || 'custom', 'custom');
            setVmtPath(normalizeVmtTexturePath(`${cleanFolder}/${v.trim() || 'textura'}`));
          }}
          placeholder="nome_do_arquivo"
          className="w-36 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-mono text-slate-100 focus:border-orange-500 focus:outline-none"
          title="Nome base para exportar .vtf, .vmt e .png"
        />

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 disabled:opacity-35"
            title="Desfazer (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="rounded-md border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 disabled:opacity-35"
            title="Refazer (Ctrl+Y)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportPng}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            title="Exportar quadro/mipmap visível em PNG"
          >
            <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
            PNG
          </button>
          {frames.length > 1 && (
            <button
              type="button"
              onClick={handleExportSpriteSheet}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
              title="Exportar todos os quadros em uma folha de sprites PNG"
            >
              <Grid3x3 className="h-3.5 w-3.5 text-cyan-400" />
              Sheet
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadVmt}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            title="Baixar arquivo de material .vmt"
          >
            <FileCode2 className="h-3.5 w-3.5 text-amber-400" />
            .VMT
          </button>
          <select
            value={targetGameId}
            onChange={(e) => handleSelectGameProfile(e.target.value as SourceGameId)}
            className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-sky-200 focus:border-sky-500 focus:outline-none"
            title="Jogo alvo da Source Engine para exportação, validação e estrutura do pacote ZIP"
          >
            {SOURCE_GAME_PROFILES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.shortName} (v{g.recommendedVersion})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleExportZipBundle}
            disabled={busyMessage !== null}
            className="inline-flex items-center gap-1 rounded-md border border-sky-600/70 bg-sky-950/70 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-900/70 disabled:opacity-50"
            title={`Baixar pacote ZIP pronto para ${targetGame.name}`}
          >
            <Archive className="h-3.5 w-3.5 text-sky-300" />
            .ZIP {targetGame.shortName}
          </button>
          <button
            type="button"
            onClick={handleExportVtf}
            disabled={busyMessage !== null}
            className="inline-flex items-center gap-1.5 rounded-md bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white shadow hover:bg-orange-500 disabled:opacity-50"
          >
            {busyMessage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Salvar .VTF
          </button>
        </div>
      </div>

      {/* Status bar */}
      {status && (
        <div
          className={`flex items-center gap-2 border-b px-3 py-1 text-[11px] ${
            status.tone === 'ok'
              ? 'border-emerald-900/60 bg-emerald-950/40 text-emerald-300'
              : status.tone === 'warn'
              ? 'border-amber-900/60 bg-amber-950/40 text-amber-300'
              : status.tone === 'error'
              ? 'border-red-900/60 bg-red-950/40 text-red-300'
              : 'border-slate-800 bg-slate-900/60 text-slate-300'
          }`}
        >
          <span className="truncate">{busyMessage ?? status.text}</span>
          <span className="ml-auto shrink-0 font-mono text-[10px] opacity-80">
            {width}×{height} · {getVtfFormatLabel(format)} · v{version} ·{' '}
            <span className={overSprayLimit ? 'font-bold text-amber-400' : ''}>
              ~{formatVtfBytes(estimatedBytes)}
            </span>
          </span>
        </div>
      )}

      {/* Main split body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Preview canvas + timeline strip */}
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-950">
          {/* Preview controls bar */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/80 bg-slate-900/50 px-3 py-1.5 text-[11px]">
            <div className="flex items-center gap-1 rounded border border-slate-700/80 bg-slate-950 p-0.5">
              {(
                [
                  ['checker', 'Alfa'],
                  ['dark', 'Escuro'],
                  ['light', 'Claro'],
                  ['concrete', 'Parede'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPreviewBg(id)}
                  className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                    previewBg === id ? 'bg-orange-600 text-white' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] ${
                showGrid
                  ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Grid3x3 className="h-3 w-3" />
              Grade UV
            </button>

            <div className="flex items-center gap-0.5 rounded border border-slate-700/80 bg-slate-950 p-0.5">
              {(
                [
                  ['rgba', 'RGBA'],
                  ['r', 'R'],
                  ['g', 'G'],
                  ['b', 'B'],
                  ['a', 'α'],
                ] as const
              ).map(([ch, label]) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannelView(ch)}
                  title={`Visualizar canal ${label}`}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                    channelView === ch ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setCompareMode('single');
                setVerifyPreview((v) => !v);
              }}
              title="Codifica e decodifica o .VTF em memória para mostrar exatamente o resultado após compressão DXT"
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium ${
                compareMode === 'single' && verifyPreview
                  ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Eye className="h-3 w-3" />
              {compareMode === 'single' && verifyPreview ? 'VTF Real: ON' : 'Prévia VTF Real'}
            </button>

            <div className="flex items-center gap-0.5 rounded border border-slate-700/80 bg-slate-950 p-0.5">
              {(
                [
                  ['single', 'Único', 'Modo normal'],
                  ['split', 'Antes/Depois', 'Compara Original (esquerda) com VTF Real (direita)'],
                  ['diff', 'Mapa Erro', 'Mostra onde a compressão DXT perdeu qualidade'],
                ] as const
              ).map(([mode, label, title]) => (
                <button
                  key={mode}
                  type="button"
                  title={title}
                  onClick={() => setCompareMode(mode)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    compareMode === mode ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {maxMipCount > 1 && (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400">Distância (Mip):</span>
                <input
                  type="range"
                  min={0}
                  max={maxMipCount - 1}
                  value={safeMipLevel}
                  onChange={(e) => setActiveMipLevel(Number(e.target.value))}
                  className="h-1 w-20 accent-orange-500"
                />
                <span className="w-20 font-mono text-[10px] text-orange-300">
                  M{safeMipLevel} ({activeMipDim.width}×{activeMipDim.height})
                </span>
              </div>
            )}

            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
                className="rounded border border-slate-700 bg-slate-900 p-1 text-slate-300 hover:bg-slate-800"
                title="Reduzir zoom"
              >
                <ZoomOut className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="min-w-[44px] rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-center font-mono text-[10px] text-slate-200 hover:bg-slate-800"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
                className="rounded border border-slate-700 bg-slate-900 p-1 text-slate-300 hover:bg-slate-800"
                title="Ampliar zoom"
              >
                <ZoomIn className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Interactive viewport */}
          <div
            className="relative flex flex-1 items-center justify-center overflow-auto p-6"
            onWheel={(e) => {
              if (!e.ctrlKey && !e.metaKey) return;
              e.preventDefault();
              setZoom((z) =>
                Math.max(0.25, Math.min(4, Number((z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2))))
              );
            }}
          >
            <div
              className="relative overflow-hidden rounded border border-slate-700 shadow-2xl"
              style={{
                ...PREVIEW_BG_STYLE[previewBg],
                width: Math.max(64, Math.min(1024, Math.round(380 * (width / Math.max(width, height)) * zoom))),
                height: Math.max(64, Math.min(1024, Math.round(380 * (height / Math.max(width, height)) * zoom))),
              }}
            >
              <canvas
                ref={previewCanvasRef}
                className="h-full w-full object-contain"
                style={{
                  imageRendering:
                    (flags & VTF_FLAGS.POINTSAMPLE) !== 0 || mipmapFilter === 'nearest'
                      ? 'pixelated'
                      : 'auto',
                }}
              />
              {showGrid && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(56,189,248,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.35) 1px, transparent 1px)',
                    backgroundSize: '25% 25%',
                  }}
                />
              )}
              {compareMode === 'split' && (
                <>
                  <div
                    className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                    style={{ left: `${splitPercent}%` }}
                  />
                  <span className="pointer-events-none absolute left-1.5 top-1.5 rounded bg-slate-950/85 px-1.5 py-0.5 text-[9px] font-semibold text-sky-300">
                    Original
                  </span>
                  <span className="pointer-events-none absolute right-1.5 top-1.5 rounded bg-slate-950/85 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                    VTF Real
                  </span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    aria-label="Posição da comparação antes e depois"
                    className="absolute inset-x-0 bottom-2 mx-auto w-[85%] accent-emerald-400"
                  />
                </>
              )}
              {compareMode === 'diff' && verifiedRoundTrip?.metrics && (
                <span className="pointer-events-none absolute left-1.5 top-1.5 rounded bg-slate-950/90 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
                  Erro 5× · PSNR:{' '}
                  {Number.isFinite(verifiedRoundTrip.metrics.psnrDb)
                    ? `${verifiedRoundTrip.metrics.psnrDb.toFixed(1)} dB`
                    : '∞ (sem perda)'}
                </span>
              )}
              {safeMipLevel > 0 && activeFrame?.mipOverrides[safeMipLevel] && (
                <span className="absolute bottom-1.5 left-1.5 rounded bg-orange-600/90 px-1.5 py-0.5 text-[9px] font-bold text-white shadow">
                  FADE CUSTOM (M{safeMipLevel})
                </span>
              )}
            </div>

            {isDraggingOver && (
              <div className="pointer-events-none absolute inset-3 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-orange-400 bg-slate-950/80 text-orange-300 backdrop-blur-sm">
                <Upload className="mb-2 h-8 w-8" />
                <p className="text-sm font-semibold">Solte aqui imagens, GIF, vídeo ou arquivo .VTF</p>
                <p className="text-xs text-slate-400">Imagens adicionais viram quadros de animação</p>
              </div>
            )}
          </div>

          {/* Animation & Frame strip */}
          <div className="flex flex-col border-t border-slate-800 bg-slate-900/90">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/80 px-3 py-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setActiveFrameIdx((i) => (i - 1 + frames.length) % frames.length)}
                disabled={frames.length <= 1}
                className="rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                title="Quadro anterior"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                disabled={frames.length <= 1}
                className="rounded bg-slate-800 p-1 text-orange-400 hover:bg-slate-700 disabled:opacity-35"
                title="Reproduzir / Pausar animação (Espaço)"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setActiveFrameIdx((i) => (i + 1) % frames.length)}
                disabled={frames.length <= 1}
                className="rounded p-1 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
                title="Próximo quadro"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>

              <span className="font-mono text-[10px] text-slate-300">
                Quadro {safeFrameIdx + 1} / {frames.length}
              </span>

              <div className="ml-2 flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400">Duração (prévia):</span>
                <input
                  type="number"
                  min={40}
                  max={2000}
                  step={20}
                  value={frameDurationMs}
                  onChange={(e) => setFrameDurationMs(Math.max(40, Math.min(2000, Number(e.target.value) || 200)))}
                  className="w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] text-slate-100"
                />
                <span className="text-[10px] text-slate-500">ms ({(1000 / Math.max(40, frameDurationMs)).toFixed(1)} fps)</span>
              </div>

              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => addImagesInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                >
                  <Plus className="h-3 w-3" />
                  Adicionar
                </button>
                <button
                  type="button"
                  onClick={() => duplicateFrame(safeFrameIdx)}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                  title="Duplicar quadro selecionado"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => removeFrame(safeFrameIdx)}
                  disabled={frames.length <= 1}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-red-400 hover:bg-red-950/50 disabled:opacity-35"
                  title="Remover quadro selecionado"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto px-3 py-2">
              {frames.map((f, idx) => {
                const selected = idx === safeFrameIdx;
                const overrideCount = Object.keys(f.mipOverrides).length;
                return (
                  <div
                    key={f.id}
                    className={`group relative flex shrink-0 flex-col items-center rounded-md border p-1 transition ${
                      selected
                        ? 'border-orange-500 bg-orange-500/15'
                        : 'border-slate-700/80 bg-slate-950 hover:border-slate-500'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveFrameIdx(idx)}
                      className="flex flex-col items-center"
                    >
                      <div
                        className="flex h-12 w-12 items-center justify-center overflow-hidden rounded border border-slate-800"
                        style={PREVIEW_BG_STYLE.checker}
                      >
                        <img
                          src={frameThumbUrls[idx]}
                          alt={f.label}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <span className="mt-1 max-w-[56px] truncate text-[9px] text-slate-300">
                        #{idx + 1} {f.label}
                      </span>
                    </button>
                    {overrideCount > 0 && (
                      <span
                        className="absolute right-0.5 top-0.5 rounded bg-orange-600 px-1 text-[8px] font-bold text-white"
                        title={`${overrideCount} mipmap(s) customizado(s)`}
                      >
                        {overrideCount}M
                      </span>
                    )}
                    {frames.length > 1 && (
                      <div className="mt-0.5 flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => moveFrame(idx, -1)}
                          disabled={idx === 0}
                          className="rounded bg-slate-800 p-0.5 text-slate-300 hover:bg-slate-700 disabled:opacity-30"
                        >
                          <ArrowLeft className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveFrame(idx, 1)}
                          disabled={idx === frames.length - 1}
                          className="rounded bg-slate-800 p-0.5 text-slate-300 hover:bg-slate-700 disabled:opacity-30"
                        >
                          <ArrowRight className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Inspector */}
        <div className="flex w-80 shrink-0 flex-col border-l border-slate-800 bg-slate-900/95">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-5 border-b border-slate-800 bg-slate-950/60 text-[10px]">
            {(
              [
                ['format', 'Formato', Layers],
                ['mipmaps', 'Mips', Sparkles],
                ['flags', 'Flags', Sliders],
                ['adjust', 'VMT', Wand2],
                ['diagnose', 'Source', ShieldCheck],
              ] as const
            ).map(([id, label, Icon]) => {
              const badgeCount = id === 'diagnose' ? errorCount + warnCount : 0;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInspectorTab(id)}
                  className={`relative flex flex-col items-center gap-0.5 border-b-2 px-1 py-2 font-medium transition ${
                    inspectorTab === id
                      ? 'border-orange-500 bg-slate-900 text-orange-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`absolute right-1 top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-1 text-[8px] font-bold text-white ${
                        errorCount > 0 ? 'bg-red-600' : 'bg-amber-600'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-3 text-xs">
            {/* FORMAT TAB */}
            {inspectorTab === 'format' && (
              <>
                {overSprayLimit && (
                  <div className="flex items-start gap-2 rounded-md border border-amber-700/70 bg-amber-950/50 p-2 text-[11px] text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div>
                      <p className="font-semibold">Acima de 512 KB (limite clássico TF2)</p>
                      <p className="text-[10px] text-amber-300/90">
                        Estimativa: {formatVtfBytes(estimatedBytes)}. Reduza dimensões, use DXT1 ou desative mipmaps.
                      </p>
                    </div>
                  </div>
                )}

                <section className="space-y-1.5">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Presets Rápidos
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    {VTF_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p)}
                        className="rounded-md border border-slate-700/80 bg-slate-950/70 p-1.5 text-left transition hover:border-orange-500/70 hover:bg-slate-800/80"
                      >
                        <div className="text-[10px] font-semibold text-slate-100">{p.label}</div>
                        <div className="text-[9px] text-slate-400">{p.subtitle}</div>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="space-y-2 border-t border-slate-800 pt-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Dimensões (Potência de 2)
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Largura</span>
                      <select
                        value={width}
                        onChange={(e) => applyDimensions(Number(e.target.value), height)}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                      >
                        {VTF_POW2_SIZES.map((s) => (
                          <option key={s} value={s}>
                            {s} px
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Altura</span>
                      <select
                        value={height}
                        onChange={(e) => applyDimensions(width, Number(e.target.value))}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                      >
                        {VTF_POW2_SIZES.map((s) => (
                          <option key={s} value={s}>
                            {s} px
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Encaixe</span>
                      <select
                        value={fitMode}
                        onChange={(e) => setFitMode(e.target.value as VtfFitMode)}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="contain">Centralizar</option>
                        <option value="cover">Preencher</option>
                        <option value="stretch">Esticar</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Fundo ao ajustar</span>
                      <select
                        value={bgFill}
                        onChange={(e) => setBgFill(e.target.value)}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="transparent">Transparente</option>
                        <option value="#000000">Preto</option>
                        <option value="#ffffff">Branco</option>
                      </select>
                    </label>
                  </div>
                </section>

                <section className="space-y-2 border-t border-slate-800 pt-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Formato & Versão
                  </h3>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-400">Codificação de Pixel</span>
                    <select
                      value={format}
                      onChange={(e) => {
                        const nextFormat = Number(e.target.value) as VtfImageFormat;
                        setFormat(nextFormat);
                        setFlags((prev) => {
                          if (nextFormat === VtfImageFormat.DXT1_ONEBITALPHA) {
                            return (prev & ~VTF_FLAGS.EIGHTBITALPHA) | VTF_FLAGS.ONEBITALPHA;
                          }
                          const info = VTF_FORMAT_MAP.get(nextFormat);
                          if (info?.hasAlpha) {
                            return (prev & ~VTF_FLAGS.ONEBITALPHA) | VTF_FLAGS.EIGHTBITALPHA;
                          }
                          return prev & ~(VTF_FLAGS.ONEBITALPHA | VTF_FLAGS.EIGHTBITALPHA);
                        });
                        setDirty(true);
                      }}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                    >
                      {VTF_FORMAT_LIST.map((info) => (
                        <option key={info.id} value={info.id}>
                          {info.name} — {info.bitsPerPixel} bpp
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-slate-400">
                      {VTF_FORMAT_MAP.get(format)?.description}
                    </p>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Versão VTF</span>
                      <select
                        value={version}
                        onChange={(e) => setVersion(e.target.value as VtfVersionString)}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="7.1">7.1 (Legacy)</option>
                        <option value="7.2">7.2 (TF2 / HL2 / CS:S)</option>
                        <option value="7.3">7.3 (Resources)</option>
                        <option value="7.4">7.4 (Orange Box)</option>
                        <option value="7.5">7.5 (L4D2 / AS)</option>
                      </select>
                    </label>
                    <label className="flex items-end gap-2 pb-1.5 text-[11px] text-slate-300">
                      <input
                        type="checkbox"
                        checked={includeLowRes}
                        onChange={(e) => setIncludeLowRes(e.target.checked)}
                        className="accent-orange-500"
                      />
                      Thumbnail DXT1
                    </label>
                  </div>
                </section>

                <section className="space-y-1.5 border-t border-slate-800 pt-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Templates Prontos
                  </h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['spray-logo', 'Emblema Spray'],
                        ['uv-grid', 'Grade UV'],
                        ['alpha-checker', 'Alfa Translúcido'],
                        ['flat-normal', 'Normal Plano'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleLoadTemplate(id)}
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] text-slate-200 hover:border-sky-500"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* MIPMAPS / FADING SPRAYS TAB */}
            {inspectorTab === 'mipmaps' && (
              <>
                <div className="rounded-md border border-slate-800 bg-slate-950/70 p-2 text-[11px] text-slate-300">
                  <p className="font-semibold text-orange-400">Sprays que mudam com a distância (Fade)</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    Como no VTF-Editor original: substitua a imagem de qualquer nível de mipmap abaixo para criar um spray que revela outra arte ao se aproximar ou afastar da parede.
                  </p>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={generateMipmaps}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setGenerateMipmaps(next);
                      setFlags((prev) => (next ? prev & ~VTF_FLAGS.NOMIP : prev | VTF_FLAGS.NOMIP));
                      if (!next) setActiveMipLevel(0);
                    }}
                    className="accent-orange-500"
                  />
                  Gerar Mipmaps ({maxMipCount} níveis)
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">Filtro de redução</span>
                  <select
                    value={mipmapFilter}
                    onChange={(e) => setMipmapFilter(e.target.value as MipmapFilterMode)}
                    disabled={!generateMipmaps}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 disabled:opacity-40"
                  >
                    <option value="box">Caixa (Alfa ponderado — recomendado)</option>
                    <option value="bilinear">Bilinear (Suave)</option>
                    <option value="nearest">Mais próximo (Pixel art)</option>
                  </select>
                </label>

                <div className="space-y-1.5 border-t border-slate-800 pt-2">
                  {Array.from({ length: maxMipCount }, (_, lvl) => {
                    const dim = computeMipmapSize(width, height, lvl);
                    const hasOverride = Boolean(activeFrame?.mipOverrides[lvl]);
                    const isActive = lvl === safeMipLevel;
                    return (
                      <div
                        key={lvl}
                        className={`flex items-center gap-2 rounded-md border p-1.5 ${
                          isActive
                            ? 'border-orange-500 bg-orange-500/10'
                            : 'border-slate-800 bg-slate-950/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveMipLevel(lvl)}
                          className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-700"
                          style={PREVIEW_BG_STYLE.checker}
                        >
                          {mipThumbUrls[lvl] && (
                            <img
                              src={mipThumbUrls[lvl]}
                              alt={`Mip ${lvl}`}
                              className="max-h-full max-w-full object-contain"
                            />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-slate-100">
                              M{lvl} · {dim.width}×{dim.height}
                            </span>
                            {hasOverride && (
                              <span className="rounded bg-orange-600/80 px-1 text-[8px] font-bold text-white">
                                CUSTOM
                              </span>
                            )}
                          </div>
                          <span className="text-[9px] text-slate-400">
                            {lvl === 0 ? 'Mais perto (base)' : lvl === maxMipCount - 1 ? 'Mais longe' : 'Distância média'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            pendingMipLevelRef.current = lvl;
                            mipOverrideInputRef.current?.click();
                          }}
                          className="rounded border border-slate-700 bg-slate-800 p-1 text-sky-300 hover:bg-slate-700"
                          title="Substituir imagem deste nível"
                        >
                          <Upload className="h-3 w-3" />
                        </button>
                        {hasOverride && (
                          <button
                            type="button"
                            onClick={() => clearMipOverride(lvl)}
                            className="rounded border border-slate-700 bg-slate-800 p-1 text-slate-400 hover:text-red-400"
                            title="Restaurar geração automática"
                          >
                            <RefreshCw className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* FLAGS & METADATA TAB */}
            {inspectorTab === 'flags' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-slate-400">
                    Bitmask: <strong className="text-orange-400">0x{(flags >>> 0).toString(16).toUpperCase().padStart(8, '0')}</strong>
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setFlags(VTF_DEFAULT_SPRAY_FLAGS)}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-orange-500"
                    >
                      Spray
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlags(0)}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-red-500"
                    >
                      Limpar
                    </button>
                  </div>
                </div>

                <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
                  {VTF_FLAG_LIST.map((meta) => {
                    const checked = (flags & meta.bit) !== 0;
                    return (
                      <label
                        key={meta.name}
                        className={`flex cursor-pointer items-start gap-2 rounded border px-2 py-1 text-[10px] transition ${
                          checked
                            ? 'border-orange-600/70 bg-orange-950/30 text-orange-100'
                            : 'border-slate-800 bg-slate-950/50 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFlag(meta.bit)}
                          className="mt-0.5 accent-orange-500"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold">{meta.label}</div>
                          <div className="text-[9px] text-slate-400">{meta.description}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                <section className="space-y-2 border-t border-slate-800 pt-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Refletividade (VRAD)
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeFrame) setReflectivity(computeAverageReflectivity(activeFrame.rgba));
                      }}
                      className="text-[10px] text-sky-400 hover:underline"
                    >
                      Recalcular
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['R', 'G', 'B'] as const).map((ch, idx) => (
                      <label key={ch} className="space-y-0.5">
                        <span className="text-[9px] text-slate-400">{ch}</span>
                        <input
                          type="number"
                          step={0.01}
                          min={0}
                          max={1}
                          value={reflectivity[idx]}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(1, Number(e.target.value) || 0));
                            setReflectivity((prev) => {
                              const next: [number, number, number] = [...prev];
                              next[idx] = val;
                              return next;
                            });
                          }}
                          className="w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px]"
                        />
                      </label>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">Bumpmap Scale</span>
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        max={20}
                        value={bumpmapScale}
                        onChange={(e) => setBumpmapScale(Number(e.target.value) || 1)}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-400">Quadro inicial</span>
                      <input
                        type="number"
                        min={0}
                        max={Math.max(0, frames.length - 1)}
                        value={firstFrame}
                        onChange={(e) =>
                          setFirstFrame(Math.max(0, Math.min(frames.length - 1, Number(e.target.value) || 0)))
                        }
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px]"
                      />
                    </label>
                  </div>
                </section>

                {loadedResources.length > 0 && (
                  <section className="space-y-1 border-t border-slate-800 pt-3">
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Recursos VTF v7.3+ ({loadedResources.length})
                    </h3>
                    <div className="space-y-1 font-mono text-[10px]">
                      {loadedResources.map((r, i) => (
                        <div
                          key={`${r.tag}-${i}`}
                          className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-2 py-1"
                        >
                          <span className="text-sky-400">{r.tag}</span>
                          <span className="text-slate-400">
                            0x{r.offsetOrData.toString(16).toUpperCase()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            {/* ADJUSTMENTS & VMT TAB */}
            {inspectorTab === 'adjust' && (
              <>
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Ajustes de Imagem
                    </h3>
                    <button
                      type="button"
                      onClick={() => setAdjustments({ ...DEFAULT_VTF_ADJUSTMENTS })}
                      className="text-[10px] text-slate-400 hover:text-slate-200"
                    >
                      Zerar
                    </button>
                  </div>

                  {(
                    [
                      ['brightness', 'Brilho', 0, 200, '%'],
                      ['contrast', 'Contraste', 0, 200, '%'],
                      ['saturation', 'Saturação', 0, 200, '%'],
                      ['sharpen', 'Nitidez', 0, 100, '%'],
                    ] as const
                  ).map(([key, label, min, max, unit]) => (
                    <label key={key} className="block space-y-0.5">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-slate-300">{label}</span>
                        <span className="font-mono text-orange-300">
                          {adjustments[key]}
                          {unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        value={adjustments[key]}
                        onChange={(e) =>
                          setAdjustments((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                        }
                        className="h-1 w-full accent-orange-500"
                      />
                    </label>
                  ))}

                  <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
                    <label className="flex items-center gap-1.5 rounded border border-slate-800 bg-slate-950 px-2 py-1">
                      <input
                        type="checkbox"
                        checked={adjustments.grayscale}
                        onChange={(e) =>
                          setAdjustments((prev) => ({ ...prev, grayscale: e.target.checked }))
                        }
                        className="accent-orange-500"
                      />
                      Escala cinza
                    </label>
                    <label className="flex items-center gap-1.5 rounded border border-slate-800 bg-slate-950 px-2 py-1">
                      <input
                        type="checkbox"
                        checked={adjustments.invert}
                        onChange={(e) =>
                          setAdjustments((prev) => ({ ...prev, invert: e.target.checked }))
                        }
                        className="accent-orange-500"
                      />
                      Inverter cores
                    </label>
                    <button
                      type="button"
                      onClick={() => setAdjustments((prev) => ({ ...prev, flipH: !prev.flipH }))}
                      className={`inline-flex items-center justify-center gap-1 rounded border px-2 py-1 ${
                        adjustments.flipH
                          ? 'border-orange-500 bg-orange-500/20 text-orange-300'
                          : 'border-slate-800 bg-slate-950 text-slate-300'
                      }`}
                    >
                      <FlipHorizontal className="h-3 w-3" />
                      Espelhar H
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdjustments((prev) => ({ ...prev, flipV: !prev.flipV }))}
                      className={`inline-flex items-center justify-center gap-1 rounded border px-2 py-1 ${
                        adjustments.flipV
                          ? 'border-orange-500 bg-orange-500/20 text-orange-300'
                          : 'border-slate-800 bg-slate-950 text-slate-300'
                      }`}
                    >
                      <FlipVertical className="h-3 w-3" />
                      Espelhar V
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => handleApplyAdjustments(false)}
                      className="rounded-md bg-sky-600 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500"
                    >
                      Aplicar quadro
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyAdjustments(true)}
                      className="rounded-md border border-sky-600/70 bg-sky-950/50 px-2 py-1.5 text-[11px] font-medium text-sky-300 hover:bg-sky-900/50"
                    >
                      Em todos ({frames.length})
                    </button>
                  </div>
                </section>

                <section className="space-y-2 border-t border-slate-800 pt-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Gerador Normal Map (Sobel)
                  </h3>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-300">Intensidade</span>
                      <span className="font-mono text-sky-300">{normalStrength.toFixed(1)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={8}
                      step={0.5}
                      value={normalStrength}
                      onChange={(e) => setNormalStrength(Number(e.target.value))}
                      className="h-1 w-full accent-sky-500"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateNormalMap}
                    className="w-full rounded-md border border-indigo-500/70 bg-indigo-950/50 px-2 py-1.5 text-[11px] font-medium text-indigo-200 hover:bg-indigo-900/50"
                  >
                    Converter quadro em Normal Map
                  </button>
                </section>

                <section className="space-y-2 border-t border-slate-800 pt-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Material Valve (.VMT)
                    </h3>
                    <button
                      type="button"
                      onClick={handleCopyVmt}
                      className="inline-flex items-center gap-1 text-[10px] text-amber-400 hover:underline"
                    >
                      {vmtCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {vmtCopied ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={vmtShader}
                      onChange={(e) => setVmtShader(e.target.value as VmtShaderKind)}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[10px]"
                    >
                      <option value="UnlitGeneric">UnlitGeneric</option>
                      <option value="LightmappedGeneric">LightmappedGeneric</option>
                      <option value="VertexLitGeneric">VertexLitGeneric</option>
                      <option value="WorldVertexTransition">WorldVertexTransition</option>
                      <option value="DecalModulate">DecalModulate</option>
                      <option value="Modulate">Modulate</option>
                      <option value="Sprite">Sprite</option>
                      <option value="Cable">Cable</option>
                    </select>
                    <select
                      value={vmtSurfaceProp}
                      onChange={(e) => setVmtSurfaceProp(e.target.value)}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-[10px]"
                      title="$surfaceprop (som e física da superfície)"
                    >
                      {SOURCE_SURFACE_PROPS.map((sp) => (
                        <option key={sp || 'none'} value={sp}>
                          {sp ? sp : 'surfaceprop (nenhum)'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
                      <span>Pasta em {targetGame.modFolder}/materials/</span>
                      <div className="flex flex-wrap gap-1">
                        {targetGame.suggestedFolders.map((dir) => (
                          <button
                            key={dir}
                            type="button"
                            onClick={() => {
                              setVmtFolder(dir);
                              const base = fileName.trim().replace(/\.vtf$/i, '') || 'textura';
                              setVmtPath(normalizeVmtTexturePath(`${dir}/${base}`));
                            }}
                            className={`rounded border px-1 py-0.5 font-mono text-[9px] ${
                              vmtFolder === dir
                                ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                                : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {dir}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={vmtFolder}
                      onChange={(e) => {
                        const f = e.target.value;
                        setVmtFolder(f);
                        const base = fileName.trim().replace(/\.vtf$/i, '') || 'textura';
                        setVmtPath(normalizeVmtTexturePath(`${f}/${base}`));
                      }}
                      placeholder="ex: custom, wzzm, models/custom"
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[10px]"
                    />
                  </div>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">$basetexture (automático)</span>
                    <input
                      type="text"
                      value={vmtPath}
                      onChange={(e) => setVmtPath(e.target.value)}
                      placeholder="pasta/nome_do_arquivo"
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[10px]"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-slate-400">%keywords (busca no Hammer)</span>
                    <input
                      type="text"
                      value={vmtKeywords}
                      onChange={(e) => setVmtKeywords(e.target.value)}
                      placeholder="ex: wzzm,tf2,parede"
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[10px]"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-1 text-[10px]">
                    {(
                      [
                        ['translucent', '$translucent', vmtTranslucent, setVmtTranslucent],
                        ['alphaTest', '$alphatest', vmtAlphaTest, setVmtAlphaTest],
                        ['noCull', '$nocull', vmtNoCull, setVmtNoCull],
                        ['noDecal', '$nodecal', vmtNoDecal, setVmtNoDecal],
                        ['decal', '$decal', vmtDecal, setVmtDecal],
                        ['model', '$model', vmtModel, setVmtModel],
                        ['ignoreZ', '$ignorez', vmtIgnoreZ, setVmtIgnoreZ],
                        ['additive', '$additive', vmtAdditive, setVmtAdditive],
                        ['selfIllum', '$selfillum', vmtSelfIllum, setVmtSelfIllum],
                        ['envMap', '$envmap', vmtEnvMap, setVmtEnvMap],
                        ['phong', '$phong', vmtPhong, setVmtPhong],
                        ['noPortal', '%noportal', vmtNoPortal, setVmtNoPortal],
                      ] as const
                    ).map(([id, label, val, setter]) => (
                      <label key={id} className="flex items-center gap-1 text-slate-300">
                        <input
                          type="checkbox"
                          checked={val}
                          onChange={(e) => setter(e.target.checked)}
                          className="accent-amber-500"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  {vmtAlphaTest && (
                    <label className="block space-y-0.5 text-[10px]">
                      <div className="flex justify-between text-slate-300">
                        <span>$alphatestreference</span>
                        <span className="font-mono text-amber-300">{vmtAlphaTestRef.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={0.95}
                        step={0.05}
                        value={vmtAlphaTestRef}
                        onChange={(e) => setVmtAlphaTestRef(Number(e.target.value))}
                        className="h-1 w-full accent-amber-500"
                      />
                    </label>
                  )}
                  {vmtPhong && (
                    <div className="grid grid-cols-2 gap-1.5 rounded border border-indigo-900/60 bg-indigo-950/20 p-1.5 text-[10px]">
                      <label className="space-y-0.5">
                        <span className="text-slate-400">Exponent</span>
                        <input
                          type="number"
                          min={1}
                          max={150}
                          value={vmtPhongExp}
                          onChange={(e) => setVmtPhongExp(Number(e.target.value) || 20)}
                          className="w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-slate-400">Boost</span>
                        <input
                          type="number"
                          min={0.1}
                          max={20}
                          step={0.1}
                          value={vmtPhongBoost}
                          onChange={(e) => setVmtPhongBoost(Number(e.target.value) || 1)}
                          className="w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono"
                        />
                      </label>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-950/60 px-2 py-1 text-[10px]">
                    <label className="flex items-center gap-1.5 text-slate-300">
                      <input
                        type="checkbox"
                        checked={vmtUseTint}
                        onChange={(e) => setVmtUseTint(e.target.checked)}
                        className="accent-amber-500"
                      />
                      $color2 (tint)
                    </label>
                    <input
                      type="color"
                      value={vmtTintHex}
                      onChange={(e) => {
                        setVmtTintHex(e.target.value);
                        setVmtUseTint(true);
                      }}
                      className="h-5 w-8 cursor-pointer rounded border border-slate-700 bg-transparent"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 rounded border border-slate-800 bg-slate-950/60 p-1.5 text-[10px]">
                    <label className="space-y-0.5">
                      <span className="text-slate-400">Scroll rate</span>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        step={0.1}
                        value={vmtScrollRate}
                        onChange={(e) => setVmtScrollRate(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-slate-400">Scroll ângulo (°)</span>
                      <input
                        type="number"
                        min={0}
                        max={360}
                        value={vmtScrollAngle}
                        onChange={(e) => setVmtScrollAngle(Math.max(0, Math.min(360, Number(e.target.value) || 0)))}
                        className="w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono"
                      />
                    </label>
                  </div>
                  <label className="flex items-center gap-1.5 rounded border border-indigo-800/70 bg-indigo-950/30 px-2 py-1 text-[10px] text-indigo-200">
                    <input
                      type="checkbox"
                      checked={includePairedNormal}
                      onChange={(e) => setIncludePairedNormal(e.target.checked)}
                      className="accent-indigo-500"
                    />
                    Incluir Normal Map (_normal.vtf) no .ZIP + $bumpmap
                  </label>
                  {frames.length > 1 && (
                    <label className="flex items-center gap-1.5 rounded border border-sky-800/70 bg-sky-950/30 px-2 py-1 text-[10px] text-sky-200">
                      <input
                        type="checkbox"
                        checked={vmtAnimatedProxy}
                        onChange={(e) => setVmtAnimatedProxy(e.target.checked)}
                        className="accent-sky-500"
                      />
                      Incluir proxy AnimatedTexture ({animatedFps} FPS)
                    </label>
                  )}
                  <pre className="overflow-x-auto rounded border border-slate-800 bg-slate-950 p-2 font-mono text-[10px] text-amber-200/90">
                    {vmtPreview}
                  </pre>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadVmt}
                      className="inline-flex items-center justify-center gap-1 rounded-md border border-amber-600/70 bg-amber-950/40 px-2 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-900/40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      .VMT
                    </button>
                    <button
                      type="button"
                      onClick={handleExportZipBundle}
                      className="inline-flex items-center justify-center gap-1 rounded-md bg-sky-600 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      ZIP {targetGame.shortName}
                    </button>
                  </div>
                </section>
              </>
            )}

            {/* DIAGNOSTICS & MULTI-GAME SOURCE VALIDATOR TAB */}
            {inspectorTab === 'diagnose' && (
              <>
                <section className="space-y-2">
                  <label className="block space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Jogo Alvo (Source Engine)
                    </span>
                    <select
                      value={targetGameId}
                      onChange={(e) => handleSelectGameProfile(e.target.value as SourceGameId)}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-[11px] text-sky-200"
                    >
                      {SOURCE_GAME_PROFILES.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name} — v{g.recommendedVersion}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="rounded-md border border-slate-800 bg-slate-950/80 p-2.5 text-[10px]">
                    <div className="font-semibold text-orange-400">
                      Destino — {targetGame.name}
                    </div>
                    <div className="mt-1 break-all font-mono text-sky-300">
                      {targetGame.installPathHint}{normalizeVmtTexturePath(vmtPath)}.vtf
                    </div>
                    <div className="break-all font-mono text-amber-300">
                      {targetGame.installPathHint}{normalizeVmtTexturePath(vmtPath)}.vmt
                    </div>
                    {targetGame.addonFormat !== 'none' && (
                      <div className="mt-1 text-emerald-300">
                        + {targetGame.addonFormat === 'gmod-json' ? 'addon.json' : 'addoninfo.txt'} incluído no .ZIP
                      </div>
                    )}
                    <p className="mt-1.5 text-slate-400">{targetGame.notes}</p>
                  </div>

                  <button
                    type="button"
                    onClick={handleAutoFixForTf2}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow hover:bg-emerald-500"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Auto-corrigir para {targetGame.shortName}
                  </button>
                </section>

                <section className="space-y-1.5 border-t border-slate-800 pt-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Checklist ({diagnostics.length})
                  </h3>
                  {diagnostics.map((issue) => (
                    <div
                      key={issue.id}
                      className={`rounded-md border p-2 text-[10px] ${
                        issue.severity === 'error'
                          ? 'border-red-800/80 bg-red-950/40 text-red-200'
                          : issue.severity === 'warn'
                          ? 'border-amber-800/80 bg-amber-950/35 text-amber-200'
                          : 'border-emerald-800/80 bg-emerald-950/35 text-emerald-200'
                      }`}
                    >
                      <div className="font-semibold">{issue.title}</div>
                      <div className="mt-0.5 opacity-90">{issue.detail}</div>
                    </div>
                  ))}
                </section>

                <section className="space-y-1.5 border-t border-slate-800 pt-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Análise do Canal Alfa
                  </h3>
                  <div className="rounded border border-slate-800 bg-slate-950 p-2 font-mono text-[10px] text-slate-300">
                    <div>
                      Tipo:{' '}
                      <strong className="text-sky-300">
                        {activeAlphaStats.mode === 'opaque'
                          ? 'Opaca (sem alfa)'
                          : activeAlphaStats.mode === 'binary'
                          ? 'Recorte 1-bit'
                          : 'Suave (8-bit)'}
                      </strong>
                    </div>
                    <div>
                      Transparentes: {activeAlphaStats.transparentPixels.toLocaleString('pt-BR')} px
                    </div>
                    <div>
                      Semitransparentes: {activeAlphaStats.partialPixels.toLocaleString('pt-BR')} px
                    </div>
                  </div>
                </section>

                <section className="space-y-1.5 border-t border-slate-800 pt-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Proteções Anti-Defeito na Exportação
                  </h3>
                  <label className="flex cursor-pointer items-start gap-2 rounded border border-slate-800 bg-slate-950/80 p-2 text-[10px] text-slate-200 hover:border-slate-700">
                    <input
                      type="checkbox"
                      checked={bleedAlpha}
                      onChange={(e) => setBleedAlpha(e.target.checked)}
                      className="mt-0.5 accent-emerald-500"
                    />
                    <span>
                      <strong className="text-emerald-300">Sangrar cores no alfa</strong>
                      <span className="block text-slate-400">
                        Preenche pixels transparentes (α=0) com a cor das bordas para evitar halos pretos/brancos no jogo.
                      </span>
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2 rounded border border-slate-800 bg-slate-950/80 p-2 text-[10px] text-slate-200 hover:border-slate-700">
                    <input
                      type="checkbox"
                      checked={normalizeNormalMips}
                      onChange={(e) => setNormalizeNormalMips(e.target.checked)}
                      className="mt-0.5 accent-emerald-500"
                    />
                    <span>
                      <strong className="text-sky-300">Renormalizar mipmaps de Normal Map</strong>
                      <span className="block text-slate-400">
                        Mantém os vetores RGB com comprimento unitário em mipmaps menores quando a flag NORMAL está ativa.
                      </span>
                    </span>
                  </label>
                </section>

                <section className="space-y-1.5 border-t border-slate-800 pt-3">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Inspetor Binário & Qualidade (Round-Trip)
                  </h3>
                  {verifiedRoundTrip?.decoded ? (
                    <div
                      className={`space-y-1.5 rounded border bg-slate-950 p-2 font-mono text-[10px] ${
                        verifiedRoundTrip.ok ? 'border-emerald-800/60' : 'border-red-800/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-semibold ${
                            verifiedRoundTrip.ok ? 'text-emerald-400' : 'text-red-300'
                          }`}
                        >
                          {verifiedRoundTrip.ok
                            ? `OK — VTF v${verifiedRoundTrip.decoded.header.versionString} íntegro`
                            : 'ERRO na verificação binária'}
                        </span>
                        {verifiedRoundTrip.metrics && (
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                              QUALITY_RATING_META[verifiedRoundTrip.metrics.rating].cls
                            }`}
                          >
                            {QUALITY_RATING_META[verifiedRoundTrip.metrics.rating].label}
                          </span>
                        )}
                      </div>
                      {verifiedRoundTrip.metrics && (
                        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 rounded bg-slate-900/80 p-1.5 text-[9.5px] text-slate-200">
                          <span>
                            PSNR:{' '}
                            <strong className="text-sky-300">
                              {Number.isFinite(verifiedRoundTrip.metrics.psnrDb)
                                ? `${verifiedRoundTrip.metrics.psnrDb.toFixed(1)} dB`
                                : '∞ (Sem perda)'}
                            </strong>
                          </span>
                          <span>
                            RMSE: <strong>{verifiedRoundTrip.metrics.rmseRgb.toFixed(2)}</strong>
                          </span>
                          <span>
                            Máx RGB: <strong>{verifiedRoundTrip.metrics.maxChannelError}</strong>
                          </span>
                          <span>
                            Máx Alfa: <strong>{verifiedRoundTrip.metrics.maxAlphaError}</strong>
                          </span>
                        </div>
                      )}
                      {verifiedRoundTrip.verification?.errors.map((errText, idx) => (
                        <div key={idx} className="rounded bg-red-950/60 p-1.5 text-[9.5px] text-red-200">
                          {errText}
                        </div>
                      ))}
                      {verifiedRoundTrip.verification?.warnings.map((warnText, idx) => (
                        <div key={idx} className="rounded bg-amber-950/50 p-1.5 text-[9.5px] text-amber-200">
                          {warnText}
                        </div>
                      ))}
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-slate-300">
                        <span>headerSize: {verifiedRoundTrip.decoded.header.headerSize} B</span>
                        <span>bytes: {formatVtfBytes(verifiedRoundTrip.bytes.byteLength)}</span>
                        <span>
                          size: {verifiedRoundTrip.decoded.header.width}×
                          {verifiedRoundTrip.decoded.header.height}
                        </span>
                        <span>mips: {verifiedRoundTrip.decoded.header.mipmapCount}</span>
                        <span>
                          fmt: {getVtfFormatLabel(verifiedRoundTrip.decoded.header.highResFormat)}
                        </span>
                        <span>
                          lowRes: {verifiedRoundTrip.decoded.header.lowResWidth}×
                          {verifiedRoundTrip.decoded.header.lowResHeight}
                        </span>
                      </div>
                      <div className="break-all rounded bg-slate-900 p-1.5 text-[9px] text-slate-400">
                        {verifiedRoundTrip.headerHex}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded border border-red-800/70 bg-red-950/40 p-2 text-[10px] text-red-200">
                      {verifiedRoundTrip?.error ?? 'Aguardando verificação binária…'}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleExportZipBundle}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Baixar Pacote {targetGame.shortName} (.ZIP)
                  </button>
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default VtfEditorWindow;
