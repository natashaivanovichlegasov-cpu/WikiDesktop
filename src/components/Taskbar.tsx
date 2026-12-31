import { useEffect, useState } from 'react';
import {
  Rocket,
  Wrench,
  Layers,
  Bell,
  Sun,
  Moon,
  Search,
  Activity,
  Github,
} from 'lucide-react';
import { ASSETS } from '../lib/assets';
import type { DesktopWindowState, ThemeMode } from '../types/wiki';

interface TaskbarProps {
  windows: DesktopWindowState[];
  activeWindowId: string | null;
  activeMenu: 'start' | 'admin' | 'tools' | 'user' | 'notifications' | 'search' | null;
  unreadCount: number;
  theme: ThemeMode;
  onToggleMenu: (
    menu: 'start' | 'admin' | 'tools' | 'user' | 'notifications' | 'search'
  ) => void;
  onTaskbarWindowClick: (id: string) => void;
  onShowAllWindows: () => void;
  onOpenTaskManager: () => void;
  onToggleTheme: () => void;
  dirtyWindowIds?: string[];
}

export function Taskbar({
  windows,
  activeWindowId,
  activeMenu,
  unreadCount,
  theme,
  onToggleMenu,
  onTaskbarWindowClick,
  onShowAllWindows,
  onOpenTaskManager,
  onToggleTheme,
  dirtyWindowIds = [],
}: TaskbarProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const timeLabel = now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateLabel = now.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const btnBase =
    'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-sky-400';

  return (
    <footer
      data-ctx-taskbar="true"
      className="taskbar os-taskbar fixed right-0 bottom-0 left-0 z-[900] flex items-center justify-between gap-2 border-t border-slate-300/70 bg-slate-100/90 px-2.5 text-slate-800 backdrop-blur-xl dark:border-slate-800/90 dark:bg-slate-950/90 dark:text-slate-100"
    >
      <div className="taskbar-left flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
        <button
          id="startBtn"
          type="button"
          onClick={() => onToggleMenu('start')}
          className={`${btnBase} ${
            activeMenu === 'start'
              ? 'bg-sky-600 text-white'
              : 'bg-slate-200/80 text-slate-900 hover:bg-slate-300/80 dark:bg-slate-800/90 dark:text-white dark:hover:bg-slate-700'
          }`}
        >
          <Rocket className="h-3.5 w-3.5" />
          <span>Iniciar</span>
        </button>

        <button
          id="globalSearchBtn"
          type="button"
          onClick={() => onToggleMenu('search')}
          title="Pesquisa global (Ctrl+K)"
          aria-label="Pesquisa global"
          aria-expanded={activeMenu === 'search'}
          className={`inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border px-2.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 md:w-48 lg:w-56 ${
            activeMenu === 'search'
              ? 'border-sky-500/60 bg-sky-600 text-white'
              : 'border-slate-300/80 bg-white/80 text-slate-600 hover:bg-white hover:text-slate-900 dark:border-slate-700/80 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
          }`}
        >
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden truncate md:inline">Buscar no sistema...</span>
          <kbd
            className={`ml-auto hidden rounded px-1 py-0.5 font-mono-wiki text-[10px] lg:inline-block ${
              activeMenu === 'search'
                ? 'bg-sky-500/40 text-white'
                : 'border border-slate-300 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            Ctrl+K
          </kbd>
        </button>

        <button
          id="adminBtn"
          type="button"
          onClick={() => onToggleMenu('admin')}
          className={`${btnBase} ${
            activeMenu === 'admin'
              ? 'bg-sky-600 text-white'
              : 'hover:bg-slate-200/80 dark:hover:bg-slate-800'
          }`}
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded bg-white p-0.5 ring-1 ring-slate-300/70">
            <img
              src={ASSETS.coreEmblem}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          </span>
          <span className="hidden sm:inline">Wiki Desktop</span>
        </button>

        <button
          id="toolsBtn"
          type="button"
          onClick={() => onToggleMenu('tools')}
          className={`${btnBase} ${
            activeMenu === 'tools'
              ? 'bg-sky-600 text-white'
              : 'hover:bg-slate-200/80 dark:hover:bg-slate-800'
          }`}
        >
          <Wrench className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Ferramentas</span>
        </button>

        <div className="mx-1 h-5 w-px shrink-0 bg-slate-300 dark:bg-slate-800" />

        <div
          id="taskbarIcons"
          className="taskbar-icons flex min-w-0 items-center gap-1 overflow-x-auto"
        >
          {windows.map((w) => {
            const focused = !w.minimized && activeWindowId === w.id;
            const isDirty = dirtyWindowIds.includes(w.id);
            return (
              <button
                key={w.id}
                type="button"
                data-ctx-taskbar-win={w.id}
                onClick={() => onTaskbarWindowClick(w.id)}
                title={isDirty ? `${w.title} (alterações não salvas)` : w.title}
                className={`inline-flex h-8 max-w-[160px] shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  focused
                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-900 dark:border-sky-400/35 dark:bg-sky-500/20 dark:text-sky-100'
                    : w.minimized
                    ? 'border-transparent bg-transparent text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800/70'
                    : 'border-slate-300/70 bg-white/70 text-slate-700 hover:bg-white dark:border-slate-700/60 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {isDirty && (
                  <span
                    aria-label="Alterações não salvas"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                  />
                )}
                <span className="truncate">{w.title}</span>
              </button>
            );
          })}
        </div>

        <button
          id="taskManagerBtn"
          type="button"
          title="Gerenciador de Tarefas (Ctrl+Shift+Esc)"
          aria-label="Gerenciador de Tarefas"
          onClick={onOpenTaskManager}
          className="ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-400"
        >
          <Activity className="h-4 w-4" />
        </button>

        <button
          id="showAllBtn"
          type="button"
          title="Mostrar todas as janelas"
          aria-label="Mostrar todas as janelas"
          onClick={onShowAllWindows}
          className="show-all-windows inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <Layers className="h-4 w-4" />
        </button>
      </div>

      <div className="taskbar-right flex shrink-0 items-center gap-1.5">
        <a
          id="repoLinkBtn"
          href="https://github.com/natashaivanovichlegasov-cpu/WikiDesktop"
          target="_blank"
          rel="noopener noreferrer"
          title="Repositório no GitHub (WikiDesktop)"
          aria-label="Abrir repositório do projeto no GitHub"
          className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-sky-400 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <Github className="h-4 w-4 shrink-0" />
          <span className="hidden lg:inline">GitHub</span>
        </a>

        <button
          type="button"
          title={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
          aria-label="Alternar tema"
          onClick={onToggleTheme}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          id="notificationIcon"
          type="button"
          title="Notificações"
          aria-label="Notificações"
          onClick={() => onToggleMenu('notifications')}
          className={`relative inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
            activeMenu === 'notifications'
              ? 'bg-sky-600 text-white'
              : 'text-slate-600 hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
          }`}
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold tabular-nums text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onToggleMenu('user')}
          className="flex flex-col items-end justify-center rounded-md px-2 py-0.5 leading-tight transition-colors hover:bg-slate-200/80 dark:hover:bg-slate-800"
          title="Conta e data"
        >
          <span className="font-mono-wiki text-[11px] font-medium tabular-nums">
            {timeLabel}
          </span>
          <span className="font-mono-wiki hidden text-[10px] text-slate-500 tabular-nums sm:inline dark:text-slate-400">
            {dateLabel}
          </span>
        </button>
      </div>
    </footer>
  );
}
