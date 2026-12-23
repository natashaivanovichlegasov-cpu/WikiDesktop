import React, { useEffect, useState } from 'react';
import {
  Info,
  AlertTriangle,
  BookMarked,
  Lightbulb,
  ExternalLink,
  List,
  ChevronRight,
  CheckSquare,
  Square,
  Image as ImageIcon,
  FolderTree,
  Link2,
  FileWarning,
  Tag,
  ThumbsUp,
  FilePlus2,
  ArrowRight,
  Layers,
  Clock,
  Flame,
  MessageSquare,
  Eye,
  ArrowUpDown,
  Search,
  AtSign,
  X,
} from 'lucide-react';
import {
  extractWikiImageId,
  extractWikiLinks,
  isSafeColor,
  isSafeUrl,
  NAMESPACE_LABELS,
  parseWikiDocument,
  type TocHeading,
  type WikiBlock,
  type WikiModuleName,
  type WikiTabItem,
} from '../lib/wikitext';
import {
  MENTION_ROLE_LABELS,
  parseWikiMentionToken,
} from '../lib/wikiMentions';
import { fetchPublicUserProfile } from '../services/wikiService';
import { useWikiImages } from '../contexts/WikiImagesContext';
import { UserAvatar } from './UserAvatar';
import type { PublicUser, WikiPage } from '../types/wiki';

function WikiMentionBadge({
  uid,
  displayName,
}: {
  uid: string;
  displayName: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<PublicUser | null>(null);
  const [loaded, setLoaded] = useState(false);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !loaded) {
      setLoading(true);
      void fetchPublicUserProfile(uid)
        .then((res) => {
          setProfile(res);
          setLoaded(true);
        })
        .catch(() => {
          setLoaded(true);
        })
        .finally(() => {
          setLoading(false);
        });
    }
  };

  const label = profile?.displayName || displayName;

  return (
    <span className="relative inline-block align-baseline font-sans">
      <button
        type="button"
        onClick={handleToggle}
        title={`Usuário mencionado: @${label} — clique para ver perfil`}
        className="mx-0.5 inline-flex items-center gap-0.5 rounded-full border border-sky-300 bg-sky-50 px-2 py-0 text-[0.82em] font-semibold text-sky-800 transition-colors hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
      >
        <AtSign className="h-3 w-3 shrink-0 opacity-80" />
        <span>{label}</span>
      </button>
      {open && (
        <span className="absolute top-full left-0 z-40 mt-1.5 block w-64 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs text-slate-800 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          <span className="mb-2 flex items-start justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <UserAvatar
                uid={uid}
                fallbackUrl={profile?.photoURL}
                displayName={label}
                className="h-8 w-8"
                textClassName="text-xs"
              />
              <span className="min-w-0">
                <span className="block truncate font-semibold text-slate-900 dark:text-white">
                  {label}
                </span>
                {profile && (
                  <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {MENTION_ROLE_LABELS[profile.role] ?? profile.role}
                  </span>
                )}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar cartão do usuário"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
          {loading ? (
            <span className="block text-[11px] text-slate-500">Carregando perfil...</span>
          ) : profile ? (
            <span className="block space-y-1.5">
              {profile.bio ? (
                <span className="block text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                  {profile.bio}
                </span>
              ) : (
                <span className="block text-[11px] italic text-slate-400">
                  Sem biografia pública.
                </span>
              )}
              <span className="block border-t border-slate-100 pt-1.5 text-[10px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                {profile.editsCount ?? 0} {(profile.editsCount ?? 0) === 1 ? 'edição' : 'edições'} na wiki
              </span>
            </span>
          ) : (
            <span className="block text-[11px] text-slate-500">
              Perfil público indisponível ou não encontrado.
            </span>
          )}
        </span>
      )}
    </span>
  );
}

function WikiImageFigure({
  alt,
  url,
  width,
}: {
  alt: string;
  url: string;
  width?: string;
}) {
  const wikiImageId = extractWikiImageId(url);
  const { getImageById, getDataUrl, ensureRendered } = useWikiImages();
  const asset = wikiImageId ? getImageById(wikiImageId) : undefined;
  const renderedUrl = wikiImageId ? getDataUrl(wikiImageId) : undefined;

  useEffect(() => {
    if (wikiImageId && asset && !renderedUrl) {
      ensureRendered(wikiImageId);
    }
  }, [asset, ensureRendered, renderedUrl, wikiImageId]);

  const figureStyle = width
    ? { width, maxWidth: '100%' }
    : undefined;

  if (wikiImageId) {
    if (!asset) {
      return (
        <figure
          style={figureStyle}
          className="my-5 max-w-[70ch] rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center font-sans text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400"
        >
          <ImageIcon className="mx-auto mb-1.5 h-5 w-5 opacity-60" />
          Imagem JSON não encontrada no banco ({wikiImageId}).
        </figure>
      );
    }

    return (
      <figure
        style={figureStyle}
        className={`my-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60 ${
          width ? '' : 'max-w-[70ch]'
        }`}
      >
        {renderedUrl ? (
          <img
            src={renderedUrl}
            alt={alt || asset.title}
            referrerPolicy="no-referrer"
            className="h-auto w-full object-contain bg-white dark:bg-slate-950/60"
          />
        ) : (
          <div className="flex h-40 items-center justify-center gap-2 font-sans text-xs text-slate-500 dark:text-slate-400">
            <ImageIcon className="h-4 w-4 opacity-60" />
            <span>Renderizando imagem JSON...</span>
          </div>
        )}
        {(alt || asset.description) && (
          <figcaption className="border-t border-slate-200 px-3.5 py-2 text-center font-sans text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            {alt || asset.description}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <figure
      style={figureStyle}
      className={`my-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60 ${
        width ? '' : 'max-w-[70ch]'
      }`}
    >
      <img
        src={url}
        alt={alt || 'Imagem incorporada'}
        referrerPolicy="no-referrer"
        className="h-auto max-h-[520px] w-full object-contain bg-slate-950/5 dark:bg-slate-950/40"
      />
      {alt && (
        <figcaption className="border-t border-slate-200 px-3.5 py-2 text-center font-sans text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
          {alt}
        </figcaption>
      )}
    </figure>
  );
}

interface RenderContext {
  allPages: WikiPage[];
  currentPage?: WikiPage;
  onNavigateSlug: (slugOrTitle: string) => void;
  onOpenTalk?: () => void;
  refTracker: RefTracker;
  includeStack: Set<string>;
  includeDepth: number;
}

function parseCellModifier(raw: string): {
  isHeader: boolean;
  align: 'left' | 'center' | 'right';
  text: string;
} {
  let s = raw.trim();
  let isHeader = false;
  if (s.startsWith('~')) {
    isHeader = true;
    s = s.slice(1).trim();
  }
  let align: 'left' | 'center' | 'right' = 'left';
  const alignMatch = /^(LEFT|CENTER|RIGHT):\s*(.*)$/i.exec(s);
  if (alignMatch) {
    align = alignMatch[1].toLowerCase() as 'left' | 'center' | 'right';
    s = alignMatch[2].trim();
  }
  return { isHeader, align, text: s };
}

function stripInlineMarkupForSort(raw: string): string {
  return raw
    .replace(/^~?(?:LEFT|CENTER|RIGHT):\s*/i, '')
    .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/&[a-z]+\([^)]*\)\{([^}]*)\};/gi, '$1')
    .replace(/[*_'`~%=]/g, '')
    .trim();
}

function WikiTable({
  rows,
  sortable = false,
  ctx,
  keyPrefix,
}: {
  rows: string[][];
  sortable?: boolean;
  ctx: RenderContext;
  keyPrefix: string;
}) {
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [filterText, setFilterText] = useState('');

  const [header, ...bodyRows] = rows;
  const canSort = sortable || bodyRows.length >= 2;
  const showFilter = sortable || bodyRows.length >= 5;

  const filteredRows = filterText.trim()
    ? bodyRows.filter((row) =>
        row.some((cell) =>
          stripInlineMarkupForSort(cell)
            .toLowerCase()
            .includes(filterText.trim().toLowerCase())
        )
      )
    : bodyRows;

  const displayedRows =
    sortCol === null
      ? filteredRows
      : [...filteredRows].sort((a, b) => {
          const av = stripInlineMarkupForSort(a[sortCol] ?? '');
          const bv = stripInlineMarkupForSort(b[sortCol] ?? '');
          const an = Number(av.replace(/\./g, '').replace(',', '.'));
          const bn = Number(bv.replace(/\./g, '').replace(',', '.'));
          let cmp: number;
          if (av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn)) {
            cmp = an - bn;
          } else {
            cmp = av.localeCompare(bv, 'pt-BR', { numeric: true, sensitivity: 'base' });
          }
          return sortDir === 'asc' ? cmp : -cmp;
        });

  const toggleSort = (colIdx: number) => {
    if (!canSort) return;
    if (sortCol !== colIdx) {
      setSortCol(colIdx);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortCol(null);
    }
  };

  return (
    <div className="my-5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
      {showFilter && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-3 py-2 font-sans dark:border-slate-800 dark:bg-slate-900/70">
          <div className="relative max-w-xs flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filtrar linhas da tabela..."
              className="w-full rounded-md border border-slate-200 bg-white py-1 pr-2 pl-8 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <span className="font-mono-wiki text-[10px] text-slate-500 tabular-nums">
            {displayedRows.length}/{bodyRows.length}
          </span>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left font-sans text-xs">
          {header && (
            <thead className="bg-slate-100/90 text-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <tr>
                {header.map((cell, ci) => {
                  const mod = parseCellModifier(cell);
                  const alignCls =
                    mod.align === 'center'
                      ? 'text-center'
                      : mod.align === 'right'
                        ? 'text-right'
                        : 'text-left';
                  return (
                    <th
                      key={`${keyPrefix}-th-${ci}`}
                      className={`border-b border-slate-200 px-3.5 py-2.5 font-semibold dark:border-slate-800 ${alignCls}`}
                    >
                      {canSort ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(ci)}
                          className="inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-sky-300"
                          title="Ordenar por esta coluna"
                        >
                          <span>{renderInline(mod.text, ctx, `${keyPrefix}-th-${ci}`)}</span>
                          <ArrowUpDown
                            className={`h-3 w-3 shrink-0 ${
                              sortCol === ci ? 'text-sky-600 dark:text-sky-400' : 'opacity-40'
                            }`}
                          />
                        </button>
                      ) : (
                        renderInline(mod.text, ctx, `${keyPrefix}-th-${ci}`)
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
          )}
          <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {displayedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(1, header?.length || 1)}
                  className="px-3.5 py-4 text-center text-slate-500"
                >
                  Nenhuma linha corresponde ao filtro.
                </td>
              </tr>
            ) : (
              displayedRows.map((row, ri) => (
                <tr
                  key={`${keyPrefix}-tr-${ri}`}
                  className="hover:bg-slate-50 dark:hover:bg-slate-900/40"
                >
                  {row.map((cell, ci) => {
                    const mod = parseCellModifier(cell);
                    const alignCls =
                      mod.align === 'center'
                        ? 'text-center'
                        : mod.align === 'right'
                          ? 'text-right'
                          : 'text-left';
                    const CellTag = mod.isHeader ? 'th' : 'td';
                    return (
                      <CellTag
                        key={`${keyPrefix}-td-${ri}-${ci}`}
                        className={`px-3.5 py-2.5 ${alignCls} ${
                          mod.isHeader
                            ? 'bg-slate-100/70 font-semibold text-slate-800 dark:bg-slate-900/70 dark:text-slate-200'
                            : ''
                        }`}
                      >
                        {renderInline(mod.text, ctx, `${keyPrefix}-td-${ri}-${ci}`)}
                      </CellTag>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function WikiTabview({
  tabs,
  ctx,
  keyPrefix,
}: {
  tabs: WikiTabItem[];
  ctx: RenderContext;
  keyPrefix: string;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const safeIdx = activeIdx < tabs.length ? activeIdx : 0;
  const activeTab = tabs[safeIdx];
  const parsed = parseWikiDocument(activeTab?.content || '');

  return (
    <div className="my-5 max-w-[72ch] overflow-hidden rounded-xl border border-slate-200 bg-white font-sans dark:border-slate-800 dark:bg-slate-900/60">
      <div
        role="tablist"
        className="flex items-center gap-0.5 overflow-x-auto border-b border-slate-200 bg-slate-100/90 px-1.5 pt-1.5 dark:border-slate-800 dark:bg-slate-900"
      >
        {tabs.map((t, idx) => {
          const isActive = idx === safeIdx;
          return (
            <button
              key={`${keyPrefix}-tab-${idx}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveIdx(idx)}
              className={`shrink-0 rounded-t-lg border border-b-0 px-3.5 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? 'border-slate-200 bg-white text-sky-700 dark:border-slate-700 dark:bg-slate-950 dark:text-sky-300'
                  : 'border-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              {t.title}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        className="space-y-3 bg-white p-4 font-serif-wiki text-[15px] leading-relaxed dark:bg-slate-950/60"
      >
        {activeTab?.content ? (
          renderBlocks(parsed.blocks, parsed.toc, ctx, `${keyPrefix}-tp-${safeIdx}`)
        ) : (
          <p className="font-sans text-xs italic text-slate-400">Esta aba está vazia.</p>
        )}
      </div>
    </div>
  );
}

function getTsMillis(ts?: { toMillis?: () => number; toDate?: () => Date } | null): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.toDate === 'function') return ts.toDate().getTime();
  return 0;
}

function WikiModuleBlock({
  name,
  args,
  ctx,
  keyPrefix,
}: {
  name: WikiModuleName;
  args: Record<string, string>;
  ctx: RenderContext;
  keyPrefix: string;
}) {
  const { allPages, currentPage, onNavigateSlug, refTracker } = ctx;

  if (name === 'footnoteblock') {
    if (refTracker.list.length === 0) return null;
    refTracker.renderedInline = true;
    return (
      <section className="my-5 max-w-[70ch] rounded-xl border border-slate-200 bg-slate-50/70 p-4 font-sans text-xs dark:border-slate-800 dark:bg-slate-900/50">
        <h3 className="mb-2 font-semibold text-slate-900 dark:text-slate-100">
          Notas de rodapé e Referências
        </h3>
        <ol className="list-decimal space-y-1 pl-5 text-slate-600 dark:text-slate-300">
          {refTracker.list.map((refText, idx) => (
            <li key={`${keyPrefix}-fn-${idx}`}>
              {renderInline(refText, ctx, `${keyPrefix}-fn-${idx}`)}
            </li>
          ))}
        </ol>
      </section>
    );
  }

  if (name === 'counter') {
    const views = currentPage?.viewsCount ?? 0;
    return (
      <div className="my-4 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-sans text-xs dark:border-slate-800 dark:bg-slate-900">
        <Eye className="h-3.5 w-3.5 text-sky-500" />
        <span className="text-slate-600 dark:text-slate-300">Visualizações:</span>
        <strong className="font-mono-wiki tabular-nums text-slate-900 dark:text-slate-100">
          {views.toLocaleString('pt-BR')}
        </strong>
      </div>
    );
  }

  if (name === 'comment') {
    return (
      <div className="my-5 flex max-w-[70ch] flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 font-sans text-xs dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
          <MessageSquare className="h-4 w-4 text-sky-500" />
          <span>{args.title || 'Comentários e discussão da comunidade sobre esta página.'}</span>
        </div>
        {ctx.onOpenTalk && currentPage?.status !== 'draft' && (
          <button
            type="button"
            onClick={ctx.onOpenTalk}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-sky-500"
          >
            Abrir Discussão
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  }

  if (name === 'recent') {
    const limitNum = Math.max(1, Math.min(40, Number(args.limit) || 10));
    const recent = [...allPages]
      .filter((p) => p.status !== 'draft')
      .sort((a, b) => getTsMillis(b.updatedAt) - getTsMillis(a.updatedAt))
      .slice(0, limitNum);
    const grouped = new Map<string, WikiPage[]>();
    for (const p of recent) {
      const ms = getTsMillis(p.updatedAt);
      const label = ms
        ? new Date(ms).toLocaleDateString('pt-BR', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          })
        : 'Recente';
      const bucket = grouped.get(label) || [];
      bucket.push(p);
      grouped.set(label, bucket);
    }
    return (
      <div className="my-5 max-w-[70ch] overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 font-sans dark:border-slate-800 dark:bg-slate-900/50">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100/90 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-sky-500" />
            Últimas atualizações (WikiWiki)
          </span>
          <span className="font-mono-wiki text-[10px] font-normal text-slate-500 tabular-nums">
            {recent.length}
          </span>
        </div>
        {recent.length === 0 ? (
          <p className="px-3.5 py-3 text-xs text-slate-500">Nenhuma página publicada ainda.</p>
        ) : (
          <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {Array.from(grouped.entries()).map(([dateLabel, items]) => (
              <div key={`${keyPrefix}-rec-${dateLabel}`} className="px-3.5 py-2.5 text-xs">
                <p className="mb-1 font-mono-wiki text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {dateLabel}
                </p>
                <ul className="space-y-0.5 pl-2">
                  {items.map((p) => (
                    <li key={`${keyPrefix}-rec-p-${p.id}`}>
                      <button
                        type="button"
                        data-ctx-wikilink={p.slug}
                        onClick={() => onNavigateSlug(p.slug)}
                        className="text-left text-sky-700 hover:underline dark:text-sky-300"
                      >
                        {p.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (name === 'popular') {
    const limitNum = Math.max(1, Math.min(40, Number(args.limit) || 10));
    const popular = [...allPages]
      .filter((p) => p.status !== 'draft')
      .sort((a, b) => b.viewsCount - a.viewsCount)
      .slice(0, limitNum);
    return (
      <div className="my-5 max-w-[70ch] overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 font-sans dark:border-slate-800 dark:bg-slate-900/50">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100/90 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          <span className="inline-flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            Mais acessadas (WikiWiki)
          </span>
          <span className="font-mono-wiki text-[10px] font-normal text-slate-500 tabular-nums">
            Top {popular.length}
          </span>
        </div>
        {popular.length === 0 ? (
          <p className="px-3.5 py-3 text-xs text-slate-500">Nenhuma página publicada ainda.</p>
        ) : (
          <ol className="divide-y divide-slate-200/80 text-xs dark:divide-slate-800">
            {popular.map((p, idx) => (
              <li
                key={`${keyPrefix}-pop-${p.id}`}
                className="flex items-center justify-between gap-2 px-3.5 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="w-4 shrink-0 font-mono-wiki text-[10px] text-slate-400 tabular-nums">
                    {idx + 1}.
                  </span>
                  <button
                    type="button"
                    data-ctx-wikilink={p.slug}
                    onClick={() => onNavigateSlug(p.slug)}
                    className="truncate text-left font-medium text-sky-700 hover:underline dark:text-sky-300"
                  >
                    {p.title}
                  </button>
                </div>
                <span className="shrink-0 font-mono-wiki text-[10px] text-slate-500 tabular-nums">
                  {p.viewsCount}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  }

  if (name === 'ls2') {
    const rawPrefix = (args.prefix || currentPage?.namespace || '').trim().toLowerCase();
    const matched = allPages
      .filter((p) => {
        if (p.status === 'draft') return false;
        if (!rawPrefix) return true;
        return (
          p.slug.toLowerCase().startsWith(rawPrefix) ||
          p.namespace.toLowerCase() === rawPrefix
        );
      })
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
      .slice(0, 40);
    return (
      <div className="my-5 max-w-[70ch] rounded-xl border border-slate-200 bg-slate-50/70 p-4 font-sans text-xs dark:border-slate-800 dark:bg-slate-900/50">
        <p className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
          <FolderTree className="h-3.5 w-3.5 text-emerald-500" />
          Subpáginas{rawPrefix ? ` (${rawPrefix})` : ''} — {matched.length}
        </p>
        {matched.length === 0 ? (
          <p className="text-slate-500">Nenhuma página corresponde a este prefixo.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {matched.map((p) => (
              <li key={`${keyPrefix}-ls2-${p.id}`}>
                <button
                  type="button"
                  data-ctx-wikilink={p.slug}
                  onClick={() => onNavigateSlug(p.slug)}
                  className="text-left text-sky-700 hover:underline dark:text-sky-300"
                >
                  {p.title}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (name === 'rate') {
    const rating = currentPage?.rating ?? 0;
    return (
      <div className="my-4 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-sans text-xs dark:border-slate-800 dark:bg-slate-900">
        <ThumbsUp className="h-3.5 w-3.5 text-emerald-500" />
        <span className="text-slate-600 dark:text-slate-300">Avaliação Wikidot:</span>
        <strong
          className={`font-mono-wiki tabular-nums ${
            rating > 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : rating < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-700 dark:text-slate-200'
          }`}
        >
          {rating > 0 ? `+${rating}` : rating}
        </strong>
      </div>
    );
  }

  if (name === 'listpages') {
    const nsFilter = (args.category || args.namespace || '').toLowerCase();
    const tagFilter = (args.tag || args.tags || '').toLowerCase();
    const statusFilter = (args.status || '').toLowerCase();
    const order = (args.order || args.sort || 'updated desc').toLowerCase();
    const limitNum = Math.max(1, Math.min(50, Number(args.limit) || 12));

    let list = allPages.filter((p) => {
      if (statusFilter) {
        if (p.status.toLowerCase() !== statusFilter) return false;
      } else if (p.status === 'draft') {
        return false;
      }
      if (nsFilter && nsFilter !== '*' && p.namespace.toLowerCase() !== nsFilter) return false;
      if (tagFilter) {
        const wanted = tagFilter.split(',').map((t) => t.trim()).filter(Boolean);
        const pageTags = p.tags.map((t) => t.toLowerCase());
        if (!wanted.every((w) => pageTags.includes(w))) return false;
      }
      return true;
    });

    if (order.includes('rating')) {
      list = [...list].sort((a, b) => (order.includes('asc') ? a.rating - b.rating : b.rating - a.rating));
    } else if (order.includes('title')) {
      list = [...list].sort((a, b) =>
        order.includes('desc') ? b.title.localeCompare(a.title, 'pt-BR') : a.title.localeCompare(b.title, 'pt-BR')
      );
    } else if (order.includes('views')) {
      list = [...list].sort((a, b) => (order.includes('asc') ? a.viewsCount - b.viewsCount : b.viewsCount - a.viewsCount));
    } else if (order.includes('created')) {
      list = [...list].sort((a, b) =>
        order.includes('asc')
          ? getTsMillis(a.createdAt) - getTsMillis(b.createdAt)
          : getTsMillis(b.createdAt) - getTsMillis(a.createdAt)
      );
    } else {
      list = [...list].sort((a, b) =>
        order.includes('asc')
          ? getTsMillis(a.updatedAt) - getTsMillis(b.updatedAt)
          : getTsMillis(b.updatedAt) - getTsMillis(a.updatedAt)
      );
    }

    list = list.slice(0, limitNum);

    return (
      <div className="my-5 max-w-[70ch] overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 font-sans dark:border-slate-800 dark:bg-slate-900/50">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100/90 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          <span className="inline-flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-sky-500" />
            {args.title || 'Lista dinâmica de páginas'}
          </span>
          <span className="font-mono-wiki text-[10px] font-normal text-slate-500 tabular-nums">
            {list.length} item(ns)
          </span>
        </div>
        {list.length === 0 ? (
          <p className="px-3.5 py-4 text-xs text-slate-500 dark:text-slate-400">
            Nenhuma página corresponde aos filtros deste módulo.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {list.map((p) => (
              <li key={`${keyPrefix}-lp-${p.id}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-white/70 dark:hover:bg-slate-800/40">
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    data-ctx-wikilink={p.slug}
                    onClick={() => onNavigateSlug(p.slug)}
                    className="truncate text-left font-medium text-sky-700 hover:underline dark:text-sky-300"
                  >
                    {p.title}
                  </button>
                  <p className="truncate font-mono-wiki text-[10px] text-slate-500 dark:text-slate-400">
                    {NAMESPACE_LABELS[p.namespace] || p.namespace} · {p.slug}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2 font-mono-wiki text-[10px] text-slate-500 tabular-nums">
                  <span title="Avaliação">
                    {p.rating > 0 ? `+${p.rating}` : p.rating}
                  </span>
                  <span title="Visualizações">{p.viewsCount}v</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (name === 'tagcloud') {
    const counts = new Map<string, number>();
    for (const p of allPages) {
      if (p.status === 'draft') continue;
      for (const t of p.tags) {
        const key = t.trim().toLowerCase();
        if (key) counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, Math.max(5, Math.min(48, Number(args.limit) || 24)));

    return (
      <div className="my-5 max-w-[70ch] rounded-xl border border-slate-200 bg-slate-50/70 p-4 font-sans dark:border-slate-800 dark:bg-slate-900/50">
        <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <Tag className="h-3.5 w-3.5 text-sky-500" />
          Nuvem de Tags
        </p>
        {sorted.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma tag catalogada ainda.</p>
        ) : (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
            {sorted.map(([tag, count]) => {
              const sizeCls =
                count >= 6
                  ? 'text-base font-semibold text-sky-700 dark:text-sky-300'
                  : count >= 3
                    ? 'text-sm font-medium text-slate-800 dark:text-slate-200'
                    : 'text-xs text-slate-600 dark:text-slate-400';
              return (
                <span key={`${keyPrefix}-tc-${tag}`} className={sizeCls}>
                  #{tag}
                  <sup className="ml-0.5 font-mono-wiki text-[9px] opacity-60 tabular-nums">
                    {count}
                  </sup>
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (name === 'backlinks') {
    const targetSlug = (args.page || currentPage?.slug || '').toLowerCase();
    const targetTitle = currentPage?.title.toLowerCase() || '';
    const shortSlug = targetSlug.includes(':') ? targetSlug.split(':')[1] : targetSlug;
    const refs = allPages.filter((p) => {
      if (currentPage && p.id === currentPage.id) return false;
      return extractWikiLinks(p.content).some(
        (lnk) =>
          (targetSlug && lnk === targetSlug) ||
          (targetTitle && lnk === targetTitle) ||
          (shortSlug && (lnk === shortSlug || lnk.endsWith(`:${shortSlug}`)))
      );
    });
    return (
      <div className="my-5 max-w-[70ch] rounded-xl border border-slate-200 bg-slate-50/70 p-4 font-sans text-xs dark:border-slate-800 dark:bg-slate-900/50">
        <p className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
          <Link2 className="h-3.5 w-3.5 text-sky-500" />
          Backlinks ({refs.length})
        </p>
        {refs.length === 0 ? (
          <p className="text-slate-500">Nenhuma página aponta para este verbete ainda.</p>
        ) : (
          <ul className="space-y-1">
            {refs.map((p) => (
              <li key={`${keyPrefix}-bl-${p.id}`}>
                <button
                  type="button"
                  data-ctx-wikilink={p.slug}
                  onClick={() => onNavigateSlug(p.slug)}
                  className="text-sky-700 hover:underline dark:text-sky-300"
                >
                  {p.title}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (name === 'wantedpages') {
    const existingKeys = new Set<string>();
    for (const p of allPages) {
      existingKeys.add(p.slug.toLowerCase());
      existingKeys.add(p.title.toLowerCase());
      if (p.slug.includes(':')) existingKeys.add(p.slug.split(':')[1].toLowerCase());
    }
    const missing = new Map<string, number>();
    for (const p of allPages) {
      for (const lnk of extractWikiLinks(p.content)) {
        if (!existingKeys.has(lnk)) {
          missing.set(lnk, (missing.get(lnk) || 0) + 1);
        }
      }
    }
    const sorted = Array.from(missing.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20);
    return (
      <div className="my-5 max-w-[70ch] rounded-xl border border-rose-200/70 bg-rose-50/50 p-4 font-sans text-xs dark:border-rose-900/40 dark:bg-rose-950/20">
        <p className="mb-2 flex items-center gap-1.5 font-semibold text-rose-800 dark:text-rose-200">
          <FilePlus2 className="h-3.5 w-3.5" />
          Páginas procuradas ({sorted.length})
        </p>
        {sorted.length === 0 ? (
          <p className="text-slate-600 dark:text-slate-400">Todos os links internos já apontam para páginas existentes.</p>
        ) : (
          <ul className="space-y-1">
            {sorted.map(([slug, count]) => (
              <li key={`${keyPrefix}-wp-${slug}`} className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-ctx-wikilink={slug}
                  onClick={() => onNavigateSlug(slug)}
                  className="text-left text-rose-700 hover:underline dark:text-rose-300"
                >
                  {slug}
                </button>
                <span className="font-mono-wiki text-[10px] text-slate-500 tabular-nums">
                  {count} ref.
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (name === 'orphanpages') {
    const linked = new Set<string>();
    for (const p of allPages) {
      for (const lnk of extractWikiLinks(p.content)) {
        linked.add(lnk);
      }
    }
    const orphans = allPages
      .filter((p) => {
        if (p.status === 'draft') return false;
        const short = p.slug.includes(':') ? p.slug.split(':')[1].toLowerCase() : p.slug.toLowerCase();
        return !linked.has(p.slug.toLowerCase()) && !linked.has(p.title.toLowerCase()) && !linked.has(short);
      })
      .slice(0, 20);
    return (
      <div className="my-5 max-w-[70ch] rounded-xl border border-amber-200/80 bg-amber-50/50 p-4 font-sans text-xs dark:border-amber-900/40 dark:bg-amber-950/20">
        <p className="mb-2 flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-200">
          <FileWarning className="h-3.5 w-3.5" />
          Páginas órfãs ({orphans.length})
        </p>
        {orphans.length === 0 ? (
          <p className="text-slate-600 dark:text-slate-400">Nenhuma página órfã encontrada.</p>
        ) : (
          <ul className="space-y-1">
            {orphans.map((p) => (
              <li key={`${keyPrefix}-op-${p.id}`}>
                <button
                  type="button"
                  data-ctx-wikilink={p.slug}
                  onClick={() => onNavigateSlug(p.slug)}
                  className="text-amber-800 hover:underline dark:text-amber-300"
                >
                  {p.title}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (name === 'pagetree') {
    const grouped = new Map<string, WikiPage[]>();
    for (const p of allPages) {
      if (p.status === 'draft') continue;
      const list = grouped.get(p.namespace) || [];
      list.push(p);
      grouped.set(p.namespace, list);
    }
    return (
      <div className="my-5 max-w-[70ch] rounded-xl border border-slate-200 bg-slate-50/70 p-4 font-sans text-xs dark:border-slate-800 dark:bg-slate-900/50">
        <p className="mb-3 flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
          <FolderTree className="h-3.5 w-3.5 text-sky-500" />
          Árvore de páginas por namespace
        </p>
        <div className="space-y-3">
          {Array.from(grouped.entries()).map(([ns, pages]) => (
            <div key={`${keyPrefix}-pt-${ns}`}>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {NAMESPACE_LABELS[ns] || ns} ({pages.length})
              </p>
              <ul className="space-y-0.5 border-l border-slate-300 pl-3 dark:border-slate-700">
                {pages.slice(0, 12).map((p) => (
                  <li key={`${keyPrefix}-pt-p-${p.id}`}>
                    <button
                      type="button"
                      data-ctx-wikilink={p.slug}
                      onClick={() => onNavigateSlug(p.slug)}
                      className="text-left text-sky-700 hover:underline dark:text-sky-300"
                    >
                      {p.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}

interface WikiRendererProps {
  source: string;
  allPages: WikiPage[];
  currentPage?: WikiPage;
  onNavigateSlug: (slugOrTitle: string) => void;
  onOpenTalk?: () => void;
}

interface RefTracker {
  list: string[];
  renderedInline: boolean;
}

function renderInline(
  text: string,
  ctx: RenderContext,
  keyPrefix: string,
  depth = 0
): React.ReactNode[] {
  if (depth > 4) return [text];
  const { allPages, onNavigateSlug, refTracker } = ctx;

  // Ordered from most-specific to least-specific so nested/combined styles parse cleanly
  const tokenRegex =
    /(\[\[footnote\]\][\s\S]*?\[\[\/footnote\]\]|\[\[ref\|[^\]]+\]\]|\(\([^()\n]{2,240}\)\)|&(?:ruby|color|size|tooltip)\([^)]*\)\{[^}\n]*\};|&new(?:\([^)]*\))?(?:\{[^}\n]*\})?;|&(?:counter|page|lastmod);|\[\[color:[^|\]]+\|[^\]]+\]\]|\[\[size:[^|\]]+\|[^\]]+\]\]|\[\[[^\]|#]+(?:\|[^\]]+)?\]\]|\[[^\]]+\]\([^)\s]+\)|\{\{[^}\n]+\}\}|'''[^']+'''|''[^']+''|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|%%[^%\n]+%%|==[^=\n]+==|\*[^*\n]+\*|\^[^^\n]+\^|~[^~\n]+~|`[^`\n]+`)/gi;

  const lines = text.split('\n');
  const output: React.ReactNode[] = [];

  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      output.push(<br key={`${keyPrefix}-br-${lineIdx}`} />);
    }

    const parts = line.split(tokenRegex);
    parts.forEach((part, idx) => {
      const k = `${keyPrefix}-${lineIdx}-${idx}`;
      if (!part) return;

      // WikiWiki / PukiWiki inline plugins
      const rubyMatch = /^&ruby\(([^)]*)\)\{([^}\n]*)\};$/i.exec(part);
      if (rubyMatch) {
        output.push(
          <ruby key={k} className="mx-0.5">
            {rubyMatch[2]}
            <rt className="font-sans text-[0.65em] text-slate-500 dark:text-slate-400">
              {rubyMatch[1]}
            </rt>
          </ruby>
        );
        return;
      }

      const wwColorMatch = /^&color\(([^)]*)\)\{([^}\n]*)\};$/i.exec(part);
      if (wwColorMatch) {
        const [fgRaw, bgRaw] = wwColorMatch[1].split(',').map((s) => s.trim());
        const style: React.CSSProperties = {};
        if (fgRaw && isSafeColor(fgRaw)) style.color = fgRaw;
        if (bgRaw && isSafeColor(bgRaw)) {
          style.backgroundColor = bgRaw;
          style.padding = '0 0.25em';
          style.borderRadius = '0.2em';
        }
        output.push(
          <span key={k} style={style}>
            {renderInline(wwColorMatch[2], ctx, k, depth + 1)}
          </span>
        );
        return;
      }

      const wwSizeMatch = /^&size\((\d{1,2})\)\{([^}\n]*)\};$/i.exec(part);
      if (wwSizeMatch) {
        const px = Math.min(36, Math.max(10, Number(wwSizeMatch[1])));
        output.push(
          <span key={k} style={{ fontSize: `${px}px`, lineHeight: 1.35 }}>
            {renderInline(wwSizeMatch[2], ctx, k, depth + 1)}
          </span>
        );
        return;
      }

      const tooltipMatch = /^&tooltip\(([^)]*)\)\{([^}\n]*)\};$/i.exec(part);
      if (tooltipMatch) {
        output.push(
          <abbr
            key={k}
            title={tooltipMatch[1].trim()}
            className="cursor-help underline decoration-sky-500/70 decoration-dotted underline-offset-2"
          >
            {renderInline(tooltipMatch[2], ctx, k, depth + 1)}
          </abbr>
        );
        return;
      }

      const newMatch = /^&new(?:\(([^)]*)\))?(?:\{([^}\n]*)\})?;$/i.exec(part);
      if (newMatch) {
        const dateArg = (newMatch[1] || '').trim();
        const label = (newMatch[2] || dateArg || 'Novo').trim();
        output.push(
          <span
            key={k}
            className="mx-1 inline-flex items-baseline gap-1 font-sans text-[0.72em] font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400"
          >
            <span>{label}</span>
            <span>NEW!</span>
          </span>
        );
        return;
      }

      if (/^&counter;$/i.test(part)) {
        output.push(
          <span key={k} className="font-mono-wiki tabular-nums">
            {(ctx.currentPage?.viewsCount ?? 0).toLocaleString('pt-BR')}
          </span>
        );
        return;
      }

      if (/^&page;$/i.test(part)) {
        output.push(<React.Fragment key={k}>{ctx.currentPage?.title ?? ''}</React.Fragment>);
        return;
      }

      if (/^&lastmod;$/i.test(part)) {
        const ms = getTsMillis(ctx.currentPage?.updatedAt);
        output.push(
          <span key={k} className="font-mono-wiki tabular-nums">
            {ms ? new Date(ms).toLocaleDateString('pt-BR') : 'recente'}
          </span>
        );
        return;
      }

      // Wikidot footnote [[footnote]]Texto[[/footnote]], [[ref|Texto]], or PukiWiki ((Texto))
      const isFootnote =
        part.toLowerCase().startsWith('[[footnote]]') &&
        part.toLowerCase().endsWith('[[/footnote]]');
      const isRef = part.toLowerCase().startsWith('[[ref|') && part.endsWith(']]');
      const isDoubleParenNote = part.startsWith('((') && part.endsWith('))') && part.length > 5;
      if (isFootnote || isRef || isDoubleParenNote) {
        const refText = (
          isFootnote ? part.slice(12, -13) : isRef ? part.slice(6, -2) : part.slice(2, -2)
        ).trim();
        let refNum = refTracker.list.indexOf(refText) + 1;
        if (refNum === 0) {
          refTracker.list.push(refText);
          refNum = refTracker.list.length;
        }
        output.push(
          <sup
            key={k}
            title={refText}
            className="ml-0.5 font-mono-wiki text-[10px] font-semibold text-sky-600 dark:text-sky-400"
          >
            [{refNum}]
          </sup>
        );
        return;
      }

      // Colored text [[color:#hex|texto]]
      if (part.toLowerCase().startsWith('[[color:') && part.endsWith(']]')) {
        const inner = part.slice(8, -2);
        const pipeIdx = inner.indexOf('|');
        if (pipeIdx > 0) {
          const color = inner.slice(0, pipeIdx).trim();
          const label = inner.slice(pipeIdx + 1);
          if (isSafeColor(color)) {
            output.push(
              <span key={k} style={{ color }}>
                {renderInline(label, ctx, k, depth + 1)}
              </span>
            );
            return;
          }
        }
      }

      // Preset text size [[size:small|large|xl|texto]]
      if (part.toLowerCase().startsWith('[[size:') && part.endsWith(']]')) {
        const inner = part.slice(7, -2);
        const pipeIdx = inner.indexOf('|');
        if (pipeIdx > 0) {
          const sizeKey = inner.slice(0, pipeIdx).trim().toLowerCase();
          const label = inner.slice(pipeIdx + 1);
          const sizeCls =
            sizeKey === 'small' || sizeKey === 'sm'
              ? 'text-[0.82em]'
              : sizeKey === 'large' || sizeKey === 'lg'
                ? 'text-[1.2em] font-medium'
                : sizeKey === 'xl' || sizeKey === 'x-large'
                  ? 'text-[1.4em] font-semibold'
                  : '';
          if (sizeCls) {
            output.push(
              <span key={k} className={sizeCls}>
                {renderInline(label, ctx, k, depth + 1)}
              </span>
            );
            return;
          }
        }
      }

      // Wikidot monospace {{code}}
      if (part.startsWith('{{') && part.endsWith('}}') && part.length > 4) {
        output.push(
          <code
            key={k}
            className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono-wiki text-[0.85em] text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-200"
          >
            {part.slice(2, -2)}
          </code>
        );
        return;
      }

      // User mention [[@uid|Name]] or [[@uid]] (must precede generic internal link)
      const mentionRef = parseWikiMentionToken(part);
      if (mentionRef) {
        output.push(
          <WikiMentionBadge
            key={k}
            uid={mentionRef.uid}
            displayName={mentionRef.displayName}
          />
        );
        return;
      }

      // Internal wiki link [[slug]] or [[slug|Label]]
      if (part.startsWith('[[') && part.endsWith(']]')) {
        const inner = part.slice(2, -2);
        const [rawTarget, rawLabel] = inner.split('|');
        const target = rawTarget.trim();
        const label = (rawLabel ?? rawTarget).trim();
        const lower = target.toLowerCase();
        const exists = allPages.some(
          (p) =>
            p.slug.toLowerCase() === lower ||
            p.title.toLowerCase() === lower ||
            p.slug.toLowerCase().endsWith(`:${lower}`)
        );

        output.push(
          <button
            key={k}
            type="button"
            data-ctx-wikilink={target}
            data-ctx-wikilabel={label}
            onClick={() => onNavigateSlug(target)}
            className={`inline font-medium underline decoration-1 underline-offset-2 transition-colors ${
              exists
                ? 'text-sky-700 decoration-sky-500/50 hover:text-sky-500 dark:text-sky-300 dark:decoration-sky-400/50 dark:hover:text-sky-200'
                : 'text-rose-600 decoration-rose-400/60 hover:text-rose-500 dark:text-rose-400 dark:hover:text-rose-300'
            }`}
            title={
              exists
                ? `Abrir "${label}"`
                : `Página "${target}" ainda não existe — clique para criar`
            }
          >
            {label}
          </button>
        );
        return;
      }

      // External link [Label](https://...)
      const extMatch = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
      if (extMatch && isSafeUrl(extMatch[2])) {
        output.push(
          <a
            key={k}
            href={extMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-baseline gap-0.5 font-medium text-sky-700 underline decoration-sky-500/50 underline-offset-2 hover:text-sky-500 dark:text-sky-300 dark:hover:text-sky-200"
          >
            <span>{extMatch[1]}</span>
            <ExternalLink className="h-3 w-3 shrink-0 self-center opacity-75" />
          </a>
        );
        return;
      }

      // Bold: **text** or '''text'''
      if (
        (part.startsWith('**') && part.endsWith('**') && part.length > 4) ||
        (part.startsWith("'''") && part.endsWith("'''") && part.length > 6)
      ) {
        const inner = part.startsWith('**') ? part.slice(2, -2) : part.slice(3, -3);
        output.push(
          <strong key={k} className="font-semibold text-slate-950 dark:text-white">
            {renderInline(inner, ctx, k, depth + 1)}
          </strong>
        );
        return;
      }

      // Underline: __text__
      if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
        output.push(
          <u key={k} className="underline decoration-1 underline-offset-2">
            {renderInline(part.slice(2, -2), ctx, k, depth + 1)}
          </u>
        );
        return;
      }

      // Strikethrough: ~~text~~ or WikiWiki %%text%%
      if (
        (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) ||
        (part.startsWith('%%') && part.endsWith('%%') && part.length > 4)
      ) {
        output.push(
          <s key={k} className="line-through opacity-75">
            {renderInline(part.slice(2, -2), ctx, k, depth + 1)}
          </s>
        );
        return;
      }

      // Highlight / mark: ==text==
      if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
        output.push(
          <mark
            key={k}
            className="rounded bg-amber-200/80 px-1 py-0.5 text-slate-950 dark:bg-amber-400/25 dark:text-amber-100"
          >
            {renderInline(part.slice(2, -2), ctx, k, depth + 1)}
          </mark>
        );
        return;
      }

      // Italic: *text* or ''text''
      if (
        (part.startsWith('*') && part.endsWith('*') && part.length > 2) ||
        (part.startsWith("''") && part.endsWith("''") && part.length > 4)
      ) {
        const inner = part.startsWith('*') ? part.slice(1, -1) : part.slice(2, -2);
        output.push(
          <em key={k} className="italic">
            {renderInline(inner, ctx, k, depth + 1)}
          </em>
        );
        return;
      }

      // Superscript: ^text^
      if (part.startsWith('^') && part.endsWith('^') && part.length > 2) {
        output.push(
          <sup key={k} className="text-[0.75em]">
            {part.slice(1, -1)}
          </sup>
        );
        return;
      }

      // Subscript: ~text~
      if (part.startsWith('~') && part.endsWith('~') && part.length > 2) {
        output.push(
          <sub key={k} className="text-[0.75em]">
            {part.slice(1, -1)}
          </sub>
        );
        return;
      }

      // Inline code: `code`
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        output.push(
          <code
            key={k}
            className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono-wiki text-[0.85em] text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-200"
          >
            {part.slice(1, -1)}
          </code>
        );
        return;
      }

      output.push(<React.Fragment key={k}>{part}</React.Fragment>);
    });
  });

  return output;
}

function renderBlocks(
  blocks: WikiBlock[],
  toc: TocHeading[],
  ctx: RenderContext,
  prefix: string
): React.ReactNode {
  return blocks.map((block, idx) => {
    const key = `${prefix}-blk-${idx}`;

    if (block.type === 'hr') {
      return (
        <hr
          key={key}
          className="my-6 border-slate-200 dark:border-slate-800"
        />
      );
    }

    if (block.type === 'br') {
      return <div key={key} className="h-2" aria-hidden="true" />;
    }

    if (block.type === 'anchor') {
      return <span key={key} id={block.id} className="block scroll-mt-4" aria-hidden="true" />;
    }

    if (block.type === 'definition') {
      return (
        <dl
          key={key}
          className="my-4 max-w-[70ch] divide-y divide-slate-200/70 rounded-xl border border-slate-200 bg-slate-50/70 font-sans text-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/50"
        >
          {block.items.map((item, di) => (
            <div key={`${key}-def-${di}`} className="px-4 py-2.5">
              <dt className="font-semibold text-slate-900 dark:text-slate-100">
                {renderInline(item.term, ctx, `${key}-dt-${di}`)}
              </dt>
              <dd className="mt-0.5 leading-relaxed text-slate-600 dark:text-slate-300">
                {renderInline(item.description, ctx, `${key}-dd-${di}`)}
              </dd>
            </div>
          ))}
        </dl>
      );
    }

    if (block.type === 'toc') {
      if (toc.length === 0) return null;
      return (
        <nav
          key={key}
          aria-label="Sumário da página"
          className="my-4 max-w-sm rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 font-sans text-xs dark:border-slate-800 dark:bg-slate-900/60"
        >
          <p className="mb-2 inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
            <List className="h-3.5 w-3.5 text-sky-500" />
            Sumário
          </p>
          <ul className="space-y-1">
            {toc.map((item) => (
              <li
                key={item.id}
                className={
                  item.level === 4 ? 'pl-6' : item.level === 3 ? 'pl-3' : ''
                }
              >
                <a
                  href={`#${item.id}`}
                  className="text-sky-700 hover:underline dark:text-sky-300"
                >
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      );
    }

    if (block.type === 'tabview') {
      return (
        <WikiTabview key={key} tabs={block.tabs} ctx={ctx} keyPrefix={key} />
      );
    }

    if (block.type === 'module') {
      return (
        <WikiModuleBlock
          key={key}
          name={block.name}
          args={block.args}
          ctx={ctx}
          keyPrefix={key}
        />
      );
    }

    if (block.type === 'include') {
      const lower = block.target.toLowerCase();
      const targetPage = ctx.allPages.find(
        (p) =>
          p.slug.toLowerCase() === lower ||
          p.title.toLowerCase() === lower ||
          p.slug.toLowerCase().endsWith(`:${lower}`)
      );
      if (!targetPage) {
        return (
          <div
            key={key}
            className="my-4 max-w-[70ch] rounded-lg border border-dashed border-rose-300 bg-rose-50/50 px-3.5 py-2.5 font-sans text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/20 dark:text-rose-300"
          >
            Inclusão não encontrada: <span className="font-mono-wiki">{block.target}</span>
          </div>
        );
      }
      if (ctx.includeDepth >= 2 || ctx.includeStack.has(targetPage.slug.toLowerCase())) {
        return (
          <div
            key={key}
            className="my-4 max-w-[70ch] rounded-lg border border-dashed border-amber-300 bg-amber-50/50 px-3.5 py-2.5 font-sans text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/20 dark:text-amber-300"
          >
            Inclusão circular ou limite de profundidade atingido ({targetPage.slug}).
          </div>
        );
      }
      const nextStack = new Set(ctx.includeStack);
      nextStack.add(targetPage.slug.toLowerCase());
      const nestedCtx: RenderContext = {
        ...ctx,
        includeStack: nextStack,
        includeDepth: ctx.includeDepth + 1,
      };
      const parsed = parseWikiDocument(targetPage.content);
      return (
        <section
          key={key}
          className="my-5 max-w-[70ch] rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/40"
        >
          <p className="mb-2 border-b border-slate-200 pb-1.5 font-sans text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Incluído de{' '}
            <button
              type="button"
              data-ctx-wikilink={targetPage.slug}
              onClick={() => ctx.onNavigateSlug(targetPage.slug)}
              className="text-sky-700 hover:underline dark:text-sky-300"
            >
              {targetPage.title}
            </button>
          </p>
          <div className="space-y-3">
            {renderBlocks(parsed.blocks, parsed.toc, nestedCtx, `${key}-inc`)}
          </div>
        </section>
      );
    }

    if (block.type === 'box') {
      const parsed = parseWikiDocument(block.content);
      return (
        <div
          key={key}
          className="my-5 max-w-[70ch] overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80 shadow-xs dark:border-slate-700 dark:bg-slate-900/60"
        >
          {block.title && (
            <div className="border-b border-slate-200 bg-slate-100/90 px-4 py-2 font-sans text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
              {block.title}
            </div>
          )}
          <div className="space-y-3 p-4">
            {renderBlocks(parsed.blocks, parsed.toc, ctx, `${key}-box`)}
          </div>
        </div>
      );
    }

    if (block.type === 'button') {
      const isExt = isSafeUrl(block.target);
      if (isExt) {
        return (
          <div key={key} className="my-3">
            <a
              href={block.target}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 font-sans text-xs font-semibold text-white transition-colors hover:bg-sky-500"
            >
              <span>{block.label}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        );
      }
      return (
        <div key={key} className="my-3">
          <button
            type="button"
            data-ctx-wikilink={block.target}
            data-ctx-wikilabel={block.label}
            onClick={() => ctx.onNavigateSlug(block.target)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 font-sans text-xs font-semibold text-white transition-colors hover:bg-sky-500"
          >
            <span>{block.label}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      );
    }

    if (block.type === 'heading') {
      if (block.level === 2) {
        return (
          <h2
            key={key}
            id={block.id}
            className="mt-7 border-b border-slate-200 pb-1.5 font-sans text-xl font-semibold tracking-tight text-slate-950 dark:border-slate-800 dark:text-white"
          >
            {renderInline(block.text, ctx, key)}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3
            key={key}
            id={block.id}
            className="mt-5 font-sans text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            {renderInline(block.text, ctx, key)}
          </h3>
        );
      }
      return (
        <h4
          key={key}
          id={block.id}
          className="mt-4 font-sans text-sm font-semibold text-slate-800 dark:text-slate-200"
        >
          {renderInline(block.text, ctx, key)}
        </h4>
      );
    }

    if (block.type === 'image') {
      return (
        <WikiImageFigure
          key={key}
          alt={block.alt}
          url={block.url}
          width={block.width}
        />
      );
    }

    if (block.type === 'aligned') {
      const parsed = parseWikiDocument(block.content);
      const alignClass =
        block.align === 'center'
          ? 'text-center [&>*]:mx-auto'
          : block.align === 'right'
            ? 'text-right [&>*]:ml-auto'
            : 'text-justify';
      return (
        <div key={key} className={`space-y-3 ${alignClass}`}>
          {renderBlocks(parsed.blocks, parsed.toc, ctx, key)}
        </div>
      );
    }

    if (block.type === 'spoiler') {
      const parsed = parseWikiDocument(block.content);
      const isRegion = block.variant === 'region';
      return (
        <details
          key={key}
          className={`group my-4 max-w-[70ch] overflow-hidden rounded-xl border font-sans ${
            isRegion
              ? 'border-indigo-200/80 bg-indigo-50/30 dark:border-indigo-900/50 dark:bg-indigo-950/20'
              : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60'
          }`}
        >
          <summary
            className={`flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-xs font-semibold ${
              isRegion
                ? 'text-indigo-950 hover:bg-indigo-100/60 dark:text-indigo-100 dark:hover:bg-indigo-900/30'
                : 'text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <ChevronRight
              className={`h-3.5 w-3.5 transition-transform group-open:rotate-90 ${
                isRegion ? 'text-indigo-500' : 'text-sky-500'
              }`}
            />
            <span>{block.title}</span>
          </summary>
          <div
            className={`space-y-3 border-t px-4 py-3.5 font-serif-wiki text-[15px] leading-relaxed ${
              isRegion
                ? 'border-indigo-200/70 bg-white/80 dark:border-indigo-900/40 dark:bg-slate-950/50'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            {renderBlocks(parsed.blocks, parsed.toc, ctx, key)}
          </div>
        </details>
      );
    }

    if (block.type === 'paragraph') {
      return (
        <p key={key} className="max-w-[70ch]">
          {renderInline(block.text, ctx, key)}
        </p>
      );
    }

    if (block.type === 'quote') {
      return (
        <blockquote
          key={key}
          className="my-5 max-w-[68ch] rounded-xl border border-slate-200 bg-slate-50 px-5 py-4 italic text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300"
        >
          {renderInline(block.text, ctx, key)}
        </blockquote>
      );
    }

    if (block.type === 'callout') {
      const styles =
        block.variant === 'warning'
          ? {
              wrap: 'border-amber-300/70 bg-amber-50/80 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100',
              icon: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />,
              label: 'Aviso editorial',
            }
          : block.variant === 'lore'
            ? {
                wrap: 'border-indigo-300/70 bg-indigo-50/70 text-indigo-950 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-100',
                icon: <BookMarked className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" />,
                label: 'Registro de arquivo',
              }
            : block.variant === 'tip'
              ? {
                  wrap: 'border-emerald-300/70 bg-emerald-50/80 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100',
                  icon: <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />,
                  label: 'Dica',
                }
              : {
                  wrap: 'border-sky-300/70 bg-sky-50/80 text-sky-950 dark:border-sky-400/30 dark:bg-sky-500/10 dark:text-sky-100',
                  icon: <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />,
                  label: block.variant === 'info' ? 'Informação' : 'Nota',
                };

      return (
        <div
          key={key}
          className={`my-4 max-w-[70ch] rounded-xl border p-4 font-sans text-sm leading-relaxed ${styles.wrap}`}
        >
          <div className="flex items-start gap-2.5">
            {styles.icon}
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold">{styles.label}</p>
              <p>{renderInline(block.text, ctx, key)}</p>
            </div>
          </div>
        </div>
      );
    }

    if (block.type === 'code') {
      return (
        <div
          key={key}
          className="my-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100 dark:border-slate-800"
        >
          {block.language && (
            <div className="border-b border-slate-800 px-3 py-1.5 font-mono-wiki text-[11px] text-slate-400">
              {block.language}
            </div>
          )}
          <pre className="overflow-x-auto p-3.5 font-mono-wiki text-xs leading-relaxed">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    }

    if (block.type === 'checklist') {
      return (
        <ul key={key} className="max-w-[70ch] space-y-1.5 pl-1 font-sans text-sm">
          {block.items.map((item, ci) => (
            <li key={`${key}-chk-${ci}`} className="flex items-start gap-2">
              {item.checked ? (
                <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              ) : (
                <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              )}
              <span className={item.checked ? 'line-through opacity-70' : ''}>
                {renderInline(item.text, ctx, `${key}-chk-${ci}`)}
              </span>
            </li>
          ))}
        </ul>
      );
    }

    if (block.type === 'list') {
      const TagEl = block.ordered ? 'ol' : 'ul';
      return (
        <TagEl
          key={key}
          className={`max-w-[70ch] space-y-1.5 pl-6 ${
            block.ordered ? 'list-decimal' : 'list-disc'
          }`}
        >
          {block.items.map((item, liIdx) => (
            <li key={`${key}-li-${liIdx}`}>
              {renderInline(item, ctx, `${key}-li-${liIdx}`)}
            </li>
          ))}
        </TagEl>
      );
    }

    if (block.type === 'table') {
      return (
        <WikiTable
          key={key}
          rows={block.rows}
          sortable={block.sortable}
          ctx={ctx}
          keyPrefix={key}
        />
      );
    }

    return null;
  });
}

export function WikiRenderer({
  source,
  allPages,
  currentPage,
  onNavigateSlug,
  onOpenTalk,
}: WikiRendererProps) {
  const { blocks, toc } = parseWikiDocument(source);
  const refTracker: RefTracker = { list: [], renderedInline: false };
  const includeStack = new Set<string>();
  if (currentPage) includeStack.add(currentPage.slug.toLowerCase());

  const ctx: RenderContext = {
    allPages,
    currentPage,
    onNavigateSlug,
    onOpenTalk,
    refTracker,
    includeStack,
    includeDepth: 0,
  };

  const content = renderBlocks(blocks, toc, ctx, 'root');

  return (
    <div className="space-y-4 font-serif-wiki text-[15.5px] leading-[1.72] text-slate-800 dark:text-slate-200">
      {content}
      {refTracker.list.length > 0 && !refTracker.renderedInline && (
        <section className="mt-8 border-t border-slate-200 pt-4 font-sans text-xs dark:border-slate-800">
          <h3 className="mb-2 font-semibold text-slate-900 dark:text-slate-100">
            Referências e Notas de rodapé
          </h3>
          <ol className="list-decimal space-y-1 pl-5 text-slate-600 dark:text-slate-300">
            {refTracker.list.map((refText, idx) => (
              <li key={`ref-${idx}`}>
                {renderInline(refText, ctx, `ref-${idx}`)}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
