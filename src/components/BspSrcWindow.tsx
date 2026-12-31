import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Box,
  Check,
  Copy,
  Database,
  Download,
  Eye,
  FileCode2,
  FolderOpen,
  Layers,
  ListChecks,
  Loader2,
  Play,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildDemoBsp,
  extractPakFileEntry,
  formatBspBytes,
  parseBsp,
  type BspEntity,
  type BspPakFileEntry,
  type ParsedBsp,
} from '../lib/bspsrc/bspParser';
import {
  decompileBspToVmf,
  DEFAULT_BSPSRC_OPTIONS,
  type BspSrcOptions,
  type DecompileResult,
} from '../lib/bspsrc/vmfDecompiler';

type BspTab = 'files' | 'options' | 'preview' | 'entities' | 'lumps' | 'output';
type ViewPlane = 'xy' | 'xz' | 'yz';

interface LoadedMapItem {
  id: string;
  bsp: ParsedBsp;
  result: DecompileResult | null;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const TARGET_GAMES = [
  'Team Fortress 2 / Source 2013',
  'Half-Life 2 / Episodes',
  'Counter-Strike: Source',
  'Portal / Portal 2',
  'Left 4 Dead / L4D2',
  "Garry's Mod",
];

let mapIdSeq = 1;

export function BspSrcWindow() {
  const [maps, setMaps] = useState<LoadedMapItem[]>([]);
  const [activeMapId, setActiveMapId] = useState<string | null>(null);
  const [tab, setTab] = useState<BspTab>('files');
  const [options, setOptions] = useState<BspSrcOptions>({ ...DEFAULT_BSPSRC_OPTIONS });

  const [busy, setBusy] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'info' | 'ok' | 'warn' | 'error'; text: string }>({
    tone: 'info',
    text: 'BSPSRC (ata4/bspsrc em TypeScript): carregue um arquivo .bsp do Source Engine ou abra o mapa demo VBSP v20.',
  });

  // Entities / Textures filter
  const [entityQuery, setEntityQuery] = useState('');
  const [selectedEntityIdx, setSelectedEntityIdx] = useState<number | null>(null);
  const [entitySubTab, setEntitySubTab] = useState<'entities' | 'textures' | 'props'>('entities');

  // Lumps / Pakfile filter
  const [lumpSubTab, setLumpSubTab] = useState<'lumps' | 'pakfile'>('lumps');
  const [pakQuery, setPakQuery] = useState('');
  const [showEmptyLumps, setShowEmptyLumps] = useState(false);

  // 2D Wireframe preview
  const [viewPlane, setViewPlane] = useState<ViewPlane>('xy');
  const [previewZoom, setPreviewZoom] = useState(1);
  const [showModels, setShowModels] = useState(true);
  const [showEntities, setShowEntities] = useState(true);
  const [showProps, setShowProps] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Output copy state
  const [vmfCopied, setVmfCopied] = useState(false);
  const [logFilter, setLogFilter] = useState<'all' | 'info' | 'warning' | 'error'>('all');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeItem = useMemo(
    () => maps.find((m) => m.id === activeMapId) ?? maps[0] ?? null,
    [maps, activeMapId]
  );

  const addParsedBsp = useCallback((bytes: Uint8Array, name: string) => {
    const bsp = parseBsp(bytes, name);
    mapIdSeq += 1;
    const id = `bsp-${Date.now()}-${mapIdSeq}`;
    setMaps((prev) => [...prev, { id, bsp, result: null }]);
    setActiveMapId(id);
    setSelectedEntityIdx(null);
    setBanner({
      tone: bsp.protectionAlerts.some((a) => a.severity === 'error')
        ? 'warn'
        : 'ok',
      text: `"${name}" carregado: VBSP v${bsp.version}, ${bsp.entities.length} entidades, ${bsp.brushes.length} brushes, ${bsp.texData.length} texturas, ${bsp.pakEntries.length} arquivos no pakfile.`,
    });
  }, []);

  const handleLoadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => /\.bsp$/i.test(f.name));
      if (files.length === 0) {
        setBanner({ tone: 'warn', text: 'Selecione arquivos com extensão .bsp (Source Engine VBSP).' });
        return;
      }
      setBusy(`Lendo ${files.length} arquivo(s) .bsp…`);
      try {
        for (const f of files) {
          const buf = await f.arrayBuffer();
          addParsedBsp(new Uint8Array(buf), f.name);
        }
      } catch (err) {
        setBanner({
          tone: 'error',
          text: err instanceof Error ? err.message : 'Erro ao interpretar o arquivo .bsp.',
        });
      } finally {
        setBusy(null);
      }
    },
    [addParsedBsp]
  );

  const handleLoadDemo = () => {
    try {
      const demoBytes = buildDemoBsp();
      addParsedBsp(demoBytes, 'wazzima_demo_v20.bsp');
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao gerar mapa demo.',
      });
    }
  };

  const handleDecompile = (itemToRun?: LoadedMapItem) => {
    const target = itemToRun ?? activeItem;
    if (!target) return;
    setBusy(`Descompilando ${target.bsp.fileName} → .vmf…`);
    window.setTimeout(() => {
      try {
        const result = decompileBspToVmf(target.bsp, options);
        setMaps((prev) => prev.map((m) => (m.id === target.id ? { ...m, result } : m)));
        setTab('output');
        setBanner({
          tone: 'ok',
          text: `Descompilado em ${result.stats.durationMs}ms: ${result.stats.worldBrushesWritten} brushes, ${result.stats.pointEntitiesWritten + result.stats.brushEntitiesWritten} entidades e ${result.stats.staticPropsWritten} prop_static.`,
        });
      } catch (err) {
        setBanner({
          tone: 'error',
          text: err instanceof Error ? err.message : 'Erro durante a descompilação.',
        });
      } finally {
        setBusy(null);
      }
    }, 16);
  };

  const handleDownloadVmf = () => {
    if (!activeItem?.result) return;
    const base = activeItem.bsp.fileName.replace(/\.bsp$/i, '') || 'mapa';
    downloadBlob(
      new Blob([activeItem.result.vmf], { type: 'text/plain;charset=utf-8' }),
      `${base}_d.vmf`
    );
  };

  const handleDownloadEnt = () => {
    if (!activeItem) return;
    const base = activeItem.bsp.fileName.replace(/\.bsp$/i, '') || 'mapa';
    downloadBlob(
      new Blob([activeItem.bsp.rawEntityText], { type: 'text/plain;charset=utf-8' }),
      `${base}.ent`
    );
  };

  const handleDownloadPakZip = () => {
    if (!activeItem?.bsp.pakFileBytes) return;
    const base = activeItem.bsp.fileName.replace(/\.bsp$/i, '') || 'mapa';
    downloadBlob(
      new Blob([activeItem.bsp.pakFileBytes.slice()], { type: 'application/zip' }),
      `${base}_pakfile.zip`
    );
  };

  const handleDownloadPakEntry = (entry: BspPakFileEntry) => {
    if (!activeItem?.bsp.pakFileBytes) return;
    const data = extractPakFileEntry(activeItem.bsp.pakFileBytes, entry);
    if (!data) {
      setBanner({
        tone: 'warn',
        text: `"${entry.name}" usa compressão DEFLATE — baixe o pakfile.zip completo para extrair.`,
      });
      return;
    }
    const shortName = entry.name.split('/').pop() || 'arquivo';
    downloadBlob(new Blob([data.slice()], { type: 'application/octet-stream' }), shortName);
  };

  const handleDownloadLog = () => {
    if (!activeItem?.result) return;
    const text = activeItem.result.logs
      .map((l) => `[${l.level.toUpperCase()}] ${l.message}`)
      .join('\n');
    const base = activeItem.bsp.fileName.replace(/\.bsp$/i, '') || 'mapa';
    downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${base}_bspsrc.log.txt`);
  };

  const handleCopyVmf = async () => {
    if (!activeItem?.result) return;
    try {
      await navigator.clipboard.writeText(activeItem.result.vmf);
      setVmfCopied(true);
      window.setTimeout(() => setVmfCopied(false), 1800);
    } catch {
      setBanner({ tone: 'warn', text: 'Não foi possível copiar automaticamente.' });
    }
  };

  // Filtered lists
  const filteredEntities = useMemo(() => {
    if (!activeItem) return [];
    const q = entityQuery.trim().toLowerCase();
    if (!q) return activeItem.bsp.entities;
    return activeItem.bsp.entities.filter(
      (e) =>
        e.classname.toLowerCase().includes(q) ||
        Object.values(e.properties).some((v) => v.toLowerCase().includes(q))
    );
  }, [activeItem, entityQuery]);

  const filteredPakEntries = useMemo(() => {
    if (!activeItem) return [];
    const q = pakQuery.trim().toLowerCase();
    if (!q) return activeItem.bsp.pakEntries;
    return activeItem.bsp.pakEntries.filter((e) => e.name.toLowerCase().includes(q));
  }, [activeItem, pakQuery]);

  const visibleLumps = useMemo(() => {
    if (!activeItem) return [];
    return showEmptyLumps
      ? activeItem.bsp.lumps
      : activeItem.bsp.lumps.filter((l) => l.length > 0);
  }, [activeItem, showEmptyLumps]);

  const selectedEntity: BspEntity | null = useMemo(() => {
    if (!activeItem || selectedEntityIdx === null) return null;
    return activeItem.bsp.entities.find((e) => e.index === selectedEntityIdx) ?? null;
  }, [activeItem, selectedEntityIdx]);

  // Draw orthographic 2D wireframe preview of models, entities & static props
  useEffect(() => {
    if (tab !== 'preview' || !activeItem) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.clientWidth || 720;
    const h = canvas.clientHeight || 420;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Hammer-like dark grid
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);

    const bsp = activeItem.bsp;
    const worldModel = bsp.models[0];
    let minA = -512;
    let maxA = 512;
    let minB = -512;
    let maxB = 512;

    const axisIdx: [number, number] =
      viewPlane === 'xy' ? [0, 1] : viewPlane === 'xz' ? [0, 2] : [1, 2];

    if (worldModel) {
      minA = worldModel.mins[axisIdx[0]];
      maxA = worldModel.maxs[axisIdx[0]];
      minB = worldModel.mins[axisIdx[1]];
      maxB = worldModel.maxs[axisIdx[1]];
    }
    for (const e of bsp.entities) {
      if (!e.origin) continue;
      minA = Math.min(minA, e.origin[axisIdx[0]]);
      maxA = Math.max(maxA, e.origin[axisIdx[0]]);
      minB = Math.min(minB, e.origin[axisIdx[1]]);
      maxB = Math.max(maxB, e.origin[axisIdx[1]]);
    }

    const spanA = Math.max(128, maxA - minA);
    const spanB = Math.max(128, maxB - minB);
    const centerA = (minA + maxA) / 2;
    const centerB = (minB + maxB) / 2;
    const scale = Math.min((w - 80) / spanA, (h - 80) / spanB) * previewZoom;

    const toScreen = (pt: [number, number, number]): [number, number] => [
      w / 2 + (pt[axisIdx[0]] - centerA) * scale,
      h / 2 - (pt[axisIdx[1]] - centerB) * scale,
    ];

    // Grid lines
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 1;
    const gridStep = spanA > 4096 ? 512 : spanA > 1024 ? 128 : 64;
    for (let g = Math.floor(minA / gridStep) * gridStep; g <= maxA; g += gridStep) {
      const x = w / 2 + (g - centerA) * scale;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let g = Math.floor(minB / gridStep) * gridStep; g <= maxB; g += gridStep) {
      const y = h / 2 - (g - centerB) * scale;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Origin crosshair
    const [ox, oy] = toScreen([0, 0, 0]);
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.35)';
    ctx.beginPath();
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, h);
    ctx.moveTo(0, oy);
    ctx.lineTo(w, oy);
    ctx.stroke();

    // Models bounding boxes
    if (showModels) {
      bsp.models.forEach((m, idx) => {
        const [x0, y0] = toScreen(m.mins);
        const [x1, y1] = toScreen(m.maxs);
        const rx = Math.min(x0, x1);
        const ry = Math.min(y0, y1);
        const rw = Math.max(2, Math.abs(x1 - x0));
        const rh = Math.max(2, Math.abs(y1 - y0));
        ctx.strokeStyle = idx === 0 ? 'rgba(56, 189, 248, 0.8)' : 'rgba(251, 191, 36, 0.9)';
        ctx.fillStyle = idx === 0 ? 'rgba(14, 165, 233, 0.08)' : 'rgba(245, 158, 11, 0.16)';
        ctx.lineWidth = idx === 0 ? 1.5 : 1.25;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      });
    }

    // Static props
    if (showProps) {
      for (const prop of bsp.staticProps) {
        const [sx, sy] = toScreen(prop.origin);
        ctx.fillStyle = '#a78bfa';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Point & brush entities
    if (showEntities) {
      for (const ent of bsp.entities) {
        if (!ent.origin || ent.classname === 'worldspawn') continue;
        const [sx, sy] = toScreen(ent.origin);
        let color = '#34d399';
        if (/light/i.test(ent.classname)) color = '#fde047';
        else if (/spawn|start/i.test(ent.classname)) color = '#22c55e';
        else if (/trigger/i.test(ent.classname)) color = '#fb923c';
        else if (/func_/i.test(ent.classname)) color = '#fbbf24';

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090d14';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
        ctx.font = '10px ui-monospace, monospace';
        ctx.fillText(ent.classname.replace(/^info_player_/, ''), sx + 7, sy + 3);
      }
    }
  }, [tab, activeItem, viewPlane, previewZoom, showModels, showEntities, showProps]);

  const filteredLogs = useMemo(() => {
    const logs = activeItem?.result?.logs ?? [];
    if (logFilter === 'all') return logs;
    return logs.filter((l) => l.level === logFilter);
  }, [activeItem, logFilter]);

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden bg-slate-950 text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          void handleLoadFiles(e.dataTransfer.files);
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".bsp"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleLoadFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 bg-slate-900/95 px-3 py-2">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
        >
          <FolderOpen className="h-3.5 w-3.5 text-sky-400" />
          Abrir .BSP
        </button>

        <button
          type="button"
          onClick={handleLoadDemo}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-slate-700"
          title="Gera um arquivo binário VBSP v20 completo em memória para teste imediato"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Mapa Demo
        </button>

        {activeItem && (
          <span className="ml-1 truncate rounded border border-slate-800 bg-slate-950 px-2 py-1 font-mono text-[11px] text-sky-300">
            {activeItem.bsp.fileName} · VBSP v{activeItem.bsp.version}
          </span>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          {activeItem?.bsp.pakFileBytes && activeItem.bsp.pakEntries.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadPakZip}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            >
              <Archive className="h-3.5 w-3.5 text-violet-400" />
              Pakfile ({activeItem.bsp.pakEntries.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => handleDecompile()}
            disabled={!activeItem || busy !== null}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Descompilar → .VMF
          </button>
        </div>
      </div>

      {/* Status Banner */}
      <div
        className={`flex items-center gap-2 border-b px-3 py-1 text-[11px] ${
          banner.tone === 'ok'
            ? 'border-emerald-900/60 bg-emerald-950/40 text-emerald-300'
            : banner.tone === 'warn'
            ? 'border-amber-900/60 bg-amber-950/40 text-amber-300'
            : banner.tone === 'error'
            ? 'border-red-900/60 bg-red-950/40 text-red-300'
            : 'border-slate-800 bg-slate-900/50 text-slate-300'
        }`}
      >
        <span className="truncate">{busy ?? banner.text}</span>
        {activeItem && (
          <span className="ml-auto shrink-0 font-mono text-[10px] opacity-80">
            {formatBspBytes(activeItem.bsp.byteLength)} · {activeItem.bsp.detectedGameHint}
          </span>
        )}
      </div>

      {/* Navigation tabs */}
      <div className="flex flex-wrap items-center border-b border-slate-800 bg-slate-950/80 px-2 text-xs">
        {(
          [
            ['files', 'Arquivos', Layers],
            ['options', 'Opções', Sliders],
            ['preview', 'Prévia 2D', Eye],
            ['entities', 'Entidades & Texturas', ListChecks],
            ['lumps', 'Lumps & Pakfile', Database],
            ['output', 'Saída .VMF & Log', FileCode2],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 font-medium transition ${
              tab === id
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <div className="relative min-h-0 flex-1 overflow-auto p-3">
        {/* FILES TAB */}
        {tab === 'files' && (
          <div className="mx-auto max-w-5xl space-y-4">
            {maps.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-900/40 px-6 py-16 text-center">
                <Box className="mb-3 h-10 w-10 text-emerald-400" />
                <h2 className="text-base font-semibold text-slate-100">
                  BSPSRC — Descompilador Source Engine (.BSP → .VMF)
                </h2>
                <p className="mt-1 max-w-lg text-xs text-slate-400">
                  Implementação em TypeScript inspirada no <strong>ata4/bspsrc</strong> (BSPSource).
                  Arraste mapas <code>.bsp</code> aqui para inspecionar lumps, entidades, texturas,
                  static props, arquivos embutidos (pakfile ZIP), detectar proteções anti-decompilação
                  e gerar arquivos <code>.vmf</code> para o Hammer Editor.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                  >
                    <Upload className="h-4 w-4" />
                    Selecionar .BSP
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadDemo}
                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-600/70 bg-amber-950/40 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-900/40"
                  >
                    <Sparkles className="h-4 w-4" />
                    Carregar Mapa Demo (VBSP v20)
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900/60">
                  <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-[11px] font-semibold text-slate-300">
                    <span>Fila de Mapas ({maps.length})</span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-sky-400 hover:underline"
                    >
                      + Adicionar .BSP
                    </button>
                  </div>
                  <div className="divide-y divide-slate-800/80">
                    {maps.map((item) => {
                      const active = activeItem?.id === item.id;
                      return (
                        <div
                          key={item.id}
                          onClick={() => setActiveMapId(item.id)}
                          className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-xs transition ${
                            active ? 'bg-emerald-950/30' : 'hover:bg-slate-800/50'
                          }`}
                        >
                          <Box className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-mono font-semibold text-slate-100">
                              {item.bsp.fileName}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              VBSP v{item.bsp.version} · rev {item.bsp.mapRevision} · {formatBspBytes(item.bsp.byteLength)} ·{' '}
                              {item.bsp.detectedGameHint}
                            </div>
                          </div>
                          {item.result && (
                            <span className="rounded bg-emerald-900/60 px-2 py-0.5 text-[10px] text-emerald-300">
                              VMF pronto
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMaps((prev) => prev.filter((m) => m.id !== item.id));
                              if (activeMapId === item.id) setActiveMapId(null);
                            }}
                            className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-red-400"
                            title="Remover da lista"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {activeItem && (
                  <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(
                        [
                          ['Versão / Rev', `v${activeItem.bsp.version} · #${activeItem.bsp.mapRevision}`],
                          ['Entidades', String(activeItem.bsp.entities.length)],
                          ['Brushes / Lados', `${activeItem.bsp.brushes.length} / ${activeItem.bsp.brushSides.length}`],
                          ['Texturas', String(activeItem.bsp.texData.length)],
                          ['Modelos (*N)', String(activeItem.bsp.models.length)],
                          ['Static Props', String(activeItem.bsp.staticProps.length)],
                          ['Overlays', String(activeItem.bsp.overlayCount)],
                          ['Pakfile (ZIP)', `${activeItem.bsp.pakEntries.length} arq.`],
                        ] as const
                      ).map(([label, val]) => (
                        <div
                          key={label}
                          className="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5"
                        >
                          <div className="text-[10px] uppercase tracking-wide text-slate-400">{label}</div>
                          <div className="mt-0.5 font-mono text-sm font-bold text-slate-100">{val}</div>
                        </div>
                      ))}
                    </div>

                    {/* Protection check */}
                    <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                      <div className="mb-2 flex items-center gap-2 text-xs font-semibold">
                        {activeItem.bsp.protectionAlerts.length === 0 ? (
                          <>
                            <ShieldCheck className="h-4 w-4 text-emerald-400" />
                            <span className="text-emerald-300">
                              Nenhum sinal de proteção anti-decompilação detectado
                            </span>
                          </>
                        ) : (
                          <>
                            <ShieldAlert className="h-4 w-4 text-amber-400" />
                            <span className="text-amber-300">
                              Alertas de integridade / proteção ({activeItem.bsp.protectionAlerts.length})
                            </span>
                          </>
                        )}
                      </div>
                      {activeItem.bsp.protectionAlerts.length > 0 && (
                        <ul className="space-y-1 text-[11px]">
                          {activeItem.bsp.protectionAlerts.map((a, i) => (
                            <li
                              key={`${a.code}-${i}`}
                              className="flex items-start gap-2 rounded border border-slate-800 bg-slate-950/70 px-2 py-1"
                            >
                              <AlertTriangle
                                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                  a.severity === 'error' ? 'text-red-400' : 'text-amber-400'
                                }`}
                              />
                              <span>
                                <strong className="font-mono text-[10px] text-slate-300">[{a.code}]</strong>{' '}
                                {a.message}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* OPTIONS TAB */}
        {tab === 'options' && (
          <div className="mx-auto grid max-w-4xl grid-cols-1 gap-3 md:grid-cols-2">
            <section className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                Entidades & Mundo
              </h3>
              {(
                [
                  ['writeWorldBrushes', 'Reconstruir brushes do mundo (LUMP_BRUSHES)'],
                  ['writeBrushEntities', 'Escrever entidades de brush (func_door, trigger_*)'],
                  ['writePointEntities', 'Escrever entidades pontuais (light, spawn, logic_*)'],
                  ['writeStaticProps', 'Restaurar prop_static (LUMP_GAME_LUMP / sprp)'],
                  ['writeOutputs', 'Preservar conexões I/O (blocks connections)'],
                  ['addDecompHeaderComment', 'Adicionar cabeçalho de comentário no .VMF'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center gap-2 text-slate-200">
                  <input
                    type="checkbox"
                    checked={options[key]}
                    onChange={(e) => setOptions((prev) => ({ ...prev, [key]: e.target.checked }))}
                    className="accent-emerald-500"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </section>

            <section className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                Filtros de Planos & Texturas
              </h3>
              {(
                [
                  ['skipBevels', 'Ignorar planos auxiliares bevel (recomendado)'],
                  ['skipHintSkip', 'Omitir brushes de Hint / Skip'],
                  ['skipNodraw', 'Omitir faces com flag SURF_NODRAW'],
                  ['skipTriggers', 'Omitir brushes de Trigger'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center gap-2 text-slate-200">
                  <input
                    type="checkbox"
                    checked={options[key]}
                    onChange={(e) => setOptions((prev) => ({ ...prev, [key]: e.target.checked }))}
                    className="accent-sky-500"
                  />
                  <span>{label}</span>
                </label>
              ))}

              <label className="block space-y-1 pt-2">
                <span className="text-[10px] text-slate-400">Material fallback</span>
                <input
                  type="text"
                  value={options.fallbackMaterial}
                  onChange={(e) => setOptions((prev) => ({ ...prev, fallbackMaterial: e.target.value }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] text-slate-400">Jogo alvo</span>
                <select
                  value={options.targetGame}
                  onChange={(e) => setOptions((prev) => ({ ...prev, targetGame: e.target.value }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
                >
                  {TARGET_GAMES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
            </section>
          </div>
        )}

        {/* 2D PREVIEW TAB */}
        {tab === 'preview' && (
          <div className="flex h-full flex-col gap-2">
            {!activeItem ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Carregue um arquivo .bsp ou o Mapa Demo para visualizar o mapa em 2D.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-[11px]">
                  <div className="flex gap-1 rounded border border-slate-700 bg-slate-950 p-0.5">
                    {(
                      [
                        ['xy', 'Topo (XY)'],
                        ['xz', 'Frontal (XZ)'],
                        ['yz', 'Lateral (YZ)'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setViewPlane(id)}
                        className={`rounded px-2 py-0.5 text-[10px] ${
                          viewPlane === id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-1 text-slate-300">
                    <input type="checkbox" checked={showModels} onChange={(e) => setShowModels(e.target.checked)} className="accent-sky-500" />
                    Modelos
                  </label>
                  <label className="flex items-center gap-1 text-slate-300">
                    <input type="checkbox" checked={showEntities} onChange={(e) => setShowEntities(e.target.checked)} className="accent-emerald-500" />
                    Entidades
                  </label>
                  <label className="flex items-center gap-1 text-slate-300">
                    <input type="checkbox" checked={showProps} onChange={(e) => setShowProps(e.target.checked)} className="accent-violet-500" />
                    Static Props
                  </label>

                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
                      className="rounded border border-slate-700 bg-slate-950 p-1 hover:bg-slate-800"
                    >
                      <ZoomOut className="h-3 w-3" />
                    </button>
                    <span className="min-w-[42px] text-center font-mono text-[10px]">
                      {Math.round(previewZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
                      className="rounded border border-slate-700 bg-slate-950 p-1 hover:bg-slate-800"
                    >
                      <ZoomIn className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <canvas
                  ref={canvasRef}
                  className="min-h-[300px] w-full flex-1 rounded-lg border border-slate-800"
                />
              </>
            )}
          </div>
        )}

        {/* ENTITIES & TEXTURES TAB */}
        {tab === 'entities' && (
          <div className="flex h-full flex-col gap-2">
            {!activeItem ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Carregue um arquivo .bsp para inspecionar entidades, texturas e static props.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex gap-1 rounded border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setEntitySubTab('entities')}
                      className={`rounded px-2.5 py-1 ${
                        entitySubTab === 'entities' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      Entidades ({activeItem.bsp.entities.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setEntitySubTab('textures')}
                      className={`rounded px-2.5 py-1 ${
                        entitySubTab === 'textures' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      Texturas ({activeItem.bsp.texData.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setEntitySubTab('props')}
                      className={`rounded px-2.5 py-1 ${
                        entitySubTab === 'props' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      Static Props ({activeItem.bsp.staticProps.length})
                    </button>
                  </div>

                  {entitySubTab === 'entities' && (
                    <>
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                        <input
                          type="text"
                          value={entityQuery}
                          onChange={(e) => setEntityQuery(e.target.value)}
                          placeholder="Filtrar classname ou valor…"
                          className="w-full rounded border border-slate-700 bg-slate-950 py-1 pl-7 pr-2 text-xs focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleDownloadEnt}
                        className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] hover:bg-slate-700"
                      >
                        <Download className="h-3 w-3" />
                        Exportar .ENT
                      </button>
                    </>
                  )}
                </div>

                {entitySubTab === 'entities' && (
                  <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 md:grid-cols-2">
                    <div className="overflow-auto rounded-lg border border-slate-800 bg-slate-900/60">
                      <div className="divide-y divide-slate-800/80 text-xs">
                        {filteredEntities.slice(0, 300).map((ent) => (
                          <button
                            key={ent.index}
                            type="button"
                            onClick={() => setSelectedEntityIdx(ent.index)}
                            className={`flex w-full items-center justify-between px-3 py-1.5 text-left transition ${
                              selectedEntityIdx === ent.index
                                ? 'bg-emerald-950/40 text-emerald-300'
                                : 'hover:bg-slate-800/60'
                            }`}
                          >
                            <span className="truncate font-mono">{ent.classname}</span>
                            <span className="ml-2 shrink-0 text-[10px] text-slate-500">
                              {ent.properties.targetname || (ent.modelIndex !== null ? `*${ent.modelIndex}` : `#${ent.index}`)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-auto rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs">
                      {!selectedEntity ? (
                        <p className="text-slate-400">Selecione uma entidade à esquerda para ver keyvalues e outputs.</p>
                      ) : (
                        <div className="space-y-3">
                          <h4 className="font-mono text-sm font-bold text-emerald-400">
                            {selectedEntity.classname}
                          </h4>
                          <div className="space-y-1 font-mono text-[11px]">
                            {Object.entries(selectedEntity.properties).map(([k, v]) => (
                              <div key={k} className="flex gap-2 rounded bg-slate-950/80 px-2 py-1">
                                <span className="shrink-0 text-sky-400">"{k}"</span>
                                <span className="break-all text-amber-200">"{v}"</span>
                              </div>
                            ))}
                          </div>
                          {selectedEntity.outputs.length > 0 && (
                            <div className="space-y-1 border-t border-slate-800 pt-2">
                              <h5 className="text-[10px] font-semibold uppercase text-slate-400">
                                Outputs I/O ({selectedEntity.outputs.length})
                              </h5>
                              {selectedEntity.outputs.map((o, i) => (
                                <div key={i} className="rounded bg-violet-950/40 px-2 py-1 font-mono text-[10px] text-violet-200">
                                  {o.name} → {o.value}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {entitySubTab === 'textures' && (
                  <div className="overflow-auto rounded-lg border border-slate-800 bg-slate-900/60">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-950 text-[10px] uppercase text-slate-400">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Material</th>
                          <th className="px-3 py-2">Dimensão</th>
                          <th className="px-3 py-2">Refletividade RGB</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80 font-mono text-[11px]">
                        {activeItem.bsp.texData.map((td, idx) => (
                          <tr key={idx} className="hover:bg-slate-800/40">
                            <td className="px-3 py-1.5 text-slate-500">{idx}</td>
                            <td className="px-3 py-1.5 text-sky-300">{td.name}</td>
                            <td className="px-3 py-1.5 text-slate-300">
                              {td.width}×{td.height}
                            </td>
                            <td className="px-3 py-1.5 text-slate-400">
                              {td.reflectivity.map((v) => v.toFixed(2)).join(', ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {entitySubTab === 'props' && (
                  <div className="overflow-auto rounded-lg border border-slate-800 bg-slate-900/60">
                    {activeItem.bsp.staticProps.length === 0 && activeItem.bsp.staticPropModels.length === 0 ? (
                      <div className="p-4 text-xs text-slate-400">Nenhum prop_static encontrado no LUMP_GAME_LUMP.</div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-slate-950 text-[10px] uppercase text-slate-400">
                          <tr>
                            <th className="px-3 py-2">Modelo (.mdl)</th>
                            <th className="px-3 py-2">Origem</th>
                            <th className="px-3 py-2">Ângulos</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80 font-mono text-[11px]">
                          {activeItem.bsp.staticProps.map((p, idx) => (
                            <tr key={idx} className="hover:bg-slate-800/40">
                              <td className="px-3 py-1.5 text-violet-300">{p.model}</td>
                              <td className="px-3 py-1.5 text-slate-300">
                                {p.origin.map((v) => Math.round(v)).join(' ')}
                              </td>
                              <td className="px-3 py-1.5 text-slate-400">
                                {p.angles.map((v) => Math.round(v)).join(' ')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* LUMPS & PAKFILE TAB */}
        {tab === 'lumps' && (
          <div className="flex h-full flex-col gap-2">
            {!activeItem ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Carregue um arquivo .bsp para explorar os 64 lumps e o pakfile ZIP.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex gap-1 rounded border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setLumpSubTab('lumps')}
                      className={`rounded px-2.5 py-1 ${
                        lumpSubTab === 'lumps' ? 'bg-sky-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      Lumps (64)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLumpSubTab('pakfile')}
                      className={`rounded px-2.5 py-1 ${
                        lumpSubTab === 'pakfile' ? 'bg-violet-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      Pakfile ZIP ({activeItem.bsp.pakEntries.length})
                    </button>
                  </div>

                  {lumpSubTab === 'lumps' && (
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                      <input
                        type="checkbox"
                        checked={showEmptyLumps}
                        onChange={(e) => setShowEmptyLumps(e.target.checked)}
                        className="accent-sky-500"
                      />
                      Mostrar lumps vazios
                    </label>
                  )}

                  {lumpSubTab === 'pakfile' && (
                    <>
                      <div className="relative min-w-[180px] flex-1">
                        <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                        <input
                          type="text"
                          value={pakQuery}
                          onChange={(e) => setPakQuery(e.target.value)}
                          placeholder="Filtrar arquivos embutidos…"
                          className="w-full rounded border border-slate-700 bg-slate-950 py-1 pl-7 pr-2 text-xs"
                        />
                      </div>
                      {activeItem.bsp.pakFileBytes && (
                        <button
                          type="button"
                          onClick={handleDownloadPakZip}
                          className="inline-flex items-center gap-1 rounded bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Baixar pakfile.zip
                        </button>
                      )}
                    </>
                  )}
                </div>

                {lumpSubTab === 'lumps' && (
                  <div className="overflow-auto rounded-lg border border-slate-800 bg-slate-900/60">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-950 text-[10px] uppercase text-slate-400">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Lump</th>
                          <th className="px-3 py-2">Offset</th>
                          <th className="px-3 py-2">Tamanho</th>
                          <th className="px-3 py-2">Ver.</th>
                          <th className="px-3 py-2">% Arquivo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80 font-mono text-[11px]">
                        {visibleLumps.map((l) => {
                          const pct =
                            activeItem.bsp.byteLength > 0
                              ? (l.length / activeItem.bsp.byteLength) * 100
                              : 0;
                          return (
                            <tr key={l.index} className="hover:bg-slate-800/40">
                              <td className="px-3 py-1.5 text-slate-500">{l.index}</td>
                              <td className="px-3 py-1.5 text-sky-300">{l.name}</td>
                              <td className="px-3 py-1.5 text-slate-400">0x{l.offset.toString(16).toUpperCase()}</td>
                              <td className="px-3 py-1.5 text-slate-200">{formatBspBytes(l.length)}</td>
                              <td className="px-3 py-1.5 text-slate-400">{l.version}</td>
                              <td className="px-3 py-1.5">
                                <div className="flex items-center gap-2">
                                  <div className="h-1.5 w-20 overflow-hidden rounded bg-slate-800">
                                    <div
                                      className="h-full bg-sky-500"
                                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] text-slate-400">{pct.toFixed(1)}%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {lumpSubTab === 'pakfile' && (
                  <div className="overflow-auto rounded-lg border border-slate-800 bg-slate-900/60">
                    {filteredPakEntries.length === 0 ? (
                      <div className="p-4 text-xs text-slate-400">Nenhum arquivo embutido encontrado no pakfile.</div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-slate-950 text-[10px] uppercase text-slate-400">
                          <tr>
                            <th className="px-3 py-2">Caminho</th>
                            <th className="px-3 py-2">Método</th>
                            <th className="px-3 py-2">Tamanho</th>
                            <th className="px-3 py-2">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80 font-mono text-[11px]">
                          {filteredPakEntries.map((entry, idx) => (
                            <tr key={`${entry.name}-${idx}`} className="hover:bg-slate-800/40">
                              <td className="px-3 py-1.5 text-violet-300">{entry.name}</td>
                              <td className="px-3 py-1.5 text-slate-400">
                                {entry.method === 0 ? 'STORE' : entry.method === 8 ? 'DEFLATE' : `#${entry.method}`}
                              </td>
                              <td className="px-3 py-1.5 text-slate-300">
                                {formatBspBytes(entry.uncompressedSize)}
                              </td>
                              <td className="px-3 py-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDownloadPakEntry(entry)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] hover:bg-slate-700"
                                >
                                  <Download className="h-3 w-3" />
                                  {entry.method === 0 ? 'Extrair' : 'Via ZIP'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* OUTPUT .VMF & LOG TAB */}
        {tab === 'output' && (
          <div className="flex h-full flex-col gap-2">
            {!activeItem?.result ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-xs text-slate-400">
                <p>Nenhuma descompilação executada para o mapa ativo ainda.</p>
                {activeItem && (
                  <button
                    type="button"
                    onClick={() => handleDecompile()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Play className="h-4 w-4" />
                    Descompilar agora
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono text-emerald-300">
                    {formatBspBytes(activeItem.result.vmf.length)} ·{' '}
                    {activeItem.result.vmf.split('\n').length} linhas
                  </span>
                  <div className="ml-auto flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyVmf}
                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs hover:bg-slate-700"
                    >
                      {vmfCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      {vmfCopied ? 'Copiado' : 'Copiar .VMF'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadLog}
                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs hover:bg-slate-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Log .TXT
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadVmf}
                      className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar .VMF
                    </button>
                  </div>
                </div>

                <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 lg:grid-cols-3">
                  <pre className="overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-200/90 lg:col-span-2">
                    {activeItem.result.vmf.slice(0, 60000)}
                    {activeItem.result.vmf.length > 60000
                      ? '\n\n// ... prévia truncada em 60 KB; baixe o arquivo .VMF completo acima.'
                      : ''}
                  </pre>

                  <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-800 bg-slate-900/70">
                    <div className="flex items-center justify-between border-b border-slate-800 px-2.5 py-1.5 text-[10px] font-semibold uppercase text-slate-400">
                      <span>Log BSPSRC ({filteredLogs.length})</span>
                      <select
                        value={logFilter}
                        onChange={(e) => setLogFilter(e.target.value as typeof logFilter)}
                        className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-200"
                      >
                        <option value="all">Todos</option>
                        <option value="info">Info</option>
                        <option value="warning">Avisos</option>
                        <option value="error">Erros</option>
                      </select>
                    </div>
                    <div className="flex-1 space-y-1 overflow-auto p-2 font-mono text-[10px]">
                      {filteredLogs.map((l, idx) => (
                        <div
                          key={idx}
                          className={`rounded px-2 py-1 ${
                            l.level === 'error'
                              ? 'bg-red-950/60 text-red-300'
                              : l.level === 'warning'
                              ? 'bg-amber-950/50 text-amber-300'
                              : 'bg-slate-950/70 text-slate-300'
                          }`}
                        >
                          <strong className="uppercase">[{l.level}]</strong> {l.message}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {isDragging && (
          <div className="pointer-events-none absolute inset-3 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-emerald-400 bg-slate-950/85 text-emerald-300 backdrop-blur-sm">
            <Upload className="mb-2 h-8 w-8" />
            <p className="text-sm font-semibold">Solte aqui arquivos .BSP (Source Engine)</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default BspSrcWindow;
