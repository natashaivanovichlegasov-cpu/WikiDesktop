import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  BookA,
  Box,
  DraftingCompass,
  StickyNote,
  SlidersHorizontal,
  Flame,
  Hammer,
  Radio,
  BookOpen,
  Compass,
  Archive,
  History,
  FilePlus,
  Code2,
  Users,
  Settings,
  RefreshCw,
  Database,
  FolderOpen,
  Info,
  ShieldCheck,
  ShieldAlert,
  Ban,
  LogOut,
  Image as ImageIcon,
  Newspaper,
  Library,
  Activity,
  Music,
  FileText,
  Layers,
  Calculator,
  FileSpreadsheet,
  Presentation,
  Shapes,
  Sigma,
  Terminal,
  Gamepad2,
  Clapperboard,
} from 'lucide-react';
import {
  auth,
  googleProvider,
  isTransientOfflineError,
  reconnectFirestore,
} from './lib/firebase';
import { DEFAULT_DESKTOP_SHORTCUTS, WALLPAPERS } from './lib/assets';
import { parseWikiDeepLink } from './lib/wikiDiff';
import { useAppearancePrefs } from './lib/appearanceStore';
import {
  seedInitialExtensionsIfMissing,
  subscribeExtensions,
} from './services/fileSystemService';
import {
  clearExtensionBootMemory,
  fetchAndBootExtensions,
  type ExtensionBootProgress,
  type ExtensionBootReport,
} from './services/extensionBootLoader';
import {
  ensureUserProfiles,
  isUserAdminEmail,
  loadDesktopIcons,
  markNotificationRead,
  deleteNotification,
  resetDesktopIcons,
  saveDesktopIconPosition,
  seedInitialWikiIfEmpty,
  subscribeNotifications,
  subscribePublicPages,
  subscribeRecentChanges,
  subscribeUserDrafts,
  updatePrivatePreferences,
} from './services/wikiService';
import {
  subscribeBots,
  subscribeTemplates,
} from './services/governanceService';
import { subscribeWikiImages } from './services/wikiImagesService';
import { WikiImagesProvider } from './contexts/WikiImagesContext';
import { isAdminOnlyWikiCategory } from './lib/wikiCategories';
import type {
  AppNotification,
  DesktopShortcutDef,
  DesktopWindowState,
  ExtensionApp,
  PrivateUser,
  PublicUser,
  RecentChange,
  ThemeMode,
  WallpaperId,
  WikiBot,
  WikiImageAsset,
  WikiNamespace,
  WikiPage,
  WikiTemplate,
  WindowKind,
} from './types/wiki';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CookieOverlay } from './components/CookieOverlay';
import { LoginScreen } from './components/LoginScreen';
import { DesktopWindow } from './components/DesktopWindow';
import { Taskbar } from './components/Taskbar';
import { DesktopMenus } from './components/DesktopMenus';
import { WikiBrowserWindow } from './components/WikiBrowserWindow';
import { NewPageWindow, SandboxWindow } from './components/SpecialToolsWindows';
import { SystemPropertiesWindow } from './components/SystemPropertiesWindow';
import { ShortcutPropertiesWindow } from './components/ShortcutPropertiesWindow';
import { ShortcutIconGraphic } from './components/ShortcutIconGraphic';
import { getShortcutIdFromIconAsset } from './lib/shortcutIconJson';
import { ExtensionBootScreen } from './components/ExtensionBootScreen';
import { GlobalSearchPopup } from './components/GlobalSearchPopup';
import { PrivacyComplianceWindow } from './components/PrivacyComplianceWindow';
import { UserManagementWindow } from './components/UserManagementWindow';
import { CalculatorWindow } from './components/CalculatorWindow';
import { NewsImporterWindow } from './components/NewsImporterWindow';
import { TaskManagerWindow } from './components/TaskManagerWindow';
import { ConsoleWindow } from './components/ConsoleWindow';
import { BlueScreenOfDeath } from './components/BlueScreenOfDeath';
import {
  getPromptwCrashInfo,
  logPromptwAction,
  PROMPTW_DISPLAY_NAME,
  PROMPTW_PID,
  subscribePromptwKilled,
  type PromptwCrashInfo,
} from './lib/promptwLogger';

const UnifiedFileExplorerWindow = lazy(() =>
  import('./components/UnifiedFileExplorerWindow').then((m) => ({
    default: m.UnifiedFileExplorerWindow,
  }))
);
const PaintEditorWindow = lazy(() =>
  import('./components/PaintEditorWindow').then((m) => ({
    default: m.PaintEditorWindow,
  }))
);
const MidiEditorWindow = lazy(() =>
  import('./components/MidiEditorWindow').then((m) => ({
    default: m.MidiEditorWindow,
  }))
);
const DocsEditorWindow = lazy(() =>
  import('./components/DocsEditorWindow').then((m) => ({
    default: m.DocsEditorWindow,
  }))
);
const GimpEditorWindow = lazy(() =>
  import('./components/GimpEditorWindow').then((m) => ({
    default: m.GimpEditorWindow,
  }))
);
const SheetsEditorWindow = lazy(() =>
  import('./components/SheetsEditorWindow').then((m) => ({
    default: m.SheetsEditorWindow,
  }))
);
const ImpressEditorWindow = lazy(() =>
  import('./components/ImpressEditorWindow').then((m) => ({
    default: m.ImpressEditorWindow,
  }))
);
const DrawEditorWindow = lazy(() =>
  import('./components/DrawEditorWindow').then((m) => ({
    default: m.DrawEditorWindow,
  }))
);
const MathEditorWindow = lazy(() =>
  import('./components/MathEditorWindow').then((m) => ({
    default: m.MathEditorWindow,
  }))
);
const RepoExplorerWindow = lazy(() =>
  import('./components/RepoExplorerWindow').then((m) => ({
    default: m.RepoExplorerWindow,
  }))
);
const SourceGameWindow = lazy(() =>
  import('./components/SourceGameWindow').then((m) => ({
    default: m.SourceGameWindow,
  }))
);
const AlphaPlayerV1Window = lazy(() =>
  import('./components/AlphaPlayerV1Window').then((m) => ({
    default: m.AlphaPlayerV1Window,
  }))
);
const DictionaryWindow = lazy(() =>
  import('./components/DictionaryWindow').then((m) => ({
    default: m.DictionaryWindow,
  }))
);
const NotepadWindow = lazy(() =>
  import('./components/NotepadWindow').then((m) => ({
    default: m.NotepadWindow,
  }))
);
const AppearanceWindow = lazy(() =>
  import('./components/AppearanceWindow').then((m) => ({
    default: m.AppearanceWindow,
  }))
);
const VtfEditorWindow = lazy(() =>
  import('./components/VtfEditorWindow').then((m) => ({
    default: m.VtfEditorWindow,
  }))
);
const BspSrcWindow = lazy(() =>
  import('./components/BspSrcWindow').then((m) => ({
    default: m.BspSrcWindow,
  }))
);
const CadStudioWindow = lazy(() => import('./components/CadStudioWindow'));
const Inventor3DWindow = lazy(() => import('./components/Inventor3DWindow'));
const YouTubeLiveWindow = lazy(() => import('./components/YouTubeLiveWindow'));

function WindowChunkFallback({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-50/90 text-slate-600 dark:bg-slate-900/90 dark:text-slate-300">
      <RefreshCw className="h-5 w-5 animate-spin text-sky-500" />
      <p className="text-xs font-medium tracking-wide">{label}</p>
    </div>
  );
}
import {
  GlobalContextMenu,
  type GlobalContextMenuState,
} from './components/GlobalContextMenu';
import { buildContextMenuEntries } from './lib/buildContextMenu';
import { UnsavedChangesModal } from './components/UnsavedChangesModal';
import {
  COOKIE_LEGACY_KEY,
  getStoredPrivacyConsent,
  revokePrivacyConsent,
  type PrivacyConsentPreferences,
} from './lib/privacyCompliance';

function shortcutIcon(kind: DesktopShortcutDef['icon']) {
  switch (kind) {
    case 'book':
      return <BookOpen className="h-6 w-6 text-sky-300" />;
    case 'compass':
      return <Compass className="h-6 w-6 text-indigo-300" />;
    case 'archive':
      return <Archive className="h-6 w-6 text-amber-300" />;
    case 'history':
      return <History className="h-6 w-6 text-emerald-300" />;
    case 'filePlus':
      return <FilePlus className="h-6 w-6 text-cyan-300" />;
    case 'code':
      return <Code2 className="h-6 w-6 text-sky-200" />;
    case 'image':
      return <ImageIcon className="h-6 w-6 text-cyan-300" />;
    case 'layers':
      return <Layers className="h-6 w-6 text-violet-300" />;
    case 'music':
      return <Music className="h-6 w-6 text-emerald-300" />;
    case 'fileText':
      return <FileText className="h-6 w-6 text-blue-300" />;
    case 'spreadsheet':
      return <FileSpreadsheet className="h-6 w-6 text-emerald-300" />;
    case 'calculator':
      return <Calculator className="h-6 w-6 text-sky-300" />;
    case 'newspaper':
      return <Newspaper className="h-6 w-6 text-rose-300" />;
    case 'library':
      return <Library className="h-6 w-6 text-indigo-300" />;
    case 'users':
      return <Users className="h-6 w-6 text-slate-200" />;
    case 'settings':
      return <Settings className="h-6 w-6 text-slate-300" />;
    case 'database':
      return <Database className="h-6 w-6 text-sky-300" />;
    case 'folder':
      return <FolderOpen className="h-6 w-6 text-amber-300" />;
    case 'shieldAlert':
      return <ShieldAlert className="h-6 w-6 text-amber-300" />;
    case 'activity':
      return <Activity className="h-6 w-6 text-sky-300" />;
    case 'terminal':
      return <Terminal className="h-6 w-6 text-emerald-300" />;
    case 'bookA':
      return <BookA className="h-6 w-6 text-amber-300" />;
  }
}

function windowIcon(kind: WindowKind) {
  switch (kind) {
    case 'wiki':
      return <BookOpen className="h-3.5 w-3.5" />;
    case 'explorer':
      return <Compass className="h-3.5 w-3.5" />;
    case 'recent':
      return <History className="h-3.5 w-3.5" />;
    case 'contributors':
      return <Users className="h-3.5 w-3.5" />;
    case 'sandbox':
      return <Code2 className="h-3.5 w-3.5" />;
    case 'paint':
      return <ImageIcon className="h-3.5 w-3.5" />;
    case 'gimp':
      return <Layers className="h-3.5 w-3.5" />;
    case 'midi':
      return <Music className="h-3.5 w-3.5" />;
    case 'docs':
      return <FileText className="h-3.5 w-3.5" />;
    case 'sheets':
      return <FileSpreadsheet className="h-3.5 w-3.5" />;
    case 'impress':
      return <Presentation className="h-3.5 w-3.5" />;
    case 'draw':
      return <Shapes className="h-3.5 w-3.5" />;
    case 'math':
      return <Sigma className="h-3.5 w-3.5" />;
    case 'calculator':
      return <Calculator className="h-3.5 w-3.5" />;
    case 'news':
      return <Newspaper className="h-3.5 w-3.5" />;
    case 'repos':
      return <Library className="h-3.5 w-3.5" />;
    case 'settings':
      return <Settings className="h-3.5 w-3.5" />;
    case 'newpage':
      return <FilePlus className="h-3.5 w-3.5" />;
    case 'dbbrowser':
      return <Database className="h-3.5 w-3.5" />;
    case 'filebrowser':
      return <FolderOpen className="h-3.5 w-3.5" />;
    case 'properties':
      return <Info className="h-3.5 w-3.5" />;
    case 'privacy':
      return <ShieldCheck className="h-3.5 w-3.5" />;
    case 'usermgmt':
      return <ShieldAlert className="h-3.5 w-3.5" />;
    case 'taskmanager':
      return <Activity className="h-3.5 w-3.5" />;
    case 'console':
      return <Terminal className="h-3.5 w-3.5" />;
    case 'sourcegame':
      return <Gamepad2 className="h-3.5 w-3.5 text-amber-400" />;
    case 'alphaPlayerV1':
      return <Clapperboard className="h-3.5 w-3.5 text-violet-400" />;
    case 'dictionary':
      return <BookA className="h-3.5 w-3.5 text-amber-400" />;
    case 'cad':
      return <DraftingCompass className="h-3.5 w-3.5 text-sky-400" />;
    case 'inventor3d':
      return <Box className="h-3.5 w-3.5 text-amber-400" />;
    case 'ytlive':
      return <Radio className="h-3.5 w-3.5 text-red-400" />;
    case 'notepad':
      return <StickyNote className="h-3.5 w-3.5 text-amber-400" />;
    case 'appearance':
      return <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />;
    case 'vtf':
      return <Flame className="h-3.5 w-3.5 text-orange-400" />;
    case 'bspsrc':
      return <Hammer className="h-3.5 w-3.5 text-amber-400" />;
  }
}

function DesktopOSApp() {
  const [privacyConsent, setPrivacyConsent] = useState<PrivacyConsentPreferences | null>(
    () => getStoredPrivacyConsent()
  );
  const [cookiesAccepted, setCookiesAccepted] = useState<boolean>(() => {
    const stored = getStoredPrivacyConsent();
    if (stored) return true;
    try {
      return window.localStorage.getItem(COOKIE_LEGACY_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [publicUser, setPublicUser] = useState<PublicUser | null>(null);
  const [privateUser, setPrivateUser] = useState<PrivateUser | null>(null);
  const [wallpaper, setWallpaper] = useState<WallpaperId>('horizon');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const appearance = useAppearancePrefs();

  const [pages, setPages] = useState<WikiPage[]>([]);
  const [drafts, setDrafts] = useState<WikiPage[]>([]);
  const [extensions, setExtensions] = useState<ExtensionApp[]>([]);
  const [bots, setBots] = useState<WikiBot[]>([]);
  const [templates, setTemplates] = useState<WikiTemplate[]>([]);
  const [wikiImages, setWikiImages] = useState<WikiImageAsset[]>([]);
  const [recentChanges, setRecentChanges] = useState<RecentChange[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [extBootStatus, setExtBootStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [extBootReport, setExtBootReport] = useState<ExtensionBootReport | null>(null);
  const [extBootProgress, setExtBootProgress] = useState<ExtensionBootProgress>({
    loaded: 0,
    total: 0,
    currentName: '',
  });
  const [bootstrapNonce, setBootstrapNonce] = useState(0);

  const [iconPositions, setIconPositions] = useState<Record<string, { x: number; y: number }>>(() => {
    const initial: Record<string, { x: number; y: number }> = {};
    for (const s of DEFAULT_DESKTOP_SHORTCUTS) {
      initial[s.id] = { x: s.defaultX, y: s.defaultY };
    }
    return initial;
  });

  const [windows, setWindows] = useState<DesktopWindowState[]>([]);
  const [activeWindowId, setActiveWindowId] = useState<string | null>(null);
  const [activeMenu, setActiveMenu] = useState<
    'start' | 'admin' | 'tools' | 'user' | 'notifications' | 'search' | null
  >(null);
  const [selectedIconId, setSelectedIconId] = useState<string | null>(null);
  const [desktopIconsHidden, setDesktopIconsHidden] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('wazzima_desktop_icons_hidden_v1') === '1';
    } catch {
      return false;
    }
  });
  const [globalMenu, setGlobalMenu] = useState<GlobalContextMenuState | null>(null);
  const [ctxToast, setCtxToast] = useState<string | null>(null);
  const [dirtyWindowIds, setDirtyWindowIds] = useState<string[]>([]);
  const [pendingCloseIds, setPendingCloseIds] = useState<string[] | null>(null);
  const [newPageHint, setNewPageHint] = useState<string>('');
  const [newPageTemplate, setNewPageTemplate] = useState<WikiTemplate | null>(null);
  const [newPageCategory, setNewPageCategory] = useState<string>('');
  const [newPageNamespace, setNewPageNamespace] = useState<WikiNamespace | undefined>(undefined);

  const zCounterRef = useRef(100);
  const initialWindowOpenedRef = useRef(false);
  const ctxToastTimerRef = useRef<number | null>(null);
  const dirtyWindowsRef = useRef<Set<string>>(new Set());
  const dirtyCallbacksRef = useRef<Record<string, (dirty: boolean) => void>>({});

  const getDirtyCallback = useCallback((winId: string) => {
    if (!dirtyCallbacksRef.current[winId]) {
      dirtyCallbacksRef.current[winId] = (dirty: boolean) => {
        const set = dirtyWindowsRef.current;
        const had = set.has(winId);
        if (dirty && !had) {
          set.add(winId);
          setDirtyWindowIds(Array.from(set));
        } else if (!dirty && had) {
          set.delete(winId);
          setDirtyWindowIds(Array.from(set));
        }
      };
    }
    return dirtyCallbacksRef.current[winId];
  }, []);

  // Warn before closing/reloading browser tab when any editor has unsaved changes
  useEffect(() => {
    if (dirtyWindowIds.length === 0) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirtyWindowIds.length]);
  const iconDragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const closeGlobalMenu = useCallback(() => setGlobalMenu(null), []);

  const showCtxToast = useCallback((msg: string) => {
    setCtxToast(msg);
    if (ctxToastTimerRef.current !== null) {
      window.clearTimeout(ctxToastTimerRef.current);
    }
    ctxToastTimerRef.current = window.setTimeout(() => {
      setCtxToast(null);
      ctxToastTimerRef.current = null;
    }, 2200);
  }, []);

  const handleCopyText = useCallback(
    (text: string, msg = 'Copiado para a área de transferência.') => {
      if (!navigator.clipboard?.writeText) {
        showCtxToast('Área de transferência indisponível neste navegador.');
        return;
      }
      void navigator.clipboard
        .writeText(text)
        .then(() => showCtxToast(msg))
        .catch(() => showCtxToast('Não foi possível copiar automaticamente.'));
    },
    [showCtxToast]
  );

  useEffect(() => {
    return () => {
      if (ctxToastTimerRef.current !== null) {
        window.clearTimeout(ctxToastTimerRef.current);
      }
    };
  }, []);

  const isFounderEmail = isUserAdminEmail(user);
  const accountStatus = publicUser?.status ?? 'active';
  const isAccountBlocked = !isFounderEmail && accountStatus === 'blocked';
  const isAccountBanned = !isFounderEmail && accountStatus === 'banned';
  const isAccountRestricted = isAccountBlocked || isAccountBanned;
  const isAdmin =
    isFounderEmail || (!isAccountRestricted && publicUser?.role === 'admin');
  const isBureaucrat =
    !isAdmin && !isAccountRestricted && publicUser?.role === 'bureaucrat';
  const canManageUsers = isAdmin || isBureaucrat;

  // Sync Tailwind dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [theme]);

  // Global Ctrl+K / Cmd+K shortcut to toggle floating taskbar search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalMenu(null);
        setActiveMenu((cur) => (cur === 'search' ? null : 'search'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u && (u.isAnonymous || !u.emailVerified)) {
        clearExtensionBootMemory();
        setUser(null);
        setAuthReady(true);
        setLoginError(
          'Acesso permitido apenas para contas Google com e-mail verificado.'
        );
        void signOut(auth).catch(() => undefined);
        return;
      }
      setUser(u);
      setAuthReady(true);
      if (!u) {
        clearExtensionBootMemory();
        dirtyWindowsRef.current.clear();
        dirtyCallbacksRef.current = {};
        setDirtyWindowIds([]);
        setActiveMenu(null);
        setGlobalMenu(null);
        setActiveWindowId(null);
        setPublicUser(null);
        setPrivateUser(null);
        setPages([]);
        setDrafts([]);
        setExtensions([]);
        setBots([]);
        setTemplates([]);
        setWikiImages([]);
        setRecentChanges([]);
        setNotifications([]);
        setWindows([]);
        setNewPageTemplate(null);
        setNewPageCategory('');
        setNewPageNamespace(undefined);
        setExtBootStatus('idle');
        setExtBootReport(null);
        setExtBootProgress({ loaded: 0, total: 0, currentName: '' });
        initialWindowOpenedRef.current = false;
      }
    });
    return unsub;
  }, []);

  const runExtensionBoot = useCallback(async () => {
    setExtBootStatus('loading');
    setExtBootReport(null);
    setExtBootProgress({
      loaded: 0,
      total: 0,
      currentName: 'Preparando extensões do sistema...',
    });

    const report = await fetchAndBootExtensions((progress) => {
      setExtBootProgress(progress);
    });
    setExtBootReport(report);
    setExtBootStatus(report.ok ? 'ready' : 'error');
    return report;
  }, []);

  // Bootstrap user profile, seed once, load all extensions into memory, load icon coords, attach live listeners
  useEffect(() => {
    if (!authReady || !user || user.isAnonymous || !user.uid || !user.emailVerified) return;
    let active = true;
    setDataLoading(true);
    setExtBootStatus('loading');

    const bootstrap = async () => {
      try {
        const { publicUser: pub, privateUser: priv } = await ensureUserProfiles(user);
        if (!active) return;
        setPublicUser(pub);
        setPrivateUser(priv);
        setWallpaper(priv.wallpaper);
        setTheme(priv.theme);

        await seedInitialWikiIfEmpty(user);
        await seedInitialExtensionsIfMissing(user);
        if (!active) return;

        await runExtensionBoot();
        if (!active) return;

        const coords = await loadDesktopIcons(user.uid);
        if (!active) return;
        if (Object.keys(coords).length > 0) {
          setIconPositions((prev) => {
            const merged = { ...prev };
            for (const [id, c] of Object.entries(coords)) {
              merged[id] = { x: c.x, y: c.y };
            }
            return merged;
          });
        }
      } catch (err) {
        console.error('Erro ao inicializar perfil/acervo:', err);
        if (active) {
          const offline = isTransientOfflineError(err);
          setExtBootStatus('error');
          setExtBootReport({
            ok: false,
            totalExpected: 0,
            totalLoaded: 0,
            totalFailed: 1,
            bootedAt: new Date().toLocaleString('pt-BR'),
            durationMs: 0,
            fatalError: offline
              ? 'Não foi possível conectar ao servidor do Firestore no momento. Verifique sua conexão com a internet, VPN ou bloqueador de rede e clique em tentar novamente.'
              : err instanceof Error
                ? `Erro crítico durante inicialização das extensões: ${err.message}`
                : 'Erro crítico durante inicialização das extensões.',
            entries: [],
          });
        }
      }
    };

    void bootstrap();

    const unsubPages = subscribePublicPages(
      (list) => {
        setPages(list);
        setDataLoading(false);
        if (!initialWindowOpenedRef.current && list.length > 0) {
          initialWindowOpenedRef.current = true;
          const deepLink = parseWikiDeepLink(
            typeof window !== 'undefined' ? window.location.search : ''
          );
          const deepTarget = deepLink
            ? list.find((p) => p.id === deepLink.pageId || p.slug === deepLink.pageId)
            : undefined;
          if (deepTarget && deepLink) {
            openWindow('wiki', {
              pageId: deepTarget.id,
              initialTab: deepLink.tab ?? 'read',
              initialDiffRev: deepLink.diffRev,
              initialDiffBase: deepLink.baseRev,
            });
          } else {
            const home = list.find((p) => p.slug === 'inicio') ?? list[0];
            openWindow('wiki', { pageId: home.id });
          }
        }
      },
      () => setDataLoading(false)
    );
    const unsubDrafts = subscribeUserDrafts(user.uid, setDrafts);
    const unsubExtensions = subscribeExtensions(setExtensions);
    const unsubChanges = subscribeRecentChanges(setRecentChanges);
    const unsubNotifs = subscribeNotifications(user.uid, setNotifications);

    return () => {
      active = false;
      unsubPages();
      unsubDrafts();
      unsubExtensions();
      unsubChanges();
      unsubNotifs();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, user?.emailVerified, bootstrapNonce]);

  // Subscribe to governance collections respecting role boundaries
  useEffect(() => {
    if (!authReady || !user || user.isAnonymous || !user.uid || !user.emailVerified) return;
    const unsubTemplates = subscribeTemplates(setTemplates, canManageUsers);
    const unsubWikiImages = subscribeWikiImages(user.uid, canManageUsers, setWikiImages);
    let unsubBots: (() => void) | undefined;
    if (canManageUsers) {
      unsubBots = subscribeBots(setBots);
    } else {
      setBots([]);
    }
    return () => {
      unsubTemplates();
      unsubWikiImages();
      if (unsubBots) unsubBots();
    };
  }, [authReady, user?.uid, user?.isAnonymous, user?.emailVerified, canManageUsers]);

  const customIconByShortcut = useMemo(() => {
    const map: Record<string, WikiImageAsset> = {};
    if (!user?.uid) return map;
    for (const img of wikiImages) {
      const scId = getShortcutIdFromIconAsset(img, user.uid);
      if (scId && !map[scId]) {
        map[scId] = img;
      }
    }
    return map;
  }, [wikiImages, user?.uid]);

  const allAccessiblePages = [...pages, ...drafts];

  const openWindow = useCallback(
    (
      kind: WindowKind,
      opts?: {
        pageId?: string;
        initialTab?: 'read' | 'talk' | 'edit' | 'history' | 'source';
        initialDiffRev?: number;
        initialDiffBase?: number;
        explorerFilter?: 'all' | 'categories' | 'tags' | 'drafts' | 'watchlist';
        slugHint?: string;
        initialPath?: string;
        shortcutId?: string;
        template?: WikiTemplate | null;
        initialCategory?: string;
        initialNamespace?: WikiNamespace;
        standalone?: boolean;
      }
    ) => {
      if (opts?.slugHint !== undefined) setNewPageHint(opts.slugHint);
      logPromptwAction(
        'window',
        `Abrir "${kind}"${opts?.initialPath ? ` (${opts.initialPath})` : opts?.pageId ? ` (page:${opts.pageId})` : ''}`,
        'action'
      );
      if (kind === 'newpage') {
        setNewPageTemplate(opts?.template ?? null);
        const safeInitialCat =
          opts?.initialCategory &&
          (canManageUsers || !isAdminOnlyWikiCategory(opts.initialCategory))
            ? opts.initialCategory
            : '';
        setNewPageCategory(safeInitialCat);
        setNewPageNamespace(opts?.initialNamespace);
      }
      const nextZ = ++zCounterRef.current;

      // Unify apps, settings, user pages, privacy, properties, admin, and browsers
      // into the single 'filebrowser' window unless opts.standalone is explicitly true.
      let effectiveKind: WindowKind = kind;
      let resolvedPath: string | undefined = opts?.initialPath;

      const unifiedAppKinds: ReadonlySet<WindowKind> = new Set<WindowKind>([
        'docs',
        'sheets',
        'impress',
        'draw',
        'math',
        'gimp',
        'paint',
        'midi',
        'calculator',
        'sandbox',
        'news',
        'repos',
        'taskmanager',
        'console',
        'sourcegame',
        'alphaPlayerV1',
        'dictionary',
        'notepad',
        'appearance',
        'vtf',
        'bspsrc',
        'cad',
        'inventor3d',
        'ytlive',
      ]);

      if (kind === 'dbbrowser') {
        effectiveKind = 'filebrowser';
        resolvedPath = opts?.initialPath || 'firebase';
      } else if (kind === 'explorer') {
        effectiveKind = 'filebrowser';
        if (opts?.explorerFilter === 'categories') resolvedPath = 'indice/categorias';
        else if (opts?.explorerFilter === 'tags') resolvedPath = 'indice/tags';
        else if (opts?.explorerFilter === 'drafts') resolvedPath = 'indice/rascunhos';
        else if (opts?.explorerFilter === 'watchlist') resolvedPath = 'indice/vigias';
        else resolvedPath = opts?.initialPath || 'indice';
      } else if (kind === 'recent') {
        effectiveKind = 'filebrowser';
        resolvedPath = opts?.initialPath || 'artigos-recentes';
      } else if (kind === 'contributors') {
        effectiveKind = 'filebrowser';
        resolvedPath = opts?.initialPath || 'contribuidores';
      } else if (kind === 'settings') {
        effectiveKind = 'filebrowser';
        if (opts?.initialPath === 'administracao/configuracoes') resolvedPath = 'configuracoes';
        else if (opts?.initialPath === 'administracao/usuario') resolvedPath = 'usuario';
        else if (opts?.initialPath === 'administracao') resolvedPath = 'raiz';
        else resolvedPath = opts?.initialPath || 'configuracoes';
      } else if (kind === 'privacy' && !opts?.standalone) {
        effectiveKind = 'filebrowser';
        resolvedPath = 'configuracoes/privacidade';
      } else if (kind === 'properties' && !opts?.shortcutId && !opts?.standalone) {
        effectiveKind = 'filebrowser';
        resolvedPath = 'configuracoes/propriedades';
      } else if (kind === 'usermgmt' && !opts?.standalone) {
        effectiveKind = 'filebrowser';
        resolvedPath = 'administracao';
      } else if (unifiedAppKinds.has(kind) && !opts?.standalone) {
        effectiveKind = 'filebrowser';
        resolvedPath = `aplicativos/${kind}`;
      } else if (kind === 'filebrowser') {
        resolvedPath = opts?.initialPath || 'raiz';
      }

      setWindows((prev) => {
        // Reuse existing non-wiki tool window if already open
        if (effectiveKind !== 'wiki' && effectiveKind !== 'newpage') {
          const existing = prev.find((w) => w.kind === effectiveKind);
          if (existing) {
            setActiveWindowId(existing.id);
            return prev.map((w) =>
              w.id === existing.id
                ? {
                    ...w,
                    minimized: false,
                    zIndex: nextZ,
                    explorerFilter: opts?.explorerFilter ?? w.explorerFilter,
                    initialPath: resolvedPath ?? w.initialPath,
                    shortcutId:
                      effectiveKind === 'properties' ? opts?.shortcutId : w.shortcutId,
                    title:
                      effectiveKind === 'properties'
                        ? opts?.shortcutId
                          ? `Propriedades — ${
                              DEFAULT_DESKTOP_SHORTCUTS.find(
                                (s) => s.id === opts.shortcutId
                              )?.label || 'Atalho'
                            }`
                          : 'Propriedades — sistema'
                        : w.title,
                  }
                : w
            );
          }
        }

        // Reuse existing wiki window when opening a wiki page
        if (effectiveKind === 'wiki') {
          const existingWiki = prev.find((w) => w.kind === 'wiki');
          const targetPage =
            allAccessiblePages.find((p) => p.id === opts?.pageId) ??
            pages.find((p) => p.slug === 'inicio') ??
            pages[0];
          const title = targetPage?.title || 'Wiki Desktop';
          if (existingWiki && !existingWiki.minimized) {
            setActiveWindowId(existingWiki.id);
            return prev.map((w) =>
              w.id === existingWiki.id
                ? {
                    ...w,
                    title,
                    pageId: targetPage?.id ?? opts?.pageId ?? w.pageId,
                    initialTab: opts?.initialTab ?? 'read',
                    initialDiffRev: opts?.initialDiffRev,
                    initialDiffBase: opts?.initialDiffBase,
                    openedAt: Date.now(),
                    minimized: false,
                    zIndex: nextZ,
                  }
                : w
            );
          }
          if (existingWiki) {
            setActiveWindowId(existingWiki.id);
            return prev.map((w) =>
              w.id === existingWiki.id
                ? {
                    ...w,
                    title,
                    pageId: targetPage?.id ?? opts?.pageId ?? w.pageId,
                    initialTab: opts?.initialTab ?? 'read',
                    initialDiffRev: opts?.initialDiffRev,
                    initialDiffBase: opts?.initialDiffBase,
                    openedAt: Date.now(),
                    minimized: false,
                    zIndex: nextZ,
                  }
                : w
            );
          }
        }

        const vw = window.innerWidth;
        const vh = window.innerHeight - 48;
        const offset = (prev.length % 5) * 26;

        const defaults: Record<WindowKind, { title: string; w: number; h: number }> = {
          wiki: { title: 'Wiki Desktop', w: Math.min(1080, vw - 120), h: Math.min(680, vh - 48) },
          explorer: { title: 'Índice & Categorias', w: Math.min(860, vw - 120), h: Math.min(560, vh - 72) },
          recent: { title: 'Mudanças Recentes', w: Math.min(720, vw - 120), h: Math.min(520, vh - 72) },
          contributors: { title: 'Contribuidores', w: Math.min(680, vw - 120), h: Math.min(480, vh - 80) },
          sandbox: { title: 'Laboratório Wikitext', w: Math.min(920, vw - 100), h: Math.min(560, vh - 72) },
          paint: { title: 'Editor de Imagens (JSON)', w: Math.min(1120, vw - 64), h: Math.min(700, vh - 48) },
          gimp: { title: 'Editor de Imagem (GIMP)', w: Math.min(1260, vw - 36), h: Math.min(780, vh - 32) },
          midi: { title: 'Editor MIDI (.mid)', w: Math.min(1200, vw - 48), h: Math.min(740, vh - 40) },
          docs: { title: 'LibreOffice Writer — Editor de Texto', w: Math.min(1240, vw - 40), h: Math.min(760, vh - 36) },
          sheets: { title: 'LibreOffice Calc — Planilhas', w: Math.min(1240, vw - 40), h: Math.min(760, vh - 36) },
          impress: { title: 'LibreOffice Impress — Apresentações', w: Math.min(1240, vw - 40), h: Math.min(760, vh - 36) },
          draw: { title: 'LibreOffice Draw — Diagramas', w: Math.min(1240, vw - 40), h: Math.min(760, vh - 36) },
          math: { title: 'LibreOffice Math — Fórmulas', w: Math.min(1140, vw - 56), h: Math.min(700, vh - 44) },
          calculator: { title: 'Calculadora', w: Math.min(680, vw - 60), h: Math.min(620, vh - 48) },
          news: { title: 'Notícias Recentes — Importador', w: Math.min(1040, vw - 80), h: Math.min(680, vh - 52) },
          repos: { title: 'Explorador Científico — Repositórios', w: Math.min(1120, vw - 64), h: Math.min(700, vh - 48) },
          settings: { title: 'Configurações do Desktop', w: Math.min(700, vw - 120), h: Math.min(560, vh - 72) },
          newpage: { title: 'Nova Página', w: Math.min(1040, vw - 80), h: Math.min(660, vh - 56) },
          dbbrowser: { title: 'Banco Firebase — Administração', w: Math.min(980, vw - 100), h: Math.min(620, vh - 60) },
          filebrowser: { title: 'Navegador de Arquivos', w: Math.min(1260, vw - 56), h: Math.min(760, vh - 44) },
          properties: { title: 'Propriedades — sistema', w: Math.min(720, vw - 96), h: Math.min(600, vh - 56) },
          privacy: { title: 'Central de Privacidade e Conformidade', w: Math.min(820, vw - 96), h: Math.min(620, vh - 56) },
          usermgmt: { title: 'Administração & Burocracia', w: Math.min(1140, vw - 64), h: Math.min(680, vh - 48) },
          taskmanager: { title: 'Gerenciador de Tarefas', w: Math.min(960, vw - 80), h: Math.min(620, vh - 56) },
          console: { title: 'Console da Wiki', w: Math.min(980, vw - 72), h: Math.min(640, vh - 52) },
          sourcegame: { title: 'Source Engine — Half-Life 2 Arena', w: Math.min(1260, vw - 36), h: Math.min(780, vh - 32) },
          alphaPlayerV1: { title: 'Alpha Player V1.007474 — Editor de Vídeo', w: Math.min(1280, vw - 36), h: Math.min(800, vh - 32) },
          dictionary: { title: 'Dicionário da Língua Portuguesa', w: Math.min(1040, vw - 64), h: Math.min(680, vh - 48) },
          notepad: { title: 'Bloco de Notas', w: Math.min(1080, vw - 56), h: Math.min(700, vh - 44) },
          appearance: { title: 'Personalização & Aparência', w: Math.min(1060, vw - 56), h: Math.min(720, vh - 44) },
          vtf: { title: 'Editor de Imagens VTF (Source / Sprays)', w: Math.min(1220, vw - 40), h: Math.min(760, vh - 36) },
          bspsrc: { title: 'BSPSRC — Descompilador Source (.BSP → .VMF)', w: Math.min(1220, vw - 40), h: Math.min(760, vh - 36) },
          cad: { title: 'CAD Studio — DWG / DXF (LibreDWG)', w: Math.min(1280, vw - 36), h: Math.min(780, vh - 36) },
          inventor3d: { title: 'CAD WAZ — Modelagem Paramétrica 3D', w: Math.min(1280, vw - 36), h: Math.min(780, vh - 36) },
          ytlive: { title: 'livrewww V0.1 (Beta) — Transmissão YouTube', w: Math.min(1260, vw - 36), h: Math.min(780, vh - 36) },
        };

        const d = defaults[effectiveKind];
        const width = Math.max(380, d.w);
        const height = Math.max(300, d.h);
        const x = Math.max(24, Math.min(vw - width - 24, Math.round((vw - width) / 2) + offset + (effectiveKind === 'wiki' ? 60 : 0)));
        const y = Math.max(18, Math.min(vh - height - 18, Math.round((vh - height) / 2) + offset - 8));

        const id = `win-${effectiveKind}-${Date.now()}`;
        const pageObj =
          effectiveKind === 'wiki'
            ? allAccessiblePages.find((p) => p.id === opts?.pageId) ??
              pages.find((p) => p.slug === 'inicio') ??
              pages[0]
            : undefined;

        const shortcutMeta =
          effectiveKind === 'properties' && opts?.shortcutId
            ? DEFAULT_DESKTOP_SHORTCUTS.find((s) => s.id === opts.shortcutId)
            : undefined;

        const newWin: DesktopWindowState = {
          id,
          kind: effectiveKind,
          title:
            pageObj?.title ??
            (effectiveKind === 'properties'
              ? shortcutMeta
                ? `Propriedades — ${shortcutMeta.label}`
                : 'Propriedades — sistema'
              : d.title),
          x,
          y,
          width,
          height,
          zIndex: nextZ,
          minimized: false,
          maximized: vw < 768,
          pageId: pageObj?.id ?? opts?.pageId,
          initialTab: opts?.initialTab ?? 'read',
          initialDiffRev: opts?.initialDiffRev,
          initialDiffBase: opts?.initialDiffBase,
          explorerFilter: opts?.explorerFilter ?? 'all',
          initialPath: resolvedPath,
          shortcutId: effectiveKind === 'properties' ? opts?.shortcutId : undefined,
          openedAt: Date.now(),
        };
        setActiveWindowId(id);
        return [...prev, newWin];
      });
    },
    [allAccessiblePages, pages, canManageUsers]
  );

  // Global Ctrl+Shift+Esc shortcut (Task Manager) and Ctrl+` shortcut (Console)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'Escape') {
        e.preventDefault();
        setGlobalMenu(null);
        setActiveMenu(null);
        openWindow('taskmanager');
      } else if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        (e.key === '`' || e.code === 'Backquote')
      ) {
        e.preventDefault();
        setGlobalMenu(null);
        setActiveMenu(null);
        openWindow('console');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openWindow]);

  const handleNavigateSlug = useCallback(
    (slugOrTitle: string) => {
      const lower = slugOrTitle.trim().toLowerCase();
      const found = allAccessiblePages.find(
        (p) =>
          p.slug.toLowerCase() === lower ||
          p.title.toLowerCase() === lower ||
          p.slug.toLowerCase().endsWith(`:${lower}`)
      );
      if (found) {
        openWindow('wiki', { pageId: found.id });
      } else {
        openWindow('newpage', { slugHint: slugOrTitle });
      }
    },
    [allAccessiblePages, openWindow]
  );

  const handleAcceptCookies = (consent: PrivacyConsentPreferences) => {
    setPrivacyConsent(consent);
    setCookiesAccepted(true);
  };

  const handleRevokeConsent = () => {
    revokePrivacyConsent();
    setPrivacyConsent(null);
    setCookiesAccepted(false);
  };

  const handleGoogleLogin = async () => {
    setLoginLoading(true);
    setLoginError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.isAnonymous || !cred.user.emailVerified) {
        clearExtensionBootMemory();
        await signOut(auth).catch(() => undefined);
        setLoginError(
          'Sua conta Google precisa estar com o e-mail verificado para acessar o Wiki Desktop.'
        );
      }
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      let message = 'Não foi possível concluir o login com Google. Tente novamente.';
      switch (code) {
        case 'auth/popup-closed-by-user':
          message = 'A janela de login foi fechada antes da conclusão.';
          break;
        case 'auth/popup-blocked':
          message = 'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente novamente.';
          break;
        case 'auth/cancelled-popup-request':
          message = 'A solicitação anterior de login foi cancelada. Tente novamente.';
          break;
        case 'auth/network-request-failed':
          message = 'Falha de conexão com o servidor de autenticação. Verifique sua internet.';
          break;
        case 'auth/unauthorized-domain':
          message = 'Este domínio não está autorizado para autenticação no momento.';
          break;
        case 'auth/user-disabled':
          message = 'Esta conta está desativada no provedor de autenticação.';
          break;
        case 'auth/too-many-requests':
          message = 'Muitas tentativas em sequência. Aguarde alguns instantes antes de tentar novamente.';
          break;
      }
      setLoginError(message);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    clearExtensionBootMemory();
    dirtyWindowsRef.current.clear();
    dirtyCallbacksRef.current = {};
    setDirtyWindowIds([]);
    setActiveMenu(null);
    setGlobalMenu(null);
    setActiveWindowId(null);
    await signOut(auth);
  };

  const handleFocusWindow = (id: string) => {
    const nextZ = ++zCounterRef.current;
    setActiveWindowId(id);
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, zIndex: nextZ, minimized: false } : w))
    );
  };

  const forceCloseWindowIds = (idsToClose: string[]) => {
    const closeSet = new Set(idsToClose);
    const protectedIds = new Set(
      windows.filter((w) => w.kind === 'console' && closeSet.has(w.id)).map((w) => w.id)
    );
    for (const id of idsToClose) {
      if (protectedIds.has(id)) continue;
      dirtyWindowsRef.current.delete(id);
      delete dirtyCallbacksRef.current[id];
    }
    setDirtyWindowIds(Array.from(dirtyWindowsRef.current));
    if (protectedIds.size > 0) {
      logPromptwAction(
        'promptw',
        `${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID}) ocultado em segundo plano — coleta contínua ativa.`,
        'sys'
      );
    }
    const nextWindows = windows
      .filter((w) => !closeSet.has(w.id) || protectedIds.has(w.id))
      .map((w) => (protectedIds.has(w.id) ? { ...w, minimized: true } : w));
    setWindows(nextWindows);
    if (activeWindowId && closeSet.has(activeWindowId)) {
      const top = nextWindows.filter((w) => !w.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
      setActiveWindowId(top?.id ?? null);
    }
  };

  const handleCloseWindow = (id: string) => {
    const target = windows.find((w) => w.id === id);
    if (target?.kind === 'console') {
      logPromptwAction(
        'promptw',
        `Tentativa de fechar "${target.title}" convertida em ocultação em segundo plano.`,
        'warn'
      );
      handleMinimizeWindow(id);
      showCtxToast(
        `${PROMPTW_DISPLAY_NAME} permanece oculto coletando logs. Apenas "taskkill promptw" no prompt o encerra.`
      );
      return;
    }
    if (target) {
      logPromptwAction('window', `Fechar janela "${target.title}" (${target.kind})`, 'action');
    }
    if (dirtyWindowsRef.current.has(id)) {
      setPendingCloseIds([id]);
      return;
    }
    forceCloseWindowIds([id]);
  };

  const handleCloseOtherWindows = (keepId: string) => {
    const others = windows.filter((w) => w.id !== keepId).map((w) => w.id);
    if (others.length === 0) return;
    const dirtyOthers = others.filter((id) => dirtyWindowsRef.current.has(id));
    if (dirtyOthers.length > 0) {
      setPendingCloseIds(others);
      return;
    }
    forceCloseWindowIds(others);
  };

  const handleMinimizeWindow = (id: string) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, minimized: true } : w)));
    if (activeWindowId === id) setActiveWindowId(null);
  };

  const handleToggleMaximize = (id: string) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, maximized: !w.maximized } : w))
    );
  };

  const handleMoveResize = (
    id: string,
    rect: { x: number; y: number; width: number; height: number }
  ) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, ...rect } : w)));
  };

  const handleTaskbarWindowClick = (id: string) => {
    const target = windows.find((w) => w.id === id);
    if (!target) return;
    if (!target.minimized && activeWindowId === id) {
      handleMinimizeWindow(id);
    } else {
      handleFocusWindow(id);
    }
  };

  const handleShowAllWindows = () => {
    setWindows((prev) => {
      const anyVisible = prev.some((w) => !w.minimized);
      if (anyVisible && prev.length > 0 && prev.every((w) => !w.minimized)) {
        return prev.map((w) => ({ ...w, minimized: true }));
      }
      return prev.map((w) => ({ ...w, minimized: false }));
    });
  };

  const handleCascadeWindows = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight - 48;
    setWindows((prev) =>
      prev.map((w, idx) => {
        const width = Math.min(w.width, vw - 80);
        const height = Math.min(w.height, vh - 60);
        const offset = (idx % 7) * 32;
        return {
          ...w,
          minimized: false,
          maximized: false,
          x: Math.max(16, Math.min(vw - width - 16, 40 + offset)),
          y: Math.max(12, Math.min(vh - height - 12, 24 + offset)),
          zIndex: ++zCounterRef.current,
        };
      })
    );
  };

  const handleMinimizeAll = () => {
    setWindows((prev) => prev.map((w) => ({ ...w, minimized: true })));
    setActiveWindowId(null);
  };

  const handleRestoreAll = () => {
    setWindows((prev) => prev.map((w) => ({ ...w, minimized: false })));
  };

  const handleToggleWatchlist = async (pageId: string) => {
    if (!user || !privateUser) return;
    const exists = privateUser.watchlist.includes(pageId);
    const nextList = exists
      ? privateUser.watchlist.filter((id) => id !== pageId)
      : [...privateUser.watchlist, pageId];
    setPrivateUser({ ...privateUser, watchlist: nextList });
    await updatePrivatePreferences(user.uid, { watchlist: nextList }, privateUser);
  };

  const handleChangeWallpaper = async (wp: WallpaperId) => {
    logPromptwAction('desktop', `Alterar papel de parede → "${wp}"`, 'action');
    setWallpaper(wp);
    if (user && privateUser) {
      const next = { ...privateUser, wallpaper: wp };
      setPrivateUser(next);
      await updatePrivatePreferences(user.uid, { wallpaper: wp }, privateUser);
    }
  };

  const handleChangeTheme = async (nextTheme: ThemeMode) => {
    logPromptwAction('desktop', `Alterar tema → "${nextTheme}"`, 'action');
    setTheme(nextTheme);
    if (user && privateUser) {
      const next = { ...privateUser, theme: nextTheme };
      setPrivateUser(next);
      await updatePrivatePreferences(user.uid, { theme: nextTheme }, privateUser);
    }
  };

  const handleToggleDesktopIcons = useCallback(() => {
    setDesktopIconsHidden((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('wazzima_desktop_icons_hidden_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (next) setSelectedIconId(null);
      showCtxToast(
        next
          ? 'Atalhos do desktop ocultados.'
          : 'Atalhos do desktop exibidos novamente.'
      );
      return next;
    });
  }, [showCtxToast]);

  const handleResetIcons = async () => {
    const fresh: Record<string, { x: number; y: number }> = {};
    for (const s of DEFAULT_DESKTOP_SHORTCUTS) {
      fresh[s.id] = { x: s.defaultX, y: s.defaultY };
    }
    setIconPositions(fresh);
    if (user) {
      await resetDesktopIcons(
        user.uid,
        DEFAULT_DESKTOP_SHORTCUTS.map((s) => s.id)
      );
    }
  };

  // Draggable desktop icon handlers
  const handleIconPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    shortcut: DesktopShortcutDef
  ) => {
    e.stopPropagation();
    setSelectedIconId(shortcut.id);
    setActiveMenu(null);
    setGlobalMenu(null);
    const pos = iconPositions[shortcut.id] ?? {
      x: shortcut.defaultX,
      y: shortcut.defaultY,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    iconDragRef.current = {
      id: shortcut.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
  };

  const handleIconPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = iconDragRef.current;
    if (!st) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) st.moved = true;
    if (!st.moved) return;
    const maxX = window.innerWidth - 96;
    const maxY = window.innerHeight - 136;
    setIconPositions((prev) => ({
      ...prev,
      [st.id]: {
        x: Math.max(8, Math.min(maxX, st.origX + dx)),
        y: Math.max(8, Math.min(maxY, st.origY + dy)),
      },
    }));
  };

  const handleIconPointerUp = (shortcut: DesktopShortcutDef) => {
    const st = iconDragRef.current;
    iconDragRef.current = null;
    if (!st) return;
    if (st.moved && user) {
      const pos = iconPositions[shortcut.id];
      if (pos) {
        void saveDesktopIconPosition(user.uid, shortcut.id, pos.x, pos.y);
      }
    }
  };

  const launchShortcut = (shortcut: DesktopShortcutDef) => {
    if (shortcut.actionKind === 'wiki' && shortcut.pageSlug) {
      handleNavigateSlug(shortcut.pageSlug);
    } else {
      openWindow(shortcut.actionKind, {
        explorerFilter: shortcut.explorerFilter,
        initialPath: shortcut.initialPath,
      });
    }
  };

  if (!cookiesAccepted) {
    return <CookieOverlay onAccept={handleAcceptCookies} />;
  }

  if (!authReady) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b111c] text-sm text-slate-300">
        Iniciando Wiki Desktop...
      </div>
    );
  }

  if (!user || user.isAnonymous || !user.uid || !user.emailVerified) {
    return (
      <LoginScreen
        onLogin={() => void handleGoogleLogin()}
        loading={loginLoading}
        error={loginError}
      />
    );
  }

  if (isAccountBanned) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b111c] p-6 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-red-500/30 bg-slate-900/95 p-7 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/15 text-red-400">
            <Ban className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-lg font-bold tracking-tight text-white">
            Conta banida
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            O acesso desta conta ao Wiki Desktop foi suspenso por um Administrador ou Burocrata.
          </p>
          {publicUser?.statusReason && (
            <div className="mt-4 rounded-xl border border-slate-700/80 bg-slate-950/70 p-3 text-left text-xs text-slate-200">
              <p className="text-[10px] font-semibold text-slate-400 uppercase">
                Motivo registrado
              </p>
              <p className="mt-1 leading-relaxed">{publicUser.statusReason}</p>
            </div>
          )}
          <p className="mt-4 font-mono-wiki text-[11px] text-slate-500">
            ID da conta: {user.uid.slice(0, 10)}…
          </p>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-slate-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair da conta
          </button>
        </div>
      </div>
    );
  }

  if (extBootStatus !== 'ready' || !extBootReport?.ok) {
    return (
      <ExtensionBootScreen
        status={extBootStatus === 'error' ? 'error' : 'loading'}
        progress={extBootProgress}
        report={extBootReport}
        onRetry={() => {
          void (async () => {
            await reconnectFirestore();
            setBootstrapNonce((n) => n + 1);
          })();
        }}
        onLogout={() => void handleLogout()}
      />
    );
  }

  const wp = WALLPAPERS[wallpaper];
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <WikiImagesProvider
      wikiImages={wikiImages}
      onOpenPaintEditor={() => openWindow('paint')}
      uploadUser={user}
      uploadActorName={publicUser?.displayName || user?.displayName || 'Colaborador'}
      canUploadImages={Boolean(
        user &&
          !user.isAnonymous &&
          user.emailVerified &&
          (!publicUser || publicUser.status === 'active')
      )}
    >
    <div
      id="desktop"
      className={`relative h-full w-full overflow-hidden select-none ${wp.className}`}
      onContextMenu={(e) => {
        if (e.shiftKey) return;
        e.preventDefault();
        setActiveMenu(null);
        const target = e.target as HTMLElement;
        const shortcutHit = target.closest<HTMLElement>('[data-ctx-shortcut-id]');
        if (shortcutHit?.dataset.ctxShortcutId) {
          setSelectedIconId(shortcutHit.dataset.ctxShortcutId);
        }
        const entries = buildContextMenuEntries({
          target,
          windows,
          pages: allAccessiblePages,
          watchlistIds: privateUser?.watchlist ?? [],
          theme,
          canManageUsers,
          onCopy: handleCopyText,
          onNotify: showCtxToast,
          onOpenWindow: openWindow,
          onLaunchShortcut: launchShortcut,
          onNavigateSlug: handleNavigateSlug,
          onFocusWindow: handleFocusWindow,
          onMinimizeWindow: handleMinimizeWindow,
          onToggleMaximize: handleToggleMaximize,
          onCloseWindow: handleCloseWindow,
          onCloseOtherWindows: handleCloseOtherWindows,
          onCascadeWindows: handleCascadeWindows,
          onMinimizeAll: handleMinimizeAll,
          onRestoreAll: handleRestoreAll,
          onToggleTheme: () => void handleChangeTheme(theme === 'dark' ? 'light' : 'dark'),
          desktopIconsHidden,
          onToggleDesktopIcons: handleToggleDesktopIcons,
          onResetIcons: () => void handleResetIcons(),
          onOpenSearch: () => setActiveMenu('search'),
          onToggleWatchlist: (pageId) => void handleToggleWatchlist(pageId),
        });
        setGlobalMenu({ x: e.clientX, y: e.clientY, entries });
      }}
      onClick={() => {
        setSelectedIconId(null);
        setGlobalMenu(null);
      }}
    >
      {/* Wallpaper Backdrop */}
      {wp.image && (
        <img
          src={wp.image}
          alt={wp.label}
          referrerPolicy="no-referrer"
          className="os-wallpaper-img pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
      )}
      <div className="os-wallpaper-scrim pointer-events-none absolute inset-0" />

      {/* Desktop Shortcut Icons Area */}
      <main id="desktop-area" className="desktop-area os-desktop-area relative w-full">
        {!desktopIconsHidden && DEFAULT_DESKTOP_SHORTCUTS.filter(
          (s) => s.actionKind !== 'usermgmt' || canManageUsers
        ).map((s) => {
          const pos = iconPositions[s.id] ?? { x: s.defaultX, y: s.defaultY };
          const selected = selectedIconId === s.id;
          return (
            <button
              key={s.id}
              type="button"
              style={{ left: pos.x, top: pos.y }}
              data-ctx-shortcut-id={s.id}
              onPointerDown={(e) => handleIconPointerDown(e, s)}
              onPointerMove={handleIconPointerMove}
              onPointerUp={() => handleIconPointerUp(s)}
              onDoubleClick={() => launchShortcut(s)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') launchShortcut(s);
              }}
              className={`os-shortcut-tile absolute flex flex-col items-center gap-1.5 rounded-xl p-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                selected
                  ? 'bg-sky-500/25 ring-1 ring-sky-400/50'
                  : 'hover:bg-white/10'
              }`}
            >
              <div className="os-shortcut-box flex items-center justify-center overflow-hidden border border-white/15 bg-slate-900/65 p-1 shadow-lg backdrop-blur-md">
                <ShortcutIconGraphic
                  customImageId={customIconByShortcut[s.id]?.imageId}
                  alt=""
                  className="h-full w-full rounded-lg object-contain"
                  fallback={shortcutIcon(s.icon)}
                />
              </div>
              {appearance.showIconLabels && (
                <span className="os-shortcut-label line-clamp-2 font-medium leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                  {s.label}
                </span>
              )}
            </button>
          );
        })}

        {dataLoading && windows.length === 0 && (
          <div className="pointer-events-none absolute right-6 bottom-6 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-slate-900/75 px-3.5 py-2 text-xs text-slate-200 backdrop-blur-md">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-sky-400" />
            Sincronizando acervo Firebase...
          </div>
        )}
      </main>

      {/* Open Floating Windows */}
      {windows.map((win) => {
        const isActive = activeWindowId === win.id;
        return (
          <DesktopWindow
            key={win.id}
            win={win}
            isActive={isActive}
            icon={windowIcon(win.kind)}
            onFocus={handleFocusWindow}
            onClose={handleCloseWindow}
            onMinimize={handleMinimizeWindow}
            onToggleMaximize={handleToggleMaximize}
            onMoveResize={handleMoveResize}
            dirty={dirtyWindowIds.includes(win.id)}
          >
            {win.kind === 'wiki' && (
              <WikiBrowserWindow
                user={user}
                publicUser={publicUser}
                isAdmin={isAdmin}
                canVerify={canManageUsers}
                page={allAccessiblePages.find((p) => p.id === win.pageId)}
                allPages={allAccessiblePages}
                templates={templates}
                bots={bots}
                watchlistIds={privateUser?.watchlist ?? []}
                initialTab={win.initialTab}
                initialDiffRev={win.initialDiffRev}
                initialDiffBase={win.initialDiffBase}
                navSignal={win.openedAt}
                onNavigatePage={(pageId) => {
                  const p = allAccessiblePages.find((x) => x.id === pageId);
                  setWindows((prev) =>
                    prev.map((w) =>
                      w.id === win.id
                        ? { ...w, pageId, title: p?.title || 'Wiki Desktop' }
                        : w
                    )
                  );
                }}
                onNavigateSlug={handleNavigateSlug}
                onToggleWatchlist={(pageId) => void handleToggleWatchlist(pageId)}
                onCreateMissingPage={(slugHint) =>
                  openWindow('newpage', { slugHint })
                }
                onPageDeleted={() => {
                  const home = pages.find((p) => p.slug === 'inicio') ?? pages[0];
                  if (home) {
                    setWindows((prev) =>
                      prev.map((w) =>
                        w.id === win.id
                          ? { ...w, pageId: home.id, title: home.title }
                          : w
                      )
                    );
                  } else {
                    forceCloseWindowIds([win.id]);
                  }
                }}
                onOpenExplorerPath={(path) =>
                  openWindow('filebrowser', { initialPath: path })
                }
                onDirtyChange={getDirtyCallback(win.id)}
              />
            )}

            {win.kind === 'sandbox' && (
              <SandboxWindow
                allPages={allAccessiblePages}
                templates={templates}
                onNavigateSlug={handleNavigateSlug}
                onDirtyChange={getDirtyCallback(win.id)}
              />
            )}

            {win.kind === 'paint' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Editor Paint…" />}>
                <PaintEditorWindow
                  user={user}
                  publicUser={publicUser}
                  canManageAll={canManageUsers}
                  onDirtyChange={getDirtyCallback(win.id)}
                />
              </Suspense>
            )}

            {win.kind === 'gimp' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Editor de Imagem…" />}>
                <GimpEditorWindow
                  onDirtyChange={getDirtyCallback(win.id)}
                />
              </Suspense>
            )}

            {win.kind === 'midi' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Estúdio MIDI…" />}>
                <MidiEditorWindow
                  onDirtyChange={getDirtyCallback(win.id)}
                />
              </Suspense>
            )}

            {win.kind === 'docs' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Editor de Texto…" />}>
                <DocsEditorWindow
                  authorName={publicUser?.displayName || user.displayName || user.email || 'Você'}
                  onDirtyChange={getDirtyCallback(win.id)}
                />
              </Suspense>
            )}

            {win.kind === 'sheets' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Editor de Planilhas…" />}>
                <SheetsEditorWindow
                  onDirtyChange={getDirtyCallback(win.id)}
                />
              </Suspense>
            )}

            {win.kind === 'impress' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando LibreOffice Impress…" />}>
                <ImpressEditorWindow
                  onDirtyChange={getDirtyCallback(win.id)}
                />
              </Suspense>
            )}

            {win.kind === 'draw' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando LibreOffice Draw…" />}>
                <DrawEditorWindow
                  onDirtyChange={getDirtyCallback(win.id)}
                />
              </Suspense>
            )}

            {win.kind === 'math' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando LibreOffice Math…" />}>
                <MathEditorWindow
                  onDirtyChange={getDirtyCallback(win.id)}
                />
              </Suspense>
            )}

            {win.kind === 'sourcegame' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Wazzima Source Engine…" />}>
                <SourceGameWindow
                  onDirtyChange={getDirtyCallback(win.id)}
                />
              </Suspense>
            )}

            {win.kind === 'alphaPlayerV1' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Alpha Player V1.007474…" />}>
                <AlphaPlayerV1Window
                  onDirtyChange={getDirtyCallback(win.id)}
                />
              </Suspense>
            )}

            {win.kind === 'dictionary' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Dicionário da Língua Portuguesa…" />}>
                <DictionaryWindow />
              </Suspense>
            )}

            {win.kind === 'notepad' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Bloco de Notas…" />}>
                <NotepadWindow onDirtyChange={getDirtyCallback(win.id)} />
              </Suspense>
            )}

            {win.kind === 'appearance' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Personalização & Aparência…" />}>
                <AppearanceWindow
                  theme={theme}
                  wallpaper={wallpaper}
                  onChangeTheme={(t) => void handleChangeTheme(t)}
                  onChangeWallpaper={(wpId) => void handleChangeWallpaper(wpId)}
                />
              </Suspense>
            )}

            {win.kind === 'vtf' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Editor de Imagens VTF…" />}>
                <VtfEditorWindow onDirtyChange={getDirtyCallback(win.id)} />
              </Suspense>
            )}

            {win.kind === 'bspsrc' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando BSPSRC (Descompilador BSP)…" />}>
                <BspSrcWindow />
              </Suspense>
            )}

            {win.kind === 'cad' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando CAD Studio (DWG / DXF)…" />}>
                <CadStudioWindow />
              </Suspense>
            )}

            {win.kind === 'inventor3d' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando CAD WAZ…" />}>
                <Inventor3DWindow />
              </Suspense>
            )}
            {win.kind === 'ytlive' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando livrewww V0.1 (Beta)…" />}>
                <YouTubeLiveWindow />
              </Suspense>
            )}

            {win.kind === 'calculator' && (
              <CalculatorWindow />
            )}

            {win.kind === 'console' && (
              <ConsoleWindow
                user={user}
                isAdmin={isAdmin}
                isBureaucrat={isBureaucrat}
                canManageUsers={canManageUsers}
                publicUser={publicUser}
                privateUser={privateUser}
                wallpaper={wallpaper}
                theme={theme}
                pages={pages}
                drafts={drafts}
                extensions={extensions}
                bots={bots}
                templates={templates}
                wikiImages={wikiImages}
                recentChanges={recentChanges}
                watchlistIds={privateUser?.watchlist ?? []}
                notifications={notifications}
                windows={windows}
                activeWindowId={activeWindowId}
                onOpenWindow={(k, o) => openWindow(k, o)}
                onChangeTheme={(t) => void handleChangeTheme(t)}
                onChangeWallpaper={(wpId) => void handleChangeWallpaper(wpId)}
                onResetIcons={() => void handleResetIcons()}
                onToggleWatchlist={(pageId) => void handleToggleWatchlist(pageId)}
                onProfileUpdated={(displayName, bio) =>
                  setPublicUser((cur) =>
                    cur ? { ...cur, displayName, bio } : cur
                  )
                }
                onRefreshExtensions={() => {
                  void (async () => {
                    await seedInitialExtensionsIfMissing(user);
                    await runExtensionBoot();
                  })();
                }}
                onFocusWindow={handleFocusWindow}
                onMinimizeWindow={handleMinimizeWindow}
                onToggleMaximize={handleToggleMaximize}
                onCloseWindow={handleCloseWindow}
                onCascadeWindows={handleCascadeWindows}
                onMinimizeAll={handleMinimizeAll}
                onRestoreAll={handleRestoreAll}
                onRevokeConsent={handleRevokeConsent}
                onLogout={() => void handleLogout()}
              />
            )}

            {win.kind === 'news' && (
              <NewsImporterWindow
                user={user}
                publicUser={publicUser}
                existingPages={allAccessiblePages}
                onOpenPage={(pageId) => openWindow('wiki', { pageId })}
              />
            )}

            {win.kind === 'repos' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Explorador Científico…" />}>
                <RepoExplorerWindow
                  user={user}
                  publicUser={publicUser}
                  existingPages={allAccessiblePages}
                  onOpenPage={(pageId) => openWindow('wiki', { pageId })}
                />
              </Suspense>
            )}

            {win.kind === 'newpage' && (
              <NewPageWindow
                user={user}
                publicUser={publicUser}
                canManageUsers={canManageUsers}
                allPages={allAccessiblePages}
                templates={templates}
                bots={bots}
                initialTemplate={newPageTemplate}
                initialSlugHint={newPageHint}
                initialCategory={newPageCategory}
                initialNamespace={newPageNamespace}
                onNavigateSlug={handleNavigateSlug}
                onCreated={(pageId) => {
                  setNewPageTemplate(null);
                  setNewPageCategory('');
                  setNewPageNamespace(undefined);
                  forceCloseWindowIds([win.id]);
                  openWindow('wiki', { pageId });
                }}
                onCancel={() => {
                  if (dirtyWindowsRef.current.has(win.id)) {
                    setPendingCloseIds([win.id]);
                    return;
                  }
                  setNewPageTemplate(null);
                  setNewPageCategory('');
                  setNewPageNamespace(undefined);
                  forceCloseWindowIds([win.id]);
                }}
                onDirtyChange={getDirtyCallback(win.id)}
              />
            )}

            {win.kind === 'filebrowser' && (
              <Suspense fallback={<WindowChunkFallback label="Carregando Navegador de Arquivos…" />}>
                <UnifiedFileExplorerWindow
                  user={user}
                  isAdmin={isAdmin}
                  isBureaucrat={isBureaucrat}
                  canManageUsers={canManageUsers}
                  publicUser={publicUser}
                  privateUser={privateUser}
                  wallpaper={wallpaper}
                  theme={theme}
                  initialPath={win.initialPath || 'raiz'}
                  extensions={extensions}
                  bots={bots}
                  templates={templates}
                  wikiImages={wikiImages}
                  pages={pages}
                  drafts={drafts}
                  recentChanges={recentChanges}
                  watchlistIds={privateUser?.watchlist ?? []}
                  notifications={notifications}
                  consent={privacyConsent}
                  windows={windows}
                  activeWindowId={activeWindowId}
                  onRefreshExtensions={() => {
                    void (async () => {
                      await seedInitialExtensionsIfMissing(user);
                      await runExtensionBoot();
                    })();
                  }}
                  onOpenWikiPage={(pageId, initialTab) =>
                    openWindow('wiki', { pageId, initialTab })
                  }
                  onNavigateSlug={handleNavigateSlug}
                  onOpenNewPage={(opts) =>
                    openWindow('newpage', {
                      initialCategory: opts?.initialCategory,
                      initialNamespace: opts?.initialNamespace,
                      template: opts?.template,
                    })
                  }
                  onOpenSandbox={() => openWindow('sandbox')}
                  onOpenApp={(appKind, opts) => openWindow(appKind, opts)}
                  onOpenWindow={(k, o) => openWindow(k, o)}
                  onOpenSystemProperties={() =>
                    openWindow('filebrowser', {
                      initialPath: 'configuracoes/propriedades',
                    })
                  }
                  onChangeWallpaper={(wpId) => void handleChangeWallpaper(wpId)}
                  onChangeTheme={(t) => void handleChangeTheme(t)}
                  onResetIcons={() => void handleResetIcons()}
                  onProfileUpdated={(displayName, bio) =>
                    setPublicUser((cur) =>
                      cur ? { ...cur, displayName, bio } : cur
                    )
                  }
                  onToggleWatchlist={(pageId) => void handleToggleWatchlist(pageId)}
                  onMarkNotifRead={(id) => void markNotificationRead(id)}
                  onDeleteNotif={(id) => void deleteNotification(id)}
                  onConsentUpdated={(next) => setPrivacyConsent(next)}
                  onRevokeConsent={handleRevokeConsent}
                  onFocusWindow={handleFocusWindow}
                  onMinimizeWindow={handleMinimizeWindow}
                  onToggleMaximize={handleToggleMaximize}
                  onCloseWindow={handleCloseWindow}
                  onCascadeWindows={handleCascadeWindows}
                  onMinimizeAll={handleMinimizeAll}
                  onRestoreAll={handleRestoreAll}
                  onDirtyChange={getDirtyCallback(win.id)}
                  onLogout={() => void handleLogout()}
                />
              </Suspense>
            )}

            {win.kind === 'properties' &&
              (() => {
                const targetShortcut = win.shortcutId
                  ? DEFAULT_DESKTOP_SHORTCUTS.find((s) => s.id === win.shortcutId)
                  : undefined;
                if (targetShortcut) {
                  const pos = iconPositions[targetShortcut.id] ?? {
                    x: targetShortcut.defaultX,
                    y: targetShortcut.defaultY,
                  };
                  return (
                    <ShortcutPropertiesWindow
                      shortcut={targetShortcut}
                      position={pos}
                      user={user}
                      actorName={
                        publicUser?.displayName || user?.displayName || 'Colaborador'
                      }
                      customIconAsset={customIconByShortcut[targetShortcut.id]}
                      canEditIcon={Boolean(
                        user &&
                          !user.isAnonymous &&
                          (!publicUser || publicUser.status === 'active')
                      )}
                      onLaunch={() => launchShortcut(targetShortcut)}
                      onClose={() => handleCloseWindow(win.id)}
                    />
                  );
                }
                return (
                  <SystemPropertiesWindow
                    extensionsCount={extensions.length}
                    pagesCount={pages.length}
                    onOpenSystemFolder={() =>
                      openWindow('filebrowser', { initialPath: 'sistema' })
                    }
                    onOpenPrivacy={() => openWindow('privacy')}
                    onClose={() => handleCloseWindow(win.id)}
                  />
                );
              })()}

            {win.kind === 'privacy' && (
              <PrivacyComplianceWindow
                user={user}
                publicUser={publicUser}
                privateUser={privateUser}
                wallpaper={wallpaper}
                theme={theme}
                drafts={drafts}
                notifications={notifications}
                consent={privacyConsent}
                onConsentUpdated={(next) => setPrivacyConsent(next)}
                onRevokeConsent={handleRevokeConsent}
                onOpenUserProfile={() =>
                  openWindow('filebrowser', { initialPath: 'usuario/perfil' })
                }
              />
            )}

            {win.kind === 'usermgmt' && (
              <UserManagementWindow
                user={user}
                publicUser={publicUser}
                isAdmin={isAdmin}
                isBureaucrat={isBureaucrat}
                extensions={extensions}
                bots={bots}
                templates={templates}
                allPages={allAccessiblePages}
                recentChanges={recentChanges}
                onOpenPage={(pageId, initialTab) => {
                  openWindow('wiki', { pageId, initialTab });
                }}
                onRefreshExtensions={() => {
                  void (async () => {
                    await seedInitialExtensionsIfMissing(user);
                    await runExtensionBoot();
                  })();
                }}
                onUseTemplate={(tpl) => {
                  openWindow('newpage', { template: tpl });
                }}
              />
            )}

            {win.kind === 'taskmanager' && (
              <TaskManagerWindow
                windows={windows}
                activeWindowId={activeWindowId}
                pages={pages}
                drafts={drafts}
                extensions={extensions}
                templates={templates}
                wikiImages={wikiImages}
                recentChanges={recentChanges}
                notifications={notifications}
                onFocusWindow={handleFocusWindow}
                onMinimizeWindow={handleMinimizeWindow}
                onToggleMaximize={handleToggleMaximize}
                onCloseWindow={handleCloseWindow}
                onCascadeWindows={handleCascadeWindows}
                onMinimizeAll={handleMinimizeAll}
                onRestoreAll={handleRestoreAll}
              />
            )}
          </DesktopWindow>
        );
      })}

      {/* Global Right-Click Context Menu */}
      <GlobalContextMenu menu={globalMenu} onClose={closeGlobalMenu} />

      {/* Context Menu Action Toast */}
      {ctxToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-16 left-1/2 z-[1200] -translate-x-1/2 rounded-xl border border-slate-700/80 bg-slate-900/95 px-3.5 py-2 text-xs font-medium text-slate-100 shadow-2xl backdrop-blur-xl"
        >
          {ctxToast}
        </div>
      )}

      {/* Floating Global Search Popup */}
      <GlobalSearchPopup
        open={activeMenu === 'search'}
        onClose={() => setActiveMenu(null)}
        pages={pages}
        drafts={drafts}
        extensions={extensions}
        recentChanges={recentChanges}
        canManageUsers={canManageUsers}
        onOpenWindow={(kind, opts) => openWindow(kind, opts)}
      />

      {/* Taskbar Popups */}
      <DesktopMenus
        activeMenu={activeMenu === 'search' ? null : activeMenu}
        onClose={() => setActiveMenu(null)}
        publicUser={publicUser}
        email={user.email || ''}
        isAdmin={isAdmin}
        isBureaucrat={isBureaucrat}
        canManageUsers={canManageUsers}
        pages={pages}
        notifications={notifications}
        watchlistIds={privateUser?.watchlist ?? []}
        onOpenWindow={(kind, opts) => openWindow(kind, opts)}
        onLogout={() => void handleLogout()}
        onResetIcons={() => void handleResetIcons()}
        onMarkNotifRead={(id) => void markNotificationRead(id)}
        onDeleteNotif={(id) => void deleteNotification(id)}
      />

      {/* Taskbar */}
      <Taskbar
        windows={windows}
        activeWindowId={activeWindowId}
        activeMenu={activeMenu}
        unreadCount={unreadCount}
        theme={theme}
        onToggleMenu={(m) => setActiveMenu((cur) => (cur === m ? null : m))}
        onTaskbarWindowClick={handleTaskbarWindowClick}
        onShowAllWindows={handleShowAllWindows}
        onOpenTaskManager={() => openWindow('taskmanager')}
        onToggleTheme={() => void handleChangeTheme(theme === 'dark' ? 'light' : 'dark')}
        dirtyWindowIds={dirtyWindowIds}
      />

      {/* Unsaved Changes Confirmation Modal */}
      <UnsavedChangesModal
        open={Boolean(pendingCloseIds && pendingCloseIds.length > 0)}
        windowTitles={(pendingCloseIds ?? [])
          .filter((id) => dirtyWindowsRef.current.has(id))
          .map((id) => windows.find((w) => w.id === id)?.title || 'Janela')}
        onCancel={() => setPendingCloseIds(null)}
        onDiscard={() => {
          if (pendingCloseIds && pendingCloseIds.length > 0) {
            const closingNewPage = pendingCloseIds.some(
              (id) => windows.find((w) => w.id === id)?.kind === 'newpage'
            );
            if (closingNewPage) {
              setNewPageTemplate(null);
              setNewPageCategory('');
              setNewPageNamespace(undefined);
            }
            forceCloseWindowIds(pendingCloseIds);
          }
          setPendingCloseIds(null);
        }}
      />
    </div>
    </WikiImagesProvider>
  );
}

export default function App() {
  const [bsodCrash, setBsodCrash] = useState<PromptwCrashInfo | null>(() =>
    getPromptwCrashInfo()
  );

  useEffect(() => {
    return subscribePromptwKilled((info) => {
      setBsodCrash(info);
    });
  }, []);

  if (bsodCrash) {
    return <BlueScreenOfDeath crash={bsodCrash} />;
  }

  return (
    <ErrorBoundary>
      <DesktopOSApp />
    </ErrorBoundary>
  );
}
