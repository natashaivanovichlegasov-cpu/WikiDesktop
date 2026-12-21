import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  FileCode2,
  Plus,
  Search,
  Save,
  Trash2,
  Copy,
  Check,
  Download,
  Power,
  Eye,
  Pencil,
  FilePlus2,
  PackagePlus,
} from 'lucide-react';
import type {
  TemplateCategory,
  WikiNamespace,
  WikiPage,
  WikiTemplate,
} from '../../types/wiki';
import { NAMESPACE_LABELS } from '../../lib/wikitext';
import { parseCsvList } from '../../lib/validation';
import {
  DEFAULT_TEMPLATES_SEED,
  deleteTemplate,
  installMissingDefaultTemplates,
  isAdminTemplate,
  saveTemplate,
  seedDefaultTemplatesIfMissing,
  TEMPLATE_CATEGORY_LABELS,
} from '../../services/governanceService';
import { WikiRenderer } from '../WikiRenderer';

interface TemplatesManagerPanelProps {
  user: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  templates: WikiTemplate[];
  allPages: WikiPage[];
  onFlash: (kind: 'ok' | 'err', text: string) => void;
  onLogsChanged: () => Promise<void>;
  onUseTemplate?: (template: WikiTemplate) => void;
}

export function TemplatesManagerPanel({
  user,
  actorName,
  actorRole,
  templates,
  allPages,
  onFlash,
  onLogsChanged,
  onUseTemplate,
}: TemplatesManagerPanelProps) {
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'common' | 'admin'>('all');
  const [catFilter, setCatFilter] = useState<'all' | TemplateCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(
    templates[0]?.templateId ?? null
  );
  const [isCreating, setIsCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [installingPack, setInstallingPack] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit');

  const selectedTpl = useMemo(
    () =>
      isCreating
        ? null
        : templates.find((t) => t.templateId === selectedId) ?? templates[0] ?? null,
    [templates, selectedId, isCreating]
  );

  const [templateId, setTemplateId] = useState('');
  const [name, setName] = useState('');
  const [syntaxTag, setSyntaxTag] = useState('');
  const [category, setCategory] = useState<TemplateCategory>('artigo');
  const [description, setDescription] = useState('');
  const [defaultNamespace, setDefaultNamespace] = useState<WikiNamespace>('artigo');
  const [defaultTags, setDefaultTags] = useState('');
  const [defaultCategories, setDefaultCategories] = useState('');
  const [content, setContent] = useState('');
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    void seedDefaultTemplatesIfMissing(user);
  }, [user]);

  useEffect(() => {
    if (!isCreating && selectedTpl) {
      setTemplateId(selectedTpl.templateId);
      setName(selectedTpl.name);
      setSyntaxTag(selectedTpl.syntaxTag);
      setCategory(selectedTpl.category);
      setDescription(selectedTpl.description);
      setDefaultNamespace(selectedTpl.defaultNamespace);
      setDefaultTags(selectedTpl.defaultTags.join(', '));
      setDefaultCategories(selectedTpl.defaultCategories.join(', '));
      setContent(selectedTpl.content);
      setEnabled(selectedTpl.enabled);
    }
  }, [selectedTpl, isCreating]);

  const startNew = () => {
    setIsCreating(true);
    setSelectedId(null);
    setConfirmDeleteId(null);
    setEditorMode('edit');
    setTemplateId('');
    setName('');
    setSyntaxTag('{{NovaPredefinicao}}');
    setCategory('artigo');
    setDescription('');
    setDefaultNamespace('artigo');
    setDefaultTags('modelo');
    setDefaultCategories('Artigos');
    setContent(`== Título da Seção ==\n\nEscreva o conteúdo base da predefinição aqui.\n\n[[note]]\nPredefinição reutilizável no Wiki Desktop.\n[[/note]]`);
    setEnabled(true);
  };

  const scopeCounts = useMemo(() => {
    let admin = 0;
    let common = 0;
    for (const t of templates) {
      if (isAdminTemplate(t)) admin += 1;
      else common += 1;
    }
    return { admin, common };
  }, [templates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (scopeFilter === 'admin' && !isAdminTemplate(t)) return false;
      if (scopeFilter === 'common' && isAdminTemplate(t)) return false;
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.syntaxTag.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [templates, search, scopeFilter, catFilter]);

  const missingDefaultsCount = useMemo(() => {
    const existingIds = new Set(templates.map((t) => t.templateId));
    return DEFAULT_TEMPLATES_SEED.filter((t) => !existingIds.has(t.templateId)).length;
  }, [templates]);

  const handleInstallPack = async () => {
    setInstallingPack(true);
    try {
      const added = await installMissingDefaultTemplates({
        actor: user,
        actorName,
        actorRole,
        existingTemplates: templates,
      });
      await onLogsChanged();
      onFlash(
        'ok',
        added > 0
          ? `${added} nova(s) predefinição(ões) padrão instalada(s).`
          : 'Todas as predefinições padrão já estão instaladas.'
      );
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error
          ? err.message
          : 'Falha ao instalar pacote de predefinições.'
      );
    } finally {
      setInstallingPack(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      onFlash('err', 'Informe o nome da predefinição.');
      return;
    }
    setSaving(true);
    try {
      const savedId = await saveTemplate({
        actor: user,
        actorName,
        actorRole,
        existing: isCreating ? null : selectedTpl,
        input: {
          templateId: templateId.trim() || undefined,
          name: name.trim(),
          syntaxTag: syntaxTag.trim() || `{{${name.trim().replace(/\s+/g, '')}}}`,
          category,
          description: description.trim(),
          defaultNamespace,
          defaultTags: parseCsvList(defaultTags, 10),
          defaultCategories: parseCsvList(defaultCategories, 8),
          content,
          enabled,
        },
      });
      setIsCreating(false);
      setSelectedId(savedId);
      await onLogsChanged();
      onFlash('ok', `Predefinição "${name.trim()}" salva com sucesso.`);
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error ? err.message : 'Falha ao salvar predefinição.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tpl: WikiTemplate) => {
    setSaving(true);
    try {
      await deleteTemplate({ actor: user, actorName, actorRole, template: tpl });
      setConfirmDeleteId(null);
      setSelectedId(null);
      await onLogsChanged();
      onFlash('ok', `Predefinição "${tpl.name}" removida.`);
    } catch (err) {
      onFlash(
        'err',
        err instanceof Error ? err.message : 'Falha ao remover predefinição.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = (id: string, text: string, label: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      onFlash('ok', `${label} copiado para a área de transferência.`);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    });
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(templates, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wiki-desktop-predefinicoes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onFlash('ok', 'Catálogo JSON de predefinições exportado.');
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
                placeholder="Buscar predefinição ou {{tag}}..."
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
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: `Todas (${templates.length})` },
                  { id: 'common', label: `Uso comum (${scopeCounts.common})` },
                  { id: 'admin', label: `Administrativas (${scopeCounts.admin})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScopeFilter(item.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium tabular-nums ${
                    scopeFilter === item.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {missingDefaultsCount > 0 && (
                <button
                  type="button"
                  disabled={installingPack}
                  onClick={() => void handleInstallPack()}
                  title="Instalar novas predefinições administrativas e de uso comum sem sobrescrever as existentes"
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
          <div className="flex flex-wrap gap-1 border-t border-slate-200/70 pt-2 dark:border-slate-800/70">
            <button
              type="button"
              onClick={() => setCatFilter('all')}
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                catFilter === 'all'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              Todas categorias
            </button>
            {(Object.keys(TEMPLATE_CATEGORY_LABELS) as TemplateCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  catFilter === cat
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {TEMPLATE_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <FileCode2 className="h-6 w-6 opacity-40" />
              Nenhuma predefinição encontrada.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 border-b border-slate-200 bg-slate-100/95 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2">Predefinição</th>
                  <th className="hidden px-3 py-2 sm:table-cell">Categoria</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {filtered.map((tpl) => {
                  const active = !isCreating && selectedTpl?.templateId === tpl.templateId;
                  return (
                    <tr
                      key={tpl.templateId}
                      onClick={() => {
                        setIsCreating(false);
                        setSelectedId(tpl.templateId);
                        setConfirmDeleteId(null);
                      }}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-500/10 dark:bg-sky-500/15'
                          : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="px-3.5 py-2.5">
                        <p className="font-medium">{tpl.name}</p>
                        <p className="font-mono-wiki text-[10px] text-sky-600 dark:text-sky-400">
                          {tpl.syntaxTag}
                        </p>
                      </td>
                      <td className="hidden px-3 py-2.5 sm:table-cell">
                        <p className="text-slate-700 dark:text-slate-300">
                          {TEMPLATE_CATEGORY_LABELS[tpl.category]}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {isAdminTemplate(tpl) ? 'Administrativa' : 'Uso comum'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={
                            tpl.enabled
                              ? 'font-medium text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500'
                          }
                        >
                          {tpl.enabled ? 'Ativa' : 'Inativa'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Copiar código da predefinição"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopy(`code-${tpl.templateId}`, tpl.content, 'Conteúdo');
                            }}
                            className="rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                          >
                            {copiedId === `code-${tpl.templateId}` ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {onUseTemplate && tpl.enabled && (
                            <button
                              type="button"
                              title="Criar página usando esta predefinição"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUseTemplate(tpl);
                              }}
                              className="rounded p-1 text-sky-600 hover:bg-sky-500/15 dark:text-sky-400"
                            >
                              <FilePlus2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Right: Template Editor & Live Preview */}
      <aside className="flex w-full shrink-0 flex-col overflow-y-auto bg-white p-4 text-xs lg:w-[460px] dark:bg-slate-900/50">
        <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-emerald-500" />
            <h3 className="text-sm font-semibold">
              {isCreating ? 'Nova Predefinição' : selectedTpl?.name || 'Predefinição'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setEnabled((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
              enabled
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-300 text-slate-500 dark:border-slate-700'
            }`}
          >
            <Power className="h-3 w-3" />
            {enabled ? 'Ativa' : 'Inativa'}
          </button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Nome</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                placeholder="Infobox de Artigo"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Tag de sintaxe</span>
              <input
                value={syntaxTag}
                onChange={(e) => setSyntaxTag(e.target.value)}
                maxLength={80}
                placeholder="{{InfoboxArtigo}}"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono-wiki text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Categoria</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TemplateCategory)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {(Object.keys(TEMPLATE_CATEGORY_LABELS) as TemplateCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {TEMPLATE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Namespace padrão</span>
              <select
                value={defaultNamespace}
                onChange={(e) => setDefaultNamespace(e.target.value as WikiNamespace)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {(Object.keys(NAMESPACE_LABELS) as WikiNamespace[]).map((ns) => (
                  <option key={ns} value={ns}>
                    {ns}: ({NAMESPACE_LABELS[ns]})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Tags padrão</span>
              <input
                value={defaultTags}
                onChange={(e) => setDefaultTags(e.target.value)}
                placeholder="modelo, canon"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Categorias padrão</span>
              <input
                value={defaultCategories}
                onChange={(e) => setDefaultCategories(e.target.value)}
                placeholder="Enciclopédia"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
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

          {/* Edit / Live Preview Switch */}
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-100 px-2 pt-1.5 dark:border-slate-800 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setEditorMode('edit')}
                className={`inline-flex items-center gap-1 rounded-t-md px-2.5 py-1 text-[11px] font-medium ${
                  editorMode === 'edit'
                    ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Pencil className="h-3 w-3" />
                Wikitext
              </button>
              <button
                type="button"
                onClick={() => setEditorMode('preview')}
                className={`inline-flex items-center gap-1 rounded-t-md px-2.5 py-1 text-[11px] font-medium ${
                  editorMode === 'preview'
                    ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Eye className="h-3 w-3" />
                Pré-visualização
              </button>
            </div>
            {editorMode === 'edit' ? (
              <textarea
                rows={9}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                spellCheck={false}
                className="w-full resize-y bg-slate-950 p-3 font-mono-wiki text-[11px] leading-relaxed text-slate-200 focus:outline-none"
              />
            ) : (
              <div className="max-h-64 overflow-y-auto bg-white p-3.5 dark:bg-slate-950">
                <WikiRenderer
                  source={content}
                  allPages={allPages}
                  onNavigateSlug={() => undefined}
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              disabled={saving || !name.trim()}
              onClick={() => void handleSave()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-45"
            >
              <Save className="h-3.5 w-3.5" />
              {saving
                ? 'Salvando...'
                : isCreating
                ? 'Criar predefinição'
                : 'Salvar predefinição'}
            </button>

            {!isCreating && selectedTpl && onUseTemplate && selectedTpl.enabled && (
              <button
                type="button"
                onClick={() => onUseTemplate(selectedTpl)}
                title="Abrir nova página preenchida com esta predefinição"
                className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-2 text-xs font-medium text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Usar
              </button>
            )}

            {!isCreating && selectedTpl && confirmDeleteId === selectedTpl.templateId ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDelete(selectedTpl)}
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
              selectedTpl && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedTpl.templateId)}
                  title="Excluir predefinição"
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
