export interface MathPreset {
  id: string;
  name: string;
  category: string;
  formula: string;
  description: string;
}

export interface SavedFormula {
  id: string;
  title: string;
  formula: string;
  color: string;
  fontSize: number;
  displayMode: 'block' | 'inline';
  updatedAt: string;
}

/**
 * Pure AST node rendered strictly as React MathML elements (no dangerouslySetInnerHTML, no eval).
 */
export type MathAstNode =
  | { type: 'row'; children: MathAstNode[] }
  | { type: 'ident'; value: string }
  | { type: 'number'; value: string }
  | { type: 'op'; value: string }
  | { type: 'text'; value: string }
  | { type: 'frac'; num: MathAstNode; den: MathAstNode }
  | { type: 'sqrt'; inner: MathAstNode }
  | { type: 'root'; index: MathAstNode; inner: MathAstNode }
  | { type: 'sup'; base: MathAstNode; exp: MathAstNode }
  | { type: 'sub'; base: MathAstNode; sub: MathAstNode }
  | { type: 'subsup'; base: MathAstNode; sub: MathAstNode; sup: MathAstNode }
  | { type: 'over'; base: MathAstNode; accent: string }
  | { type: 'fence'; open: string; close: string; inner: MathAstNode }
  | { type: 'matrix'; rows: MathAstNode[][] }
  | { type: 'underover'; op: string; lower?: MathAstNode; upper?: MathAstNode };

export const MATH_STORAGE_KEY = 'wazzima_math_studio_v1';

const GREEK_MAP: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ',
  eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ',
  nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
  upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Alpha: 'Α', Beta: 'Β', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ',
  Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  infty: '∞', partial: '∂', nabla: '∇', forall: '∀', exists: '∃',
  emptyset: '∅', in: '∈', notin: '∉', subset: '⊂', cup: '∪', cap: '∩',
  RR: 'ℝ', NN: 'ℕ', ZZ: 'ℤ', QQ: 'ℚ', CC: 'ℂ',
  pm: '±', mp: '∓', times: '×', cdot: '·', div: '÷',
  neq: '≠', leq: '≤', geq: '≥', approx: '≈', equiv: '≡', prop: '∝',
  rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftrightarrow: '⇔',
  ldots: '…', dots: '…',
};

const BIG_OPS: Record<string, string> = {
  sum: '∑',
  prod: '∏',
  int: '∫',
  iint: '∬',
  iiint: '∭',
  oint: '∮',
  lim: 'lim',
};

export const MATH_PRESETS: MathPreset[] = [
  { id: 'bhaskara', name: 'Bhaskara', category: 'Álgebra', formula: 'x = {-b pm sqrt {b^2 - 4 a c}} over {2 a}', description: 'Raízes da equação quadrática' },
  { id: 'euler', name: 'Identidade de Euler', category: 'Análise', formula: 'e^{i pi} + 1 = 0', description: 'Relação fundamental da matemática' },
  { id: 'basel', name: 'Problema de Basileia', category: 'Séries', formula: 'sum from {n = 1} to infty {1 over n^2} = {pi^2 over 6}', description: 'Soma dos inversos quadrados' },
  { id: 'gaussian', name: 'Integral Gaussiana', category: 'Cálculo', formula: 'int from {-infty} to {+infty} e^{-x^2} dx = sqrt pi', description: 'Área sob a curva gaussiana' },
  { id: 'deriv', name: 'Definição de Derivada', category: 'Cálculo', formula: 'f\'(x) = lim from {h rightarrow 0} {{f(x + h) - f(x)} over h}', description: 'Limite do quociente incremental' },
  { id: 'energy', name: 'Energia Relativística', category: 'Física', formula: 'E^2 = (p c)^2 + (m c^2)^2', description: 'Equação completa de Einstein' },
  { id: 'cosines', name: 'Lei dos Cossenos', category: 'Geometria', formula: 'c^2 = a^2 + b^2 - 2 a b cos(theta)', description: 'Relação em triângulos quaisquer' },
  { id: 'bayes', name: 'Teorema de Bayes', category: 'Estatística', formula: 'P(A|B) = {P(B|A) P(A)} over P(B)', description: 'Probabilidade condicional' },
  { id: 'matrix', name: 'Matriz 2×2', category: 'Álgebra Linear', formula: 'A = left [ matrix { a # b ## c # d } right ]', description: 'Representação matricial' },
  { id: 'binom', name: 'Binômio de Newton', category: 'Combinatória', formula: '(a + b)^n = sum from {k = 0} to n binom {n} {k} a^{n-k} b^k', description: 'Expansão binomial' },
];

export const MATH_PALETTE: Array<{ group: string; items: Array<{ label: string; snippet: string }> }> = [
  {
    group: 'Estruturas',
    items: [
      { label: 'a/b', snippet: '{a} over {b}' },
      { label: '√x', snippet: 'sqrt {x}' },
      { label: 'ⁿ√x', snippet: 'nroot {n} {x}' },
      { label: 'xⁿ', snippet: 'x^{n}' },
      { label: 'xᵢ', snippet: 'x_{i}' },
      { label: 'C(n,k)', snippet: 'binom {n} {k}' },
      { label: '[M]', snippet: 'left [ matrix { a # b ## c # d } right ]' },
      { label: '(…)', snippet: 'left ( x right )' },
    ],
  },
  {
    group: 'Cálculo',
    items: [
      { label: '∑', snippet: 'sum from {i = 1} to {n} x_{i}' },
      { label: '∏', snippet: 'prod from {k = 1} to {n} a_{k}' },
      { label: '∫', snippet: 'int from {a} to {b} f(x) dx' },
      { label: '∬', snippet: 'iint f(x,y)' },
      { label: 'lim', snippet: 'lim from {x rightarrow 0}' },
      { label: '∂', snippet: 'partial' },
      { label: '∇', snippet: 'nabla' },
      { label: '∞', snippet: 'infty' },
    ],
  },
  {
    group: 'Gregas',
    items: [
      { label: 'α', snippet: 'alpha' },
      { label: 'β', snippet: 'beta' },
      { label: 'γ', snippet: 'gamma' },
      { label: 'δ', snippet: 'delta' },
      { label: 'Δ', snippet: 'Delta' },
      { label: 'θ', snippet: 'theta' },
      { label: 'λ', snippet: 'lambda' },
      { label: 'π', snippet: 'pi' },
      { label: 'σ', snippet: 'sigma' },
      { label: 'Σ', snippet: 'Sigma' },
      { label: 'φ', snippet: 'phi' },
      { label: 'Ω', snippet: 'Omega' },
    ],
  },
  {
    group: 'Operadores / Conjuntos',
    items: [
      { label: '±', snippet: 'pm' },
      { label: '×', snippet: 'times' },
      { label: '≠', snippet: 'neq' },
      { label: '≤', snippet: 'leq' },
      { label: '≥', snippet: 'geq' },
      { label: '≈', snippet: 'approx' },
      { label: '→', snippet: 'rightarrow' },
      { label: '⇒', snippet: 'Rightarrow' },
      { label: '∈', snippet: 'in' },
      { label: 'ℝ', snippet: 'RR' },
      { label: '∀', snippet: 'forall' },
      { label: 'vec', snippet: 'vec {v}' },
    ],
  },
];

function tokenize(src: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"') j++;
      tokens.push(src.slice(i, Math.min(src.length, j + 1)));
      i = j + 1;
      continue;
    }
    if (ch === '#' && src[i + 1] === '#') {
      tokens.push('##');
      i += 2;
      continue;
    }
    if ('{}[]()^_#+=-*/<>|!,.:;\''.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      tokens.push(src.slice(i, j));
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let j = i;
      while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
      tokens.push(src.slice(i, j));
      i = j;
      continue;
    }
    tokens.push(ch);
    i++;
  }
  return tokens;
}

class StarMathParser {
  private tokens: string[];
  private pos = 0;

  constructor(src: string) {
    this.tokens = tokenize(src);
  }

  private peek(): string | undefined {
    return this.tokens[this.pos];
  }

  private next(): string | undefined {
    return this.tokens[this.pos++];
  }

  parse(): MathAstNode {
    const node = this.parseSequence();
    return node;
  }

  private parseSequence(stopTokens: string[] = []): MathAstNode {
    const items: MathAstNode[] = [];
    while (this.pos < this.tokens.length) {
      const tok = this.peek();
      if (!tok || stopTokens.includes(tok)) break;
      const expr = this.parsePostfix();
      if (this.peek() === 'over') {
        this.next();
        const den = this.parsePostfix();
        items.push({ type: 'frac', num: expr, den });
      } else {
        items.push(expr);
      }
    }
    if (items.length === 1) return items[0];
    return { type: 'row', children: items };
  }

  private parsePostfix(): MathAstNode {
    let base = this.parsePrimary();
    let sub: MathAstNode | undefined;
    let sup: MathAstNode | undefined;
    while (this.peek() === '^' || this.peek() === '_') {
      const op = this.next();
      const arg = this.parsePrimary();
      if (op === '^') sup = arg;
      else sub = arg;
    }
    if (sub && sup) {
      if (base.type === 'underover') {
        return { ...base, lower: sub, upper: sup };
      }
      return { type: 'subsup', base, sub, sup };
    }
    if (sup) {
      if (base.type === 'underover') return { ...base, upper: sup };
      return { type: 'sup', base, exp: sup };
    }
    if (sub) {
      if (base.type === 'underover') return { ...base, lower: sub };
      return { type: 'sub', base, sub };
    }
    return base;
  }

  private parsePrimary(): MathAstNode {
    const tok = this.next();
    if (!tok) return { type: 'ident', value: '' };

    if (tok === '{') {
      const inner = this.parseSequence(['}']);
      if (this.peek() === '}') this.next();
      return inner;
    }

    if (tok.startsWith('"') && tok.endsWith('"')) {
      return { type: 'text', value: tok.slice(1, -1) };
    }

    if (tok === 'text') {
      const next = this.peek();
      if (next && next.startsWith('"')) {
        return { type: 'text', value: (this.next() || '').slice(1, -1) };
      }
      return { type: 'text', value: '' };
    }

    if (tok === 'sqrt') {
      return { type: 'sqrt', inner: this.parsePrimary() };
    }

    if (tok === 'nroot') {
      const index = this.parsePrimary();
      const inner = this.parsePrimary();
      return { type: 'root', index, inner };
    }

    if (tok === 'binom') {
      const num = this.parsePrimary();
      const den = this.parsePrimary();
      return {
        type: 'fence',
        open: '(',
        close: ')',
        inner: { type: 'frac', num, den },
      };
    }

    if (tok === 'vec') return { type: 'over', base: this.parsePrimary(), accent: '→' };
    if (tok === 'hat') return { type: 'over', base: this.parsePrimary(), accent: '^' };
    if (tok === 'bar') return { type: 'over', base: this.parsePrimary(), accent: '¯' };

    if (tok === 'left') {
      const openTok = this.next() || '(';
      const open = openTok === 'none' ? '' : openTok;
      const inner = this.parseSequence(['right']);
      let close = '';
      if (this.peek() === 'right') {
        this.next();
        const closeTok = this.next() || ')';
        close = closeTok === 'none' ? '' : closeTok;
      }
      return { type: 'fence', open, close, inner };
    }

    if (tok === 'matrix') {
      if (this.peek() === '{') this.next();
      const rows: MathAstNode[][] = [[]];
      while (this.pos < this.tokens.length && this.peek() !== '}') {
        const cell = this.parseSequence(['#', '##', '}']);
        rows[rows.length - 1].push(cell);
        if (this.peek() === '#') {
          this.next();
        } else if (this.peek() === '##') {
          this.next();
          rows.push([]);
        }
      }
      if (this.peek() === '}') this.next();
      return { type: 'matrix', rows };
    }

    if (tok in BIG_OPS) {
      let lower: MathAstNode | undefined;
      let upper: MathAstNode | undefined;
      while (this.peek() === 'from' || this.peek() === 'to') {
        const kw = this.next();
        const arg = this.parsePrimary();
        if (kw === 'from') lower = arg;
        else upper = arg;
      }
      return { type: 'underover', op: BIG_OPS[tok], lower, upper };
    }

    if (tok in GREEK_MAP) {
      const sym = GREEK_MAP[tok];
      if (/^[a-zA-Zα-ωΑ-Ωℝℕℤℚℂ∞∂]/.test(sym)) {
        return { type: 'ident', value: sym };
      }
      return { type: 'op', value: sym };
    }

    if (/^[0-9]+(\.[0-9]+)?$/.test(tok)) {
      return { type: 'number', value: tok };
    }

    if (/^[+\-*/=<>|(),.:;!']$/.test(tok)) {
      return { type: 'op', value: tok === '-' ? '−' : tok };
    }

    return { type: 'ident', value: tok };
  }
}

export function parseStarMath(src: string): MathAstNode {
  return new StarMathParser(src.trim()).parse();
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function astToMathMlString(node: MathAstNode): string {
  switch (node.type) {
    case 'row':
      return `<mrow>${node.children.map(astToMathMlString).join('')}</mrow>`;
    case 'ident':
      return `<mi>${escapeXml(node.value)}</mi>`;
    case 'number':
      return `<mn>${escapeXml(node.value)}</mn>`;
    case 'op':
      return `<mo>${escapeXml(node.value)}</mo>`;
    case 'text':
      return `<mtext>${escapeXml(node.value)}</mtext>`;
    case 'frac':
      return `<mfrac>${astToMathMlString(node.num)}${astToMathMlString(node.den)}</mfrac>`;
    case 'sqrt':
      return `<msqrt>${astToMathMlString(node.inner)}</msqrt>`;
    case 'root':
      return `<mroot>${astToMathMlString(node.inner)}${astToMathMlString(node.index)}</mroot>`;
    case 'sup':
      return `<msup>${astToMathMlString(node.base)}${astToMathMlString(node.exp)}</msup>`;
    case 'sub':
      return `<msub>${astToMathMlString(node.base)}${astToMathMlString(node.sub)}</msub>`;
    case 'subsup':
      return `<msubsup>${astToMathMlString(node.base)}${astToMathMlString(node.sub)}${astToMathMlString(node.sup)}</msubsup>`;
    case 'over':
      return `<mover accent="true">${astToMathMlString(node.base)}<mo>${escapeXml(node.accent)}</mo></mover>`;
    case 'fence':
      return `<mrow><mo>${escapeXml(node.open)}</mo>${astToMathMlString(node.inner)}<mo>${escapeXml(node.close)}</mo></mrow>`;
    case 'matrix':
      return `<mtable>${node.rows
        .map((r) => `<mtr>${r.map((c) => `<mtd>${astToMathMlString(c)}</mtd>`).join('')}</mtr>`)
        .join('')}</mtable>`;
    case 'underover':
      if (node.lower && node.upper) {
        return `<munderover><mo>${escapeXml(node.op)}</mo>${astToMathMlString(node.lower)}${astToMathMlString(node.upper)}</munderover>`;
      }
      if (node.lower) return `<munder><mo>${escapeXml(node.op)}</mo>${astToMathMlString(node.lower)}</munder>`;
      if (node.upper) return `<mover><mo>${escapeXml(node.op)}</mo>${astToMathMlString(node.upper)}</mover>`;
      return `<mo>${escapeXml(node.op)}</mo>`;
  }
}

export function starMathToLatexHint(src: string): string {
  return src
    .replace(/\bsqrt\s*\{([^}]+)\}/g, '\\sqrt{$1}')
    .replace(/\bover\b/g, '\\over')
    .replace(/\b(alpha|beta|gamma|delta|epsilon|theta|lambda|mu|pi|sigma|phi|omega|Delta|Sigma|Omega|infty|partial|nabla|pm|times|cdot|neq|leq|geq|approx|rightarrow|Rightarrow|in|sum|prod|int|lim)\b/g, '\\$1');
}

export function makeMathId(): string {
  return `fml-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadStoredFormulas(): SavedFormula[] {
  try {
    const raw = window.localStorage.getItem(MATH_STORAGE_KEY);
    if (!raw) {
      return MATH_PRESETS.slice(0, 3).map((p) => ({
        id: makeMathId(),
        title: p.name,
        formula: p.formula,
        color: '#0f172a',
        fontSize: 28,
        displayMode: 'block',
        updatedAt: new Date().toISOString(),
      }));
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SavedFormula[]) : [];
  } catch {
    return [];
  }
}

export function saveStoredFormulas(items: SavedFormula[]): void {
  try {
    window.localStorage.setItem(MATH_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function safeName(title: string, ext: string): string {
  return `${title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '') || 'formula'}.${ext}`;
}

export function exportFormulaAsMathMl(title: string, formula: string): void {
  const ast = parseStarMath(formula);
  const mml = `<?xml version="1.0" encoding="UTF-8"?>\n<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">\n  ${astToMathMlString(ast)}\n</math>\n`;
  downloadBlob(new Blob([mml], { type: 'application/mathml+xml;charset=utf-8' }), safeName(title, 'mml'));
}

export function exportFormulaAsFodf(title: string, formula: string): void {
  const ast = parseStarMath(formula);
  const fodf = `<?xml version="1.0" encoding="UTF-8"?>
<office:document
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"
  office:version="1.3"
  office:mimetype="application/vnd.oasis.opendocument.formula">
  <office:meta>
    <dc:title>${escapeXml(title)}</dc:title>
    <meta:generator>WazzimaGiygg Math (LibreOffice FODF)</meta:generator>
  </office:meta>
  <office:body>
    <office:formula>
      <math xmlns="http://www.w3.org/1998/Math/MathML" display="block">
        ${astToMathMlString(ast)}
        <annotation encoding="StarMath 5.0">${escapeXml(formula)}</annotation>
      </math>
    </office:formula>
  </office:body>
</office:document>`;
  downloadBlob(new Blob([fodf], { type: 'application/vnd.oasis.opendocument.formula;charset=utf-8' }), safeName(title, 'fodf'));
}

export function exportFormulaAsJson(item: SavedFormula): void {
  downloadBlob(
    new Blob([JSON.stringify({ schema: 'wazzima-math-json/v1', item }, null, 2)], { type: 'application/json;charset=utf-8' }),
    safeName(item.title, 'json')
  );
}
