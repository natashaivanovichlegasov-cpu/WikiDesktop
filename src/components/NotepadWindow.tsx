import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  StickyNote,
  Plus,
  Search,
  Replace,
  Trash2,
  Copy,
  Check,
  Download,
  Upload,
  FolderOpen,
  Pin,
  PinOff,
  PanelLeftClose,
  PanelLeftOpen,
  WrapText,
  ListOrdered,
  Eye,
  Code2,
  Columns2,
  Clock,
  X,
  ChevronDown,
  ChevronUp,
  Printer,
  CopyPlus,
  Wand2,
  ArrowUpDown,
  Minus,
  Hash,
  FileJson,
  FileCode2,
  RotateCcw,
} from 'lucide-react';

const NOTES_STORAGE_KEY = 'wazzima-notepad-notes-v1';
const PREFS_STORAGE_KEY = 'wazzima-notepad-prefs-v1';
const MAX_NOTES = 200;

export type NoteFormat = 'txt' | 'md' | 'log' | 'json' | 'wikitext';
type EditorTheme = 'dark' | 'sepia' | 'light' | 'matrix';
type EditorFont = 'mono' | 'sans' | 'serif';
type PreviewMode = 'edit' | 'split' | 'preview';
type NoteSort = 'recent' | 'title' | 'size';
type SidebarFilter = 'all' | 'pinned' | NoteFormat;

export interface NotepadNote {
  id: string;
  title: string;
  content: string;
  format: NoteFormat;
  pinned: boolean;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

interface NotepadPrefs {
  theme: EditorTheme;
  font: EditorFont;
  fontSize: number;
  wordWrap: boolean;
  lineNumbers: boolean;
  tabSize: 2 | 4;
  sidebarOpen: boolean;
}

export interface NotepadWindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

const DEFAULT_PREFS: NotepadPrefs = {
  theme: 'dark',
  font: 'mono',
  fontSize: 13.5,
  wordWrap: true,
  lineNumbers: true,
  tabSize: 2,
  sidebarOpen: true,
};

const FORMAT_LABELS: Record<NoteFormat, string> = {
  txt: '.txt',
  md: '.md',
  log: '.log',
  json: '.json',
  wikitext: '.wikitext',
};

const THEME_CLASSES: Record<
  EditorTheme,
  {
    shell: string;
    toolbar: string;
    sidebar: string;
    tabBar: string;
    editor: string;
    gutter: string;
    status: string;
    border: string;
    muted: string;
    chip: string;
    activeTab: string;
    inactiveTab: string;
  }
> = {
  dark: {
    shell: 'bg-[#0e131b] text-slate-100',
    toolbar: 'bg-[#141b26] border-slate-800',
    sidebar: 'bg-[#101620] border-slate-800',
    tabBar: 'bg-[#0b1017] border-slate-800',
    editor: 'bg-[#0c1118] text-slate-100 placeholder:text-slate-600 caret-amber-400',
    gutter: 'bg-[#0a0f15] text-slate-600 border-slate-800/80',
    status: 'bg-[#141b26] border-slate-800 text-slate-400',
    border: 'border-slate-800',
    muted: 'text-slate-400',
    chip: 'bg-slate-800 text-slate-300 border-slate-700',
    activeTab: 'bg-[#0c1118] text-amber-300 border-amber-400/60',
    inactiveTab: 'bg-[#141b26]/60 text-slate-400 border-transparent hover:text-slate-200',
  },
  sepia: {
    shell: 'bg-[#f4ecd8] text-[#3a2f21]',
    toolbar: 'bg-[#ebe0c5] border-[#d6c7a3]',
    sidebar: 'bg-[#efe6cf] border-[#d6c7a3]',
    tabBar: 'bg-[#e5d8b8] border-[#d6c7a3]',
    editor: 'bg-[#f8f1e1] text-[#33281b] placeholder:text-[#9c8c72] caret-[#9a5b13]',
    gutter: 'bg-[#efe6cf] text-[#9b8c73] border-[#d6c7a3]',
    status: 'bg-[#ebe0c5] border-[#d6c7a3] text-[#6d5c45]',
    border: 'border-[#d6c7a3]',
    muted: 'text-[#6d5c45]',
    chip: 'bg-[#e5d8b8] text-[#4c3e2c] border-[#d0be97]',
    activeTab: 'bg-[#f8f1e1] text-[#8a4d0e] border-[#b77c2d]',
    inactiveTab: 'bg-[#e9dec2]/60 text-[#6d5c45] border-transparent hover:text-[#3a2f21]',
  },
  light: {
    shell: 'bg-white text-slate-900',
    toolbar: 'bg-slate-50 border-slate-200',
    sidebar: 'bg-slate-50/80 border-slate-200',
    tabBar: 'bg-slate-100 border-slate-200',
    editor: 'bg-white text-slate-900 placeholder:text-slate-400 caret-amber-600',
    gutter: 'bg-slate-50 text-slate-400 border-slate-200',
    status: 'bg-slate-50 border-slate-200 text-slate-600',
    border: 'border-slate-200',
    muted: 'text-slate-500',
    chip: 'bg-slate-100 text-slate-700 border-slate-300',
    activeTab: 'bg-white text-amber-700 border-amber-500',
    inactiveTab: 'bg-slate-100/70 text-slate-600 border-transparent hover:text-slate-900',
  },
  matrix: {
    shell: 'bg-[#040a06] text-emerald-300',
    toolbar: 'bg-[#07120a] border-emerald-950',
    sidebar: 'bg-[#050e08] border-emerald-950',
    tabBar: 'bg-[#030704] border-emerald-950',
    editor: 'bg-[#040a06] text-emerald-300 placeholder:text-emerald-900 caret-emerald-400',
    gutter: 'bg-[#030804] text-emerald-800 border-emerald-950',
    status: 'bg-[#07120a] border-emerald-950 text-emerald-600',
    border: 'border-emerald-950',
    muted: 'text-emerald-600',
    chip: 'bg-emerald-950/70 text-emerald-300 border-emerald-900',
    activeTab: 'bg-[#040a06] text-emerald-200 border-emerald-500',
    inactiveTab: 'bg-[#07120a]/60 text-emerald-700 border-transparent hover:text-emerald-300',
  },
};

function createNoteId(): string {
  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeDefaultNotes(): NotepadNote[] {
  const now = Date.now();
  return [
    {
      id: 'note-welcome',
      title: 'Boas-vindas ao Bloco de Notas',
      format: 'md',
      pinned: true,
      tags: ['guia', 'atalhos'],
      createdAt: now,
      updatedAt: now,
      content: `# Bloco de Notas — WazzimaGiygg Core

Escreva rascunhos, anotações rápidas, listas de tarefas, códigos ou textos em **Markdown** e **Wikitext** com salvamento automático local.

## Atalhos úteis
- **Ctrl + N**: Nova nota
- **Ctrl + F**: Localizar texto
- **Ctrl + H**: Localizar e substituir
- **Ctrl + G**: Ir para linha
- **F5**: Inserir data e hora atual
- **Ctrl + S**: Salvar e baixar cópia no computador
- **Tab**: Inserir recuo com espaços

## Lista rápida
- [x] Editor com abas e salvamento automático
- [x] Localizar e substituir (com opção Regex)
- [x] Transformações de texto e prévia Markdown segura
- [ ] Adicionar suas próprias notas!
`,
    },
  ];
}

function loadNotes(): NotepadNote[] {
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return makeDefaultNotes();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return makeDefaultNotes();
    const valid = parsed
      .filter((item): item is Partial<NotepadNote> => Boolean(item && typeof item === 'object'))
      .map((item) => {
        const fmt: NoteFormat =
          item.format === 'md' ||
          item.format === 'log' ||
          item.format === 'json' ||
          item.format === 'wikitext'
            ? item.format
            : 'txt';
        return {
          id: typeof item.id === 'string' && item.id ? item.id : createNoteId(),
          title: typeof item.title === 'string' && item.title.trim() ? item.title : 'Sem título',
          content: typeof item.content === 'string' ? item.content : '',
          format: fmt,
          pinned: Boolean(item.pinned),
          tags: Array.isArray(item.tags)
            ? item.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
            : [],
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
        };
      })
      .slice(0, MAX_NOTES);
    return valid.length > 0 ? valid : makeDefaultNotes();
  } catch {
    return makeDefaultNotes();
  }
}

function loadPrefs(): NotepadPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotepadPrefs>;
    return {
      theme:
        parsed.theme === 'sepia' || parsed.theme === 'light' || parsed.theme === 'matrix'
          ? parsed.theme
          : 'dark',
      font:
        parsed.font === 'sans' || parsed.font === 'serif' ? parsed.font : 'mono',
      fontSize:
        typeof parsed.fontSize === 'number'
          ? Math.max(11, Math.min(24, parsed.fontSize))
          : DEFAULT_PREFS.fontSize,
      wordWrap: typeof parsed.wordWrap === 'boolean' ? parsed.wordWrap : true,
      lineNumbers: typeof parsed.lineNumbers === 'boolean' ? parsed.lineNumbers : true,
      tabSize: parsed.tabSize === 4 ? 4 : 2,
      sidebarOpen: typeof parsed.sidebarOpen === 'boolean' ? parsed.sidebarOpen : true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function downloadBlob(filename: string, content: string, mime: string) {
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

function sanitizeFilename(title: string): string {
  return (
    title
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'nota'
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function inferFormatFromFileName(name: string): NoteFormat {
  const lower = name.toLowerCase();
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'md';
  if (lower.endsWith('.log')) return 'log';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.wiki') || lower.endsWith('.wikitext')) return 'wikitext';
  return 'txt';
}

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-b-${idx}`} className="font-bold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="rounded bg-black/20 px-1 py-0.5 font-mono-wiki text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = tokenRe.lastIndex;
    idx += 1;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function SafeMarkdownPreview({ content, mutedClass }: { content: string; mutedClass: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      blocks.push(
        <pre
          key={`code-${i}`}
          className="my-2 overflow-x-auto rounded-lg border border-black/15 bg-black/20 p-3 font-mono-wiki text-xs leading-relaxed"
        >
          {codeLines.join('\n')}
        </pre>
      );
      i += 1;
      continue;
    }

    if (/^###\s+/.test(line)) {
      blocks.push(
        <h3 key={`h3-${i}`} className="mt-4 mb-1.5 text-sm font-bold">
          {renderInlineMarkdown(line.replace(/^###\s+/, ''), `h3-${i}`)}
        </h3>
      );
    } else if (/^##\s+/.test(line)) {
      blocks.push(
        <h2 key={`h2-${i}`} className="mt-5 mb-2 border-b border-current/15 pb-1 text-base font-bold">
          {renderInlineMarkdown(line.replace(/^##\s+/, ''), `h2-${i}`)}
        </h2>
      );
    } else if (/^#\s+/.test(line)) {
      blocks.push(
        <h1 key={`h1-${i}`} className="mt-2 mb-3 text-xl font-bold tracking-tight">
          {renderInlineMarkdown(line.replace(/^#\s+/, ''), `h1-${i}`)}
        </h1>
      );
    } else if (/^---+$/.test(line.trim())) {
      blocks.push(<hr key={`hr-${i}`} className="my-4 border-current/20" />);
    } else if (/^\s*[-*]\s+\[( |x|X)\]\s+/.test(line)) {
      const checked = /^\s*[-*]\s+\[(x|X)\]/.test(line);
      const label = line.replace(/^\s*[-*]\s+\[( |x|X)\]\s+/, '');
      blocks.push(
        <div key={`chk-${i}`} className="my-1 flex items-start gap-2 text-sm">
          <span
            className={`mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border text-[10px] ${
              checked ? 'border-emerald-500 bg-emerald-500/20 text-emerald-400' : 'border-current/40'
            }`}
          >
            {checked ? '✓' : ''}
          </span>
          <span className={checked ? 'line-through opacity-70' : ''}>
            {renderInlineMarkdown(label, `chk-${i}`)}
          </span>
        </div>
      );
    } else if (/^\s*[-*]\s+/.test(line)) {
      blocks.push(
        <li key={`li-${i}`} className="ml-5 list-disc text-sm leading-relaxed">
          {renderInlineMarkdown(line.replace(/^\s*[-*]\s+/, ''), `li-${i}`)}
        </li>
      );
    } else if (/^>\s?/.test(line)) {
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className={`my-2 border-l-2 border-amber-400/70 pl-3 text-sm italic ${mutedClass}`}
        >
          {renderInlineMarkdown(line.replace(/^>\s?/, ''), `q-${i}`)}
        </blockquote>
      );
    } else if (line.trim() === '') {
      blocks.push(<div key={`sp-${i}`} className="h-2" />);
    } else {
      blocks.push(
        <p key={`p-${i}`} className="my-1 text-sm leading-relaxed">
          {renderInlineMarkdown(line, `p-${i}`)}
        </p>
      );
    }
    i += 1;
  }

  return <div className="space-y-0.5">{blocks}</div>;
}

function buildFindRegex(query: string, caseSensitive: boolean, useRegex: boolean): RegExp | null {
  if (!query) return null;
  try {
    const flags = caseSensitive ? 'g' : 'gi';
    if (useRegex) return new RegExp(query, flags);
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(escaped, flags);
  } catch {
    return null;
  }
}

export function NotepadWindow({ onDirtyChange }: NotepadWindowProps) {
  const [notes, setNotes] = useState<NotepadNote[]>(() => loadNotes());
  const [openTabIds, setOpenTabIds] = useState<string[]>(() => {
    const initial = loadNotes();
    return initial.slice(0, 4).map((n) => n.id);
  });
  const [activeNoteId, setActiveNoteId] = useState<string>(() => loadNotes()[0]?.id ?? '');
  const [prefs, setPrefs] = useState<NotepadPrefs>(() => loadPrefs());
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [sidebarFilter, setSidebarFilter] = useState<SidebarFilter>('all');
  const [sortBy, setSortBy] = useState<NoteSort>('recent');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('edit');
  const [findOpen, setFindOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [gotoOpen, setGotoOpen] = useState(false);
  const [gotoValue, setGotoValue] = useState('');
  const [transformOpen, setTransformOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [copied, setCopied] = useState<'none' | 'text' | 'wiki'>('none');
  const [toast, setToast] = useState<string | null>(null);
  const [lastSavedTime, setLastSavedTime] = useState<string>(() =>
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );
  const [cursorInfo, setCursorInfo] = useState({ line: 1, col: 1, selected: 0 });
  const [editingTagInput, setEditingTagInput] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const matchIdxRef = useRef<number>(-1);
  const toastTimerRef = useRef<number | null>(null);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? notes[0] ?? null,
    [notes, activeNoteId]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Auto-save notes to localStorage (also visible in Console's live Sync monitor)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes.slice(0, MAX_NOTES)));
        setLastSavedTime(
          new Date().toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
        onDirtyChange?.(false);
      } catch {
        // Ignore storage quota error
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [notes, onDirtyChange]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota error
    }
  }, [prefs]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const updateActiveNote = useCallback(
    (patch: Partial<NotepadNote>) => {
      if (!activeNote) return;
      onDirtyChange?.(true);
      setNotes((prev) =>
        prev.map((n) =>
          n.id === activeNote.id ? { ...n, ...patch, updatedAt: Date.now() } : n
        )
      );
    },
    [activeNote, onDirtyChange]
  );

  const createNote = useCallback(
    (initial?: Partial<NotepadNote>) => {
      const now = Date.now();
      const note: NotepadNote = {
        id: createNoteId(),
        title: initial?.title || `Nota ${notes.length + 1}`,
        content: initial?.content ?? '',
        format: initial?.format ?? 'txt',
        pinned: Boolean(initial?.pinned),
        tags: initial?.tags ?? [],
        createdAt: now,
        updatedAt: now,
      };
      setNotes((prev) => [note, ...prev].slice(0, MAX_NOTES));
      setOpenTabIds((prev) => [note.id, ...prev.filter((id) => id !== note.id)].slice(0, 12));
      setActiveNoteId(note.id);
      setPreviewMode('edit');
      window.requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [notes.length]
  );

  const openNoteInTab = useCallback((noteId: string) => {
    setOpenTabIds((prev) => (prev.includes(noteId) ? prev : [...prev, noteId].slice(-12)));
    setActiveNoteId(noteId);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  }, []);

  const closeTab = useCallback(
    (noteId: string) => {
      setOpenTabIds((prev) => {
        const next = prev.filter((id) => id !== noteId);
        if (activeNoteId === noteId) {
          setActiveNoteId(next[next.length - 1] ?? notes.find((n) => n.id !== noteId)?.id ?? '');
        }
        return next;
      });
    },
    [activeNoteId, notes]
  );

  const duplicateNote = useCallback(
    (note: NotepadNote) => {
      createNote({
        title: `${note.title} (cópia)`,
        content: note.content,
        format: note.format,
        tags: [...note.tags],
      });
      showToast('Nota duplicada.');
    },
    [createNote, showToast]
  );

  const deleteNote = useCallback(
    (noteId: string) => {
      setNotes((prev) => {
        const remaining = prev.filter((n) => n.id !== noteId);
        if (remaining.length === 0) {
          const fresh: NotepadNote = {
            id: createNoteId(),
            title: 'Sem título',
            content: '',
            format: 'txt',
            pinned: false,
            tags: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          setOpenTabIds([fresh.id]);
          setActiveNoteId(fresh.id);
          return [fresh];
        }
        if (activeNoteId === noteId) {
          setActiveNoteId(remaining[0].id);
        }
        setOpenTabIds((tabs) => {
          const next = tabs.filter((id) => id !== noteId);
          return next.length > 0 ? next : [remaining[0].id];
        });
        return remaining;
      });
      setConfirmDeleteId(null);
      showToast('Nota excluída.');
    },
    [activeNoteId, showToast]
  );

  const updateCursorFromElement = useCallback((el: HTMLTextAreaElement) => {
    const pos = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? pos;
    const before = el.value.slice(0, pos);
    const lines = before.split('\n');
    setCursorInfo({
      line: lines.length,
      col: (lines[lines.length - 1]?.length ?? 0) + 1,
      selected: Math.max(0, end - pos),
    });
  }, []);

  const insertTextAtCursor = useCallback(
    (snippet: string) => {
      const el = textareaRef.current;
      if (!el || !activeNote) return;
      const start = el.selectionStart ?? activeNote.content.length;
      const end = el.selectionEnd ?? start;
      const next =
        activeNote.content.slice(0, start) + snippet + activeNote.content.slice(end);
      updateActiveNote({ content: next });
      window.requestAnimationFrame(() => {
        el.focus();
        const cursor = start + snippet.length;
        el.setSelectionRange(cursor, cursor);
        updateCursorFromElement(el);
      });
    },
    [activeNote, updateActiveNote, updateCursorFromElement]
  );

  const handleTransform = useCallback(
    (
      kind:
        | 'upper'
        | 'lower'
        | 'title'
        | 'sort-asc'
        | 'sort-desc'
        | 'dedupe'
        | 'trim'
        | 'tabs-to-spaces'
    ) => {
      if (!activeNote) return;
      const el = textareaRef.current;
      const start = el?.selectionStart ?? 0;
      const end = el?.selectionEnd ?? 0;
      const hasSelection = end > start;
      const target = hasSelection ? activeNote.content.slice(start, end) : activeNote.content;

      let out = target;
      switch (kind) {
        case 'upper':
          out = target.toLocaleUpperCase('pt-BR');
          break;
        case 'lower':
          out = target.toLocaleLowerCase('pt-BR');
          break;
        case 'title':
          out = target.replace(/\p{L}+/gu, (word) =>
            word.charAt(0).toLocaleUpperCase('pt-BR') + word.slice(1).toLocaleLowerCase('pt-BR')
          );
          break;
        case 'sort-asc':
          out = target.split('\n').sort((a, b) => a.localeCompare(b, 'pt-BR')).join('\n');
          break;
        case 'sort-desc':
          out = target.split('\n').sort((a, b) => b.localeCompare(a, 'pt-BR')).join('\n');
          break;
        case 'dedupe':
          out = Array.from(new Set(target.split('\n'))).join('\n');
          break;
        case 'trim':
          out = target.split('\n').map((l) => l.trimEnd()).join('\n');
          break;
        case 'tabs-to-spaces':
          out = target.replace(/\t/g, ' '.repeat(prefs.tabSize));
          break;
      }

      const nextContent = hasSelection
        ? activeNote.content.slice(0, start) + out + activeNote.content.slice(end)
        : out;
      updateActiveNote({ content: nextContent });
      setTransformOpen(false);
      showToast('Texto transformado.');
    },
    [activeNote, prefs.tabSize, updateActiveNote, showToast]
  );

  // Find matches
  const findMatches = useMemo(() => {
    if (!activeNote || !findQuery) return [] as Array<{ start: number; end: number }>;
    const re = buildFindRegex(findQuery, caseSensitive, useRegex);
    if (!re) return [];
    const results: Array<{ start: number; end: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(activeNote.content)) !== null) {
      if (m[0].length === 0) {
        re.lastIndex += 1;
        continue;
      }
      results.push({ start: m.index, end: m.index + m[0].length });
      if (results.length >= 2000) break;
    }
    return results;
  }, [activeNote, findQuery, caseSensitive, useRegex]);

  const jumpToMatch = useCallback(
    (direction: 1 | -1) => {
      if (findMatches.length === 0) return;
      const el = textareaRef.current;
      if (!el) return;
      const nextIdx =
        (matchIdxRef.current + direction + findMatches.length) % findMatches.length;
      matchIdxRef.current = nextIdx;
      const hit = findMatches[nextIdx];
      el.focus();
      el.setSelectionRange(hit.start, hit.end);
      updateCursorFromElement(el);
    },
    [findMatches, updateCursorFromElement]
  );

  const handleReplaceOne = useCallback(() => {
    if (!activeNote || findMatches.length === 0) return;
    const el = textareaRef.current;
    const idx = matchIdxRef.current >= 0 ? matchIdxRef.current % findMatches.length : 0;
    const hit = findMatches[idx];
    const next =
      activeNote.content.slice(0, hit.start) +
      replaceQuery +
      activeNote.content.slice(hit.end);
    updateActiveNote({ content: next });
    window.requestAnimationFrame(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(hit.start, hit.start + replaceQuery.length);
        updateCursorFromElement(el);
      }
    });
    showToast('Ocorrência substituída.');
  }, [activeNote, findMatches, replaceQuery, updateActiveNote, updateCursorFromElement, showToast]);

  const handleReplaceAll = useCallback(() => {
    if (!activeNote || !findQuery) return;
    const re = buildFindRegex(findQuery, caseSensitive, useRegex);
    if (!re) {
      showToast('Expressão regular inválida.');
      return;
    }
    let count = 0;
    const next = activeNote.content.replace(re, () => {
      count += 1;
      return replaceQuery;
    });
    if (count === 0) {
      showToast('Nenhuma ocorrência encontrada.');
      return;
    }
    updateActiveNote({ content: next });
    showToast(`${count} ocorrência(s) substituída(s).`);
  }, [activeNote, findQuery, caseSensitive, useRegex, replaceQuery, updateActiveNote, showToast]);

  const handleGotoLine = useCallback(() => {
    const el = textareaRef.current;
    if (!el || !activeNote) return;
    const num = Math.max(1, parseInt(gotoValue, 10) || 1);
    const lines = activeNote.content.split('\n');
    const clamped = Math.min(num, lines.length);
    let pos = 0;
    for (let i = 0; i < clamped - 1; i += 1) {
      pos += lines[i].length + 1;
    }
    setGotoOpen(false);
    setGotoValue('');
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(pos, pos);
      const lineHeight = prefs.fontSize * 1.6;
      el.scrollTop = Math.max(0, (clamped - 3) * lineHeight);
      updateCursorFromElement(el);
    });
  }, [activeNote, gotoValue, prefs.fontSize, updateCursorFromElement]);

  const handleExportCurrent = useCallback(
    (ext: NoteFormat | 'html') => {
      if (!activeNote) return;
      const base = sanitizeFilename(activeNote.title);
      if (ext === 'html') {
        const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(
          activeNote.title
        )}</title><style>body{font-family:system-ui,sans-serif;max-width:780px;margin:2rem auto;padding:0 1rem;line-height:1.6}pre{white-space:pre-wrap;font-family:ui-monospace,monospace;background:#f4f4f5;padding:1rem;border-radius:8px}</style></head><body><h1>${escapeHtml(
          activeNote.title
        )}</h1><pre>${escapeHtml(activeNote.content)}</pre></body></html>`;
        downloadBlob(`${base}.html`, html, 'text/html;charset=utf-8');
      } else if (ext === 'json') {
        downloadBlob(
          `${base}.json`,
          JSON.stringify(activeNote, null, 2),
          'application/json;charset=utf-8'
        );
      } else {
        const mime = ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
        downloadBlob(`${base}.${ext}`, activeNote.content, mime);
      }
      setExportOpen(false);
      showToast(`Exportado como ${base}.${ext}`);
    },
    [activeNote, showToast]
  );

  const handleExportAllBackup = useCallback(() => {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      `bloco-de-notas-backup-${stamp}.json`,
      JSON.stringify({ schema: 'wazzima-notepad-backup/v1', exportedAt: new Date().toISOString(), notes }, null, 2),
      'application/json;charset=utf-8'
    );
    setExportOpen(false);
    showToast(`Backup com ${notes.length} nota(s) exportado.`);
  }, [notes, showToast]);

  const handleOpenLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const cleanName = file.name.replace(/\.[^.]+$/, '') || file.name;
      createNote({
        title: cleanName,
        content,
        format: inferFormatFromFileName(file.name),
      });
      showToast(`Arquivo "${file.name}" aberto.`);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as { notes?: NotepadNote[] } | NotepadNote[];
        const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.notes) ? parsed.notes : [];
        if (list.length === 0) {
          showToast('Nenhuma nota válida encontrada no backup.');
          return;
        }
        const imported: NotepadNote[] = list.map((item) => ({
          id: createNoteId(),
          title: typeof item.title === 'string' && item.title.trim() ? item.title : 'Importada',
          content: typeof item.content === 'string' ? item.content : '',
          format:
            item.format === 'md' ||
            item.format === 'log' ||
            item.format === 'json' ||
            item.format === 'wikitext'
              ? item.format
              : 'txt',
          pinned: Boolean(item.pinned),
          tags: Array.isArray(item.tags) ? item.tags.filter((t) => typeof t === 'string') : [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }));
        setNotes((prev) => [...imported, ...prev].slice(0, MAX_NOTES));
        setActiveNoteId(imported[0].id);
        setOpenTabIds((prev) => [imported[0].id, ...prev].slice(0, 12));
        showToast(`${imported.length} nota(s) importada(s).`);
      } catch {
        showToast('Erro ao ler arquivo de backup JSON.');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handlePrint = useCallback(() => {
    if (!activeNote) return;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument;
    if (doc) {
      doc.open();
      doc.write(
        `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(
          activeNote.title
        )}</title><style>body{font-family:ui-monospace,monospace;padding:24px;white-space:pre-wrap;line-height:1.5;font-size:12px}h1{font-family:system-ui,sans-serif;font-size:18px;margin-bottom:12px;border-bottom:1px solid #ddd;padding-bottom:6px}</style></head><body><h1>${escapeHtml(
          activeNote.title
        )}</h1><div>${escapeHtml(activeNote.content)}</div></body></html>`
      );
      doc.close();
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }
    window.setTimeout(() => iframe.remove(), 1200);
  }, [activeNote]);

  const handleCopy = useCallback(
    async (mode: 'text' | 'wiki') => {
      if (!activeNote) return;
      const payload =
        mode === 'wiki'
          ? `== ${activeNote.title} ==\n${activeNote.content}`
          : activeNote.content;
      try {
        await navigator.clipboard.writeText(payload);
        setCopied(mode);
        showToast(mode === 'wiki' ? 'Copiado como Wikitext.' : 'Conteúdo copiado.');
        window.setTimeout(() => setCopied('none'), 1600);
      } catch {
        showToast('Não foi possível copiar automaticamente.');
      }
    },
    [activeNote, showToast]
  );

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const isMod = e.ctrlKey || e.metaKey;
    if (isMod && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setFindOpen(true);
      window.requestAnimationFrame(() => findInputRef.current?.focus());
      return;
    }
    if (isMod && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      setFindOpen(true);
      setReplaceOpen(true);
      window.requestAnimationFrame(() => findInputRef.current?.focus());
      return;
    }
    if (isMod && e.key.toLowerCase() === 'g') {
      e.preventDefault();
      setGotoOpen(true);
      return;
    }
    if (isMod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (activeNote) handleExportCurrent(activeNote.format);
      return;
    }
    if (isMod && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      createNote();
      return;
    }
    if (e.key === 'F5') {
      e.preventDefault();
      insertTextAtCursor(new Date().toLocaleString('pt-BR'));
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      insertTextAtCursor(' '.repeat(prefs.tabSize));
    }
  };

  const handleAddTag = () => {
    if (!activeNote) return;
    const tag = editingTagInput.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 20);
    if (!tag || activeNote.tags.includes(tag) || activeNote.tags.length >= 8) {
      setEditingTagInput('');
      return;
    }
    updateActiveNote({ tags: [...activeNote.tags, tag] });
    setEditingTagInput('');
  };

  const filteredNotes = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    const list = notes.filter((n) => {
      if (sidebarFilter === 'pinned' && !n.pinned) return false;
      if (
        sidebarFilter !== 'all' &&
        sidebarFilter !== 'pinned' &&
        n.format !== sidebarFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'pt-BR');
      if (sortBy === 'size') return b.content.length - a.content.length;
      return b.updatedAt - a.updatedAt;
    });
  }, [notes, sidebarQuery, sidebarFilter, sortBy]);

  const stats = useMemo(() => {
    const text = activeNote?.content ?? '';
    const chars = text.length;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const lineCount = text.split('\n').length;
    const readMin = Math.max(1, Math.ceil(words / 200));
    return { chars, words, lineCount, readMin };
  }, [activeNote?.content]);

  const theme = THEME_CLASSES[prefs.theme];
  const fontClass =
    prefs.font === 'mono'
      ? 'font-mono-wiki'
      : prefs.font === 'serif'
        ? 'font-serif'
        : 'font-sans';

  const visibleTabs = useMemo(
    () =>
      openTabIds
        .map((id) => notes.find((n) => n.id === id))
        .filter((n): n is NotepadNote => Boolean(n)),
    [openTabIds, notes]
  );

  return (
    <div className={`relative flex h-full min-h-0 flex-1 flex-col overflow-hidden ${theme.shell}`}>
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.markdown,.log,.json,.csv,.js,.ts,.tsx,.jsx,.html,.css,.xml,.ini,.wiki,.wikitext"
        onChange={handleOpenLocalFile}
        className="hidden"
      />
      <input
        ref={backupInputRef}
        type="file"
        accept=".json"
        onChange={handleImportBackup}
        className="hidden"
      />

      {/* Top Toolbar */}
      <div className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-2.5 py-1.5 ${theme.toolbar}`}>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setPrefs((p) => ({ ...p, sidebarOpen: !p.sidebarOpen }))}
            className={`rounded-md border p-1.5 transition-colors hover:opacity-90 ${theme.chip}`}
            title={prefs.sidebarOpen ? 'Ocultar lista de notas' : 'Mostrar lista de notas'}
          >
            {prefs.sidebarOpen ? (
              <PanelLeftClose className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            )}
          </button>

          <div className="mx-0.5 flex items-center gap-1.5 pr-1.5">
            <StickyNote className="h-4 w-4 text-amber-400" />
            <span className="hidden text-xs font-semibold sm:inline">Bloco de Notas</span>
          </div>

          <button
            type="button"
            onClick={() => createNote()}
            className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2 py-1 text-[11px] font-semibold text-slate-950 transition-colors hover:bg-amber-400"
            title="Nova nota (Ctrl+N)"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nova</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors hover:opacity-90 ${theme.chip}`}
            title="Abrir arquivo de texto do computador"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Abrir</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setExportOpen((v) => !v);
                setTransformOpen(false);
              }}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors hover:opacity-90 ${theme.chip}`}
              title="Salvar ou exportar nota"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Exportar</span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>
            {exportOpen && (
              <div
                className={`absolute left-0 top-full z-30 mt-1 w-48 overflow-hidden rounded-lg border shadow-xl ${theme.toolbar}`}
              >
                {(['txt', 'md', 'log', 'wikitext', 'json', 'html'] as const).map((ext) => (
                  <button
                    key={ext}
                    type="button"
                    onClick={() => handleExportCurrent(ext)}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] hover:bg-amber-500/15"
                  >
                    {ext === 'json' ? (
                      <FileJson className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
                    )}
                    <span>Exportar como .{ext}</span>
                  </button>
                ))}
                <div className={`my-1 border-t ${theme.border}`} />
                <button
                  type="button"
                  onClick={handleExportAllBackup}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] hover:bg-amber-500/15"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Backup de todas (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    backupInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] hover:bg-amber-500/15"
                >
                  <Upload className="h-3.5 w-3.5 text-violet-400" />
                  <span>Importar backup (.json)</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setFindOpen((v) => !v);
              window.requestAnimationFrame(() => findInputRef.current?.focus());
            }}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors ${
              findOpen ? 'border-amber-500/60 bg-amber-500/20 text-amber-300' : theme.chip
            }`}
            title="Localizar e substituir (Ctrl+F / Ctrl+H)"
          >
            <Search className="h-3.5 w-3.5" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setTransformOpen((v) => !v);
                setExportOpen(false);
              }}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors hover:opacity-90 ${theme.chip}`}
              title="Transformações de texto"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Texto</span>
            </button>
            {transformOpen && (
              <div
                className={`absolute left-0 top-full z-30 mt-1 w-52 overflow-hidden rounded-lg border shadow-xl ${theme.toolbar}`}
              >
                {(
                  [
                    ['upper', 'MAIÚSCULAS'],
                    ['lower', 'minúsculas'],
                    ['title', 'Primeira Maiúscula'],
                    ['sort-asc', 'Ordenar linhas (A–Z)'],
                    ['sort-desc', 'Ordenar linhas (Z–A)'],
                    ['dedupe', 'Remover linhas duplicadas'],
                    ['trim', 'Remover espaços finais'],
                    ['tabs-to-spaces', `Converter Tabs (${prefs.tabSize} esp.)`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleTransform(id)}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] hover:bg-amber-500/15"
                  >
                    <ArrowUpDown className="h-3 w-3 opacity-60" />
                    <span>{label}</span>
                  </button>
                ))}
                <div className={`my-1 border-t ${theme.border}`} />
                <button
                  type="button"
                  onClick={() => {
                    insertTextAtCursor(new Date().toLocaleString('pt-BR'));
                    setTransformOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] hover:bg-amber-500/15"
                >
                  <Clock className="h-3 w-3 text-amber-400" />
                  <span>Inserir data/hora (F5)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    insertTextAtCursor('\n- [ ] ');
                    setTransformOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] hover:bg-amber-500/15"
                >
                  <Check className="h-3 w-3 text-emerald-400" />
                  <span>Inserir tarefa [ ]</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    insertTextAtCursor('\n----------------------------------------\n');
                    setTransformOpen(false);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] hover:bg-amber-500/15"
                >
                  <Minus className="h-3 w-3 opacity-70" />
                  <span>Inserir separador</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleCopy('text')}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] ${theme.chip}`}
            title="Copiar todo o conteúdo"
          >
            {copied === 'text' ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleCopy('wiki')}
            className={`hidden items-center gap-1 rounded-md border px-2 py-1 text-[11px] xl:inline-flex ${theme.chip}`}
            title="Copiar formatado como Wikitext"
          >
            {copied === 'wiki' ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Code2 className="h-3.5 w-3.5" />
            )}
            <span>Wiki</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className={`hidden rounded-md border p-1.5 sm:inline-flex ${theme.chip}`}
            title="Imprimir nota"
          >
            <Printer className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Right Controls: View, Font, Wrap, Theme */}
        <div className="flex flex-wrap items-center gap-1">
          <div className={`flex overflow-hidden rounded-md border ${theme.border}`}>
            {(
              [
                ['edit', 'Editar', Code2],
                ['split', 'Dividir', Columns2],
                ['preview', 'Prévia', Eye],
              ] as const
            ).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPreviewMode(mode)}
                className={`inline-flex items-center gap-1 px-1.5 py-1 text-[10.5px] transition-colors ${
                  previewMode === mode
                    ? 'bg-amber-500/20 text-amber-400 font-semibold'
                    : 'opacity-70 hover:opacity-100'
                }`}
                title={label}
              >
                <Icon className="h-3 w-3" />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPrefs((p) => ({ ...p, wordWrap: !p.wordWrap }))}
            className={`rounded-md border p-1.5 ${
              prefs.wordWrap ? 'border-amber-500/60 bg-amber-500/20 text-amber-400' : theme.chip
            }`}
            title="Quebra de linha automática"
          >
            <WrapText className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setPrefs((p) => ({ ...p, lineNumbers: !p.lineNumbers }))}
            className={`hidden rounded-md border p-1.5 sm:inline-flex ${
              prefs.lineNumbers ? 'border-amber-500/60 bg-amber-500/20 text-amber-400' : theme.chip
            }`}
            title="Exibir números de linha"
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>

          <select
            aria-label="Fonte do editor"
            value={prefs.font}
            onChange={(e) => setPrefs((p) => ({ ...p, font: e.target.value as EditorFont }))}
            className={`hidden rounded-md border px-1.5 py-1 text-[10.5px] outline-none sm:block ${theme.chip}`}
          >
            <option value="mono">Mono</option>
            <option value="sans">Sans</option>
            <option value="serif">Serif</option>
          </select>

          <div className={`hidden items-center overflow-hidden rounded-md border sm:flex ${theme.border}`}>
            <button
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, fontSize: Math.max(11, p.fontSize - 1) }))}
              className="px-1.5 py-1 text-[11px] hover:bg-amber-500/15"
              title="Diminuir fonte"
            >
              −
            </button>
            <span className="px-1 font-mono-wiki text-[10px] opacity-80">
              {Math.round(prefs.fontSize)}
            </span>
            <button
              type="button"
              onClick={() => setPrefs((p) => ({ ...p, fontSize: Math.min(24, p.fontSize + 1) }))}
              className="px-1.5 py-1 text-[11px] hover:bg-amber-500/15"
              title="Aumentar fonte"
            >
              +
            </button>
          </div>

          <select
            aria-label="Tema do bloco de notas"
            value={prefs.theme}
            onChange={(e) => setPrefs((p) => ({ ...p, theme: e.target.value as EditorTheme }))}
            className={`rounded-md border px-1.5 py-1 text-[10.5px] outline-none ${theme.chip}`}
          >
            <option value="dark">Escuro</option>
            <option value="sepia">Sépia</option>
            <option value="light">Claro</option>
            <option value="matrix">Matrix</option>
          </select>
        </div>
      </div>

      {/* Main Split: Sidebar + Editor */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Sidebar */}
        {prefs.sidebarOpen && (
          <aside className={`flex w-60 shrink-0 flex-col border-r sm:w-64 ${theme.sidebar}`}>
            <div className={`space-y-2 border-b p-2 ${theme.border}`}>
              <div className={`flex items-center gap-1.5 rounded-md border px-2 py-1 ${theme.chip}`}>
                <Search className="h-3.5 w-3.5 shrink-0 opacity-60" />
                <input
                  type="search"
                  value={sidebarQuery}
                  onChange={(e) => setSidebarQuery(e.target.value)}
                  placeholder="Buscar notas ou tags..."
                  className="min-w-0 flex-1 bg-transparent text-[11px] outline-none placeholder:opacity-60"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['all', 'Todas'],
                      ['pinned', 'Fixadas'],
                      ['md', '.md'],
                      ['txt', '.txt'],
                      ['log', '.log'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSidebarFilter(val)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                        sidebarFilter === val
                          ? 'bg-amber-500 text-slate-950'
                          : 'opacity-70 hover:bg-amber-500/15 hover:opacity-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Ordenar notas"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as NoteSort)}
                  className={`rounded border px-1 py-0.5 text-[10px] outline-none ${theme.chip}`}
                >
                  <option value="recent">Recentes</option>
                  <option value="title">Título</option>
                  <option value="size">Tamanho</option>
                </select>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-1.5">
              {filteredNotes.length === 0 ? (
                <p className={`py-6 text-center text-[11px] ${theme.muted}`}>
                  Nenhuma nota encontrada.
                </p>
              ) : (
                filteredNotes.map((note) => {
                  const isActive = note.id === activeNote?.id;
                  const snippet = note.content.replace(/\s+/g, ' ').trim().slice(0, 68);
                  return (
                    <div
                      key={note.id}
                      onClick={() => openNoteInTab(note.id)}
                      className={`group cursor-pointer rounded-lg border p-2 transition-colors ${
                        isActive
                          ? 'border-amber-500/50 bg-amber-500/12'
                          : 'border-transparent hover:border-current/10 hover:bg-current/5'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0 flex-1">
                          {renamingId === note.id ? (
                            <input
                              type="text"
                              autoFocus
                              defaultValue={note.title}
                              onClick={(e) => e.stopPropagation()}
                              onBlur={(e) => {
                                const val = e.target.value.trim();
                                if (val) {
                                  setNotes((prev) =>
                                    prev.map((n) =>
                                      n.id === note.id ? { ...n, title: val, updatedAt: Date.now() } : n
                                    )
                                  );
                                }
                                setRenamingId(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              className="w-full rounded border border-amber-500/50 bg-transparent px-1 text-[11px] font-semibold outline-none"
                            />
                          ) : (
                            <p
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                setRenamingId(note.id);
                              }}
                              className="truncate text-[11.5px] font-semibold"
                              title="Duplo clique para renomear"
                            >
                              {note.title}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNotes((prev) =>
                                prev.map((n) =>
                                  n.id === note.id ? { ...n, pinned: !n.pinned } : n
                                )
                              );
                            }}
                            className="rounded p-0.5 hover:bg-amber-500/20"
                            title={note.pinned ? 'Desafixar' : 'Fixar no topo'}
                          >
                            {note.pinned ? (
                              <PinOff className="h-3 w-3 text-amber-400" />
                            ) : (
                              <Pin className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              duplicateNote(note);
                            }}
                            className="rounded p-0.5 hover:bg-amber-500/20"
                            title="Duplicar nota"
                          >
                            <CopyPlus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(note.id);
                            }}
                            className="rounded p-0.5 text-rose-400 hover:bg-rose-500/20"
                            title="Excluir nota"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <p className={`mt-0.5 line-clamp-2 text-[10px] leading-snug ${theme.muted}`}>
                        {snippet || '(nota vazia)'}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5 text-[9.5px] opacity-70">
                        <span className="font-mono-wiki">{FORMAT_LABELS[note.format]}</span>
                        {note.pinned && <Pin className="h-2.5 w-2.5 text-amber-400" />}
                        <span className="ml-auto">
                          {new Date(note.updatedAt).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className={`flex items-center justify-between border-t px-2.5 py-1.5 text-[10px] ${theme.border} ${theme.muted}`}>
              <span>{notes.length} nota(s)</span>
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="text-rose-400 hover:underline"
              >
                Limpar todas
              </button>
            </div>
          </aside>
        )}

        {/* Right: Tabs + Metadata + Find + Editor */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Open Tabs Strip */}
          <div className={`flex shrink-0 items-center gap-0.5 overflow-x-auto border-b px-1.5 pt-1 ${theme.tabBar}`}>
            {visibleTabs.map((tab) => {
              const active = tab.id === activeNote?.id;
              return (
                <div
                  key={tab.id}
                  onClick={() => setActiveNoteId(tab.id)}
                  className={`flex max-w-[180px] shrink-0 cursor-pointer items-center gap-1.5 rounded-t-md border border-b-0 px-2.5 py-1 text-[11px] transition-colors ${
                    active ? theme.activeTab : theme.inactiveTab
                  }`}
                >
                  {tab.pinned && <Pin className="h-2.5 w-2.5 shrink-0 text-amber-400" />}
                  <span className="truncate font-medium">{tab.title}</span>
                  {visibleTabs.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab.id);
                      }}
                      className="rounded p-0.5 opacity-60 hover:bg-rose-500/20 hover:text-rose-400 hover:opacity-100"
                      title="Fechar aba"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => createNote()}
              className="ml-1 mb-1 rounded p-1 opacity-60 hover:bg-amber-500/15 hover:opacity-100"
              title="Nova nota (Ctrl+N)"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Note Header (Title + Format + Tags) */}
          {activeNote && (
            <div className={`flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-1.5 ${theme.toolbar}`}>
              <input
                type="text"
                value={activeNote.title}
                onChange={(e) => updateActiveNote({ title: e.target.value })}
                aria-label="Título da nota"
                className="min-w-[140px] flex-1 bg-transparent text-xs font-semibold outline-none"
                placeholder="Título da nota..."
              />
              <select
                aria-label="Formato da nota"
                value={activeNote.format}
                onChange={(e) => updateActiveNote({ format: e.target.value as NoteFormat })}
                className={`rounded border px-1.5 py-0.5 font-mono-wiki text-[10px] outline-none ${theme.chip}`}
              >
                <option value="txt">.txt (Texto)</option>
                <option value="md">.md (Markdown)</option>
                <option value="wikitext">.wikitext</option>
                <option value="log">.log (Log)</option>
                <option value="json">.json</option>
              </select>
              <div className="hidden items-center gap-1 lg:flex">
                {activeNote.tags.map((tag) => (
                  <span
                    key={tag}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${theme.chip}`}
                  >
                    <Hash className="h-2.5 w-2.5 opacity-60" />
                    {tag}
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveNote({ tags: activeNote.tags.filter((t) => t !== tag) })
                      }
                      className="opacity-60 hover:text-rose-400 hover:opacity-100"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={editingTagInput}
                  onChange={(e) => setEditingTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="+tag"
                  className={`w-16 rounded border bg-transparent px-1.5 py-0.5 text-[10px] outline-none ${theme.border}`}
                />
              </div>
              <button
                type="button"
                onClick={() => updateActiveNote({ content: '' })}
                className="rounded p-1 opacity-60 hover:bg-rose-500/15 hover:text-rose-400 hover:opacity-100"
                title="Limpar texto desta nota"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Find & Replace Bar */}
          {findOpen && (
            <div className={`shrink-0 space-y-1.5 border-b px-3 py-2 ${theme.toolbar}`}>
              <div className="flex flex-wrap items-center gap-1.5">
                <Search className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <input
                  ref={findInputRef}
                  type="text"
                  value={findQuery}
                  onChange={(e) => {
                    setFindQuery(e.target.value);
                    matchIdxRef.current = -1;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      jumpToMatch(e.shiftKey ? -1 : 1);
                    }
                    if (e.key === 'Escape') setFindOpen(false);
                  }}
                  placeholder="Localizar..."
                  className={`min-w-[160px] flex-1 rounded border bg-transparent px-2 py-1 text-[11px] outline-none ${theme.border}`}
                />
                <span className={`font-mono-wiki text-[10px] ${theme.muted}`}>
                  {findQuery ? `${findMatches.length} ocr.` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setCaseSensitive((v) => !v)}
                  className={`rounded border px-1.5 py-0.5 font-mono-wiki text-[10px] ${
                    caseSensitive ? 'border-amber-500 bg-amber-500/20 text-amber-400' : theme.chip
                  }`}
                  title="Diferenciar maiúsculas/minúsculas"
                >
                  Aa
                </button>
                <button
                  type="button"
                  onClick={() => setUseRegex((v) => !v)}
                  className={`rounded border px-1.5 py-0.5 font-mono-wiki text-[10px] ${
                    useRegex ? 'border-amber-500 bg-amber-500/20 text-amber-400' : theme.chip
                  }`}
                  title="Usar expressão regular (Regex)"
                >
                  .*
                </button>
                <button
                  type="button"
                  onClick={() => jumpToMatch(-1)}
                  className={`rounded border p-1 ${theme.chip}`}
                  title="Anterior"
                >
                  <ChevronUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToMatch(1)}
                  className={`rounded border p-1 ${theme.chip}`}
                  title="Próximo"
                >
                  <ChevronDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setReplaceOpen((v) => !v)}
                  className={`rounded border p-1 ${
                    replaceOpen ? 'border-amber-500 bg-amber-500/20 text-amber-400' : theme.chip
                  }`}
                  title="Alternar substituir"
                >
                  <Replace className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setFindOpen(false)}
                  className="rounded p-1 opacity-70 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {replaceOpen && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Replace className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  <input
                    type="text"
                    value={replaceQuery}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleReplaceOne();
                    }}
                    placeholder="Substituir por..."
                    className={`min-w-[160px] flex-1 rounded border bg-transparent px-2 py-1 text-[11px] outline-none ${theme.border}`}
                  />
                  <button
                    type="button"
                    onClick={handleReplaceOne}
                    className={`rounded border px-2 py-1 text-[10.5px] ${theme.chip}`}
                  >
                    Substituir
                  </button>
                  <button
                    type="button"
                    onClick={handleReplaceAll}
                    className="rounded bg-amber-500 px-2 py-1 text-[10.5px] font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    Tudo
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Go to Line Strip */}
          {gotoOpen && (
            <div className={`flex shrink-0 items-center gap-2 border-b px-3 py-1.5 ${theme.toolbar}`}>
              <span className="text-[11px] font-medium">Ir para linha:</span>
              <input
                type="number"
                autoFocus
                min={1}
                max={stats.lineCount}
                value={gotoValue}
                onChange={(e) => setGotoValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleGotoLine();
                  if (e.key === 'Escape') setGotoOpen(false);
                }}
                placeholder={`1–${stats.lineCount}`}
                className={`w-24 rounded border bg-transparent px-2 py-0.5 font-mono-wiki text-[11px] outline-none ${theme.border}`}
              />
              <button
                type="button"
                onClick={handleGotoLine}
                className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-slate-950"
              >
                Ir
              </button>
              <button
                type="button"
                onClick={() => setGotoOpen(false)}
                className="ml-auto rounded p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Editor / Preview Area */}
          {activeNote && (
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {previewMode !== 'preview' && (
                <div className={`flex min-w-0 flex-1 overflow-hidden ${previewMode === 'split' ? `border-r ${theme.border}` : ''}`}>
                  {prefs.lineNumbers && (
                    <div
                      ref={gutterRef}
                      aria-hidden="true"
                      className={`shrink-0 select-none overflow-hidden border-r px-2 py-3 text-right font-mono-wiki ${theme.gutter}`}
                      style={{ fontSize: `${prefs.fontSize}px`, lineHeight: 1.6 }}
                    >
                      {Array.from({ length: Math.min(stats.lineCount, 5000) }).map((_, i) => (
                        <div key={i}>{i + 1}</div>
                      ))}
                    </div>
                  )}
                  <textarea
                    ref={textareaRef}
                    value={activeNote.content}
                    onChange={(e) => {
                      updateActiveNote({ content: e.target.value });
                      updateCursorFromElement(e.target);
                    }}
                    onKeyDown={handleEditorKeyDown}
                    onClick={(e) => updateCursorFromElement(e.currentTarget)}
                    onKeyUp={(e) => updateCursorFromElement(e.currentTarget)}
                    onScroll={(e) => {
                      if (gutterRef.current) {
                        gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                      }
                    }}
                    spellCheck={activeNote.format !== 'json' && activeNote.format !== 'log'}
                    wrap={prefs.wordWrap ? 'soft' : 'off'}
                    placeholder="Comece a digitar sua nota..."
                    className={`h-full min-h-0 flex-1 resize-none border-0 p-3 outline-none ${fontClass} ${theme.editor} ${
                      prefs.wordWrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'
                    }`}
                    style={{ fontSize: `${prefs.fontSize}px`, lineHeight: 1.6 }}
                  />
                </div>
              )}

              {previewMode !== 'edit' && (
                <div className={`min-w-0 flex-1 overflow-y-auto p-4 ${theme.editor}`}>
                  <SafeMarkdownPreview content={activeNote.content} mutedClass={theme.muted} />
                </div>
              )}
            </div>
          )}

          {/* Status Bar */}
          <div className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-3 py-1 font-mono-wiki text-[10px] ${theme.status}`}>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setGotoOpen((v) => !v)}
                className="hover:underline"
                title="Ir para linha (Ctrl+G)"
              >
                Ln {cursorInfo.line}, Col {cursorInfo.col}
              </button>
              {cursorInfo.selected > 0 && <span>({cursorInfo.selected} sel.)</span>}
              <span>{stats.words} palavras</span>
              <span>{stats.chars} chars</span>
              <span className="hidden sm:inline">{stats.lineCount} linhas</span>
              <span className="hidden md:inline">~{stats.readMin} min leitura</span>
            </div>
            <div className="flex items-center gap-3">
              {activeNote && (
                <span className="hidden sm:inline uppercase">{FORMAT_LABELS[activeNote.format].slice(1)}</span>
              )}
              <span>UTF-8 · LF</span>
              <span className="text-emerald-400">Salvo {lastSavedTime}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Note Confirmation Modal */}
      {confirmDeleteId && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className={`w-full max-w-xs rounded-xl border p-4 shadow-2xl ${theme.toolbar}`}>
            <h3 className="text-sm font-semibold">Excluir nota?</h3>
            <p className={`mt-1 text-xs ${theme.muted}`}>
              Esta ação remove a nota permanentemente do armazenamento local.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className={`rounded-md border px-3 py-1.5 text-xs ${theme.chip}`}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => deleteNote(confirmDeleteId)}
                className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Notes Confirmation Modal */}
      {confirmClearAll && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className={`w-full max-w-xs rounded-xl border p-4 shadow-2xl ${theme.toolbar}`}>
            <h3 className="text-sm font-semibold">Limpar todas as notas?</h3>
            <p className={`mt-1 text-xs ${theme.muted}`}>
              Todas as {notes.length} nota(s) salvas serão removidas e o editor voltará com uma nota em branco.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className={`rounded-md border px-3 py-1.5 text-xs ${theme.chip}`}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const fresh: NotepadNote = {
                    id: createNoteId(),
                    title: 'Sem título',
                    content: '',
                    format: 'txt',
                    pinned: false,
                    tags: [],
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                  };
                  setNotes([fresh]);
                  setOpenTabIds([fresh.id]);
                  setActiveNoteId(fresh.id);
                  setConfirmClearAll(false);
                  showToast('Todas as notas foram limpas.');
                }}
                className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Limpar tudo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transient Toast */}
      {toast && (
        <div className="pointer-events-none absolute bottom-10 right-4 z-50 rounded-lg border border-amber-500/40 bg-slate-950/90 px-3 py-1.5 text-[11px] font-medium text-amber-200 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
