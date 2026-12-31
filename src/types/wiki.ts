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

export type UserRole = 'editor' | 'bureaucrat' | 'admin';

export type UserAccountStatus = 'active' | 'blocked' | 'banned';

export type UserFunctionPreset =
  | 'admin'
  | 'bureaucrat'
  | 'editor'
  | 'blocked'
  | 'banned';

export type UserAuditAction =
  | 'role_change'
  | 'status_change'
  | 'profile_delete'
  | 'notice_sent'
  | 'extension_change'
  | 'bot_change'
  | 'bot_run'
  | 'template_change'
  | 'page_verify'
  | 'change_patrol';

export interface PublicUser {
  uid: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  status?: UserAccountStatus;
  statusReason?: string;
  bio: string;
  editsCount: number;
  updatedAt?: Timestamp | null;
}

export interface UserAuditLog {
  id: string;
  targetUid: string;
  targetName: string;
  actorId: string;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  action: UserAuditAction;
  previousValue: string;
  newValue: string;
  reason: string;
  createdAt?: Timestamp | null;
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
  verified?: boolean;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: Timestamp | null;
  verificationNote?: string;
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
  patrolled?: boolean;
  patrolledBy?: string;
  patrolledByName?: string;
  patrolledAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  actorId?: string;
  actorName: string;
  title: string;
  message: string;
  pageId: string;
  read: boolean;
  readAt?: Timestamp | null;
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

export type BotCategory =
  | 'moderacao'
  | 'indexacao'
  | 'backup'
  | 'linkagem'
  | 'formatacao';

export type BotStatus = 'active' | 'paused' | 'disabled';

export interface WikiBot {
  id: string;
  botId: string;
  name: string;
  handle: string;
  category: BotCategory;
  status: BotStatus;
  description: string;
  rateLimitPerMin: number;
  scopeNamespaces: WikiNamespace[];
  autoApproveEdits: boolean;
  scheduleLabel: string;
  configJson: string;
  tasksRunCount: number;
  lastRunSummary: string;
  authorId: string;
  authorName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type TemplateCategory =
  | 'infobox'
  | 'aviso'
  | 'artigo'
  | 'tabela'
  | 'navegacao'
  | 'lore';

export interface WikiTemplate {
  id: string;
  templateId: string;
  name: string;
  syntaxTag: string;
  category: TemplateCategory;
  description: string;
  defaultNamespace: WikiNamespace;
  defaultTags: string[];
  defaultCategories: string[];
  content: string;
  enabled: boolean;
  authorId: string;
  authorName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface WikiImageAsset {
  id: string;
  imageId: string;
  title: string;
  description: string;
  schema: 'wazzima-paint-json/v1';
  width: number;
  height: number;
  sizeBytes: number;
  published: boolean;
  payloadJson: string;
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
  | 'paint'
  | 'gimp'
  | 'midi'
  | 'docs'
  | 'sheets'
  | 'impress'
  | 'draw'
  | 'math'
  | 'calculator'
  | 'news'
  | 'repos'
  | 'settings'
  | 'newpage'
  | 'dbbrowser'
  | 'filebrowser'
  | 'properties'
  | 'privacy'
  | 'usermgmt'
  | 'taskmanager'
  | 'console'
  | 'sourcegame'
  | 'alphaPlayerV1'
  | 'dictionary'
  | 'cad'
  | 'inventor3d'
  | 'ytlive'
  | 'notepad'
  | 'appearance'
  | 'vtf'
  | 'bspsrc';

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
  initialDiffRev?: number;
  initialDiffBase?: number;
  explorerFilter?: 'all' | 'categories' | 'tags' | 'drafts' | 'watchlist';
  initialPath?: string;
  shortcutId?: string;
  openedAt?: number;
}

export interface DesktopShortcutDef {
  id: string;
  label: string;
  icon:
    | 'book'
    | 'bookA'
    | 'compass'
    | 'history'
    | 'filePlus'
    | 'code'
    | 'image'
    | 'layers'
    | 'music'
    | 'fileText'
    | 'spreadsheet'
    | 'calculator'
    | 'newspaper'
    | 'library'
    | 'users'
    | 'settings'
    | 'archive'
    | 'database'
    | 'folder'
    | 'shieldAlert'
    | 'activity'
    | 'terminal';
  actionKind: WindowKind;
  pageSlug?: string;
  explorerFilter?: 'all' | 'categories' | 'tags' | 'drafts' | 'watchlist';
  initialPath?: string;
  defaultX: number;
  defaultY: number;
}
