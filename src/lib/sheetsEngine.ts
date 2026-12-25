export type SheetNumberFormat = 'auto' | 'number' | 'currency' | 'percent' | 'scientific' | 'text';
export type SheetAlign = 'left' | 'center' | 'right';

export interface SheetCellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  bg?: string;
  align?: SheetAlign;
  wrap?: boolean;
  fontSize?: number;
  fontFamily?: string;
  numFormat?: SheetNumberFormat;
  border?: boolean;
}

export interface SheetCell {
  raw: string; // user input (may start with '=')
  style?: SheetCellStyle;
}

export interface SheetTab {
  id: string;
  name: string;
  cells: Record<string, SheetCell>; // key: "A1"
  colWidths: Record<number, number>; // colIndex -> px
  rowCount: number;
  colCount: number;
  freezeFirstRow?: boolean;
  showGridlines?: boolean;
}

export interface SheetWorkbook {
  id: string;
  title: string;
  sheets: SheetTab[];
  activeSheetId: string;
  updatedAt: string;
}

export const SHEETS_STORAGE_KEY = 'wazzima_sheets_workbooks_v1';
export const SHEETS_JSON_SCHEMA = 'wazzima-sheets-json/v1';

export type CellValue = string | number | boolean | null;

export function makeSheetId(prefix = 'sh'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function colIndexToLabel(idx: number): string {
  let n = idx + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function colLabelToIndex(label: string): number {
  let n = 0;
  const up = label.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    n = n * 26 + (up.charCodeAt(i) - 64);
  }
  return n - 1;
}

export function cellKey(col: number, row: number): string {
  return `${colIndexToLabel(col)}${row + 1}`;
}

export function parseCellRef(ref: string): { col: number; row: number } | null {
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref.trim());
  if (!m) return null;
  const col = colLabelToIndex(m[1]);
  const row = parseInt(m[2], 10) - 1;
  if (col < 0 || row < 0) return null;
  return { col, row };
}

export function createEmptySheet(name = 'Planilha1', rowCount = 60, colCount = 26): SheetTab {
  return {
    id: makeSheetId('tab'),
    name,
    cells: {},
    colWidths: {},
    rowCount,
    colCount,
    freezeFirstRow: false,
    showGridlines: true,
  };
}

export function createBudgetTemplate(): SheetWorkbook {
  const s = createEmptySheet('Orçamento Mensal', 40, 12);
  s.freezeFirstRow = true;
  s.colWidths = { 0: 190, 1: 120, 2: 120, 3: 120, 4: 110, 5: 130 };
  const put = (key: string, raw: string, style?: SheetCellStyle) => {
    s.cells[key] = { raw, style };
  };
  const headerStyle: SheetCellStyle = { bold: true, bg: '#1e3a5f', color: '#ffffff', align: 'center', border: true };
  put('A1', 'Categoria', headerStyle);
  put('B1', 'Planejado', headerStyle);
  put('C1', 'Realizado', headerStyle);
  put('D1', 'Diferença', headerStyle);
  put('E1', '% Usado', headerStyle);
  put('F1', 'Status', headerStyle);

  const rows: [string, string, string][] = [
    ['Moradia / Aluguel', '2200', '2200'],
    ['Alimentação', '1200', '1085.5'],
    ['Transporte', '450', '512'],
    ['Energia & Água', '320', '289.4'],
    ['Internet & Telefone', '180', '179.9'],
    ['Saúde & Bem-estar', '400', '350'],
    ['Lazer & Cultura', '350', '420'],
    ['Reserva Financeira', '900', '900'],
  ];

  rows.forEach(([cat, plan, real], idx) => {
    const r = idx + 2;
    put(`A${r}`, cat, { border: true });
    put(`B${r}`, plan, { numFormat: 'currency', align: 'right', border: true });
    put(`C${r}`, real, { numFormat: 'currency', align: 'right', border: true });
    put(`D${r}`, `=B${r}-C${r}`, { numFormat: 'currency', align: 'right', border: true });
    put(`E${r}`, `=IF(B${r}=0,0,C${r}/B${r})`, { numFormat: 'percent', align: 'right', border: true });
    put(`F${r}`, `=IF(C${r}<=B${r},"Dentro","Acima")`, { align: 'center', border: true });
  });

  const totalStyle: SheetCellStyle = { bold: true, bg: '#e2e8f0', color: '#0f172a', border: true };
  put('A10', 'Total', totalStyle);
  put('B10', '=SUM(B2:B9)', { ...totalStyle, numFormat: 'currency', align: 'right' });
  put('C10', '=SUM(C2:C9)', { ...totalStyle, numFormat: 'currency', align: 'right' });
  put('D10', '=SUM(D2:D9)', { ...totalStyle, numFormat: 'currency', align: 'right' });
  put('E10', '=IF(B10=0,0,C10/B10)', { ...totalStyle, numFormat: 'percent', align: 'right' });
  put('F10', '=IF(C10<=B10,"No orçamento","Atenção")', { ...totalStyle, align: 'center' });

  put('A12', 'Média de gastos', { bold: true });
  put('B12', '=AVERAGE(C2:C9)', { numFormat: 'currency', align: 'right' });
  put('A13', 'Maior gasto', { bold: true });
  put('B13', '=MAX(C2:C9)', { numFormat: 'currency', align: 'right' });
  put('A14', 'Menor gasto', { bold: true });
  put('B14', '=MIN(C2:C9)', { numFormat: 'currency', align: 'right' });

  return {
    id: makeSheetId('wb'),
    title: 'Orçamento Mensal',
    sheets: [s],
    activeSheetId: s.id,
    updatedAt: new Date().toISOString(),
  };
}

export function createSalesTemplate(): SheetWorkbook {
  const s = createEmptySheet('Vendas', 40, 12);
  s.freezeFirstRow = true;
  s.colWidths = { 0: 160, 1: 120, 2: 90, 3: 120, 4: 130 };
  const h: SheetCellStyle = { bold: true, bg: '#065f46', color: '#ffffff', align: 'center', border: true };
  s.cells['A1'] = { raw: 'Produto', style: h };
  s.cells['B1'] = { raw: 'Região', style: h };
  s.cells['C1'] = { raw: 'Qtd', style: h };
  s.cells['D1'] = { raw: 'Preço Unit.', style: h };
  s.cells['E1'] = { raw: 'Receita', style: h };

  const data: [string, string, string, string][] = [
    ['Plano Básico', 'Sudeste', '42', '49.9'],
    ['Plano Pro', 'Sul', '28', '119.9'],
    ['Consultoria', 'Sudeste', '12', '450'],
    ['Plano Equipe', 'Nordeste', '19', '299'],
    ['Licença Anual', 'Centro-Oeste', '8', '890'],
    ['Treinamento', 'Norte', '15', '180'],
  ];
  data.forEach(([prod, reg, qty, price], i) => {
    const r = i + 2;
    s.cells[`A${r}`] = { raw: prod, style: { border: true } };
    s.cells[`B${r}`] = { raw: reg, style: { border: true, align: 'center' } };
    s.cells[`C${r}`] = { raw: qty, style: { border: true, align: 'right', numFormat: 'number' } };
    s.cells[`D${r}`] = { raw: price, style: { border: true, align: 'right', numFormat: 'currency' } };
    s.cells[`E${r}`] = { raw: `=C${r}*D${r}`, style: { border: true, align: 'right', numFormat: 'currency' } };
  });
  s.cells['A8'] = { raw: 'Total Geral', style: { bold: true, bg: '#d1fae5', border: true } };
  s.cells['C8'] = { raw: '=SUM(C2:C7)', style: { bold: true, bg: '#d1fae5', border: true, align: 'right' } };
  s.cells['E8'] = { raw: '=SUM(E2:E7)', style: { bold: true, bg: '#d1fae5', border: true, align: 'right', numFormat: 'currency' } };

  return {
    id: makeSheetId('wb'),
    title: 'Relatório de Vendas',
    sheets: [s],
    activeSheetId: s.id,
    updatedAt: new Date().toISOString(),
  };
}

export function createBlankWorkbook(title = 'Planilha sem título'): SheetWorkbook {
  const s = createEmptySheet('Planilha1', 60, 26);
  return {
    id: makeSheetId('wb'),
    title,
    sheets: [s],
    activeSheetId: s.id,
    updatedAt: new Date().toISOString(),
  };
}

function toNum(v: CellValue): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null || v === '') return 0;
  const normalized = String(v).trim().replace(/^R\$\s*/i, '').replace(',', '.');
  const n = Number(normalized);
  return Number.isFinite(n) ? n : NaN;
}

function isNumericStrict(v: CellValue): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const cleaned = v.trim().replace(',', '.');
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function compareValues(a: CellValue, b: CellValue): number {
  const an = isNumericStrict(a);
  const bn = isNumericStrict(b);
  if (an !== null && bn !== null) return an - bn;
  return String(a ?? '').localeCompare(String(b ?? ''), 'pt-BR', { sensitivity: 'base' });
}

function matchesCriterion(val: CellValue, criterion: CellValue): boolean {
  const critStr = String(criterion ?? '').trim();
  const m = /^(>=|<=|<>|>|<|=)(.*)$/.exec(critStr);
  if (m) {
    const op = m[1];
    const rhs = m[2].trim();
    const cmp = compareValues(val, rhs);
    if (op === '>=') return cmp >= 0;
    if (op === '<=') return cmp <= 0;
    if (op === '<>') return cmp !== 0;
    if (op === '>') return cmp > 0;
    if (op === '<') return cmp < 0;
    return cmp === 0;
  }
  return String(val ?? '').toLowerCase() === critStr.toLowerCase();
}

/** Expand "A1:B4" into list of CellValues */
function expandRangeValues(
  rangeRef: string,
  evalCell: (ref: string) => CellValue
): CellValue[] {
  const parts = rangeRef.split(':');
  if (parts.length !== 2) return [evalCell(rangeRef)];
  const a = parseCellRef(parts[0]);
  const b = parseCellRef(parts[1]);
  if (!a || !b) return [];
  const c0 = Math.min(a.col, b.col);
  const c1 = Math.max(a.col, b.col);
  const r0 = Math.min(a.row, b.row);
  const r1 = Math.max(a.row, b.row);
  const out: CellValue[] = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      out.push(evalCell(cellKey(c, r)));
    }
  }
  return out;
}

function expandRange2D(
  rangeRef: string,
  evalCell: (ref: string) => CellValue
): CellValue[][] {
  const parts = rangeRef.split(':');
  if (parts.length !== 2) return [[evalCell(rangeRef)]];
  const a = parseCellRef(parts[0]);
  const b = parseCellRef(parts[1]);
  if (!a || !b) return [];
  const c0 = Math.min(a.col, b.col);
  const c1 = Math.max(a.col, b.col);
  const r0 = Math.min(a.row, b.row);
  const r1 = Math.max(a.row, b.row);
  const rows: CellValue[][] = [];
  for (let r = r0; r <= r1; r++) {
    const row: CellValue[] = [];
    for (let c = c0; c <= c1; c++) {
      row.push(evalCell(cellKey(c, r)));
    }
    rows.push(row);
  }
  return rows;
}

/**
 * Evaluate an entire sheet into a map of cellKey -> CellValue with caching
 * and circular-reference detection. Safe parser (zero eval/new Function).
 */
export function evaluateSheet(sheet: SheetTab): Record<string, CellValue> {
  const cache: Record<string, CellValue> = {};
  const visiting = new Set<string>();

  const evalCell = (rawKey: string): CellValue => {
    const ref = parseCellRef(rawKey);
    const key = ref ? cellKey(ref.col, ref.row) : rawKey.toUpperCase();
    if (key in cache) return cache[key];
    if (visiting.has(key)) return '#REF!';

    const cell = sheet.cells[key];
    if (!cell || cell.raw === '') {
      cache[key] = '';
      return '';
    }
    const raw = cell.raw;
    if (!raw.startsWith('=')) {
      if (raw.toUpperCase() === 'TRUE' || raw.toUpperCase() === 'VERDADEIRO') {
        cache[key] = true;
        return true;
      }
      if (raw.toUpperCase() === 'FALSE' || raw.toUpperCase() === 'FALSO') {
        cache[key] = false;
        return false;
      }
      const num = isNumericStrict(raw);
      cache[key] = num !== null && !/^0\d+/.test(raw.trim()) ? num : raw;
      return cache[key];
    }

    visiting.add(key);
    try {
      const val = evalFormula(raw.slice(1), evalCell);
      cache[key] = val;
      return val;
    } catch {
      cache[key] = '#ERROR!';
      return '#ERROR!';
    } finally {
      visiting.delete(key);
    }
  };

  for (const k of Object.keys(sheet.cells)) {
    evalCell(k);
  }
  return cache;
}

type Tok =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'bool'; v: boolean }
  | { t: 'id'; v: string }
  | { t: 'ref'; v: string }
  | { t: 'range'; v: string }
  | { t: 'op'; v: string };

function tokenizeFormula(src: string): Tok[] {
  const tokens: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let s = '';
      i++;
      while (i < src.length) {
        if (src[i] === '"' && src[i + 1] === '"') {
          s += '"';
          i += 2;
        } else if (src[i] === '"') {
          i++;
          break;
        } else {
          s += src[i++];
        }
      }
      tokens.push({ t: 'str', v: s });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let num = '';
      while (i < src.length && /[0-9.]/.test(src[i])) num += src[i++];
      tokens.push({ t: 'num', v: Number(num) });
      continue;
    }
    if (/[A-Za-zÀ-ÿ_$]/.test(ch)) {
      let id = '';
      while (i < src.length && /[A-Za-zÀ-ÿ0-9_.$]/.test(src[i])) id += src[i++];
      // Check range A1:B5
      if (src[i] === ':' && /^\$?[A-Za-z]+\$?\d+$/.test(id)) {
        i++;
        let id2 = '';
        while (i < src.length && /[A-Za-z0-9_$]/.test(src[i])) id2 += src[i++];
        tokens.push({ t: 'range', v: `${id}:${id2}` });
        continue;
      }
      const up = id.toUpperCase();
      if (up === 'TRUE' || up === 'VERDADEIRO') tokens.push({ t: 'bool', v: true });
      else if (up === 'FALSE' || up === 'FALSO') tokens.push({ t: 'bool', v: false });
      else if (/^\$?[A-Za-z]+\$?\d+$/.test(id) && src[i] !== '(') {
        tokens.push({ t: 'ref', v: id });
      } else {
        tokens.push({ t: 'id', v: up });
      }
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === '<>' || two === '<=' || two === '>=') {
      tokens.push({ t: 'op', v: two });
      i += 2;
      continue;
    }
    if ('+-*/^%&()=,;<>'.includes(ch)) {
      tokens.push({ t: 'op', v: ch });
      i++;
      continue;
    }
    i++;
  }
  return tokens;
}

function evalFormula(src: string, evalCell: (ref: string) => CellValue): CellValue {
  const tokens = tokenizeFormula(src);
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const parseComparison = (): CellValue => {
    let left = parseConcat();
    while (peek()?.t === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes((peek() as { t: 'op'; v: string }).v)) {
      const op = (next() as { t: 'op'; v: string }).v;
      const right = parseConcat();
      const c = compareValues(left, right);
      if (op === '=') left = c === 0;
      else if (op === '<>') left = c !== 0;
      else if (op === '<') left = c < 0;
      else if (op === '>') left = c > 0;
      else if (op === '<=') left = c <= 0;
      else left = c >= 0;
    }
    return left;
  };

  const parseConcat = (): CellValue => {
    let left = parseAdd();
    while (peek()?.t === 'op' && (peek() as { t: 'op'; v: string }).v === '&') {
      next();
      const right = parseAdd();
      left = `${left ?? ''}${right ?? ''}`;
    }
    return left;
  };

  const parseAdd = (): CellValue => {
    let left = parseMul();
    while (peek()?.t === 'op' && ['+', '-'].includes((peek() as { t: 'op'; v: string }).v)) {
      const op = (next() as { t: 'op'; v: string }).v;
      const right = parseMul();
      const a = toNum(left);
      const b = toNum(right);
      if (Number.isNaN(a) || Number.isNaN(b)) return '#VALUE!';
      left = op === '+' ? a + b : a - b;
    }
    return left;
  };

  const parseMul = (): CellValue => {
    let left = parsePow();
    while (peek()?.t === 'op' && ['*', '/'].includes((peek() as { t: 'op'; v: string }).v)) {
      const op = (next() as { t: 'op'; v: string }).v;
      const right = parsePow();
      const a = toNum(left);
      const b = toNum(right);
      if (Number.isNaN(a) || Number.isNaN(b)) return '#VALUE!';
      if (op === '/') {
        if (b === 0) return '#DIV/0!';
        left = a / b;
      } else {
        left = a * b;
      }
    }
    return left;
  };

  const parsePow = (): CellValue => {
    let left = parseUnary();
    if (peek()?.t === 'op' && (peek() as { t: 'op'; v: string }).v === '^') {
      next();
      const right = parsePow();
      left = Math.pow(toNum(left), toNum(right));
    }
    return left;
  };

  const parseUnary = (): CellValue => {
    if (peek()?.t === 'op' && (peek() as { t: 'op'; v: string }).v === '-') {
      next();
      return -toNum(parseUnary());
    }
    if (peek()?.t === 'op' && (peek() as { t: 'op'; v: string }).v === '+') {
      next();
      return toNum(parseUnary());
    }
    let val = parsePrimary();
    if (peek()?.t === 'op' && (peek() as { t: 'op'; v: string }).v === '%') {
      next();
      val = toNum(val) / 100;
    }
    return val;
  };

  const parsePrimary = (): CellValue => {
    const tok = peek();
    if (!tok) return '';
    if (tok.t === 'num') { next(); return tok.v; }
    if (tok.t === 'str') { next(); return tok.v; }
    if (tok.t === 'bool') { next(); return tok.v; }
    if (tok.t === 'ref') { next(); return evalCell(tok.v); }
    if (tok.t === 'range') { next(); return evalCell(tok.v.split(':')[0]); }
    if (tok.t === 'op' && tok.v === '(') {
      next();
      const v = parseComparison();
      if (peek()?.t === 'op' && (peek() as { t: 'op'; v: string }).v === ')') next();
      return v;
    }
    if (tok.t === 'id') {
      next();
      const fn = tok.v;
      const rawArgs: { tokStart: number; isRange: boolean; rangeStr?: string; val?: CellValue }[] = [];
      if (peek()?.t === 'op' && (peek() as { t: 'op'; v: string }).v === '(') {
        next();
        while (peek() && !(peek()?.t === 'op' && (peek() as { t: 'op'; v: string }).v === ')')) {
          const startPos = pos;
          const p = peek();
          if (p?.t === 'range' && (tokens[pos + 1]?.t === 'op' && [',', ';', ')'].includes((tokens[pos + 1] as { t: 'op'; v: string }).v))) {
            next();
            rawArgs.push({ tokStart: startPos, isRange: true, rangeStr: p.v });
          } else {
            const val = parseComparison();
            rawArgs.push({ tokStart: startPos, isRange: false, val });
          }
          if (peek()?.t === 'op' && [',', ';'].includes((peek() as { t: 'op'; v: string }).v)) {
            next();
          } else {
            break;
          }
        }
        if (peek()?.t === 'op' && (peek() as { t: 'op'; v: string }).v === ')') next();
      }

      const flatVals = (): CellValue[] =>
        rawArgs.flatMap((a) => (a.isRange && a.rangeStr ? expandRangeValues(a.rangeStr, evalCell) : [a.val ?? '']));
      const flatNums = (): number[] =>
        flatVals()
          .map((v) => isNumericStrict(v))
          .filter((n): n is number => n !== null);
      const argVal = (idx: number): CellValue => rawArgs[idx]?.val ?? '';
      const argNum = (idx: number): number => toNum(argVal(idx));

      switch (fn) {
        case 'SUM':
        case 'SOMA':
          return flatNums().reduce((a, b) => a + b, 0);
        case 'AVERAGE':
        case 'MEDIA': {
          const ns = flatNums();
          return ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : '#DIV/0!';
        }
        case 'MIN':
        case 'MINIMO': {
          const ns = flatNums();
          return ns.length ? Math.min(...ns) : 0;
        }
        case 'MAX':
        case 'MAXIMO': {
          const ns = flatNums();
          return ns.length ? Math.max(...ns) : 0;
        }
        case 'COUNT':
        case 'CONT.NUM':
          return flatNums().length;
        case 'COUNTA':
        case 'CONT.VALORES':
          return flatVals().filter((v) => v !== '' && v !== null).length;
        case 'COUNTIF':
        case 'CONT.SE': {
          const rng = rawArgs[0]?.isRange && rawArgs[0].rangeStr
            ? expandRangeValues(rawArgs[0].rangeStr, evalCell)
            : [argVal(0)];
          const crit = argVal(1);
          return rng.filter((v) => matchesCriterion(v, crit)).length;
        }
        case 'SUMIF':
        case 'SOMASE': {
          const rng = rawArgs[0]?.isRange && rawArgs[0].rangeStr
            ? expandRangeValues(rawArgs[0].rangeStr, evalCell)
            : [argVal(0)];
          const crit = argVal(1);
          const sumRng = rawArgs[2]
            ? (rawArgs[2].isRange && rawArgs[2].rangeStr
                ? expandRangeValues(rawArgs[2].rangeStr, evalCell)
                : [argVal(2)])
            : rng;
          let sum = 0;
          rng.forEach((v, idx) => {
            if (matchesCriterion(v, crit)) {
              const n = isNumericStrict(sumRng[idx]);
              if (n !== null) sum += n;
            }
          });
          return sum;
        }
        case 'MEDIAN':
        case 'MED': {
          const ns = flatNums().sort((a, b) => a - b);
          if (!ns.length) return '#NUM!';
          const mid = Math.floor(ns.length / 2);
          return ns.length % 2 === 0 ? (ns[mid - 1] + ns[mid]) / 2 : ns[mid];
        }
        case 'STDEV':
        case 'DESVPAD': {
          const ns = flatNums();
          if (ns.length < 2) return '#DIV/0!';
          const mean = ns.reduce((a, b) => a + b, 0) / ns.length;
          const variance = ns.reduce((a, b) => a + (b - mean) ** 2, 0) / (ns.length - 1);
          return Math.sqrt(variance);
        }
        case 'IF':
        case 'SE': {
          const cond = Boolean(argVal(0));
          return cond ? argVal(1) : (rawArgs.length >= 3 ? argVal(2) : false);
        }
        case 'IFERROR':
        case 'SEERRO': {
          const v = argVal(0);
          return typeof v === 'string' && /^#[A-Z0-9/?!]+$/.test(v) ? argVal(1) : v;
        }
        case 'AND':
        case 'E':
          return flatVals().every((v) => Boolean(v));
        case 'OR':
        case 'OU':
          return flatVals().some((v) => Boolean(v));
        case 'NOT':
        case 'NAO':
          return !Boolean(argVal(0));
        case 'ROUND':
        case 'ARRED': {
          const d = rawArgs.length >= 2 ? Math.round(argNum(1)) : 0;
          const f = Math.pow(10, d);
          return Math.round(argNum(0) * f) / f;
        }
        case 'ABS': return Math.abs(argNum(0));
        case 'INT': return Math.floor(argNum(0));
        case 'MOD': return argNum(1) === 0 ? '#DIV/0!' : argNum(0) % argNum(1);
        case 'SQRT':
        case 'RAIZ': {
          const n = argNum(0);
          return n < 0 ? '#NUM!' : Math.sqrt(n);
        }
        case 'POWER':
        case 'POTENCIA':
          return Math.pow(argNum(0), argNum(1));
        case 'PI': return Math.PI;
        case 'CONCAT':
        case 'CONCATENAR':
          return flatVals().map((v) => String(v ?? '')).join('');
        case 'UPPER':
        case 'MAIUSCULA':
          return String(argVal(0) ?? '').toUpperCase();
        case 'LOWER':
        case 'MINUSCULA':
          return String(argVal(0) ?? '').toLowerCase();
        case 'TRIM':
        case 'ARRUMAR':
          return String(argVal(0) ?? '').trim().replace(/\s+/g, ' ');
        case 'LEN':
        case 'NUM.CARACT':
          return String(argVal(0) ?? '').length;
        case 'LEFT':
        case 'ESQUERDA':
          return String(argVal(0) ?? '').slice(0, rawArgs.length >= 2 ? argNum(1) : 1);
        case 'RIGHT':
        case 'DIREITA': {
          const s = String(argVal(0) ?? '');
          const n = rawArgs.length >= 2 ? argNum(1) : 1;
          return n <= 0 ? '' : s.slice(-n);
        }
        case 'TODAY':
        case 'HOJE':
          return new Date().toLocaleDateString('pt-BR');
        case 'NOW':
        case 'AGORA':
          return new Date().toLocaleString('pt-BR');
        case 'VLOOKUP':
        case 'PROCV': {
          const lookup = argVal(0);
          const tblRef = rawArgs[1]?.rangeStr;
          const colIdx = Math.round(argNum(2)) - 1;
          if (!tblRef || colIdx < 0) return '#REF!';
          const rows = expandRange2D(tblRef, evalCell);
          const found = rows.find(
            (r) => String(r[0] ?? '').toLowerCase() === String(lookup ?? '').toLowerCase()
          );
          if (!found || colIdx >= found.length) return '#N/A';
          return found[colIdx];
        }
        default:
          return '#NAME?';
      }
    }
    next();
    return '';
  };

  return parseComparison();
}

export function formatSheetValue(value: CellValue, format: SheetNumberFormat = 'auto'): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'VERDADEIRO' : 'FALSO';
  if (typeof value === 'string') return value;
  if (!Number.isFinite(value)) return '#NUM!';

  switch (format) {
    case 'currency':
      return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    case 'percent':
      return value.toLocaleString('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 2 });
    case 'number':
      return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    case 'scientific':
      return value.toExponential(3).replace('.', ',');
    case 'text':
      return String(value);
    default:
      if (Math.abs(value) >= 1e12) return value.toExponential(4).replace('.', ',');
      return Number.isInteger(value)
        ? value.toLocaleString('pt-BR')
        : value.toLocaleString('pt-BR', { maximumFractionDigits: 6 });
  }
}

/** Find tight bounding box of non-empty cells in a sheet */
export function getSheetBounds(sheet: SheetTab): { maxCol: number; maxRow: number; hasData: boolean } {
  let maxCol = -1;
  let maxRow = -1;
  for (const [k, cell] of Object.entries(sheet.cells)) {
    if (!cell || cell.raw === '') continue;
    const ref = parseCellRef(k);
    if (!ref) continue;
    if (ref.col > maxCol) maxCol = ref.col;
    if (ref.row > maxRow) maxRow = ref.row;
  }
  return { maxCol, maxRow, hasData: maxCol >= 0 && maxRow >= 0 };
}

/** Export active sheet as CSV (UTF-8 BOM compatible with Excel pt-BR) */
export function exportSheetToCsv(sheet: SheetTab, evaluated: Record<string, CellValue>): string {
  const { maxCol, maxRow, hasData } = getSheetBounds(sheet);
  if (!hasData) return '';
  const rows: string[] = [];
  for (let r = 0; r <= maxRow; r++) {
    const cols: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      const k = cellKey(c, r);
      const val = String(evaluated[k] ?? '');
      const escaped = /[",;\n\r]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;
      cols.push(escaped);
    }
    rows.push(cols.join(';'));
  }
  return `\uFEFF${rows.join('\r\n')}`;
}

/** Export active sheet as structured JSON (array of row objects using row 1 as keys) */
export function exportSheetToRecordsJson(sheet: SheetTab, evaluated: Record<string, CellValue>): string {
  const { maxCol, maxRow, hasData } = getSheetBounds(sheet);
  if (!hasData) return '[]';
  const headers: string[] = [];
  for (let c = 0; c <= maxCol; c++) {
    const rawH = String(evaluated[cellKey(c, 0)] ?? '').trim();
    headers.push(rawH || colIndexToLabel(c));
  }
  const records: Record<string, CellValue>[] = [];
  for (let r = 1; r <= maxRow; r++) {
    const rec: Record<string, CellValue> = {};
    let nonEmpty = false;
    for (let c = 0; c <= maxCol; c++) {
      const val = evaluated[cellKey(c, r)] ?? '';
      if (val !== '') nonEmpty = true;
      rec[headers[c]] = val;
    }
    if (nonEmpty) records.push(rec);
  }
  return JSON.stringify(records, null, 2);
}

/** Export active sheet as 2D matrix JSON */
export function exportSheetToMatrixJson(sheet: SheetTab, evaluated: Record<string, CellValue>): string {
  const { maxCol, maxRow, hasData } = getSheetBounds(sheet);
  if (!hasData) return '[]';
  const matrix: CellValue[][] = [];
  for (let r = 0; r <= maxRow; r++) {
    const row: CellValue[] = [];
    for (let c = 0; c <= maxCol; c++) {
      row.push(evaluated[cellKey(c, r)] ?? '');
    }
    matrix.push(row);
  }
  return JSON.stringify(matrix, null, 2);
}

/** Export entire workbook as JSON (preserves all tabs, formulas, styles, column widths) */
export function exportWorkbookToJson(wb: SheetWorkbook): string {
  return JSON.stringify(
    {
      schema: SHEETS_JSON_SCHEMA,
      exportedAt: new Date().toISOString(),
      workbook: wb,
    },
    null,
    2
  );
}

/** Export active sheet as Excel-compatible HTML .xls file */
export function exportSheetToExcelHtml(sheet: SheetTab, evaluated: Record<string, CellValue>): string {
  const { maxCol, maxRow } = getSheetBounds(sheet);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rows: string[] = [];
  for (let r = 0; r <= Math.max(0, maxRow); r++) {
    const tds: string[] = [];
    for (let c = 0; c <= Math.max(0, maxCol); c++) {
      const k = cellKey(c, r);
      const cell = sheet.cells[k];
      const st = cell?.style;
      const styles: string[] = [];
      if (st?.bold) styles.push('font-weight:bold');
      if (st?.italic) styles.push('font-style:italic');
      if (st?.color) styles.push(`color:${st.color}`);
      if (st?.bg) styles.push(`background:${st.bg}`);
      if (st?.align) styles.push(`text-align:${st.align}`);
      const disp = formatSheetValue(evaluated[k] ?? '', st?.numFormat);
      tds.push(`<td style="${styles.join(';')}">${esc(disp)}</td>`);
    }
    rows.push(`<tr>${tds.join('')}</tr>`);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><table border="1">${rows.join('')}</table></body></html>`;
}

/** Import JSON (full workbook, array of objects, or 2D array) into a Workbook or Sheet cells */
export function parseImportedJsonToWorkbook(rawText: string, fallbackTitle: string): SheetWorkbook {
  const parsed = JSON.parse(rawText) as unknown;
  // Case 1: Native full workbook export
  if (
    parsed &&
    typeof parsed === 'object' &&
    'schema' in parsed &&
    (parsed as { schema?: string }).schema === SHEETS_JSON_SCHEMA &&
    'workbook' in parsed
  ) {
    const wb = (parsed as { workbook: SheetWorkbook }).workbook;
    if (wb && Array.isArray(wb.sheets) && wb.sheets.length > 0) {
      return { ...wb, id: makeSheetId('wb'), updatedAt: new Date().toISOString() };
    }
  }
  // Case 2: Array of objects (records)
  if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object' && !Array.isArray(parsed[0]) && parsed[0] !== null) {
    const keys = Array.from(new Set(parsed.flatMap((row) => Object.keys(row as Record<string, unknown>))));
    const sheet = createEmptySheet(fallbackTitle.slice(0, 24) || 'Importado', Math.max(60, parsed.length + 10), Math.max(26, keys.length + 2));
    keys.forEach((k, c) => {
      sheet.cells[cellKey(c, 0)] = { raw: k, style: { bold: true, bg: '#1e3a5f', color: '#ffffff', border: true } };
    });
    parsed.forEach((row, rIdx) => {
      const obj = row as Record<string, unknown>;
      keys.forEach((k, c) => {
        const v = obj[k];
        if (v !== undefined && v !== null) {
          sheet.cells[cellKey(c, rIdx + 1)] = { raw: typeof v === 'object' ? JSON.stringify(v) : String(v) };
        }
      });
    });
    return {
      id: makeSheetId('wb'),
      title: fallbackTitle,
      sheets: [sheet],
      activeSheetId: sheet.id,
      updatedAt: new Date().toISOString(),
    };
  }
  // Case 3: 2D array
  if (Array.isArray(parsed) && parsed.every((r) => Array.isArray(r))) {
    const matrix = parsed as unknown[][];
    const maxCols = matrix.reduce((m, r) => Math.max(m, r.length), 1);
    const sheet = createEmptySheet('Importado', Math.max(60, matrix.length + 10), Math.max(26, maxCols + 2));
    matrix.forEach((row, rIdx) => {
      row.forEach((val, cIdx) => {
        if (val !== undefined && val !== null) {
          sheet.cells[cellKey(cIdx, rIdx)] = { raw: typeof val === 'object' ? JSON.stringify(val) : String(val) };
        }
      });
    });
    return {
      id: makeSheetId('wb'),
      title: fallbackTitle,
      sheets: [sheet],
      activeSheetId: sheet.id,
      updatedAt: new Date().toISOString(),
    };
  }
  throw new Error('Formato JSON não reconhecido. Use um workbook .sheets.json, uma lista de objetos ou uma matriz 2D.');
}

/** Parse CSV / TSV text into a Workbook */
export function parseCsvToWorkbook(rawText: string, title: string): SheetWorkbook {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) return createBlankWorkbook(title);
  const first = lines[0];
  const sep = first.includes('\t') ? '\t' : first.split(';').length >= first.split(',').length ? ';' : ',';
  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === sep && !inQuotes) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };
  const matrix = lines.map(parseLine);
  const maxCols = matrix.reduce((m, r) => Math.max(m, r.length), 1);
  const sheet = createEmptySheet('Importado', Math.max(60, matrix.length + 10), Math.max(26, maxCols + 2));
  matrix.forEach((row, r) => {
    row.forEach((val, c) => {
      if (val !== '') {
        sheet.cells[cellKey(c, r)] = { raw: val };
      }
    });
  });
  return {
    id: makeSheetId('wb'),
    title,
    sheets: [sheet],
    activeSheetId: sheet.id,
    updatedAt: new Date().toISOString(),
  };
}

export function triggerFileDownload(content: string, fileName: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
