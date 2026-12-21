import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Puzzle,
  Plus,
  Search,
  RefreshCw,
  Save,
  Trash2,
  Power,
  Download,
  Code2,
  FileJson,
} from 'lucide-react';
import type { ExtensionApp } from '../../types/wiki';
import {
  createExtensionApp,
  deleteExtensionApp,
  updateExtensionApp,
} from '../../services/fileSystemService';
import { recordGovernanceAudit } from '../../services/governanceService';

interface ExtensionsManagerPanelProps {
  user: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  extensions: ExtensionApp[];
  onRefreshExtensions: () => void;
  onFlash: (kind: 'ok' | 'err', text: string) => void;
  onLogsChanged: () => Promise<void>;
}

const DEFAULT_NEW_CONFIG = JSON.stringify(
  {
    enabledByDefault: true,
    priority: 10,
  },
  null,
  2
);

const DEFAULT_NEW_SOURCE = `// Nova extensão do Wiki Desktop
export function initExtension(config) {
  return {
    ready: Boolean(config.enabledByDefault ?? true),
    priority: config.priority ?? 10,
  };
}
`;

export function ExtensionsManagerPanel({
  user,
  actorName,
  actorRole,
  extensions,
  onRefreshExtensions,
  onFlash,
  onLogsChanged,
}: ExtensionsManagerPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(
    extensions[0]?.extId ?? null
  );
  const [isCreating, setIsCreating] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [codeTab, setCodeTab] = useState<'config' | 'source'>('config');

  const selectedExt = useMemo(
    () =>
      isCreating
        ? null
        : extensions.find((e) => e.extId === selectedId) ?? extensions[0] ?? null,
    [extensions, selectedId, isCreating]
  );

  const [extId, setExtId] = useState('');
  const [name, setName] = useState(selectedExt?.name || '');
  const [fileName, setFileName] = useState(selectedExt?.fileName || '');
  const [version, setVersion] = useState(selectedExt?.version || '1.0.0');
  const [category, setCategory] = useState(selectedExt?.category || 'Geral');
  const [description, setDescription] = useState(selectedExt?.description || '');
  const [enabled, setEnabled] = useState(selectedExt?.enabled ?? true);
  const [configJson, setConfigJson] = useState(
    selectedExt?.configJson || DEFAULT_NEW_CONFIG
  );
  const [sourceCode, setSourceCode] = useState(
    selectedExt?.sourceCode || DEFAULT_NEW_SOURCE
  );

  const loadIntoForm = (ext: ExtensionApp) => {
    setIsCreating(false);
    setSelectedId(ext.extId);
    setConfirmDeleteId(null);
    setExtId(ext.extId);
    setName(ext.name);
    setFileName(ext.fileName);
    setVersion(ext.version);
    setCategory(ext.category);
    setDescription(ext.description);
    setEnabled(ext.enabled);
    setConfigJson(ext.configJson);
    setSourceCode(ext.sourceCode);
  };

  useEffect(() => {
    if (!isCreating && selectedExt) {
      setExtId(selectedExt.extId);
      setName(selectedExt.name);
      setFileName(selectedExt.fileName);
      setVersion(selectedExt.version);
      setCategory(selectedExt.category);
      setDescription(selectedExt.description);
      setEnabled(selectedExt.enabled);
      setConfigJson(selectedExt.configJson);
      setSourceCode(selectedExt.sourceCode);
    }
  }, [selectedExt, isCreating]);

  const startNew = () => {
    setIsCreating(true);
    setSelectedId(null);
    setConfirmDeleteId(null);
    setExtId('');
    setName('');
    setFileName('');
    setVersion('1.0.0');
    setCategory('Sistema');
    setDescription('');
    setEnabled(true);
    setConfigJson(DEFAULT_NEW_CONFIG);
    setSourceCode(DEFAULT_NEW_SOURCE);
    setCodeTab('config');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return extensions.filter((e) => {
      if (statusFilter === 'enabled' && !e.enabled) return false;
      if (statusFilter === 'disabled' && e.enabled) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.extId.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q)
      );
    });
  }, [extensions, search, statusFilter]);

  const jsonValid = useMemo(() => {
    try {
      const parsed = JSON.parse(configJson);
      return parsed !== null && typeof parsed === 'object';
    } catch {
      return false;
    }
  }, [configJson]);

  const handleSave = async () => {
    if (!name.trim()) {
      onFlash('err', 'Informe o nome da extensão.');
      return;
    }
    if (!jsonValid) {
      onFlash('err', 'O JSON de configuração contém erros de sintaxe.');
      return;
    }
    setSaving(true);
    try {
      if (isCreating || !selectedExt) {
        const createdId = await createExtensionApp(user, {
          extId: extId.trim() || undefined,
          name: name.trim(),
          fileName: fileName.trim() || `${extId.trim() || name.trim().toLowerCase().replace(/\s+/g, '-')}.app`,
          version: version.trim() || '1.0.0',
          category: category.trim() || 'Geral',
          description: description.trim(),
          enabled,
          configJson,
          sourceCode,
        });
        await recordGovernanceAudit({
          actor: user,
          actorName,
          actorRole,
          targetUid: createdId,
          targetName: name.trim(),
          action: 'extension_change',
          previousValue: 'Não existia',
          newValue: enabled ? 'Ativa' : 'Desativada',
          reason: `Extensão ${createdId} (v${version.trim() || '1.0.0'}) criada na gestão administrativa.`,
        });
        setIsCreating(false);
        setSelectedId(createdId);
        onFlash('ok', `Extensão "${name.trim()}" criada com sucesso.`);
      } else {
        await updateExtensionApp(selectedExt, {
          name: name.trim(),
          fileName: fileName.trim() || selectedExt.fileName,
          version: version.trim() || selectedExt.version,
          category: category.trim() || selectedExt.category,
          description: description.trim(),
          enabled,
          configJson,
          sourceCode,
        });
        await recordGovernanceAudit({
          actor: user,
          actorName,
          actorRole,
          targetUid: selectedExt.extId,
          targetName: name.trim(),
          action: 'extension_change',
          previousValue: `${selectedExt.enabled ? 'Ativa' : 'Desativada'} v${selectedExt.version}`,
          newValue: `${enabled ? 'Ativa' : 'Desativada'} v${version.trim() || selectedExt.version}`,
          reason: `Extensão ${selectedExt.extId} atualizada na gestão administrativa.`,
        });
        onFlash('ok', `Extensão "${name.trim()}" atualizada.`);
      }
      await onLogsChanged();
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error ? err.message : 'Falha ao salvar extensão.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (ext: ExtensionApp) => {
    setSaving(true);
    try {
      const nextEnabled = !ext.enabled;
      await updateExtensionApp(ext, {
        name: ext.name,
        fileName: ext.fileName,
        version: ext.version,
        category: ext.category,
        description: ext.description,
        enabled: nextEnabled,
        configJson: ext.configJson,
        sourceCode: ext.sourceCode,
      });
      await recordGovernanceAudit({
        actor: user,
        actorName,
        actorRole,
        targetUid: ext.extId,
        targetName: ext.name,
        action: 'extension_change',
        previousValue: ext.enabled ? 'Ativa' : 'Desativada',
        newValue: nextEnabled ? 'Ativa' : 'Desativada',
        reason: `Extensão ${nextEnabled ? 'ativada' : 'desativada'} via botão rápido.`,
      });
      if (selectedExt?.extId === ext.extId) setEnabled(nextEnabled);
      await onLogsChanged();
      onFlash(
        'ok',
        `Extensão "${ext.name}" ${nextEnabled ? 'ativada' : 'desativada'}.`
      );
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error ? err.message : 'Falha ao alterar estado da extensão.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ext: ExtensionApp) => {
    setSaving(true);
    try {
      await deleteExtensionApp(ext.extId);
      await recordGovernanceAudit({
        actor: user,
        actorName,
        actorRole,
        targetUid: ext.extId,
        targetName: ext.name,
        action: 'extension_change',
        previousValue: ext.enabled ? 'Ativa' : 'Desativada',
        newValue: 'Removida',
        reason: `Extensão ${ext.extId} excluída do sistema.`,
      });
      setConfirmDeleteId(null);
      setSelectedId(null);
      await onLogsChanged();
      onFlash('ok', `Extensão "${ext.name}" removida.`);
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error ? err.message : 'Falha ao excluir extensão.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(extensions, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wiki-desktop-extensoes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onFlash('ok', 'Catálogo JSON de extensões exportado.');
  };

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Left: List */}
      <div className="flex min-h-0 flex-1 flex-col border-b border-slate-200 lg:border-r lg:border-b-0 dark:border-slate-800">
        <div className="shrink-0 space-y-2 border-b border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/30">
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar extensão, categoria ou ID..."
                className="min-w-0 flex-1 bg-transparent text-xs focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={startNew}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1">
              {(
                [
                  ['all', `Todas (${extensions.length})`],
                  ['enabled', `Ativas (${extensions.filter((e) => e.enabled).length})`],
                  ['disabled', `Desativadas (${extensions.filter((e) => !e.enabled).length})`],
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
              <button
                type="button"
                onClick={handleExport}
                title="Exportar extensões em JSON"
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3 w-3" />
                JSON
              </button>
              <button
                type="button"
                onClick={onRefreshExtensions}
                title="Recarregar extensões em memória"
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RefreshCw className="h-3 w-3" />
                Testar Boot
              </button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <Puzzle className="h-6 w-6 opacity-40" />
              Nenhuma extensão encontrada.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-100/95 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2">Extensão</th>
                  <th className="hidden px-3 py-2 sm:table-cell">Categoria</th>
                  <th className="px-3 py-2">Versão</th>
                  <th className="px-3 py-2 text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {filtered.map((ext) => {
                  const active = !isCreating && selectedExt?.extId === ext.extId;
                  return (
                    <tr
                      key={ext.extId}
                      onClick={() => loadIntoForm(ext)}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-500/10 dark:bg-sky-500/15'
                          : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="px-3.5 py-2.5">
                        <p className="font-medium">{ext.name}</p>
                        <p className="font-mono-wiki text-[10px] text-slate-500">
                          {ext.fileName}
                        </p>
                      </td>
                      <td className="hidden px-3 py-2.5 text-slate-600 sm:table-cell dark:text-slate-300">
                        {ext.category}
                      </td>
                      <td className="px-3 py-2.5 font-mono-wiki text-[11px] tabular-nums text-slate-500">
                        v{ext.version}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleQuickToggle(ext);
                          }}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                            ext.enabled
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                              : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          <Power className="h-3 w-3" />
                          {ext.enabled ? 'Ativa' : 'Inativa'}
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

      {/* Right: Editor */}
      <aside className="flex w-full shrink-0 flex-col overflow-y-auto bg-white p-4 text-xs lg:w-[440px] dark:bg-slate-900/50">
        <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Puzzle className="h-4 w-4 text-sky-500" />
            <h3 className="text-sm font-semibold">
              {isCreating ? 'Nova Extensão' : selectedExt?.name || 'Extensão'}
            </h3>
          </div>
          {!isCreating && selectedExt && (
            <span className="font-mono-wiki text-[10px] text-slate-500">
              {selectedExt.extId}
            </span>
          )}
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Nome</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                placeholder="Ex: Auto Linker"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">ID técnico</span>
              <input
                value={extId}
                disabled={!isCreating}
                onChange={(e) => setExtId(e.target.value)}
                maxLength={64}
                placeholder="auto-linker"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-wiki text-xs disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="col-span-1 space-y-1">
              <span className="text-[11px] text-slate-500">Versão</span>
              <input
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                maxLength={24}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-wiki text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="col-span-2 space-y-1">
              <span className="text-[11px] text-slate-500">Categoria</span>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                maxLength={60}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>

          <div className="grid grid-cols-[1fr_auto] items-end gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Arquivo (.app)</span>
              <input
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                maxLength={120}
                placeholder="minha-extensao.app"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-wiki text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <button
              type="button"
              onClick={() => setEnabled((v) => !v)}
              className={`inline-flex h-[30px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${
                enabled
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {enabled ? 'Ativa' : 'Inativa'}
            </button>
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

          {/* Config / Source Tabs */}
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100 px-2 pt-1.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setCodeTab('config')}
                  className={`inline-flex items-center gap-1 rounded-t-md px-2.5 py-1 text-[11px] font-medium ${
                    codeTab === 'config'
                      ? 'bg-slate-950 text-sky-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  <FileJson className="h-3 w-3" />
                  config.json
                </button>
                <button
                  type="button"
                  onClick={() => setCodeTab('source')}
                  className={`inline-flex items-center gap-1 rounded-t-md px-2.5 py-1 text-[11px] font-medium ${
                    codeTab === 'source'
                      ? 'bg-slate-950 text-sky-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  <Code2 className="h-3 w-3" />
                  source.js
                </button>
              </div>
              {codeTab === 'config' && (
                <span
                  className={`pr-1.5 text-[10px] font-medium ${
                    jsonValid ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {jsonValid ? 'JSON válido' : 'JSON inválido'}
                </span>
              )}
            </div>
            <textarea
              rows={8}
              value={codeTab === 'config' ? configJson : sourceCode}
              onChange={(e) =>
                codeTab === 'config'
                  ? setConfigJson(e.target.value)
                  : setSourceCode(e.target.value)
              }
              spellCheck={false}
              className="w-full resize-y bg-slate-950 p-3 font-mono-wiki text-[11px] leading-relaxed text-slate-200 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              disabled={saving || !name.trim() || !jsonValid}
              onClick={() => void handleSave()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-45"
            >
              <Save className="h-3.5 w-3.5" />
              {saving
                ? 'Salvando...'
                : isCreating
                ? 'Criar extensão'
                : 'Salvar extensão'}
            </button>

            {!isCreating && selectedExt && confirmDeleteId === selectedExt.extId ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDelete(selectedExt)}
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
              selectedExt && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedExt.extId)}
                  title="Excluir extensão"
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
