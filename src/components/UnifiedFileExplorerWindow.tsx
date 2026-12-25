import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FolderPlus,
  FileText,
  AppWindow,
  Database,
  RefreshCw,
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
  Compass,
  History,
  Settings,
  User as UserIcon,
  Users,
  Bookmark,
  FilePenLine,
  Bell,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Palette,
  Image as ImageIcon,
  RotateCcw,
  LogOut,
  Tag,
  BookOpen,
  FilePlus,
  Info,
  ArrowUp,
  ArrowDown,
  Archive,
  Lock,
  Flame,
  Eye,
  ThumbsUp,
  Pencil,
  Link2,
  FolderX,
  AtSign,
  Layers,
  Music,
  Calculator,
  FileSpreadsheet,
} from 'lucide-react';
import type {
  AppNotification,
  ExtensionApp,
  PublicUser,
  RecentChange,
  ThemeMode,
  WallpaperId,
  WikiNamespace,
  WikiPage,
  WindowKind,
} from '../types/wiki';
import { NAMESPACE_LABELS, STATUS_LABELS } from '../lib/wikitext';
import { WALLPAPERS } from '../lib/assets';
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
import { UserAvatar } from './UserAvatar';
import { UserAvatarEditor } from './UserAvatarEditor';
import { WikiCategoryPicker } from './WikiCategoryPicker';
import {
  ADMIN_ROOT_WIKI_CATEGORY_COUNT,
  ADMIN_SUB_WIKI_CATEGORY_COUNT,
  buildWikiCategoryTree,
  collectWikiCategories,
  getCategoryFolderListing,
  getUncategorizedPages,
  getWikiCategoryBadgeClass,
  getWikiCategoryExplorerPath,
  isAdminOnlyWikiCategory,
  normalizeWikiCategoryName,
  sanitizeWikiCategories,
  type WikiCategoryTreeNode,
} from '../lib/wikiCategories';
import { isMentionNotification } from '../lib/wikiMentions';
import { getPageVerificationState } from '../services/verificationService';
import {
  fetchContributors,
  isVerifiedLoggedInUser,
  updatePublicBio,
  updateWikiPage,
} from '../services/wikiService';
import { OsExplorerChrome, type BreadcrumbItem } from './OsExplorerChrome';

const ROOT_PATH = 'raiz';
const SYSTEM_ROOT = 'sistema';
const SYSTEM_EXT_PARENT = 'sistema/extensões';
const SYSTEM_EXT_DIR = EXTENSIONS_FOLDER_PATH; // 'sistema/extensões/extensões'
const SYSTEM_CONFIG_DIR = 'sistema/config';
const FIREBASE_ROOT = 'firebase';
const INDICE_ROOT = 'indice';
const RECENT_ROOT = 'artigos-recentes';
const SETTINGS_ROOT = 'configuracoes';
const USER_ROOT = 'usuario';
const CONTRIBUTORS_ROOT = 'contribuidores';
const APPS_ROOT = 'aplicativos';

const DEFAULT_SYSTEM_CONFIG_FILES = [
  {
    name: 'firebase-config-resumo.json',
    description: 'Configuração lógica do banco Firestore (somente leitura)',
    content: JSON.stringify(
      {
        sistema: 'Wiki Desktop',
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
        name: 'Wiki Desktop',
        modules: ['MediaWiki', 'Wikidot', 'Fandom', 'DesktopOS', 'UnifiedExplorer'],
        namespaces: ['artigo', 'arquivo', 'lore', 'guia', 'sistema', 'rascunho'],
      },
      null,
      2
    ),
  },
];

const ACTION_LABELS: Record<RecentChange['action'], string> = {
  create: 'Criação',
  edit: 'Edição',
  comment: 'Discussão',
  vote: 'Voto',
  status: 'Estado',
};

const SEGMENT_LABELS: Record<string, string> = {
  raiz: 'Raiz',
  sistema: 'sistema',
  extensões: 'extensões',
  config: 'config',
  firebase: 'Banco Firebase',
  indice: 'Categorias & Índice',
  todas: 'Todas as Páginas',
  categorias: 'Categorias',
  'sem-categoria': 'Sem categoria',
  tags: 'Tags',
  namespaces: 'Namespaces',
  populares: 'Mais Vistas',
  verificadas: 'Verificadas',
  protegidas: 'Protegidas',
  arquivadas: 'Arquivadas',
  vigias: 'Vigias',
  rascunhos: 'Rascunhos',
  'artigos-recentes': 'Artigos Recentes',
  todos: 'Todos os Registros',
  create: 'Criações',
  edit: 'Edições',
  comment: 'Discussões',
  status: 'Alterações de Estado',
  configuracoes: 'Configurações da Wiki',
  'papel-de-parede': 'Papel de Parede',
  aparencia: 'Aparência',
  manutencao: 'Manutenção & Backup',
  usuario: 'Página do Usuário',
  perfil: 'Perfil Público',
  notificacoes: 'Notificações',
  conta: 'Conta & Sessão',
  contribuidores: 'Contribuidores',
  aplicativos: 'Aplicativos',
};

type EntryKind = 'folder' | 'text-json' | 'app-editable' | 'wiki-article' | 'shortcut';
type SortField = 'name' | 'type' | 'modified' | 'size';

interface ExplorerEntry {
  key: string;
  name: string;
  kind: EntryKind;
  typeLabel: string;
  sizeLabel: string;
  modifiedLabel: string;
  description?: string;
  targetPath?: string;
  pageId?: string;
  page?: WikiPage;
  categoryName?: string;
  namespaceKey?: WikiNamespace;
  sortModified?: number;
  sortMetric?: number;
  externalAction?: 'wiki-home' | 'sandbox' | 'newpage' | 'app-docs' | 'app-gimp' | 'app-midi' | 'app-calc' | 'app-sheets';
  jsonDoc?: JsonDocItem;
  virtualJsonText?: string;
  extension?: ExtensionApp;
  icon?: React.ReactNode;
}

export interface UnifiedFileExplorerWindowProps {
  user: User;
  isAdmin: boolean;
  canManageUsers?: boolean;
  publicUser: PublicUser | null;
  wallpaper: WallpaperId;
  theme: ThemeMode;
  initialPath?: string;
  extensions: ExtensionApp[];
  pages: WikiPage[];
  drafts: WikiPage[];
  recentChanges: RecentChange[];
  watchlistIds: string[];
  notifications: AppNotification[];
  onRefreshExtensions: () => void;
  onOpenWikiPage: (
    pageId: string,
    initialTab?: 'read' | 'talk' | 'edit' | 'history' | 'source'
  ) => void;
  onOpenNewPage: (opts?: {
    initialCategory?: string;
    initialNamespace?: WikiNamespace;
  }) => void;
  onOpenSandbox: () => void;
  onOpenApp?: (kind: WindowKind) => void;
  onOpenSystemProperties?: () => void;
  onChangeWallpaper: (wp: WallpaperId) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onResetIcons: () => void;
  onProfileUpdated: (displayName: string, bio: string) => void;
  onToggleWatchlist: (pageId: string) => void;
  onMarkNotifRead: (id: string) => void;
  onDeleteNotif: (id: string) => void;
  onLogout: () => void;
}

export function UnifiedFileExplorerWindow({
  user,
  isAdmin,
  canManageUsers = false,
  publicUser,
  wallpaper,
  theme,
  initialPath,
  extensions,
  pages,
  drafts,
  recentChanges,
  watchlistIds,
  notifications,
  onRefreshExtensions,
  onOpenWikiPage,
  onOpenNewPage,
  onOpenSandbox,
  onOpenApp,
  onOpenSystemProperties,
  onChangeWallpaper,
  onChangeTheme,
  onResetIcons,
  onProfileUpdated,
  onToggleWatchlist,
  onMarkNotifRead,
  onDeleteNotif,
  onLogout,
}: UnifiedFileExplorerWindowProps) {
  const canAccessAdminCategories = Boolean(isAdmin || canManageUsers);
  const startPath = initialPath && initialPath.trim() ? initialPath : ROOT_PATH;
  const [history, setHistory] = useState<string[]>([startPath]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const currentPath = history[historyIdx] ?? ROOT_PATH;

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [search, setSearch] = useState('');
  const [globalWikiSearch, setGlobalWikiSearch] = useState(true);
  const [sortBy, setSortBy] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    entry: ExplorerEntry;
  } | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    sistema: false,
    'sistema/extensões': true,
    firebase: false,
    indice: true,
    'indice/categorias': true,
    'indice/namespaces': false,
    configuracoes: false,
    usuario: false,
  });

  // Category manager modal state
  const [editingCategoriesPage, setEditingCategoriesPage] = useState<WikiPage | null>(
    null
  );
  const [draftCategories, setDraftCategories] = useState<string[]>([]);
  const [savingCategories, setSavingCategories] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Live Firestore collection docs
  const [dbDocs, setDbDocs] = useState<JsonDocItem[]>([]);
  const [loadingDb, setLoadingDb] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Contributors
  const [contributors, setContributors] = useState<PublicUser[]>([]);
  const [loadingContribs, setLoadingContribs] = useState(false);

  // Profile form state
  const [displayName, setDisplayName] = useState(publicUser?.displayName || '');
  const [bio, setBio] = useState(publicUser?.bio || '');
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  // JSON Editor modal state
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

  // Extension Editor modal state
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

  useEffect(() => {
    setDisplayName(publicUser?.displayName || '');
    setBio(publicUser?.bio || '');
  }, [publicUser?.displayName, publicUser?.bio]);

  useEffect(() => {
    const target = initialPath && initialPath.trim() ? initialPath : ROOT_PATH;
    if (target === currentPath) return;
    setHistory((prev) => {
      const next = [...prev.slice(0, historyIdx + 1), target];
      setHistoryIdx(next.length - 1);
      return next;
    });
    setSelectedKey(null);
    setContextMenu(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  const navigateTo = useCallback(
    (nextPath: string) => {
      const normalized = nextPath.trim() || ROOT_PATH;
      setSelectedKey(null);
      setContextMenu(null);
      setDbError(null);
      if (normalized === currentPath) return;
      setHistory((prev) => {
        const next = [...prev.slice(0, historyIdx + 1), normalized];
        setHistoryIdx(next.length - 1);
        return next;
      });
    },
    [currentPath, historyIdx]
  );

  const goBack = () => {
    if (historyIdx > 0) {
      setHistoryIdx((i) => i - 1);
      setSelectedKey(null);
      setContextMenu(null);
    }
  };

  const goForward = () => {
    if (historyIdx < history.length - 1) {
      setHistoryIdx((i) => i + 1);
      setSelectedKey(null);
      setContextMenu(null);
    }
  };

  const goUp = () => {
    if (currentPath === ROOT_PATH) return;
    const parts = currentPath.split('/').filter(Boolean);
    if (parts.length <= 1) {
      navigateTo(ROOT_PATH);
      return;
    }
    parts.pop();
    navigateTo(parts.join('/'));
  };

  // Load Firestore collection docs when viewing a Firebase collection folder
  const loadCurrentDbFolder = useCallback(async () => {
    if (!currentPath.startsWith(`${FIREBASE_ROOT}/`)) {
      setDbDocs([]);
      return;
    }
    const collectionPath = currentPath.slice(`${FIREBASE_ROOT}/`.length);
    const segments = collectionPath.split('/').filter(Boolean);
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

  // Load contributors when viewing contribuidores
  useEffect(() => {
    if (currentPath !== CONTRIBUTORS_ROOT) return;
    let active = true;
    setLoadingContribs(true);
    void fetchContributors()
      .then((list) => {
        if (active) setContributors(list);
      })
      .finally(() => {
        if (active) setLoadingContribs(false);
      });
    return () => {
      active = false;
    };
  }, [currentPath]);

  const categoryOptions = useMemo(
    () => collectWikiCategories(pages, true, canAccessAdminCategories),
    [pages, canAccessAdminCategories]
  );

  const categoryTree = useMemo(
    () => buildWikiCategoryTree(pages, true, canAccessAdminCategories),
    [pages, canAccessAdminCategories]
  );

  const categoriesMap = useMemo(
    () => categoryOptions.map((c) => [c.name, c.pages] as const),
    [categoryOptions]
  );

  const uncategorizedPages = useMemo(
    () => getUncategorizedPages(pages),
    [pages]
  );

  const verifiedPages = useMemo(
    () => pages.filter((p) => getPageVerificationState(p) === 'verified'),
    [pages]
  );

  const protectedPages = useMemo(
    () => pages.filter((p) => p.status === 'protected'),
    [pages]
  );

  const archivedPages = useMemo(
    () => pages.filter((p) => p.status === 'archived'),
    [pages]
  );

  const popularPages = useMemo(
    () => [...pages].sort((a, b) => b.viewsCount - a.viewsCount),
    [pages]
  );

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

  const watchlistPages = useMemo(
    () => pages.filter((p) => watchlistIds.includes(p.id)),
    [pages, watchlistIds]
  );

  const allAccessibleWikiPages = useMemo(
    () => [...pages, ...drafts],
    [pages, drafts]
  );

  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const canEditPageCategories = useCallback(
    (p: WikiPage) => {
      if (!isVerifiedLoggedInUser(user)) return false;
      if (publicUser?.status && publicUser.status !== 'active') return false;
      return isAdmin || p.status === 'published' || (p.status === 'draft' && p.authorId === user.uid);
    },
    [user, publicUser?.status, isAdmin]
  );

  const currentCategoryPrefix = useMemo(() => {
    if (!currentPath.startsWith(`${INDICE_ROOT}/categorias/`)) return null;
    const raw = currentPath.slice(`${INDICE_ROOT}/categorias/`.length);
    const decoded = raw
      .split('/')
      .filter(Boolean)
      .map((s) => decodeURIComponent(s))
      .join('/');
    return normalizeWikiCategoryName(decoded) || null;
  }, [currentPath]);

  const isRestrictedAdminCategoryView = Boolean(
    currentCategoryPrefix &&
      isAdminOnlyWikiCategory(currentCategoryPrefix) &&
      !canAccessAdminCategories
  );

  const currentNamespaceKey = useMemo<WikiNamespace | null>(() => {
    if (!currentPath.startsWith(`${INDICE_ROOT}/namespaces/`)) return null;
    const raw = currentPath.slice(`${INDICE_ROOT}/namespaces/`.length).split('/')[0];
    if (!raw) return null;
    const decoded = decodeURIComponent(raw) as WikiNamespace;
    return decoded in NAMESPACE_LABELS ? decoded : null;
  }, [currentPath]);

  const getPageUpdatedMs = (p: WikiPage) => {
    if (!p.updatedAt) return 0;
    if (typeof p.updatedAt.toMillis === 'function') return p.updatedAt.toMillis();
    if (typeof p.updatedAt.toDate === 'function') return p.updatedAt.toDate().getTime();
    return 0;
  };

  const formatShortDate = (p: WikiPage) => {
    const ms = getPageUpdatedMs(p);
    if (!ms) return '—';
    return new Date(ms).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const pageToEntry = useCallback(
    (p: WikiPage, keyPrefix = 'pg'): ExplorerEntry => {
      const vState = getPageVerificationState(p);
      const catsLabel = p.categories.length > 0 ? p.categories.slice(0, 2).join(', ') : 'Sem categoria';
      return {
        key: `${keyPrefix}-${p.id}`,
        name: p.title,
        kind: 'wiki-article',
        typeLabel: `${NAMESPACE_LABELS[p.namespace] || p.namespace} · ${catsLabel}`,
        sizeLabel: `${p.viewsCount}v · ${p.rating > 0 ? `+${p.rating}` : p.rating} · r${p.revisionCount}`,
        modifiedLabel: formatShortDate(p),
        sortModified: getPageUpdatedMs(p),
        sortMetric: p.viewsCount,
        description: p.subtitle || p.slug,
        pageId: p.id,
        page: p,
        icon:
          vState === 'verified' ? (
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
          ) : p.status === 'protected' ? (
            <Lock className="h-4 w-4 shrink-0 text-sky-500" />
          ) : p.status === 'archived' ? (
            <Archive className="h-4 w-4 shrink-0 text-amber-500" />
          ) : p.status === 'draft' ? (
            <FilePenLine className="h-4 w-4 shrink-0 text-emerald-500" />
          ) : (
            <FileText className="h-4 w-4 shrink-0 text-sky-500" />
          ),
      };
    },
    []
  );

  // Determine whether the current path renders an interactive settings/user/contributors panel instead of a folder listing
  const activePanelLeaf = useMemo(() => {
    const parts = currentPath.split('/').filter(Boolean);
    if (parts[0] === SETTINGS_ROOT && parts.length === 2) return parts[1];
    if (parts[0] === USER_ROOT && parts.length === 2) return `user:${parts[1]}`;
    if (currentPath === CONTRIBUTORS_ROOT) return 'contribuidores';
    return null;
  }, [currentPath]);

  // Build folder/file entries for current path
  const entries = useMemo<ExplorerEntry[]>(() => {
    // 1. ROOT DIRECTORY (/) — links directly to every navigation page/section!
    if (currentPath === ROOT_PATH) {
      return [
        {
          key: 'root-wiki-home',
          name: 'Wiki Desktop (Início)',
          kind: 'shortcut',
          typeLabel: 'Atalho de Navegação',
          sizeLabel: `${pages.length} artigos`,
          modifiedLabel: 'Portal',
          description: 'Abrir o portal principal da enciclopédia Wiki Desktop',
          externalAction: 'wiki-home',
          icon: <BookOpen className="h-4 w-4 text-sky-500" />,
        },
        {
          key: 'root-indice',
          name: 'Categorias & Índice',
          kind: 'folder',
          typeLabel: 'Pasta de Navegação',
          sizeLabel: `${categoryTree.length} grupos (${categoriesMap.length} total)`,
          modifiedLabel: 'Wiki',
          description: 'Todas as páginas, categorias, tags, namespaces, vigias e rascunhos',
          targetPath: INDICE_ROOT,
          icon: <Compass className="h-4 w-4 text-indigo-500" />,
        },
        {
          key: 'root-recent',
          name: 'Artigos Recentes',
          kind: 'folder',
          typeLabel: 'Pasta de Navegação',
          sizeLabel: `${recentChanges.length} registros`,
          modifiedLabel: 'Atividade',
          description: 'Criações, edições, discussões e alterações de estado',
          targetPath: RECENT_ROOT,
          icon: <History className="h-4 w-4 text-amber-500" />,
        },
        {
          key: 'root-aplicativos',
          name: 'Aplicativos',
          kind: 'folder',
          typeLabel: 'Pasta de Aplicativos',
          sizeLabel: '5 aplicativos',
          modifiedLabel: 'Sistema',
          description: 'Editores de Texto, Planilhas (Excel & Sheets), Imagem (GIMP), MIDI e Calculadora',
          targetPath: APPS_ROOT,
          icon: <FolderOpen className="h-4 w-4 text-violet-500" />,
        },
        {
          key: 'root-sistema',
          name: 'sistema',
          kind: 'folder',
          typeLabel: 'Pasta Principal do Sistema',
          sizeLabel: '2 subpastas',
          modifiedLabel: 'Sistema',
          description: 'Contém extensões/extensões (aplicações editáveis) e config (.json)',
          targetPath: SYSTEM_ROOT,
          icon: <FolderOpen className="h-4 w-4 text-amber-500" />,
        },
        {
          key: 'root-firebase',
          name: 'Banco Firebase',
          kind: 'folder',
          typeLabel: 'Pasta de Administração',
          sizeLabel: `${ROOT_FIRESTORE_FOLDERS.length} coleções`,
          modifiedLabel: 'Firestore',
          description: 'Coleções como pastas e documentos JSON como arquivos texto',
          targetPath: FIREBASE_ROOT,
          icon: <Database className="h-4 w-4 text-sky-500" />,
        },
        {
          key: 'root-config',
          name: 'Configurações da Wiki',
          kind: 'folder',
          typeLabel: 'Pasta de Administração',
          sizeLabel: '3 seções',
          modifiedLabel: 'Sistema',
          description: 'Papel de parede, aparência (tema), backup .json e organização de ícones',
          targetPath: SETTINGS_ROOT,
          icon: <Settings className="h-4 w-4 text-emerald-500" />,
        },
        {
          key: 'root-usuario',
          name: 'Página do Usuário',
          kind: 'folder',
          typeLabel: 'Pasta do Usuário',
          sizeLabel: '5 abas',
          modifiedLabel: publicUser?.displayName || 'Perfil',
          description: 'Perfil público, vigias, rascunhos, notificações e conta Google',
          targetPath: USER_ROOT,
          icon: <UserIcon className="h-4 w-4 text-sky-500" />,
        },
        {
          key: 'root-contrib',
          name: 'Contribuidores',
          kind: 'folder',
          typeLabel: 'Pasta de Comunidade',
          sizeLabel: 'Perfis',
          modifiedLabel: 'Wiki',
          description: 'Lista pública de editores e administradores do acervo',
          targetPath: CONTRIBUTORS_ROOT,
          icon: <Users className="h-4 w-4 text-slate-500 dark:text-slate-300" />,
        },
        {
          key: 'root-sandbox',
          name: 'Laboratório Wikitext',
          kind: 'shortcut',
          typeLabel: 'Atalho de Ferramenta',
          sizeLabel: 'Editor',
          modifiedLabel: 'Ferramentas',
          description: 'Testar marcações MediaWiki, Wikidot e tabelas em tempo real',
          externalAction: 'sandbox',
          icon: <Code2 className="h-4 w-4 text-cyan-500" />,
        },
        {
          key: 'root-newpage',
          name: 'Criar Nova Página',
          kind: 'shortcut',
          typeLabel: 'Atalho de Ação',
          sizeLabel: 'Assistente',
          modifiedLabel: 'Wiki',
          description: 'Abrir assistente para criar novo artigo, dossiê ou rascunho',
          externalAction: 'newpage',
          icon: <FilePlus className="h-4 w-4 text-emerald-500" />,
        },
      ];
    }

    // 1b. APLICATIVOS FOLDER
    if (currentPath === APPS_ROOT) {
      return [
        {
          key: 'app-docs-editor',
          name: 'Editor de Texto (Word & Docs)',
          kind: 'shortcut',
          typeLabel: 'Aplicativo',
          sizeLabel: '.doc · .pdf · .md',
          modifiedLabel: 'Editores',
          description: 'Processador de texto completo com faixas, tabelas, modelos, comentários, histórico e exportação .doc/PDF.',
          externalAction: 'app-docs',
          icon: <FileText className="h-4 w-4 text-blue-500" />,
        },
        {
          key: 'app-gimp-editor',
          name: 'Editor de Imagem (GIMP)',
          kind: 'shortcut',
          typeLabel: 'Aplicativo',
          sizeLabel: 'PNG · JPG · WebP',
          modifiedLabel: 'Editores',
          description: 'Editor gráfico estilo GIMP com camadas, 16 modos de mesclagem, pincéis, seleções, filtros, ajustes ao vivo e histograma.',
          externalAction: 'app-gimp',
          icon: <Layers className="h-4 w-4 text-violet-500" />,
        },
        {
          key: 'app-midi-editor',
          name: 'Editor MIDI (.mid)',
          kind: 'shortcut',
          typeLabel: 'Aplicativo',
          sizeLabel: '.mid · .mp3 · .wav',
          modifiedLabel: 'Editores',
          description: 'Estúdio MIDI multifixas com Piano Roll, sintetizador avançado, sequenciador 16 passos e exportação .mp3/.wav.',
          externalAction: 'app-midi',
          icon: <Music className="h-4 w-4 text-emerald-500" />,
        },
        {
          key: 'app-sheets-editor',
          name: 'Editor de Planilhas (Excel & Sheets)',
          kind: 'shortcut',
          typeLabel: 'Aplicativo',
          sizeLabel: '.xlsx/.xls · .csv · .json',
          modifiedLabel: 'Editores',
          description: 'Planilhas multi-aba com 30+ fórmulas PT/EN, formatação, ordenação, gráficos e exportação CSV, Excel (.xls) e JSON.',
          externalAction: 'app-sheets',
          icon: <FileSpreadsheet className="h-4 w-4 text-emerald-600" />,
        },
        {
          key: 'app-calculator',
          name: 'Calculadora',
          kind: 'shortcut',
          typeLabel: 'Aplicativo',
          sizeLabel: 'Padrão · Científ. · Prog.',
          modifiedLabel: 'Utilitários',
          description: 'Calculadora estilo Windows com modos Padrão, Científica, Programador (64-bit), Cálculo de Data e 13 conversores de unidades.',
          externalAction: 'app-calc',
          icon: <Calculator className="h-4 w-4 text-sky-500" />,
        },
      ];
    }

    // 2. SYSTEM TREE
    if (currentPath === SYSTEM_ROOT) {
      return [
        {
          key: 'dir-ext-parent',
          name: 'extensões',
          kind: 'folder',
          typeLabel: 'Pasta do Sistema',
          sizeLabel: '1 subpasta',
          modifiedLabel: 'Sistema',
          description: 'Diretório de extensões (contém a pasta extensões)',
          targetPath: SYSTEM_EXT_PARENT,
        },
        {
          key: 'dir-config',
          name: 'config',
          kind: 'folder',
          typeLabel: 'Pasta do Sistema',
          sizeLabel: `${DEFAULT_SYSTEM_CONFIG_FILES.length} arquivos`,
          modifiedLabel: 'Sistema',
          description: 'Arquivos texto de configuração (.json)',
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
          description: 'Aplicações editáveis em sistema/extensões/extensões',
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
        sizeLabel: formatByteSize(new Blob([ext.sourceCode + ext.configJson]).size),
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

    // 3. FIREBASE TREE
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
      if (segments.length % 2 === 0) {
        const rootDef = ROOT_FIRESTORE_FOLDERS.find((f) => f.id === segments[0]);
        return (rootDef?.subCollections ?? []).map((sub) => ({
          key: `sub-${sub}`,
          name: sub,
          kind: 'folder',
          typeLabel: 'Pasta de Subcoleção (Firebase)',
          sizeLabel: 'Subcoleção',
          modifiedLabel: 'Ativa',
          description: `Subcoleção ${sub}`,
          targetPath: `${currentPath}/${sub}`,
        }));
      }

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

    // 4. INDICE / CATEGORIAS (Full OS-like Wiki Hierarchy)
    if (currentPath === INDICE_ROOT) {
      return [
        { key: 'ind-todas', name: 'Todas as Páginas', kind: 'folder', typeLabel: 'Pasta da Wiki', sizeLabel: `${pages.length} artigos`, sortMetric: pages.length, modifiedLabel: 'Acervo', description: 'Todos os artigos e páginas públicas da Wiki em ordem alfabética', targetPath: `${INDICE_ROOT}/todas`, icon: <BookOpen className="h-4 w-4 text-sky-500" /> },
        { key: 'ind-cats', name: 'Categorias', kind: 'folder', typeLabel: 'Pasta de Categorias', sizeLabel: `${categoryTree.length} categorias · ${Math.max(0, categoryOptions.length - categoryTree.length)} sub`, sortMetric: categoryOptions.length, modifiedLabel: 'Taxonomia', description: 'Navegue por categorias padrão, subcategorias e pastas personalizadas (/)', targetPath: `${INDICE_ROOT}/categorias`, icon: <Folder className="h-4 w-4 text-amber-500" /> },
        { key: 'ind-semcat', name: 'Sem categoria', kind: 'folder', typeLabel: 'Pasta Virtual', sizeLabel: `${uncategorizedPages.length} artigos`, sortMetric: uncategorizedPages.length, modifiedLabel: 'Curadoria', description: 'Artigos que ainda não possuem nenhuma categoria atribuída', targetPath: `${INDICE_ROOT}/sem-categoria`, icon: <FolderX className="h-4 w-4 text-slate-500" /> },
        { key: 'ind-ns', name: 'Namespaces', kind: 'folder', typeLabel: 'Pasta de Namespaces', sizeLabel: `${namespaceEntries.length} pastas`, sortMetric: namespaceEntries.length, modifiedLabel: 'Sistema', description: 'Organização por prefixo: artigo:, arquivo:, lore:, guia:, sistema:', targetPath: `${INDICE_ROOT}/namespaces`, icon: <HardDrive className="h-4 w-4 text-sky-500" /> },
        { key: 'ind-tags', name: 'Tags', kind: 'folder', typeLabel: 'Pasta de Tags', sizeLabel: `${tagsMap.length} pastas`, sortMetric: tagsMap.length, modifiedLabel: 'Wikidot', description: 'Etiquetas temáticas transversais entre artigos', targetPath: `${INDICE_ROOT}/tags`, icon: <Tag className="h-4 w-4 text-emerald-500" /> },
        { key: 'ind-pop', name: 'Mais Vistas', kind: 'folder', typeLabel: 'Pasta Virtual', sizeLabel: `${popularPages.length} artigos`, sortMetric: popularPages.length, modifiedLabel: 'Leitura', description: 'Artigos ordenados por número de visualizações', targetPath: `${INDICE_ROOT}/populares`, icon: <Flame className="h-4 w-4 text-orange-500" /> },
        { key: 'ind-ver', name: 'Verificadas', kind: 'folder', typeLabel: 'Pasta de Curadoria', sizeLabel: `${verifiedPages.length} artigos`, sortMetric: verifiedPages.length, modifiedLabel: 'Curadoria', description: 'Páginas revisadas e verificadas por administradores/burocratas', targetPath: `${INDICE_ROOT}/verificadas`, icon: <ShieldCheck className="h-4 w-4 text-emerald-500" /> },
        { key: 'ind-prot', name: 'Protegidas', kind: 'folder', typeLabel: 'Pasta de Estado', sizeLabel: `${protectedPages.length} artigos`, sortMetric: protectedPages.length, modifiedLabel: 'Sistema', description: 'Páginas protegidas contra edições comuns', targetPath: `${INDICE_ROOT}/protegidas`, icon: <Lock className="h-4 w-4 text-sky-500" /> },
        { key: 'ind-arq', name: 'Arquivadas', kind: 'folder', typeLabel: 'Pasta de Estado', sizeLabel: `${archivedPages.length} artigos`, sortMetric: archivedPages.length, modifiedLabel: 'Acervo', description: 'Registros históricos congelados para consulta', targetPath: `${INDICE_ROOT}/arquivadas`, icon: <Archive className="h-4 w-4 text-amber-500" /> },
        { key: 'ind-vigias', name: 'Vigias', kind: 'folder', typeLabel: 'Pasta Pessoal', sizeLabel: `${watchlistPages.length} itens`, sortMetric: watchlistPages.length, modifiedLabel: 'Usuário', targetPath: `${INDICE_ROOT}/vigias`, icon: <Bookmark className="h-4 w-4 text-amber-500" /> },
        { key: 'ind-rasc', name: 'Rascunhos', kind: 'folder', typeLabel: 'Pasta Privada', sizeLabel: `${drafts.length} itens`, sortMetric: drafts.length, modifiedLabel: 'Usuário', targetPath: `${INDICE_ROOT}/rascunhos`, icon: <FilePenLine className="h-4 w-4 text-emerald-500" /> },
      ];
    }

    if (
      currentPath === `${INDICE_ROOT}/categorias` ||
      currentPath.startsWith(`${INDICE_ROOT}/categorias/`)
    ) {
      if (isRestrictedAdminCategoryView) {
        return [];
      }
      const listing = getCategoryFolderListing(
        pages,
        currentCategoryPrefix,
        true,
        canAccessAdminCategories
      );
      const out: ExplorerEntry[] = [];

      for (const sf of listing.subfolders) {
        const hasSubs = sf.subfolderCount > 0;
        const baseType = hasSubs
          ? `Categoria (${sf.subfolderCount} ${sf.subfolderCount === 1 ? 'subcategoria' : 'subcategorias'})`
          : sf.totalCount === 0 && sf.isPreset
            ? currentCategoryPrefix
              ? 'Subcategoria Padrão'
              : 'Categoria Padrão'
            : currentCategoryPrefix
              ? 'Subcategoria'
              : 'Pasta de Categoria';
        const typeLabel = sf.adminOnly ? `${baseType} · Exclusiva Admin` : baseType;
        out.push({
          key: `catdir-${sf.fullPrefix}`,
          name: sf.segment,
          kind: 'folder',
          typeLabel,
          sizeLabel: `${sf.totalCount} ${sf.totalCount === 1 ? 'artigo' : 'artigos'}`,
          sortMetric: sf.totalCount,
          modifiedLabel: sf.adminOnly
            ? 'Restrita (Admin)'
            : hasSubs
              ? `${sf.subfolderCount} sub`
              : 'Categoria',
          description: sf.description,
          categoryName: sf.fullPrefix,
          targetPath: getWikiCategoryExplorerPath(sf.fullPrefix),
          icon: sf.adminOnly ? (
            <ShieldAlert
              className={`h-4 w-4 ${
                sf.totalCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-rose-500/80'
              }`}
            />
          ) : (
            <Folder
              className={`h-4 w-4 ${
                sf.totalCount > 0 ? 'text-amber-500' : 'text-amber-400/75'
              }`}
            />
          ),
        });
      }

      // At categories root, also show virtual "Sem categoria" folder when there are uncategorized pages
      if (!currentCategoryPrefix && uncategorizedPages.length > 0) {
        out.push({
          key: 'catdir-sem-categoria',
          name: 'Sem categoria',
          kind: 'folder',
          typeLabel: 'Pasta Virtual',
          sizeLabel: `${uncategorizedPages.length} ${uncategorizedPages.length === 1 ? 'artigo' : 'artigos'}`,
          sortMetric: uncategorizedPages.length,
          modifiedLabel: 'Curadoria',
          description: 'Artigos ainda sem nenhuma categoria vinculada',
          targetPath: `${INDICE_ROOT}/sem-categoria`,
          icon: <FolderX className="h-4 w-4 text-slate-500" />,
        });
      }

      for (const p of listing.pages) {
        out.push(pageToEntry(p, 'catpg'));
      }
      return out;
    }

    if (currentPath === `${INDICE_ROOT}/tags`) {
      return tagsMap.map(([t, list]) => ({
        key: `tag-${t}`,
        name: `#${t}`,
        kind: 'folder',
        typeLabel: 'Pasta de Tag',
        sizeLabel: `${list.length} ${list.length === 1 ? 'artigo' : 'artigos'}`,
        sortMetric: list.length,
        modifiedLabel: 'Tag',
        targetPath: `${INDICE_ROOT}/tags/${encodeURIComponent(t)}`,
        icon: <Tag className="h-4 w-4 text-emerald-500" />,
      }));
    }

    if (currentPath === `${INDICE_ROOT}/namespaces`) {
      return namespaceEntries.map((n) => ({
        key: `ns-${n.ns}`,
        name: `${n.ns}:`,
        kind: 'folder',
        typeLabel: 'Pasta de Namespace',
        sizeLabel: `${n.pages.length} ${n.pages.length === 1 ? 'item' : 'itens'}`,
        sortMetric: n.pages.length,
        modifiedLabel: n.label,
        namespaceKey: n.ns,
        targetPath: `${INDICE_ROOT}/namespaces/${encodeURIComponent(n.ns)}`,
        icon: <HardDrive className="h-4 w-4 text-sky-500" />,
      }));
    }

    if (currentPath.startsWith(`${INDICE_ROOT}/`)) {
      const parts = currentPath.split('/').filter(Boolean);
      const sec = parts[1];
      const grp = parts[2] ? decodeURIComponent(parts[2]) : null;
      let list: WikiPage[] = pages;
      if (sec === 'rascunhos') list = drafts;
      else if (sec === 'vigias') list = watchlistPages;
      else if (sec === 'sem-categoria') list = uncategorizedPages;
      else if (sec === 'populares') list = popularPages;
      else if (sec === 'verificadas') list = verifiedPages;
      else if (sec === 'protegidas') list = protectedPages;
      else if (sec === 'arquivadas') list = archivedPages;
      else if (sec === 'tags' && grp) list = pages.filter((p) => p.tags.includes(grp));
      else if (sec === 'namespaces' && grp) {
        list = grp === 'rascunho' ? drafts : pages.filter((p) => p.namespace === grp);
      }

      return list.map((p) => pageToEntry(p));
    }

    // 5. ARTIGOS RECENTES
    if (currentPath === RECENT_ROOT || currentPath.startsWith(`${RECENT_ROOT}/`)) {
      const filter = (currentPath.split('/')[1] ?? 'todos') as
        | 'todos'
        | RecentChange['action'];
      const filtered = recentChanges.filter((c) => filter === 'todos' || c.action === filter);
      return filtered.map((item) => {
        const dt = item.createdAt?.toDate?.();
        return {
          key: `chg-${item.id}`,
          name: item.pageTitle,
          kind: 'wiki-article',
          typeLabel: `${ACTION_LABELS[item.action]} · ${item.namespace}: · ${
            item.patrolled ? 'Patrulhada' : 'Pendente'
          }`,
          sizeLabel: item.editorName,
          modifiedLabel: dt
            ? dt.toLocaleString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'agora',
          description: item.summary,
          pageId: item.pageId,
          icon: item.patrolled ? (
            <Shield className="h-4 w-4 text-emerald-500" />
          ) : (
            <FileText className="h-4 w-4 text-sky-500" />
          ),
        };
      });
    }

    // 6. CONFIGURAÇÕES DA WIKI
    if (currentPath === SETTINGS_ROOT) {
      return [
        { key: 'cfg-wp', name: 'Papel de Parede', kind: 'folder', typeLabel: 'Pasta de Configuração', sizeLabel: WALLPAPERS[wallpaper].label, modifiedLabel: 'Desktop', targetPath: `${SETTINGS_ROOT}/papel-de-parede`, icon: <ImageIcon className="h-4 w-4 text-sky-500" /> },
        { key: 'cfg-tema', name: 'Aparência (Tema)', kind: 'folder', typeLabel: 'Pasta de Configuração', sizeLabel: theme === 'dark' ? 'Escuro' : 'Claro', modifiedLabel: 'Interface', targetPath: `${SETTINGS_ROOT}/aparencia`, icon: <Palette className="h-4 w-4 text-indigo-500" /> },
        { key: 'cfg-manut', name: 'Manutenção & Backup', kind: 'folder', typeLabel: 'Pasta de Administração', sizeLabel: 'Ícones / JSON', modifiedLabel: 'Sistema', targetPath: `${SETTINGS_ROOT}/manutencao`, icon: <HardDrive className="h-4 w-4 text-emerald-500" /> },
      ];
    }

    // 7. PÁGINA DO USUÁRIO (TODAS AS ABAS)
    if (currentPath === USER_ROOT) {
      return [
        { key: 'usr-perfil', name: 'Perfil Público', kind: 'folder', typeLabel: 'Aba do Usuário', sizeLabel: publicUser?.displayName || 'Editor', modifiedLabel: 'Conta', targetPath: `${USER_ROOT}/perfil`, icon: <UserIcon className="h-4 w-4 text-sky-500" /> },
        { key: 'usr-vigias', name: 'Vigias', kind: 'folder', typeLabel: 'Aba do Usuário', sizeLabel: `${watchlistPages.length} páginas`, modifiedLabel: 'Monitoradas', targetPath: `${USER_ROOT}/vigias`, icon: <Bookmark className="h-4 w-4 text-amber-500" /> },
        { key: 'usr-rasc', name: 'Rascunhos', kind: 'folder', typeLabel: 'Aba do Usuário', sizeLabel: `${drafts.length} rascunhos`, modifiedLabel: 'Privado', targetPath: `${USER_ROOT}/rascunhos`, icon: <FilePenLine className="h-4 w-4 text-emerald-500" /> },
        { key: 'usr-notif', name: 'Notificações', kind: 'folder', typeLabel: 'Aba do Usuário', sizeLabel: `${unreadNotifs} não lidas`, modifiedLabel: 'Caixa', targetPath: `${USER_ROOT}/notificacoes`, icon: <Bell className="h-4 w-4 text-rose-500" /> },
        { key: 'usr-conta', name: 'Conta & Sessão', kind: 'folder', typeLabel: 'Aba do Usuário', sizeLabel: user.email || 'Google', modifiedLabel: 'Auth', targetPath: `${USER_ROOT}/conta`, icon: <Shield className="h-4 w-4 text-slate-500" /> },
      ];
    }

    return [];
  }, [
    currentPath,
    pages,
    drafts,
    extensions,
    dbDocs,
    categoriesMap,
    tagsMap,
    namespaceEntries,
    watchlistPages,
    recentChanges,
    wallpaper,
    theme,
    publicUser?.displayName,
    unreadNotifs,
    user.email,
    categoryOptions,
    uncategorizedPages,
    verifiedPages,
    protectedPages,
    archivedPages,
    popularPages,
    currentCategoryPrefix,
    canAccessAdminCategories,
    isRestrictedAdminCategoryView,
    pageToEntry,
  ]);

  const isGlobalSearchScope =
    Boolean(search.trim()) &&
    globalWikiSearch &&
    (currentPath === ROOT_PATH || currentPath.startsWith(INDICE_ROOT));

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list: ExplorerEntry[];

    if (!q) {
      list = entries;
    } else if (isGlobalSearchScope) {
      const localMatches = entries.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.typeLabel.toLowerCase().includes(q) ||
          (e.description || '').toLowerCase().includes(q)
      );
      const seenPageIds = new Set(
        localMatches.filter((e) => e.pageId).map((e) => e.pageId!)
      );
      const seenCatKeys = new Set(
        localMatches.filter((e) => e.categoryName).map((e) => e.categoryName!.toLowerCase())
      );

      const extraCats: ExplorerEntry[] = [];
      for (const opt of categoryOptions) {
        if (
          opt.name.toLowerCase().includes(q) &&
          !seenCatKeys.has(opt.name.toLowerCase())
        ) {
          seenCatKeys.add(opt.name.toLowerCase());
          extraCats.push({
            key: `gcat-${opt.name}`,
            name: opt.name,
            kind: 'folder',
            typeLabel: opt.adminOnly
              ? 'Exclusiva Admin (busca global)'
              : 'Categoria Wiki (busca global)',
            sizeLabel: `${opt.count} ${opt.count === 1 ? 'artigo' : 'artigos'}`,
            sortMetric: opt.count,
            modifiedLabel: opt.adminOnly ? 'Restrita (Admin)' : 'Categoria',
            description: opt.description,
            categoryName: opt.name,
            targetPath: getWikiCategoryExplorerPath(opt.name),
            icon: opt.adminOnly ? (
              <ShieldAlert className="h-4 w-4 text-rose-500" />
            ) : (
              <Folder className="h-4 w-4 text-amber-500" />
            ),
          });
        }
      }

      const extraPages: ExplorerEntry[] = [];
      for (const p of allAccessibleWikiPages) {
        if (seenPageIds.has(p.id)) continue;
        const hit =
          p.title.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)) ||
          p.categories.some((c) => c.toLowerCase().includes(q));
        if (hit) {
          seenPageIds.add(p.id);
          extraPages.push(pageToEntry(p, 'gpg'));
        }
      }

      list = [...localMatches, ...extraCats, ...extraPages];
    } else {
      list = entries.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.typeLabel.toLowerCase().includes(q) ||
          (e.description || '').toLowerCase().includes(q)
      );
    }

    // Keep folders grouped first (OS file manager behavior) and sort within each group
    const sorted = [...list].sort((a, b) => {
      if (a.kind === 'folder' && b.kind !== 'folder') return -1;
      if (a.kind !== 'folder' && b.kind === 'folder') return 1;
      const factor = sortDir === 'asc' ? 1 : -1;
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'pt-BR') * factor;
      if (sortBy === 'type') return a.typeLabel.localeCompare(b.typeLabel, 'pt-BR') * factor;
      if (sortBy === 'modified') {
        const diff = (a.sortModified ?? 0) - (b.sortModified ?? 0);
        return (diff !== 0 ? diff : a.name.localeCompare(b.name, 'pt-BR')) * factor;
      }
      const diff = (a.sortMetric ?? 0) - (b.sortMetric ?? 0);
      return (diff !== 0 ? diff : a.name.localeCompare(b.name, 'pt-BR')) * factor;
    });
    return sorted;
  }, [
    entries,
    search,
    isGlobalSearchScope,
    categoryOptions,
    allAccessibleWikiPages,
    pageToEntry,
    sortBy,
    sortDir,
  ]);

  const selectedEntry = filteredEntries.find((e) => e.key === selectedKey) ?? null;

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'modified' || field === 'size' ? 'desc' : 'asc');
    }
  };

  const handleAddressSubmit = (rawPath: string) => {
    const cleaned = rawPath.trim().replace(/^\/+|\/+$/g, '');
    if (!cleaned || cleaned === 'raiz') {
      navigateTo(ROOT_PATH);
      return;
    }
    const lower = cleaned.toLowerCase();
    if (lower === 'todas' || lower === 'artigos') {
      navigateTo(`${INDICE_ROOT}/todas`);
      return;
    }
    if (lower === 'categorias') {
      navigateTo(`${INDICE_ROOT}/categorias`);
      return;
    }
    if (lower === 'sem-categoria') {
      navigateTo(`${INDICE_ROOT}/sem-categoria`);
      return;
    }
    if (lower === 'tags') {
      navigateTo(`${INDICE_ROOT}/tags`);
      return;
    }
    if (lower === 'namespaces') {
      navigateTo(`${INDICE_ROOT}/namespaces`);
      return;
    }
    if (lower === 'populares') {
      navigateTo(`${INDICE_ROOT}/populares`);
      return;
    }
    if (lower === 'verificadas') {
      navigateTo(`${INDICE_ROOT}/verificadas`);
      return;
    }
    if (lower === 'aplicativos' || lower === 'apps') {
      navigateTo(APPS_ROOT);
      return;
    }
    navigateTo(cleaned);
  };

  const openCategoryManager = (p: WikiPage) => {
    setCategoryError(null);
    setDraftCategories(sanitizeWikiCategories(p.categories));
    setEditingCategoriesPage(p);
  };

  const handleSaveCategoriesModal = async () => {
    if (!editingCategoriesPage) return;
    if (!canEditPageCategories(editingCategoriesPage)) {
      setCategoryError('Você não tem permissão para alterar categorias deste artigo.');
      return;
    }
    setSavingCategories(true);
    setCategoryError(null);
    try {
      const nextCats = sanitizeWikiCategories(draftCategories);
      if (!canAccessAdminCategories) {
        const existingLower = new Set(
          (editingCategoriesPage.categories ?? []).map((c) => c.toLowerCase())
        );
        const unauthorizedAdded = nextCats.filter(
          (c) => isAdminOnlyWikiCategory(c) && !existingLower.has(c.toLowerCase())
        );
        if (unauthorizedAdded.length > 0) {
          setCategoryError(
            'Categorias exclusivas da administração só podem ser atribuídas por Administradores ou Burocratas.'
          );
          setSavingCategories(false);
          return;
        }
      }
      await updateWikiPage(
        user,
        editingCategoriesPage,
        {
          namespace: editingCategoriesPage.namespace,
          title: editingCategoriesPage.title,
          subtitle: editingCategoriesPage.subtitle,
          summary:
            nextCats.length > 0
              ? `Categorias atualizadas: ${nextCats.join(', ')}`
              : 'Categorias removidas',
          content: editingCategoriesPage.content,
          infoboxTitle: editingCategoriesPage.infoboxTitle,
          infoboxType: editingCategoriesPage.infoboxType,
          infoboxStatus: editingCategoriesPage.infoboxStatus,
          infoboxOrigin: editingCategoriesPage.infoboxOrigin,
          infoboxEra: editingCategoriesPage.infoboxEra,
          infoboxCode: editingCategoriesPage.infoboxCode,
          infoboxBanner: editingCategoriesPage.infoboxBanner,
          tags: editingCategoriesPage.tags,
          categories: nextCats,
          status: editingCategoriesPage.status,
        },
        'edit'
      );
      showToast(`Categorias de "${editingCategoriesPage.title}" atualizadas.`);
      setEditingCategoriesPage(null);
    } catch (err) {
      setCategoryError(
        err instanceof Error ? err.message : 'Erro ao atualizar categorias no Firestore.'
      );
    } finally {
      setSavingCategories(false);
    }
  };

  const openEntry = (entry: ExplorerEntry) => {
    setContextMenu(null);
    if (entry.kind === 'shortcut') {
      if (entry.externalAction === 'wiki-home') {
        const home = pages.find((p) => p.slug === 'inicio') ?? pages[0];
        if (home) onOpenWikiPage(home.id);
      } else if (entry.externalAction === 'sandbox') {
        onOpenSandbox();
      } else if (entry.externalAction === 'newpage') {
        onOpenNewPage();
      } else if (entry.externalAction === 'app-docs') {
        onOpenApp?.('docs');
      } else if (entry.externalAction === 'app-gimp') {
        onOpenApp?.('gimp');
      } else if (entry.externalAction === 'app-midi') {
        onOpenApp?.('midi');
      } else if (entry.externalAction === 'app-calc') {
        onOpenApp?.('calculator');
      } else if (entry.externalAction === 'app-sheets') {
        onOpenApp?.('sheets');
      }
      return;
    }

    if (entry.kind === 'wiki-article' && entry.pageId) {
      onOpenWikiPage(entry.pageId);
      return;
    }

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

  // Actions for editors & panels
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePublicBio(user.uid, displayName.trim(), bio.trim());
    onProfileUpdated(displayName.trim(), bio.trim());
    setProfileSavedMsg('Perfil atualizado.');
    window.setTimeout(() => setProfileSavedMsg(null), 2400);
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
    setConfirmDeleteJson(false);
    setJsonEditorError(null);
    setEditingJson({
      title: 'novo-arquivo.json',
      collectionPath: colPath,
      docId: `doc-${Date.now()}`,
      text: JSON.stringify({ titulo: 'Novo registro' }, null, 2),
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
      setJsonEditorError('ID inválido. Use letras, números, hífen ou sublinhado.');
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
      showToast(`Arquivo texto "${cleanId}.json" salvo.`);
      await loadCurrentDbFolder();
      if (editingJson.collectionPath === 'extensions') onRefreshExtensions();
    } catch (err) {
      setJsonEditorError(err instanceof Error ? err.message : 'Erro ao salvar documento.');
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
      showToast(`"${editingJson.docId}.json" excluído.`);
      await loadCurrentDbFolder();
    } catch (err) {
      setJsonEditorError(err instanceof Error ? err.message : 'Erro ao excluir.');
    } finally {
      setSavingJson(false);
    }
  };

  const handleSaveExtension = async () => {
    if (!editingExt) return;
    setExtError(null);
    if (!isAdmin) {
      setExtError('Apenas administradores podem editar aplicações.');
      return;
    }
    try {
      JSON.parse(editingExt.configJson || '{}');
    } catch {
      setExtError('Configuração JSON inválida.');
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
        showToast(`Extensão "${editingExt.fileName}" salva.`);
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
        showToast('Nova extensão criada em sistema/extensões/extensões.');
      }
      setEditingExt(null);
      onRefreshExtensions();
    } catch (err) {
      setExtError(err instanceof Error ? err.message : 'Erro ao salvar extensão.');
    } finally {
      setSavingExt(false);
    }
  };

  const handleToggleExtEnabled = async (ext: ExtensionApp) => {
    if (!isAdmin) return;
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
      showToast('Aplicação removida.');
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
      showToast('Não foi possível copiar.');
    }
  };

  const breadcrumbs = useMemo<BreadcrumbItem[]>(() => {
    if (currentPath === ROOT_PATH) {
      return [{ label: 'Raiz (/)', onClick: () => navigateTo(ROOT_PATH) }];
    }
    const segs = currentPath.split('/').filter(Boolean);
    return [
      { label: 'Raiz (/)', onClick: () => navigateTo(ROOT_PATH) },
      ...segs.map((seg, i) => {
        const pathSoFar = segs.slice(0, i + 1).join('/');
        const decoded = decodeURIComponent(seg);
        return {
          label: SEGMENT_LABELS[decoded] || decoded,
          onClick: () => navigateTo(pathSoFar),
        };
      }),
    ];
  }, [currentPath, navigateTo]);

  const entryIcon = (entry: ExplorerEntry, large = false) => {
    if (entry.icon && !large) return entry.icon;
    const size = large ? 'h-8 w-8' : 'h-4 w-4 shrink-0';
    if (entry.kind === 'folder') {
      return <Folder className={`${size} text-amber-500 dark:text-amber-400`} />;
    }
    if (entry.kind === 'app-editable') {
      return (
        <AppWindow
          className={`${size} ${
            entry.extension?.enabled ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400'
          }`}
        />
      );
    }
    if (entry.kind === 'wiki-article') {
      return <FileText className={`${size} text-sky-500`} />;
    }
    if (entry.kind === 'shortcut') {
      return <Compass className={`${size} text-indigo-400`} />;
    }
    return <FileText className={`${size} text-emerald-600 dark:text-emerald-400`} />;
  };

  const toggleTree = (id: string) =>
    setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] }));

  const navBtn = (label: string, path: string, icon: React.ReactNode) => {
    const active = currentPath === path;
    return (
      <button
        type="button"
        onClick={() => navigateTo(path)}
        className={`flex flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left ${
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

  const sidebar = (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={() => navigateTo(ROOT_PATH)}
        className={`mb-1 flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left font-semibold ${
          currentPath === ROOT_PATH
            ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
            : 'hover:bg-slate-200/70 dark:hover:bg-slate-800'
        }`}
      >
        <HardDrive className="h-3.5 w-3.5 text-sky-500" />
        <span>Raiz (/)</span>
      </button>

      {/* Categorias & Índice (Expanded live OS tree) */}
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => toggleTree('indice')}
          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
        >
          {expandedNodes['indice'] ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>
        {navBtn('Categorias & Índice', INDICE_ROOT, <Compass className="h-3.5 w-3.5 shrink-0 text-indigo-500" />)}
      </div>
      {expandedNodes['indice'] && (
        <div className="ml-4 space-y-0.5">
          <div className="flex items-center pl-4">
            {navBtn(`Todas (${pages.length})`, `${INDICE_ROOT}/todas`, <BookOpen className="h-3.5 w-3.5 shrink-0 text-sky-500" />)}
          </div>

          {/* Expandable Categorias subtree */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => toggleTree('indice/categorias')}
              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              {expandedNodes['indice/categorias'] ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
            </button>
            {navBtn(`Categorias (${categoryTree.length})`, `${INDICE_ROOT}/categorias`, <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />)}
          </div>
          {expandedNodes['indice/categorias'] && (
            <div className="ml-5 space-y-0.5 border-l border-slate-200/80 pl-1.5 dark:border-slate-800">
              {(() => {
                const renderCatNode = (node: WikiCategoryTreeNode, depth = 0) => {
                  const hasChildren = node.children.length > 0;
                  const treeKey = `cat:${node.name.toLowerCase()}`;
                  const isExpanded = Boolean(expandedNodes[treeKey]);
                  return (
                    <div key={node.name}>
                      <div className="flex items-center">
                        {hasChildren ? (
                          <button
                            type="button"
                            onClick={() => toggleTree(treeKey)}
                            aria-label={`${isExpanded ? 'Recolher' : 'Expandir'} subcategorias de ${node.segment}`}
                            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3 w-3" />
                            ) : (
                              <ChevronRight className="h-3 w-3" />
                            )}
                          </button>
                        ) : (
                          <span className="inline-block w-4 shrink-0" />
                        )}
                        {navBtn(
                          node.adminOnly && depth === 0
                            ? `${node.segment} (${node.totalCount}) · Admin`
                            : `${node.segment} (${node.totalCount})`,
                          getWikiCategoryExplorerPath(node.name),
                          node.adminOnly ? (
                            <ShieldAlert
                              className={`h-3 w-3 shrink-0 ${
                                node.totalCount > 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-rose-500/75'
                              }`}
                            />
                          ) : (
                            <Folder
                              className={`h-3 w-3 shrink-0 ${
                                node.totalCount > 0 ? 'text-amber-500' : 'text-amber-400/50'
                              }`}
                            />
                          )
                        )}
                      </div>
                      {hasChildren && isExpanded && depth < 3 && (
                        <div className="ml-3.5 space-y-0.5 border-l border-slate-200/70 pl-1 dark:border-slate-800/80">
                          {node.children.map((child) => renderCatNode(child, depth + 1))}
                        </div>
                      )}
                    </div>
                  );
                };
                return categoryTree.map((root) => renderCatNode(root, 0));
              })()}
              {uncategorizedPages.length > 0 && (
                <div className="flex items-center pl-4">
                  {navBtn(
                    `Sem categoria (${uncategorizedPages.length})`,
                    `${INDICE_ROOT}/sem-categoria`,
                    <FolderX className="h-3 w-3 shrink-0 text-slate-400" />
                  )}
                </div>
              )}
            </div>
          )}

          {/* Expandable Namespaces subtree */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => toggleTree('indice/namespaces')}
              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              {expandedNodes['indice/namespaces'] ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
            </button>
            {navBtn('Namespaces', `${INDICE_ROOT}/namespaces`, <HardDrive className="h-3.5 w-3.5 shrink-0 text-sky-500" />)}
          </div>
          {expandedNodes['indice/namespaces'] && (
            <div className="ml-5 space-y-0.5 border-l border-slate-200/80 pl-1.5 dark:border-slate-800">
              {namespaceEntries.map((ns) => (
                <div key={ns.ns} className="flex items-center">
                  {navBtn(
                    `${ns.ns}: (${ns.pages.length})`,
                    `${INDICE_ROOT}/namespaces/${encodeURIComponent(ns.ns)}`,
                    <Folder className="h-3 w-3 shrink-0 text-sky-500" />
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center pl-4">
            {navBtn(`Tags (${tagsMap.length})`, `${INDICE_ROOT}/tags`, <Tag className="h-3.5 w-3.5 shrink-0 text-emerald-500" />)}
          </div>
          <div className="flex items-center pl-4">
            {navBtn('Mais Vistas', `${INDICE_ROOT}/populares`, <Flame className="h-3.5 w-3.5 shrink-0 text-orange-500" />)}
          </div>
          <div className="flex items-center pl-4">
            {navBtn(`Verificadas (${verifiedPages.length})`, `${INDICE_ROOT}/verificadas`, <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />)}
          </div>
          <div className="flex items-center pl-4">
            {navBtn(`Protegidas (${protectedPages.length})`, `${INDICE_ROOT}/protegidas`, <Lock className="h-3.5 w-3.5 shrink-0 text-sky-500" />)}
          </div>
          <div className="flex items-center pl-4">
            {navBtn(`Arquivadas (${archivedPages.length})`, `${INDICE_ROOT}/arquivadas`, <Archive className="h-3.5 w-3.5 shrink-0 text-amber-500" />)}
          </div>
          <div className="flex items-center pl-4">
            {navBtn(`Vigias (${watchlistPages.length})`, `${INDICE_ROOT}/vigias`, <Bookmark className="h-3.5 w-3.5 shrink-0 text-amber-500" />)}
          </div>
          <div className="flex items-center pl-4">
            {navBtn(`Rascunhos (${drafts.length})`, `${INDICE_ROOT}/rascunhos`, <FilePenLine className="h-3.5 w-3.5 shrink-0 text-emerald-500" />)}
          </div>
        </div>
      )}

      {/* Artigos Recentes */}
      <div className="flex items-center pl-4">
        {navBtn('Artigos Recentes', RECENT_ROOT, <History className="h-3.5 w-3.5 shrink-0 text-amber-500" />)}
      </div>

      {/* Sistema -> extensões -> extensões */}
      <div className="my-2 h-px bg-slate-200 dark:bg-slate-800" />
      <div className="mb-1 pl-4">
        {navBtn('Aplicativos', APPS_ROOT, <FolderOpen className="h-3.5 w-3.5 shrink-0 text-violet-500" />)}
      </div>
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
        {navBtn('sistema', SYSTEM_ROOT, <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />)}
      </div>
      {expandedNodes['sistema'] && (
        <div className="ml-4 space-y-0.5">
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
            {navBtn('extensões', SYSTEM_EXT_PARENT, <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />)}
          </div>
          {expandedNodes['sistema/extensões'] && (
            <div className="ml-5">
              {navBtn('extensões', SYSTEM_EXT_DIR, <Folder className="h-3.5 w-3.5 shrink-0 text-sky-500" />)}
            </div>
          )}
          <div className="ml-5">
            {navBtn('config', SYSTEM_CONFIG_DIR, <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />)}
          </div>
        </div>
      )}

      {/* Banco Firebase */}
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
        {navBtn('Banco Firebase', FIREBASE_ROOT, <Database className="h-3.5 w-3.5 shrink-0 text-sky-500" />)}
      </div>
      {expandedNodes['firebase'] && (
        <div className="ml-5 space-y-0.5">
          {ROOT_FIRESTORE_FOLDERS.map((col) =>
            navBtn(
              col.label,
              `${FIREBASE_ROOT}/${col.id}`,
              <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            )
          )}
        </div>
      )}

      {/* Configurações & Página do Usuário */}
      <div className="my-2 h-px bg-slate-200 dark:bg-slate-800" />
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => toggleTree('configuracoes')}
          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
        >
          {expandedNodes['configuracoes'] ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>
        {navBtn('Configurações', SETTINGS_ROOT, <Settings className="h-3.5 w-3.5 shrink-0 text-emerald-500" />)}
      </div>
      {expandedNodes['configuracoes'] && (
        <div className="ml-5 space-y-0.5">
          {navBtn('Papel de Parede', `${SETTINGS_ROOT}/papel-de-parede`, <ImageIcon className="h-3.5 w-3.5 shrink-0 text-sky-500" />)}
          {navBtn('Aparência', `${SETTINGS_ROOT}/aparencia`, <Palette className="h-3.5 w-3.5 shrink-0 text-indigo-500" />)}
          {navBtn('Manutenção & Backup', `${SETTINGS_ROOT}/manutencao`, <HardDrive className="h-3.5 w-3.5 shrink-0 text-emerald-500" />)}
        </div>
      )}

      <div className="flex items-center">
        <button
          type="button"
          onClick={() => toggleTree('usuario')}
          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
        >
          {expandedNodes['usuario'] ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>
        {navBtn('Página do Usuário', USER_ROOT, <UserIcon className="h-3.5 w-3.5 shrink-0 text-sky-500" />)}
      </div>
      {expandedNodes['usuario'] && (
        <div className="ml-5 space-y-0.5">
          {navBtn('Perfil Público', `${USER_ROOT}/perfil`, <UserIcon className="h-3.5 w-3.5 shrink-0 text-sky-500" />)}
          {navBtn('Vigias', `${USER_ROOT}/vigias`, <Bookmark className="h-3.5 w-3.5 shrink-0 text-amber-500" />)}
          {navBtn('Rascunhos', `${USER_ROOT}/rascunhos`, <FilePenLine className="h-3.5 w-3.5 shrink-0 text-emerald-500" />)}
          {navBtn('Notificações', `${USER_ROOT}/notificacoes`, <Bell className="h-3.5 w-3.5 shrink-0 text-rose-500" />)}
          {navBtn('Conta & Sessão', `${USER_ROOT}/conta`, <Shield className="h-3.5 w-3.5 shrink-0 text-slate-500" />)}
        </div>
      )}

      <div className="flex items-center pl-4">
        {navBtn('Contribuidores', CONTRIBUTORS_ROOT, <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />)}
      </div>
    </div>
  );

  const canCreateExtension = currentPath === SYSTEM_EXT_DIR && isAdmin;
  const canCreateJsonDoc =
    currentPath.startsWith(`${FIREBASE_ROOT}/`) &&
    currentPath.slice(`${FIREBASE_ROOT}/`.length).split('/').filter(Boolean).length % 2 === 1 &&
    isAdmin;

  const toolbarActions = (
    <>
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
          Novo JSON
        </button>
      )}
      {currentPath.startsWith(INDICE_ROOT) && !isRestrictedAdminCategoryView && (
        <button
          type="button"
          onClick={() =>
            onOpenNewPage({
              initialCategory: currentCategoryPrefix ?? undefined,
              initialNamespace: currentNamespaceKey ?? undefined,
            })
          }
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
        >
          <FilePlus className="h-3.5 w-3.5" />
          {currentCategoryPrefix
            ? `Novo em "${currentCategoryPrefix}"`
            : currentNamespaceKey
            ? `Novo ${currentNamespaceKey}:`
            : 'Nova Página'}
        </button>
      )}
    </>
  );

  const handleExplorerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const isTyping =
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
      return;
    }
    if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      goBack();
      return;
    }
    if (e.altKey && e.key === 'ArrowRight') {
      e.preventDefault();
      goForward();
      return;
    }
    if (isTyping || editingJson || editingExt || editingCategoriesPage) return;

    if (e.key === 'Backspace') {
      e.preventDefault();
      goUp();
      return;
    }
    if (filteredEntries.length === 0 || activePanelLeaf) return;

    const idx = filteredEntries.findIndex((item) => item.key === selectedKey);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = filteredEntries[Math.min(filteredEntries.length - 1, idx + 1)];
      if (next) setSelectedKey(next.key);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = filteredEntries[Math.max(0, idx <= 0 ? 0 : idx - 1)];
      if (prev) setSelectedKey(prev.key);
    } else if (e.key === 'Enter' && selectedEntry) {
      e.preventDefault();
      openEntry(selectedEntry);
    }
  };

  const inspectorPane = selectedEntry ? (
    selectedEntry.page ? (
      (() => {
        const p = selectedEntry.page!;
        const vState = getPageVerificationState(p);
        const watched = watchlistIds.includes(p.id);
        const canEditCats = canEditPageCategories(p);
        return (
          <div className="space-y-3">
            {p.infoboxBanner && (
              <div className="h-28 overflow-hidden rounded-lg border border-slate-200 bg-slate-900 dark:border-slate-700">
                <img
                  src={p.infoboxBanner}
                  alt={p.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <div>
              <div className="flex items-start gap-2">
                {entryIcon(selectedEntry)}
                <div className="min-w-0">
                  <p className="font-semibold leading-snug text-slate-950 dark:text-white">
                    {p.title}
                  </p>
                  <p className="truncate font-mono-wiki text-[10px] text-slate-500">
                    {p.slug}
                  </p>
                </div>
              </div>
              {p.subtitle && (
                <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {p.subtitle}
                </p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-200 bg-white p-2 text-center dark:border-slate-800 dark:bg-slate-950/60">
              <div>
                <p className="font-mono-wiki text-xs font-semibold tabular-nums">
                  {p.viewsCount}
                </p>
                <p className="flex items-center justify-center gap-0.5 text-[10px] text-slate-500">
                  <Eye className="h-2.5 w-2.5" /> vistas
                </p>
              </div>
              <div>
                <p className="font-mono-wiki text-xs font-semibold tabular-nums">
                  {p.rating > 0 ? `+${p.rating}` : p.rating}
                </p>
                <p className="flex items-center justify-center gap-0.5 text-[10px] text-slate-500">
                  <ThumbsUp className="h-2.5 w-2.5" /> nota
                </p>
              </div>
              <div>
                <p className="font-mono-wiki text-xs font-semibold tabular-nums">
                  r{p.revisionCount}
                </p>
                <p className="text-[10px] text-slate-500">revisões</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Categorias
                </p>
                {canEditCats && (
                  <button
                    type="button"
                    onClick={() => openCategoryManager(p)}
                    className="text-[10px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                  >
                    Gerenciar
                  </button>
                )}
              </div>
              {p.categories.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {p.categories.map((cat) => {
                    const adminOnlyCat = isAdminOnlyWikiCategory(cat);
                    const canOpenCat = !adminOnlyCat || canAccessAdminCategories;
                    return canOpenCat ? (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => navigateTo(getWikiCategoryExplorerPath(cat))}
                        title={
                          adminOnlyCat
                            ? `Categoria exclusiva da administração: ${cat}`
                            : undefined
                        }
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium hover:opacity-85 ${getWikiCategoryBadgeClass(cat)}`}
                      >
                        {adminOnlyCat ? (
                          <ShieldAlert className="h-2.5 w-2.5 shrink-0" />
                        ) : (
                          <Folder className="h-2.5 w-2.5" />
                        )}
                        {cat}
                      </button>
                    ) : (
                      <span
                        key={cat}
                        title="Categoria exclusiva da administração"
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${getWikiCategoryBadgeClass(cat)}`}
                      >
                        <ShieldAlert className="h-2.5 w-2.5 shrink-0" />
                        {cat}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">Sem categoria atribuída.</p>
              )}
            </div>

            {p.tags.length > 0 && (
              <div>
                <p className="mb-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Tags
                </p>
                <div className="flex flex-wrap gap-1">
                  {p.tags.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => navigateTo(`${INDICE_ROOT}/tags/${encodeURIComponent(t)}`)}
                      className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] text-slate-700 hover:bg-sky-500/20 dark:bg-slate-800 dark:text-slate-300"
                    >
                      #{t}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <dl className="space-y-1 border-t border-slate-200 pt-2 text-[11px] dark:border-slate-800">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Namespace</dt>
                <dd className="font-mono-wiki">{p.namespace}:</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Estado</dt>
                <dd>
                  {STATUS_LABELS[p.status] || p.status}
                  {vState === 'verified' ? ' · Verificada' : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Editor</dt>
                <dd className="truncate">{p.lastEditorName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Atualizado</dt>
                <dd className="tabular-nums">{formatShortDate(p)}</dd>
              </div>
            </dl>

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onOpenWikiPage(p.id, 'read')}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-sky-500"
              >
                <BookOpen className="h-3 w-3" />
                Abrir
              </button>
              <button
                type="button"
                onClick={() => onOpenWikiPage(p.id, 'edit')}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800"
              >
                <Pencil className="h-3 w-3" />
                Editar
              </button>
              <button
                type="button"
                onClick={() => onOpenWikiPage(p.id, 'history')}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800"
              >
                <History className="h-3 w-3" />
                Histórico
              </button>
              <button
                type="button"
                onClick={() => onToggleWatchlist(p.id)}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                  watched
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-slate-300 bg-white hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800'
                }`}
              >
                <Bookmark className="h-3 w-3" />
                {watched ? 'Vigiando' : 'Vigiar'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void copyText(`[[${p.slug}|${p.title}]]`)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-600 hover:bg-slate-200/70 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Link2 className="h-3 w-3" />
              Copiar [[wikilink]]
            </button>
          </div>
        );
      })()
    ) : (
      <div className="space-y-3">
        <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-center dark:border-slate-800 dark:bg-slate-950/60">
          {entryIcon(selectedEntry, true)}
          <p className="font-semibold break-words text-slate-950 dark:text-white">
            {selectedEntry.name}
          </p>
          <p className="text-[11px] text-slate-500">{selectedEntry.typeLabel}</p>
        </div>
        {selectedEntry.description && (
          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {selectedEntry.description}
          </p>
        )}
        <dl className="space-y-1 border-t border-slate-200 pt-2 text-[11px] dark:border-slate-800">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Resumo</dt>
            <dd className="font-mono-wiki tabular-nums">{selectedEntry.sizeLabel}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Origem</dt>
            <dd>{selectedEntry.modifiedLabel}</dd>
          </div>
        </dl>
        <div className="space-y-1.5 pt-1">
          <button
            type="button"
            onClick={() => openEntry(selectedEntry)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-sky-500"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            {selectedEntry.kind === 'folder' ? 'Abrir pasta' : 'Abrir item'}
          </button>
          {selectedEntry.pageId && (
            <button
              type="button"
              onClick={() => onOpenWikiPage(selectedEntry.pageId!, 'history')}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800"
            >
              <History className="h-3.5 w-3.5 text-sky-500" />
              Ver diff / histórico
            </button>
          )}
          {(selectedEntry.categoryName || selectedEntry.namespaceKey) &&
            (!selectedEntry.categoryName ||
              canAccessAdminCategories ||
              !isAdminOnlyWikiCategory(selectedEntry.categoryName)) && (
              <button
                type="button"
                onClick={() =>
                  onOpenNewPage({
                    initialCategory: selectedEntry.categoryName,
                    initialNamespace: selectedEntry.namespaceKey,
                  })
                }
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800"
              >
                <FolderPlus className="h-3.5 w-3.5 text-emerald-500" />
                Criar artigo aqui
              </button>
            )}
        </div>
      </div>
    )
  ) : (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
      <Compass className="h-7 w-7 opacity-40" />
      <p className="font-medium text-slate-700 dark:text-slate-300">
        Painel de Detalhes
      </p>
      <p>
        Selecione qualquer pasta, categoria ou artigo para inspecionar metadados e ações rápidas.
      </p>
      <div className="mt-2 w-full space-y-1 rounded-lg border border-slate-200 bg-white p-2.5 text-left dark:border-slate-800 dark:bg-slate-950/60">
        <p className="flex justify-between">
          <span>Páginas</span>
          <span className="font-mono-wiki tabular-nums">{pages.length}</span>
        </p>
        <p className="flex justify-between">
          <span>Categorias</span>
          <span className="font-mono-wiki tabular-nums">{categoryTree.length}</span>
        </p>
        <p className="flex justify-between">
          <span>Subcategorias</span>
          <span className="font-mono-wiki tabular-nums">
            {Math.max(0, categoryOptions.length - categoryTree.length)}
          </span>
        </p>
        {canAccessAdminCategories && (
          <p className="flex justify-between text-rose-600 dark:text-rose-400">
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="h-3 w-3" />
              Exclusivas Admin
            </span>
            <span className="font-mono-wiki tabular-nums">
              {ADMIN_ROOT_WIKI_CATEGORY_COUNT} / {ADMIN_SUB_WIKI_CATEGORY_COUNT} sub
            </span>
          </p>
        )}
        <p className="flex justify-between">
          <span>Sem categoria</span>
          <span className="font-mono-wiki tabular-nums">{uncategorizedPages.length}</span>
        </p>
        <p className="flex justify-between">
          <span>Rascunhos</span>
          <span className="font-mono-wiki tabular-nums">{drafts.length}</span>
        </p>
      </div>
    </div>
  );

  return (
    <div
      className="relative h-full w-full outline-none"
      tabIndex={-1}
      onKeyDown={handleExplorerKeyDown}
      onClick={() => setContextMenu(null)}
    >
      <OsExplorerChrome
        breadcrumbs={breadcrumbs}
        addressPath={currentPath === ROOT_PATH ? '/' : `/${currentPath}`}
        onAddressSubmit={handleAddressSubmit}
        canGoBack={historyIdx > 0}
        canGoForward={historyIdx < history.length - 1}
        canGoUp={currentPath !== ROOT_PATH}
        onBack={goBack}
        onForward={goForward}
        onUp={goUp}
        onRefresh={() => {
          void loadCurrentDbFolder();
          onRefreshExtensions();
        }}
        search={activePanelLeaf ? undefined : search}
        onSearchChange={activePanelLeaf ? undefined : setSearch}
        searchPlaceholder="Buscar na pasta ou Wiki..."
        searchInputRef={searchInputRef}
        viewMode={activePanelLeaf ? undefined : viewMode}
        onViewModeChange={activePanelLeaf ? undefined : setViewMode}
        inspectorOpen={inspectorOpen && !activePanelLeaf}
        inspectorPane={inspectorPane}
        onToggleInspector={
          activePanelLeaf ? undefined : () => setInspectorOpen((o) => !o)
        }
        toolbarActions={toolbarActions}
        sidebar={sidebar}
        statusLeft={
          activePanelLeaf
            ? `Visualizando: ${breadcrumbs[breadcrumbs.length - 1]?.label || ''}`
            : `${filteredEntries.length} ${
                filteredEntries.length === 1 ? 'item' : 'itens'
              }${isGlobalSearchScope ? ' (busca global Wiki)' : ''}${
                selectedEntry
                  ? ` · ${selectedEntry.name} (${selectedEntry.typeLabel})`
                  : ''
              }`
        }
        statusRight={currentPath === ROOT_PATH ? '/' : `/${currentPath}`}
      >
        {toast && (
          <div className="border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            {toast}
          </div>
        )}

        {search.trim() && (currentPath === ROOT_PATH || currentPath.startsWith(INDICE_ROOT)) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-sky-50/70 px-3.5 py-1.5 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-sky-950/30 dark:text-slate-300">
            <span>
              {globalWikiSearch
                ? `Pesquisando "${search.trim()}" em toda a Wiki (artigos e categorias)`
                : `Filtrando apenas a pasta atual por "${search.trim()}"`}
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
              <input
                type="checkbox"
                checked={globalWikiSearch}
                onChange={(e) => setGlobalWikiSearch(e.target.checked)}
                className="accent-sky-600"
              />
              Buscar em toda a Wiki
            </label>
          </div>
        )}

        {dbError && (
          <div className="m-4 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{dbError}</span>
          </div>
        )}

        {/* Recent Changes quick folder strip inside artigos-recentes */}
        {(currentPath === RECENT_ROOT || currentPath.startsWith(`${RECENT_ROOT}/`)) && (
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-900/40">
            {(['todos', 'create', 'edit', 'comment', 'status'] as const).map((k) => {
              const cur = currentPath.split('/')[1] ?? 'todos';
              const active = cur === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => navigateTo(k === 'todos' ? RECENT_ROOT : `${RECENT_ROOT}/${k}`)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    active
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {k === 'todos' ? 'Todos' : ACTION_LABELS[k]}
                </button>
              );
            })}
          </div>
        )}

        {/* Embedded Interactive Panels for Settings / User Tabs / Contributors */}
        {activePanelLeaf === 'papel-de-parede' && (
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

        {activePanelLeaf === 'aparencia' && (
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

        {activePanelLeaf === 'manutencao' && (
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
          </div>
        )}

        {activePanelLeaf === 'user:perfil' && (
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
                {profileSavedMsg && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400">
                    {profileSavedMsg}
                  </span>
                )}
              </div>
            </form>
          </div>
        )}

        {activePanelLeaf === 'user:vigias' && (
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
                          onClick={() => onOpenWikiPage(p.id)}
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

        {activePanelLeaf === 'user:rascunhos' && (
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
                      onDoubleClick={() => onOpenWikiPage(d.id)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50"
                    >
                      <td className="px-3.5 py-2">
                        <button
                          type="button"
                          onClick={() => onOpenWikiPage(d.id)}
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

        {activePanelLeaf === 'user:notificacoes' && (
          <div className="flex-1">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Nenhuma notificação registrada.
              </div>
            ) : (
              <ul className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {notifications.map((n) => {
                  const isMention = isMentionNotification(n.title);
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
                        n.read
                          ? 'bg-slate-50/40 opacity-85 dark:bg-slate-900/20'
                          : isMention
                            ? 'bg-sky-500/10'
                            : 'bg-sky-500/5'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (n.pageId) onOpenWikiPage(n.pageId);
                          if (!n.read) onMarkNotifRead(n.id);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="flex items-center gap-1.5 text-xs font-semibold">
                          {isMention && (
                            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300">
                              <AtSign className="h-2.5 w-2.5" />
                            </span>
                          )}
                          <span>{n.title}</span>
                          {isMention && (
                            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                              Menção em artigo
                            </span>
                          )}
                        </p>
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

        {activePanelLeaf === 'user:conta' && (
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

        {activePanelLeaf === 'contribuidores' && (
          <div className="p-4">
            {loadingContribs ? (
              <p className="p-4 text-xs text-slate-500">Carregando perfis...</p>
            ) : contributors.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">Nenhum colaborador listado ainda.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {contributors.map((u) => (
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
        )}

        {/* Directory Listing (Folders, JSON text files, Editable Extension Apps, Articles, Root Shortcuts) */}
        {!activePanelLeaf &&
          (isRestrictedAdminCategoryView ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-400">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Área Exclusiva da Administração
                </p>
                <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
                  A categoria <span className="font-mono-wiki font-medium">{currentCategoryPrefix}</span> é restrita a Administradores e Burocratas da wiki (verificação de contas, discursos de desbloqueio, moderação e governança).
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo(`${INDICE_ROOT}/categorias`)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Folder className="h-3.5 w-3.5 text-amber-500" />
                Voltar para Categorias Públicas
              </button>
            </div>
          ) : loadingDb ? (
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
                  {(
                    [
                      { key: 'name', label: 'Nome', cls: '' },
                      { key: 'type', label: 'Tipo / Categoria', cls: '' },
                      { key: 'modified', label: 'Modificado / Origem', cls: 'hidden sm:table-cell' },
                      { key: 'size', label: 'Tamanho / Métricas', cls: 'text-right' },
                    ] as const
                  ).map((col) => (
                    <th
                      key={col.key}
                      className={`border-b border-slate-200 px-3.5 py-2 font-semibold dark:border-slate-800 ${col.cls}`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={`inline-flex items-center gap-1 hover:text-slate-950 dark:hover:text-white ${
                          col.key === 'size' ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <span>{col.label}</span>
                        {sortBy === col.key &&
                          (sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-sky-500" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-sky-500" />
                          ))}
                      </button>
                    </th>
                  ))}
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
                            {entry.description && (
                              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                                {entry.description}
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
                      {entry.sizeLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
      </OsExplorerChrome>

      {/* Context Menu */}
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
          {contextMenu.entry.page && (
            <>
              <button
                type="button"
                onClick={() => {
                  onOpenWikiPage(contextMenu.entry.page!.id, 'edit');
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Pencil className="h-3.5 w-3.5 text-sky-500" />
                Editar artigo
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenWikiPage(contextMenu.entry.page!.id, 'history');
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <History className="h-3.5 w-3.5 text-slate-500" />
                Ver histórico
              </button>
              {canEditPageCategories(contextMenu.entry.page) && (
                <button
                  type="button"
                  onClick={() => {
                    openCategoryManager(contextMenu.entry.page!);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Folder className="h-3.5 w-3.5 text-amber-500" />
                  Gerenciar categorias
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onToggleWatchlist(contextMenu.entry.page!.id);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Bookmark className="h-3.5 w-3.5 text-amber-500" />
                {watchlistIds.includes(contextMenu.entry.page.id)
                  ? 'Remover dos vigias'
                  : 'Vigiar artigo'}
              </button>
              {contextMenu.entry.page.categories[0] && (
                <button
                  type="button"
                  onClick={() => {
                    navigateTo(
                      getWikiCategoryExplorerPath(contextMenu.entry.page!.categories[0])
                    );
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-amber-500" />
                  Abrir pasta da categoria
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const p = contextMenu.entry.page!;
                  void copyText(`[[${p.slug}|${p.title}]]`);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Link2 className="h-3.5 w-3.5 text-sky-500" />
                Copiar [[wikilink]]
              </button>
            </>
          )}
          {!contextMenu.entry.page && contextMenu.entry.pageId && (
            <button
              type="button"
              onClick={() => {
                onOpenWikiPage(contextMenu.entry.pageId!, 'history');
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <History className="h-3.5 w-3.5 text-sky-500" />
              Ver diff / histórico
            </button>
          )}
          {(contextMenu.entry.categoryName || contextMenu.entry.namespaceKey) &&
            (!contextMenu.entry.categoryName ||
              canAccessAdminCategories ||
              !isAdminOnlyWikiCategory(contextMenu.entry.categoryName)) && (
              <button
                type="button"
                onClick={() => {
                  onOpenNewPage({
                    initialCategory: contextMenu.entry.categoryName,
                    initialNamespace: contextMenu.entry.namespaceKey,
                  });
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <FolderPlus className="h-3.5 w-3.5 text-emerald-500" />
                Nova página aqui
              </button>
            )}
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
          {(contextMenu.entry.kind === 'text-json' ||
            contextMenu.entry.kind === 'app-editable') && (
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
          {onOpenSystemProperties &&
            contextMenu.entry.kind === 'folder' &&
            (contextMenu.entry.targetPath === SYSTEM_ROOT ||
              contextMenu.entry.name.toLowerCase() === 'sistema') && (
              <>
                <div className="my-1 h-px bg-slate-200 dark:bg-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    onOpenSystemProperties();
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Info className="h-3.5 w-3.5 text-sky-500" />
                  Propriedades
                </button>
              </>
            )}
        </div>
      )}

      {/* Modal: Quick Wiki Category Manager */}
      {editingCategoriesPage && (
        <div
          onClick={() => !savingCategories && setEditingCategoriesPage(null)}
          className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                  Gerenciar categorias do artigo
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {editingCategoriesPage.title} ({editingCategoriesPage.slug})
                </p>
              </div>
              <button
                type="button"
                disabled={savingCategories}
                onClick={() => setEditingCategoriesPage(null)}
                className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-4">
              {categoryError && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                  {categoryError}
                </div>
              )}
              <WikiCategoryPicker
                value={draftCategories}
                onChange={setDraftCategories}
                allPages={allAccessibleWikiPages}
                label="Categorias atribuídas"
                disabled={savingCategories}
                canManageAdmin={canAccessAdminCategories}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Use barra <span className="font-mono-wiki">/</span> para criar subpastas (ex.: <span className="font-mono-wiki">Ciência/Física</span>). A alteração registra uma nova revisão no histórico do artigo.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                disabled={savingCategories}
                onClick={() => setEditingCategoriesPage(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingCategories}
                onClick={() => void handleSaveCategoriesModal()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {savingCategories ? 'Salvando...' : 'Salvar categorias'}
              </button>
            </div>
          </div>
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
                <label className="font-medium">ID:</label>
                <input
                  value={editingJson.docId}
                  onChange={(e) =>
                    setEditingJson((c) => (c ? { ...c, docId: e.target.value } : null))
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
                setEditingJson((c) => (c ? { ...c, text: e.target.value } : null))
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
                  !confirmDeleteJson ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteJson(true)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400"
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
                  )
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

      {/* Modal: Editable Extension Application Editor */}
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
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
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
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar (.json)
              </button>
              <div className="flex items-center gap-2">
                {editingExt.original && isAdmin && (
                  !confirmDeleteExt ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteExt(true)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400"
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
                  )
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
