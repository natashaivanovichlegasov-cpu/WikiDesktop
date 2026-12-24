import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  MessageSquare,
  Pencil,
  History,
  Code2,
  Bookmark,
  ThumbsUp,
  ThumbsDown,
  Lock,
  Archive,
  Save,
  Copy,
  Check,
  Trash2,
  RotateCcw,
  Eye,
  ArrowLeft,
  List,
  Link2,
  ChevronDown,
  ChevronUp,
  Search,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Shuffle,
  Printer,
  Download,
  CopyPlus,
  Flame,
  ArrowUp,
  FolderOpen,
  Share2,
  Columns2,
  AlignJustify,
  Filter,
  ArrowLeftRight,
} from 'lucide-react';
import type {
  PageDiscussion,
  PageRevision,
  PublicUser,
  WikiBot,
  WikiNamespace,
  WikiPage,
  WikiPageStatus,
  WikiTemplate,
} from '../types/wiki';
import {
  computeLineDiff,
  extractWikiLinks,
  NAMESPACE_LABELS,
  parseWikiDocument,
  STATUS_LABELS,
} from '../lib/wikitext';
import { BLUEPRINT_LIMITS, parseCsvList, slugify, truncate } from '../lib/validation';
import { ASSETS } from '../lib/assets';
import {
  addDiscussionComment,
  castWikiVote,
  createWikiPage,
  deleteDiscussionComment,
  deleteWikiPage,
  fetchPageRevisions,
  getUserVoteOnPage,
  incrementPageView,
  isVerifiedLoggedInUser,
  subscribePageDiscussions,
  updateWikiPage,
} from '../services/wikiService';
import {
  getPageVerificationState,
  setPageVerification,
} from '../services/verificationService';
import { WikiRenderer } from './WikiRenderer';
import { RichWikiEditor } from './RichWikiEditor';
import { WikiCategoryPicker } from './WikiCategoryPicker';
import { SpamAlertModal } from './SpamAlertModal';
import {
  appendPossibleSpamTag,
  prependPossibleSpamNotice,
  runSpamBotsCheck,
  toSpamFlagPayload,
  type SpamScanReport,
} from '../lib/spamCheck';
import {
  getWikiCategoryBadgeClass,
  getWikiCategoryExplorerPath,
  isAdminOnlyWikiCategory,
  sanitizeWikiCategories,
} from '../lib/wikiCategories';

import {
  buildSideBySideRows,
  buildWikiShareUrl,
  computeDiffStats,
  copyTextSafely,
  filterDiffLinesWithContext,
  formatDiffShareSummary,
  formatUnifiedPatch,
  type DiffViewMode,
} from '../lib/wikiDiff';

interface WikiBrowserWindowProps {
  user: User;
  publicUser?: PublicUser | null;
  isAdmin: boolean;
  canVerify?: boolean;
  page: WikiPage | undefined;
  allPages: WikiPage[];
  templates?: WikiTemplate[];
  bots?: WikiBot[];
  watchlistIds: string[];
  initialTab?: 'read' | 'talk' | 'edit' | 'history' | 'source';
  initialDiffRev?: number;
  initialDiffBase?: number;
  navSignal?: number;
  onNavigatePage: (pageId: string) => void;
  onNavigateSlug: (slugOrTitle: string) => void;
  onToggleWatchlist: (pageId: string) => void;
  onCreateMissingPage: (slugOrTitle: string) => void;
  onPageDeleted: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onOpenExplorerPath?: (path: string) => void;
}

type WikiTab = 'read' | 'talk' | 'edit' | 'history' | 'source';

export function WikiBrowserWindow({
  user,
  publicUser,
  isAdmin,
  canVerify = false,
  page,
  allPages,
  templates = [],
  bots = [],
  watchlistIds,
  initialTab = 'read',
  initialDiffRev,
  initialDiffBase,
  navSignal,
  onNavigatePage,
  onNavigateSlug,
  onToggleWatchlist,
  onCreateMissingPage,
  onPageDeleted,
  onDirtyChange,
  onOpenExplorerPath,
}: WikiBrowserWindowProps) {
  const [tab, setTab] = useState<WikiTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [tocOpen, setTocOpen] = useState(true);
  const [userVote, setUserVote] = useState<-1 | 0 | 1>(0);
  const [votingBusy, setVotingBusy] = useState(false);
  const [verifyingBusy, setVerifyingBusy] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [railActivityTab, setRailActivityTab] = useState<'recent' | 'popular'>('recent');

  // Talk state
  const [discussions, setDiscussions] = useState<PageDiscussion[]>([]);
  const [talkTopic, setTalkTopic] = useState('');
  const [talkBody, setTalkBody] = useState('');
  const [talkBusy, setTalkBusy] = useState(false);

  // History & diff state
  const [revisions, setRevisions] = useState<PageRevision[]>([]);
  const [selectedRevId, setSelectedRevId] = useState<string | null>(null);
  const [compareBaseRevId, setCompareBaseRevId] = useState<string | null>(null);
  const [diffViewMode, setDiffViewMode] = useState<DiffViewMode>('unified');
  const [diffOnlyChanges, setDiffOnlyChanges] = useState(false);
  const [diffCopiedKey, setDiffCopiedKey] = useState<string | null>(null);
  const [loadingRevs, setLoadingRevs] = useState(false);

  // Editor state
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editNamespace, setEditNamespace] = useState<WikiNamespace>('artigo');
  const [editContent, setEditContent] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editCategoriesList, setEditCategoriesList] = useState<string[]>([]);
  const [editStatus, setEditStatus] = useState<WikiPageStatus>('published');
  const [editInfoboxOpen, setEditInfoboxOpen] = useState(false);
  const [editInfoboxTitle, setEditInfoboxTitle] = useState('');
  const [editInfoboxType, setEditInfoboxType] = useState('');
  const [editInfoboxStatus, setEditInfoboxStatus] = useState('');
  const [editInfoboxOrigin, setEditInfoboxOrigin] = useState('');
  const [editInfoboxEra, setEditInfoboxEra] = useState('');
  const [editInfoboxCode, setEditInfoboxCode] = useState('');
  const [editInfoboxBanner, setEditInfoboxBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingSpamReport, setPendingSpamReport] = useState<SpamScanReport | null>(null);

  const viewedIdsRef = useRef<Set<string>>(new Set());
  const articleScrollRef = useRef<HTMLDivElement | null>(null);
  const editBaselineRef = useRef<string>('');
  const [dirtySuspendedForSave, setDirtySuspendedForSave] = useState(false);

  const pageId = page?.id;
  const pageStatus = page?.status;

  const makeEditSnapshot = (vals: {
    title: string;
    subtitle: string;
    namespace: WikiNamespace;
    content: string;
    tags: string;
    categories: string;
    status: WikiPageStatus;
    infoboxTitle: string;
    infoboxType: string;
    infoboxStatus: string;
    infoboxOrigin: string;
    infoboxEra: string;
    infoboxCode: string;
    infoboxBanner: string;
  }) => JSON.stringify(vals);

  // Reset state when page changes
  useEffect(() => {
    setImgFailed(false);
    setConfirmDelete(false);
    setFeedback(null);
    setPendingSpamReport(null);
    setDirtySuspendedForSave(false);
    if (!page) {
      editBaselineRef.current = '';
      onDirtyChange?.(false);
      return;
    }
    const tagsStr = page.tags.join(', ');
    const catsList = sanitizeWikiCategories(page.categories);
    const catsStr = catsList.join(', ');
    setEditTitle(page.title);
    setEditSubtitle(page.subtitle);
    setEditNamespace(page.namespace);
    setEditContent(page.content);
    setEditSummary('');
    setEditTags(tagsStr);
    setEditCategoriesList(catsList);
    setEditStatus(page.status);
    setEditInfoboxTitle(page.infoboxTitle);
    setEditInfoboxType(page.infoboxType);
    setEditInfoboxStatus(page.infoboxStatus);
    setEditInfoboxOrigin(page.infoboxOrigin);
    setEditInfoboxEra(page.infoboxEra);
    setEditInfoboxCode(page.infoboxCode);
    setEditInfoboxBanner(page.infoboxBanner);
    editBaselineRef.current = makeEditSnapshot({
      title: page.title,
      subtitle: page.subtitle,
      namespace: page.namespace,
      content: page.content,
      tags: tagsStr,
      categories: catsStr,
      status: page.status,
      infoboxTitle: page.infoboxTitle,
      infoboxType: page.infoboxType,
      infoboxStatus: page.infoboxStatus,
      infoboxOrigin: page.infoboxOrigin,
      infoboxEra: page.infoboxEra,
      infoboxCode: page.infoboxCode,
      infoboxBanner: page.infoboxBanner,
    });
    onDirtyChange?.(false);

    if (
      page.status !== 'draft' &&
      !viewedIdsRef.current.has(page.id)
    ) {
      viewedIdsRef.current.add(page.id);
      void incrementPageView(page);
    }
  }, [page?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Notify parent when editor has unsaved changes
  const isEditDirty =
    Boolean(page && editBaselineRef.current) &&
    !dirtySuspendedForSave &&
    makeEditSnapshot({
      title: editTitle,
      subtitle: editSubtitle,
      namespace: editNamespace,
      content: editContent,
      tags: editTags,
      categories: editCategoriesList.join(', '),
      status: editStatus,
      infoboxTitle: editInfoboxTitle,
      infoboxType: editInfoboxType,
      infoboxStatus: editInfoboxStatus,
      infoboxOrigin: editInfoboxOrigin,
      infoboxEra: editInfoboxEra,
      infoboxCode: editInfoboxCode,
      infoboxBanner: editInfoboxBanner,
    }) !== editBaselineRef.current;

  useEffect(() => {
    onDirtyChange?.(isEditDirty);
  }, [isEditDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  // Load user's vote for this page
  useEffect(() => {
    if (!pageId || !user.uid) {
      setUserVote(0);
      return;
    }
    let active = true;
    void getUserVoteOnPage(pageId, user.uid).then((v) => {
      if (active) setUserVote(v);
    });
    return () => {
      active = false;
    };
  }, [pageId, user.uid]);

  // Subscribe to discussions only when viewing Talk tab
  useEffect(() => {
    if (!pageId || tab !== 'talk' || pageStatus === 'draft') {
      return;
    }
    const unsub = subscribePageDiscussions(pageId, setDiscussions);
    return unsub;
  }, [pageId, tab, pageStatus]);

  // Sync active tab when parent requests navigation (e.g. deep links or File Explorer shortcuts)
  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab, pageId, navSignal]);

  // Load revisions when viewing History tab
  useEffect(() => {
    if (!pageId || tab !== 'history') return;
    let active = true;
    setLoadingRevs(true);
    void fetchPageRevisions(pageId)
      .then((list) => {
        if (!active) return;
        setRevisions(list);
        const requestedTarget =
          typeof initialDiffRev === 'number'
            ? list.find((r) => r.revisionNumber === initialDiffRev)
            : undefined;
        const target = requestedTarget ?? list[0] ?? null;
        setSelectedRevId(target?.id ?? null);

        if (!target) {
          setCompareBaseRevId(null);
          return;
        }
        if (initialDiffBase === 0) {
          setCompareBaseRevId('__empty__');
        } else if (typeof initialDiffBase === 'number') {
          const requestedBase = list.find((r) => r.revisionNumber === initialDiffBase);
          if (requestedBase) {
            setCompareBaseRevId(requestedBase.id);
          } else {
            const fallbackPrev = list.find(
              (r) => r.revisionNumber === target.revisionNumber - 1
            );
            setCompareBaseRevId(fallbackPrev?.id ?? '__empty__');
          }
        } else {
          const prev = list.find((r) => r.revisionNumber === target.revisionNumber - 1);
          setCompareBaseRevId(prev?.id ?? '__empty__');
        }
      })
      .finally(() => {
        if (active) setLoadingRevs(false);
      });
    return () => {
      active = false;
    };
  }, [pageId, tab, page?.revisionCount, initialDiffRev, initialDiffBase, navSignal]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback((cur) => (cur === msg ? null : cur)), 3200);
  };

  const parsedDoc = useMemo(
    () => parseWikiDocument(page?.content || ''),
    [page?.content]
  );

  // Dynamic Backlinks (Wikidot / MediaWiki WhatLinksHere)
  const backlinks = useMemo(() => {
    if (!page) return [];
    const targetSlug = page.slug.toLowerCase();
    const targetTitle = page.title.toLowerCase();
    const shortSlug = targetSlug.includes(':') ? targetSlug.split(':')[1] : targetSlug;
    return allPages.filter((candidate) => {
      if (candidate.id === page.id) return false;
      const out = extractWikiLinks(candidate.content);
      return out.some(
        (lnk) =>
          lnk === targetSlug ||
          lnk === targetTitle ||
          lnk === shortSlug ||
          lnk.endsWith(`:${shortSlug}`)
      );
    });
  }, [page, allPages]);

  const recentPages = useMemo(() => {
    const getMs = (ts?: { toMillis?: () => number; toDate?: () => Date } | null) => {
      if (!ts) return 0;
      if (typeof ts.toMillis === 'function') return ts.toMillis();
      if (typeof ts.toDate === 'function') return ts.toDate().getTime();
      return 0;
    };
    return [...allPages]
      .filter((p) => p.status !== 'draft')
      .sort((a, b) => getMs(b.updatedAt) - getMs(a.updatedAt))
      .slice(0, 6);
  }, [allPages]);

  const popularPages = useMemo(
    () =>
      [...allPages]
        .filter((p) => p.status !== 'draft')
        .sort((a, b) => b.viewsCount - a.viewsCount)
        .slice(0, 6),
    [allPages]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allPages.slice(0, 6);
    return allPages
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)) ||
          p.categories.some((c) => c.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [searchQuery, allPages]);

  const isLoggedInEditor = isVerifiedLoggedInUser(user);
  const accountStatus = publicUser?.status ?? 'active';
  const isAccountRestricted = accountStatus !== 'active';

  const canEdit = Boolean(
    page &&
      isLoggedInEditor &&
      !isAccountRestricted &&
      (isAdmin ||
        page.status === 'published' ||
        (page.status === 'draft' && page.authorId === user.uid))
  );

  const canDelete = Boolean(
    page &&
      isLoggedInEditor &&
      !isAccountRestricted &&
      (isAdmin || (page.status === 'draft' && page.authorId === user.uid))
  );

  const isWatched = Boolean(page && watchlistIds.includes(page.id));

  if (!page) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <BookOpen className="h-10 w-10 text-slate-400" />
        <div>
          <h3 className="text-base font-semibold">Página não encontrada</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            O verbete selecionado pode ter sido removido ou ainda está sendo sincronizado.
          </p>
        </div>
        {allPages[0] && (
          <button
            type="button"
            onClick={() => onNavigatePage(allPages[0].id)}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Ir para {allPages[0].title}
          </button>
        )}
      </div>
    );
  }

  const executeSaveEdit = async (ignoredSpamReport: SpamScanReport | null) => {
    if (!canEdit || !editTitle.trim()) return;
    const sanitizedNextCats = sanitizeWikiCategories(editCategoriesList);
    const rawTags = parseCsvList(editTags, 10);
    const finalTags = ignoredSpamReport ? appendPossibleSpamTag(rawTags) : rawTags;
    const finalContent = ignoredSpamReport
      ? prependPossibleSpamNotice(editContent, ignoredSpamReport)
      : editContent;
    const baseSummary = editSummary.trim() || 'Revisão editorial';
    const finalSummary = ignoredSpamReport
      ? truncate(`${baseSummary} (alerta de possível spam ignorado)`, BLUEPRINT_LIMITS.summaryMax)
      : baseSummary;

    setSaving(true);
    try {
      await updateWikiPage(
        user,
        page,
        {
          namespace: editNamespace,
          title: editTitle.trim(),
          subtitle: editSubtitle.trim(),
          summary: finalSummary,
          content: finalContent,
          infoboxTitle: editInfoboxTitle.trim(),
          infoboxType: editInfoboxType.trim(),
          infoboxStatus: editInfoboxStatus.trim(),
          infoboxOrigin: editInfoboxOrigin.trim(),
          infoboxEra: editInfoboxEra.trim(),
          infoboxCode: editInfoboxCode.trim(),
          infoboxBanner: editInfoboxBanner.trim(),
          tags: finalTags,
          categories: sanitizedNextCats,
          status:
            isAdmin || (page.status === 'draft' && editStatus === 'published')
              ? editStatus
              : page.status,
        },
        editStatus !== page.status ? 'status' : 'edit',
        ignoredSpamReport ? toSpamFlagPayload(ignoredSpamReport) : undefined
      );
      editBaselineRef.current = makeEditSnapshot({
        title: editTitle,
        subtitle: editSubtitle,
        namespace: editNamespace,
        content: finalContent,
        tags: finalTags.join(', '),
        categories: sanitizeWikiCategories(editCategoriesList).join(', '),
        status: editStatus,
        infoboxTitle: editInfoboxTitle,
        infoboxType: editInfoboxType,
        infoboxStatus: editInfoboxStatus,
        infoboxOrigin: editInfoboxOrigin,
        infoboxEra: editInfoboxEra,
        infoboxCode: editInfoboxCode,
        infoboxBanner: editInfoboxBanner,
      });
      setPendingSpamReport(null);
      setDirtySuspendedForSave(true);
      onDirtyChange?.(false);
      setEditSummary('');
      setTab('read');
      showToast(
        ignoredSpamReport
          ? 'Revisão publicada com aviso {{PossivelSpam}}. Administração, burocratas e você foram notificados.'
          : 'Revisão publicada com sucesso.'
      );
      window.setTimeout(() => setDirtySuspendedForSave(false), 300);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!canEdit || !editTitle.trim()) return;
    const sanitizedNextCats = sanitizeWikiCategories(editCategoriesList);
    if (!canVerify) {
      const existingLower = new Set(
        (page.categories ?? []).map((c) => c.toLowerCase())
      );
      const unauthorizedAdded = sanitizedNextCats.filter(
        (c) => isAdminOnlyWikiCategory(c) && !existingLower.has(c.toLowerCase())
      );
      if (unauthorizedAdded.length > 0) {
        showToast(
          'Categorias exclusivas da administração só podem ser atribuídas por Administradores ou Burocratas.'
        );
        return;
      }
    }
    const spamReport = runSpamBotsCheck({
      title: editTitle.trim(),
      subtitle: editSubtitle.trim(),
      summary: editSummary.trim(),
      content: editContent,
      tags: parseCsvList(editTags, 10),
      existingPages: allPages,
      currentPageId: page.id,
      activeBots: bots,
    });
    if (spamReport.hasIssues) {
      setPendingSpamReport(spamReport);
      return;
    }
    await executeSaveEdit(null);
  };

  const handleRestoreRevision = async (rev: PageRevision) => {
    if (!canEdit) return;
    setSaving(true);
    try {
      await updateWikiPage(
        user,
        page,
        {
          namespace: page.namespace,
          title: rev.title,
          subtitle: page.subtitle,
          summary: `Restauração da revisão #${rev.revisionNumber}`,
          content: rev.content,
          infoboxTitle: page.infoboxTitle,
          infoboxType: page.infoboxType,
          infoboxStatus: page.infoboxStatus,
          infoboxOrigin: page.infoboxOrigin,
          infoboxEra: page.infoboxEra,
          infoboxCode: page.infoboxCode,
          infoboxBanner: page.infoboxBanner,
          tags: page.tags,
          categories: page.categories,
          status: page.status,
        },
        'edit'
      );
      setTab('read');
      showToast(`Revisão #${rev.revisionNumber} restaurada.`);
    } finally {
      setSaving(false);
    }
  };

  const handleVote = async (value: -1 | 1) => {
    if (votingBusy || page.status === 'draft' || page.status === 'archived') return;
    setVotingBusy(true);
    try {
      const next = await castWikiVote(user, page, userVote, value);
      setUserVote(next);
    } finally {
      setVotingBusy(false);
    }
  };

  const handleToggleLock = async () => {
    if (!isAdmin) return;
    const nextStatus: WikiPageStatus =
      page.status === 'protected' ? 'published' : 'protected';
    await updateWikiPage(
      user,
      page,
      {
        namespace: page.namespace,
        title: page.title,
        subtitle: page.subtitle,
        summary:
          nextStatus === 'protected'
            ? 'Página protegida pela administração'
            : 'Proteção da página removida',
        content: page.content,
        infoboxTitle: page.infoboxTitle,
        infoboxType: page.infoboxType,
        infoboxStatus: page.infoboxStatus,
        infoboxOrigin: page.infoboxOrigin,
        infoboxEra: page.infoboxEra,
        infoboxCode: page.infoboxCode,
        infoboxBanner: page.infoboxBanner,
        tags: page.tags,
        categories: page.categories,
        status: nextStatus,
      },
      'status'
    );
    showToast(
      nextStatus === 'protected'
        ? 'Página marcada como protegida.'
        : 'Página aberta novamente para edição.'
    );
  };

  const handleAddDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!talkBody.trim()) return;
    setTalkBusy(true);
    try {
      await addDiscussionComment(
        user,
        page,
        talkTopic.trim() || 'Observação editorial',
        talkBody.trim()
      );
      setTalkTopic('');
      setTalkBody('');
      showToast('Comentário publicado na discussão.');
    } finally {
      setTalkBusy(false);
    }
  };

  const handleCopySource = async () => {
    try {
      await navigator.clipboard.writeText(page.content);
      setCopiedSource(true);
      window.setTimeout(() => setCopiedSource(false), 1800);
    } catch {
      showToast('Não foi possível copiar automaticamente.');
    }
  };

  const handleDeletePage = async () => {
    if (!canDelete) return;
    await deleteWikiPage(page.id);
    onPageDeleted();
  };

  const handleRandomPage = () => {
    const candidates = allPages.filter((p) => p.id !== page.id && p.status !== 'draft');
    if (candidates.length === 0) {
      showToast('Nenhuma outra página publicada disponível.');
      return;
    }
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    onNavigatePage(picked.id);
  };

  const handleCopyWikiLink = async () => {
    const ok = await copyTextSafely(`[[${page.slug}|${page.title}]]`);
    showToast(
      ok
        ? 'Link interno [[slug|título]] copiado.'
        : 'Não foi possível copiar automaticamente.'
    );
  };

  const handleCopyPageShareLink = async () => {
    const url = buildWikiShareUrl(page.id, tab === 'read' ? undefined : { tab });
    const ok = await copyTextSafely(url);
    showToast(
      ok
        ? 'Link compartilhável da página copiado.'
        : 'Não foi possível copiar automaticamente.'
    );
  };

  const flashDiffCopied = (key: string, msg: string) => {
    setDiffCopiedKey(key);
    showToast(msg);
    window.setTimeout(
      () => setDiffCopiedKey((cur) => (cur === key ? null : cur)),
      2000
    );
  };

  const handleDownloadSource = () => {
    const safeName = page.slug.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'pagina';
    const blob = new Blob([page.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.wikitext`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exportado como ${safeName}.wikitext`);
  };

  const handleCloneToDraft = async () => {
    if (!isLoggedInEditor || isAccountRestricted) return;
    setSaving(true);
    try {
      const rand = Math.random().toString(36).slice(2, 6);
      const baseSlug = page.slug.includes(':') ? page.slug.split(':')[1] : page.slug;
      const newPageId = await createWikiPage(user, {
        slugInput: slugify(`rascunho:copia-${baseSlug}-${rand}`),
        namespace: 'rascunho',
        title: truncate(`${page.title} (Cópia)`, BLUEPRINT_LIMITS.titleMax),
        subtitle: page.subtitle,
        summary: truncate(`Clonado de ${page.slug}`, BLUEPRINT_LIMITS.summaryMax),
        content: page.content,
        infoboxTitle: page.infoboxTitle,
        infoboxType: page.infoboxType,
        infoboxStatus: page.infoboxStatus,
        infoboxOrigin: page.infoboxOrigin,
        infoboxEra: page.infoboxEra,
        infoboxCode: '',
        infoboxBanner: page.infoboxBanner,
        tags: page.tags,
        categories: page.categories,
        status: 'draft',
      });
      showToast('Cópia criada em rascunho.');
      onNavigatePage(newPageId);
    } catch {
      showToast('Não foi possível clonar a página agora.');
    } finally {
      setSaving(false);
    }
  };

  const formatTimestamp = (ts?: { toDate?: () => Date } | null) => {
    if (!ts || typeof ts.toDate !== 'function') return 'agora';
    return ts.toDate().toLocaleString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const selectedRev = revisions.find((r) => r.id === selectedRevId) ?? revisions[0];
  const prevRev = selectedRev
    ? revisions.find((r) => r.revisionNumber === selectedRev.revisionNumber - 1)
    : undefined;
  const baseRev =
    compareBaseRevId === '__empty__'
      ? undefined
      : compareBaseRevId
      ? revisions.find((r) => r.id === compareBaseRevId) ?? prevRev
      : prevRev;
  const baseRevLabel = baseRev ? `#${baseRev.revisionNumber}` : 'versão inicial';
  const targetRevLabel = selectedRev ? `#${selectedRev.revisionNumber}` : '';
  const diffLines =
    tab === 'history' && selectedRev
      ? computeLineDiff(baseRev?.content || '', selectedRev.content)
      : [];
  const diffStats = computeDiffStats(diffLines);
  const filteredUnifiedItems =
    tab === 'history' && selectedRev
      ? diffOnlyChanges
        ? filterDiffLinesWithContext(diffLines, 2)
        : diffLines.map((line) => ({ kind: 'line' as const, line }))
      : [];
  const sideBySideRows =
    tab === 'history' && selectedRev
      ? buildSideBySideRows(diffLines, diffOnlyChanges, 2)
      : [];
  const isDiffTruncated =
    tab === 'history' && selectedRev
      ? (baseRev?.content || '').split('\n').length > 250 ||
        selectedRev.content.split('\n').length > 250
      : false;

  const handleSelectRevision = (rev: PageRevision) => {
    setSelectedRevId(rev.id);
    const immediatePrev = revisions.find(
      (r) => r.revisionNumber === rev.revisionNumber - 1
    );
    setCompareBaseRevId(immediatePrev?.id ?? '__empty__');
  };

  const handleSwapDiffRevisions = () => {
    if (!selectedRev || !baseRev) return;
    setSelectedRevId(baseRev.id);
    setCompareBaseRevId(selectedRev.id);
  };

  const buildCurrentDiffShareUrl = (target?: PageRevision, base?: PageRevision) => {
    if (!target) return buildWikiShareUrl(page.id, { tab: 'history' });
    return buildWikiShareUrl(page.id, {
      tab: 'history',
      diffRev: target.revisionNumber,
      baseRev: base ? base.revisionNumber : 0,
    });
  };

  const handleCopyDiffLink = async (target?: PageRevision, base?: PageRevision, key = 'link') => {
    const t = target ?? selectedRev;
    const b = base !== undefined ? base : baseRev;
    const url = buildCurrentDiffShareUrl(t, b);
    const ok = await copyTextSafely(url);
    if (ok) {
      flashDiffCopied(
        key,
        t
          ? `Link do diff #${t.revisionNumber} copiado.`
          : 'Link do histórico copiado.'
      );
    } else {
      showToast('Não foi possível copiar automaticamente.');
    }
  };

  const handleCopyDiffSummary = async () => {
    if (!selectedRev) return;
    const shareUrl = buildCurrentDiffShareUrl(selectedRev, baseRev);
    const text = formatDiffShareSummary({
      title: page.title,
      slug: page.slug,
      baseLabel: baseRevLabel,
      targetLabel: targetRevLabel,
      authorName: selectedRev.editorName,
      summary: selectedRev.summary,
      added: diffStats.added,
      removed: diffStats.removed,
      shareUrl,
    });
    const ok = await copyTextSafely(text);
    if (ok) {
      flashDiffCopied('summary', 'Resumo compartilhável do diff copiado.');
    } else {
      showToast('Não foi possível copiar automaticamente.');
    }
  };

  const handleCopyUnifiedPatch = async () => {
    if (!selectedRev) return;
    const patch = formatUnifiedPatch(page.slug, baseRevLabel, targetRevLabel, diffLines);
    const ok = await copyTextSafely(patch);
    if (ok) {
      flashDiffCopied('patch', 'Patch .diff copiado para a área de transferência.');
    } else {
      showToast('Não foi possível copiar automaticamente.');
    }
  };

  const handleDownloadPatch = () => {
    if (!selectedRev) return;
    const patch = formatUnifiedPatch(page.slug, baseRevLabel, targetRevLabel, diffLines);
    const safeName = page.slug.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'pagina';
    const baseTag = baseRev ? `r${baseRev.revisionNumber}` : 'r0';
    const targetTag = `r${selectedRev.revisionNumber}`;
    const filename = `${safeName}-${baseTag}-para-${targetTag}.diff`;
    const blob = new Blob([patch], { type: 'text/x-diff;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exportado como ${filename}`);
  };

  const hasInfobox = Boolean(
    page.infoboxTitle ||
      page.infoboxType ||
      page.infoboxStatus ||
      page.infoboxOrigin ||
      page.infoboxEra ||
      page.infoboxCode ||
      page.infoboxBanner
  );

  const tabBtn = (id: WikiTab, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
        tab === id
          ? 'border-sky-600 text-sky-700 dark:border-sky-400 dark:text-sky-300'
          : 'border-transparent text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <div className="flex h-full flex-col">
      {/* Address / Search Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/70">
        <div
          title="Wiki Desktop — Logotipo"
          className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-300/80 bg-white p-0.5 shadow-xs dark:border-slate-700"
        >
          <img
            src={ASSETS.coreEmblem}
            alt="Logotipo da Wiki"
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono-wiki text-[11px] text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/70 dark:text-slate-300">
          <span className="shrink-0 text-slate-400">wiki://</span>
          <span className="truncate font-medium text-slate-900 dark:text-white">
            {page.slug}
          </span>
        </div>

        <div className="relative w-52 sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar verbete ou tag..."
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-2.5 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/70 dark:text-slate-100"
          />
          {searchOpen && (
            <div className="absolute top-full right-0 left-0 z-50 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
              {searchResults.length === 0 ? (
                <button
                  type="button"
                  onMouseDown={() => onCreateMissingPage(searchQuery.trim())}
                  className="w-full px-3 py-2 text-left text-xs text-sky-600 hover:bg-slate-50 dark:text-sky-400 dark:hover:bg-slate-800"
                >
                  Criar página "{searchQuery.trim()}"
                </button>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onMouseDown={() => {
                      onNavigatePage(res.id);
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="flex w-full flex-col px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <span className="truncate text-xs font-medium text-slate-900 dark:text-white">
                      {res.title}
                    </span>
                    <span className="truncate font-mono-wiki text-[10px] text-slate-500 dark:text-slate-400">
                      {res.slug}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* MediaWiki Tabs + Wikidot Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-950/40">
        <nav className="flex items-center overflow-x-auto" aria-label="Abas do verbete">
          {tabBtn('read', 'Artigo', <BookOpen className="h-3.5 w-3.5" />)}
          {page.status !== 'draft' &&
            tabBtn('talk', 'Discussão', <MessageSquare className="h-3.5 w-3.5" />)}
          {canEdit && tabBtn('edit', 'Editar', <Pencil className="h-3.5 w-3.5" />)}
          {tabBtn('history', 'Histórico', <History className="h-3.5 w-3.5" />)}
          {tabBtn('source', 'Código-fonte', <Code2 className="h-3.5 w-3.5" />)}
        </nav>

        <div className="flex shrink-0 items-center gap-1 py-1">
          {page.status !== 'draft' && page.status !== 'archived' && (
            <div
              className="mr-1 inline-flex items-center rounded-md border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
              title="Avaliação Wikidot"
            >
              <button
                type="button"
                disabled={votingBusy || !isLoggedInEditor || isAccountRestricted}
                onClick={() => void handleVote(1)}
                aria-label="Votar positivo"
                className={`p-1.5 transition-colors ${
                  userVote === 1
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400'
                }`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[26px] text-center font-mono-wiki text-xs font-semibold tabular-nums">
                {page.rating > 0 ? `+${page.rating}` : page.rating}
              </span>
              <button
                type="button"
                disabled={votingBusy || !isLoggedInEditor || isAccountRestricted}
                onClick={() => void handleVote(-1)}
                aria-label="Votar negativo"
                className={`p-1.5 transition-colors ${
                  userVote === -1
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400'
                }`}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onToggleWatchlist(page.id)}
            title={isWatched ? 'Remover da lista de vigias' : 'Vigiar alterações'}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors ${
              isWatched
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
          </button>

          {canVerify && page.status !== 'draft' && (() => {
            const vState = getPageVerificationState(page);
            const actorRole: 'admin' | 'bureaucrat' =
              publicUser?.role === 'bureaucrat'
                ? 'bureaucrat'
                : isAdmin
                ? 'admin'
                : 'bureaucrat';
            return (
              <button
                type="button"
                disabled={verifyingBusy}
                onClick={() => {
                  setVerifyingBusy(true);
                  void setPageVerification({
                    actor: user,
                    actorName: publicUser?.displayName || user.displayName || 'Gestor',
                    actorRole,
                    page,
                    verified: vState !== 'verified',
                    note:
                      vState !== 'verified'
                        ? 'Verificado diretamente na leitura do artigo.'
                        : '',
                  })
                    .then(() => {
                      setFeedback(
                        vState !== 'verified'
                          ? 'Página marcada como verificada.'
                          : 'Verificação revogada.'
                      );
                      window.setTimeout(() => setFeedback(null), 2600);
                    })
                    .catch((err) => {
                      setFeedback(
                        err instanceof Error
                          ? err.message
                          : 'Erro ao atualizar verificação.'
                      );
                    })
                    .finally(() => setVerifyingBusy(false));
                }}
                title={
                  vState === 'verified'
                    ? 'Revogar verificação da página'
                    : vState === 'modified'
                    ? 'Reverificar página após edições recentes'
                    : 'Marcar página como verificada pela curadoria'
                }
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors disabled:opacity-50 ${
                  vState === 'verified'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : vState === 'modified'
                    ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300'
                    : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                {vState === 'verified' ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : vState === 'modified' ? (
                  <ShieldAlert className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
                <span className="hidden xl:inline">
                  {vState === 'verified'
                    ? 'Verificada'
                    : vState === 'modified'
                    ? 'Reverificar'
                    : 'Verificar'}
                </span>
              </button>
            );
          })()}

          {isAdmin && page.status !== 'draft' && (
            <button
              type="button"
              onClick={() => void handleToggleLock()}
              title={
                page.status === 'protected'
                  ? 'Desproteger página'
                  : 'Proteger página contra edições comuns'
              }
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors ${
                page.status === 'protected'
                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="border-b border-emerald-500/25 bg-emerald-500/10 px-4 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Main Content Area */}
      <div
        ref={articleScrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-5 py-6 md:px-8"
      >
        {tab === 'read' && (
          <div className="mx-auto flex max-w-6xl flex-col gap-8 lg:flex-row lg:items-start">
            <article data-ctx-page-id={page.id} className="min-w-0 flex-1">
              {/* Quiet Unboxed Metadata */}
              <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                {onOpenExplorerPath ? (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenExplorerPath(
                        `indice/namespaces/${encodeURIComponent(page.namespace)}`
                      )
                    }
                    title={`Abrir pasta ${page.namespace}: no Navegador de Arquivos`}
                    className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline dark:text-sky-300"
                  >
                    <FolderOpen className="h-3 w-3 text-amber-500" />
                    {NAMESPACE_LABELS[page.namespace] || page.namespace}
                  </button>
                ) : (
                  <span>{NAMESPACE_LABELS[page.namespace] || page.namespace}</span>
                )}
                <span aria-hidden="true">·</span>
                <span>{STATUS_LABELS[page.status] || page.status}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Revisão {page.revisionCount}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Eye className="h-3 w-3" />
                  {page.viewsCount}
                </span>
                <span aria-hidden="true">·</span>
                <span>Por {page.lastEditorName}</span>
                {page.status !== 'draft' && (() => {
                  const vState = getPageVerificationState(page);
                  if (vState === 'verified') {
                    return (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          title={`${page.verifiedByName ? `Verificada por ${page.verifiedByName}` : 'Página verificada'}${page.verificationNote ? ` — ${page.verificationNote}` : ''}`}
                          className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400"
                        >
                          <ShieldCheck className="h-3 w-3" />
                          Verificada
                        </span>
                      </>
                    );
                  }
                  if (vState === 'modified') {
                    return (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          title="Esta página recebeu edições após a última verificação editorial."
                          className="inline-flex items-center gap-1 font-medium text-orange-600 dark:text-orange-400"
                        >
                          <ShieldAlert className="h-3 w-3" />
                          Alterada após verificação
                        </span>
                      </>
                    );
                  }
                  return null;
                })()}
              </div>

              <h1
                className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                {page.title}
              </h1>
              {page.subtitle && (
                <p className="mt-2 max-w-[68ch] text-base leading-relaxed text-slate-600 dark:text-slate-300">
                  {page.subtitle}
                </p>
              )}

              <hr className="my-5 border-slate-200 dark:border-slate-800" />

              {/* Auto-generated MediaWiki Table of Contents */}
              {parsedDoc.toc.length > 0 && (
                <div className="mb-6 max-w-sm rounded-xl border border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/50">
                  <button
                    type="button"
                    onClick={() => setTocOpen((o) => !o)}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <List className="h-3.5 w-3.5" />
                      Índice
                    </span>
                    {tocOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  {tocOpen && (
                    <ol className="space-y-1 border-t border-slate-200/80 px-3.5 py-2.5 text-xs dark:border-slate-800">
                      {parsedDoc.toc.map((h, i) => (
                        <li
                          key={h.id}
                          className={h.level === 3 ? 'pl-4' : ''}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              const el = document.getElementById(h.id);
                              el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className="text-left text-sky-700 hover:underline dark:text-sky-300"
                          >
                            <span className="mr-1.5 font-mono-wiki text-slate-400 tabular-nums">
                              {i + 1}.
                            </span>
                            {h.text}
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              <WikiRenderer
                source={page.content}
                allPages={allPages}
                currentPage={page}
                onNavigateSlug={onNavigateSlug}
                onOpenTalk={page.status !== 'draft' ? () => setTab('talk') : undefined}
              />

              {/* Categories & Tags Footer (Clickable into OS File Browser) */}
              <footer className="mt-10 space-y-2.5 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-1.5">
                  <strong className="mr-1 font-semibold text-slate-700 dark:text-slate-300">
                    Categorias:
                  </strong>
                  {page.categories.length > 0 ? (
                    page.categories.map((cat) => {
                      const adminOnlyCat = isAdminOnlyWikiCategory(cat);
                      const canOpenCat =
                        Boolean(onOpenExplorerPath) && (!adminOnlyCat || canVerify);
                      const badgeIcon = adminOnlyCat ? (
                        <ShieldAlert className="h-3 w-3 shrink-0" />
                      ) : (
                        <FolderOpen className="h-3 w-3 opacity-80" />
                      );
                      return canOpenCat ? (
                        <button
                          key={cat}
                          type="button"
                          onClick={() =>
                            onOpenExplorerPath!(getWikiCategoryExplorerPath(cat))
                          }
                          title={
                            adminOnlyCat
                              ? `Categoria exclusiva da administração: "${cat}"`
                              : `Abrir categoria "${cat}" no Navegador de Arquivos`
                          }
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-85 ${getWikiCategoryBadgeClass(cat)}`}
                        >
                          {badgeIcon}
                          {cat}
                        </button>
                      ) : (
                        <span
                          key={cat}
                          title={
                            adminOnlyCat
                              ? 'Categoria exclusiva da administração'
                              : undefined
                          }
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${getWikiCategoryBadgeClass(cat)}`}
                        >
                          {adminOnlyCat ? (
                            <ShieldAlert className="h-3 w-3 shrink-0" />
                          ) : null}
                          {cat}
                        </span>
                      );
                    })
                  ) : onOpenExplorerPath ? (
                    <button
                      type="button"
                      onClick={() => onOpenExplorerPath('indice/sem-categoria')}
                      className="text-sky-700 hover:underline dark:text-sky-300"
                    >
                      Sem categoria (abrir pasta)
                    </button>
                  ) : (
                    <span>Sem categoria</span>
                  )}
                </div>
                {page.tags.length > 0 && (
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <strong className="font-semibold text-slate-700 dark:text-slate-300">
                      Tags:
                    </strong>
                    {page.tags.map((t) =>
                      onOpenExplorerPath ? (
                        <button
                          key={t}
                          type="button"
                          onClick={() =>
                            onOpenExplorerPath(`indice/tags/${encodeURIComponent(t)}`)
                          }
                          title={`Abrir tag #${t} no Navegador de Arquivos`}
                          className="text-sky-700 hover:underline dark:text-sky-300"
                        >
                          #{t}
                        </button>
                      ) : (
                        <span key={t}>#{t}</span>
                      )
                    )}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p>
                    Última revisão em{' '}
                    <span className="tabular-nums">{formatTimestamp(page.updatedAt)}</span> por{' '}
                    {page.lastEditorName}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      articleScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-900/30"
                  >
                    <ArrowUp className="h-3 w-3" />
                    Voltar ao topo
                  </button>
                </div>
              </footer>
            </article>

            {/* Right Rail: Fandom Infobox + Wikidot Backlinks */}
            <aside className="w-full shrink-0 space-y-4 lg:w-72">
              {hasInfobox && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-900/75">
                  <div className="border-b border-slate-200 bg-slate-100 px-4 py-2.5 text-center text-sm font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white">
                    {page.infoboxTitle || page.title}
                  </div>
                  {page.infoboxBanner && !imgFailed ? (
                    <div className="relative h-40 w-full overflow-hidden border-b border-slate-200 bg-slate-950 dark:border-slate-800">
                      <img
                        src={page.infoboxBanner}
                        alt={page.infoboxTitle || page.title}
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : page.infoboxBanner ? (
                    <div className="flex h-28 items-center justify-center border-b border-slate-200 bg-slate-100 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/80">
                      <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-slate-300 bg-white p-1.5 shadow-sm">
                        <img
                          src={ASSETS.coreEmblem}
                          alt="Logotipo da Wiki"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain"
                        />
                      </div>
                    </div>
                  ) : null}

                  <dl className="divide-y divide-slate-200/80 text-xs dark:divide-slate-800">
                    {page.infoboxCode && (
                      <div className="flex justify-between gap-2 px-3.5 py-2">
                        <dt className="text-slate-500 dark:text-slate-400">Código</dt>
                        <dd className="font-mono-wiki font-medium text-slate-900 tabular-nums dark:text-slate-100">
                          {page.infoboxCode}
                        </dd>
                      </div>
                    )}
                    {page.infoboxType && (
                      <div className="flex justify-between gap-2 px-3.5 py-2">
                        <dt className="text-slate-500 dark:text-slate-400">Tipo</dt>
                        <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                          {page.infoboxType}
                        </dd>
                      </div>
                    )}
                    {page.infoboxStatus && (
                      <div className="flex justify-between gap-2 px-3.5 py-2">
                        <dt className="text-slate-500 dark:text-slate-400">Situação</dt>
                        <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                          {page.infoboxStatus}
                        </dd>
                      </div>
                    )}
                    {page.infoboxOrigin && (
                      <div className="flex justify-between gap-2 px-3.5 py-2">
                        <dt className="text-slate-500 dark:text-slate-400">Origem</dt>
                        <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                          {page.infoboxOrigin}
                        </dd>
                      </div>
                    )}
                    {page.infoboxEra && (
                      <div className="flex justify-between gap-2 px-3.5 py-2">
                        <dt className="text-slate-500 dark:text-slate-400">Época</dt>
                        <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                          {page.infoboxEra}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-2 px-3.5 py-2">
                      <dt className="text-slate-500 dark:text-slate-400">Autor inicial</dt>
                      <dd className="truncate text-right font-medium text-slate-900 dark:text-slate-100">
                        {page.authorName}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {/* Backlinks Panel (MediaWiki WhatLinksHere / Wikidot Backlinks) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Link2 className="h-3.5 w-3.5 text-sky-500" />
                  Páginas que apontam para cá
                </h3>
                {backlinks.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhum verbete referencia esta página ainda.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {backlinks.map((b) => (
                      <li key={b.id}>
                        <button
                          type="button"
                          data-ctx-page-id={b.id}
                          onClick={() => onNavigatePage(b.id)}
                          className="text-left text-sky-700 hover:underline dark:text-sky-300"
                        >
                          {b.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Wikidot Page Tools */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                <h3 className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Ferramentas Wikidot
                </h3>
                <div className="grid grid-cols-1 gap-1 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleCopyPageShareLink()}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-700 transition-colors hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Share2 className="h-3.5 w-3.5 text-indigo-500" />
                    Compartilhar página
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyWikiLink()}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-700 transition-colors hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Link2 className="h-3.5 w-3.5 text-sky-500" />
                    Copiar [[wikilink]]
                  </button>
                  <button
                    type="button"
                    onClick={handleRandomPage}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-700 transition-colors hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Shuffle className="h-3.5 w-3.5 text-indigo-500" />
                    Página aleatória
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSource}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-700 transition-colors hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-500" />
                    Exportar .wikitext
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-700 transition-colors hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Printer className="h-3.5 w-3.5 text-slate-500" />
                    Imprimir página
                  </button>
                  {onOpenExplorerPath && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenExplorerPath(
                          page.categories[0]
                            ? getWikiCategoryExplorerPath(page.categories[0])
                            : 'indice/todas'
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-700 transition-colors hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <FolderOpen className="h-3.5 w-3.5 text-amber-500" />
                      Ver no Navegador de Arquivos
                    </button>
                  )}
                  {isLoggedInEditor && !isAccountRestricted && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleCloneToDraft()}
                      className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-slate-700 transition-colors hover:bg-slate-200/70 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <CopyPlus className="h-3.5 w-3.5 text-amber-500" />
                      Clonar para rascunho
                    </button>
                  )}
                </div>
              </div>

              {/* WikiWiki MenuBar: Recentes & Populares */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-100/80 text-[11px] font-semibold dark:border-slate-800 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setRailActivityTab('recent')}
                    className={`inline-flex items-center justify-center gap-1 py-2 transition-colors ${
                      railActivityTab === 'recent'
                        ? 'border-b-2 border-sky-600 bg-white text-sky-700 dark:border-sky-400 dark:bg-slate-950/60 dark:text-sky-300'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Clock className="h-3 w-3" />
                    Recentes
                  </button>
                  <button
                    type="button"
                    onClick={() => setRailActivityTab('popular')}
                    className={`inline-flex items-center justify-center gap-1 py-2 transition-colors ${
                      railActivityTab === 'popular'
                        ? 'border-b-2 border-amber-500 bg-white text-amber-700 dark:border-amber-400 dark:bg-slate-950/60 dark:text-amber-300'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Flame className="h-3 w-3" />
                    Populares
                  </button>
                </div>
                <ul className="divide-y divide-slate-200/70 px-3 py-1.5 text-xs dark:divide-slate-800">
                  {(railActivityTab === 'recent' ? recentPages : popularPages).map((item) => (
                    <li
                      key={`rail-${railActivityTab}-${item.id}`}
                      className="flex items-center justify-between gap-2 py-1.5"
                    >
                      <button
                        type="button"
                        data-ctx-page-id={item.id}
                        onClick={() => onNavigatePage(item.id)}
                        className="min-w-0 truncate text-left text-sky-700 hover:underline dark:text-sky-300"
                      >
                        {item.title}
                      </button>
                      <span className="shrink-0 font-mono-wiki text-[10px] text-slate-400 tabular-nums">
                        {railActivityTab === 'recent'
                          ? item.updatedAt && typeof item.updatedAt.toDate === 'function'
                            ? item.updatedAt.toDate().toLocaleDateString('pt-BR', {
                                day: '2-digit',
                                month: '2-digit',
                              })
                            : 'hoje'
                          : `${item.viewsCount}v`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {canDelete && (
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Excluir página
                    </button>
                  ) : (
                    <div className="space-y-2 text-center">
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Confirmar exclusão permanente?
                      </p>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-medium dark:border-slate-700"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePage()}
                          className="flex-1 rounded-lg bg-rose-600 px-2 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </aside>
          </div>
        )}

        {tab === 'talk' && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-950 dark:text-white">
                Discussão: {page.title}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Debata fontes, revisões e sugestões estruturais antes de alterar seções centrais.
              </p>
            </div>

            {!isLoggedInEditor || isAccountRestricted ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
                {accountStatus === 'banned'
                  ? 'Sua conta está banida e impedida de editar ou comentar no Wiki Desktop.'
                  : accountStatus === 'blocked'
                  ? 'Sua conta está temporariamente bloqueada para edições e comentários.'
                  : 'Apenas usuários conectados com conta Google verificada podem publicar comentários.'}
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleAddDiscussion(e)}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <input
                  type="text"
                  value={talkTopic}
                  onChange={(e) => setTalkTopic(e.target.value)}
                  placeholder="Assunto / tópico"
                  maxLength={140}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <textarea
                  value={talkBody}
                  onChange={(e) => setTalkBody(e.target.value)}
                  placeholder="Escreva sua observação ou proposta editorial..."
                  rows={4}
                  maxLength={4000}
                  required
                  className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={talkBusy || !talkBody.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-500 disabled:opacity-60"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {talkBusy ? 'Enviando...' : 'Publicar comentário'}
                  </button>
                </div>
              </form>
            )}

            {discussions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Nenhuma discussão registrada para esta página ainda.
              </div>
            ) : (
              <ul className="space-y-3">
                {discussions.map((c) => (
                  <li
                    key={c.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {c.topic}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {c.authorName} · {formatTimestamp(c.createdAt)}
                        </p>
                      </div>
                      {(c.authorId === user.uid || isAdmin) && (
                        <button
                          type="button"
                          title="Excluir comentário"
                          onClick={() => void deleteDiscussionComment(page.id, c.id)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      {c.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === 'edit' && canEdit && (
          <div className="mx-auto max-w-6xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-950 dark:text-white">
                  Editando: {page.title}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving || !editTitle.trim()}
                  onClick={() => void handleSaveEdit()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-500 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Salvando...' : 'Salvar revisão'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Título do verbete"
                maxLength={160}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-sky-500 focus:outline-none md:col-span-2 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <select
                value={editNamespace}
                onChange={(e) => setEditNamespace(e.target.value as WikiNamespace)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {Object.entries(NAMESPACE_LABELS).map(([ns, lbl]) => (
                  <option key={ns} value={ns}>
                    {ns}: ({lbl})
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={editSubtitle}
              onChange={(e) => setEditSubtitle(e.target.value)}
              placeholder="Subtítulo curto ou resumo de abertura"
              maxLength={240}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />

            <RichWikiEditor
              value={editContent}
              onChange={setEditContent}
              allPages={allPages}
              templates={templates}
              onNavigateSlug={onNavigateSlug}
              minHeightClass="min-h-[380px]"
              defaultViewMode="split"
            />

            {/* Infobox Metadata Collapsible */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditInfoboxOpen((o) => !o)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <span>Campos do Infobox Lateral (estilo Fandom)</span>
                {editInfoboxOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {editInfoboxOpen && (
                <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800">
                  <input
                    value={editInfoboxTitle}
                    onChange={(e) => setEditInfoboxTitle(e.target.value)}
                    placeholder="Título do Infobox"
                    maxLength={100}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    value={editInfoboxCode}
                    onChange={(e) => setEditInfoboxCode(e.target.value)}
                    placeholder="Código (ex: WZZM-015)"
                    maxLength={40}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    value={editInfoboxType}
                    onChange={(e) => setEditInfoboxType(e.target.value)}
                    placeholder="Tipo / Classificação"
                    maxLength={60}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    value={editInfoboxStatus}
                    onChange={(e) => setEditInfoboxStatus(e.target.value)}
                    placeholder="Situação (ex: Ativo)"
                    maxLength={60}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    value={editInfoboxOrigin}
                    onChange={(e) => setEditInfoboxOrigin(e.target.value)}
                    placeholder="Origem / Fonte"
                    maxLength={120}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    value={editInfoboxEra}
                    onChange={(e) => setEditInfoboxEra(e.target.value)}
                    placeholder="Época / Período"
                    maxLength={80}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <input
                    value={editInfoboxBanner}
                    onChange={(e) => setEditInfoboxBanner(e.target.value)}
                    placeholder="URL da imagem de capa (https://... ou vazio)"
                    maxLength={240}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs sm:col-span-2 lg:col-span-3 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              )}
            </div>

            <WikiCategoryPicker
              value={editCategoriesList}
              onChange={setEditCategoriesList}
              allPages={allPages}
              label="Categorias Wiki (pastas no Navegador)"
              compact
              canManageAdmin={canVerify}
            />

            <input
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
              placeholder="Tags separadas por vírgula (máx. 10)"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                placeholder="Resumo da edição (ex: Atualizou linha do tempo e links)"
                maxLength={500}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              {(isAdmin || page.status === 'draft') && (
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as WikiPageStatus)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="published">Publicado</option>
                  <option value="draft">Rascunho</option>
                  {isAdmin && <option value="protected">Protegido</option>}
                  {isAdmin && <option value="archived">Arquivado</option>}
                </select>
              )}
              <button
                type="button"
                onClick={() => setTab('read')}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium dark:border-slate-700"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-950 dark:text-white">
                    Histórico de Revisões
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Selecione uma revisão ou compare qualquer par de versões.
                  </p>
                </div>
                <span className="shrink-0 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono-wiki text-[11px] text-slate-600 tabular-nums dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  {revisions.length} rev.
                </span>
              </div>

              {loadingRevs ? (
                <p className="py-6 text-xs text-slate-500">Carregando revisões...</p>
              ) : revisions.length === 0 ? (
                <p className="py-6 text-xs text-slate-500">Nenhuma revisão encontrada.</p>
              ) : (
                <ul className="max-h-[540px] space-y-2 overflow-y-auto pt-2 pr-1">
                  {revisions.map((rev) => {
                    const isTarget = selectedRev?.id === rev.id;
                    const isBase = baseRev?.id === rev.id;
                    const revPrev = revisions.find(
                      (r) => r.revisionNumber === rev.revisionNumber - 1
                    );
                    const rowKey = `rev-link-${rev.id}`;
                    return (
                      <li
                        key={rev.id}
                        className={`rounded-xl border transition-colors ${
                          isTarget
                            ? 'border-sky-500/70 bg-sky-500/10'
                            : isBase
                            ? 'border-amber-500/50 bg-amber-500/5'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900/60'
                        }`}
                      >
                        <div className="flex items-start gap-2 p-3">
                          <button
                            type="button"
                            onClick={() => handleSelectRevision(rev)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-semibold">
                              <span className="inline-flex items-center gap-1.5 font-mono-wiki tabular-nums">
                                Revisão #{rev.revisionNumber}
                                {isTarget && (
                                  <span className="rounded bg-sky-600 px-1 py-0.5 font-sans text-[10px] font-medium text-white">
                                    Para
                                  </span>
                                )}
                                {isBase && !isTarget && (
                                  <span className="rounded bg-amber-500/20 px-1 py-0.5 font-sans text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                    De
                                  </span>
                                )}
                              </span>
                              <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                {formatTimestamp(rev.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-xs text-slate-700 dark:text-slate-300">
                              {rev.summary}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              Por {rev.editorName}
                            </p>
                          </button>
                          <button
                            type="button"
                            title={`Copiar link do diff da revisão #${rev.revisionNumber}`}
                            onClick={() => void handleCopyDiffLink(rev, revPrev, rowKey)}
                            className="shrink-0 rounded-lg border border-transparent p-1.5 text-slate-500 transition-colors hover:border-slate-300 hover:bg-white hover:text-sky-600 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-900 dark:hover:text-sky-300"
                          >
                            {diffCopiedKey === rowKey ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Share2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="space-y-3 lg:col-span-8">
              {selectedRev && (
                <>
                  {/* Comparison Header & Selectors */}
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                          Comparando{' '}
                          <span className="font-mono-wiki">{baseRevLabel}</span> →{' '}
                          <span className="font-mono-wiki">{targetRevLabel}</span>
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {selectedRev.summary} · por {selectedRev.editorName}
                        </p>
                      </div>
                      {canEdit && selectedRev.revisionNumber !== page.revisionCount && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleRestoreRevision(selectedRev)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-60"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Restaurar #{selectedRev.revisionNumber}
                        </button>
                      )}
                    </div>

                    {/* Compare Base / Target Dropdowns + Stats */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <span className="font-medium">De:</span>
                        <select
                          aria-label="Revisão base"
                          value={baseRev ? baseRev.id : '__empty__'}
                          onChange={(e) => setCompareBaseRevId(e.target.value)}
                          className="max-w-[180px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          <option value="__empty__">(versão inicial vazia)</option>
                          {revisions.map((r) => (
                            <option key={r.id} value={r.id}>
                              #{r.revisionNumber} — {r.editorName}
                            </option>
                          ))}
                        </select>
                      </label>

                      {baseRev && (
                        <button
                          type="button"
                          title="Inverter revisões comparadas"
                          onClick={handleSwapDiffRevisions}
                          className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <span className="font-medium">Para:</span>
                        <select
                          aria-label="Revisão alvo"
                          value={selectedRev.id}
                          onChange={(e) => setSelectedRevId(e.target.value)}
                          className="max-w-[180px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          {revisions.map((r) => (
                            <option key={r.id} value={r.id}>
                              #{r.revisionNumber} — {r.editorName}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="ml-auto flex flex-wrap items-center gap-1.5 font-mono-wiki text-[11px] tabular-nums">
                        <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                          +{diffStats.added}
                        </span>
                        <span className="rounded-md bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                          -{diffStats.removed}
                        </span>
                        <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          {diffStats.equal} iguais
                        </span>
                      </div>
                    </div>

                    {/* View Modes & Share Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950">
                          <button
                            type="button"
                            onClick={() => setDiffViewMode('unified')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              diffViewMode === 'unified'
                                ? 'bg-sky-600 text-white'
                                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                            }`}
                          >
                            <AlignJustify className="h-3 w-3" />
                            Unificado
                          </button>
                          <button
                            type="button"
                            onClick={() => setDiffViewMode('split')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              diffViewMode === 'split'
                                ? 'bg-sky-600 text-white'
                                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Columns2 className="h-3 w-3" />
                            Lado a lado
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setDiffOnlyChanges((v) => !v)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            diffOnlyChanges
                              ? 'border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Filter className="h-3 w-3" />
                          Somente alterações
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyDiffLink(selectedRev, baseRev, 'link')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {diffCopiedKey === 'link' ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Link2 className="h-3 w-3 text-sky-500" />
                          )}
                          Copiar link do diff
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyDiffSummary()}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {diffCopiedKey === 'summary' ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Share2 className="h-3 w-3 text-indigo-500" />
                          )}
                          Copiar resumo
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyUnifiedPatch()}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {diffCopiedKey === 'patch' ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          Copiar .diff
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadPatch}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Download className="h-3 w-3 text-emerald-500" />
                          Baixar .diff
                        </button>
                      </div>
                    </div>
                  </div>

                  {isDiffTruncated && (
                    <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
                      Aviso: uma das revisões possui mais de 250 linhas; a visualização exibe as primeiras 250 linhas de cada versão.
                    </p>
                  )}

                  {/* Diff Content */}
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 font-mono-wiki text-xs dark:border-slate-800">
                    {diffStats.added === 0 && diffStats.removed === 0 ? (
                      <div className="px-4 py-8 text-center font-sans text-xs text-slate-400">
                        Nenhuma diferença encontrada entre {baseRevLabel} e {targetRevLabel}.
                      </div>
                    ) : diffViewMode === 'unified' ? (
                      <div className="max-h-[480px] overflow-auto">
                        {filteredUnifiedItems.map((item, i) => {
                          if (item.kind === 'ellipsis') {
                            return (
                              <div
                                key={`ell-${i}`}
                                className="border-y border-slate-800/80 bg-slate-900/90 px-3 py-1 text-center font-sans text-[11px] text-slate-500"
                              >
                                ··· {item.skippedCount} linha(s) inalterada(s) oculta(s) ···
                              </div>
                            );
                          }
                          const line = item.line!;
                          return (
                            <div
                              key={i}
                              className={`flex gap-3 px-3 py-0.5 ${
                                line.kind === 'added'
                                  ? 'bg-emerald-500/15 text-emerald-200'
                                  : line.kind === 'removed'
                                  ? 'bg-rose-500/15 text-rose-200'
                                  : 'text-slate-300'
                              }`}
                            >
                              <span className="w-7 shrink-0 select-none text-right text-slate-500 tabular-nums">
                                {line.oldLine ?? ''}
                              </span>
                              <span className="w-7 shrink-0 select-none text-right text-slate-500 tabular-nums">
                                {line.newLine ?? ''}
                              </span>
                              <span className="w-3 shrink-0 select-none">
                                {line.kind === 'added'
                                  ? '+'
                                  : line.kind === 'removed'
                                  ? '-'
                                  : ' '}
                              </span>
                              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                                {line.text || ' '}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="max-h-[480px] overflow-auto">
                        <div className="sticky top-0 z-10 grid grid-cols-2 border-b border-slate-800 bg-slate-900 text-[11px] font-sans font-semibold text-slate-400">
                          <div className="border-r border-slate-800 px-3 py-1.5">
                            Base ({baseRevLabel})
                          </div>
                          <div className="px-3 py-1.5">
                            Alvo ({targetRevLabel})
                          </div>
                        </div>
                        {sideBySideRows.map((row, idx) => {
                          if (row.kind === 'ellipsis') {
                            return (
                              <div
                                key={`sell-${idx}`}
                                className="border-y border-slate-800/80 bg-slate-900/90 px-3 py-1 text-center font-sans text-[11px] text-slate-500"
                              >
                                ··· {row.skippedCount} linha(s) inalterada(s) oculta(s) ···
                              </div>
                            );
                          }
                          return (
                            <div
                              key={idx}
                              className="grid grid-cols-2 border-b border-slate-900/80"
                            >
                              <div
                                className={`flex min-w-0 gap-2 border-r border-slate-800/80 px-2.5 py-0.5 ${
                                  row.left?.kind === 'removed'
                                    ? 'bg-rose-500/15 text-rose-200'
                                    : row.left
                                    ? 'text-slate-300'
                                    : 'bg-slate-900/40 text-slate-700'
                                }`}
                              >
                                <span className="w-7 shrink-0 select-none text-right text-slate-500 tabular-nums">
                                  {row.left?.lineNumber ?? ''}
                                </span>
                                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                                  {row.left ? row.left.text || ' ' : ' '}
                                </span>
                              </div>
                              <div
                                className={`flex min-w-0 gap-2 px-2.5 py-0.5 ${
                                  row.right?.kind === 'added'
                                    ? 'bg-emerald-500/15 text-emerald-200'
                                    : row.right
                                    ? 'text-slate-300'
                                    : 'bg-slate-900/40 text-slate-700'
                                }`}
                              >
                                <span className="w-7 shrink-0 select-none text-right text-slate-500 tabular-nums">
                                  {row.right?.lineNumber ?? ''}
                                </span>
                                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                                  {row.right ? row.right.text || ' ' : ' '}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'source' && (
          <div className="mx-auto max-w-4xl space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-950 dark:text-white">
                  Código-fonte Wikitext
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Slug: <span className="font-mono-wiki">{page.slug}</span> ·{' '}
                  {page.content.length} caracteres
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopySource()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {copiedSource ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar wikitext
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono-wiki text-xs leading-relaxed text-slate-200 dark:border-slate-800">
              <code>{page.content}</code>
            </pre>
            {page.status === 'archived' && (
              <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Archive className="h-3.5 w-3.5" />
                Esta página está arquivada para preservação histórica.
              </p>
            )}
          </div>
        )}
      </div>
      {pendingSpamReport && (
        <SpamAlertModal
          open={Boolean(pendingSpamReport)}
          actionLabel="editar"
          pageTitle={editTitle.trim() || page.title}
          report={pendingSpamReport}
          busy={saving}
          onCancel={() => setPendingSpamReport(null)}
          onIgnoreAndProceed={() => void executeSaveEdit(pendingSpamReport)}
        />
      )}
    </div>
  );
}
