import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { BLUEPRINT_LIMITS, truncate } from '../lib/validation';
import type { RecentChange, WikiPage } from '../types/wiki';
import { recordGovernanceAudit } from './governanceService';

export type PageVerificationState = 'verified' | 'modified' | 'unverified';

export const VERIFICATION_STATE_LABELS: Record<PageVerificationState, string> = {
  verified: 'Verificada',
  modified: 'Alterada após verificação',
  unverified: 'Pendente de verificação',
};

export function getPageVerificationState(page: WikiPage): PageVerificationState {
  if (!page.verified) return 'unverified';
  const verifiedMs = page.verifiedAt?.toMillis?.() ?? 0;
  const updatedMs = page.updatedAt?.toMillis?.() ?? 0;
  if (verifiedMs > 0 && updatedMs - verifiedMs > 5000) {
    return 'modified';
  }
  return 'verified';
}

export async function setPageVerification(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  page: WikiPage;
  verified: boolean;
  note?: string;
}): Promise<void> {
  const { actor, actorName, actorRole, page, verified, note = '' } = params;
  const safeActor =
    truncate(actorName || actor.displayName || 'Gestor', BLUEPRINT_LIMITS.displayNameMax) ||
    'Gestor';
  const safeNote = truncate(note.trim(), 240);
  const previousState = getPageVerificationState(page);

  const pageRef = doc(db, 'pages', page.id);
  try {
    await updateDoc(pageRef, {
      verified,
      verifiedBy: actor.uid,
      verifiedByName: safeActor,
      verifiedAt: verified ? serverTimestamp() : null,
      verificationNote: safeNote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pages/${page.id}`);
  }

  await recordGovernanceAudit({
    actor,
    actorName: safeActor,
    actorRole,
    targetUid: page.id,
    targetName: page.title,
    action: 'page_verify',
    previousValue: VERIFICATION_STATE_LABELS[previousState],
    newValue: verified ? 'Verificada' : 'Verificação revogada',
    reason:
      safeNote ||
      (verified
        ? `Verbete "${page.slug}" aprovado pela curadoria.`
        : `Verificação do verbete "${page.slug}" revogada para nova revisão.`),
  });
}

export async function batchVerifyPages(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  pages: WikiPage[];
  note?: string;
}): Promise<number> {
  const { actor, actorName, actorRole, pages, note = '' } = params;
  const targets = pages
    .filter((p) => getPageVerificationState(p) !== 'verified')
    .slice(0, 25);
  if (targets.length === 0) return 0;

  const safeActor =
    truncate(actorName || actor.displayName || 'Gestor', BLUEPRINT_LIMITS.displayNameMax) ||
    'Gestor';
  const safeNote = truncate(
    note.trim() || 'Verificação em lote pela curadoria.',
    240
  );

  const batch = writeBatch(db);
  for (const page of targets) {
    batch.update(doc(db, 'pages', page.id), {
      verified: true,
      verifiedBy: actor.uid,
      verifiedByName: safeActor,
      verifiedAt: serverTimestamp(),
      verificationNote: safeNote,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'pages (batch verify)');
  }

  await recordGovernanceAudit({
    actor,
    actorName: safeActor,
    actorRole,
    targetUid: 'lote-paginas',
    targetName: 'Verificação em lote',
    action: 'page_verify',
    previousValue: `${targets.length} pendente(s)`,
    newValue: `${targets.length} verificada(s)`,
    reason: safeNote,
  });

  return targets.length;
}

export async function setRecentChangePatrolled(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  change: RecentChange;
  patrolled: boolean;
}): Promise<void> {
  const { actor, actorName, actorRole, change, patrolled } = params;
  const safeActor =
    truncate(actorName || actor.displayName || 'Gestor', BLUEPRINT_LIMITS.displayNameMax) ||
    'Gestor';

  const changeRef = doc(db, 'recentChanges', change.id);
  try {
    await updateDoc(changeRef, {
      patrolled,
      patrolledBy: actor.uid,
      patrolledByName: safeActor,
      patrolledAt: patrolled ? serverTimestamp() : null,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `recentChanges/${change.id}`);
  }

  await recordGovernanceAudit({
    actor,
    actorName: safeActor,
    actorRole,
    targetUid: change.id,
    targetName: change.pageTitle,
    action: 'change_patrol',
    previousValue: change.patrolled ? 'Patrulhada' : 'Pendente',
    newValue: patrolled ? 'Patrulhada' : 'Pendente',
    reason: truncate(
      patrolled
        ? `Alteração em "${change.pageSlug}" verificada (${change.editorName}).`
        : `Patrulha desfeita em "${change.pageSlug}" para reanálise.`,
      BLUEPRINT_LIMITS.auditReasonMax
    ),
  });
}

export async function batchPatrolRecentChanges(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  changes: RecentChange[];
}): Promise<number> {
  const { actor, actorName, actorRole, changes } = params;
  const targets = changes.filter((c) => !c.patrolled).slice(0, 25);
  if (targets.length === 0) return 0;

  const safeActor =
    truncate(actorName || actor.displayName || 'Gestor', BLUEPRINT_LIMITS.displayNameMax) ||
    'Gestor';

  const batch = writeBatch(db);
  for (const ch of targets) {
    batch.update(doc(db, 'recentChanges', ch.id), {
      patrolled: true,
      patrolledBy: actor.uid,
      patrolledByName: safeActor,
      patrolledAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'recentChanges (batch patrol)');
  }

  await recordGovernanceAudit({
    actor,
    actorName: safeActor,
    actorRole,
    targetUid: 'lote-alteracoes',
    targetName: 'Patrulha em lote',
    action: 'change_patrol',
    previousValue: `${targets.length} pendente(s)`,
    newValue: `${targets.length} patrulhada(s)`,
    reason: truncate(
      `${targets.length} alteração(ões) recente(s) marcada(s) como patrulhadas.`,
      BLUEPRINT_LIMITS.auditReasonMax
    ),
  });

  return targets.length;
}
