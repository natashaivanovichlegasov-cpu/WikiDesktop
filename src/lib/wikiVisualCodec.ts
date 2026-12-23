import {
  extractWikiImageId,
  isSafeColor,
  isSafeImageSrc,
  isSafeUrl,
  parseImageAltAndWidth,
  parseWikiDocument,
  type WikiBlock,
} from './wikitext';
import {
  formatWikiMentionToken,
  parseWikiMentionToken,
  sanitizeMentionDisplayName,
} from './wikiMentions';

// ---------------------------------------------------------------------------
// Safe helpers
// ---------------------------------------------------------------------------

export function rgbToHex(raw: string): string {
  const c = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(c)) return c;
  if (isSafeColor(c)) return c;
  const m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(c);
  if (!m) return '';
  const toHex = (n: string) =>
    Math.min(255, Math.max(0, Number(n))).toString(16).padStart(2, '0');
  return `#${toHex(m[1])}${toHex(m[2])}${toHex(m[3])}`;
}

function serializeModuleBlock(name: string, args: Record<string, string>): string {
  if (name === 'footnoteblock') return '[[footnoteblock]]';
  if (name === 'recent') return `#recent(${args.limit || '10'})`;
  if (name === 'popular') return `#popular(${args.limit || '10'})`;
  if (name === 'ls2') return args.prefix ? `#ls2(${args.prefix})` : '#ls2';
  if (name === 'comment') return args.title ? `#comment(${args.title})` : '#comment';
  if (name === 'counter') return '#counter';
  const argPairs = Object.entries(args)
    .map(([k, v]) => `${k}="${v.replace(/"/g, '')}"`)
    .join(' ');
  return argPairs ? `[[module ${name} ${argPairs}]]` : `[[module ${name}]]`;
}

export function serializeWikiBlockToRaw(block: WikiBlock): string {
  switch (block.type) {
    case 'toc':
      return '[[toc]]';
    case 'hr':
      return '---';
    case 'br':
      return '#br';
    case 'anchor':
      return `#aname(${block.id})`;
    case 'include':
      return `[[include ${block.target}]]`;
    case 'button':
      return `[[button|${block.label}|${block.target}]]`;
    case 'module':
      return serializeModuleBlock(block.name, block.args);
    case 'tabview': {
      const inner = block.tabs
        .map((t) => `[[tab ${t.title}]]\n${t.content}\n[[/tab]]`)
        .join('\n');
      return `[[tabview]]\n${inner}\n[[/tabview]]`;
    }
    case 'definition':
      return block.items.map((it) => `:${it.term}|${it.description}`).join('\n');
    case 'heading': {
      const eq = '='.repeat(block.level);
      return `${eq} ${block.text} ${eq}`;
    }
    case 'paragraph':
      return block.text;
    case 'quote':
      return block.text
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n');
    case 'list':
      return block.items
        .map((it, idx) => (block.ordered ? `${idx + 1}. ${it}` : `- ${it}`))
        .join('\n');
    case 'checklist':
      return block.items
        .map((it) => `- [${it.checked ? 'x' : ' '}] ${it.text}`)
        .join('\n');
    case 'code':
      return `\`\`\`${block.language}\n${block.code}\n\`\`\``;
    case 'table': {
      const head = block.sortable ? '#tablesort\n' : '';
      return head + block.rows.map((r) => `|| ${r.join(' || ')} ||`).join('\n');
    }
    case 'image': {
      const alt = block.width ? `${block.alt}|${block.width}` : block.alt;
      return `![${alt}](${block.url})`;
    }
    case 'callout':
      return `[[${block.variant}]]\n${block.text}\n[[/${block.variant}]]`;
    case 'aligned':
      return `[[${block.align}]]\n${block.content}\n[[/${block.align}]]`;
    case 'spoiler':
      if (block.variant === 'region') {
        return `#region(${block.title})\n${block.content}\n#endregion`;
      }
      return `[[spoiler|${block.title}]]\n${block.content}\n[[/spoiler]]`;
    case 'box':
      return block.title
        ? `[[box|${block.title}]]\n${block.content}\n[[/box]]`
        : `[[box]]\n${block.content}\n[[/box]]`;
  }
}

const CALLOUT_LABELS: Record<string, string> = {
  note: 'Nota informativa',
  tip: 'Dica prática',
  warning: 'Aviso editorial',
  lore: 'Registro / Lore',
  info: 'Informação',
};

const ALIGN_LABELS: Record<string, string> = {
  center: 'Centralizado',
  right: 'Alinhado à direita',
  justify: 'Justificado',
};

const MODULE_LABELS: Record<string, string> = {
  listpages: 'Módulo: ListPages',
  backlinks: 'Módulo: Backlinks',
  wantedpages: 'Módulo: Páginas procuradas',
  orphanpages: 'Módulo: Páginas órfãs',
  pagetree: 'Módulo: Árvore de páginas',
  tagcloud: 'Módulo: Nuvem de tags',
  rate: 'Módulo: Avaliação',
  footnoteblock: 'Bloco de notas de rodapé',
  recent: 'WikiWiki: Recentes (#recent)',
  popular: 'WikiWiki: Mais acessadas (#popular)',
  ls2: 'WikiWiki: Subpáginas (#ls2)',
  comment: 'WikiWiki: Atalho de comentários',
  counter: 'WikiWiki: Contador de visitas',
};

// ---------------------------------------------------------------------------
// Inline Wikitext -> safe DOM nodes
// ---------------------------------------------------------------------------

const INLINE_TOKEN_RE =
  /(\[\[footnote\]\][\s\S]*?\[\[\/footnote\]\]|\[\[ref\|[^\]]+\]\]|\(\([^()\n]{2,240}\)\)|&(?:ruby|color|size|tooltip)\([^)]*\)\{[^}\n]*\};|&new(?:\([^)]*\))?(?:\{[^}\n]*\})?;|&(?:counter|page|lastmod);|\[\[color:[^|\]]+\|[^\]]+\]\]|\[\[size:[^|\]]+\|[^\]]+\]\]|\[\[[^\]|#]+(?:\|[^\]]+)?\]\]|\[[^\]]+\]\([^)\s]+\)|\{\{[^}\n]+\}\}|'''[^']+'''|''[^']+''|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|%%[^%\n]+%%|==[^=\n]+==|\*[^*\n]+\*|\^[^^\n]+\^|~[^~\n]+~|`[^`\n]+`)/gi;

function createRawInlineChip(doc: Document, raw: string, label: string): HTMLElement {
  const chip = doc.createElement('span');
  chip.contentEditable = 'false';
  chip.dataset.wikiRawInline = raw;
  chip.title = `${raw} (edite no modo Código)`;
  chip.className =
    'mx-0.5 inline-flex items-center rounded border border-indigo-400/50 bg-indigo-50 px-1.5 py-0 font-mono-wiki text-[10px] font-medium text-indigo-700 align-baseline select-none dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300';
  chip.textContent = label;
  return chip;
}

export function createInternalLinkNode(
  doc: Document,
  slug: string,
  label: string
): HTMLAnchorElement {
  const a = doc.createElement('a');
  a.dataset.wikiLink = slug;
  a.href = '#';
  a.title = `Link interno: [[${slug}]] (Ctrl+clique para abrir)`;
  a.className =
    'rounded bg-sky-50 px-1 text-sky-700 underline decoration-sky-400/70 underline-offset-2 dark:bg-sky-500/15 dark:text-sky-300';
  a.textContent = label;
  return a;
}

export function createMentionChipNode(
  doc: Document,
  uid: string,
  displayName: string
): HTMLElement {
  const safeName = sanitizeMentionDisplayName(displayName);
  const chip = doc.createElement('span');
  chip.contentEditable = 'false';
  chip.dataset.wikiMention = uid.trim();
  chip.dataset.wikiMentionName = safeName;
  chip.title = `Menção a @${safeName} (será notificado ao publicar)`;
  chip.className =
    'mx-0.5 inline-flex items-center gap-0.5 rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[0.88em] font-semibold text-sky-800 align-baseline select-none dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300';
  chip.textContent = `@${safeName}`;
  return chip;
}

export function createExternalLinkNode(
  doc: Document,
  url: string,
  label: string
): HTMLAnchorElement | Text {
  if (!isSafeUrl(url)) {
    return doc.createTextNode(label);
  }
  const a = doc.createElement('a');
  a.dataset.wikiExt = url;
  a.href = url;
  a.title = `Link externo: ${url}`;
  a.rel = 'noopener noreferrer';
  a.className =
    'text-emerald-700 underline decoration-emerald-400/70 underline-offset-2 dark:text-emerald-400';
  a.textContent = label;
  return a;
}

function appendInlineNodes(
  doc: Document,
  parent: HTMLElement | DocumentFragment,
  text: string,
  depth = 0
): void {
  if (!text) return;
  if (depth > 4) {
    parent.appendChild(doc.createTextNode(text));
    return;
  }

  const lines = text.split('\n');
  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      parent.appendChild(doc.createElement('br'));
    }
    const parts = line.split(INLINE_TOKEN_RE);
    for (const part of parts) {
      if (!part) continue;

      // Preserved WikiWiki inline plugins
      if (/^&(?:ruby|color|size|tooltip)\(/i.test(part)) {
        const shortLabel = /^&ruby/i.test(part)
          ? 'ruby'
          : /^&color/i.test(part)
            ? 'cor'
            : /^&size/i.test(part)
              ? 'tam'
              : 'dica';
        const innerMatch = /\{([^}\n]*)\};$/.exec(part);
        const display = innerMatch ? `${shortLabel}: ${innerMatch[1]}` : part;
        parent.appendChild(createRawInlineChip(doc, part, display));
        continue;
      }
      if (/^&new(?:\(|{|;)/i.test(part) || /^&(?:counter|page|lastmod);$/i.test(part)) {
        parent.appendChild(createRawInlineChip(doc, part, part));
        continue;
      }

      // Footnotes / references / PukiWiki ((nota))
      const isFootnote =
        part.toLowerCase().startsWith('[[footnote]]') &&
        part.toLowerCase().endsWith('[[/footnote]]');
      const isRef = part.toLowerCase().startsWith('[[ref|') && part.endsWith(']]');
      const isDoubleParen = part.startsWith('((') && part.endsWith('))') && part.length > 5;
      if (isFootnote || isRef || isDoubleParen) {
        const refText = (
          isFootnote ? part.slice(12, -13) : isRef ? part.slice(6, -2) : part.slice(2, -2)
        ).trim();
        const shortRef = refText.length > 18 ? `${refText.slice(0, 18)}…` : refText;
        parent.appendChild(createRawInlineChip(doc, part, `nota: ${shortRef}`));
        continue;
      }

      // Color [[color:#hex|text]]
      if (part.toLowerCase().startsWith('[[color:') && part.endsWith(']]')) {
        const inner = part.slice(8, -2);
        const pipeIdx = inner.indexOf('|');
        if (pipeIdx > 0) {
          const color = inner.slice(0, pipeIdx).trim();
          const label = inner.slice(pipeIdx + 1);
          if (isSafeColor(color)) {
            const span = doc.createElement('span');
            span.dataset.wikiColor = color;
            span.style.color = color;
            appendInlineNodes(doc, span, label, depth + 1);
            parent.appendChild(span);
            continue;
          }
        }
      }

      // Size [[size:k|text]]
      if (part.toLowerCase().startsWith('[[size:') && part.endsWith(']]')) {
        const inner = part.slice(7, -2);
        const pipeIdx = inner.indexOf('|');
        if (pipeIdx > 0) {
          const sizeKey = inner.slice(0, pipeIdx).trim().toLowerCase();
          const label = inner.slice(pipeIdx + 1);
          const span = doc.createElement('span');
          span.dataset.wikiSize = sizeKey;
          if (sizeKey === 'small' || sizeKey === 'sm') span.className = 'text-xs';
          else if (sizeKey === 'large' || sizeKey === 'lg') span.className = 'text-lg';
          else if (sizeKey === 'xl') span.className = 'text-xl font-semibold';
          appendInlineNodes(doc, span, label, depth + 1);
          parent.appendChild(span);
          continue;
        }
      }

      // User mention [[@uid|Name]] or [[@uid]] (must precede generic internal link)
      const mentionRef = parseWikiMentionToken(part);
      if (mentionRef) {
        parent.appendChild(createMentionChipNode(doc, mentionRef.uid, mentionRef.displayName));
        continue;
      }

      // Internal link [[slug|label]] or [[slug]]
      if (part.startsWith('[[') && part.endsWith(']]')) {
        const inner = part.slice(2, -2);
        const pipeIdx = inner.indexOf('|');
        const target = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
        const label = (pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : target).trim();
        if (target) {
          parent.appendChild(createInternalLinkNode(doc, target, label || target));
          continue;
        }
      }

      // External link [label](url)
      const extMatch = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
      if (extMatch && isSafeUrl(extMatch[2])) {
        parent.appendChild(createExternalLinkNode(doc, extMatch[2].trim(), extMatch[1]));
        continue;
      }

      // Monospace {{text}} (keep single-line wiki templates {{Nome}} safe!)
      if (part.startsWith('{{') && part.endsWith('}}') && part.length > 4) {
        const inner = part.slice(2, -2);
        const code = doc.createElement('code');
        code.dataset.wikiMono = 'true';
        code.className =
          'rounded bg-slate-100 px-1 py-0.5 font-mono-wiki text-[0.9em] text-slate-800 dark:bg-slate-800 dark:text-slate-200';
        code.textContent = inner;
        parent.appendChild(code);
        continue;
      }

      // Bold (**text** or '''text''')
      if (
        (part.startsWith('**') && part.endsWith('**') && part.length > 4) ||
        (part.startsWith("'''") && part.endsWith("'''") && part.length > 6)
      ) {
        const inner = part.startsWith('**') ? part.slice(2, -2) : part.slice(3, -3);
        const el = doc.createElement('strong');
        appendInlineNodes(doc, el, inner, depth + 1);
        parent.appendChild(el);
        continue;
      }

      // Italic (*text* or ''text'')
      if (
        (part.startsWith("''") && part.endsWith("''") && part.length > 4) ||
        (part.startsWith('*') && part.endsWith('*') && part.length > 2)
      ) {
        const inner = part.startsWith("''") ? part.slice(2, -2) : part.slice(1, -1);
        const el = doc.createElement('em');
        appendInlineNodes(doc, el, inner, depth + 1);
        parent.appendChild(el);
        continue;
      }

      // Underline __text__
      if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
        const el = doc.createElement('u');
        appendInlineNodes(doc, el, part.slice(2, -2), depth + 1);
        parent.appendChild(el);
        continue;
      }

      // Strikethrough ~~text~~ or %%text%%
      if (
        (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) ||
        (part.startsWith('%%') && part.endsWith('%%') && part.length > 4)
      ) {
        const el = doc.createElement('s');
        appendInlineNodes(doc, el, part.slice(2, -2), depth + 1);
        parent.appendChild(el);
        continue;
      }

      // Highlight ==text==
      if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
        const el = doc.createElement('mark');
        el.className = 'rounded bg-amber-200/80 px-0.5 text-slate-900 dark:bg-amber-400/30 dark:text-amber-100';
        appendInlineNodes(doc, el, part.slice(2, -2), depth + 1);
        parent.appendChild(el);
        continue;
      }

      // Superscript ^text^
      if (part.startsWith('^') && part.endsWith('^') && part.length > 2) {
        const el = doc.createElement('sup');
        el.textContent = part.slice(1, -1);
        parent.appendChild(el);
        continue;
      }

      // Subscript ~text~
      if (part.startsWith('~') && part.endsWith('~') && part.length > 2) {
        const el = doc.createElement('sub');
        el.textContent = part.slice(1, -1);
        parent.appendChild(el);
        continue;
      }

      // Inline code `text`
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        const el = doc.createElement('code');
        el.className =
          'rounded bg-slate-100 px-1 py-0.5 font-mono-wiki text-[0.88em] text-rose-700 dark:bg-slate-800 dark:text-rose-300';
        el.textContent = part.slice(1, -1);
        parent.appendChild(el);
        continue;
      }

      parent.appendChild(doc.createTextNode(part));
    }
  });
}

// ---------------------------------------------------------------------------
// Block Wikitext -> safe DOM nodes
// ---------------------------------------------------------------------------

function createRawBlockCard(doc: Document, raw: string, badge: string, summary?: string): HTMLElement {
  const card = doc.createElement('div');
  card.contentEditable = 'false';
  card.dataset.wikiRawBlock = raw;
  card.className =
    'my-3 flex items-center justify-between gap-2 rounded-lg border border-dashed border-indigo-400/60 bg-indigo-50/60 px-3 py-2 font-sans text-[11px] text-indigo-800 select-none dark:border-indigo-500/40 dark:bg-indigo-500/10 dark:text-indigo-200';
  const left = doc.createElement('div');
  left.className = 'min-w-0 flex-1 truncate';
  const strong = doc.createElement('span');
  strong.className = 'font-semibold';
  strong.textContent = badge;
  left.appendChild(strong);
  if (summary) {
    const desc = doc.createElement('span');
    desc.className = 'ml-2 font-mono-wiki text-[10px] opacity-75';
    desc.textContent = summary;
    left.appendChild(desc);
  }
  const hint = doc.createElement('span');
  hint.className = 'shrink-0 rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium';
  hint.textContent = 'Editar em Código';
  card.appendChild(left);
  card.appendChild(hint);
  return card;
}

export function createImageFigureNode(
  doc: Document,
  url: string,
  alt: string,
  width: string | undefined,
  resolveWikiImage?: (id: string) => string | undefined
): HTMLElement {
  const figure = doc.createElement('figure');
  figure.contentEditable = 'false';
  figure.dataset.wikiImg = 'true';
  figure.dataset.imgSrc = url;
  figure.dataset.imgAlt = alt;
  if (width) figure.dataset.imgWidth = width;
  figure.className =
    'my-3 inline-block max-w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 select-none dark:border-slate-700 dark:bg-slate-900/60';
  if (width) figure.style.width = width;

  const wikiId = extractWikiImageId(url);
  const resolved = wikiId ? resolveWikiImage?.(wikiId) : isSafeImageSrc(url) ? url : undefined;

  if (resolved) {
    const img = doc.createElement('img');
    img.src = resolved;
    img.alt = alt || 'Imagem incorporada';
    img.referrerPolicy = 'no-referrer';
    img.className = 'block h-auto max-h-80 w-full object-contain bg-white dark:bg-slate-950/60';
    figure.appendChild(img);
  } else {
    const placeholder = doc.createElement('div');
    placeholder.className =
      'px-4 py-6 text-center font-mono-wiki text-[11px] text-slate-500 dark:text-slate-400';
    placeholder.textContent = wikiId ? `Imagem JSON: ${wikiId}` : `Imagem: ${url}`;
    figure.appendChild(placeholder);
  }

  const cap = doc.createElement('figcaption');
  cap.contentEditable = 'true';
  cap.dataset.imgCaption = 'true';
  cap.className =
    'border-t border-slate-200 px-3 py-1.5 text-center font-sans text-[11px] text-slate-600 focus:outline-none dark:border-slate-800 dark:text-slate-300';
  cap.textContent = alt || (wikiId ? `Legenda (${wikiId})` : 'Legenda da imagem');
  if (!alt) cap.dataset.placeholderCaption = 'true';
  figure.appendChild(cap);

  return figure;
}

export function createEditableTableNode(
  doc: Document,
  rows: string[][],
  sortable = false
): HTMLTableElement {
  const table = doc.createElement('table');
  if (sortable) table.dataset.wikiTblSortable = 'true';
  table.className =
    'my-3 w-full border-collapse overflow-hidden rounded-lg border border-slate-300 text-xs dark:border-slate-700';

  const thead = doc.createElement('thead');
  const tbody = doc.createElement('tbody');

  rows.forEach((row, rIdx) => {
    const tr = doc.createElement('tr');
    row.forEach((cell) => {
      const el = doc.createElement(rIdx === 0 ? 'th' : 'td');
      el.className =
        rIdx === 0
          ? 'border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-left font-semibold dark:border-slate-700 dark:bg-slate-800'
          : 'border border-slate-300 px-2.5 py-1.5 dark:border-slate-700';
      appendInlineNodes(doc, el, cell);
      tr.appendChild(el);
    });
    if (rIdx === 0) thead.appendChild(tr);
    else tbody.appendChild(tr);
  });

  if (thead.childElementCount > 0) table.appendChild(thead);
  if (tbody.childElementCount > 0) table.appendChild(tbody);
  return table;
}

function createEditableContainerHeader(doc: Document, label: string, extraCls: string): HTMLElement {
  const header = doc.createElement('div');
  header.contentEditable = 'false';
  header.dataset.wikiContainerHeader = 'true';
  header.className = `mb-1.5 select-none font-sans text-[10px] font-bold uppercase tracking-wide ${extraCls}`;
  header.textContent = label;
  return header;
}

export function buildBlockNode(
  doc: Document,
  block: WikiBlock,
  resolveWikiImage?: (id: string) => string | undefined
): HTMLElement {
  switch (block.type) {
    case 'heading': {
      const tag = `h${block.level}` as 'h2' | 'h3' | 'h4';
      const h = doc.createElement(tag);
      h.className =
        block.level === 2
          ? 'mt-5 mb-2 border-b border-slate-200 pb-1 text-xl font-bold tracking-tight text-slate-900 dark:border-slate-700 dark:text-white'
          : block.level === 3
            ? 'mt-4 mb-1.5 text-base font-bold text-slate-900 dark:text-slate-100'
            : 'mt-3 mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200';
      appendInlineNodes(doc, h, block.text);
      return h;
    }

    case 'paragraph': {
      const p = doc.createElement('p');
      p.className = 'my-2 leading-relaxed text-slate-800 dark:text-slate-200';
      appendInlineNodes(doc, p, block.text);
      return p;
    }

    case 'list': {
      const list = doc.createElement(block.ordered ? 'ol' : 'ul');
      list.className = block.ordered
        ? 'my-2 list-decimal space-y-1 pl-6 text-slate-800 dark:text-slate-200'
        : 'my-2 list-disc space-y-1 pl-6 text-slate-800 dark:text-slate-200';
      for (const item of block.items) {
        const li = doc.createElement('li');
        appendInlineNodes(doc, li, item);
        list.appendChild(li);
      }
      return list;
    }

    case 'checklist': {
      const ul = doc.createElement('ul');
      ul.dataset.wikiChecklist = 'true';
      ul.className = 'my-2 space-y-1.5 pl-1 text-slate-800 dark:text-slate-200';
      for (const item of block.items) {
        const li = doc.createElement('li');
        li.dataset.checked = item.checked ? 'true' : 'false';
        li.className = 'flex items-start gap-2 list-none';
        const cb = doc.createElement('input');
        cb.type = 'checkbox';
        cb.checked = item.checked;
        cb.dataset.wikiCheckbox = 'true';
        cb.contentEditable = 'false';
        cb.className = 'mt-1 h-3.5 w-3.5 shrink-0 accent-sky-600 cursor-pointer';
        const span = doc.createElement('span');
        span.className = item.checked ? 'line-through opacity-65' : '';
        appendInlineNodes(doc, span, item.text);
        li.appendChild(cb);
        li.appendChild(span);
        ul.appendChild(li);
      }
      return ul;
    }

    case 'quote': {
      const bq = doc.createElement('blockquote');
      bq.className =
        'my-3 border-l-4 border-sky-400 bg-slate-50/80 py-2 pl-4 pr-3 italic text-slate-700 dark:border-sky-500/70 dark:bg-slate-800/40 dark:text-slate-300';
      appendInlineNodes(doc, bq, block.text);
      return bq;
    }

    case 'hr': {
      const hr = doc.createElement('hr');
      hr.className = 'my-4 border-slate-300 dark:border-slate-700';
      return hr;
    }

    case 'code': {
      const pre = doc.createElement('pre');
      pre.dataset.wikiLang = block.language;
      pre.className =
        'my-3 overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono-wiki text-xs leading-relaxed text-slate-100';
      const code = doc.createElement('code');
      code.textContent = block.code;
      pre.appendChild(code);
      return pre;
    }

    case 'table':
      return createEditableTableNode(doc, block.rows, Boolean(block.sortable));

    case 'image':
      return createImageFigureNode(doc, block.url, block.alt, block.width, resolveWikiImage);

    case 'callout': {
      const wrap = doc.createElement('div');
      wrap.dataset.wikiCallout = block.variant;
      const palette: Record<string, { box: string; title: string }> = {
        note: {
          box: 'border-sky-300 bg-sky-50/80 dark:border-sky-500/40 dark:bg-sky-500/10',
          title: 'text-sky-700 dark:text-sky-300',
        },
        info: {
          box: 'border-sky-300 bg-sky-50/80 dark:border-sky-500/40 dark:bg-sky-500/10',
          title: 'text-sky-700 dark:text-sky-300',
        },
        tip: {
          box: 'border-emerald-300 bg-emerald-50/80 dark:border-emerald-500/40 dark:bg-emerald-500/10',
          title: 'text-emerald-700 dark:text-emerald-300',
        },
        warning: {
          box: 'border-amber-300 bg-amber-50/80 dark:border-amber-500/40 dark:bg-amber-500/10',
          title: 'text-amber-700 dark:text-amber-300',
        },
        lore: {
          box: 'border-indigo-300 bg-indigo-50/80 dark:border-indigo-500/40 dark:bg-indigo-500/10',
          title: 'text-indigo-700 dark:text-indigo-300',
        },
      };
      const pal = palette[block.variant] ?? palette.note;
      wrap.className = `my-3 rounded-xl border-l-4 px-3.5 py-2.5 ${pal.box}`;
      wrap.appendChild(
        createEditableContainerHeader(doc, CALLOUT_LABELS[block.variant] || block.variant, pal.title)
      );
      const body = doc.createElement('div');
      body.dataset.wikiContainerBody = 'true';
      body.className = 'text-sm leading-relaxed text-slate-800 dark:text-slate-100';
      appendInlineNodes(doc, body, block.text);
      wrap.appendChild(body);
      return wrap;
    }

    case 'aligned': {
      const wrap = doc.createElement('div');
      wrap.dataset.wikiAlign = block.align;
      wrap.className = `my-3 rounded-lg border border-dashed border-slate-300/80 px-3 py-2 dark:border-slate-700 ${
        block.align === 'center'
          ? 'text-center'
          : block.align === 'right'
            ? 'text-right'
            : 'text-justify'
      }`;
      wrap.appendChild(
        createEditableContainerHeader(
          doc,
          ALIGN_LABELS[block.align] || block.align,
          'text-slate-500 dark:text-slate-400'
        )
      );
      const body = doc.createElement('div');
      body.dataset.wikiContainerBody = 'true';
      appendInlineNodes(doc, body, block.content);
      wrap.appendChild(body);
      return wrap;
    }

    case 'spoiler': {
      const wrap = doc.createElement('div');
      wrap.dataset.wikiSpoiler = block.variant === 'region' ? 'region' : 'wikidot';
      wrap.dataset.wikiTitle = block.title;
      wrap.className =
        'my-3 rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-900/60';
      wrap.appendChild(
        createEditableContainerHeader(
          doc,
          `${block.variant === 'region' ? 'Região recolhível' : 'Spoiler'}: ${block.title}`,
          'text-slate-600 dark:text-slate-300'
        )
      );
      const body = doc.createElement('div');
      body.dataset.wikiContainerBody = 'true';
      body.className = 'text-sm leading-relaxed text-slate-800 dark:text-slate-200';
      appendInlineNodes(doc, body, block.content);
      wrap.appendChild(body);
      return wrap;
    }

    case 'box': {
      const wrap = doc.createElement('div');
      wrap.dataset.wikiBox = 'true';
      if (block.title) wrap.dataset.wikiTitle = block.title;
      wrap.className =
        'my-3 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 shadow-sm dark:border-slate-700 dark:bg-slate-900/70';
      wrap.appendChild(
        createEditableContainerHeader(
          doc,
          block.title ? `Caixa: ${block.title}` : 'Caixa (Box)',
          'text-slate-600 dark:text-slate-300'
        )
      );
      const body = doc.createElement('div');
      body.dataset.wikiContainerBody = 'true';
      body.className = 'text-sm leading-relaxed text-slate-800 dark:text-slate-200';
      appendInlineNodes(doc, body, block.content);
      wrap.appendChild(body);
      return wrap;
    }

    case 'toc':
      return createRawBlockCard(doc, '[[toc]]', 'Sumário automático', '[[toc]]');

    case 'br':
      return createRawBlockCard(doc, '#br', 'Quebra de linha', '#br');

    case 'anchor':
      return createRawBlockCard(doc, `#aname(${block.id})`, 'Âncora de seção', `#${block.id}`);

    case 'include':
      return createRawBlockCard(
        doc,
        `[[include ${block.target}]]`,
        'Inclusão de página',
        block.target
      );

    case 'button':
      return createRawBlockCard(
        doc,
        `[[button|${block.label}|${block.target}]]`,
        `Botão: ${block.label}`,
        `→ ${block.target}`
      );

    case 'module':
      return createRawBlockCard(
        doc,
        serializeModuleBlock(block.name, block.args),
        MODULE_LABELS[block.name] || `Módulo: ${block.name}`,
        Object.entries(block.args)
          .map(([k, v]) => `${k}=${v}`)
          .join(' ')
      );

    case 'tabview':
      return createRawBlockCard(
        doc,
        serializeWikiBlockToRaw(block),
        `Abas interativas (${block.tabs.length})`,
        block.tabs.map((t) => t.title).join(' | ')
      );

    case 'definition':
      return createRawBlockCard(
        doc,
        serializeWikiBlockToRaw(block),
        `Lista de definições (${block.items.length})`,
        block.items.map((it) => it.term).join(', ')
      );
  }
}

export function populateVisualElement(
  root: HTMLElement,
  source: string,
  resolveWikiImage?: (id: string) => string | undefined
): void {
  const doc = root.ownerDocument;
  while (root.firstChild) root.removeChild(root.firstChild);

  if (!source.trim()) {
    const p = doc.createElement('p');
    p.className = 'my-2 leading-relaxed text-slate-800 dark:text-slate-200';
    p.appendChild(doc.createElement('br'));
    root.appendChild(p);
    return;
  }

  const { blocks } = parseWikiDocument(source);
  for (const block of blocks) {
    root.appendChild(buildBlockNode(doc, block, resolveWikiImage));
  }
}

// ---------------------------------------------------------------------------
// DOM -> Wikitext serializer (lossless round-trip)
// ---------------------------------------------------------------------------

function serializeInlineChildren(node: Node): string {
  let out = '';
  node.childNodes.forEach((child) => {
    out += serializeInlineNode(child);
  });
  return out;
}

function serializeInlineNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    // Strip zero-width spaces browsers occasionally leave behind
    return (node.textContent ?? '').replace(/\u200B/g, '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (el.dataset.wikiRawInline !== undefined) {
    return el.dataset.wikiRawInline;
  }
  if (el.dataset.wikiCheckbox === 'true' || el.dataset.wikiContainerHeader === 'true') {
    return '';
  }

  if (tag === 'br') return '\n';

  if (el.dataset.wikiMention) {
    const uid = el.dataset.wikiMention;
    const label = el.dataset.wikiMentionName || el.textContent?.replace(/^@/, '').trim() || uid;
    return formatWikiMentionToken(uid, label);
  }

  if (el.dataset.wikiLink) {
    const slug = el.dataset.wikiLink;
    const label = serializeInlineChildren(el).trim();
    if (!label || label === slug) return `[[${slug}]]`;
    return `[[${slug}|${label}]]`;
  }

  if (el.dataset.wikiExt) {
    const url = el.dataset.wikiExt;
    const label = serializeInlineChildren(el).trim() || url;
    return isSafeUrl(url) ? `[${label}](${url})` : label;
  }

  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    const label = serializeInlineChildren(el).trim();
    if (isSafeUrl(href)) return `[${label || href}](${href})`;
    return label;
  }

  const inner = serializeInlineChildren(el);
  if (!inner) return '';

  if (tag === 'strong' || tag === 'b') return `**${inner}**`;
  if (tag === 'em' || tag === 'i') return `*${inner}*`;
  if (tag === 'u') return `__${inner}__`;
  if (tag === 's' || tag === 'strike' || tag === 'del') return `~~${inner}~~`;
  if (tag === 'mark') return `==${inner}==`;
  if (tag === 'sup') return `^${inner}^`;
  if (tag === 'sub') return `~${inner}~`;
  if (tag === 'code') {
    return el.dataset.wikiMono === 'true' ? `{{${inner}}}` : `\`${inner}\``;
  }

  if (el.dataset.wikiColor && isSafeColor(el.dataset.wikiColor)) {
    return `[[color:${el.dataset.wikiColor}|${inner}]]`;
  }
  if (el.dataset.wikiSize) {
    return `[[size:${el.dataset.wikiSize}|${inner}]]`;
  }

  if (tag === 'font') {
    const colorAttr = el.getAttribute('color');
    const hex = colorAttr ? rgbToHex(colorAttr) : '';
    if (hex && isSafeColor(hex)) return `[[color:${hex}|${inner}]]`;
    return inner;
  }

  if (tag === 'span') {
    let wrapped = inner;
    const st = el.style;
    if (st.fontWeight === 'bold' || Number(st.fontWeight) >= 600) {
      wrapped = `**${wrapped}**`;
    }
    if (st.fontStyle === 'italic') {
      wrapped = `*${wrapped}*`;
    }
    if (st.textDecorationLine?.includes('underline') || st.textDecoration?.includes('underline')) {
      wrapped = `__${wrapped}__`;
    }
    if (
      st.textDecorationLine?.includes('line-through') ||
      st.textDecoration?.includes('line-through')
    ) {
      wrapped = `~~${wrapped}~~`;
    }
    if (st.color) {
      const hex = rgbToHex(st.color);
      if (hex && isSafeColor(hex) && hex !== '#000000' && hex !== '#ffffff') {
        wrapped = `[[color:${hex}|${wrapped}]]`;
      }
    }
    return wrapped;
  }

  return inner;
}

function serializeContainerBody(el: HTMLElement): string {
  const body = el.querySelector<HTMLElement>(':scope > [data-wiki-container-body="true"]');
  const target = body ?? el;
  const parts: string[] = [];
  target.childNodes.forEach((child) => {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const childEl = child as HTMLElement;
      if (childEl.dataset.wikiContainerHeader === 'true') return;
      const t = childEl.tagName.toLowerCase();
      if (t === 'div' || t === 'p') {
        parts.push(serializeInlineChildren(childEl).trim());
        return;
      }
    }
    parts.push(serializeInlineNode(child));
  });
  return parts
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function serializeBlockNode(node: Node): string | null {
  if (node.nodeType === Node.TEXT_NODE) {
    const txt = (node.textContent ?? '').replace(/\u200B/g, '').trim();
    return txt || null;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (el.dataset.wikiRawBlock !== undefined) {
    return el.dataset.wikiRawBlock;
  }

  if (el.dataset.wikiImg === 'true') {
    const src = el.dataset.imgSrc || '';
    if (!isSafeImageSrc(src)) return null;
    const capEl = el.querySelector<HTMLElement>('figcaption');
    const isPlaceholder = capEl?.dataset.placeholderCaption === 'true';
    const altText = isPlaceholder
      ? el.dataset.imgAlt || ''
      : (capEl?.textContent ?? el.dataset.imgAlt ?? '').trim();
    const width = el.dataset.imgWidth?.trim();
    const { alt } = parseImageAltAndWidth(altText);
    const spec = width ? `${alt}|${width}` : alt;
    return `![${spec}](${src})`;
  }

  if (el.dataset.wikiCallout) {
    const variant = el.dataset.wikiCallout;
    const content = serializeContainerBody(el);
    return `[[${variant}]]\n${content}\n[[/${variant}]]`;
  }

  if (el.dataset.wikiAlign) {
    const align = el.dataset.wikiAlign;
    const content = serializeContainerBody(el);
    return `[[${align}]]\n${content}\n[[/${align}]]`;
  }

  if (el.dataset.wikiSpoiler) {
    const title = el.dataset.wikiTitle || 'Seção recolhível';
    const content = serializeContainerBody(el);
    if (el.dataset.wikiSpoiler === 'region') {
      return `#region(${title})\n${content}\n#endregion`;
    }
    return `[[spoiler|${title}]]\n${content}\n[[/spoiler]]`;
  }

  if (el.dataset.wikiBox === 'true') {
    const title = el.dataset.wikiTitle;
    const content = serializeContainerBody(el);
    return title ? `[[box|${title}]]\n${content}\n[[/box]]` : `[[box]]\n${content}\n[[/box]]`;
  }

  if (tag === 'h1' || tag === 'h2') {
    const txt = serializeInlineChildren(el).trim();
    return txt ? `== ${txt} ==` : null;
  }
  if (tag === 'h3') {
    const txt = serializeInlineChildren(el).trim();
    return txt ? `=== ${txt} ===` : null;
  }
  if (tag === 'h4' || tag === 'h5' || tag === 'h6') {
    const txt = serializeInlineChildren(el).trim();
    return txt ? `==== ${txt} ====` : null;
  }

  if (tag === 'hr') return '---';

  if (tag === 'pre') {
    const lang = el.dataset.wikiLang || '';
    const code = (el.textContent ?? '').replace(/\r\n/g, '\n').replace(/\n$/, '');
    return `\`\`\`${lang}\n${code}\n\`\`\``;
  }

  if (tag === 'blockquote') {
    const txt = serializeInlineChildren(el).trim();
    if (!txt) return null;
    return txt
      .split('\n')
      .map((l) => `> ${l}`)
      .join('\n');
  }

  if (tag === 'table') {
    const rows: string[][] = [];
    el.querySelectorAll('tr').forEach((tr) => {
      const cells: string[] = [];
      tr.querySelectorAll('th, td').forEach((cell) => {
        cells.push(serializeInlineChildren(cell).replace(/\n/g, ' ').trim());
      });
      if (cells.length > 0) rows.push(cells);
    });
    if (rows.length === 0) return null;
    const sortable = el.dataset.wikiTblSortable === 'true' ? '#tablesort\n' : '';
    return sortable + rows.map((r) => `|| ${r.join(' || ')} ||`).join('\n');
  }

  if (tag === 'ul' && el.dataset.wikiChecklist === 'true') {
    const lines: string[] = [];
    el.querySelectorAll(':scope > li').forEach((li) => {
      const cb = li.querySelector<HTMLInputElement>('input[type="checkbox"]');
      const checked = cb ? cb.checked : (li as HTMLElement).dataset.checked === 'true';
      const txt = serializeInlineChildren(li).trim();
      lines.push(`- [${checked ? 'x' : ' '}] ${txt}`);
    });
    return lines.length > 0 ? lines.join('\n') : null;
  }

  if (tag === 'ul' || tag === 'ol') {
    const lines: string[] = [];
    let idx = 1;
    el.querySelectorAll(':scope > li').forEach((li) => {
      const txt = serializeInlineChildren(li).trim();
      if (!txt) return;
      lines.push(tag === 'ol' ? `${idx++}. ${txt}` : `- ${txt}`);
    });
    return lines.length > 0 ? lines.join('\n') : null;
  }

  if (tag === 'p' || tag === 'div') {
    const txt = serializeInlineChildren(el).trim();
    return txt || null;
  }

  const fallback = serializeInlineNode(el).trim();
  return fallback || null;
}

export function serializeVisualElementToWikitext(root: HTMLElement): string {
  const blocks: string[] = [];
  root.childNodes.forEach((child) => {
    const serialized = serializeBlockNode(child);
    if (serialized !== null) blocks.push(serialized);
  });
  return blocks
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
