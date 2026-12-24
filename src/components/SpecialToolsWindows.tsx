import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  FilePlus,
  History,
  Users,
  Code2,
  Download,
  RotateCcw,
  Bookmark,
  FileText,
  Folder,
  FolderOpen,
  Tag,
  Shield,
  ShieldAlert,
  Check,
  Bell,
  Trash2,
  Palette,
  Image as ImageIcon,
  HardDrive,
  User as UserIcon,
  LogOut,
  Settings,
  Compass,
  FilePenLine,
  ChevronDown,
  ChevronUp,
  Eye,
} from 'lucide-react';
import type {
  AppNotification,
  PublicUser,
  RecentChange,
  ThemeMode,
  WallpaperId,
  WikiBot,
  WikiNamespace,
  WikiPage,
  WikiPageStatus,
  WikiTemplate,
} from '../types/wiki';
import { NAMESPACE_LABELS, STATUS_LABELS } from '../lib/wikitext';
import { parseCsvList, slugify } from '../lib/validation';
import { WALLPAPERS } from '../lib/assets';
import {
  createWikiPage,
  fetchContributors,
  isVerifiedLoggedInUser,
  updatePublicBio,
} from '../services/wikiService';
import { isAdminTemplate } from '../services/governanceService';
import { WikiRenderer } from './WikiRenderer';
import { RichWikiEditor } from './RichWikiEditor';
import { OsExplorerChrome } from './OsExplorerChrome';
import { UserAvatar } from './UserAvatar';
import { UserAvatarEditor } from './UserAvatarEditor';
import { WikiCategoryPicker } from './WikiCategoryPicker';
import {
  isAdminOnlyWikiCategory,
  sanitizeWikiCategories,
} from '../lib/wikiCategories';
import { SpamAlertModal } from './SpamAlertModal';
import {
  appendPossibleSpamTag,
  prependPossibleSpamNotice,
  runSpamBotsCheck,
  toSpamFlagPayload,
  type SpamScanReport,
} from '../lib/spamCheck';

function useExplorerHistory(initialPath: string) {
  const [history, setHistory] = useState<string[]>([initialPath]);
  const [index, setIndex] = useState(0);
  const current = history[index] ?? initialPath;

  const navigate = (next: string) => {
    if (next === current) return;
    setHistory((prev) => {
      const sliced = prev.slice(0, index + 1);
      return [...sliced, next];
    });
    setIndex((i) => i + 1);
  };

  const resetTo = (path: string) => {
    setHistory([path]);
    setIndex(0);
  };

  const back = () => setIndex((i) => Math.max(0, i - 1));
  const forward = () => setIndex((i) => Math.min(history.length - 1, i + 1));

  return {
    current,
    navigate,
    resetTo,
    back,
    forward,
    canBack: index > 0,
    canForward: index < history.length - 1,
  };
}

// ------------------------------------------------------------------
// 1. Explorer Window (Administração > Categorias, Tags, Namespaces, Vigias, Rascunhos)
// ------------------------------------------------------------------
interface ExplorerWindowProps {
  pages: WikiPage[];
  drafts: WikiPage[];
  watchlistIds: string[];
  initialFilter?: 'all' | 'categories' | 'tags' | 'drafts' | 'watchlist';
  onOpenPage: (pageId: string) => void;
  onOpenNewPage: () => void;
}

export function ExplorerWindow({
  pages,
  drafts,
  watchlistIds,
  initialFilter = 'all',
  onOpenPage,
  onOpenNewPage,
}: ExplorerWindowProps) {
  const filterToPath = (f: string) => {
    if (f === 'categories') return 'wiki/categorias';
    if (f === 'tags') return 'wiki/tags';
    if (f === 'drafts') return 'wiki/rascunhos';
    if (f === 'watchlist') return 'wiki/vigias';
    return 'wiki/todas';
  };

  const nav = useExplorerHistory(filterToPath(initialFilter));
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    nav.resetTo(filterToPath(initialFilter));
    setSelectedKey(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFilter]);

  const categoriesMap = useMemo(() => {
    const map = new Map<string, WikiPage[]>();
    for (const p of pages) {
      for (const c of p.categories) {
        const list = map.get(c) ?? [];
        list.push(p);
        map.set(c, list);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  }, [pages]);

  const tagsMap = useMemo(() => {
    const map = new Map<string, WikiPage[]>();
    for (const p of pages) {
      for (const t of p.tags) {
        const list = map.get(t) ?? [];
        list.push(p);
        map.set(t, list);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [pages]);

  const namespaceEntries = useMemo(
    () =>
      (Object.keys(NAMESPACE_LABELS) as WikiNamespace[]).map((ns) => ({
        ns,
        label: NAMESPACE_LABELS[ns],
        pages: ns === 'rascunho' ? drafts : pages.filter((p) => p.namespace === ns),
      })),
    [pages, drafts]
  );

  const segments = nav.current.split('/').filter(Boolean);
  const section = segments[1] ?? 'todas';
  const groupName = segments[2] ? decodeURIComponent(segments[2]) : null;

  interface IndexEntry {
    key: string;
    name: string;
    typeLabel: string;
    meta: string;
    countOrRating: string;
    isFolder: boolean;
    targetPath?: string;
    pageId?: string;
    icon: React.ReactNode;
  }

  const rawEntries = useMemo<IndexEntry[]>(() => {
    const q = search.trim().toLowerCase();

    if (nav.current === 'wiki') {
      return [
        { key: 'f-todas', name: 'Todas as Páginas', typeLabel: 'Pasta', meta: 'Acervo publicado', countOrRating: `${pages.length} itens`, isFolder: true, targetPath: 'wiki/todas', icon: <Folder className="h-4 w-4 text-amber-500" /> },
        { key: 'f-categorias', name: 'Categorias', typeLabel: 'Pasta de Categorias', meta: 'Classificação temática', countOrRating: `${categoriesMap.length} pastas`, isFolder: true, targetPath: 'wiki/categorias', icon: <Folder className="h-4 w-4 text-amber-500" /> },
        { key: 'f-tags', name: 'Tags', typeLabel: 'Pasta de Tags', meta: 'Etiquetas Wikidot', countOrRating: `${tagsMap.length} pastas`, isFolder: true, targetPath: 'wiki/tags', icon: <Folder className="h-4 w-4 text-amber-500" /> },
        { key: 'f-namespaces', name: 'Namespaces', typeLabel: 'Pasta de Sistema', meta: 'Prefixos estruturais', countOrRating: `${namespaceEntries.length} pastas`, isFolder: true, targetPath: 'wiki/namespaces', icon: <Folder className="h-4 w-4 text-sky-500" /> },
        { key: 'f-vigias', name: 'Vigias', typeLabel: 'Pasta do Usuário', meta: 'Páginas monitoradas', countOrRating: `${watchlistIds.length} itens`, isFolder: true, targetPath: 'wiki/vigias', icon: <Bookmark className="h-4 w-4 text-amber-500" /> },
        { key: 'f-rascunhos', name: 'Rascunhos', typeLabel: 'Pasta Privada', meta: 'Páginas em edição', countOrRating: `${drafts.length} itens`, isFolder: true, targetPath: 'wiki/rascunhos', icon: <FilePenLine className="h-4 w-4 text-emerald-500" /> },
      ];
    }

    if (section === 'categorias' && !groupName) {
      return categoriesMap
        .filter(([cat]) => !q || cat.toLowerCase().includes(q))
        .map(([cat, list]) => ({
          key: `cat-${cat}`,
          name: cat,
          typeLabel: 'Pasta de Categoria',
          meta: 'Categoria Wiki',
          countOrRating: `${list.length} ${list.length === 1 ? 'artigo' : 'artigos'}`,
          isFolder: true,
          targetPath: `wiki/categorias/${encodeURIComponent(cat)}`,
          icon: <Folder className="h-4 w-4 text-amber-500" />,
        }));
    }

    if (section === 'tags' && !groupName) {
      return tagsMap
        .filter(([t]) => !q || t.toLowerCase().includes(q))
        .map(([t, list]) => ({
          key: `tag-${t}`,
          name: `#${t}`,
          typeLabel: 'Pasta de Tag',
          meta: 'Etiqueta',
          countOrRating: `${list.length} ${list.length === 1 ? 'artigo' : 'artigos'}`,
          isFolder: true,
          targetPath: `wiki/tags/${encodeURIComponent(t)}`,
          icon: <Tag className="h-4 w-4 text-emerald-500" />,
        }));
    }

    if (section === 'namespaces' && !groupName) {
      return namespaceEntries
        .filter((n) => !q || n.label.toLowerCase().includes(q) || n.ns.toLowerCase().includes(q))
        .map((n) => ({
          key: `ns-${n.ns}`,
          name: `${n.ns}:`,
          typeLabel: 'Pasta de Namespace',
          meta: n.label,
          countOrRating: `${n.pages.length} itens`,
          isFolder: true,
          targetPath: `wiki/namespaces/${encodeURIComponent(n.ns)}`,
          icon: <Folder className="h-4 w-4 text-sky-500" />,
        }));
    }

    let list: WikiPage[] = pages;
    if (section === 'rascunhos') list = drafts;
    else if (section === 'vigias') list = pages.filter((p) => watchlistIds.includes(p.id));
    else if (section === 'categorias' && groupName) {
      list = pages.filter((p) => p.categories.includes(groupName));
    } else if (section === 'tags' && groupName) {
      list = pages.filter((p) => p.tags.includes(groupName));
    } else if (section === 'namespaces' && groupName) {
      list =
        groupName === 'rascunho'
          ? drafts
          : pages.filter((p) => p.namespace === groupName);
    }

    return list
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      )
      .map((p) => ({
        key: `pg-${p.id}`,
        name: p.title,
        typeLabel: `Artigo (${NAMESPACE_LABELS[p.namespace] || p.namespace})`,
        meta: `${p.slug} · ${STATUS_LABELS[p.status]}`,
        countOrRating: `rev.${p.revisionCount} · ${p.rating > 0 ? `+${p.rating}` : p.rating}`,
        isFolder: false,
        pageId: p.id,
        icon: <FileText className="h-4 w-4 text-sky-500" />,
      }));
  }, [nav.current, section, groupName, pages, drafts, watchlistIds, categoriesMap, tagsMap, namespaceEntries, search]);

  const breadcrumbs = segments.map((seg, i) => {
    const target = segments.slice(0, i + 1).join('/');
    const label =
      seg === 'wiki'
        ? 'Administração & Índice'
        : seg === 'todas'
        ? 'Todas as Páginas'
        : seg === 'categorias'
        ? 'Categorias'
        : seg === 'tags'
        ? 'Tags'
        : seg === 'namespaces'
        ? 'Namespaces'
        : seg === 'vigias'
        ? 'Vigias'
        : seg === 'rascunhos'
        ? 'Rascunhos'
        : decodeURIComponent(seg);
    return { label, onClick: () => nav.navigate(target) };
  });

  const canUp = segments.length > 1;
  const goUp = () => {
    if (!canUp) return;
    nav.navigate(segments.slice(0, -1).join('/'));
  };

  const openItem = (item: IndexEntry) => {
    if (item.isFolder && item.targetPath) {
      nav.navigate(item.targetPath);
      setSelectedKey(null);
    } else if (item.pageId) {
      onOpenPage(item.pageId);
    }
  };

  const sideBtn = (label: string, path: string, icon: React.ReactNode, count?: number) => {
    const active = nav.current === path || (path !== 'wiki' && nav.current.startsWith(`${path}/`));
    return (
      <button
        type="button"
        onClick={() => {
          nav.navigate(path);
          setSelectedKey(null);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
          active
            ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
            : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {icon}
          <span className="truncate">{label}</span>
        </span>
        {count !== undefined && (
          <span className="font-mono-wiki text-[10px] text-slate-400 tabular-nums">
            {count}
          </span>
        )}
      </button>
    );
  };

  const sidebar = (
    <div className="space-y-0.5">
      <p className="px-2 pt-1 pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        Índice da Wiki
      </p>
      {sideBtn('Raiz da Wiki', 'wiki', <FolderOpen className="h-3.5 w-3.5 text-amber-500" />)}
      {sideBtn('Todas as Páginas', 'wiki/todas', <Compass className="h-3.5 w-3.5 text-sky-500" />, pages.length)}
      {sideBtn('Categorias', 'wiki/categorias', <Folder className="h-3.5 w-3.5 text-amber-500" />, categoriesMap.length)}
      {sideBtn('Tags', 'wiki/tags', <Tag className="h-3.5 w-3.5 text-emerald-500" />, tagsMap.length)}
      {sideBtn('Namespaces', 'wiki/namespaces', <HardDrive className="h-3.5 w-3.5 text-sky-500" />, namespaceEntries.length)}
      <div className="my-2 h-px bg-slate-200 dark:bg-slate-800" />
      <p className="px-2 pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        Pastas Pessoais
      </p>
      {sideBtn('Vigias', 'wiki/vigias', <Bookmark className="h-3.5 w-3.5 text-amber-500" />, watchlistIds.length)}
      {sideBtn('Rascunhos', 'wiki/rascunhos', <FilePenLine className="h-3.5 w-3.5 text-emerald-500" />, drafts.length)}
    </div>
  );

  const selectedEntry = rawEntries.find((e) => e.key === selectedKey);

  return (
    <OsExplorerChrome
      breadcrumbs={breadcrumbs}
      canGoBack={nav.canBack}
      canGoForward={nav.canForward}
      canGoUp={canUp}
      onBack={nav.back}
      onForward={nav.forward}
      onUp={goUp}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Filtrar pasta ou artigo..."
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      toolbarActions={
        <button
          type="button"
          onClick={onOpenNewPage}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
        >
          <FilePlus className="h-3.5 w-3.5" />
          Nova Página
        </button>
      }
      sidebar={sidebar}
      statusLeft={`${rawEntries.length} ${rawEntries.length === 1 ? 'item' : 'itens'}${
        selectedEntry ? ` · ${selectedEntry.name} (${selectedEntry.typeLabel})` : ''
      }`}
      statusRight={nav.current}
    >
      {rawEntries.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          <FolderOpen className="mb-2 h-8 w-8 opacity-45" />
          <p>Nenhum item encontrado nesta pasta.</p>
        </div>
      ) : viewMode === 'list' ? (
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-slate-100/95 text-slate-600 backdrop-blur-sm dark:bg-slate-900/95 dark:text-slate-400">
            <tr>
              <th className="border-b border-slate-200 px-3.5 py-2 font-semibold dark:border-slate-800">
                Nome
              </th>
              <th className="border-b border-slate-200 px-3.5 py-2 font-semibold dark:border-slate-800">
                Tipo
              </th>
              <th className="hidden border-b border-slate-200 px-3.5 py-2 font-semibold sm:table-cell dark:border-slate-800">
                Detalhes
              </th>
              <th className="border-b border-slate-200 px-3.5 py-2 text-right font-semibold dark:border-slate-800">
                Resumo
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {rawEntries.map((entry) => {
              const selected = selectedKey === entry.key;
              return (
                <tr
                  key={entry.key}
                  onClick={() => setSelectedKey(entry.key)}
                  onDoubleClick={() => openItem(entry)}
                  className={`cursor-pointer select-none transition-colors ${
                    selected
                      ? 'bg-sky-500/15 text-slate-950 dark:text-white'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                  }`}
                >
                  <td className="px-3.5 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {entry.icon}
                      <span className="truncate font-medium">{entry.name}</span>
                    </div>
                  </td>
                  <td className="px-3.5 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300">
                    {entry.typeLabel}
                  </td>
                  <td className="hidden truncate px-3.5 py-2 font-mono-wiki text-[11px] text-slate-500 sm:table-cell dark:text-slate-400">
                    {entry.meta}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono-wiki whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">
                    {entry.countOrRating}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {rawEntries.map((entry) => {
            const selected = selectedKey === entry.key;
            return (
              <button
                key={entry.key}
                type="button"
                onClick={() => setSelectedKey(entry.key)}
                onDoubleClick={() => openItem(entry)}
                className={`flex flex-col items-center gap-1.5 rounded-xl p-3 text-center transition-colors ${
                  selected
                    ? 'bg-sky-500/15 ring-1 ring-sky-500/50'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-900/70'
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-900">
                  {entry.icon}
                </div>
                <span className="line-clamp-2 w-full text-xs font-medium break-words">
                  {entry.name}
                </span>
                <span className="line-clamp-1 text-[10px] text-slate-500 dark:text-slate-400">
                  {entry.countOrRating}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </OsExplorerChrome>
  );
}

// ------------------------------------------------------------------
// 2. Recent Changes / Artigos Recentes Window (OS File Explorer View)
// ------------------------------------------------------------------
interface RecentChangesWindowProps {
  changes: RecentChange[];
  onOpenPage: (pageId: string) => void;
}

const ACTION_LABELS: Record<RecentChange['action'], string> = {
  create: 'Criação',
  edit: 'Edição',
  comment: 'Discussão',
  vote: 'Voto',
  status: 'Estado',
};

export function RecentChangesWindow({
  changes,
  onOpenPage,
}: RecentChangesWindowProps) {
  const nav = useExplorerHistory('artigos-recentes/todos');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const actionFilter = (nav.current.split('/')[1] ?? 'todos') as
    | 'todos'
    | RecentChange['action'];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return changes.filter((c) => {
      if (actionFilter !== 'todos' && c.action !== actionFilter) return false;
      if (!q) return true;
      return (
        c.pageTitle.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.editorName.toLowerCase().includes(q) ||
        c.namespace.toLowerCase().includes(q)
      );
    });
  }, [changes, actionFilter, search]);

  const counts = useMemo(
    () => ({
      todos: changes.length,
      create: changes.filter((c) => c.action === 'create').length,
      edit: changes.filter((c) => c.action === 'edit').length,
      comment: changes.filter((c) => c.action === 'comment').length,
      status: changes.filter((c) => c.action === 'status').length,
    }),
    [changes]
  );

  const breadcrumbs = [
    { label: 'Artigos Recentes', onClick: () => nav.navigate('artigos-recentes/todos') },
    ...(actionFilter !== 'todos'
      ? [{ label: ACTION_LABELS[actionFilter] || actionFilter, onClick: () => undefined }]
      : []),
  ];

  const folderBtn = (label: string, key: 'todos' | RecentChange['action'], count: number) => {
    const active = actionFilter === key;
    return (
      <button
        type="button"
        onClick={() => {
          nav.navigate(`artigos-recentes/${key}`);
          setSelectedId(null);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left ${
          active
            ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
            : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {active ? (
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          ) : (
            <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          )}
          <span className="truncate">{label}</span>
        </span>
        <span className="font-mono-wiki text-[10px] text-slate-400 tabular-nums">{count}</span>
      </button>
    );
  };

  const selectedItem = filtered.find((c) => c.id === selectedId);

  const formatDt = (c: RecentChange) => {
    const dt = c.createdAt?.toDate?.();
    return dt
      ? dt.toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'agora';
  };

  return (
    <OsExplorerChrome
      breadcrumbs={breadcrumbs}
      canGoBack={nav.canBack}
      canGoForward={nav.canForward}
      canGoUp={actionFilter !== 'todos'}
      onBack={nav.back}
      onForward={nav.forward}
      onUp={() => nav.navigate('artigos-recentes/todos')}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Buscar artigo ou autor..."
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      sidebar={
        <div className="space-y-0.5">
          <p className="px-2 pt-1 pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Artigos Recentes
          </p>
          {folderBtn('Todos os registros', 'todos', counts.todos)}
          {folderBtn('Criações', 'create', counts.create)}
          {folderBtn('Edições', 'edit', counts.edit)}
          {folderBtn('Discussões', 'comment', counts.comment)}
          {folderBtn('Alterações de Estado', 'status', counts.status)}
        </div>
      }
      statusLeft={`${filtered.length} ${filtered.length === 1 ? 'registro' : 'registros'}${
        selectedItem ? ` · ${selectedItem.pageTitle} (${ACTION_LABELS[selectedItem.action]})` : ''
      }`}
      statusRight={nav.current}
    >
      {filtered.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          <History className="mb-2 h-8 w-8 opacity-45" />
          <p>Nenhum artigo recente nesta pasta.</p>
        </div>
      ) : viewMode === 'list' ? (
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-slate-100/95 text-slate-600 backdrop-blur-sm dark:bg-slate-900/95 dark:text-slate-400">
            <tr>
              <th className="border-b border-slate-200 px-3.5 py-2 font-semibold dark:border-slate-800">
                Artigo / Resumo
              </th>
              <th className="border-b border-slate-200 px-3.5 py-2 font-semibold dark:border-slate-800">
                Tipo
              </th>
              <th className="hidden border-b border-slate-200 px-3.5 py-2 font-semibold sm:table-cell dark:border-slate-800">
                Editor
              </th>
              <th className="border-b border-slate-200 px-3.5 py-2 text-right font-semibold dark:border-slate-800">
                Data
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filtered.map((item) => {
              const selected = selectedId === item.id;
              return (
                <tr
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  onDoubleClick={() => onOpenPage(item.pageId)}
                  className={`cursor-pointer select-none transition-colors ${
                    selected
                      ? 'bg-sky-500/15 text-slate-950 dark:text-white'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                  }`}
                >
                  <td className="px-3.5 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-sky-500" />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{item.pageTitle}</p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {item.summary}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3.5 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300">
                    <p>
                      {ACTION_LABELS[item.action]} · {item.namespace}:
                    </p>
                    <p
                      className={`text-[10px] font-medium ${
                        item.patrolled
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {item.patrolled
                        ? `Patrulhada${item.patrolledByName ? ` (${item.patrolledByName})` : ''}`
                        : 'Pendente'}
                    </p>
                  </td>
                  <td className="hidden px-3.5 py-2 whitespace-nowrap text-slate-500 sm:table-cell dark:text-slate-400">
                    {item.editorName}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono-wiki whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">
                    {formatDt(item)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 md:grid-cols-4">
          {filtered.map((item) => {
            const selected = selectedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                onDoubleClick={() => onOpenPage(item.pageId)}
                className={`flex flex-col items-center gap-1.5 rounded-xl p-3 text-center transition-colors ${
                  selected
                    ? 'bg-sky-500/15 ring-1 ring-sky-500/50'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-900/70'
                }`}
              >
                <FileText className="h-8 w-8 text-sky-500" />
                <span className="line-clamp-2 w-full text-xs font-medium break-words">
                  {item.pageTitle}
                </span>
                <span className="line-clamp-1 text-[10px] text-slate-500 dark:text-slate-400">
                  {ACTION_LABELS[item.action]} · {formatDt(item)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </OsExplorerChrome>
  );
}

// ------------------------------------------------------------------
// 3. Contributors Window
// ------------------------------------------------------------------
export function ContributorsWindow() {
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void fetchContributors()
      .then((list) => {
        if (active) setUsers(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70">
        <Users className="h-4 w-4 text-sky-500" />
        <h3 className="text-sm font-semibold">Contribuidores do Acervo</h3>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {loading ? (
          <p className="p-4 text-xs text-slate-500">Carregando perfis...</p>
        ) : users.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">Nenhum colaborador listado ainda.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {users.map((u) => (
              <div
                key={u.uid}
                className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <UserAvatar
                  uid={u.uid}
                  fallbackUrl={u.photoURL}
                  displayName={u.displayName}
                  className="h-11 w-11"
                  textClassName="text-sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{u.displayName}</p>
                    <span className="shrink-0 font-mono-wiki text-xs text-slate-500 tabular-nums">
                      {u.editsCount} ed.
                    </span>
                  </div>
                  <p className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <Shield className="h-3 w-3 text-sky-500" />
                    {u.role === 'admin'
                      ? 'Administrador'
                      : u.role === 'bureaucrat'
                      ? 'Burocrata'
                      : 'Editor'}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {u.bio}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// 4. Sandbox / Wikitext Lab Window
// ------------------------------------------------------------------
const SANDBOX_SAMPLE = `== Laboratório de Sintaxe ==

Teste marcações inspiradas em **MediaWiki**, **Wikidot** e **Fandom** antes de publicar um verbete.

[[note]]
Links como [[inicio|Página Inicial]] funcionam diretamente aqui!
[[/note]]

=== Exemplo de Tabela ===

|| Sintaxe || Resultado ||
|| **negrito** || Texto em destaque ||
|| *itálico* || Texto enfatizado ||
|| [[slug]] || Link interno automático ||

> E onde o rei é um mentiroso, o rebelde é a verdade.`;

interface SandboxWindowProps {
  allPages: WikiPage[];
  templates?: WikiTemplate[];
  onNavigateSlug: (slugOrTitle: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function SandboxWindow({
  allPages,
  templates = [],
  onNavigateSlug,
  onDirtyChange,
}: SandboxWindowProps) {
  const [source, setSource] = useState(SANDBOX_SAMPLE);

  useEffect(() => {
    onDirtyChange?.(source !== SANDBOX_SAMPLE);
  }, [onDirtyChange, source]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex items-center gap-2">
          <Code2 className="h-4 w-4 text-sky-500" />
          <h3 className="text-sm font-semibold">Laboratório Wikitext</h3>
        </div>
        <button
          type="button"
          onClick={() => setSource(SANDBOX_SAMPLE)}
          className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          Restaurar exemplo
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <RichWikiEditor
          value={source}
          onChange={setSource}
          allPages={allPages}
          templates={templates}
          onNavigateSlug={onNavigateSlug}
          minHeightClass="min-h-[380px]"
          defaultViewMode="split"
        />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// 5. Settings & User Page Tabs Window (OS File Explorer View)
// ------------------------------------------------------------------
interface SettingsWindowProps {
  user: User;
  publicUser: PublicUser | null;
  wallpaper: WallpaperId;
  theme: ThemeMode;
  pages: WikiPage[];
  drafts: WikiPage[];
  watchlistIds: string[];
  notifications: AppNotification[];
  initialSection?: string;
  onChangeWallpaper: (wp: WallpaperId) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onResetIcons: () => void;
  onProfileUpdated: (displayName: string, bio: string) => void;
  onOpenPage: (pageId: string) => void;
  onToggleWatchlist: (pageId: string) => void;
  onMarkNotifRead: (id: string) => void;
  onDeleteNotif: (id: string) => void;
  onLogout: () => void;
}

export function SettingsWindow({
  user,
  publicUser,
  wallpaper,
  theme,
  pages,
  drafts,
  watchlistIds,
  notifications,
  initialSection = 'administracao',
  onChangeWallpaper,
  onChangeTheme,
  onResetIcons,
  onProfileUpdated,
  onOpenPage,
  onToggleWatchlist,
  onMarkNotifRead,
  onDeleteNotif,
  onLogout,
}: SettingsWindowProps) {
  const nav = useExplorerHistory(initialSection);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState(publicUser?.displayName || '');
  const [bio, setBio] = useState(publicUser?.bio || '');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialSection) {
      nav.resetTo(initialSection);
      setSelectedKey(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSection]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePublicBio(user.uid, displayName.trim(), bio.trim());
    onProfileUpdated(displayName.trim(), bio.trim());
    setSavedMsg('Perfil atualizado.');
    window.setTimeout(() => setSavedMsg(null), 2500);
  };

  const handleExportJson = () => {
    const data = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        source: 'Wiki Desktop',
        pages: pages.map((p) => ({
          slug: p.slug,
          namespace: p.namespace,
          title: p.title,
          subtitle: p.subtitle,
          content: p.content,
          tags: p.tags,
          categories: p.categories,
          status: p.status,
          rating: p.rating,
        })),
      },
      null,
      2
    );
    const blob = new Blob([data], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wazzimagiygg-wiki-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const watchlistPages = pages.filter((p) => watchlistIds.includes(p.id));
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const folderItems = [
    {
      key: 'cfg-wallpaper',
      path: 'administracao/configuracoes/papel-de-parede',
      name: 'Papel de Parede',
      group: 'Configurações da Wiki',
      typeLabel: 'Pasta de Configuração',
      detail: WALLPAPERS[wallpaper].label,
      icon: <ImageIcon className="h-4 w-4 text-sky-500" />,
    },
    {
      key: 'cfg-tema',
      path: 'administracao/configuracoes/aparencia',
      name: 'Aparência (Tema)',
      group: 'Configurações da Wiki',
      typeLabel: 'Pasta de Configuração',
      detail: theme === 'dark' ? 'Escuro' : 'Claro',
      icon: <Palette className="h-4 w-4 text-indigo-500" />,
    },
    {
      key: 'cfg-backup',
      path: 'administracao/configuracoes/manutencao',
      name: 'Manutenção & Backup',
      group: 'Configurações da Wiki',
      typeLabel: 'Pasta de Administração',
      detail: 'Ícones e exportação .json',
      icon: <HardDrive className="h-4 w-4 text-emerald-500" />,
    },
    {
      key: 'usr-perfil',
      path: 'administracao/usuario/perfil',
      name: 'Perfil Público',
      group: 'Página do Usuário',
      typeLabel: 'Aba do Usuário',
      detail: publicUser?.displayName || 'Colaborador',
      icon: <UserIcon className="h-4 w-4 text-sky-500" />,
    },
    {
      key: 'usr-vigias',
      path: 'administracao/usuario/vigias',
      name: 'Vigias',
      group: 'Página do Usuário',
      typeLabel: 'Aba do Usuário',
      detail: `${watchlistPages.length} páginas`,
      icon: <Bookmark className="h-4 w-4 text-amber-500" />,
    },
    {
      key: 'usr-rascunhos',
      path: 'administracao/usuario/rascunhos',
      name: 'Rascunhos',
      group: 'Página do Usuário',
      typeLabel: 'Aba do Usuário',
      detail: `${drafts.length} rascunhos`,
      icon: <FilePenLine className="h-4 w-4 text-emerald-500" />,
    },
    {
      key: 'usr-notificacoes',
      path: 'administracao/usuario/notificacoes',
      name: 'Notificações',
      group: 'Página do Usuário',
      typeLabel: 'Aba do Usuário',
      detail: `${unreadNotifs} não lidas`,
      icon: <Bell className="h-4 w-4 text-rose-500" />,
    },
    {
      key: 'usr-conta',
      path: 'administracao/usuario/conta',
      name: 'Conta & Sessão',
      group: 'Página do Usuário',
      typeLabel: 'Aba do Usuário',
      detail: user.email || 'Google Auth',
      icon: <Shield className="h-4 w-4 text-slate-500" />,
    },
  ];

  const segments = nav.current.split('/').filter(Boolean);
  const breadcrumbs = segments.map((seg, i) => {
    const target = segments.slice(0, i + 1).join('/');
    const labels: Record<string, string> = {
      administracao: 'Administração',
      configuracoes: 'Configurações',
      usuario: 'Página do Usuário',
      'papel-de-parede': 'Papel de Parede',
      aparencia: 'Aparência',
      manutencao: 'Manutenção & Backup',
      perfil: 'Perfil Público',
      vigias: 'Vigias',
      rascunhos: 'Rascunhos',
      notificacoes: 'Notificações',
      conta: 'Conta & Sessão',
    };
    return { label: labels[seg] || seg, onClick: () => nav.navigate(target) };
  });

  const treeItem = (label: string, path: string, icon: React.ReactNode) => {
    const active = nav.current === path;
    return (
      <button
        type="button"
        onClick={() => {
          nav.navigate(path);
          setSelectedKey(null);
        }}
        className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors ${
          active
            ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
            : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
        }`}
      >
        {icon}
        <span className="truncate">{label}</span>
      </button>
    );
  };

  const renderFolderListing = (items: typeof folderItems) =>
    viewMode === 'list' ? (
      <table className="w-full border-collapse text-left text-xs">
        <thead className="sticky top-0 bg-slate-100/95 text-slate-600 backdrop-blur-sm dark:bg-slate-900/95 dark:text-slate-400">
          <tr>
            <th className="border-b border-slate-200 px-3.5 py-2 font-semibold dark:border-slate-800">
              Nome
            </th>
            <th className="border-b border-slate-200 px-3.5 py-2 font-semibold dark:border-slate-800">
              Tipo
            </th>
            <th className="border-b border-slate-200 px-3.5 py-2 text-right font-semibold dark:border-slate-800">
              Estado atual
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {items.map((item) => (
            <tr
              key={item.key}
              onClick={() => setSelectedKey(item.key)}
              onDoubleClick={() => nav.navigate(item.path)}
              className={`cursor-pointer select-none transition-colors ${
                selectedKey === item.key
                  ? 'bg-sky-500/15 text-slate-950 dark:text-white'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
              }`}
            >
              <td className="px-3.5 py-2">
                <div className="flex items-center gap-2.5">
                  {item.icon}
                  <span className="font-medium">{item.name}</span>
                </div>
              </td>
              <td className="px-3.5 py-2 text-slate-600 dark:text-slate-300">
                {item.typeLabel}
              </td>
              <td className="px-3.5 py-2 text-right text-slate-500 dark:text-slate-400">
                {item.detail}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    ) : (
      <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 md:grid-cols-4">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setSelectedKey(item.key)}
            onDoubleClick={() => nav.navigate(item.path)}
            className={`flex flex-col items-center gap-1.5 rounded-xl p-3 text-center transition-colors ${
              selectedKey === item.key
                ? 'bg-sky-500/15 ring-1 ring-sky-500/50'
                : 'hover:bg-slate-100 dark:hover:bg-slate-900/70'
            }`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-900">
              {item.icon}
            </div>
            <span className="text-xs font-medium">{item.name}</span>
            <span className="line-clamp-1 text-[10px] text-slate-500 dark:text-slate-400">
              {item.detail}
            </span>
          </button>
        ))}
      </div>
    );

  const leaf = segments[segments.length - 1];
  const showingListing =
    nav.current === 'administracao' ||
    nav.current === 'administracao/configuracoes' ||
    nav.current === 'administracao/usuario';

  const visibleFolders =
    nav.current === 'administracao/configuracoes'
      ? folderItems.filter((i) => i.path.startsWith('administracao/configuracoes/'))
      : nav.current === 'administracao/usuario'
      ? folderItems.filter((i) => i.path.startsWith('administracao/usuario/'))
      : folderItems;

  return (
    <OsExplorerChrome
      breadcrumbs={breadcrumbs}
      canGoBack={nav.canBack}
      canGoForward={nav.canForward}
      canGoUp={segments.length > 1}
      onBack={nav.back}
      onForward={nav.forward}
      onUp={() => nav.navigate(segments.slice(0, -1).join('/'))}
      viewMode={showingListing ? viewMode : undefined}
      onViewModeChange={showingListing ? setViewMode : undefined}
      sidebar={
        <div className="space-y-0.5">
          {treeItem('Administração', 'administracao', <FolderOpen className="h-3.5 w-3.5 text-amber-500" />)}
          <div className="my-2 h-px bg-slate-200 dark:bg-slate-800" />
          <p className="px-2 pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Configurações da Wiki
          </p>
          {treeItem('Todas as configurações', 'administracao/configuracoes', <Settings className="h-3.5 w-3.5 text-slate-400" />)}
          {treeItem('Papel de Parede', 'administracao/configuracoes/papel-de-parede', <ImageIcon className="h-3.5 w-3.5 text-sky-500" />)}
          {treeItem('Aparência (Tema)', 'administracao/configuracoes/aparencia', <Palette className="h-3.5 w-3.5 text-indigo-500" />)}
          {treeItem('Manutenção & Backup', 'administracao/configuracoes/manutencao', <HardDrive className="h-3.5 w-3.5 text-emerald-500" />)}

          <div className="my-2 h-px bg-slate-200 dark:bg-slate-800" />
          <p className="px-2 pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Página do Usuário
          </p>
          {treeItem('Todas as abas', 'administracao/usuario', <Folder className="h-3.5 w-3.5 text-amber-500" />)}
          {treeItem('Perfil Público', 'administracao/usuario/perfil', <UserIcon className="h-3.5 w-3.5 text-sky-500" />)}
          {treeItem('Vigias', 'administracao/usuario/vigias', <Bookmark className="h-3.5 w-3.5 text-amber-500" />)}
          {treeItem('Rascunhos', 'administracao/usuario/rascunhos', <FilePenLine className="h-3.5 w-3.5 text-emerald-500" />)}
          {treeItem('Notificações', 'administracao/usuario/notificacoes', <Bell className="h-3.5 w-3.5 text-rose-500" />)}
          {treeItem('Conta & Sessão', 'administracao/usuario/conta', <Shield className="h-3.5 w-3.5 text-slate-500" />)}
        </div>
      }
      statusLeft={
        showingListing
          ? `${visibleFolders.length} pastas · clique duplo para abrir`
          : `Editando: ${breadcrumbs[breadcrumbs.length - 1]?.label || ''}`
      }
      statusRight={nav.current}
    >
      {showingListing && renderFolderListing(visibleFolders)}

      {leaf === 'papel-de-parede' && (
        <div className="p-5 md:p-6">
          <h3 className="mb-3 text-sm font-semibold">Papel de parede da área de trabalho</h3>
          <div className="grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
            {(Object.entries(WALLPAPERS) as [WallpaperId, (typeof WALLPAPERS)[WallpaperId]][]).map(
              ([id, preset]) => {
                const active = wallpaper === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeWallpaper(id)}
                    className={`overflow-hidden rounded-xl border text-left transition-colors ${
                      active
                        ? 'border-sky-500 ring-1 ring-sky-500/40'
                        : 'border-slate-200 hover:border-slate-400 dark:border-slate-800 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className={`relative h-20 w-full ${preset.className}`}>
                      {preset.image && (
                        <img
                          src={preset.image}
                          alt={preset.label}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                      {active && (
                        <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-sky-600 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="text-xs font-semibold">{preset.label}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {preset.description}
                      </p>
                    </div>
                  </button>
                );
              }
            )}
          </div>
        </div>
      )}

      {leaf === 'aparencia' && (
        <div className="space-y-3 p-5 md:p-6">
          <h3 className="text-sm font-semibold">Aparência das janelas</h3>
          <div className="inline-flex gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              className={`rounded-md px-4 py-1.5 text-xs font-medium transition-colors ${
                theme === 'dark'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Escuro
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`rounded-md px-4 py-1.5 text-xs font-medium transition-colors ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Claro
            </button>
          </div>
        </div>
      )}

      {leaf === 'manutencao' && (
        <div className="space-y-3 p-5 md:p-6">
          <h3 className="text-sm font-semibold">Manutenção e Backup</h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onResetIcons}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar posição dos ícones
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar acervo (.json)
            </button>
          </div>
          <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Bookmark className="h-3.5 w-3.5" />
            Suas preferências e coordenadas de ícones sincronizam com o Firebase.
          </p>
        </div>
      )}

      {leaf === 'perfil' && (
        <div className="max-w-xl space-y-4 p-5 md:p-6">
          <h3 className="text-sm font-semibold">Perfil público de editor</h3>
          <UserAvatarEditor user={user} publicUser={publicUser} />
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Nome de exibição"
              maxLength={100}
              required
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Breve descrição editorial"
              rows={3}
              maxLength={300}
              className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500"
              >
                Salvar perfil
              </button>
              {savedMsg && (
                <span className="text-xs text-emerald-600 dark:text-emerald-400">
                  {savedMsg}
                </span>
              )}
            </div>
          </form>
        </div>
      )}

      {leaf === 'vigias' && (
        <div className="flex-1">
          {watchlistPages.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Nenhuma página na lista de vigias.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-100/95 text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2 font-semibold">Página</th>
                  <th className="px-3.5 py-2 font-semibold">Namespace</th>
                  <th className="px-3.5 py-2 text-right font-semibold">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {watchlistPages.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/50">
                    <td className="px-3.5 py-2">
                      <button
                        type="button"
                        onClick={() => onOpenPage(p.id)}
                        className="flex items-center gap-2 font-medium text-sky-700 hover:underline dark:text-sky-300"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {p.title}
                      </button>
                    </td>
                    <td className="px-3.5 py-2 font-mono-wiki text-slate-500">
                      {p.namespace}:
                    </td>
                    <td className="px-3.5 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleWatchlist(p.id)}
                        className="text-rose-600 hover:underline dark:text-rose-400"
                      >
                        Remover
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {leaf === 'rascunhos' && (
        <div className="flex-1">
          {drafts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Você ainda não possui rascunhos privados.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-100/95 text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2 font-semibold">Rascunho</th>
                  <th className="px-3.5 py-2 font-semibold">Slug</th>
                  <th className="px-3.5 py-2 text-right font-semibold">Revisões</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {drafts.map((d) => (
                  <tr
                    key={d.id}
                    onDoubleClick={() => onOpenPage(d.id)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50"
                  >
                    <td className="px-3.5 py-2">
                      <button
                        type="button"
                        onClick={() => onOpenPage(d.id)}
                        className="flex items-center gap-2 font-medium text-sky-700 hover:underline dark:text-sky-300"
                      >
                        <FilePenLine className="h-3.5 w-3.5 text-emerald-500" />
                        {d.title}
                      </button>
                    </td>
                    <td className="px-3.5 py-2 font-mono-wiki text-slate-500">{d.slug}</td>
                    <td className="px-3.5 py-2 text-right font-mono-wiki tabular-nums">
                      {d.revisionCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {leaf === 'notificacoes' && (
        <div className="flex-1">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Nenhuma notificação registrada.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {notifications.map((n) => {
                const readAtLabel =
                  n.read && n.readAt && typeof n.readAt.toDate === 'function'
                    ? n.readAt.toDate().toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : null;
                return (
                  <li
                    key={n.id}
                    className={`flex items-start justify-between gap-3 px-4 py-3 ${
                      n.read ? 'bg-slate-50/40 opacity-85 dark:bg-slate-900/20' : 'bg-sky-500/5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (n.pageId) onOpenPage(n.pageId);
                        if (!n.read) onMarkNotifRead(n.id);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-xs font-semibold">{n.title}</p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                        {n.message}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500">
                        <span>{n.actorName}</span>
                        {n.read ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                            <Check className="h-3 w-3" />
                            {readAtLabel ? `Visto em ${readAtLabel}` : 'Visto'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                            <Eye className="h-3 w-3" />
                            Não visto
                          </span>
                        )}
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!n.read && (
                        <button
                          type="button"
                          title="Marcar como visto"
                          onClick={() => onMarkNotifRead(n.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                        >
                          <Check className="h-3 w-3" />
                          Visto
                        </button>
                      )}
                      <button
                        type="button"
                        title="Excluir"
                        onClick={() => onDeleteNotif(n.id)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-rose-600 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {leaf === 'conta' && (
        <div className="max-w-lg space-y-4 p-5 md:p-6">
          <div className="flex items-center gap-3">
            <UserAvatar
              uid={user.uid}
              fallbackUrl={publicUser?.photoURL}
              displayName={publicUser?.displayName || 'Colaborador'}
              className="h-12 w-12"
              textClassName="text-base"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {publicUser?.displayName || 'Colaborador'}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {user.email}
              </p>
            </div>
          </div>
          <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 text-xs dark:divide-slate-800 dark:border-slate-800">
            <div className="flex justify-between px-3.5 py-2.5">
              <dt className="text-slate-500">Função</dt>
              <dd className="font-medium">
                {publicUser?.role === 'admin'
                  ? 'Administrador'
                  : publicUser?.role === 'bureaucrat'
                  ? 'Burocrata'
                  : 'Editor verificado'}
              </dd>
            </div>
            <div className="flex justify-between px-3.5 py-2.5">
              <dt className="text-slate-500">Edições publicadas</dt>
              <dd className="font-mono-wiki tabular-nums">{publicUser?.editsCount ?? 0}</dd>
            </div>
            <div className="flex justify-between px-3.5 py-2.5">
              <dt className="text-slate-500">UID</dt>
              <dd className="truncate pl-4 font-mono-wiki text-[11px] text-slate-500">
                {user.uid}
              </dd>
            </div>
          </dl>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
          >
            <LogOut className="h-3.5 w-3.5" />
            Encerrar sessão Google
          </button>
        </div>
      )}
    </OsExplorerChrome>
  );
}

// ------------------------------------------------------------------
// 6. New Page Wizard Window
// ------------------------------------------------------------------
const TEMPLATES: Record<
  WikiNamespace,
  { label: string; infoboxType: string; body: string }
> = {
  artigo: {
    label: 'Artigo Enciclopédico',
    infoboxType: 'Artigo',
    body: `Descreva o assunto principal neste parágrafo introdutório.\n\n== Visão Geral ==\n\nApresente o contexto e as referências essenciais.\n\n== Detalhes ==\n\n- Tópico 1\n- Tópico 2\n\n== Páginas Relacionadas ==\n\n- [[inicio|Portal Principal]]`,
  },
  arquivo: {
    label: 'Dossiê de Arquivo',
    infoboxType: 'Arquivo Documental',
    body: `[[warning]]\nEste documento compõe o registro histórico do acervo. Cite sempre suas fontes.\n[[/warning]]\n\n== Resumo do Registro ==\n\nDescreva os fatos e declarações arquivadas.\n\n== Linha do Tempo ==\n\n|| Data || Evento || Verificação ||\n|| — || Registro inicial || Aberto ||`,
  },
  lore: {
    label: 'Registro de Lore',
    infoboxType: 'Lore / Universo',
    body: `[[lore]]\nCitação ou epígrafe relacionada ao verbete.\n[[/lore]]\n\n== Origem ==\n\nConte a história e a relevância dentro do universo WazzimaGiygg.\n\n== Conexões ==\n\n- [[lore:wazzimagiygg|WazzimaGiygg — Origem e Legado]]`,
  },
  guia: {
    label: 'Guia / Manual',
    infoboxType: 'Manual Técnico',
    body: `Este guia explica passo a passo como executar uma tarefa na plataforma.\n\n== Passo a Passo ==\n\n1. Primeiro passo\n2. Segundo passo\n\n[[note]]\nConsulte também [[guia:sintaxe-wiki|Guia de Sintaxe Wikitext]].\n[[/note]]`,
  },
  sistema: {
    label: 'Página de Sistema',
    infoboxType: 'Política / Sistema',
    body: `== Objetivo ==\n\nDocumente o propósito desta página de infraestrutura.\n\n== Diretrizes ==\n\n- Regra 1\n- Regra 2`,
  },
  rascunho: {
    label: 'Rascunho Privado',
    infoboxType: 'Rascunho',
    body: `Notas iniciais e estrutura em andamento antes da publicação.`,
  },
};

interface NewPageWindowProps {
  user: User;
  publicUser?: PublicUser | null;
  canManageUsers?: boolean;
  allPages?: WikiPage[];
  templates?: WikiTemplate[];
  bots?: WikiBot[];
  initialTemplate?: WikiTemplate | null;
  initialSlugHint?: string;
  initialCategory?: string;
  initialNamespace?: WikiNamespace;
  onNavigateSlug?: (slugOrTitle: string) => void;
  onCreated: (pageId: string) => void;
  onCancel: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function NewPageWindow({
  user,
  publicUser,
  canManageUsers = false,
  allPages = [],
  templates = [],
  bots = [],
  initialTemplate = null,
  initialSlugHint = '',
  initialCategory = '',
  initialNamespace,
  onNavigateSlug,
  onCreated,
  onCancel,
  onDirtyChange,
}: NewPageWindowProps) {
  const accountStatus = publicUser?.status ?? 'active';
  const canCreate = isVerifiedLoggedInUser(user) && accountStatus === 'active';
  const activeTemplates = useMemo(
    () => templates.filter((t) => t.enabled),
    [templates]
  );
  const commonTemplates = useMemo(
    () => activeTemplates.filter((t) => !isAdminTemplate(t)),
    [activeTemplates]
  );
  const adminTemplates = useMemo(
    () => activeTemplates.filter((t) => isAdminTemplate(t)),
    [activeTemplates]
  );
  const defaultNs: WikiNamespace =
    initialTemplate?.defaultNamespace || initialNamespace || 'artigo';
  const rawDefaultCats = initialTemplate
    ? initialTemplate.defaultCategories
    : initialCategory
    ? [initialCategory]
    : [];
  const defaultCats = canManageUsers
    ? rawDefaultCats
    : rawDefaultCats.filter((c) => !isAdminOnlyWikiCategory(c));
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    initialTemplate?.templateId || ''
  );
  const [namespace, setNamespace] = useState<WikiNamespace>(defaultNs);
  const [title, setTitle] = useState(
    initialSlugHint.includes(':')
      ? initialSlugHint.split(':')[1].replace(/-/g, ' ')
      : initialSlugHint
  );
  const [subtitle, setSubtitle] = useState('');
  const [status, setStatus] = useState<WikiPageStatus>(
    defaultNs === 'rascunho' ? 'draft' : 'published'
  );
  const [tags, setTags] = useState(
    initialTemplate ? initialTemplate.defaultTags.join(', ') : ''
  );
  const [categoriesList, setCategoriesList] = useState<string[]>(
    sanitizeWikiCategories(defaultCats)
  );
  const [content, setContent] = useState(
    initialTemplate ? initialTemplate.content : TEMPLATES[defaultNs].body
  );
  const [infoboxOpen, setInfoboxOpen] = useState(false);
  const [infoboxTitle, setInfoboxTitle] = useState('');
  const [infoboxCode, setInfoboxCode] = useState('');
  const [infoboxType, setInfoboxType] = useState('');
  const [infoboxStatus, setInfoboxStatus] = useState('');
  const [infoboxOrigin, setInfoboxOrigin] = useState('');
  const [infoboxEra, setInfoboxEra] = useState('');
  const [infoboxBanner, setInfoboxBanner] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingSpamReport, setPendingSpamReport] = useState<SpamScanReport | null>(null);

  const previewSlug = `${namespace}:${slugify(
    title.trim() || 'nova-pagina'
  ).replace(/^[a-z]+:/, '')}`;

  const applyWikiTemplate = (tpl: WikiTemplate) => {
    setSelectedTemplateId(tpl.templateId);
    setNamespace(tpl.defaultNamespace);
    if (tpl.defaultNamespace === 'rascunho') setStatus('draft');
    setTags(tpl.defaultTags.join(', '));
    setCategoriesList(
      sanitizeWikiCategories(
        canManageUsers
          ? tpl.defaultCategories
          : tpl.defaultCategories.filter((c) => !isAdminOnlyWikiCategory(c))
      )
    );
    setContent(tpl.content);
  };

  const baselineRef = useRef<string>(
    JSON.stringify({
      title: initialSlugHint.includes(':')
        ? initialSlugHint.split(':')[1].replace(/-/g, ' ')
        : initialSlugHint,
      subtitle: '',
      namespace: defaultNs,
      content: initialTemplate ? initialTemplate.content : TEMPLATES[defaultNs].body,
      tags: initialTemplate ? initialTemplate.defaultTags.join(', ') : '',
      categories: sanitizeWikiCategories(defaultCats).join(', '),
      infoboxTitle: '',
      infoboxCode: '',
      infoboxType: '',
      infoboxStatus: '',
      infoboxOrigin: '',
      infoboxEra: '',
      infoboxBanner: '',
    })
  );

  const isFormDirty =
    canCreate &&
    JSON.stringify({
      title,
      subtitle,
      namespace,
      content,
      tags,
      categories: categoriesList.join(', '),
      infoboxTitle,
      infoboxCode,
      infoboxType,
      infoboxStatus,
      infoboxOrigin,
      infoboxEra,
      infoboxBanner,
    }) !== baselineRef.current;

  useEffect(() => {
    onDirtyChange?.(isFormDirty);
  }, [isFormDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  useEffect(() => {
    if (initialTemplate) {
      applyWikiTemplate(initialTemplate);
      baselineRef.current = JSON.stringify({
        title,
        subtitle: '',
        namespace: initialTemplate.defaultNamespace,
        content: initialTemplate.content,
        tags: initialTemplate.defaultTags.join(', '),
        categories: sanitizeWikiCategories(initialTemplate.defaultCategories).join(', '),
        infoboxTitle: '',
        infoboxCode: '',
        infoboxType: '',
        infoboxStatus: '',
        infoboxOrigin: '',
        infoboxEra: '',
        infoboxBanner: '',
      });
    }
  }, [initialTemplate]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectNamespace = (ns: WikiNamespace) => {
    setNamespace(ns);
    setSelectedTemplateId('');
    if (ns === 'rascunho') setStatus('draft');
    setContent(TEMPLATES[ns].body);
  };

  const executeCreate = async (ignoredSpamReport: SpamScanReport | null) => {
    if (!title.trim() || !canCreate) return;
    const nextCats = sanitizeWikiCategories(categoriesList);
    const rawTags = parseCsvList(tags, 10);
    const finalTags = ignoredSpamReport ? appendPossibleSpamTag(rawTags) : rawTags;
    const finalContent = ignoredSpamReport
      ? prependPossibleSpamNotice(content, ignoredSpamReport)
      : content;
    const summaryText = ignoredSpamReport
      ? `Criação do verbete ${previewSlug} (alerta de possível spam ignorado)`
      : `Criação do verbete ${previewSlug}`;

    setBusy(true);
    try {
      const id = await createWikiPage(
        user,
        {
          title: title.trim(),
          subtitle: subtitle.trim(),
          namespace,
          slugInput: previewSlug,
          summary: summaryText,
          content: finalContent,
          infoboxTitle: infoboxTitle.trim() || title.trim(),
          infoboxType: infoboxType.trim() || TEMPLATES[namespace].infoboxType,
          infoboxStatus: infoboxStatus.trim() || (status === 'draft' ? 'Rascunho' : 'Ativo'),
          infoboxOrigin: infoboxOrigin.trim() || 'Wiki Desktop',
          infoboxEra: infoboxEra.trim() || 'Registro Atual',
          infoboxCode:
            infoboxCode.trim() ||
            `${namespace.slice(0, 3).toUpperCase()}-${String(
              Math.floor(Math.random() * 899) + 100
            )}`,
          infoboxBanner: infoboxBanner.trim(),
          tags: finalTags,
          categories: nextCats,
          status,
        },
        ignoredSpamReport ? toSpamFlagPayload(ignoredSpamReport) : undefined
      );
      setPendingSpamReport(null);
      onDirtyChange?.(false);
      onCreated(id);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !canCreate) return;
    setFormError(null);
    const nextCats = sanitizeWikiCategories(categoriesList);
    if (!canManageUsers && nextCats.some(isAdminOnlyWikiCategory)) {
      setFormError(
        'Categorias exclusivas da administração só podem ser usadas por Administradores ou Burocratas.'
      );
      return;
    }
    const spamReport = runSpamBotsCheck({
      title: title.trim(),
      subtitle: subtitle.trim(),
      content,
      tags: parseCsvList(tags, 10),
      existingPages: allPages,
      activeBots: bots,
    });
    if (spamReport.hasIssues) {
      setPendingSpamReport(spamReport);
      return;
    }
    await executeCreate(null);
  };

  if (!canCreate) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <Shield className="h-10 w-10 text-amber-500" />
        <h3 className="text-base font-semibold">
          {accountStatus === 'banned'
            ? 'Conta banida'
            : 'Criação de páginas bloqueada'}
        </h3>
        <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
          {accountStatus === 'banned'
            ? 'Sua conta está banida e não pode criar ou editar páginas no Wiki Desktop.'
            : accountStatus === 'blocked'
            ? 'Sua conta está temporariamente bloqueada para criar ou editar páginas no Wiki Desktop.'
            : 'Somente usuários conectados com uma conta Google verificada podem criar novas páginas.'}
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-300 px-4 py-1.5 text-xs font-medium dark:border-slate-700"
        >
          Fechar
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="flex h-full flex-col overflow-y-auto p-4 md:p-6"
    >
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-950 dark:text-white">
              Criar Nova Página na Wiki
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Endereço previsto:{' '}
              <span className="font-mono-wiki text-sky-600 dark:text-sky-400">
                wiki://{previewSlug}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium dark:border-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy || !title.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-60"
            >
              <FilePlus className="h-3.5 w-3.5" />
              {busy ? 'Criando...' : 'Criar página'}
            </button>
          </div>
        </div>

        {formError && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            value={namespace}
            onChange={(e) => handleSelectNamespace(e.target.value as WikiNamespace)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            {(Object.keys(TEMPLATES) as WikiNamespace[]).map((ns) => (
              <option key={ns} value={ns}>
                {ns}: ({TEMPLATES[ns].label})
              </option>
            ))}
          </select>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título da página"
            required
            maxLength={160}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium sm:col-span-2 dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Subtítulo ou resumo curto (opcional)"
            maxLength={240}
            className={`rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 ${
              activeTemplates.length > 0 ? 'sm:col-span-2' : 'sm:col-span-3'
            }`}
          />
          {activeTemplates.length > 0 && (
            <select
              value={selectedTemplateId}
              onChange={(e) => {
                const tpl = activeTemplates.find((t) => t.templateId === e.target.value);
                if (tpl) applyWikiTemplate(tpl);
                else setSelectedTemplateId('');
              }}
              aria-label="Aplicar predefinição"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">Aplicar predefinição ({'{{...}}'})</option>
              {commonTemplates.length > 0 && (
                <optgroup label="Uso comum">
                  {commonTemplates.map((tpl) => (
                    <option key={tpl.templateId} value={tpl.templateId}>
                      {tpl.name} · {tpl.syntaxTag}
                    </option>
                  ))}
                </optgroup>
              )}
              {adminTemplates.length > 0 && (
                <optgroup label="Administrativas">
                  {adminTemplates.map((tpl) => (
                    <option key={tpl.templateId} value={tpl.templateId}>
                      {tpl.name} · {tpl.syntaxTag}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          )}
        </div>

        <RichWikiEditor
          value={content}
          onChange={setContent}
          allPages={allPages}
          templates={activeTemplates}
          onNavigateSlug={onNavigateSlug}
          minHeightClass="min-h-[340px]"
          defaultViewMode="split"
        />

        {/* Infobox Metadata Collapsible */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setInfoboxOpen((o) => !o)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <span>Campos do Infobox Lateral (estilo Fandom)</span>
            {infoboxOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
          {infoboxOpen && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800">
              <input
                value={infoboxTitle}
                onChange={(e) => setInfoboxTitle(e.target.value)}
                placeholder="Título do Infobox (opcional)"
                maxLength={100}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                value={infoboxCode}
                onChange={(e) => setInfoboxCode(e.target.value)}
                placeholder="Código (ex: WZZM-015)"
                maxLength={40}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                value={infoboxType}
                onChange={(e) => setInfoboxType(e.target.value)}
                placeholder="Tipo / Classificação"
                maxLength={60}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                value={infoboxStatus}
                onChange={(e) => setInfoboxStatus(e.target.value)}
                placeholder="Situação (ex: Ativo)"
                maxLength={60}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                value={infoboxOrigin}
                onChange={(e) => setInfoboxOrigin(e.target.value)}
                placeholder="Origem / Fonte"
                maxLength={120}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                value={infoboxEra}
                onChange={(e) => setInfoboxEra(e.target.value)}
                placeholder="Época / Período"
                maxLength={80}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                value={infoboxBanner}
                onChange={(e) => setInfoboxBanner(e.target.value)}
                placeholder="URL da imagem de capa (https://... ou vazio)"
                maxLength={240}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs sm:col-span-2 lg:col-span-3 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          )}
        </div>

        <WikiCategoryPicker
          value={categoriesList}
          onChange={(next) => {
            setFormError(null);
            setCategoriesList(next);
          }}
          allPages={allPages}
          label="Categorias Wiki (pastas no Navegador)"
          compact
          disabled={busy}
          canManageAdmin={canManageUsers}
        />

        {canManageUsers && categoriesList.some(isAdminOnlyWikiCategory) && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-800 dark:text-rose-200">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>
              Categoria exclusiva da administração selecionada. Para registros sensíveis (ex.: verificação de contas ou discursos de desbloqueio), recomenda-se salvar como <strong>rascunho privado</strong> ou proteger a página após criar.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="Tags separadas por vírgula (máx. 10)"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as WikiPageStatus)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="published">Publicar agora</option>
            <option value="draft">Salvar como rascunho privado</option>
          </select>
        </div>
      </div>
      {pendingSpamReport && (
        <SpamAlertModal
          open={Boolean(pendingSpamReport)}
          actionLabel="criar"
          pageTitle={title.trim()}
          report={pendingSpamReport}
          busy={busy}
          onCancel={() => setPendingSpamReport(null)}
          onIgnoreAndProceed={() => void executeCreate(pendingSpamReport)}
        />
      )}
    </form>
  );
}
