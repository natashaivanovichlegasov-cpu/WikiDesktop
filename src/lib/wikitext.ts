export interface TocHeading {
  id: string;
  level: 2 | 3;
  text: string;
}

export type WikiBlock =
  | { type: 'heading'; level: 2 | 3; id: string; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'quote'; text: string }
  | { type: 'callout'; variant: 'note' | 'warning' | 'lore'; text: string }
  | { type: 'code'; language: string; code: string }
  | { type: 'table'; rows: string[][] }
  | { type: 'hr' };

function headingId(text: string, idx: number): string {
  const slug = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  return `sec-${slug || idx}`;
}

export function parseWikiDocument(source: string): {
  blocks: WikiBlock[];
  toc: TocHeading[];
  links: string[];
} {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: WikiBlock[] = [];
  const toc: TocHeading[] = [];
  const linkSet = new Set<string>();

  const extractLinks = (text: string) => {
    const regex = /\[\[([^\]|#]+)(?:\|[^\]]+)?\]\]/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const target = m[1].trim().toLowerCase();
      if (target && !['note', '/note', 'warning', '/warning', 'lore', '/lore', 'toc'].includes(target)) {
        linkSet.add(target);
      }
    }
  };

  let i = 0;
  let headingIdx = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Code block ```lang
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', language: lang, code: buf.join('\n') });
      continue;
    }

    // Callout blocks [[note]]...[[/note]], [[warning]]...[[/warning]], [[lore]]...[[/lore]]
    const calloutOpen = /^\[\[(note|warning|lore)\]\]$/i.exec(trimmed);
    if (calloutOpen) {
      const variant = calloutOpen[1].toLowerCase() as 'note' | 'warning' | 'lore';
      const closeTag = `[[/${variant}]]`;
      const buf: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim().toLowerCase() !== closeTag) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const text = buf.join('\n').trim();
      extractLinks(text);
      blocks.push({ type: 'callout', variant, text });
      continue;
    }

    // MediaWiki headings == H2 == / === H3 === or Markdown ## / ###
    const mwH3 = /^===\s*(.+?)\s*===$/.exec(trimmed);
    const mdH3 = /^###\s+(.+)$/.exec(trimmed);
    if (mwH3 || mdH3) {
      const text = (mwH3?.[1] ?? mdH3?.[1] ?? '').trim();
      const id = headingId(text, headingIdx++);
      toc.push({ id, level: 3, text });
      blocks.push({ type: 'heading', level: 3, id, text });
      i++;
      continue;
    }

    const mwH2 = /^==\s*(.+?)\s*==$/.exec(trimmed);
    const mdH2 = /^##\s+(.+)$/.exec(trimmed);
    if (mwH2 || mdH2) {
      const text = (mwH2?.[1] ?? mdH2?.[1] ?? '').trim();
      const id = headingId(text, headingIdx++);
      toc.push({ id, level: 2, text });
      blocks.push({ type: 'heading', level: 2, id, text });
      i++;
      continue;
    }

    // Wikidot table || cell || cell ||
    if (trimmed.startsWith('||') && trimmed.endsWith('||')) {
      const rows: string[][] = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        if (!(t.startsWith('||') && t.endsWith('||'))) break;
        const cells = t
          .slice(2, -2)
          .split('||')
          .map((c) => c.trim());
        cells.forEach(extractLinks);
        rows.push(cells);
        i++;
      }
      blocks.push({ type: 'table', rows });
      continue;
    }

    // Blockquote > text
    if (trimmed.startsWith('>')) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        buf.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const text = buf.join(' ').trim();
      extractLinks(text);
      blocks.push({ type: 'quote', text });
      continue;
    }

    // Unordered list - / *
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const item = lines[i].trim().replace(/^[-*]\s+/, '');
        extractLinks(item);
        items.push(item);
        i++;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list 1. / #
    if (/^(\d+\.|#)\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^(\d+\.|#)\s+/.test(lines[i].trim())) {
        const item = lines[i].trim().replace(/^(\d+\.|#)\s+/, '');
        extractLinks(item);
        items.push(item);
        i++;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const para: string[] = [];
    while (i < lines.length) {
      const t = lines[i].trim();
      if (
        !t ||
        t.startsWith('```') ||
        t.startsWith('||') ||
        t.startsWith('>') ||
        t.startsWith('==') ||
        t.startsWith('##') ||
        /^[-*]\s+/.test(t) ||
        /^(\d+\.|#)\s+/.test(t) ||
        /^-{3,}$/.test(t) ||
        /^\[\[(note|warning|lore)\]\]$/i.test(t)
      ) {
        break;
      }
      para.push(t);
      i++;
    }
    const text = para.join(' ');
    extractLinks(text);
    blocks.push({ type: 'paragraph', text });
  }

  return { blocks, toc, links: Array.from(linkSet) };
}

export interface DiffLine {
  kind: 'equal' | 'added' | 'removed';
  text: string;
  oldLine?: number;
  newLine?: number;
}

// Simple LCS-bounded line diff for MediaWiki revision history comparison
export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.replace(/\r\n/g, '\n').split('\n');
  const b = newText.replace(/\r\n/g, '\n').split('\n');
  const maxLines = 250;
  const aSlice = a.slice(0, maxLines);
  const bSlice = b.slice(0, maxLines);

  const m = aSlice.length;
  const n = bSlice.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array<number>(n + 1).fill(0)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (aSlice[i] === bSlice[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (aSlice[i] === bSlice[j]) {
      result.push({ kind: 'equal', text: aSlice[i], oldLine: i + 1, newLine: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ kind: 'removed', text: aSlice[i], oldLine: i + 1 });
      i++;
    } else {
      result.push({ kind: 'added', text: bSlice[j], newLine: j + 1 });
      j++;
    }
  }
  while (i < m) {
    result.push({ kind: 'removed', text: aSlice[i], oldLine: i + 1 });
    i++;
  }
  while (j < n) {
    result.push({ kind: 'added', text: bSlice[j], newLine: j + 1 });
    j++;
  }
  return result;
}

export function extractWikiLinks(content: string): string[] {
  const linkSet = new Set<string>();
  const regex = /\[\[([^\]|#]+)(?:\|[^\]]+)?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content)) !== null) {
    const target = m[1].trim().toLowerCase();
    if (
      target &&
      !['note', '/note', 'warning', '/warning', 'lore', '/lore', 'toc'].includes(target)
    ) {
      linkSet.add(target);
    }
  }
  return Array.from(linkSet);
}

export const NAMESPACE_LABELS: Record<string, string> = {
  artigo: 'Artigo',
  arquivo: 'Arquivo',
  lore: 'Lore',
  guia: 'Guia',
  sistema: 'Sistema',
  rascunho: 'Rascunho',
};

export const STATUS_LABELS: Record<string, string> = {
  published: 'Publicado',
  draft: 'Rascunho',
  protected: 'Protegido',
  archived: 'Arquivado',
};
