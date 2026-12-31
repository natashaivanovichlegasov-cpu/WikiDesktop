import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatFirestoreDelta, recordSyncedData } from '../lib/promptwLogger';
import { BLUEPRINT_LIMITS, makeSafeDocId, slugify, truncate } from '../lib/validation';
import type { ExtensionApp } from '../types/wiki';
import { isUserAdminEmail } from './wikiService';

export const EXTENSIONS_FOLDER_PATH = 'sistema/extensões/extensões';

export interface FirestoreCollectionFolderDef {
  id: string;
  label: string;
  description: string;
  adminOnlyList?: boolean;
  subCollections?: string[]; // subcollection names available under each doc
}

export const ROOT_FIRESTORE_FOLDERS: FirestoreCollectionFolderDef[] = [
  {
    id: 'pages',
    label: 'pages',
    description: 'Verbetes da wiki (artigos, lore, arquivos, guias, sistema)',
    subCollections: ['revisions', 'discussions', 'votes'],
  },
  {
    id: 'extensions',
    label: 'extensions',
    description: 'Aplicações e extensões editáveis do sistema',
  },
  {
    id: 'bots',
    label: 'bots',
    description: 'Bots de moderação, linkagem, indexação e backup',
    adminOnlyList: true,
  },
  {
    id: 'wikiTemplates',
    label: 'wikiTemplates',
    description: 'Predefinições e modelos reutilizáveis da wiki',
  },
  {
    id: 'wikiImages',
    label: 'wikiImages',
    description: 'Imagens JSON (wazzima-paint-json/v1) anexadas para uso nos artigos',
  },
  {
    id: 'recentChanges',
    label: 'recentChanges',
    description: 'Registro cronológico de mudanças recentes',
  },
  {
    id: 'publicUsers',
    label: 'publicUsers',
    description: 'Perfis públicos dos colaboradores (sem PII)',
  },
  {
    id: 'privateUsers',
    label: 'privateUsers',
    description: 'Configurações privadas e preferências do desktop',
    subCollections: ['desktopIcons'],
  },
  {
    id: 'notifications',
    label: 'notifications',
    description: 'Notificações enviadas aos usuários',
  },
  {
    id: 'seedMeta',
    label: 'seedMeta',
    description: 'Marcadores de inicialização única do acervo',
    adminOnlyList: true,
  },
];

export interface InitialExtensionSeed {
  extId: string;
  name: string;
  fileName: string;
  version: string;
  category: string;
  description: string;
  enabled: boolean;
  configJson: string;
  sourceCode: string;
}

export const INITIAL_EXTENSIONS: InitialExtensionSeed[] = [
  {
    extId: 'mediawiki-diff-engine',
    name: 'MediaWiki Diff Engine',
    fileName: 'mediawiki-diff-engine.app',
    version: '1.2.0',
    category: 'Histórico',
    description: 'Comparador visual linha por linha entre revisões históricas da wiki.',
    enabled: true,
    configJson: JSON.stringify(
      {
        maxLinesCompared: 250,
        highlightAdded: '#10b981',
        highlightRemoved: '#f43f5e',
        showLineNumbers: true,
      },
      null,
      2
    ),
    sourceCode: `// Aplicação editável: MediaWiki Diff Engine\nexport function configureDiff(options) {\n  return {\n    engine: "lcs-line-diff",\n    maxLines: options.maxLinesCompared ?? 250,\n    showLineNumbers: Boolean(options.showLineNumbers),\n  };\n}\n`,
  },
  {
    extId: 'wikidot-rating-module',
    name: 'Wikidot Voting Module',
    fileName: 'wikidot-rating-module.app',
    version: '1.1.0',
    category: 'Avaliação',
    description: 'Sistema de avaliação +1 / -1 e rastreamento automático de backlinks.',
    enabled: true,
    configJson: JSON.stringify(
      {
        allowNegativeVotes: true,
        trackBacklinks: true,
        allowSelfVote: true,
        scorePrefixPositive: '+',
      },
      null,
      2
    ),
    sourceCode: `// Aplicação editável: Wikidot Voting Module\nexport function formatRating(score, positivePrefix = "+") {\n  if (score > 0) return positivePrefix + String(score);\n  return String(score);\n}\n`,
  },
  {
    extId: 'fandom-infobox-builder',
    name: 'Fandom Infobox Builder',
    fileName: 'fandom-infobox-builder.app',
    version: '1.4.0',
    category: 'Layout',
    description: 'Construtor de quadros informativos laterais com capa, código e metadados.',
    enabled: true,
    configJson: JSON.stringify(
      {
        defaultWidthPx: 288,
        showAuthorRow: true,
        fallbackBanner: '/assets/aistudio/image_a68d2bb7.png',
        fields: ['codigo', 'tipo', 'situacao', 'origem', 'epoca'],
      },
      null,
      2
    ),
    sourceCode: `// Aplicação editável: Fandom Infobox Builder\nexport function buildInfoboxSummary(page) {\n  return {\n    title: page.infoboxTitle || page.title,\n    code: page.infoboxCode || "N/D",\n    status: page.infoboxStatus || "Ativo",\n  };\n}\n`,
  },
  {
    extId: 'auto-toc-generator',
    name: 'Auto TOC Generator',
    fileName: 'auto-toc-generator.app',
    version: '1.0.5',
    category: 'Navegação',
    description: 'Gera automaticamente o sumário clicável a partir de títulos == e ===.',
    enabled: true,
    configJson: JSON.stringify(
      {
        minHeadingsToShow: 1,
        defaultExpanded: true,
        includeLevel3: true,
        label: 'Índice',
      },
      null,
      2
    ),
    sourceCode: `// Aplicação editável: Auto TOC Generator\nexport function shouldRenderToc(headings, config) {\n  return headings.length >= (config.minHeadingsToShow ?? 1);\n}\n`,
  },
  {
    extId: 'json-text-exporter',
    name: 'Backup & Export JSON',
    fileName: 'json-text-exporter.app',
    version: '1.0.2',
    category: 'Administração',
    description: 'Exporta documentos e coleções do Firebase como arquivos texto .json.',
    enabled: true,
    configJson: JSON.stringify(
      {
        classification: 'Arquivo Texto',
        indentSpaces: 2,
        includeMetadata: true,
        fileExtension: '.json',
      },
      null,
      2
    ),
    sourceCode: `// Aplicação editável: Backup & Export JSON\nexport function serializeAsTextFile(docData, spaces = 2) {\n  return JSON.stringify(docData, null, spaces);\n}\n`,
  },
  {
    extId: 'syntax-sandbox-runtime',
    name: 'Syntax Sandbox Runtime',
    fileName: 'syntax-sandbox-runtime.app',
    version: '1.3.1',
    category: 'Editor',
    description: 'Ambiente interativo para testar marcações Wikidot, MediaWiki e tabelas.',
    enabled: true,
    configJson: JSON.stringify(
      {
        livePreview: true,
        supportRedLinks: true,
        supportedCallouts: ['note', 'warning', 'lore'],
      },
      null,
      2
    ),
    sourceCode: `// Aplicação editável: Syntax Sandbox Runtime\nexport function listCallouts(config) {\n  return config.supportedCallouts ?? ["note", "warning", "lore"];\n}\n`,
  },
];

export async function seedInitialExtensionsIfMissing(user: User): Promise<boolean> {
  if (!isUserAdminEmail(user)) return false;

  const markerRef = doc(db, 'seedMeta', 'extensions');
  try {
    const markerSnap = await getDoc(markerRef);
    if (markerSnap.exists()) return false;
  } catch {
    return false;
  }

  const authorName = truncate(
    user.displayName || user.email?.split('@')[0] || 'Administrador',
    BLUEPRINT_LIMITS.displayNameMax
  ) || 'Administrador';

  const batch = writeBatch(db);
  batch.set(markerRef, {
    seededBy: user.uid,
    version: 1,
    createdAt: serverTimestamp(),
  });

  for (const ext of INITIAL_EXTENSIONS) {
    batch.set(doc(db, 'extensions', ext.extId), {
      extId: ext.extId,
      name: truncate(ext.name, BLUEPRINT_LIMITS.extNameMax),
      fileName: truncate(ext.fileName, BLUEPRINT_LIMITS.extFileNameMax),
      fileType: 'application',
      folderPath: EXTENSIONS_FOLDER_PATH,
      version: truncate(ext.version, BLUEPRINT_LIMITS.extVersionMax),
      category: truncate(ext.category, BLUEPRINT_LIMITS.extCategoryMax),
      description: truncate(ext.description, BLUEPRINT_LIMITS.extDescriptionMax),
      enabled: ext.enabled,
      configJson: ext.configJson.slice(0, BLUEPRINT_LIMITS.extConfigJsonMax),
      sourceCode: ext.sourceCode.slice(0, BLUEPRINT_LIMITS.extSourceCodeMax),
      authorId: user.uid,
      authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return true;
  } catch (error) {
    const recheck = await getDoc(markerRef).catch(() => null);
    if (recheck?.exists()) return false;
    handleFirestoreError(error, OperationType.WRITE, 'extensions (seed)');
  }
}

export function subscribeExtensions(
  onData: (items: ExtensionApp[]) => void
): Unsubscribe {
  const path = 'extensions';
  const q = query(
    collection(db, path),
    where('fileType', '==', 'application'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ExtensionApp[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<ExtensionApp, 'id'>) });
      });
      list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      recordSyncedData('firestore:extensions', 'Extensões e aplicativos sincronizados', {
        label: 'Extensões do Sistema',
        source: 'firestore',
        count: list.length,
        delta: formatFirestoreDelta(snap.docChanges()),
        preview: list.slice(0, 12).map((e) => ({
          id: e.id,
          name: e.name,
          version: e.version,
          enabled: Boolean(e.enabled),
        })),
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export interface SaveExtensionInput {
  extId?: string;
  name: string;
  fileName: string;
  version: string;
  category: string;
  description: string;
  enabled: boolean;
  configJson: string;
  sourceCode: string;
}

export async function createExtensionApp(
  user: User,
  input: SaveExtensionInput
): Promise<string> {
  const rawId = slugify(input.extId || input.name).replace(/:/g, '-');
  const extId = (rawId || makeSafeDocId('ext')).slice(0, BLUEPRINT_LIMITS.extIdMax);
  const authorName = truncate(
    user.displayName || user.email?.split('@')[0] || 'Administrador',
    BLUEPRINT_LIMITS.displayNameMax
  ) || 'Administrador';
  const safeFileName = truncate(
    input.fileName.trim() || `${extId}.app`,
    BLUEPRINT_LIMITS.extFileNameMax
  );

  try {
    await setDoc(doc(db, 'extensions', extId), {
      extId,
      name: truncate(input.name || 'Nova Extensão', BLUEPRINT_LIMITS.extNameMax),
      fileName: safeFileName,
      fileType: 'application',
      folderPath: EXTENSIONS_FOLDER_PATH,
      version: truncate(input.version || '1.0.0', BLUEPRINT_LIMITS.extVersionMax),
      category: truncate(input.category || 'Geral', BLUEPRINT_LIMITS.extCategoryMax),
      description: truncate(input.description, BLUEPRINT_LIMITS.extDescriptionMax),
      enabled: input.enabled,
      configJson: input.configJson.slice(0, BLUEPRINT_LIMITS.extConfigJsonMax),
      sourceCode: input.sourceCode.slice(0, BLUEPRINT_LIMITS.extSourceCodeMax),
      authorId: user.uid,
      authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return extId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `extensions/${extId}`);
  }
}

export async function updateExtensionApp(
  ext: ExtensionApp,
  input: Omit<SaveExtensionInput, 'extId'>
): Promise<void> {
  const path = `extensions/${ext.extId}`;
  try {
    await updateDoc(doc(db, path), {
      name: truncate(input.name || ext.name, BLUEPRINT_LIMITS.extNameMax),
      fileName: truncate(input.fileName || ext.fileName, BLUEPRINT_LIMITS.extFileNameMax),
      folderPath: EXTENSIONS_FOLDER_PATH,
      version: truncate(input.version || ext.version, BLUEPRINT_LIMITS.extVersionMax),
      category: truncate(input.category, BLUEPRINT_LIMITS.extCategoryMax),
      description: truncate(input.description, BLUEPRINT_LIMITS.extDescriptionMax),
      enabled: input.enabled,
      configJson: input.configJson.slice(0, BLUEPRINT_LIMITS.extConfigJsonMax),
      sourceCode: input.sourceCode.slice(0, BLUEPRINT_LIMITS.extSourceCodeMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExtensionApp(extId: string): Promise<void> {
  const path = `extensions/${extId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Firestore Database File Browser Helpers
// (Collections -> Folders, Documents -> JSON Text Files)
// ------------------------------------------------------------------

export interface JsonDocItem {
  id: string;
  collectionPath: string;
  data: DocumentData;
  jsonText: string;
  byteSize: number;
  updatedAtLabel: string;
  subCollections: string[];
}

function serializeValueForJson(val: unknown): unknown {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (Array.isArray(val)) {
    return val.map(serializeValueForJson);
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeValueForJson(v);
    }
    return out;
  }
  return val;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export { formatByteSize };

const SAFE_FIRESTORE_SEGMENT_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_ROOT_COLLECTIONS = new Set([
  ...ROOT_FIRESTORE_FOLDERS.map((f) => f.id),
  'userAuditLogs',
]);

function assertValidDocId(docId: string): string {
  const trimmed = docId.trim();
  if (!SAFE_FIRESTORE_SEGMENT_RE.test(trimmed)) {
    throw new Error('ID de documento inválido. Use apenas letras, números, hífen ou sublinhado.');
  }
  return trimmed;
}

function assertValidCollectionPath(collectionPath: string): string[] {
  if (!collectionPath || collectionPath.includes('..') || collectionPath.startsWith('/') || collectionPath.endsWith('/')) {
    throw new Error('Caminho de coleção inválido.');
  }
  const segments = collectionPath.split('/');
  if (segments.length !== 1 && segments.length !== 3) {
    throw new Error('Profundidade de coleção não permitida.');
  }
  for (const seg of segments) {
    if (!SAFE_FIRESTORE_SEGMENT_RE.test(seg)) {
      throw new Error('Segmento de coleção inválido.');
    }
  }
  if (segments[0] === 'admins' || !ALLOWED_ROOT_COLLECTIONS.has(segments[0])) {
    throw new Error('Coleção não permitida no explorador de banco.');
  }
  if (segments.length === 3) {
    const rootDef = ROOT_FIRESTORE_FOLDERS.find((f) => f.id === segments[0]);
    if (!rootDef?.subCollections?.includes(segments[2])) {
      throw new Error('Subcoleção não permitida.');
    }
  }
  return segments;
}

export async function listCollectionAsJsonFiles(
  collectionPath: string,
  user: User,
  isAdmin: boolean
): Promise<JsonDocItem[]> {
  const segments = assertValidCollectionPath(collectionPath);
  const rootCol = segments[0];
  const isSubCollection = segments.length === 3;
  const subColName = isSubCollection ? segments[2] : null;

  let q;
  if (rootCol === 'pages' && segments.length === 1) {
    q = isAdmin
      ? query(
          collection(db, collectionPath),
          where('status', 'in', ['published', 'protected', 'archived', 'draft']),
          limit(100)
        )
      : query(
          collection(db, collectionPath),
          where('status', 'in', ['published', 'protected', 'archived']),
          limit(100)
        );
  } else if (rootCol === 'extensions' && segments.length === 1) {
    q = query(
      collection(db, collectionPath),
      where('fileType', '==', 'application'),
      limit(100)
    );
  } else if (rootCol === 'bots' && segments.length === 1) {
    if (!isAdmin) return [];
    q = query(collection(db, collectionPath), limit(80));
  } else if (rootCol === 'wikiTemplates' && segments.length === 1) {
    q = isAdmin
      ? query(collection(db, collectionPath), limit(100))
      : query(
          collection(db, collectionPath),
          where('enabled', '==', true),
          limit(100)
        );
  } else if (rootCol === 'recentChanges' && segments.length === 1) {
    q = isAdmin
      ? query(
          collection(db, collectionPath),
          where('pageStatus', 'in', ['published', 'protected', 'archived', 'draft']),
          limit(80)
        )
      : query(
          collection(db, collectionPath),
          where('pageStatus', 'in', ['published', 'protected', 'archived']),
          limit(80)
        );
  } else if (rootCol === 'publicUsers' && segments.length === 1) {
    q = query(
      collection(db, collectionPath),
      where('role', 'in', ['editor', 'bureaucrat', 'admin']),
      limit(60)
    );
  } else if (rootCol === 'privateUsers' && segments.length === 1) {
    q = isAdmin
      ? query(collection(db, collectionPath), limit(50))
      : query(collection(db, collectionPath), where('uid', '==', user.uid), limit(10));
  } else if (rootCol === 'notifications' && segments.length === 1) {
    q = isAdmin
      ? query(collection(db, collectionPath), limit(60))
      : query(
          collection(db, collectionPath),
          where('recipientId', '==', user.uid),
          limit(40)
        );
  } else if (rootCol === 'seedMeta' && segments.length === 1) {
    if (!isAdmin) return [];
    q = query(collection(db, collectionPath), limit(20));
  } else if (rootCol === 'userAuditLogs' && segments.length === 1) {
    if (!isAdmin) return [];
    q = query(collection(db, collectionPath), limit(80));
  } else if (isSubCollection && subColName === 'votes' && !isAdmin) {
    q = query(
      collection(db, collectionPath),
      where('voterId', '==', user.uid),
      limit(10)
    );
  } else {
    q = query(collection(db, collectionPath), limit(80));
  }

  try {
    const snap = await getDocs(q);
    const items: JsonDocItem[] = [];
    const rootDef = ROOT_FIRESTORE_FOLDERS.find((f) => f.id === rootCol);

    snap.forEach((d) => {
      const data = d.data();
      const plain = serializeValueForJson(data);
      const jsonText = JSON.stringify(plain, null, 2);
      const tsField = (data.updatedAt ?? data.createdAt) as Timestamp | undefined;
      const updatedAtLabel =
        tsField && typeof tsField.toDate === 'function'
          ? tsField.toDate().toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : '—';

      items.push({
        id: d.id,
        collectionPath,
        data,
        jsonText,
        byteSize: new Blob([jsonText]).size,
        updatedAtLabel,
        subCollections: segments.length === 1 ? rootDef?.subCollections ?? [] : [],
      });
    });

    items.sort((a, b) => a.id.localeCompare(b.id, 'pt-BR'));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionPath);
  }
}

export async function saveJsonDocumentFromEditor(
  collectionPath: string,
  docId: string,
  rawJsonText: string,
  originalData: DocumentData | null
): Promise<void> {
  assertValidCollectionPath(collectionPath);
  const safeDocId = assertValidDocId(docId);
  const parsed = JSON.parse(rawJsonText) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('O conteúdo JSON deve ser um objeto válido ({ ... }).');
  }

  // Restore immutable Timestamp objects when unchanged; update updatedAt to serverTimestamp
  const prepared: Record<string, unknown> = { ...parsed };
  if (originalData?.createdAt instanceof Timestamp) {
    prepared.createdAt = originalData.createdAt;
  }
  if ('updatedAt' in prepared || originalData?.updatedAt !== undefined) {
    prepared.updatedAt = serverTimestamp();
  }
  if (originalData === null && !('createdAt' in prepared)) {
    prepared.createdAt = serverTimestamp();
  }

  const fullPath = `${collectionPath}/${safeDocId}`;
  try {
    await setDoc(doc(db, fullPath), prepared);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, fullPath);
  }
}

export async function deleteDatabaseDocument(
  collectionPath: string,
  docId: string
): Promise<void> {
  assertValidCollectionPath(collectionPath);
  const safeDocId = assertValidDocId(docId);
  const fullPath = `${collectionPath}/${safeDocId}`;
  try {
    await deleteDoc(doc(db, fullPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, fullPath);
  }
}
