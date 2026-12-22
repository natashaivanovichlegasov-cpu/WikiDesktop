export { isSafeUrl } from '../lib/wikitext';

export function tableToCsv(table: HTMLTableElement): string {
  const rows = Array.from(table.querySelectorAll('tr'));
  return rows
    .map((tr) =>
      Array.from(tr.querySelectorAll('th, td'))
        .map((cell) => {
          const text = (cell.textContent ?? '').replace(/\s+/g, ' ').trim();
          const escaped = text.replace(/"/g, '""');
          return /[",;\n]/.test(escaped) ? `"${escaped}"` : escaped;
        })
        .join(',')
    )
    .join('\n');
}

export function rowToTsv(tr: HTMLTableRowElement): string {
  return Array.from(tr.querySelectorAll('th, td'))
    .map((cell) => (cell.textContent ?? '').replace(/\s+/g, ' ').trim())
    .join('\t');
}

export function findNearestScrollable(el: HTMLElement | null): HTMLElement | null {
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body) {
    const style = window.getComputedStyle(cur);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      cur.scrollHeight > cur.clientHeight + 24
    ) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

export function applyTextareaEdit(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextValue: string,
  selStart?: number,
  selEnd?: number
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, nextValue);
  } else {
    el.value = nextValue;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.focus();
  if (selStart !== undefined && selEnd !== undefined) {
    try {
      el.setSelectionRange(selStart, selEnd);
    } catch {
      // Certain input types (e.g. number, search) may disallow selection range
    }
  }
}

export function wrapInputSelection(
  el: HTMLInputElement | HTMLTextAreaElement,
  before: string,
  after: string,
  fallback: string
): void {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const selected = el.value.slice(start, end) || fallback;
  const next = el.value.slice(0, start) + before + selected + after + el.value.slice(end);
  applyTextareaEdit(el, next, start + before.length, start + before.length + selected.length);
}
