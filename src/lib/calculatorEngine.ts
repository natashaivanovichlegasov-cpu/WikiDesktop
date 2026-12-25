export type CalcMode =
  | 'standard'
  | 'scientific'
  | 'programmer'
  | 'date'
  | 'volume'
  | 'length'
  | 'weight'
  | 'temperature'
  | 'energy'
  | 'area'
  | 'speed'
  | 'time'
  | 'power'
  | 'data'
  | 'pressure'
  | 'angle'
  | 'currency';

export type AngleUnit = 'DEG' | 'RAD' | 'GRAD';
export type ProgBase = 16 | 10 | 8 | 2;
export type WordSize = 64 | 32 | 16 | 8;

export interface CalcHistoryItem {
  id: string;
  mode: CalcMode;
  expression: string;
  result: string;
  timestamp: number;
}

export interface CalcMemoryItem {
  id: string;
  value: number;
}

export interface UnitOption {
  id: string;
  label: string;
  symbol: string;
  toBase: number; // multiplicative factor to category base unit
}

export interface ConverterCategoryDef {
  id: Exclude<CalcMode, 'standard' | 'scientific' | 'programmer' | 'date'>;
  label: string;
  units: UnitOption[];
  defaultFrom: string;
  defaultTo: string;
  note?: string;
}

export const MODE_GROUPS: {
  title: string;
  items: { id: CalcMode; label: string }[];
}[] = [
  {
    title: 'Calculadora',
    items: [
      { id: 'standard', label: 'Padrão' },
      { id: 'scientific', label: 'Científica' },
      { id: 'programmer', label: 'Programador' },
      { id: 'date', label: 'Cálculo de data' },
    ],
  },
  {
    title: 'Conversor',
    items: [
      { id: 'currency', label: 'Moeda' },
      { id: 'volume', label: 'Volume' },
      { id: 'length', label: 'Comprimento' },
      { id: 'weight', label: 'Peso e massa' },
      { id: 'temperature', label: 'Temperatura' },
      { id: 'energy', label: 'Energia' },
      { id: 'area', label: 'Área' },
      { id: 'speed', label: 'Velocidade' },
      { id: 'time', label: 'Tempo' },
      { id: 'power', label: 'Potência' },
      { id: 'data', label: 'Dados' },
      { id: 'pressure', label: 'Pressão' },
      { id: 'angle', label: 'Ângulo' },
    ],
  },
];

export const CONVERTER_CATEGORIES: Record<
  Exclude<CalcMode, 'standard' | 'scientific' | 'programmer' | 'date'>,
  ConverterCategoryDef
> = {
  currency: {
    id: 'currency',
    label: 'Moeda',
    defaultFrom: 'USD',
    defaultTo: 'BRL',
    note: 'Taxas de referência offline (não conectadas a cotação em tempo real).',
    units: [
      { id: 'BRL', label: 'Real Brasileiro', symbol: 'R$', toBase: 1 },
      { id: 'USD', label: 'Dólar Americano', symbol: 'US$', toBase: 5.5 },
      { id: 'EUR', label: 'Euro', symbol: '€', toBase: 6.0 },
      { id: 'GBP', label: 'Libra Esterlina', symbol: '£', toBase: 7.0 },
      { id: 'JPY', label: 'Iene Japonês', symbol: '¥', toBase: 0.036 },
      { id: 'CAD', label: 'Dólar Canadense', symbol: 'C$', toBase: 4.0 },
      { id: 'CHF', label: 'Franco Suíço', symbol: 'CHF', toBase: 6.3 },
      { id: 'ARS', label: 'Peso Argentino', symbol: 'AR$', toBase: 0.0055 },
      { id: 'MXN', label: 'Peso Mexicano', symbol: 'MX$', toBase: 0.28 },
      { id: 'CNY', label: 'Yuan Chinês', symbol: 'CN¥', toBase: 0.76 },
    ],
  },
  volume: {
    id: 'volume',
    label: 'Volume',
    defaultFrom: 'l',
    defaultTo: 'ml',
    units: [
      { id: 'ml', label: 'Mililitros', symbol: 'mL', toBase: 0.001 },
      { id: 'l', label: 'Litros', symbol: 'L', toBase: 1 },
      { id: 'm3', label: 'Metros cúbicos', symbol: 'm³', toBase: 1000 },
      { id: 'cm3', label: 'Centímetros cúbicos', symbol: 'cm³', toBase: 0.001 },
      { id: 'tsp', label: 'Colheres de chá', symbol: 'col. chá', toBase: 0.00492892 },
      { id: 'tbsp', label: 'Colheres de sopa', symbol: 'col. sopa', toBase: 0.0147868 },
      { id: 'cup', label: 'Xícaras (EUA)', symbol: 'xíc.', toBase: 0.236588 },
      { id: 'floz', label: 'Onças fluidas (EUA)', symbol: 'fl oz', toBase: 0.0295735 },
      { id: 'gal', label: 'Galões (EUA)', symbol: 'gal', toBase: 3.78541 },
    ],
  },
  length: {
    id: 'length',
    label: 'Comprimento',
    defaultFrom: 'm',
    defaultTo: 'cm',
    units: [
      { id: 'mm', label: 'Milímetros', symbol: 'mm', toBase: 0.001 },
      { id: 'cm', label: 'Centímetros', symbol: 'cm', toBase: 0.01 },
      { id: 'm', label: 'Metros', symbol: 'm', toBase: 1 },
      { id: 'km', label: 'Quilômetros', symbol: 'km', toBase: 1000 },
      { id: 'in', label: 'Polegadas', symbol: 'in', toBase: 0.0254 },
      { id: 'ft', label: 'Pés', symbol: 'ft', toBase: 0.3048 },
      { id: 'yd', label: 'Jardas', symbol: 'yd', toBase: 0.9144 },
      { id: 'mi', label: 'Milhas', symbol: 'mi', toBase: 1609.344 },
      { id: 'nmi', label: 'Milhas náuticas', symbol: 'nmi', toBase: 1852 },
    ],
  },
  weight: {
    id: 'weight',
    label: 'Peso e massa',
    defaultFrom: 'kg',
    defaultTo: 'lb',
    units: [
      { id: 'mg', label: 'Miligramas', symbol: 'mg', toBase: 0.000001 },
      { id: 'g', label: 'Gramas', symbol: 'g', toBase: 0.001 },
      { id: 'kg', label: 'Quilogramas', symbol: 'kg', toBase: 1 },
      { id: 't', label: 'Toneladas métricas', symbol: 't', toBase: 1000 },
      { id: 'oz', label: 'Onças', symbol: 'oz', toBase: 0.028349523125 },
      { id: 'lb', label: 'Libras', symbol: 'lb', toBase: 0.45359237 },
      { id: 'st', label: 'Stones', symbol: 'st', toBase: 6.35029318 },
    ],
  },
  temperature: {
    id: 'temperature',
    label: 'Temperatura',
    defaultFrom: 'C',
    defaultTo: 'F',
    units: [
      { id: 'C', label: 'Celsius', symbol: '°C', toBase: 1 },
      { id: 'F', label: 'Fahrenheit', symbol: '°F', toBase: 1 },
      { id: 'K', label: 'Kelvin', symbol: 'K', toBase: 1 },
    ],
  },
  energy: {
    id: 'energy',
    label: 'Energia',
    defaultFrom: 'kcal',
    defaultTo: 'kJ',
    units: [
      { id: 'J', label: 'Joules', symbol: 'J', toBase: 1 },
      { id: 'kJ', label: 'Quilojoules', symbol: 'kJ', toBase: 1000 },
      { id: 'cal', label: 'Calorias térmicas', symbol: 'cal', toBase: 4.184 },
      { id: 'kcal', label: 'Quilocalorias', symbol: 'kcal', toBase: 4184 },
      { id: 'Wh', label: 'Watt-hora', symbol: 'Wh', toBase: 3600 },
      { id: 'kWh', label: 'Quilowatt-hora', symbol: 'kWh', toBase: 3600000 },
      { id: 'BTU', label: 'BTU', symbol: 'BTU', toBase: 1055.05585 },
    ],
  },
  area: {
    id: 'area',
    label: 'Área',
    defaultFrom: 'm2',
    defaultTo: 'ha',
    units: [
      { id: 'mm2', label: 'Milímetros quadrados', symbol: 'mm²', toBase: 0.000001 },
      { id: 'cm2', label: 'Centímetros quadrados', symbol: 'cm²', toBase: 0.0001 },
      { id: 'm2', label: 'Metros quadrados', symbol: 'm²', toBase: 1 },
      { id: 'ha', label: 'Hectares', symbol: 'ha', toBase: 10000 },
      { id: 'km2', label: 'Quilômetros quadrados', symbol: 'km²', toBase: 1000000 },
      { id: 'ft2', label: 'Pés quadrados', symbol: 'ft²', toBase: 0.09290304 },
      { id: 'ac', label: 'Acres', symbol: 'ac', toBase: 4046.8564224 },
    ],
  },
  speed: {
    id: 'speed',
    label: 'Velocidade',
    defaultFrom: 'kmh',
    defaultTo: 'ms',
    units: [
      { id: 'ms', label: 'Metros por segundo', symbol: 'm/s', toBase: 1 },
      { id: 'kmh', label: 'Quilômetros por hora', symbol: 'km/h', toBase: 1 / 3.6 },
      { id: 'mph', label: 'Milhas por hora', symbol: 'mph', toBase: 0.44704 },
      { id: 'kt', label: 'Nós', symbol: 'kt', toBase: 0.51444444 },
      { id: 'mach', label: 'Mach (nível do mar)', symbol: 'Ma', toBase: 340.29 },
    ],
  },
  time: {
    id: 'time',
    label: 'Tempo',
    defaultFrom: 'h',
    defaultTo: 'min',
    units: [
      { id: 'ms', label: 'Milissegundos', symbol: 'ms', toBase: 0.001 },
      { id: 's', label: 'Segundos', symbol: 's', toBase: 1 },
      { id: 'min', label: 'Minutos', symbol: 'min', toBase: 60 },
      { id: 'h', label: 'Horas', symbol: 'h', toBase: 3600 },
      { id: 'd', label: 'Dias', symbol: 'd', toBase: 86400 },
      { id: 'wk', label: 'Semanas', symbol: 'sem', toBase: 604800 },
      { id: 'yr', label: 'Anos (365d)', symbol: 'ano', toBase: 31536000 },
    ],
  },
  power: {
    id: 'power',
    label: 'Potência',
    defaultFrom: 'W',
    defaultTo: 'hp',
    units: [
      { id: 'W', label: 'Watts', symbol: 'W', toBase: 1 },
      { id: 'kW', label: 'Quilowatts', symbol: 'kW', toBase: 1000 },
      { id: 'MW', label: 'Megawatts', symbol: 'MW', toBase: 1000000 },
      { id: 'hp', label: 'Cavalos-vapor (HP)', symbol: 'HP', toBase: 745.699872 },
      { id: 'cv', label: 'Cavalos (CV métrico)', symbol: 'CV', toBase: 735.49875 },
    ],
  },
  data: {
    id: 'data',
    label: 'Dados',
    defaultFrom: 'GB',
    defaultTo: 'MB',
    units: [
      { id: 'b', label: 'Bits', symbol: 'b', toBase: 0.125 },
      { id: 'B', label: 'Bytes', symbol: 'B', toBase: 1 },
      { id: 'KB', label: 'Quilobytes (1000)', symbol: 'KB', toBase: 1000 },
      { id: 'KiB', label: 'Kibibytes (1024)', symbol: 'KiB', toBase: 1024 },
      { id: 'MB', label: 'Megabytes (1000)', symbol: 'MB', toBase: 1e6 },
      { id: 'MiB', label: 'Mebibytes (1024)', symbol: 'MiB', toBase: 1024 ** 2 },
      { id: 'GB', label: 'Gigabytes (1000)', symbol: 'GB', toBase: 1e9 },
      { id: 'GiB', label: 'Gibibytes (1024)', symbol: 'GiB', toBase: 1024 ** 3 },
      { id: 'TB', label: 'Terabytes (1000)', symbol: 'TB', toBase: 1e12 },
      { id: 'TiB', label: 'Tebibytes (1024)', symbol: 'TiB', toBase: 1024 ** 4 },
    ],
  },
  pressure: {
    id: 'pressure',
    label: 'Pressão',
    defaultFrom: 'bar',
    defaultTo: 'psi',
    units: [
      { id: 'Pa', label: 'Pascal', symbol: 'Pa', toBase: 1 },
      { id: 'kPa', label: 'Quilopascal', symbol: 'kPa', toBase: 1000 },
      { id: 'bar', label: 'Bar', symbol: 'bar', toBase: 100000 },
      { id: 'atm', label: 'Atmosfera', symbol: 'atm', toBase: 101325 },
      { id: 'psi', label: 'PSI', symbol: 'psi', toBase: 6894.757293 },
      { id: 'mmHg', label: 'mmHg (Torr)', symbol: 'mmHg', toBase: 133.322387 },
    ],
  },
  angle: {
    id: 'angle',
    label: 'Ângulo',
    defaultFrom: 'deg',
    defaultTo: 'rad',
    units: [
      { id: 'deg', label: 'Graus', symbol: '°', toBase: 1 },
      { id: 'rad', label: 'Radianos', symbol: 'rad', toBase: 180 / Math.PI },
      { id: 'grad', label: 'Grados', symbol: 'grad', toBase: 0.9 },
      { id: 'turn', label: 'Voltas completas', symbol: 'volta', toBase: 360 },
    ],
  },
};

export function convertUnit(
  category: Exclude<CalcMode, 'standard' | 'scientific' | 'programmer' | 'date'>,
  value: number,
  fromId: string,
  toId: string
): number {
  if (!Number.isFinite(value)) return NaN;
  if (category === 'temperature') {
    let celsius = value;
    if (fromId === 'F') celsius = ((value - 32) * 5) / 9;
    else if (fromId === 'K') celsius = value - 273.15;

    if (toId === 'C') return celsius;
    if (toId === 'F') return (celsius * 9) / 5 + 32;
    return celsius + 273.15;
  }
  const def = CONVERTER_CATEGORIES[category];
  const from = def.units.find((u) => u.id === fromId) ?? def.units[0];
  const to = def.units.find((u) => u.id === toId) ?? def.units[0];
  const baseVal = value * from.toBase;
  return baseVal / to.toBase;
}

export function formatPtNumber(value: number, scientific = false): string {
  if (Number.isNaN(value)) return 'Entrada inválida';
  if (!Number.isFinite(value)) return value > 0 ? 'Não é possível dividir por zero' : '−∞';
  if (Object.is(value, -0)) value = 0;

  if (scientific || (Math.abs(value) !== 0 && (Math.abs(value) >= 1e15 || Math.abs(value) < 1e-9))) {
    return value.toExponential(8).replace('.', ',').replace(/,?0+e/, 'e');
  }

  const rounded = Number(value.toPrecision(12));
  const [intPart, decPart] = rounded.toString().split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decPart !== undefined ? `${formattedInt},${decPart}` : formattedInt;
}

export function formatEntryPt(raw: string): string {
  if (raw === 'Error' || raw === 'Entrada inválida' || raw.includes('dividir')) return raw;
  const isNeg = raw.startsWith('-');
  const unsigned = isNeg ? raw.slice(1) : raw;
  const [intPart = '0', decPart] = unsigned.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${isNeg ? '−' : ''}${formattedInt}${decPart !== undefined ? `,${decPart}` : ''}`;
}

export function toRadians(value: number, unit: AngleUnit): number {
  if (unit === 'DEG') return (value * Math.PI) / 180;
  if (unit === 'GRAD') return (value * Math.PI) / 200;
  return value;
}

export function fromRadians(rad: number, unit: AngleUnit): number {
  if (unit === 'DEG') return (rad * 180) / Math.PI;
  if (unit === 'GRAD') return (rad * 200) / Math.PI;
  return rad;
}

export function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) return NaN;
  if (n > 170) return Infinity;
  let acc = 1;
  for (let i = 2; i <= n; i++) acc *= i;
  return acc;
}

export function toDmsString(deg: number): string {
  const sign = deg < 0 ? '−' : '';
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const mFull = (abs - d) * 60;
  const m = Math.floor(mFull);
  const s = (mFull - m) * 60;
  return `${sign}${d}° ${m}' ${s.toFixed(2).replace('.', ',')}"`;
}

/** Exact signed BigInt masking for Windows Programmer mode (QWORD/DWORD/WORD/BYTE). */
export function maskBigInt(val: bigint, bits: WordSize): bigint {
  const mask = (1n << BigInt(bits)) - 1n;
  const unsigned = val & mask;
  const signBit = 1n << BigInt(bits - 1);
  return unsigned >= signBit ? unsigned - (1n << BigInt(bits)) : unsigned;
}

export function unsignedBigInt(val: bigint, bits: WordSize): bigint {
  const mask = (1n << BigInt(bits)) - 1n;
  return val & mask;
}

export function formatBaseBigInt(val: bigint, base: ProgBase, bits: WordSize): string {
  if (base === 10) {
    const signed = maskBigInt(val, bits);
    const s = signed.toString(10);
    const neg = s.startsWith('-');
    const digits = neg ? s.slice(1) : s;
    return `${neg ? '−' : ''}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
  }
  const u = unsignedBigInt(val, bits);
  if (base === 16) {
    const raw = u.toString(16).toUpperCase();
    return raw.replace(/\B(?=(\w{4})+(?!\w))/g, ' ');
  }
  if (base === 8) {
    const raw = u.toString(8);
    return raw.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  const raw = u.toString(2);
  const paddedLen = Math.ceil(raw.length / 4) * 4;
  return raw.padStart(Math.max(4, paddedLen), '0').replace(/(.{4})(?=.)/g, '$1 ');
}

/** Safe recursive-descent math expression evaluator (no eval/Function). */
export function evaluateMathExpression(expr: string, angleUnit: AngleUnit = 'DEG'): number {
  const tokens: string[] = [];
  const cleaned = expr
    .replace(/\s+/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '.')
    .replace(/π/g, String(Math.PI));

  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        num += cleaned[i++];
      }
      if (i < cleaned.length && (cleaned[i] === 'e' || cleaned[i] === 'E')) {
        num += cleaned[i++];
        if (cleaned[i] === '+' || cleaned[i] === '-') num += cleaned[i++];
        while (i < cleaned.length && /[0-9]/.test(cleaned[i])) num += cleaned[i++];
      }
      tokens.push(num);
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < cleaned.length && /[a-zA-Z]/.test(cleaned[i])) ident += cleaned[i++];
      tokens.push(ident);
      continue;
    }
    if ('+-*/^()%!'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    i++;
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%' || peek() === 'mod') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') left = right === 0 ? Infinity : left / right;
      else left = right === 0 ? NaN : left % right;
    }
    return left;
  };

  const parsePower = (): number => {
    let base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower(); // right-associative
      base = Math.pow(base, exp);
    }
    if (peek() === 'yroot') {
      consume();
      const n = parsePower();
      base = Math.pow(base, 1 / n);
    }
    if (peek() === 'logbase') {
      consume();
      const b = parsePower();
      base = Math.log(base) / Math.log(b);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePostfix();
  };

  const parsePostfix = (): number => {
    let val = parsePrimary();
    while (peek() === '!') {
      consume();
      val = factorial(val);
    }
    return val;
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) return NaN;
    if (tok === '(') {
      consume();
      const v = parseExpr();
      if (peek() === ')') consume();
      return v;
    }
    if (tok === 'e') {
      consume();
      return Math.E;
    }
    if (/^[a-zA-Z]+$/.test(tok)) {
      consume();
      const arg = peek() === '(' ? parsePrimary() : parseUnary();
      switch (tok) {
        case 'sin': return Math.sin(toRadians(arg, angleUnit));
        case 'cos': return Math.cos(toRadians(arg, angleUnit));
        case 'tan': return Math.tan(toRadians(arg, angleUnit));
        case 'asin': return fromRadians(Math.asin(arg), angleUnit);
        case 'acos': return fromRadians(Math.acos(arg), angleUnit);
        case 'atan': return fromRadians(Math.atan(arg), angleUnit);
        case 'sinh': return Math.sinh(arg);
        case 'cosh': return Math.cosh(arg);
        case 'tanh': return Math.tanh(arg);
        case 'sqrt': return Math.sqrt(arg);
        case 'cbrt': return Math.cbrt(arg);
        case 'log': return Math.log10(arg);
        case 'ln': return Math.log(arg);
        case 'abs': return Math.abs(arg);
        case 'floor': return Math.floor(arg);
        case 'ceil': return Math.ceil(arg);
        case 'exp': return Math.exp(arg);
        default: return NaN;
      }
    }
    consume();
    return Number(tok);
  };

  const result = parseExpr();
  return Number.isFinite(result) ? result : result;
}

export function diffDatesDetailed(startStr: string, endStr: string): {
  years: number;
  months: number;
  weeks: number;
  days: number;
  totalDays: number;
  isSame: boolean;
} {
  const a = new Date(`${startStr}T12:00:00`);
  const b = new Date(`${endStr}T12:00:00`);
  const [from, to] = a <= b ? [a, b] : [b, a];
  const totalDays = Math.round((to.getTime() - from.getTime()) / 86400000);
  if (totalDays === 0) {
    return { years: 0, months: 0, weeks: 0, days: 0, totalDays: 0, isSame: true };
  }

  let years = to.getFullYear() - from.getFullYear();
  let months = to.getMonth() - from.getMonth();
  let days = to.getDate() - from.getDate();

  if (days < 0) {
    months--;
    const prevMonth = new Date(to.getFullYear(), to.getMonth(), 0);
    days += prevMonth.getDate();
  }
  if (months < 0) {
    years--;
    months += 12;
  }
  const weeks = Math.floor(days / 7);
  days %= 7;

  return { years, months, weeks, days, totalDays, isSame: false };
}

export function addSubtractDate(
  startStr: string,
  op: 'add' | 'sub',
  years: number,
  months: number,
  days: number
): Date {
  const d = new Date(`${startStr}T12:00:00`);
  const sign = op === 'add' ? 1 : -1;
  d.setFullYear(d.getFullYear() + sign * Math.max(0, Math.floor(years)));
  d.setMonth(d.getMonth() + sign * Math.max(0, Math.floor(months)));
  d.setDate(d.getDate() + sign * Math.max(0, Math.floor(days)));
  return d;
}

export function formatPtDateLong(date: Date): string {
  return date.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
