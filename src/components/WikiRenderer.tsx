import React from 'react';
import { Info, AlertTriangle, BookMarked } from 'lucide-react';
import { parseWikiDocument } from '../lib/wikitext';
import type { WikiPage } from '../types/wiki';

interface WikiRendererProps {
  source: string;
  allPages: WikiPage[];
  onNavigateSlug: (slugOrTitle: string) => void;
}

function renderInline(
  text: string,
  allPages: WikiPage[],
  onNavigateSlug: (slugOrTitle: string) => void,
  keyPrefix: string
): React.ReactNode[] {
  const tokenRegex =
    /(\[\[[^\]|#]+(?:\|[^\]]+)?\]\]|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    const k = `${keyPrefix}-${idx}`;
    if (!part) return null;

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

      return (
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
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={k} className="font-semibold text-slate-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={k} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={k}
          className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono-wiki text-[0.85em] text-slate-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-sky-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return <React.Fragment key={k}>{part}</React.Fragment>;
  });
}

export function WikiRenderer({
  source,
  allPages,
  onNavigateSlug,
}: WikiRendererProps) {
  const { blocks } = parseWikiDocument(source);

  return (
    <div className="space-y-4 font-serif-wiki text-[15.5px] leading-[1.72] text-slate-800 dark:text-slate-200">
      {blocks.map((block, idx) => {
        const key = `blk-${idx}`;

        if (block.type === 'hr') {
          return (
            <hr
              key={key}
              className="my-6 border-slate-200 dark:border-slate-800"
            />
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
                {block.text}
              </h2>
            );
          }
          return (
            <h3
              key={key}
              id={block.id}
              className="mt-5 font-sans text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {block.text}
            </h3>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <p key={key} className="max-w-[70ch]">
              {renderInline(block.text, allPages, onNavigateSlug, key)}
            </p>
          );
        }

        if (block.type === 'quote') {
          return (
            <blockquote
              key={key}
              className="my-5 max-w-[68ch] rounded-xl border border-slate-200 bg-slate-50 px-5 py-4 italic text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300"
            >
              {renderInline(block.text, allPages, onNavigateSlug, key)}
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
              : {
                  wrap: 'border-sky-300/70 bg-sky-50/80 text-sky-950 dark:border-sky-400/30 dark:bg-sky-500/10 dark:text-sky-100',
                  icon: <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />,
                  label: 'Nota',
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
                    {renderInline(block.text, allPages, onNavigateSlug, key)}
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
                  {renderInline(item, allPages, onNavigateSlug, `${key}-li-${liIdx}`)}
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
                          {renderInline(cell, allPages, onNavigateSlug, `${key}-th-${ci}`)}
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
                            `${key}-td-${ri}-${ci}`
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
      })}
    </div>
  );
}
