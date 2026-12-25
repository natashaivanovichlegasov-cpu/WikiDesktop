import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  History,
  Delete,
  Trash2,
  X,
  ArrowUpDown,
  ChevronDown,
  Copy,
  Check,
  Calculator,
  FlaskConical,
  Binary,
  CalendarDays,
  Coins,
  Ruler,
  Scale,
  Thermometer,
  Zap,
  Square,
  Gauge,
  Clock,
  HardDrive,
  Wind,
  Compass,
  Beaker,
  Grid3x3,
} from 'lucide-react';
import {
  addSubtractDate,
  CONVERTER_CATEGORIES,
  convertUnit,
  diffDatesDetailed,
  evaluateMathExpression,
  factorial,
  formatBaseBigInt,
  formatEntryPt,
  formatPtDateLong,
  formatPtNumber,
  fromRadians,
  maskBigInt,
  MODE_GROUPS,
  todayIso,
  toDmsString,
  toRadians,
  unsignedBigInt,
  type AngleUnit,
  type CalcHistoryItem,
  type CalcMemoryItem,
  type CalcMode,
  type ProgBase,
  type WordSize,
} from '../lib/calculatorEngine';

const STORAGE_HISTORY_KEY = 'wazzima_calc_history_v1';
const STORAGE_MEMORY_KEY = 'wazzima_calc_memory_v1';

const MODE_ICONS: Record<CalcMode, React.FC<{ className?: string }>> = {
  standard: Calculator,
  scientific: FlaskConical,
  programmer: Binary,
  date: CalendarDays,
  currency: Coins,
  volume: Beaker,
  length: Ruler,
  weight: Scale,
  temperature: Thermometer,
  energy: Zap,
  area: Square,
  speed: Gauge,
  time: Clock,
  power: Zap,
  data: HardDrive,
  pressure: Wind,
  angle: Compass,
};

const MODE_LABELS: Record<CalcMode, string> = {
  standard: 'Padrão',
  scientific: 'Científica',
  programmer: 'Programador',
  date: 'Cálculo de data',
  currency: 'Moeda',
  volume: 'Volume',
  length: 'Comprimento',
  weight: 'Peso e massa',
  temperature: 'Temperatura',
  energy: 'Energia',
  area: 'Área',
  speed: 'Velocidade',
  time: 'Tempo',
  power: 'Potência',
  data: 'Dados',
  pressure: 'Pressão',
  angle: 'Ângulo',
};

const WORD_SIZE_CYCLE: WordSize[] = [64, 32, 16, 8];
const WORD_SIZE_LABELS: Record<WordSize, string> = {
  64: 'QWORD',
  32: 'DWORD',
  16: 'WORD',
  8: 'BYTE',
};

type ConverterMode = Exclude<CalcMode, 'standard' | 'scientific' | 'programmer' | 'date'>;

function isConverterMode(m: CalcMode): m is ConverterMode {
  return m !== 'standard' && m !== 'scientific' && m !== 'programmer' && m !== 'date';
}

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function CalculatorWindow() {
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<CalcMode>('standard');
  const [navOpen, setNavOpen] = useState(false);
  const [sideTab, setSideTab] = useState<'history' | 'memory'>('history');
  const [sideDrawerOpen, setSideDrawerOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Persisted history & memory
  const [history, setHistory] = useState<CalcHistoryItem[]>(() =>
    loadStoredJson<CalcHistoryItem[]>(STORAGE_HISTORY_KEY, [])
  );
  const [memory, setMemory] = useState<CalcMemoryItem[]>(() =>
    loadStoredJson<CalcMemoryItem[]>(STORAGE_MEMORY_KEY, [])
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history.slice(0, 60)));
    } catch {
      // ignore storage quota errors
    }
  }, [history]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_MEMORY_KEY, JSON.stringify(memory.slice(0, 30)));
    } catch {
      // ignore storage quota errors
    }
  }, [memory]);

  const pushHistory = useCallback((m: CalcMode, expression: string, result: string) => {
    setHistory((prev) => [
      {
        id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        mode: m,
        expression,
        result,
        timestamp: Date.now(),
      },
      ...prev.slice(0, 59),
    ]);
  }, []);

  // ==========================
  // STANDARD / SCIENTIFIC STATE
  // ==========================
  const [entry, setEntry] = useState('0');
  const [expression, setExpression] = useState('');
  const [pendingOp, setPendingOp] = useState<string | null>(null);
  const [accumulator, setAccumulator] = useState<number | null>(null);
  const [waitingNewEntry, setWaitingNewEntry] = useState(false);
  const [lastBinary, setLastBinary] = useState<{ op: string; rhs: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Scientific extras
  const [angleUnit, setAngleUnit] = useState<AngleUnit>('DEG');
  const [sciNotation, setSciNotation] = useState(false);
  const [secondFn, setSecondFn] = useState(false);
  const [trigOpen, setTrigOpen] = useState(false);
  const [funcOpen, setFuncOpen] = useState(false);
  const [sciExpr, setSciExpr] = useState('');
  const [openParens, setOpenParens] = useState(0);

  // ==========================
  // PROGRAMMER STATE
  // ==========================
  const [progBase, setProgBase] = useState<ProgBase>(10);
  const [wordSize, setWordSize] = useState<WordSize>(64);
  const [progValue, setProgValue] = useState<bigint>(0n);
  const [progAcc, setProgAcc] = useState<bigint | null>(null);
  const [progOp, setProgOp] = useState<string | null>(null);
  const [progExpr, setProgExpr] = useState('');
  const [progWaitNew, setProgWaitNew] = useState(false);
  const [progView, setProgView] = useState<'keypad' | 'bits'>('keypad');
  const [bitwiseOpen, setBitwiseOpen] = useState(false);

  // ==========================
  // DATE CALCULATOR STATE
  // ==========================
  const [dateSubMode, setDateSubMode] = useState<'diff' | 'addsub'>('diff');
  const [dateFrom, setDateFrom] = useState(() => todayIso());
  const [dateTo, setDateTo] = useState(() => todayIso());
  const [dateOp, setDateOp] = useState<'add' | 'sub'>('add');
  const [dateYears, setDateYears] = useState(0);
  const [dateMonths, setDateMonths] = useState(0);
  const [dateDays, setDateDays] = useState(0);

  // ==========================
  // CONVERTER STATE
  // ==========================
  const [convRaw, setConvRaw] = useState('1');
  const [convFromMap, setConvFromMap] = useState<Record<string, string>>({});
  const [convToMap, setConvToMap] = useState<Record<string, string>>({});

  const activeConvCat = isConverterMode(mode) ? CONVERTER_CATEGORIES[mode] : null;
  const convFromUnit = activeConvCat ? convFromMap[activeConvCat.id] ?? activeConvCat.defaultFrom : '';
  const convToUnit = activeConvCat ? convToMap[activeConvCat.id] ?? activeConvCat.defaultTo : '';

  const convResult = useMemo(() => {
    if (!activeConvCat) return 0;
    const val = Number(convRaw.replace(',', '.'));
    return convertUnit(activeConvCat.id, Number.isFinite(val) ? val : 0, convFromUnit, convToUnit);
  }, [activeConvCat, convRaw, convFromUnit, convToUnit]);

  const convUnitRate = useMemo(() => {
    if (!activeConvCat) return 0;
    return convertUnit(activeConvCat.id, 1, convFromUnit, convToUnit);
  }, [activeConvCat, convFromUnit, convToUnit]);

  // Helper: current numeric value in Standard/Scientific
  const currentNum = useMemo(() => {
    const n = Number(entry);
    return Number.isFinite(n) ? n : 0;
  }, [entry]);

  const computeBinary = useCallback((a: number, op: string, b: number): number => {
    switch (op) {
      case '+': return a + b;
      case '−':
      case '-': return a - b;
      case '×':
      case '*': return a * b;
      case '÷':
      case '/': return b === 0 ? Infinity : a / b;
      case 'mod': return b === 0 ? NaN : a % b;
      case 'xʸ':
      case '^': return Math.pow(a, b);
      case 'ʸ√x': return Math.pow(a, 1 / b);
      case 'logᵧx': return Math.log(a) / Math.log(b);
      default: return b;
    }
  }, []);

  // Standard & Scientific actions
  const clearAll = useCallback(() => {
    setEntry('0');
    setExpression('');
    setPendingOp(null);
    setAccumulator(null);
    setWaitingNewEntry(false);
    setLastBinary(null);
    setErrorMsg(null);
    setSciExpr('');
    setOpenParens(0);
  }, []);

  const clearEntry = useCallback(() => {
    setEntry('0');
    setErrorMsg(null);
  }, []);

  const inputDigit = useCallback(
    (d: string) => {
      if (errorMsg) {
        setErrorMsg(null);
        setEntry(d);
        setWaitingNewEntry(false);
        return;
      }
      if (waitingNewEntry) {
        setEntry(d);
        setWaitingNewEntry(false);
        return;
      }
      setEntry((prev) => {
        if (prev === '0') return d;
        if (prev === '-0') return `-${d}`;
        if (prev.replace(/[^0-9]/g, '').length >= 16) return prev;
        return prev + d;
      });
    },
    [waitingNewEntry, errorMsg]
  );

  const inputDecimal = useCallback(() => {
    if (errorMsg) {
      setErrorMsg(null);
      setEntry('0.');
      setWaitingNewEntry(false);
      return;
    }
    if (waitingNewEntry) {
      setEntry('0.');
      setWaitingNewEntry(false);
      return;
    }
    setEntry((prev) => (prev.includes('.') ? prev : `${prev}.`));
  }, [waitingNewEntry, errorMsg]);

  const backspace = useCallback(() => {
    if (errorMsg) {
      clearAll();
      return;
    }
    if (waitingNewEntry) return;
    setEntry((prev) => {
      if (prev.length <= 1 || (prev.length === 2 && prev.startsWith('-'))) return '0';
      return prev.slice(0, -1);
    });
  }, [waitingNewEntry, errorMsg, clearAll]);

  const toggleSign = useCallback(() => {
    if (errorMsg || entry === '0') return;
    setEntry((prev) => (prev.startsWith('-') ? prev.slice(1) : `-${prev}`));
  }, [entry, errorMsg]);

  const applyOperator = useCallback(
    (op: string) => {
      if (errorMsg) return;
      if (mode === 'scientific' && (sciExpr.includes('(') || openParens > 0)) {
        const mapped = op === '×' ? '*' : op === '÷' ? '/' : op === '−' ? '-' : op === 'xʸ' ? '^' : op;
        const base = waitingNewEntry ? sciExpr : `${sciExpr}${entry}`;
        setSciExpr(`${base} ${mapped} `);
        setWaitingNewEntry(true);
        return;
      }

      const rhs = Number(entry);
      if (accumulator !== null && pendingOp && !waitingNewEntry) {
        const res = computeBinary(accumulator, pendingOp, rhs);
        if (!Number.isFinite(res)) {
          setErrorMsg(Number.isNaN(res) ? 'Entrada inválida' : 'Não é possível dividir por zero');
          setExpression(`${formatPtNumber(accumulator, sciNotation)} ${pendingOp} ${formatPtNumber(rhs, sciNotation)}`);
          setAccumulator(null);
          setPendingOp(null);
          setWaitingNewEntry(true);
          return;
        }
        setAccumulator(res);
        setEntry(String(Number(res.toPrecision(12))));
        setExpression(`${formatPtNumber(res, sciNotation)} ${op}`);
      } else {
        setAccumulator(rhs);
        setExpression(`${formatPtNumber(rhs, sciNotation)} ${op}`);
      }
      setPendingOp(op);
      setWaitingNewEntry(true);
      setLastBinary(null);
    },
    [mode, sciExpr, openParens, waitingNewEntry, entry, accumulator, pendingOp, computeBinary, sciNotation, errorMsg]
  );

  const applyPercent = useCallback(() => {
    if (errorMsg) return;
    const val = Number(entry);
    const res =
      accumulator !== null && (pendingOp === '+' || pendingOp === '−')
        ? (accumulator * val) / 100
        : val / 100;
    setEntry(String(Number(res.toPrecision(12))));
    setWaitingNewEntry(false);
  }, [entry, accumulator, pendingOp, errorMsg]);

  const evaluateEquals = useCallback(() => {
    if (errorMsg) {
      clearAll();
      return;
    }

    if (mode === 'scientific' && (sciExpr.includes('(') || openParens > 0)) {
      const closed = `${sciExpr}${waitingNewEntry ? '' : entry}${')'.repeat(openParens)}`;
      const res = evaluateMathExpression(closed, angleUnit);
      if (!Number.isFinite(res)) {
        setErrorMsg(Number.isNaN(res) ? 'Entrada inválida' : 'Não é possível dividir por zero');
      } else {
        const formatted = formatPtNumber(res, sciNotation);
        setEntry(String(Number(res.toPrecision(12))));
        setExpression(`${closed} =`);
        pushHistory('scientific', `${closed} =`, formatted);
      }
      setSciExpr('');
      setOpenParens(0);
      setAccumulator(null);
      setPendingOp(null);
      setWaitingNewEntry(true);
      return;
    }

    const rhs = Number(entry);
    if (pendingOp && accumulator !== null) {
      const res = computeBinary(accumulator, pendingOp, rhs);
      const exprText = `${formatPtNumber(accumulator, sciNotation)} ${pendingOp} ${formatPtNumber(rhs, sciNotation)} =`;
      setExpression(exprText);
      if (!Number.isFinite(res)) {
        setErrorMsg(Number.isNaN(res) ? 'Entrada inválida' : 'Não é possível dividir por zero');
      } else {
        const formatted = formatPtNumber(res, sciNotation);
        setEntry(String(Number(res.toPrecision(12))));
        pushHistory(mode, exprText, formatted);
        setLastBinary({ op: pendingOp, rhs });
      }
      setAccumulator(null);
      setPendingOp(null);
      setWaitingNewEntry(true);
      return;
    }

    if (lastBinary) {
      const res = computeBinary(rhs, lastBinary.op, lastBinary.rhs);
      const exprText = `${formatPtNumber(rhs, sciNotation)} ${lastBinary.op} ${formatPtNumber(lastBinary.rhs, sciNotation)} =`;
      setExpression(exprText);
      if (!Number.isFinite(res)) {
        setErrorMsg(Number.isNaN(res) ? 'Entrada inválida' : 'Não é possível dividir por zero');
      } else {
        const formatted = formatPtNumber(res, sciNotation);
        setEntry(String(Number(res.toPrecision(12))));
        pushHistory(mode, exprText, formatted);
      }
      setWaitingNewEntry(true);
    }
  }, [
    errorMsg,
    clearAll,
    mode,
    sciExpr,
    openParens,
    waitingNewEntry,
    entry,
    angleUnit,
    sciNotation,
    pushHistory,
    pendingOp,
    accumulator,
    computeBinary,
    lastBinary,
  ]);

  const applyUnary = useCallback(
    (fnId: string) => {
      if (errorMsg) return;
      const x = Number(entry);
      let res = NaN;
      let label = '';

      switch (fnId) {
        case 'inv': res = x === 0 ? Infinity : 1 / x; label = `1/(${formatPtNumber(x, sciNotation)})`; break;
        case 'sqr': res = x * x; label = `sqr(${formatPtNumber(x, sciNotation)})`; break;
        case 'cube': res = x * x * x; label = `cube(${formatPtNumber(x, sciNotation)})`; break;
        case 'sqrt': res = x < 0 ? NaN : Math.sqrt(x); label = `√(${formatPtNumber(x, sciNotation)})`; break;
        case 'cbrt': res = Math.cbrt(x); label = `³√(${formatPtNumber(x, sciNotation)})`; break;
        case 'pow10': res = Math.pow(10, x); label = `10^(${formatPtNumber(x, sciNotation)})`; break;
        case 'pow2': res = Math.pow(2, x); label = `2^(${formatPtNumber(x, sciNotation)})`; break;
        case 'exp_e': res = Math.exp(x); label = `e^(${formatPtNumber(x, sciNotation)})`; break;
        case 'log': res = x <= 0 ? NaN : Math.log10(x); label = `log(${formatPtNumber(x, sciNotation)})`; break;
        case 'ln': res = x <= 0 ? NaN : Math.log(x); label = `ln(${formatPtNumber(x, sciNotation)})`; break;
        case 'abs': res = Math.abs(x); label = `|${formatPtNumber(x, sciNotation)}|`; break;
        case 'fact': res = factorial(x); label = `fact(${formatPtNumber(x, sciNotation)})`; break;
        case 'floor': res = Math.floor(x); label = `⌊${formatPtNumber(x, sciNotation)}⌋`; break;
        case 'ceil': res = Math.ceil(x); label = `⌈${formatPtNumber(x, sciNotation)}⌉`; break;
        case 'rand': res = Math.random(); label = 'rand()'; break;
        case 'dms': {
          setExpression(`dms(${formatPtNumber(x)}) = ${toDmsString(x)}`);
          setTrigOpen(false);
          setFuncOpen(false);
          return;
        }
        case 'sin': res = Math.sin(toRadians(x, angleUnit)); label = `sin(${formatPtNumber(x)})`; break;
        case 'cos': res = Math.cos(toRadians(x, angleUnit)); label = `cos(${formatPtNumber(x)})`; break;
        case 'tan': res = Math.tan(toRadians(x, angleUnit)); label = `tan(${formatPtNumber(x)})`; break;
        case 'sec': res = 1 / Math.cos(toRadians(x, angleUnit)); label = `sec(${formatPtNumber(x)})`; break;
        case 'csc': res = 1 / Math.sin(toRadians(x, angleUnit)); label = `csc(${formatPtNumber(x)})`; break;
        case 'cot': res = 1 / Math.tan(toRadians(x, angleUnit)); label = `cot(${formatPtNumber(x)})`; break;
        case 'asin': res = fromRadians(Math.asin(x), angleUnit); label = `sin⁻¹(${formatPtNumber(x)})`; break;
        case 'acos': res = fromRadians(Math.acos(x), angleUnit); label = `cos⁻¹(${formatPtNumber(x)})`; break;
        case 'atan': res = fromRadians(Math.atan(x), angleUnit); label = `tan⁻¹(${formatPtNumber(x)})`; break;
        case 'sinh': res = Math.sinh(x); label = `sinh(${formatPtNumber(x)})`; break;
        case 'cosh': res = Math.cosh(x); label = `cosh(${formatPtNumber(x)})`; break;
        case 'tanh': res = Math.tanh(x); label = `tanh(${formatPtNumber(x)})`; break;
      }

      setTrigOpen(false);
      setFuncOpen(false);
      setExpression(label);
      if (!Number.isFinite(res)) {
        setErrorMsg(Number.isNaN(res) ? 'Entrada inválida' : 'Não é possível dividir por zero');
      } else {
        setEntry(String(Number(res.toPrecision(12))));
      }
      setWaitingNewEntry(true);
    },
    [entry, errorMsg, sciNotation, angleUnit]
  );

  // Memory actions
  const memClear = () => setMemory([]);
  const memRecall = () => {
    if (memory.length === 0) return;
    setEntry(String(memory[0].value));
    setWaitingNewEntry(true);
    setErrorMsg(null);
  };
  const memSave = () => {
    if (errorMsg) return;
    setMemory((prev) => [{ id: `m_${Date.now()}`, value: currentNum }, ...prev.slice(0, 29)]);
  };
  const memAdd = (id?: string) => {
    if (errorMsg) return;
    setMemory((prev) => {
      if (prev.length === 0) return [{ id: `m_${Date.now()}`, value: currentNum }];
      const targetId = id ?? prev[0].id;
      return prev.map((m) => (m.id === targetId ? { ...m, value: m.value + currentNum } : m));
    });
  };
  const memSub = (id?: string) => {
    if (errorMsg) return;
    setMemory((prev) => {
      if (prev.length === 0) return [{ id: `m_${Date.now()}`, value: -currentNum }];
      const targetId = id ?? prev[0].id;
      return prev.map((m) => (m.id === targetId ? { ...m, value: m.value - currentNum } : m));
    });
  };

  // ==========================
  // PROGRAMMER ACTIONS
  // ==========================
  const progInputDigit = useCallback(
    (char: string) => {
      const upper = char.toUpperCase();
      const validSet =
        progBase === 16
          ? '0123456789ABCDEF'
          : progBase === 10
            ? '0123456789'
            : progBase === 8
              ? '01234567'
              : '01';
      if (!validSet.includes(upper)) return;

      const baseDigit = BigInt(parseInt(upper, progBase));
      setProgValue((prev) => {
        if (progWaitNew) {
          setProgWaitNew(false);
          return maskBigInt(baseDigit, wordSize);
        }
        const curUnsigned = unsignedBigInt(prev, wordSize);
        const next = curUnsigned * BigInt(progBase) + baseDigit;
        return maskBigInt(next, wordSize);
      });
    },
    [progBase, progWaitNew, wordSize]
  );

  const progBackspace = useCallback(() => {
    setProgValue((prev) => {
      const u = unsignedBigInt(prev, wordSize);
      return maskBigInt(u / BigInt(progBase), wordSize);
    });
  }, [progBase, wordSize]);

  const computeProgOp = useCallback(
    (a: bigint, op: string, b: bigint): bigint => {
      let res = b;
      switch (op) {
        case '+': res = a + b; break;
        case '−': res = a - b; break;
        case '×': res = a * b; break;
        case '÷': res = b === 0n ? 0n : a / b; break;
        case 'mod': res = b === 0n ? 0n : a % b; break;
        case 'AND': res = a & b; break;
        case 'OR': res = a | b; break;
        case 'XOR': res = a ^ b; break;
        case 'NAND': res = ~(a & b); break;
        case 'NOR': res = ~(a | b); break;
        case '<<': res = a << (b & 63n); break;
        case '>>': res = maskBigInt(a, wordSize) >> (b & 63n); break;
      }
      return maskBigInt(res, wordSize);
    },
    [wordSize]
  );

  const progApplyOp = useCallback(
    (op: string) => {
      setBitwiseOpen(false);
      if (progAcc !== null && progOp && !progWaitNew) {
        const res = computeProgOp(progAcc, progOp, progValue);
        setProgAcc(res);
        setProgValue(res);
        setProgExpr(`${formatBaseBigInt(res, progBase, wordSize)} ${op}`);
      } else {
        setProgAcc(progValue);
        setProgExpr(`${formatBaseBigInt(progValue, progBase, wordSize)} ${op}`);
      }
      setProgOp(op);
      setProgWaitNew(true);
    },
    [progAcc, progOp, progWaitNew, computeProgOp, progValue, progBase, wordSize]
  );

  const progEquals = useCallback(() => {
    if (progAcc === null || !progOp) return;
    const res = computeProgOp(progAcc, progOp, progValue);
    const exprText = `${formatBaseBigInt(progAcc, progBase, wordSize)} ${progOp} ${formatBaseBigInt(progValue, progBase, wordSize)} =`;
    setProgExpr(exprText);
    setProgValue(res);
    setProgAcc(null);
    setProgOp(null);
    setProgWaitNew(true);
    pushHistory('programmer', exprText, formatBaseBigInt(res, progBase, wordSize));
  }, [progAcc, progOp, progValue, computeProgOp, progBase, wordSize, pushHistory]);

  const toggleBit = (bitIndex: number) => {
    const bit = 1n << BigInt(bitIndex);
    setProgValue((prev) => maskBigInt(prev ^ bit, wordSize));
  };

  // Converter keypad
  const convInputDigit = (d: string) => {
    setConvRaw((prev) => {
      if (prev === '0' && d !== ',') return d;
      if (d === ',' && prev.includes(',')) return prev;
      if (prev.length >= 16) return prev;
      return prev + d;
    });
  };

  // Copy active display
  const copyCurrentResult = async () => {
    const text =
      mode === 'programmer'
        ? formatBaseBigInt(progValue, progBase, wordSize)
        : isConverterMode(mode)
          ? formatPtNumber(convResult)
          : errorMsg ?? formatEntryPt(entry);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard restrictions
    }
  };

  // Keyboard support scoped to CalculatorWindow
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root) return;
      const active = document.activeElement;
      if (active && active !== document.body && !root.contains(active)) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = e.key;
      if ((e.ctrlKey || e.metaKey) && key.toLowerCase() === 'c') {
        void copyCurrentResult();
        return;
      }

      if (mode === 'programmer') {
        if (/^[0-9a-fA-F]$/.test(key)) {
          e.preventDefault();
          progInputDigit(key);
        } else if (key === '+') { e.preventDefault(); progApplyOp('+'); }
        else if (key === '-') { e.preventDefault(); progApplyOp('−'); }
        else if (key === '*') { e.preventDefault(); progApplyOp('×'); }
        else if (key === '/') { e.preventDefault(); progApplyOp('÷'); }
        else if (key === 'Enter' || key === '=') { e.preventDefault(); progEquals(); }
        else if (key === 'Backspace') { e.preventDefault(); progBackspace(); }
        else if (key === 'Escape') { e.preventDefault(); setProgValue(0n); setProgAcc(null); setProgOp(null); setProgExpr(''); }
        return;
      }

      if (isConverterMode(mode)) {
        if (/^[0-9]$/.test(key)) { e.preventDefault(); convInputDigit(key); }
        else if (key === ',' || key === '.') { e.preventDefault(); convInputDigit(','); }
        else if (key === 'Backspace') { e.preventDefault(); setConvRaw((p) => (p.length <= 1 ? '0' : p.slice(0, -1))); }
        else if (key === 'Escape') { e.preventDefault(); setConvRaw('0'); }
        return;
      }

      if (mode === 'date') return;

      if (/^[0-9]$/.test(key)) { e.preventDefault(); inputDigit(key); }
      else if (key === '.' || key === ',') { e.preventDefault(); inputDecimal(); }
      else if (key === '+') { e.preventDefault(); applyOperator('+'); }
      else if (key === '-') { e.preventDefault(); applyOperator('−'); }
      else if (key === '*') { e.preventDefault(); applyOperator('×'); }
      else if (key === '/') { e.preventDefault(); applyOperator('÷'); }
      else if (key === '%') { e.preventDefault(); applyPercent(); }
      else if (key === 'Enter' || key === '=') { e.preventDefault(); evaluateEquals(); }
      else if (key === 'Backspace') { e.preventDefault(); backspace(); }
      else if (key === 'Escape') { e.preventDefault(); clearAll(); }
      else if (key === 'Delete') { e.preventDefault(); clearEntry(); }
      else if (mode === 'scientific' && key === '(') {
        e.preventDefault();
        setSciExpr((p) => `${p}(`);
        setOpenParens((n) => n + 1);
        setWaitingNewEntry(true);
      } else if (mode === 'scientific' && key === ')' && openParens > 0) {
        e.preventDefault();
        setSciExpr((p) => `${p}${waitingNewEntry ? '' : entry})`);
        setOpenParens((n) => Math.max(0, n - 1));
        setWaitingNewEntry(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Button styles (Windows 11 aesthetic)
  const keyBase =
    'flex items-center justify-center rounded-[5px] border text-[15px] transition-colors active:scale-[0.98] select-none disabled:opacity-35 disabled:pointer-events-none';
  const keyNum = `${keyBase} border-slate-200/80 bg-white font-semibold text-slate-900 hover:bg-slate-100 dark:border-white/5 dark:bg-[#32353b] dark:text-zinc-100 dark:hover:bg-[#3b3f47]`;
  const keyFn = `${keyBase} border-slate-200/80 bg-slate-100/90 text-[13px] font-medium text-slate-700 hover:bg-slate-200/80 dark:border-white/5 dark:bg-[#272a30] dark:text-zinc-200 dark:hover:bg-[#32353c]`;
  const keyEq = `${keyBase} border-sky-600/30 bg-sky-600 font-semibold text-white hover:bg-sky-500 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400`;

  const displayText = errorMsg ?? (sciNotation ? formatPtNumber(currentNum, true) : formatEntryPt(entry));
  const dateDiff = useMemo(() => diffDatesDetailed(dateFrom, dateTo), [dateFrom, dateTo]);
  const dateAddSubResult = useMemo(
    () => addSubtractDate(dateFrom, dateOp, dateYears, dateMonths, dateDays),
    [dateFrom, dateOp, dateYears, dateMonths, dateDays]
  );

  const ModeIcon = MODE_ICONS[mode];

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      className="relative flex h-full w-full overflow-hidden bg-[#f3f5f8] text-slate-900 outline-none dark:bg-[#1e2024] dark:text-zinc-100"
    >
      {/* MAIN CALCULATOR COLUMN */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* TOP HEADER BAR */}
        <div className="flex h-11 shrink-0 items-center justify-between px-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNavOpen((v) => !v)}
              title="Abrir navegação de modos"
              className="flex h-9 w-9 items-center justify-center rounded-md text-slate-700 hover:bg-slate-200/80 dark:text-zinc-200 dark:hover:bg-white/10"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2">
              <ModeIcon className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span className="text-[17px] font-semibold tracking-tight">{MODE_LABELS[mode]}</span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {mode !== 'date' && (
              <button
                type="button"
                onClick={() => void copyCurrentResult()}
                title="Copiar resultado (Ctrl+C)"
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-200/80 dark:text-zinc-300 dark:hover:bg-white/10"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSideDrawerOpen((v) => !v)}
              title="Histórico e Memória"
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-200/80 dark:text-zinc-300 dark:hover:bg-white/10 md:hidden"
            >
              <History className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ===================================================== */}
        {/* STANDARD & SCIENTIFIC MODES                           */}
        {/* ===================================================== */}
        {(mode === 'standard' || mode === 'scientific') && (
          <div className="flex min-h-0 flex-1 flex-col px-2 pb-2">
            {/* Expression + Readout */}
            <div className="flex flex-col items-end justify-end px-2 pb-2 pt-3">
              <div className="min-h-[20px] max-w-full truncate text-right text-[13px] text-slate-500 tabular-nums dark:text-zinc-400">
                {mode === 'scientific' && sciExpr ? `${sciExpr}${waitingNewEntry ? '' : entry}` : expression}
              </div>
              <div
                className={`max-w-full overflow-x-auto whitespace-nowrap text-right font-semibold leading-tight tabular-nums ${
                  errorMsg
                    ? 'text-[24px] text-rose-600 dark:text-rose-400'
                    : displayText.length > 14
                      ? 'text-[28px]'
                      : 'text-[42px]'
                }`}
              >
                {displayText}
              </div>
            </div>

            {/* Scientific Angle & F-E Row */}
            {mode === 'scientific' && (
              <div className="mb-1 flex items-center gap-1 px-1 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setAngleUnit((u) => (u === 'DEG' ? 'RAD' : u === 'RAD' ? 'GRAD' : 'DEG'))
                  }
                  className="rounded px-2.5 py-1 font-semibold hover:bg-slate-200/80 dark:hover:bg-white/10"
                >
                  {angleUnit}
                </button>
                <button
                  type="button"
                  onClick={() => setSciNotation((v) => !v)}
                  className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                    sciNotation
                      ? 'bg-sky-600 text-white'
                      : 'hover:bg-slate-200/80 dark:hover:bg-white/10'
                  }`}
                >
                  F-E
                </button>
              </div>
            )}

            {/* Memory Row */}
            <div className="mb-1.5 grid grid-cols-6 gap-1 text-[11px] font-medium">
              <button
                type="button"
                disabled={memory.length === 0}
                onClick={memClear}
                className="rounded py-1.5 hover:bg-slate-200/80 disabled:opacity-35 dark:hover:bg-white/10"
              >
                MC
              </button>
              <button
                type="button"
                disabled={memory.length === 0}
                onClick={memRecall}
                className="rounded py-1.5 hover:bg-slate-200/80 disabled:opacity-35 dark:hover:bg-white/10"
              >
                MR
              </button>
              <button
                type="button"
                onClick={() => memAdd()}
                className="rounded py-1.5 hover:bg-slate-200/80 dark:hover:bg-white/10"
              >
                M+
              </button>
              <button
                type="button"
                onClick={() => memSub()}
                className="rounded py-1.5 hover:bg-slate-200/80 dark:hover:bg-white/10"
              >
                M−
              </button>
              <button
                type="button"
                onClick={memSave}
                className="rounded py-1.5 hover:bg-slate-200/80 dark:hover:bg-white/10"
              >
                MS
              </button>
              <button
                type="button"
                disabled={memory.length === 0}
                onClick={() => {
                  setSideTab('memory');
                  setSideDrawerOpen(true);
                }}
                className="rounded py-1.5 hover:bg-slate-200/80 disabled:opacity-35 dark:hover:bg-white/10"
              >
                M ({memory.length})
              </button>
            </div>

            {/* Scientific Dropdown Strip */}
            {mode === 'scientific' && (
              <div className="relative mb-1 flex items-center gap-1 text-[12px]">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setTrigOpen((v) => !v);
                      setFuncOpen(false);
                    }}
                    className="flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-200/80 dark:hover:bg-white/10"
                  >
                    Trigonometria <ChevronDown className="h-3 w-3" />
                  </button>
                  {trigOpen && (
                    <div className="absolute left-0 top-full z-30 mt-1 grid w-52 grid-cols-3 gap-1 rounded-md border border-slate-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-[#2a2e35]">
                      {[
                        { id: 'sin', label: 'sin' },
                        { id: 'cos', label: 'cos' },
                        { id: 'tan', label: 'tan' },
                        { id: 'asin', label: 'sin⁻¹' },
                        { id: 'acos', label: 'cos⁻¹' },
                        { id: 'atan', label: 'tan⁻¹' },
                        { id: 'sec', label: 'sec' },
                        { id: 'csc', label: 'csc' },
                        { id: 'cot', label: 'cot' },
                        { id: 'sinh', label: 'sinh' },
                        { id: 'cosh', label: 'cosh' },
                        { id: 'tanh', label: 'tanh' },
                      ].map((fn) => (
                        <button
                          key={fn.id}
                          type="button"
                          onClick={() => applyUnary(fn.id)}
                          className="rounded py-1.5 text-[12px] hover:bg-slate-100 dark:hover:bg-zinc-700"
                        >
                          {fn.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setFuncOpen((v) => !v);
                      setTrigOpen(false);
                    }}
                    className="flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-200/80 dark:hover:bg-white/10"
                  >
                    Funções <ChevronDown className="h-3 w-3" />
                  </button>
                  {funcOpen && (
                    <div className="absolute left-0 top-full z-30 mt-1 grid w-44 grid-cols-2 gap-1 rounded-md border border-slate-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-[#2a2e35]">
                      {[
                        { id: 'abs', label: '|x|' },
                        { id: 'floor', label: '⌊x⌋' },
                        { id: 'ceil', label: '⌈x⌉' },
                        { id: 'rand', label: 'rand' },
                        { id: 'dms', label: '→dms' },
                      ].map((fn) => (
                        <button
                          key={fn.id}
                          type="button"
                          onClick={() => applyUnary(fn.id)}
                          className="rounded py-1.5 text-[12px] hover:bg-slate-100 dark:hover:bg-zinc-700"
                        >
                          {fn.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* KEYPAD */}
            {mode === 'standard' ? (
              <div className="grid flex-1 grid-cols-4 gap-1">
                <button type="button" onClick={applyPercent} className={keyFn}>%</button>
                <button type="button" onClick={clearEntry} className={keyFn}>CE</button>
                <button type="button" onClick={clearAll} className={keyFn}>C</button>
                <button type="button" onClick={backspace} className={keyFn} title="Apagar"><Delete className="h-4 w-4" /></button>

                <button type="button" onClick={() => applyUnary('inv')} className={keyFn}>1/x</button>
                <button type="button" onClick={() => applyUnary('sqr')} className={keyFn}>x²</button>
                <button type="button" onClick={() => applyUnary('sqrt')} className={keyFn}>²√x</button>
                <button type="button" onClick={() => applyOperator('÷')} className={keyFn}>÷</button>

                <button type="button" onClick={() => inputDigit('7')} className={keyNum}>7</button>
                <button type="button" onClick={() => inputDigit('8')} className={keyNum}>8</button>
                <button type="button" onClick={() => inputDigit('9')} className={keyNum}>9</button>
                <button type="button" onClick={() => applyOperator('×')} className={keyFn}>×</button>

                <button type="button" onClick={() => inputDigit('4')} className={keyNum}>4</button>
                <button type="button" onClick={() => inputDigit('5')} className={keyNum}>5</button>
                <button type="button" onClick={() => inputDigit('6')} className={keyNum}>6</button>
                <button type="button" onClick={() => applyOperator('−')} className={keyFn}>−</button>

                <button type="button" onClick={() => inputDigit('1')} className={keyNum}>1</button>
                <button type="button" onClick={() => inputDigit('2')} className={keyNum}>2</button>
                <button type="button" onClick={() => inputDigit('3')} className={keyNum}>3</button>
                <button type="button" onClick={() => applyOperator('+')} className={keyFn}>+</button>

                <button type="button" onClick={toggleSign} className={keyNum}>+/−</button>
                <button type="button" onClick={() => inputDigit('0')} className={keyNum}>0</button>
                <button type="button" onClick={inputDecimal} className={keyNum}>,</button>
                <button type="button" onClick={evaluateEquals} className={keyEq}>=</button>
              </div>
            ) : (
              <div className="grid flex-1 grid-cols-5 gap-1">
                <button
                  type="button"
                  onClick={() => setSecondFn((v) => !v)}
                  className={`${keyFn} ${secondFn ? '!bg-sky-600 !text-white' : ''}`}
                >
                  2nd
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEntry(String(Math.PI));
                    setWaitingNewEntry(true);
                  }}
                  className={keyFn}
                >
                  π
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEntry(String(Math.E));
                    setWaitingNewEntry(true);
                  }}
                  className={keyFn}
                >
                  e
                </button>
                <button type="button" onClick={clearAll} className={keyFn}>C</button>
                <button type="button" onClick={backspace} className={keyFn}><Delete className="h-4 w-4" /></button>

                <button type="button" onClick={() => applyUnary(secondFn ? 'cube' : 'sqr')} className={keyFn}>{secondFn ? 'x³' : 'x²'}</button>
                <button type="button" onClick={() => applyUnary('inv')} className={keyFn}>1/x</button>
                <button type="button" onClick={() => applyUnary('abs')} className={keyFn}>|x|</button>
                <button type="button" onClick={() => applyUnary('exp_e')} className={keyFn}>eˣ</button>
                <button type="button" onClick={() => applyOperator('mod')} className={keyFn}>mod</button>

                <button type="button" onClick={() => applyUnary(secondFn ? 'cbrt' : 'sqrt')} className={keyFn}>{secondFn ? '³√x' : '²√x'}</button>
                <button
                  type="button"
                  onClick={() => {
                    setSciExpr((p) => `${p}(`);
                    setOpenParens((n) => n + 1);
                    setWaitingNewEntry(true);
                  }}
                  className={keyFn}
                >
                  ( {openParens > 0 ? <sub className="ml-0.5 text-[10px] text-sky-500">{openParens}</sub> : null}
                </button>
                <button
                  type="button"
                  disabled={openParens === 0}
                  onClick={() => {
                    setSciExpr((p) => `${p}${waitingNewEntry ? '' : entry})`);
                    setOpenParens((n) => Math.max(0, n - 1));
                    setWaitingNewEntry(true);
                  }}
                  className={keyFn}
                >
                  )
                </button>
                <button type="button" onClick={() => applyUnary('fact')} className={keyFn}>n!</button>
                <button type="button" onClick={() => applyOperator('÷')} className={keyFn}>÷</button>

                <button type="button" onClick={() => applyOperator(secondFn ? 'ʸ√x' : 'xʸ')} className={keyFn}>{secondFn ? 'ʸ√x' : 'xʸ'}</button>
                <button type="button" onClick={() => inputDigit('7')} className={keyNum}>7</button>
                <button type="button" onClick={() => inputDigit('8')} className={keyNum}>8</button>
                <button type="button" onClick={() => inputDigit('9')} className={keyNum}>9</button>
                <button type="button" onClick={() => applyOperator('×')} className={keyFn}>×</button>

                <button type="button" onClick={() => applyUnary(secondFn ? 'pow2' : 'pow10')} className={keyFn}>{secondFn ? '2ˣ' : '10ˣ'}</button>
                <button type="button" onClick={() => inputDigit('4')} className={keyNum}>4</button>
                <button type="button" onClick={() => inputDigit('5')} className={keyNum}>5</button>
                <button type="button" onClick={() => inputDigit('6')} className={keyNum}>6</button>
                <button type="button" onClick={() => applyOperator('−')} className={keyFn}>−</button>

                <button type="button" onClick={() => (secondFn ? applyOperator('logᵧx') : applyUnary('log'))} className={keyFn}>{secondFn ? 'logᵧx' : 'log'}</button>
                <button type="button" onClick={() => inputDigit('1')} className={keyNum}>1</button>
                <button type="button" onClick={() => inputDigit('2')} className={keyNum}>2</button>
                <button type="button" onClick={() => inputDigit('3')} className={keyNum}>3</button>
                <button type="button" onClick={() => applyOperator('+')} className={keyFn}>+</button>

                <button type="button" onClick={() => applyUnary('ln')} className={keyFn}>ln</button>
                <button type="button" onClick={toggleSign} className={keyNum}>+/−</button>
                <button type="button" onClick={() => inputDigit('0')} className={keyNum}>0</button>
                <button type="button" onClick={inputDecimal} className={keyNum}>,</button>
                <button type="button" onClick={evaluateEquals} className={keyEq}>=</button>
              </div>
            )}
          </div>
        )}

        {/* ===================================================== */}
        {/* PROGRAMMER MODE                                       */}
        {/* ===================================================== */}
        {mode === 'programmer' && (
          <div className="flex min-h-0 flex-1 flex-col px-2 pb-2">
            {/* Expression & main readout */}
            <div className="px-2 pb-1 text-right">
              <div className="min-h-[16px] text-[12px] text-slate-500 tabular-nums dark:text-zinc-400">
                {progExpr}
              </div>
              <div className="truncate font-mono text-[32px] font-semibold tabular-nums">
                {formatBaseBigInt(progValue, progBase, wordSize)}
              </div>
            </div>

            {/* HEX / DEC / OCT / BIN Live Rows */}
            <div className="mb-1.5 space-y-0.5 text-[12px]">
              {(
                [
                  { b: 16 as ProgBase, label: 'HEX' },
                  { b: 10 as ProgBase, label: 'DEC' },
                  { b: 8 as ProgBase, label: 'OCT' },
                  { b: 2 as ProgBase, label: 'BIN' },
                ] as const
              ).map((row) => (
                <button
                  key={row.b}
                  type="button"
                  onClick={() => setProgBase(row.b)}
                  className={`flex w-full items-center gap-3 rounded px-2 py-1 text-left transition-colors ${
                    progBase === row.b
                      ? 'bg-sky-500/15 font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                      : 'text-slate-600 hover:bg-slate-200/70 dark:text-zinc-300 dark:hover:bg-white/5'
                  }`}
                >
                  <span className="w-8 text-[11px]">{row.label}</span>
                  <span className="truncate font-mono text-[12px] tabular-nums">
                    {formatBaseBigInt(progValue, row.b, wordSize)}
                  </span>
                </button>
              ))}
            </div>

            {/* Controls strip: keypad / bits / word size / bitwise */}
            <div className="mb-1.5 flex items-center justify-between gap-1 border-y border-slate-200 py-1 text-[11px] dark:border-white/10">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setProgView((v) => (v === 'keypad' ? 'bits' : 'keypad'))}
                  className={`flex items-center gap-1 rounded px-2 py-1 transition-colors ${
                    progView === 'bits'
                      ? 'bg-sky-600 text-white'
                      : 'hover:bg-slate-200/80 dark:hover:bg-white/10'
                  }`}
                >
                  <Grid3x3 className="h-3.5 w-3.5" />
                  <span>Bits</span>
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setBitwiseOpen((v) => !v)}
                    className="flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-200/80 dark:hover:bg-white/10"
                  >
                    Bit a bit <ChevronDown className="h-3 w-3" />
                  </button>
                  {bitwiseOpen && (
                    <div className="absolute left-0 top-full z-30 mt-1 grid w-44 grid-cols-3 gap-1 rounded-md border border-slate-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-[#2a2e35]">
                      {['AND', 'OR', 'XOR', 'NAND', 'NOR'].map((op) => (
                        <button
                          key={op}
                          type="button"
                          onClick={() => progApplyOp(op)}
                          className="rounded py-1.5 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-zinc-700"
                        >
                          {op}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setProgValue((v) => maskBigInt(~v, wordSize));
                          setBitwiseOpen(false);
                        }}
                        className="rounded py-1.5 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-zinc-700"
                      >
                        NOT
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const idx = WORD_SIZE_CYCLE.indexOf(wordSize);
                  const next = WORD_SIZE_CYCLE[(idx + 1) % WORD_SIZE_CYCLE.length];
                  setWordSize(next);
                  setProgValue((v) => maskBigInt(v, next));
                }}
                className="rounded px-2 py-1 font-semibold text-sky-700 hover:bg-slate-200/80 dark:text-sky-400 dark:hover:bg-white/10"
              >
                {WORD_SIZE_LABELS[wordSize]} ({wordSize}b)
              </button>
            </div>

            {progView === 'bits' ? (
              <div className="flex-1 overflow-y-auto rounded-md border border-slate-200 bg-white/60 p-2 dark:border-white/5 dark:bg-[#24272d]">
                <div className="grid grid-cols-4 gap-2">
                  {Array.from({ length: wordSize / 4 }).map((_, nibbleIdx) => {
                    const highBit = wordSize - 1 - nibbleIdx * 4;
                    return (
                      <div key={nibbleIdx} className="rounded bg-slate-100/80 p-1 dark:bg-black/20">
                        <div className="flex justify-between gap-0.5 font-mono text-[13px]">
                          {[0, 1, 2, 3].map((off) => {
                            const bitIdx = highBit - off;
                            const isOn = ((unsignedBigInt(progValue, wordSize) >> BigInt(bitIdx)) & 1n) === 1n;
                            return (
                              <button
                                key={bitIdx}
                                type="button"
                                onClick={() => toggleBit(bitIdx)}
                                className={`flex-1 rounded py-1 font-semibold transition-colors ${
                                  isOn
                                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                                    : 'text-slate-500 hover:bg-slate-200 dark:text-zinc-400 dark:hover:bg-white/10'
                                }`}
                              >
                                {isOn ? '1' : '0'}
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-0.5 text-right font-mono text-[9px] text-slate-400 tabular-nums">
                          {highBit - 3}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid flex-1 grid-cols-5 gap-1">
                <button type="button" disabled={progBase < 16} onClick={() => progInputDigit('A')} className={keyNum}>A</button>
                <button type="button" onClick={() => progApplyOp('<<')} className={keyFn}>&lt;&lt;</button>
                <button type="button" onClick={() => progApplyOp('>>')} className={keyFn}>&gt;&gt;</button>
                <button type="button" onClick={() => { setProgValue(0n); setProgAcc(null); setProgOp(null); setProgExpr(''); }} className={keyFn}>C</button>
                <button type="button" onClick={progBackspace} className={keyFn}><Delete className="h-4 w-4" /></button>

                <button type="button" disabled={progBase < 16} onClick={() => progInputDigit('B')} className={keyNum}>B</button>
                <button type="button" onClick={() => progApplyOp('AND')} className={keyFn}>AND</button>
                <button type="button" onClick={() => progApplyOp('OR')} className={keyFn}>OR</button>
                <button type="button" onClick={() => progApplyOp('mod')} className={keyFn}>mod</button>
                <button type="button" onClick={() => progApplyOp('÷')} className={keyFn}>÷</button>

                <button type="button" disabled={progBase < 16} onClick={() => progInputDigit('C')} className={keyNum}>C</button>
                <button type="button" disabled={progBase < 8} onClick={() => progInputDigit('7')} className={keyNum}>7</button>
                <button type="button" disabled={progBase < 10} onClick={() => progInputDigit('8')} className={keyNum}>8</button>
                <button type="button" disabled={progBase < 10} onClick={() => progInputDigit('9')} className={keyNum}>9</button>
                <button type="button" onClick={() => progApplyOp('×')} className={keyFn}>×</button>

                <button type="button" disabled={progBase < 16} onClick={() => progInputDigit('D')} className={keyNum}>D</button>
                <button type="button" disabled={progBase < 8} onClick={() => progInputDigit('4')} className={keyNum}>4</button>
                <button type="button" disabled={progBase < 8} onClick={() => progInputDigit('5')} className={keyNum}>5</button>
                <button type="button" disabled={progBase < 8} onClick={() => progInputDigit('6')} className={keyNum}>6</button>
                <button type="button" onClick={() => progApplyOp('−')} className={keyFn}>−</button>

                <button type="button" disabled={progBase < 16} onClick={() => progInputDigit('E')} className={keyNum}>E</button>
                <button type="button" onClick={() => progInputDigit('1')} className={keyNum}>1</button>
                <button type="button" disabled={progBase < 8} onClick={() => progInputDigit('2')} className={keyNum}>2</button>
                <button type="button" disabled={progBase < 8} onClick={() => progInputDigit('3')} className={keyNum}>3</button>
                <button type="button" onClick={() => progApplyOp('+')} className={keyFn}>+</button>

                <button type="button" disabled={progBase < 16} onClick={() => progInputDigit('F')} className={keyNum}>F</button>
                <button type="button" onClick={() => setProgValue((v) => maskBigInt(-v, wordSize))} className={keyNum}>+/−</button>
                <button type="button" onClick={() => progInputDigit('0')} className={keyNum}>0</button>
                <button type="button" onClick={() => progApplyOp('XOR')} className={keyFn}>XOR</button>
                <button type="button" onClick={progEquals} className={keyEq}>=</button>
              </div>
            )}
          </div>
        )}

        {/* ===================================================== */}
        {/* DATE CALCULATOR MODE                                  */}
        {/* ===================================================== */}
        {mode === 'date' && (
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            <select
              value={dateSubMode}
              onChange={(e) => setDateSubMode(e.target.value as 'diff' | 'addsub')}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-[#2a2d34]"
            >
              <option value="diff">Diferença entre datas</option>
              <option value="addsub">Adicionar ou subtrair dias</option>
            </select>

            {dateSubMode === 'diff' ? (
              <div className="space-y-4">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-500 dark:text-zinc-400">De</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-[#2a2d34]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-slate-500 dark:text-zinc-400">Para</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-[#2a2d34]"
                  />
                </label>
                <div className="pt-2">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Diferença</div>
                  {dateDiff.isSame ? (
                    <div className="mt-1 text-2xl font-semibold">Mesmas datas</div>
                  ) : (
                    <>
                      <div className="mt-1 text-2xl font-semibold tabular-nums">
                        {[
                          dateDiff.years > 0 ? `${dateDiff.years} ${dateDiff.years === 1 ? 'ano' : 'anos'}` : '',
                          dateDiff.months > 0 ? `${dateDiff.months} ${dateDiff.months === 1 ? 'mês' : 'meses'}` : '',
                          dateDiff.weeks > 0 ? `${dateDiff.weeks} ${dateDiff.weeks === 1 ? 'semana' : 'semanas'}` : '',
                          dateDiff.days > 0 ? `${dateDiff.days} ${dateDiff.days === 1 ? 'dia' : 'dias'}` : '',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </div>
                      <div className="mt-1 text-sm text-slate-500 tabular-nums dark:text-zinc-400">
                        {dateDiff.totalDays.toLocaleString('pt-BR')} {dateDiff.totalDays === 1 ? 'dia' : 'dias'} no total
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <label className="block space-y-1">
                  <span className="text-xs text-slate-500 dark:text-zinc-400">De</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full max-w-xs rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-[#2a2d34]"
                  />
                </label>

                <div className="flex gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <input type="radio" checked={dateOp === 'add'} onChange={() => setDateOp('add')} className="accent-sky-600" />
                    <span>Adicionar</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" checked={dateOp === 'sub'} onChange={() => setDateOp('sub')} className="accent-sky-600" />
                    <span>Subtrair</span>
                  </label>
                </div>

                <div className="grid max-w-sm grid-cols-3 gap-2">
                  {[
                    { label: 'Anos', val: dateYears, set: setDateYears },
                    { label: 'Meses', val: dateMonths, set: setDateMonths },
                    { label: 'Dias', val: dateDays, set: setDateDays },
                  ].map((f) => (
                    <label key={f.label} className="space-y-1 text-xs">
                      <span className="text-slate-500 dark:text-zinc-400">{f.label}</span>
                      <input
                        type="number"
                        min={0}
                        max={999}
                        value={f.val}
                        onChange={(e) => f.set(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm tabular-nums outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-[#2a2d34]"
                      />
                    </label>
                  ))}
                </div>

                <div className="pt-2">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Data resultante</div>
                  <div className="mt-1 text-xl font-semibold capitalize">
                    {formatPtDateLong(dateAddSubResult)}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================================================== */}
        {/* UNIT CONVERTER MODES                                  */}
        {/* ===================================================== */}
        {activeConvCat && (
          <div className="flex min-h-0 flex-1 flex-col px-3 pb-2">
            {/* Dual Readout */}
            <div className="space-y-3 py-2">
              <div>
                <div className="truncate text-[34px] font-semibold tabular-nums leading-tight">
                  {convRaw}
                </div>
                <select
                  value={convFromUnit}
                  onChange={(e) =>
                    setConvFromMap((m) => ({ ...m, [activeConvCat.id]: e.target.value }))
                  }
                  className="mt-1 rounded bg-transparent text-sm font-medium text-slate-700 outline-none hover:bg-slate-200/60 dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  {activeConvCat.units.map((u) => (
                    <option key={u.id} value={u.id} className="dark:bg-[#25282e]">
                      {u.label} ({u.symbol})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  title="Inverter unidades"
                  onClick={() => {
                    setConvFromMap((m) => ({ ...m, [activeConvCat.id]: convToUnit }));
                    setConvToMap((m) => ({ ...m, [activeConvCat.id]: convFromUnit }));
                  }}
                  className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-200/80 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10"
                >
                  <ArrowUpDown className="h-3.5 w-3.5" />
                </button>
                <span className="text-[11px] text-slate-500 tabular-nums dark:text-zinc-400">
                  1 {activeConvCat.units.find((u) => u.id === convFromUnit)?.symbol} = {formatPtNumber(convUnitRate)}{' '}
                  {activeConvCat.units.find((u) => u.id === convToUnit)?.symbol}
                </span>
              </div>

              <div>
                <div className="truncate text-[34px] font-semibold text-sky-700 tabular-nums leading-tight dark:text-sky-400">
                  {formatPtNumber(convResult)}
                </div>
                <select
                  value={convToUnit}
                  onChange={(e) =>
                    setConvToMap((m) => ({ ...m, [activeConvCat.id]: e.target.value }))
                  }
                  className="mt-1 rounded bg-transparent text-sm font-medium text-slate-700 outline-none hover:bg-slate-200/60 dark:text-zinc-200 dark:hover:bg-white/10"
                >
                  {activeConvCat.units.map((u) => (
                    <option key={u.id} value={u.id} className="dark:bg-[#25282e]">
                      {u.label} ({u.symbol})
                    </option>
                  ))}
                </select>
              </div>

              {activeConvCat.note && (
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">{activeConvCat.note}</div>
              )}
            </div>

            {/* Converter Keypad */}
            <div className="mt-auto grid h-64 grid-cols-3 gap-1">
              <button type="button" onClick={() => setConvRaw('0')} className={keyFn}>CE</button>
              <button type="button" onClick={() => setConvRaw((p) => (p.length <= 1 ? '0' : p.slice(0, -1)))} className={keyFn}><Delete className="h-4 w-4" /></button>
              <button
                type="button"
                onClick={() => setConvRaw((p) => (p.startsWith('-') ? p.slice(1) : p === '0' ? '0' : `-${p}`))}
                className={keyFn}
              >
                +/−
              </button>

              {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((d) => (
                <button key={d} type="button" onClick={() => convInputDigit(d)} className={keyNum}>
                  {d}
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  const converted = formatPtNumber(convResult);
                  pushHistory(
                    mode,
                    `${convRaw} ${activeConvCat.units.find((u) => u.id === convFromUnit)?.symbol} → ${activeConvCat.units.find((u) => u.id === convToUnit)?.symbol}`,
                    converted
                  );
                }}
                className={keyFn}
                title="Salvar conversão no histórico"
              >
                Salvar
              </button>
              <button type="button" onClick={() => convInputDigit('0')} className={keyNum}>0</button>
              <button type="button" onClick={() => convInputDigit(',')} className={keyNum}>,</button>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT SIDE RAIL: HISTORY & MEMORY */}
      <aside
        className={`${
          sideDrawerOpen ? 'absolute inset-y-0 right-0 z-40 flex shadow-2xl' : 'hidden md:flex'
        } w-[230px] shrink-0 flex-col border-l border-slate-200 bg-[#edf0f5] dark:border-white/5 dark:bg-[#1a1c20]`}
      >
        <div className="flex h-11 shrink-0 items-center justify-between px-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSideTab('history')}
              className={`border-b-2 pb-1 text-[13px] font-semibold transition-colors ${
                sideTab === 'history'
                  ? 'border-sky-600 text-slate-900 dark:border-sky-400 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              Histórico
            </button>
            <button
              type="button"
              onClick={() => setSideTab('memory')}
              className={`border-b-2 pb-1 text-[13px] font-semibold transition-colors ${
                sideTab === 'memory'
                  ? 'border-sky-600 text-slate-900 dark:border-sky-400 dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              Memória
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSideDrawerOpen(false)}
            className="rounded p-1 text-slate-500 hover:bg-slate-200 md:hidden dark:text-zinc-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {sideTab === 'history' ? (
          <>
            <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-2">
              {history.length === 0 ? (
                <div className="px-2 py-4 text-[12px] text-slate-500 dark:text-zinc-400">
                  Ainda não há histórico.
                </div>
              ) : (
                history.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      const cleanNum = item.result.replace(/\./g, '').replace(',', '.').replace('−', '-');
                      if (Number.isFinite(Number(cleanNum)) && (mode === 'standard' || mode === 'scientific')) {
                        setEntry(cleanNum);
                        setExpression(item.expression);
                        setWaitingNewEntry(true);
                      }
                    }}
                    className="block w-full rounded-md px-2 py-2 text-right hover:bg-slate-200/70 dark:hover:bg-white/5"
                  >
                    <div className="truncate text-[11px] text-slate-500 tabular-nums dark:text-zinc-400">
                      {item.expression}
                    </div>
                    <div className="truncate text-[17px] font-semibold tabular-nums">{item.result}</div>
                  </button>
                ))
              )}
            </div>
            {history.length > 0 && (
              <div className="flex justify-end border-t border-slate-200 p-2 dark:border-white/5">
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  title="Limpar histórico"
                  className="flex items-center gap-1 rounded p-1.5 text-xs text-slate-600 hover:bg-slate-200 dark:text-zinc-400 dark:hover:bg-white/10"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Limpar
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex-1 space-y-1.5 overflow-y-auto px-2 pb-2">
              {memory.length === 0 ? (
                <div className="px-2 py-4 text-[12px] text-slate-500 dark:text-zinc-400">
                  Nada salvo na memória.
                </div>
              ) : (
                memory.map((item) => (
                  <div
                    key={item.id}
                    className="group rounded-md px-2 py-2 text-right hover:bg-slate-200/70 dark:hover:bg-white/5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setEntry(String(item.value));
                        setWaitingNewEntry(true);
                      }}
                      className="w-full truncate text-right text-[18px] font-semibold tabular-nums"
                    >
                      {formatPtNumber(item.value)}
                    </button>
                    <div className="mt-1 flex justify-end gap-1 opacity-80 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => setMemory((prev) => prev.filter((m) => m.id !== item.id))}
                        className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] hover:bg-slate-300 dark:bg-zinc-700 dark:hover:bg-zinc-600"
                      >
                        MC
                      </button>
                      <button
                        type="button"
                        onClick={() => memAdd(item.id)}
                        className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] hover:bg-slate-300 dark:bg-zinc-700 dark:hover:bg-zinc-600"
                      >
                        M+
                      </button>
                      <button
                        type="button"
                        onClick={() => memSub(item.id)}
                        className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] hover:bg-slate-300 dark:bg-zinc-700 dark:hover:bg-zinc-600"
                      >
                        M−
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            {memory.length > 0 && (
              <div className="flex justify-end border-t border-slate-200 p-2 dark:border-white/5">
                <button
                  type="button"
                  onClick={memClear}
                  className="flex items-center gap-1 rounded p-1.5 text-xs text-slate-600 hover:bg-slate-200 dark:text-zinc-400 dark:hover:bg-white/10"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Limpar memória
                </button>
              </div>
            )}
          </>
        )}
      </aside>

      {/* HAMBURGER MODE DRAWER */}
      {navOpen && (
        <>
          <div
            className="absolute inset-0 z-40 bg-black/20"
            onClick={() => setNavOpen(false)}
          />
          <nav className="absolute inset-y-0 left-0 z-50 flex w-60 flex-col overflow-y-auto border-r border-slate-200 bg-[#f8f9fb] p-2 shadow-2xl dark:border-zinc-700 dark:bg-[#23262c]">
            <div className="mb-2 flex items-center justify-between px-2 py-1">
              <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                Modos da Calculadora
              </span>
              <button
                type="button"
                onClick={() => setNavOpen(false)}
                className="rounded p-1 hover:bg-slate-200 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {MODE_GROUPS.map((grp) => (
              <div key={grp.title} className="mb-3">
                <div className="px-2 pb-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  {grp.title}
                </div>
                <div className="space-y-0.5">
                  {grp.items.map((item) => {
                    const Icon = MODE_ICONS[item.id];
                    const active = mode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setMode(item.id);
                          setNavOpen(false);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors ${
                          active
                            ? 'bg-sky-500/15 font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                            : 'text-slate-700 hover:bg-slate-200/70 dark:text-zinc-200 dark:hover:bg-white/10'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}
