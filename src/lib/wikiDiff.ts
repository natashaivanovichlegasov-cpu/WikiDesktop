import type { DiffLine } from './wikitext';

export type WikiTabId = 'read' | 'edit' | 'history' | 'talk' | 'source';

export type DiffViewMode = 'unified' | 'split';

export interface DiffStats {
  added: number;
  removed: number;
  equal: number;
  total: number;
}

export interface SideBySideRow {
  kind: 'equal' | 'modified' | 'added' | 'removed' | 'ellipsis';
  left?: {
    lineNumber: number;
    text: string;
    kind: 'equal' | 'removed';
  };
  right?: {
    lineNumber: number;
    text: string;
    kind: 'equal' | 'added';
  };
  skippedCount?: number;
}

export interface FilteredDiffItem {
  kind: 'line' | 'ellipsis';
  line?: DiffLine;
  skippedCount?: number;
}

export interface WikiDeepLink {
  pageId: string;
  tab?: WikiTabId;
  diffRev?: number;
  baseRev?: number;
}

const VALID_TABS: ReadonlySet<string> = new Set([
  'read',
  'edit',
  'history',
  'talk',
  'source',
]);

export function computeDiffStats(diffLines: DiffLine[]): DiffStats {
  let added = 0;
  let removed = 0;
  let equal = 0;
  for (const line of diffLines) {
    if (line.kind === 'added') added += 1;
    else if (line.kind === 'removed') removed += 1;
    else equal += 1;
  }
  return {
    added,
    removed,
    equal,
    total: diffLines.length,
  };
}

export function filterDiffLinesWithContext(
  diffLines: DiffLine[],
  contextLines = 2
): FilteredDiffItem[] {
  const n = diffLines.length;
  if (n === 0) return [];

  const keep = new Array<boolean>(n).fill(false);
  let hasChange = false;
  for (let i = 0; i < n; i += 1) {
    if (diffLines[i].kind !== 'equal') {
      hasChange = true;
      const start = Math.max(0, i - contextLines);
      const end = Math.min(n - 1, i + contextLines);
      for (let j = start; j <= end; j += 1) {
        keep[j] = true;
      }
    }
  }

  if (!hasChange) return [];

  const out: FilteredDiffItem[] = [];
  let i = 0;
  while (i < n) {
    if (keep[i]) {
      out.push({ kind: 'line', line: diffLines[i] });
      i += 1;
    } else {
      let skipped = 0;
      while (i < n && !keep[i]) {
        skipped += 1;
        i += 1;
      }
      out.push({ kind: 'ellipsis', skippedCount: skipped });
    }
  }
  return out;
}

export function buildSideBySideRows(
  diffLines: DiffLine[],
  onlyChanges = false,
  contextLines = 2
): SideBySideRow[] {
  const rawRows: SideBySideRow[] = [];
  let i = 0;
  while (i < diffLines.length) {
    const cur = diffLines[i];
    if (cur.kind === 'equal') {
      rawRows.push({
        kind: 'equal',
        left: {
          lineNumber: cur.oldLine ?? 0,
          text: cur.text,
          kind: 'equal',
        },
        right: {
          lineNumber: cur.newLine ?? 0,
          text: cur.text,
          kind: 'equal',
        },
      });
      i += 1;
    } else {
      const removedBatch: DiffLine[] = [];
      const addedBatch: DiffLine[] = [];
      while (i < diffLines.length && diffLines[i].kind !== 'equal') {
        if (diffLines[i].kind === 'removed') removedBatch.push(diffLines[i]);
        else addedBatch.push(diffLines[i]);
        i += 1;
      }
      const pairCount = Math.max(removedBatch.length, addedBatch.length);
      for (let k = 0; k < pairCount; k += 1) {
        const rem = removedBatch[k];
        const add = addedBatch[k];
        const kind: SideBySideRow['kind'] =
          rem && add ? 'modified' : rem ? 'removed' : 'added';
        rawRows.push({
          kind,
          left: rem
            ? {
                lineNumber: rem.oldLine ?? 0,
                text: rem.text,
                kind: 'removed',
              }
            : undefined,
          right: add
            ? {
                lineNumber: add.newLine ?? 0,
                text: add.text,
                kind: 'added',
              }
            : undefined,
        });
      }
    }
  }

  if (!onlyChanges) return rawRows;

  const n = rawRows.length;
  const keep = new Array<boolean>(n).fill(false);
  let hasChange = false;
  for (let idx = 0; idx < n; idx += 1) {
    if (rawRows[idx].kind !== 'equal') {
      hasChange = true;
      const start = Math.max(0, idx - contextLines);
      const end = Math.min(n - 1, idx + contextLines);
      for (let j = start; j <= end; j += 1) {
        keep[j] = true;
      }
    }
  }
  if (!hasChange) return [];

  const filtered: SideBySideRow[] = [];
  let idx = 0;
  while (idx < n) {
    if (keep[idx]) {
      filtered.push(rawRows[idx]);
      idx += 1;
    } else {
      let skipped = 0;
      while (idx < n && !keep[idx]) {
        skipped += 1;
        idx += 1;
      }
      filtered.push({ kind: 'ellipsis', skippedCount: skipped });
    }
  }
  return filtered;
}

export function formatUnifiedPatch(
  slug: string,
  oldRevLabel: string,
  newRevLabel: string,
  diffLines: DiffLine[]
): string {
  const safeSlug = slug.replace(/[^a-zA-Z0-9._/-]/g, '_') || 'artigo';
  const header = [
    `--- a/${safeSlug}.wikitext (${oldRevLabel})`,
    `+++ b/${safeSlug}.wikitext (${newRevLabel})`,
    `@@ -1,${diffLines.filter((l) => l.kind !== 'added').length} +1,${diffLines.filter((l) => l.kind !== 'removed').length} @@`,
  ];
  const body = diffLines.map((line) => {
    if (line.kind === 'added') return `+${line.text}`;
    if (line.kind === 'removed') return `-${line.text}`;
    return ` ${line.text}`;
  });
  return [...header, ...body].join('\n');
}

export function buildWikiShareUrl(
  pageId: string,
  opts?: {
    tab?: WikiTabId;
    diffRev?: number;
    baseRev?: number;
  }
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';
  const pathname =
    typeof window !== 'undefined' && window.location?.pathname
      ? window.location.pathname
      : '/';
  const params = new URLSearchParams();
  params.set('page', pageId);
  if (opts?.tab && opts.tab !== 'read') {
    params.set('tab', opts.tab);
  }
  if (typeof opts?.diffRev === 'number' && Number.isFinite(opts.diffRev)) {
    params.set('diff', String(opts.diffRev));
  }
  if (typeof opts?.baseRev === 'number' && Number.isFinite(opts.baseRev)) {
    params.set('base', String(opts.baseRev));
  }
  return `${origin}${pathname}?${params.toString()}`;
}

export function parseWikiDeepLink(search: string): WikiDeepLink | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const rawPage = params.get('page')?.trim();
  if (!rawPage) return null;

  const rawTab = params.get('tab')?.trim().toLowerCase();
  const tab = rawTab && VALID_TABS.has(rawTab) ? (rawTab as WikiTabId) : undefined;

  const rawDiff = params.get('diff');
  const parsedDiff = rawDiff !== null && /^\d+$/.test(rawDiff.trim()) ? Number(rawDiff.trim()) : undefined;

  const rawBase = params.get('base');
  const parsedBase = rawBase !== null && /^\d+$/.test(rawBase.trim()) ? Number(rawBase.trim()) : undefined;

  return {
    pageId: rawPage,
    tab: parsedDiff !== undefined && !tab ? 'history' : tab,
    diffRev: parsedDiff,
    baseRev: parsedBase,
  };
}

export function formatDiffShareSummary(params: {
  title: string;
  slug: string;
  baseLabel: string;
  targetLabel: string;
  authorName?: string;
  summary?: string;
  added: number;
  removed: number;
  shareUrl: string;
}): string {
  const parts = [
    `Diff de [[${params.slug}]] (${params.title}): ${params.baseLabel} → ${params.targetLabel}`,
    `(+${params.added} / -${params.removed} linhas)`,
  ];
  if (params.authorName) {
    parts.push(`por ${params.authorName}`);
  }
  if (params.summary) {
    parts.push(`— "${params.summary}"`);
  }
  parts.push(`\n${params.shareUrl}`);
  return parts.join(' ');
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below when clipboard API is blocked in sandboxed iframes
  }
  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
