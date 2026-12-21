import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { RecentChange, WikiPage } from '../../types/wiki';
import { NAMESPACE_LABELS, STATUS_LABELS } from '../../lib/wikitext';
import {
  batchPatrolRecentChanges,
  batchVerifyPages,
  getPageVerificationState,
  setPageVerification,
  setRecentChangePatrolled,
  VERIFICATION_STATE_LABELS,
} from '../../services/verificationService';

interface VerificationManagerPanelProps {
  user: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  pages: WikiPage[];
  recentChanges: RecentChange[];
  onOpenPage?: (pageId: string, initialTab?: 'read' | 'history') => void;
  onFlash: (kind: 'ok' | 'err', text: string) => void;
  onLogsChanged: () => Promise<void>;
}

const ACTION_LABELS: Record<RecentChange['action'], string> = {
  create: 'Criação',
  edit: 'Edição',
  comment: 'Discussão',
  vote: 'Voto',
  status: 'Estado',
};

function formatDateShort(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return ts.toDate().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function VerificationManagerPanel({
  user,
  actorName,
  actorRole,
  pages,
  recentChanges,
  onOpenPage,
  onFlash,
  onLogsChanged,
}: VerificationManagerPanelProps) {
  const [subTab, setSubTab] = useState<'changes' | 'pages'>('changes');
  const [changeFilter, setChangeFilter] = useState<'all' | 'pending' | 'patrolled'>('pending');
  const [pageFilter, setPageFilter] = useState<'all' | 'unverified' | 'modified' | 'verified'>(
    'all'
  );
  const [search, setSearch] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);

  const stats = useMemo(() => {
    let verified = 0;
    let modified = 0;
    let unverified = 0;
    for (const p of pages) {
      const st = getPageVerificationState(p);
      if (st === 'verified') verified += 1;
      else if (st === 'modified') modified += 1;
      else unverified += 1;
    }
    const patrolled = recentChanges.filter((c) => Boolean(c.patrolled)).length;
    const pendingChanges = recentChanges.length - patrolled;
    return {
      totalPages: pages.length,
      verified,
      modified,
      unverified,
      patrolled,
      pendingChanges,
    };
  }, [pages, recentChanges]);

  const filteredChanges = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recentChanges.filter((ch) => {
      if (changeFilter === 'pending' && ch.patrolled) return false;
      if (changeFilter === 'patrolled' && !ch.patrolled) return false;
      if (!q) return true;
      return (
        ch.pageTitle.toLowerCase().includes(q) ||
        ch.pageSlug.toLowerCase().includes(q) ||
        ch.editorName.toLowerCase().includes(q) ||
        ch.summary.toLowerCase().includes(q)
      );
    });
  }, [recentChanges, changeFilter, search]);

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pages.filter((p) => {
      const st = getPageVerificationState(p);
      if (pageFilter !== 'all' && st !== pageFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.lastEditorName.toLowerCase().includes(q) ||
        (p.verificationNote || '').toLowerCase().includes(q)
      );
    });
  }, [pages, pageFilter, search]);

  const pendingVisibleChangesCount = useMemo(
    () => filteredChanges.filter((c) => !c.patrolled).length,
    [filteredChanges]
  );

  const unverifiedVisiblePagesCount = useMemo(
    () => filteredPages.filter((p) => getPageVerificationState(p) !== 'verified').length,
    [filteredPages]
  );

  const handleToggleChange = async (change: RecentChange, patrolled: boolean) => {
    setBusyId(change.id);
    try {
      await setRecentChangePatrolled({
        actor: user,
        actorName,
        actorRole,
        change,
        patrolled,
      });
      await onLogsChanged();
      onFlash(
        'ok',
        patrolled
          ? `Alteração em "${change.pageTitle}" marcada como patrulhada.`
          : `Patrulha desfeita em "${change.pageTitle}".`
      );
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error ? err.message : 'Falha ao atualizar status da alteração.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchPatrol = async () => {
    setBatchBusy(true);
    try {
      const count = await batchPatrolRecentChanges({
        actor: user,
        actorName,
        actorRole,
        changes: filteredChanges,
      });
      await onLogsChanged();
      onFlash(
        'ok',
        count > 0
          ? `${count} alteração(ões) marcada(s) como patrulhada(s).`
          : 'Nenhuma alteração pendente na lista.'
      );
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error ? err.message : 'Falha ao patrulhar em lote.'
      );
    } finally {
      setBatchBusy(false);
    }
  };

  const handleTogglePage = async (page: WikiPage, verified: boolean) => {
    setBusyId(page.id);
    try {
      await setPageVerification({
        actor: user,
        actorName,
        actorRole,
        page,
        verified,
        note: verified ? verifyNote : '',
      });
      await onLogsChanged();
      onFlash(
        'ok',
        verified
          ? `Página "${page.title}" verificada com sucesso.`
          : `Verificação revogada para "${page.title}".`
      );
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error ? err.message : 'Falha ao atualizar verificação da página.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchVerify = async () => {
    setBatchBusy(true);
    try {
      const count = await batchVerifyPages({
        actor: user,
        actorName,
        actorRole,
        pages: filteredPages,
        note: verifyNote,
      });
      await onLogsChanged();
      onFlash(
        'ok',
        count > 0
          ? `${count} página(s) verificada(s) em lote.`
          : 'Todas as páginas visíveis já estão verificadas.'
      );
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error ? err.message : 'Falha ao verificar páginas em lote.'
      );
    } finally {
      setBatchBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Metrics Strip */}
      <div className="grid shrink-0 grid-cols-2 divide-x divide-y divide-slate-200 border-b border-slate-200 bg-slate-50/90 text-center sm:grid-cols-5 sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="px-3 py-2">
          <p className="font-mono-wiki text-sm font-semibold text-amber-600 tabular-nums dark:text-amber-400">
            {stats.pendingChanges}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Alterações Pendentes
          </p>
        </div>
        <div className="px-3 py-2">
          <p className="font-mono-wiki text-sm font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
            {stats.patrolled}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Alterações Patrulhadas
          </p>
        </div>
        <div className="px-3 py-2">
          <p className="font-mono-wiki text-sm font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
            {stats.verified}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Páginas Verificadas
          </p>
        </div>
        <div className="px-3 py-2">
          <p className="font-mono-wiki text-sm font-semibold text-orange-600 tabular-nums dark:text-orange-400">
            {stats.modified}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Alteradas Pós-Verif.
          </p>
        </div>
        <div className="col-span-2 px-3 py-2 sm:col-span-1">
          <p className="font-mono-wiki text-sm font-semibold text-slate-700 tabular-nums dark:text-slate-200">
            {stats.unverified}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Páginas Pendentes
          </p>
        </div>
      </div>

      {/* Sub-navigation + Controls */}
      <div className="shrink-0 space-y-2.5 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-950/60">
            <button
              type="button"
              onClick={() => setSubTab('changes')}
              className={`rounded-md px-3 py-1 text-xs font-medium tabular-nums transition-colors ${
                subTab === 'changes'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Alterações Recentes ({recentChanges.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('pages')}
              className={`rounded-md px-3 py-1 text-xs font-medium tabular-nums transition-colors ${
                subTab === 'pages'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Páginas do Acervo ({pages.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {subTab === 'changes' && pendingVisibleChangesCount > 0 && (
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => void handleBatchPatrol()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {batchBusy
                  ? 'Patrulhando...'
                  : `Patrulhar pendentes (${Math.min(pendingVisibleChangesCount, 25)})`}
              </button>
            )}
            {subTab === 'pages' && unverifiedVisiblePagesCount > 0 && (
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => void handleBatchVerify()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {batchBusy
                  ? 'Verificando...'
                  : `Verificar pendentes (${Math.min(unverifiedVisiblePagesCount, 25)})`}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                subTab === 'changes'
                  ? 'Buscar por título, editor ou resumo...'
                  : 'Buscar por título, slug ou editor...'
              }
              className="min-w-0 flex-1 bg-transparent text-xs focus:outline-none"
            />
          </div>

          {subTab === 'pages' && (
            <input
              type="text"
              value={verifyNote}
              onChange={(e) => setVerifyNote(e.target.value)}
              maxLength={240}
              placeholder="Nota opcional (ex.: Fontes conferidas)"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:w-64 dark:border-slate-700 dark:bg-slate-900"
            />
          )}

          {subTab === 'changes' ? (
            <div className="flex gap-1">
              {(
                [
                  ['pending', 'Pendentes'],
                  ['patrolled', 'Patrulhadas'],
                  ['all', 'Todas'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setChangeFilter(id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                    changeFilter === id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['all', 'Todas'],
                  ['unverified', 'Pendentes'],
                  ['modified', 'Alteradas'],
                  ['verified', 'Verificadas'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPageFilter(id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                    pageFilter === id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tables */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {subTab === 'changes' ? (
          filteredChanges.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <CheckCircle2 className="h-7 w-7 opacity-40" />
              Nenhuma alteração recente neste filtro.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-100/95 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2">Alteração / Página</th>
                    <th className="hidden px-3 py-2 sm:table-cell">Tipo / Editor</th>
                    <th className="px-3 py-2">Situação</th>
                    <th className="px-3 py-2">Data</th>
                    <th className="px-4 py-2 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                  {filteredChanges.map((ch) => {
                    const busy = busyId === ch.id;
                    return (
                      <tr
                        key={ch.id}
                        className="hover:bg-slate-100/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-2.5">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {ch.pageTitle}
                          </p>
                          <p className="max-w-[320px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {ch.summary}
                          </p>
                        </td>
                        <td className="hidden px-3 py-2.5 sm:table-cell">
                          <p className="text-slate-700 dark:text-slate-200">
                            {ACTION_LABELS[ch.action]} · {ch.namespace}:
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            por {ch.editorName}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {ch.patrolled ? (
                            <div>
                              <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Patrulhada
                              </span>
                              {ch.patrolledByName && (
                                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                  por {ch.patrolledByName}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                              <Clock className="h-3.5 w-3.5" />
                              Pendente
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono-wiki text-[11px] whitespace-nowrap text-slate-500 tabular-nums">
                          {formatDateShort(ch.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {onOpenPage && (
                              <button
                                type="button"
                                title="Abrir histórico da página"
                                onClick={() => onOpenPage(ch.pageId, 'history')}
                                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleChange(ch, !ch.patrolled)}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium disabled:opacity-50 ${
                                ch.patrolled
                                  ? 'border border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
                              }`}
                            >
                              {ch.patrolled ? (
                                <>
                                  <RotateCcw className="h-3 w-3" />
                                  Reabrir
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3 w-3" />
                                  Patrulhar
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : filteredPages.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-7 w-7 opacity-40" />
            Nenhuma página encontrada neste filtro.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-100/95 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2">Página</th>
                  <th className="hidden px-3 py-2 sm:table-cell">Namespace / Rev.</th>
                  <th className="px-3 py-2">Verificação</th>
                  <th className="px-4 py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {filteredPages.map((page) => {
                  const st = getPageVerificationState(page);
                  const busy = busyId === page.id;
                  return (
                    <tr
                      key={page.id}
                      className="hover:bg-slate-100/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {page.title}
                        </p>
                        <p className="font-mono-wiki text-[10px] text-slate-500 dark:text-slate-400">
                          {page.slug} · por {page.lastEditorName}
                        </p>
                      </td>
                      <td className="hidden px-3 py-2.5 sm:table-cell">
                        <p className="text-slate-700 dark:text-slate-300">
                          {NAMESPACE_LABELS[page.namespace]} · {STATUS_LABELS[page.status]}
                        </p>
                        <p className="text-[10px] text-slate-500 tabular-nums">
                          Rev. {page.revisionCount} · {formatDateShort(page.updatedAt)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        {st === 'verified' ? (
                          <div>
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              {VERIFICATION_STATE_LABELS[st]}
                            </span>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">
                              {page.verifiedByName || 'Curadoria'} ·{' '}
                              {formatDateShort(page.verifiedAt)}
                            </p>
                            {page.verificationNote && (
                              <p className="max-w-[200px] truncate text-[10px] text-slate-500 italic">
                                {page.verificationNote}
                              </p>
                            )}
                          </div>
                        ) : st === 'modified' ? (
                          <div>
                            <span className="inline-flex items-center gap-1 font-medium text-orange-600 dark:text-orange-400">
                              <ShieldAlert className="h-3.5 w-3.5" />
                              {VERIFICATION_STATE_LABELS[st]}
                            </span>
                            <p className="text-[10px] text-slate-500">
                              Última verif.: {formatDateShort(page.verifiedAt)}
                            </p>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400">
                            <Clock className="h-3.5 w-3.5" />
                            {VERIFICATION_STATE_LABELS[st]}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {onOpenPage && (
                            <button
                              type="button"
                              title="Abrir página para revisão"
                              onClick={() => onOpenPage(page.id, 'read')}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          )}
                          {st !== 'verified' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTogglePage(page, true)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <ShieldCheck className="h-3 w-3" />
                              {st === 'modified' ? 'Reverificar' : 'Verificar'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTogglePage(page, false)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Revogar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
