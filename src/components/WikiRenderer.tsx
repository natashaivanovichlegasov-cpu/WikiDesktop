import React, { useEffect } from 'react';
import {
  Info,
  AlertTriangle,
  BookMarked,
  Lightbulb,
  ExternalLink,
  List,
  ChevronRight,
  CheckSquare,
  Square,
  Image as ImageIcon,
} from 'lucide-react';
import {
  extractWikiImageId,
  isSafeColor,
  isSafeUrl,
  parseWikiDocument,
  type TocHeading,
  type WikiBlock,
} from '../lib/wikitext';
import { useWikiImages } from '../contexts/WikiImagesContext';
import type { WikiPage } from '../types/wiki';

function WikiImageFigure({
  alt,
  url,
  width,
}: {
  alt: string;
  url: string;
  width?: string;
}) {
  const wikiImageId = extractWikiImageId(url);
  const { getImageById, getDataUrl, ensureRendered } = useWikiImages();
  const asset = wikiImageId ? getImageById(wikiImageId) : undefined;
  const renderedUrl = wikiImageId ? getDataUrl(wikiImageId) : undefined;

  useEffect(() => {
    if (wikiImageId && asset && !renderedUrl) {
      ensureRendered(wikiImageId);
    }
  }, [asset, ensureRendered, renderedUrl, wikiImageId]);

  const figureStyle = width
    ? { width, maxWidth: '100%' }
    : undefined;

  if (wikiImageId) {
    if (!asset) {
      return (
        <figure
          style={figureStyle}
          className="my-5 max-w-[70ch] rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center font-sans text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400"
        >
          <ImageIcon className="mx-auto mb-1.5 h-5 w-5 opacity-60" />
          Imagem JSON não encontrada no banco ({wikiImageId}).
        </figure>
      );
    }

    return (
      <figure
        style={figureStyle}
        className={`my-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60 ${
          width ? '' : 'max-w-[70ch]'
        }`}
      >
        {renderedUrl ? (
          <img
            src={renderedUrl}
            alt={alt || asset.title}
            referrerPolicy="no-referrer"
            className="h-auto w-full object-contain bg-white dark:bg-slate-950/60"
          />
        ) : (
          <div className="flex h-40 items-center justify-center gap-2 font-sans text-xs text-slate-500 dark:text-slate-400">
            <ImageIcon className="h-4 w-4 opacity-60" />
            <span>Renderizando imagem JSON...</span>
          </div>
        )}
        {(alt || asset.description) && (
          <figcaption className="border-t border-slate-200 px-3.5 py-2 text-center font-sans text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            {alt || asset.description}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <figure
      style={figureStyle}
      className={`my-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60 ${
        width ? '' : 'max-w-[70ch]'
      }`}
    >
      <img
        src={url}
        alt={alt || 'Imagem incorporada'}
        referrerPolicy="no-referrer"
        className="h-auto max-h-[520px] w-full object-contain bg-slate-950/5 dark:bg-slate-950/40"
      />
      {alt && (
        <figcaption className="border-t border-slate-200 px-3.5 py-2 text-center font-sans text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
          {alt}
        </figcaption>
      )}
    </figure>
  );
}

interface WikiRendererProps {
  source: string;
  allPages: WikiPage[];
  onNavigateSlug: (slugOrTitle: string) => void;
}

interface RefTracker {
  list: string[];
}

function renderInline(
  text: string,
  allPages: WikiPage[],
  onNavigateSlug: (slugOrTitle: string) => void,
  keyPrefix: string,
  refTracker: RefTracker,
  depth = 0
): React.ReactNode[] {
  if (depth > 4) return [text];

  // Ordered from most-specific to least-specific so nested/combined styles parse cleanly
  const tokenRegex =
    /(\[\[ref\|[^\]]+\]\]|\[\[color:[^|\]]+\|[^\]]+\]\]|\[\[[^\]|#]+(?:\|[^\]]+)?\]\]|\[[^\]]+\]\([^)\s]+\)|'''[^']+'''|''[^']+''|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|==[^=\n]+==|\*[^*\n]+\*|\^[^^\n]+\^|~[^~\n]+~|`[^`\n]+`)/g;

  const lines = text.split('\n');
  const output: React.ReactNode[] = [];

  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      output.push(<br key={`${keyPrefix}-br-${lineIdx}`} />);
    }

    const parts = line.split(tokenRegex);
    parts.forEach((part, idx) => {
      const k = `${keyPrefix}-${lineIdx}-${idx}`;
      if (!part) return;

      // Inline reference [[ref|Texto da fonte]]
      if (part.toLowerCase().startsWith('[[ref|') && part.endsWith(']]')) {
        const refText = part.slice(6, -2).trim();
        let refNum = refTracker.list.indexOf(refText) + 1;
        if (refNum === 0) {
          refTracker.list.push(refText);
          refNum = refTracker.list.length;
        }
        output.push(
          <sup
            key={k}
            title={refText}
            className="ml-0.5 font-mono-wiki text-[10px] font-semibold text-sky-600 dark:text-sky-400"
          >
            [{refNum}]
          </sup>
        );
        return;
      }

      // Colored text [[color:#hex|texto]]
      if (part.toLowerCase().startsWith('[[color:') && part.endsWith(']]')) {
        const inner = part.slice(8, -2);
        const pipeIdx = inner.indexOf('|');
        if (pipeIdx > 0) {
          const color = inner.slice(0, pipeIdx).trim();
          const label = inner.slice(pipeIdx + 1);
          if (isSafeColor(color)) {
            output.push(
              <span key={k} style={{ color }}>
                {renderInline(label, allPages, onNavigateSlug, k, refTracker, depth + 1)}
              </span>
            );
            return;
          }
        }
      }

      // Internal wiki link [[slug]] or [[slug|Label]]
      if (part.startsWith('[[') && part.endsWith(']]')) {
        const inner = part.slice(2, -2);
        const [rawTarget, rawLabel] = inner.split('|');
        const target = rawTarget.trim();
        const label = (rawLabel ?? rawTarget).trim();
        const lower = target.toLowerCase();
        const exists = allPages.some(
          (p) =>
            p.slug.toLowerCase() === lower ||
            p.title.toLowerCase() === lower ||
            p.slug.toLowerCase().endsWith(`:${lower}`)
        );

        output.push(
          <button
            key={k}
            type="button"
            onClick={() => onNavigateSlug(target)}
            className={`inline font-medium underline decoration-1 underline-offset-2 transition-colors ${
              exists
                ? 'text-sky-700 decoration-sky-500/50 hover:text-sky-500 dark:text-sky-300 dark:decoration-sky-400/50 dark:hover:text-sky-200'
                : 'text-rose-600 decoration-rose-400/60 hover:text-rose-500 dark:text-rose-400 dark:hover:text-rose-300'
            }`}
            title={
              exists
                ? `Abrir "${label}"`
                : `Página "${target}" ainda não existe — clique para criar`
            }
          >
            {label}
          </button>
        );
        return;
      }

      // External link [Label](https://...)
      const extMatch = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
      if (extMatch && isSafeUrl(extMatch[2])) {
        output.push(
          <a
            key={k}
            href={extMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-baseline gap-0.5 font-medium text-sky-700 underline decoration-sky-500/50 underline-offset-2 hover:text-sky-500 dark:text-sky-300 dark:hover:text-sky-200"
          >
            <span>{extMatch[1]}</span>
            <ExternalLink className="h-3 w-3 shrink-0 self-center opacity-75" />
          </a>
        );
        return;
      }

      // Bold: **text** or '''text'''
      if (
        (part.startsWith('**') && part.endsWith('**') && part.length > 4) ||
        (part.startsWith("'''") && part.endsWith("'''") && part.length > 6)
      ) {
        const inner = part.startsWith('**') ? part.slice(2, -2) : part.slice(3, -3);
        output.push(
          <strong key={k} className="font-semibold text-slate-950 dark:text-white">
            {renderInline(inner, allPages, onNavigateSlug, k, refTracker, depth + 1)}
          </strong>
        );
        return;
      }

      // Underline: __text__
      if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
        output.push(
          <u key={k} className="underline decoration-1 underline-offset-2">
            {renderInline(part.slice(2, -2), allPages, onNavigateSlug, k, refTracker, depth + 1)}
          </u>
        );
        return;
      }

      // Strikethrough: ~~text~~
      if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
        output.push(
          <s key={k} className="line-through opacity-75">
            {renderInline(part.slice(2, -2), allPages, onNavigateSlug, k, refTracker, depth + 1)}
          </s>
        );
        return;
      }

      // Highlight / mark: ==text==
      if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
        output.push(
          <mark
            key={k}
            className="rounded bg-amber-200/80 px-1 py-0.5 text-slate-950 dark:bg-amber-400/25 dark:text-amber-100"
          >
            {renderInline(part.slice(2, -2), allPages, onNavigateSlug, k, refTracker, depth + 1)}
          </mark>
        );
        return;
      }

      // Italic: *text* or ''text''
      if (
        (part.startsWith('*') && part.endsWith('*') && part.length > 2) ||
        (part.startsWith("''") && part.endsWith("''") && part.length > 4)
      ) {
        const inner = part.startsWith('*') ? part.slice(1, -1) : part.slice(2, -2);
        output.push(
          <em key={k} className="italic">
            {renderInline(inner, allPages, onNavigateSlug, k, refTracker, depth + 1)}
          </em>
        );
        return;
      }

      // Superscript: ^text^
      if (part.startsWith('^') && part.endsWith('^') && part.length > 2) {
        output.push(
          <sup key={k} className="text-[0.75em]">
            {part.slice(1, -1)}
          </sup>
        );
        return;
      }

      // Subscript: ~text~
      if (part.startsWith('~') && part.endsWith('~') && part.length > 2) {
        output.push(
          <sub key={k} className="text-[0.75em]">
            {part.slice(1, -1)}
          </sub>
        );
        return;
      }

      // Inline code: `code`
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        output.push(
          <code
            key={k}
            className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono-wiki text-[0.85em] text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-200"
          >
            {part.slice(1, -1)}
          </code>
        );
        return;
      }

      output.push(<React.Fragment key={k}>{part}</React.Fragment>);
    });
  });

  return output;
}

function renderBlocks(
  blocks: WikiBlock[],
  toc: TocHeading[],
  allPages: WikiPage[],
  onNavigateSlug: (slugOrTitle: string) => void,
  refTracker: RefTracker,
  prefix: string
): React.ReactNode {
  return blocks.map((block, idx) => {
    const key = `${prefix}-blk-${idx}`;

    if (block.type === 'hr') {
      return (
        <hr
          key={key}
          className="my-6 border-slate-200 dark:border-slate-800"
        />
      );
    }

    if (block.type === 'toc') {
      if (toc.length === 0) return null;
      return (
        <nav
          key={key}
          aria-label="Sumário da página"
          className="my-4 max-w-sm rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 font-sans text-xs dark:border-slate-800 dark:bg-slate-900/60"
        >
          <p className="mb-2 inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
            <List className="h-3.5 w-3.5 text-sky-500" />
            Sumário
          </p>
          <ul className="space-y-1">
            {toc.map((item) => (
              <li
                key={item.id}
                className={
                  item.level === 4 ? 'pl-6' : item.level === 3 ? 'pl-3' : ''
                }
              >
                <a
                  href={`#${item.id}`}
                  className="text-sky-700 hover:underline dark:text-sky-300"
                >
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      );
    }

    if (block.type === 'heading') {
      if (block.level === 2) {
        return (
          <h2
            key={key}
            id={block.id}
            className="mt-7 border-b border-slate-200 pb-1.5 font-sans text-xl font-semibold tracking-tight text-slate-950 dark:border-slate-800 dark:text-white"
          >
            {renderInline(block.text, allPages, onNavigateSlug, key, refTracker)}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3
            key={key}
            id={block.id}
            className="mt-5 font-sans text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            {renderInline(block.text, allPages, onNavigateSlug, key, refTracker)}
          </h3>
        );
      }
      return (
        <h4
          key={key}
          id={block.id}
          className="mt-4 font-sans text-sm font-semibold text-slate-800 dark:text-slate-200"
        >
          {renderInline(block.text, allPages, onNavigateSlug, key, refTracker)}
        </h4>
      );
    }

    if (block.type === 'image') {
      return (
        <WikiImageFigure
          key={key}
          alt={block.alt}
          url={block.url}
          width={block.width}
        />
      );
    }

    if (block.type === 'aligned') {
      const parsed = parseWikiDocument(block.content);
      const alignClass =
        block.align === 'center'
          ? 'text-center [&>*]:mx-auto'
          : block.align === 'right'
          ? 'text-right [&>*]:ml-auto'
          : 'text-justify';
      return (
        <div key={key} className={`space-y-3 ${alignClass}`}>
          {renderBlocks(parsed.blocks, parsed.toc, allPages, onNavigateSlug, refTracker, key)}
        </div>
      );
    }

    if (block.type === 'spoiler') {
      const parsed = parseWikiDocument(block.content);
      return (
        <details
          key={key}
          className="group my-4 max-w-[70ch] overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 font-sans dark:border-slate-800 dark:bg-slate-900/60"
        >
          <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800/70">
            <ChevronRight className="h-3.5 w-3.5 text-sky-500 transition-transform group-open:rotate-90" />
            <span>{block.title}</span>
          </summary>
          <div className="space-y-3 border-t border-slate-200 px-4 py-3.5 font-serif-wiki text-[15px] leading-relaxed dark:border-slate-800">
            {renderBlocks(parsed.blocks, parsed.toc, allPages, onNavigateSlug, refTracker, key)}
          </div>
        </details>
      );
    }

    if (block.type === 'paragraph') {
      return (
        <p key={key} className="max-w-[70ch]">
          {renderInline(block.text, allPages, onNavigateSlug, key, refTracker)}
        </p>
      );
    }

    if (block.type === 'quote') {
      return (
        <blockquote
          key={key}
          className="my-5 max-w-[68ch] rounded-xl border border-slate-200 bg-slate-50 px-5 py-4 italic text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300"
        >
          {renderInline(block.text, allPages, onNavigateSlug, key, refTracker)}
        </blockquote>
      );
    }

    if (block.type === 'callout') {
      const styles =
        block.variant === 'warning'
          ? {
              wrap: 'border-amber-300/70 bg-amber-50/80 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100',
              icon: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />,
              label: 'Aviso editorial',
            }
          : block.variant === 'lore'
          ? {
              wrap: 'border-indigo-300/70 bg-indigo-50/70 text-indigo-950 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-100',
              icon: <BookMarked className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" />,
              label: 'Registro de arquivo',
            }
          : block.variant === 'tip'
          ? {
              wrap: 'border-emerald-300/70 bg-emerald-50/80 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100',
              icon: <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />,
              label: 'Dica',
            }
          : {
              wrap: 'border-sky-300/70 bg-sky-50/80 text-sky-950 dark:border-sky-400/30 dark:bg-sky-500/10 dark:text-sky-100',
              icon: <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />,
              label: block.variant === 'info' ? 'Informação' : 'Nota',
            };

      return (
        <div
          key={key}
          className={`my-4 max-w-[70ch] rounded-xl border p-4 font-sans text-sm leading-relaxed ${styles.wrap}`}
        >
          <div className="flex items-start gap-2.5">
            {styles.icon}
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold">{styles.label}</p>
              <p>
                {renderInline(block.text, allPages, onNavigateSlug, key, refTracker)}
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (block.type === 'code') {
      return (
        <div
          key={key}
          className="my-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100 dark:border-slate-800"
        >
          {block.language && (
            <div className="border-b border-slate-800 px-3 py-1.5 font-mono-wiki text-[11px] text-slate-400">
              {block.language}
            </div>
          )}
          <pre className="overflow-x-auto p-3.5 font-mono-wiki text-xs leading-relaxed">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    }

    if (block.type === 'checklist') {
      return (
        <ul key={key} className="max-w-[70ch] space-y-1.5 pl-1 font-sans text-sm">
          {block.items.map((item, ci) => (
            <li key={`${key}-chk-${ci}`} className="flex items-start gap-2">
              {item.checked ? (
                <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              ) : (
                <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              )}
              <span className={item.checked ? 'line-through opacity-70' : ''}>
                {renderInline(item.text, allPages, onNavigateSlug, `${key}-chk-${ci}`, refTracker)}
              </span>
            </li>
          ))}
        </ul>
      );
    }

    if (block.type === 'list') {
      const Tag = block.ordered ? 'ol' : 'ul';
      return (
        <Tag
          key={key}
          className={`max-w-[70ch] space-y-1.5 pl-6 ${
            block.ordered ? 'list-decimal' : 'list-disc'
          }`}
        >
          {block.items.map((item, liIdx) => (
            <li key={`${key}-li-${liIdx}`}>
              {renderInline(
                item,
                allPages,
                onNavigateSlug,
                `${key}-li-${liIdx}`,
                refTracker
              )}
            </li>
          ))}
        </Tag>
      );
    }

    if (block.type === 'table') {
      const [header, ...bodyRows] = block.rows;
      return (
        <div
          key={key}
          className="my-5 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800"
        >
          <table className="w-full border-collapse text-left font-sans text-xs">
            {header && (
              <thead className="bg-slate-100/90 text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <tr>
                  {header.map((cell, ci) => (
                    <th
                      key={`${key}-th-${ci}`}
                      className="border-b border-slate-200 px-3.5 py-2.5 font-semibold dark:border-slate-800"
                    >
                      {renderInline(
                        cell,
                        allPages,
                        onNavigateSlug,
                        `${key}-th-${ci}`,
                        refTracker
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
              {bodyRows.map((row, ri) => (
                <tr
                  key={`${key}-tr-${ri}`}
                  className="hover:bg-slate-50 dark:hover:bg-slate-900/40"
                >
                  {row.map((cell, ci) => (
                    <td key={`${key}-td-${ri}-${ci}`} className="px-3.5 py-2.5">
                      {renderInline(
                        cell,
                        allPages,
                        onNavigateSlug,
                        `${key}-td-${ri}-${ci}`,
                        refTracker
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    return null;
  });
}

export function WikiRenderer({
  source,
  allPages,
  onNavigateSlug,
}: WikiRendererProps) {
  const { blocks, toc } = parseWikiDocument(source);
  const refTracker: RefTracker = { list: [] };
  const content = renderBlocks(blocks, toc, allPages, onNavigateSlug, refTracker, 'root');

  return (
    <div className="space-y-4 font-serif-wiki text-[15.5px] leading-[1.72] text-slate-800 dark:text-slate-200">
      {content}
      {refTracker.list.length > 0 && (
        <section className="mt-8 border-t border-slate-200 pt-4 font-sans text-xs dark:border-slate-800">
          <h3 className="mb-2 font-semibold text-slate-900 dark:text-slate-100">
            Referências
          </h3>
          <ol className="list-decimal space-y-1 pl-5 text-slate-600 dark:text-slate-300">
            {refTracker.list.map((refText, idx) => (
              <li key={`ref-${idx}`}>
                {renderInline(refText, allPages, onNavigateSlug, `ref-${idx}`, refTracker)}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
