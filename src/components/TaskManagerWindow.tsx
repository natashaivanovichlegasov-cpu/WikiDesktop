import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  getPromptwLogCount,
  logPromptwAction,
  PROMPTW_DISPLAY_NAME,
  PROMPTW_PID,
} from '../lib/promptwLogger';
import {
  Activity,
  Cpu,
  HardDrive,
  Search,
  Square,
  Minus,
  Maximize2,
  XCircle,
  Layers,
  Minimize2,
  RefreshCw,
  Pause,
  Play,
  BookA,
  Box,
  DraftingCompass,
  StickyNote,
  SlidersHorizontal,
  Flame,
  Hammer,
  Radio,
  BookOpen,
  Compass,
  History,
  Users,
  Code2,
  Image as ImageIcon,
  Newspaper,
  Library,
  Settings,
  FilePlus,
  Database,
  FolderOpen,
  Info,
  ShieldCheck,
  ShieldAlert,
  ArrowUpDown,
  Music,
  FileText,
  Calculator,
  FileSpreadsheet,
  Presentation,
  Shapes,
  Sigma,
  Terminal,
  Gamepad2,
  Clapperboard,
} from 'lucide-react';
import type {
  AppNotification,
  DesktopWindowState,
  ExtensionApp,
  RecentChange,
  WikiImageAsset,
  WikiPage,
  WikiTemplate,
  WindowKind,
} from '../types/wiki';

interface ChromePerformanceMemory {
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
}

interface TaskManagerWindowProps {
  windows: DesktopWindowState[];
  activeWindowId: string | null;
  pages: WikiPage[];
  drafts: WikiPage[];
  extensions: ExtensionApp[];
  templates: WikiTemplate[];
  wikiImages: WikiImageAsset[];
  recentChanges: RecentChange[];
  notifications: AppNotification[];
  onFocusWindow: (id: string) => void;
  onMinimizeWindow: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onCloseWindow: (id: string) => void;
  onCascadeWindows: () => void;
  onMinimizeAll: () => void;
  onRestoreAll: () => void;
}

type TmTab = 'processes' | 'performance' | 'details';
type SortKey = 'name' | 'status' | 'memory' | 'dom' | 'uptime';
type RefreshMs = 500 | 1000 | 2000 | 0;

interface BackgroundProcessStat {
  id: string;
  name: string;
  category: string;
  count: number;
  bytes: number;
  status: string;
}

interface WindowSample {
  domNodes: number;
  bytes: number;
  sharePct: number;
}

const HISTORY_LEN = 60;

const WINDOW_KIND_LABELS: Record<WindowKind, string> = {
  wiki: 'Navegador Wiki',
  explorer: 'Índice & Categorias',
  recent: 'Mudanças Recentes',
  contributors: 'Contribuidores',
  sandbox: 'Laboratório Wikitext',
  paint: 'Editor de Imagens',
  gimp: 'Editor de Imagem (GIMP)',
  midi: 'Editor MIDI',
  docs: 'LibreOffice Writer',
  sheets: 'LibreOffice Calc',
  impress: 'LibreOffice Impress',
  draw: 'LibreOffice Draw',
  math: 'LibreOffice Math',
  calculator: 'Calculadora',
  news: 'Importador de Notícias',
  repos: 'Explorador Científico',
  settings: 'Configurações',
  newpage: 'Nova Página',
  dbbrowser: 'Banco Firebase',
  filebrowser: 'Explorador de Arquivos',
  properties: 'Propriedades',
  privacy: 'Privacidade & LGPD',
  usermgmt: 'Administração',
  taskmanager: 'Gerenciador de Tarefas',
  console: 'Console da Wiki',
  sourcegame: 'Source Engine (HL2)',
  alphaPlayerV1: 'Alpha Player V1.007474 (Vídeos)',
  dictionary: 'Dicionário (Português)',
  cad: 'CAD Studio (DWG / DXF)',
  inventor3d: 'CAD WAZ (Paramétrico 3D)',
  ytlive: 'livrewww V0.1 (Beta)',
  notepad: 'Bloco de Notas',
  appearance: 'Personalização & Aparência',
  vtf: 'Editor de Imagens VTF',
  bspsrc: 'BSPSRC (Descompilador BSP)',
};

const WINDOW_BASE_WEIGHT_MB: Record<WindowKind, number> = {
  paint: 10.5,
  gimp: 14.2,
  midi: 9.8,
  docs: 8.6,
  sheets: 10.2,
  impress: 8.4,
  draw: 7.8,
  math: 4.5,
  calculator: 2.8,
  repos: 7.2,
  wiki: 6.4,
  news: 5.8,
  usermgmt: 5.5,
  filebrowser: 4.8,
  newpage: 5.2,
  sandbox: 4.2,
  privacy: 3.1,
  explorer: 3.2,
  dbbrowser: 3.8,
  recent: 2.6,
  contributors: 2.4,
  settings: 2.5,
  properties: 1.9,
  taskmanager: 3.0,
  console: 3.2,
  sourcegame: 24.5,
  alphaPlayerV1: 19.5,
  dictionary: 3.6,
  cad: 21.0,
  inventor3d: 26.0,
  ytlive: 22.0,
  notepad: 2.9,
  appearance: 3.1,
  vtf: 9.5,
  bspsrc: 11.0,
};

function renderWindowKindIcon(kind: WindowKind) {
  switch (kind) {
    case 'wiki':
      return <BookOpen className="h-3.5 w-3.5 text-sky-500" />;
    case 'explorer':
      return <Compass className="h-3.5 w-3.5 text-indigo-500" />;
    case 'recent':
      return <History className="h-3.5 w-3.5 text-emerald-500" />;
    case 'contributors':
      return <Users className="h-3.5 w-3.5 text-slate-500" />;
    case 'sandbox':
      return <Code2 className="h-3.5 w-3.5 text-cyan-500" />;
    case 'paint':
      return <ImageIcon className="h-3.5 w-3.5 text-sky-400" />;
    case 'gimp':
      return <Layers className="h-3.5 w-3.5 text-violet-400" />;
    case 'midi':
      return <Music className="h-3.5 w-3.5 text-emerald-500" />;
    case 'docs':
      return <FileText className="h-3.5 w-3.5 text-blue-500" />;
    case 'sheets':
      return <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />;
    case 'impress':
      return <Presentation className="h-3.5 w-3.5 text-orange-500" />;
    case 'draw':
      return <Shapes className="h-3.5 w-3.5 text-amber-500" />;
    case 'math':
      return <Sigma className="h-3.5 w-3.5 text-rose-500" />;
    case 'sourcegame':
      return <Gamepad2 className="h-3.5 w-3.5 text-amber-500" />;
    case 'alphaPlayerV1':
      return <Clapperboard className="h-3.5 w-3.5 text-violet-500" />;
    case 'dictionary':
      return <BookA className="h-3.5 w-3.5 text-amber-500" />;
    case 'notepad':
      return <StickyNote className="h-3.5 w-3.5 text-amber-500" />;
    case 'appearance':
      return <SlidersHorizontal className="h-3.5 w-3.5 text-sky-500" />;
    case 'vtf':
      return <Flame className="h-3.5 w-3.5 text-orange-500" />;
    case 'bspsrc':
      return <Hammer className="h-3.5 w-3.5 text-amber-500" />;
    case 'cad':
      return <DraftingCompass className="h-3.5 w-3.5 text-sky-500" />;
    case 'inventor3d':
      return <Box className="h-3.5 w-3.5 text-amber-500" />;
    case 'ytlive':
      return <Radio className="h-3.5 w-3.5 text-red-500" />;
    case 'calculator':
      return <Calculator className="h-3.5 w-3.5 text-sky-500" />;
    case 'news':
      return <Newspaper className="h-3.5 w-3.5 text-rose-500" />;
    case 'repos':
      return <Library className="h-3.5 w-3.5 text-indigo-400" />;
    case 'settings':
      return <Settings className="h-3.5 w-3.5 text-slate-500" />;
    case 'newpage':
      return <FilePlus className="h-3.5 w-3.5 text-emerald-500" />;
    case 'dbbrowser':
      return <Database className="h-3.5 w-3.5 text-sky-500" />;
    case 'filebrowser':
      return <FolderOpen className="h-3.5 w-3.5 text-amber-500" />;
    case 'properties':
      return <Info className="h-3.5 w-3.5 text-sky-500" />;
    case 'privacy':
      return <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />;
    case 'usermgmt':
      return <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />;
    case 'taskmanager':
      return <Activity className="h-3.5 w-3.5 text-sky-500" />;
    case 'console':
      return <Terminal className="h-3.5 w-3.5 text-emerald-500" />;
  }
}

function estimateJsonBytes(data: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(data)).length;
  } catch {
    return 0;
  }
}

function measureLocalStorage(): { keys: number; bytes: number } {
  try {
    const encoder = new TextEncoder();
    let bytes = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i) ?? '';
      const v = window.localStorage.getItem(k) ?? '';
      bytes += encoder.encode(k).length + encoder.encode(v).length;
    }
    return { keys: window.localStorage.length, bytes };
  } catch {
    return { keys: 0, bytes: 0 };
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function formatMb(bytes: number): string {
  const mb = Math.max(0, bytes / (1024 * 1024));
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}

function formatUptime(openedAt: number, now: number): string {
  const sec = Math.max(0, Math.floor((now - openedAt) / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (min < 60) return `${min}m ${String(remSec).padStart(2, '0')}s`;
  const hrs = Math.floor(min / 60);
  return `${hrs}h ${String(min % 60).padStart(2, '0')}m`;
}

function memoryHeatClass(pct: number, bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (pct >= 28 || mb >= 40) {
    return 'bg-rose-500/20 text-rose-900 dark:bg-rose-500/25 dark:text-rose-200';
  }
  if (pct >= 14 || mb >= 18) {
    return 'bg-amber-500/20 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200';
  }
  if (pct >= 5 || mb >= 4) {
    return 'bg-sky-500/15 text-sky-950 dark:bg-sky-500/15 dark:text-sky-200';
  }
  return 'text-slate-700 dark:text-slate-300';
}

function SparklineChart({
  values,
  maxValue,
  stroke,
  fill,
  label,
}: {
  values: number[];
  maxValue: number;
  stroke: string;
  fill: string;
  label: string;
}) {
  const w = 320;
  const h = 96;
  const safeMax = Math.max(1, maxValue);
  const padded =
    values.length >= HISTORY_LEN
      ? values.slice(-HISTORY_LEN)
      : [...Array<number>(HISTORY_LEN - values.length).fill(values[0] ?? 0), ...values];

  const points = padded.map((v, i) => {
    const x = (i / (HISTORY_LEN - 1)) * w;
    const clamped = Math.max(0, Math.min(safeMax, v));
    const y = h - (clamped / safeMax) * (h - 6) - 3;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const polyline = points.join(' ');
  const area = `0,${h} ${polyline} ${w},${h}`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      className="h-28 w-full rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
    >
      <g stroke="currentColor" className="text-slate-200/80 dark:text-slate-800/90" strokeWidth="1">
        <line x1="0" y1={h * 0.25} x2={w} y2={h * 0.25} />
        <line x1="0" y1={h * 0.5} x2={w} y2={h * 0.5} />
        <line x1="0" y1={h * 0.75} x2={w} y2={h * 0.75} />
        <line x1={w * 0.25} y1="0" x2={w * 0.25} y2={h} />
        <line x1={w * 0.5} y1="0" x2={w * 0.5} y2={h} />
        <line x1={w * 0.75} y1="0" x2={w * 0.75} y2={h} />
      </g>
      <polygon points={area} fill={fill} />
      <polyline points={polyline} fill="none" stroke={stroke} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function TaskManagerWindow({
  windows,
  activeWindowId,
  pages,
  drafts,
  extensions,
  templates,
  wikiImages,
  recentChanges,
  notifications,
  onFocusWindow,
  onMinimizeWindow,
  onToggleMaximize,
  onCloseWindow,
  onCascadeWindows,
  onMinimizeAll,
  onRestoreAll,
}: TaskManagerWindowProps) {
  const [tab, setTab] = useState<TmTab>('processes');
  const [filter, setFilter] = useState('');
  const [selectedWinId, setSelectedWinId] = useState<string | null>(null);
  const [protectedNotice, setProtectedNotice] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('memory');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [refreshMs, setRefreshMs] = useState<RefreshMs>(1000);
  const [now, setNow] = useState(() => Date.now());

  // Track first-seen timestamps for windows without explicit openedAt
  const openedAtRef = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    const alive = new Set<string>();
    const ts = Date.now();
    for (const w of windows) {
      alive.add(w.id);
      if (!openedAtRef.current.has(w.id)) {
        openedAtRef.current.set(w.id, w.openedAt ?? ts);
      }
    }
    for (const k of Array.from(openedAtRef.current.keys())) {
      if (!alive.has(k)) openedAtRef.current.delete(k);
    }
  }, [windows]);

  // Memoize real UTF-8 byte sizes of loaded Firestore datasets
  const backgroundStats = useMemo<BackgroundProcessStat[]>(
    () => [
      {
        id: 'bg-pages',
        name: 'Acervo Wiki (páginas publicadas)',
        category: 'Cache Firestore',
        count: pages.length,
        bytes: estimateJsonBytes(pages),
        status: 'Sincronizado',
      },
      {
        id: 'bg-drafts',
        name: 'Rascunhos locais do usuário',
        category: 'Cache Firestore',
        count: drafts.length,
        bytes: estimateJsonBytes(drafts),
        status: 'Em memória',
      },
      {
        id: 'bg-extensions',
        name: 'Extensões do sistema OS',
        category: 'Núcleo do Desktop',
        count: extensions.length,
        bytes: estimateJsonBytes(extensions),
        status: 'Ativo',
      },
      {
        id: 'bg-templates',
        name: 'Catálogo de predefinições',
        category: 'Editor Wiki',
        count: templates.length,
        bytes: estimateJsonBytes(templates),
        status: 'Ativo',
      },
      {
        id: 'bg-images',
        name: 'Biblioteca de imagens JSON',
        category: 'Mídia & Paint',
        count: wikiImages.length,
        bytes: estimateJsonBytes(wikiImages),
        status: 'Ativo',
      },
      {
        id: 'bg-changes',
        name: 'Log de mudanças recentes',
        category: 'Auditoria',
        count: recentChanges.length,
        bytes: estimateJsonBytes(recentChanges),
        status: 'Em memória',
      },
      {
        id: 'bg-notifs',
        name: 'Serviço de notificações',
        category: 'Núcleo do Desktop',
        count: notifications.length,
        bytes: estimateJsonBytes(notifications),
        status: 'Ativo',
      },
      {
        id: 'bg-promptw',
        name: `${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID}) — Daemon de Logs`,
        category: 'Sistema (Protegido)',
        count: getPromptwLogCount(),
        bytes: Math.max(4096, getPromptwLogCount() * 240),
        status: 'Protegido · Oculto',
      },
    ],
    [pages, drafts, extensions, templates, wikiImages, recentChanges, notifications, now]
  );

  const totalDataBytes = useMemo(
    () => backgroundStats.reduce((sum, s) => sum + s.bytes, 0),
    [backgroundStats]
  );

  const [memHistory, setMemHistory] = useState<number[]>([]);
  const [domHistory, setDomHistory] = useState<number[]>([]);
  const [fpsHistory, setFpsHistory] = useState<number[]>([]);
  const [currentFps, setCurrentFps] = useState<number>(60);
  const [heapUsed, setHeapUsed] = useState<number>(0);
  const [heapTotal, setHeapTotal] = useState<number>(0);
  const [heapLimit, setHeapLimit] = useState<number>(0);
  const [hasRealHeap, setHasRealHeap] = useState<boolean>(false);
  const [totalDomNodes, setTotalDomNodes] = useState<number>(0);
  const [storageStat, setStorageStat] = useState(() => measureLocalStorage());
  const [windowSamples, setWindowSamples] = useState<Record<string, WindowSample>>({});

  const windowsRef = useRef(windows);
  windowsRef.current = windows;
  const totalDataBytesRef = useRef(totalDataBytes);
  totalDataBytesRef.current = totalDataBytes;
  const fpsCounterRef = useRef<{ frames: number; lastTs: number; fps: number }>({
    frames: 0,
    lastTs: performance.now(),
    fps: 60,
  });

  // Lightweight FPS sampler via requestAnimationFrame
  useEffect(() => {
    if (refreshMs === 0) return;
    let rafId = 0;
    const tick = (ts: number) => {
      const st = fpsCounterRef.current;
      st.frames += 1;
      const elapsed = ts - st.lastTs;
      if (elapsed >= 500) {
        st.fps = Math.min(144, Math.round((st.frames * 1000) / elapsed));
        st.frames = 0;
        st.lastTs = ts;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [refreshMs]);

  const sampleMetrics = () => {
    const perfWithMem = performance as Performance & { memory?: ChromePerformanceMemory };
    const mem = perfWithMem.memory;
    const domTotal = document.querySelectorAll('*').length;
    const ls = measureLocalStorage();
    const curWindows = windowsRef.current;
    const dataBytes = totalDataBytesRef.current;

    const perWinDom: Record<string, number> = {};
    const perWinWeight: Record<string, number> = {};
    let totalWeight = 0;

    for (const w of curWindows) {
      let nodes = 0;
      if (!w.minimized) {
        const el = document.querySelector(`[data-window-id="${w.id}"]`);
        nodes = el ? el.querySelectorAll('*').length + 1 : 0;
      }
      perWinDom[w.id] = nodes;
      const baseMb = WINDOW_BASE_WEIGHT_MB[w.kind] ?? 3.0;
      // Minimized windows drop live DOM nodes and hold reduced JS state in memory
      const weightBytes = (w.minimized ? baseMb * 0.35 : baseMb) * 1024 * 1024 + nodes * 2400;
      perWinWeight[w.id] = weightBytes;
      totalWeight += weightBytes;
    }

    const shellOverheadBytes = Math.max(2 * 1024 * 1024, dataBytes * 2.2 + domTotal * 600);
    const estTotalBytes = totalWeight + shellOverheadBytes;

    const realHeapOk = Boolean(mem && mem.usedJSHeapSize > 0 && mem.jsHeapSizeLimit > 0);
    const usedBytes = realHeapOk ? mem!.usedJSHeapSize : estTotalBytes;
    const allocatedBytes = realHeapOk ? mem!.totalJSHeapSize : Math.max(usedBytes * 1.25, 64 * 1024 * 1024);
    const limitBytes = realHeapOk ? mem!.jsHeapSizeLimit : Math.max(usedBytes * 4, 256 * 1024 * 1024);

    // Scale per-window memory proportionally to actual heap when real heap is available
    const denom = Math.max(1, realHeapOk ? totalWeight + dataBytes : estTotalBytes);
    const nextSamples: Record<string, WindowSample> = {};
    for (const w of curWindows) {
      const share = perWinWeight[w.id] / denom;
      nextSamples[w.id] = {
        domNodes: perWinDom[w.id],
        bytes: realHeapOk ? usedBytes * share : perWinWeight[w.id],
        sharePct: Math.min(100, share * 100),
      };
    }

    const usedMb = usedBytes / (1024 * 1024);
    const fps = fpsCounterRef.current.fps;

    setNow(Date.now());
    setHasRealHeap(realHeapOk);
    setHeapUsed(usedBytes);
    setHeapTotal(allocatedBytes);
    setHeapLimit(limitBytes);
    setTotalDomNodes(domTotal);
    setStorageStat(ls);
    setWindowSamples(nextSamples);
    setCurrentFps(fps);
    setMemHistory((prev) => [...prev.slice(-(HISTORY_LEN - 1)), usedMb]);
    setDomHistory((prev) => [...prev.slice(-(HISTORY_LEN - 1)), domTotal]);
    setFpsHistory((prev) => [...prev.slice(-(HISTORY_LEN - 1)), fps]);
  };

  useEffect(() => {
    sampleMetrics();
    if (refreshMs === 0) return;
    const timer = window.setInterval(sampleMetrics, refreshMs);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshMs, windows.length]);

  const toggleSort = (key: SortKey) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'status' ? 'asc' : 'desc');
    } else {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    }
  };

  const windowRows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const rows = windows.map((w) => {
      const sample = windowSamples[w.id] ?? { domNodes: 0, bytes: 0, sharePct: 0 };
      const statusLabel = w.minimized
        ? 'Minimizado'
        : activeWindowId === w.id
          ? 'Em foco'
          : 'Em execução';
      const openedAt = openedAtRef.current.get(w.id) ?? w.openedAt ?? now;
      return {
        win: w,
        kindLabel: WINDOW_KIND_LABELS[w.kind] || w.kind,
        statusLabel,
        domNodes: sample.domNodes,
        bytes: sample.bytes,
        sharePct: sample.sharePct,
        openedAt,
        uptimeMs: Math.max(0, now - openedAt),
      };
    });

    const filtered = q
      ? rows.filter(
          (r) =>
            r.win.title.toLowerCase().includes(q) ||
            r.kindLabel.toLowerCase().includes(q) ||
            r.statusLabel.toLowerCase().includes(q)
        )
      : rows;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.win.title.localeCompare(b.win.title, 'pt-BR');
      else if (sortKey === 'status') cmp = a.statusLabel.localeCompare(b.statusLabel, 'pt-BR');
      else if (sortKey === 'dom') cmp = a.domNodes - b.domNodes;
      else if (sortKey === 'uptime') cmp = a.uptimeMs - b.uptimeMs;
      else cmp = a.bytes - b.bytes;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [windows, windowSamples, activeWindowId, filter, sortKey, sortDir, now]);

  const filteredBgStats = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return backgroundStats;
    return backgroundStats.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
    );
  }, [backgroundStats, filter]);

  const selectedWin = windows.find((w) => w.id === selectedWinId) ?? null;
  const minimizedCount = windows.filter((w) => w.minimized).length;
  const heapPct = heapLimit > 0 ? Math.min(100, Math.round((heapUsed / heapLimit) * 100)) : 0;
  const heapTotalPct =
    heapTotal > 0 ? Math.min(100, Math.round((heapUsed / heapTotal) * 100)) : 0;

  const deviceInfo = useMemo(() => {
    const nav = navigator as Navigator & { deviceMemory?: number };
    return {
      cores: nav.hardwareConcurrency || null,
      deviceRamGb: nav.deviceMemory || null,
      viewport: `${window.innerWidth} × ${window.innerHeight}`,
      platform: nav.platform || 'Navegador Web',
    };
  }, []);

  const navBtn = (id: TmTab, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
        tab === id
          ? 'bg-sky-600/15 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200'
          : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100'
      }`}
    >
      {icon}
      <span className="hidden truncate sm:inline">{label}</span>
    </button>
  );

  const sortHeader = (key: SortKey, label: string, align: 'left' | 'right' = 'left') => (
    <button
      type="button"
      onClick={() => toggleSort(key)}
      className={`inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-sky-300 ${
        align === 'right' ? 'justify-end' : 'justify-start'
      }`}
    >
      <span>{label}</span>
      <ArrowUpDown
        className={`h-3 w-3 shrink-0 ${
          sortKey === key ? 'text-sky-600 dark:text-sky-400' : 'opacity-35'
        }`}
      />
    </button>
  );

  return (
    <div className="flex h-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Windows 11 Task Manager Left Sidebar */}
      <aside className="flex w-12 shrink-0 flex-col gap-1 border-r border-slate-200 bg-slate-100/90 p-1.5 sm:w-44 sm:p-2 dark:border-slate-800 dark:bg-slate-900/80">
        {navBtn('processes', 'Processos', <Layers className="h-4 w-4 shrink-0" />)}
        {navBtn('performance', 'Desempenho', <Cpu className="h-4 w-4 shrink-0" />)}
        {navBtn('details', 'Dados em memória', <HardDrive className="h-4 w-4 shrink-0" />)}

        <div className="mt-auto hidden space-y-1.5 border-t border-slate-200 pt-2.5 text-[10px] text-slate-500 sm:block dark:border-slate-800 dark:text-slate-400">
          <div className="flex items-center justify-between px-1">
            <span>Memória</span>
            <span className="font-mono-wiki font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              {formatMb(heapUsed)}
            </span>
          </div>
          <div className="flex items-center justify-between px-1">
            <span>Janelas</span>
            <span className="font-mono-wiki font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              {windows.length}
            </span>
          </div>
          <div className="flex items-center justify-between px-1">
            <span>FPS</span>
            <span className="font-mono-wiki font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              {currentFps}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight">
              {tab === 'processes'
                ? 'Processos e Janelas Abertas'
                : tab === 'performance'
                  ? 'Desempenho do Sistema'
                  : 'Dados Residentes em Memória'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {hasRealHeap
                ? `Heap JS real (${formatMb(heapUsed)} de ${formatMb(heapLimit)} · ${heapPct}%)`
                : `Estimativa baseada em DOM e dados carregados (${formatMb(heapUsed)})`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {tab === 'processes' && (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filtrar processos..."
                  className="w-40 rounded-lg border border-slate-200 bg-slate-50 py-1 pr-2 pl-8 text-xs placeholder:text-slate-400 focus:border-sky-500 focus:outline-none sm:w-48 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            )}

            <select
              aria-label="Velocidade de atualização"
              value={refreshMs}
              onChange={(e) => setRefreshMs(Number(e.target.value) as RefreshMs)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
            >
              <option value={500}>Rápido (0,5s)</option>
              <option value={1000}>Normal (1s)</option>
              <option value={2000}>Lento (2s)</option>
              <option value={0}>Pausado</option>
            </select>

            <button
              type="button"
              title={refreshMs === 0 ? 'Retomar monitoramento' : 'Pausar'}
              onClick={() => setRefreshMs((cur) => (cur === 0 ? 1000 : 0))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-200/80 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {refreshMs === 0 ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              title="Atualizar leitura agora"
              onClick={sampleMetrics}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-200/80 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {tab === 'processes' && (
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100/95 text-[11px] font-semibold text-slate-600 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-300">
                    <tr>
                      <th className="px-3.5 py-2">{sortHeader('name', 'Nome')}</th>
                      <th className="px-2.5 py-2">{sortHeader('status', 'Status')}</th>
                      <th className="px-2.5 py-2 text-right">
                        {sortHeader('memory', hasRealHeap ? 'Memória (Heap)' : 'Memória (Est.)', 'right')}
                      </th>
                      <th className="hidden px-2.5 py-2 text-right sm:table-cell">
                        {sortHeader('dom', 'Nós DOM', 'right')}
                      </th>
                      <th className="hidden px-2.5 py-2 text-right md:table-cell">
                        {sortHeader('uptime', 'Tempo ativo', 'right')}
                      </th>
                      <th className="hidden px-3 py-2 text-right lg:table-cell">Dimensões</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                    {/* Group: Aplicativos / Janelas abertas */}
                    <tr className="bg-slate-50/90 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                      <td colSpan={6} className="px-3.5 py-1.5">
                        Aplicativos — Janelas abertas ({windowRows.length})
                      </td>
                    </tr>
                    {windowRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3.5 py-4 text-center text-slate-500">
                          Nenhuma janela aberta corresponde ao filtro.
                        </td>
                      </tr>
                    ) : (
                      windowRows.map((row) => {
                        const isSelected = selectedWinId === row.win.id;
                        return (
                          <tr
                            key={row.win.id}
                            onClick={() => setSelectedWinId(row.win.id)}
                            onDoubleClick={() => onFocusWindow(row.win.id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-sky-500/15 dark:bg-sky-500/20'
                                : 'hover:bg-slate-100/80 dark:hover:bg-slate-900/60'
                            }`}
                          >
                            <td className="max-w-[260px] px-3.5 py-2">
                              <div className="flex items-center gap-2">
                                <span className="shrink-0">{renderWindowKindIcon(row.win.kind)}</span>
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                                    {row.win.title}
                                  </p>
                                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                                    {row.kindLabel}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-2.5 py-2 text-[11px]">
                              <span
                                className={
                                  row.win.minimized
                                    ? 'text-slate-400'
                                    : activeWindowId === row.win.id
                                      ? 'font-medium text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-600 dark:text-slate-300'
                                }
                              >
                                {row.statusLabel}
                              </span>
                            </td>
                            <td
                              className={`whitespace-nowrap px-2.5 py-2 text-right font-mono-wiki tabular-nums ${memoryHeatClass(
                                row.sharePct,
                                row.bytes
                              )}`}
                            >
                              {formatMb(row.bytes)}
                            </td>
                            <td className="hidden whitespace-nowrap px-2.5 py-2 text-right font-mono-wiki text-[11px] text-slate-600 tabular-nums sm:table-cell dark:text-slate-300">
                              {row.win.minimized ? '0 (susp.)' : row.domNodes.toLocaleString('pt-BR')}
                            </td>
                            <td className="hidden whitespace-nowrap px-2.5 py-2 text-right font-mono-wiki text-[11px] text-slate-500 tabular-nums md:table-cell dark:text-slate-400">
                              {formatUptime(row.openedAt, now)}
                            </td>
                            <td className="hidden whitespace-nowrap px-3 py-2 text-right font-mono-wiki text-[11px] text-slate-500 tabular-nums lg:table-cell dark:text-slate-400">
                              {row.win.maximized
                                ? 'Maximizado'
                                : `${Math.round(row.win.width)}×${Math.round(row.win.height)}`}
                            </td>
                          </tr>
                        );
                      })
                    )}

                    {/* Group: Processos em segundo plano */}
                    <tr className="bg-slate-50/90 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900/50 dark:text-slate-400">
                      <td colSpan={6} className="px-3.5 py-1.5">
                        Processos em segundo plano — Dados e serviços em memória ({filteredBgStats.length})
                      </td>
                    </tr>
                    {filteredBgStats.map((bg) => (
                      <tr key={bg.id} className="hover:bg-slate-100/60 dark:hover:bg-slate-900/40">
                        <td className="px-3.5 py-2">
                          <p className="font-medium text-slate-800 dark:text-slate-200">{bg.name}</p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            {bg.category} · {bg.count} item(ns)
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {bg.status}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono-wiki text-slate-700 tabular-nums dark:text-slate-300">
                          {formatBytes(bg.bytes)}
                        </td>
                        <td className="hidden px-2.5 py-2 text-right text-[11px] text-slate-400 sm:table-cell">
                          —
                        </td>
                        <td className="hidden px-2.5 py-2 text-right text-[11px] text-slate-400 md:table-cell">
                          —
                        </td>
                        <td className="hidden px-3 py-2 text-right text-[11px] text-slate-400 lg:table-cell">
                          Sessão
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Windows-style Bottom Action Bar */}
              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/80">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onCascadeWindows}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Layers className="h-3 w-3 text-sky-500" />
                    Cascata
                  </button>
                  <button
                    type="button"
                    onClick={onMinimizeAll}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Minimize2 className="h-3 w-3 text-slate-500" />
                    Minimizar todas
                  </button>
                  <button
                    type="button"
                    onClick={onRestoreAll}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Maximize2 className="h-3 w-3 text-emerald-500" />
                    Restaurar todas
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!selectedWin}
                    onClick={() => selectedWin && onFocusWindow(selectedWin.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    Trazer para frente
                  </button>
                  <button
                    type="button"
                    disabled={!selectedWin}
                    onClick={() =>
                      selectedWin &&
                      (selectedWin.minimized
                        ? onFocusWindow(selectedWin.id)
                        : onMinimizeWindow(selectedWin.id))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Minus className="h-3 w-3" />
                    {selectedWin?.minimized ? 'Restaurar' : 'Minimizar'}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedWin}
                    onClick={() => selectedWin && onToggleMaximize(selectedWin.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <Square className="h-3 w-3" />
                    Maximizar
                  </button>
                  <button
                    type="button"
                    disabled={!selectedWin}
                    onClick={() => {
                      if (!selectedWin) return;
                      if (selectedWin.kind === 'console') {
                        logPromptwAction(
                          'taskmgr',
                          `Finalizar tarefa negado para ${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID}).`,
                          'warn'
                        );
                        setProtectedNotice(
                          `Acesso negado: ${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID}) é um processo crítico protegido e não pode ser encerrado pelo Gerenciador de Tarefas.`
                        );
                        window.setTimeout(() => setProtectedNotice(null), 4500);
                        return;
                      }
                      onCloseWindow(selectedWin.id);
                      setSelectedWinId(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-40"
                  >
                    <XCircle className="h-3 w-3" />
                    Finalizar tarefa
                  </button>
                </div>
                {protectedNotice && (
                  <p className="mt-1.5 text-right text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    {protectedNotice}
                  </p>
                )}
              </footer>
            </div>
          )}

          {tab === 'performance' && (
            <div className="space-y-4 p-4">
              {/* Primary Memory Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">
                      {hasRealHeap ? 'Memória (JavaScript Heap)' : 'Memória (Estimativa DOM + Dados)'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {hasRealHeap
                        ? 'Medido diretamente via performance.memory do navegador'
                        : 'Este navegador não expõe performance.memory; valor calculado via nós DOM e tamanho real dos dados carregados'}
                    </p>
                  </div>
                  <div className="text-right font-mono-wiki tabular-nums">
                    <p className="text-lg font-bold text-sky-600 dark:text-sky-400">
                      {formatMb(heapUsed)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {heapTotalPct}% alocado · {heapPct}% do limite
                    </p>
                  </div>
                </div>
                <SparklineChart
                  values={memHistory}
                  maxValue={Math.max(heapTotal / (1024 * 1024), ...memHistory, 32)}
                  stroke="#0284c7"
                  fill="rgba(2, 132, 199, 0.16)"
                  label="Gráfico histórico de uso de memória"
                />
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-[10px] text-slate-500">Em uso</p>
                    <p className="font-mono-wiki font-semibold tabular-nums">{formatMb(heapUsed)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Alocado</p>
                    <p className="font-mono-wiki font-semibold tabular-nums">{formatMb(heapTotal)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Limite do Heap</p>
                    <p className="font-mono-wiki font-semibold tabular-nums">{formatMb(heapLimit)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">Dados em cache</p>
                    <p className="font-mono-wiki font-semibold tabular-nums">{formatBytes(totalDataBytes)}</p>
                  </div>
                </div>
              </div>

              {/* DOM Nodes & FPS Charts */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="mb-2 flex items-baseline justify-between">
                    <h3 className="text-xs font-semibold">Elementos DOM ativos</h3>
                    <span className="font-mono-wiki text-sm font-bold text-indigo-600 tabular-nums dark:text-indigo-400">
                      {totalDomNodes.toLocaleString('pt-BR')}
                    </span>
                  </div>
                  <SparklineChart
                    values={domHistory}
                    maxValue={Math.max(...domHistory, 1000) * 1.2}
                    stroke="#6366f1"
                    fill="rgba(99, 102, 241, 0.16)"
                    label="Gráfico histórico de elementos DOM ativos"
                  />
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="mb-2 flex items-baseline justify-between">
                    <h3 className="text-xs font-semibold">Taxa de quadros (FPS)</h3>
                    <span className="font-mono-wiki text-sm font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                      {currentFps} fps
                    </span>
                  </div>
                  <SparklineChart
                    values={fpsHistory}
                    maxValue={Math.max(60, ...fpsHistory)}
                    stroke="#10b981"
                    fill="rgba(16, 185, 129, 0.16)"
                    label="Gráfico histórico de taxa de quadros FPS"
                  />
                </div>
              </div>

              {/* Environment Summary */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900/60">
                <div>
                  <p className="text-[10px] text-slate-500">Janelas abertas</p>
                  <p className="font-mono-wiki font-semibold tabular-nums">
                    {windows.length} ({minimizedCount} minim.)
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">Núcleos de CPU</p>
                  <p className="font-mono-wiki font-semibold tabular-nums">
                    {deviceInfo.cores ?? 'N/D'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">RAM do dispositivo</p>
                  <p className="font-mono-wiki font-semibold tabular-nums">
                    {deviceInfo.deviceRamGb ? `${deviceInfo.deviceRamGb} GB` : 'N/D'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">localStorage</p>
                  <p className="font-mono-wiki font-semibold tabular-nums">
                    {formatBytes(storageStat.bytes)} ({storageStat.keys} chaves)
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-[10px] text-slate-500">Resolução da área de trabalho</p>
                  <p className="font-mono-wiki font-semibold tabular-nums">{deviceInfo.viewport}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-[10px] text-slate-500">Plataforma</p>
                  <p className="truncate font-mono-wiki font-semibold">{deviceInfo.platform}</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'details' && (
            <div className="space-y-4 p-4">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100/80 px-4 py-2.5 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900">
                  <span>Tamanho real dos dados carregados na sessão</span>
                  <span className="font-mono-wiki text-sky-600 tabular-nums dark:text-sky-400">
                    Total: {formatBytes(totalDataBytes)}
                  </span>
                </div>
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-2">Coleção / Serviço</th>
                      <th className="px-3 py-2">Categoria</th>
                      <th className="px-3 py-2 text-right">Itens</th>
                      <th className="px-4 py-2 text-right">Tamanho UTF-8</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                    {backgroundStats.map((s) => {
                      const pct = totalDataBytes > 0 ? (s.bytes / totalDataBytes) * 100 : 0;
                      return (
                        <tr key={`det-${s.id}`}>
                          <td className="px-4 py-2.5 font-medium">{s.name}</td>
                          <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">
                            {s.category}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-wiki tabular-nums">
                            {s.count}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-wiki tabular-nums">
                            <span className="mr-2 text-[10px] text-slate-400">
                              {pct.toFixed(1).replace('.', ',')}%
                            </span>
                            {formatBytes(s.bytes)}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-slate-50/70 dark:bg-slate-900/50">
                      <td className="px-4 py-2.5 font-medium">Armazenamento local (localStorage)</td>
                      <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400">
                        Persistência local
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-wiki tabular-nums">
                        {storageStat.keys}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-wiki tabular-nums">
                        {formatBytes(storageStat.bytes)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
