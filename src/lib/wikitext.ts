export interface TocHeading {
  id: string;
  level: 2 | 3 | 4;
  text: string;
}

export type WikiAlign = 'center' | 'right' | 'justify';
export type WikiCalloutVariant = 'note' | 'warning' | 'lore' | 'tip' | 'info';

export interface WikiTabItem {
  title: string;
  content: string;
}

export type WikiModuleName =
  | 'listpages'
  | 'backlinks'
  | 'wantedpages'
  | 'orphanpages'
  | 'pagetree'
  | 'tagcloud'
  | 'rate'
  | 'footnoteblock'
  | 'recent'
  | 'popular'
  | 'ls2'
  | 'comment'
  | 'counter';

export type WikiBlock =
  | { type: 'heading'; level: 2 | 3 | 4; id: string; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'checklist'; items: Array<{ checked: boolean; text: string }> }
  | { type: 'definition'; items: Array<{ term: string; description: string }> }
  | { type: 'quote'; text: string }
  | { type: 'callout'; variant: WikiCalloutVariant; text: string }
  | { type: 'spoiler'; title: string; content: string; variant?: 'wikidot' | 'region' }
  | { type: 'aligned'; align: WikiAlign; content: string }
  | { type: 'tabview'; tabs: WikiTabItem[] }
  | { type: 'box'; title?: string; content: string }
  | { type: 'include'; target: string }
  | { type: 'module'; name: WikiModuleName; args: Record<string, string> }
  | { type: 'button'; label: string; target: string }
  | { type: 'anchor'; id: string }
  | { type: 'br' }
  | { type: 'code'; language: string; code: string }
  | { type: 'table'; rows: string[][]; sortable?: boolean }
  | { type: 'image'; alt: string; url: string; width?: string }
  | { type: 'toc' }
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

export function isSafeUrl(raw: string, allowRelativeAssets = false): boolean {
  const u = raw.trim();
  if (!u) return false;
  if (allowRelativeAssets && (u.startsWith('/assets/') || u.startsWith('/src/assets/'))) {
    return true;
  }
  try {
    const parsed = new URL(u);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeWikiImageUrl(raw: string): boolean {
  return /^wiki-img:\/\/[a-zA-Z0-9_-]{1,64}$/.test(raw.trim());
}

export function extractWikiImageId(raw: string): string | null {
  const m = /^wiki-img:\/\/([a-zA-Z0-9_-]{1,64})$/.exec(raw.trim());
  return m ? m[1] : null;
}

export function isSafeImageSrc(raw: string): boolean {
  return isSafeUrl(raw, true) || isSafeWikiImageUrl(raw);
}

/**
 * Parses optional resize width from image alt syntax:
 * "Legenda|420" -> { alt: "Legenda", width: "420px" }
 * "Legenda|60%" -> { alt: "Legenda", width: "60%" }
 */
export function parseImageAltAndWidth(rawAlt: string): { alt: string; width?: string } {
  const trimmed = rawAlt.trim();
  const pipeIdx = trimmed.lastIndexOf('|');
  if (pipeIdx === -1) return { alt: trimmed };
  const candidate = trimmed.slice(pipeIdx + 1).trim();
  const pctMatch = /^(\d{2,3})%$/.exec(candidate);
  if (pctMatch) {
    const pct = Math.min(100, Math.max(10, Number(pctMatch[1])));
    return { alt: trimmed.slice(0, pipeIdx).trim(), width: `${pct}%` };
  }
  const pxMatch = /^(\d{2,4})(?:px)?$/i.exec(candidate);
  if (pxMatch) {
    const px = Math.min(1400, Math.max(48, Number(pxMatch[1])));
    return { alt: trimmed.slice(0, pipeIdx).trim(), width: `${px}px` };
  }
  return { alt: trimmed };
}

export function isSafeColor(raw: string): boolean {
  const c = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(c)) return true;
  return [
    'red',
    'crimson',
    'rose',
    'orange',
    'amber',
    'yellow',
    'green',
    'emerald',
    'teal',
    'cyan',
    'sky',
    'blue',
    'indigo',
    'violet',
    'purple',
    'pink',
    'slate',
    'gray',
  ].includes(c);
}

export function parseModuleArgs(raw: string): Record<string, string> {
  const args: Record<string, string> = {};
  const regex = /([a-zA-Z_][a-zA-Z0-9_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(raw)) !== null) {
    const key = m[1].toLowerCase();
    const val = (m[2] ?? m[3] ?? m[4] ?? '').trim();
    if (key && val.length <= 120) {
      args[key] = val;
    }
  }
  return args;
}

const VALID_MODULES = new Set<WikiModuleName>([
  'listpages',
  'backlinks',
  'wantedpages',
  'orphanpages',
  'pagetree',
  'tagcloud',
  'rate',
  'footnoteblock',
  'recent',
  'popular',
  'ls2',
  'comment',
  'counter',
]);

const RESERVED_BRACKET_TAGS = new Set([
  'note',
  '/note',
  'warning',
  '/warning',
  'lore',
  '/lore',
  'tip',
  '/tip',
  'info',
  '/info',
  'center',
  '/center',
  'right',
  '/right',
  'justify',
  '/justify',
  'spoiler',
  '/spoiler',
  'tabview',
  '/tabview',
  'tab',
  '/tab',
  'box',
  '/box',
  'div',
  '/div',
  'toc',
  'ref',
  '/ref',
  'footnote',
  '/footnote',
  'footnoteblock',
  'color',
  '/color',
  'size',
  '/size',
  'button',
  'include',
  'module',
  'region',
  '/region',
]);

export function extractWikiLinks(content: string): string[] {
  const linkSet = new Set<string>();
  const regex = /\[\[([^\]|#]+)(?:\|[^\]]+)?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content)) !== null) {
    const target = m[1].trim().toLowerCase();
    const firstWord = target.split(/\s+/)[0];
    if (
      target &&
      !RESERVED_BRACKET_TAGS.has(target) &&
      !RESERVED_BRACKET_TAGS.has(firstWord) &&
      !target.startsWith('spoiler') &&
      !target.startsWith('color:') &&
      !target.startsWith('size:') &&
      !target.startsWith('ref') &&
      !target.startsWith('tab ') &&
      !target.startsWith('box') &&
      !target.startsWith('button') &&
      !target.startsWith('include ') &&
      !target.startsWith('module ') &&
      !target.startsWith('footnote') &&
      !target.startsWith('@')
    ) {
      linkSet.add(target);
    }
  }
  return Array.from(linkSet);
}

export function extractWikiReferences(content: string): string[] {
  const refs: string[] = [];
  const regex = /\[\[ref\|([^\]]+)\]\]|\[\[footnote\]\]([\s\S]*?)\[\[\/footnote\]\]|\(\(([^()\n]{2,240})\)\)/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content)) !== null) {
    const text = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (text) refs.push(text);
  }
  return refs;
}

const WIKIWIKI_DIRECTIVE_RE =
  /^#(contents|hr|br|taglist|recent|popular|ls2|comment|pcomment|counter|aname|includex|tablesort|region|fold)(?:\(([^)]*)\))?$/i;

function sanitizeAnchorId(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

function isWikiWikiBlockLine(trimmed: string): boolean {
  return WIKIWIKI_DIRECTIVE_RE.test(trimmed);
}

function isPukiWikiTableLine(trimmed: string): boolean {
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return false;
  // Strip optional PukiWiki trailing row modifier like |h or |c? We already check endswith |
  return trimmed.split('|').length >= 4;
}

function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return false;
  const cells = trimmed.slice(1, -1).split('|');
  return cells.length > 0 && cells.every((c) => /^\s*:?-{2,}:?\s*$/.test(c));
}

function parseMarkdownTableRow(line: string): string[] {
  return line
    .trim()
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
}

export function parseWikiDocument(source: string): {
  blocks: WikiBlock[];
  toc: TocHeading[];
  links: string[];
  references: string[];
} {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: WikiBlock[] = [];
  const toc: TocHeading[] = [];
  const linkSet = new Set<string>();
  const references = extractWikiReferences(source);

  const collectLinks = (text: string) => {
    for (const l of extractWikiLinks(text)) linkSet.add(l);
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

    // Inline TOC directive
    if (/^\[\[toc\]\]$/i.test(trimmed)) {
      blocks.push({ type: 'toc' });
      i++;
      continue;
    }

    // Wikidot explicit [[footnoteblock]]
    if (/^\[\[footnoteblock\]\]$/i.test(trimmed)) {
      blocks.push({ type: 'module', name: 'footnoteblock', args: {} });
      i++;
      continue;
    }

    // WikiWiki / PukiWiki #plugin directives (checked before Markdown # Heading)
    const wwMatch = WIKIWIKI_DIRECTIVE_RE.exec(trimmed);
    if (wwMatch) {
      const cmd = wwMatch[1].toLowerCase();
      const arg = (wwMatch[2] ?? '').trim();

      if (cmd === 'contents') {
        blocks.push({ type: 'toc' });
        i++;
        continue;
      }
      if (cmd === 'hr') {
        blocks.push({ type: 'hr' });
        i++;
        continue;
      }
      if (cmd === 'br') {
        blocks.push({ type: 'br' });
        i++;
        continue;
      }
      if (cmd === 'taglist') {
        blocks.push({ type: 'module', name: 'tagcloud', args: {} });
        i++;
        continue;
      }
      if (cmd === 'recent') {
        const limitNum = /^\d+$/.test(arg) ? arg : '10';
        blocks.push({ type: 'module', name: 'recent', args: { limit: limitNum } });
        i++;
        continue;
      }
      if (cmd === 'popular') {
        const limitNum = /^\d+$/.test(arg) ? arg : '10';
        blocks.push({ type: 'module', name: 'popular', args: { limit: limitNum } });
        i++;
        continue;
      }
      if (cmd === 'ls2') {
        blocks.push({ type: 'module', name: 'ls2', args: arg ? { prefix: arg } : {} });
        i++;
        continue;
      }
      if (cmd === 'comment' || cmd === 'pcomment') {
        blocks.push({ type: 'module', name: 'comment', args: arg ? { title: arg } : {} });
        i++;
        continue;
      }
      if (cmd === 'counter') {
        blocks.push({ type: 'module', name: 'counter', args: {} });
        i++;
        continue;
      }
      if (cmd === 'aname') {
        const safeId = sanitizeAnchorId(arg);
        if (safeId) blocks.push({ type: 'anchor', id: safeId });
        i++;
        continue;
      }
      if (cmd === 'includex' && arg) {
        const target = arg.split(',')[0].trim();
        if (target) blocks.push({ type: 'include', target });
        i++;
        continue;
      }
      if (cmd === 'region' || cmd === 'fold') {
        const closeRe = cmd === 'region' ? /^#endregion$/i : /^#endfold$/i;
        const title = arg || (cmd === 'region' ? 'Seção recolhível' : 'Expandir detalhes');
        const buf: string[] = [];
        i++;
        while (i < lines.length && !closeRe.test(lines[i].trim())) {
          buf.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        const content = buf.join('\n').trim();
        collectLinks(content);
        blocks.push({ type: 'spoiler', title, content, variant: 'region' });
        continue;
      }
      if (cmd === 'tablesort') {
        // Look ahead past optional blank lines for the immediately following table
        let j = i + 1;
        while (j < lines.length && !lines[j].trim()) j++;
        if (j < lines.length) {
          const nextTrim = lines[j].trim();
          if (nextTrim.startsWith('||') && nextTrim.endsWith('||')) {
            const rows: string[][] = [];
            i = j;
            while (i < lines.length) {
              const t = lines[i].trim();
              if (!(t.startsWith('||') && t.endsWith('||'))) break;
              const cells = t.slice(2, -2).split('||').map((c) => c.trim());
              cells.forEach(collectLinks);
              rows.push(cells);
              i++;
            }
            blocks.push({ type: 'table', rows, sortable: true });
            continue;
          }
          if (isPukiWikiTableLine(nextTrim)) {
            const rows: string[][] = [];
            i = j;
            while (i < lines.length) {
              const t = lines[i].trim();
              if (!t.startsWith('|') || !t.endsWith('|')) break;
              if (isMarkdownTableSeparator(t)) {
                i++;
                continue;
              }
              const row = parseMarkdownTableRow(t);
              row.forEach(collectLinks);
              rows.push(row);
              i++;
            }
            if (rows.length > 0) {
              blocks.push({ type: 'table', rows, sortable: true });
              continue;
            }
          }
        }
        i++;
        continue;
      }
    }

    // Wikidot [[include slug]]
    const includeMatch = /^\[\[include\s+([^\]]+)\]\]$/i.exec(trimmed);
    if (includeMatch) {
      const target = includeMatch[1].trim();
      if (target) {
        blocks.push({ type: 'include', target });
      }
      i++;
      continue;
    }

    // Wikidot [[button|Rótulo|destino]]
    const buttonMatch = /^\[\[button\|([^|\]]+)\|([^\]]+)\]\]$/i.exec(trimmed);
    if (buttonMatch) {
      const label = buttonMatch[1].trim();
      const target = buttonMatch[2].trim();
      if (label && target) {
        blocks.push({ type: 'button', label, target });
      }
      i++;
      continue;
    }

    // Wikidot [[module Name arg="val" ...]]
    const moduleMatch = /^\[\[module\s+([a-zA-Z]+)(?:\s+([^\]]*))?\]\]$/i.exec(trimmed);
    if (moduleMatch) {
      const rawName = moduleMatch[1].toLowerCase() as WikiModuleName;
      if (VALID_MODULES.has(rawName)) {
        const args = parseModuleArgs(moduleMatch[2] || '');
        blocks.push({ type: 'module', name: rawName, args });
        i++;
        continue;
      }
    }

    // Wikidot [[tabview]] ... [[tab Título]] ... [[/tab]] ... [[/tabview]]
    if (/^\[\[tabview\]\]$/i.test(trimmed)) {
      const tabs: WikiTabItem[] = [];
      let currentTitle: string | null = null;
      let currentBuf: string[] = [];
      i++;
      while (i < lines.length) {
        const t = lines[i].trim();
        if (/^\[\[\/tabview\]\]$/i.test(t)) {
          if (currentTitle !== null) {
            const content = currentBuf.join('\n').trim();
            collectLinks(content);
            tabs.push({ title: currentTitle, content });
          }
          i++;
          break;
        }
        const tabOpen = /^\[\[tab\s+([^\]]+)\]\]$/i.exec(t);
        if (tabOpen) {
          if (currentTitle !== null) {
            const content = currentBuf.join('\n').trim();
            collectLinks(content);
            tabs.push({ title: currentTitle, content });
          }
          currentTitle = tabOpen[1].trim() || `Aba ${tabs.length + 1}`;
          currentBuf = [];
          i++;
          continue;
        }
        if (/^\[\[\/tab\]\]$/i.test(t)) {
          if (currentTitle !== null) {
            const content = currentBuf.join('\n').trim();
            collectLinks(content);
            tabs.push({ title: currentTitle, content });
            currentTitle = null;
            currentBuf = [];
          }
          i++;
          continue;
        }
        if (currentTitle !== null) {
          currentBuf.push(lines[i]);
        }
        i++;
      }
      if (tabs.length > 0) {
        blocks.push({ type: 'tabview', tabs });
      }
      continue;
    }

    // Styled Wikidot Box / Div container [[box|Title]]...[[/box]] or [[div]]...[[/div]]
    const boxOpen = /^\[\[(box|div)(?:\|([^\]]+))?\]\]$/i.exec(trimmed);
    if (boxOpen) {
      const tagName = boxOpen[1].toLowerCase();
      const closeTag = `[[/${tagName}]]`;
      const title = boxOpen[2]?.trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim().toLowerCase() !== closeTag) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const content = buf.join('\n').trim();
      collectLinks(content);
      blocks.push({ type: 'box', title, content });
      continue;
    }

    // Standalone image: ![alt](url) or ![alt|420](wiki-img://id)
    const imgMatch = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(trimmed);
    if (imgMatch && isSafeImageSrc(imgMatch[2])) {
      const { alt, width } = parseImageAltAndWidth(imgMatch[1]);
      blocks.push({
        type: 'image',
        alt,
        url: imgMatch[2].trim(),
        width,
      });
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

    // Callout blocks [[note|warning|lore|tip|info]]...[[/...]]
    const calloutOpen = /^\[\[(note|warning|lore|tip|info)\]\]$/i.exec(trimmed);
    if (calloutOpen) {
      const variant = calloutOpen[1].toLowerCase() as WikiCalloutVariant;
      const closeTag = `[[/${variant}]]`;
      const buf: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim().toLowerCase() !== closeTag) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const text = buf.join('\n').trim();
      collectLinks(text);
      blocks.push({ type: 'callout', variant, text });
      continue;
    }

    // Alignment blocks [[center|right|justify]]...[[/...]]
    const alignOpen = /^\[\[(center|right|justify)\]\]$/i.exec(trimmed);
    if (alignOpen) {
      const align = alignOpen[1].toLowerCase() as WikiAlign;
      const closeTag = `[[/${align}]]`;
      const buf: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim().toLowerCase() !== closeTag) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const content = buf.join('\n').trim();
      collectLinks(content);
      blocks.push({ type: 'aligned', align, content });
      continue;
    }

    // Collapsible spoiler / WikiWiki region block [[spoiler|Title]]...[[/spoiler]] or [[region|Title]]...[[/region]]
    const spoilerOpen = /^\[\[(spoiler|region)(?:\|([^\]]+))?\]\]$/i.exec(trimmed);
    if (spoilerOpen) {
      const tag = spoilerOpen[1].toLowerCase();
      const closeTag = `[[/${tag}]]`;
      const title = (
        spoilerOpen[2] || (tag === 'region' ? 'Seção recolhível' : 'Conteúdo recolhível')
      ).trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim().toLowerCase() !== closeTag) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const content = buf.join('\n').trim();
      collectLinks(content);
      blocks.push({
        type: 'spoiler',
        title,
        content,
        variant: tag === 'region' ? 'region' : 'wikidot',
      });
      continue;
    }

    // Headings: H4, H3, H2 (MediaWiki ==== / === / == and Markdown #### / ### / ## / #)
    const mwH4 = /^====\s*(.+?)\s*====$/.exec(trimmed);
    const mdH4 = /^####\s+(.+)$/.exec(trimmed);
    if (mwH4 || mdH4) {
      const text = (mwH4?.[1] ?? mdH4?.[1] ?? '').trim();
      const id = headingId(text, headingIdx++);
      toc.push({ id, level: 4, text });
      blocks.push({ type: 'heading', level: 4, id, text });
      i++;
      continue;
    }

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
    const mdH2 = /^##?\s+(.+)$/.exec(trimmed);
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
        cells.forEach(collectLinks);
        rows.push(cells);
        i++;
      }
      blocks.push({ type: 'table', rows });
      continue;
    }

    // Markdown pipe table | cell | cell |
    if (
      trimmed.startsWith('|') &&
      trimmed.endsWith('|') &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1])
    ) {
      const rows: string[][] = [];
      const header = parseMarkdownTableRow(trimmed);
      header.forEach(collectLinks);
      rows.push(header);
      i += 2; // skip header and separator
      while (i < lines.length) {
        const t = lines[i].trim();
        if (!(t.startsWith('|') && t.endsWith('|'))) break;
        const row = parseMarkdownTableRow(t);
        row.forEach(collectLinks);
        rows.push(row);
        i++;
      }
      blocks.push({ type: 'table', rows });
      continue;
    }

    // WikiWiki / PukiWiki definition list (:Termo|Descrição)
    if (/^:[^|\n]+\|.+$/.test(trimmed)) {
      const items: Array<{ term: string; description: string }> = [];
      while (i < lines.length) {
        const m = /^:([^|\n]+)\|(.+)$/.exec(lines[i].trim());
        if (!m) break;
        const term = m[1].trim();
        const description = m[2].trim();
        collectLinks(term);
        collectLinks(description);
        items.push({ term, description });
        i++;
      }
      if (items.length > 0) {
        blocks.push({ type: 'definition', items });
        continue;
      }
    }

    // Blockquote > text
    if (trimmed.startsWith('>')) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        buf.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const text = buf.join('\n').trim();
      collectLinks(text);
      blocks.push({ type: 'quote', text });
      continue;
    }

    // Checklist - [ ] / - [x]
    if (/^[-*]\s+\[[ xX]\]\s+/.test(trimmed)) {
      const items: Array<{ checked: boolean; text: string }> = [];
      while (i < lines.length) {
        const m = /^[-*]\s+\[([ xX])\]\s+(.+)$/.exec(lines[i].trim());
        if (!m) break;
        const text = m[2].trim();
        collectLinks(text);
        items.push({ checked: m[1].toLowerCase() === 'x', text });
        i++;
      }
      blocks.push({ type: 'checklist', items });
      continue;
    }

    // Unordered list - / *
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        if (/^[-*]\s+\[[ xX]\]\s+/.test(lines[i].trim())) break;
        const item = lines[i].trim().replace(/^[-*]\s+/, '');
        collectLinks(item);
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
        collectLinks(item);
        items.push(item);
        i++;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (join contiguous plain lines, preserving explicit line breaks)
    const para: string[] = [];
    while (i < lines.length) {
      const t = lines[i].trim();
      if (
        !t ||
        t.startsWith('```') ||
        t.startsWith('||') ||
        (t.startsWith('|') &&
          t.endsWith('|') &&
          i + 1 < lines.length &&
          isMarkdownTableSeparator(lines[i + 1])) ||
        t.startsWith('>') ||
        /^={2,4}\s+.+?\s+={2,4}$/.test(t) ||
        /^#{1,4}\s+/.test(t) ||
        /^[-*]\s+/.test(t) ||
        /^(\d+\.|#)\s+/.test(t) ||
        /^-{3,}$/.test(t) ||
        /^:[^|\n]+\|.+$/.test(t) ||
        isWikiWikiBlockLine(t) ||
        /^\[\[(toc|footnoteblock|tabview)\]\]$/i.test(t) ||
        /^\[\[(include|module)\s+[^\]]+\]\]$/i.test(t) ||
        /^\[\[button\|[^|\]]+\|[^\]]+\]\]$/i.test(t) ||
        /^!\[[^\]]*\]\([^)\s]+\)$/.test(t) ||
        /^\[\[(note|warning|lore|tip|info|center|right|justify|box|div)(?:\|[^\]]+)?\]\]$/i.test(t) ||
        /^\[\[(spoiler|region)(?:\|[^\]]+)?\]\]$/i.test(t)
      ) {
        break;
      }
      para.push(t);
      i++;
    }
    const text = para.join('\n');
    collectLinks(text);
    blocks.push({ type: 'paragraph', text });
  }

  return { blocks, toc, links: Array.from(linkSet), references };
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
