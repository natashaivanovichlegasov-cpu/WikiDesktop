import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { useWikiImages } from '../contexts/WikiImagesContext';
import { parseWikiDocument, isSafeColor, isSafeImageSrc, isSafeUrl } from '../lib/wikitext';
import {
  buildBlockNode,
  createEditableTableNode,
  createExternalLinkNode,
  createImageFigureNode,
  createInternalLinkNode,
  createMentionChipNode,
  populateVisualElement,
  serializeVisualElementToWikitext,
} from '../lib/wikiVisualCodec';

export interface VisualWikiEditorHandle {
  focus: () => void;
  saveSelection: () => void;
  execCommand: (command: string, value?: string) => void;
  setHeading: (level: 2 | 3 | 4) => void;
  toggleInlineTag: (tag: 'mark' | 'sup' | 'sub' | 'code' | 's' | 'u') => void;
  applyTextColor: (hex: string) => void;
  applyAlignment: (align: 'center' | 'right' | 'justify') => void;
  insertChecklist: () => void;
  insertCodeBlock: (language?: string) => void;
  insertHorizontalRule: () => void;
  insertInternalLink: (slug: string, label: string) => void;
  insertMention: (uid: string, displayName: string) => void;
  insertExternalLink: (url: string, label: string) => void;
  insertImage: (url: string, alt: string, width?: string) => void;
  insertTable: (rows: number, cols: number) => void;
  insertRawBlock: (wikitextSnippet: string) => void;
  insertText: (text: string) => void;
  clearFormatting: () => void;
}

interface VisualWikiEditorProps {
  value: string;
  onCommit: (nextWikitext: string) => void;
  onNavigateSlug?: (slugOrTitle: string) => void;
  onOpenLinkPopover: () => void;
  onUndo: () => void;
  onRedo: () => void;
  placeholder?: string;
  className?: string;
}

function getBlockAncestor(node: Node | null, root: HTMLElement): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== root) {
    if (cur.nodeType === Node.ELEMENT_NODE && cur.parentNode === root) {
      return cur as HTMLElement;
    }
    cur = cur.parentNode;
  }
  return null;
}

export const VisualWikiEditor = forwardRef<VisualWikiEditorHandle, VisualWikiEditorProps>(
  function VisualWikiEditor(
    {
      value,
      onCommit,
      onNavigateSlug,
      onOpenLinkPopover,
      onUndo,
      onRedo,
      placeholder = 'Digite seu texto formatado aqui...',
      className = '',
    },
    ref
  ) {
    const editorRef = useRef<HTMLDivElement>(null);
    const savedRangeRef = useRef<Range | null>(null);
    const lastEmittedRef = useRef<string | null>(null);
    const { getDataUrl, ensureRendered, getImageById } = useWikiImages();

    const resolveWikiImage = useCallback(
      (id: string): string | undefined => {
        const asset = getImageById(id);
        if (!asset) return undefined;
        const url = getDataUrl(id);
        if (!url) {
          ensureRendered(id);
          return undefined;
        }
        return url;
      },
      [ensureRendered, getDataUrl, getImageById]
    );

    const emitCurrent = useCallback(() => {
      const el = editorRef.current;
      if (!el) return;
      const serialized = serializeVisualElementToWikitext(el);
      lastEmittedRef.current = serialized;
      onCommit(serialized);
    }, [onCommit]);

    const saveSelection = useCallback(() => {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (el.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }, []);

    const restoreSelection = useCallback((): Range | null => {
      const el = editorRef.current;
      if (!el) return null;
      el.focus();
      const sel = window.getSelection();
      if (!sel) return null;
      if (savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
        return sel.getRangeAt(0);
      }
      if (sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        return sel.getRangeAt(0);
      }
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      return range;
    }, []);

    const insertNodeAtCursor = useCallback(
      (node: Node) => {
        const range = restoreSelection();
        const el = editorRef.current;
        if (!range || !el) return;
        range.deleteContents();
        range.insertNode(node);
        const after = document.createRange();
        after.setStartAfter(node);
        after.collapse(true);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(after);
        savedRangeRef.current = after.cloneRange();
        emitCurrent();
      },
      [emitCurrent, restoreSelection]
    );

    const insertBlockNodes = useCallback(
      (nodes: HTMLElement[]) => {
        const el = editorRef.current;
        if (!el || nodes.length === 0) return;
        const range = restoreSelection();
        const anchor = range ? getBlockAncestor(range.startContainer, el) : null;

        let refNode: ChildNode | null = anchor ? anchor.nextSibling : null;
        nodes.forEach((node) => {
          el.insertBefore(node, refNode);
        });

        // Ensure trailing empty paragraph so user can continue typing comfortably
        const last = el.lastElementChild as HTMLElement | null;
        if (
          last &&
          (last.dataset.wikiRawBlock !== undefined ||
            last.dataset.wikiImg === 'true' ||
            last.tagName === 'HR' ||
            last.tagName === 'TABLE' ||
            last.tagName === 'PRE')
        ) {
          const p = document.createElement('p');
          p.className = 'my-2 leading-relaxed text-slate-800 dark:text-slate-200';
          p.appendChild(document.createElement('br'));
          el.appendChild(p);
        }

        const focusTarget = nodes[nodes.length - 1];
        const body = focusTarget.querySelector<HTMLElement>(
          '[data-wiki-container-body="true"], td, code'
        );
        const place = body ?? (focusTarget.isContentEditable ? focusTarget : el.lastElementChild);
        if (place) {
          const r = document.createRange();
          r.selectNodeContents(place);
          r.collapse(false);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(r);
          savedRangeRef.current = r.cloneRange();
        }
        emitCurrent();
      },
      [emitCurrent, restoreSelection]
    );

    // Populate DOM when value changes externally (Undo/Redo, mode switch, templates)
    useEffect(() => {
      const el = editorRef.current;
      if (!el) return;
      if (lastEmittedRef.current === value) return;
      lastEmittedRef.current = value;
      populateVisualElement(el, value, resolveWikiImage);
    }, [resolveWikiImage, value]);

    // Update asynchronously rendered wiki-img:// figures inside the visual surface
    useEffect(() => {
      const el = editorRef.current;
      if (!el) return;
      const figs = el.querySelectorAll<HTMLElement>('figure[data-wiki-img="true"]');
      figs.forEach((fig) => {
        const src = fig.dataset.imgSrc || '';
        if (!src.startsWith('wiki-img://')) return;
        const id = src.slice('wiki-img://'.length);
        const url = resolveWikiImage(id);
        if (!url) return;
        const existingImg = fig.querySelector('img');
        if (existingImg) {
          if (existingImg.src !== url) existingImg.src = url;
          return;
        }
        const img = document.createElement('img');
        img.src = url;
        img.alt = fig.dataset.imgAlt || 'Imagem incorporada';
        img.referrerPolicy = 'no-referrer';
        img.className = 'block h-auto max-h-80 w-full object-contain bg-white dark:bg-slate-950/60';
        const cap = fig.querySelector('figcaption');
        while (fig.firstChild && fig.firstChild !== cap) {
          fig.removeChild(fig.firstChild);
        }
        fig.insertBefore(img, cap);
      });
    }, [resolveWikiImage, value]);

    useImperativeHandle(
      ref,
      () => ({
        focus: () => {
          editorRef.current?.focus();
        },
        saveSelection,
        execCommand: (command: string, arg?: string) => {
          restoreSelection();
          try {
            document.execCommand(command, false, arg);
          } catch {
            // ignore unsupported command
          }
          emitCurrent();
        },
        setHeading: (level: 2 | 3 | 4) => {
          restoreSelection();
          try {
            document.execCommand('formatBlock', false, `H${level}`);
          } catch {
            // ignore
          }
          const el = editorRef.current;
          const sel = window.getSelection();
          if (el && sel?.rangeCount) {
            const blk = getBlockAncestor(sel.getRangeAt(0).startContainer, el);
            if (blk && blk.tagName === `H${level}`) {
              blk.className =
                level === 2
                  ? 'mt-5 mb-2 border-b border-slate-200 pb-1 text-xl font-bold tracking-tight text-slate-900 dark:border-slate-700 dark:text-white'
                  : level === 3
                    ? 'mt-4 mb-1.5 text-base font-bold text-slate-900 dark:text-slate-100'
                    : 'mt-3 mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200';
            }
          }
          emitCurrent();
        },
        toggleInlineTag: (tag) => {
          const range = restoreSelection();
          if (!range) return;
          const el = document.createElement(tag);
          if (tag === 'mark') {
            el.className =
              'rounded bg-amber-200/80 px-0.5 text-slate-900 dark:bg-amber-400/30 dark:text-amber-100';
          } else if (tag === 'code') {
            el.className =
              'rounded bg-slate-100 px-1 py-0.5 font-mono-wiki text-[0.88em] text-rose-700 dark:bg-slate-800 dark:text-rose-300';
          }
          const selected = range.toString();
          if (selected) {
            el.appendChild(range.extractContents());
          } else {
            el.textContent =
              tag === 'sup' || tag === 'sub'
                ? '2'
                : tag === 'code'
                  ? 'código'
                  : tag === 'mark'
                    ? 'destaque'
                    : 'texto';
          }
          range.insertNode(el);
          const after = document.createRange();
          after.setStartAfter(el);
          after.collapse(true);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(after);
          savedRangeRef.current = after.cloneRange();
          emitCurrent();
        },
        applyTextColor: (hex: string) => {
          if (!isSafeColor(hex)) return;
          const range = restoreSelection();
          if (!range) return;
          const span = document.createElement('span');
          span.dataset.wikiColor = hex;
          span.style.color = hex;
          const selected = range.toString();
          if (selected) span.appendChild(range.extractContents());
          else span.textContent = 'texto colorido';
          range.insertNode(span);
          const after = document.createRange();
          after.setStartAfter(span);
          after.collapse(true);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(after);
          savedRangeRef.current = after.cloneRange();
          emitCurrent();
        },
        applyAlignment: (align) => {
          const range = restoreSelection();
          const el = editorRef.current;
          if (!range || !el) return;
          const selected = range.toString().trim() || `Texto alinhado`;
          const doc = el.ownerDocument;
          const block = buildBlockNode(
            doc,
            { type: 'aligned', align, content: selected },
            resolveWikiImage
          );
          const anchor = getBlockAncestor(range.startContainer, el);
          if (anchor && !range.collapsed && anchor.textContent?.trim() === selected) {
            el.replaceChild(block, anchor);
            emitCurrent();
            return;
          }
          insertBlockNodes([block]);
        },
        insertChecklist: () => {
          const el = editorRef.current;
          if (!el) return;
          const ul = buildBlockNode(
            el.ownerDocument,
            { type: 'checklist', items: [{ checked: false, text: 'Novo item' }] },
            resolveWikiImage
          );
          insertBlockNodes([ul]);
        },
        insertCodeBlock: (language = 'wikitext') => {
          const el = editorRef.current;
          if (!el) return;
          const pre = buildBlockNode(
            el.ownerDocument,
            { type: 'code', language, code: '// seu código aqui' },
            resolveWikiImage
          );
          insertBlockNodes([pre]);
        },
        insertHorizontalRule: () => {
          const el = editorRef.current;
          if (!el) return;
          const hr = el.ownerDocument.createElement('hr');
          hr.className = 'my-4 border-slate-300 dark:border-slate-700';
          insertBlockNodes([hr]);
        },
        insertInternalLink: (slug: string, label: string) => {
          const el = editorRef.current;
          if (!el || !slug.trim()) return;
          const link = createInternalLinkNode(
            el.ownerDocument,
            slug.trim(),
            label.trim() || slug.trim()
          );
          insertNodeAtCursor(link);
        },
        insertMention: (uid: string, displayName: string) => {
          const el = editorRef.current;
          if (!el || !uid.trim()) return;
          const chip = createMentionChipNode(el.ownerDocument, uid.trim(), displayName.trim());
          insertNodeAtCursor(chip);
        },
        insertExternalLink: (url: string, label: string) => {
          const el = editorRef.current;
          if (!el || !isSafeUrl(url)) return;
          const link = createExternalLinkNode(
            el.ownerDocument,
            url.trim(),
            label.trim() || url.trim()
          );
          insertNodeAtCursor(link);
        },
        insertImage: (url: string, alt: string, width?: string) => {
          const el = editorRef.current;
          if (!el || !isSafeImageSrc(url)) return;
          const fig = createImageFigureNode(
            el.ownerDocument,
            url.trim(),
            alt.trim(),
            width?.trim() || undefined,
            resolveWikiImage
          );
          insertBlockNodes([fig]);
        },
        insertTable: (rows: number, cols: number) => {
          const el = editorRef.current;
          if (!el) return;
          const rCount = Math.max(2, Math.min(10, rows));
          const cCount = Math.max(2, Math.min(8, cols));
          const data = [
            Array.from({ length: cCount }, (_, i) => `Coluna ${i + 1}`),
            ...Array.from({ length: rCount - 1 }, (_, r) =>
              Array.from({ length: cCount }, (_, c) => `Dado ${r + 1}.${c + 1}`)
            ),
          ];
          const tbl = createEditableTableNode(el.ownerDocument, data, false);
          insertBlockNodes([tbl]);
        },
        insertRawBlock: (wikitextSnippet: string) => {
          const el = editorRef.current;
          if (!el || !wikitextSnippet.trim()) return;
          const { blocks } = parseWikiDocument(wikitextSnippet);
          const nodes = blocks.map((b) => buildBlockNode(el.ownerDocument, b, resolveWikiImage));
          if (nodes.length > 0) insertBlockNodes(nodes);
        },
        insertText: (text: string) => {
          const range = restoreSelection();
          if (!range) return;
          const txt = document.createTextNode(text);
          insertNodeAtCursor(txt);
        },
        clearFormatting: () => {
          restoreSelection();
          try {
            document.execCommand('removeFormat', false);
          } catch {
            // ignore
          }
          emitCurrent();
        },
      }),
      [emitCurrent, insertBlockNodes, insertNodeAtCursor, resolveWikiImage, restoreSelection, saveSelection]
    );

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod) {
        const k = e.key.toLowerCase();
        if (k === 'b') {
          e.preventDefault();
          document.execCommand('bold', false);
          emitCurrent();
          return;
        }
        if (k === 'i') {
          e.preventDefault();
          document.execCommand('italic', false);
          emitCurrent();
          return;
        }
        if (k === 'u') {
          e.preventDefault();
          document.execCommand('underline', false);
          emitCurrent();
          return;
        }
        if (k === 'k') {
          e.preventDefault();
          e.stopPropagation();
          saveSelection();
          onOpenLinkPopover();
          return;
        }
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          onUndo();
          return;
        }
        if (k === 'y' || (k === 'z' && e.shiftKey)) {
          e.preventDefault();
          onRedo();
          return;
        }
      }
    };

    const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement;
      // Toggle checklist checkbox
      if (target instanceof HTMLInputElement && target.dataset.wikiCheckbox === 'true') {
        const li = target.closest('li');
        if (li) {
          li.dataset.checked = target.checked ? 'true' : 'false';
          const span = li.querySelector('span');
          if (span) {
            span.className = target.checked ? 'line-through opacity-65' : '';
          }
          emitCurrent();
        }
        return;
      }
      // Ctrl+Click navigates internal wiki links without breaking normal text editing
      const link = target.closest<HTMLAnchorElement>('a[data-wiki-link]');
      if (link && (e.ctrlKey || e.metaKey) && onNavigateSlug) {
        e.preventDefault();
        const slug = link.dataset.wikiLink;
        if (slug) onNavigateSlug(slug);
        return;
      }
      // Clear placeholder caption text on first click
      if (target.dataset.placeholderCaption === 'true') {
        target.textContent = '';
        delete target.dataset.placeholderCaption;
      }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
      // Strictly paste plain text to avoid unsafe/noisy external HTML
      e.preventDefault();
      const text = e.clipboardData.getData('text/plain');
      if (!text) return;
      try {
        document.execCommand('insertText', false, text);
      } catch {
        insertNodeAtCursor(document.createTextNode(text));
      }
      emitCurrent();
    };

    const isEmpty = !value.trim();

    return (
      <div className={`relative flex-1 overflow-y-auto bg-white dark:bg-slate-950 ${className}`}>
        {isEmpty && (
          <div className="pointer-events-none absolute top-4 left-5 text-sm text-slate-400">
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          data-ctx-visual-editor="true"
          role="textbox"
          aria-multiline="true"
          aria-label="Editor formatado da wiki"
          spellCheck
          onInput={emitCurrent}
          onBlur={saveSelection}
          onMouseUp={saveSelection}
          onKeyUp={saveSelection}
          onKeyDown={handleKeyDown}
          onClick={handleClick}
          onPaste={handlePaste}
          className="min-h-full w-full px-5 py-4 text-sm leading-relaxed text-slate-900 focus:outline-none dark:text-slate-100"
        />
      </div>
    );
  }
);
