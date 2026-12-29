import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Terminal,
  BookOpen,
  Trash2,
  Copy,
  Check,
  Download,
  FileJson,
  Play,
  CornerDownLeft,
  Search,
  X,
  Shield,
  ShieldAlert,
  Loader2,
  ChevronRight,
  Minus,
  Plus,
} from 'lucide-react';
import type {
  AppNotification,
  DesktopWindowState,
  ExtensionApp,
  PrivateUser,
  PublicUser,
  RecentChange,
  ThemeMode,
  WallpaperId,
  WikiBot,
  WikiImageAsset,
  WikiNamespace,
  WikiPage,
  WikiTemplate,
  WindowKind,
} from '../types/wiki';
import {
  CONSOLE_CATEGORY_LABELS,
  CONSOLE_COMMANDS,
  executeConsoleCommand,
  getConsoleCompletions,
  makeConsoleLine,
  type CommandDefinition,
  type ConsoleActionLink,
  type ConsoleCategory,
  type ConsoleContext,
  type ConsoleOutputLine,
} from '../lib/consoleCommands';
import {
  formatPromptwLogsAsTxt,
  getPromptwLogCount,
  getPromptwLogs,
  PROMPTW_DISPLAY_NAME,
  PROMPTW_PID,
  subscribePromptwLogs,
  type PromptwLogEntry,
  type PromptwLogLevel,
} from '../lib/promptwLogger';

const HISTORY_STORAGE_KEY = 'wazzima-console-history-v1';
const MAX_HISTORY_ITEMS = 150;
const MAX_OUTPUT_LINES = 800;

const QUICK_COMMANDS = [
  'help',
  'logs --tail=25',
  'logs --export',
  'tasklist',
  'status',
  'ls',
  'recent 8',
  'categories',
  'users',
  'ext',
  'templates',
  'db-ls',
];

function promptwLevelToConsoleKind(level: PromptwLogLevel): ConsoleOutputLine['kind'] {
  switch (level) {
    case 'error':
      return 'error';
    case 'warn':
      return 'warning';
    case 'net':
    case 'sys':
      return 'info';
    case 'ts':
    case 'action':
    case 'dom':
    default:
      return 'output';
  }
}

function formatPromptwEntryLine(entry: PromptwLogEntry): ConsoleOutputLine {
  return {
    id: `pw-line-${entry.id}`,
    kind: promptwLevelToConsoleKind(entry.level),
    timestamp: entry.timestamp,
    text: `[${PROMPTW_DISPLAY_NAME}:${entry.level.toUpperCase()}] ${entry.source} → ${entry.message}`,
  };
}

export interface ConsoleWindowProps {
  user: User;
  isAdmin: boolean;
  isBureaucrat?: boolean;
  canManageUsers?: boolean;
  publicUser: PublicUser | null;
  privateUser?: PrivateUser | null;
  wallpaper: WallpaperId;
  theme: ThemeMode;
  pages: WikiPage[];
  drafts: WikiPage[];
  extensions: ExtensionApp[];
  bots?: WikiBot[];
  templates?: WikiTemplate[];
  wikiImages?: WikiImageAsset[];
  recentChanges: RecentChange[];
  watchlistIds: string[];
  notifications: AppNotification[];
  windows?: DesktopWindowState[];
  activeWindowId?: string | null;
  onOpenWindow: (
    kind: WindowKind,
    opts?: {
      pageId?: string;
      initialTab?: 'read' | 'talk' | 'edit' | 'history' | 'source';
      initialPath?: string;
      slugHint?: string;
      template?: WikiTemplate | null;
      initialCategory?: string;
      initialNamespace?: WikiNamespace;
      standalone?: boolean;
    }
  ) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeWallpaper: (wp: WallpaperId) => void;
  onResetIcons: () => void;
  onToggleWatchlist: (pageId: string) => void;
  onProfileUpdated: (displayName: string, bio: string) => void;
  onRefreshExtensions: () => void;
  onFocusWindow: (id: string) => void;
  onMinimizeWindow: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onCloseWindow: (id: string) => void;
  onCascadeWindows: () => void;
  onMinimizeAll: () => void;
  onRestoreAll: () => void;
  onRevokeConsent?: () => void;
  onLogout: () => void;
}

function loadSavedHistory(): string[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .slice(-MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

function saveHistory(items: string[]) {
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(items.slice(-MAX_HISTORY_ITEMS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

function createWelcomeLines(commandCount: number): ConsoleOutputLine[] {
  return [
    makeConsoleLine('heading', 'WazzimaGiygg Core — Console da Wiki'),
    makeConsoleLine(
      'info',
      `${commandCount} comandos registrados em 7 categorias. Digite "help" para listar tudo, "help <comando>" para detalhes ou use Tab para autocompletar.`
    ),
    makeConsoleLine(
      'output',
      `Daemon oculto ${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID}) ativo em segundo plano coletando logs de ações TypeScript, rede, DOM e erros.`
    ),
    makeConsoleLine(
      'output',
      'Atalhos: ↑/↓ histórico · Tab autocompletar · Ctrl+L limpar tela · Ctrl+` abrir prompt.'
    ),
  ];
}

function lineColorClass(kind: ConsoleOutputLine['kind']): string {
  switch (kind) {
    case 'input':
      return 'text-sky-300 font-semibold';
    case 'success':
      return 'text-emerald-300';
    case 'warning':
      return 'text-amber-300';
    case 'error':
      return 'text-rose-300';
    case 'info':
      return 'text-cyan-300';
    case 'heading':
      return 'text-white font-bold tracking-tight';
    case 'code':
      return 'text-slate-200';
    case 'table':
      return 'text-slate-200';
    case 'output':
    default:
      return 'text-slate-200';
  }
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function ConsoleWindow({
  user,
  isAdmin,
  isBureaucrat = false,
  canManageUsers = false,
  publicUser,
  privateUser = null,
  wallpaper,
  theme,
  pages,
  drafts,
  extensions,
  bots = [],
  templates = [],
  wikiImages = [],
  recentChanges,
  watchlistIds,
  notifications,
  windows = [],
  activeWindowId = null,
  onOpenWindow,
  onChangeTheme,
  onChangeWallpaper,
  onResetIcons,
  onToggleWatchlist,
  onProfileUpdated,
  onRefreshExtensions,
  onFocusWindow,
  onMinimizeWindow,
  onToggleMaximize,
  onCloseWindow,
  onCascadeWindows,
  onMinimizeAll,
  onRestoreAll,
  onRevokeConsent,
  onLogout,
}: ConsoleWindowProps) {
  const [lines, setLines] = useState<ConsoleOutputLine[]>(() => {
    const welcome = createWelcomeLines(CONSOLE_COMMANDS.length);
    const buffered = getPromptwLogs().slice(-40).map(formatPromptwEntryLine);
    return [...welcome, ...buffered].slice(-MAX_OUTPUT_LINES);
  });
  const [liveLogs, setLiveLogs] = useState(true);
  const [logLevelFilter, setLogLevelFilter] = useState<PromptwLogLevel | 'todos'>('todos');
  const [promptwCount, setPromptwCount] = useState(() => getPromptwLogCount());
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>(() => loadSavedHistory());
  const [historyCursor, setHistoryCursor] = useState<number>(-1);
  const [savedDraftInput, setSavedDraftInput] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [exportedTxt, setExportedTxt] = useState(false);
  const [fontSize, setFontSize] = useState(12.5);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogCategory, setCatalogCategory] = useState<ConsoleCategory | 'todos'>('todos');
  const [completions, setCompletions] = useState<string[]>([]);
  const [selectedCompletionIdx, setSelectedCompletionIdx] = useState(0);

  const liveLogsRef = useRef(liveLogs);
  liveLogsRef.current = liveLogs;
  const logLevelFilterRef = useRef(logLevelFilter);
  logLevelFilterRef.current = logLevelFilter;

  const outputEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const historyRef = useRef<string[]>(history);
  historyRef.current = history;

  const promptUser = useMemo(() => {
    const raw =
      publicUser?.displayName ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'usuario';
    return raw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 20) || 'usuario';
  }, [publicUser?.displayName, user.displayName, user.email]);

  const appendLine = useCallback(
    (entry: Omit<ConsoleOutputLine, 'id' | 'timestamp'>) => {
      const full = makeConsoleLine(entry.kind, entry.text, {
        links: entry.links,
        table: entry.table,
      });
      setLines((prev) => {
        const next = [...prev, full];
        return next.length > MAX_OUTPUT_LINES ? next.slice(-MAX_OUTPUT_LINES) : next;
      });
    },
    []
  );

  const clearOutput = useCallback(() => {
    setLines([]);
  }, []);

  useEffect(() => {
    outputEndRef.current?.scrollIntoView({ block: 'end' });
  }, [lines]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Stream live background actions collected by promptw daemon
  useEffect(() => {
    const unsubscribe = subscribePromptwLogs((entry) => {
      setPromptwCount(entry.seq);
      if (!liveLogsRef.current) return;
      const filt = logLevelFilterRef.current;
      if (filt !== 'todos' && entry.level !== filt) return;
      const line = formatPromptwEntryLine(entry);
      setLines((prev) => {
        const next = [...prev, line];
        return next.length > MAX_OUTPUT_LINES ? next.slice(-MAX_OUTPUT_LINES) : next;
      });
    });
    return unsubscribe;
  }, []);

  const buildContext = useCallback(
    (): ConsoleContext => ({
      user,
      isAdmin,
      isBureaucrat,
      canManageUsers,
      publicUser,
      privateUser,
      wallpaper,
      theme,
      pages,
      drafts,
      extensions,
      bots,
      templates,
      wikiImages,
      recentChanges,
      watchlistIds,
      notifications,
      windows,
      activeWindowId,
      commandHistory: historyRef.current,
      onOpenWindow,
      onChangeTheme,
      onChangeWallpaper,
      onResetIcons,
      onToggleWatchlist,
      onProfileUpdated,
      onRefreshExtensions,
      onFocusWindow,
      onMinimizeWindow,
      onToggleMaximize,
      onCloseWindow,
      onCascadeWindows,
      onMinimizeAll,
      onRestoreAll,
      onRevokeConsent,
      onLogout,
      clearOutput,
      print: appendLine,
    }),
    [
      user,
      isAdmin,
      isBureaucrat,
      canManageUsers,
      publicUser,
      privateUser,
      wallpaper,
      theme,
      pages,
      drafts,
      extensions,
      bots,
      templates,
      wikiImages,
      recentChanges,
      watchlistIds,
      notifications,
      windows,
      activeWindowId,
      onOpenWindow,
      onChangeTheme,
      onChangeWallpaper,
      onResetIcons,
      onToggleWatchlist,
      onProfileUpdated,
      onRefreshExtensions,
      onFocusWindow,
      onMinimizeWindow,
      onToggleMaximize,
      onCloseWindow,
      onCascadeWindows,
      onMinimizeAll,
      onRestoreAll,
      onRevokeConsent,
      onLogout,
      clearOutput,
      appendLine,
    ]
  );

  const runCommand = useCallback(
    async (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed) return;
      setCompletions([]);
      setSelectedCompletionIdx(0);
      setHistoryCursor(-1);
      setSavedDraftInput('');

      const nextHistory = [
        ...historyRef.current.filter((item) => item !== trimmed),
        trimmed,
      ].slice(-MAX_HISTORY_ITEMS);
      setHistory(nextHistory);
      historyRef.current = nextHistory;
      saveHistory(nextHistory);

      appendLine({ kind: 'input', text: `${promptUser}@wazzima:~$ ${trimmed}` });
      setInput('');
      setIsRunning(true);
      try {
        await executeConsoleCommand(buildContext(), trimmed);
      } finally {
        setIsRunning(false);
        window.requestAnimationFrame(() => inputRef.current?.focus());
      }
    },
    [appendLine, buildContext, promptUser]
  );

  const handleActionLink = useCallback(
    (link: ConsoleActionLink) => {
      const { action } = link;
      if (action.type === 'wiki') {
        onOpenWindow('wiki', { pageId: action.pageId, initialTab: action.tab });
      } else if (action.type === 'explorer') {
        onOpenWindow('filebrowser', { initialPath: action.path });
      } else if (action.type === 'app') {
        onOpenWindow(action.kind, { standalone: action.standalone });
      } else if (action.type === 'cmd') {
        void runCommand(action.command);
      }
    },
    [onOpenWindow, runCommand]
  );

  const applyCompletion = useCallback(
    (candidate: string) => {
      const trailingSpace = /\s$/.test(input);
      if (trailingSpace) {
        setInput(`${input}${candidate} `);
      } else {
        const parts = input.split(/\s+/);
        parts[parts.length - 1] = candidate;
        setInput(`${parts.join(' ')} `);
      }
      setCompletions([]);
      setSelectedCompletionIdx(0);
      inputRef.current?.focus();
    },
    [input]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      clearOutput();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const matches =
        completions.length > 0
          ? completions
          : getConsoleCompletions(input, {
              pages,
              drafts,
              extensions,
              bots,
              templates,
              windows,
            });
      if (matches.length === 0) return;
      if (matches.length === 1) {
        applyCompletion(matches[0]);
      } else if (completions.length === 0) {
        setCompletions(matches);
        setSelectedCompletionIdx(0);
      } else {
        const nextIdx = (selectedCompletionIdx + 1) % matches.length;
        setSelectedCompletionIdx(nextIdx);
        applyCompletion(matches[nextIdx]);
      }
      return;
    }

    if (e.key === 'Escape') {
      if (completions.length > 0) {
        e.preventDefault();
        setCompletions([]);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const hist = historyRef.current;
      if (hist.length === 0) return;
      if (historyCursor === -1) {
        setSavedDraftInput(input);
        const nextIdx = hist.length - 1;
        setHistoryCursor(nextIdx);
        setInput(hist[nextIdx]);
      } else if (historyCursor > 0) {
        const nextIdx = historyCursor - 1;
        setHistoryCursor(nextIdx);
        setInput(hist[nextIdx]);
      }
      setCompletions([]);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const hist = historyRef.current;
      if (historyCursor === -1) return;
      if (historyCursor < hist.length - 1) {
        const nextIdx = historyCursor + 1;
        setHistoryCursor(nextIdx);
        setInput(hist[nextIdx]);
      } else {
        setHistoryCursor(-1);
        setInput(savedDraftInput);
      }
      setCompletions([]);
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (!isRunning) {
        void runCommand(input);
      }
    }
  };

  const handleCopyAll = async () => {
    const text = lines
      .map((l) => {
        if (l.table) {
          const head = l.table.headers.join('\t');
          const rows = l.table.rows.map((r) => r.join('\t')).join('\n');
          return [l.text, head, rows].filter(Boolean).join('\n');
        }
        return `[${l.timestamp}] ${l.text}`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 1800);
    } catch {
      appendLine({
        kind: 'warning',
        text: 'Não foi possível copiar automaticamente. Selecione o texto manualmente.',
      });
    }
  };

  const handleExportTxt = () => {
    const visibleOutput = lines
      .map((l) => {
        if (l.table) {
          const head = l.table.headers.join(' | ');
          const rows = l.table.rows.map((r) => r.join(' | ')).join('\n');
          return `[${l.timestamp}] ${l.text}\n${head}\n${rows}`;
        }
        return `[${l.timestamp}] ${l.text}`;
      })
      .join('\n');
    const allLogs = getPromptwLogs();
    const filteredLogs =
      logLevelFilter === 'todos'
        ? allLogs
        : allLogs.filter((entry) => entry.level === logLevelFilter);
    const fullText = formatPromptwLogsAsTxt(filteredLogs, {
      user: promptUser,
      filterLabel: logLevelFilter === 'todos' ? 'todos os níveis' : logLevelFilter,
      extraSection: visibleOutput || '(saída visível limpa)',
    });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    downloadTextFile(
      `promptw-log-${stamp}.txt`,
      fullText,
      'text/plain;charset=utf-8'
    );
    setExportedTxt(true);
    window.setTimeout(() => setExportedTxt(false), 1800);
  };

  const handleExportJson = () => {
    const promptwLogs = getPromptwLogs();
    downloadTextFile(
      `promptw-log-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          user: promptUser,
          commandsCount: CONSOLE_COMMANDS.length,
          promptwLogsCount: getPromptwLogCount(),
          lines,
          promptwLogs,
        },
        null,
        2
      ),
      'application/json;charset=utf-8'
    );
  };

  const filteredCatalog = useMemo<CommandDefinition[]>(() => {
    const q = catalogQuery.trim().toLowerCase();
    return CONSOLE_COMMANDS.filter((cmd) => {
      if (catalogCategory !== 'todos' && cmd.category !== catalogCategory) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        cmd.name,
        ...(cmd.aliases ?? []),
        cmd.summary,
        cmd.usage,
        CONSOLE_CATEGORY_LABELS[cmd.category],
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [catalogCategory, catalogQuery]);

  const insertCommand = (text: string) => {
    setInput(text);
    inputRef.current?.focus();
  };

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#0b1018] text-slate-100">
      {/* Header Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0f1622] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
            <Terminal className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-xs font-semibold text-white">
                Console Wiki
              </span>
              <span className="hidden rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-mono-wiki text-[10px] text-emerald-300 sm:inline">
                {CONSOLE_COMMANDS.length} comandos
              </span>
              <span
                title="Processo crítico oculto em execução contínua"
                className="hidden items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 font-mono-wiki text-[10px] text-amber-300 sm:inline-flex"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                {PROMPTW_DISPLAY_NAME} · {promptwCount} logs
              </span>
              {isAdmin && (
                <span className="hidden items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 md:inline-flex">
                  <ShieldAlert className="h-2.5 w-2.5" />
                  Admin
                </span>
              )}
              {!isAdmin && canManageUsers && (
                <span className="hidden items-center gap-1 rounded border border-sky-500/40 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 md:inline-flex">
                  <Shield className="h-2.5 w-2.5" />
                  Staff
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setLiveLogs((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
              liveLogs
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
            }`}
            title="Alternar exibição em tempo real dos logs de ações coletados pelo promptw"
          >
            <span>{liveLogs ? 'Logs ao vivo: ON' : 'Logs ao vivo: OFF'}</span>
          </button>

          <select
            aria-label="Filtrar nível de logs do promptw"
            value={logLevelFilter}
            onChange={(e) => setLogLevelFilter(e.target.value as PromptwLogLevel | 'todos')}
            className="hidden rounded-md border border-slate-700 bg-slate-800/80 px-1.5 py-1 text-[10.5px] text-slate-200 outline-none focus:border-emerald-500 sm:block"
          >
            <option value="todos">Todos os níveis</option>
            <option value="ts">TypeScript / JS</option>
            <option value="action">Ações do Sistema</option>
            <option value="net">Rede / Fetch</option>
            <option value="dom">Cliques / Atalhos</option>
            <option value="warn">Avisos</option>
            <option value="error">Erros</option>
            <option value="sys">Kernel</option>
          </select>

          <button
            type="button"
            onClick={() => setCatalogOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
              catalogOpen
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
            }`}
            title="Abrir catálogo pesquisável de comandos"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Comandos</span>
          </button>

          <div className="hidden items-center overflow-hidden rounded-md border border-slate-700 bg-slate-800/60 sm:flex">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(10.5, s - 1))}
              className="px-1.5 py-1 text-slate-300 hover:bg-slate-700"
              title="Diminuir fonte"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="px-1 font-mono-wiki text-[10px] text-slate-400">
              {Math.round(fontSize)}px
            </span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(18, s + 1))}
              className="px-1.5 py-1 text-slate-300 hover:bg-slate-700"
              title="Aumentar fonte"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyAll()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/70 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
            title="Copiar toda a saída"
          >
            {copiedAll ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">{copiedAll ? 'Copiado' : 'Copiar'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportTxt}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
              exportedTxt
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-emerald-500/50 hover:bg-slate-800'
            }`}
            title="Exportar saída do prompt e logs completos do daemon promptw (.txt)"
          >
            {exportedTxt ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {exportedTxt ? 'Exportado!' : 'Exportar .txt'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/70 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
            title="Exportar log (.json)"
          >
            <FileJson className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">.json</span>
          </button>

          <button
            type="button"
            onClick={clearOutput}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/70 px-2 py-1 text-[11px] text-slate-200 hover:border-rose-500/50 hover:text-rose-300"
            title="Limpar console (Ctrl+L)"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Limpar</span>
          </button>
        </div>
      </div>

      {/* Quick Command Bar */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 bg-[#0d131d] px-3 py-1.5">
        <span className="shrink-0 text-[10px] font-medium text-slate-500">Rápidos:</span>
        {QUICK_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            type="button"
            onClick={() => void runCommand(cmd)}
            disabled={isRunning}
            className="shrink-0 rounded border border-slate-700/80 bg-slate-800/60 px-2 py-0.5 font-mono-wiki text-[10.5px] text-cyan-300 transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-200 disabled:opacity-50"
          >
            {cmd}
          </button>
        ))}
      </div>

      {/* Body: Output + optional Command Catalog Drawer */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Main Terminal Output */}
        <div
          className="flex min-w-0 flex-1 flex-col overflow-hidden"
          onClick={() => {
            const sel = window.getSelection()?.toString();
            if (!sel) inputRef.current?.focus();
          }}
        >
          <div
            className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3.5 py-3 font-mono-wiki leading-relaxed"
            style={{ fontSize: `${fontSize}px` }}
          >
            {lines.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-500">
                <Terminal className="h-7 w-7 opacity-40" />
                <p className="text-xs">Console limpo. Digite <span className="text-emerald-400">help</span> para ver os comandos.</p>
              </div>
            ) : (
              lines.map((line) => (
                <div key={line.id} className="group break-words">
                  {line.kind === 'heading' ? (
                    <div className="mt-2 flex items-center gap-2 border-b border-slate-800 pb-1 text-emerald-300">
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span className="font-bold">{line.text}</span>
                      <span className="ml-auto text-[10px] font-normal text-slate-600 opacity-0 group-hover:opacity-100">
                        {line.timestamp}
                      </span>
                    </div>
                  ) : line.kind === 'code' ? (
                    <pre className="mt-1 overflow-x-auto rounded-lg border border-slate-800 bg-[#070b11] p-2.5 text-[0.92em] text-slate-200">
                      {line.text}
                    </pre>
                  ) : (
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 hidden shrink-0 select-none text-[10px] text-slate-600 sm:inline">
                        {line.timestamp}
                      </span>
                      <p className={`min-w-0 flex-1 whitespace-pre-wrap ${lineColorClass(line.kind)}`}>
                        {line.text}
                      </p>
                    </div>
                  )}

                  {line.table && line.table.headers.length > 0 && (
                    <div className="mt-1.5 overflow-x-auto rounded-lg border border-slate-800 bg-[#070b11]">
                      <table className="w-full border-collapse text-left text-[0.9em]">
                        <thead>
                          <tr className="border-b border-slate-800 bg-slate-900/80 text-emerald-300">
                            {line.table.headers.map((h, i) => (
                              <th key={i} className="whitespace-nowrap px-2.5 py-1.5 font-semibold">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {line.table.rows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-slate-800/40">
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="max-w-[260px] truncate px-2.5 py-1 text-slate-300">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {line.links && line.links.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1.5 pl-0 sm:pl-16">
                      {line.links.map((link, idx) => (
                        <button
                          key={`${line.id}-lnk-${idx}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleActionLink(link);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300 transition-colors hover:border-sky-400 hover:bg-sky-500/20"
                        >
                          <Play className="h-2.5 w-2.5" />
                          <span>{link.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={outputEndRef} />
          </div>

          {/* Autocomplete Suggestions Strip */}
          {completions.length > 0 && (
            <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-slate-800 bg-[#0d131d] px-3 py-1.5">
              <span className="shrink-0 text-[10px] text-slate-500">Tab:</span>
              {completions.map((cand, idx) => (
                <button
                  key={cand}
                  type="button"
                  onClick={() => applyCompletion(cand)}
                  className={`shrink-0 rounded px-2 py-0.5 font-mono-wiki text-[11px] transition-colors ${
                    idx === selectedCompletionIdx
                      ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-500/50'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {cand}
                </button>
              ))}
            </div>
          )}

          {/* Prompt Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isRunning) void runCommand(input);
            }}
            className="flex shrink-0 items-center gap-2 border-t border-slate-800 bg-[#0f1622] px-3.5 py-2.5"
          >
            <span className="shrink-0 select-none font-mono-wiki text-xs font-semibold text-emerald-400">
              {promptUser}@wazzima:~$
            </span>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (completions.length > 0) setCompletions([]);
              }}
              onKeyDown={handleInputKeyDown}
              disabled={isRunning}
              placeholder='Digite um comando (ex.: help, ls, search lore, create "Título")...'
              aria-label="Linha de comando do console"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent font-mono-wiki text-xs text-white placeholder:text-slate-500 focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isRunning || !input.trim()}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-40"
              title="Executar comando"
            >
              {isRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CornerDownLeft className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Executar</span>
            </button>
          </form>
        </div>

        {/* Collapsible Command Catalog Drawer */}
        {catalogOpen && (
          <aside className="absolute inset-y-0 right-0 z-20 flex w-full max-w-sm flex-col border-l border-slate-800 bg-[#0f1622] shadow-2xl md:static md:w-80 md:shadow-none">
            <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
              <div>
                <p className="text-xs font-semibold text-white">Catálogo de Comandos</p>
                <p className="text-[10px] text-slate-400">
                  {filteredCatalog.length} de {CONSOLE_COMMANDS.length} comandos
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCatalogOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                title="Fechar catálogo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 border-b border-slate-800 p-2.5">
              <div className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0b1018] px-2 py-1">
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <input
                  type="search"
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  placeholder="Filtrar comando ou descrição..."
                  className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setCatalogCategory('todos')}
                  className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                    catalogCategory === 'todos'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Todos
                </button>
                {(Object.keys(CONSOLE_CATEGORY_LABELS) as ConsoleCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatalogCategory(cat)}
                    className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                      catalogCategory === cat
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {CONSOLE_CATEGORY_LABELS[cat].split('&')[0].trim()}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
              {filteredCatalog.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Nenhum comando encontrado.
                </p>
              ) : (
                filteredCatalog.map((cmd) => (
                  <div
                    key={cmd.name}
                    className="rounded-lg border border-slate-800 bg-[#0b1018] p-2.5 transition-colors hover:border-slate-700"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-wiki text-xs font-bold text-emerald-300">
                            {cmd.name}
                          </span>
                          {cmd.requiresAdmin && (
                            <span className="rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-semibold text-amber-300">
                              Admin
                            </span>
                          )}
                          {cmd.requiresStaff && (
                            <span className="rounded bg-sky-500/15 px-1 py-0.5 text-[9px] font-semibold text-sky-300">
                              Staff
                            </span>
                          )}
                        </div>
                        {cmd.aliases && cmd.aliases.length > 0 && (
                          <p className="mt-0.5 font-mono-wiki text-[10px] text-slate-500">
                            aliases: {cmd.aliases.join(', ')}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => insertCommand(cmd.examples[0] || cmd.name)}
                          className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                          title="Inserir na linha de comando"
                        >
                          Inserir
                        </button>
                        <button
                          type="button"
                          onClick={() => void runCommand(`help ${cmd.name}`)}
                          className="rounded border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-300 hover:bg-cyan-500/20"
                          title={`Executar help ${cmd.name}`}
                        >
                          ?
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-300">
                      {cmd.summary}
                    </p>
                    <p className="mt-1 truncate font-mono-wiki text-[10px] text-slate-400">
                      $ {cmd.usage}
                    </p>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
