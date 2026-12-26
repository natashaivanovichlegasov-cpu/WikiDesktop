import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  BarChart3,
  Bold,
  BookOpen,
  Calendar,
  CaseSensitive,
  Check,
  CheckSquare,
  ChevronDown,
  Clock,
  Columns2,
  Copy,
  Download,
  FileCode2,
  FileDown,
  FilePlus2,
  FileText,
  FolderOpen,
  History,
  Highlighter,
  Image as ImageIcon,
  Indent,
  Info,
  Italic,
  LayoutTemplate,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  Minus,
  Omega,
  Outdent,
  Paintbrush,
  Palette,
  Pilcrow,
  Plus,
  Printer,
  Quote,
  Redo2,
  RemoveFormatting,
  Replace,
  RotateCcw,
  Ruler,
  Save,
  Search,
  SeparatorHorizontal,
  SpellCheck,
  Square,
  Stamp,
  Star,
  Strikethrough,
  Subscript,
  Superscript,
  Table2,
  Trash2,
  Underline,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildTocHtml,
  computeDocStats,
  computeReadabilityPtBr,
  createDocumentFromTemplate,
  DOC_FONT_SIZES,
  DOC_FONTS,
  DOC_HIGHLIGHT_COLORS,
  DOC_MARGIN_PRESETS,
  DOC_PAGE_COLORS,
  DOC_PAGE_SIZES,
  DOC_SPECIAL_CHARS,
  DOC_TEMPLATES,
  DOC_TEXT_COLORS,
  exportDocAsFodt,
  exportDocAsHtml,
  exportDocAsJson,
  exportDocAsMarkdown,
  exportDocAsText,
  exportDocAsWord,
  extractDocOutline,
  importDocFile,
  loadStoredDocs,
  makeDocId,
  printDocument,
  sanitizeDocHtml,
  saveStoredDocs,
  type DocComment,
  type DocMarginPreset,
  type DocOrientation,
  type DocPageSize,
  type DocRevision,
  type TextDocument,
} from '../lib/docsCodec';

interface DocsEditorWindowProps {
  authorName?: string;
  onDirtyChange?: (dirty: boolean) => void;
}

type RibbonTab = 'home' | 'insert' | 'layout' | 'review' | 'file';
type LeftTab = 'outline' | 'docs';
type RightPanel = null | 'comments' | 'history' | 'find';

const LINE_SPACINGS = ['1', '1.15', '1.5', '2', '2.5'] as const;

const STYLE_OPTIONS: Array<{ label: string; tag: string; sampleClass: string }> = [
  { label: 'Texto normal', tag: 'P', sampleClass: 'text-xs font-normal' },
  { label: 'Título 1', tag: 'H1', sampleClass: 'text-base font-bold' },
  { label: 'Título 2', tag: 'H2', sampleClass: 'text-sm font-bold' },
  { label: 'Título 3', tag: 'H3', sampleClass: 'text-xs font-bold' },
  { label: 'Título 4', tag: 'H4', sampleClass: 'text-[11px] font-semibold uppercase' },
  { label: 'Citação', tag: 'BLOCKQUOTE', sampleClass: 'text-xs italic text-slate-500' },
  { label: 'Código', tag: 'PRE', sampleClass: 'text-[11px] font-mono-wiki' },
];

function isSafeExternalUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^(https?:\/\/|mailto:|#|data:image\/(png|jpeg|jpg|gif|webp);base64,)/i.test(trimmed);
}

function getSelectedTableCell(): HTMLTableCellElement | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  let node: Node | null = sel.anchorNode;
  while (node) {
    if (node instanceof HTMLTableCellElement) return node;
    node = node.parentNode;
  }
  return null;
}

function getSelectedHeadingOrBlock(root: HTMLElement): HTMLElement | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  let node: Node | null = sel.anchorNode;
  while (node && node !== root) {
    if (
      node instanceof HTMLElement &&
      /^(P|DIV|H1|H2|H3|H4|H5|H6|LI|BLOCKQUOTE)$/.test(node.tagName)
    ) {
      return node;
    }
    node = node.parentNode;
  }
  return null;
}

function HorizontalRuler({
  pageWidthPx,
  leftMarginPx,
  rightMarginPx,
}: {
  pageWidthPx: number;
  leftMarginPx: number;
  rightMarginPx: number;
}) {
  const cmPx = 37.8; // ~96dpi
  const totalCm = Math.floor(pageWidthPx / cmPx);
  const ticks = Array.from({ length: totalCm + 1 }, (_, i) => i);

  return (
    <div
      className="relative mx-auto flex h-5 shrink-0 select-none items-end overflow-hidden border border-slate-300 bg-white text-[9px] text-slate-500 dark:border-slate-600 dark:bg-slate-200 dark:text-slate-600"
      style={{ width: `${pageWidthPx}px` }}
      aria-hidden="true"
    >
      {/* Left margin tint */}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 bg-slate-200/80"
        style={{ width: `${leftMarginPx}px` }}
      />
      {/* Right margin tint */}
      <div
        className="pointer-events-none absolute inset-y-0 right-0 bg-slate-200/80"
        style={{ width: `${rightMarginPx}px` }}
      />
      {ticks.map((cm) => {
        const x = cm * cmPx;
        return (
          <React.Fragment key={cm}>
            <div
              className="absolute bottom-0 h-2.5 w-px bg-slate-400"
              style={{ left: `${x}px` }}
            />
            {cm > 0 && (
              <span
                className="absolute top-0.5 -translate-x-1/2 font-mono-wiki text-[8px] font-medium text-slate-600"
                style={{ left: `${x}px` }}
              >
                {cm}
              </span>
            )}
            {cm < totalCm && (
              <div
                className="absolute bottom-0 h-1.5 w-px bg-slate-300"
                style={{ left: `${x + cmPx / 2}px` }}
              />
            )}
          </React.Fragment>
        );
      })}
      {/* Left/Right margin markers */}
      <div
        className="pointer-events-none absolute bottom-0 h-0 w-0 border-r-[4px] border-b-[5px] border-l-[4px] border-r-transparent border-b-sky-600 border-l-transparent"
        style={{ left: `${leftMarginPx - 4}px` }}
      />
      <div
        className="pointer-events-none absolute bottom-0 h-0 w-0 border-r-[4px] border-b-[5px] border-l-[4px] border-r-transparent border-b-sky-600 border-l-transparent"
        style={{ left: `${pageWidthPx - rightMarginPx - 4}px` }}
      />
    </div>
  );
}

export function DocsEditorWindow({
  authorName = 'Você',
  onDirtyChange,
}: DocsEditorWindowProps) {
  const [docs, setDocs] = useState<TextDocument[]>(() => {
    const existing = loadStoredDocs();
    if (existing.length > 0) return existing;
    const starter = createDocumentFromTemplate(DOC_TEMPLATES[1]);
    saveStoredDocs([starter]);
    return [starter];
  });
  const [activeDocId, setActiveDocId] = useState<string>(() => docs[0]?.id ?? '');
  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('home');
  const [leftOpen, setLeftOpen] = useState(true);
  const [leftTab, setLeftTab] = useState<LeftTab>('outline');
  const [rightPanel, setRightPanel] = useState<RightPanel>(null);
  const [showRuler, setShowRuler] = useState(true);
  const [spellCheck, setSpellCheck] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [docSearch, setDocSearch] = useState('');
  const [statusMsg, setStatusMsg] = useState<string>('Salvo automaticamente');
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Active formatting states
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    sub: false,
    sup: false,
    ul: false,
    ol: false,
    align: 'left' as 'left' | 'center' | 'right' | 'justify',
    fontName: DOC_FONTS[0].value,
    fontSizePx: 15,
    inTable: false,
  });

  // Popovers inside ribbon
  const [colorOpen, setColorOpen] = useState(false);
  const [highlightOpen, setHighlightOpen] = useState(false);
  const [tableGridOpen, setTableGridOpen] = useState(false);
  const [tableHover, setTableHover] = useState<{ r: number; c: number }>({ r: 3, c: 3 });
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkText, setLinkText] = useState('');
  const [symbolOpen, setSymbolOpen] = useState(false);
  const [spacingOpen, setSpacingOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [imgUrlOpen, setImgUrlOpen] = useState(false);
  const [imgUrl, setImgUrl] = useState('');
  const [formatPainterStyle, setFormatPainterStyle] = useState<string | null>(null);
  const [showFormattingMarks, setShowFormattingMarks] = useState(false);
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  const [watermarkOpen, setWatermarkOpen] = useState(false);
  const [fieldsOpen, setFieldsOpen] = useState(false);

  // Header/footer inline edit state
  const [editingHeader, setEditingHeader] = useState(false);
  const [editingFooter, setEditingFooter] = useState(false);

  // Find & Replace
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [findCaseSensitive, setFindCaseSensitive] = useState(false);
  const [findMatchesCount, setFindMatchesCount] = useState(0);

  // Comments
  const [newCommentText, setNewCommentText] = useState('');
  const [newCommentQuote, setNewCommentQuote] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [showResolvedComments, setShowResolvedComments] = useState(false);

  // Version History
  const [revisionLabel, setRevisionLabel] = useState('');

  // Confirm delete inline state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) ?? docs[0],
    [docs, activeDocId]
  );

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Persist docs whenever updated
  useEffect(() => {
    saveStoredDocs(docs);
  }, [docs]);

  // Sync contentEditable HTML when switching documents
  const lastLoadedDocIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeDoc || !editorRef.current) return;
    if (lastLoadedDocIdRef.current !== activeDoc.id) {
      editorRef.current.innerHTML = activeDoc.contentHtml || '<p><br></p>';
      lastLoadedDocIdRef.current = activeDoc.id;
    }
  }, [activeDoc]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const updateActiveDoc = useCallback(
    (updater: (doc: TextDocument) => TextDocument) => {
      setDocs((prev) =>
        prev.map((d) => (d.id === activeDocId ? updater({ ...d, updatedAt: new Date().toISOString() }) : d))
      );
    },
    [activeDocId]
  );

  const syncEditorContent = useCallback(
    (immediate = false) => {
      if (!editorRef.current) return;
      const html = editorRef.current.innerHTML;
      setStatusMsg('Salvando…');
      onDirtyChange?.(true);
      const commit = () => {
        setDocs((prev) =>
          prev.map((d) =>
            d.id === activeDocId
              ? { ...d, contentHtml: html, updatedAt: new Date().toISOString() }
              : d
          )
        );
        setStatusMsg('Salvo automaticamente');
        onDirtyChange?.(false);
      };
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (immediate) commit();
      else saveTimerRef.current = window.setTimeout(commit, 220);
    },
    [activeDocId, onDirtyChange]
  );

  const refreshActiveFormats = useCallback(() => {
    try {
      const align = document.queryCommandState('justifyCenter')
        ? 'center'
        : document.queryCommandState('justifyRight')
          ? 'right'
          : document.queryCommandState('justifyFull')
            ? 'justify'
            : 'left';
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strike: document.queryCommandState('strikeThrough'),
        sub: document.queryCommandState('subscript'),
        sup: document.queryCommandState('superscript'),
        ul: document.queryCommandState('insertUnorderedList'),
        ol: document.queryCommandState('insertOrderedList'),
        align,
        fontName: document.queryCommandValue('fontName') || DOC_FONTS[0].value,
        fontSizePx: activeFormats.fontSizePx,
        inTable: Boolean(getSelectedTableCell()),
      });
    } catch {
      // ignore command state errors when focus is outside editor
    }
  }, [activeFormats.fontSizePx]);

  useEffect(() => {
    const onSelChange = () => {
      const sel = window.getSelection();
      if (!sel || !editorRef.current) return;
      if (editorRef.current.contains(sel.anchorNode)) {
        refreshActiveFormats();
      }
    };
    document.addEventListener('selectionchange', onSelChange);
    return () => document.removeEventListener('selectionchange', onSelChange);
  }, [refreshActiveFormats]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    editorRef.current?.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const exec = useCallback(
    (cmd: string, value?: string) => {
      editorRef.current?.focus();
      try {
        document.execCommand(cmd, false, value);
      } catch {
        // ignore unsupported command
      }
      refreshActiveFormats();
      syncEditorContent(true);
    },
    [refreshActiveFormats, syncEditorContent]
  );

  const applyFontSizePx = (px: number) => {
    const clamped = Math.max(8, Math.min(72, px));
    editorRef.current?.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      document.execCommand('fontSize', false, '7');
      editorRef.current?.querySelectorAll('font[size="7"]').forEach((fontEl) => {
        const span = document.createElement('span');
        span.style.fontSize = `${clamped}pt`;
        span.innerHTML = fontEl.innerHTML;
        fontEl.replaceWith(span);
      });
    } else {
      const block = editorRef.current ? getSelectedHeadingOrBlock(editorRef.current) : null;
      if (block) block.style.fontSize = `${clamped}pt`;
    }
    setActiveFormats((f) => ({ ...f, fontSizePx: clamped }));
    syncEditorContent(true);
  };

  const applyLineSpacing = (spacing: string) => {
    if (!editorRef.current) return;
    const block = getSelectedHeadingOrBlock(editorRef.current);
    if (block) {
      block.style.lineHeight = spacing;
      syncEditorContent(true);
    } else {
      editorRef.current.style.lineHeight = spacing;
    }
    setSpacingOpen(false);
    flash('ok', `Espaçamento entre linhas ajustado para ${spacing}×.`);
  };

  const applyTextTransform = (mode: 'upper' | 'lower' | 'title') => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      flash('err', 'Selecione um trecho de texto para alterar maiúsculas/minúsculas.');
      return;
    }
    const text = sel.toString();
    const transformed =
      mode === 'upper'
        ? text.toUpperCase()
        : mode === 'lower'
          ? text.toLowerCase()
          : text.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
    document.execCommand('insertText', false, transformed);
    setCaseOpen(false);
    syncEditorContent(true);
  };

  const handleFormatPainterClick = () => {
    if (formatPainterStyle) {
      setFormatPainterStyle(null);
      return;
    }
    const sel = window.getSelection();
    if (!sel || !sel.anchorNode) {
      flash('err', 'Coloque o cursor em um texto formatado para copiar o estilo.');
      return;
    }
    const el =
      sel.anchorNode instanceof HTMLElement ? sel.anchorNode : sel.anchorNode.parentElement;
    if (!el) return;
    const cs = window.getComputedStyle(el);
    const css = `font-family:${cs.fontFamily};font-size:${cs.fontSize};font-weight:${cs.fontWeight};font-style:${cs.fontStyle};color:${cs.color};background-color:${cs.backgroundColor};text-decoration:${cs.textDecorationLine};`;
    setFormatPainterStyle(css);
    flash('ok', 'Pincel ativo: selecione o texto onde deseja aplicar o estilo.');
  };

  const handleEditorMouseUp = () => {
    if (!formatPainterStyle) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString();
    if (!text) return;
    const spanHtml = `<span style="${formatPainterStyle}">${text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')}</span>`;
    document.execCommand('insertHTML', false, spanHtml);
    setFormatPainterStyle(null);
    syncEditorContent(true);
  };

  const insertHtml = (html: string) => {
    editorRef.current?.focus();
    document.execCommand('insertHTML', false, html);
    syncEditorContent(true);
  };

  const insertTable = (rows: number, cols: number) => {
    const headerCells = Array.from(
      { length: cols },
      (_, i) => `<th style="border:1px solid #cbd5e1;padding:6px 10px;background:#f1f5f9;text-align:left;">Coluna ${i + 1}</th>`
    ).join('');
    const bodyRows = Array.from({ length: Math.max(1, rows - 1) }, () => {
      const tds = Array.from(
        { length: cols },
        () => '<td style="border:1px solid #cbd5e1;padding:6px 10px;"><br></td>'
      ).join('');
      return `<tr>${tds}</tr>`;
    }).join('');
    insertHtml(
      `<table style="width:100%;border-collapse:collapse;margin:10px 0;"><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table><p><br></p>`
    );
    setTableGridOpen(false);
    flash('ok', `Tabela ${rows}×${cols} inserida.`);
  };

  const modifyTable = (action: 'addRow' | 'delRow' | 'addCol' | 'delCol' | 'delete') => {
    const cell = getSelectedTableCell();
    if (!cell) {
      flash('err', 'Clique dentro de uma célula da tabela.');
      return;
    }
    const row = cell.parentElement as HTMLTableRowElement | null;
    const table = cell.closest('table');
    if (!row || !table) return;

    if (action === 'delete') {
      table.remove();
    } else if (action === 'addRow') {
      const newRow = document.createElement('tr');
      const cols = row.cells.length;
      for (let i = 0; i < cols; i++) {
        const td = document.createElement('td');
        td.style.cssText = 'border:1px solid #cbd5e1;padding:6px 10px;';
        td.innerHTML = '<br>';
        newRow.appendChild(td);
      }
      row.after(newRow);
    } else if (action === 'delRow') {
      if (table.rows.length <= 1) table.remove();
      else row.remove();
    } else if (action === 'addCol') {
      const idx = cell.cellIndex;
      Array.from(table.rows).forEach((r) => {
        const isHead = r.parentElement?.tagName === 'THEAD';
        const c = document.createElement(isHead ? 'th' : 'td');
        c.style.cssText = isHead
          ? 'border:1px solid #cbd5e1;padding:6px 10px;background:#f1f5f9;text-align:left;'
          : 'border:1px solid #cbd5e1;padding:6px 10px;';
        c.innerHTML = isHead ? 'Nova col.' : '<br>';
        if (r.cells[idx]) r.cells[idx].after(c);
        else r.appendChild(c);
      });
    } else if (action === 'delCol') {
      const idx = cell.cellIndex;
      if (row.cells.length <= 1) table.remove();
      else {
        Array.from(table.rows).forEach((r) => {
          if (r.cells[idx]) r.deleteCell(idx);
        });
      }
    }
    refreshActiveFormats();
    syncEditorContent(true);
  };

  const insertChecklistItem = () => {
    insertHtml(
      '<p style="display:flex;align-items:center;gap:8px;margin:4px 0;"><input type="checkbox" style="width:14px;height:14px;accent-color:#2563eb;" /> <span>Item da tarefa</span></p>'
    );
  };

  const insertCallout = (kind: 'info' | 'warn' | 'ok') => {
    const map = {
      info: { bg: '#eff6ff', border: '#3b82f6', title: 'Informação', color: '#1e3a8a' },
      warn: { bg: '#fffbeb', border: '#f59e0b', title: 'Atenção', color: '#92400e' },
      ok: { bg: '#f0fdf4', border: '#22c55e', title: 'Destaque', color: '#166534' },
    }[kind];
    insertHtml(
      `<div style="background:${map.bg};border-left:4px solid ${map.border};padding:10px 14px;margin:10px 0;border-radius:4px;color:${map.color};"><strong>${map.title}:</strong> Digite seu texto aqui…</div><p><br></p>`
    );
  };

  const handleInsertLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSafeExternalUrl(linkUrl)) {
      flash('err', 'URL inválida. Use https://, http:// ou mailto:.');
      return;
    }
    restoreSelection();
    const label = linkText.trim() || linkUrl.trim();
    insertHtml(
      `<a href="${linkUrl.trim().replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;text-decoration:underline;">${label.replace(/</g, '&lt;')}</a>`
    );
    setLinkOpen(false);
    setLinkUrl('https://');
    setLinkText('');
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      flash('err', 'Selecione um arquivo de imagem válido.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      flash('err', 'Imagem muito grande (máx. 3 MB para salvamento local).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (isSafeExternalUrl(dataUrl)) {
        insertHtml(
          `<figure style="margin:12px 0;text-align:center;"><img src="${dataUrl}" alt="${file.name.replace(/"/g, '')}" style="max-width:100%;height:auto;border-radius:4px;" /><figcaption style="font-size:9.5pt;color:#64748b;margin-top:4px;">${file.name.replace(/</g, '')}</figcaption></figure><p><br></p>`
        );
        flash('ok', `Imagem "${file.name}" inserida.`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleInsertImageUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSafeExternalUrl(imgUrl)) {
      flash('err', 'URL de imagem inválida.');
      return;
    }
    insertHtml(
      `<p style="text-align:center;"><img src="${imgUrl.trim().replace(/"/g, '&quot;')}" alt="Imagem" style="max-width:100%;height:auto;border-radius:4px;" /></p><p><br></p>`
    );
    setImgUrl('');
    setImgUrlOpen(false);
  };

  const handleCreateDoc = (tpl = DOC_TEMPLATES[0]) => {
    const next = createDocumentFromTemplate(tpl);
    setDocs((prev) => [next, ...prev]);
    setActiveDocId(next.id);
    setTemplatesOpen(false);
    setRibbonTab('home');
    flash('ok', `Criado: ${tpl.name}`);
  };

  const handleDuplicateDoc = () => {
    if (!activeDoc) return;
    const now = new Date().toISOString();
    const copy: TextDocument = {
      ...activeDoc,
      id: makeDocId('doc'),
      title: `${activeDoc.title} (cópia)`,
      comments: [],
      revisions: [],
      createdAt: now,
      updatedAt: now,
    };
    setDocs((prev) => [copy, ...prev]);
    setActiveDocId(copy.id);
    flash('ok', 'Cópia criada.');
  };

  const handleDeleteDoc = (id: string) => {
    if (docs.length <= 1) {
      flash('err', 'É necessário manter pelo menos um documento.');
      return;
    }
    const nextList = docs.filter((d) => d.id !== id);
    setDocs(nextList);
    if (activeDocId === id) setActiveDocId(nextList[0].id);
    setConfirmDeleteId(null);
    flash('ok', 'Documento excluído.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { title, contentHtml } = await importDocFile(file);
      const now = new Date().toISOString();
      const doc: TextDocument = {
        ...createDocumentFromTemplate(DOC_TEMPLATES[0]),
        title,
        contentHtml,
        createdAt: now,
        updatedAt: now,
      };
      setDocs((prev) => [doc, ...prev]);
      setActiveDocId(doc.id);
      flash('ok', `Arquivo "${file.name}" importado!`);
    } catch {
      flash('err', 'Não foi possível ler o arquivo selecionado.');
    }
  };

  const handleSaveSnapshot = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeDoc || !editorRef.current) return;
    const html = editorRef.current.innerHTML;
    const st = computeDocStats(html);
    const rev: DocRevision = {
      id: makeDocId('rev'),
      label: revisionLabel.trim() || `Versão ${activeDoc.revisions.length + 1}`,
      savedAt: new Date().toISOString(),
      contentHtml: html,
      wordCount: st.words,
    };
    updateActiveDoc((d) => ({ ...d, contentHtml: html, revisions: [rev, ...d.revisions].slice(0, 30) }));
    setRevisionLabel('');
    flash('ok', `Versão "${rev.label}" salva no histórico.`);
  };

  const handleRestoreSnapshot = (rev: DocRevision) => {
    if (!editorRef.current) return;
    editorRef.current.innerHTML = rev.contentHtml;
    updateActiveDoc((d) => ({ ...d, contentHtml: rev.contentHtml }));
    flash('ok', `Restaurada versão "${rev.label}".`);
  };

  // Comments
  const openAddComment = () => {
    const sel = window.getSelection();
    const quote = sel && !sel.isCollapsed ? sel.toString().trim().slice(0, 120) : '';
    setNewCommentQuote(quote);
    setRightPanel('comments');
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newCommentText.trim();
    if (!text) return;
    const comment: DocComment = {
      id: makeDocId('cmt'),
      quote: newCommentQuote,
      text,
      author: authorName,
      createdAt: new Date().toISOString(),
      resolved: false,
      replies: [],
    };
    updateActiveDoc((d) => ({ ...d, comments: [comment, ...d.comments] }));
    setNewCommentText('');
    setNewCommentQuote('');
    flash('ok', 'Comentário adicionado.');
  };

  const handleReplyComment = (commentId: string) => {
    const text = (replyDrafts[commentId] ?? '').trim();
    if (!text) return;
    updateActiveDoc((d) => ({
      ...d,
      comments: d.comments.map((c) =>
        c.id === commentId
          ? {
              ...c,
              replies: [
                ...c.replies,
                { id: makeDocId('rep'), author: authorName, text, createdAt: new Date().toISOString() },
              ],
            }
          : c
      ),
    }));
    setReplyDrafts((prev) => ({ ...prev, [commentId]: '' }));
  };

  // Find & Replace counting + replace
  useEffect(() => {
    if (!findQuery || !editorRef.current) {
      setFindMatchesCount(0);
      return;
    }
    const text = editorRef.current.innerText || '';
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, findCaseSensitive ? 'g' : 'gi');
    setFindMatchesCount((text.match(regex) || []).length);
  }, [findQuery, findCaseSensitive, activeDoc?.contentHtml]);

  const handleFindNext = () => {
    if (!findQuery) return;
    const findFn = (window as unknown as { find?: (q: string, cs?: boolean, bw?: boolean, wrap?: boolean) => boolean }).find;
    if (typeof findFn === 'function') {
      findFn(findQuery, findCaseSensitive, false, true);
    }
  };

  const handleReplaceAll = () => {
    if (!findQuery || !editorRef.current) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, findCaseSensitive ? 'g' : 'gi');
    let count = 0;
    const walker = document.createTreeWalker(editorRef.current, NodeFilter.SHOW_TEXT);
    let node: Node | null = walker.nextNode();
    while (node) {
      const val = node.nodeValue || '';
      if (regex.test(val)) {
        const replaced = val.replace(regex, () => {
          count++;
          return replaceQuery;
        });
        node.nodeValue = replaced;
      }
      node = walker.nextNode();
    }
    if (count > 0) {
      syncEditorContent(true);
      flash('ok', `${count} ocorrência(s) substituída(s).`);
    } else {
      flash('err', 'Nenhuma ocorrência encontrada.');
    }
  };

  const scrollToHeading = (index: number) => {
    const headings = editorRef.current?.querySelectorAll('h1, h2, h3, h4');
    const target = headings?.[index];
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.style.outline = '2px solid #38bdf8';
      target.style.outlineOffset = '4px';
      window.setTimeout(() => {
        target.style.outline = '';
        target.style.outlineOffset = '';
      }, 1200);
    }
  };

  // Global keyboard shortcuts scoped to editor window
  const handleContainerKeyDown = (e: React.KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    const key = e.key.toLowerCase();
    if (key === 'f') {
      e.preventDefault();
      setRightPanel('find');
    } else if (key === 's') {
      e.preventDefault();
      syncEditorContent(true);
      handleSaveSnapshot();
    } else if (key === 'p') {
      e.preventDefault();
      if (activeDoc) printDocument(activeDoc);
    }
  };

  const stats = useMemo(
    () => computeDocStats(activeDoc?.contentHtml ?? ''),
    [activeDoc?.contentHtml]
  );
  const readability = useMemo(
    () => (propertiesOpen ? computeReadabilityPtBr(activeDoc?.contentHtml ?? '') : null),
    [propertiesOpen, activeDoc?.contentHtml]
  );
  const outline = useMemo(
    () => extractDocOutline(activeDoc?.contentHtml ?? ''),
    [activeDoc?.contentHtml]
  );

  const handleInsertToc = () => {
    if (!editorRef.current) return;
    const tocHtml = buildTocHtml(editorRef.current.innerHTML);
    insertHtml(tocHtml);
    flash('ok', 'Sumário automático inserido.');
  };

  const handleInsertFootnote = () => {
    if (!editorRef.current) return;
    const existing = editorRef.current.querySelectorAll('aside[data-footnote="true"], .doc-footnote').length;
    const num = existing + 1;
    insertHtml(`<sup style="color:#2563eb;font-weight:600;">[${num}]</sup>`);
    const noteEl = document.createElement('aside');
    noteEl.setAttribute('data-footnote', 'true');
    noteEl.className = 'doc-footnote';
    noteEl.style.cssText =
      'border-top:1px solid #cbd5e1;margin-top:14px;padding-top:6px;font-size:9pt;color:#475569;';
    noteEl.innerHTML = `<strong>[${num}]</strong> Nota de rodapé — clique para editar.`;
    editorRef.current.appendChild(noteEl);
    syncEditorContent(true);
    flash('ok', `Nota de rodapé [${num}] inserida.`);
  };

  const handleInsertField = (kind: 'date' | 'time' | 'author' | 'words') => {
    const now = new Date();
    const safeAuthor = authorName.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const htmlMap = {
      date: `<span style="background:#f1f5f9;padding:0 3px;border-radius:2px;">${now.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}</span>`,
      time: `<span style="background:#f1f5f9;padding:0 3px;border-radius:2px;">${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>`,
      author: `<span style="background:#f1f5f9;padding:0 3px;border-radius:2px;">${safeAuthor}</span>`,
      words: `<span style="background:#f1f5f9;padding:0 3px;border-radius:2px;">${stats.words} palavras</span>`,
    };
    insertHtml(htmlMap[kind]);
    setFieldsOpen(false);
  };

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter((d) => d.title.toLowerCase().includes(q));
  }, [docs, docSearch]);

  if (!activeDoc) return null;

  const pageDef = DOC_PAGE_SIZES[activeDoc.pageSize];
  const marginDef = DOC_MARGIN_PRESETS[activeDoc.marginPreset];
  const pageWidthPx = activeDoc.orientation === 'landscape' ? pageDef.hPx : pageDef.wPx;
  const pageMinHeightPx = activeDoc.orientation === 'landscape' ? pageDef.wPx : pageDef.hPx;
  const openCommentsCount = activeDoc.comments.filter((c) => !c.resolved).length;
  const visibleComments = showResolvedComments
    ? activeDoc.comments
    : activeDoc.comments.filter((c) => !c.resolved);

  const tbtn = (active?: boolean) =>
    `inline-flex h-7 items-center justify-center gap-1 rounded px-1.5 text-[11px] font-medium transition-colors ${
      active
        ? 'bg-sky-100 text-sky-700 ring-1 ring-sky-300 dark:bg-sky-500/20 dark:text-sky-300 dark:ring-sky-500/40'
        : 'text-slate-700 hover:bg-slate-200/80 dark:text-slate-200 dark:hover:bg-slate-700/80'
    }`;

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      onKeyDown={handleContainerKeyDown}
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".fodt,.xml,.html,.htm,.doc,.md,.markdown,.txt,.json"
        className="hidden"
        onChange={handleImportFile}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageUpload}
      />

      {/* Top Google Docs-style Header */}
      {!focusMode && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-sm">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={activeDoc.title}
                  onChange={(e) => updateActiveDoc((d) => ({ ...d, title: e.target.value }))}
                  aria-label="Título do documento"
                  className="min-w-0 max-w-xs truncate rounded border border-transparent bg-transparent px-1 py-0.5 text-sm font-semibold hover:border-slate-300 focus:border-sky-500 focus:bg-white focus:outline-none dark:hover:border-slate-600 dark:focus:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() => updateActiveDoc((d) => ({ ...d, starred: !d.starred }))}
                  title="Favoritar documento"
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      activeDoc.starred ? 'fill-amber-400 text-amber-400' : ''
                    }`}
                  />
                </button>
                <span className="hidden text-[10px] text-slate-400 sm:inline">{statusMsg}</span>
              </div>
              {/* Ribbon Tabs */}
              <div className="flex items-center gap-0.5 text-[11px]">
                {(
                  [
                    ['file', 'Arquivo'],
                    ['home', 'Início'],
                    ['insert', 'Inserir'],
                    ['layout', 'Layout'],
                    ['review', 'Revisão'],
                  ] as Array<[RibbonTab, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRibbonTab(key)}
                    className={`rounded-t px-2.5 py-0.5 font-medium transition-colors ${
                      ribbonTab === key
                        ? 'bg-slate-100 font-semibold text-blue-700 dark:bg-slate-800 dark:text-sky-300'
                        : 'text-slate-600 hover:bg-slate-100/70 dark:text-slate-400 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTemplatesOpen(true)}
              className="hidden items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 sm:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <LayoutTemplate className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
              Modelos
            </button>
            <button
              type="button"
              onClick={() => setRightPanel((p) => (p === 'comments' ? null : 'comments'))}
              title="Comentários"
              className={`relative inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
                rightPanel === 'comments'
                  ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-sky-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              {openCommentsCount > 0 && (
                <span className="rounded-full bg-blue-600 px-1.5 text-[9px] font-bold text-white">
                  {openCommentsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setRightPanel((p) => (p === 'history' ? null : 'history'))}
              title="Histórico de versões"
              className={`inline-flex items-center rounded-md border p-1.5 ${
                rightPanel === 'history'
                  ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-sky-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <History className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => printDocument(activeDoc)}
              title="Imprimir / Salvar como PDF (Ctrl+P)"
              className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar
                <ChevronDown className="h-3 w-3" />
              </button>
              {exportMenuOpen && (
                <div
                  className="absolute right-0 z-50 mt-1 w-48 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                  onMouseLeave={() => setExportMenuOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => {
                      exportDocAsFodt(activeDoc);
                      setExportMenuOpen(false);
                      flash('ok', 'Exportado para LibreOffice Writer (.fodt).');
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FileDown className="h-3.5 w-3.5 text-sky-600" />
                    LibreOffice Writer (.fodt)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportDocAsWord(activeDoc);
                      setExportMenuOpen(false);
                      flash('ok', 'Exportado para Microsoft Word (.doc).');
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FileDown className="h-3.5 w-3.5 text-blue-600" />
                    Microsoft Word (.doc)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      printDocument(activeDoc);
                      setExportMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Printer className="h-3.5 w-3.5 text-rose-500" />
                    Imprimir / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportDocAsHtml(activeDoc);
                      setExportMenuOpen(false);
                      flash('ok', 'Exportado para HTML (.html).');
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FileCode2 className="h-3.5 w-3.5 text-amber-500" />
                    Página Web (.html)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportDocAsMarkdown(activeDoc);
                      setExportMenuOpen(false);
                      flash('ok', 'Exportado para Markdown (.md).');
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FileText className="h-3.5 w-3.5 text-emerald-500" />
                    Markdown (.md)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportDocAsJson(activeDoc);
                      setExportMenuOpen(false);
                      flash('ok', 'Exportado para JSON (.json).');
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FileCode2 className="h-3.5 w-3.5 text-violet-500" />
                    Dados JSON (.json)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportDocAsText(activeDoc);
                      setExportMenuOpen(false);
                      flash('ok', 'Exportado para Texto simples (.txt).');
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FileText className="h-3.5 w-3.5 text-slate-400" />
                    Texto simples (.txt)
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Always-visible Sticky Ribbon Toolbar */}
      <div className="relative z-30 flex shrink-0 flex-wrap items-center gap-1 border-b border-slate-300 bg-slate-50 px-2.5 py-1 shadow-sm dark:border-slate-700 dark:bg-slate-800/95">
        {focusMode && (
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            className="mr-1 inline-flex items-center gap-1 rounded bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white"
          >
            <Minimize2 className="h-3 w-3" /> Sair do Foco
          </button>
        )}

        {/* HOME TAB */}
        {ribbonTab === 'home' && (
          <>
            <button type="button" onClick={() => exec('undo')} title="Desfazer (Ctrl+Z)" className={tbtn()}>
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('redo')} title="Refazer (Ctrl+Y)" className={tbtn()}>
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFormatPainterClick}
              title="Pincel de formatação"
              className={tbtn(Boolean(formatPainterStyle))}
            >
              <Paintbrush className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />

            {/* Style selector */}
            <select
              aria-label="Estilo de parágrafo"
              defaultValue="P"
              onChange={(e) => {
                exec('formatBlock', e.target.value);
                e.target.value = 'P';
              }}
              className="h-7 rounded border border-slate-300 bg-white px-1.5 text-[11px] focus:border-blue-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900"
            >
              {STYLE_OPTIONS.map((st) => (
                <option key={st.tag} value={st.tag}>
                  {st.label}
                </option>
              ))}
            </select>

            {/* Font family */}
            <select
              aria-label="Fonte"
              onChange={(e) => exec('fontName', e.target.value)}
              className="h-7 max-w-[125px] rounded border border-slate-300 bg-white px-1.5 text-[11px] focus:border-blue-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900"
            >
              {DOC_FONTS.map((f) => (
                <option key={f.label} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>

            {/* Font size stepper */}
            <div className="flex items-center rounded border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => applyFontSizePx(activeFormats.fontSizePx - 1)}
                className="px-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Diminuir fonte"
              >
                <Minus className="h-3 w-3" />
              </button>
              <select
                aria-label="Tamanho da fonte"
                value={activeFormats.fontSizePx}
                onChange={(e) => applyFontSizePx(Number(e.target.value))}
                className="h-6 w-11 bg-transparent text-center font-mono-wiki text-[11px] focus:outline-none"
              >
                {DOC_FONT_SIZES.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
                {!DOC_FONT_SIZES.includes(activeFormats.fontSizePx) && (
                  <option value={activeFormats.fontSizePx}>{activeFormats.fontSizePx}</option>
                )}
              </select>
              <button
                type="button"
                onClick={() => applyFontSizePx(activeFormats.fontSizePx + 1)}
                className="px-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Aumentar fonte"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>

            <div className="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />

            <button type="button" onClick={() => exec('bold')} title="Negrito (Ctrl+B)" className={tbtn(activeFormats.bold)}>
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('italic')} title="Itálico (Ctrl+I)" className={tbtn(activeFormats.italic)}>
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('underline')} title="Sublinhado (Ctrl+U)" className={tbtn(activeFormats.underline)}>
              <Underline className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('strikeThrough')} title="Tachado" className={tbtn(activeFormats.strike)}>
              <Strikethrough className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('subscript')} title="Subscrito" className={tbtn(activeFormats.sub)}>
              <Subscript className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('superscript')} title="Sobrescrito" className={tbtn(activeFormats.sup)}>
              <Superscript className="h-3.5 w-3.5" />
            </button>

            {/* Text Color */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  saveSelection();
                  setColorOpen((v) => !v);
                  setHighlightOpen(false);
                }}
                title="Cor do texto"
                className={tbtn()}
              >
                <Palette className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
              </button>
              {colorOpen && (
                <div className="absolute left-0 z-50 mt-1 grid w-44 grid-cols-6 gap-1 rounded-lg border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {DOC_TEXT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => {
                        restoreSelection();
                        exec('foreColor', hex);
                        setColorOpen(false);
                      }}
                      className="h-5 w-5 rounded border border-slate-300 transition-transform hover:scale-110"
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Highlight Color */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  saveSelection();
                  setHighlightOpen((v) => !v);
                  setColorOpen(false);
                }}
                title="Cor de realce (marca-texto)"
                className={tbtn()}
              >
                <Highlighter className="h-3.5 w-3.5 text-amber-500" />
              </button>
              {highlightOpen && (
                <div className="absolute left-0 z-50 mt-1 grid w-36 grid-cols-5 gap-1 rounded-lg border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {DOC_HIGHLIGHT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => {
                        restoreSelection();
                        exec('hiliteColor', hex);
                        setHighlightOpen(false);
                      }}
                      className="flex h-5 w-5 items-center justify-center rounded border border-slate-300 text-[9px] transition-transform hover:scale-110"
                      style={{ backgroundColor: hex === 'transparent' ? '#fff' : hex }}
                      title={hex === 'transparent' ? 'Sem realce' : hex}
                    >
                      {hex === 'transparent' ? '×' : ''}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Case change */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setCaseOpen((v) => !v)}
                title="Maiúsculas / Minúsculas"
                className={tbtn()}
              >
                <CaseSensitive className="h-3.5 w-3.5" />
              </button>
              {caseOpen && (
                <div className="absolute left-0 z-50 mt-1 w-36 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => applyTextTransform('upper')}
                    className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    MAIÚSCULAS
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTextTransform('lower')}
                    className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    minúsculas
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTextTransform('title')}
                    className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Título (Primeiras)
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => exec('removeFormat')}
              title="Limpar formatação"
              className={tbtn()}
            >
              <RemoveFormatting className="h-3.5 w-3.5" />
            </button>

            <div className="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />

            <button type="button" onClick={() => exec('justifyLeft')} title="Alinhar à esquerda" className={tbtn(activeFormats.align === 'left')}>
              <AlignLeft className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('justifyCenter')} title="Centralizar" className={tbtn(activeFormats.align === 'center')}>
              <AlignCenter className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('justifyRight')} title="Alinhar à direita" className={tbtn(activeFormats.align === 'right')}>
              <AlignRight className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('justifyFull')} title="Justificar" className={tbtn(activeFormats.align === 'justify')}>
              <AlignJustify className="h-3.5 w-3.5" />
            </button>

            {/* Line spacing */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSpacingOpen((v) => !v)}
                title="Espaçamento entre linhas"
                className={tbtn()}
              >
                <span className="font-mono-wiki text-[10px]">↕</span>
                <ChevronDown className="h-2.5 w-2.5" />
              </button>
              {spacingOpen && (
                <div className="absolute left-0 z-50 mt-1 w-24 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {LINE_SPACINGS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => applyLineSpacing(sp)}
                      className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {sp}×
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />

            <button type="button" onClick={() => exec('insertUnorderedList')} title="Lista com marcadores" className={tbtn(activeFormats.ul)}>
              <List className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('insertOrderedList')} title="Lista numerada" className={tbtn(activeFormats.ol)}>
              <ListOrdered className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={insertChecklistItem} title="Lista de tarefas" className={tbtn()}>
              <CheckSquare className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('outdent')} title="Diminuir recuo" className={tbtn()}>
              <Outdent className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => exec('indent')} title="Aumentar recuo" className={tbtn()}>
              <Indent className="h-3.5 w-3.5" />
            </button>

            <div className="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />

            <button
              type="button"
              onClick={() => setRightPanel((p) => (p === 'find' ? null : 'find'))}
              title="Localizar e substituir (Ctrl+F)"
              className={tbtn(rightPanel === 'find')}
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Localizar</span>
            </button>

            {/* Contextual Table Tools when cursor is inside a table */}
            {activeFormats.inTable && (
              <>
                <div className="mx-0.5 h-5 w-px bg-sky-400" />
                <span className="text-[9px] font-bold uppercase text-sky-600 dark:text-sky-400">
                  Tabela:
                </span>
                <button type="button" onClick={() => modifyTable('addRow')} className={tbtn()} title="Inserir linha abaixo">
                  +Lin
                </button>
                <button type="button" onClick={() => modifyTable('delRow')} className={tbtn()} title="Excluir linha">
                  -Lin
                </button>
                <button type="button" onClick={() => modifyTable('addCol')} className={tbtn()} title="Inserir coluna à direita">
                  +Col
                </button>
                <button type="button" onClick={() => modifyTable('delCol')} className={tbtn()} title="Excluir coluna">
                  -Col
                </button>
                <button
                  type="button"
                  onClick={() => modifyTable('delete')}
                  className="inline-flex h-7 items-center rounded px-1.5 text-[10px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="Excluir tabela"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </>
        )}

        {/* INSERT TAB */}
        {ribbonTab === 'insert' && (
          <>
            {/* Interactive Table Grid Picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  saveSelection();
                  setTableGridOpen((v) => !v);
                }}
                className={tbtn(tableGridOpen)}
              >
                <Table2 className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
                Tabela
              </button>
              {tableGridOpen && (
                <div className="absolute left-0 z-50 mt-1 rounded-lg border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-1.5 text-center text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    Inserir tabela {tableHover.r} × {tableHover.c}
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {Array.from({ length: 6 }, (_, r) =>
                      Array.from({ length: 6 }, (_, c) => {
                        const lit = r < tableHover.r && c < tableHover.c;
                        return (
                          <button
                            key={`${r}-${c}`}
                            type="button"
                            onMouseEnter={() => setTableHover({ r: r + 1, c: c + 1 })}
                            onClick={() => {
                              restoreSelection();
                              insertTable(r + 1, c + 1);
                            }}
                            className={`h-5 w-5 rounded-sm border ${
                              lit
                                ? 'border-blue-500 bg-blue-500/30'
                                : 'border-slate-300 bg-slate-50 dark:border-slate-600 dark:bg-slate-800'
                            }`}
                          />
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className={tbtn()}
              title="Enviar imagem do computador"
            >
              <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
              Imagem
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  saveSelection();
                  setImgUrlOpen((v) => !v);
                }}
                className={tbtn(imgUrlOpen)}
              >
                URL Imagem
              </button>
              {imgUrlOpen && (
                <form
                  onSubmit={handleInsertImageUrl}
                  className="absolute left-0 z-50 mt-1 flex w-64 gap-1 rounded-lg border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                >
                  <input
                    type="url"
                    required
                    value={imgUrl}
                    onChange={(e) => setImgUrl(e.target.value)}
                    placeholder="https://exemplo.com/foto.png"
                    className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    className="rounded bg-blue-600 px-2 py-1 text-xs font-semibold text-white"
                  >
                    OK
                  </button>
                </form>
              )}
            </div>

            {/* Link popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  saveSelection();
                  const sel = window.getSelection();
                  setLinkText(sel ? sel.toString() : '');
                  setLinkOpen((v) => !v);
                }}
                className={tbtn(linkOpen)}
              >
                <Link2 className="h-3.5 w-3.5 text-sky-600" />
                Link
              </button>
              {linkOpen && (
                <form
                  onSubmit={handleInsertLink}
                  className="absolute left-0 z-50 mt-1 w-64 space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                >
                  <input
                    type="text"
                    value={linkText}
                    onChange={(e) => setLinkText(e.target.value)}
                    placeholder="Texto do link"
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-800"
                  />
                  <input
                    type="url"
                    required
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-600 dark:bg-slate-800"
                  />
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setLinkOpen(false)}
                      className="rounded px-2 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded bg-blue-600 px-2.5 py-0.5 text-[11px] font-semibold text-white"
                    >
                      Inserir
                    </button>
                  </div>
                </form>
              )}
            </div>

            <div className="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />

            <button
              type="button"
              onClick={() => insertHtml('<hr style="border:0;border-top:1px solid #cbd5e1;margin:14px 0;"><p><br></p>')}
              className={tbtn()}
              title="Linha divisória"
            >
              <Minus className="h-3.5 w-3.5" />
              Linha
            </button>
            <button
              type="button"
              onClick={() =>
                insertHtml(
                  '<hr class="doc-page-break" style="border:0;border-top:2px dashed #94a3b8;margin:22px 0;page-break-before:always;" /><p><br></p>'
                )
              }
              className={tbtn()}
              title="Quebra de página"
            >
              <SeparatorHorizontal className="h-3.5 w-3.5 text-indigo-500" />
              Quebra
            </button>
            <button
              type="button"
              onClick={() =>
                insertHtml(
                  `<blockquote style="border-left:3px solid #3b82f6;padding:6px 14px;margin:10px 0;color:#334155;background:#f8fafc;"><p>Citação em destaque…</p></blockquote><p><br></p>`
                )
              }
              className={tbtn()}
            >
              <Quote className="h-3.5 w-3.5" />
              Citação
            </button>
            <button
              type="button"
              onClick={() => insertCallout('info')}
              className={tbtn()}
              title="Caixa de destaque azul"
            >
              <Info className="h-3.5 w-3.5 text-blue-600" />
              Destaque
            </button>
            <button
              type="button"
              onClick={() => insertCallout('warn')}
              className={tbtn()}
              title="Caixa de aviso amarela"
            >
              <Info className="h-3.5 w-3.5 text-amber-500" />
              Aviso
            </button>
            <button
              type="button"
              onClick={() =>
                insertHtml(
                  '<pre style="background:#0f172a;color:#e2e8f0;padding:10px 14px;border-radius:6px;font-family:monospace;font-size:10pt;overflow-x:auto;"><code>// código aqui</code></pre><p><br></p>'
                )
              }
              className={tbtn()}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Código
            </button>
            <button
              type="button"
              onClick={() =>
                insertHtml(
                  `<span>${new Date().toLocaleDateString('pt-BR', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}</span>`
                )
              }
              className={tbtn()}
            >
              <Calendar className="h-3.5 w-3.5" />
              Data
            </button>

            {/* Special symbols */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  saveSelection();
                  setSymbolOpen((v) => !v);
                }}
                className={tbtn(symbolOpen)}
              >
                <Omega className="h-3.5 w-3.5" />
                Símbolos
              </button>
              {symbolOpen && (
                <div className="absolute left-0 z-50 mt-1 grid w-64 grid-cols-8 gap-1 rounded-lg border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  {DOC_SPECIAL_CHARS.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => {
                        restoreSelection();
                        insertHtml(ch);
                        setSymbolOpen(false);
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-xs hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleInsertToc}
              className={tbtn()}
              title="Gerar Sumário automático a partir dos títulos H1–H4"
            >
              <ListTree className="h-3.5 w-3.5 text-blue-600" />
              Sumário
            </button>
            <button
              type="button"
              onClick={handleInsertFootnote}
              className={tbtn()}
              title="Inserir nota de rodapé numerada"
            >
              <Superscript className="h-3.5 w-3.5 text-indigo-600" />
              Nota
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  saveSelection();
                  setFieldsOpen((v) => !v);
                }}
                className={tbtn(fieldsOpen)}
                title="Inserir campos dinâmicos (Data, Hora, Autor, Contagem)"
              >
                <Clock className="h-3.5 w-3.5" />
                Campos
              </button>
              {fieldsOpen && (
                <div className="absolute left-0 z-50 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => { restoreSelection(); handleInsertField('date'); }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Calendar className="h-3.5 w-3.5 text-sky-600" /> Data atual
                  </button>
                  <button
                    type="button"
                    onClick={() => { restoreSelection(); handleInsertField('time'); }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Clock className="h-3.5 w-3.5 text-indigo-600" /> Hora atual
                  </button>
                  <button
                    type="button"
                    onClick={() => { restoreSelection(); handleInsertField('author'); }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FileText className="h-3.5 w-3.5 text-emerald-600" /> Autor
                  </button>
                  <button
                    type="button"
                    onClick={() => { restoreSelection(); handleInsertField('words'); }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <BarChart3 className="h-3.5 w-3.5 text-amber-600" /> Contagem palavras
                  </button>
                </div>
              )}
            </div>

            <div className="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />

            <button
              type="button"
              onClick={() => setEditingHeader(true)}
              className={tbtn()}
            >
              Cabeçalho
            </button>
            <button
              type="button"
              onClick={() => setEditingFooter(true)}
              className={tbtn()}
            >
              Rodapé
            </button>
          </>
        )}

        {/* LAYOUT TAB */}
        {ribbonTab === 'layout' && (
          <>
            <label className="flex items-center gap-1 text-[11px] font-medium">
              Página
              <select
                value={activeDoc.pageSize}
                onChange={(e) =>
                  updateActiveDoc((d) => ({ ...d, pageSize: e.target.value as DocPageSize }))
                }
                className="h-7 rounded border border-slate-300 bg-white px-1.5 text-[11px] dark:border-slate-600 dark:bg-slate-900"
              >
                {(Object.entries(DOC_PAGE_SIZES) as Array<[DocPageSize, { label: string }]>).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  )
                )}
              </select>
            </label>

            <label className="ml-1 flex items-center gap-1 text-[11px] font-medium">
              Orientação
              <select
                value={activeDoc.orientation}
                onChange={(e) =>
                  updateActiveDoc((d) => ({ ...d, orientation: e.target.value as DocOrientation }))
                }
                className="h-7 rounded border border-slate-300 bg-white px-1.5 text-[11px] dark:border-slate-600 dark:bg-slate-900"
              >
                <option value="portrait">Retrato</option>
                <option value="landscape">Paisagem</option>
              </select>
            </label>

            <label className="ml-1 flex items-center gap-1 text-[11px] font-medium">
              Margens
              <select
                value={activeDoc.marginPreset}
                onChange={(e) =>
                  updateActiveDoc((d) => ({
                    ...d,
                    marginPreset: e.target.value as DocMarginPreset,
                  }))
                }
                className="h-7 rounded border border-slate-300 bg-white px-1.5 text-[11px] dark:border-slate-600 dark:bg-slate-900"
              >
                {(
                  Object.entries(DOC_MARGIN_PRESETS) as Array<[DocMarginPreset, { label: string }]>
                ).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => updateActiveDoc((d) => ({ ...d, columns: d.columns === 1 ? 2 : 1 }))}
              className={tbtn(activeDoc.columns === 2)}
            >
              <Columns2 className="h-3.5 w-3.5" />
              {activeDoc.columns === 2 ? '2 Colunas' : '1 Coluna'}
            </button>

            <div className="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />

            <span className="text-[10px] font-medium text-slate-500">Papel:</span>
            <div className="flex items-center gap-1">
              {DOC_PAGE_COLORS.map((pc) => (
                <button
                  key={pc.value}
                  type="button"
                  title={pc.label}
                  onClick={() => updateActiveDoc((d) => ({ ...d, pageColor: pc.value }))}
                  className={`h-5 w-5 rounded border transition-transform hover:scale-110 ${
                    activeDoc.pageColor === pc.value
                      ? 'border-blue-600 ring-1 ring-blue-500'
                      : 'border-slate-300'
                  }`}
                  style={{ backgroundColor: pc.value }}
                />
              ))}
            </div>

            <div className="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />

            <button type="button" onClick={() => setShowRuler((v) => !v)} className={tbtn(showRuler)}>
              <Ruler className="h-3.5 w-3.5" />
              Régua
            </button>
            <button
              type="button"
              onClick={() => updateActiveDoc((d) => ({ ...d, showPageNumbers: !d.showPageNumbers }))}
              className={tbtn(activeDoc.showPageNumbers)}
            >
              Nº Página
            </button>
            <button
              type="button"
              onClick={() => updateActiveDoc((d) => ({ ...d, showPageBorder: !d.showPageBorder }))}
              className={tbtn(Boolean(activeDoc.showPageBorder))}
              title="Exibir borda ao redor da página"
            >
              <Square className="h-3.5 w-3.5" />
              Borda
            </button>
            <button
              type="button"
              onClick={() => setShowFormattingMarks((v) => !v)}
              className={tbtn(showFormattingMarks)}
              title="Alternar marcas de formatação (¶)"
            >
              <Pilcrow className="h-3.5 w-3.5" />
              Marcas ¶
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setWatermarkOpen((v) => !v)}
                className={tbtn(Boolean(activeDoc.watermarkText?.trim()) || watermarkOpen)}
                title="Adicionar ou remover marca d'água"
              >
                <Stamp className="h-3.5 w-3.5" />
                Marca d&apos;água
              </button>
              {watermarkOpen && (
                <div className="absolute right-0 z-50 mt-1 w-60 rounded-lg border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                    <span>Marca d&apos;água</span>
                    <button
                      type="button"
                      onClick={() => setWatermarkOpen(false)}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={activeDoc.watermarkText ?? ''}
                    onChange={(e) =>
                      updateActiveDoc((d) => ({ ...d, watermarkText: e.target.value }))
                    }
                    placeholder="Ex.: RASCUNHO"
                    className="mb-2 w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  <div className="flex flex-wrap gap-1">
                    {['', 'RASCUNHO', 'CONFIDENCIAL', 'REVISÃO', 'CÓPIA CONTROLADA'].map((preset) => (
                      <button
                        key={preset || 'none'}
                        type="button"
                        onClick={() => updateActiveDoc((d) => ({ ...d, watermarkText: preset }))}
                        className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        {preset || 'Remover'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* REVIEW TAB */}
        {ribbonTab === 'review' && (
          <>
            <button type="button" onClick={openAddComment} className={tbtn(rightPanel === 'comments')}>
              <MessageSquarePlus className="h-3.5 w-3.5 text-blue-600" />
              Novo comentário
            </button>
            <button
              type="button"
              onClick={() => setRightPanel((p) => (p === 'find' ? null : 'find'))}
              className={tbtn(rightPanel === 'find')}
            >
              <Replace className="h-3.5 w-3.5" />
              Localizar e substituir
            </button>
            <button
              type="button"
              onClick={() => setSpellCheck((v) => !v)}
              className={tbtn(spellCheck)}
            >
              <SpellCheck className="h-3.5 w-3.5 text-emerald-600" />
              Ortografia
            </button>
            <button
              type="button"
              onClick={() => setRightPanel((p) => (p === 'history' ? null : 'history'))}
              className={tbtn(rightPanel === 'history')}
            >
              <History className="h-3.5 w-3.5 text-indigo-500" />
              Histórico ({activeDoc.revisions.length})
            </button>
            <button
              type="button"
              onClick={() => handleSaveSnapshot()}
              className={tbtn()}
            >
              <Save className="h-3.5 w-3.5 text-sky-600" />
              Salvar versão
            </button>
            <button
              type="button"
              onClick={() => setFocusMode((v) => !v)}
              className={tbtn(focusMode)}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Modo Foco
            </button>
            <button
              type="button"
              onClick={() => setPropertiesOpen(true)}
              className={tbtn(propertiesOpen)}
              title="Propriedades do documento e índice de legibilidade Flesch (pt-BR)"
            >
              <BarChart3 className="h-3.5 w-3.5 text-sky-600" />
              Propriedades
            </button>
            <div className="ml-auto hidden items-center gap-3 pr-1 text-[10px] text-slate-600 md:flex dark:text-slate-300">
              <span><strong>{stats.words}</strong> palavras</span>
              <span><strong>{stats.chars}</strong> caracteres</span>
              <span><strong>{stats.paragraphs}</strong> parágrafos</span>
              <span>~<strong>{stats.readingTimeMin} min</strong> leitura</span>
            </div>
          </>
        )}

        {/* FILE TAB */}
        {ribbonTab === 'file' && (
          <>
            <button type="button" onClick={() => handleCreateDoc(DOC_TEMPLATES[0])} className={tbtn()}>
              <FilePlus2 className="h-3.5 w-3.5 text-blue-600" />
              Novo em branco
            </button>
            <button type="button" onClick={() => setTemplatesOpen(true)} className={tbtn()}>
              <LayoutTemplate className="h-3.5 w-3.5 text-indigo-500" />
              Galeria de modelos
            </button>
            <button type="button" onClick={() => importInputRef.current?.click()} className={tbtn()}>
              <Upload className="h-3.5 w-3.5 text-emerald-600" />
              Abrir arquivo (.fodt/.doc/.html/.md/.txt/.json)
            </button>
            <button type="button" onClick={handleDuplicateDoc} className={tbtn()}>
              <Copy className="h-3.5 w-3.5" />
              Duplicar
            </button>
            <div className="mx-0.5 h-5 w-px bg-slate-300 dark:bg-slate-600" />
            <button
              type="button"
              onClick={() => {
                exportDocAsFodt(activeDoc);
                flash('ok', 'Exportado para LibreOffice Writer (.fodt).');
              }}
              className={tbtn()}
            >
              <FileDown className="h-3.5 w-3.5 text-sky-600" />
              Writer (.fodt)
            </button>
            <button
              type="button"
              onClick={() => {
                exportDocAsWord(activeDoc);
                flash('ok', 'Exportado para Microsoft Word (.doc).');
              }}
              className={tbtn()}
            >
              <FileDown className="h-3.5 w-3.5 text-blue-600" />
              Word (.doc)
            </button>
            <button
              type="button"
              onClick={() => {
                exportDocAsMarkdown(activeDoc);
                flash('ok', 'Exportado para Markdown (.md).');
              }}
              className={tbtn()}
            >
              Markdown (.md)
            </button>
            <button
              type="button"
              onClick={() => {
                exportDocAsHtml(activeDoc);
                flash('ok', 'Exportado para HTML (.html).');
              }}
              className={tbtn()}
            >
              HTML
            </button>
            <button
              type="button"
              onClick={() => {
                exportDocAsJson(activeDoc);
                flash('ok', 'Exportado para JSON (.json).');
              }}
              className={tbtn()}
            >
              <FileCode2 className="h-3.5 w-3.5 text-violet-500" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => {
                exportDocAsText(activeDoc);
                flash('ok', 'Exportado para Texto (.txt).');
              }}
              className={tbtn()}
            >
              TXT
            </button>
            <button type="button" onClick={() => printDocument(activeDoc)} className={tbtn()}>
              <Printer className="h-3.5 w-3.5 text-rose-500" />
              Imprimir / PDF
            </button>
          </>
        )}
      </div>

      {/* Main Workspace: Left Sidebar + Paper Canvas + Right Sidebar */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Navigation Sidebar (Outline / Document Library) */}
        {!focusMode && leftOpen && (
          <aside className="flex w-56 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex border-b border-slate-200 text-[11px] font-semibold dark:border-slate-800">
              <button
                type="button"
                onClick={() => setLeftTab('outline')}
                className={`flex flex-1 items-center justify-center gap-1 py-2 ${
                  leftTab === 'outline'
                    ? 'border-b-2 border-blue-600 text-blue-700 dark:text-sky-300'
                    : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Estrutura
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('docs')}
                className={`flex flex-1 items-center justify-center gap-1 py-2 ${
                  leftTab === 'docs'
                    ? 'border-b-2 border-blue-600 text-blue-700 dark:text-sky-300'
                    : 'text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Docs ({docs.length})
              </button>
            </div>

            {leftTab === 'outline' ? (
              <div className="flex-1 space-y-0.5 overflow-y-auto p-2 text-xs">
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Sumário do documento
                </div>
                {outline.length === 0 ? (
                  <p className="px-2 py-3 text-[11px] leading-relaxed text-slate-400">
                    Os títulos (H1, H2, H3, H4) que você adicionar aparecerão aqui automaticamente.
                  </p>
                ) : (
                  outline.map((item) => (
                    <button
                      key={`${item.index}-${item.text}`}
                      type="button"
                      onClick={() => scrollToHeading(item.index)}
                      className="block w-full truncate rounded px-2 py-1 text-left text-[11px] text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      style={{ paddingLeft: `${8 + (item.level - 1) * 12}px` }}
                    >
                      <span className={item.level === 1 ? 'font-bold' : item.level === 2 ? 'font-semibold' : ''}>
                        {item.text}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="flex flex-1 flex-col overflow-hidden p-2">
                <div className="mb-2 flex items-center gap-1">
                  <input
                    type="text"
                    value={docSearch}
                    onChange={(e) => setDocSearch(e.target.value)}
                    placeholder="Buscar documento…"
                    className="min-w-0 flex-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => handleCreateDoc(DOC_TEMPLATES[0])}
                    title="Novo documento"
                    className="rounded bg-blue-600 p-1 text-white hover:bg-blue-500"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex-1 space-y-1 overflow-y-auto">
                  {filteredDocs.map((d) => {
                    const isAct = d.id === activeDoc.id;
                    return (
                      <div
                        key={d.id}
                        className={`group rounded-md border p-2 text-xs transition-colors ${
                          isAct
                            ? 'border-blue-400 bg-blue-50 dark:border-blue-500/60 dark:bg-blue-500/15'
                            : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveDocId(d.id)}
                          className="flex w-full items-center gap-1.5 text-left"
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-sky-400" />
                          <span className="truncate font-medium">{d.title}</span>
                          {d.starred && <Star className="ml-auto h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />}
                        </button>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                          <span>{new Date(d.updatedAt).toLocaleDateString('pt-BR')}</span>
                          {docs.length > 1 &&
                            (confirmDeleteId === d.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDoc(d.id)}
                                  className="font-semibold text-rose-600"
                                >
                                  Excluir
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-slate-500"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(d.id)}
                                title="Excluir documento"
                                className="opacity-0 transition-opacity hover:text-rose-500 group-hover:opacity-100"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Paper Canvas Area */}
        <main
          ref={scrollRef}
          className="relative flex-1 overflow-auto bg-[#e8ecf2] px-4 py-6 dark:bg-slate-950"
        >
          <div
            className="mx-auto origin-top transition-transform"
            style={{
              transform: `scale(${activeDoc.zoom / 100})`,
              width: `${pageWidthPx}px`,
            }}
          >
            {showRuler && !focusMode && (
              <div className="mb-2">
                <HorizontalRuler
                  pageWidthPx={pageWidthPx}
                  leftMarginPx={marginDef.leftPx}
                  rightMarginPx={marginDef.rightPx}
                />
              </div>
            )}

            {/* Physical Paper Sheet */}
            <div
              className={`relative mx-auto flex flex-col overflow-hidden rounded-sm border shadow-[0_6px_28px_rgba(15,23,42,0.14)] ${
                activeDoc.showPageBorder
                  ? 'border-2 border-slate-600 ring-1 ring-inset ring-slate-400/50'
                  : 'border-slate-300'
              }`}
              style={{
                width: `${pageWidthPx}px`,
                minHeight: `${pageMinHeightPx}px`,
                backgroundColor: activeDoc.pageColor,
                color: '#0f172a',
              }}
            >
              {/* Optional Paper Watermark */}
              {activeDoc.watermarkText?.trim() && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
                >
                  <span className="-rotate-32 whitespace-nowrap text-6xl font-bold tracking-[0.18em] text-slate-400/20">
                    {activeDoc.watermarkText.trim()}
                  </span>
                </div>
              )}
              {/* Header Strip */}
              <div
                onClick={() => setEditingHeader(true)}
                className="flex min-h-[36px] cursor-text items-center justify-between border-b border-dashed border-transparent px-8 pt-4 pb-1 text-[10px] text-slate-400 transition-colors hover:border-slate-300"
                style={{
                  paddingLeft: `${marginDef.leftPx}px`,
                  paddingRight: `${marginDef.rightPx}px`,
                }}
              >
                {editingHeader ? (
                  <input
                    type="text"
                    autoFocus
                    value={activeDoc.headerText}
                    onChange={(e) => updateActiveDoc((d) => ({ ...d, headerText: e.target.value }))}
                    onBlur={() => setEditingHeader(false)}
                    onKeyDown={(e) => e.key === 'Enter' && setEditingHeader(false)}
                    placeholder="Texto do cabeçalho…"
                    className="w-full rounded border border-sky-400 bg-sky-50/60 px-2 py-0.5 text-[10px] text-slate-700 focus:outline-none"
                  />
                ) : (
                  <span className="truncate">
                    {activeDoc.headerText || (
                      <span className="opacity-0 transition-opacity hover:opacity-100">
                        Clique para adicionar cabeçalho
                      </span>
                    )}
                  </span>
                )}
              </div>

              {/* Editable Document Surface */}
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                spellCheck={spellCheck}
                onInput={() => syncEditorContent(false)}
                onMouseUp={handleEditorMouseUp}
                onKeyUp={refreshActiveFormats}
                onPaste={(e) => {
                  const html = e.clipboardData.getData('text/html');
                  if (html) {
                    e.preventDefault();
                    document.execCommand('insertHTML', false, sanitizeDocHtml(html));
                    syncEditorContent(true);
                  }
                }}
                style={{
                  paddingTop: `${Math.max(18, marginDef.topPx - 36)}px`,
                  paddingBottom: `${Math.max(24, marginDef.bottomPx - 36)}px`,
                  paddingLeft: `${marginDef.leftPx}px`,
                  paddingRight: `${marginDef.rightPx}px`,
                  columnCount: activeDoc.columns,
                  columnGap: activeDoc.columns === 2 ? '32px' : undefined,
                  lineHeight: 1.55,
                  fontSize: '11pt',
                  fontFamily: 'Arial, Helvetica, sans-serif',
                }}
                className={`relative z-10 flex-1 outline-none [&_a]:text-blue-600 [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-blue-500 [&_blockquote]:bg-slate-50 [&_blockquote]:px-3.5 [&_blockquote]:py-2 [&_blockquote]:text-slate-700 [&_h1]:mt-3 [&_h1]:mb-2 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_h4]:mt-2 [&_h4]:mb-1 [&_h4]:text-sm [&_h4]:font-semibold [&_h4]:uppercase [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-2 [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-300 [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 ${
                  showFormattingMarks
                    ? "[&_h1]:after:ml-1 [&_h1]:after:text-sky-500/70 [&_h1]:after:content-['¶'] [&_h2]:after:ml-1 [&_h2]:after:text-sky-500/70 [&_h2]:after:content-['¶'] [&_h3]:after:ml-1 [&_h3]:after:text-sky-500/70 [&_h3]:after:content-['¶'] [&_li]:after:ml-1 [&_li]:after:text-sky-500/70 [&_li]:after:content-['↵'] [&_p]:after:ml-0.5 [&_p]:after:text-sky-500/60 [&_p]:after:content-['¶']"
                    : ''
                }`}
              />

              {/* Footer Strip */}
              <div
                onClick={() => setEditingFooter(true)}
                className="flex min-h-[38px] cursor-text items-center justify-between border-t border-dashed border-transparent pt-2 pb-4 text-[10px] text-slate-400 transition-colors hover:border-slate-300"
                style={{
                  paddingLeft: `${marginDef.leftPx}px`,
                  paddingRight: `${marginDef.rightPx}px`,
                }}
              >
                {editingFooter ? (
                  <input
                    type="text"
                    autoFocus
                    value={activeDoc.footerText}
                    onChange={(e) => updateActiveDoc((d) => ({ ...d, footerText: e.target.value }))}
                    onBlur={() => setEditingFooter(false)}
                    onKeyDown={(e) => e.key === 'Enter' && setEditingFooter(false)}
                    placeholder="Texto do rodapé…"
                    className="w-full rounded border border-sky-400 bg-sky-50/60 px-2 py-0.5 text-[10px] text-slate-700 focus:outline-none"
                  />
                ) : (
                  <>
                    <span className="truncate">{activeDoc.footerText || ''}</span>
                    {activeDoc.showPageNumbers && (
                      <span className="ml-auto font-mono-wiki text-[10px] text-slate-400">
                        Página 1 de {stats.estimatedPages}
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </main>

        {/* Right Contextual Sidebar (Comments / History / Find & Replace) */}
        {rightPanel && !focusMode && (
          <aside className="flex w-72 shrink-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-800">
              <span>
                {rightPanel === 'comments' && 'Comentários'}
                {rightPanel === 'history' && 'Histórico de Versões'}
                {rightPanel === 'find' && 'Localizar e Substituir'}
              </span>
              <button
                type="button"
                onClick={() => setRightPanel(null)}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {rightPanel === 'find' && (
              <div className="space-y-2.5 p-3 text-xs">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Localizar
                  </span>
                  <input
                    type="text"
                    autoFocus
                    value={findQuery}
                    onChange={(e) => setFindQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleFindNext()}
                    placeholder="Buscar texto…"
                    className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Substituir por
                  </span>
                  <input
                    type="text"
                    value={replaceQuery}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                    placeholder="Novo texto…"
                    className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={findCaseSensitive}
                    onChange={(e) => setFindCaseSensitive(e.target.checked)}
                  />
                  Diferenciar maiúsculas/minúsculas
                </label>
                <div className="text-[11px] text-slate-500">
                  {findQuery
                    ? `${findMatchesCount} ocorrência(s) encontrada(s)`
                    : 'Digite uma palavra para localizar.'}
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={handleFindNext}
                    className="flex-1 rounded border border-slate-300 py-1.5 font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    Próxima
                  </button>
                  <button
                    type="button"
                    onClick={handleReplaceAll}
                    className="flex-1 rounded bg-blue-600 py-1.5 font-semibold text-white hover:bg-blue-500"
                  >
                    Substituir tudo
                  </button>
                </div>
              </div>
            )}

            {rightPanel === 'comments' && (
              <div className="flex flex-1 flex-col overflow-hidden p-3 text-xs">
                <form onSubmit={handleAddComment} className="mb-3 space-y-1.5">
                  {newCommentQuote && (
                    <div className="rounded border-l-2 border-amber-400 bg-amber-50 px-2 py-1 text-[10px] italic text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                      &ldquo;{newCommentQuote}&rdquo;
                    </div>
                  )}
                  <textarea
                    rows={2}
                    value={newCommentText}
                    onChange={(e) => setNewCommentText(e.target.value)}
                    placeholder="Escreva um comentário…"
                    className="w-full resize-none rounded border border-slate-300 p-2 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1 text-[10px] text-slate-500">
                      <input
                        type="checkbox"
                        checked={showResolvedComments}
                        onChange={(e) => setShowResolvedComments(e.target.checked)}
                      />
                      Ver resolvidos
                    </label>
                    <button
                      type="submit"
                      className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-500"
                    >
                      Comentar
                    </button>
                  </div>
                </form>

                <div className="flex-1 space-y-2 overflow-y-auto">
                  {visibleComments.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-slate-400">
                      Nenhum comentário aberto. Selecione um trecho e comente pela aba Revisão.
                    </p>
                  ) : (
                    visibleComments.map((c) => (
                      <div
                        key={c.id}
                        className={`space-y-1.5 rounded-lg border p-2.5 ${
                          c.resolved
                            ? 'border-slate-200 bg-slate-50 opacity-75 dark:border-slate-800 dark:bg-slate-950'
                            : 'border-blue-200 bg-blue-50/40 dark:border-blue-800/50 dark:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px]">
                          <strong className="text-slate-700 dark:text-slate-200">{c.author}</strong>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title={c.resolved ? 'Reabrir' : 'Marcar como resolvido'}
                              onClick={() =>
                                updateActiveDoc((d) => ({
                                  ...d,
                                  comments: d.comments.map((x) =>
                                    x.id === c.id ? { ...x, resolved: !x.resolved } : x
                                  ),
                                }))
                              }
                              className="rounded p-0.5 text-emerald-600 hover:bg-emerald-100"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Excluir comentário"
                              onClick={() =>
                                updateActiveDoc((d) => ({
                                  ...d,
                                  comments: d.comments.filter((x) => x.id !== c.id),
                                }))
                              }
                              className="rounded p-0.5 text-rose-500 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        {c.quote && (
                          <div className="border-l-2 border-amber-400 pl-2 text-[10px] italic text-slate-500">
                            &ldquo;{c.quote}&rdquo;
                          </div>
                        )}
                        <p className="text-[11px] text-slate-800 dark:text-slate-200">{c.text}</p>
                        {c.replies.map((r) => (
                          <div
                            key={r.id}
                            className="border-t border-slate-200 pt-1 text-[10px] dark:border-slate-700"
                          >
                            <span className="font-semibold">{r.author}:</span> {r.text}
                          </div>
                        ))}
                        <div className="flex gap-1 pt-1">
                          <input
                            type="text"
                            value={replyDrafts[c.id] ?? ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                            }
                            onKeyDown={(e) => e.key === 'Enter' && handleReplyComment(c.id)}
                            placeholder="Responder…"
                            className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] dark:border-slate-600 dark:bg-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => handleReplyComment(c.id)}
                            className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold hover:bg-slate-300 dark:bg-slate-700"
                          >
                            Enviar
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {rightPanel === 'history' && (
              <div className="flex flex-1 flex-col overflow-hidden p-3 text-xs">
                <form onSubmit={handleSaveSnapshot} className="mb-3 flex gap-1">
                  <input
                    type="text"
                    value={revisionLabel}
                    onChange={(e) => setRevisionLabel(e.target.value)}
                    placeholder="Nome da versão…"
                    className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    className="rounded bg-blue-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-blue-500"
                  >
                    Salvar
                  </button>
                </form>

                <div className="flex-1 space-y-2 overflow-y-auto">
                  {activeDoc.revisions.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-slate-400">
                      Nenhuma versão salva ainda. Pressione <strong>Ctrl+S</strong> ou clique em
                      &ldquo;Salvar&rdquo;.
                    </p>
                  ) : (
                    activeDoc.revisions.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/60"
                      >
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {rev.label}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {new Date(rev.savedAt).toLocaleString('pt-BR')} · {rev.wordCount} palavras
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRestoreSnapshot(rev)}
                          className="mt-1.5 inline-flex items-center gap-1 rounded border border-blue-400 px-2 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-50 dark:text-sky-300 dark:hover:bg-blue-950/40"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restaurar esta versão
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Status Bar */}
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-1 text-[10px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="flex items-center gap-3">
          {!focusMode && (
            <button
              type="button"
              onClick={() => setLeftOpen((v) => !v)}
              className="font-semibold hover:text-blue-600"
            >
              {leftOpen ? 'Ocultar painel' : 'Mostrar painel'}
            </button>
          )}
          <span>
            Página 1 de <strong>{stats.estimatedPages}</strong>
          </span>
          <span>
            <strong>{stats.words}</strong> palavras
          </span>
          <span className="hidden sm:inline">
            <strong>{stats.chars}</strong> caracteres
          </span>
          <span className="hidden md:inline">
            ~{stats.readingTimeMin} min de leitura
          </span>
          <span className="hidden lg:inline">Português (Brasil)</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFocusMode((v) => !v)}
            title="Alternar modo foco"
            className="rounded px-1.5 py-0.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {focusMode ? 'Normal' : 'Foco'}
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                updateActiveDoc((d) => ({ ...d, zoom: Math.max(50, d.zoom - 10) }))
              }
              title="Diminuir zoom"
              className="rounded p-0.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ZoomOut className="h-3 w-3" />
            </button>
            <input
              type="range"
              min={50}
              max={200}
              step={10}
              value={activeDoc.zoom}
              onChange={(e) =>
                updateActiveDoc((d) => ({ ...d, zoom: Number(e.target.value) }))
              }
              aria-label="Zoom do documento"
              className="h-1 w-20 accent-blue-600"
            />
            <button
              type="button"
              onClick={() =>
                updateActiveDoc((d) => ({ ...d, zoom: Math.min(200, d.zoom + 10) }))
              }
              title="Aumentar zoom"
              className="rounded p-0.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ZoomIn className="h-3 w-3" />
            </button>
            <span className="w-8 text-right font-mono-wiki">{activeDoc.zoom}%</span>
          </div>
        </div>
      </footer>

      {/* Templates Gallery Modal */}
      {templatesOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">Modelos de Documento</h2>
                <p className="text-[11px] text-slate-500">
                  Escolha um modelo pronto para iniciar rapidamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTemplatesOpen(false)}
                className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
              {DOC_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleCreateDoc(tpl)}
                  className="flex flex-col items-start rounded-lg border border-slate-200 bg-slate-50 p-3 text-left transition-all hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-slate-800/70 dark:hover:border-sky-400"
                >
                  <span className="mb-1 rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-blue-700 dark:bg-blue-500/20 dark:text-sky-300">
                    {tpl.category}
                  </span>
                  <span className="text-xs font-bold">{tpl.name}</span>
                  <span className="mt-1 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                    {tpl.description}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Writer Document Properties & Readability Modal */}
      {propertiesOpen && readability && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-bold">Propriedades do Documento</h2>
                <p className="text-[11px] text-slate-500">
                  Estatísticas estruturais e índice de legibilidade Flesch (pt-BR)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPropertiesOpen(false)}
                className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ['Palavras', readability.words],
                  ['Caracteres', readability.chars],
                  ['Sem espaços', readability.charsNoSpaces],
                  ['Parágrafos', readability.paragraphs],
                  ['Frases', readability.sentences],
                  ['Sílabas (est.)', readability.syllables],
                  ['Títulos', readability.headingsCount],
                  ['Tabelas', readability.tablesCount],
                  ['Imagens', readability.imagesCount],
                  ['Links', readability.linksCount],
                  ['Notas rodapé', readability.footnotesCount],
                  ['Páginas (est.)', readability.estimatedPages],
                ].map(([label, val]) => (
                  <div
                    key={String(label)}
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-800/60"
                  >
                    <div className="text-[10px] text-slate-500">{label}</div>
                    <div className="font-mono-wiki text-sm font-bold">{val}</div>
                  </div>
                ))}
              </div>
              <div className="rounded border border-sky-200 bg-sky-50/60 p-3 dark:border-sky-800/60 dark:bg-sky-950/30">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sky-900 dark:text-sky-200">
                    Legibilidade Flesch (pt-BR)
                  </span>
                  <span className="font-mono-wiki text-base font-bold text-sky-700 dark:text-sky-300">
                    {readability.fleschPtBr} / 100
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded bg-sky-200/70 dark:bg-sky-900/60">
                  <div
                    className="h-full bg-sky-600 transition-all"
                    style={{ width: `${readability.fleschPtBr}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-sky-800 dark:text-sky-300">
                  <span>{readability.fleschLevel}</span>
                  <span>~{readability.readingTimeMin} min de leitura</span>
                </div>
              </div>
              <div className="space-y-0.5 border-t border-slate-200 pt-2 text-[10px] text-slate-500 dark:border-slate-800">
                <div>Criado em: {new Date(activeDoc.createdAt).toLocaleString('pt-BR')}</div>
                <div>Atualizado em: {new Date(activeDoc.updatedAt).toLocaleString('pt-BR')}</div>
                <div>Formato padrão de intercâmbio: OpenDocument Flat Text (.fodt)</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast Notice */}
      {toast && (
        <div
          className={`pointer-events-none absolute right-4 bottom-10 z-50 rounded-md px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg ${
            toast.kind === 'ok' ? 'bg-slate-900 dark:bg-sky-600' : 'bg-rose-600'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
