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
  FilePlus,
  History,
  Code2,
  Users,
  Settings,
  LogOut,
  Star,
  FileText,
  Check,
  Trash2,
  RotateCcw,
  Bookmark,
  Shield,
  Database,
  FolderOpen,
  Image as ImageIcon,
  Newspaper,
  Library,
  Activity,
  AtSign,
  Eye,
  Music,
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
import type {
  AppNotification,
  PublicUser,
  WikiNamespace,
  WikiPage,
  WindowKind,
} from '../types/wiki';
import { ASSETS } from '../lib/assets';
import { NAMESPACE_LABELS } from '../lib/wikitext';
import { isMentionNotification } from '../lib/wikiMentions';
import { UserAvatar } from './UserAvatar';

interface DesktopMenusProps {
  activeMenu: 'start' | 'admin' | 'tools' | 'user' | 'notifications' | null;
  onClose: () => void;
  publicUser: PublicUser | null;
  email: string;
  isAdmin: boolean;
  isBureaucrat: boolean;
  canManageUsers: boolean;
  pages: WikiPage[];
  notifications: AppNotification[];
  watchlistIds: string[];
  onOpenWindow: (
    kind: WindowKind,
    opts?: {
      pageId?: string;
      initialTab?: 'read' | 'talk' | 'edit' | 'history' | 'source';
      explorerFilter?: 'all' | 'categories' | 'tags' | 'drafts' | 'watchlist';
      initialPath?: string;
    }
  ) => void;
  onLogout: () => void;
  onResetIcons: () => void;
  onMarkNotifRead: (id: string) => void;
  onDeleteNotif: (id: string) => void;
}

export function DesktopMenus({
  activeMenu,
  onClose,
  publicUser,
  email,
  isAdmin,
  isBureaucrat,
  canManageUsers,
  pages,
  notifications,
  watchlistIds,
  onOpenWindow,
  onLogout,
  onResetIcons,
  onMarkNotifRead,
  onDeleteNotif,
}: DesktopMenusProps) {
  if (!activeMenu) return null;

  const panelClass =
    'fixed bottom-14 z-[950] overflow-hidden rounded-xl border border-slate-300/80 bg-white/95 text-slate-900 shadow-2xl backdrop-blur-xl dark:border-slate-700/80 dark:bg-slate-900/95 dark:text-slate-100';

  const itemClass =
    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-slate-100 dark:hover:bg-slate-800';

  const namespaces = (['artigo', 'arquivo', 'lore', 'guia', 'sistema'] as WikiNamespace[]).map(
    (ns) => ({
      ns,
      label: NAMESPACE_LABELS[ns],
      count: pages.filter((p) => p.namespace === ns).length,
    })
  );

  const launch = (
    kind: WindowKind,
    opts?: {
      pageId?: string;
      initialTab?: 'read' | 'talk' | 'edit' | 'history' | 'source';
      explorerFilter?: 'all' | 'categories' | 'tags' | 'drafts' | 'watchlist';
      initialPath?: string;
    }
  ) => {
    onOpenWindow(kind, opts);
    onClose();
  };

  return (
    <>
      <div
        id="menuOverlay"
        className="menu-overlay fixed inset-0 z-[920]"
        onClick={onClose}
        aria-hidden="true"
      />

      {activeMenu === 'start' && (
        <div id="startMenu" className={`${panelClass} left-2.5 w-80`}>
          <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-300/80 bg-white p-0.5 shadow-xs">
              <img
                src={ASSETS.coreEmblem}
                alt="Logotipo Wiki Desktop"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Wiki Desktop</p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Desktop Wiki · MediaWiki / Wikidot / Fandom
              </p>
            </div>
          </div>

          <div className="space-y-0.5 p-2">
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'raiz' })}
              className={itemClass}
            >
              <FolderOpen className="h-4 w-4 text-amber-500" />
              <span>Navegador de Arquivos (Raiz)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('wiki', { pageId: 'page-inicio' })}
              className={itemClass}
            >
              <BookOpen className="h-4 w-4 text-sky-500" />
              <span>Portal Principal (Início)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('newpage')}
              className={itemClass}
            >
              <FilePlus className="h-4 w-4 text-emerald-500" />
              <span>Criar Nova Página</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'indice' })}
              className={itemClass}
            >
              <Compass className="h-4 w-4 text-indigo-500" />
              <span>Índice Geral e Categorias</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'artigos-recentes' })}
              className={itemClass}
            >
              <History className="h-4 w-4 text-amber-500" />
              <span>Artigos Recentes</span>
            </button>
            <button
              type="button"
              onClick={() => launch('sandbox')}
              className={itemClass}
            >
              <Code2 className="h-4 w-4 text-cyan-500" />
              <span>Laboratório Wikitext</span>
            </button>
            <button
              type="button"
              onClick={() => launch('paint')}
              className={itemClass}
            >
              <ImageIcon className="h-4 w-4 text-sky-500" />
              <span>Editor de Imagens (JSON)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'aplicativos' })}
              className={itemClass}
            >
              <FolderOpen className="h-4 w-4 text-amber-500" />
              <span>Pasta Aplicativos</span>
            </button>
            <button
              type="button"
              onClick={() => launch('gimp')}
              className={itemClass}
            >
              <Layers className="h-4 w-4 text-violet-500" />
              <span>Editor de Imagem (GIMP)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('midi')}
              className={itemClass}
            >
              <Music className="h-4 w-4 text-emerald-500" />
              <span>Editor MIDI (.mid)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('docs')}
              className={itemClass}
            >
              <FileText className="h-4 w-4 text-blue-500" />
              <span>Writer (Texto & Docs)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('sheets')}
              className={itemClass}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <span>Calc (Planilhas)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('impress')}
              className={itemClass}
            >
              <Presentation className="h-4 w-4 text-orange-500" />
              <span>Impress (Apresentações)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('draw')}
              className={itemClass}
            >
              <Shapes className="h-4 w-4 text-amber-500" />
              <span>Draw (Diagramas)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('math')}
              className={itemClass}
            >
              <Sigma className="h-4 w-4 text-rose-500" />
              <span>Math (Fórmulas)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('sourcegame')}
              className={itemClass}
            >
              <Gamepad2 className="h-4 w-4 text-amber-500" />
              <span>Source Engine (HL2)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('alphaPlayerV1')}
              className={itemClass}
            >
              <Clapperboard className="h-4 w-4 text-violet-500" />
              <span>Alpha Player V1.007474</span>
            </button>
            <button
              type="button"
              onClick={() => launch('calculator')}
              className={itemClass}
            >
              <Calculator className="h-4 w-4 text-sky-500" />
              <span>Calculadora</span>
            </button>
            <button
              type="button"
              onClick={() => launch('news')}
              className={itemClass}
            >
              <Newspaper className="h-4 w-4 text-rose-500" />
              <span>Importar Notícias Recentes</span>
            </button>
            <button
              type="button"
              onClick={() => launch('repos')}
              className={itemClass}
            >
              <Library className="h-4 w-4 text-indigo-500" />
              <span>Explorador Científico (Repositórios)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('dictionary')}
              className={itemClass}
            >
              <BookA className="h-4 w-4 text-amber-500" />
              <span>Dicionário (Português)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('notepad')}
              className={itemClass}
            >
              <StickyNote className="h-4 w-4 text-amber-500" />
              <span>Bloco de Notas</span>
            </button>
            <button
              type="button"
              onClick={() => launch('appearance')}
              className={itemClass}
            >
              <SlidersHorizontal className="h-4 w-4 text-sky-500" />
              <span>Personalização & Aparência</span>
            </button>
            <button
              type="button"
              onClick={() => launch('vtf')}
              className={itemClass}
            >
              <Flame className="h-4 w-4 text-orange-500" />
              <span>Editor de Imagens VTF</span>
            </button>
            <button
              type="button"
              onClick={() => launch('bspsrc')}
              className={itemClass}
            >
              <Hammer className="h-4 w-4 text-amber-500" />
              <span>BSPSRC (Descompilador BSP)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('cad')}
              className={itemClass}
            >
              <DraftingCompass className="h-4 w-4 text-sky-500" />
              <span>CAD Studio (DWG / DXF)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('inventor3d')}
              className={itemClass}
            >
              <Box className="h-4 w-4 text-amber-500" />
              <span>CAD WAZ (Paramétrico 3D)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('ytlive')}
              className={itemClass}
            >
              <Radio className="h-4 w-4 text-red-500" />
              <span>livrewww V0.1 (Beta)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'contribuidores' })}
              className={itemClass}
            >
              <Users className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>Contribuidores</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'sistema' })}
              className={itemClass}
            >
              <FolderOpen className="h-4 w-4 text-amber-500" />
              <span>Arquivos do Sistema</span>
            </button>
            {canManageUsers && (
              <button
                type="button"
                onClick={() => launch('filebrowser', { initialPath: 'firebase' })}
                className={itemClass}
              >
                <Database className="h-4 w-4 text-sky-500" />
                <span>Banco Firebase (Admin)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => launch('console')}
              className={itemClass}
            >
              <Terminal className="h-4 w-4 text-emerald-500" />
              <span>Console da Wiki (Ctrl+`)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('taskmanager')}
              className={itemClass}
            >
              <Activity className="h-4 w-4 text-sky-500" />
              <span>Gerenciador de Tarefas</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'configuracoes' })}
              className={itemClass}
            >
              <Settings className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>Configurações da Wiki</span>
            </button>
            <button
              type="button"
              onClick={() => launch('privacy')}
              className={itemClass}
            >
              <Shield className="h-4 w-4 text-emerald-500" />
              <span>Privacidade, LGPD & Leis UE</span>
            </button>
            {canManageUsers && (
              <button
                type="button"
                onClick={() => launch('usermgmt')}
                className={itemClass}
              >
                <Shield className="h-4 w-4 text-amber-500" />
                <span>Gestão de Usuários</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/80 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="min-w-0 pr-2">
              <p className="truncate text-xs font-semibold">
                {publicUser?.displayName || 'Colaborador'}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {isAdmin ? 'Administrador' : isBureaucrat ? 'Burocrata' : 'Editor'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      )}

      {activeMenu === 'admin' && (
        <div id="adminMenu" className={`${panelClass} left-20 w-80`}>
          <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-300/80 bg-white p-0.5 shadow-xs">
              <img
                src={ASSETS.coreEmblem}
                alt="Logotipo Wiki Desktop"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Wiki Desktop</p>
              <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {pages.length} páginas publicadas no acervo
              </p>
            </div>
          </div>

          <div className="max-h-72 space-y-1 overflow-y-auto p-2">
            <p className="px-3 pt-1 pb-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Namespaces
            </p>
            {namespaces.map((item) => (
              <button
                key={item.ns}
                type="button"
                onClick={() => launch('explorer', { explorerFilter: 'all' })}
                className={`${itemClass} justify-between`}
              >
                <span className="font-mono-wiki">{item.ns}:</span>
                <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {item.label} · {item.count}
                </span>
              </button>
            ))}

            <div className="my-1.5 h-px bg-slate-200 dark:bg-slate-800" />
            <p className="px-3 pt-1 pb-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Navegador Unificado
            </p>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'raiz' })}
              className={itemClass}
            >
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span className="truncate">Raiz (/) — Todos os setores</span>
            </button>
            {canManageUsers && (
              <button
                type="button"
                onClick={() => launch('filebrowser', { initialPath: 'firebase' })}
                className={itemClass}
              >
                <Database className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                <span className="truncate">Banco Firebase (.json)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                launch('filebrowser', { initialPath: 'sistema/extensões/extensões' })
              }
              className={itemClass}
            >
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span className="truncate">sistema / extensões / extensões</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'indice/categorias' })}
              className={itemClass}
            >
              <Compass className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span className="truncate">Categorias & Índice</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'configuracoes' })}
              className={itemClass}
            >
              <Settings className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <span className="truncate">Configurações da Wiki</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'usuario' })}
              className={itemClass}
            >
              <Users className="h-3.5 w-3.5 shrink-0 text-sky-500" />
              <span className="truncate">Página do Usuário (Abas)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'artigos-recentes' })}
              className={itemClass}
            >
              <History className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
              <span className="truncate">Artigos Recentes</span>
            </button>
            {canManageUsers && (
              <button
                type="button"
                onClick={() => launch('usermgmt')}
                className={itemClass}
              >
                <Shield className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span className="truncate">Gestão de Usuários (Admin/Burocrata)</span>
              </button>
            )}
            <div className="my-1.5 h-px bg-slate-200 dark:bg-slate-800" />
            <p className="px-3 pt-1 pb-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Acesso rápido
            </p>
            {pages.slice(0, 5).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => launch('wiki', { pageId: p.id })}
                className={itemClass}
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{p.title}</span>
              </button>
            ))}
          </div>

          <div className="flex gap-1.5 border-t border-slate-200 p-2 dark:border-slate-800">
            <button
              type="button"
              onClick={() => launch('explorer', { explorerFilter: 'watchlist' })}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Vigias ({watchlistIds.length})
            </button>
            <button
              type="button"
              onClick={() => launch('explorer', { explorerFilter: 'drafts' })}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <Star className="h-3.5 w-3.5" />
              Rascunhos
            </button>
          </div>
        </div>
      )}

      {activeMenu === 'tools' && (
        <div id="toolsMenu" className={`${panelClass} left-40 w-72`}>
          <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <p className="text-sm font-semibold">Ferramentas</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Páginas especiais e utilitários
            </p>
          </div>
          <div className="space-y-0.5 p-2">
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'raiz' })}
              className={itemClass}
            >
              <FolderOpen className="h-4 w-4 text-amber-500" />
              <span>Navegador de Arquivos (Raiz)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('sandbox')}
              className={itemClass}
            >
              <Code2 className="h-4 w-4 text-sky-500" />
              <span>Laboratório de Sintaxe Wikitext</span>
            </button>
            <button
              type="button"
              onClick={() => launch('paint')}
              className={itemClass}
            >
              <ImageIcon className="h-4 w-4 text-cyan-500" />
              <span>Editor de Imagens (JSON)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'aplicativos' })}
              className={itemClass}
            >
              <FolderOpen className="h-4 w-4 text-amber-500" />
              <span>Pasta Aplicativos</span>
            </button>
            <button
              type="button"
              onClick={() => launch('gimp')}
              className={itemClass}
            >
              <Layers className="h-4 w-4 text-violet-500" />
              <span>Editor de Imagem (GIMP)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('midi')}
              className={itemClass}
            >
              <Music className="h-4 w-4 text-emerald-500" />
              <span>Editor MIDI (.mid)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('docs')}
              className={itemClass}
            >
              <FileText className="h-4 w-4 text-blue-500" />
              <span>Writer (Texto & Docs)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('sheets')}
              className={itemClass}
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              <span>Calc (Planilhas)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('impress')}
              className={itemClass}
            >
              <Presentation className="h-4 w-4 text-orange-500" />
              <span>Impress (Apresentações)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('draw')}
              className={itemClass}
            >
              <Shapes className="h-4 w-4 text-amber-500" />
              <span>Draw (Diagramas)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('math')}
              className={itemClass}
            >
              <Sigma className="h-4 w-4 text-rose-500" />
              <span>Math (Fórmulas)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('sourcegame')}
              className={itemClass}
            >
              <Gamepad2 className="h-4 w-4 text-amber-500" />
              <span>Source Engine (HL2)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('alphaPlayerV1')}
              className={itemClass}
            >
              <Clapperboard className="h-4 w-4 text-violet-500" />
              <span>Alpha Player V1.007474</span>
            </button>
            <button
              type="button"
              onClick={() => launch('calculator')}
              className={itemClass}
            >
              <Calculator className="h-4 w-4 text-sky-500" />
              <span>Calculadora</span>
            </button>
            <button
              type="button"
              onClick={() => launch('news')}
              className={itemClass}
            >
              <Newspaper className="h-4 w-4 text-rose-500" />
              <span>Importar Notícias Recentes</span>
            </button>
            <button
              type="button"
              onClick={() => launch('repos')}
              className={itemClass}
            >
              <Library className="h-4 w-4 text-indigo-500" />
              <span>Explorador Científico (Repositórios)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('dictionary')}
              className={itemClass}
            >
              <BookA className="h-4 w-4 text-amber-500" />
              <span>Dicionário (Português)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('notepad')}
              className={itemClass}
            >
              <StickyNote className="h-4 w-4 text-amber-500" />
              <span>Bloco de Notas</span>
            </button>
            <button
              type="button"
              onClick={() => launch('appearance')}
              className={itemClass}
            >
              <SlidersHorizontal className="h-4 w-4 text-sky-500" />
              <span>Personalização & Aparência</span>
            </button>
            <button
              type="button"
              onClick={() => launch('vtf')}
              className={itemClass}
            >
              <Flame className="h-4 w-4 text-orange-500" />
              <span>Editor de Imagens VTF</span>
            </button>
            <button
              type="button"
              onClick={() => launch('bspsrc')}
              className={itemClass}
            >
              <Hammer className="h-4 w-4 text-amber-500" />
              <span>BSPSRC (Descompilador BSP)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('cad')}
              className={itemClass}
            >
              <DraftingCompass className="h-4 w-4 text-sky-500" />
              <span>CAD Studio (DWG / DXF)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('inventor3d')}
              className={itemClass}
            >
              <Box className="h-4 w-4 text-amber-500" />
              <span>CAD WAZ (Paramétrico 3D)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('ytlive')}
              className={itemClass}
            >
              <Radio className="h-4 w-4 text-red-500" />
              <span>livrewww V0.1 (Beta)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'artigos-recentes' })}
              className={itemClass}
            >
              <History className="h-4 w-4 text-amber-500" />
              <span>Especial: Artigos Recentes</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'indice/categorias' })}
              className={itemClass}
            >
              <Compass className="h-4 w-4 text-indigo-500" />
              <span>Especial: Categorias</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'indice/tags' })}
              className={itemClass}
            >
              <FileText className="h-4 w-4 text-emerald-500" />
              <span>Especial: Nuvem de Tags</span>
            </button>
            <button
              type="button"
              onClick={() =>
                launch('filebrowser', { initialPath: 'sistema/extensões/extensões' })
              }
              className={itemClass}
            >
              <FolderOpen className="h-4 w-4 text-amber-500" />
              <span>Navegador de Extensões</span>
            </button>
            <button
              type="button"
              onClick={() => launch('console')}
              className={itemClass}
            >
              <Terminal className="h-4 w-4 text-emerald-500" />
              <span>Console da Wiki (CLI)</span>
            </button>
            <button
              type="button"
              onClick={() => launch('taskmanager')}
              className={itemClass}
            >
              <Activity className="h-4 w-4 text-sky-500" />
              <span>Gerenciador de Tarefas</span>
            </button>
            {canManageUsers && (
              <button
                type="button"
                onClick={() => launch('filebrowser', { initialPath: 'firebase' })}
                className={itemClass}
              >
                <Database className="h-4 w-4 text-sky-500" />
                <span>Gerenciador Firebase (.json)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onResetIcons();
                onClose();
              }}
              className={itemClass}
            >
              <RotateCcw className="h-4 w-4 text-slate-500" />
              <span>Organizar Ícones do Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => launch('filebrowser', { initialPath: 'configuracoes' })}
              className={itemClass}
            >
              <Settings className="h-4 w-4 text-slate-500" />
              <span>Preferências e Exportação</span>
            </button>
            <button
              type="button"
              onClick={() => launch('privacy')}
              className={itemClass}
            >
              <Shield className="h-4 w-4 text-emerald-500" />
              <span>Privacidade, LGPD & Leis UE</span>
            </button>
          </div>
        </div>
      )}

      {activeMenu === 'user' && (
        <div id="userMenu" className={`${panelClass} right-2.5 w-72`}>
          <div className="flex items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
            <UserAvatar
              uid={publicUser?.uid}
              fallbackUrl={publicUser?.photoURL}
              displayName={publicUser?.displayName || 'Colaborador'}
              className="h-10 w-10 border border-slate-300 dark:border-slate-700"
              textClassName="text-sm"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {publicUser?.displayName || 'Colaborador'}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {email}
              </p>
            </div>
          </div>
          <div className="space-y-1 p-2">
            <div className="flex items-center justify-between px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-sky-500" />
                {isAdmin
                  ? 'Administrador'
                  : isBureaucrat
                  ? 'Burocrata'
                  : 'Editor verificado'}
              </span>
              <span className="tabular-nums">{publicUser?.editsCount ?? 0} edições</span>
            </div>
            {canManageUsers && (
              <button
                type="button"
                onClick={() => launch('usermgmt')}
                className={itemClass}
              >
                <Shield className="h-4 w-4 text-amber-500" />
                <span>Gestão de Usuários</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => launch('settings')}
              className={itemClass}
            >
              <Settings className="h-4 w-4 text-slate-500" />
              <span>Editar perfil e tema</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className={`${itemClass} text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10`}
            >
              <LogOut className="h-4 w-4" />
              <span>Encerrar sessão Google</span>
            </button>
          </div>
        </div>
      )}

      {activeMenu === 'notifications' && (
        <div id="notificationPopup" className={`${panelClass} right-2.5 w-80 sm:w-96`}>
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <p className="text-sm font-semibold">Notificações</p>
              <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {notifications.filter((n) => !n.read).length} não vistas ·{' '}
                {notifications.filter((n) => n.read).length} vistas
              </p>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhuma notificação no momento.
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
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : null;
                  return (
                    <li
                      key={n.id}
                      className={`p-3.5 transition-colors ${
                        n.read
                          ? 'bg-slate-50/40 opacity-85 dark:bg-slate-900/20'
                          : isMention
                            ? 'bg-sky-500/10'
                            : 'bg-sky-500/5'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (n.pageId) {
                              onOpenWindow('wiki', { pageId: n.pageId });
                            }
                            if (!n.read) onMarkNotifRead(n.id);
                            onClose();
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="flex items-center gap-1.5 truncate text-xs font-semibold">
                            {isMention && (
                              <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300">
                                <AtSign className="h-2.5 w-2.5" />
                              </span>
                            )}
                            <span className="truncate">{n.title}</span>
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {n.message}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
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
                        <div className="flex shrink-0 items-center gap-1">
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
                            title="Excluir notificação"
                            onClick={() => onDeleteNotif(n.id)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-rose-600 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}
