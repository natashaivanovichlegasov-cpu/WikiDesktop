import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bot,
  Plus,
  Search,
  Play,
  Save,
  Trash2,
  Pause,
  CheckCircle2,
  PowerOff,
  Download,
  PackagePlus,
} from 'lucide-react';
import type {
  BotCategory,
  BotStatus,
  WikiBot,
  WikiNamespace,
  WikiPage,
} from '../../types/wiki';
import { NAMESPACE_LABELS } from '../../lib/wikitext';
import {
  BOT_CATEGORY_LABELS,
  BOT_STATUS_LABELS,
  DEFAULT_BOTS_SEED,
  deleteBot,
  executeBotCycle,
  installMissingDefaultBots,
  saveBot,
  seedDefaultBotsIfMissing,
  type BotRunReport,
} from '../../services/governanceService';

interface BotsManagerPanelProps {
  user: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  bots: WikiBot[];
  pages: WikiPage[];
  onFlash: (kind: 'ok' | 'err', text: string) => void;
  onLogsChanged: () => Promise<void>;
}

const ALL_NAMESPACES: WikiNamespace[] = [
  'artigo',
  'arquivo',
  'lore',
  'guia',
  'sistema',
  'rascunho',
];

function botStatusClass(status: BotStatus): string {
  if (status === 'active') return 'text-emerald-600 dark:text-emerald-400';
  if (status === 'paused') return 'text-amber-600 dark:text-amber-400';
  return 'text-slate-500 dark:text-slate-400';
}

export function BotsManagerPanel({
  user,
  actorName,
  actorRole,
  bots,
  pages,
  onFlash,
  onLogsChanged,
}: BotsManagerPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BotStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(bots[0]?.botId ?? null);
  const [isCreating, setIsCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runningBotId, setRunningBotId] = useState<string | null>(null);
  const [installingPack, setInstallingPack] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lastReport, setLastReport] = useState<BotRunReport | null>(null);

  const selectedBot = useMemo(
    () => (isCreating ? null : bots.find((b) => b.botId === selectedId) ?? bots[0] ?? null),
    [bots, selectedId, isCreating]
  );

  const [botId, setBotId] = useState('');
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [category, setCategory] = useState<BotCategory>('linkagem');
  const [status, setStatus] = useState<BotStatus>('active');
  const [description, setDescription] = useState('');
  const [rateLimitPerMin, setRateLimitPerMin] = useState(15);
  const [scopeNamespaces, setScopeNamespaces] = useState<WikiNamespace[]>(['artigo']);
  const [autoApproveEdits, setAutoApproveEdits] = useState(false);
  const [scheduleLabel, setScheduleLabel] = useState('Manual / A cada 1 hora');
  const [configJson, setConfigJson] = useState('{\n  "dryRun": true\n}');

  useEffect(() => {
    void seedDefaultBotsIfMissing(user);
  }, [user]);

  useEffect(() => {
    if (!isCreating && selectedBot) {
      setBotId(selectedBot.botId);
      setName(selectedBot.name);
      setHandle(selectedBot.handle);
      setCategory(selectedBot.category);
      setStatus(selectedBot.status);
      setDescription(selectedBot.description);
      setRateLimitPerMin(selectedBot.rateLimitPerMin);
      setScopeNamespaces(selectedBot.scopeNamespaces);
      setAutoApproveEdits(selectedBot.autoApproveEdits);
      setScheduleLabel(selectedBot.scheduleLabel);
      setConfigJson(selectedBot.configJson);
    }
  }, [selectedBot, isCreating]);

  const startNew = () => {
    setIsCreating(true);
    setSelectedId(null);
    setConfirmDeleteId(null);
    setLastReport(null);
    setBotId('');
    setName('');
    setHandle('');
    setCategory('moderacao');
    setStatus('paused');
    setDescription('');
    setRateLimitPerMin(15);
    setScopeNamespaces(['artigo', 'lore']);
    setAutoApproveEdits(false);
    setScheduleLabel('Manual / Diário');
    setConfigJson('{\n  "dryRun": true,\n  "logFindings": true\n}');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bots.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.handle.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q) ||
        BOT_CATEGORY_LABELS[b.category].toLowerCase().includes(q)
      );
    });
  }, [bots, search, statusFilter]);

  const missingDefaultsCount = useMemo(() => {
    const existingIds = new Set(bots.map((b) => b.botId));
    return DEFAULT_BOTS_SEED.filter((b) => !existingIds.has(b.botId)).length;
  }, [bots]);

  const handleInstallPack = async () => {
    setInstallingPack(true);
    try {
      const added = await installMissingDefaultBots({
        actor: user,
        actorName,
        actorRole,
        existingBots: bots,
      });
      await onLogsChanged();
      onFlash(
        'ok',
        added > 0
          ? `${added} novo(s) bot(s) administrativo(s) instalado(s).`
          : 'Todos os bots padrão já estão instalados.'
      );
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error ? err.message : 'Falha ao instalar pacote de bots.'
      );
    } finally {
      setInstallingPack(false);
    }
  };

  const jsonValid = useMemo(() => {
    try {
      const parsed = JSON.parse(configJson);
      return parsed !== null && typeof parsed === 'object';
    } catch {
      return false;
    }
  }, [configJson]);

  const toggleNamespace = (ns: WikiNamespace) => {
    setScopeNamespaces((cur) =>
      cur.includes(ns)
        ? cur.length > 1
          ? cur.filter((x) => x !== ns)
          : cur
        : [...cur, ns]
    );
  };

  const handleSave = async () => {
    if (!name.trim()) {
      onFlash('err', 'Informe o nome do bot.');
      return;
    }
    if (!jsonValid) {
      onFlash('err', 'O JSON de regras do bot é inválido.');
      return;
    }
    setSaving(true);
    try {
      const savedId = await saveBot({
        actor: user,
        actorName,
        actorRole,
        existing: isCreating ? null : selectedBot,
        input: {
          botId: botId.trim() || undefined,
          name: name.trim(),
          handle: handle.trim() || `@${name.trim().toLowerCase().replace(/\s+/g, '-')}`,
          category,
          status,
          description: description.trim(),
          rateLimitPerMin,
          scopeNamespaces,
          autoApproveEdits,
          scheduleLabel: scheduleLabel.trim() || 'Manual',
          configJson,
        },
      });
      setIsCreating(false);
      setSelectedId(savedId);
      await onLogsChanged();
      onFlash('ok', `Bot "${name.trim()}" salvo com sucesso.`);
    } catch (err) {
      onFlash('err', err instanceof Error ? err.message : 'Falha ao salvar bot.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunBot = async (bot: WikiBot) => {
    if (bot.status === 'disabled') {
      onFlash('err', 'Ative ou pause o bot antes de executar uma varredura.');
      return;
    }
    setRunningBotId(bot.botId);
    try {
      const report = await executeBotCycle({
        actor: user,
        actorName,
        actorRole,
        bot,
        pages,
      });
      setLastReport(report);
      await onLogsChanged();
      onFlash('ok', `Ciclo de ${bot.name} concluído (${report.scannedPages} páginas).`);
    } catch (err) {
      onFlash('err', err instanceof Error ? err.message : 'Falha ao executar bot.');
    } finally {
      setRunningBotId(null);
    }
  };

  const handleDelete = async (bot: WikiBot) => {
    setSaving(true);
    try {
      await deleteBot({ actor: user, actorName, actorRole, bot });
      setConfirmDeleteId(null);
      setSelectedId(null);
      setLastReport(null);
      await onLogsChanged();
      onFlash('ok', `Bot "${bot.name}" removido.`);
    } catch (err) {
      onFlash('err', err instanceof Error ? err.message : 'Falha ao remover bot.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(bots, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wiki-desktop-bots-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onFlash('ok', 'Configuração JSON de bots exportada.');
  };

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Left: Bot Directory */}
      <div className="flex min-h-0 flex-1 flex-col border-b border-slate-200 lg:border-r lg:border-b-0 dark:border-slate-800">
        <div className="shrink-0 space-y-2 border-b border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/30">
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar bot, @handle ou função..."
                className="min-w-0 flex-1 bg-transparent text-xs focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={startNew}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Novo Bot
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1">
              {(
                [
                  ['all', `Todos (${bots.length})`],
                  ['active', `Ativos (${bots.filter((b) => b.status === 'active').length})`],
                  ['paused', `Pausados (${bots.filter((b) => b.status === 'paused').length})`],
                  ['disabled', `Desativados (${bots.filter((b) => b.status === 'disabled').length})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStatusFilter(id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    statusFilter === id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {missingDefaultsCount > 0 && (
                <button
                  type="button"
                  disabled={installingPack}
                  onClick={() => void handleInstallPack()}
                  title="Instalar novos bots administrativos sem sobrescrever os existentes"
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                >
                  <PackagePlus className="h-3 w-3" />
                  {installingPack
                    ? 'Instalando...'
                    : `Instalar pacote (+${missingDefaultsCount})`}
                </button>
              )}
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3 w-3" />
                JSON
              </button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <Bot className="h-6 w-6 opacity-40" />
              Nenhum bot configurado.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-100/95 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2">Bot</th>
                  <th className="hidden px-3 py-2 sm:table-cell">Função</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Execuções</th>
                  <th className="px-3 py-2 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {filtered.map((bot) => {
                  const active = !isCreating && selectedBot?.botId === bot.botId;
                  return (
                    <tr
                      key={bot.botId}
                      onClick={() => {
                        setIsCreating(false);
                        setSelectedId(bot.botId);
                        setConfirmDeleteId(null);
                      }}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-500/10 dark:bg-sky-500/15'
                          : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="px-3.5 py-2.5">
                        <p className="font-medium">{bot.name}</p>
                        <p className="font-mono-wiki text-[10px] text-slate-500">
                          {bot.handle}
                        </p>
                      </td>
                      <td className="hidden px-3 py-2.5 text-slate-600 sm:table-cell dark:text-slate-300">
                        {BOT_CATEGORY_LABELS[bot.category]}
                      </td>
                      <td className={`px-3 py-2.5 font-medium ${botStatusClass(bot.status)}`}>
                        {BOT_STATUS_LABELS[bot.status]}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-wiki tabular-nums text-slate-600 dark:text-slate-300">
                        {bot.tasksRunCount}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          disabled={runningBotId === bot.botId || bot.status === 'disabled'}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleRunBot(bot);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-500/20 disabled:opacity-45 dark:text-sky-300"
                        >
                          <Play className="h-3 w-3" />
                          {runningBotId === bot.botId ? 'Rodando...' : 'Executar'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Right: Bot Inspector & Runner */}
      <aside className="flex w-full shrink-0 flex-col overflow-y-auto bg-white p-4 text-xs lg:w-[440px] dark:bg-slate-900/50">
        <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-indigo-500" />
            <h3 className="text-sm font-semibold">
              {isCreating ? 'Novo Bot de Automação' : selectedBot?.name || 'Bot'}
            </h3>
          </div>
          {!isCreating && selectedBot && (
            <span className="font-mono-wiki text-[10px] text-slate-500">
              {selectedBot.rateLimitPerMin} req/min
            </span>
          )}
        </div>

        <div className="space-y-3">
          {!isCreating && selectedBot && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-950/40">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                Último resultado
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                {selectedBot.lastRunSummary}
              </p>
            </div>
          )}

          {lastReport && (!selectedBot || lastReport.botId === selectedBot.botId) && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-[11px]">
              <p className="font-semibold text-sky-900 dark:text-sky-200">
                Relatório ({lastReport.ranAt}) — {lastReport.summary}
              </p>
              <ul className="mt-1.5 max-h-28 space-y-1 overflow-y-auto text-slate-700 dark:text-slate-200">
                {lastReport.findings.map((f, i) => (
                  <li key={i} className="truncate">
                    · {f}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Nome do bot</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                placeholder="Ex: LinkCheck Bot"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Handle</span>
              <input
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                maxLength={60}
                placeholder="@meu-bot"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-wiki text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Especialidade</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BotCategory)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {(Object.keys(BOT_CATEGORY_LABELS) as BotCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {BOT_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Limite (req/min)</span>
              <input
                type="number"
                min={1}
                max={120}
                value={rateLimitPerMin}
                onChange={(e) => setRateLimitPerMin(Number(e.target.value) || 1)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-wiki text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-slate-500">Estado operacional</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['active', 'Ativo', CheckCircle2, 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'],
                  ['paused', 'Pausado', Pause, 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'],
                  ['disabled', 'Desativado', PowerOff, 'border-slate-500 bg-slate-500/15 text-slate-700 dark:text-slate-300'],
                ] as const
              ).map(([st, lbl, Icon, activeCls]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                    status === st
                      ? activeCls
                      : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-slate-500">Escopo de Namespaces</span>
            <div className="flex flex-wrap gap-1.5">
              {ALL_NAMESPACES.map((ns) => {
                const on = scopeNamespaces.includes(ns);
                return (
                  <button
                    key={ns}
                    type="button"
                    onClick={() => toggleNamespace(ns)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                      on
                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-slate-300 text-slate-500 dark:border-slate-700'
                    }`}
                  >
                    {NAMESPACE_LABELS[ns]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Agendamento</span>
              <input
                value={scheduleLabel}
                onChange={(e) => setScheduleLabel(e.target.value)}
                maxLength={80}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-800">
              <input
                type="checkbox"
                checked={autoApproveEdits}
                onChange={(e) => setAutoApproveEdits(e.target.checked)}
                className="accent-sky-600"
              />
              <span className="text-[11px]">Auto-aprovar revisões</span>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] text-slate-500">Descrição</span>
            <textarea
              rows={2}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-500">Regras (config.json)</span>
              <span
                className={`text-[10px] font-medium ${
                  jsonValid ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {jsonValid ? 'JSON válido' : 'JSON inválido'}
              </span>
            </div>
            <textarea
              rows={4}
              value={configJson}
              onChange={(e) => setConfigJson(e.target.value)}
              spellCheck={false}
              className="w-full resize-y rounded-lg border border-slate-800 bg-slate-950 p-2.5 font-mono-wiki text-[11px] text-slate-200 focus:outline-none"
            />
          </label>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              disabled={saving || !name.trim() || !jsonValid}
              onClick={() => void handleSave()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-45"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Salvando...' : isCreating ? 'Criar bot' : 'Salvar bot'}
            </button>

            {!isCreating && selectedBot && confirmDeleteId === selectedBot.botId ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDelete(selectedBot)}
                  className="rounded-lg bg-rose-600 px-2.5 py-2 text-xs font-medium text-white hover:bg-rose-500"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="rounded-lg border border-slate-300 px-2 py-2 text-xs dark:border-slate-700"
                >
                  Não
                </button>
              </div>
            ) : (
              !isCreating &&
              selectedBot && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedBot.botId)}
                  title="Excluir bot"
                  className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 px-2.5 py-2 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
