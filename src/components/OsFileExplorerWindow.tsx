import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FileText,
  AppWindow,
  Database,
  RefreshCw,
  Search,
  LayoutGrid,
  List as ListIcon,
  Plus,
  Save,
  Trash2,
  Download,
  Copy,
  Check,
  X,
  Power,
  Code2,
  Sliders,
  AlertCircle,
  HardDrive,
} from 'lucide-react';
import type { ExtensionApp, WikiPage } from '../types/wiki';
import {
  createExtensionApp,
  deleteDatabaseDocument,
  deleteExtensionApp,
  EXTENSIONS_FOLDER_PATH,
  formatByteSize,
  listCollectionAsJsonFiles,
  ROOT_FIRESTORE_FOLDERS,
  saveJsonDocumentFromEditor,
  updateExtensionApp,
  type JsonDocItem,
} from '../services/fileSystemService';

interface OsFileExplorerWindowProps {
  user: User;
  isAdmin: boolean;
  mode: 'system' | 'database';
  initialPath?: string;
  extensions: ExtensionApp[];
  pages: WikiPage[];
  onRefreshExtensions: () => void;
  onOpenAdminSection?: (
    kind: 'explorer' | 'settings' | 'recent',
    opts?: { explorerFilter?: 'all' | 'categories' | 'tags' | 'drafts' | 'watchlist'; initialPath?: string }
  ) => void;
}

type EntryKind = 'folder' | 'text-json' | 'app-editable';

interface ExplorerEntry {
  key: string;
  name: string;
  kind: EntryKind;
  typeLabel: string;
  sizeLabel: string;
  modifiedLabel: string;
  description?: string;
  targetPath?: string;
  jsonDoc?: JsonDocItem;
  virtualJsonText?: string;
  extension?: ExtensionApp;
}

const SYSTEM_ROOT = 'sistema';
const SYSTEM_EXT_PARENT = 'sistema/extensões';
const SYSTEM_EXT_DIR = EXTENSIONS_FOLDER_PATH; // 'sistema/extensões/extensões'
const SYSTEM_CONFIG_DIR = 'sistema/config';
const FIREBASE_ROOT = 'firebase';

const DEFAULT_SYSTEM_CONFIG_FILES = [
  {
    name: 'firebase-config-resumo.json',
    description: 'Configuração lógica do banco Firestore (somente leitura)',
    content: JSON.stringify(
      {
        sistema: 'WazzimaGiygg Core',
        classificacaoJson: 'Arquivo de Texto',
        classificacaoColecoes: 'Pasta',
        classificacaoExtensoes: 'Arquivo de Aplicação Editável',
        diretorioExtensoes: 'sistema/extensões/extensões',
        autenticacao: 'Google OAuth (Firebase Auth)',
      },
      null,
      2
    ),
  },
  {
    name: 'manifesto-wiki.json',
    description: 'Manifesto de módulos ativos da plataforma desktop',
    content: JSON.stringify(
      {
        name: 'WazzimaGiygg Core',
        modules: ['MediaWiki', 'Wikidot', 'Fandom', 'DesktopOS', 'FileExplorer'],
        namespaces: ['artigo', 'arquivo', 'lore', 'guia', 'sistema', 'rascunho'],
      },
      null,
      2
    ),
  },
];

export function OsFileExplorerWindow({
  user,
  isAdmin,
  mode,
  initialPath,
  extensions,
  pages,
  onRefreshExtensions,
  onOpenAdminSection,
}: OsFileExplorerWindowProps) {
  const startPath = initialPath || (mode === 'database' ? FIREBASE_ROOT : SYSTEM_ROOT);
  const [history, setHistory] = useState<string[]>([startPath]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const currentPath = history[historyIdx] ?? startPath;

  useEffect(() => {
    if (!initialPath || initialPath === currentPath) return;
    setHistory((prev) => {
      const next = [...prev.slice(0, historyIdx + 1), initialPath];
      setHistoryIdx(next.length - 1);
      return next;
    });
    setSelectedKey(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    entry: ExplorerEntry;
  } | null>(null);

  // Expanded tree nodes in sidebar
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    sistema: true,
    'sistema/extensões': true,
    firebase: true,
  });

  // Live Firestore documents loaded for current collection path
  const [dbDocs, setDbDocs] = useState<JsonDocItem[]>([]);
  const [loadingDb, setLoadingDb] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Editor states
  const [editingJson, setEditingJson] = useState<{
    title: string;
    collectionPath: string;
    docId: string;
    text: string;
    originalData: Record<string, unknown> | null;
    readOnly: boolean;
    isNew?: boolean;
  } | null>(null);
  const [jsonEditorError, setJsonEditorError] = useState<string | null>(null);
  const [savingJson, setSavingJson] = useState(false);
  const [confirmDeleteJson, setConfirmDeleteJson] = useState(false);

  const [editingExt, setEditingExt] = useState<{
    original: ExtensionApp | null;
    extId: string;
    name: string;
    fileName: string;
    version: string;
    category: string;
    description: string;
    enabled: boolean;
    configJson: string;
    sourceCode: string;
    tab: 'source' | 'config' | 'meta';
  } | null>(null);
  const [extError, setExtError] = useState<string | null>(null);
  const [savingExt, setSavingExt] = useState(false);
  const [confirmDeleteExt, setConfirmDeleteExt] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  const navigateTo = useCallback(
    (nextPath: string) => {
      setSelectedKey(null);
      setContextMenu(null);
      setDbError(null);
      if (nextPath === currentPath) return;
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIdx + 1);
        return [...sliced, nextPath];
      });
      setHistoryIdx((idx) => idx + 1);
    },
    [currentPath, historyIdx]
  );

  const goBack = () => {
    if (historyIdx > 0) {
      setHistoryIdx((i) => i - 1);
      setSelectedKey(null);
    }
  };

  const goForward = () => {
    if (historyIdx < history.length - 1) {
      setHistoryIdx((i) => i + 1);
      setSelectedKey(null);
    }
  };

  const goUp = () => {
    if (currentPath === SYSTEM_ROOT || currentPath === FIREBASE_ROOT) return;
    const parts = currentPath.split('/');
    parts.pop();
    navigateTo(parts.join('/') || (mode === 'database' ? FIREBASE_ROOT : SYSTEM_ROOT));
  };

  const loadCurrentDbFolder = useCallback(async () => {
    if (!currentPath.startsWith(`${FIREBASE_ROOT}/`)) {
      setDbDocs([]);
      return;
    }
    const collectionPath = currentPath.slice(`${FIREBASE_ROOT}/`.length);
    const segments = collectionPath.split('/').filter(Boolean);
    // Only fetch when path points to a collection (odd segments: 1 or 3)
    if (segments.length % 2 === 0) {
      setDbDocs([]);
      return;
    }
    setLoadingDb(true);
    setDbError(null);
    try {
      const items = await listCollectionAsJsonFiles(collectionPath, user, isAdmin);
      setDbDocs(items);
    } catch (err) {
      setDbDocs([]);
      setDbError(
        err instanceof Error
          ? err.message.includes('permission') || err.message.includes('insufficient')
            ? 'Sem permissão para listar esta pasta com a conta atual.'
            : err.message
          : 'Erro ao ler pasta do banco Firebase.'
      );
    } finally {
      setLoadingDb(false);
    }
  }, [currentPath, user, isAdmin]);

  useEffect(() => {
    void loadCurrentDbFolder();
  }, [loadCurrentDbFolder]);

  // Build entries for the current OS Explorer folder
  const entries = useMemo<ExplorerEntry[]>(() => {
    if (currentPath === SYSTEM_ROOT) {
      return [
        {
          key: 'dir-ext-parent',
          name: 'extensões',
          kind: 'folder',
          typeLabel: 'Pasta do Sistema',
          sizeLabel: '1 subpasta',
          modifiedLabel: 'Sistema',
          description: 'Diretório principal de extensões (contém a pasta extensões).',
          targetPath: SYSTEM_EXT_PARENT,
        },
        {
          key: 'dir-config',
          name: 'config',
          kind: 'folder',
          typeLabel: 'Pasta do Sistema',
          sizeLabel: `${DEFAULT_SYSTEM_CONFIG_FILES.length} arquivos`,
          modifiedLabel: 'Sistema',
          description: 'Arquivos texto de configuração (.json) do ambiente desktop.',
          targetPath: SYSTEM_CONFIG_DIR,
        },
      ];
    }

    if (currentPath === SYSTEM_EXT_PARENT) {
      return [
        {
          key: 'dir-ext-inner',
          name: 'extensões',
          kind: 'folder',
          typeLabel: 'Pasta de Extensões',
          sizeLabel: `${extensions.length} aplicações`,
          modifiedLabel: 'Sistema',
          description: 'Pasta das extensões dentro de sistema/extensões.',
          targetPath: SYSTEM_EXT_DIR,
        },
      ];
    }

    if (currentPath === SYSTEM_EXT_DIR) {
      return extensions.map((ext) => ({
        key: `ext-${ext.extId}`,
        name: ext.fileName || `${ext.extId}.app`,
        kind: 'app-editable',
        typeLabel: 'Arquivo de Aplicação Editável',
        sizeLabel: formatByteSize(
          new Blob([ext.sourceCode + ext.configJson]).size
        ),
        modifiedLabel: ext.updatedAt?.toDate
          ? ext.updatedAt.toDate().toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : '—',
        description: `${ext.name} v${ext.version} · ${ext.enabled ? 'Ativa' : 'Desativada'}`,
        extension: ext,
      }));
    }

    if (currentPath === SYSTEM_CONFIG_DIR) {
      return DEFAULT_SYSTEM_CONFIG_FILES.map((cfg) => ({
        key: `cfg-${cfg.name}`,
        name: cfg.name,
        kind: 'text-json',
        typeLabel: 'Arquivo de Texto (.json)',
        sizeLabel: formatByteSize(new Blob([cfg.content]).size),
        modifiedLabel: 'Sistema',
        description: cfg.description,
        virtualJsonText: cfg.content,
      }));
    }

    if (currentPath === FIREBASE_ROOT) {
      return ROOT_FIRESTORE_FOLDERS.map((col) => ({
        key: `col-${col.id}`,
        name: col.label,
        kind: 'folder',
        typeLabel: 'Pasta de Coleção (Firebase)',
        sizeLabel:
          col.id === 'pages'
            ? `${pages.length}+ itens`
            : col.id === 'extensions'
            ? `${extensions.length} itens`
            : 'Coleção',
        modifiedLabel: col.adminOnlyList ? 'Admin' : 'Ativa',
        description: col.description,
        targetPath: `${FIREBASE_ROOT}/${col.id}`,
      }));
    }

    if (currentPath.startsWith(`${FIREBASE_ROOT}/`)) {
      const colPath = currentPath.slice(`${FIREBASE_ROOT}/`.length);
      const segments = colPath.split('/').filter(Boolean);

      // Even segments => viewing a document's subcollections as folders + self JSON text file
      if (segments.length % 2 === 0) {
        const rootDef = ROOT_FIRESTORE_FOLDERS.find((f) => f.id === segments[0]);
        const docId = segments[1];
        const subFolders: ExplorerEntry[] = (rootDef?.subCollections ?? []).map(
          (sub) => ({
            key: `sub-${sub}`,
            name: sub,
            kind: 'folder',
            typeLabel: 'Pasta de Subcoleção (Firebase)',
            sizeLabel: 'Subcoleção',
            modifiedLabel: 'Ativa',
            description: `Subcoleção ${sub} de ${docId}`,
            targetPath: `${currentPath}/${sub}`,
          })
        );
        return subFolders;
      }

      // Odd segments => viewing collection documents as JSON Text Files + optional subfolder per doc with subcollections
      const out: ExplorerEntry[] = [];
      for (const docItem of dbDocs) {
        if (docItem.subCollections.length > 0) {
          out.push({
            key: `docdir-${docItem.id}`,
            name: docItem.id,
            kind: 'folder',
            typeLabel: 'Pasta de Subcoleções',
            sizeLabel: `${docItem.subCollections.length} pastas`,
            modifiedLabel: docItem.updatedAtLabel,
            description: `Contém: ${docItem.subCollections.join(', ')}`,
            targetPath: `${currentPath}/${docItem.id}`,
          });
        }
        out.push({
          key: `docjson-${docItem.id}`,
          name: `${docItem.id}.json`,
          kind: 'text-json',
          typeLabel: 'Arquivo de Texto (.json)',
          sizeLabel: formatByteSize(docItem.byteSize),
          modifiedLabel: docItem.updatedAtLabel,
          description: `Documento em ${docItem.collectionPath}/${docItem.id}`,
          jsonDoc: docItem,
        });
      }
      return out;
    }

    return [];
  }, [currentPath, extensions, pages.length, dbDocs]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.typeLabel.toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q)
    );
  }, [entries, search]);

  const selectedEntry = entries.find((e) => e.key === selectedKey) ?? null;

  const openEntry = (entry: ExplorerEntry) => {
    setContextMenu(null);
    if (entry.kind === 'folder' && entry.targetPath) {
      navigateTo(entry.targetPath);
      return;
    }

    if (entry.kind === 'app-editable' && entry.extension) {
      const ext = entry.extension;
      setConfirmDeleteExt(false);
      setExtError(null);
      setEditingExt({
        original: ext,
        extId: ext.extId,
        name: ext.name,
        fileName: ext.fileName,
        version: ext.version,
        category: ext.category,
        description: ext.description,
        enabled: ext.enabled,
        configJson: ext.configJson,
        sourceCode: ext.sourceCode,
        tab: 'source',
      });
      return;
    }

    if (entry.kind === 'text-json') {
      setConfirmDeleteJson(false);
      setJsonEditorError(null);
      if (entry.virtualJsonText !== undefined) {
        setEditingJson({
          title: entry.name,
          collectionPath: SYSTEM_CONFIG_DIR,
          docId: entry.name,
          text: entry.virtualJsonText,
          originalData: null,
          readOnly: true,
        });
      } else if (entry.jsonDoc) {
        setEditingJson({
          title: entry.name,
          collectionPath: entry.jsonDoc.collectionPath,
          docId: entry.jsonDoc.id,
          text: entry.jsonDoc.jsonText,
          originalData: entry.jsonDoc.data as Record<string, unknown>,
          readOnly: !isAdmin && entry.jsonDoc.collectionPath === 'extensions',
        });
      }
    }
  };

  const handleOpenNewExtension = () => {
    setConfirmDeleteExt(false);
    setExtError(null);
    setEditingExt({
      original: null,
      extId: '',
      name: 'Nova Extensão',
      fileName: 'nova-extensao.app',
      version: '1.0.0',
      category: 'Utilidade',
      description: 'Aplicação editável armazenada em sistema/extensões/extensões.',
      enabled: true,
      configJson: JSON.stringify({ ativo: true, modo: 'padrao' }, null, 2),
      sourceCode: `// Nova aplicação editável em sistema/extensões/extensões\nexport function initExtension(ctx) {\n  return { ready: true, name: ctx.name };\n}\n`,
      tab: 'source',
    });
  };

  const handleOpenNewJsonDoc = () => {
    if (!currentPath.startsWith(`${FIREBASE_ROOT}/`)) return;
    const colPath = currentPath.slice(`${FIREBASE_ROOT}/`.length);
    if (colPath.split('/').length % 2 === 0) return;

    const template = JSON.stringify(
      {
        titulo: 'Novo registro',
        descricao: 'Documento criado via Navegador de Banco Firebase',
      },
      null,
      2
    );
    setConfirmDeleteJson(false);
    setJsonEditorError(null);
    setEditingJson({
      title: 'novo-arquivo.json',
      collectionPath: colPath,
      docId: `doc-${Date.now()}`,
      text: template,
      originalData: null,
      readOnly: false,
      isNew: true,
    });
  };

  const handleSaveJson = async () => {
    if (!editingJson || editingJson.readOnly) return;
    setJsonEditorError(null);
    try {
      JSON.parse(editingJson.text);
    } catch {
      setJsonEditorError('JSON inválido: verifique vírgulas, chaves e aspas.');
      return;
    }

    const cleanId = editingJson.docId.replace(/\.json$/i, '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
      setJsonEditorError(
        'ID inválido. Use apenas letras, números, hífen (-) ou sublinhado (_).'
      );
      return;
    }

    setSavingJson(true);
    try {
      await saveJsonDocumentFromEditor(
        editingJson.collectionPath,
        cleanId,
        editingJson.text,
        editingJson.originalData
      );
      setEditingJson(null);
      showToast(`Arquivo texto "${cleanId}.json" salvo no Firebase.`);
      await loadCurrentDbFolder();
      if (editingJson.collectionPath === 'extensions') onRefreshExtensions();
    } catch (err) {
      setJsonEditorError(
        err instanceof Error
          ? err.message
          : 'Permissão negada ou esquema inválido para esta coleção.'
      );
    } finally {
      setSavingJson(false);
    }
  };

  const handleDeleteJson = async () => {
    if (!editingJson || editingJson.readOnly || editingJson.isNew) return;
    setSavingJson(true);
    try {
      await deleteDatabaseDocument(editingJson.collectionPath, editingJson.docId);
      setEditingJson(null);
      setConfirmDeleteJson(false);
      showToast(`"${editingJson.docId}.json" excluído da coleção.`);
      await loadCurrentDbFolder();
    } catch (err) {
      setJsonEditorError(
        err instanceof Error ? err.message : 'Não foi possível excluir este documento.'
      );
    } finally {
      setSavingJson(false);
    }
  };

  const handleSaveExtension = async () => {
    if (!editingExt) return;
    setExtError(null);
    if (!isAdmin) {
      setExtError('Apenas administradores podem criar ou editar arquivos de aplicação.');
      return;
    }
    try {
      JSON.parse(editingExt.configJson || '{}');
    } catch {
      setExtError('A Configuração JSON está inválida. Corrija a sintaxe antes de salvar.');
      return;
    }
    if (!editingExt.name.trim()) {
      setExtError('Informe um nome para a aplicação.');
      return;
    }

    setSavingExt(true);
    try {
      if (editingExt.original) {
        await updateExtensionApp(editingExt.original, {
          name: editingExt.name.trim(),
          fileName: editingExt.fileName.trim() || `${editingExt.original.extId}.app`,
          version: editingExt.version.trim() || '1.0.0',
          category: editingExt.category.trim() || 'Geral',
          description: editingExt.description.trim(),
          enabled: editingExt.enabled,
          configJson: editingExt.configJson,
          sourceCode: editingExt.sourceCode,
        });
        showToast(`Extensão "${editingExt.fileName}" atualizada.`);
      } else {
        await createExtensionApp(user, {
          extId: editingExt.extId.trim() || undefined,
          name: editingExt.name.trim(),
          fileName: editingExt.fileName.trim(),
          version: editingExt.version.trim() || '1.0.0',
          category: editingExt.category.trim() || 'Geral',
          description: editingExt.description.trim(),
          enabled: editingExt.enabled,
          configJson: editingExt.configJson,
          sourceCode: editingExt.sourceCode,
        });
        showToast(`Nova extensão criada em sistema/extensões/extensões.`);
      }
      setEditingExt(null);
      onRefreshExtensions();
    } catch (err) {
      setExtError(
        err instanceof Error ? err.message : 'Erro ao salvar extensão no Firebase.'
      );
    } finally {
      setSavingExt(false);
    }
  };

  const handleToggleExtEnabled = async (ext: ExtensionApp) => {
    if (!isAdmin) {
      showToast('Apenas administradores podem ativar/desativar extensões.');
      return;
    }
    await updateExtensionApp(ext, {
      name: ext.name,
      fileName: ext.fileName,
      version: ext.version,
      category: ext.category,
      description: ext.description,
      enabled: !ext.enabled,
      configJson: ext.configJson,
      sourceCode: ext.sourceCode,
    });
    showToast(`${ext.name} ${!ext.enabled ? 'ativada' : 'desativada'}.`);
  };

  const handleDeleteExt = async () => {
    if (!editingExt?.original || !isAdmin) return;
    setSavingExt(true);
    try {
      await deleteExtensionApp(editingExt.original.extId);
      setEditingExt(null);
      setConfirmDeleteExt(false);
      showToast('Aplicação removida de sistema/extensões/extensões.');
    } catch (err) {
      setExtError(
        err instanceof Error ? err.message : 'Erro ao remover aplicação.'
      );
    } finally {
      setSavingExt(false);
    }
  };

  const downloadTextFile = (filename: string, text: string) => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 1600);
    } catch {
      showToast('Não foi possível copiar o texto.');
    }
  };

  const breadcrumbs = currentPath.split('/').filter(Boolean);
  const canCreateExtension = currentPath === SYSTEM_EXT_DIR && isAdmin;
  const canCreateJsonDoc =
    currentPath.startsWith(`${FIREBASE_ROOT}/`) &&
    currentPath.slice(`${FIREBASE_ROOT}/`.length).split('/').filter(Boolean).length % 2 === 1 &&
    isAdmin;

  const entryIcon = (entry: ExplorerEntry, large = false) => {
    const size = large ? 'h-9 w-9' : 'h-4 w-4 shrink-0';
    if (entry.kind === 'folder') {
      return <Folder className={`${size} text-amber-500 dark:text-amber-400`} />;
    }
    if (entry.kind === 'app-editable') {
      return (
        <AppWindow
          className={`${size} ${
            entry.extension?.enabled
              ? 'text-sky-600 dark:text-sky-400'
              : 'text-slate-400'
          }`}
        />
      );
    }
    return <FileText className={`${size} text-emerald-600 dark:text-emerald-400`} />;
  };

  const toggleTree = (id: string) =>
    setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div
      className="relative flex h-full flex-col bg-white text-slate-900 dark:bg-slate-950/70 dark:text-slate-100"
      onClick={() => setContextMenu(null)}
    >
      {/* OS Explorer Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={goBack}
            disabled={historyIdx === 0}
            title="Voltar"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goForward}
            disabled={historyIdx >= history.length - 1}
            title="Avançar"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goUp}
            disabled={currentPath === SYSTEM_ROOT || currentPath === FIREBASE_ROOT}
            title="Pasta acima"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              void loadCurrentDbFolder();
              onRefreshExtensions();
            }}
            title="Atualizar"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${loadingDb ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Clickable Breadcrumb Address Bar */}
        <div className="flex min-w-[200px] flex-1 items-center gap-1 overflow-x-auto rounded-lg border border-slate-300/80 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950">
          <HardDrive className="mr-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
          {breadcrumbs.map((seg, i) => {
            const pathSoFar = breadcrumbs.slice(0, i + 1).join('/');
            return (
              <React.Fragment key={pathSoFar}>
                {i > 0 && <ChevronRight className="h-3 w-3 shrink-0 text-slate-400" />}
                <button
                  type="button"
                  onClick={() => navigateTo(pathSoFar)}
                  className={`shrink-0 rounded px-1.5 py-0.5 whitespace-nowrap hover:bg-slate-100 dark:hover:bg-slate-800 ${
                    i === breadcrumbs.length - 1
                      ? 'font-semibold text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {seg === 'firebase' ? 'Banco Firebase' : seg}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative w-44 sm:w-52">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar pasta..."
            className="w-full rounded-lg border border-slate-300/80 bg-white py-1 pr-2 pl-8 text-xs focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        {/* View Toggle */}
        <div className="inline-flex rounded-lg border border-slate-300/80 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950">
          <button
            type="button"
            title="Visualização em lista"
            onClick={() => setViewMode('list')}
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
            onClick={() => setViewMode('grid')}
            className={`rounded p-1 ${
              viewMode === 'grid'
                ? 'bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-white'
                : 'text-slate-500'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
        </div>

        {canCreateExtension && (
          <button
            type="button"
            onClick={handleOpenNewExtension}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova Extensão
          </button>
        )}

        {canCreateJsonDoc && (
          <button
            type="button"
            onClick={handleOpenNewJsonDoc}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Arquivo JSON
          </button>
        )}
      </div>

      {toast && (
        <div className="border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {toast}
        </div>
      )}

      {/* Body: Left Sidebar Tree + Main Folder View */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Directory Tree Sidebar */}
        <aside className="hidden w-56 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50/70 p-2 text-xs md:block dark:border-slate-800 dark:bg-slate-900/50">
          <p className="px-2 pt-1 pb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Arquivos do Sistema
          </p>

          {/* sistema */}
          <div>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => toggleTree('sistema')}
                className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                {expandedNodes['sistema'] ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => navigateTo(SYSTEM_ROOT)}
                className={`flex flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left ${
                  currentPath === SYSTEM_ROOT
                    ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
                    : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span className="truncate">sistema</span>
              </button>
            </div>

            {expandedNodes['sistema'] && (
              <div className="ml-4 space-y-0.5">
                {/* sistema/extensões */}
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => toggleTree('sistema/extensões')}
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    {expandedNodes['sistema/extensões'] ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo(SYSTEM_EXT_PARENT)}
                    className={`flex flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left ${
                      currentPath === SYSTEM_EXT_PARENT
                        ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
                        : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    <span className="truncate">extensões</span>
                  </button>
                </div>

                {expandedNodes['sistema/extensões'] && (
                  <button
                    type="button"
                    onClick={() => navigateTo(SYSTEM_EXT_DIR)}
                    className={`ml-5 flex w-[calc(100%-1.25rem)] items-center gap-1.5 rounded-md px-1.5 py-1 text-left ${
                      currentPath === SYSTEM_EXT_DIR
                        ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
                        : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Folder className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                    <span className="truncate">extensões</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => navigateTo(SYSTEM_CONFIG_DIR)}
                  className={`ml-5 flex w-[calc(100%-1.25rem)] items-center gap-1.5 rounded-md px-1.5 py-1 text-left ${
                    currentPath === SYSTEM_CONFIG_DIR
                      ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
                      : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span className="truncate">config</span>
                </button>
              </div>
            )}
          </div>

          <div className="my-3 h-px bg-slate-200 dark:bg-slate-800" />

          <p className="px-2 pb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Administração Firebase
          </p>

          <div>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => toggleTree('firebase')}
                className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                {expandedNodes['firebase'] ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => navigateTo(FIREBASE_ROOT)}
                className={`flex flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left ${
                  currentPath === FIREBASE_ROOT
                    ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
                    : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <Database className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                <span className="truncate">Banco Firebase</span>
              </button>
            </div>

            {expandedNodes['firebase'] && (
              <div className="ml-5 space-y-0.5">
                {ROOT_FIRESTORE_FOLDERS.map((col) => {
                  const p = `${FIREBASE_ROOT}/${col.id}`;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => navigateTo(p)}
                      className={`flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left ${
                        currentPath.startsWith(p)
                          ? 'bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300'
                          : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span className="truncate">{col.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {onOpenAdminSection && (
            <>
              <div className="my-3 h-px bg-slate-200 dark:bg-slate-800" />
              <p className="px-2 pb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Administração da Wiki
              </p>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => onOpenAdminSection('explorer', { explorerFilter: 'categories' })}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span className="truncate">Categorias & Índice</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAdminSection('settings', { initialPath: 'administracao/configuracoes' })}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  <Folder className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span className="truncate">Configurações</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAdminSection('settings', { initialPath: 'administracao/usuario' })}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  <Folder className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                  <span className="truncate">Página do Usuário</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAdminSection('recent')}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  <Folder className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                  <span className="truncate">Artigos Recentes</span>
                </button>
              </div>
            </>
          )}
        </aside>

        {/* Main Content Pane */}
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          {dbError && (
            <div className="m-4 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{dbError}</span>
            </div>
          )}

          {loadingDb ? (
            <div className="flex h-40 items-center justify-center gap-2 text-xs text-slate-500">
              <RefreshCw className="h-4 w-4 animate-spin text-sky-500" />
              Carregando conteúdo da pasta...
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              <FolderOpen className="mb-2 h-8 w-8 opacity-45" />
              <p>Esta pasta está vazia ou nenhum item corresponde à busca.</p>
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
                    Modificado
                  </th>
                  <th className="border-b border-slate-200 px-3.5 py-2 text-right font-semibold dark:border-slate-800">
                    Tamanho
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredEntries.map((entry) => {
                  const selected = selectedKey === entry.key;
                  return (
                    <tr
                      key={entry.key}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedKey(entry.key);
                        setContextMenu(null);
                      }}
                      onDoubleClick={() => openEntry(entry)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedKey(entry.key);
                        setContextMenu({ x: e.clientX, y: e.clientY, entry });
                      }}
                      className={`cursor-pointer select-none transition-colors ${
                        selected
                          ? 'bg-sky-500/15 text-slate-950 dark:text-white'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                      }`}
                    >
                      <td className="px-3.5 py-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {entryIcon(entry)}
                          <div className="min-w-0">
                            <p className="truncate font-medium">{entry.name}</p>
                            {entry.extension && (
                              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                                {entry.extension.name} · v{entry.extension.version} ·{' '}
                                {entry.extension.enabled ? 'Ativa' : 'Desativada'}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3.5 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {entry.typeLabel}
                      </td>
                      <td className="hidden px-3.5 py-2 font-mono-wiki whitespace-nowrap text-slate-500 tabular-nums sm:table-cell dark:text-slate-400">
                        {entry.modifiedLabel}
                      </td>
                      <td className="px-3.5 py-2 text-right font-mono-wiki whitespace-nowrap text-slate-500 tabular-nums dark:text-slate-400">
                        {entry.sizeLabel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {filteredEntries.map((entry) => {
                const selected = selectedKey === entry.key;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedKey(entry.key);
                      setContextMenu(null);
                    }}
                    onDoubleClick={() => openEntry(entry)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedKey(entry.key);
                      setContextMenu({ x: e.clientX, y: e.clientY, entry });
                    }}
                    className={`flex flex-col items-center gap-1.5 rounded-xl p-3 text-center transition-colors ${
                      selected
                        ? 'bg-sky-500/15 ring-1 ring-sky-500/50'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-900/70'
                    }`}
                  >
                    {entryIcon(entry, true)}
                    <span className="line-clamp-2 w-full text-xs font-medium break-words">
                      {entry.name}
                    </span>
                    <span className="line-clamp-1 text-[10px] text-slate-500 dark:text-slate-400">
                      {entry.kind === 'folder'
                        ? 'Pasta'
                        : entry.kind === 'app-editable'
                        ? 'Aplicação Editável'
                        : 'Arquivo Texto'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* OS Explorer Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <span className="tabular-nums">
          {filteredEntries.length}{' '}
          {filteredEntries.length === 1 ? 'item' : 'itens'}
          {selectedEntry ? ` · Selecionado: ${selectedEntry.name} (${selectedEntry.typeLabel})` : ''}
        </span>
        <span className="font-mono-wiki truncate">{currentPath}</span>
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 210),
            top: Math.min(contextMenu.y, window.innerHeight - 200),
          }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[980] w-48 overflow-hidden rounded-xl border border-slate-300 bg-white/95 p-1 text-xs text-slate-900 shadow-2xl backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100"
        >
          <button
            type="button"
            onClick={() => openEntry(contextMenu.entry)}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {contextMenu.entry.kind === 'folder' ? 'Abrir pasta' : 'Abrir / Editar'}
          </button>
          {contextMenu.entry.extension && isAdmin && (
            <button
              type="button"
              onClick={() => {
                void handleToggleExtEnabled(contextMenu.entry.extension!);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Power className="h-3.5 w-3.5" />
              {contextMenu.entry.extension.enabled ? 'Desativar' : 'Ativar'}
            </button>
          )}
          {contextMenu.entry.kind !== 'folder' && (
            <button
              type="button"
              onClick={() => {
                const e = contextMenu.entry;
                const payload =
                  e.virtualJsonText ??
                  e.jsonDoc?.jsonText ??
                  JSON.stringify(e.extension, null, 2);
                downloadTextFile(e.name, payload);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar arquivo
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void copyText(
                contextMenu.entry.targetPath ??
                  `${currentPath}/${contextMenu.entry.name}`
              );
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Copy className="h-3.5 w-3.5" />
            Copiar caminho
          </button>
        </div>
      )}

      {/* Modal: JSON Text File Editor */}
      {editingJson && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="flex h-full max-h-[520px] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">
                    {editingJson.title} — Arquivo de Texto (.json)
                  </p>
                  <p className="truncate font-mono-wiki text-[10px] text-slate-500">
                    {editingJson.collectionPath}/{editingJson.docId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingJson(null)}
                className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editingJson.isNew && (
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                <label className="font-medium">Nome do arquivo (ID):</label>
                <input
                  value={editingJson.docId}
                  onChange={(e) =>
                    setEditingJson((cur) =>
                      cur ? { ...cur, docId: e.target.value } : null
                    )
                  }
                  className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 font-mono-wiki text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <span className="font-mono-wiki text-slate-500">.json</span>
              </div>
            )}

            {jsonEditorError && (
              <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-700 dark:text-rose-200">
                {jsonEditorError}
              </div>
            )}

            <textarea
              value={editingJson.text}
              readOnly={editingJson.readOnly}
              onChange={(e) =>
                setEditingJson((cur) => (cur ? { ...cur, text: e.target.value } : null))
              }
              className="min-h-0 flex-1 resize-none bg-slate-950 p-4 font-mono-wiki text-xs leading-relaxed text-slate-100 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono-wiki tabular-nums">
                  {formatByteSize(new Blob([editingJson.text]).size)}
                </span>
                <button
                  type="button"
                  onClick={() => void copyText(editingJson.text)}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  {copiedKey ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copiar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      editingJson.title.endsWith('.json')
                        ? editingJson.title
                        : `${editingJson.docId}.json`,
                      editingJson.text
                    )
                  }
                  className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar
                </button>
              </div>

              <div className="flex items-center gap-2">
                {!editingJson.readOnly && !editingJson.isNew && isAdmin && (
                  <>
                    {!confirmDeleteJson ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteJson(true)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleDeleteJson()}
                        className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
                      >
                        Confirmar exclusão
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setEditingJson(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
                >
                  Fechar
                </button>

                {!editingJson.readOnly && (
                  <button
                    type="button"
                    disabled={savingJson}
                    onClick={() => void handleSaveJson()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingJson ? 'Salvando...' : 'Salvar texto JSON'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Editable Application Extension Editor */}
      {editingExt && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="flex h-full max-h-[560px] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2">
                <AppWindow className="h-4 w-4 shrink-0 text-sky-500" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">
                    {editingExt.fileName || 'Nova Extensão'} — Arquivo de Aplicação Editável
                  </p>
                  <p className="truncate font-mono-wiki text-[10px] text-slate-500">
                    {EXTENSIONS_FOLDER_PATH}/{editingExt.fileName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingExt(null)}
                className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex">
                <button
                  type="button"
                  onClick={() =>
                    setEditingExt((c) => (c ? { ...c, tab: 'source' } : null))
                  }
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium ${
                    editingExt.tab === 'source'
                      ? 'border-sky-500 text-sky-600 dark:text-sky-300'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Código da Aplicação
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditingExt((c) => (c ? { ...c, tab: 'config' } : null))
                  }
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium ${
                    editingExt.tab === 'config'
                      ? 'border-sky-500 text-sky-600 dark:text-sky-300'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Configuração (JSON texto)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditingExt((c) => (c ? { ...c, tab: 'meta' } : null))
                  }
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium ${
                    editingExt.tab === 'meta'
                      ? 'border-sky-500 text-sky-600 dark:text-sky-300'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  <Sliders className="h-3.5 w-3.5" />
                  Propriedades
                </button>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={editingExt.enabled}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setEditingExt((c) =>
                      c ? { ...c, enabled: e.target.checked } : null
                    )
                  }
                  className="accent-sky-600"
                />
                {editingExt.enabled ? 'Ativa' : 'Desativada'}
              </label>
            </div>

            {extError && (
              <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-700 dark:text-rose-200">
                {extError}
              </div>
            )}

            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              {editingExt.tab === 'source' && (
                <textarea
                  value={editingExt.sourceCode}
                  readOnly={!isAdmin}
                  onChange={(e) =>
                    setEditingExt((c) =>
                      c ? { ...c, sourceCode: e.target.value } : null
                    )
                  }
                  className="min-h-0 flex-1 resize-none bg-slate-950 p-4 font-mono-wiki text-xs leading-relaxed text-sky-100 focus:outline-none"
                />
              )}

              {editingExt.tab === 'config' && (
                <textarea
                  value={editingExt.configJson}
                  readOnly={!isAdmin}
                  onChange={(e) =>
                    setEditingExt((c) =>
                      c ? { ...c, configJson: e.target.value } : null
                    )
                  }
                  className="min-h-0 flex-1 resize-none bg-slate-950 p-4 font-mono-wiki text-xs leading-relaxed text-emerald-100 focus:outline-none"
                />
              )}

              {editingExt.tab === 'meta' && (
                <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Nome da aplicação
                    </label>
                    <input
                      value={editingExt.name}
                      readOnly={!isAdmin}
                      onChange={(e) =>
                        setEditingExt((c) => (c ? { ...c, name: e.target.value } : null))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Nome do arquivo
                    </label>
                    <input
                      value={editingExt.fileName}
                      readOnly={!isAdmin}
                      onChange={(e) =>
                        setEditingExt((c) =>
                          c ? { ...c, fileName: e.target.value } : null
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-wiki text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Versão
                    </label>
                    <input
                      value={editingExt.version}
                      readOnly={!isAdmin}
                      onChange={(e) =>
                        setEditingExt((c) =>
                          c ? { ...c, version: e.target.value } : null
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-wiki text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Categoria
                    </label>
                    <input
                      value={editingExt.category}
                      readOnly={!isAdmin}
                      onChange={(e) =>
                        setEditingExt((c) =>
                          c ? { ...c, category: e.target.value } : null
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Descrição
                    </label>
                    <textarea
                      value={editingExt.description}
                      readOnly={!isAdmin}
                      rows={3}
                      onChange={(e) =>
                        setEditingExt((c) =>
                          c ? { ...c, description: e.target.value } : null
                        )
                      }
                      className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-[11px] text-slate-500">
                      Classificação: <strong>Arquivo de Aplicação Editável</strong> · Localização:{' '}
                      <span className="font-mono-wiki">{EXTENSIONS_FOLDER_PATH}</span>
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `${editingExt.fileName}.json`,
                      JSON.stringify(
                        {
                          name: editingExt.name,
                          fileName: editingExt.fileName,
                          fileType: 'application',
                          folderPath: EXTENSIONS_FOLDER_PATH,
                          version: editingExt.version,
                          category: editingExt.category,
                          enabled: editingExt.enabled,
                          config: editingExt.configJson,
                          sourceCode: editingExt.sourceCode,
                        },
                        null,
                        2
                      )
                    )
                  }
                  className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-200 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar (.json)
                </button>
              </div>

              <div className="flex items-center gap-2">
                {editingExt.original && isAdmin && (
                  <>
                    {!confirmDeleteExt ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteExt(true)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleDeleteExt()}
                        className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
                      >
                        Confirmar exclusão
                      </button>
                    )}
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setEditingExt(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
                >
                  Fechar
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    disabled={savingExt}
                    onClick={() => void handleSaveExtension()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingExt ? 'Salvando...' : 'Salvar aplicação'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
