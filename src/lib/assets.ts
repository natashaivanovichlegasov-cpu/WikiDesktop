import type { DesktopShortcutDef, WallpaperId } from '../types/wiki';

export const ASSETS = {
  desktopWallpaper: '/src/assets/images/desktop_wallpaper_1797775602376.jpg',
  loginBackdrop: '/src/assets/images/login_backdrop_1797775602202.jpg',
  featuredArchive: '/src/assets/images/wiki_featured_archive_1797775601379.jpg',
  coreEmblem: '/assets/aistudio/image_a68d2bb7.png',
} as const;

export const WALLPAPERS: Record<
  WallpaperId,
  { label: string; description: string; image?: string; className: string }
> = {
  horizon: {
    label: 'Horizonte de Vidro',
    description: 'Planos arquitetônicos translúcidos sobre ardósia escura',
    image: ASSETS.desktopWallpaper,
    className: 'bg-[#0b111c]',
  },
  archive: {
    label: 'Biblioteca Noturna',
    description: 'Atrio de arquivo iluminado ao anoitecer',
    image: ASSETS.loginBackdrop,
    className: 'bg-[#0d121a]',
  },
  slate: {
    label: 'Ardósia Minimalista',
    description: 'Superfície mineral neutra para leitura prolongada',
    className: 'bg-gradient-to-br from-[#141a24] via-[#0f1622] to-[#0a0f18]',
  },
  midnight: {
    label: 'Meia-Noite Safira',
    description: 'Gradiente profundo com luz fria discreta',
    className: 'bg-gradient-to-tr from-[#080d17] via-[#101c33] to-[#0a1324]',
  },
};

export const DEFAULT_DESKTOP_SHORTCUTS: DesktopShortcutDef[] = [
  {
    id: 'wiki-home',
    label: 'Wiki Desktop',
    icon: 'book',
    actionKind: 'wiki',
    pageSlug: 'inicio',
    defaultX: 28,
    defaultY: 28,
  },
  {
    id: 'explorer-index',
    label: 'Índice & Categorias',
    icon: 'compass',
    actionKind: 'explorer',
    explorerFilter: 'all',
    defaultX: 28,
    defaultY: 132,
  },
  {
    id: 'archive-manifesto',
    label: 'Arquivo Central',
    icon: 'archive',
    actionKind: 'wiki',
    pageSlug: 'arquivo:refutacao-chronus',
    defaultX: 28,
    defaultY: 236,
  },
  {
    id: 'recent-changes',
    label: 'Mudanças Recentes',
    icon: 'history',
    actionKind: 'recent',
    defaultX: 28,
    defaultY: 340,
  },
  {
    id: 'new-page',
    label: 'Nova Página',
    icon: 'filePlus',
    actionKind: 'newpage',
    defaultX: 134,
    defaultY: 28,
  },
  {
    id: 'syntax-sandbox',
    label: 'Laboratório Wiki',
    icon: 'code',
    actionKind: 'sandbox',
    defaultX: 134,
    defaultY: 132,
  },
  {
    id: 'contributors',
    label: 'Contribuidores',
    icon: 'users',
    actionKind: 'contributors',
    defaultX: 134,
    defaultY: 236,
  },
  {
    id: 'system-settings',
    label: 'Configurações',
    icon: 'settings',
    actionKind: 'settings',
    defaultX: 134,
    defaultY: 340,
  },
  {
    id: 'system-files',
    label: 'Navegador',
    icon: 'folder',
    actionKind: 'filebrowser',
    initialPath: 'raiz',
    defaultX: 28,
    defaultY: 444,
  },
  {
    id: 'db-browser',
    label: 'Banco Firebase',
    icon: 'database',
    actionKind: 'dbbrowser',
    initialPath: 'firebase',
    defaultX: 134,
    defaultY: 444,
  },
  {
    id: 'system-folder',
    label: 'sistema',
    icon: 'folder',
    actionKind: 'filebrowser',
    initialPath: 'sistema',
    defaultX: 240,
    defaultY: 28,
  },
  {
    id: 'bureaucrat-admin',
    label: 'Admin. Burocrata',
    icon: 'shieldAlert',
    actionKind: 'usermgmt',
    defaultX: 240,
    defaultY: 132,
  },
  {
    id: 'paint-editor',
    label: 'Editor de Imagens',
    icon: 'image',
    actionKind: 'paint',
    defaultX: 240,
    defaultY: 236,
  },
];
