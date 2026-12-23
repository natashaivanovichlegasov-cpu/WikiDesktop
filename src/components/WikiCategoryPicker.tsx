import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { WikiPage } from '../types/wiki';
import { BLUEPRINT_LIMITS } from '../lib/validation';
import {
  ADMIN_ROOT_WIKI_CATEGORY_COUNT,
  ADMIN_SUB_WIKI_CATEGORY_COUNT,
  buildWikiCategoryTree,
  collectWikiCategories,
  getWikiCategoryBadgeClass,
  isAdminOnlyWikiCategory,
  normalizeWikiCategoryName,
  PUBLIC_ROOT_WIKI_CATEGORY_COUNT,
  ROOT_WIKI_CATEGORY_COUNT,
  sanitizeWikiCategories,
  SUB_WIKI_CATEGORY_COUNT,
} from '../lib/wikiCategories';

interface WikiCategoryPickerProps {
  value: string[];
  onChange: (next: string[]) => void;
  allPages?: WikiPage[];
  label?: string;
  compact?: boolean;
  disabled?: boolean;
  /** When true (Admin or Bureaucrat), shows and permits selecting admin-exclusive categories. */
  canManageAdmin?: boolean;
}

type ScopeFilter = 'all' | 'public' | 'admin';

export function WikiCategoryPicker({
  value,
  onChange,
  allPages = [],
  label = 'Categorias e Subcategorias Wiki',
  compact = false,
  disabled = false,
  canManageAdmin = false,
}: WikiCategoryPickerProps) {
  const [input, setInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(!compact);
  const [expandedRoot, setExpandedRoot] = useState<string | null>(null);
  const [expandedSub, setExpandedSub] = useState<string | null>(null);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [guardError, setGuardError] = useState<string | null>(null);

  const selected = useMemo(() => sanitizeWikiCategories(value), [value]);
  const selectedLower = useMemo(
    () => new Set(selected.map((c) => c.toLowerCase())),
    [selected]
  );

  const tree = useMemo(
    () => buildWikiCategoryTree(allPages, true, canManageAdmin),
    [allPages, canManageAdmin]
  );
  const flatOptions = useMemo(
    () => collectWikiCategories(allPages, true, canManageAdmin),
    [allPages, canManageAdmin]
  );

  const visibleTree = useMemo(() => {
    if (!canManageAdmin || scopeFilter === 'all') return tree;
    return tree.filter((node) =>
      scopeFilter === 'admin' ? node.adminOnly : !node.adminOnly
    );
  }, [tree, canManageAdmin, scopeFilter]);

  const query = input.trim().toLowerCase();
  const filteredFlat = useMemo(() => {
    if (!query) return [];
    return flatOptions.filter((opt) => {
      if (canManageAdmin && scopeFilter === 'admin' && !opt.adminOnly) return false;
      if (canManageAdmin && scopeFilter === 'public' && opt.adminOnly) return false;
      return (
        opt.name.toLowerCase().includes(query) ||
        opt.segment.toLowerCase().includes(query) ||
        opt.description.toLowerCase().includes(query)
      );
    });
  }, [flatOptions, query, canManageAdmin, scopeFilter]);

  const activeExpandedNode = useMemo(
    () =>
      expandedRoot
        ? visibleTree.find(
            (node) => node.name.toLowerCase() === expandedRoot.toLowerCase()
          ) ?? null
        : null,
    [visibleTree, expandedRoot]
  );

  const activeExpandedSubNode = useMemo(
    () =>
      activeExpandedNode && expandedSub
        ? activeExpandedNode.children.find(
            (sub) => sub.name.toLowerCase() === expandedSub.toLowerCase()
          ) ?? null
        : null,
    [activeExpandedNode, expandedSub]
  );

  const atLimit = selected.length >= BLUEPRINT_LIMITS.categoriesMax;

  const toggleCategory = (catName: string) => {
    if (disabled) return;
    setGuardError(null);
    const clean = normalizeWikiCategoryName(catName);
    if (!clean) return;
    const isAdminCat = isAdminOnlyWikiCategory(clean);
    if (isAdminCat && !canManageAdmin) {
      setGuardError(
        'Categorias administrativas são de uso exclusivo da Administração e Burocracia.'
      );
      return;
    }
    const lower = clean.toLowerCase();
    if (selectedLower.has(lower)) {
      onChange(selected.filter((c) => c.toLowerCase() !== lower));
      return;
    }
    if (atLimit) return;
    onChange(sanitizeWikiCategories([...selected, clean]));
  };

  const handleAddCustom = () => {
    if (disabled || atLimit) return;
    setGuardError(null);
    const clean = normalizeWikiCategoryName(input);
    if (!clean) return;
    if (isAdminOnlyWikiCategory(clean) && !canManageAdmin) {
      setGuardError(
        `A categoria "${clean}" é de uso exclusivo da Administração e Burocracia.`
      );
      return;
    }
    if (!selectedLower.has(clean.toLowerCase())) {
      onChange(sanitizeWikiCategories([...selected, clean]));
    }
    setInput('');
  };

  const toggleExpandRoot = (rootName: string) => {
    setExpandedSub(null);
    setExpandedRoot((cur) =>
      cur && cur.toLowerCase() === rootName.toLowerCase() ? null : rootName
    );
  };

  const toggleExpandSub = (subName: string) => {
    setExpandedSub((cur) =>
      cur && cur.toLowerCase() === subName.toLowerCase() ? null : subName
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <Folder className="h-3.5 w-3.5 text-amber-500" />
          {label}
        </span>
        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            {selected.length}/{BLUEPRINT_LIMITS.categoriesMax}
          </span>
          {compact && (
            <button
              type="button"
              onClick={() => setShowSuggestions((s) => !s)}
              className="font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              {showSuggestions ? 'Ocultar lista' : 'Explorar'}
            </button>
          )}
        </div>
      </div>

      {/* Selected categories & subcategories */}
      {selected.length > 0 ? (
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {selected.map((cat) => {
            const adminCat = isAdminOnlyWikiCategory(cat);
            const lockedForUser = adminCat && !canManageAdmin;
            return (
              <span
                key={cat}
                title={
                  adminCat
                    ? 'Categoria exclusiva da Administração e Burocracia'
                    : undefined
                }
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${getWikiCategoryBadgeClass(cat)}`}
              >
                {adminCat && <ShieldAlert className="h-3 w-3 shrink-0" />}
                <span className="max-w-[220px] truncate">{cat}</span>
                {!disabled && !lockedForUser && (
                  <button
                    type="button"
                    title={`Remover ${cat}`}
                    onClick={() => toggleCategory(cat)}
                    className="rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      ) : (
        <p className="mb-2.5 text-[11px] text-slate-500 dark:text-slate-400">
          Nenhuma categoria selecionada (aparecerá em &ldquo;Sem categoria&rdquo; no Navegador).
        </p>
      )}

      {/* Search / custom hierarchical category input */}
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={input}
          disabled={disabled || atLimit}
          maxLength={BLUEPRINT_LIMITS.tagItemMax}
          onChange={(e) => {
            setInput(e.target.value);
            if (guardError) setGuardError(null);
            if (!showSuggestions) setShowSuggestions(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustom();
            }
          }}
          placeholder={
            atLimit
              ? 'Limite máximo de 8 categorias atingido'
              : canManageAdmin
                ? 'Buscar ou criar (ex.: Administração/Verificação de Contas)...'
                : 'Buscar categoria/subcategoria ou criar (ex.: Ciência/Física)...'
          }
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <button
          type="button"
          disabled={disabled || atLimit || !normalizeWikiCategoryName(input)}
          onClick={handleAddCustom}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-45"
        >
          <Plus className="h-3.5 w-3.5" />
          Adicionar
        </button>
      </div>

      {guardError && (
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          {guardError}
        </p>
      )}

      {/* Hierarchical browser OR search results */}
      {showSuggestions && (
        <div className="mt-2.5 space-y-2 pt-0.5">
          {canManageAdmin && (
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: `Todas (${ROOT_WIKI_CATEGORY_COUNT})` },
                  { id: 'public', label: `Públicas (${PUBLIC_ROOT_WIKI_CATEGORY_COUNT})` },
                  {
                    id: 'admin',
                    label: `Exclusivas Admin (${ADMIN_ROOT_WIKI_CATEGORY_COUNT})`,
                  },
                ] as const
              ).map((tab) => {
                const active = scopeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setScopeFilter(tab.id);
                      setExpandedRoot(null);
                      setExpandedSub(null);
                    }}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                      active
                        ? tab.id === 'admin'
                          ? 'border-rose-500 bg-rose-600 text-white'
                          : 'border-sky-500 bg-sky-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {tab.id === 'admin' && <ShieldAlert className="h-3 w-3" />}
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {query ? (
            <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
              {filteredFlat.slice(0, 80).map((opt) => {
                const active = selectedLower.has(opt.name.toLowerCase());
                return (
                  <button
                    key={opt.name}
                    type="button"
                    disabled={disabled || (!active && atLimit)}
                    title={opt.description}
                    onClick={() => toggleCategory(opt.name)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors disabled:opacity-40 ${
                      active
                        ? 'border-sky-500 bg-sky-600 font-medium text-white'
                        : opt.adminOnly
                          ? 'border-rose-300 bg-rose-50 text-rose-800 hover:border-rose-400 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-sky-500 dark:hover:text-sky-300'
                    }`}
                  >
                    {opt.adminOnly && <ShieldAlert className="h-3 w-3 shrink-0" />}
                    <span className="max-w-[220px] truncate">{opt.name}</span>
                    {opt.totalCount > 0 && (
                      <span
                        className={`font-mono-wiki text-[10px] tabular-nums ${
                          active ? 'text-sky-100' : 'text-slate-400'
                        }`}
                      >
                        {opt.totalCount}
                      </span>
                    )}
                  </button>
                );
              })}
              {filteredFlat.length > 80 && (
                <span className="w-full pt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                  Mostrando 80 de {filteredFlat.length} resultados — refine a busca para filtrar.
                </span>
              )}
              {filteredFlat.length === 0 && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pressione Enter ou clique em Adicionar para criar &ldquo;
                  {normalizeWikiCategoryName(input)}&rdquo;.
                </span>
              )}
            </div>
          ) : (
            <>
              <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                {visibleTree.map((root) => {
                  const active = selectedLower.has(root.name.toLowerCase());
                  const hasChildren = root.children.length > 0;
                  const isExpanded =
                    expandedRoot?.toLowerCase() === root.name.toLowerCase();
                  return (
                    <div
                      key={root.name}
                      className={`inline-flex items-center overflow-hidden rounded-md border transition-colors ${
                        active
                          ? 'border-sky-500 bg-sky-600 text-white'
                          : isExpanded
                            ? root.adminOnly
                              ? 'border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-500/60 dark:bg-rose-500/20 dark:text-rose-200'
                              : 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-500/60 dark:bg-amber-500/15 dark:text-amber-200'
                            : root.adminOnly
                              ? 'border-rose-300 bg-rose-50/70 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300'
                              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={disabled || (!active && atLimit)}
                        title={root.description}
                        onClick={() => toggleCategory(root.name)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] hover:opacity-90 disabled:opacity-40"
                      >
                        {root.adminOnly && (
                          <ShieldAlert className="h-3 w-3 shrink-0" />
                        )}
                        <span className="max-w-[160px] truncate">{root.name}</span>
                        {root.totalCount > 0 && (
                          <span
                            className={`font-mono-wiki text-[10px] tabular-nums ${
                              active ? 'text-sky-100' : 'text-slate-400'
                            }`}
                          >
                            {root.totalCount}
                          </span>
                        )}
                      </button>
                      {hasChildren && (
                        <button
                          type="button"
                          onClick={() => toggleExpandRoot(root.name)}
                          title={`Ver ${root.children.length} subcategorias de ${root.name}`}
                          className={`inline-flex items-center border-l px-1 py-0.5 text-[10px] transition-colors ${
                            active
                              ? 'border-sky-400/60 text-sky-100 hover:bg-sky-700'
                              : 'border-current/15 opacity-75 hover:opacity-100'
                          }`}
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3 w-3" />
                          ) : (
                            <ChevronRight className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {activeExpandedNode && activeExpandedNode.children.length > 0 && (
                <div
                  className={`rounded-lg border p-2 ${
                    activeExpandedNode.adminOnly
                      ? 'border-rose-200 bg-rose-50/40 dark:border-rose-500/30 dark:bg-rose-950/20'
                      : 'border-amber-200/80 bg-white/80 dark:border-amber-500/25 dark:bg-slate-950/70'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                      {activeExpandedNode.adminOnly ? (
                        <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                      ) : (
                        <FolderOpen className="h-3.5 w-3.5 text-amber-500" />
                      )}
                      Subcategorias de {activeExpandedNode.name}
                      {activeExpandedNode.adminOnly && (
                        <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                          (Exclusivo Admin)
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedRoot(null)}
                      className="text-[10px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      Fechar
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeExpandedNode.children.map((sub) => {
                      const active = selectedLower.has(sub.name.toLowerCase());
                      const hasLevel3 = sub.children.length > 0;
                      const isSubExpanded =
                        expandedSub?.toLowerCase() === sub.name.toLowerCase();
                      return (
                        <div
                          key={sub.name}
                          className={`inline-flex items-center overflow-hidden rounded-md border transition-colors ${
                            active
                              ? 'border-sky-500 bg-sky-600 text-white'
                              : isSubExpanded
                                ? 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-500/60 dark:bg-amber-500/15 dark:text-amber-200'
                                : sub.badgeClass
                          }`}
                        >
                          <button
                            type="button"
                            disabled={disabled || (!active && atLimit)}
                            title={sub.description}
                            onClick={() => toggleCategory(sub.name)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] hover:opacity-90 disabled:opacity-40"
                          >
                            <span className="max-w-[180px] truncate">{sub.segment}</span>
                            {sub.totalCount > 0 && (
                              <span
                                className={`font-mono-wiki text-[10px] tabular-nums ${
                                  active ? 'text-sky-100' : 'opacity-70'
                                }`}
                              >
                                {sub.totalCount}
                              </span>
                            )}
                          </button>
                          {hasLevel3 && (
                            <button
                              type="button"
                              onClick={() => toggleExpandSub(sub.name)}
                              title={`Ver ${sub.children.length} subcategorias de ${sub.segment}`}
                              className={`inline-flex items-center border-l px-1 py-0.5 text-[10px] transition-colors ${
                                active
                                  ? 'border-sky-400/60 text-sky-100 hover:bg-sky-700'
                                  : 'border-current/15 opacity-75 hover:opacity-100'
                              }`}
                            >
                              {isSubExpanded ? (
                                <ChevronDown className="h-3 w-3" />
                              ) : (
                                <ChevronRight className="h-3 w-3" />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {activeExpandedSubNode && activeExpandedSubNode.children.length > 0 && (
                    <div className="mt-2 rounded-lg border border-slate-200/80 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          {activeExpandedNode.name} / {activeExpandedSubNode.segment}
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedSub(null)}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          Fechar
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeExpandedSubNode.children.map((leaf) => {
                          const active = selectedLower.has(leaf.name.toLowerCase());
                          return (
                            <button
                              key={leaf.name}
                              type="button"
                              disabled={disabled || (!active && atLimit)}
                              title={leaf.description}
                              onClick={() => toggleCategory(leaf.name)}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors disabled:opacity-40 ${
                                active
                                  ? 'border-sky-500 bg-sky-600 font-medium text-white'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-sky-500 dark:hover:text-sky-300'
                              }`}
                            >
                              <span className="max-w-[180px] truncate">{leaf.segment}</span>
                              {leaf.totalCount > 0 && (
                                <span
                                  className={`font-mono-wiki text-[10px] tabular-nums ${
                                    active ? 'text-sky-100' : 'text-slate-400'
                                  }`}
                                >
                                  {leaf.totalCount}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                <span>
                  Clique na seta ao lado de uma categoria para ver suas subcategorias ou digite para buscar.
                </span>
                <span className="tabular-nums font-medium">
                  {canManageAdmin
                    ? `${ROOT_WIKI_CATEGORY_COUNT} categorias · ${SUB_WIKI_CATEGORY_COUNT} sub (${ADMIN_ROOT_WIKI_CATEGORY_COUNT} admin · ${ADMIN_SUB_WIKI_CATEGORY_COUNT} sub)`
                    : `${PUBLIC_ROOT_WIKI_CATEGORY_COUNT} categorias · ${SUB_WIKI_CATEGORY_COUNT - ADMIN_SUB_WIKI_CATEGORY_COUNT} subcategorias`}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
