import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Highlighter,
  Superscript,
  Subscript,
  Palette,
  Heading2,
  Heading3,
  Heading4,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Code,
  FileCode2,
  Link2,
  ExternalLink,
  Image as ImageIcon,
  Table2,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Minus,
  Undo2,
  Redo2,
  Info,
  AlertTriangle,
  Lightbulb,
  BookMarked,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  SplitSquareHorizontal,
  Eye,
  Edit3,
  RemoveFormatting,
  Maximize2,
  Minimize2,
  Omega,
  BookmarkPlus,
  LayoutTemplate,
  Layers,
  Tag,
  FolderTree,
  FilePlus2,
  FileWarning,
  ArrowRight,
  Square,
  Clock,
  Flame,
  MessageSquare,
  Upload,
  Download,
  Loader2,
  AlertCircle,
  CheckCircle2,
  FileJson,
  AtSign,
} from 'lucide-react';
import { extractWikiLinks, extractWikiReferences, isSafeImageSrc, isSafeUrl } from '../lib/wikitext';
import { isAdminTemplate } from '../services/governanceService';
import { useWikiImages } from '../contexts/WikiImagesContext';
import { formatByteSize, WAZZIMA_PAINT_JSON_SCHEMA } from '../lib/paintProject';
import {
  ARTICLE_IMAGE_MAX_JSON_BYTES,
  ARTICLE_IMAGE_ONE_MB_BYTES,
  downloadArticleImageJson,
  encodeImageFileToArticleJson,
  type EncodedArticleImageResult,
} from '../lib/articleImageJson';
import { saveWikiImageAsset } from '../services/wikiImagesService';
import {
  collectAvailableImageCategories,
  DEFAULT_IMAGE_CATEGORY_ID,
  formatDescriptionWithImageCategory,
  getAssetCategory,
  getAssetCleanDescription,
  getImageCategoryBadgeClass,
  getImageCategoryLabel,
  normalizeImageCategoryId,
} from '../lib/imageCategories';
import { isInternalSystemImageAsset } from '../lib/userAvatarJson';
import { WikiRenderer } from './WikiRenderer';
import { VisualWikiEditor, type VisualWikiEditorHandle } from './VisualWikiEditor';
import { UserAvatar } from './UserAvatar';
import { fetchMentionableUsers } from '../services/wikiService';
import {
  extractWikiMentions,
  formatWikiMentionToken,
  MENTION_ROLE_LABELS,
} from '../lib/wikiMentions';
import type { PublicUser, WikiImageAsset, WikiPage, WikiTemplate } from '../types/wiki';

function PickerThumbnail({ asset }: { asset: WikiImageAsset }) {
  const { getDataUrl, ensureRendered } = useWikiImages();
  const dataUrl = getDataUrl(asset.imageId);
  useEffect(() => {
    if (!dataUrl) ensureRendered(asset.imageId);
  }, [asset.imageId, dataUrl, ensureRendered]);

  if (!dataUrl) {
    return (
      <div className="flex h-9 w-12 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800">
        <ImageIcon className="h-3.5 w-3.5" />
      </div>
    );
  }
  return (
    <img
      src={dataUrl}
      alt={asset.title}
      referrerPolicy="no-referrer"
      className="h-9 w-12 shrink-0 rounded border border-slate-200 bg-white object-contain dark:border-slate-700 dark:bg-slate-950"
    />
  );
}

type EditorViewMode = 'visual' | 'split' | 'write' | 'preview';
type ActivePopover =
  | 'color'
  | 'link'
  | 'mention'
  | 'extlink'
  | 'image'
  | 'table'
  | 'blocks'
  | 'templates'
  | 'symbols'
  | null;

interface RichWikiEditorProps {
  value: string;
  onChange: (next: string) => void;
  allPages: WikiPage[];
  templates?: WikiTemplate[];
  onNavigateSlug?: (slugOrTitle: string) => void;
  placeholder?: string;
  minHeightClass?: string;
  defaultViewMode?: EditorViewMode;
  maxLength?: number;
}

const COLOR_SWATCHES = [
  { label: 'Azul Celeste', hex: '#0284c7' },
  { label: 'Esmeralda', hex: '#059669' },
  { label: 'Âmbar', hex: '#d97706' },
  { label: 'Carmesim', hex: '#e11d48' },
  { label: 'Índigo', hex: '#4f46e5' },
  { label: 'Violeta', hex: '#7c3aed' },
  { label: 'Ciano', hex: '#0891b2' },
  { label: 'Ardósia', hex: '#64748b' },
];

const SPECIAL_SYMBOLS = [
  '§',
  '¶',
  '—',
  '–',
  '•',
  '→',
  '←',
  '↔',
  '★',
  '☆',
  '©',
  '®',
  '™',
  '±',
  '×',
  '÷',
  '≠',
  '≤',
  '≥',
  '≈',
  '∞',
  '«',
  '»',
  '°',
];

export function RichWikiEditor({
  value,
  onChange,
  allPages,
  templates = [],
  onNavigateSlug = () => {},
  placeholder = 'Comece a escrever seu verbete usando a barra de formatação acima...',
  minHeightClass = 'min-h-[340px]',
  defaultViewMode = 'split',
  maxLength = 120000,
}: RichWikiEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const visualRef = useRef<VisualWikiEditorHandle>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const [viewMode, setViewMode] = useState<EditorViewMode>(defaultViewMode);
  const isVisual = viewMode === 'visual';
  const [popover, setPopover] = useState<ActivePopover>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Undo/redo stacks
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  // Popover form state
  const [linkQuery, setLinkQuery] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionUsers, setMentionUsers] = useState<PublicUser[]>([]);
  const [mentionLoading, setMentionLoading] = useState(false);
  const [mentionError, setMentionError] = useState<string | null>(null);
  const [inlineMention, setInlineMention] = useState<{
    start: number;
    end: number;
    query: string;
    activeIdx: number;
  } | null>(null);
  const [extUrl, setExtUrl] = useState('https://');
  const [extLabel, setExtLabel] = useState('');
  const {
    wikiImages,
    onOpenPaintEditor,
    uploadUser,
    uploadActorName,
    canUploadImages,
  } = useWikiImages();

  const [imgTab, setImgTab] = useState<'library' | 'upload' | 'url'>('library');
  const [imgUrl, setImgUrl] = useState('https://');
  const [imgAlt, setImgAlt] = useState('');
  const [imgWidth, setImgWidth] = useState('480px');
  const [imgSearch, setImgSearch] = useState('');
  const [imgCategoryFilter, setImgCategoryFilter] = useState<string>('all');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState<string>(DEFAULT_IMAGE_CATEGORY_ID);
  const [uploadCustomCategory, setUploadCustomCategory] = useState('');
  const [uploadEncoded, setUploadEncoded] = useState<EncodedArticleImageResult | null>(null);
  const [uploadCompressing, setUploadCompressing] = useState(false);
  const [uploadSaving, setUploadSaving] = useState(false);
  const [uploadDragOver, setUploadDragOver] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const articleImgInputRef = useRef<HTMLInputElement | null>(null);
  const [tblRows, setTblRows] = useState(3);
  const [tblCols, setTblCols] = useState(3);
  const [tblSyntax, setTblSyntax] = useState<'wikidot' | 'markdown'>('wikidot');
  const [tplQuery, setTplQuery] = useState('');
  const [tplScope, setTplScope] = useState<'all' | 'common' | 'admin'>('all');

  // Close popovers on outside click
  useEffect(() => {
    if (!popover) return;
    const onDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setPopover(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [popover]);

  // Close expanded mode with Escape
  useEffect(() => {
    if (!expanded && !popover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (popover) setPopover(null);
        else if (expanded) setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded, popover]);

  const commitChange = (next: string) => {
    const capped = next.slice(0, maxLength);
    if (capped === value) return;
    setUndoStack((prev) => [...prev.slice(-49), value]);
    setRedoStack([]);
    onChange(capped);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev.slice(-49), value]);
    onChange(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-49), value]);
    onChange(next);
  };

  const togglePopover = (name: Exclude<ActivePopover, null>) => {
    if (isVisual) visualRef.current?.saveSelection();
    setPopover((p) => (p === name ? null : name));
  };

  const wrapSelection = (before: string, after = '', fallback = 'texto') => {
    const el = textareaRef.current;
    if (!el) {
      commitChange(`${value}${value.endsWith('\n') || !value ? '' : '\n'}${before}${fallback}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallback;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    commitChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const insertBlock = (snippet: string, cursorOffset = 0) => {
    const el = textareaRef.current;
    if (!el) {
      const sep = value && !value.endsWith('\n') ? '\n\n' : '';
      commitChange(`${value}${sep}${snippet}\n`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const before = value.slice(0, start);
    const after = value.slice(end);
    const lead = before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
    const trail = after && !after.startsWith('\n') ? '\n\n' : '';
    const next = before + lead + snippet + trail + after;
    commitChange(next);
    const pos = before.length + lead.length + (cursorOffset || snippet.length);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const prefixLines = (prefix: string) => {
    const el = textareaRef.current;
    if (!el) {
      commitChange(`${value}\n${prefix}Item`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const lineEndIdx = value.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
    const segment = value.slice(lineStart, lineEnd) || 'Item';
    const transformed = segment
      .split('\n')
      .map((line, idx) =>
        prefix === '1. ' ? `${idx + 1}. ${line.replace(/^(\d+\.|[-*])\s+/, '')}` : `${prefix}${line}`
      )
      .join('\n');
    commitChange(value.slice(0, lineStart) + transformed + value.slice(lineEnd));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + transformed.length);
    });
  };

  const clearInlineFormatting = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === end) return;
    const cleaned = value
      .slice(start, end)
      .replace(/\[\[color:[^|\]]+\|([^\]]+)\]\]/gi, '$1')
      .replace(/'''([^']+)'''/g, '$1')
      .replace(/''([^']+)''/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/==([^=]+)==/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/\^([^^]+)\^/g, '$1')
      .replace(/~([^~]+)~/g, '$1')
      .replace(/`([^`]+)`/g, '$1');
    commitChange(value.slice(0, start) + cleaned + value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start, start + cleaned.length);
    });
  };

  const loadMentionUsers = async () => {
    setMentionLoading(true);
    setMentionError(null);
    try {
      const list = await fetchMentionableUsers();
      setMentionUsers(list);
    } catch {
      setMentionError('Não foi possível carregar os usuários registrados.');
    } finally {
      setMentionLoading(false);
    }
  };

  useEffect(() => {
    if (popover === 'mention' || inlineMention) {
      if (mentionUsers.length === 0 && !mentionLoading) {
        void loadMentionUsers();
      }
    }
  }, [popover, inlineMention]); // eslint-disable-line react-hooks/exhaustive-deps

  const matchingMentionUsers = useMemo(() => {
    const q = mentionQuery.trim().toLowerCase();
    return mentionUsers
      .filter(
        (u) =>
          !q ||
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.bio || '').toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [mentionUsers, mentionQuery]);

  const inlineMentionMatches = useMemo(() => {
    if (!inlineMention) return [];
    const q = inlineMention.query.trim().toLowerCase();
    return mentionUsers
      .filter((u) => !q || (u.displayName || '').toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionUsers, inlineMention]);

  const insertUserMention = (u: PublicUser) => {
    const name = u.displayName || 'Colaborador';
    if (isVisual) {
      visualRef.current?.insertMention(u.uid, name);
    } else {
      const token = `${formatWikiMentionToken(u.uid, name)} `;
      const el = textareaRef.current;
      if (inlineMention && el) {
        const next =
          value.slice(0, inlineMention.start) + token + value.slice(inlineMention.end);
        commitChange(next);
        const pos = inlineMention.start + token.length;
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(pos, pos);
        });
      } else {
        wrapSelection(token, '', '');
      }
    }
    setInlineMention(null);
    setMentionQuery('');
    setPopover(null);
  };

  const detectInlineMentionAtCaret = (nextVal: string, caret: number) => {
    const before = nextVal.slice(0, caret);
    const match = /(?:^|[\s(\[{—–,;])@([a-zA-ZÀ-ÿ0-9._ -]{0,24})$/.exec(before);
    if (!match) {
      setInlineMention(null);
      return;
    }
    const rawQuery = match[1];
    // Avoid keeping autocomplete open across multiple spaces or line breaks
    if (rawQuery.includes('  ') || rawQuery.includes('\n')) {
      setInlineMention(null);
      return;
    }
    const start = caret - rawQuery.length - 1;
    setInlineMention((prev) => ({
      start,
      end: caret,
      query: rawQuery,
      activeIdx: prev && prev.start === start ? prev.activeIdx : 0,
    }));
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (inlineMention && inlineMentionMatches.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setInlineMention((prev) =>
          prev
            ? { ...prev, activeIdx: (prev.activeIdx + 1) % inlineMentionMatches.length }
            : null
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setInlineMention((prev) =>
          prev
            ? {
                ...prev,
                activeIdx:
                  (prev.activeIdx - 1 + inlineMentionMatches.length) %
                  inlineMentionMatches.length,
              }
            : null
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen =
          inlineMentionMatches[inlineMention.activeIdx] ?? inlineMentionMatches[0];
        if (chosen) insertUserMention(chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setInlineMention(null);
        return;
      }
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        wrapSelection('**', '**', 'negrito');
        return;
      }
      if (k === 'i') {
        e.preventDefault();
        wrapSelection('*', '*', 'itálico');
        return;
      }
      if (k === 'u') {
        e.preventDefault();
        wrapSelection('__', '__', 'sublinhado');
        return;
      }
      if (k === 'k') {
        e.preventDefault();
        e.stopPropagation();
        setPopover((p) => (p === 'link' ? null : 'link'));
        return;
      }
      if (k === 'z' && !e.shiftKey) {
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }
      if (k === 'y' || (k === 'z' && e.shiftKey)) {
        if (redoStack.length > 0) {
          e.preventDefault();
          handleRedo();
        }
        return;
      }
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = textareaRef.current;
      if (!el) return;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      commitChange(value.slice(0, start) + '  ' + value.slice(end));
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  const matchingPages = useMemo(() => {
    const q = linkQuery.trim().toLowerCase();
    return allPages
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [allPages, linkQuery]);

  const activeTemplates = useMemo(
    () => templates.filter((t) => t.enabled),
    [templates]
  );

  const groupedTemplates = useMemo(() => {
    const q = tplQuery.trim().toLowerCase();
    const common: WikiTemplate[] = [];
    const admin: WikiTemplate[] = [];
    for (const tpl of activeTemplates) {
      const isAdm = isAdminTemplate(tpl);
      if (tplScope === 'admin' && !isAdm) continue;
      if (tplScope === 'common' && isAdm) continue;
      if (
        q &&
        !tpl.name.toLowerCase().includes(q) &&
        !tpl.syntaxTag.toLowerCase().includes(q) &&
        !tpl.description.toLowerCase().includes(q)
      ) {
        continue;
      }
      if (isAdm) admin.push(tpl);
      else common.push(tpl);
    }
    return { common, admin };
  }, [activeTemplates, tplQuery, tplScope]);

  const articleWikiImages = useMemo(
    () => wikiImages.filter((img) => !isInternalSystemImageAsset(img)),
    [wikiImages]
  );

  const imageCategoryOptions = useMemo(
    () => collectAvailableImageCategories(articleWikiImages),
    [articleWikiImages]
  );

  const filteredWikiImages = useMemo(() => {
    const q = imgSearch.trim().toLowerCase();
    return articleWikiImages.filter((img) => {
      const cat = getAssetCategory(img);
      if (imgCategoryFilter !== 'all' && cat !== imgCategoryFilter) return false;
      if (!q) return true;
      const cleanDesc = getAssetCleanDescription(img).toLowerCase();
      return (
        img.title.toLowerCase().includes(q) ||
        cleanDesc.includes(q) ||
        getImageCategoryLabel(cat).toLowerCase().includes(q) ||
        img.imageId.toLowerCase().includes(q)
      );
    });
  }, [imgSearch, imgCategoryFilter, articleWikiImages]);

  const formatAltWithWidth = (caption: string, rawWidth: string) => {
    const cleanAlt = caption.trim();
    const cleanW = rawWidth.trim();
    if (/^\d{2,4}(px|%)?$/i.test(cleanW)) {
      return `${cleanAlt}|${cleanW}`;
    }
    return cleanAlt;
  };

  const resetUploadDraft = () => {
    setUploadEncoded(null);
    setUploadTitle('');
    setUploadCustomCategory('');
    setUploadStatus(null);
    setUploadDragOver(false);
  };

  const insertWikiImageTag = (src: string, caption: string, width: string) => {
    if (isVisual) {
      visualRef.current?.insertImage(src, caption, width);
    } else {
      const altSpec = formatAltWithWidth(caption, width);
      insertBlock(`![${altSpec}](${src})`);
    }
  };

  const handlePrepareArticleImage = async (file: File | undefined) => {
    if (!file) return;
    setUploadCompressing(true);
    setUploadStatus(null);
    try {
      const encoded = await encodeImageFileToArticleJson(file, {
        authorName: uploadActorName || uploadUser?.displayName || 'Colaborador',
        title: uploadTitle.trim() || undefined,
      });
      setUploadEncoded(encoded);
      if (!uploadTitle.trim()) {
        setUploadTitle(encoded.suggestedTitle);
      }
      if (!imgAlt.trim()) {
        setImgAlt(encoded.suggestedTitle);
      }
    } catch (err) {
      setUploadEncoded(null);
      setUploadStatus({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível converter a imagem para JSON.',
      });
    } finally {
      setUploadCompressing(false);
    }
  };

  const handleSaveAndInsertUploadedImage = async () => {
    if (!uploadEncoded || !uploadUser || !canUploadImages) {
      setUploadStatus({
        kind: 'error',
        message: 'Sua conta precisa estar ativa e autenticada para enviar imagens.',
      });
      return;
    }

    setUploadSaving(true);
    setUploadStatus(null);
    try {
      const finalTitle = (
        uploadTitle.trim() ||
        imgAlt.trim() ||
        uploadEncoded.suggestedTitle
      ).slice(0, 120);
      const displayAuthor = uploadActorName || uploadUser.displayName || 'Colaborador';
      const chosenCategory =
        uploadCategory === '__custom__'
          ? normalizeImageCategoryId(uploadCustomCategory)
          : uploadCategory;
      const baseDesc = `Imagem de artigo (${uploadEncoded.width}×${uploadEncoded.height} px, ${uploadEncoded.mimeUsed.replace('image/', '').toUpperCase()})`;
      const saved = await saveWikiImageAsset({
        actor: uploadUser,
        actorName: displayAuthor,
        createId: uploadEncoded.project.id,
        title: finalTitle,
        description: formatDescriptionWithImageCategory(chosenCategory, baseDesc),
        published: true,
        project: {
          ...uploadEncoded.project,
          title: finalTitle,
        },
      });

      insertWikiImageTag(`wiki-img://${saved.imageId}`, imgAlt || finalTitle, imgWidth);
      setImgAlt('');
      resetUploadDraft();
      setPopover(null);
    } catch (err) {
      setUploadStatus({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível salvar a imagem JSON no Firebase.',
      });
    } finally {
      setUploadSaving(false);
    }
  };

  const handleDownloadPendingJson = () => {
    if (!uploadEncoded) return;
    const blob = new Blob([uploadEncoded.payloadJson], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(uploadTitle.trim() || uploadEncoded.suggestedTitle || 'imagem_artigo')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .slice(0, 48)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const stats = useMemo(() => {
    const trimmed = value.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = value.length;
    const readMin = Math.max(1, Math.ceil(words / 200));
    const linksCount = extractWikiLinks(value).length;
    const refsCount = extractWikiReferences(value).length;
    const mentionsCount = extractWikiMentions(value).length;
    return { words, chars, readMin, linksCount, refsCount, mentionsCount };
  }, [value]);

  const handleInsertTable = () => {
    if (isVisual) {
      visualRef.current?.insertTable(tblRows, tblCols);
      setPopover(null);
      return;
    }
    const rows = Math.max(2, Math.min(10, tblRows));
    const cols = Math.max(2, Math.min(8, tblCols));
    const headerCells = Array.from({ length: cols }, (_, i) => `Coluna ${i + 1}`);
    const bodyRows = Array.from({ length: rows - 1 }, (_, r) =>
      Array.from({ length: cols }, (_, c) => `Dado ${r + 1}.${c + 1}`)
    );

    if (tblSyntax === 'markdown') {
      const lines = [
        `| ${headerCells.join(' | ')} |`,
        `| ${headerCells.map(() => '---').join(' | ')} |`,
        ...bodyRows.map((row) => `| ${row.join(' | ')} |`),
      ];
      insertBlock(lines.join('\n'));
    } else {
      const lines = [
        `|| ${headerCells.join(' || ')} ||`,
        ...bodyRows.map((row) => `|| ${row.join(' || ')} ||`),
      ];
      insertBlock(lines.join('\n'));
    }
    setPopover(null);
  };

  const smartInsertBlock = (snippet: string, cursorOffset = 0) => {
    if (isVisual) {
      visualRef.current?.insertRawBlock(snippet);
      return;
    }
    insertBlock(snippet, cursorOffset);
  };

  const btnCls =
    'inline-flex h-7 min-w-[28px] items-center justify-center rounded-md px-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200/80 hover:text-slate-950 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white';
  const btnActiveCls = 'bg-sky-500/20 text-sky-700 dark:text-sky-300';
  const dividerCls = 'mx-0.5 h-5 w-px bg-slate-300/80 dark:bg-slate-700/80';

  const containerCls = expanded
    ? 'fixed inset-3 z-[980] flex flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0f1724]'
    : 'flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950';

  return (
    <div className={containerCls}>
      {/* Formatting Toolbar (sticky so it stays visible while scrolling during editing) */}
      <div
        ref={toolbarRef}
        onMouseDown={(e) => {
          // Keep selection alive in visual editor when clicking toolbar buttons
          const t = e.target as HTMLElement;
          if (isVisual && t.closest('button')) {
            visualRef.current?.saveSelection();
          }
        }}
        className={`flex shrink-0 flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50/95 px-2 py-1.5 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 ${
          expanded
            ? 'relative z-40 rounded-t-2xl'
            : 'sticky top-0 z-40 rounded-t-xl shadow-sm'
        }`}
      >
        {/* History */}
        <button
          type="button"
          title="Desfazer (Ctrl+Z)"
          aria-label="Desfazer"
          disabled={undoStack.length === 0}
          onClick={handleUndo}
          className={btnCls}
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Refazer (Ctrl+Y)"
          aria-label="Refazer"
          disabled={redoStack.length === 0}
          onClick={handleRedo}
          className={btnCls}
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <div className={dividerCls} />

        {/* Headings */}
        <button
          type="button"
          title="Seção H2 (== Seção ==)"
          aria-label="Seção nível 2"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.setHeading(2)
              : wrapSelection('== ', ' ==', 'Título da Seção')
          }
          className={btnCls}
        >
          <Heading2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Subseção H3 (=== Subseção ===)"
          aria-label="Subseção nível 3"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.setHeading(3)
              : wrapSelection('=== ', ' ===', 'Subseção')
          }
          className={btnCls}
        >
          <Heading3 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Tópico H4 (==== Tópico ====)"
          aria-label="Tópico nível 4"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.setHeading(4)
              : wrapSelection('==== ', ' ====', 'Tópico')
          }
          className={btnCls}
        >
          <Heading4 className="h-3.5 w-3.5" />
        </button>

        <div className={dividerCls} />

        {/* Inline Emphasis */}
        <button
          type="button"
          title="Negrito (Ctrl+B)"
          aria-label="Negrito"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.execCommand('bold')
              : wrapSelection('**', '**', 'negrito')
          }
          className={btnCls}
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Itálico (Ctrl+I)"
          aria-label="Itálico"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.execCommand('italic')
              : wrapSelection('*', '*', 'itálico')
          }
          className={btnCls}
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Sublinhado (Ctrl+U)"
          aria-label="Sublinhado"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.execCommand('underline')
              : wrapSelection('__', '__', 'sublinhado')
          }
          className={btnCls}
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Tachado (~~texto~~)"
          aria-label="Tachado"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.toggleInlineTag('s')
              : wrapSelection('~~', '~~', 'tachado')
          }
          className={btnCls}
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Marca-texto (==destaque==)"
          aria-label="Marca-texto"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.toggleInlineTag('mark')
              : wrapSelection('==', '==', 'destaque')
          }
          className={btnCls}
        >
          <Highlighter className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Sobrescrito (^texto^)"
          aria-label="Sobrescrito"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.toggleInlineTag('sup')
              : wrapSelection('^', '^', '2')
          }
          className={btnCls}
        >
          <Superscript className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Subscrito (~texto~)"
          aria-label="Subscrito"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.toggleInlineTag('sub')
              : wrapSelection('~', '~', '2')
          }
          className={btnCls}
        >
          <Subscript className="h-3.5 w-3.5" />
        </button>

        {/* Color Picker Popover */}
        <button
          type="button"
          title="Cor do texto"
          aria-label="Cor do texto"
          onClick={() => togglePopover('color')}
          className={`${btnCls} ${popover === 'color' ? btnActiveCls : ''}`}
        >
          <Palette className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Limpar formatação da seleção"
          aria-label="Limpar formatação"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.clearFormatting()
              : clearInlineFormatting()
          }
          className={btnCls}
        >
          <RemoveFormatting className="h-3.5 w-3.5" />
        </button>

        <div className={dividerCls} />

        {/* Alignment */}
        <button
          type="button"
          title="Centralizar bloco"
          aria-label="Centralizar"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.applyAlignment('center')
              : wrapSelection('[[center]]\n', '\n[[/center]]', 'Texto centralizado')
          }
          className={btnCls}
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Alinhar à direita"
          aria-label="Alinhar à direita"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.applyAlignment('right')
              : wrapSelection('[[right]]\n', '\n[[/right]]', 'Texto à direita')
          }
          className={btnCls}
        >
          <AlignRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Justificar parágrafo"
          aria-label="Justificar"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.applyAlignment('justify')
              : wrapSelection('[[justify]]\n', '\n[[/justify]]', 'Texto justificado')
          }
          className={btnCls}
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </button>

        <div className={dividerCls} />

        {/* Lists & Structure */}
        <button
          type="button"
          title="Lista com marcadores"
          aria-label="Lista com marcadores"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.execCommand('insertUnorderedList')
              : prefixLines('- ')
          }
          className={btnCls}
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Lista numerada"
          aria-label="Lista numerada"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.execCommand('insertOrderedList')
              : prefixLines('1. ')
          }
          className={btnCls}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Lista de tarefas (Checklist)"
          aria-label="Checklist"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.insertChecklist()
              : prefixLines('- [ ] ')
          }
          className={btnCls}
        >
          <CheckSquare className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Citação em bloco"
          aria-label="Citação"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.execCommand('formatBlock', 'BLOCKQUOTE')
              : prefixLines('> ')
          }
          className={btnCls}
        >
          <Quote className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Código inline"
          aria-label="Código inline"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.toggleInlineTag('code')
              : wrapSelection('`', '`', 'código')
          }
          className={btnCls}
        >
          <Code className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Bloco de código"
          aria-label="Bloco de código"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.insertCodeBlock('wikitext')
              : wrapSelection('```wikitext\n', '\n```', '// seu código aqui')
          }
          className={btnCls}
        >
          <FileCode2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Linha horizontal (---)"
          aria-label="Linha horizontal"
          onMouseDown={(e) => isVisual && e.preventDefault()}
          onClick={() =>
            isVisual
              ? visualRef.current?.insertHorizontalRule()
              : insertBlock('---')
          }
          className={btnCls}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <div className={dividerCls} />

        {/* Insert Wiki Elements */}
        <button
          type="button"
          title="Inserir link interno (Ctrl+K)"
          aria-label="Link interno"
          onClick={() => togglePopover('link')}
          className={`${btnCls} gap-1 ${popover === 'link' ? btnActiveCls : ''}`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Link</span>
        </button>
        <button
          type="button"
          title="Mencionar usuário (envia notificação ao publicar)"
          aria-label="Mencionar usuário"
          onClick={() => togglePopover('mention')}
          className={`${btnCls} gap-1 ${popover === 'mention' ? btnActiveCls : ''}`}
        >
          <AtSign className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Usuário</span>
        </button>
        <button
          type="button"
          title="Inserir link externo"
          aria-label="Link externo"
          onClick={() => togglePopover('extlink')}
          className={`${btnCls} ${popover === 'extlink' ? btnActiveCls : ''}`}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Inserir imagem"
          aria-label="Imagem"
          onClick={() => togglePopover('image')}
          className={`${btnCls} ${popover === 'image' ? btnActiveCls : ''}`}
        >
          <ImageIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Inserir tabela"
          aria-label="Tabela"
          onClick={() => togglePopover('table')}
          className={`${btnCls} ${popover === 'table' ? btnActiveCls : ''}`}
        >
          <Table2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Blocos especiais (Nota, Aviso, Dica, Spoiler, Sumário)"
          aria-label="Blocos especiais"
          onClick={() => togglePopover('blocks')}
          className={`${btnCls} gap-0.5 ${popover === 'blocks' ? btnActiveCls : ''}`}
        >
          <BookmarkPlus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Blocos</span>
          <ChevronDown className="h-3 w-3 opacity-70" />
        </button>
        {activeTemplates.length > 0 && (
          <button
            type="button"
            title="Inserir predefinição (Uso comum ou Administrativa)"
            aria-label="Inserir predefinição"
            onClick={() => togglePopover('templates')}
            className={`${btnCls} gap-0.5 ${popover === 'templates' ? btnActiveCls : ''}`}
          >
            <LayoutTemplate className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Modelos</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
        )}
        <button
          type="button"
          title="Símbolos especiais"
          aria-label="Símbolos especiais"
          onClick={() => togglePopover('symbols')}
          className={`${btnCls} ${popover === 'symbols' ? btnActiveCls : ''}`}
        >
          <Omega className="h-3.5 w-3.5" />
        </button>

        {/* Right Controls: Mode Toggle (Formatado / Dividido / Código / Prévia), Help, Expand */}
        <div className="ml-auto flex items-center gap-0.5">
          <div
            role="tablist"
            aria-label="Modo de edição"
            className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'visual'}
              title="Edição formatada (visual / WYSIWYG)"
              onClick={() => setViewMode('visual')}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                viewMode === 'visual'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <Edit3 className="h-3 w-3" />
              <span className="hidden sm:inline">Formatado</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'split'}
              title="Código + prévia lado a lado"
              onClick={() => setViewMode('split')}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                viewMode === 'split'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <SplitSquareHorizontal className="h-3 w-3" />
              <span className="hidden lg:inline">Dividido</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'write'}
              title="Edição por código Wikitext"
              onClick={() => setViewMode('write')}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                viewMode === 'write'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <Code className="h-3 w-3" />
              <span className="hidden sm:inline">Código</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'preview'}
              title="Apenas prévia"
              onClick={() => setViewMode('preview')}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                viewMode === 'preview'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <Eye className="h-3 w-3" />
            </button>
          </div>
          <button
            type="button"
            title="Guia rápido de formatação"
            aria-label="Ajuda de sintaxe"
            onClick={() => setShowHelp((h) => !h)}
            className={`${btnCls} ${showHelp ? btnActiveCls : ''}`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title={expanded ? 'Restaurar tamanho' : 'Expandir editor'}
            aria-label={expanded ? 'Restaurar editor' : 'Expandir editor'}
            onClick={() => setExpanded((ex) => !ex)}
            className={btnCls}
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Popovers */}
        {popover === 'color' && (
          <div className="absolute top-full left-2 z-30 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <p className="mb-2 text-[11px] font-semibold">Cor do texto selecionado</p>
            <div className="grid grid-cols-4 gap-1.5">
              {COLOR_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.label}
                  onClick={() => {
                    if (isVisual) visualRef.current?.applyTextColor(sw.hex);
                    else wrapSelection(`[[color:${sw.hex}|`, ']]', 'texto colorido');
                    setPopover(null);
                  }}
                  className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <span
                    className="h-4 w-4 rounded-full border border-black/15"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <span className="w-full truncate text-center text-[9px] text-slate-600 dark:text-slate-300">
                    {sw.label.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {popover === 'link' && (
          <div className="absolute top-full left-2 z-30 mt-1 w-72 space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <p className="text-[11px] font-semibold">Inserir link interno da wiki</p>
            <input
              type="text"
              autoFocus
              value={linkQuery}
              onChange={(e) => setLinkQuery(e.target.value)}
              placeholder="Buscar página ou digitar slug..."
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="Texto visível (opcional)"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            {matchingPages.length > 0 && (
              <ul className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {matchingPages.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        const label = linkLabel.trim();
                        if (isVisual) {
                          visualRef.current?.insertInternalLink(p.slug, label || p.title);
                        } else {
                          const snippet = label ? `[[${p.slug}|${label}]]` : `[[${p.slug}|${p.title}]]`;
                          wrapSelection(snippet, '', '');
                        }
                        setLinkQuery('');
                        setLinkLabel('');
                        setPopover(null);
                      }}
                      className="flex w-full flex-col px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="truncate text-xs font-medium">{p.title}</span>
                      <span className="truncate font-mono-wiki text-[10px] text-slate-500">
                        {p.slug}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              disabled={!linkQuery.trim()}
              onClick={() => {
                const slug = linkQuery.trim();
                const label = linkLabel.trim();
                if (isVisual) {
                  visualRef.current?.insertInternalLink(slug, label || slug);
                } else {
                  wrapSelection(label ? `[[${slug}|${label}]]` : `[[${slug}]]`, '', '');
                }
                setLinkQuery('');
                setLinkLabel('');
                setPopover(null);
              }}
              className="w-full rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-45"
            >
              Inserir link
            </button>
          </div>
        )}

        {popover === 'mention' && (
          <div className="absolute top-full left-2 z-30 mt-1 w-80 space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                <AtSign className="h-3.5 w-3.5 text-sky-500" />
                Referenciar usuário
              </p>
              <button
                type="button"
                onClick={() => void loadMentionUsers()}
                disabled={mentionLoading}
                className="text-[10px] font-medium text-sky-600 hover:underline disabled:opacity-50 dark:text-sky-400"
              >
                Atualizar
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={mentionQuery}
              onChange={(e) => setMentionQuery(e.target.value)}
              placeholder="Buscar usuário por nome ou cargo..."
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            {mentionLoading ? (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-500" />
                Carregando colaboradores...
              </div>
            ) : mentionError ? (
              <p className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200">
                {mentionError}
              </p>
            ) : matchingMentionUsers.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-slate-500">
                Nenhum usuário encontrado.
              </p>
            ) : (
              <ul className="max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {matchingMentionUsers.map((u) => (
                  <li key={u.uid}>
                    <button
                      type="button"
                      onClick={() => insertUserMention(u)}
                      className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <UserAvatar
                        uid={u.uid}
                        fallbackUrl={u.photoURL}
                        displayName={u.displayName || 'Colaborador'}
                        className="h-7 w-7"
                        textClassName="text-[11px]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-medium text-slate-900 dark:text-white">
                            {u.displayName || 'Colaborador'}
                          </span>
                          <span className="shrink-0 rounded bg-slate-100 px-1 py-0.5 text-[9px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {MENTION_ROLE_LABELS[u.role] ?? u.role}
                          </span>
                        </div>
                        {u.bio && (
                          <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                            {u.bio}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
              Ao publicar o artigo, o usuário mencionado recebe um aviso em sua página de <strong>Notificações</strong>. No modo Código, você também pode digitar <span className="font-mono-wiki">@</span>.
            </p>
          </div>
        )}

        {popover === 'extlink' && (
          <div className="absolute top-full left-2 z-30 mt-1 w-72 space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <p className="text-[11px] font-semibold">Inserir link externo</p>
            <input
              type="url"
              autoFocus
              value={extUrl}
              onChange={(e) => setExtUrl(e.target.value)}
              placeholder="https://exemplo.com"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              value={extLabel}
              onChange={(e) => setExtLabel(e.target.value)}
              placeholder="Texto do link"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={!isSafeUrl(extUrl)}
              onClick={() => {
                if (isVisual) {
                  visualRef.current?.insertExternalLink(extUrl.trim(), extLabel.trim() || extUrl.trim());
                } else {
                  wrapSelection(`[${extLabel.trim() || extUrl.trim()}](${extUrl.trim()})`, '', '');
                }
                setExtUrl('https://');
                setExtLabel('');
                setPopover(null);
              }}
              className="w-full rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-45"
            >
              Inserir link externo
            </button>
          </div>
        )}

        {popover === 'image' && (
          <div className="absolute top-full left-2 z-30 mt-1 w-[356px] max-w-[calc(100vw-2rem)] space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold">Inserir imagem</p>
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  onOpenPaintEditor();
                }}
                className="text-[10px] font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                + Abrir Editor
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setImgTab('library')}
                className={`rounded-md py-1 text-[10px] font-medium ${
                  imgTab === 'library'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                Anexos ({articleWikiImages.length})
              </button>
              <button
                type="button"
                onClick={() => setImgTab('upload')}
                className={`inline-flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-medium ${
                  imgTab === 'upload'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Upload className="h-3 w-3" />
                Enviar JSON
              </button>
              <button
                type="button"
                onClick={() => setImgTab('url')}
                className={`rounded-md py-1 text-[10px] font-medium ${
                  imgTab === 'url'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                URL Externa
              </button>
            </div>

            <div className="grid grid-cols-[1fr_84px] gap-1.5">
              <input
                type="text"
                value={imgAlt}
                onChange={(e) => setImgAlt(e.target.value)}
                placeholder="Legenda (opcional)"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="text"
                value={imgWidth}
                onChange={(e) => setImgWidth(e.target.value)}
                placeholder="480px"
                title="Largura de exibição (ex.: 400px, 60% ou vazio para padrão)"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            {imgTab === 'library' && (
              <div className="space-y-2">
                <div className="grid grid-cols-[1fr_132px] gap-1.5">
                  <input
                    type="search"
                    value={imgSearch}
                    onChange={(e) => setImgSearch(e.target.value)}
                    placeholder="Buscar imagem..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <select
                    aria-label="Filtrar por categoria"
                    value={imgCategoryFilter}
                    onChange={(e) => setImgCategoryFilter(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="all">Todas ({articleWikiImages.length})</option>
                    {imageCategoryOptions.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label} ({cat.count})
                      </option>
                    ))}
                  </select>
                </div>
                {filteredWikiImages.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    <p>
                      {imgCategoryFilter !== 'all'
                        ? `Nenhuma imagem na categoria "${getImageCategoryLabel(imgCategoryFilter)}".`
                        : 'Nenhuma imagem JSON encontrada.'}
                    </p>
                    <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                      {imgCategoryFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setImgCategoryFilter('all')}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Ver todas
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setImgTab('upload')}
                        className="rounded-md bg-sky-600 px-2.5 py-1 text-[10px] font-medium text-white hover:bg-sky-500"
                      >
                        Enviar imagem
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPopover(null);
                          onOpenPaintEditor();
                        }}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Criar no Editor
                      </button>
                    </div>
                  </div>
                ) : (
                  <ul className="max-h-48 space-y-1 overflow-y-auto pr-0.5">
                    {filteredWikiImages.map((asset) => {
                      const catId = getAssetCategory(asset);
                      return (
                        <li
                          key={asset.imageId}
                          className="flex items-center gap-1 rounded-lg border border-slate-200 p-1 hover:border-sky-400 hover:bg-sky-50/70 dark:border-slate-800 dark:hover:bg-sky-500/10"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              insertWikiImageTag(
                                `wiki-img://${asset.imageId}`,
                                imgAlt || asset.title,
                                imgWidth
                              );
                              setImgAlt('');
                              setPopover(null);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 p-0.5 text-left"
                          >
                            <PickerThumbnail asset={asset} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium">{asset.title}</p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                <span
                                  className={`inline-block rounded border px-1 py-0 text-[9px] font-medium leading-4 ${getImageCategoryBadgeClass(
                                    catId
                                  )}`}
                                >
                                  {getImageCategoryLabel(catId)}
                                </span>
                                <span className="font-mono-wiki text-[10px] text-slate-500 tabular-nums">
                                  {asset.width}×{asset.height} · {formatByteSize(asset.sizeBytes)}
                                </span>
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            title="Baixar JSON desta imagem"
                            aria-label={`Baixar JSON de ${asset.title}`}
                            onClick={() => downloadArticleImageJson(asset)}
                            className="shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {imgTab === 'upload' && (
              <div className="space-y-2.5">
                <input
                  ref={articleImgInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handlePrepareArticleImage(file);
                  }}
                />

                {!uploadEncoded ? (
                  <button
                    type="button"
                    disabled={!canUploadImages || uploadCompressing}
                    onClick={() => articleImgInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (canUploadImages) setUploadDragOver(true);
                    }}
                    onDragLeave={() => setUploadDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setUploadDragOver(false);
                      if (!canUploadImages) return;
                      void handlePrepareArticleImage(e.dataTransfer.files?.[0]);
                    }}
                    className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-3 py-5 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      uploadDragOver
                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/10'
                        : 'border-slate-300 bg-slate-50 hover:border-sky-400 hover:bg-sky-50/60 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-sky-500/70'
                    }`}
                  >
                    {uploadCompressing ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin text-sky-500" />
                        <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                          Compactando imagem em JSON (&lt; 1 MB)...
                        </span>
                      </>
                    ) : (
                      <>
                        <FileJson className="h-5 w-5 text-sky-500" />
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                          Clique ou arraste uma imagem aqui
                        </span>
                        <span className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                          PNG, JPG, WebP, GIF ou SVG · gravada em {WAZZIMA_PAINT_JSON_SCHEMA} (&lt; 1 MB) e recompilada ao exibir o artigo.
                        </span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex items-start gap-2.5">
                      <img
                        src={uploadEncoded.project.rasterSnapshotDataUrl}
                        alt={uploadTitle || uploadEncoded.suggestedTitle}
                        className="h-14 w-14 shrink-0 rounded-md border border-slate-200 bg-white object-contain dark:border-slate-700 dark:bg-slate-900"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <input
                          type="text"
                          value={uploadTitle}
                          onChange={(e) => setUploadTitle(e.target.value)}
                          maxLength={120}
                          placeholder="Título do anexo"
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <p className="font-mono-wiki text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                          {uploadEncoded.width}×{uploadEncoded.height} px ·{' '}
                          {uploadEncoded.mimeUsed.replace('image/', '').toUpperCase()}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block space-y-1">
                        <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300">
                          Categoria da imagem
                        </span>
                        <select
                          value={uploadCategory}
                          onChange={(e) => setUploadCategory(e.target.value)}
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {imageCategoryOptions.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.label}
                            </option>
                          ))}
                          <option value="__custom__">+ Nova categoria personalizada...</option>
                        </select>
                      </label>
                      {uploadCategory === '__custom__' && (
                        <input
                          type="text"
                          value={uploadCustomCategory}
                          onChange={(e) => setUploadCustomCategory(e.target.value)}
                          maxLength={32}
                          placeholder="Ex.: Arquitetura, Esquemas, Mapas antigos"
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          Tamanho do JSON final
                        </span>
                        <span className="font-mono-wiki tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatByteSize(uploadEncoded.sizeBytes)} ·{' '}
                          {((uploadEncoded.sizeBytes / ARTICLE_IMAGE_ONE_MB_BYTES) * 100).toFixed(1)}% de 1 MB
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            uploadEncoded.sizeBytes <= ARTICLE_IMAGE_MAX_JSON_BYTES
                              ? 'bg-emerald-500'
                              : 'bg-amber-500'
                          }`}
                          style={{
                            width: `${Math.max(
                              2,
                              Math.min(
                                100,
                                (uploadEncoded.sizeBytes / ARTICLE_IMAGE_ONE_MB_BYTES) * 100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        disabled={uploadSaving || !canUploadImages}
                        onClick={() => void handleSaveAndInsertUploadedImage()}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                      >
                        {uploadSaving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Salvar JSON e inserir
                      </button>
                      <button
                        type="button"
                        disabled={uploadSaving}
                        title="Baixar JSON compactado"
                        onClick={handleDownloadPendingJson}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={uploadSaving}
                        onClick={resetUploadDraft}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        Trocar
                      </button>
                    </div>
                  </div>
                )}

                {!canUploadImages && (
                  <p className="text-[10px] text-amber-700 dark:text-amber-400">
                    Apenas contas autenticadas e ativas podem enviar imagens para artigos.
                  </p>
                )}

                {uploadStatus && (
                  <div
                    className={`flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] leading-snug ${
                      uploadStatus.kind === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
                    }`}
                  >
                    {uploadStatus.kind === 'success' ? (
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                    )}
                    <span>{uploadStatus.message}</span>
                  </div>
                )}
              </div>
            )}

            {imgTab === 'url' && (
              <div className="space-y-2">
                <input
                  type="text"
                  autoFocus
                  value={imgUrl}
                  onChange={(e) => setImgUrl(e.target.value)}
                  placeholder="https://..., /assets/... ou wiki-img://id"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={!isSafeImageSrc(imgUrl)}
                  onClick={() => {
                    insertWikiImageTag(imgUrl.trim(), imgAlt, imgWidth);
                    setImgUrl('https://');
                    setImgAlt('');
                    setPopover(null);
                  }}
                  className="w-full rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-45"
                >
                  Inserir imagem
                </button>
              </div>
            )}
          </div>
        )}

        {popover === 'table' && (
          <div className="absolute top-full right-2 z-30 mt-1 w-64 space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <p className="text-[11px] font-semibold">Gerador de tabela</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-[10px] text-slate-500">Linhas</span>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={tblRows}
                  onChange={(e) => setTblRows(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-slate-500">Colunas</span>
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={tblCols}
                  onChange={(e) => setTblCols(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
            </div>
            <select
              value={tblSyntax}
              onChange={(e) => setTblSyntax(e.target.value as 'wikidot' | 'markdown')}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="wikidot">Sintaxe Wikidot (|| ||)</option>
              <option value="markdown">Sintaxe Markdown (| |)</option>
            </select>
            <button
              type="button"
              onClick={handleInsertTable}
              className="w-full rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
            >
              Inserir tabela {tblRows}×{tblCols}
            </button>
          </div>
        )}

        {popover === 'blocks' && (
          <div className="absolute top-full right-2 z-30 mt-1 w-60 space-y-0.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            {[
              {
                label: 'Nota informativa',
                icon: <Info className="h-3.5 w-3.5 text-sky-500" />,
                action: () =>
                  smartInsertBlock('[[note]]\nEscreva uma nota de destaque.\n[[/note]]'),
              },
              {
                label: 'Dica prática',
                icon: <Lightbulb className="h-3.5 w-3.5 text-emerald-500" />,
                action: () =>
                  smartInsertBlock('[[tip]]\nCompartilhe uma dica útil aqui.\n[[/tip]]'),
              },
              {
                label: 'Aviso editorial',
                icon: <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />,
                action: () =>
                  smartInsertBlock('[[warning]]\nAtenção: verifique fontes antes de editar.\n[[/warning]]'),
              },
              {
                label: 'Registro de arquivo / Lore',
                icon: <BookMarked className="h-3.5 w-3.5 text-indigo-500" />,
                action: () =>
                  smartInsertBlock('[[lore]]\nTrecho histórico ou epígrafe de arquivo.\n[[/lore]]'),
              },
              {
                label: 'Bloco recolhível (Spoiler)',
                icon: <ChevronRight className="h-3.5 w-3.5 text-slate-500" />,
                action: () =>
                  smartInsertBlock(
                    '[[spoiler|Clique para expandir]]\nConteúdo oculto ou detalhes extras.\n[[/spoiler]]'
                  ),
              },
              {
                label: 'Sumário automático',
                icon: <List className="h-3.5 w-3.5 text-cyan-500" />,
                action: () => smartInsertBlock('[[toc]]'),
              },
              {
                label: 'Referência / Nota de rodapé',
                icon: <BookmarkPlus className="h-3.5 w-3.5 text-sky-500" />,
                action: () =>
                  isVisual
                    ? visualRef.current?.insertText('[[footnote]]Fonte[[/footnote]]')
                    : wrapSelection('[[footnote]]', '[[/footnote]]', 'Autor, Título da Fonte, 2026'),
              },
              {
                label: 'Abas interativas (Tabview)',
                icon: <Layers className="h-3.5 w-3.5 text-indigo-500" />,
                action: () =>
                  smartInsertBlock(
                    '[[tabview]]\n[[tab Aba 1]]\nConteúdo da primeira aba.\n[[/tab]]\n[[tab Aba 2]]\nConteúdo da segunda aba.\n[[/tab]]\n[[/tabview]]'
                  ),
              },
              {
                label: 'Caixa estilizada (Box)',
                icon: <Square className="h-3.5 w-3.5 text-slate-500" />,
                action: () =>
                  smartInsertBlock('[[box|Título da Caixa]]\nConteúdo em destaque.\n[[/box]]'),
              },
              {
                label: 'Botão de ação (Button)',
                icon: <ArrowRight className="h-3.5 w-3.5 text-sky-600" />,
                action: () =>
                  smartInsertBlock('[[button|Abrir página|artigo:inicio]]'),
              },
              {
                label: 'Incluir outra página (include)',
                icon: <FileCode2 className="h-3.5 w-3.5 text-emerald-500" />,
                action: () => smartInsertBlock('[[include artigo:slug-da-pagina]]'),
              },
              {
                label: 'Módulo: ListPages',
                icon: <Layers className="h-3.5 w-3.5 text-cyan-500" />,
                action: () =>
                  smartInsertBlock('[[module ListPages order="rating desc" limit="8"]]'),
              },
              {
                label: 'Módulo: Nuvem de Tags',
                icon: <Tag className="h-3.5 w-3.5 text-violet-500" />,
                action: () => smartInsertBlock('[[module TagCloud limit="24"]]'),
              },
              {
                label: 'Módulo: Árvore de Páginas',
                icon: <FolderTree className="h-3.5 w-3.5 text-emerald-600" />,
                action: () => smartInsertBlock('[[module PageTree]]'),
              },
              {
                label: 'Módulo: Páginas Procuradas',
                icon: <FilePlus2 className="h-3.5 w-3.5 text-rose-500" />,
                action: () => smartInsertBlock('[[module WantedPages]]'),
              },
              {
                label: 'Módulo: Páginas Órfãs',
                icon: <FileWarning className="h-3.5 w-3.5 text-amber-500" />,
                action: () => smartInsertBlock('[[module OrphanPages]]'),
              },
              {
                label: 'WikiWiki: Região recolhível (#region)',
                icon: <ChevronRight className="h-3.5 w-3.5 text-indigo-500" />,
                action: () =>
                  smartInsertBlock('#region(Título da seção)\nConteúdo recolhível.\n#endregion'),
              },
              {
                label: 'WikiWiki: Recentes por data (#recent)',
                icon: <Clock className="h-3.5 w-3.5 text-sky-500" />,
                action: () => smartInsertBlock('#recent(10)'),
              },
              {
                label: 'WikiWiki: Mais acessadas (#popular)',
                icon: <Flame className="h-3.5 w-3.5 text-amber-500" />,
                action: () => smartInsertBlock('#popular(10)'),
              },
              {
                label: 'WikiWiki: Subpáginas (#ls2)',
                icon: <FolderTree className="h-3.5 w-3.5 text-emerald-500" />,
                action: () => smartInsertBlock('#ls2(artigo)'),
              },
              {
                label: 'WikiWiki: Tabela ordenável (#tablesort)',
                icon: <Table2 className="h-3.5 w-3.5 text-cyan-600" />,
                action: () =>
                  smartInsertBlock(
                    '#tablesort\n|| Item || Categoria || Valor ||\n|| Alfa || A || 10 ||\n|| Beta || B || 25 ||'
                  ),
              },
              {
                label: 'WikiWiki: Lista de definições',
                icon: <List className="h-3.5 w-3.5 text-slate-500" />,
                action: () =>
                  smartInsertBlock(':Termo 1|Descrição objetiva do primeiro termo.\n:Termo 2|Descrição do segundo termo.'),
              },
              {
                label: 'WikiWiki: Atalho de comentários (#comment)',
                icon: <MessageSquare className="h-3.5 w-3.5 text-sky-600" />,
                action: () => smartInsertBlock('#comment'),
              },
              {
                label: 'WikiWiki: Leitura / Furigana (&ruby)',
                icon: <Omega className="h-3.5 w-3.5 text-rose-500" />,
                action: () =>
                  isVisual
                    ? visualRef.current?.insertText('&ruby(leitura){termo};')
                    : wrapSelection('&ruby(leitura){', '};', 'termo'),
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  item.action();
                  setPopover(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}

        {popover === 'templates' && (
          <div className="absolute top-full right-2 z-30 mt-1 flex max-h-80 w-80 flex-col gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold">Inserir predefinição no cursor</p>
              <span className="text-[10px] text-slate-500 tabular-nums">
                {groupedTemplates.common.length + groupedTemplates.admin.length} itens
              </span>
            </div>
            <input
              type="search"
              autoFocus
              value={tplQuery}
              onChange={(e) => setTplQuery(e.target.value)}
              placeholder="Buscar modelo ou {{tag}}..."
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="flex gap-1">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'common', label: 'Uso comum' },
                  { id: 'admin', label: 'Administrativas' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTplScope(tab.id)}
                  className={`flex-1 rounded-md px-2 py-1 text-[10px] font-medium ${
                    tplScope === tab.id
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
              {groupedTemplates.common.length === 0 && groupedTemplates.admin.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-slate-500">
                  Nenhuma predefinição encontrada.
                </p>
              ) : (
                <>
                  {groupedTemplates.common.length > 0 && (
                    <div className="space-y-0.5">
                      <p className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Uso comum
                      </p>
                      {groupedTemplates.common.map((tpl) => (
                        <button
                          key={tpl.templateId}
                          type="button"
                          onClick={() => {
                            smartInsertBlock(tpl.content);
                            setPopover(null);
                            setTplQuery('');
                          }}
                          className="flex w-full flex-col rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                            {tpl.name}
                          </span>
                          <span className="truncate font-mono-wiki text-[10px] text-sky-600 dark:text-sky-400">
                            {tpl.syntaxTag}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {groupedTemplates.admin.length > 0 && (
                    <div className="space-y-0.5">
                      <p className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Administrativas
                      </p>
                      {groupedTemplates.admin.map((tpl) => (
                        <button
                          key={tpl.templateId}
                          type="button"
                          onClick={() => {
                            smartInsertBlock(tpl.content);
                            setPopover(null);
                            setTplQuery('');
                          }}
                          className="flex w-full flex-col rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                            {tpl.name}
                          </span>
                          <span className="truncate font-mono-wiki text-[10px] text-amber-600 dark:text-amber-400">
                            {tpl.syntaxTag}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {popover === 'symbols' && (
          <div className="absolute top-full right-2 z-30 mt-1 w-60 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <p className="mb-1.5 text-[11px] font-semibold">Símbolos rápidos</p>
            <div className="grid grid-cols-6 gap-1">
              {SPECIAL_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => {
                    if (isVisual) visualRef.current?.insertText(sym);
                    else wrapSelection(sym, '', '');
                    setPopover(null);
                  }}
                  className="flex h-8 items-center justify-center rounded-md border border-slate-200 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Syntax Quick Guide */}
      {showHelp && (
        <div className="grid shrink-0 grid-cols-2 gap-x-4 gap-y-1 border-b border-slate-200 bg-sky-50/70 px-3.5 py-2.5 text-[11px] sm:grid-cols-4 dark:border-slate-800 dark:bg-sky-500/10">
          <span>
            <code className="font-mono-wiki">**negrito**</code> /{' '}
            <code className="font-mono-wiki">'''MW'''</code>
          </span>
          <span>
            <code className="font-mono-wiki">*itálico*</code> /{' '}
            <code className="font-mono-wiki">''MW''</code>
          </span>
          <span>
            <code className="font-mono-wiki">__sublinhado__</code> ·{' '}
            <code className="font-mono-wiki">~~tachado~~</code>
          </span>
          <span>
            <code className="font-mono-wiki">==destaque==</code> ·{' '}
            <code className="font-mono-wiki">^sup^ ~sub~</code>
          </span>
          <span>
            <code className="font-mono-wiki">== H2 ==</code> ·{' '}
            <code className="font-mono-wiki">=== H3 ===</code>
          </span>
          <span>
            <code className="font-mono-wiki">[[slug|Rótulo]]</code> ·{' '}
            <code className="font-mono-wiki">[[ref|Fonte]]</code>
          </span>
          <span>
            <code className="font-mono-wiki">- [ ] tarefa</code> ·{' '}
            <code className="font-mono-wiki">![alt](url)</code>
          </span>
          <span>
            <code className="font-mono-wiki">[[spoiler|Título]]...[[/spoiler]]</code>
          </span>
          <span>
            <code className="font-mono-wiki">[[tabview]] [[tab A]]...</code>
          </span>
          <span>
            <code className="font-mono-wiki">[[module ListPages]]</code>
          </span>
          <span>
            <code className="font-mono-wiki">[[include slug]]</code> ·{' '}
            <code className="font-mono-wiki">{'{{mono}}'}</code>
          </span>
          <span>
            <code className="font-mono-wiki">[[footnote]]...[[/footnote]]</code> ·{' '}
            <code className="font-mono-wiki">((nota))</code>
          </span>
          <span>
            <code className="font-mono-wiki">&amp;ruby(l){'{texto}'};</code> ·{' '}
            <code className="font-mono-wiki">%%tachado%%</code>
          </span>
          <span>
            <code className="font-mono-wiki">&amp;color(red){'{texto}'};</code> ·{' '}
            <code className="font-mono-wiki">&amp;tooltip(dica){'{t}'};</code>
          </span>
          <span>
            <code className="font-mono-wiki">#recent(10)</code> ·{' '}
            <code className="font-mono-wiki">#popular(10)</code>
          </span>
          <span>
            <code className="font-mono-wiki">#region(T)...#endregion</code> ·{' '}
            <code className="font-mono-wiki">:Termo|Def</code>
          </span>
        </div>
      )}

      {/* Editor + Live Preview Body */}
      <div
        className={`grid min-h-0 flex-1 ${
          viewMode === 'split'
            ? 'grid-cols-1 divide-y divide-slate-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0 dark:divide-slate-800'
            : 'grid-cols-1'
        }`}
      >
        {viewMode === 'visual' && (
          <VisualWikiEditor
            ref={visualRef}
            value={value}
            onCommit={commitChange}
            onNavigateSlug={onNavigateSlug}
            onOpenLinkPopover={() => togglePopover('link')}
            onUndo={handleUndo}
            onRedo={handleRedo}
            placeholder={placeholder}
            className={expanded ? 'h-full' : minHeightClass}
          />
        )}
        {(viewMode === 'write' || viewMode === 'split') && (
          <div className={`relative flex flex-1 flex-col ${expanded ? 'h-full' : ''}`}>
            <textarea
              ref={textareaRef}
              data-ctx-wiki-editor="true"
              value={value}
              maxLength={maxLength}
              onChange={(e) => {
                const nextVal = e.target.value;
                const caret = e.target.selectionStart ?? nextVal.length;
                commitChange(nextVal);
                detectInlineMentionAtCaret(nextVal, caret);
              }}
              onClick={(e) => {
                detectInlineMentionAtCaret(
                  e.currentTarget.value,
                  e.currentTarget.selectionStart ?? 0
                );
              }}
              onBlur={() => {
                window.setTimeout(() => setInlineMention(null), 150);
              }}
              onKeyDown={handleTextareaKeyDown}
              placeholder={placeholder}
              className={`w-full flex-1 resize-y bg-white p-4 font-mono-wiki text-xs leading-relaxed text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100 ${
                expanded ? 'h-full resize-none' : minHeightClass
              }`}
            />
            {inlineMention && (inlineMentionMatches.length > 0 || mentionLoading) && (
              <div className="absolute bottom-2 left-3 z-30 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-2.5 py-1.5 text-[10px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <AtSign className="h-3 w-3 text-sky-500" />
                    Mencionar usuário
                  </span>
                  <span className="font-normal text-slate-400">Enter / Esc</span>
                </div>
                {mentionLoading && inlineMentionMatches.length === 0 ? (
                  <div className="flex items-center gap-2 px-3 py-2 text-[11px] text-slate-500">
                    <Loader2 className="h-3 w-3 animate-spin text-sky-500" />
                    Buscando usuários...
                  </div>
                ) : (
                  <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                    {inlineMentionMatches.map((u, idx) => (
                      <li key={u.uid}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            insertUserMention(u);
                          }}
                          className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs ${
                            idx === inlineMention.activeIdx
                              ? 'bg-sky-50 text-sky-900 dark:bg-sky-500/20 dark:text-sky-100'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <UserAvatar
                            uid={u.uid}
                            fallbackUrl={u.photoURL}
                            displayName={u.displayName || 'Colaborador'}
                            className="h-6 w-6"
                            textClassName="text-[10px]"
                          />
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {u.displayName || 'Colaborador'}
                          </span>
                          <span className="shrink-0 text-[10px] text-slate-400">
                            {MENTION_ROLE_LABELS[u.role] ?? u.role}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
        {(viewMode === 'preview' || viewMode === 'split') && (
          <div
            className={`overflow-y-auto bg-slate-50/50 p-4 dark:bg-slate-900/40 ${
              expanded ? 'h-full' : minHeightClass
            }`}
          >
            {value.trim() ? (
              <WikiRenderer
                source={value}
                allPages={allPages}
                onNavigateSlug={onNavigateSlug}
              />
            ) : (
              <p className="text-xs italic text-slate-400">
                A prévia formatada aparecerá aqui em tempo real...
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom Status Bar */}
      <div
        className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/90 px-3 py-1.5 text-[11px] text-slate-500 tabular-nums dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400 ${
          expanded ? 'rounded-b-2xl' : 'rounded-b-xl'
        }`}
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-sky-700 dark:text-sky-400">
            {viewMode === 'visual'
              ? 'Modo Formatado (visual)'
              : viewMode === 'write'
                ? 'Modo Código (Wikitext)'
                : viewMode === 'split'
                  ? 'Modo Dividido (Código + Prévia)'
                  : 'Somente prévia'}
          </span>
          <span>{stats.words} palavras</span>
          <span>
            {stats.chars.toLocaleString('pt-BR')} / {maxLength.toLocaleString('pt-BR')} car.
          </span>
          <span>~{stats.readMin} min de leitura</span>
        </div>
        <div className="flex items-center gap-3">
          {stats.mentionsCount > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-400">
              <AtSign className="h-3 w-3" />
              {stats.mentionsCount} {stats.mentionsCount === 1 ? 'menção' : 'menções'}
            </span>
          )}
          <span>{stats.linksCount} links internos</span>
          <span>{stats.refsCount} referências</span>
        </div>
      </div>
    </div>
  );
}
