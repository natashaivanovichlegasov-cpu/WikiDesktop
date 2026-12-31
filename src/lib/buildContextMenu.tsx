import React from 'react';
import {
  Activity,
  ArrowUp,
  Bold,
  BookA,
  Box,
  DraftingCompass,
  StickyNote,
  SlidersHorizontal,
  Flame,
  Hammer,
  Radio,
  Bookmark,
  BookOpen,
  Calculator,
  Clapperboard,
  Code2,
  Compass,
  Copy,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Gamepad2,
  History,
  Image as ImageIcon,
  Info,
  Italic,
  Layers,
  Library,
  Link2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Moon,
  Music,
  Newspaper,
  Pencil,
  Presentation,
  Printer,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  Shapes,
  Sigma,
  Sun,
  Table2,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { ContextMenuEntry } from '../components/GlobalContextMenu';
import {
  applyTextareaEdit,
  findNearestScrollable,
  isSafeUrl,
  rowToTsv,
  tableToCsv,
  wrapInputSelection,
} from '../components/contextMenuUtils';
import { DEFAULT_DESKTOP_SHORTCUTS } from './assets';
import type {
  DesktopShortcutDef,
  DesktopWindowState,
  ThemeMode,
  WikiPage,
  WindowKind,
} from '../types/wiki';

export interface ContextMenuBuilderDeps {
  target: HTMLElement;
  windows: DesktopWindowState[];
  pages: WikiPage[];
  watchlistIds: string[];
  theme: ThemeMode;
  canManageUsers: boolean;
  onCopy: (text: string, msg?: string) => void;
  onNotify: (msg: string) => void;
  onOpenWindow: (
    kind: WindowKind,
    opts?: {
      pageId?: string;
      initialTab?: 'read' | 'talk' | 'edit' | 'history' | 'source';
      explorerFilter?: 'all' | 'categories' | 'tags' | 'drafts' | 'watchlist';
      slugHint?: string;
      initialPath?: string;
      shortcutId?: string;
    }
  ) => void;
  onLaunchShortcut: (s: DesktopShortcutDef) => void;
  onNavigateSlug: (slugOrTitle: string) => void;
  onFocusWindow: (id: string) => void;
  onMinimizeWindow: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onCloseWindow: (id: string) => void;
  onCloseOtherWindows: (keepId: string) => void;
  onCascadeWindows: () => void;
  onMinimizeAll: () => void;
  onRestoreAll: () => void;
  onToggleTheme: () => void;
  desktopIconsHidden: boolean;
  onToggleDesktopIcons: () => void;
  onResetIcons: () => void;
  onOpenSearch: () => void;
  onToggleWatchlist: (pageId: string) => void;
}

function findPageBySlugOrTitle(pages: WikiPage[], raw: string): WikiPage | undefined {
  const lower = raw.trim().toLowerCase();
  return pages.find(
    (p) =>
      p.slug.toLowerCase() === lower ||
      p.title.toLowerCase() === lower ||
      p.slug.toLowerCase().endsWith(`:${lower}`)
  );
}

export function buildContextMenuEntries(deps: ContextMenuBuilderDeps): ContextMenuEntry[] {
  const { target, windows, pages, watchlistIds, theme } = deps;
  const entries: ContextMenuEntry[] = [];
  let seq = 0;
  const sep = () => entries.push({ kind: 'separator', id: `sep-${seq++}` });
  const hdr = (label: string) => entries.push({ kind: 'header', id: `hdr-${seq++}`, label });
  const act = (item: Omit<Extract<ContextMenuEntry, { kind: 'action' }>, 'kind' | 'id'>) =>
    entries.push({ kind: 'action', id: `act-${seq++}`, ...item });

  // 1. Desktop shortcut icon
  const shortcutEl = target.closest<HTMLElement>('[data-ctx-shortcut-id]');
  if (shortcutEl) {
    const id = shortcutEl.dataset.ctxShortcutId;
    const shortcut = DEFAULT_DESKTOP_SHORTCUTS.find((s) => s.id === id);
    if (shortcut) {
      hdr(shortcut.label);
      act({
        label: 'Abrir',
        icon: <FolderOpen className="h-3.5 w-3.5 text-amber-500" />,
        onSelect: () => deps.onLaunchShortcut(shortcut),
      });
      act({
        label: 'Propriedades',
        icon: <Info className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => {
          const isSystemFolder =
            shortcut.id === 'system-folder' ||
            shortcut.initialPath === 'sistema' ||
            shortcut.label.toLowerCase() === 'sistema';
          if (isSystemFolder) deps.onOpenWindow('properties');
          else deps.onOpenWindow('properties', { shortcutId: shortcut.id });
        },
      });
      sep();
      act({
        label: 'Organizar ícones',
        icon: <RefreshCw className="h-3.5 w-3.5 text-slate-400" />,
        onSelect: deps.onResetIcons,
      });
      act({
        label: 'Gerenciador de Tarefas',
        icon: <Activity className="h-3.5 w-3.5 text-sky-500" />,
        shortcut: 'Ctrl+Shift+Esc',
        onSelect: () => deps.onOpenWindow('taskmanager'),
      });
      return entries;
    }
  }

  // 2. Taskbar window button
  const taskbarWinEl = target.closest<HTMLElement>('[data-ctx-taskbar-win]');
  if (taskbarWinEl) {
    const winId = taskbarWinEl.dataset.ctxTaskbarWin;
    const win = windows.find((w) => w.id === winId);
    if (win) {
      hdr(win.title);
      act({
        label: win.minimized ? 'Restaurar janela' : 'Trazer para frente',
        icon: <Maximize2 className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => deps.onFocusWindow(win.id),
      });
      if (!win.minimized) {
        act({
          label: 'Minimizar',
          icon: <Minimize2 className="h-3.5 w-3.5 text-slate-500" />,
          onSelect: () => deps.onMinimizeWindow(win.id),
        });
      }
      act({
        label: win.maximized ? 'Restaurar tamanho' : 'Maximizar',
        icon: <Layers className="h-3.5 w-3.5 text-indigo-500" />,
        onSelect: () => deps.onToggleMaximize(win.id),
      });
      sep();
      act({
        label: 'Fechar outras janelas',
        icon: <Layers className="h-3.5 w-3.5 text-slate-400" />,
        disabled: windows.length <= 1,
        onSelect: () => deps.onCloseOtherWindows(win.id),
      });
      act({
        label: 'Gerenciador de Tarefas',
        icon: <Activity className="h-3.5 w-3.5 text-sky-500" />,
        shortcut: 'Ctrl+Shift+Esc',
        onSelect: () => deps.onOpenWindow('taskmanager'),
      });
      sep();
      act({
        label: 'Fechar janela',
        icon: <XCircle className="h-3.5 w-3.5" />,
        danger: true,
        onSelect: () => deps.onCloseWindow(win.id),
      });
      return entries;
    }
  }

  // 3. Taskbar empty space
  if (target.closest('[data-ctx-taskbar]')) {
    hdr('Barra de Tarefas');
    act({
      label: 'Gerenciador de Tarefas',
      icon: <Activity className="h-3.5 w-3.5 text-sky-500" />,
      shortcut: 'Ctrl+Shift+Esc',
      onSelect: () => deps.onOpenWindow('taskmanager'),
    });
    act({
      label: 'Busca global',
      icon: <Search className="h-3.5 w-3.5 text-sky-500" />,
      shortcut: 'Ctrl+K',
      onSelect: deps.onOpenSearch,
    });
    sep();
    act({
      label: 'Janelas em cascata',
      icon: <Layers className="h-3.5 w-3.5 text-indigo-500" />,
      disabled: windows.length === 0,
      onSelect: deps.onCascadeWindows,
    });
    act({
      label: 'Minimizar todas',
      icon: <Minimize2 className="h-3.5 w-3.5 text-slate-500" />,
      disabled: windows.length === 0,
      onSelect: deps.onMinimizeAll,
    });
    act({
      label: 'Restaurar todas',
      icon: <Maximize2 className="h-3.5 w-3.5 text-emerald-500" />,
      disabled: windows.length === 0,
      onSelect: deps.onRestoreAll,
    });
    sep();
    act({
      label: theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro',
      icon:
        theme === 'dark' ? (
          <Sun className="h-3.5 w-3.5 text-amber-400" />
        ) : (
          <Moon className="h-3.5 w-3.5 text-indigo-500" />
        ),
      onSelect: deps.onToggleTheme,
    });
    act({
      label: 'Configurações do desktop',
      icon: <Settings className="h-3.5 w-3.5 text-slate-400" />,
      onSelect: () => deps.onOpenWindow('settings'),
    });
    return entries;
  }

  // 4. Window title bar
  const titlebarEl = target.closest<HTMLElement>('[data-ctx-titlebar-id]');
  if (titlebarEl) {
    const winId = titlebarEl.dataset.ctxTitlebarId;
    const win = windows.find((w) => w.id === winId);
    if (win) {
      hdr(win.title);
      act({
        label: win.maximized ? 'Restaurar tamanho' : 'Maximizar',
        icon: <Maximize2 className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => deps.onToggleMaximize(win.id),
      });
      act({
        label: 'Minimizar',
        icon: <Minimize2 className="h-3.5 w-3.5 text-slate-500" />,
        onSelect: () => deps.onMinimizeWindow(win.id),
      });
      act({
        label: 'Colocar todas em cascata',
        icon: <Layers className="h-3.5 w-3.5 text-indigo-500" />,
        onSelect: deps.onCascadeWindows,
      });
      act({
        label: 'Gerenciador de Tarefas',
        icon: <Activity className="h-3.5 w-3.5 text-sky-500" />,
        shortcut: 'Ctrl+Shift+Esc',
        onSelect: () => deps.onOpenWindow('taskmanager'),
      });
      sep();
      act({
        label: 'Fechar outras janelas',
        icon: <Layers className="h-3.5 w-3.5 text-slate-400" />,
        disabled: windows.length <= 1,
        onSelect: () => deps.onCloseOtherWindows(win.id),
      });
      act({
        label: 'Fechar janela',
        icon: <XCircle className="h-3.5 w-3.5" />,
        danger: true,
        onSelect: () => deps.onCloseWindow(win.id),
      });
      return entries;
    }
  }

  // 5. Editable inputs / textareas / Wiki Editor
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
    const isEditable = !target.readOnly && !target.disabled;
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? 0;
    const hasSel = end > start;
    const selText = hasSel ? target.value.slice(start, end) : '';
    const isWikiEditor = target.dataset.ctxWikiEditor === 'true';

    hdr(isWikiEditor ? 'Editor Wikitext' : 'Campo de texto');
    if (isEditable) {
      act({
        label: 'Recortar',
        icon: <Scissors className="h-3.5 w-3.5 text-slate-500" />,
        shortcut: 'Ctrl+X',
        disabled: !hasSel,
        onSelect: () => {
          deps.onCopy(selText, 'Texto recortado.');
          const next = target.value.slice(0, start) + target.value.slice(end);
          applyTextareaEdit(target, next, start, start);
        },
      });
    }
    act({
      label: 'Copiar',
      icon: <Copy className="h-3.5 w-3.5 text-sky-500" />,
      shortcut: 'Ctrl+C',
      disabled: !hasSel,
      onSelect: () => deps.onCopy(selText, 'Texto copiado.'),
    });
    if (isEditable) {
      act({
        label: 'Colar',
        icon: <ClipboardPaste className="h-3.5 w-3.5 text-emerald-500" />,
        shortcut: 'Ctrl+V',
        onSelect: () => {
          void navigator.clipboard
            ?.readText()
            .then((clip) => {
              if (!clip) return;
              const next = target.value.slice(0, start) + clip + target.value.slice(end);
              applyTextareaEdit(target, next, start + clip.length, start + clip.length);
            })
            .catch(() => {
              deps.onNotify('Use Ctrl+V para colar neste navegador.');
            });
        },
      });
    }
    act({
      label: 'Selecionar tudo',
      icon: <BookOpen className="h-3.5 w-3.5 text-slate-500" />,
      shortcut: 'Ctrl+A',
      onSelect: () => {
        target.focus();
        try {
          target.select();
        } catch {
          // ignore
        }
      },
    });
    if (isEditable && target.value.length > 0 && !isWikiEditor) {
      act({
        label: 'Limpar campo',
        icon: <Trash2 className="h-3.5 w-3.5" />,
        danger: true,
        onSelect: () => applyTextareaEdit(target, '', 0, 0),
      });
    }
    if (isWikiEditor && isEditable) {
      sep();
      hdr('Formatação rápida');
      act({
        label: 'Negrito',
        icon: <Bold className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />,
        shortcut: 'Ctrl+B',
        onSelect: () => wrapInputSelection(target, '**', '**', 'negrito'),
      });
      act({
        label: 'Itálico',
        icon: <Italic className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />,
        shortcut: 'Ctrl+I',
        onSelect: () => wrapInputSelection(target, '*', '*', 'itálico'),
      });
      act({
        label: 'Link interno [[...]]',
        icon: <Link2 className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => wrapInputSelection(target, '[[', ']]', 'artigo:slug'),
      });
      act({
        label: 'Nota de rodapé',
        icon: <Bookmark className="h-3.5 w-3.5 text-indigo-500" />,
        onSelect: () =>
          wrapInputSelection(target, '[[footnote]]', '[[/footnote]]', 'Fonte ou nota'),
      });
      act({
        label: 'Região recolhível (#region)',
        icon: <Layers className="h-3.5 w-3.5 text-indigo-500" />,
        onSelect: () =>
          wrapInputSelection(target, '#region(Título)\n', '\n#endregion', 'Conteúdo'),
      });
      act({
        label: 'Inserir tabela ordenável',
        icon: <Table2 className="h-3.5 w-3.5 text-cyan-600" />,
        onSelect: () =>
          wrapInputSelection(
            target,
            '#tablesort\n|| Coluna 1 || Coluna 2 ||\n|| ',
            ' || Valor ||',
            'Item'
          ),
      });
    }
    return entries;
  }

  // 5b. Visual formatted wiki editor (WYSIWYG contentEditable)
  const visualEditorEl = target.closest<HTMLElement>('[data-ctx-visual-editor="true"]');
  if (visualEditorEl) {
    const activeSel = window.getSelection();
    const sel = activeSel?.toString() ?? '';
    const hasSel = sel.length > 0;
    const savedRange =
      activeSel && activeSel.rangeCount > 0 && visualEditorEl.contains(activeSel.getRangeAt(0).commonAncestorContainer)
        ? activeSel.getRangeAt(0).cloneRange()
        : null;
    const runVisualCmd = (cmd: string) => {
      visualEditorEl.focus();
      if (savedRange) {
        const s = window.getSelection();
        s?.removeAllRanges();
        s?.addRange(savedRange);
      }
      document.execCommand(cmd, false);
      visualEditorEl.dispatchEvent(new Event('input', { bubbles: true }));
    };
    hdr('Editor Formatado');
    act({
      label: 'Copiar',
      icon: <Copy className="h-3.5 w-3.5 text-sky-500" />,
      shortcut: 'Ctrl+C',
      disabled: !hasSel,
      onSelect: () => deps.onCopy(sel, 'Texto copiado.'),
    });
    act({
      label: 'Negrito',
      icon: <Bold className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />,
      shortcut: 'Ctrl+B',
      onSelect: () => runVisualCmd('bold'),
    });
    act({
      label: 'Itálico',
      icon: <Italic className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />,
      shortcut: 'Ctrl+I',
      onSelect: () => runVisualCmd('italic'),
    });
    act({
      label: 'Sublinhado',
      icon: <Code2 className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />,
      shortcut: 'Ctrl+U',
      onSelect: () => runVisualCmd('underline'),
    });
    sep();
    act({
      label: 'Limpar formatação',
      icon: <Trash2 className="h-3.5 w-3.5 text-slate-500" />,
      onSelect: () => runVisualCmd('removeFormat'),
    });
    act({
      label: 'Selecionar tudo',
      icon: <BookOpen className="h-3.5 w-3.5 text-slate-500" />,
      shortcut: 'Ctrl+A',
      onSelect: () => {
        visualEditorEl.focus();
        const range = document.createRange();
        range.selectNodeContents(visualEditorEl);
        const s = window.getSelection();
        s?.removeAllRanges();
        s?.addRange(range);
      },
    });
    return entries;
  }

  // 6. Active text selection
  const selectedText = window.getSelection()?.toString().trim() ?? '';
  if (selectedText.length > 0 && selectedText.length <= 600) {
    const snippet = selectedText.length > 34 ? `${selectedText.slice(0, 34)}…` : selectedText;
    hdr(`"${snippet}"`);
    act({
      label: 'Copiar seleção',
      icon: <Copy className="h-3.5 w-3.5 text-sky-500" />,
      shortcut: 'Ctrl+C',
      onSelect: () => deps.onCopy(selectedText, 'Seleção copiada.'),
    });
    act({
      label: 'Copiar como [[wikilink]]',
      icon: <Link2 className="h-3.5 w-3.5 text-indigo-500" />,
      onSelect: () => deps.onCopy(`[[${selectedText}]]`, 'Link wiki copiado.'),
    });
    act({
      label: 'Criar página com este título',
      icon: <FilePlus className="h-3.5 w-3.5 text-emerald-500" />,
      onSelect: () => deps.onOpenWindow('newpage', { slugHint: selectedText.slice(0, 80) }),
    });
    act({
      label: 'Pesquisar na Wiki',
      icon: <Search className="h-3.5 w-3.5 text-sky-500" />,
      shortcut: 'Ctrl+K',
      onSelect: deps.onOpenSearch,
    });
    act({
      label: 'Abrir Explorador Científico',
      icon: <Library className="h-3.5 w-3.5 text-indigo-500" />,
      onSelect: () => deps.onOpenWindow('repos'),
    });
    sep();
  }

  // 7. Internal wiki link
  const wikiLinkEl = target.closest<HTMLElement>('[data-ctx-wikilink]');
  if (wikiLinkEl) {
    const rawTarget = wikiLinkEl.dataset.ctxWikilink?.trim() ?? '';
    const label = wikiLinkEl.dataset.ctxWikilabel?.trim() || wikiLinkEl.textContent?.trim() || rawTarget;
    if (rawTarget) {
      const foundPage = findPageBySlugOrTitle(pages, rawTarget);
      hdr(foundPage ? foundPage.title : `Link: ${rawTarget}`);
      act({
        label: foundPage ? 'Abrir artigo' : 'Criar esta página',
        icon: foundPage ? (
          <BookOpen className="h-3.5 w-3.5 text-sky-500" />
        ) : (
          <FilePlus className="h-3.5 w-3.5 text-emerald-500" />
        ),
        onSelect: () => deps.onNavigateSlug(rawTarget),
      });
      if (foundPage) {
        act({
          label: 'Editar artigo',
          icon: <Pencil className="h-3.5 w-3.5 text-amber-500" />,
          onSelect: () => deps.onOpenWindow('wiki', { pageId: foundPage.id, initialTab: 'edit' }),
        });
        act({
          label: 'Ver discussão',
          icon: <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />,
          onSelect: () => deps.onOpenWindow('wiki', { pageId: foundPage.id, initialTab: 'talk' }),
        });
        act({
          label: 'Ver histórico',
          icon: <History className="h-3.5 w-3.5 text-emerald-500" />,
          onSelect: () =>
            deps.onOpenWindow('wiki', { pageId: foundPage.id, initialTab: 'history' }),
        });
      }
      sep();
      act({
        label: 'Copiar [[slug|Título]]',
        icon: <Link2 className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () =>
          deps.onCopy(
            `[[${foundPage?.slug || rawTarget}|${foundPage?.title || label}]]`,
            'Link interno copiado.'
          ),
      });
      act({
        label: 'Copiar slug',
        icon: <Copy className="h-3.5 w-3.5 text-slate-400" />,
        onSelect: () => deps.onCopy(foundPage?.slug || rawTarget, 'Slug copiado.'),
      });
      return entries;
    }
  }

  // 8. External anchor link
  const anchorEl = target.closest<HTMLAnchorElement>('a[href]');
  if (anchorEl) {
    const href = anchorEl.getAttribute('href') || '';
    const linkText = anchorEl.textContent?.trim() || href;
    if (isSafeUrl(href)) {
      hdr('Link externo');
      act({
        label: 'Abrir em nova aba',
        icon: <ExternalLink className="h-3.5 w-3.5 text-sky-500" />,
        href,
      });
      act({
        label: 'Copiar endereço do link',
        icon: <Copy className="h-3.5 w-3.5 text-slate-500" />,
        onSelect: () => deps.onCopy(href, 'Endereço copiado.'),
      });
      act({
        label: 'Copiar como [texto](url)',
        icon: <Link2 className="h-3.5 w-3.5 text-indigo-500" />,
        onSelect: () => deps.onCopy(`[${linkText}](${href})`, 'Link wiki copiado.'),
      });
      return entries;
    }
  }

  // 9. Image
  if (target instanceof HTMLImageElement) {
    const src = target.currentSrc || target.getAttribute('src') || '';
    const alt = target.alt?.trim() || 'Imagem';
    const isExtHttp = isSafeUrl(src);
    hdr(alt);
    if (isExtHttp) {
      act({
        label: 'Abrir imagem em nova aba',
        icon: <ExternalLink className="h-3.5 w-3.5 text-sky-500" />,
        href: src,
      });
      act({
        label: 'Copiar URL da imagem',
        icon: <Copy className="h-3.5 w-3.5 text-slate-500" />,
        onSelect: () => deps.onCopy(src, 'URL da imagem copiada.'),
      });
      act({
        label: 'Copiar código ![alt](url)',
        icon: <Code2 className="h-3.5 w-3.5 text-indigo-500" />,
        onSelect: () => deps.onCopy(`![${alt}](${src})`, 'Código de imagem copiado.'),
      });
    }
    act({
      label: 'Abrir Editor de Imagens',
      icon: <ImageIcon className="h-3.5 w-3.5 text-cyan-500" />,
      onSelect: () => deps.onOpenWindow('paint'),
    });
    return entries;
  }

  // 10. Table cell / row / table export
  const cellEl = target.closest<HTMLTableCellElement>('td, th');
  const tableEl = target.closest<HTMLTableElement>('table');
  if (cellEl && tableEl) {
    const cellText = (cellEl.textContent ?? '').replace(/\s+/g, ' ').trim();
    const rowEl = cellEl.closest('tr');
    hdr('Tabela');
    if (cellText) {
      act({
        label: 'Copiar célula',
        icon: <Copy className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => deps.onCopy(cellText, 'Célula copiada.'),
      });
    }
    if (rowEl) {
      act({
        label: 'Copiar linha (TSV)',
        icon: <Table2 className="h-3.5 w-3.5 text-indigo-500" />,
        onSelect: () => deps.onCopy(rowToTsv(rowEl), 'Linha copiada.'),
      });
    }
    act({
      label: 'Copiar tabela inteira (CSV)',
      icon: <Table2 className="h-3.5 w-3.5 text-emerald-500" />,
      onSelect: () => deps.onCopy(tableToCsv(tableEl), 'Tabela exportada em CSV.'),
    });
    return entries;
  }

  // 11. Code block
  const preEl = target.closest<HTMLElement>('pre');
  if (preEl) {
    const codeText = (preEl.textContent ?? '').trim();
    hdr('Bloco de código');
    act({
      label: 'Copiar código',
      icon: <Copy className="h-3.5 w-3.5 text-sky-500" />,
      onSelect: () => deps.onCopy(codeText, 'Código copiado.'),
    });
    act({
      label: 'Abrir Laboratório Wikitext',
      icon: <Code2 className="h-3.5 w-3.5 text-cyan-500" />,
      onSelect: () => deps.onOpenWindow('sandbox'),
    });
    return entries;
  }

  // 12. Heading (copy title / anchor)
  const headingEl = target.closest<HTMLElement>('h1, h2, h3, h4');
  if (headingEl && target.closest('[data-window-id]')) {
    const text = (headingEl.textContent ?? '').trim();
    const hid = headingEl.id;
    const scroller = findNearestScrollable(headingEl);
    hdr(text.slice(0, 32) || 'Seção');
    if (text) {
      act({
        label: 'Copiar título da seção',
        icon: <Copy className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => deps.onCopy(text, 'Título copiado.'),
      });
    }
    if (hid) {
      act({
        label: `Copiar âncora #${hid}`,
        icon: <Link2 className="h-3.5 w-3.5 text-indigo-500" />,
        onSelect: () => deps.onCopy(`#${hid}`, 'Âncora copiada.'),
      });
    }
    if (scroller) {
      act({
        label: 'Voltar ao topo',
        icon: <ArrowUp className="h-3.5 w-3.5 text-emerald-500" />,
        onSelect: () => scroller.scrollTo({ top: 0, behavior: 'smooth' }),
      });
    }
    return entries;
  }

  // 13. Wiki page context (article / backlink / recent / popular)
  const pageEl = target.closest<HTMLElement>('[data-ctx-page-id]');
  if (pageEl) {
    const pid = pageEl.dataset.ctxPageId;
    const page = pages.find((p) => p.id === pid);
    if (page) {
      const watched = watchlistIds.includes(page.id);
      hdr(page.title);
      act({
        label: 'Abrir artigo',
        icon: <BookOpen className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => deps.onOpenWindow('wiki', { pageId: page.id, initialTab: 'read' }),
      });
      act({
        label: 'Editar artigo',
        icon: <Pencil className="h-3.5 w-3.5 text-amber-500" />,
        onSelect: () => deps.onOpenWindow('wiki', { pageId: page.id, initialTab: 'edit' }),
      });
      act({
        label: 'Discussão',
        icon: <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />,
        disabled: page.status === 'draft',
        onSelect: () => deps.onOpenWindow('wiki', { pageId: page.id, initialTab: 'talk' }),
      });
      act({
        label: 'Histórico de revisões',
        icon: <History className="h-3.5 w-3.5 text-emerald-500" />,
        onSelect: () => deps.onOpenWindow('wiki', { pageId: page.id, initialTab: 'history' }),
      });
      act({
        label: 'Ver código-fonte',
        icon: <Code2 className="h-3.5 w-3.5 text-cyan-500" />,
        onSelect: () => deps.onOpenWindow('wiki', { pageId: page.id, initialTab: 'source' }),
      });
      sep();
      act({
        label: watched ? 'Remover da lista de vigias' : 'Vigiar página',
        icon: <Bookmark className="h-3.5 w-3.5 text-amber-500" />,
        onSelect: () => deps.onToggleWatchlist(page.id),
      });
      act({
        label: 'Copiar [[slug|Título]]',
        icon: <Link2 className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => deps.onCopy(`[[${page.slug}|${page.title}]]`, 'Link wiki copiado.'),
      });
      act({
        label: 'Imprimir página',
        icon: <Printer className="h-3.5 w-3.5 text-slate-400" />,
        onSelect: () => window.print(),
      });
      return entries;
    }
  }

  // 14. Inside a window body (generic smart actions)
  const winEl = target.closest<HTMLElement>('[data-window-id]');
  if (winEl) {
    const winId = winEl.dataset.windowId;
    const win = windows.find((w) => w.id === winId);
    const scroller = findNearestScrollable(target);
    hdr(win?.title || 'Janela');
    if (scroller) {
      act({
        label: 'Voltar ao topo',
        icon: <ArrowUp className="h-3.5 w-3.5 text-sky-500" />,
        onSelect: () => scroller.scrollTo({ top: 0, behavior: 'smooth' }),
      });
    }
    act({
      label: 'Busca global',
      icon: <Search className="h-3.5 w-3.5 text-sky-500" />,
      shortcut: 'Ctrl+K',
      onSelect: deps.onOpenSearch,
    });
    act({
      label: 'Nova página na wiki',
      icon: <FilePlus className="h-3.5 w-3.5 text-emerald-500" />,
      onSelect: () => deps.onOpenWindow('newpage'),
    });
    act({
      label: 'Gerenciador de Tarefas',
      icon: <Activity className="h-3.5 w-3.5 text-sky-500" />,
      shortcut: 'Ctrl+Shift+Esc',
      onSelect: () => deps.onOpenWindow('taskmanager'),
    });
    if (win) {
      sep();
      act({
        label: win.maximized ? 'Restaurar janela' : 'Maximizar janela',
        icon: <Maximize2 className="h-3.5 w-3.5 text-indigo-500" />,
        onSelect: () => deps.onToggleMaximize(win.id),
      });
      act({
        label: 'Minimizar janela',
        icon: <Minimize2 className="h-3.5 w-3.5 text-slate-500" />,
        onSelect: () => deps.onMinimizeWindow(win.id),
      });
      act({
        label: 'Fechar janela',
        icon: <XCircle className="h-3.5 w-3.5" />,
        danger: true,
        onSelect: () => deps.onCloseWindow(win.id),
      });
    }
    sep();
    act({
      label: theme === 'dark' ? 'Tema claro' : 'Tema escuro',
      icon:
        theme === 'dark' ? (
          <Sun className="h-3.5 w-3.5 text-amber-400" />
        ) : (
          <Moon className="h-3.5 w-3.5 text-indigo-500" />
        ),
      onSelect: deps.onToggleTheme,
    });
    return entries;
  }

  // 15. Empty desktop / global fallback
  hdr('Área de Trabalho');
  act({
    label: 'Nova página na wiki',
    icon: <FilePlus className="h-3.5 w-3.5 text-emerald-500" />,
    onSelect: () => deps.onOpenWindow('newpage'),
  });
  act({
    label: 'Navegador de Arquivos (Raiz)',
    icon: <FolderOpen className="h-3.5 w-3.5 text-amber-500" />,
    onSelect: () => deps.onOpenWindow('filebrowser', { initialPath: 'raiz' }),
  });
  act({
    label: 'Abrir Índice Geral',
    icon: <Compass className="h-3.5 w-3.5 text-indigo-500" />,
    onSelect: () => deps.onOpenWindow('explorer'),
  });
  act({
    label: 'Notícias Recentes',
    icon: <Newspaper className="h-3.5 w-3.5 text-rose-500" />,
    onSelect: () => deps.onOpenWindow('news'),
  });
  act({
    label: 'Explorador Científico',
    icon: <Library className="h-3.5 w-3.5 text-indigo-500" />,
    onSelect: () => deps.onOpenWindow('repos'),
  });
  act({
    label: 'Editor de Imagens',
    icon: <ImageIcon className="h-3.5 w-3.5 text-cyan-500" />,
    onSelect: () => deps.onOpenWindow('paint'),
  });
  act({
    label: 'Pasta Aplicativos',
    icon: <FolderOpen className="h-3.5 w-3.5 text-amber-500" />,
    onSelect: () => deps.onOpenWindow('filebrowser', { initialPath: 'aplicativos' }),
  });
  act({
    label: 'Editor de Imagem (GIMP)',
    icon: <Layers className="h-3.5 w-3.5 text-violet-500" />,
    onSelect: () => deps.onOpenWindow('gimp'),
  });
  act({
    label: 'Editor MIDI (.mid)',
    icon: <Music className="h-3.5 w-3.5 text-emerald-500" />,
    onSelect: () => deps.onOpenWindow('midi'),
  });
  act({
    label: 'Writer (Texto & Docs)',
    icon: <FileText className="h-3.5 w-3.5 text-blue-500" />,
    onSelect: () => deps.onOpenWindow('docs'),
  });
  act({
    label: 'Calc (Planilhas)',
    icon: <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />,
    onSelect: () => deps.onOpenWindow('sheets'),
  });
  act({
    label: 'Impress (Apresentações)',
    icon: <Presentation className="h-3.5 w-3.5 text-orange-500" />,
    onSelect: () => deps.onOpenWindow('impress'),
  });
  act({
    label: 'Draw (Diagramas)',
    icon: <Shapes className="h-3.5 w-3.5 text-amber-500" />,
    onSelect: () => deps.onOpenWindow('draw'),
  });
  act({
    label: 'Math (Fórmulas)',
    icon: <Sigma className="h-3.5 w-3.5 text-rose-500" />,
    onSelect: () => deps.onOpenWindow('math'),
  });
  act({
    label: 'Source Engine (HL2)',
    icon: <Gamepad2 className="h-3.5 w-3.5 text-amber-500" />,
    onSelect: () => deps.onOpenWindow('sourcegame'),
  });
  act({
    label: 'Alpha Player V1.007474 (Vídeos)',
    icon: <Clapperboard className="h-3.5 w-3.5 text-violet-500" />,
    onSelect: () => deps.onOpenWindow('alphaPlayerV1'),
  });
  act({
    label: 'Calculadora',
    icon: <Calculator className="h-3.5 w-3.5 text-sky-500" />,
    onSelect: () => deps.onOpenWindow('calculator'),
  });
  act({
    label: 'Dicionário (Português)',
    icon: <BookA className="h-3.5 w-3.5 text-amber-500" />,
    onSelect: () => deps.onOpenWindow('dictionary'),
  });
  act({
    label: 'Bloco de Notas',
    icon: <StickyNote className="h-3.5 w-3.5 text-amber-500" />,
    onSelect: () => deps.onOpenWindow('notepad'),
  });
  act({
    label: 'Personalização & Aparência',
    icon: <SlidersHorizontal className="h-3.5 w-3.5 text-sky-500" />,
    onSelect: () => deps.onOpenWindow('appearance'),
  });
  act({
    label: 'Editor de Imagens VTF',
    icon: <Flame className="h-3.5 w-3.5 text-orange-500" />,
    onSelect: () => deps.onOpenWindow('vtf'),
  });
  act({
    label: 'BSPSRC (Descompilador BSP)',
    icon: <Hammer className="h-3.5 w-3.5 text-amber-500" />,
    onSelect: () => deps.onOpenWindow('bspsrc'),
  });
  act({
    label: 'CAD Studio (DWG / DXF)',
    icon: <DraftingCompass className="h-3.5 w-3.5 text-sky-500" />,
    onSelect: () => deps.onOpenWindow('cad'),
  });
  act({
    label: 'CAD WAZ (Paramétrico 3D)',
    icon: <Box className="h-3.5 w-3.5 text-amber-500" />,
    onSelect: () => deps.onOpenWindow('inventor3d'),
  });
  act({
    label: 'livrewww V0.1 (Beta)',
    icon: <Radio className="h-3.5 w-3.5 text-red-500" />,
    onSelect: () => deps.onOpenWindow('ytlive'),
  });
  sep();
  act({
    label: 'Gerenciador de Tarefas',
    icon: <Activity className="h-3.5 w-3.5 text-sky-500" />,
    shortcut: 'Ctrl+Shift+Esc',
    onSelect: () => deps.onOpenWindow('taskmanager'),
  });
  act({
    label: 'Organizar ícones',
    icon: <RefreshCw className="h-3.5 w-3.5 text-slate-400" />,
    onSelect: deps.onResetIcons,
  });
  act({
    label: deps.desktopIconsHidden
      ? 'Mostrar atalhos do desktop'
      : 'Ocultar atalhos do desktop',
    icon: deps.desktopIconsHidden ? (
      <Eye className="h-3.5 w-3.5 text-sky-400" />
    ) : (
      <EyeOff className="h-3.5 w-3.5 text-slate-400" />
    ),
    onSelect: deps.onToggleDesktopIcons,
  });
  act({
    label: theme === 'dark' ? 'Tema claro' : 'Tema escuro',
    icon:
      theme === 'dark' ? (
        <Sun className="h-3.5 w-3.5 text-amber-400" />
      ) : (
        <Moon className="h-3.5 w-3.5 text-indigo-500" />
      ),
    onSelect: deps.onToggleTheme,
  });
  act({
    label: 'Personalizar desktop',
    icon: <Settings className="h-3.5 w-3.5 text-slate-400" />,
    onSelect: () => deps.onOpenWindow('settings'),
  });
  return entries;
}
