import type { Timestamp } from 'firebase/firestore';

export type WikiNamespace =
  | 'artigo'
  | 'arquivo'
  | 'lore'
  | 'guia'
  | 'sistema'
  | 'rascunho';

export type WikiPageStatus = 'published' | 'draft' | 'protected' | 'archived';

export type WallpaperId = 'horizon' | 'archive' | 'slate' | 'midnight';

export type ThemeMode = 'dark' | 'light';

export type RecentChangeAction = 'create' | 'edit' | 'comment' | 'vote' | 'status';

export interface PublicUser {
  uid: string;
  displayName: string;
  photoURL: string;
  role: 'editor' | 'admin';
  bio: string;
  editsCount: number;
  updatedAt?: Timestamp | null;
}

export interface PrivateUser {
  uid: string;
  email: string;
  wallpaper: WallpaperId;
  theme: ThemeMode;
  cookiesAccepted: boolean;
  watchlist: string[];
  updatedAt?: Timestamp | null;
}

export interface DesktopIconCoord {
  iconId: string;
  x: number;
  y: number;
  updatedAt?: Timestamp | null;
}

export interface WikiPage {
  id: string;
  slug: string;
  namespace: WikiNamespace;
  title: string;
  subtitle: string;
  summary: string;
  content: string;
  infoboxTitle: string;
  infoboxType: string;
  infoboxStatus: string;
  infoboxOrigin: string;
  infoboxEra: string;
  infoboxCode: string;
  infoboxBanner: string;
  tags: string[];
  categories: string[];
  status: WikiPageStatus;
  rating: number;
  revisionCount: number;
  viewsCount: number;
  authorId: string;
  authorName: string;
  lastEditorId: string;
  lastEditorName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PageRevision {
  id: string;
  pageId: string;
  revisionNumber: number;
  title: string;
  content: string;
  summary: string;
  editorId: string;
  editorName: string;
  createdAt?: Timestamp | null;
}

export interface PageDiscussion {
  id: string;
  pageId: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  topic: string;
  body: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PageVote {
  pageId: string;
  voterId: string;
  value: -1 | 1;
  updatedAt?: Timestamp | null;
}

export interface RecentChange {
  id: string;
  pageId: string;
  pageSlug: string;
  pageTitle: string;
  namespace: WikiNamespace;
  action: RecentChangeAction;
  summary: string;
  editorId: string;
  editorName: string;
  pageStatus: WikiPageStatus;
  createdAt?: Timestamp | null;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  actorName: string;
  title: string;
  message: string;
  pageId: string;
  read: boolean;
  createdAt?: Timestamp | null;
}

export interface ExtensionApp {
  id: string;
  extId: string;
  name: string;
  fileName: string;
  fileType: 'application';
  folderPath: string;
  version: string;
  category: string;
  description: string;
  enabled: boolean;
  configJson: string;
  sourceCode: string;
  authorId: string;
  authorName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type WindowKind =
  | 'wiki'
  | 'explorer'
  | 'recent'
  | 'contributors'
  | 'sandbox'
  | 'settings'
  | 'newpage'
  | 'dbbrowser'
  | 'filebrowser'
  | 'properties';

export interface DesktopWindowState {
  id: string;
  kind: WindowKind;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
  pageId?: string;
  initialTab?: 'read' | 'talk' | 'edit' | 'history' | 'source';
  explorerFilter?: 'all' | 'categories' | 'tags' | 'drafts' | 'watchlist';
  initialPath?: string;
  shortcutId?: string;
}

export interface DesktopShortcutDef {
  id: string;
  label: string;
  icon:
    | 'book'
    | 'compass'
    | 'history'
    | 'filePlus'
    | 'code'
    | 'users'
    | 'settings'
    | 'archive'
    | 'database'
    | 'folder';
  actionKind: WindowKind;
  pageSlug?: string;
  explorerFilter?: 'all' | 'categories' | 'tags' | 'drafts' | 'watchlist';
  initialPath?: string;
  defaultX: number;
  defaultY: number;
}
