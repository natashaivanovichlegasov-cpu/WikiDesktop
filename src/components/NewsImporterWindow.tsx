import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Newspaper,
  RefreshCw,
  Search,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import type { PublicUser, WikiNamespace, WikiPage, WikiPageStatus } from '../types/wiki';
import {
  fetchLatestNews,
  fetchNewsSources,
  findExistingNewsPage,
  formatNewsRelativeTime,
  importNewsItems,
  isSafeExternalNewsUrl,
  type NewsArticleItem,
  type NewsSourceInfo,
} from '../services/newsService';

interface NewsImporterWindowProps {
  user: User;
  publicUser: PublicUser | null;
  existingPages: WikiPage[];
  onOpenPage: (pageId: string) => void;
}

const NAMESPACE_OPTIONS: Array<{ value: WikiNamespace; label: string }> = [
  { value: 'artigo', label: 'Artigo (artigo:)' },
  { value: 'arquivo', label: 'Arquivo (arquivo:)' },
  { value: 'rascunho', label: 'Rascunho (rascunho:)' },
];

export function NewsImporterWindow({
  user,
  publicUser,
  existingPages,
  onOpenPage,
}: NewsImporterWindowProps) {
  const [sources, setSources] = useState<NewsSourceInfo[]>([]);
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [items, setItems] = useState<NewsArticleItem[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [activeSourcesCount, setActiveSourcesCount] = useState(0);
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [targetNamespace, setTargetNamespace] = useState<WikiNamespace>('artigo');
  const [targetStatus, setTargetStatus] = useState<WikiPageStatus>('published');

  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    current: number;
    total: number;
    title: string;
  } | null>(null);
  const [importFeedback, setImportFeedback] = useState<{
    tone: 'ok' | 'warn' | 'error';
    message: string;
  } | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Set<string>>(() => new Set());

  const isAccountRestricted =
    publicUser?.status === 'blocked' || publicUser?.status === 'banned';

  useEffect(() => {
    const ctrl = new AbortController();
    fetchNewsSources(ctrl.signal)
      .then((list) => setSources(list))
      .catch(() => {
        // Fallback keeps "Todas" selectable even if metadata call stalls
      });
    return () => ctrl.abort();
  }, []);

  const loadNews = useCallback(
    async (opts?: { fresh?: boolean; query?: string; source?: string }) => {
      const fresh = Boolean(opts?.fresh);
      const q = opts?.query !== undefined ? opts.query : activeQuery;
      const src = opts?.source !== undefined ? opts.source : selectedSource;

      if (fresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await fetchLatestNews({
          source: src,
          query: q,
          limit: 90,
          fresh,
        });
        setItems(res.items);
        setFetchedAt(res.fetchedAt);
        setActiveSourcesCount(res.activeSources);
        setFailedSources(res.failedSources);
        setSelectedIds(new Set());
        setFailedThumbIds(new Set());
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Erro ao carregar notícias recentes.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeQuery, selectedSource]
  );

  useEffect(() => {
    void loadNews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSource, activeQuery]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.category) set.add(item.category);
    }
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'))];
  }, [items]);

  const visibleItems = useMemo(() => {
    if (categoryFilter === 'Todas') return items;
    return items.filter((item) => item.category === categoryFilter);
  }, [items, categoryFilter]);

  const existingMap = useMemo(() => {
    const map = new Map<string, WikiPage>();
    for (const item of items) {
      const found = findExistingNewsPage(item, existingPages);
      if (found) map.set(item.id, found);
    }
    return map;
  }, [items, existingPages]);

  const newVisibleItems = useMemo(
    () => visibleItems.filter((item) => !existingMap.has(item.id)),
    [visibleItems, existingMap]
  );

  const selectedNewItems = useMemo(
    () => visibleItems.filter((item) => selectedIds.has(item.id) && !existingMap.has(item.id)),
    [visibleItems, selectedIds, existingMap]
  );

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAllNew = () => {
    if (selectedNewItems.length === newVisibleItems.length && newVisibleItems.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(newVisibleItems.map((i) => i.id)));
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryFilter('Todas');
    setActiveQuery(searchInput.trim());
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setActiveQuery('');
  };

  const runImport = async (batch: NewsArticleItem[]) => {
    if (isAccountRestricted) {
      setImportFeedback({
        tone: 'error',
        message: 'Sua conta está restrita e não pode importar novas páginas no momento.',
      });
      return;
    }
    if (batch.length === 0) {
      setImportFeedback({
        tone: 'warn',
        message: 'Todas as notícias listadas já foram importadas para a wiki.',
      });
      return;
    }
    setImporting(true);
    setImportFeedback(null);
    setImportProgress({ current: 0, total: batch.length, title: '' });

    try {
      const result = await importNewsItems({
        user,
        items: batch,
        existingPages,
        namespace: targetNamespace,
        status: targetNamespace === 'rascunho' ? 'draft' : targetStatus,
        onProgress: (current, total, title) => {
          setImportProgress({ current, total, title });
        },
      });

      const importedCount = result.importedIds.length;
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of result.importedIds) next.delete(id);
        return next;
      });

      if (result.failed.length > 0 && importedCount === 0) {
        setImportFeedback({
          tone: 'error',
          message: `Não foi possível importar (${result.failed[0].error}).`,
        });
      } else if (result.failed.length > 0) {
        setImportFeedback({
          tone: 'warn',
          message: `${importedCount} notícia(s) importada(s), ${result.skippedCount} já existente(s) e ${result.failed.length} com erro.`,
        });
      } else {
        setImportFeedback({
          tone: 'ok',
          message:
            importedCount > 0
              ? `${importedCount} notícia(s) importada(s) para a wiki com sucesso${
                  result.skippedCount > 0 ? ` (${result.skippedCount} já existente(s) ignorada(s))` : ''
                }.`
              : `Nenhuma notícia nova para importar (${result.skippedCount} já existente(s)).`,
        });
      }
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const formattedUpdatedAt = fetchedAt
    ? new Date(fetchedAt).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  return (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 pr-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-500">
            <Newspaper className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-xs font-semibold">Central de Notícias Recentes</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Feeds atuais em tempo real
            </p>
          </div>
        </div>

        <select
          aria-label="Selecionar fonte de notícias"
          value={selectedSource}
          onChange={(e) => {
            setActiveQuery('');
            setSearchInput('');
            setCategoryFilter('Todas');
            setSelectedSource(e.target.value);
          }}
          disabled={loading || importing}
          className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="all">Todas as fontes ({sources.length || 10})</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <form onSubmit={handleSearchSubmit} className="flex min-w-[200px] flex-1 items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar assunto atual (ex.: ciência, Brasil, IA)..."
              maxLength={80}
              className="h-8 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={loading || importing}
            className="h-8 rounded-lg border border-slate-300 bg-slate-100 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Buscar
          </button>
          {activeQuery && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="h-8 rounded-lg px-2 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              Limpar
            </button>
          )}
        </form>

        <button
          type="button"
          onClick={() => void loadNews({ fresh: true })}
          disabled={loading || refreshing || importing}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {/* Import Options Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/80 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={
                newVisibleItems.length > 0 &&
                selectedNewItems.length === newVisibleItems.length
              }
              onChange={toggleSelectAllNew}
              disabled={newVisibleItems.length === 0 || importing}
              className="h-3.5 w-3.5 rounded border-slate-400 accent-sky-600"
            />
            Selecionar novas ({newVisibleItems.length})
          </label>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {visibleItems.length} notícias · {visibleItems.length - newVisibleItems.length} já na wiki
          </span>
          <select
            aria-label="Namespace de destino"
            value={targetNamespace}
            onChange={(e) => {
              const ns = e.target.value as WikiNamespace;
              setTargetNamespace(ns);
              if (ns === 'rascunho') setTargetStatus('draft');
            }}
            disabled={importing}
            className="h-7 rounded-md border border-slate-300 bg-white px-2 text-[11px] outline-none dark:border-slate-700 dark:bg-slate-800"
          >
            {NAMESPACE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Destino: {opt.label}
              </option>
            ))}
          </select>
          {targetNamespace !== 'rascunho' && (
            <select
              aria-label="Status inicial"
              value={targetStatus}
              onChange={(e) => setTargetStatus(e.target.value as WikiPageStatus)}
              disabled={importing}
              className="h-7 rounded-md border border-slate-300 bg-white px-2 text-[11px] outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="published">Publicar imediatamente</option>
              <option value="draft">Salvar como rascunho</option>
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          {selectedNewItems.length > 0 && (
            <button
              type="button"
              onClick={() => void runImport(selectedNewItems)}
              disabled={importing || isAccountRestricted}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-sky-500 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Importar selecionadas ({selectedNewItems.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void runImport(newVisibleItems)}
            disabled={importing || newVisibleItems.length === 0 || isAccountRestricted}
            className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
          >
            {importing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Importar todas as novas ({newVisibleItems.length})
          </button>
        </div>
      </div>

      {/* Category tabs */}
      {categories.length > 2 && (
        <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 py-1.5 dark:border-slate-800 dark:bg-slate-900/50">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                categoryFilter === cat
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Progress / Feedback Banner */}
      {importing && importProgress && (
        <div className="border-b border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/50 dark:text-sky-100">
          <div className="flex items-center justify-between gap-3">
            <span className="truncate font-medium">
              Importando {importProgress.current} de {importProgress.total}: {importProgress.title}
            </span>
            <span className="shrink-0 tabular-nums">
              {Math.round((importProgress.current / Math.max(1, importProgress.total)) * 100)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-sky-200 dark:bg-sky-900">
            <div
              className="h-full bg-sky-600 transition-all"
              style={{
                width: `${(importProgress.current / Math.max(1, importProgress.total)) * 100}%`,
              }}
            />
          </div>
        </div>
      )}

      {importFeedback && !importing && (
        <div
          className={`flex items-center justify-between gap-2 border-b px-4 py-2 text-xs ${
            importFeedback.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200'
              : importFeedback.tone === 'warn'
                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200'
          }`}
        >
          <span>{importFeedback.message}</span>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            className="text-[11px] underline opacity-80 hover:opacity-100"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Main Feed List */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
            <p className="text-xs">Consultando feeds de notícias em tempo real...</p>
          </div>
        ) : error ? (
          <div className="mx-auto mt-10 max-w-md rounded-xl border border-rose-200 bg-rose-50 p-5 text-center text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="mx-auto mb-2 h-6 w-6" />
            <p className="text-sm font-semibold">Falha ao carregar notícias</p>
            <p className="mt-1 text-xs opacity-90">{error}</p>
            <button
              type="button"
              onClick={() => void loadNews({ fresh: true })}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </button>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2 text-slate-500">
            <Newspaper className="h-7 w-7 opacity-40" />
            <p className="text-xs font-medium">Nenhuma notícia encontrada para este filtro.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {visibleItems.map((item) => {
              const existingPage = existingMap.get(item.id);
              const isSelected = selectedIds.has(item.id);
              const showThumb =
                Boolean(item.imageUrl) &&
                isSafeExternalNewsUrl(item.imageUrl) &&
                !failedThumbIds.has(item.id);

              return (
                <article
                  key={item.id}
                  className={`flex items-start gap-3 p-3.5 transition-colors ${
                    existingPage
                      ? 'bg-slate-50/70 dark:bg-slate-900/40'
                      : isSelected
                        ? 'bg-sky-50/70 dark:bg-sky-950/25'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="pt-1">
                    {existingPage ? (
                      <CheckCircle2
                        className="h-4 w-4 text-emerald-500"
                        aria-label="Já importada"
                      />
                    ) : (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleItem(item.id)}
                        disabled={importing}
                        aria-label={`Selecionar notícia ${item.title}`}
                        className="h-3.5 w-3.5 rounded border-slate-400 accent-sky-600"
                      />
                    )}
                  </div>

                  {showThumb && (
                    <img
                      src={item.imageUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      onError={() =>
                        setFailedThumbIds((prev) => new Set(prev).add(item.id))
                      }
                      className="h-16 w-24 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {item.sourceName}
                      </span>
                      <span>·</span>
                      <span>{item.category}</span>
                      <span>·</span>
                      <span className="tabular-nums">
                        {formatNewsRelativeTime(item.publishedAt)}
                      </span>
                      {existingPage && (
                        <>
                          <span>·</span>
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            Já na wiki
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="mt-1 text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                      {item.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.summary}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {existingPage ? (
                        <button
                          type="button"
                          onClick={() => onOpenPage(existingPage.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                        >
                          <BookOpen className="h-3 w-3" />
                          Abrir na wiki
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void runImport([item])}
                          disabled={importing || isAccountRestricted}
                          className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
                        >
                          <Download className="h-3 w-3" />
                          Importar para wiki
                        </button>
                      )}

                      {isSafeExternalNewsUrl(item.link) && (
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Ler fonte original
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <span className="tabular-nums">
          {activeSourcesCount} fonte(s) ativa(s) · atualizado às {formattedUpdatedAt}
          {activeQuery ? ` · busca: “${activeQuery}”` : ''}
        </span>
        {failedSources.length > 0 && (
          <span className="truncate text-amber-600 dark:text-amber-400">
            Indisponíveis agora: {failedSources.join(', ')}
          </span>
        )}
      </div>
    </div>
  );
}
