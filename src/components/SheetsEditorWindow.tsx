import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  WrapText,
  Grid3x3,
  Undo2,
  Redo2,
  Download,
  Upload,
  Plus,
  Trash2,
  BarChart3,
  LineChart,
  PieChart,
  ArrowUpAZ,
  ArrowDownZA,
  Search,
  FileSpreadsheet,
  FileJson,
  FilePlus,
  Lock,
  X,
  Sigma,
  Copy,
  Check,
  Table2,
  Rows3,
  Columns3,
} from 'lucide-react';
import {
  cellKey,
  colIndexToLabel,
  createBlankWorkbook,
  createBudgetTemplate,
  createEmptySheet,
  createSalesTemplate,
  evaluateSheet,
  exportSheetToCsv,
  exportSheetToExcelHtml,
  exportSheetToMatrixJson,
  exportSheetToRecordsJson,
  exportWorkbookToJson,
  formatSheetValue,
  getSheetBounds,
  makeSheetId,
  parseCsvToWorkbook,
  parseImportedJsonToWorkbook,
  SHEETS_STORAGE_KEY,
  triggerFileDownload,
  type SheetAlign,
  type SheetCell,
  type SheetCellStyle,
  type SheetNumberFormat,
  type SheetTab,
  type SheetWorkbook,
} from '../lib/sheetsEngine';

interface SheetsEditorWindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

type RibbonTab = 'file' | 'home' | 'insert' | 'data';
type ChartKind = 'bar' | 'line' | 'pie';

interface SelRect {
  c0: number;
  r0: number;
  c1: number;
  r1: number;
}

function normRect(r: SelRect): { cMin: number; cMax: number; rMin: number; rMax: number } {
  return {
    cMin: Math.min(r.c0, r.c1),
    cMax: Math.max(r.c0, r.c1),
    rMin: Math.min(r.r0, r.r1),
    rMax: Math.max(r.r0, r.r1),
  };
}

function loadWorkbooks(): SheetWorkbook[] {
  try {
    const raw = window.localStorage.getItem(SHEETS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SheetWorkbook[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [createBudgetTemplate(), createSalesTemplate()];
}

const CHART_COLORS = ['#059669', '#0284c7', '#7c3aed', '#d97706', '#dc2626', '#0d9488', '#6366f1', '#ec4899'];

const QUICK_FORMULAS = [
  { label: 'SOMA', fn: 'SUM' },
  { label: 'MÉDIA', fn: 'AVERAGE' },
  { label: 'MÍNIMO', fn: 'MIN' },
  { label: 'MÁXIMO', fn: 'MAX' },
  { label: 'CONT.NÚM', fn: 'COUNT' },
  { label: 'SE', fn: 'IF' },
];

export function SheetsEditorWindow({ onDirtyChange }: SheetsEditorWindowProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const formulaInputRef = useRef<HTMLInputElement | null>(null);

  const [workbooks, setWorkbooks] = useState<SheetWorkbook[]>(() => loadWorkbooks());
  const [activeWbId, setActiveWbId] = useState<string>(() => loadWorkbooks()[0].id);
  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('home');
  const [dirty, setDirty] = useState(false);

  const [selection, setSelection] = useState<SelRect>({ c0: 0, r0: 0, c1: 0, r1: 0 });
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [draggingSel, setDraggingSel] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState<ChartKind | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [renamingSheetId, setRenamingSheetId] = useState<string | null>(null);
  const [renameSheetDraft, setRenameSheetDraft] = useState('');
  const [copiedJson, setCopiedJson] = useState(false);

  // Undo / Redo snapshots (storing active sheet cells)
  const [undoStack, setUndoStack] = useState<Record<string, SheetCell>[]>([]);
  const [redoStack, setRedoStack] = useState<Record<string, SheetCell>[]>([]);

  // Column resize ref
  const resizingColRef = useRef<{ col: number; startX: number; startW: number } | null>(null);

  const activeWb = useMemo(
    () => workbooks.find((w) => w.id === activeWbId) ?? workbooks[0],
    [workbooks, activeWbId]
  );
  const activeSheet = useMemo(
    () => activeWb.sheets.find((s) => s.id === activeWb.activeSheetId) ?? activeWb.sheets[0],
    [activeWb]
  );

  // Persist workbooks in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(SHEETS_STORAGE_KEY, JSON.stringify(workbooks));
    } catch {
      // ignore quota errors
    }
  }, [workbooks]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const showToast = (msg: string) => setToast(msg);

  const evaluated = useMemo(() => evaluateSheet(activeSheet), [activeSheet]);

  const updateActiveSheet = useCallback(
    (updater: (sheet: SheetTab) => SheetTab, recordUndo = false) => {
      setWorkbooks((prev) =>
        prev.map((wb) => {
          if (wb.id !== activeWb.id) return wb;
          return {
            ...wb,
            updatedAt: new Date().toISOString(),
            sheets: wb.sheets.map((s) => {
              if (s.id !== activeSheet.id) return s;
              if (recordUndo) {
                setUndoStack((st) => [...st.slice(-29), structuredClone(s.cells)]);
                setRedoStack([]);
              }
              return updater(s);
            }),
          };
        })
      );
      setDirty(true);
    },
    [activeWb.id, activeSheet.id]
  );

  const activeKey = cellKey(selection.c0, selection.r0);
  const activeCell = activeSheet.cells[activeKey];
  const rect = useMemo(() => normRect(selection), [selection]);

  // Selection live stats (Excel status bar)
  const selStats = useMemo(() => {
    const nums: number[] = [];
    let countNonEmpty = 0;
    for (let r = rect.rMin; r <= rect.rMax; r++) {
      for (let c = rect.cMin; c <= rect.cMax; c++) {
        const val = evaluated[cellKey(c, r)];
        if (val !== undefined && val !== null && val !== '') {
          countNonEmpty++;
          if (typeof val === 'number' && Number.isFinite(val)) nums.push(val);
        }
      }
    }
    if (nums.length === 0) return { countNonEmpty, numericCount: 0, sum: 0, avg: 0, min: 0, max: 0 };
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      countNonEmpty,
      numericCount: nums.length,
      sum,
      avg: sum / nums.length,
      min: Math.min(...nums),
      max: Math.max(...nums),
    };
  }, [rect, evaluated]);

  // Chart data derived from selected range (or auto bounds if single cell)
  const chartData = useMemo(() => {
    if (!chartOpen) return [];
    const bounds = getSheetBounds(activeSheet);
    const single = rect.cMin === rect.cMax && rect.rMin === rect.rMax;
    const cMin = single ? 0 : rect.cMin;
    const cMax = single ? Math.min(bounds.maxCol, 1) : rect.cMax;
    const rMin = single ? 1 : rect.rMin;
    const rMax = single ? Math.min(bounds.maxRow, 12) : rect.rMax;
    const out: { label: string; value: number }[] = [];
    for (let r = rMin; r <= rMax; r++) {
      const label = String(evaluated[cellKey(cMin, r)] ?? `L${r + 1}`);
      const valRaw = cMax > cMin ? evaluated[cellKey(cMax, r)] : evaluated[cellKey(cMin, r)];
      const num = typeof valRaw === 'number' ? valRaw : Number(String(valRaw).replace(',', '.'));
      if (Number.isFinite(num)) {
        out.push({ label: label.slice(0, 18), value: num });
      }
    }
    return out;
  }, [chartOpen, activeSheet, rect, evaluated]);

  // Filtered row indices
  const visibleRows = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return Array.from({ length: activeSheet.rowCount }, (_, i) => i);
    const out: number[] = [];
    for (let r = 0; r < activeSheet.rowCount; r++) {
      if (r === 0) {
        out.push(0);
        continue;
      }
      let match = false;
      for (let c = 0; c < activeSheet.colCount; c++) {
        const val = String(evaluated[cellKey(c, r)] ?? '').toLowerCase();
        if (val.includes(q)) {
          match = true;
          break;
        }
      }
      if (match) out.push(r);
    }
    return out;
  }, [activeSheet.rowCount, activeSheet.colCount, searchFilter, evaluated]);

  const beginEdit = (col: number, row: number, seed?: string) => {
    const k = cellKey(col, row);
    const existing = activeSheet.cells[k]?.raw ?? '';
    setEditingCell(k);
    setEditDraft(seed !== undefined ? seed : existing);
    window.setTimeout(() => inlineInputRef.current?.focus(), 0);
  };

  const commitEdit = (moveDir?: 'down' | 'right' | 'none') => {
    if (!editingCell) return;
    const targetKey = editingCell;
    const draft = editDraft;
    setEditingCell(null);
    updateActiveSheet((s) => {
      const cells = { ...s.cells };
      if (draft === '' && !cells[targetKey]?.style) {
        delete cells[targetKey];
      } else {
        cells[targetKey] = { ...cells[targetKey], raw: draft };
      }
      return { ...s, cells };
    }, true);

    if (moveDir === 'down') {
      setSelection((sel) => ({
        c0: sel.c0,
        r0: Math.min(activeSheet.rowCount - 1, sel.r0 + 1),
        c1: sel.c0,
        r1: Math.min(activeSheet.rowCount - 1, sel.r0 + 1),
      }));
    } else if (moveDir === 'right') {
      setSelection((sel) => ({
        c0: Math.min(activeSheet.colCount - 1, sel.c0 + 1),
        r0: sel.r0,
        c1: Math.min(activeSheet.colCount - 1, sel.c0 + 1),
        r1: sel.r0,
      }));
    }
  };

  const applyStyleToSelection = (patch: Partial<SheetCellStyle>) => {
    updateActiveSheet((s) => {
      const cells = { ...s.cells };
      for (let r = rect.rMin; r <= rect.rMax; r++) {
        for (let c = rect.cMin; c <= rect.cMax; c++) {
          const k = cellKey(c, r);
          const cur = cells[k] ?? { raw: '' };
          cells[k] = { ...cur, style: { ...cur.style, ...patch } };
        }
      }
      return { ...s, cells };
    }, true);
  };

  const clearSelectionValues = () => {
    updateActiveSheet((s) => {
      const cells = { ...s.cells };
      for (let r = rect.rMin; r <= rect.rMax; r++) {
        for (let c = rect.cMin; c <= rect.cMax; c++) {
          const k = cellKey(c, r);
          if (cells[k]) cells[k] = { ...cells[k], raw: '' };
        }
      }
      return { ...s, cells };
    }, true);
  };

  const undo = () => {
    if (undoStack.length === 0) return;
    const prevCells = undoStack[undoStack.length - 1];
    setRedoStack((st) => [...st.slice(-29), structuredClone(activeSheet.cells)]);
    setUndoStack((st) => st.slice(0, -1));
    updateActiveSheet((s) => ({ ...s, cells: prevCells }), false);
    showToast('Alteração desfeita.');
  };

  const redo = () => {
    if (redoStack.length === 0) return;
    const nextCells = redoStack[redoStack.length - 1];
    setUndoStack((st) => [...st.slice(-29), structuredClone(activeSheet.cells)]);
    setRedoStack((st) => st.slice(0, -1));
    updateActiveSheet((s) => ({ ...s, cells: nextCells }), false);
    showToast('Alteração refeita.');
  };

  const copySelectionTsv = async () => {
    const lines: string[] = [];
    for (let r = rect.rMin; r <= rect.rMax; r++) {
      const cols: string[] = [];
      for (let c = rect.cMin; c <= rect.cMax; c++) {
        cols.push(String(evaluated[cellKey(c, r)] ?? ''));
      }
      lines.push(cols.join('\t'));
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('Intervalo copiado.');
    } catch {
      // ignore
    }
  };

  const pasteTsv = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) return;
      const rows = text.split(/\r?\n/).filter((l) => l.length > 0);
      updateActiveSheet((s) => {
        const cells = { ...s.cells };
        rows.forEach((line, dr) => {
          line.split('\t').forEach((val, dc) => {
            const c = selection.c0 + dc;
            const r = selection.r0 + dr;
            if (c < s.colCount && r < s.rowCount) {
              const k = cellKey(c, r);
              cells[k] = { ...cells[k], raw: val };
            }
          });
        });
        return { ...s, cells };
      }, true);
      showToast('Dados colados.');
    } catch {
      showToast('Use Ctrl+V no navegador para colar.');
    }
  };

  // Row / Col structural edits
  const insertRow = (offset: 0 | 1) => {
    const target = selection.r0 + offset;
    updateActiveSheet((s) => {
      const cells: Record<string, SheetCell> = {};
      for (const [k, cell] of Object.entries(s.cells)) {
        const m = /^([A-Z]+)(\d+)$/.exec(k);
        if (!m) continue;
        const r = parseInt(m[2], 10) - 1;
        const nr = r >= target ? r + 1 : r;
        cells[`${m[1]}${nr + 1}`] = cell;
      }
      return { ...s, cells, rowCount: s.rowCount + 1 };
    }, true);
  };

  const deleteRow = () => {
    const target = selection.r0;
    updateActiveSheet((s) => {
      const cells: Record<string, SheetCell> = {};
      for (const [k, cell] of Object.entries(s.cells)) {
        const m = /^([A-Z]+)(\d+)$/.exec(k);
        if (!m) continue;
        const r = parseInt(m[2], 10) - 1;
        if (r === target) continue;
        const nr = r > target ? r - 1 : r;
        cells[`${m[1]}${nr + 1}`] = cell;
      }
      return { ...s, cells, rowCount: Math.max(10, s.rowCount - 1) };
    }, true);
  };

  const sortActiveColumn = (dir: 'asc' | 'desc') => {
    const bounds = getSheetBounds(activeSheet);
    if (!bounds.hasData || bounds.maxRow < 1) return;
    const col = selection.c0;
    const startRow = 1; // keep header row 0 pinned
    const rowData: Record<number, SheetCell>[] = [];
    for (let r = startRow; r <= bounds.maxRow; r++) {
      const rowObj: Record<number, SheetCell> = {};
      let nonEmpty = false;
      for (let c = 0; c <= bounds.maxCol; c++) {
        const cell = activeSheet.cells[cellKey(c, r)];
        if (cell) {
          rowObj[c] = cell;
          if (cell.raw !== '') nonEmpty = true;
        }
      }
      if (nonEmpty) rowData.push(rowObj);
    }
    rowData.sort((a, b) => {
      const av = a[col]?.raw ?? '';
      const bv = b[col]?.raw ?? '';
      const an = Number(av.replace(',', '.'));
      const bn = Number(bv.replace(',', '.'));
      const cmp =
        av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn)
          ? an - bn
          : av.localeCompare(bv, 'pt-BR', { sensitivity: 'base' });
      return dir === 'asc' ? cmp : -cmp;
    });
    updateActiveSheet((s) => {
      const cells = { ...s.cells };
      for (let r = startRow; r <= bounds.maxRow; r++) {
        for (let c = 0; c <= bounds.maxCol; c++) delete cells[cellKey(c, r)];
      }
      rowData.forEach((rowObj, idx) => {
        for (const [cStr, cell] of Object.entries(rowObj)) {
          cells[cellKey(Number(cStr), startRow + idx)] = cell;
        }
      });
      return { ...s, cells };
    }, true);
    showToast(`Ordenado por coluna ${colIndexToLabel(col)} (${dir === 'asc' ? 'A→Z' : 'Z→A'}).`);
  };

  const insertQuickFormula = (fnName: string) => {
    const rangeStr =
      rect.cMin === rect.cMax && rect.rMin === rect.rMax
        ? ''
        : `${cellKey(rect.cMin, rect.rMin)}:${cellKey(rect.cMax, rect.rMax)}`;
    const expr = rangeStr ? `=${fnName}(${rangeStr})` : `=${fnName}(`;
    beginEdit(selection.c0, selection.r0, expr);
  };

  // Sheet tab management
  const addSheetTab = () => {
    const tab = createEmptySheet(`Planilha${activeWb.sheets.length + 1}`, 60, 26);
    setWorkbooks((prev) =>
      prev.map((w) => (w.id === activeWb.id ? { ...w, sheets: [...w.sheets, tab], activeSheetId: tab.id } : w))
    );
    setDirty(true);
  };

  const deleteSheetTab = (tabId: string) => {
    if (activeWb.sheets.length <= 1) {
      showToast('Mantenha ao menos uma aba na planilha.');
      return;
    }
    setWorkbooks((prev) =>
      prev.map((w) => {
        if (w.id !== activeWb.id) return w;
        const nextSheets = w.sheets.filter((s) => s.id !== tabId);
        return {
          ...w,
          sheets: nextSheets,
          activeSheetId: w.activeSheetId === tabId ? nextSheets[0].id : w.activeSheetId,
        };
      })
    );
    setDirty(true);
  };

  // Import file
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const text = await file.text();
      const title = file.name.replace(/\.[^.]+$/, '') || 'Planilha Importada';
      const wb = file.name.toLowerCase().endsWith('.json')
        ? parseImportedJsonToWorkbook(text, title)
        : parseCsvToWorkbook(text, title);
      setWorkbooks((prev) => [wb, ...prev]);
      setActiveWbId(wb.id);
      setSelection({ c0: 0, r0: 0, c1: 0, r1: 0 });
      showToast(`"${file.name}" importado com sucesso!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao importar arquivo.');
    }
  };

  // Exports
  const safeBaseName = () => (activeWb.title || 'planilha').trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-');

  const handleExport = (kind: 'json-records' | 'json-workbook' | 'json-matrix' | 'csv' | 'xls') => {
    const base = safeBaseName();
    if (kind === 'json-records') {
      triggerFileDownload(exportSheetToRecordsJson(activeSheet, evaluated), `${base}.json`, 'application/json');
      showToast('JSON estruturado (registros) exportado!');
    } else if (kind === 'json-workbook') {
      triggerFileDownload(exportWorkbookToJson(activeWb), `${base}.sheets.json`, 'application/json');
      showToast('Workbook completo exportado em JSON (.sheets.json)!');
    } else if (kind === 'json-matrix') {
      triggerFileDownload(exportSheetToMatrixJson(activeSheet, evaluated), `${base}-matriz.json`, 'application/json');
      showToast('JSON em matriz 2D exportado!');
    } else if (kind === 'csv') {
      triggerFileDownload(exportSheetToCsv(activeSheet, evaluated), `${base}.csv`, 'text/csv;charset=utf-8');
      showToast('Planilha exportada em CSV (Excel pt-BR)!');
    } else if (kind === 'xls') {
      triggerFileDownload(exportSheetToExcelHtml(activeSheet, evaluated), `${base}.xls`, 'application/vnd.ms-excel');
      showToast('Planilha exportada em formato Excel (.xls)!');
    }
    setDirty(false);
    setExportOpen(false);
  };

  const handleCopyJsonPreview = async () => {
    try {
      await navigator.clipboard.writeText(exportSheetToRecordsJson(activeSheet, evaluated));
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1500);
      showToast('JSON copiado para a área de transferência.');
    } catch {
      // ignore
    }
  };

  // Column resize pointer listeners
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (resizingColRef.current) {
        const { col, startX, startW } = resizingColRef.current;
        const nextW = Math.max(54, Math.min(480, Math.round(startW + e.clientX - startX)));
        updateActiveSheet((s) => ({ ...s, colWidths: { ...s.colWidths, [col]: nextW } }), false);
      }
    };
    const onUp = () => {
      resizingColRef.current = null;
      setDraggingSel(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [updateActiveSheet]);

  // Scoped keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const root = rootRef.current;
      if (!root) return;
      const active = document.activeElement;
      if (active && active !== document.body && !root.contains(active)) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() === 'c') { e.preventDefault(); void copySelectionTsv(); return; }
      if (mod && e.key.toLowerCase() === 'v') { e.preventDefault(); void pasteTsv(); return; }
      if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        applyStyleToSelection({ bold: !activeCell?.style?.bold });
        return;
      }
      if (mod && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        applyStyleToSelection({ italic: !activeCell?.style?.italic });
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const r = Math.min(activeSheet.rowCount - 1, selection.r0 + 1);
        setSelection({ c0: selection.c0, r0: r, c1: selection.c0, r1: r });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const r = Math.max(0, selection.r0 - 1);
        setSelection({ c0: selection.c0, r0: r, c1: selection.c0, r1: r });
      } else if (e.key === 'ArrowRight' || e.key === 'Tab') {
        e.preventDefault();
        const c = Math.min(activeSheet.colCount - 1, selection.c0 + 1);
        setSelection({ c0: c, r0: selection.r0, c1: c, r1: selection.r0 });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const c = Math.max(0, selection.c0 - 1);
        setSelection({ c0: c, r0: selection.r0, c1: c, r1: selection.r0 });
      } else if (e.key === 'Enter' || e.key === 'F2') {
        e.preventDefault();
        beginEdit(selection.c0, selection.r0);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        clearSelectionValues();
      } else if (!mod && !e.altKey && e.key.length === 1) {
        e.preventDefault();
        beginEdit(selection.c0, selection.r0, e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const selLabel =
    rect.cMin === rect.cMax && rect.rMin === rect.rMax
      ? cellKey(rect.cMin, rect.rMin)
      : `${cellKey(rect.cMin, rect.rMin)}:${cellKey(rect.cMax, rect.rMax)}`;

  const tbBtn = (active: boolean) =>
    `flex h-7 items-center justify-center rounded px-1.5 text-xs transition-colors ${
      active
        ? 'bg-emerald-600/20 text-emerald-700 ring-1 ring-emerald-500/40 dark:text-emerald-300'
        : 'text-slate-700 hover:bg-slate-200/80 dark:text-zinc-200 dark:hover:bg-white/10'
    }`;

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      className="relative flex h-full w-full flex-col overflow-hidden bg-white text-slate-900 outline-none dark:bg-[#181b1f] dark:text-zinc-100"
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".json,.csv,.tsv,.txt"
        className="hidden"
        onChange={handleImportFile}
      />

      {/* TOP BAR (Excel / Google Sheets Header) */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-slate-200 bg-emerald-700 px-3 text-white dark:border-zinc-800 dark:bg-emerald-900/90">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-100" />
          <input
            value={activeWb.title}
            onChange={(e) => {
              const title = e.target.value;
              setWorkbooks((prev) => prev.map((w) => (w.id === activeWb.id ? { ...w, title } : w)));
              setDirty(true);
            }}
            className="min-w-[140px] max-w-[260px] truncate rounded bg-transparent px-1.5 py-0.5 text-sm font-semibold text-white outline-none hover:bg-white/10 focus:bg-white/20"
          />
          <div className="ml-2 hidden items-center gap-0.5 sm:flex">
            {(
              [
                { id: 'file', label: 'Arquivo' },
                { id: 'home', label: 'Início' },
                { id: 'insert', label: 'Inserir' },
                { id: 'data', label: 'Dados' },
              ] as { id: RibbonTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRibbonTab(t.id)}
                className={`rounded-t px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  ribbonTab === t.id
                    ? 'bg-white text-emerald-800 dark:bg-[#23272e] dark:text-emerald-300'
                    : 'text-emerald-50 hover:bg-white/15'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={undo}
            disabled={undoStack.length === 0}
            title="Desfazer (Ctrl+Z)"
            className="rounded p-1.5 hover:bg-white/15 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={redoStack.length === 0}
            title="Refazer (Ctrl+Y)"
            className="rounded p-1.5 hover:bg-white/15 disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="flex items-center gap-1 rounded bg-white/15 px-2.5 py-1 text-xs font-medium hover:bg-white/25 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" /> Importar
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="flex items-center gap-1 rounded bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" /> Exportar
            </button>
            {exportOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 w-64 rounded-md border border-slate-200 bg-white py-1 text-slate-800 shadow-2xl dark:border-zinc-700 dark:bg-[#252930] dark:text-zinc-100">
                <button
                  type="button"
                  onClick={() => handleExport('json-records')}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-emerald-50 dark:hover:bg-white/10"
                >
                  <FileJson className="h-4 w-4 text-amber-500" />
                  <div>
                    <div className="font-semibold">JSON (Registros)</div>
                    <div className="text-[10px] text-slate-500 dark:text-zinc-400">Linha 1 como chaves (.json)</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('json-workbook')}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-emerald-50 dark:hover:bg-white/10"
                >
                  <FileJson className="h-4 w-4 text-emerald-600" />
                  <div>
                    <div className="font-semibold">JSON Workbook Completo</div>
                    <div className="text-[10px] text-slate-500 dark:text-zinc-400">Abas, fórmulas e estilos (.sheets.json)</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('json-matrix')}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-emerald-50 dark:hover:bg-white/10"
                >
                  <FileJson className="h-4 w-4 text-sky-500" />
                  <div>
                    <div className="font-semibold">JSON (Matriz 2D)</div>
                    <div className="text-[10px] text-slate-500 dark:text-zinc-400">Array de linhas e colunas</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyJsonPreview()}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-emerald-50 dark:hover:bg-white/10"
                >
                  {copiedJson ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5 text-slate-400" />}
                  <span>Copiar JSON dos registros</span>
                </button>
                <div className="my-1 h-px bg-slate-200 dark:bg-zinc-700" />
                <button
                  type="button"
                  onClick={() => handleExport('csv')}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-emerald-50 dark:hover:bg-white/10"
                >
                  <Table2 className="h-4 w-4 text-emerald-600" />
                  <div>
                    <div className="font-semibold">CSV (Excel pt-BR)</div>
                    <div className="text-[10px] text-slate-500 dark:text-zinc-400">Separado por ponto e vírgula</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('xls')}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-emerald-50 dark:hover:bg-white/10"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                  <div>
                    <div className="font-semibold">Excel (.xls)</div>
                    <div className="text-[10px] text-slate-500 dark:text-zinc-400">Tabela com estilos</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RIBBON TOOLBAR */}
      <div className="flex min-h-[42px] shrink-0 flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-[#22262c]">
        {ribbonTab === 'file' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                const wb = createBlankWorkbook();
                setWorkbooks((p) => [wb, ...p]);
                setActiveWbId(wb.id);
                setRibbonTab('home');
              }}
              className="flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
            >
              <FilePlus className="h-3.5 w-3.5 text-emerald-600" /> Nova em branco
            </button>
            <button
              type="button"
              onClick={() => {
                const wb = createBudgetTemplate();
                setWorkbooks((p) => [wb, ...p]);
                setActiveWbId(wb.id);
                setRibbonTab('home');
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
            >
              Modelo: Orçamento
            </button>
            <button
              type="button"
              onClick={() => {
                const wb = createSalesTemplate();
                setWorkbooks((p) => [wb, ...p]);
                setActiveWbId(wb.id);
                setRibbonTab('home');
              }}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
            >
              Modelo: Vendas
            </button>
            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-zinc-700" />
            <span className="text-slate-500 dark:text-zinc-400">Biblioteca:</span>
            <select
              value={activeWb.id}
              onChange={(e) => setActiveWbId(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-800"
            >
              {workbooks.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                </option>
              ))}
            </select>
            {workbooks.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const next = workbooks.filter((w) => w.id !== activeWb.id);
                  setWorkbooks(next);
                  setActiveWbId(next[0].id);
                }}
                className="flex items-center gap-1 rounded px-2 py-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" /> Excluir
              </button>
            )}
          </div>
        )}

        {ribbonTab === 'home' && (
          <>
            <select
              value={activeCell?.style?.fontSize ?? 12}
              onChange={(e) => applyStyleToSelection({ fontSize: Number(e.target.value) })}
              className="h-7 rounded border border-slate-300 bg-white px-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-800"
            >
              {[10, 11, 12, 13, 14, 16, 18, 20, 24].map((sz) => (
                <option key={sz} value={sz}>{sz}px</option>
              ))}
            </select>

            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-zinc-700" />
            <button type="button" title="Negrito (Ctrl+B)" onClick={() => applyStyleToSelection({ bold: !activeCell?.style?.bold })} className={tbBtn(Boolean(activeCell?.style?.bold))}>
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button type="button" title="Itálico (Ctrl+I)" onClick={() => applyStyleToSelection({ italic: !activeCell?.style?.italic })} className={tbBtn(Boolean(activeCell?.style?.italic))}>
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button type="button" title="Sublinhado" onClick={() => applyStyleToSelection({ underline: !activeCell?.style?.underline })} className={tbBtn(Boolean(activeCell?.style?.underline))}>
              <Underline className="h-3.5 w-3.5" />
            </button>
            <button type="button" title="Tachado" onClick={() => applyStyleToSelection({ strike: !activeCell?.style?.strike })} className={tbBtn(Boolean(activeCell?.style?.strike))}>
              <Strikethrough className="h-3.5 w-3.5" />
            </button>

            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-zinc-700" />
            <label title="Cor do texto" className="flex h-7 cursor-pointer items-center gap-1 rounded px-1.5 text-xs hover:bg-slate-200/80 dark:hover:bg-white/10">
              <span className="font-semibold">A</span>
              <input
                type="color"
                value={activeCell?.style?.color ?? '#0f172a'}
                onChange={(e) => applyStyleToSelection({ color: e.target.value })}
                className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
            <label title="Cor de preenchimento" className="flex h-7 cursor-pointer items-center gap-1 rounded px-1.5 text-xs hover:bg-slate-200/80 dark:hover:bg-white/10">
              <span className="text-[11px]">Fundo</span>
              <input
                type="color"
                value={activeCell?.style?.bg ?? '#ffffff'}
                onChange={(e) => applyStyleToSelection({ bg: e.target.value })}
                className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
            <button type="button" title="Alternar bordas" onClick={() => applyStyleToSelection({ border: !activeCell?.style?.border })} className={tbBtn(Boolean(activeCell?.style?.border))}>
              <Grid3x3 className="h-3.5 w-3.5" />
            </button>

            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-zinc-700" />
            {(['left', 'center', 'right'] as SheetAlign[]).map((al) => {
              const Icon = al === 'left' ? AlignLeft : al === 'center' ? AlignCenter : AlignRight;
              return (
                <button key={al} type="button" onClick={() => applyStyleToSelection({ align: al })} className={tbBtn(activeCell?.style?.align === al)}>
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
            <button type="button" title="Quebra automática" onClick={() => applyStyleToSelection({ wrap: !activeCell?.style?.wrap })} className={tbBtn(Boolean(activeCell?.style?.wrap))}>
              <WrapText className="h-3.5 w-3.5" />
            </button>

            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-zinc-700" />
            <select
              value={activeCell?.style?.numFormat ?? 'auto'}
              onChange={(e) => applyStyleToSelection({ numFormat: e.target.value as SheetNumberFormat })}
              className="h-7 rounded border border-slate-300 bg-white px-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-800"
            >
              <option value="auto">Automático</option>
              <option value="number">Número (0,00)</option>
              <option value="currency">Moeda (R$)</option>
              <option value="percent">Porcentagem (%)</option>
              <option value="scientific">Científico</option>
              <option value="text">Texto</option>
            </select>

            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-zinc-700" />
            <button type="button" onClick={() => insertQuickFormula('SUM')} className="flex h-7 items-center gap-1 rounded px-2 text-xs hover:bg-slate-200/80 dark:hover:bg-white/10">
              <Sigma className="h-3.5 w-3.5 text-emerald-600" /> Soma
            </button>
          </>
        )}

        {ribbonTab === 'insert' && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button type="button" onClick={() => insertRow(0)} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-slate-200/80 dark:hover:bg-white/10">
              <Rows3 className="h-3.5 w-3.5" /> + Linha acima
            </button>
            <button type="button" onClick={() => insertRow(1)} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-slate-200/80 dark:hover:bg-white/10">
              <Rows3 className="h-3.5 w-3.5" /> + Linha abaixo
            </button>
            <button type="button" onClick={deleteRow} className="flex h-7 items-center gap-1 rounded px-2 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30">
              <Trash2 className="h-3.5 w-3.5" /> Excluir linha
            </button>
            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-zinc-700" />
            <button type="button" onClick={() => setChartOpen('bar')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-slate-200/80 dark:hover:bg-white/10">
              <BarChart3 className="h-3.5 w-3.5 text-emerald-600" /> Gráfico de Barras
            </button>
            <button type="button" onClick={() => setChartOpen('line')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-slate-200/80 dark:hover:bg-white/10">
              <LineChart className="h-3.5 w-3.5 text-sky-600" /> Gráfico de Linhas
            </button>
            <button type="button" onClick={() => setChartOpen('pie')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-slate-200/80 dark:hover:bg-white/10">
              <PieChart className="h-3.5 w-3.5 text-violet-600" /> Gráfico de Pizza
            </button>
            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-zinc-700" />
            {QUICK_FORMULAS.map((qf) => (
              <button
                key={qf.fn}
                type="button"
                onClick={() => insertQuickFormula(qf.fn)}
                className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium hover:bg-emerald-50 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
              >
                {qf.label}
              </button>
            ))}
          </div>
        )}

        {ribbonTab === 'data' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button type="button" onClick={() => sortActiveColumn('asc')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-slate-200/80 dark:hover:bg-white/10">
              <ArrowUpAZ className="h-3.5 w-3.5 text-emerald-600" /> Ordenar A→Z
            </button>
            <button type="button" onClick={() => sortActiveColumn('desc')} className="flex h-7 items-center gap-1 rounded px-2 hover:bg-slate-200/80 dark:hover:bg-white/10">
              <ArrowDownZA className="h-3.5 w-3.5 text-emerald-600" /> Ordenar Z→A
            </button>
            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-zinc-700" />
            <button
              type="button"
              onClick={() => updateActiveSheet((s) => ({ ...s, freezeFirstRow: !s.freezeFirstRow }), false)}
              className={tbBtn(Boolean(activeSheet.freezeFirstRow))}
            >
              <Lock className="mr-1 h-3 w-3" /> Congelar 1ª linha
            </button>
            <button
              type="button"
              onClick={() => updateActiveSheet((s) => ({ ...s, showGridlines: s.showGridlines === false }), false)}
              className={tbBtn(activeSheet.showGridlines !== false)}
            >
              <Columns3 className="mr-1 h-3 w-3" /> Linhas de grade
            </button>
            <div className="mx-1 h-5 w-px bg-slate-300 dark:bg-zinc-700" />
            <div className="flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 dark:border-zinc-700 dark:bg-zinc-800">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filtrar linhas..."
                className="w-36 bg-transparent text-xs outline-none"
              />
              {searchFilter && (
                <button type="button" onClick={() => setSearchFilter('')} className="text-slate-400 hover:text-slate-700">
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* FORMULA BAR */}
      <div className="flex h-8 shrink-0 items-center border-b border-slate-200 bg-white text-xs dark:border-zinc-800 dark:bg-[#1c1f24]">
        <div className="flex h-full w-20 shrink-0 items-center justify-center border-r border-slate-200 font-mono text-[11px] font-semibold text-slate-700 tabular-nums dark:border-zinc-800 dark:text-zinc-200">
          {selLabel}
        </div>
        <div className="flex h-full w-8 shrink-0 items-center justify-center border-r border-slate-200 font-serif italic text-slate-500 dark:border-zinc-800">
          fx
        </div>
        <input
          ref={formulaInputRef}
          value={editingCell === activeKey ? editDraft : activeCell?.raw ?? ''}
          onFocus={() => {
            if (editingCell !== activeKey) {
              setEditingCell(activeKey);
              setEditDraft(activeCell?.raw ?? '');
            }
          }}
          onChange={(e) => setEditDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); commitEdit('down'); }
            if (e.key === 'Escape') { setEditingCell(null); }
          }}
          placeholder="Digite um valor ou fórmula (ex: =SUM(A1:A10), =IF(B2>100,&quot;Alto&quot;,&quot;OK&quot;))"
          className="h-full flex-1 bg-transparent px-2.5 font-mono text-[12px] outline-none"
        />
      </div>

      {/* MAIN SPREADSHEET GRID */}
      <div className="relative flex-1 overflow-auto bg-white dark:bg-[#181b1f]">
        <table className="border-collapse table-fixed">
          <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-[#23272e]">
            <tr>
              <th className="sticky left-0 z-30 h-6 w-11 border-b border-r border-slate-300 bg-slate-100 dark:border-zinc-700 dark:bg-[#23272e]" />
              {Array.from({ length: activeSheet.colCount }).map((_, c) => {
                const w = activeSheet.colWidths[c] ?? 104;
                const inSel = c >= rect.cMin && c <= rect.cMax;
                return (
                  <th
                    key={c}
                    style={{ width: w, minWidth: w }}
                    className={`relative h-6 select-none border-b border-r border-slate-300 text-[11px] font-semibold dark:border-zinc-700 ${
                      inSel
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-zinc-300'
                    }`}
                  >
                    {colIndexToLabel(c)}
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        resizingColRef.current = { col: c, startX: e.clientX, startW: w };
                      }}
                      className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-emerald-500/60"
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((r) => {
              const rowInSel = r >= rect.rMin && r <= rect.rMax;
              const isFrozen = activeSheet.freezeFirstRow && r === 0;
              return (
                <tr key={r} className={isFrozen ? 'sticky top-6 z-10' : ''}>
                  <td
                    className={`sticky left-0 z-10 h-6 select-none border-b border-r border-slate-300 text-center font-mono text-[10px] tabular-nums dark:border-zinc-700 ${
                      rowInSel
                        ? 'bg-emerald-100 font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-[#23272e] dark:text-zinc-400'
                    }`}
                  >
                    {r + 1}
                  </td>
                  {Array.from({ length: activeSheet.colCount }).map((_, c) => {
                    const k = cellKey(c, r);
                    const cell = activeSheet.cells[k];
                    const st = cell?.style;
                    const val = evaluated[k];
                    const isPrimary = selection.c0 === c && selection.r0 === r;
                    const inRect = c >= rect.cMin && c <= rect.cMax && r >= rect.rMin && r <= rect.rMax;
                    const isEditing = editingCell === k;
                    const showGrid = activeSheet.showGridlines !== false;
                    const display = formatSheetValue(val ?? '', st?.numFormat);
                    const isError = typeof val === 'string' && /^#[A-Z0-9/?!]+$/.test(val);
                    const autoAlign = st?.align ?? (typeof val === 'number' ? 'right' : 'left');

                    return (
                      <td
                        key={k}
                        onPointerDown={(e) => {
                          if (isEditing) return;
                          if (editingCell) commitEdit('none');
                          if (e.shiftKey) {
                            setSelection((prev) => ({ ...prev, c1: c, r1: r }));
                          } else {
                            setSelection({ c0: c, r0: r, c1: c, r1: r });
                            setDraggingSel(true);
                          }
                        }}
                        onPointerEnter={() => {
                          if (draggingSel) setSelection((prev) => ({ ...prev, c1: c, r1: r }));
                        }}
                        onDoubleClick={() => beginEdit(c, r)}
                        style={{
                          backgroundColor: st?.bg || (inRect && !isPrimary ? 'rgba(16, 185, 129, 0.12)' : undefined),
                          color: isError ? '#dc2626' : st?.color || undefined,
                          fontSize: st?.fontSize ? `${st.fontSize}px` : undefined,
                          textAlign: autoAlign,
                        }}
                        className={`relative h-6 max-w-0 px-1.5 text-[12px] ${
                          st?.wrap ? 'whitespace-normal break-words' : 'overflow-hidden text-ellipsis whitespace-nowrap'
                        } ${st?.bold ? 'font-bold' : ''} ${st?.italic ? 'italic' : ''} ${st?.underline ? 'underline' : ''} ${st?.strike ? 'line-through' : ''} ${
                          st?.border
                            ? 'border border-slate-500/70 dark:border-zinc-500'
                            : showGrid
                              ? 'border-b border-r border-slate-200 dark:border-zinc-800'
                              : ''
                        } ${isPrimary ? 'z-[5] outline-2 -outline-offset-2 outline-emerald-600' : ''}`}
                      >
                        {isEditing ? (
                          <input
                            ref={inlineInputRef}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onBlur={() => commitEdit('none')}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') { e.preventDefault(); commitEdit('down'); }
                              if (e.key === 'Tab') { e.preventDefault(); commitEdit('right'); }
                              if (e.key === 'Escape') setEditingCell(null);
                            }}
                            className="absolute inset-0 z-20 h-full w-full bg-white px-1 font-mono text-[12px] text-slate-900 outline-2 outline-emerald-600 dark:bg-zinc-900 dark:text-white"
                          />
                        ) : (
                          display
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* BOTTOM SHEET TABS & SELECTION STATS */}
      <div className="flex h-8 shrink-0 items-center justify-between border-t border-slate-200 bg-slate-100 px-2 text-xs dark:border-zinc-800 dark:bg-[#20242a]">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={addSheetTab}
            title="Adicionar nova aba"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-slate-200 dark:hover:bg-white/10"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          {activeWb.sheets.map((s) => {
            const active = s.id === activeSheet.id;
            return (
              <div
                key={s.id}
                onClick={() =>
                  setWorkbooks((prev) => prev.map((w) => (w.id === activeWb.id ? { ...w, activeSheetId: s.id } : w)))
                }
                className={`group flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-t border px-2.5 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-slate-300 border-b-white bg-white text-emerald-700 dark:border-zinc-700 dark:border-b-[#181b1f] dark:bg-[#181b1f] dark:text-emerald-400'
                    : 'border-transparent text-slate-600 hover:bg-slate-200/70 dark:text-zinc-400 dark:hover:bg-white/5'
                }`}
              >
                {renamingSheetId === s.id ? (
                  <input
                    autoFocus
                    value={renameSheetDraft}
                    onChange={(e) => setRenameSheetDraft(e.target.value)}
                    onBlur={() => {
                      if (renameSheetDraft.trim()) {
                        setWorkbooks((prev) =>
                          prev.map((w) =>
                            w.id === activeWb.id
                              ? { ...w, sheets: w.sheets.map((sh) => (sh.id === s.id ? { ...sh, name: renameSheetDraft.trim() } : sh)) }
                              : w
                          )
                        );
                      }
                      setRenamingSheetId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      if (e.key === 'Escape') setRenamingSheetId(null);
                    }}
                    className="w-24 bg-transparent text-[11px] outline-none ring-1 ring-emerald-500"
                  />
                ) : (
                  <span
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setRenamingSheetId(s.id);
                      setRenameSheetDraft(s.name);
                    }}
                  >
                    {s.name}
                  </span>
                )}
                {activeWb.sheets.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSheetTab(s.id);
                    }}
                    className="hidden rounded p-0.5 text-slate-400 hover:text-rose-500 group-hover:inline"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-3 shrink-0 text-[11px] text-slate-600 tabular-nums dark:text-zinc-400">
          {toast && <span className="font-medium text-emerald-700 dark:text-emerald-400">{toast}</span>}
          {selStats.numericCount >= 2 && (
            <>
              <span>Soma: <strong>{selStats.sum.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</strong></span>
              <span>Média: <strong>{selStats.avg.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</strong></span>
              <span>Cont.: <strong>{selStats.countNonEmpty}</strong></span>
            </>
          )}
          {selStats.numericCount < 2 && selStats.countNonEmpty > 1 && (
            <span>Contagem: <strong>{selStats.countNonEmpty}</strong></span>
          )}
        </div>
      </div>

      {/* INLINE SVG CHART PREVIEW MODAL */}
      {chartOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white p-4 shadow-2xl dark:border-zinc-700 dark:bg-[#23272e]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Gráfico de {chartOpen === 'bar' ? 'Barras' : chartOpen === 'line' ? 'Linhas' : 'Pizza'} — {selLabel}
              </h3>
              <button type="button" onClick={() => setChartOpen(null)} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            {chartData.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Selecione um intervalo com rótulos na primeira coluna e números na última para gerar o gráfico.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                {chartOpen === 'bar' && (() => {
                  const maxV = Math.max(1, ...chartData.map((d) => Math.abs(d.value)));
                  return (
                    <svg viewBox="0 0 520 260" className="w-full">
                      {chartData.map((d, i) => {
                        const bw = Math.max(14, 440 / chartData.length - 8);
                        const x = 48 + i * (440 / chartData.length);
                        const h = (Math.abs(d.value) / maxV) * 180;
                        const y = 210 - h;
                        return (
                          <g key={i}>
                            <rect x={x} y={y} width={bw} height={h} rx={3} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                            <text x={x + bw / 2} y={y - 5} textAnchor="middle" fontSize="9" fill="currentColor">{Math.round(d.value)}</text>
                            <text x={x + bw / 2} y={230} textAnchor="middle" fontSize="9" fill="currentColor">{d.label.slice(0, 8)}</text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
                {chartOpen === 'line' && (() => {
                  const maxV = Math.max(1, ...chartData.map((d) => d.value));
                  const minV = Math.min(0, ...chartData.map((d) => d.value));
                  const rng = Math.max(1, maxV - minV);
                  const pts = chartData.map((d, i) => {
                    const x = 48 + (chartData.length === 1 ? 220 : (i / (chartData.length - 1)) * 430);
                    const y = 210 - ((d.value - minV) / rng) * 180;
                    return { x, y, ...d };
                  });
                  return (
                    <svg viewBox="0 0 520 260" className="w-full">
                      <polyline
                        fill="none"
                        stroke="#059669"
                        strokeWidth="2.5"
                        points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
                      />
                      {pts.map((p, i) => (
                        <g key={i}>
                          <circle cx={p.x} cy={p.y} r={4} fill="#0284c7" />
                          <text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="9" fill="currentColor">{Math.round(p.value)}</text>
                          <text x={p.x} y={232} textAnchor="middle" fontSize="9" fill="currentColor">{p.label.slice(0, 8)}</text>
                        </g>
                      ))}
                    </svg>
                  );
                })()}
                {chartOpen === 'pie' && (() => {
                  const total = Math.max(1, chartData.reduce((a, d) => a + Math.max(0, d.value), 0));
                  let acc = 0;
                  return (
                    <div className="flex flex-wrap items-center justify-center gap-6 py-2">
                      <svg viewBox="0 0 200 200" className="h-48 w-48">
                        {chartData.map((d, i) => {
                          const v = Math.max(0, d.value);
                          const start = (acc / total) * Math.PI * 2 - Math.PI / 2;
                          acc += v;
                          const end = (acc / total) * Math.PI * 2 - Math.PI / 2;
                          const large = end - start > Math.PI ? 1 : 0;
                          const x1 = 100 + 82 * Math.cos(start);
                          const y1 = 100 + 82 * Math.sin(start);
                          const x2 = 100 + 82 * Math.cos(end);
                          const y2 = 100 + 82 * Math.sin(end);
                          return (
                            <path
                              key={i}
                              d={`M100,100 L${x1},${y1} A82,82 0 ${large},1 ${x2},${y2} Z`}
                              fill={CHART_COLORS[i % CHART_COLORS.length]}
                              stroke="#fff"
                              strokeWidth="1.5"
                            />
                          );
                        })}
                      </svg>
                      <div className="space-y-1 text-xs">
                        {chartData.map((d, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <span className="h-3 w-3 rounded-[2px]" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                            <span>{d.label}: <strong>{((Math.max(0, d.value) / total) * 100).toFixed(1)}%</strong></span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
