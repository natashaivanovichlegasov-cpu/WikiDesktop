import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  HardDrive,
  LayoutGrid,
  List as ListIcon,
  PanelLeft,
  PanelRight,
  Pencil,
  RefreshCw,
  Search,
} from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick: () => void;
}

interface OsExplorerChromeProps {
  breadcrumbs: BreadcrumbItem[];
  addressPath?: string;
  onAddressSubmit?: (rawPath: string) => void;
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
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  viewMode?: 'grid' | 'list';
  onViewModeChange?: (mode: 'grid' | 'list') => void;
  toolbarActions?: ReactNode;
  sidebar: ReactNode;
  inspectorPane?: ReactNode;
  inspectorOpen?: boolean;
  onToggleInspector?: () => void;
  statusLeft: string;
  statusRight: string;
  contentNoScroll?: boolean;
  children: ReactNode;
}

export function OsExplorerChrome({
  breadcrumbs,
  addressPath,
  onAddressSubmit,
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
  searchInputRef,
  viewMode,
  onViewModeChange,
  toolbarActions,
  sidebar,
  inspectorPane,
  inspectorOpen = false,
  onToggleInspector,
  statusLeft,
  statusRight,
  contentNoScroll = false,
  children,
}: OsExplorerChromeProps) {
  const [editingAddress, setEditingAddress] = useState(false);
  const [draftAddress, setDraftAddress] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const addressInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingAddress) {
      addressInputRef.current?.focus();
      addressInputRef.current?.select();
    }
  }, [editingAddress]);

  const startEditingAddress = () => {
    if (!onAddressSubmit) return;
    setDraftAddress(addressPath ?? statusRight ?? '/');
    setEditingAddress(true);
  };

  const commitAddress = () => {
    if (onAddressSubmit) {
      onAddressSubmit(draftAddress);
    }
    setEditingAddress(false);
  };

  return (
    <div className="flex h-full flex-col bg-white text-slate-900 dark:bg-slate-950/70 dark:text-slate-100">
      {/* OS Explorer Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen((v) => !v)}
            title="Alternar painel lateral"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 md:hidden dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDesktopSidebarOpen((v) => !v)}
            title={desktopSidebarOpen ? 'Recolher painel lateral' : 'Mostrar painel lateral'}
            className={`hidden rounded-md p-1.5 transition-colors md:inline-flex ${
              desktopSidebarOpen
                ? 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
                : 'bg-sky-500/15 text-sky-700 hover:bg-sky-500/25 dark:text-sky-300'
            }`}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onBack}
            disabled={!canGoBack || !onBack}
            title="Voltar (Alt+←)"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onForward}
            disabled={!canGoForward || !onForward}
            title="Avançar (Alt+→)"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onUp}
            disabled={!canGoUp || !onUp}
            title="Pasta acima (Backspace)"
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

        {/* Clickable / Editable Breadcrumb Address Bar */}
        {editingAddress && onAddressSubmit ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitAddress();
            }}
            className="flex min-w-[180px] flex-1 items-center gap-1.5 rounded-lg border border-sky-500 bg-white px-2.5 py-1 text-xs ring-1 ring-sky-500/30 dark:bg-slate-950"
          >
            <HardDrive className="h-3.5 w-3.5 shrink-0 text-sky-500" />
            <input
              ref={addressInputRef}
              type="text"
              value={draftAddress}
              onChange={(e) => setDraftAddress(e.target.value)}
              onBlur={() => setEditingAddress(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setEditingAddress(false);
                }
              }}
              placeholder="/indice/categorias/Sistema"
              className="w-full bg-transparent font-mono-wiki text-xs text-slate-900 focus:outline-none dark:text-white"
            />
          </form>
        ) : (
          <div
            onDoubleClick={startEditingAddress}
            className="flex min-w-[180px] flex-1 items-center gap-1 overflow-x-auto rounded-lg border border-slate-300/80 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <HardDrive className="mr-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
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
            {onAddressSubmit && (
              <button
                type="button"
                onClick={startEditingAddress}
                title="Digitar caminho diretamente"
                className="ml-1 shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Pencil className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {onSearchChange !== undefined && (
          <div className="relative w-44 sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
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

        {onToggleInspector && (
          <button
            type="button"
            title={inspectorOpen ? 'Ocultar painel de detalhes' : 'Mostrar painel de detalhes'}
            onClick={onToggleInspector}
            className={`rounded-lg border p-1.5 transition-colors ${
              inspectorOpen
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'border-slate-300/80 bg-white text-slate-500 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:hover:text-slate-200'
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
          </button>
        )}

        {toolbarActions}
      </div>

      {/* Body: Left Directory Tree + Main Content + Optional Right Inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Sidebar */}
        {desktopSidebarOpen && (
          <aside className="hidden w-60 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50/70 p-2 text-xs md:block dark:border-slate-800 dark:bg-slate-900/50">
            {sidebar}
          </aside>
        )}

        {/* Mobile Drawer Sidebar */}
        {mobileSidebarOpen && (
          <div className="absolute inset-0 z-30 flex md:hidden">
            <aside
              onClick={() => setMobileSidebarOpen(false)}
              className="w-64 max-w-[80%] overflow-y-auto border-r border-slate-200 bg-slate-50 p-2 text-xs shadow-xl dark:border-slate-800 dark:bg-slate-900"
            >
              {sidebar}
            </aside>
            <button
              type="button"
              aria-label="Fechar painel lateral"
              onClick={() => setMobileSidebarOpen(false)}
              className="flex-1 bg-slate-950/40"
            />
          </div>
        )}

        <div
          className={`flex min-h-0 min-w-0 flex-1 flex-col ${
            contentNoScroll ? 'overflow-hidden' : 'overflow-y-auto'
          }`}
        >
          {children}
        </div>

        {inspectorOpen && inspectorPane && (
          <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-slate-200 bg-slate-50/80 p-3.5 text-xs lg:block dark:border-slate-800 dark:bg-slate-900/60">
            {inspectorPane}
          </aside>
        )}
      </div>

      {/* OS Explorer Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <span className="tabular-nums">{statusLeft}</span>
        <span className="font-mono-wiki truncate">{statusRight}</span>
      </div>
    </div>
  );
}
