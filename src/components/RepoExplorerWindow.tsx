import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Library,
  Loader2,
  Quote,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { PublicUser, WikiNamespace, WikiPage, WikiPageStatus } from '../types/wiki';
import {
  ACADEMIC_COLLECTION_PACKS,
  fetchRepoSources,
  findExistingPaperPage,
  generatePaperCitations,
  importAcademicPapers,
  isSafeAcademicUrl,
  searchAcademicRepos,
  type AcademicPaperItem,
  type CitationFormat,
  type RepoSourceInfo,
} from '../services/repoExplorerService';

interface RepoExplorerWindowProps {
  user: User;
  publicUser: PublicUser | null;
  existingPages: WikiPage[];
  onOpenPage: (pageId: string) => void;
}

type SortMode = 'relevance' | 'year' | 'citations';

const CITATION_LABELS: Record<CitationFormat, string> = {
  abnt: 'ABNT',
  apa: 'APA 7',
  vancouver: 'Vancouver',
  mla: 'MLA 9',
  chicago: 'Chicago 17',
  bibtex: 'BibTeX',
};

const NAMESPACE_OPTIONS: Array<{ value: WikiNamespace; label: string }> = [
  { value: 'artigo', label: 'Artigo (artigo:)' },
  { value: 'arquivo', label: 'Arquivo (arquivo:)' },
  { value: 'rascunho', label: 'Rascunho (rascunho:)' },
];

export function RepoExplorerWindow({
  user,
  publicUser,
  existingPages,
  onOpenPage,
}: RepoExplorerWindowProps) {
  const [sources, setSources] = useState<RepoSourceInfo[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<string>('all');
  const [searchInput, setSearchInput] = useState(ACADEMIC_COLLECTION_PACKS[0].query);
  const [activeQuery, setActiveQuery] = useState(ACADEMIC_COLLECTION_PACKS[0].query);
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [oaOnly, setOaOnly] = useState(false);
  const [pdfOnly, setPdfOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('relevance');

  const [items, setItems] = useState<AcademicPaperItem[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [activeReposCount, setActiveReposCount] = useState(0);
  const [failedRepos, setFailedRepos] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [targetNamespace, setTargetNamespace] = useState<WikiNamespace>('artigo');
  const [targetStatus, setTargetStatus] = useState<WikiPageStatus>('published');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [citingId, setCitingId] = useState<string | null>(null);
  const [citationFormat, setCitationFormat] = useState<CitationFormat>('abnt');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  const isAccountRestricted =
    publicUser?.status === 'blocked' || publicUser?.status === 'banned';

  useEffect(() => {
    const ctrl = new AbortController();
    fetchRepoSources(ctrl.signal)
      .then((list) => setSources(list))
      .catch(() => {
        // Fallback keeps "all" active
      });
    return () => ctrl.abort();
  }, []);

  const runSearch = useCallback(
    async (opts?: {
      fresh?: boolean;
      query?: string;
      repo?: string;
      oa?: boolean;
      from?: string;
      to?: string;
    }) => {
      const q = (opts?.query !== undefined ? opts.query : activeQuery).trim();
      if (!q) return;
      const repo = opts?.repo !== undefined ? opts.repo : selectedRepo;
      const fresh = Boolean(opts?.fresh);
      const oa = opts?.oa !== undefined ? opts.oa : oaOnly;
      const fromStr = opts?.from !== undefined ? opts.from : yearFrom;
      const toStr = opts?.to !== undefined ? opts.to : yearTo;

      const parsedFrom = fromStr.trim() ? Number(fromStr.trim()) : null;
      const parsedTo = toStr.trim() ? Number(toStr.trim()) : null;

      if (fresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      setCitingId(null);

      try {
        const res = await searchAcademicRepos({
          query: q,
          repo,
          oaOnly: oa,
          yearFrom: parsedFrom && Number.isFinite(parsedFrom) ? parsedFrom : null,
          yearTo: parsedTo && Number.isFinite(parsedTo) ? parsedTo : null,
          limit: 60,
          fresh,
        });
        setItems(res.items);
        setFetchedAt(res.fetchedAt);
        setActiveReposCount(res.activeRepos);
        setFailedRepos(res.failedRepos);
        setSelectedIds(new Set());
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Erro ao consultar os repositórios científicos.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeQuery, selectedRepo, oaOnly, yearFrom, yearTo]
  );

  useEffect(() => {
    void runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRepo, activeQuery, oaOnly]);

  const visibleItems = useMemo(() => {
    let list = items;
    if (pdfOnly) {
      list = list.filter((it) => Boolean(it.pdfUrl) && isSafeAcademicUrl(it.pdfUrl));
    }
    if (yearFrom.trim()) {
      const y = Number(yearFrom.trim());
      if (Number.isFinite(y)) {
        list = list.filter((it) => it.year !== null && it.year >= y);
      }
    }
    if (yearTo.trim()) {
      const y = Number(yearTo.trim());
      if (Number.isFinite(y)) {
        list = list.filter((it) => it.year !== null && it.year <= y);
      }
    }
    if (sortMode === 'year') {
      return [...list].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    }
    if (sortMode === 'citations') {
      return [...list].sort((a, b) => b.citationCount - a.citationCount);
    }
    return list;
  }, [items, pdfOnly, yearFrom, yearTo, sortMode]);

  const existingMap = useMemo(() => {
    const map = new Map<string, WikiPage>();
    for (const item of items) {
      const found = findExistingPaperPage(item, existingPages);
      if (found) map.set(item.id, found);
    }
    return map;
  }, [items, existingPages]);

  const newVisibleItems = useMemo(
    () => visibleItems.filter((it) => !existingMap.has(it.id)),
    [visibleItems, existingMap]
  );

  const selectedNewItems = useMemo(
    () => visibleItems.filter((it) => selectedIds.has(it.id) && !existingMap.has(it.id)),
    [visibleItems, selectedIds, existingMap]
  );

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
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

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) return;
    if (q === activeQuery) {
      void runSearch({ fresh: false, query: q });
    } else {
      setActiveQuery(q);
    }
  };

  const handlePackClick = (query: string) => {
    setSearchInput(query);
    if (query === activeQuery) {
      void runSearch({ query });
    } else {
      setActiveQuery(query);
    }
  };

  const runImport = async (batch: AcademicPaperItem[]) => {
    if (isAccountRestricted) {
      setImportFeedback({
        tone: 'error',
        message: 'Sua conta está restrita e não pode importar artigos para a wiki.',
      });
      return;
    }
    if (batch.length === 0) {
      setImportFeedback({
        tone: 'warn',
        message: 'Todos os artigos exibidos já estão salvos na wiki.',
      });
      return;
    }
    setImporting(true);
    setImportFeedback(null);
    setImportProgress({ current: 0, total: batch.length, title: '' });

    try {
      const result = await importAcademicPapers({
        user,
        papers: batch,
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
          message: `${importedCount} artigo(s) importado(s), ${result.skippedCount} já existente(s) e ${result.failed.length} com erro.`,
        });
      } else {
        setImportFeedback({
          tone: 'ok',
          message:
            importedCount > 0
              ? `${importedCount} artigo(s) científico(s) importado(s) para a wiki com sucesso${
                  result.skippedCount > 0
                    ? ` (${result.skippedCount} já existente(s) ignorado(s))`
                    : ''
                }.`
              : `Nenhum artigo novo para importar (${result.skippedCount} já existente(s)).`,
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
      {/* Search Header */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 pr-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-500">
            <Library className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-xs font-semibold">Explorador Científico</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {sources.length || 14} repositórios acadêmicos abertos
            </p>
          </div>
        </div>

        <select
          aria-label="Selecionar repositório científico"
          value={selectedRepo}
          onChange={(e) => setSelectedRepo(e.target.value)}
          disabled={loading || importing}
          className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="all">Todos os repositórios ({sources.length || 14})</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} — {s.area}
            </option>
          ))}
        </select>

        <form onSubmit={handleSearchSubmit} className="flex min-w-[220px] flex-1 items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Pesquisar artigos, autores, DOI ou tema científico..."
              maxLength={120}
              className="h-8 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-8 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={loading || importing || !searchInput.trim()}
            className="h-8 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
          >
            Pesquisar
          </button>
        </form>

        <button
          type="button"
          onClick={() => void runSearch({ fresh: true })}
          disabled={loading || refreshing || importing}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {/* Collection Presets */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-4 py-1.5 dark:border-slate-800 dark:bg-slate-900/60">
        <span className="shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Coleções:
        </span>
        {ACADEMIC_COLLECTION_PACKS.map((pack) => {
          const active = activeQuery.toLowerCase() === pack.query.toLowerCase();
          return (
            <button
              key={pack.id}
              type="button"
              onClick={() => handlePackClick(pack.query)}
              title={pack.description}
              className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {pack.label}
            </button>
          );
        })}
      </div>

      {/* Filters & Batch Import Bar */}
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
              className="h-3.5 w-3.5 rounded border-slate-400 accent-indigo-600"
            />
            Selecionar novos ({newVisibleItems.length})
          </label>
          <span className="text-slate-300 dark:text-slate-700">|</span>

          <div className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
            <span>Ano:</span>
            <input
              type="number"
              min={1500}
              max={2100}
              placeholder="De"
              value={yearFrom}
              onChange={(e) => setYearFrom(e.target.value)}
              className="h-6 w-16 rounded border border-slate-300 bg-white px-1.5 text-[11px] tabular-nums outline-none dark:border-slate-700 dark:bg-slate-800"
            />
            <span>–</span>
            <input
              type="number"
              min={1500}
              max={2100}
              placeholder="Até"
              value={yearTo}
              onChange={(e) => setYearTo(e.target.value)}
              className="h-6 w-16 rounded border border-slate-300 bg-white px-1.5 text-[11px] tabular-nums outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={oaOnly}
              onChange={(e) => setOaOnly(e.target.checked)}
              className="h-3 w-3 accent-emerald-600"
            />
            Acesso aberto
          </label>

          <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={pdfOnly}
              onChange={(e) => setPdfOnly(e.target.checked)}
              className="h-3 w-3 accent-indigo-600"
            />
            Com PDF
          </label>

          <select
            aria-label="Ordenação"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="h-6 rounded border border-slate-300 bg-white px-1.5 text-[11px] outline-none dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="relevance">Relevância</option>
            <option value="year">Mais recentes</option>
            <option value="citations">Mais citados</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
                {opt.label}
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
              <option value="published">Publicar</option>
              <option value="draft">Rascunho</option>
            </select>
          )}
          {selectedNewItems.length > 0 && (
            <button
              type="button"
              onClick={() => void runImport(selectedNewItems)}
              disabled={importing || isAccountRestricted}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Importar ({selectedNewItems.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void runImport(newVisibleItems)}
            disabled={importing || newVisibleItems.length === 0 || isAccountRestricted}
            className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {importing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Importar todos ({newVisibleItems.length})
          </button>
        </div>
      </div>

      {/* Progress / Feedback */}
      {importing && importProgress && (
        <div className="border-b border-indigo-200 bg-indigo-50 px-4 py-2 text-xs text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-100">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-medium">
              Importando {importProgress.current}/{importProgress.total}: {importProgress.title}
            </span>
            <span className="shrink-0 tabular-nums">
              {Math.round((importProgress.current / Math.max(1, importProgress.total)) * 100)}%
            </span>
          </div>
          <progress
            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full accent-indigo-600"
            value={importProgress.current}
            max={Math.max(1, importProgress.total)}
          />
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

      {/* Results List */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
            <p className="text-xs">Consultando repositórios científicos em paralelo...</p>
          </div>
        ) : error ? (
          <div className="mx-auto mt-10 max-w-md rounded-xl border border-rose-200 bg-rose-50 p-5 text-center text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="mx-auto mb-2 h-6 w-6" />
            <p className="text-sm font-semibold">Erro na consulta aos repositórios</p>
            <p className="mt-1 text-xs opacity-90">{error}</p>
            <button
              type="button"
              onClick={() => void runSearch({ fresh: true })}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </button>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2 text-slate-500">
            <Library className="h-7 w-7 opacity-40" />
            <p className="text-xs font-medium">Nenhum artigo encontrado com os filtros atuais.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {visibleItems.map((paper) => {
              const existingPage = existingMap.get(paper.id);
              const isSelected = selectedIds.has(paper.id);
              const isExpanded = expandedIds.has(paper.id);
              const isCiting = citingId === paper.id;
              const citations = isCiting ? generatePaperCitations(paper) : null;
              const authorsLabel =
                paper.authors.length > 0
                  ? paper.authors.slice(0, 4).join(', ') +
                    (paper.authors.length > 4 ? ` +${paper.authors.length - 4}` : '')
                  : 'Autoria institucional';

              return (
                <article
                  key={paper.id}
                  className={`p-3.5 transition-colors ${
                    existingPage
                      ? 'bg-slate-50/70 dark:bg-slate-900/40'
                      : isSelected
                        ? 'bg-indigo-50/60 dark:bg-indigo-950/20'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/35'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="pt-1">
                      {existingPage ? (
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-500"
                          aria-label="Já na wiki"
                        />
                      ) : (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleItem(paper.id)}
                          disabled={importing}
                          aria-label={`Selecionar artigo ${paper.title}`}
                          className="h-3.5 w-3.5 rounded border-slate-400 accent-indigo-600"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {paper.repoName}
                        </span>
                        <span>·</span>
                        <span>{paper.area}</span>
                        {paper.year && (
                          <>
                            <span>·</span>
                            <span className="tabular-nums">{paper.year}</span>
                          </>
                        )}
                        {paper.openAccess && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-emerald-600 dark:text-emerald-400">
                              Acesso Aberto
                            </span>
                          </>
                        )}
                        {paper.citationCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="tabular-nums">{paper.citationCount} citações</span>
                          </>
                        )}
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
                        {paper.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        {authorsLabel} — <span className="italic">{paper.venue}</span>
                      </p>

                      {paper.abstract && (
                        <p
                          className={`mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 ${
                            isExpanded ? '' : 'line-clamp-2'
                          }`}
                        >
                          {paper.abstract}
                        </p>
                      )}

                      {isExpanded && (
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>Idioma: {paper.language}</span>
                          {paper.doi && (
                            <button
                              type="button"
                              onClick={() => void handleCopyText(paper.doi, `doi-${paper.id}`)}
                              className="inline-flex items-center gap-1 font-mono hover:text-indigo-500"
                            >
                              DOI: {paper.doi}
                              {copiedKey === `doi-${paper.id}` ? (
                                <Check className="h-3 w-3 text-emerald-500" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          )}
                          {paper.subjects.length > 0 && (
                            <span>Assuntos: {paper.subjects.join(', ')}</span>
                          )}
                        </div>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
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
                            onClick={() => void runImport([paper])}
                            disabled={importing || isAccountRestricted}
                            className="inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
                          >
                            <Download className="h-3 w-3" />
                            Importar para wiki
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setCitingId(isCiting ? null : paper.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Quote className="h-3 w-3" />
                          Citar
                        </button>

                        {paper.abstract && paper.abstract.length > 150 && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(paper.id)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3 w-3" />
                                Recolher
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3 w-3" />
                                Detalhes
                              </>
                            )}
                          </button>
                        )}

                        {isSafeAcademicUrl(paper.landingUrl) && (
                          <a
                            href={paper.landingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Fonte
                          </a>
                        )}

                        {paper.pdfUrl && isSafeAcademicUrl(paper.pdfUrl) && (
                          <a
                            href={paper.pdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                          >
                            <FileText className="h-3 w-3" />
                            PDF
                          </a>
                        )}
                      </div>

                      {isCiting && citations && (
                        <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950">
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1">
                              {(Object.keys(CITATION_LABELS) as CitationFormat[]).map((fmt) => (
                                <button
                                  key={fmt}
                                  type="button"
                                  onClick={() => setCitationFormat(fmt)}
                                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                                    citationFormat === fmt
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300'
                                  }`}
                                >
                                  {CITATION_LABELS[fmt]}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText(
                                  citations[citationFormat],
                                  `cit-${paper.id}-${citationFormat}`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                            >
                              {copiedKey === `cit-${paper.id}-${citationFormat}` ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  Copiada
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copiar
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
                            {citations[citationFormat]}
                          </pre>
                        </div>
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
          {visibleItems.length} artigo(s) · {activeReposCount} repositório(s) ativo(s) · atualizado às {formattedUpdatedAt}
        </span>
        {failedRepos.length > 0 && (
          <span className="truncate text-amber-600 dark:text-amber-400">
            Temporariamente indisponíveis: {failedRepos.join(', ')}
          </span>
        )}
      </div>
    </div>
  );
}
