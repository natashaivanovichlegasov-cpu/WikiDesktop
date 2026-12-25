import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { BLUEPRINT_LIMITS, makeSafeDocId, truncate } from '../lib/validation';
import { isUserAdminEmail, isVerifiedLoggedInUser } from './wikiService';
import type {
  PrivateUser,
  PublicUser,
  UserAccountStatus,
  UserAuditAction,
  UserAuditLog,
  UserFunctionPreset,
  UserRole,
} from '../types/wiki';

export interface ManagedUser {
  uid: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  status: UserAccountStatus;
  statusReason: string;
  bio: string;
  editsCount: number;
  email: string;
  wallpaper: string;
  theme: string;
  cookiesAccepted: boolean;
  watchlistCount: number;
  updatedAt?: PublicUser['updatedAt'];
}

export const ROLE_LABELS: Record<UserRole, string> = {
  editor: 'Editor',
  bureaucrat: 'Burocrata',
  admin: 'Administrador',
};

export const STATUS_LABELS: Record<UserAccountStatus, string> = {
  active: 'Ativo',
  blocked: 'Bloqueado',
  banned: 'Banido',
};

export const FUNCTION_PRESET_LABELS: Record<UserFunctionPreset, string> = {
  admin: 'Administrador',
  bureaucrat: 'Burocrata',
  editor: 'Editor',
  blocked: 'Bloqueado',
  banned: 'Banido',
};

export function userToFunctionPreset(
  role: UserRole,
  status: UserAccountStatus
): UserFunctionPreset {
  if (status === 'banned') return 'banned';
  if (status === 'blocked') return 'blocked';
  return role;
}

export function functionPresetToRoleStatus(preset: UserFunctionPreset): {
  role: UserRole;
  status: UserAccountStatus;
} {
  if (preset === 'banned') return { role: 'editor', status: 'banned' };
  if (preset === 'blocked') return { role: 'editor', status: 'blocked' };
  return { role: preset, status: 'active' };
}

export const AUDIT_ACTION_LABELS: Record<UserAuditAction, string> = {
  role_change: 'Alteração de cargo',
  status_change: 'Alteração de status',
  profile_delete: 'Remoção de perfil',
  notice_sent: 'Aviso enviado',
  extension_change: 'Gestão de extensão',
  bot_change: 'Gestão de bot',
  bot_run: 'Execução de bot',
  template_change: 'Gestão de predefinição',
  page_verify: 'Verificação de página',
  change_patrol: 'Patrulha de alteração',
};

export async function fetchAllUsersForManagement(): Promise<ManagedUser[]> {
  const pubMap = new Map<string, PublicUser>();
  const privMap = new Map<string, PrivateUser>();

  try {
    const pubQuery = query(
      collection(db, 'publicUsers'),
      where('role', 'in', ['editor', 'bureaucrat', 'admin']),
      limit(200)
    );
    const pubSnap = await getDocs(pubQuery);
    pubSnap.forEach((d) => {
      const data = d.data() as PublicUser;
      pubMap.set(d.id, {
        ...data,
        uid: data.uid || d.id,
        status: data.status ?? 'active',
        statusReason: data.statusReason ?? '',
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicUsers');
  }

  try {
    const privQuery = query(collection(db, 'privateUsers'), limit(200));
    const privSnap = await getDocs(privQuery);
    privSnap.forEach((d) => {
      const data = d.data() as PrivateUser;
      privMap.set(d.id, data);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'privateUsers');
  }

  const allUids = new Set<string>([...pubMap.keys(), ...privMap.keys()]);
  const merged: ManagedUser[] = [];

  for (const uid of allUids) {
    const pub = pubMap.get(uid);
    const priv = privMap.get(uid);
    if (!pub) continue;

    merged.push({
      uid: pub.uid,
      displayName: pub.displayName || 'Colaborador',
      photoURL: pub.photoURL || '',
      role: pub.role,
      status: pub.status ?? 'active',
      statusReason: pub.statusReason ?? '',
      bio: pub.bio || '',
      editsCount: pub.editsCount ?? 0,
      email: priv?.email || '—',
      wallpaper: priv?.wallpaper || '—',
      theme: priv?.theme || '—',
      cookiesAccepted: Boolean(priv?.cookiesAccepted),
      watchlistCount: Array.isArray(priv?.watchlist) ? priv.watchlist.length : 0,
      updatedAt: pub.updatedAt ?? null,
    });
  }

  const roleWeight: Record<UserRole, number> = {
    admin: 0,
    bureaucrat: 1,
    editor: 2,
  };

  merged.sort((a, b) => {
    const rw = roleWeight[a.role] - roleWeight[b.role];
    if (rw !== 0) return rw;
    return a.displayName.localeCompare(b.displayName, 'pt-BR');
  });

  return merged;
}

function assertStaffActor(
  actor: User | null | undefined,
  actorRole: 'admin' | 'bureaucrat'
): asserts actor is User {
  if (!isVerifiedLoggedInUser(actor)) {
    throw new Error('Autenticação Google verificada obrigatória para gerenciar usuários.');
  }
  if (actorRole !== 'admin' && actorRole !== 'bureaucrat') {
    throw new Error('Apenas administradores e burocratas podem executar esta ação.');
  }
}

export async function updateUserGovernance(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  target: ManagedUser;
  nextRole: UserRole;
  nextStatus: UserAccountStatus;
  reason: string;
}): Promise<void> {
  const { actor, actorName, actorRole, target, nextRole, nextStatus, reason } = params;
  assertStaffActor(actor, actorRole);
  if (target.uid === actor.uid) {
    throw new Error('Por segurança, você não pode alterar a própria função ou status.');
  }
  const targetEmail = (target.email || '').trim().toLowerCase();
  if (targetEmail === ADMIN_EMAIL.toLowerCase()) {
    throw new Error('A conta fundadora do Wiki Desktop não pode ser modificada ou banida.');
  }
  // Automatically revoke elevated role if account is blocked or banned
  const effectiveRole: UserRole =
    nextStatus === 'blocked' || nextStatus === 'banned' ? 'editor' : nextRole;
  // Match Firestore rules: only root founder or /admins/{uid} marker can grant 'admin',
  // modify 'admin' accounts, or manage profiles without privateUsers email confirmation.
  const isRootOrMarkerAdmin =
    isUserAdminEmail(actor) ||
    Boolean((await getDoc(doc(db, 'admins', actor.uid)).catch(() => null))?.exists());
  if (!isRootOrMarkerAdmin && (target.role === 'admin' || effectiveRole === 'admin')) {
    throw new Error(
      'Somente o administrador principal pode conceder o cargo de Administrador ou modificar contas de Administrador.'
    );
  }
  if (!isRootOrMarkerAdmin && (!targetEmail || targetEmail === '—')) {
    throw new Error(
      'Não foi possível confirmar o e-mail deste usuário para validação de segurança. Somente o administrador principal pode alterá-lo.'
    );
  }
  const roleChanged = effectiveRole !== target.role;
  const statusChanged = nextStatus !== target.status;
  const cleanReason = truncate(
    reason || 'Atualização realizada na Gestão de Usuários',
    BLUEPRINT_LIMITS.auditReasonMax
  );
  const cleanStatusReason = truncate(
    nextStatus === 'blocked' || nextStatus === 'banned' ? reason : '',
    BLUEPRINT_LIMITS.statusReasonMax
  );
  const safeActorName = truncate(actorName || actor.displayName || 'Gestor', BLUEPRINT_LIMITS.displayNameMax) || 'Gestor';
  const safeTargetName = truncate(target.displayName || 'Colaborador', BLUEPRINT_LIMITS.displayNameMax) || 'Colaborador';

  const batch = writeBatch(db);
  const userRef = doc(db, 'publicUsers', target.uid);

  batch.update(userRef, {
    role: effectiveRole,
    status: nextStatus,
    statusReason: cleanStatusReason,
    updatedAt: serverTimestamp(),
  });

  if (roleChanged) {
    const logId = makeSafeDocId('aud');
    batch.set(doc(db, 'userAuditLogs', logId), {
      targetUid: target.uid,
      targetName: safeTargetName,
      actorId: actor.uid,
      actorName: safeActorName,
      actorRole,
      action: 'role_change',
      previousValue: truncate(ROLE_LABELS[target.role], BLUEPRINT_LIMITS.auditValueMax),
      newValue: truncate(ROLE_LABELS[effectiveRole], BLUEPRINT_LIMITS.auditValueMax),
      reason: cleanReason,
      createdAt: serverTimestamp(),
    });
  }

  if (statusChanged || (!roleChanged && cleanStatusReason !== target.statusReason)) {
    const logId = makeSafeDocId('aud');
    batch.set(doc(db, 'userAuditLogs', logId), {
      targetUid: target.uid,
      targetName: safeTargetName,
      actorId: actor.uid,
      actorName: safeActorName,
      actorRole,
      action: 'status_change',
      previousValue: truncate(STATUS_LABELS[target.status], BLUEPRINT_LIMITS.auditValueMax),
      newValue: truncate(STATUS_LABELS[nextStatus], BLUEPRINT_LIMITS.auditValueMax),
      reason: cleanReason,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicUsers/${target.uid}`);
  }
}

export async function sendUserNotice(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  target: ManagedUser;
  title: string;
  message: string;
}): Promise<void> {
  const { actor, actorName, actorRole, target, title, message } = params;
  assertStaffActor(actor, actorRole);
  const safeActorName = truncate(actorName || actor.displayName || 'Gestor', BLUEPRINT_LIMITS.displayNameMax) || 'Gestor';
  const safeTargetName = truncate(target.displayName || 'Colaborador', BLUEPRINT_LIMITS.displayNameMax) || 'Colaborador';
  const safeTitle = truncate(title, BLUEPRINT_LIMITS.notificationTitleMax) || 'Comunicado da Administração';
  const safeMessage = truncate(message, BLUEPRINT_LIMITS.notificationMessageMax);

  const batch = writeBatch(db);
  const notifId = makeSafeDocId('notif');
  batch.set(doc(db, 'notifications', notifId), {
    recipientId: target.uid,
    actorId: actor.uid,
    actorName: safeActorName,
    title: safeTitle,
    message: safeMessage,
    pageId: '',
    read: false,
    createdAt: serverTimestamp(),
  });

  const logId = makeSafeDocId('aud');
  batch.set(doc(db, 'userAuditLogs', logId), {
    targetUid: target.uid,
    targetName: safeTargetName,
    actorId: actor.uid,
    actorName: safeActorName,
    actorRole,
    action: 'notice_sent',
    previousValue: '—',
    newValue: truncate(safeTitle, BLUEPRINT_LIMITS.auditValueMax),
    reason: truncate(safeMessage, BLUEPRINT_LIMITS.auditReasonMax),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
  }
}

export async function deleteUserPublicProfile(params: {
  actor: User;
  actorName: string;
  target: ManagedUser;
  reason: string;
}): Promise<void> {
  const { actor, actorName, target, reason } = params;
  assertStaffActor(actor, 'admin');
  if (target.uid === actor.uid) {
    throw new Error('Por segurança, você não pode remover o próprio perfil público.');
  }
  if ((target.email || '').trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
    throw new Error('A conta fundadora do Wiki Desktop não pode ser removida.');
  }
  if (!isUserAdminEmail(actor)) {
    const adminMarker = await getDoc(doc(db, 'admins', actor.uid)).catch(() => null);
    if (!adminMarker?.exists()) {
      throw new Error('Somente o administrador principal pode remover perfis públicos.');
    }
  }
  const safeActorName = truncate(actorName || actor.displayName || 'Administrador', BLUEPRINT_LIMITS.displayNameMax) || 'Administrador';
  const safeTargetName = truncate(target.displayName || 'Colaborador', BLUEPRINT_LIMITS.displayNameMax) || 'Colaborador';

  const batch = writeBatch(db);
  batch.delete(doc(db, 'publicUsers', target.uid));

  const logId = makeSafeDocId('aud');
  batch.set(doc(db, 'userAuditLogs', logId), {
    targetUid: target.uid,
    targetName: safeTargetName,
    actorId: actor.uid,
    actorName: safeActorName,
    actorRole: 'admin',
    action: 'profile_delete',
    previousValue: truncate(ROLE_LABELS[target.role], BLUEPRINT_LIMITS.auditValueMax),
    newValue: 'Perfil removido',
    reason: truncate(
      reason || 'Remoção administrativa do perfil público',
      BLUEPRINT_LIMITS.auditReasonMax
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `publicUsers/${target.uid}`);
  }
}

export async function fetchUserAuditLogs(): Promise<UserAuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'userAuditLogs'), limit(150)));
    const logs: UserAuditLog[] = [];
    snap.forEach((d) => {
      logs.push({ id: d.id, ...(d.data() as Omit<UserAuditLog, 'id'>) });
    });
    logs.sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return logs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userAuditLogs');
  }
}
