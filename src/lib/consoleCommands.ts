import type { User } from 'firebase/auth';
import type {
  AppNotification,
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
  WikiPageStatus,
  WikiTemplate,
  WindowKind,
} from '../types/wiki';
import {
  extractWikiLinks,
  NAMESPACE_LABELS,
  STATUS_LABELS,
} from './wikitext';
import {
  collectWikiCategories,
  isAdminOnlyWikiCategory,
  normalizeWikiCategoryName,
  sanitizeWikiCategories,
} from './wikiCategories';
import { parseCsvList, slugify } from './validation';
import { WALLPAPERS } from './assets';
import {
  addDiscussionComment,
  castWikiVote,
  createWikiPage,
  deleteNotification,
  deleteWikiPage,
  fetchContributors,
  fetchPageRevisions,
  getUserVoteOnPage,
  markNotificationRead,
  updatePublicBio,
  updateWikiPage,
} from '../services/wikiService';
import {
  deleteDatabaseDocument,
  listCollectionAsJsonFiles,
  ROOT_FIRESTORE_FOLDERS,
  updateExtensionApp,
} from '../services/fileSystemService';
import {
  BOT_STATUS_LABELS,
  executeBotCycle,
  TEMPLATE_CATEGORY_LABELS,
} from '../services/governanceService';
import {
  batchPatrolRecentChanges,
  getPageVerificationState,
  setPageVerification,
  setRecentChangePatrolled,
  VERIFICATION_STATE_LABELS,
} from '../services/verificationService';
import {
  clearPromptwLogs,
  clearSyncedData,
  formatPromptwLogsAsTxt,
  getPromptwLogCount,
  getPromptwLogs,
  getPromptwUptimeMs,
  getSyncedDataCount,
  getSyncedDataRecord,
  getSyncedDataRecords,
  isPromptwTarget,
  logPromptwAction,
  PROMPTW_DISPLAY_NAME,
  PROMPTW_PID,
  triggerPromptwBsod,
  type PromptwLogLevel,
} from './promptwLogger';

export type ConsoleLineKind =
  | 'input'
  | 'output'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'heading'
  | 'code'
  | 'table';

export interface ConsoleActionLink {
  label: string;
  action:
    | { type: 'wiki'; pageId: string; tab?: 'read' | 'talk' | 'edit' | 'history' | 'source' }
    | { type: 'explorer'; path: string }
    | { type: 'cmd'; command: string }
    | { type: 'app'; kind: WindowKind; standalone?: boolean };
}

export interface ConsoleOutputLine {
  id: string;
  kind: ConsoleLineKind;
  text: string;
  timestamp: string;
  links?: ConsoleActionLink[];
  table?: { headers: string[]; rows: string[][] };
}

export type ConsoleCategory =
  | 'sistema'
  | 'paginas'
  | 'taxonomia'
  | 'navegacao'
  | 'usuarios'
  | 'governanca'
  | 'firebase';

export const CONSOLE_CATEGORY_LABELS: Record<ConsoleCategory, string> = {
  sistema: 'Sistema & Ajuda',
  paginas: 'Páginas & Artigos',
  taxonomia: 'Categorias & Tags',
  navegacao: 'Navegação & Janelas',
  usuarios: 'Usuários & Conta',
  governanca: 'Extensões, Bots & Modelos',
  firebase: 'Banco Firebase',
};

export interface ConsoleContext {
  user: User;
  isAdmin: boolean;
  isBureaucrat: boolean;
  canManageUsers: boolean;
  publicUser: PublicUser | null;
  privateUser: PrivateUser | null;
  wallpaper: WallpaperId;
  theme: ThemeMode;
  pages: WikiPage[];
  drafts: WikiPage[];
  extensions: ExtensionApp[];
  bots: WikiBot[];
  templates: WikiTemplate[];
  wikiImages: WikiImageAsset[];
  recentChanges: RecentChange[];
  watchlistIds: string[];
  notifications: AppNotification[];
  windows: DesktopWindowState[];
  activeWindowId: string | null;
  commandHistory: string[];
  onOpenWindow: (
    kind: WindowKind,
    opts?: {
      pageId?: string;
      initialTab?: 'read' | 'talk' | 'edit' | 'history' | 'source';
      initialPath?: string;
      slugHint?: string;
      template?: WikiTemplate | null;
      initialCategory?: string;
      initialNamespace?: WikiNamespace;
      standalone?: boolean;
    }
  ) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeWallpaper: (wp: WallpaperId) => void;
  onResetIcons: () => void;
  onToggleWatchlist: (pageId: string) => void;
  onProfileUpdated: (displayName: string, bio: string) => void;
  onRefreshExtensions: () => void;
  onFocusWindow: (id: string) => void;
  onMinimizeWindow: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onCloseWindow: (id: string) => void;
  onCascadeWindows: () => void;
  onMinimizeAll: () => void;
  onRestoreAll: () => void;
  onRevokeConsent?: () => void;
  onLogout: () => void;
  clearOutput: () => void;
  print: (line: Omit<ConsoleOutputLine, 'id' | 'timestamp'>) => void;
}

export interface ParsedCommand {
  name: string;
  args: string[];
  flags: Record<string, string | boolean>;
  raw: string;
}

export interface CommandDefinition {
  name: string;
  aliases?: string[];
  category: ConsoleCategory;
  summary: string;
  usage: string;
  examples: string[];
  requiresAdmin?: boolean;
  requiresStaff?: boolean;
  flags?: string[];
  run: (ctx: ConsoleContext, parsed: ParsedCommand) => Promise<void> | void;
}

let lineSeq = 0;
export function makeConsoleLine(
  kind: ConsoleLineKind,
  text: string,
  extra?: Pick<ConsoleOutputLine, 'links' | 'table'>
): ConsoleOutputLine {
  lineSeq += 1;
  return {
    id: `cl-${Date.now()}-${lineSeq}`,
    kind,
    text,
    timestamp: new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    ...extra,
  };
}

/** Tokenizes CLI input supporting single/double quotes and `--flag=value` / `--flag`. */
export function parseConsoleInput(rawInput: string): ParsedCommand {
  const raw = rawInput.trim();
  const tokens: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  let escaping = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (escaping) {
      cur += ch;
      escaping = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      escaping = true;
      continue;
    }
    if ((ch === '"' || ch === "'") && !quote) {
      quote = ch;
      continue;
    }
    if (ch === quote) {
      quote = null;
      continue;
    }
    if (!quote && /\s/.test(ch)) {
      if (cur.length > 0) {
        tokens.push(cur);
        cur = '';
      }
      continue;
    }
    cur += ch;
  }
  if (cur.length > 0) tokens.push(cur);

  const name = (tokens[0] ?? '').toLowerCase();
  const args: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 1; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.startsWith('--') && tok.length > 2) {
      const eqIdx = tok.indexOf('=');
      if (eqIdx !== -1) {
        const key = tok.slice(2, eqIdx).toLowerCase();
        const val = tok.slice(eqIdx + 1);
        flags[key] = val;
      } else {
        flags[tok.slice(2).toLowerCase()] = true;
      }
    } else {
      args.push(tok);
    }
  }

  return { name, args, flags, raw };
}

/** Safe recursive-descent arithmetic evaluator (supports +, -, *, /, %, ^, parentheses). */
export function safeEvaluateMath(expr: string): number {
  const cleaned = expr.replace(/,/g, '.').replace(/\s+/g, '');
  if (!cleaned) throw new Error('Expressão vazia.');
  if (!/^[0-9.+\-*/%^()]+$/.test(cleaned)) {
    throw new Error('Use apenas números e operadores (+, -, *, /, %, ^, parênteses).');
  }
  let pos = 0;

  const peek = () => cleaned[pos];
  const consume = () => cleaned[pos++];

  const parsePrimary = (): number => {
    const ch = peek();
    if (ch === '(') {
      consume();
      const val = parseExpr();
      if (peek() !== ')') throw new Error('Parêntese não fechado.');
      consume();
      return val;
    }
    if (ch === '+') {
      consume();
      return parsePrimary();
    }
    if (ch === '-') {
      consume();
      return -parsePrimary();
    }
    const start = pos;
    let hasDot = false;
    while (pos < cleaned.length) {
      const c = cleaned[pos];
      if (c >= '0' && c <= '9') {
        pos += 1;
      } else if (c === '.' && !hasDot) {
        hasDot = true;
        pos += 1;
      } else {
        break;
      }
    }
    if (pos === start) throw new Error(`Token inesperado em "${cleaned.slice(pos)}".`);
    const num = Number(cleaned.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Número inválido.');
    return num;
  };

  const parsePower = (): number => {
    let base = parsePrimary();
    if (peek() === '^') {
      consume();
      base = Math.pow(base, parsePower());
    }
    return base;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Divisão por zero.');
        left /= right;
      } else {
        if (right === 0) throw new Error('Módulo por zero.');
        left %= right;
      }
    }
    return left;
  };

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const result = parseExpr();
  if (pos < cleaned.length) {
    throw new Error(`Expressão inválida a partir de "${cleaned.slice(pos)}".`);
  }
  if (!Number.isFinite(result)) throw new Error('Resultado fora do limite numérico.');
  return result;
}

const APP_TARGET_MAP: Record<string, { kind: WindowKind; path?: string; label: string }> = {
  wiki: { kind: 'wiki', label: 'Wiki Desktop' },
  inicio: { kind: 'wiki', label: 'Wiki Desktop (Início)' },
  raiz: { kind: 'filebrowser', path: 'raiz', label: 'Navegador de Arquivos (Raiz)' },
  navegador: { kind: 'filebrowser', path: 'raiz', label: 'Navegador de Arquivos' },
  arquivos: { kind: 'filebrowser', path: 'raiz', label: 'Navegador de Arquivos' },
  filebrowser: { kind: 'filebrowser', path: 'raiz', label: 'Navegador de Arquivos' },
  indice: { kind: 'filebrowser', path: 'indice', label: 'Índice & Categorias' },
  explorer: { kind: 'explorer', path: 'indice', label: 'Índice & Categorias' },
  categorias: { kind: 'filebrowser', path: 'indice/categorias', label: 'Categorias' },
  tags: { kind: 'filebrowser', path: 'indice/tags', label: 'Tags' },
  recent: { kind: 'recent', path: 'artigos-recentes', label: 'Artigos Recentes' },
  recentes: { kind: 'recent', path: 'artigos-recentes', label: 'Artigos Recentes' },
  contribuidores: { kind: 'contributors', path: 'contribuidores', label: 'Comunidade' },
  comunidade: { kind: 'contributors', path: 'contribuidores', label: 'Comunidade' },
  usuario: { kind: 'filebrowser', path: 'usuario', label: 'Minha Conta' },
  conta: { kind: 'filebrowser', path: 'usuario', label: 'Minha Conta' },
  perfil: { kind: 'filebrowser', path: 'usuario/perfil', label: 'Perfil Público' },
  config: { kind: 'settings', path: 'configuracoes', label: 'Configurações' },
  configuracoes: { kind: 'settings', path: 'configuracoes', label: 'Configurações' },
  settings: { kind: 'settings', path: 'configuracoes', label: 'Configurações' },
  privacidade: { kind: 'privacy', path: 'configuracoes/privacidade', label: 'Privacidade & LGPD' },
  lgpd: { kind: 'privacy', path: 'configuracoes/privacidade', label: 'Privacidade & LGPD' },
  propriedades: { kind: 'properties', path: 'configuracoes/propriedades', label: 'Propriedades do Sistema' },
  sistema: { kind: 'filebrowser', path: 'sistema', label: 'Pasta sistema' },
  extensoes: { kind: 'filebrowser', path: 'sistema/extensões/extensões', label: 'Extensões (.app)' },
  firebase: { kind: 'dbbrowser', path: 'firebase', label: 'Banco Firebase' },
  db: { kind: 'dbbrowser', path: 'firebase', label: 'Banco Firebase' },
  admin: { kind: 'usermgmt', path: 'administracao', label: 'Administração & Burocracia' },
  administracao: { kind: 'usermgmt', path: 'administracao', label: 'Administração & Burocracia' },
  usermgmt: { kind: 'usermgmt', path: 'administracao', label: 'Gestão de Usuários' },
  aplicativos: { kind: 'filebrowser', path: 'aplicativos', label: 'Pasta Aplicativos' },
  apps: { kind: 'filebrowser', path: 'aplicativos', label: 'Pasta Aplicativos' },
  newpage: { kind: 'newpage', label: 'Criar Nova Página' },
  nova: { kind: 'newpage', label: 'Criar Nova Página' },
  docs: { kind: 'docs', label: 'LibreOffice Writer (Texto)' },
  writer: { kind: 'docs', label: 'LibreOffice Writer (Texto)' },
  texto: { kind: 'docs', label: 'LibreOffice Writer (Texto)' },
  word: { kind: 'docs', label: 'LibreOffice Writer (Texto)' },
  sheets: { kind: 'sheets', label: 'LibreOffice Calc (Planilhas)' },
  planilhas: { kind: 'sheets', label: 'LibreOffice Calc (Planilhas)' },
  excel: { kind: 'sheets', label: 'LibreOffice Calc (Planilhas)' },
  impress: { kind: 'impress', label: 'LibreOffice Impress (Apresentações)' },
  slides: { kind: 'impress', label: 'LibreOffice Impress (Apresentações)' },
  draw: { kind: 'draw', label: 'LibreOffice Draw (Diagramas)' },
  diagrama: { kind: 'draw', label: 'LibreOffice Draw (Diagramas)' },
  fluxograma: { kind: 'draw', label: 'LibreOffice Draw (Diagramas)' },
  math: { kind: 'math', label: 'LibreOffice Math (Fórmulas)' },
  formula: { kind: 'math', label: 'LibreOffice Math (Fórmulas)' },
  formulas: { kind: 'math', label: 'LibreOffice Math (Fórmulas)' },
  libreoffice: { kind: 'filebrowser', path: 'aplicativos', label: 'Suíte LibreOffice (Aplicativos)' },
  source: { kind: 'sourcegame', label: 'Source Engine (Half-Life 2 Arena)' },
  sourcegame: { kind: 'sourcegame', label: 'Source Engine (Half-Life 2 Arena)' },
  hl2: { kind: 'sourcegame', label: 'Source Engine (Half-Life 2 Arena)' },
  halflife: { kind: 'sourcegame', label: 'Source Engine (Half-Life 2 Arena)' },
  valve: { kind: 'sourcegame', label: 'Source Engine (Half-Life 2 Arena)' },
  jogo: { kind: 'sourcegame', label: 'Source Engine (Half-Life 2 Arena)' },
  alphaplayerv1: { kind: 'alphaPlayerV1', label: 'Alpha Player V1.007474 (Editor de Vídeo)' },
  alphaplayer: { kind: 'alphaPlayerV1', label: 'Alpha Player V1.007474 (Editor de Vídeo)' },
  alpha: { kind: 'alphaPlayerV1', label: 'Alpha Player V1.007474 (Editor de Vídeo)' },
  video: { kind: 'alphaPlayerV1', label: 'Alpha Player V1.007474 (Editor de Vídeo)' },
  videos: { kind: 'alphaPlayerV1', label: 'Alpha Player V1.007474 (Editor de Vídeo)' },
  editorvideo: { kind: 'alphaPlayerV1', label: 'Alpha Player V1.007474 (Editor de Vídeo)' },
  gimp: { kind: 'gimp', label: 'Editor de Imagem (GIMP)' },
  imagem: { kind: 'gimp', label: 'Editor de Imagem (GIMP)' },
  paint: { kind: 'paint', label: 'Editor de Imagens (JSON)' },
  midi: { kind: 'midi', label: 'Editor MIDI (.mid)' },
  sintetizador: { kind: 'midi', label: 'Editor MIDI (.mid)' },
  calc: { kind: 'calculator', label: 'Calculadora' },
  calculadora: { kind: 'calculator', label: 'Calculadora' },
  calculator: { kind: 'calculator', label: 'Calculadora' },
  sandbox: { kind: 'sandbox', label: 'Laboratório Wikitext' },
  lab: { kind: 'sandbox', label: 'Laboratório Wikitext' },
  news: { kind: 'news', label: 'Importador de Notícias' },
  noticias: { kind: 'news', label: 'Importador de Notícias' },
  repos: { kind: 'repos', label: 'Explorador Científico' },
  repositorios: { kind: 'repos', label: 'Explorador Científico' },
  dictionary: { kind: 'dictionary', label: 'Dicionário da Língua Portuguesa' },
  dicionario: { kind: 'dictionary', label: 'Dicionário da Língua Portuguesa' },
  dic: { kind: 'dictionary', label: 'Dicionário da Língua Portuguesa' },
  palavra: { kind: 'dictionary', label: 'Dicionário da Língua Portuguesa' },
  verbete: { kind: 'dictionary', label: 'Dicionário da Língua Portuguesa' },
  notepad: { kind: 'notepad', label: 'Bloco de Notas' },
  notas: { kind: 'notepad', label: 'Bloco de Notas' },
  nota: { kind: 'notepad', label: 'Bloco de Notas' },
  bloco: { kind: 'notepad', label: 'Bloco de Notas' },
  'bloco-de-notas': { kind: 'notepad', label: 'Bloco de Notas' },
  blocodenotas: { kind: 'notepad', label: 'Bloco de Notas' },
  txt: { kind: 'notepad', label: 'Bloco de Notas' },
  appearance: { kind: 'appearance', label: 'Personalização & Aparência' },
  aparencia: { kind: 'appearance', label: 'Personalização & Aparência' },
  personalizacao: { kind: 'appearance', label: 'Personalização & Aparência' },
  visual: { kind: 'appearance', label: 'Personalização & Aparência' },
  tamanho: { kind: 'appearance', label: 'Personalização & Aparência' },
  tamanhos: { kind: 'appearance', label: 'Personalização & Aparência' },
  vtf: { kind: 'vtf', label: 'Editor de Imagens VTF' },
  'vtf-editor': { kind: 'vtf', label: 'Editor de Imagens VTF' },
  vtfeditor: { kind: 'vtf', label: 'Editor de Imagens VTF' },
  spray: { kind: 'vtf', label: 'Editor de Imagens VTF' },
  tf2: { kind: 'vtf', label: 'Editor de Imagens VTF' },
  vmt: { kind: 'vtf', label: 'Editor de Imagens VTF' },
  bspsrc: { kind: 'bspsrc', label: 'BSPSRC (Descompilador BSP)' },
  bspsource: { kind: 'bspsrc', label: 'BSPSRC (Descompilador BSP)' },
  bsp: { kind: 'bspsrc', label: 'BSPSRC (Descompilador BSP)' },
  vmf: { kind: 'bspsrc', label: 'BSPSRC (Descompilador BSP)' },
  hammer: { kind: 'bspsrc', label: 'BSPSRC (Descompilador BSP)' },
  decompiler: { kind: 'bspsrc', label: 'BSPSRC (Descompilador BSP)' },
  cad: { kind: 'cad', label: 'CAD Studio (DWG / DXF)' },
  dwg: { kind: 'cad', label: 'CAD Studio (DWG / DXF)' },
  dxf: { kind: 'cad', label: 'CAD Studio (DWG / DXF)' },
  autocad: { kind: 'cad', label: 'CAD Studio (DWG / DXF)' },
  planta: { kind: 'cad', label: 'CAD Studio (DWG / DXF)' },
  desenho: { kind: 'cad', label: 'CAD Studio (DWG / DXF)' },
  libredwg: { kind: 'cad', label: 'CAD Studio (DWG / DXF)' },
  cadwaz: { kind: 'inventor3d', label: 'CAD WAZ' },
  'cad-waz': { kind: 'inventor3d', label: 'CAD WAZ' },
  waz: { kind: 'inventor3d', label: 'CAD WAZ' },
  inventor: { kind: 'inventor3d', label: 'CAD WAZ' },
  inventory: { kind: 'inventor3d', label: 'CAD WAZ' },
  inventor3d: { kind: 'inventor3d', label: 'CAD WAZ' },
  autodesk: { kind: 'inventor3d', label: 'CAD WAZ' },
  ipt: { kind: 'inventor3d', label: 'CAD WAZ' },
  iam: { kind: 'inventor3d', label: 'CAD WAZ' },
  stl: { kind: 'inventor3d', label: 'CAD WAZ' },
  ytlive: { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  live: { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  youtube: { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  stream: { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  rtmp: { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  broadcast: { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  transmissao: { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  obs: { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  livrewww: { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  'livrewww-v0.1': { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  livre: { kind: 'ytlive', label: 'livrewww V0.1 (Beta)' },
  taskmanager: { kind: 'taskmanager', label: 'Gerenciador de Tarefas' },
  tarefas: { kind: 'taskmanager', label: 'Gerenciador de Tarefas' },
  console: { kind: 'console', label: 'Console' },
  terminal: { kind: 'console', label: 'Console' },
};

const VALID_NAMESPACES: WikiNamespace[] = [
  'artigo',
  'arquivo',
  'lore',
  'guia',
  'sistema',
  'rascunho',
];

const VALID_STATUSES: WikiPageStatus[] = [
  'published',
  'draft',
  'protected',
  'archived',
];

function findPage(ctx: ConsoleContext, ref: string): WikiPage | undefined {
  const q = ref.trim().toLowerCase();
  if (!q) return undefined;
  const all = [...ctx.pages, ...ctx.drafts];
  return (
    all.find((p) => p.id.toLowerCase() === q) ??
    all.find((p) => p.slug.toLowerCase() === q) ??
    all.find((p) => p.slug.toLowerCase().endsWith(`:${q}`)) ??
    all.find((p) => p.title.toLowerCase() === q) ??
    all.find((p) => p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q))
  );
}

function resolveActorRole(ctx: ConsoleContext): 'admin' | 'bureaucrat' | null {
  if (ctx.isAdmin) return 'admin';
  if (ctx.isBureaucrat) return 'bureaucrat';
  return null;
}

function getActorName(ctx: ConsoleContext): string {
  return (
    ctx.publicUser?.displayName ||
    ctx.user.displayName ||
    ctx.user.email?.split('@')[0] ||
    'Colaborador'
  );
}

function flagStr(flags: Record<string, string | boolean>, key: string): string | undefined {
  const v = flags[key];
  return typeof v === 'string' ? v : undefined;
}

function buildExportPayload(ctx: ConsoleContext) {
  return {
    exportedAt: new Date().toISOString(),
    source: 'Wiki Desktop Console',
    user: ctx.publicUser?.displayName || ctx.user.email || ctx.user.uid,
    stats: {
      pages: ctx.pages.length,
      drafts: ctx.drafts.length,
      extensions: ctx.extensions.length,
      templates: ctx.templates.length,
      bots: ctx.bots.length,
      recentChanges: ctx.recentChanges.length,
    },
    pages: ctx.pages.map((p) => ({
      id: p.id,
      slug: p.slug,
      namespace: p.namespace,
      title: p.title,
      subtitle: p.subtitle,
      categories: p.categories,
      tags: p.tags,
      status: p.status,
      rating: p.rating,
      viewsCount: p.viewsCount,
      revisionCount: p.revisionCount,
      content: p.content,
    })),
  };
}

function triggerDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function findCommand(name: string): CommandDefinition | undefined {
  const lower = name.toLowerCase();
  return CONSOLE_COMMANDS.find(
    (c) => c.name === lower || (c.aliases && c.aliases.includes(lower))
  );
}

export const CONSOLE_COMMANDS: CommandDefinition[] = [
  // ---------- SISTEMA & AJUDA ----------
  {
    name: 'help',
    aliases: ['ajuda', 'man', '?'],
    category: 'sistema',
    summary: 'Lista todos os comandos ou mostra a ajuda detalhada de um comando/categoria.',
    usage: 'help [comando | categoria]',
    examples: ['help', 'help create', 'help paginas', 'man db-ls'],
    run: (ctx, { args }) => {
      const target = args[0]?.toLowerCase();
      if (!target) {
        ctx.print({
          kind: 'heading',
          text: `Ajuda do Console — ${CONSOLE_COMMANDS.length} comandos disponíveis`,
        });
        ctx.print({
          kind: 'info',
          text: 'Use "help <comando>" para ver sintaxe e exemplos, "help <categoria>" para filtrar, ou Tab para autocompletar.',
        });
        const cats = Object.keys(CONSOLE_CATEGORY_LABELS) as ConsoleCategory[];
        for (const cat of cats) {
          const list = CONSOLE_COMMANDS.filter((c) => c.category === cat);
          const rows = list.map((c) => [
            c.name + (c.aliases?.length ? ` (${c.aliases.slice(0, 2).join(', ')})` : ''),
            c.summary + (c.requiresAdmin ? ' [Admin]' : c.requiresStaff ? ' [Staff]' : ''),
          ]);
          ctx.print({
            kind: 'table',
            text: CONSOLE_CATEGORY_LABELS[cat],
            table: { headers: ['Comando', 'Descrição'], rows },
          });
        }
        ctx.print({
          kind: 'info',
          text: 'Dica: você pode encadear comandos com "batch cmd1; cmd2" e usar aspas para textos com espaço.',
        });
        return;
      }

      if (target in CONSOLE_CATEGORY_LABELS) {
        const cat = target as ConsoleCategory;
        const list = CONSOLE_COMMANDS.filter((c) => c.category === cat);
        ctx.print({
          kind: 'table',
          text: `Categoria: ${CONSOLE_CATEGORY_LABELS[cat]}`,
          table: {
            headers: ['Comando', 'Uso', 'Descrição'],
            rows: list.map((c) => [c.name, c.usage, c.summary]),
          },
        });
        return;
      }

      const cmd = findCommand(target);
      if (!cmd) {
        ctx.print({
          kind: 'error',
          text: `Comando ou categoria "${target}" não encontrado. Digite "help" para listar tudo.`,
        });
        return;
      }

      ctx.print({
        kind: 'heading',
        text: `${cmd.name}${cmd.aliases?.length ? ` (aliases: ${cmd.aliases.join(', ')})` : ''}`,
      });
      ctx.print({ kind: 'output', text: `Descrição: ${cmd.summary}` });
      ctx.print({ kind: 'output', text: `Categoria: ${CONSOLE_CATEGORY_LABELS[cmd.category]}` });
      ctx.print({ kind: 'code', text: `Uso: ${cmd.usage}` });
      if (cmd.requiresAdmin) {
        ctx.print({ kind: 'warning', text: 'Permissão: apenas Administradores.' });
      } else if (cmd.requiresStaff) {
        ctx.print({ kind: 'warning', text: 'Permissão: Administradores ou Burocratas.' });
      }
      if (cmd.flags?.length) {
        ctx.print({ kind: 'output', text: `Opções: ${cmd.flags.join(', ')}` });
      }
      ctx.print({
        kind: 'info',
        text: `Exemplos:\n${cmd.examples.map((e) => `  > ${e}`).join('\n')}`,
        links: cmd.examples.slice(0, 3).map((e) => ({
          label: `Executar: ${e}`,
          action: { type: 'cmd', command: e },
        })),
      });
    },
  },
  {
    name: 'clear',
    aliases: ['cls', 'limpar'],
    category: 'sistema',
    summary: 'Limpa a saída atual do console.',
    usage: 'clear',
    examples: ['clear'],
    run: (ctx) => {
      ctx.clearOutput();
    },
  },
  {
    name: 'echo',
    category: 'sistema',
    summary: 'Imprime um texto na tela do console.',
    usage: 'echo <texto>',
    examples: ['echo Olá, Wiki Desktop!'],
    run: (ctx, { args }) => {
      ctx.print({ kind: 'output', text: args.join(' ') });
    },
  },
  {
    name: 'history',
    aliases: ['hist'],
    category: 'sistema',
    summary: 'Mostra o histórico dos últimos comandos executados.',
    usage: 'history [limite]',
    examples: ['history', 'history 10'],
    run: (ctx, { args }) => {
      const lim = Math.max(1, Math.min(100, Number(args[0]) || 25));
      const slice = ctx.commandHistory.slice(-lim);
      if (slice.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhum comando no histórico ainda.' });
        return;
      }
      ctx.print({
        kind: 'output',
        text: slice.map((c, i) => `${String(i + 1).padStart(2, ' ')}  ${c}`).join('\n'),
      });
    },
  },
  {
    name: 'whoami',
    aliases: ['eu'],
    category: 'sistema',
    summary: 'Exibe informações da conta atual e permissões (RBAC).',
    usage: 'whoami',
    examples: ['whoami'],
    run: (ctx) => {
      const role = ctx.isAdmin
        ? 'Administrador'
        : ctx.isBureaucrat
          ? 'Burocrata'
          : 'Editor';
      ctx.print({
        kind: 'table',
        text: 'Sessão atual',
        table: {
          headers: ['Campo', 'Valor'],
          rows: [
            ['Nome', getActorName(ctx)],
            ['E-mail', ctx.user.email || '—'],
            ['UID', ctx.user.uid],
            ['Função', role],
            ['Edições', String(ctx.publicUser?.editsCount ?? 0)],
            ['Vigias', String(ctx.watchlistIds.length)],
            ['Tema / Wallpaper', `${ctx.theme} · ${ctx.wallpaper}`],
          ],
        },
      });
    },
  },
  {
    name: 'status',
    aliases: ['stats', 'info-sistema'],
    category: 'sistema',
    summary: 'Exibe estatísticas completas do Wiki Desktop e estado das janelas.',
    usage: 'status',
    examples: ['status'],
    run: (ctx) => {
      const verifiedCount = ctx.pages.filter(
        (p) => getPageVerificationState(p) === 'verified'
      ).length;
      const cats = collectWikiCategories(ctx.pages, false, ctx.canManageUsers).length;
      const totalViews = ctx.pages.reduce((acc, p) => acc + (p.viewsCount || 0), 0);
      const unread = ctx.notifications.filter((n) => !n.read).length;
      ctx.print({
        kind: 'table',
        text: 'WazzimaGiygg Core — Status do Sistema',
        table: {
          headers: ['Métrica', 'Valor'],
          rows: [
            ['Páginas publicadas', String(ctx.pages.length)],
            ['Páginas verificadas', String(verifiedCount)],
            ['Rascunhos privados', String(ctx.drafts.length)],
            ['Categorias ativas', String(cats)],
            ['Visualizações totais', String(totalViews)],
            ['Extensões (.app)', `${ctx.extensions.filter((e) => e.enabled).length}/${ctx.extensions.length} ativas`],
            ['Predefinições', `${ctx.templates.filter((t) => t.enabled).length}/${ctx.templates.length} ativas`],
            ['Bots cadastrados', ctx.canManageUsers ? String(ctx.bots.length) : '(restrito)'],
            ['Imagens Wiki (JSON)', String(ctx.wikiImages.length)],
            ['Notificações não lidas', String(unread)],
            ['Janelas abertas', String(ctx.windows.length)],
          ],
        },
      });
    },
  },
  {
    name: 'time',
    aliases: ['date', 'agora'],
    category: 'sistema',
    summary: 'Mostra data, hora local e timestamp ISO.',
    usage: 'time',
    examples: ['time'],
    run: (ctx) => {
      const now = new Date();
      ctx.print({
        kind: 'output',
        text: `${now.toLocaleString('pt-BR')}  (ISO: ${now.toISOString()})`,
      });
    },
  },
  {
    name: 'version',
    aliases: ['ver'],
    category: 'sistema',
    summary: 'Mostra a versão do console e módulos ativos.',
    usage: 'version',
    examples: ['version'],
    run: (ctx) => {
      ctx.print({
        kind: 'output',
        text: `WazzimaGiygg Console v2.0 · ${CONSOLE_COMMANDS.length} comandos · UnifiedExplorer + Firestore Live`,
      });
    },
  },
  {
    name: 'calc',
    category: 'sistema',
    summary: 'Avalia uma expressão matemática com segurança.',
    usage: 'calc <expressão>',
    examples: ['calc (12 + 8) * 3', 'calc 2^10'],
    run: (ctx, { args }) => {
      const expr = args.join(' ');
      if (!expr) {
        ctx.print({ kind: 'error', text: 'Informe uma expressão. Ex.: calc (10+5)*2' });
        return;
      }
      const res = safeEvaluateMath(expr);
      ctx.print({ kind: 'success', text: `${expr} = ${res}` });
    },
  },
  {
    name: 'export',
    category: 'sistema',
    summary: 'Exporta o acervo da Wiki em JSON ou os logs do prompt/promptw em TXT.',
    usage: 'export [json|txt|logs]',
    examples: ['export json', 'export txt', 'export logs'],
    run: (ctx, { args }) => {
      const mode = (args[0] || 'json').toLowerCase();
      if (mode === 'txt' || mode === 'log' || mode === 'logs' || mode === 'promptw') {
        const allLogs = getPromptwLogs();
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `promptw-log-${stamp}.txt`;
        const content = formatPromptwLogsAsTxt(allLogs, {
          user: ctx.publicUser?.displayName || ctx.user.email || 'usuario',
          filterLabel: 'todos os níveis',
        });
        triggerDownload(filename, content, 'text/plain;charset=utf-8');
        ctx.print({
          kind: 'success',
          text: `Log do prompt exportado: ${filename} (${allLogs.length} registros em buffer; total coletado: ${getPromptwLogCount()}).`,
        });
        return;
      }
      const data = JSON.stringify(buildExportPayload(ctx), null, 2);
      const filename = `wazzimagiygg-wiki-${new Date().toISOString().slice(0, 10)}.json`;
      triggerDownload(filename, data, 'application/json;charset=utf-8');
      ctx.print({
        kind: 'success',
        text: `Backup exportado: ${filename} (${ctx.pages.length} páginas).`,
      });
    },
  },
  {
    name: 'shortcuts',
    aliases: ['atalhos'],
    category: 'sistema',
    summary: 'Lista os atalhos de teclado globais do Wiki Desktop.',
    usage: 'shortcuts',
    examples: ['shortcuts'],
    run: (ctx) => {
      ctx.print({
        kind: 'table',
        text: 'Atalhos de Teclado',
        table: {
          headers: ['Atalho', 'Ação'],
          rows: [
            ['Ctrl+K / Cmd+K', 'Abrir Busca Global'],
            ['Ctrl+`', 'Abrir / focar Console'],
            ['Ctrl+Shift+Esc', 'Abrir Gerenciador de Tarefas'],
            ['Tab (no console)', 'Autocompletar comando, flag ou slug'],
            ['↑ / ↓ (no console)', 'Navegar no histórico de comandos'],
            ['Ctrl+L (no console)', 'Limpar saída do console'],
          ],
        },
      });
    },
  },
  {
    name: 'batch',
    aliases: ['run'],
    category: 'sistema',
    summary: 'Executa vários comandos em sequência separados por ponto e vírgula.',
    usage: 'batch <cmd1>; <cmd2>; ...',
    examples: ['batch status; recent 5'],
    run: async (ctx, { raw }) => {
      const body = raw.replace(/^(batch|run)\s+/i, '').trim();
      const parts = body
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length === 0) {
        ctx.print({ kind: 'error', text: 'Use: batch comando1; comando2' });
        return;
      }
      if (parts.length > 12) {
        ctx.print({ kind: 'error', text: 'Máximo de 12 comandos por lote.' });
        return;
      }
      for (const part of parts) {
        if (/^(batch|run)\b/i.test(part)) {
          ctx.print({ kind: 'warning', text: 'Chamada recursiva de batch ignorada.' });
          continue;
        }
        ctx.print({ kind: 'input', text: part });
        await executeConsoleCommand(ctx, part);
      }
    },
  },

  // ---------- PÁGINAS & ARTIGOS ----------
  {
    name: 'ls',
    aliases: ['pages', 'paginas', 'dir'],
    category: 'paginas',
    summary: 'Lista páginas da Wiki com filtro opcional por namespace ou status.',
    usage: 'ls [namespace | status] [--limit=N]',
    examples: ['ls', 'ls lore', 'ls draft', 'ls --limit=10'],
    flags: ['--limit=N'],
    run: (ctx, { args, flags }) => {
      const filter = args[0]?.toLowerCase();
      const lim = Math.max(1, Math.min(100, Number(flagStr(flags, 'limit')) || 30));
      let list = [...ctx.pages, ...ctx.drafts];
      if (filter) {
        if (VALID_NAMESPACES.includes(filter as WikiNamespace)) {
          list = list.filter((p) => p.namespace === filter);
        } else if (VALID_STATUSES.includes(filter as WikiPageStatus)) {
          list = list.filter((p) => p.status === filter);
        } else {
          list = list.filter(
            (p) =>
              p.title.toLowerCase().includes(filter) ||
              p.slug.toLowerCase().includes(filter) ||
              p.categories.some((c) => c.toLowerCase().includes(filter)) ||
              p.tags.some((t) => t.toLowerCase().includes(filter))
          );
        }
      }
      if (list.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhuma página encontrada para esse filtro.' });
        return;
      }
      const shown = list.slice(0, lim);
      ctx.print({
        kind: 'table',
        text: `Páginas (${shown.length} de ${list.length})`,
        table: {
          headers: ['Slug', 'Título', 'Status', 'Rev / Nota / Vistas'],
          rows: shown.map((p) => [
            p.slug,
            p.title,
            STATUS_LABELS[p.status] || p.status,
            `r${p.revisionCount} · ${p.rating > 0 ? `+${p.rating}` : p.rating} · ${p.viewsCount}v`,
          ]),
        },
        links: shown.slice(0, 5).map((p) => ({
          label: `Abrir: ${p.title}`,
          action: { type: 'wiki', pageId: p.id },
        })),
      });
    },
  },
  {
    name: 'search',
    aliases: ['find', 'buscar', 'grep'],
    category: 'paginas',
    summary: 'Pesquisa texto em títulos, slugs, subtítulos, tags, categorias e conteúdo.',
    usage: 'search <termo>',
    examples: ['search chronus', 'search guia', 'search wikitext'],
    run: (ctx, { args }) => {
      const q = args.join(' ').trim().toLowerCase();
      if (!q) {
        ctx.print({ kind: 'error', text: 'Informe um termo para buscar. Ex.: search inicio' });
        return;
      }
      const all = [...ctx.pages, ...ctx.drafts];
      const hits = all.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)) ||
          p.categories.some((c) => c.toLowerCase().includes(q))
      );
      if (hits.length === 0) {
        ctx.print({
          kind: 'info',
          text: `Nenhum resultado para "${q}".`,
          links: [
            {
              label: `Criar página "${args.join(' ')}"`,
              action: { type: 'cmd', command: `create "${args.join(' ')}"` },
            },
          ],
        });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `${hits.length} resultado(s) para "${q}"`,
        table: {
          headers: ['Slug', 'Título', 'Categorias'],
          rows: hits.slice(0, 20).map((p) => [
            p.slug,
            p.title,
            p.categories.join(', ') || '—',
          ]),
        },
        links: hits.slice(0, 6).map((p) => ({
          label: `Ler: ${p.title}`,
          action: { type: 'wiki', pageId: p.id },
        })),
      });
    },
  },
  {
    name: 'read',
    aliases: ['view', 'abrir-pagina'],
    category: 'paginas',
    summary: 'Abre uma página diretamente na janela da Wiki.',
    usage: 'read <slug|id|título> [--tab=read|talk|edit|history|source]',
    examples: ['read inicio', 'read inicio --tab=history'],
    flags: ['--tab=read|talk|edit|history|source'],
    run: (ctx, { args, flags }) => {
      const ref = args.join(' ');
      const page = findPage(ctx, ref);
      if (!page) {
        ctx.print({ kind: 'error', text: `Página "${ref}" não encontrada.` });
        return;
      }
      const rawTab = flagStr(flags, 'tab') || 'read';
      const tab = (['read', 'talk', 'edit', 'history', 'source'].includes(rawTab)
        ? rawTab
        : 'read') as 'read' | 'talk' | 'edit' | 'history' | 'source';
      ctx.onOpenWindow('wiki', { pageId: page.id, initialTab: tab });
      ctx.print({
        kind: 'success',
        text: `Abrindo "${page.title}" (${page.slug}) na aba "${tab}".`,
      });
    },
  },
  {
    name: 'cat',
    aliases: ['source', 'ver-fonte'],
    category: 'paginas',
    summary: 'Exibe o conteúdo wikitext bruto de uma página no console.',
    usage: 'cat <slug|id|título> [--lines=N]',
    examples: ['cat inicio', 'cat inicio --lines=20'],
    flags: ['--lines=N'],
    run: (ctx, { args, flags }) => {
      const page = findPage(ctx, args.join(' '));
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      const maxLines = Math.max(5, Math.min(200, Number(flagStr(flags, 'lines')) || 60));
      const lines = page.content.split('\n');
      const body = lines.slice(0, maxLines).join('\n');
      ctx.print({ kind: 'heading', text: `${page.title} (${page.slug}) — ${lines.length} linhas` });
      ctx.print({
        kind: 'code',
        text: body + (lines.length > maxLines ? `\n... (+${lines.length - maxLines} linhas)` : ''),
        links: [{ label: 'Editar na Wiki', action: { type: 'wiki', pageId: page.id, tab: 'edit' } }],
      });
    },
  },
  {
    name: 'info',
    aliases: ['meta', 'inspect'],
    category: 'paginas',
    summary: 'Exibe metadados completos, links internos e estado de verificação de uma página.',
    usage: 'info <slug|id|título>',
    examples: ['info inicio'],
    run: (ctx, { args }) => {
      const page = findPage(ctx, args.join(' '));
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      const vState = getPageVerificationState(page);
      const links = extractWikiLinks(page.content);
      ctx.print({
        kind: 'table',
        text: `Metadados: ${page.title}`,
        table: {
          headers: ['Campo', 'Valor'],
          rows: [
            ['ID', page.id],
            ['Slug', page.slug],
            ['Namespace', `${page.namespace}: (${NAMESPACE_LABELS[page.namespace]})`],
            ['Status', STATUS_LABELS[page.status] || page.status],
            ['Verificação', VERIFICATION_STATE_LABELS[vState]],
            ['Autor', page.authorName],
            ['Último editor', page.lastEditorName],
            ['Revisões', String(page.revisionCount)],
            ['Avaliação', page.rating > 0 ? `+${page.rating}` : String(page.rating)],
            ['Visualizações', String(page.viewsCount)],
            ['Categorias', page.categories.join(', ') || '—'],
            ['Tags', page.tags.join(', ') || '—'],
            ['Links [[...]]', links.length > 0 ? links.slice(0, 8).join(', ') : 'nenhum'],
            ['Tamanho', `${page.content.length} caracteres`],
          ],
        },
        links: [
          { label: 'Ler', action: { type: 'wiki', pageId: page.id, tab: 'read' } },
          { label: 'Editar', action: { type: 'wiki', pageId: page.id, tab: 'edit' } },
          { label: 'Histórico', action: { type: 'wiki', pageId: page.id, tab: 'history' } },
        ],
      });
    },
  },
  {
    name: 'revisions',
    aliases: ['revs', 'historico'],
    category: 'paginas',
    summary: 'Consulta o histórico de revisões de uma página no Firestore.',
    usage: 'revisions <slug|id|título>',
    examples: ['revisions inicio'],
    run: async (ctx, { args }) => {
      const page = findPage(ctx, args.join(' '));
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      const revs = await fetchPageRevisions(page.id);
      if (revs.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhuma revisão registrada.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Revisões de "${page.title}" (${revs.length})`,
        table: {
          headers: ['Rev', 'Editor', 'Data', 'Resumo'],
          rows: revs.slice(0, 20).map((r) => [
            `r${r.revisionNumber}`,
            r.editorName,
            r.createdAt?.toDate ? r.createdAt.toDate().toLocaleString('pt-BR') : '—',
            r.summary || '—',
          ]),
        },
      });
    },
  },
  {
    name: 'create',
    aliases: ['new', 'criar'],
    category: 'paginas',
    summary: 'Cria uma nova página ou rascunho diretamente no Firestore.',
    usage:
      'create "<título>" [--ns=artigo] [--status=published|draft] [--sub="..."] [--cat="A,B"] [--tags="x,y"] [--content="..."]',
    examples: [
      'create "Notas de Pesquisa" --ns=guia --status=draft --content="== Objetivo ==\nRascunho inicial."',
    ],
    flags: ['--ns=', '--status=', '--sub=', '--cat=', '--tags=', '--content=', '--summary=', '--slug='],
    run: async (ctx, { args, flags }) => {
      const title = args.join(' ').trim();
      if (!title) {
        ctx.print({
          kind: 'error',
          text: 'Informe o título. Ex.: create "Meu Artigo" --ns=artigo --content="Texto"',
        });
        return;
      }
      const rawNs = (flagStr(flags, 'ns') || 'artigo').toLowerCase() as WikiNamespace;
      const namespace: WikiNamespace = VALID_NAMESPACES.includes(rawNs) ? rawNs : 'artigo';
      const rawStatus = (flagStr(flags, 'status') || 'published').toLowerCase() as WikiPageStatus;
      const status: WikiPageStatus =
        rawStatus === 'draft' ? 'draft' : ctx.isAdmin && VALID_STATUSES.includes(rawStatus) ? rawStatus : 'published';
      const categories = sanitizeWikiCategories(parseCsvList(flagStr(flags, 'cat') || '', 8));
      const blockedCat = categories.find((c) => isAdminOnlyWikiCategory(c));
      if (blockedCat && !ctx.canManageUsers) {
        ctx.print({
          kind: 'error',
          text: `Categoria "${blockedCat}" é exclusiva da administração.`,
        });
        return;
      }
      const tags = parseCsvList(flagStr(flags, 'tags') || '', 10);
      const content = (flagStr(flags, 'content') || `== ${title} ==\n\nArtigo criado via Console.`).replace(
        /\\n/g,
        '\n'
      );
      const pageId = await createWikiPage(ctx.user, {
        title,
        subtitle: flagStr(flags, 'sub') || '',
        namespace,
        slugInput: flagStr(flags, 'slug'),
        summary: flagStr(flags, 'summary') || 'Criado via Console',
        content,
        infoboxTitle: title,
        infoboxType: NAMESPACE_LABELS[namespace],
        infoboxStatus: status === 'draft' ? 'Rascunho' : 'Ativo',
        infoboxOrigin: 'Console',
        infoboxEra: String(new Date().getFullYear()),
        infoboxCode: '',
        infoboxBanner: '',
        tags,
        categories,
        status,
      });
      ctx.print({
        kind: 'success',
        text: `Página "${title}" criada (ID: ${pageId}, status: ${STATUS_LABELS[status]}).`,
        links: [
          { label: 'Abrir página', action: { type: 'wiki', pageId } },
          { label: 'Editar', action: { type: 'wiki', pageId, tab: 'edit' } },
        ],
      });
    },
  },
  {
    name: 'edit',
    aliases: ['update', 'editar'],
    category: 'paginas',
    summary: 'Atualiza título, subtítulo, texto, status, categorias ou tags de uma página.',
    usage:
      'edit <slug|id> [--title="..."] [--sub="..."] [--status=...] [--append="..."] [--content="..."] [--summary="..."] [--tags="..."] [--cat="..."]',
    examples: ['edit inicio --append="\\nNova linha via console." --summary="Adição rápida"'],
    flags: ['--title=', '--sub=', '--status=', '--append=', '--content=', '--summary=', '--tags=', '--cat='],
    run: async (ctx, { args, flags }) => {
      const page = findPage(ctx, args.join(' '));
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      const nextTitle = flagStr(flags, 'title') ?? page.title;
      const nextSub = flagStr(flags, 'sub') ?? page.subtitle;
      const rawAppend = flagStr(flags, 'append')?.replace(/\\n/g, '\n');
      const rawContent = flagStr(flags, 'content')?.replace(/\\n/g, '\n');
      const nextContent =
        rawContent !== undefined
          ? rawContent
          : rawAppend !== undefined
            ? `${page.content}\n${rawAppend}`
            : page.content;
      const nextTags =
        flagStr(flags, 'tags') !== undefined
          ? parseCsvList(flagStr(flags, 'tags')!, 10)
          : page.tags;
      const nextCats =
        flagStr(flags, 'cat') !== undefined
          ? sanitizeWikiCategories(parseCsvList(flagStr(flags, 'cat')!, 8))
          : page.categories;
      if (!ctx.canManageUsers) {
        const existingLower = new Set(page.categories.map((c) => c.toLowerCase()));
        const denied = nextCats.find(
          (c) => isAdminOnlyWikiCategory(c) && !existingLower.has(c.toLowerCase())
        );
        if (denied) {
          ctx.print({ kind: 'error', text: `Categoria "${denied}" é exclusiva da administração.` });
          return;
        }
      }
      const rawStatus = flagStr(flags, 'status')?.toLowerCase() as WikiPageStatus | undefined;
      const nextStatus =
        rawStatus && VALID_STATUSES.includes(rawStatus) ? rawStatus : page.status;
      await updateWikiPage(ctx.user, page, {
        namespace: page.namespace,
        title: nextTitle,
        subtitle: nextSub,
        summary: flagStr(flags, 'summary') || 'Editado via Console',
        content: nextContent,
        infoboxTitle: page.infoboxTitle,
        infoboxType: page.infoboxType,
        infoboxStatus: page.infoboxStatus,
        infoboxOrigin: page.infoboxOrigin,
        infoboxEra: page.infoboxEra,
        infoboxCode: page.infoboxCode,
        infoboxBanner: page.infoboxBanner,
        tags: nextTags,
        categories: nextCats,
        status: nextStatus,
      });
      ctx.print({
        kind: 'success',
        text: `Página "${nextTitle}" (${page.slug}) atualizada para r${page.revisionCount + 1}.`,
        links: [{ label: 'Abrir página', action: { type: 'wiki', pageId: page.id } }],
      });
    },
  },
  {
    name: 'delete',
    aliases: ['rm', 'excluir'],
    category: 'paginas',
    summary: 'Exclui uma página (exige a flag --confirm).',
    usage: 'delete <slug|id> --confirm',
    examples: ['delete rascunho:teste --confirm'],
    flags: ['--confirm'],
    run: async (ctx, { args, flags }) => {
      const page = findPage(ctx, args.join(' '));
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      if (!ctx.isAdmin && page.authorId !== ctx.user.uid) {
        ctx.print({
          kind: 'error',
          text: 'Você só pode excluir suas próprias páginas (ou ser Administrador).',
        });
        return;
      }
      if (!flags.confirm) {
        ctx.print({
          kind: 'warning',
          text: `Ação destrutiva! Para excluir "${page.title}" (${page.id}), execute: delete ${page.slug} --confirm`,
        });
        return;
      }
      await deleteWikiPage(page.id);
      ctx.print({ kind: 'success', text: `Página "${page.title}" excluída.` });
    },
  },
  {
    name: 'comment',
    aliases: ['talk', 'comentar'],
    category: 'paginas',
    summary: 'Publica um comentário na aba Discussão de uma página.',
    usage: 'comment <slug|id> "<tópico>" "<mensagem>"',
    examples: ['comment inicio "Sugestão" "Ótima organização do acervo."'],
    run: async (ctx, { args }) => {
      if (args.length < 3) {
        ctx.print({
          kind: 'error',
          text: 'Uso: comment <slug|id> "<tópico>" "<mensagem>"',
        });
        return;
      }
      const [ref, topic, ...rest] = args;
      const body = rest.join(' ');
      const page = findPage(ctx, ref);
      if (!page) {
        ctx.print({ kind: 'error', text: `Página "${ref}" não encontrada.` });
        return;
      }
      await addDiscussionComment(ctx.user, page, topic, body);
      ctx.print({
        kind: 'success',
        text: `Comentário publicado em "${page.title}" (tópico: ${topic}).`,
        links: [{ label: 'Ver discussão', action: { type: 'wiki', pageId: page.id, tab: 'talk' } }],
      });
    },
  },
  {
    name: 'vote',
    aliases: ['rate', 'votar'],
    category: 'paginas',
    summary: 'Vota +1 ou -1 em uma página (alterna se já tiver o mesmo voto).',
    usage: 'vote <slug|id> <+1|-1>',
    examples: ['vote inicio +1'],
    run: async (ctx, { args }) => {
      const [ref, valStr] = args;
      if (!ref || (valStr !== '+1' && valStr !== '1' && valStr !== '-1')) {
        ctx.print({ kind: 'error', text: 'Uso: vote <slug|id> <+1|-1>' });
        return;
      }
      const page = findPage(ctx, ref);
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      const current = await getUserVoteOnPage(page.id, ctx.user.uid);
      const target: -1 | 1 = valStr === '-1' ? -1 : 1;
      const next = await castWikiVote(ctx.user, page, current, target);
      ctx.print({
        kind: 'success',
        text: `Voto registrado em "${page.title}": ${next === 0 ? 'removido' : next > 0 ? '+1' : '-1'}.`,
      });
    },
  },
  {
    name: 'watch',
    aliases: ['vigiar'],
    category: 'paginas',
    summary: 'Adiciona uma página à sua lista de vigias.',
    usage: 'watch <slug|id>',
    examples: ['watch inicio'],
    run: (ctx, { args }) => {
      const page = findPage(ctx, args.join(' '));
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      if (ctx.watchlistIds.includes(page.id)) {
        ctx.print({ kind: 'info', text: `"${page.title}" já está na sua lista de vigias.` });
        return;
      }
      ctx.onToggleWatchlist(page.id);
      ctx.print({ kind: 'success', text: `"${page.title}" adicionada aos vigias.` });
    },
  },
  {
    name: 'unwatch',
    aliases: ['desvigiar'],
    category: 'paginas',
    summary: 'Remove uma página da sua lista de vigias.',
    usage: 'unwatch <slug|id>',
    examples: ['unwatch inicio'],
    run: (ctx, { args }) => {
      const page = findPage(ctx, args.join(' '));
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      if (!ctx.watchlistIds.includes(page.id)) {
        ctx.print({ kind: 'info', text: `"${page.title}" não estava na lista de vigias.` });
        return;
      }
      ctx.onToggleWatchlist(page.id);
      ctx.print({ kind: 'success', text: `"${page.title}" removida dos vigias.` });
    },
  },
  {
    name: 'watchlist',
    aliases: ['vigias'],
    category: 'paginas',
    summary: 'Lista todas as páginas que você está vigiando.',
    usage: 'watchlist',
    examples: ['watchlist'],
    run: (ctx) => {
      const items = ctx.pages.filter((p) => ctx.watchlistIds.includes(p.id));
      if (items.length === 0) {
        ctx.print({ kind: 'info', text: 'Sua lista de vigias está vazia.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Vigias (${items.length})`,
        table: {
          headers: ['Slug', 'Título', 'Revisão'],
          rows: items.map((p) => [p.slug, p.title, `r${p.revisionCount}`]),
        },
        links: items.slice(0, 5).map((p) => ({
          label: p.title,
          action: { type: 'wiki', pageId: p.id },
        })),
      });
    },
  },
  {
    name: 'drafts',
    aliases: ['rascunhos'],
    category: 'paginas',
    summary: 'Lista seus rascunhos privados.',
    usage: 'drafts',
    examples: ['drafts'],
    run: (ctx) => {
      if (ctx.drafts.length === 0) {
        ctx.print({ kind: 'info', text: 'Você não possui rascunhos privados.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Rascunhos (${ctx.drafts.length})`,
        table: {
          headers: ['Slug', 'Título', 'Rev'],
          rows: ctx.drafts.map((d) => [d.slug, d.title, `r${d.revisionCount}`]),
        },
        links: ctx.drafts.slice(0, 5).map((d) => ({
          label: `Editar: ${d.title}`,
          action: { type: 'wiki', pageId: d.id, tab: 'edit' },
        })),
      });
    },
  },
  {
    name: 'recent',
    aliases: ['recentes'],
    category: 'paginas',
    summary: 'Exibe as mudanças recentes registradas na Wiki.',
    usage: 'recent [limite]',
    examples: ['recent', 'recent 10'],
    run: (ctx, { args }) => {
      const lim = Math.max(1, Math.min(60, Number(args[0]) || 12));
      const slice = ctx.recentChanges.slice(0, lim);
      if (slice.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhuma alteração recente.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Mudanças Recentes (${slice.length})`,
        table: {
          headers: ['ID', 'Ação', 'Página', 'Editor', 'Resumo'],
          rows: slice.map((c) => [
            c.id.slice(0, 14),
            c.action,
            c.pageTitle,
            c.editorName,
            c.summary || '—',
          ]),
        },
      });
    },
  },
  {
    name: 'popular',
    aliases: ['populares'],
    category: 'paginas',
    summary: 'Lista as páginas mais visualizadas da Wiki.',
    usage: 'popular [limite]',
    examples: ['popular', 'popular 10'],
    run: (ctx, { args }) => {
      const lim = Math.max(1, Math.min(50, Number(args[0]) || 10));
      const sorted = [...ctx.pages].sort((a, b) => b.viewsCount - a.viewsCount).slice(0, lim);
      ctx.print({
        kind: 'table',
        text: `Top ${sorted.length} Mais Vistas`,
        table: {
          headers: ['#', 'Slug', 'Título', 'Vistas', 'Nota'],
          rows: sorted.map((p, i) => [
            String(i + 1),
            p.slug,
            p.title,
            String(p.viewsCount),
            p.rating > 0 ? `+${p.rating}` : String(p.rating),
          ]),
        },
      });
    },
  },
  {
    name: 'backlinks',
    aliases: ['links-de-entrada'],
    category: 'paginas',
    summary: 'Mostra quais páginas apontam para um determinado verbete via [[slug]].',
    usage: 'backlinks <slug|id>',
    examples: ['backlinks inicio'],
    run: (ctx, { args }) => {
      const page = findPage(ctx, args.join(' '));
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      const slugLower = page.slug.toLowerCase();
      const shortSlug = slugLower.includes(':') ? slugLower.split(':')[1] : slugLower;
      const incoming = ctx.pages.filter((p) => {
        if (p.id === page.id) return false;
        const lnks = extractWikiLinks(p.content).map((x) => x.toLowerCase());
        return lnks.includes(slugLower) || lnks.includes(shortSlug);
      });
      if (incoming.length === 0) {
        ctx.print({ kind: 'info', text: `Nenhuma página aponta para "${page.slug}".` });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Backlinks para "${page.title}" (${incoming.length})`,
        table: {
          headers: ['Slug', 'Título'],
          rows: incoming.map((p) => [p.slug, p.title]),
        },
      });
    },
  },
  {
    name: 'wanted',
    aliases: ['links-quebrados'],
    category: 'paginas',
    summary: 'Detecta links [[slug]] que apontam para páginas ainda inexistentes.',
    usage: 'wanted',
    examples: ['wanted'],
    run: (ctx) => {
      const existing = new Set<string>();
      for (const p of ctx.pages) {
        const s = p.slug.toLowerCase();
        existing.add(s);
        if (s.includes(':')) existing.add(s.split(':')[1]);
      }
      const missing = new Map<string, number>();
      for (const p of ctx.pages) {
        for (const lnk of extractWikiLinks(p.content)) {
          const low = lnk.toLowerCase();
          if (!existing.has(low)) {
            missing.set(lnk, (missing.get(lnk) ?? 0) + 1);
          }
        }
      }
      const list = Array.from(missing.entries()).sort((a, b) => b[1] - a[1]);
      if (list.length === 0) {
        ctx.print({ kind: 'success', text: 'Nenhum link quebrado encontrado.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Páginas procuradas / links quebrados (${list.length})`,
        table: {
          headers: ['Slug alvo', 'Referências'],
          rows: list.slice(0, 25).map(([k, n]) => [k, String(n)]),
        },
      });
    },
  },
  {
    name: 'orphans',
    aliases: ['orfaos'],
    category: 'paginas',
    summary: 'Lista páginas órfãs (sem nenhum link interno apontando para elas).',
    usage: 'orphans',
    examples: ['orphans'],
    run: (ctx) => {
      const incoming = new Set<string>();
      for (const p of ctx.pages) {
        for (const lnk of extractWikiLinks(p.content)) {
          const low = lnk.toLowerCase();
          incoming.add(low);
          if (low.includes(':')) incoming.add(low.split(':')[1]);
        }
      }
      const list = ctx.pages.filter((p) => {
        const s = p.slug.toLowerCase();
        const short = s.includes(':') ? s.split(':')[1] : s;
        if (s === 'inicio' || s === 'artigo:inicio') return false;
        return !incoming.has(s) && !incoming.has(short);
      });
      if (list.length === 0) {
        ctx.print({ kind: 'success', text: 'Nenhuma página órfã encontrada.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Páginas órfãs (${list.length})`,
        table: {
          headers: ['Slug', 'Título'],
          rows: list.slice(0, 25).map((p) => [p.slug, p.title]),
        },
      });
    },
  },
  {
    name: 'verify',
    aliases: ['verificar'],
    category: 'paginas',
    summary: 'Marca uma página como verificada pela curadoria.',
    usage: 'verify <slug|id> [nota]',
    examples: ['verify inicio "Revisado e aprovado"'],
    requiresStaff: true,
    run: async (ctx, { args }) => {
      const role = resolveActorRole(ctx);
      if (!role) {
        ctx.print({ kind: 'error', text: 'Apenas Administradores ou Burocratas podem verificar páginas.' });
        return;
      }
      const [ref, ...noteParts] = args;
      const page = findPage(ctx, ref || '');
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      await setPageVerification({
        actor: ctx.user,
        actorName: getActorName(ctx),
        actorRole: role,
        page,
        verified: true,
        note: noteParts.join(' '),
      });
      ctx.print({ kind: 'success', text: `"${page.title}" marcada como verificada.` });
    },
  },
  {
    name: 'unverify',
    aliases: ['desverificar'],
    category: 'paginas',
    summary: 'Revoga o selo de verificação de uma página.',
    usage: 'unverify <slug|id> [nota]',
    examples: ['unverify inicio "Necessita revisão"'],
    requiresStaff: true,
    run: async (ctx, { args }) => {
      const role = resolveActorRole(ctx);
      if (!role) {
        ctx.print({ kind: 'error', text: 'Apenas Administradores ou Burocratas podem revogar verificação.' });
        return;
      }
      const [ref, ...noteParts] = args;
      const page = findPage(ctx, ref || '');
      if (!page) {
        ctx.print({ kind: 'error', text: 'Página não encontrada.' });
        return;
      }
      await setPageVerification({
        actor: ctx.user,
        actorName: getActorName(ctx),
        actorRole: role,
        page,
        verified: false,
        note: noteParts.join(' '),
      });
      ctx.print({ kind: 'success', text: `Verificação revogada em "${page.title}".` });
    },
  },
  {
    name: 'patrol',
    aliases: ['patrulhar'],
    category: 'paginas',
    summary: 'Marca uma mudança recente ou todas as pendentes como patrulhadas.',
    usage: 'patrol <changeId | all>',
    examples: ['patrol all'],
    requiresStaff: true,
    run: async (ctx, { args }) => {
      const role = resolveActorRole(ctx);
      if (!role) {
        ctx.print({ kind: 'error', text: 'Apenas Administradores ou Burocratas podem patrulhar alterações.' });
        return;
      }
      const target = args[0];
      if (!target) {
        ctx.print({ kind: 'error', text: 'Uso: patrol <changeId | all>' });
        return;
      }
      if (target.toLowerCase() === 'all') {
        const count = await batchPatrolRecentChanges({
          actor: ctx.user,
          actorName: getActorName(ctx),
          actorRole: role,
          changes: ctx.recentChanges,
        });
        ctx.print({ kind: 'success', text: `${count} alteração(ões) marcada(s) como patrulhadas.` });
        return;
      }
      const ch = ctx.recentChanges.find((c) => c.id === target || c.id.startsWith(target));
      if (!ch) {
        ctx.print({ kind: 'error', text: `Alteração "${target}" não encontrada.` });
        return;
      }
      await setRecentChangePatrolled({
        actor: ctx.user,
        actorName: getActorName(ctx),
        actorRole: role,
        change: ch,
        patrolled: true,
      });
      ctx.print({ kind: 'success', text: `Alteração em "${ch.pageTitle}" patrulhada.` });
    },
  },

  // ---------- CATEGORIAS & TAGS ----------
  {
    name: 'categories',
    aliases: ['cats', 'categorias'],
    category: 'taxonomia',
    summary: 'Lista todas as categorias disponíveis e contagem de artigos.',
    usage: 'categories',
    examples: ['categories'],
    run: (ctx) => {
      const opts = collectWikiCategories(ctx.pages, true, ctx.canManageUsers);
      ctx.print({
        kind: 'table',
        text: `Categorias (${opts.length})`,
        table: {
          headers: ['Categoria', 'Artigos', 'Acesso'],
          rows: opts.slice(0, 40).map((c) => [
            c.name,
            String(c.count),
            c.adminOnly ? 'Admin' : 'Pública',
          ]),
        },
        links: [{ label: 'Abrir no Navegador', action: { type: 'explorer', path: 'indice/categorias' } }],
      });
    },
  },
  {
    name: 'cat-add',
    category: 'taxonomia',
    summary: 'Adiciona uma categoria a uma página.',
    usage: 'cat-add <slug|id> "<categoria>"',
    examples: ['cat-add inicio "Enciclopédia"'],
    run: async (ctx, { args }) => {
      const [ref, ...catParts] = args;
      const cat = normalizeWikiCategoryName(catParts.join(' '));
      const page = findPage(ctx, ref || '');
      if (!page || !cat) {
        ctx.print({ kind: 'error', text: 'Uso: cat-add <slug|id> "<categoria>"' });
        return;
      }
      if (isAdminOnlyWikiCategory(cat) && !ctx.canManageUsers) {
        ctx.print({ kind: 'error', text: `Categoria "${cat}" é exclusiva da administração.` });
        return;
      }
      const nextCats = sanitizeWikiCategories([...page.categories, cat]);
      await updateWikiPage(ctx.user, page, {
        ...page,
        summary: `Categoria adicionada via Console: ${cat}`,
        categories: nextCats,
      });
      ctx.print({ kind: 'success', text: `Categoria "${cat}" adicionada a "${page.title}".` });
    },
  },
  {
    name: 'cat-rm',
    category: 'taxonomia',
    summary: 'Remove uma categoria de uma página.',
    usage: 'cat-rm <slug|id> "<categoria>"',
    examples: ['cat-rm inicio "Enciclopédia"'],
    run: async (ctx, { args }) => {
      const [ref, ...catParts] = args;
      const cat = catParts.join(' ').trim().toLowerCase();
      const page = findPage(ctx, ref || '');
      if (!page || !cat) {
        ctx.print({ kind: 'error', text: 'Uso: cat-rm <slug|id> "<categoria>"' });
        return;
      }
      const nextCats = page.categories.filter((c) => c.toLowerCase() !== cat);
      await updateWikiPage(ctx.user, page, {
        ...page,
        summary: `Categoria removida via Console: ${catParts.join(' ')}`,
        categories: nextCats,
      });
      ctx.print({ kind: 'success', text: `Categoria removida de "${page.title}".` });
    },
  },
  {
    name: 'tags',
    category: 'taxonomia',
    summary: 'Lista as tags mais usadas na Wiki.',
    usage: 'tags',
    examples: ['tags'],
    run: (ctx) => {
      const map = new Map<string, number>();
      for (const p of ctx.pages) {
        for (const t of p.tags) map.set(t, (map.get(t) ?? 0) + 1);
      }
      const list = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
      if (list.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhuma tag cadastrada ainda.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Tags (${list.length})`,
        table: {
          headers: ['Tag', 'Artigos'],
          rows: list.slice(0, 30).map(([t, c]) => [`#${t}`, String(c)]),
        },
        links: [{ label: 'Abrir Tags no Navegador', action: { type: 'explorer', path: 'indice/tags' } }],
      });
    },
  },
  {
    name: 'tag-add',
    category: 'taxonomia',
    summary: 'Adiciona uma tag a uma página.',
    usage: 'tag-add <slug|id> <tag>',
    examples: ['tag-add inicio destaque'],
    run: async (ctx, { args }) => {
      const [ref, ...tagParts] = args;
      const tag = slugify(tagParts.join('-')).replace(/:/g, '');
      const page = findPage(ctx, ref || '');
      if (!page || !tag) {
        ctx.print({ kind: 'error', text: 'Uso: tag-add <slug|id> <tag>' });
        return;
      }
      const nextTags = Array.from(new Set([...page.tags, tag])).slice(0, 10);
      await updateWikiPage(ctx.user, page, {
        ...page,
        summary: `Tag adicionada via Console: #${tag}`,
        tags: nextTags,
      });
      ctx.print({ kind: 'success', text: `Tag "#${tag}" adicionada a "${page.title}".` });
    },
  },
  {
    name: 'tag-rm',
    category: 'taxonomia',
    summary: 'Remove uma tag de uma página.',
    usage: 'tag-rm <slug|id> <tag>',
    examples: ['tag-rm inicio destaque'],
    run: async (ctx, { args }) => {
      const [ref, tagRaw] = args;
      const page = findPage(ctx, ref || '');
      if (!page || !tagRaw) {
        ctx.print({ kind: 'error', text: 'Uso: tag-rm <slug|id> <tag>' });
        return;
      }
      const lower = tagRaw.replace(/^#/, '').toLowerCase();
      const nextTags = page.tags.filter((t) => t.toLowerCase() !== lower);
      await updateWikiPage(ctx.user, page, {
        ...page,
        summary: `Tag removida via Console: #${lower}`,
        tags: nextTags,
      });
      ctx.print({ kind: 'success', text: `Tag "#${lower}" removida de "${page.title}".` });
    },
  },
  {
    name: 'namespaces',
    aliases: ['ns'],
    category: 'taxonomia',
    summary: 'Lista os namespaces e quantidade de páginas em cada um.',
    usage: 'namespaces',
    examples: ['namespaces'],
    run: (ctx) => {
      ctx.print({
        kind: 'table',
        text: 'Namespaces do Wiki Desktop',
        table: {
          headers: ['Prefixo', 'Nome', 'Páginas'],
          rows: VALID_NAMESPACES.map((ns) => [
            `${ns}:`,
            NAMESPACE_LABELS[ns],
            String(
              ns === 'rascunho'
                ? ctx.drafts.length
                : ctx.pages.filter((p) => p.namespace === ns).length
            ),
          ]),
        },
      });
    },
  },

  // ---------- NAVEGAÇÃO & JANELAS ----------
  {
    name: 'open',
    aliases: ['abrir', 'start'],
    category: 'navegacao',
    summary: 'Abre um aplicativo, pasta ou seção do Wiki Desktop.',
    usage: 'open <alvo> [--janela]',
    examples: ['open docs', 'open gimp --janela', 'open firebase', 'open configuracoes'],
    flags: ['--janela', '--standalone'],
    run: (ctx, { args, flags }) => {
      const target = (args[0] || '').toLowerCase();
      const standalone = Boolean(flags.janela || flags.standalone);
      const spec = APP_TARGET_MAP[target];
      if (!spec) {
        ctx.print({
          kind: 'error',
          text: `Alvo "${target}" desconhecido. Disponíveis: ${Object.keys(APP_TARGET_MAP).slice(0, 18).join(', ')}...`,
        });
        return;
      }
      ctx.onOpenWindow(spec.kind, {
        initialPath: spec.path,
        standalone,
      });
      ctx.print({
        kind: 'success',
        text: `Abrindo ${spec.label}${standalone ? ' (janela separada)' : ''}.`,
      });
    },
  },
  {
    name: 'cd',
    category: 'navegacao',
    summary: 'Navega para um caminho no Navegador de Arquivos unificado.',
    usage: 'cd <caminho>',
    examples: ['cd raiz', 'cd aplicativos/sheets', 'cd indice/categorias', 'cd firebase/pages'],
    run: (ctx, { args }) => {
      const p = (args.join('/') || 'raiz').replace(/^\/+|\/+$/g, '') || 'raiz';
      ctx.onOpenWindow('filebrowser', { initialPath: p });
      ctx.print({ kind: 'success', text: `Navegando para /${p}.` });
    },
  },
  {
    name: 'windows',
    aliases: ['ps', 'janelas'],
    category: 'navegacao',
    summary: 'Lista todas as janelas abertas no desktop.',
    usage: 'windows',
    examples: ['windows'],
    run: (ctx) => {
      if (ctx.windows.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhuma janela aberta.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Janelas abertas (${ctx.windows.length})`,
        table: {
          headers: ['ID', 'Tipo', 'Título', 'Estado'],
          rows: ctx.windows.map((w) => [
            w.id,
            w.kind,
            w.title,
            w.id === ctx.activeWindowId
              ? 'Ativa'
              : w.minimized
                ? 'Minimizada'
                : w.maximized
                  ? 'Maximizada'
                  : 'Aberta',
          ]),
        },
      });
    },
  },
  {
    name: 'focus',
    category: 'navegacao',
    summary: 'Foca uma janela aberta pelo ID, tipo ou parte do título.',
    usage: 'focus <id|tipo|título>',
    examples: ['focus wiki', 'focus filebrowser'],
    run: (ctx, { args }) => {
      const q = args.join(' ').toLowerCase();
      const win = ctx.windows.find(
        (w) =>
          w.id.toLowerCase() === q ||
          w.kind.toLowerCase() === q ||
          w.title.toLowerCase().includes(q)
      );
      if (!win) {
        ctx.print({ kind: 'error', text: `Janela "${q}" não encontrada.` });
        return;
      }
      ctx.onFocusWindow(win.id);
      ctx.print({ kind: 'success', text: `Janela "${win.title}" em foco.` });
    },
  },
  {
    name: 'minimize',
    category: 'navegacao',
    summary: 'Minimiza uma janela específica ou todas ("all").',
    usage: 'minimize <id|tipo|all>',
    examples: ['minimize all'],
    run: (ctx, { args }) => {
      const q = args.join(' ').toLowerCase();
      if (q === 'all' || !q) {
        ctx.onMinimizeAll();
        ctx.print({ kind: 'success', text: 'Todas as janelas foram minimizadas.' });
        return;
      }
      const win = ctx.windows.find(
        (w) => w.id.toLowerCase() === q || w.kind.toLowerCase() === q || w.title.toLowerCase().includes(q)
      );
      if (!win) {
        ctx.print({ kind: 'error', text: 'Janela não encontrada.' });
        return;
      }
      ctx.onMinimizeWindow(win.id);
      ctx.print({ kind: 'success', text: `Janela "${win.title}" minimizada.` });
    },
  },
  {
    name: 'maximize',
    category: 'navegacao',
    summary: 'Alterna o estado maximizado de uma janela.',
    usage: 'maximize <id|tipo>',
    examples: ['maximize filebrowser'],
    run: (ctx, { args }) => {
      const q = args.join(' ').toLowerCase();
      const win =
        ctx.windows.find(
          (w) => w.id.toLowerCase() === q || w.kind.toLowerCase() === q || w.title.toLowerCase().includes(q)
        ) ?? ctx.windows.find((w) => w.id === ctx.activeWindowId);
      if (!win) {
        ctx.print({ kind: 'error', text: 'Janela não encontrada.' });
        return;
      }
      ctx.onToggleMaximize(win.id);
      ctx.print({ kind: 'success', text: `Tamanho de "${win.title}" alternado.` });
    },
  },
  {
    name: 'close',
    aliases: ['kill'],
    category: 'navegacao',
    summary: 'Fecha uma janela pelo ID, tipo ou título.',
    usage: 'close <id|tipo|título>',
    examples: ['close wiki'],
    run: (ctx, { args }) => {
      const q = args.join(' ').toLowerCase();
      if (isPromptwTarget(q) || q === 'console' || q === 'prompt') {
        logPromptwAction('promptw', `Tentativa de encerramento bloqueada via comando close/kill ("${q}").`, 'warn');
        ctx.print({
          kind: 'warning',
          text: `Acesso negado: ${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID}) é um processo crítico oculto e não pode ser fechado por aqui. Ele permanecerá coletando logs em segundo plano.`,
        });
        return;
      }
      const win = ctx.windows.find(
        (w) => w.id.toLowerCase() === q || w.kind.toLowerCase() === q || w.title.toLowerCase().includes(q)
      );
      if (!win) {
        ctx.print({ kind: 'error', text: 'Janela não encontrada.' });
        return;
      }
      if (win.kind === 'console') {
        logPromptwAction('promptw', `Tentativa de encerramento bloqueada em "${win.title}" (PID ${PROMPTW_PID}).`, 'warn');
        ctx.print({
          kind: 'warning',
          text: `Acesso negado: "${win.title}" está vinculado ao daemon protegido ${PROMPTW_DISPLAY_NAME}. A janela apenas pode ser ocultada em segundo plano.`,
        });
        return;
      }
      ctx.onCloseWindow(win.id);
      ctx.print({ kind: 'success', text: `Solicitado fechamento de "${win.title}".` });
    },
  },
  {
    name: 'tasklist',
    aliases: ['ps', 'procs'],
    category: 'sistema',
    summary: 'Lista processos ativos do sistema, incluindo o daemon protegido promptw.',
    usage: 'tasklist',
    examples: ['tasklist'],
    run: (ctx) => {
      const uptimeSec = Math.floor(getPromptwUptimeMs() / 1000);
      const rows: string[][] = [
        [
          PROMPTW_DISPLAY_NAME,
          String(PROMPTW_PID),
          'Oculto / Ativo',
          `${getPromptwLogCount()} logs · ${uptimeSec}s`,
          'PROTEGIDO',
        ],
        ...ctx.windows.map((w, i) => [
          w.kind,
          String(100 + i),
          w.minimized ? 'Minimizado' : 'Visível',
          w.title.slice(0, 32),
          w.kind === 'console' ? 'PROTEGIDO' : 'Usuário',
        ]),
      ];
      ctx.print({
        kind: 'table',
        text: `Processos em execução (${rows.length})`,
        table: {
          headers: ['Imagem', 'PID', 'Estado', 'Detalhes', 'Proteção'],
          rows,
        },
      });
    },
  },
  {
    name: 'taskkill',
    category: 'sistema',
    summary: 'Encerra um processo do sistema por nome ou PID (aviso: encerrar promptw causa Tela Azul).',
    usage: 'taskkill <processo|PID> | taskkill /IM <processo>',
    examples: ['taskkill wiki', 'taskkill /IM calc', 'taskkill promptw'],
    flags: ['/IM', '/PID', '/F'],
    run: (ctx, { raw, args }) => {
      const cleanedRaw = raw.replace(/^taskkill\s*/i, '').trim();
      if (!cleanedRaw) {
        ctx.print({
          kind: 'info',
          text: `Uso: taskkill <nome|PID> (ex.: taskkill wiki). Processo crítico do sistema: ${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID}).`,
        });
        return;
      }

      // Extract target ignoring Windows-style flags like /F, /IM, /PID
      const tokens = cleanedRaw
        .split(/\s+/)
        .filter((t) => !/^\/(f|t|im|pid)$/i.test(t) && !/^--?(force|im|pid)$/i.test(t));
      const target = (tokens.join(' ') || args.join(' ')).trim();

      if (isPromptwTarget(target)) {
        ctx.print({
          kind: 'error',
          text: `Encerrando processo crítico ${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID})…`,
        });
        window.setTimeout(() => {
          triggerPromptwBsod(`taskkill ${target}`);
        }, 120);
        return;
      }

      const lower = target.toLowerCase();
      const win = ctx.windows.find(
        (w) =>
          w.id.toLowerCase() === lower ||
          w.kind.toLowerCase() === lower ||
          w.title.toLowerCase().includes(lower)
      );
      if (!win) {
        ctx.print({
          kind: 'error',
          text: `Processo "${target}" não encontrado. Use "tasklist" para ver os processos ativos.`,
        });
        return;
      }
      if (win.kind === 'console') {
        logPromptwAction('promptw', `taskkill recusado para janela console ("${target}"); daemon exige "taskkill promptw".`, 'warn');
        ctx.print({
          kind: 'warning',
          text: `Não é possível encerrar "${win.title}" diretamente. O daemon oculto chama-se "${PROMPTW_DISPLAY_NAME}".`,
        });
        return;
      }
      ctx.onCloseWindow(win.id);
      ctx.print({ kind: 'success', text: `ÊXITO: o processo "${win.title}" (${win.kind}) foi encerrado.` });
    },
  },
  {
    name: 'logs',
    aliases: ['promptw', 'syslog', 'audit-log'],
    category: 'sistema',
    summary: 'Exibe, filtra ou exporta em .txt os registros coletados pelo daemon oculto promptw.',
    usage: 'logs [--tail=30] [--level=ts|action|net|dom|sync|warn|error|sys] [--filter=texto] [--export] [--clear]',
    examples: ['logs', 'logs --tail=25', 'logs --level=sync', 'logs --level=ts', 'logs --level=error', 'logs --export', 'logs --clear'],
    flags: ['--tail=', '--level=', '--filter=', '--export', '--clear'],
    run: (ctx, { flags }) => {
      if (flags.clear) {
        clearPromptwLogs();
        ctx.print({
          kind: 'info',
          text: 'Buffer de logs reiniciado. A coleta oculta de promptw continua ativa.',
        });
        return;
      }
      const tailRaw = Number(flagStr(flags, 'tail') || '30');
      const tail = Number.isFinite(tailRaw) ? Math.max(1, Math.min(200, Math.floor(tailRaw))) : 30;
      const levelFilter = (flagStr(flags, 'level') || '').toLowerCase() as PromptwLogLevel | '';
      const q = (flagStr(flags, 'filter') || '').toLowerCase();

      const all = getPromptwLogs();
      const filtered = all.filter((entry) => {
        if (levelFilter && entry.level !== levelFilter) return false;
        if (
          q &&
          !entry.message.toLowerCase().includes(q) &&
          !entry.source.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });

      if (flags.export) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `promptw-log-${stamp}.txt`;
        const filterParts: string[] = [];
        if (levelFilter) filterParts.push(`nível=${levelFilter}`);
        if (q) filterParts.push(`filtro="${q}"`);
        const content = formatPromptwLogsAsTxt(filtered, {
          user: ctx.publicUser?.displayName || ctx.user.email || 'usuario',
          filterLabel: filterParts.length > 0 ? filterParts.join(', ') : 'todos os níveis',
        });
        triggerDownload(filename, content, 'text/plain;charset=utf-8');
        ctx.print({
          kind: 'success',
          text: `Log exportado para ${filename} (${filtered.length} registros).`,
        });
        return;
      }

      const slice = filtered.slice(-tail);
      if (slice.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhum log encontrado com os filtros informados.' });
        return;
      }
      ctx.print({
        kind: 'code',
        text: slice
          .map((e) => `[${e.timestamp}] [${e.level.toUpperCase()}] ${e.source}: ${e.message}`)
          .join('\n'),
      });
      ctx.print({
        kind: 'info',
        text: `Exibindo ${slice.length} de ${filtered.length} logs filtrados (total coletado desde o boot: ${getPromptwLogCount()}).`,
      });
    },
  },
  {
    name: 'sync',
    aliases: ['synced', 'sync-status'],
    category: 'sistema',
    summary: 'Lista todos os dados sincronizados ativos (Firestore, localStorage, memória e outras abas).',
    usage: 'sync [--source=firestore|localStorage|memory|broadcast|network] [--filter=texto]',
    examples: ['sync', 'sync --source=firestore', 'sync --source=localStorage', 'sync --filter=pages'],
    flags: ['--source=', '--filter='],
    run: (ctx, { flags }) => {
      const sourceFilter = (flagStr(flags, 'source') || '').toLowerCase();
      const q = (flagStr(flags, 'filter') || '').toLowerCase();
      const all = getSyncedDataRecords();
      const filtered = all.filter((r) => {
        if (sourceFilter && r.source.toLowerCase() !== sourceFilter) return false;
        if (
          q &&
          !r.channel.toLowerCase().includes(q) &&
          !r.label.toLowerCase().includes(q) &&
          !r.summary.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
      if (filtered.length === 0) {
        ctx.print({
          kind: 'info',
          text:
            all.length === 0
              ? 'Nenhum dado sincronizado registrado ainda neste ciclo.'
              : 'Nenhum canal sincronizado corresponde aos filtros informados.',
        });
        return;
      }
      const fmtSize = (bytes: number) =>
        bytes <= 0 ? '—' : bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;
      ctx.print({
        kind: 'table',
        text: `Dados sincronizados ao vivo — ${filtered.length} de ${all.length} canais`,
        table: {
          headers: ['Canal', 'Fonte', 'Itens', 'Delta', 'Tamanho', 'Atualizações', 'Último Sync'],
          rows: filtered.map((r) => [
            r.channel,
            r.source,
            String(r.count),
            r.delta,
            fmtSize(r.sizeBytes),
            `${r.updateCount}x`,
            r.timestamp,
          ]),
        },
        links: filtered.slice(0, 6).map((r) => ({
          label: `Inspecionar ${r.channel}`,
          action: { type: 'cmd', command: `sync-inspect ${r.channel}` },
        })),
      });
    },
  },
  {
    name: 'sync-inspect',
    aliases: ['sync-dump', 'inspect-sync'],
    category: 'sistema',
    summary: 'Exibe uma prévia segura (com segredos ocultos) dos dados sincronizados de um canal específico.',
    usage: 'sync-inspect <canal>',
    examples: ['sync-inspect firestore:pages', 'sync-inspect firestore:recentChanges', 'sync-inspect memory:windows'],
    run: (ctx, { args }) => {
      const target = args[0]?.trim();
      const all = getSyncedDataRecords();
      if (!target) {
        if (all.length === 0) {
          ctx.print({ kind: 'info', text: 'Nenhum canal sincronizado disponível ainda.' });
          return;
        }
        ctx.print({
          kind: 'info',
          text: 'Informe o canal. Exemplos disponíveis:',
          links: all.slice(0, 8).map((r) => ({
            label: r.channel,
            action: { type: 'cmd', command: `sync-inspect ${r.channel}` },
          })),
        });
        return;
      }
      const record =
        getSyncedDataRecord(target) ??
        all.find((r) => r.channel.toLowerCase().includes(target.toLowerCase()));
      if (!record) {
        ctx.print({
          kind: 'warning',
          text: `Canal "${target}" não encontrado. Use "sync" para listar os ${getSyncedDataCount()} canais ativos.`,
        });
        return;
      }
      const sizeStr =
        record.sizeBytes <= 0
          ? '—'
          : record.sizeBytes >= 1024
            ? `${(record.sizeBytes / 1024).toFixed(1)} KB`
            : `${record.sizeBytes} B`;
      ctx.print({
        kind: 'heading',
        text: `${record.channel} (${record.source})`,
      });
      ctx.print({
        kind: 'info',
        text: `${record.summary} · ${record.count} itens · delta: ${record.delta} · tamanho: ${sizeStr} · ${record.updateCount} atualização(ões) · último: ${record.timestamp}`,
      });
      if (record.preview) {
        ctx.print({
          kind: 'code',
          text: record.preview,
        });
      } else {
        ctx.print({
          kind: 'output',
          text: '(sem prévia estruturada para este canal)',
        });
      }
    },
  },
  {
    name: 'sync-clear',
    category: 'sistema',
    summary: 'Limpa o cache do monitor de dados sincronizados sem interromper os listeners ativos.',
    usage: 'sync-clear',
    examples: ['sync-clear'],
    run: (ctx) => {
      clearSyncedData();
      ctx.print({
        kind: 'success',
        text: 'Cache de dados sincronizados limpo. Novas atualizações continuarão sendo exibidas normalmente.',
      });
    },
  },
  {
    name: 'cascade',
    category: 'navegacao',
    summary: 'Organiza todas as janelas abertas em cascata.',
    usage: 'cascade',
    examples: ['cascade'],
    run: (ctx) => {
      ctx.onCascadeWindows();
      ctx.print({ kind: 'success', text: 'Janelas organizadas em cascata.' });
    },
  },
  {
    name: 'restore',
    category: 'navegacao',
    summary: 'Restaura todas as janelas minimizadas.',
    usage: 'restore',
    examples: ['restore'],
    run: (ctx) => {
      ctx.onRestoreAll();
      ctx.print({ kind: 'success', text: 'Todas as janelas restauradas.' });
    },
  },
  {
    name: 'theme',
    aliases: ['tema'],
    category: 'navegacao',
    summary: 'Altera ou alterna o tema do desktop (dark, light ou toggle).',
    usage: 'theme [dark|light|toggle]',
    examples: ['theme dark', 'theme light', 'theme toggle'],
    run: (ctx, { args }) => {
      const mode = (args[0] || 'toggle').toLowerCase();
      if (mode === 'dark' || mode === 'escuro') {
        ctx.onChangeTheme('dark');
        ctx.print({ kind: 'success', text: 'Tema alterado para Escuro.' });
      } else if (mode === 'light' || mode === 'claro') {
        ctx.onChangeTheme('light');
        ctx.print({ kind: 'success', text: 'Tema alterado para Claro.' });
      } else {
        const next: ThemeMode = ctx.theme === 'dark' ? 'light' : 'dark';
        ctx.onChangeTheme(next);
        ctx.print({ kind: 'success', text: `Tema alternado para ${next === 'dark' ? 'Escuro' : 'Claro'}.` });
      }
    },
  },
  {
    name: 'wallpaper',
    aliases: ['wp', 'papel'],
    category: 'navegacao',
    summary: 'Altera o papel de parede da área de trabalho.',
    usage: 'wallpaper <horizon|archive|slate|midnight>',
    examples: ['wallpaper horizon', 'wallpaper midnight'],
    run: (ctx, { args }) => {
      const id = (args[0] || '').toLowerCase() as WallpaperId;
      if (!(id in WALLPAPERS)) {
        ctx.print({
          kind: 'error',
          text: `Opções válidas: ${Object.keys(WALLPAPERS).join(', ')}`,
        });
        return;
      }
      ctx.onChangeWallpaper(id);
      ctx.print({ kind: 'success', text: `Papel de parede definido: ${WALLPAPERS[id].label}.` });
    },
  },
  {
    name: 'reset-icons',
    category: 'navegacao',
    summary: 'Restaura a posição padrão dos ícones da área de trabalho.',
    usage: 'reset-icons',
    examples: ['reset-icons'],
    run: (ctx) => {
      ctx.onResetIcons();
      ctx.print({ kind: 'success', text: 'Ícones da área de trabalho restaurados.' });
    },
  },

  // ---------- USUÁRIOS & CONTA ----------
  {
    name: 'users',
    aliases: ['contributors', 'comunidade'],
    category: 'usuarios',
    summary: 'Lista os colaboradores registrados na Wiki.',
    usage: 'users',
    examples: ['users'],
    run: async (ctx) => {
      const list = await fetchContributors();
      if (list.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhum colaborador listado.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Colaboradores (${list.length})`,
        table: {
          headers: ['Nome', 'Cargo', 'Status', 'Edições'],
          rows: list.slice(0, 30).map((u) => [
            u.displayName,
            u.role,
            u.status || 'active',
            String(u.editsCount ?? 0),
          ]),
        },
      });
    },
  },
  {
    name: 'profile',
    aliases: ['perfil'],
    category: 'usuarios',
    summary: 'Exibe ou atualiza seu nome de exibição e biografia editorial.',
    usage: 'profile ["novo nome"] [--bio="..."]',
    examples: ['profile', 'profile "Ana Silva" --bio="Pesquisadora"'],
    flags: ['--bio='],
    run: async (ctx, { args, flags }) => {
      const newName = args.join(' ').trim();
      const newBio = flagStr(flags, 'bio');
      if (!newName && newBio === undefined) {
        ctx.print({
          kind: 'output',
          text: `Nome: ${ctx.publicUser?.displayName || '—'}\nBio: ${ctx.publicUser?.bio || '—'}`,
        });
        return;
      }
      const finalName = newName || ctx.publicUser?.displayName || getActorName(ctx);
      const finalBio = newBio !== undefined ? newBio : ctx.publicUser?.bio || '';
      await updatePublicBio(ctx.user.uid, finalName, finalBio);
      ctx.onProfileUpdated(finalName, finalBio);
      ctx.print({ kind: 'success', text: `Perfil atualizado: ${finalName}.` });
    },
  },
  {
    name: 'notifs',
    aliases: ['notificacoes'],
    category: 'usuarios',
    summary: 'Lista suas notificações (use "unread" para filtrar apenas não lidas).',
    usage: 'notifs [unread]',
    examples: ['notifs', 'notifs unread'],
    run: (ctx, { args }) => {
      const onlyUnread = args[0]?.toLowerCase() === 'unread';
      const list = onlyUnread
        ? ctx.notifications.filter((n) => !n.read)
        : ctx.notifications;
      if (list.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhuma notificação encontrada.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Notificações (${list.length})`,
        table: {
          headers: ['ID', 'Estado', 'Título', 'Mensagem'],
          rows: list.slice(0, 20).map((n) => [
            n.id.slice(0, 14),
            n.read ? 'Lida' : 'Nova',
            n.title,
            n.message.slice(0, 60),
          ]),
        },
      });
    },
  },
  {
    name: 'notif-read',
    category: 'usuarios',
    summary: 'Marca uma notificação ou todas ("all") como lida.',
    usage: 'notif-read <id | all>',
    examples: ['notif-read all'],
    run: async (ctx, { args }) => {
      const target = args[0];
      if (!target) {
        ctx.print({ kind: 'error', text: 'Uso: notif-read <id | all>' });
        return;
      }
      if (target.toLowerCase() === 'all') {
        const unread = ctx.notifications.filter((n) => !n.read);
        await Promise.all(unread.map((n) => markNotificationRead(n.id)));
        ctx.print({ kind: 'success', text: `${unread.length} notificação(ões) marcada(s) como lida(s).` });
        return;
      }
      const hit = ctx.notifications.find((n) => n.id === target || n.id.startsWith(target));
      if (!hit) {
        ctx.print({ kind: 'error', text: 'Notificação não encontrada.' });
        return;
      }
      await markNotificationRead(hit.id);
      ctx.print({ kind: 'success', text: `Notificação "${hit.title}" marcada como lida.` });
    },
  },
  {
    name: 'notif-del',
    category: 'usuarios',
    summary: 'Exclui uma notificação.',
    usage: 'notif-del <id>',
    examples: ['notif-del notif-123'],
    run: async (ctx, { args }) => {
      const target = args[0];
      const hit = ctx.notifications.find((n) => n.id === target || n.id.startsWith(target || ''));
      if (!hit) {
        ctx.print({ kind: 'error', text: 'Notificação não encontrada.' });
        return;
      }
      await deleteNotification(hit.id);
      ctx.print({ kind: 'success', text: 'Notificação excluída.' });
    },
  },
  {
    name: 'reset-consent',
    category: 'usuarios',
    summary: 'Revoga o consentimento local de cookies/LGPD.',
    usage: 'reset-consent --confirm',
    examples: ['reset-consent --confirm'],
    flags: ['--confirm'],
    run: (ctx, { flags }) => {
      if (!flags.confirm) {
        ctx.print({ kind: 'warning', text: 'Execute "reset-consent --confirm" para revogar seu consentimento.' });
        return;
      }
      ctx.onRevokeConsent?.();
      ctx.print({ kind: 'success', text: 'Consentimento revogado.' });
    },
  },
  {
    name: 'logout',
    aliases: ['sair'],
    category: 'usuarios',
    summary: 'Encerra a sessão Google atual (exige --confirm).',
    usage: 'logout --confirm',
    examples: ['logout --confirm'],
    flags: ['--confirm'],
    run: (ctx, { flags }) => {
      if (!flags.confirm) {
        ctx.print({ kind: 'warning', text: 'Execute "logout --confirm" para encerrar a sessão.' });
        return;
      }
      ctx.onLogout();
    },
  },

  // ---------- EXTENSÕES, BOTS & MODELOS ----------
  {
    name: 'ext',
    aliases: ['extensions', 'extensoes'],
    category: 'governanca',
    summary: 'Lista todas as extensões (.app) instaladas no sistema.',
    usage: 'ext',
    examples: ['ext'],
    run: (ctx) => {
      if (ctx.extensions.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhuma extensão instalada.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Extensões (${ctx.extensions.length})`,
        table: {
          headers: ['ID', 'Nome', 'Versão', 'Estado'],
          rows: ctx.extensions.map((e) => [
            e.extId,
            e.name,
            `v${e.version}`,
            e.enabled ? 'Ativa' : 'Desativada',
          ]),
        },
        links: [
          {
            label: 'Abrir pasta extensões',
            action: { type: 'explorer', path: 'sistema/extensões/extensões' },
          },
        ],
      });
    },
  },
  {
    name: 'ext-info',
    category: 'governanca',
    summary: 'Mostra detalhes de uma extensão.',
    usage: 'ext-info <extId>',
    examples: ['ext-info auto-toc-generator'],
    run: (ctx, { args }) => {
      const q = (args[0] || '').toLowerCase();
      const ext = ctx.extensions.find(
        (e) => e.extId.toLowerCase() === q || e.name.toLowerCase().includes(q)
      );
      if (!ext) {
        ctx.print({ kind: 'error', text: 'Extensão não encontrada.' });
        return;
      }
      ctx.print({
        kind: 'output',
        text: `${ext.name} (${ext.extId}) · v${ext.version}\nArquivo: ${ext.fileName}\nCategoria: ${ext.category}\nStatus: ${ext.enabled ? 'Ativa' : 'Desativada'}\nDescrição: ${ext.description}`,
      });
    },
  },
  {
    name: 'ext-toggle',
    category: 'governanca',
    summary: 'Ativa ou desativa uma extensão (.app) no Firestore.',
    usage: 'ext-toggle <extId>',
    examples: ['ext-toggle auto-toc-generator'],
    requiresAdmin: true,
    run: async (ctx, { args }) => {
      if (!ctx.isAdmin) {
        ctx.print({ kind: 'error', text: 'Apenas Administradores podem alterar extensões.' });
        return;
      }
      const q = (args[0] || '').toLowerCase();
      const ext = ctx.extensions.find((e) => e.extId.toLowerCase() === q);
      if (!ext) {
        ctx.print({ kind: 'error', text: 'Extensão não encontrada.' });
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
      ctx.onRefreshExtensions();
      ctx.print({
        kind: 'success',
        text: `Extensão "${ext.name}" ${!ext.enabled ? 'ativada' : 'desativada'}.`,
      });
    },
  },
  {
    name: 'bots',
    category: 'governanca',
    summary: 'Lista os bots de moderação, linkagem e auditoria.',
    usage: 'bots',
    examples: ['bots'],
    requiresStaff: true,
    run: (ctx) => {
      if (!ctx.canManageUsers) {
        ctx.print({ kind: 'error', text: 'Área restrita a Administradores e Burocratas.' });
        return;
      }
      if (ctx.bots.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhum bot disponível.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Bots (${ctx.bots.length})`,
        table: {
          headers: ['ID', 'Handle', 'Status', 'Execuções'],
          rows: ctx.bots.map((b) => [
            b.botId,
            b.handle,
            BOT_STATUS_LABELS[b.status] || b.status,
            String(b.tasksRunCount ?? 0),
          ]),
        },
      });
    },
  },
  {
    name: 'bot-run',
    category: 'governanca',
    summary: 'Executa um ciclo de diagnóstico de um bot sobre o acervo da Wiki.',
    usage: 'bot-run <botId>',
    examples: ['bot-run linkcheck-bot', 'bot-run orfaos-grafo-bot'],
    requiresStaff: true,
    run: async (ctx, { args }) => {
      const role = resolveActorRole(ctx);
      if (!role) {
        ctx.print({ kind: 'error', text: 'Apenas Administradores ou Burocratas podem executar bots.' });
        return;
      }
      const id = (args[0] || '').toLowerCase();
      const bot = ctx.bots.find((b) => b.botId.toLowerCase() === id || b.handle.toLowerCase() === `@${id}`);
      if (!bot) {
        ctx.print({ kind: 'error', text: `Bot "${id}" não encontrado. Use "bots" para listar.` });
        return;
      }
      ctx.print({ kind: 'info', text: `Executando ${bot.name} (${bot.handle})...` });
      const report = await executeBotCycle({
        actor: ctx.user,
        actorName: getActorName(ctx),
        actorRole: role,
        bot,
        pages: ctx.pages,
      });
      ctx.print({
        kind: 'success',
        text: `${report.botName} concluído (${report.scannedPages} páginas): ${report.summary}`,
      });
      if (report.findings.length > 0) {
        ctx.print({
          kind: 'output',
          text: report.findings.slice(0, 12).map((f) => `  • ${f}`).join('\n'),
        });
      }
    },
  },
  {
    name: 'templates',
    aliases: ['tpl', 'modelos', 'predefinicoes'],
    category: 'governanca',
    summary: 'Lista as predefinições/modelos disponíveis da Wiki.',
    usage: 'templates',
    examples: ['templates'],
    run: (ctx) => {
      if (ctx.templates.length === 0) {
        ctx.print({ kind: 'info', text: 'Nenhuma predefinição encontrada.' });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `Predefinições (${ctx.templates.length})`,
        table: {
          headers: ['ID', 'Tag', 'Categoria', 'Nome'],
          rows: ctx.templates.slice(0, 35).map((t) => [
            t.templateId,
            t.syntaxTag,
            TEMPLATE_CATEGORY_LABELS[t.category] || t.category,
            t.name,
          ]),
        },
      });
    },
  },
  {
    name: 'tpl-info',
    category: 'governanca',
    summary: 'Mostra detalhes e prévia do conteúdo de uma predefinição.',
    usage: 'tpl-info <templateId | {{Tag}}>',
    examples: ['tpl-info infobox-entidade'],
    run: (ctx, { args }) => {
      const q = (args[0] || '').toLowerCase();
      const tpl = ctx.templates.find(
        (t) =>
          t.templateId.toLowerCase() === q ||
          t.syntaxTag.toLowerCase() === q ||
          t.name.toLowerCase().includes(q)
      );
      if (!tpl) {
        ctx.print({ kind: 'error', text: 'Predefinição não encontrada.' });
        return;
      }
      ctx.print({ kind: 'heading', text: `${tpl.name} (${tpl.syntaxTag})` });
      ctx.print({ kind: 'output', text: tpl.description });
      ctx.print({
        kind: 'code',
        text: tpl.content.slice(0, 600) + (tpl.content.length > 600 ? '\n...' : ''),
        links: [{ label: 'Criar página com este modelo', action: { type: 'cmd', command: `tpl-use ${tpl.templateId}` } }],
      });
    },
  },
  {
    name: 'tpl-use',
    category: 'governanca',
    summary: 'Abre o assistente de Nova Página já preenchido com uma predefinição.',
    usage: 'tpl-use <templateId | {{Tag}}>',
    examples: ['tpl-use artigo-enciclopedico'],
    run: (ctx, { args }) => {
      const q = (args[0] || '').toLowerCase();
      const tpl = ctx.templates.find(
        (t) => t.templateId.toLowerCase() === q || t.syntaxTag.toLowerCase() === q
      );
      if (!tpl) {
        ctx.print({ kind: 'error', text: 'Predefinição não encontrada.' });
        return;
      }
      ctx.onOpenWindow('newpage', { template: tpl });
      ctx.print({ kind: 'success', text: `Abrindo Nova Página com modelo "${tpl.name}".` });
    },
  },

  // ---------- BANCO FIREBASE ----------
  {
    name: 'db-ls',
    aliases: ['collections'],
    category: 'firebase',
    summary: 'Lista as coleções do Firestore ou os documentos (.json) dentro de uma coleção.',
    usage: 'db-ls [coleção]',
    examples: ['db-ls', 'db-ls pages', 'db-ls extensions'],
    run: async (ctx, { args }) => {
      const col = args[0];
      if (!col) {
        const visibleFolders = ROOT_FIRESTORE_FOLDERS.filter(
          (f) => ctx.isAdmin || !f.adminOnlyList
        );
        ctx.print({
          kind: 'table',
          text: 'Coleções Firestore',
          table: {
            headers: ['Coleção', 'Descrição'],
            rows: visibleFolders.map((f) => [f.id, f.description]),
          },
          links: ctx.isAdmin
            ? [{ label: 'Abrir Banco Firebase', action: { type: 'explorer', path: 'firebase' } }]
            : undefined,
        });
        return;
      }
      const rootCol = col.split('/')[0];
      if (
        !ctx.isAdmin &&
        (rootCol === 'bots' ||
          rootCol === 'seedMeta' ||
          rootCol === 'userAuditLogs' ||
          rootCol === 'admins')
      ) {
        ctx.print({
          kind: 'error',
          text: `Acesso restrito: a coleção "${rootCol}" é visível apenas para Administradores.`,
        });
        return;
      }
      const docs = await listCollectionAsJsonFiles(col, ctx.user, ctx.isAdmin);
      if (docs.length === 0) {
        ctx.print({ kind: 'info', text: `Coleção "${col}" vazia ou sem permissão de listagem.` });
        return;
      }
      ctx.print({
        kind: 'table',
        text: `firebase/${col} (${docs.length} docs)`,
        table: {
          headers: ['Documento', 'Tamanho', 'Atualizado'],
          rows: docs.slice(0, 30).map((d) => [
            `${d.id}.json`,
            `${d.byteSize} B`,
            d.updatedAtLabel,
          ]),
        },
        links: ctx.isAdmin
          ? [{ label: `Abrir /firebase/${col}`, action: { type: 'explorer', path: `firebase/${col}` } }]
          : undefined,
      });
    },
  },
  {
    name: 'db-get',
    category: 'firebase',
    summary: 'Exibe o JSON de um documento específico do Firestore.',
    usage: 'db-get <coleção> <docId>',
    examples: ['db-get pages page-inicio'],
    run: async (ctx, { args }) => {
      const [col, docId] = args;
      if (!col || !docId) {
        ctx.print({ kind: 'error', text: 'Uso: db-get <coleção> <docId>' });
        return;
      }
      const rootCol = col.split('/')[0];
      if (
        !ctx.isAdmin &&
        (rootCol === 'bots' ||
          rootCol === 'seedMeta' ||
          rootCol === 'userAuditLogs' ||
          rootCol === 'admins')
      ) {
        ctx.print({
          kind: 'error',
          text: `Acesso restrito: a coleção "${rootCol}" é visível apenas para Administradores.`,
        });
        return;
      }
      const docs = await listCollectionAsJsonFiles(col, ctx.user, ctx.isAdmin);
      const hit = docs.find((d) => d.id === docId || `${d.id}.json` === docId);
      if (!hit) {
        ctx.print({ kind: 'error', text: `Documento "${docId}" não encontrado em "${col}".` });
        return;
      }
      const text =
        hit.jsonText.length > 2200
          ? `${hit.jsonText.slice(0, 2200)}\n... (truncado)`
          : hit.jsonText;
      ctx.print({ kind: 'code', text });
    },
  },
  {
    name: 'db-del',
    category: 'firebase',
    summary: 'Exclui um documento do Firestore (Admin + --confirm).',
    usage: 'db-del <coleção> <docId> --confirm',
    examples: ['db-del notifications notif-123 --confirm'],
    requiresAdmin: true,
    flags: ['--confirm'],
    run: async (ctx, { args, flags }) => {
      if (!ctx.isAdmin) {
        ctx.print({ kind: 'error', text: 'Apenas Administradores podem excluir documentos via console.' });
        return;
      }
      const [col, docId] = args;
      if (!col || !docId) {
        ctx.print({ kind: 'error', text: 'Uso: db-del <coleção> <docId> --confirm' });
        return;
      }
      if (!flags.confirm) {
        ctx.print({
          kind: 'warning',
          text: `Ação destrutiva! Execute: db-del ${col} ${docId} --confirm`,
        });
        return;
      }
      await deleteDatabaseDocument(col, docId);
      ctx.print({ kind: 'success', text: `Documento "${col}/${docId}" excluído.` });
    },
  },
  {
    name: 'db-refresh',
    category: 'firebase',
    summary: 'Recarrega o boot das extensões do sistema.',
    usage: 'db-refresh',
    examples: ['db-refresh'],
    run: (ctx) => {
      ctx.onRefreshExtensions();
      ctx.print({ kind: 'success', text: 'Sincronização de extensões solicitada.' });
    },
  },
];

export async function executeConsoleCommand(
  ctx: ConsoleContext,
  rawLine: string
): Promise<void> {
  const trimmed = rawLine.trim();
  if (!trimmed) return;
  const parsed = parseConsoleInput(trimmed);
  const cmd = findCommand(parsed.name);
  if (!cmd) {
    logPromptwAction('prompt', `Comando desconhecido: "${parsed.name}"`, 'warn');
    ctx.print({
      kind: 'error',
      text: `Comando desconhecido: "${parsed.name}". Digite "help" para ver todos os ${CONSOLE_COMMANDS.length} comandos.`,
      links: [{ label: 'Ver ajuda (help)', action: { type: 'cmd', command: 'help' } }],
    });
    return;
  }
  logPromptwAction('prompt', `Executar comando: ${trimmed}`, 'action');
  try {
    await cmd.run(ctx, parsed);
  } catch (err) {
    logPromptwAction(
      'prompt',
      `Erro em "${cmd.name}": ${err instanceof Error ? err.message : String(err)}`,
      'error'
    );
    ctx.print({
      kind: 'error',
      text: `Erro ao executar "${cmd.name}": ${
        err instanceof Error ? err.message : String(err)
      }`,
    });
  }
}

export function getConsoleCompletions(
  input: string,
  ctx: Pick<ConsoleContext, 'pages' | 'drafts' | 'extensions' | 'bots' | 'templates'> & {
    windows?: ConsoleContext['windows'];
  }
): string[] {
  const trimmedStart = input.trimStart();
  if (!trimmedStart) return CONSOLE_COMMANDS.map((c) => c.name).slice(0, 12);

  const hasTrailingSpace = /\s$/.test(input);
  const parts = trimmedStart.split(/\s+/);

  if (parts.length === 1 && !hasTrailingSpace) {
    const q = parts[0].toLowerCase();
    return CONSOLE_COMMANDS.flatMap((c) => [c.name, ...(c.aliases ?? [])])
      .filter((n) => n.startsWith(q))
      .slice(0, 12);
  }

  const cmdName = parts[0].toLowerCase();
  const cmd = findCommand(cmdName);
  const current = hasTrailingSpace ? '' : parts[parts.length - 1].toLowerCase();

  if (current.startsWith('--') && cmd?.flags) {
    return cmd.flags.filter((f) => f.startsWith(current)).slice(0, 10);
  }

  let pool: string[] = [];
  if (cmdName === 'help' || cmdName === 'ajuda' || cmdName === 'man') {
    pool = [
      ...CONSOLE_COMMANDS.map((c) => c.name),
      ...Object.keys(CONSOLE_CATEGORY_LABELS),
    ];
  } else if (cmdName === 'open' || cmdName === 'abrir' || cmdName === 'start') {
    pool = Object.keys(APP_TARGET_MAP);
  } else if (cmdName === 'theme' || cmdName === 'tema') {
    pool = ['dark', 'light', 'toggle'];
  } else if (cmdName === 'wallpaper' || cmdName === 'wp') {
    pool = Object.keys(WALLPAPERS);
  } else if (cmdName === 'db-ls' || cmdName === 'db-get' || cmdName === 'db-del') {
    pool = ROOT_FIRESTORE_FOLDERS.map((f) => f.id);
  } else if (cmdName === 'ext-toggle' || cmdName === 'ext-info') {
    pool = ctx.extensions.map((e) => e.extId);
  } else if (cmdName === 'bot-run') {
    pool = ctx.bots.map((b) => b.botId);
  } else if (cmdName === 'tpl-info' || cmdName === 'tpl-use') {
    pool = ctx.templates.map((t) => t.templateId);
  } else if (
    ['read', 'cat', 'info', 'revisions', 'edit', 'delete', 'vote', 'watch', 'unwatch', 'backlinks', 'verify', 'unverify', 'cat-add', 'cat-rm', 'tag-add', 'tag-rm', 'comment'].includes(
      cmdName
    )
  ) {
    pool = [...ctx.pages, ...ctx.drafts].map((p) => p.slug);
  } else if (cmdName === 'ls' || cmdName === 'pages') {
    pool = [...VALID_NAMESPACES, ...VALID_STATUSES];
  } else if (cmdName === 'export') {
    pool = ['json', 'txt', 'logs'];
  } else if (cmdName === 'taskkill') {
    pool = ['promptw', ...(ctx.windows ?? []).map((w) => w.kind)];
  } else if (cmdName === 'logs' || cmdName === 'promptw') {
    pool = ['--tail=30', '--level=sync', '--level=ts', '--level=action', '--level=net', '--level=dom', '--level=error', '--export', '--clear'];
  } else if (cmdName === 'sync' || cmdName === 'synced' || cmdName === 'sync-status') {
    pool = ['--source=firestore', '--source=localStorage', '--source=memory', '--source=broadcast', '--source=network'];
  } else if (cmdName === 'sync-inspect' || cmdName === 'sync-dump' || cmdName === 'inspect-sync') {
    pool = getSyncedDataRecords().map((r) => r.channel);
  }

  return Array.from(new Set(pool))
    .filter((item) => item.toLowerCase().startsWith(current))
    .slice(0, 12);
}
