import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
  withFirestoreRetry,
} from '../lib/firebase';
import {
  estimateApproxBytes,
  formatFirestoreDelta,
  recordSyncedData,
} from '../lib/promptwLogger';
import {
  BLUEPRINT_LIMITS,
  formatSafeBannerUrl,
  formatSafePhotoUrl,
  makeSafeDocId,
  sanitizeStringList,
  slugify,
  truncate,
} from '../lib/validation';
import {
  getNewlyMentionedUsers,
  isValidMentionUid,
  MENTION_NOTIFICATION_TITLE,
} from '../lib/wikiMentions';
import type { SpamFlagPayload } from '../lib/spamCheck';
import { INITIAL_SEED_PAGES } from '../lib/seedData';
import type {
  AppNotification,
  DesktopIconCoord,
  PageDiscussion,
  PageRevision,
  PrivateUser,
  PublicUser,
  RecentChange,
  RecentChangeAction,
  ThemeMode,
  WallpaperId,
  WikiNamespace,
  WikiPage,
  WikiPageStatus,
} from '../types/wiki';

export function isUserAdminEmail(user: User | null): boolean {
  return Boolean(
    user &&
      !user.isAnonymous &&
      user.email === ADMIN_EMAIL &&
      user.emailVerified === true
  );
}

export function isVerifiedLoggedInUser(user: User | null | undefined): user is User {
  return Boolean(user && !user.isAnonymous && user.uid && user.emailVerified === true);
}

function assertCanEdit(user: User | null | undefined): asserts user is User {
  if (!isVerifiedLoggedInUser(user)) {
    throw new Error(
      'É necessário estar conectado com uma conta Google verificada para criar ou editar conteúdo.'
    );
  }
}

export async function ensureUserProfiles(user: User): Promise<{
  publicUser: PublicUser;
  privateUser: PrivateUser;
}> {
  const uid = user.uid;
  const pubRef = doc(db, 'publicUsers', uid);
  const privRef = doc(db, 'privateUsers', uid);

  let publicUser: PublicUser;
  let privateUser: PrivateUser;

  try {
    const pubSnap = await withFirestoreRetry(() => getDoc(pubRef));
    const isFounder = isUserAdminEmail(user);
    const desiredRole: 'editor' | 'bureaucrat' | 'admin' = isFounder ? 'bureaucrat' : 'editor';
    const safeName = truncate(user.displayName || user.email?.split('@')[0] || 'Colaborador', BLUEPRINT_LIMITS.displayNameMax) || 'Colaborador';
    const safePhoto = formatSafePhotoUrl(user.photoURL);

    if (!pubSnap.exists()) {
      const payload = {
        uid,
        displayName: safeName,
        photoURL: safePhoto,
        role: desiredRole,
        status: 'active' as const,
        statusReason: '',
        bio: 'Colaborador do Wiki Desktop.',
        editsCount: 0,
        updatedAt: serverTimestamp(),
      };
      await withFirestoreRetry(() => setDoc(pubRef, payload));
      publicUser = {
        uid,
        displayName: safeName,
        photoURL: safePhoto,
        role: desiredRole,
        status: 'active',
        statusReason: '',
        bio: payload.bio,
        editsCount: 0,
      };
    } else {
      const data = pubSnap.data() as PublicUser;
      let effectiveRole = data.role;
      let effectiveStatus = data.status ?? 'active';
      let effectiveStatusReason = data.statusReason ?? '';

      if (isFounder && (effectiveRole !== 'bureaucrat' || effectiveStatus !== 'active')) {
        await withFirestoreRetry(() =>
          updateDoc(pubRef, {
            role: 'bureaucrat',
            status: 'active',
            statusReason: '',
            updatedAt: serverTimestamp(),
          })
        );
        effectiveRole = 'bureaucrat';
        effectiveStatus = 'active';
        effectiveStatusReason = '';
      }

      publicUser = {
        uid: data.uid,
        displayName: data.displayName,
        photoURL: data.photoURL,
        role: effectiveRole,
        status: effectiveStatus,
        statusReason: effectiveStatusReason,
        bio: data.bio,
        editsCount: data.editsCount ?? 0,
        updatedAt: data.updatedAt ?? null,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicUsers/${uid}`);
  }

  try {
    const privSnap = await withFirestoreRetry(() => getDoc(privRef));
    const safeEmail = truncate(user.email || '', BLUEPRINT_LIMITS.emailMax);
    if (!privSnap.exists()) {
      const payload = {
        uid,
        email: safeEmail,
        wallpaper: 'horizon' as WallpaperId,
        theme: 'dark' as ThemeMode,
        cookiesAccepted: true,
        watchlist: ['page-inicio'],
        updatedAt: serverTimestamp(),
      };
      await withFirestoreRetry(() => setDoc(privRef, payload));
      privateUser = {
        uid,
        email: safeEmail,
        wallpaper: 'horizon',
        theme: 'dark',
        cookiesAccepted: true,
        watchlist: ['page-inicio'],
      };
    } else {
      const data = privSnap.data() as PrivateUser;
      privateUser = {
        uid: data.uid,
        email: data.email,
        wallpaper: data.wallpaper || 'horizon',
        theme: data.theme || 'dark',
        cookiesAccepted: Boolean(data.cookiesAccepted),
        watchlist: Array.isArray(data.watchlist) ? data.watchlist : [],
        updatedAt: data.updatedAt ?? null,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `privateUsers/${uid}`);
  }

  return { publicUser, privateUser };
}

export async function updatePrivatePreferences(
  uid: string,
  updates: Partial<Pick<PrivateUser, 'wallpaper' | 'theme' | 'cookiesAccepted' | 'watchlist'>>,
  current: PrivateUser
): Promise<void> {
  const path = `privateUsers/${uid}`;
  try {
    const ref = doc(db, 'privateUsers', uid);
    await updateDoc(ref, {
      wallpaper: updates.wallpaper ?? current.wallpaper,
      theme: updates.theme ?? current.theme,
      cookiesAccepted: updates.cookiesAccepted ?? current.cookiesAccepted,
      watchlist: sanitizeStringList(
        updates.watchlist ?? current.watchlist,
        BLUEPRINT_LIMITS.watchlistMax,
        BLUEPRINT_LIMITS.idMax
      ),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePublicBio(
  uid: string,
  displayName: string,
  bio: string
): Promise<void> {
  const path = `publicUsers/${uid}`;
  try {
    const ref = doc(db, 'publicUsers', uid);
    await updateDoc(ref, {
      displayName: truncate(displayName || 'Colaborador', BLUEPRINT_LIMITS.displayNameMax) || 'Colaborador',
      bio: truncate(bio, BLUEPRINT_LIMITS.bioMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadDesktopIcons(uid: string): Promise<Record<string, DesktopIconCoord>> {
  const path = `privateUsers/${uid}/desktopIcons`;
  try {
    const snap = await withFirestoreRetry(() =>
      getDocs(query(collection(db, path), limit(40)))
    );
    const map: Record<string, DesktopIconCoord> = {};
    snap.forEach((d) => {
      const data = d.data() as DesktopIconCoord;
      map[d.id] = {
        iconId: d.id,
        x: Math.round(data.x),
        y: Math.round(data.y),
        updatedAt: data.updatedAt ?? null,
      };
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDesktopIconPosition(
  uid: string,
  iconId: string,
  x: number,
  y: number
): Promise<void> {
  const safeX = Math.max(0, Math.min(4000, Math.round(x)));
  const safeY = Math.max(0, Math.min(3000, Math.round(y)));
  const path = `privateUsers/${uid}/desktopIcons/${iconId}`;
  try {
    await setDoc(doc(db, path), {
      iconId,
      x: safeX,
      y: safeY,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetDesktopIcons(uid: string, iconIds: string[]): Promise<void> {
  const batch = writeBatch(db);
  for (const id of iconIds) {
    batch.delete(doc(db, `privateUsers/${uid}/desktopIcons/${id}`));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `privateUsers/${uid}/desktopIcons`);
  }
}

// One-time bootstrap seeding guarded by /seedMeta/bootstrap sentinel
export async function seedInitialWikiIfEmpty(user: User): Promise<boolean> {
  const metaRef = doc(db, 'seedMeta', 'bootstrap');
  try {
    const metaSnap = await withFirestoreRetry(() => getDoc(metaRef));
    if (metaSnap.exists()) return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'seedMeta/bootstrap');
  }

  const authorName = truncate(
    user.displayName || user.email?.split('@')[0] || 'Fundador',
    BLUEPRINT_LIMITS.displayNameMax
  ) || 'Fundador';

  const batch = writeBatch(db);
  batch.set(metaRef, {
    seededBy: user.uid,
    version: 1,
    createdAt: serverTimestamp(),
  });

  for (const seed of INITIAL_SEED_PAGES) {
    const pageRef = doc(db, 'pages', seed.id);
    batch.set(pageRef, {
      slug: seed.slug,
      namespace: seed.namespace,
      title: truncate(seed.title, BLUEPRINT_LIMITS.titleMax),
      subtitle: truncate(seed.subtitle, BLUEPRINT_LIMITS.subtitleMax),
      summary: truncate(seed.summary, BLUEPRINT_LIMITS.summaryMax),
      content: seed.content.slice(0, BLUEPRINT_LIMITS.contentMax),
      infoboxTitle: truncate(seed.infoboxTitle, BLUEPRINT_LIMITS.infoboxTitleMax),
      infoboxType: truncate(seed.infoboxType, BLUEPRINT_LIMITS.infoboxTypeMax),
      infoboxStatus: truncate(seed.infoboxStatus, BLUEPRINT_LIMITS.infoboxStatusMax),
      infoboxOrigin: truncate(seed.infoboxOrigin, BLUEPRINT_LIMITS.infoboxOriginMax),
      infoboxEra: truncate(seed.infoboxEra, BLUEPRINT_LIMITS.infoboxEraMax),
      infoboxCode: truncate(seed.infoboxCode, BLUEPRINT_LIMITS.infoboxCodeMax),
      infoboxBanner: formatSafeBannerUrl(seed.infoboxBanner),
      tags: sanitizeStringList(seed.tags, BLUEPRINT_LIMITS.tagsMax),
      categories: sanitizeStringList(seed.categories, BLUEPRINT_LIMITS.categoriesMax),
      status: seed.status,
      rating: 0,
      revisionCount: 1,
      viewsCount: 0,
      authorId: user.uid,
      authorName,
      lastEditorId: user.uid,
      lastEditorName: authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const revRef = doc(db, 'pages', seed.id, 'revisions', 'rev-1');
    batch.set(revRef, {
      pageId: seed.id,
      revisionNumber: 1,
      title: truncate(seed.title, BLUEPRINT_LIMITS.titleMax),
      content: seed.content.slice(0, BLUEPRINT_LIMITS.contentMax),
      summary: truncate(seed.summary, BLUEPRINT_LIMITS.summaryMax),
      editorId: user.uid,
      editorName: authorName,
      createdAt: serverTimestamp(),
    });

    const changeRef = doc(db, 'recentChanges', `seed-${seed.id}`);
    batch.set(changeRef, {
      pageId: seed.id,
      pageSlug: seed.slug,
      pageTitle: truncate(seed.title, BLUEPRINT_LIMITS.titleMax),
      namespace: seed.namespace,
      action: 'create',
      summary: truncate(seed.summary, BLUEPRINT_LIMITS.recentSummaryMax),
      editorId: user.uid,
      editorName: authorName,
      pageStatus: seed.status,
      createdAt: serverTimestamp(),
    });
  }

  // Welcome notification for the user
  const welcomeNotifRef = doc(db, 'notifications', `welcome-${user.uid.slice(0, 48)}`);
  batch.set(welcomeNotifRef, {
    recipientId: user.uid,
    actorId: user.uid,
    actorName: 'Wiki Desktop',
    title: 'Bem-vindo ao Wiki Desktop',
    message: 'O acervo inicial foi carregado com sucesso. Clique em qualquer verbete ou crie uma nova página.',
    pageId: 'page-inicio',
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return true;
  } catch (error) {
    // Another client may have seeded concurrently; fail gracefully if already exists
    const check = await getDoc(metaRef).catch(() => null);
    if (check?.exists()) return false;
    handleFirestoreError(error, OperationType.WRITE, 'pages (seed)');
  }
}

export function subscribePublicPages(
  onData: (pages: WikiPage[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = 'pages';
  const q = query(
    collection(db, path),
    where('status', 'in', ['published', 'protected', 'archived']),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: WikiPage[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<WikiPage, 'id'>) });
      });
      list.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
      recordSyncedData('firestore:pages', `Páginas públicas sincronizadas`, {
        label: 'Páginas Públicas (Wiki)',
        source: 'firestore',
        count: list.length,
        sizeBytes: estimateApproxBytes(list.map((p) => p.title)),
        delta: formatFirestoreDelta(snap.docChanges()),
        preview: list.slice(0, 12).map((p) => ({
          id: p.id,
          title: p.title,
          status: p.status,
          namespace: p.namespace,
          views: p.viewsCount ?? 0,
        })),
      });
      onData(list);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserDrafts(
  uid: string,
  onData: (drafts: WikiPage[]) => void
): Unsubscribe {
  const path = 'pages';
  const q = query(
    collection(db, path),
    where('authorId', '==', uid),
    where('status', '==', 'draft'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: WikiPage[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<WikiPage, 'id'>) });
      });
      list.sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      recordSyncedData('firestore:drafts', `Rascunhos do usuário sincronizados`, {
        label: 'Meus Rascunhos',
        source: 'firestore',
        count: list.length,
        sizeBytes: estimateApproxBytes(list.map((p) => p.title)),
        delta: formatFirestoreDelta(snap.docChanges()),
        preview: list.slice(0, 12).map((p) => ({
          id: p.id,
          title: p.title,
          namespace: p.namespace,
          updatedAt: p.updatedAt,
        })),
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeRecentChanges(
  onData: (changes: RecentChange[]) => void
): Unsubscribe {
  const path = 'recentChanges';
  const q = query(
    collection(db, path),
    where('pageStatus', 'in', ['published', 'protected', 'archived']),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: RecentChange[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<RecentChange, 'id'>) });
      });
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      recordSyncedData('firestore:recentChanges', `Mudanças recentes sincronizadas`, {
        label: 'Mudanças Recentes',
        source: 'firestore',
        count: list.length,
        sizeBytes: estimateApproxBytes(list.map((c) => c.pageTitle || c.id)),
        delta: formatFirestoreDelta(snap.docChanges()),
        preview: list.slice(0, 12).map((c) => ({
          id: c.id,
          pageTitle: c.pageTitle,
          action: c.action,
          patrolled: Boolean(c.patrolled),
        })),
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeNotifications(
  uid: string,
  onData: (items: AppNotification[]) => void
): Unsubscribe {
  const path = 'notifications';
  const q = query(
    collection(db, path),
    where('recipientId', '==', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: AppNotification[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) });
      });
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      const unread = list.filter((n) => !n.read).length;
      recordSyncedData('firestore:notifications', `Notificações sincronizadas (${unread} não lidas)`, {
        label: 'Notificações',
        source: 'firestore',
        count: list.length,
        sizeBytes: estimateApproxBytes(list.map((n) => n.title || n.message || n.id)),
        delta: formatFirestoreDelta(snap.docChanges()),
        preview: list.slice(0, 10).map((n) => ({
          id: n.id,
          title: n.title,
          actor: n.actorName,
          read: Boolean(n.read),
        })),
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

/** Real-time monitor of all users' notifications (administrators only). */
export function subscribeAllNotificationsForAdmin(
  onData: (items: AppNotification[]) => void
): Unsubscribe {
  const path = 'notifications';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: AppNotification[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) });
      });
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      recordSyncedData('firestore:notifications:admin', `Fila global de notificações (admin)`, {
        label: 'Notificações (Admin)',
        source: 'firestore',
        count: list.length,
        delta: formatFirestoreDelta(snap.docChanges()),
        preview: list.slice(0, 10).map((n) => ({
          id: n.id,
          pageId: n.pageId,
          read: Boolean(n.read),
        })),
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

let mentionableCache: { items: PublicUser[]; fetchedAt: number } | null = null;
const publicProfileCache = new Map<string, { item: PublicUser | null; fetchedAt: number }>();
const PUBLIC_USER_CACHE_TTL_MS = 60_000;

export async function fetchContributors(): Promise<PublicUser[]> {
  const path = 'publicUsers';
  try {
    const q = query(
      collection(db, path),
      where('role', 'in', ['editor', 'bureaucrat', 'admin']),
      limit(100)
    );
    const snap = await getDocs(q);
    const list: PublicUser[] = [];
    snap.forEach((d) => list.push(d.data() as PublicUser));
    list.sort((a, b) => (b.editsCount ?? 0) - (a.editsCount ?? 0));
    mentionableCache = { items: list, fetchedAt: Date.now() };
    for (const u of list) {
      publicProfileCache.set(u.uid, { item: u, fetchedAt: Date.now() });
    }
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/** Cached list of registered contributors for @mention autocomplete and validation. */
export async function fetchMentionableUsers(forceRefresh = false): Promise<PublicUser[]> {
  if (
    !forceRefresh &&
    mentionableCache &&
    Date.now() - mentionableCache.fetchedAt < PUBLIC_USER_CACHE_TTL_MS
  ) {
    return mentionableCache.items;
  }
  return fetchContributors();
}

/** Fetches a single public user profile with a short in-memory cache. */
export async function fetchPublicUserProfile(uid: string): Promise<PublicUser | null> {
  if (!isValidMentionUid(uid)) return null;
  const cached = publicProfileCache.get(uid);
  if (cached && Date.now() - cached.fetchedAt < PUBLIC_USER_CACHE_TTL_MS) {
    return cached.item;
  }
  const path = `publicUsers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'publicUsers', uid));
    const item = snap.exists() ? (snap.data() as PublicUser) : null;
    publicProfileCache.set(uid, { item, fetchedAt: Date.now() });
    return item;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface CreatePagePayload {
  title: string;
  subtitle: string;
  namespace: WikiNamespace;
  slugInput?: string;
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
}

async function queueSpamAlertNotifications(params: {
  batch: ReturnType<typeof writeBatch>;
  actor: User;
  editorName: string;
  pageId: string;
  pageTitle: string;
  spamFlag: SpamFlagPayload;
  alreadyNotified: Set<string>;
}): Promise<void> {
  const { batch, actor, editorName, pageId, pageTitle, spamFlag, alreadyNotified } = params;
  const handlesLabel = spamFlag.botHandles.slice(0, 3).join(', ') || '@sentinela-bot';

  // 1. Always notify the editor's own notifications page
  if (!alreadyNotified.has(actor.uid)) {
    alreadyNotified.add(actor.uid);
    const selfNotifId = makeSafeDocId('notif');
    batch.set(doc(db, 'notifications', selfNotifId), {
      recipientId: actor.uid,
      actorId: actor.uid,
      actorName: 'Robôs Anti-Spam',
      title: 'Artigo marcado como possível spam',
      message: truncate(
        `Você ignorou o alerta de ${handlesLabel} em "${pageTitle}". A predefinição {{PossivelSpam}} foi adicionada e a administração foi notificada.`,
        BLUEPRINT_LIMITS.notificationMessageMax
      ),
      pageId,
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  // 2. Notify every active administrator and bureaucrat
  let staffRecipients: PublicUser[] = [];
  try {
    const allUsers = await fetchMentionableUsers();
    staffRecipients = allUsers.filter(
      (u) =>
        u.uid !== actor.uid &&
        !alreadyNotified.has(u.uid) &&
        (u.role === 'admin' || u.role === 'bureaucrat') &&
        (u.status ?? 'active') === 'active'
    );
  } catch {
    staffRecipients = [];
  }

  const MAX_STAFF_NOTIFS = 25;
  for (const staff of staffRecipients.slice(0, MAX_STAFF_NOTIFS)) {
    alreadyNotified.add(staff.uid);
    const notifId = makeSafeDocId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: staff.uid,
      actorId: actor.uid,
      actorName: editorName,
      title: 'Alerta de possível spam',
      message: truncate(
        `${editorName} ignorou o alerta (${handlesLabel}) em "${pageTitle}": ${spamFlag.summary}. Predefinição {{PossivelSpam}} aplicada.`,
        BLUEPRINT_LIMITS.notificationMessageMax
      ),
      pageId,
      read: false,
      createdAt: serverTimestamp(),
    });
  }
}

export async function createWikiPage(
  user: User,
  payload: CreatePagePayload,
  spamFlag?: SpamFlagPayload
): Promise<string> {
  assertCanEdit(user);
  const pageId = makeSafeDocId('page');
  const rawSlug = payload.slugInput?.trim() || `${payload.namespace}:${slugify(payload.title)}`;
  const slug = slugify(rawSlug.includes(':') ? rawSlug : `${payload.namespace}:${rawSlug}`);
  const editorName = truncate(
    user.displayName || user.email?.split('@')[0] || 'Colaborador',
    BLUEPRINT_LIMITS.displayNameMax
  ) || 'Colaborador';
  const safeTitle = truncate(payload.title || 'Sem título', BLUEPRINT_LIMITS.titleMax);
  const safeSummary = truncate(payload.summary || 'Criação inicial da página', BLUEPRINT_LIMITS.summaryMax);
  const safeContent = payload.content.slice(0, BLUEPRINT_LIMITS.contentMax);
  const safeStatus: WikiPageStatus =
    payload.status === 'draft' ? 'draft' : isUserAdminEmail(user) ? payload.status : 'published';

  const batch = writeBatch(db);
  batch.set(doc(db, 'pages', pageId), {
    slug,
    namespace: payload.namespace,
    title: safeTitle,
    subtitle: truncate(payload.subtitle, BLUEPRINT_LIMITS.subtitleMax),
    summary: safeSummary,
    content: safeContent,
    infoboxTitle: truncate(payload.infoboxTitle, BLUEPRINT_LIMITS.infoboxTitleMax),
    infoboxType: truncate(payload.infoboxType, BLUEPRINT_LIMITS.infoboxTypeMax),
    infoboxStatus: truncate(payload.infoboxStatus, BLUEPRINT_LIMITS.infoboxStatusMax),
    infoboxOrigin: truncate(payload.infoboxOrigin, BLUEPRINT_LIMITS.infoboxOriginMax),
    infoboxEra: truncate(payload.infoboxEra, BLUEPRINT_LIMITS.infoboxEraMax),
    infoboxCode: truncate(payload.infoboxCode, BLUEPRINT_LIMITS.infoboxCodeMax),
    infoboxBanner: formatSafeBannerUrl(payload.infoboxBanner),
    tags: sanitizeStringList(payload.tags, BLUEPRINT_LIMITS.tagsMax),
    categories: sanitizeStringList(payload.categories, BLUEPRINT_LIMITS.categoriesMax),
    status: safeStatus,
    rating: 0,
    revisionCount: 1,
    viewsCount: 0,
    authorId: user.uid,
    authorName: editorName,
    lastEditorId: user.uid,
    lastEditorName: editorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'pages', pageId, 'revisions', 'rev-1'), {
    pageId,
    revisionNumber: 1,
    title: safeTitle,
    content: safeContent,
    summary: safeSummary,
    editorId: user.uid,
    editorName,
    createdAt: serverTimestamp(),
  });

  const changeId = makeSafeDocId('chg');
  batch.set(doc(db, 'recentChanges', changeId), {
    pageId,
    pageSlug: slug,
    pageTitle: safeTitle,
    namespace: payload.namespace,
    action: 'create',
    summary: truncate(safeSummary, BLUEPRINT_LIMITS.recentSummaryMax),
    editorId: user.uid,
    editorName,
    pageStatus: safeStatus,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'publicUsers', user.uid), {
    editsCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  // Notify users referenced in the newly created published article
  if (safeStatus !== 'draft') {
    const candidates = getNewlyMentionedUsers(safeContent, '', user.uid);
    if (candidates.length > 0) {
      let validUids: Set<string> | null = null;
      try {
        const users = await fetchMentionableUsers();
        validUids = new Set(users.map((u) => u.uid));
      } catch {
        validUids = null;
      }
      for (const target of candidates) {
        if (validUids && !validUids.has(target.uid)) continue;
        const notifId = makeSafeDocId('notif');
        batch.set(doc(db, 'notifications', notifId), {
          recipientId: target.uid,
          actorId: user.uid,
          actorName: editorName,
          title: MENTION_NOTIFICATION_TITLE,
          message: truncate(
            `${editorName} fez referência a você no artigo "${safeTitle}".`,
            BLUEPRINT_LIMITS.notificationMessageMax
          ),
          pageId,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    }
  }

  const spamNotified = new Set<string>();
  if (spamFlag) {
    await queueSpamAlertNotifications({
      batch,
      actor: user,
      editorName,
      pageId,
      pageTitle: safeTitle,
      spamFlag,
      alreadyNotified: spamNotified,
    });
  }

  try {
    await batch.commit();
    return pageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pages/${pageId}`);
  }
}

export interface UpdatePagePayload {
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
  status?: WikiPageStatus;
}

export async function updateWikiPage(
  user: User,
  existingPage: WikiPage,
  payload: UpdatePagePayload,
  actionType: RecentChangeAction = 'edit',
  spamFlag?: SpamFlagPayload
): Promise<void> {
  assertCanEdit(user);
  const pageId = existingPage.id;
  const nextRev = existingPage.revisionCount + 1;
  const editorName = truncate(
    user.displayName || user.email?.split('@')[0] || 'Colaborador',
    BLUEPRINT_LIMITS.displayNameMax
  ) || 'Colaborador';
  const safeTitle = truncate(payload.title || existingPage.title, BLUEPRINT_LIMITS.titleMax);
  const safeSummary = truncate(payload.summary || 'Atualização editorial', BLUEPRINT_LIMITS.summaryMax);
  const safeContent = payload.content.slice(0, BLUEPRINT_LIMITS.contentMax);
  const nextStatus = payload.status ?? existingPage.status;

  const batch = writeBatch(db);
  const pageUpdate: Record<string, unknown> = {
    namespace: payload.namespace,
    title: safeTitle,
    subtitle: truncate(payload.subtitle, BLUEPRINT_LIMITS.subtitleMax),
    summary: safeSummary,
    content: safeContent,
    infoboxTitle: truncate(payload.infoboxTitle, BLUEPRINT_LIMITS.infoboxTitleMax),
    infoboxType: truncate(payload.infoboxType, BLUEPRINT_LIMITS.infoboxTypeMax),
    infoboxStatus: truncate(payload.infoboxStatus, BLUEPRINT_LIMITS.infoboxStatusMax),
    infoboxOrigin: truncate(payload.infoboxOrigin, BLUEPRINT_LIMITS.infoboxOriginMax),
    infoboxEra: truncate(payload.infoboxEra, BLUEPRINT_LIMITS.infoboxEraMax),
    infoboxCode: truncate(payload.infoboxCode, BLUEPRINT_LIMITS.infoboxCodeMax),
    infoboxBanner: formatSafeBannerUrl(payload.infoboxBanner),
    tags: sanitizeStringList(payload.tags, BLUEPRINT_LIMITS.tagsMax),
    categories: sanitizeStringList(payload.categories, BLUEPRINT_LIMITS.categoriesMax),
    revisionCount: nextRev,
    lastEditorId: user.uid,
    lastEditorName: editorName,
    updatedAt: serverTimestamp(),
  };

  if (nextStatus !== existingPage.status) {
    pageUpdate.status = nextStatus;
  }

  batch.update(doc(db, 'pages', pageId), pageUpdate);

  batch.set(doc(db, 'pages', pageId, 'revisions', `rev-${nextRev}`), {
    pageId,
    revisionNumber: nextRev,
    title: safeTitle,
    content: safeContent,
    summary: safeSummary,
    editorId: user.uid,
    editorName,
    createdAt: serverTimestamp(),
  });

  const changeId = makeSafeDocId('chg');
  batch.set(doc(db, 'recentChanges', changeId), {
    pageId,
    pageSlug: existingPage.slug,
    pageTitle: safeTitle,
    namespace: payload.namespace,
    action: actionType,
    summary: truncate(safeSummary, BLUEPRINT_LIMITS.recentSummaryMax),
    editorId: user.uid,
    editorName,
    pageStatus: nextStatus,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'publicUsers', user.uid), {
    editsCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  // Notify users newly referenced in this published article (or all mentions when publishing a draft)
  const mentionedAuthor = new Set<string>();
  if (nextStatus !== 'draft') {
    const prevContentForDiff = existingPage.status === 'draft' ? '' : existingPage.content;
    const candidates = getNewlyMentionedUsers(safeContent, prevContentForDiff, user.uid);
    if (candidates.length > 0) {
      let validUids: Set<string> | null = null;
      try {
        const users = await fetchMentionableUsers();
        validUids = new Set(users.map((u) => u.uid));
      } catch {
        validUids = null;
      }
      for (const target of candidates) {
        if (validUids && !validUids.has(target.uid)) continue;
        mentionedAuthor.add(target.uid);
        const notifId = makeSafeDocId('notif');
        batch.set(doc(db, 'notifications', notifId), {
          recipientId: target.uid,
          actorId: user.uid,
          actorName: editorName,
          title: MENTION_NOTIFICATION_TITLE,
          message: truncate(
            `${editorName} fez referência a você no artigo "${safeTitle}".`,
            BLUEPRINT_LIMITS.notificationMessageMax
          ),
          pageId,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    }
  }

  // Notify original author if another user edited their published page (skip if already notified via mention)
  if (
    existingPage.authorId !== user.uid &&
    nextStatus !== 'draft' &&
    !mentionedAuthor.has(existingPage.authorId)
  ) {
    const notifId = makeSafeDocId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: existingPage.authorId,
      actorId: user.uid,
      actorName: editorName,
      title: 'Página editada',
      message: truncate(`${editorName} revisou "${safeTitle}": ${safeSummary}`, BLUEPRINT_LIMITS.notificationMessageMax),
      pageId,
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  if (spamFlag) {
    await queueSpamAlertNotifications({
      batch,
      actor: user,
      editorName,
      pageId,
      pageTitle: safeTitle,
      spamFlag,
      alreadyNotified: mentionedAuthor,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pages/${pageId}`);
  }
}

export async function deleteWikiPage(pageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pages', pageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pages/${pageId}`);
  }
}

export async function fetchPageRevisions(pageId: string): Promise<PageRevision[]> {
  const path = `pages/${pageId}/revisions`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    const list: PageRevision[] = [];
    snap.forEach((d) => {
      list.push({ id: d.id, ...(d.data() as Omit<PageRevision, 'id'>) });
    });
    list.sort((a, b) => b.revisionNumber - a.revisionNumber);
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribePageDiscussions(
  pageId: string,
  onData: (comments: PageDiscussion[]) => void
): Unsubscribe {
  const path = `pages/${pageId}/discussions`;
  return onSnapshot(
    query(collection(db, path), limit(100)),
    (snap) => {
      const list: PageDiscussion[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<PageDiscussion, 'id'>) });
      });
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      recordSyncedData(`firestore:discussions:${pageId}`, `Discussões de "${pageId}" sincronizadas`, {
        label: `Discussão: ${pageId}`,
        source: 'firestore',
        count: list.length,
        delta: formatFirestoreDelta(snap.docChanges()),
        preview: list.slice(0, 10).map((c) => ({
          id: c.id,
          topic: c.topic,
          authorName: c.authorName,
        })),
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function addDiscussionComment(
  user: User,
  page: WikiPage,
  topic: string,
  body: string
): Promise<void> {
  assertCanEdit(user);
  const commentId = makeSafeDocId('talk');
  const authorName = truncate(
    user.displayName || user.email?.split('@')[0] || 'Colaborador',
    BLUEPRINT_LIMITS.displayNameMax
  ) || 'Colaborador';
  const safeTopic = truncate(topic || 'Discussão geral', BLUEPRINT_LIMITS.topicMax);
  const safeBody = truncate(body, BLUEPRINT_LIMITS.discussionBodyMax);

  const batch = writeBatch(db);
  batch.set(doc(db, 'pages', page.id, 'discussions', commentId), {
    pageId: page.id,
    authorId: user.uid,
    authorName,
    authorPhoto: formatSafePhotoUrl(user.photoURL),
    topic: safeTopic,
    body: safeBody,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const changeId = makeSafeDocId('chg');
  batch.set(doc(db, 'recentChanges', changeId), {
    pageId: page.id,
    pageSlug: page.slug,
    pageTitle: page.title,
    namespace: page.namespace,
    action: 'comment',
    summary: truncate(`Novo comentário em "${safeTopic}"`, BLUEPRINT_LIMITS.recentSummaryMax),
    editorId: user.uid,
    editorName: authorName,
    pageStatus: page.status,
    createdAt: serverTimestamp(),
  });

  if (page.authorId !== user.uid) {
    const notifId = makeSafeDocId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      recipientId: page.authorId,
      actorId: user.uid,
      actorName: authorName,
      title: 'Nova discussão',
      message: truncate(`${authorName} comentou em "${page.title}": ${safeTopic}`, BLUEPRINT_LIMITS.notificationMessageMax),
      pageId: page.id,
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pages/${page.id}/discussions/${commentId}`);
  }
}

export async function deleteDiscussionComment(
  pageId: string,
  commentId: string
): Promise<void> {
  const path = `pages/${pageId}/discussions/${commentId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getUserVoteOnPage(
  pageId: string,
  uid: string
): Promise<-1 | 0 | 1> {
  const path = `pages/${pageId}/votes/${uid}`;
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return 0;
    const val = snap.data().value;
    return val === 1 ? 1 : val === -1 ? -1 : 0;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function castWikiVote(
  user: User,
  page: WikiPage,
  currentVote: -1 | 0 | 1,
  targetValue: -1 | 1
): Promise<-1 | 0 | 1> {
  assertCanEdit(user);
  const nextVote: -1 | 0 | 1 = currentVote === targetValue ? 0 : targetValue;
  const delta = nextVote - currentVote;
  if (delta === 0) return currentVote;

  const voteRef = doc(db, 'pages', page.id, 'votes', user.uid);
  const pageRef = doc(db, 'pages', page.id);
  const batch = writeBatch(db);

  if (nextVote === 0) {
    batch.delete(voteRef);
  } else {
    batch.set(voteRef, {
      pageId: page.id,
      voterId: user.uid,
      value: nextVote,
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(pageRef, {
    rating: increment(delta),
  });

  try {
    await batch.commit();
    return nextVote;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pages/${page.id}/votes/${user.uid}`);
  }
}

export async function incrementPageView(page: WikiPage): Promise<void> {
  const path = `pages/${page.id}`;
  try {
    await updateDoc(doc(db, path), {
      viewsCount: increment(1),
    });
  } catch {
    // Non-critical telemetry increment; swallow silently if throttled
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, path), {
      read: true,
      readAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotification(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
