import React, { type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  HardDrive,
  LayoutGrid,
  List as ListIcon,
  RefreshCw,
  Search,
} from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick: () => void;
}

interface OsExplorerChromeProps {
  breadcrumbs: BreadcrumbItem[];
  canGoBack?: boolean;
  canGoForward?: boolean;
  canGoUp?: boolean;
  onBack?: () => void;
  onForward?: () => void;
  onUp?: () => void;
  onRefresh?: () => void;
  search?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  viewMode?: 'grid' | 'list';
  onViewModeChange?: (mode: 'grid' | 'list') => void;
  toolbarActions?: ReactNode;
  sidebar: ReactNode;
  statusLeft: string;
  statusRight: string;
  children: ReactNode;
}

export function OsExplorerChrome({
  breadcrumbs,
  canGoBack = false,
  canGoForward = false,
  canGoUp = false,
  onBack,
  onForward,
  onUp,
  onRefresh,
  search,
  onSearchChange,
  searchPlaceholder = 'Filtrar pasta...',
  viewMode,
  onViewModeChange,
  toolbarActions,
  sidebar,
  statusLeft,
  statusRight,
  children,
}: OsExplorerChromeProps) {
  return (
    <div className="flex h-full flex-col bg-white text-slate-900 dark:bg-slate-950/70 dark:text-slate-100">
      {/* OS Explorer Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onBack}
            disabled={!canGoBack || !onBack}
            title="Voltar"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onForward}
            disabled={!canGoForward || !onForward}
            title="Avançar"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onUp}
            disabled={!canGoUp || !onUp}
            title="Pasta acima"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              title="Atualizar"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Clickable Breadcrumb Address Bar */}
        <div className="flex min-w-[180px] flex-1 items-center gap-1 overflow-x-auto rounded-lg border border-slate-300/80 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950">
          <HardDrive className="mr-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
          {breadcrumbs.map((b, idx) => (
            <React.Fragment key={`${b.label}-${idx}`}>
              {idx > 0 && <ChevronRight className="h-3 w-3 shrink-0 text-slate-400" />}
              <button
                type="button"
                onClick={b.onClick}
                className={`shrink-0 rounded px-1.5 py-0.5 whitespace-nowrap hover:bg-slate-100 dark:hover:bg-slate-800 ${
                  idx === breadcrumbs.length - 1
                    ? 'font-semibold text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {b.label}
              </button>
            </React.Fragment>
          ))}
        </div>

        {onSearchChange !== undefined && (
          <div className="relative w-44 sm:w-52">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full rounded-lg border border-slate-300/80 bg-white py-1 pr-2 pl-8 text-xs focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        )}

        {viewMode && onViewModeChange && (
          <div className="inline-flex rounded-lg border border-slate-300/80 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              title="Visualização em lista"
              onClick={() => onViewModeChange('list')}
              className={`rounded p-1 ${
                viewMode === 'list'
                  ? 'bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              <ListIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Visualização em grade"
              onClick={() => onViewModeChange('grid')}
              className={`rounded p-1 ${
                viewMode === 'grid'
                  ? 'bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {toolbarActions}
      </div>

      {/* Body: Left Directory Tree + Main Content */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside className="hidden w-56 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50/70 p-2 text-xs md:block dark:border-slate-800 dark:bg-slate-900/50">
          {sidebar}
        </aside>
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          {children}
        </div>
      </div>

      {/* OS Explorer Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <span className="tabular-nums">{statusLeft}</span>
        <span className="font-mono-wiki truncate">{statusRight}</span>
      </div>
    </div>
  );
}
