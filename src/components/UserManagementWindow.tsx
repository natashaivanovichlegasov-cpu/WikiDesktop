import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  Search,
  RefreshCw,
  Download,
  Lock,
  CheckCircle2,
  Ban,
  ShieldOff,
  Send,
  Trash2,
  Copy,
  Check,
  History,
  KeyRound,
  AlertTriangle,
  Puzzle,
  Bot,
  FileCode2,
  Bell,
  Eye,
  ExternalLink,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { ADMIN_EMAIL, db } from '../lib/firebase';
import {
  isUserAdminEmail,
  subscribeAllNotificationsForAdmin,
} from '../services/wikiService';
import type {
  AppNotification,
  ExtensionApp,
  PublicUser,
  RecentChange,
  UserAccountStatus,
  UserAuditAction,
  UserAuditLog,
  UserFunctionPreset,
  UserRole,
  WikiBot,
  WikiPage,
  WikiTemplate,
} from '../types/wiki';
import {
  AUDIT_ACTION_LABELS,
  FUNCTION_PRESET_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  deleteUserPublicProfile,
  fetchAllUsersForManagement,
  fetchUserAuditLogs,
  functionPresetToRoleStatus,
  sendUserNotice,
  updateUserGovernance,
  userToFunctionPreset,
  type ManagedUser,
} from '../services/userManagementService';
import { ExtensionsManagerPanel } from './governance/ExtensionsManagerPanel';
import { BotsManagerPanel } from './governance/BotsManagerPanel';
import { TemplatesManagerPanel } from './governance/TemplatesManagerPanel';
import { VerificationManagerPanel } from './governance/VerificationManagerPanel';
import { UserAvatar } from './UserAvatar';

interface UserManagementWindowProps {
  user: User;
  publicUser: PublicUser | null;
  isAdmin: boolean;
  isBureaucrat: boolean;
  extensions: ExtensionApp[];
  bots: WikiBot[];
  templates: WikiTemplate[];
  allPages: WikiPage[];
  recentChanges?: RecentChange[];
  onOpenPage?: (pageId: string, initialTab?: 'read' | 'history') => void;
  onRefreshExtensions: () => void;
  onUseTemplate?: (template: WikiTemplate) => void;
}

type ActiveTab =
  | 'users'
  | 'verification'
  | 'notifications'
  | 'extensions'
  | 'bots'
  | 'templates'
  | 'audit'
  | 'rbac';
type UserFilter = 'all' | UserFunctionPreset;
type NotificationFilter = 'all' | 'unseen' | 'seen';

function formatTimestamp(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return ts.toDate().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function roleTextClass(role: UserRole): string {
  if (role === 'admin') return 'text-rose-600 dark:text-rose-400';
  if (role === 'bureaucrat') return 'text-amber-600 dark:text-amber-400';
  return 'text-sky-600 dark:text-sky-400';
}

function functionTextClass(preset: UserFunctionPreset): string {
  if (preset === 'admin') return 'text-rose-600 dark:text-rose-400';
  if (preset === 'bureaucrat') return 'text-amber-600 dark:text-amber-400';
  if (preset === 'blocked') return 'text-orange-600 dark:text-orange-400';
  if (preset === 'banned') return 'text-red-700 dark:text-red-400';
  return 'text-sky-600 dark:text-sky-400';
}

function statusTextClass(status: UserAccountStatus): string {
  if (status === 'banned') return 'font-semibold text-red-700 dark:text-red-400';
  if (status === 'blocked') return 'font-medium text-orange-600 dark:text-orange-400';
  return 'text-emerald-600 dark:text-emerald-400';
}

export function UserManagementWindow({
  user,
  publicUser,
  isAdmin,
  isBureaucrat,
  extensions,
  bots,
  templates,
  allPages,
  recentChanges = [],
  onOpenPage,
  onRefreshExtensions,
  onUseTemplate,
}: UserManagementWindowProps) {
  const canManageUsers = isAdmin || isBureaucrat;
  const isFounderActor = isUserAdminEmail(user);
  const [hasAdminMarker, setHasAdminMarker] = useState(false);
  const canManageAdmins = isFounderActor || hasAdminMarker;

  useEffect(() => {
    if (isFounderActor || !isAdmin) {
      setHasAdminMarker(false);
      return;
    }
    let cancelled = false;
    void getDoc(doc(db, 'admins', user.uid))
      .then((snap) => {
        if (!cancelled) setHasAdminMarker(snap.exists());
      })
      .catch(() => {
        if (!cancelled) setHasAdminMarker(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isFounderActor, isAdmin, user.uid]);

  const actorRole: 'admin' | 'bureaucrat' =
    publicUser?.role === 'bureaucrat' ? 'bureaucrat' : isAdmin ? 'admin' : 'bureaucrat';
  const actorName = publicUser?.displayName || user.displayName || 'Gestor';

  const [tab, setTab] = useState<ActiveTab>('users');
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [logs, setLogs] = useState<UserAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [logsLoading, setLogsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [auditFilter, setAuditFilter] = useState<'all' | UserAuditAction>('all');

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [draftPreset, setDraftPreset] = useState<UserFunctionPreset>('editor');
  const [draftReason, setDraftReason] = useState('');
  const [saving, setSaving] = useState(false);

  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [sendingNotice, setSendingNotice] = useState(false);

  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  const [allNotifications, setAllNotifications] = useState<AppNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [notifFilter, setNotifFilter] = useState<NotificationFilter>('all');
  const [notifSearch, setNotifSearch] = useState('');

  const loadData = useCallback(async () => {
    if (!canManageUsers) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllUsersForManagement();
      setUsers(list);
      setSelectedUid((prev) =>
        prev && list.some((u) => u.uid === prev) ? prev : list[0]?.uid ?? null
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar a lista de usuários.'
      );
    } finally {
      setLoading(false);
    }
  }, [canManageUsers]);

  const loadLogs = useCallback(async () => {
    if (!canManageUsers) return;
    setLogsLoading(true);
    try {
      const items = await fetchUserAuditLogs();
      setLogs(items);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os logs de auditoria.',
      });
    } finally {
      setLogsLoading(false);
    }
  }, [canManageUsers]);

  useEffect(() => {
    void loadData();
    void loadLogs();
  }, [loadData, loadLogs]);

  // Real-time monitor of all users' notifications (scoped to admins while tab is active)
  useEffect(() => {
    if (!isAdmin || tab !== 'notifications') return;
    setNotifLoading(true);
    setNotifError(null);
    let active = true;
    let unsub: (() => void) | undefined;
    try {
      unsub = subscribeAllNotificationsForAdmin((items) => {
        if (!active) return;
        setAllNotifications(items);
        setNotifLoading(false);
      });
    } catch (err) {
      if (active) {
        setNotifError(
          err instanceof Error
            ? err.message
            : 'Não foi possível monitorar as notificações.'
        );
        setNotifLoading(false);
      }
    }
    return () => {
      active = false;
      unsub?.();
    };
  }, [isAdmin, tab]);

  const selectedUser = useMemo(
    () => users.find((u) => u.uid === selectedUid) ?? null,
    [users, selectedUid]
  );

  useEffect(() => {
    if (selectedUser) {
      setDraftPreset(userToFunctionPreset(selectedUser.role, selectedUser.status));
      setDraftReason(selectedUser.statusReason || '');
      setConfirmDeleteUid(null);
      setNoticeTitle('');
      setNoticeMessage('');
    }
  }, [selectedUser]);

  const counts = useMemo(() => {
    return {
      total: users.length,
      staff: users.filter(
        (u) => u.status === 'active' && (u.role === 'admin' || u.role === 'bureaucrat')
      ).length,
      restricted: users.filter(
        (u) => u.status === 'blocked' || u.status === 'banned'
      ).length,
      extensionsEnabled: extensions.filter((e) => e.enabled).length,
      botsActive: bots.filter((b) => b.status === 'active').length,
      templatesTotal: templates.length,
      pendingPatrol: recentChanges.filter((c) => !c.patrolled).length,
    };
  }, [users, extensions, bots, templates, recentChanges]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const preset = userToFunctionPreset(u.role, u.status);
      if (filter !== 'all' && preset !== filter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, search, filter]);

  const filteredLogs = useMemo(() => {
    if (auditFilter === 'all') return logs;
    return logs.filter((l) => l.action === auditFilter);
  }, [logs, auditFilter]);

  const userByUid = useMemo(() => {
    const map = new Map<string, ManagedUser>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  const notifCounts = useMemo(() => {
    const seen = allNotifications.filter((n) => n.read).length;
    return {
      total: allNotifications.length,
      seen,
      unseen: allNotifications.length - seen,
    };
  }, [allNotifications]);

  const filteredNotifications = useMemo(() => {
    const q = notifSearch.trim().toLowerCase();
    return allNotifications.filter((n) => {
      if (notifFilter === 'seen' && !n.read) return false;
      if (notifFilter === 'unseen' && n.read) return false;
      if (!q) return true;
      const recipientName = userByUid.get(n.recipientId)?.displayName || '';
      return (
        recipientName.toLowerCase().includes(q) ||
        n.recipientId.toLowerCase().includes(q) ||
        n.title.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        n.actorName.toLowerCase().includes(q)
      );
    });
  }, [allNotifications, notifFilter, notifSearch, userByUid]);

  const flash = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((cur) => (cur?.text === text ? null : cur));
    }, 4500);
  };

  if (!canManageUsers) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-slate-50 p-8 text-center text-slate-900 dark:bg-[#0f1724] dark:text-slate-100">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-base font-semibold tracking-tight">
          Acesso restrito
        </h2>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          O console de Administração & Burocracia é destinado exclusivamente a{' '}
          <strong className="font-semibold text-slate-900 dark:text-slate-200">
            Administradores
          </strong>{' '}
          e{' '}
          <strong className="font-semibold text-slate-900 dark:text-slate-200">
            Burocratas
          </strong>{' '}
          verificados do Wiki Desktop.
        </p>
        <p className="mt-3 font-mono-wiki text-[11px] text-slate-500">
          Cargo atual: {ROLE_LABELS[publicUser?.role ?? 'editor']}
        </p>
      </div>
    );
  }

  const isTargetSelf = selectedUser ? selectedUser.uid === user.uid : false;
  const isTargetBootstrapAdmin = selectedUser
    ? selectedUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
    : false;
  const isTargetAdmin = selectedUser ? selectedUser.role === 'admin' : false;
  const canEditSelectedGovernance =
    selectedUser !== null &&
    !isTargetSelf &&
    !isTargetBootstrapAdmin &&
    (canManageAdmins || !isTargetAdmin);
  const canDeleteSelected =
    canManageAdmins && selectedUser !== null && !isTargetSelf && !isTargetBootstrapAdmin;

  const currentSelectedPreset: UserFunctionPreset | null = selectedUser
    ? userToFunctionPreset(selectedUser.role, selectedUser.status)
    : null;
  const isDraftRestricted = draftPreset === 'blocked' || draftPreset === 'banned';

  const hasGovernanceChanges =
    selectedUser !== null &&
    currentSelectedPreset !== null &&
    (draftPreset !== currentSelectedPreset ||
      (isDraftRestricted &&
        draftReason.trim() !== (selectedUser.statusReason || '').trim()));

  const handleSaveGovernance = async () => {
    if (!selectedUser || !canEditSelectedGovernance || !hasGovernanceChanges) return;
    const { role: nextRole, status: nextStatus } = functionPresetToRoleStatus(draftPreset);
    setSaving(true);
    try {
      await updateUserGovernance({
        actor: user,
        actorName,
        actorRole,
        target: selectedUser,
        nextRole,
        nextStatus,
        reason: draftReason.trim(),
      });
      await Promise.all([loadData(), loadLogs()]);
      flash(
        'ok',
        `Função de ${selectedUser.displayName} atualizada para ${FUNCTION_PRESET_LABELS[draftPreset]}.`
      );
    } catch (err) {
      flash(
        'err',
        err instanceof Error
          ? err.message
          : 'Erro ao atualizar permissões no Firebase.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSendNotice = async () => {
    if (!selectedUser || !noticeMessage.trim()) return;
    setSendingNotice(true);
    try {
      await sendUserNotice({
        actor: user,
        actorName,
        actorRole,
        target: selectedUser,
        title: noticeTitle.trim() || 'Comunicado da moderação',
        message: noticeMessage.trim(),
      });
      setNoticeTitle('');
      setNoticeMessage('');
      await loadLogs();
      flash('ok', `Aviso enviado para ${selectedUser.displayName}.`);
    } catch (err) {
      flash(
        'err',
        err instanceof Error ? err.message : 'Falha ao enviar aviso.'
      );
    } finally {
      setSendingNotice(false);
    }
  };

  const handleDeleteProfile = async () => {
    if (!selectedUser || !canDeleteSelected) return;
    setDeleting(true);
    try {
      await deleteUserPublicProfile({
        actor: user,
        actorName,
        target: selectedUser,
        reason: draftReason.trim() || 'Remoção administrativa do perfil público.',
      });
      setConfirmDeleteUid(null);
      await Promise.all([loadData(), loadLogs()]);
      flash('ok', `Perfil público de ${selectedUser.displayName} removido.`);
    } catch (err) {
      flash(
        'err',
        err instanceof Error ? err.message : 'Falha ao remover perfil.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      exportedBy: `${actorName} (${ROLE_LABELS[actorRole]})`,
      totalUsers: users.length,
      users: users.map((u) => ({
        uid: u.uid,
        displayName: u.displayName,
        email: u.email,
        role: u.role,
        status: u.status,
        statusReason: u.statusReason,
        editsCount: u.editsCount,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wiki-desktop-usuarios-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('ok', 'Relatório JSON de usuários exportado.');
  };

  const handleCopyUid = (uid: string) => {
    void navigator.clipboard?.writeText(uid).then(() => {
      setCopiedUid(uid);
      window.setTimeout(() => setCopiedUid((c) => (c === uid ? null : c)), 1800);
    });
  };

  return (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900 dark:bg-[#0f1724] dark:text-slate-100">
      {/* Top Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-amber-600 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold tracking-tight">
              Administração & Burocracia
            </h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Usuários, extensões, bots e predefinições · Sessão como{' '}
              <span className={`font-medium ${roleTextClass(actorRole)}`}>
                {ROLE_LABELS[actorRole]}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            disabled={users.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exportar Usuários</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void loadData();
              void loadLogs();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading || logsLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid shrink-0 grid-cols-3 divide-x divide-y divide-slate-200 border-b border-slate-200 bg-slate-100/70 text-center sm:grid-cols-6 sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/50">
        <div className="px-2 py-2">
          <p className="font-mono-wiki text-sm font-semibold tabular-nums">
            {counts.total}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">Contas</p>
        </div>
        <div className="px-2 py-2">
          <p className="font-mono-wiki text-sm font-semibold text-amber-600 tabular-nums dark:text-amber-400">
            {counts.staff}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">Admins / Burocratas</p>
        </div>
        <div className="px-2 py-2">
          <p className="font-mono-wiki text-sm font-semibold text-red-700 tabular-nums dark:text-red-400">
            {counts.restricted}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">Bloq. / Banidos</p>
        </div>
        <div className="px-2 py-2">
          <p className="font-mono-wiki text-sm font-semibold text-sky-600 tabular-nums dark:text-sky-400">
            {counts.extensionsEnabled}/{extensions.length}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">Extensões</p>
        </div>
        <div className="px-2 py-2">
          <p className="font-mono-wiki text-sm font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
            {counts.botsActive}/{bots.length}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">Bots Ativos</p>
        </div>
        <div className="px-2 py-2">
          <p className="font-mono-wiki text-sm font-semibold text-indigo-600 tabular-nums dark:text-indigo-400">
            {counts.templatesTotal}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">Predefinições</p>
        </div>
      </div>

      {/* Tabs + Feedback */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white/80 px-4 pt-2 dark:border-slate-800 dark:bg-slate-900/40">
        <div
          role="tablist"
          aria-label="Seções de administração e burocracia"
          className="flex max-w-full gap-1 overflow-x-auto"
        >
          {[
            { id: 'users' as const, label: 'Usuários', icon: Users },
            {
              id: 'verification' as const,
              label:
                counts.pendingPatrol > 0
                  ? `Verificação (${counts.pendingPatrol})`
                  : 'Verificação',
              icon: ShieldCheck,
            },
            ...(isAdmin
              ? [
                  {
                    id: 'notifications' as const,
                    label:
                      notifCounts.unseen > 0
                        ? `Notificações (${notifCounts.unseen})`
                        : 'Notificações',
                    icon: Bell,
                  },
                ]
              : []),
            { id: 'extensions' as const, label: 'Extensões', icon: Puzzle },
            { id: 'bots' as const, label: 'Bots', icon: Bot },
            { id: 'templates' as const, label: 'Predefinições', icon: FileCode2 },
            { id: 'audit' as const, label: 'Logs de Auditoria', icon: History },
            { id: 'rbac' as const, label: 'Permissões (RBAC)', icon: KeyRound },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-t-lg border-x border-t px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-[#0f1724] dark:text-slate-100'
                    : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {feedback && (
          <p
            className={`mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium ${
              feedback.kind === 'ok'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {feedback.kind === 'ok' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            {feedback.text}
          </p>
        )}
      </div>

      {/* Main Content */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {tab === 'users' && (
          <div className="flex h-full flex-col lg:flex-row">
            {/* Left: Search & User Directory */}
            <div className="flex min-h-0 flex-1 flex-col border-b border-slate-200 lg:border-r lg:border-b-0 dark:border-slate-800">
              <div className="shrink-0 space-y-2 border-b border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/30">
                <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
                  <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filtrar por nome, e-mail ou UID..."
                    className="min-w-0 flex-1 bg-transparent text-xs focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['all', 'Todos'],
                      ['admin', 'Administradores'],
                      ['bureaucrat', 'Burocratas'],
                      ['editor', 'Editores'],
                      ['blocked', 'Bloqueados'],
                      ['banned', 'Banidos'],
                    ] as Array<[UserFilter, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilter(id)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        filter === id
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-600 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">
                {loading ? (
                  <div className="flex h-40 items-center justify-center gap-2 text-xs text-slate-500">
                    <RefreshCw className="h-4 w-4 animate-spin text-sky-500" />
                    Carregando contas cadastradas...
                  </div>
                ) : error ? (
                  <div className="p-6 text-center text-xs text-rose-600 dark:text-rose-400">
                    {error}
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Nenhum usuário encontrado com os filtros atuais.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100/95 text-[11px] font-medium text-slate-500 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-400">
                        <tr>
                          <th className="px-3.5 py-2">Usuário</th>
                          <th className="px-3 py-2">Função</th>
                          <th className="hidden px-3 py-2 sm:table-cell">Status</th>
                          <th className="px-3 py-2 text-right">Edições</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                        {filteredUsers.map((u) => {
                          const selected = u.uid === selectedUid;
                          const preset = userToFunctionPreset(u.role, u.status);
                          return (
                            <tr
                              key={u.uid}
                              onClick={() => setSelectedUid(u.uid)}
                              className={`cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-sky-500/10 dark:bg-sky-500/15'
                                  : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              <td className="px-3.5 py-2.5">
                                <div className="flex items-center gap-2.5">
                                  <UserAvatar
                                    uid={u.uid}
                                    fallbackUrl={u.photoURL}
                                    displayName={u.displayName}
                                    className="h-7 w-7 border border-slate-300 dark:border-slate-700"
                                    textClassName="text-[11px]"
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate font-medium">
                                      {u.displayName}
                                      {u.uid === user.uid && (
                                        <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                                          (você)
                                        </span>
                                      )}
                                    </p>
                                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                      {u.email}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className={`px-3 py-2.5 font-medium ${functionTextClass(preset)}`}>
                                {FUNCTION_PRESET_LABELS[preset]}
                              </td>
                              <td className="hidden px-3 py-2.5 sm:table-cell">
                                <span className={statusTextClass(u.status)}>
                                  {STATUS_LABELS[u.status]}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono-wiki text-slate-600 tabular-nums dark:text-slate-300">
                                {u.editsCount}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Selected User Governance Panel */}
            <aside className="flex w-full shrink-0 flex-col overflow-y-auto bg-white p-4 lg:w-96 dark:bg-slate-900/50">
              {!selectedUser ? (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Selecione um usuário para gerenciar.
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  {/* Profile Header */}
                  <div className="flex items-start gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800">
                    <UserAvatar
                      uid={selectedUser.uid}
                      fallbackUrl={selectedUser.photoURL}
                      displayName={selectedUser.displayName}
                      className="h-12 w-12 border border-slate-300 dark:border-slate-700"
                      textClassName="text-base"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold">
                        {selectedUser.displayName}
                      </h3>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {selectedUser.email}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5 font-mono-wiki text-[10px] text-slate-500">
                        <span className="truncate">{selectedUser.uid}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyUid(selectedUser.uid)}
                          title="Copiar UID"
                          className="shrink-0 rounded p-0.5 hover:bg-slate-200 dark:hover:bg-slate-800"
                        >
                          {copiedUid === selectedUser.uid ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Metadata */}
                  <dl className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                    <div>
                      <dt className="text-[10px] text-slate-500">Função atual</dt>
                      <dd
                        className={`font-semibold ${functionTextClass(
                          userToFunctionPreset(selectedUser.role, selectedUser.status)
                        )}`}
                      >
                        {
                          FUNCTION_PRESET_LABELS[
                            userToFunctionPreset(selectedUser.role, selectedUser.status)
                          ]
                        }
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-slate-500">Situação</dt>
                      <dd className={statusTextClass(selectedUser.status)}>
                        {STATUS_LABELS[selectedUser.status]}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-slate-500">Edições</dt>
                      <dd className="font-mono-wiki tabular-nums">{selectedUser.editsCount}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-slate-500">Páginas vigiadas</dt>
                      <dd className="font-mono-wiki tabular-nums">
                        {selectedUser.watchlistCount}
                      </dd>
                    </div>
                  </dl>

                  {selectedUser.bio && (
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {selectedUser.bio}
                    </p>
                  )}

                  {/* Lock Explanations */}
                  {isTargetSelf && (
                    <div className="flex items-start gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 p-2.5 text-[11px] text-sky-900 dark:text-sky-200">
                      <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
                      <span>
                        Por segurança, você não pode alterar a própria função, bloquear, banir ou excluir sua própria conta.
                      </span>
                    </div>
                  )}

                  {isTargetBootstrapAdmin && !isTargetSelf && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span>
                        A conta fundadora do Wiki Desktop é protegida contra rebaixamento, bloqueio ou banimento.
                      </span>
                    </div>
                  )}

                  {isTargetAdmin && !canManageAdmins && !isTargetBootstrapAdmin && !isTargetSelf && (
                    <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-900 dark:text-rose-200">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                      <span>
                        Somente o administrador principal pode alterar funções ou aplicar restrições a contas de Administrador.
                      </span>
                    </div>
                  )}

                  {/* Governance Controls */}
                  <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="font-semibold">Função e status da conta</p>

                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Função no Wiki Desktop (de Administrador até Banido)
                      </span>
                      <select
                        value={draftPreset}
                        disabled={!canEditSelectedGovernance}
                        onChange={(e) =>
                          setDraftPreset(e.target.value as UserFunctionPreset)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="admin" disabled={!canManageAdmins}>
                          Administrador{!canManageAdmins ? ' (somente admin principal)' : ''}
                        </option>
                        <option value="bureaucrat">Burocrata</option>
                        <option value="editor">Editor</option>
                        <option value="blocked">Bloqueado (impede edições)</option>
                        <option value="banned">Banido (suspende acesso)</option>
                      </select>
                    </label>

                    <div className="space-y-1">
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Atalho de status da conta
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          disabled={!canEditSelectedGovernance}
                          onClick={() =>
                            setDraftPreset(
                              draftPreset === 'blocked' || draftPreset === 'banned'
                                ? selectedUser.status === 'active'
                                  ? selectedUser.role
                                  : 'editor'
                                : draftPreset
                            )
                          }
                          className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium disabled:opacity-50 ${
                            !isDraftRestricted
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Ativo
                        </button>
                        <button
                          type="button"
                          disabled={!canEditSelectedGovernance}
                          onClick={() => setDraftPreset('blocked')}
                          className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium disabled:opacity-50 ${
                            draftPreset === 'blocked'
                              ? 'border-orange-500 bg-orange-500/15 text-orange-700 dark:text-orange-300'
                              : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          Bloqueado
                        </button>
                        <button
                          type="button"
                          disabled={!canEditSelectedGovernance}
                          onClick={() => setDraftPreset('banned')}
                          className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium disabled:opacity-50 ${
                            draftPreset === 'banned'
                              ? 'border-red-600 bg-red-600/15 text-red-700 dark:text-red-300'
                              : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Banido
                        </button>
                      </div>
                    </div>

                    {isDraftRestricted && (
                      <p className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-orange-900 dark:text-orange-200">
                        {draftPreset === 'banned'
                          ? 'Contas banidas perdem privilégios administrativos, não podem editar e recebem tela de suspensão ao acessar o site.'
                          : 'Contas bloqueadas perdem privilégios administrativos e ficam impedidas de criar, editar, votar ou comentar.'}
                      </p>
                    )}

                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Justificativa {isDraftRestricted ? '(motivo exibido e auditado)' : '(registrada em auditoria)'}
                      </span>
                      <textarea
                        rows={2}
                        maxLength={240}
                        disabled={!canEditSelectedGovernance}
                        value={draftReason}
                        onChange={(e) => setDraftReason(e.target.value)}
                        placeholder={
                          isDraftRestricted
                            ? 'Explique o motivo do bloqueio ou banimento...'
                            : 'Descreva o motivo da alteração de função...'
                        }
                        className="w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={
                        !canEditSelectedGovernance || !hasGovernanceChanges || saving
                      }
                      onClick={() => void handleSaveGovernance()}
                      className="w-full rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {saving ? 'Salvando alterações...' : 'Aplicar função'}
                    </button>
                  </div>

                  {/* Direct Notice */}
                  <div className="space-y-2.5 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <p className="font-semibold">Enviar aviso ao usuário</p>
                    <input
                      type="text"
                      maxLength={140}
                      value={noticeTitle}
                      onChange={(e) => setNoticeTitle(e.target.value)}
                      placeholder="Título (ex: Revisão editorial)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={noticeMessage}
                      onChange={(e) => setNoticeMessage(e.target.value)}
                      placeholder="Escreva a mensagem que aparecerá no sino de notificações..."
                      className="w-full resize-none rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      disabled={!noticeMessage.trim() || sendingNotice}
                      onClick={() => void handleSendNotice()}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-200 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {sendingNotice ? 'Enviando...' : 'Enviar notificação'}
                    </button>
                  </div>

                  {/* Admin-Only Delete Profile */}
                  {canDeleteSelected && (
                    <div className="space-y-2 rounded-xl border border-rose-500/30 bg-rose-500/5 p-3">
                      <p className="font-semibold text-rose-600 dark:text-rose-400">
                        Remoção de perfil (somente Admin)
                      </p>
                      {confirmDeleteUid === selectedUser.uid ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={deleting}
                            onClick={() => void handleDeleteProfile()}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {deleting ? 'Removendo...' : 'Confirmar remoção'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUid(null)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUid(selectedUser.uid)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remover perfil público
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </aside>
          </div>
        )}

        {tab === 'verification' && (
          <VerificationManagerPanel
            user={user}
            actorName={actorName}
            actorRole={actorRole}
            pages={allPages}
            recentChanges={recentChanges}
            onOpenPage={onOpenPage}
            onFlash={flash}
            onLogsChanged={loadLogs}
          />
        )}

        {tab === 'extensions' && (
          <ExtensionsManagerPanel
            user={user}
            actorName={actorName}
            actorRole={actorRole}
            extensions={extensions}
            onRefreshExtensions={onRefreshExtensions}
            onFlash={flash}
            onLogsChanged={loadLogs}
          />
        )}

        {tab === 'bots' && (
          <BotsManagerPanel
            user={user}
            actorName={actorName}
            actorRole={actorRole}
            bots={bots}
            pages={allPages}
            onFlash={flash}
            onLogsChanged={loadLogs}
          />
        )}

        {tab === 'templates' && (
          <TemplatesManagerPanel
            user={user}
            actorName={actorName}
            actorRole={actorRole}
            templates={templates}
            allPages={allPages}
            onFlash={flash}
            onLogsChanged={loadLogs}
            onUseTemplate={onUseTemplate}
          />
        )}

        {tab === 'audit' && (
          <div className="flex h-full flex-col">
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/30">
              {(
                [
                  ['all', 'Todos os eventos'],
                  ['role_change', 'Cargo'],
                  ['status_change', 'Status'],
                  ['notice_sent', 'Avisos'],
                  ['profile_delete', 'Remoções'],
                  ['extension_change', 'Extensões'],
                  ['bot_change', 'Bots'],
                  ['bot_run', 'Execuções'],
                  ['template_change', 'Predefinições'],
                  ['page_verify', 'Verificações'],
                  ['change_patrol', 'Patrulhas'],
                ] as Array<['all' | UserAuditAction, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAuditFilter(id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    auditFilter === id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
              <span className="ml-auto font-mono-wiki text-[11px] text-slate-500 tabular-nums">
                {filteredLogs.length} registros
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {logsLoading ? (
                <div className="flex h-40 items-center justify-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="h-4 w-4 animate-spin text-sky-500" />
                  Carregando logs imutáveis...
                </div>
              ) : filteredLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Nenhuma ação de gestão registrada ainda.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 border-b border-slate-200 bg-slate-100/95 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2">Data</th>
                        <th className="px-3 py-2">Ação</th>
                        <th className="px-3 py-2">Alvo</th>
                        <th className="px-3 py-2">Alteração</th>
                        <th className="px-3 py-2">Responsável</th>
                        <th className="px-4 py-2">Justificativa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                      {filteredLogs.map((log) => (
                        <tr
                          key={log.id}
                          className="hover:bg-slate-100/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-2.5 font-mono-wiki text-[11px] whitespace-nowrap text-slate-500 tabular-nums">
                            {formatTimestamp(log.createdAt)}
                          </td>
                          <td className="px-3 py-2.5 font-medium whitespace-nowrap">
                            {AUDIT_ACTION_LABELS[log.action] || log.action}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {log.targetName}
                          </td>
                          <td className="px-3 py-2.5 font-mono-wiki text-[11px] whitespace-nowrap text-slate-600 dark:text-slate-300">
                            {log.previousValue} → {log.newValue}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {log.actorName}{' '}
                            <span className={`text-[10px] ${roleTextClass(log.actorRole)}`}>
                              ({ROLE_LABELS[log.actorRole]})
                            </span>
                          </td>
                          <td className="max-w-[260px] truncate px-4 py-2.5 text-slate-600 dark:text-slate-300">
                            {log.reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'notifications' && isAdmin && (
          <div className="flex h-full flex-col">
            <div className="shrink-0 space-y-2.5 border-b border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Acompanhamento em tempo real das notificações enviadas aos usuários. Quando o destinatário pressiona{' '}
                  <strong>Visto</strong>, o status atualiza automaticamente aqui.
                </p>
                <div className="flex items-center gap-3 font-mono-wiki text-[11px] tabular-nums">
                  <span className="text-slate-600 dark:text-slate-300">
                    Total: <strong>{notifCounts.total}</strong>
                  </span>
                  <span className="text-amber-600 dark:text-amber-400">
                    Não vistas: <strong>{notifCounts.unseen}</strong>
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Vistas: <strong>{notifCounts.seen}</strong>
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
                  <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    type="search"
                    value={notifSearch}
                    onChange={(e) => setNotifSearch(e.target.value)}
                    placeholder="Filtrar por destinatário, título, mensagem ou origem..."
                    className="min-w-0 flex-1 bg-transparent text-xs focus:outline-none"
                  />
                </div>
                <div className="flex gap-1">
                  {(
                    [
                      ['all', 'Todas'],
                      ['unseen', 'Não vistas'],
                      ['seen', 'Vistas'],
                    ] as Array<[NotificationFilter, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setNotifFilter(id)}
                      className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        notifFilter === id
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-600 hover:bg-slate-200/80 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {notifLoading ? (
                <div className="flex h-40 items-center justify-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="h-4 w-4 animate-spin text-sky-500" />
                  Carregando notificações...
                </div>
              ) : notifError ? (
                <div className="p-6 text-center text-xs text-rose-600 dark:text-rose-400">
                  {notifError}
                </div>
              ) : filteredNotifications.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Nenhuma notificação encontrada com os filtros atuais.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-100/80 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5">Destinatário</th>
                        <th className="px-3 py-2.5">Notificação</th>
                        <th className="px-3 py-2.5">Origem</th>
                        <th className="px-3 py-2.5">Enviada em</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                      {filteredNotifications.map((n) => {
                        const recipient = userByUid.get(n.recipientId);
                        return (
                          <tr
                            key={n.id}
                            className={
                              n.read
                                ? 'bg-white/60 dark:bg-slate-900/20'
                                : 'bg-amber-500/5'
                            }
                          >
                            <td className="px-4 py-2.5 align-top whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <UserAvatar
                                  uid={n.recipientId}
                                  fallbackUrl={recipient?.photoURL}
                                  displayName={recipient?.displayName || 'Usuário'}
                                  className="h-6 w-6 shrink-0"
                                  textClassName="text-[10px]"
                                />
                                <div className="min-w-0">
                                  <p className="font-medium text-slate-900 dark:text-slate-100">
                                    {recipient?.displayName || 'Usuário'}
                                  </p>
                                  <p className="font-mono-wiki text-[10px] text-slate-400">
                                    {n.recipientId.slice(0, 12)}…
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="max-w-[340px] px-3 py-2.5 align-top">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                {n.title}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                                {n.message}
                              </p>
                              {n.pageId && onOpenPage && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPage(n.pageId, 'read')}
                                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  Abrir artigo
                                </button>
                              )}
                            </td>
                            <td className="px-3 py-2.5 align-top whitespace-nowrap text-slate-600 dark:text-slate-300">
                              {n.actorName}
                            </td>
                            <td className="px-3 py-2.5 align-top font-mono-wiki text-[11px] whitespace-nowrap text-slate-500">
                              {formatTimestamp(n.createdAt)}
                            </td>
                            <td className="px-4 py-2.5 align-top whitespace-nowrap">
                              {n.read ? (
                                <div className="inline-flex flex-col gap-0.5">
                                  <span className="inline-flex w-fit items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                    <Check className="h-3 w-3" />
                                    Visto
                                  </span>
                                  {n.readAt && (
                                    <span className="font-mono-wiki text-[10px] text-slate-500">
                                      {formatTimestamp(n.readAt)}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                  <Eye className="h-3 w-3" />
                                  Não visto
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'rbac' && (
          <div className="h-full space-y-4 overflow-y-auto p-5 text-xs">
            <p className="leading-relaxed text-slate-600 dark:text-slate-300">
              A hierarquia de permissões do Wiki Desktop segue o padrão colaborativo{' '}
              <strong>Editor → Burocrata → Administrador</strong>, com validação direta nas regras de segurança do Firebase Firestore e trilha de auditoria imutável em conformidade com LGPD, Marco Civil da Internet e RGPD.
            </p>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
              <table className="w-full border-collapse text-left">
                <thead className="border-b border-slate-200 bg-slate-100/80 text-[11px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Capacidade</th>
                    <th className="px-3 py-2.5 text-center text-sky-600 dark:text-sky-400">
                      Editor
                    </th>
                    <th className="px-3 py-2.5 text-center text-amber-600 dark:text-amber-400">
                      Burocrata
                    </th>
                    <th className="px-3 py-2.5 text-center text-rose-600 dark:text-rose-400">
                      Administrador
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {[
                    ['Ler, criar e editar páginas publicadas (exceto sistema:)', 'Sim', 'Sim', 'Sim'],
                    ['Criar, editar, mover e excluir páginas sistema:, protegidas ou arquivadas', 'Não', 'Sim', 'Sim'],
                    ['Acessar console Administração & Burocracia', 'Não', 'Sim', 'Sim'],
                    ['Consultar e-mails para auditoria e governança', 'Não', 'Sim', 'Sim'],
                    ['Alterar funções entre Burocrata, Editor, Bloqueado e Banido', 'Não', 'Sim', 'Sim'],
                    ['Conceder ou alterar contas com cargo Administrador', 'Não', 'Não', 'Sim (principal)'],
                    ['Reativar contas bloqueadas ou banidas (exceto própria / fundadora)', 'Não', 'Sim', 'Sim'],
                    ['Gerenciar extensões do sistema (.app, config.json e código)', 'Não', 'Sim', 'Sim'],
                    ['Criar, configurar e executar ciclos diagnósticos de bots', 'Não', 'Sim', 'Sim'],
                    ['Criar, editar e publicar predefinições globais ({{...}})', 'Não', 'Sim', 'Sim'],
                    ['Verificar páginas e patrulhar alterações recentes', 'Não', 'Sim', 'Sim'],
                    ['Enviar avisos e consultar Logs de Auditoria unificados', 'Não', 'Sim', 'Sim'],
                    ['Acompanhar status "Visto" das notificações dos usuários', 'Não', 'Não', 'Sim'],
                    ['Remover perfis públicos definitivamente', 'Não', 'Não', 'Sim (principal)'],
                  ].map(([label, ed, bu, ad]) => (
                    <tr key={label}>
                      <td className="px-4 py-2.5">{label}</td>
                      <td className="px-3 py-2.5 text-center font-medium text-slate-500">
                        {ed}
                      </td>
                      <td className="px-3 py-2.5 text-center font-medium text-slate-700 dark:text-slate-200">
                        {bu}
                      </td>
                      <td className="px-3 py-2.5 text-center font-medium text-slate-900 dark:text-white">
                        {ad}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
              <strong>Nota técnica de segurança:</strong> nenhuma escrita é permitida sem sessão Google verificada. <strong>Administradores</strong> e <strong>Burocratas</strong> gerenciam usuários (exceto cargo <code>admin</code>), páginas <code>sistema:</code>/protegidas/arquivadas, extensões, bots, predefinições, verificações e patrulhas com registro imutável em <code>userAuditLogs</code>. Auto-promoção de cargo e edição da própria função são bloqueadas no servidor; conceder/alterar <strong>Administrador</strong> e remover perfis públicos exigem o administrador principal (ou marcador em <code>/admins</code>). A conta fundadora permanece protegida mesmo perante burocratas e administradores promovidos.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
