import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FilePlus2,
  Save,
  Sigma,
  Trash2,
} from 'lucide-react';
import {
  astToMathMlString,
  exportFormulaAsFodf,
  exportFormulaAsJson,
  exportFormulaAsMathMl,
  loadStoredFormulas,
  makeMathId,
  MATH_PALETTE,
  MATH_PRESETS,
  parseStarMath,
  saveStoredFormulas,
  starMathToLatexHint,
  type MathAstNode,
  type SavedFormula,
} from '../lib/mathCodec';

interface MathEditorWindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * Renders StarMath AST strictly as React MathML JSX elements (zero raw HTML injection).
 */
function mml(
  tag: string,
  props: Record<string, unknown> | null,
  ...children: React.ReactNode[]
): React.ReactNode {
  return React.createElement(tag, props, ...children);
}

function renderAst(node: MathAstNode, key: string): React.ReactNode {
  switch (node.type) {
    case 'row':
      return mml('mrow', { key }, ...node.children.map((c, i) => renderAst(c, `${key}-${i}`)));
    case 'ident':
      return mml('mi', { key }, node.value);
    case 'number':
      return mml('mn', { key }, node.value);
    case 'op':
      return mml('mo', { key }, node.value);
    case 'text':
      return mml('mtext', { key }, node.value);
    case 'frac':
      return mml('mfrac', { key }, renderAst(node.num, `${key}-n`), renderAst(node.den, `${key}-d`));
    case 'sqrt':
      return mml('msqrt', { key }, renderAst(node.inner, `${key}-s`));
    case 'root':
      return mml('mroot', { key }, renderAst(node.inner, `${key}-i`), renderAst(node.index, `${key}-x`));
    case 'sup':
      return mml('msup', { key }, renderAst(node.base, `${key}-b`), renderAst(node.exp, `${key}-e`));
    case 'sub':
      return mml('msub', { key }, renderAst(node.base, `${key}-b`), renderAst(node.sub, `${key}-s`));
    case 'subsup':
      return mml(
        'msubsup',
        { key },
        renderAst(node.base, `${key}-b`),
        renderAst(node.sub, `${key}-sub`),
        renderAst(node.sup, `${key}-sup`)
      );
    case 'over':
      return mml('mover', { key, accent: 'true' }, renderAst(node.base, `${key}-b`), mml('mo', null, node.accent));
    case 'fence':
      return mml('mrow', { key }, mml('mo', null, node.open), renderAst(node.inner, `${key}-in`), mml('mo', null, node.close));
    case 'matrix':
      return mml(
        'mtable',
        { key },
        ...node.rows.map((r, ri) =>
          mml('mtr', { key: `${key}-r${ri}` }, ...r.map((c, ci) => mml('mtd', { key: `${key}-r${ri}c${ci}` }, renderAst(c, `${key}-c${ri}-${ci}`))))
        )
      );
    case 'underover':
      if (node.lower && node.upper) {
        return mml('munderover', { key }, mml('mo', null, node.op), renderAst(node.lower, `${key}-lo`), renderAst(node.upper, `${key}-hi`));
      }
      if (node.lower) {
        return mml('munder', { key }, mml('mo', null, node.op), renderAst(node.lower, `${key}-lo`));
      }
      if (node.upper) {
        return mml('mover', { key }, mml('mo', null, node.op), renderAst(node.upper, `${key}-hi`));
      }
      return mml('mo', { key }, node.op);
  }
}

export function MathEditorWindow({ onDirtyChange }: MathEditorWindowProps) {
  const [saved, setSaved] = useState<SavedFormula[]>(() => loadStoredFormulas());
  const [title, setTitle] = useState<string>(() => loadStoredFormulas()[0]?.title ?? 'Fórmula de Bhaskara');
  const [formula, setFormula] = useState<string>(
    () => loadStoredFormulas()[0]?.formula ?? MATH_PRESETS[0].formula
  );
  const [color, setColor] = useState('#0f172a');
  const [fontSize, setFontSize] = useState(32);
  const [displayMode, setDisplayMode] = useState<'block' | 'inline'>('block');
  const [activeGroup, setActiveGroup] = useState(MATH_PALETTE[0].group);
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const ast = useMemo(() => parseStarMath(formula), [formula]);
  const mathMlText = useMemo(
    () => `<math xmlns="http://www.w3.org/1998/Math/MathML" display="${displayMode}">${astToMathMlString(ast)}</math>`,
    [ast, displayMode]
  );

  const flash = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    saveStoredFormulas(saved);
  }, [saved]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setFormula((f) => `${f} ${snippet}`.trim());
      return;
    }
    const start = el.selectionStart ?? formula.length;
    const end = el.selectionEnd ?? formula.length;
    const next = `${formula.slice(0, start)}${snippet}${formula.slice(end)}`;
    setFormula(next);
    onDirtyChange?.(true);
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
      onDirtyChange?.(false);
    }, 0);
  };

  const handleSave = () => {
    const item: SavedFormula = {
      id: makeMathId(),
      title: title.trim() || 'Fórmula sem título',
      formula,
      color,
      fontSize,
      displayMode,
      updatedAt: new Date().toISOString(),
    };
    setSaved((prev) => [item, ...prev.slice(0, 29)]);
    flash('Fórmula salva na biblioteca.');
  };

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      flash(`${label} copiado.`);
    } catch {
      flash(`Não foi possível copiar ${label}.`);
    }
  };

  const activeItems =
    MATH_PALETTE.find((g) => g.group === activeGroup)?.items ?? MATH_PALETTE[0].items;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Header Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-rose-600 to-pink-600 text-white shadow-sm">
            <Sigma className="h-4 w-4" />
          </div>
          <div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label="Título da fórmula"
              className="w-48 rounded border border-transparent bg-transparent px-1 py-0.5 text-sm font-semibold hover:border-slate-300 focus:border-rose-500 focus:outline-none dark:hover:border-slate-700"
            />
            <div className="px-1 text-[10px] text-slate-500">
              LibreOffice Math · Renderização MathML nativa
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={() => { setTitle('Nova fórmula'); setFormula('f(x) = x^2 + 1'); }}
            className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-rose-600" />
            Nova
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Save className="h-3.5 w-3.5 text-emerald-600" />
            Salvar
          </button>
          <button
            type="button"
            onClick={() => copyText(formula, 'StarMath')}
            className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Copy className="h-3.5 w-3.5" />
            StarMath
          </button>
          <button
            type="button"
            onClick={() => copyText(mathMlText, 'MathML')}
            className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Copy className="h-3.5 w-3.5" />
            MathML
          </button>
          <button
            type="button"
            onClick={() => copyText(starMathToLatexHint(formula), 'LaTeX')}
            className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Copy className="h-3.5 w-3.5" />
            LaTeX
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded bg-rose-600 px-2.5 font-semibold text-white hover:bg-rose-500"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar
            </button>
            {exportOpen && (
              <div
                className="absolute right-0 z-40 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                onMouseLeave={() => setExportOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => { exportFormulaAsFodf(title, formula); setExportOpen(false); flash('Exportado (.fodf).'); }}
                  className="flex w-full rounded px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Math (.fodf)
                </button>
                <button
                  type="button"
                  onClick={() => { exportFormulaAsMathMl(title, formula); setExportOpen(false); flash('Exportado (.mml).'); }}
                  className="flex w-full rounded px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  MathML (.mml)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportFormulaAsJson({ id: makeMathId(), title, formula, color, fontSize, displayMode, updatedAt: new Date().toISOString() });
                    setExportOpen(false);
                    flash('Exportado (.json).');
                  }}
                  className="flex w-full rounded px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  JSON (.json)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Elements Palette Sidebar */}
        <aside className="flex w-52 shrink-0 flex-col border-r border-slate-200 bg-white text-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-2 dark:border-slate-800">
            <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
              Elementos
            </label>
            <select
              value={activeGroup}
              onChange={(e) => setActiveGroup(e.target.value)}
              className="h-7 w-full rounded border border-slate-300 bg-white px-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800"
            >
              {MATH_PALETTE.map((g) => (
                <option key={g.group} value={g.group}>
                  {g.group}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-1.5 border-b border-slate-200 p-2 dark:border-slate-800">
            {activeItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => insertSnippet(item.snippet)}
                title={item.snippet}
                className="rounded border border-slate-200 bg-slate-50 py-1.5 text-center font-medium hover:border-rose-400 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-rose-950/30"
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex min-h-0 flex-1 flex-col p-2">
            <span className="mb-1.5 text-[10px] font-semibold uppercase text-slate-500">
              Exemplos prontos
            </span>
            <div className="flex-1 space-y-1 overflow-y-auto">
              {MATH_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => { setTitle(p.name); setFormula(p.formula); }}
                  className="block w-full rounded border border-slate-200 px-2 py-1.5 text-left hover:border-rose-400 hover:bg-rose-50/50 dark:border-slate-800 dark:hover:bg-slate-800"
                >
                  <div className="text-[11px] font-semibold">{p.name}</div>
                  <div className="text-[10px] text-slate-500">{p.category}</div>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Preview + Code Editor */}
        <main className="flex min-w-0 flex-1 flex-col p-4">
          <div className="flex min-h-[180px] flex-1 items-center justify-center overflow-auto rounded-lg border border-slate-300 bg-white p-6 shadow-inner">
            {mml(
              'math',
              {
                display: displayMode,
                style: { color, fontSize: `${fontSize}px` },
              },
              renderAst(ast, 'root')
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px]">
            <label className="flex items-center gap-1.5">
              Tamanho
              <input
                type="range"
                min={16}
                max={64}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-24 accent-rose-600"
              />
              <span className="w-8 font-mono-wiki">{fontSize}px</span>
            </label>
            <label className="flex items-center gap-1.5">
              Cor
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border border-slate-300"
              />
            </label>
            <select
              value={displayMode}
              onChange={(e) => setDisplayMode(e.target.value as 'block' | 'inline')}
              className="h-7 rounded border border-slate-300 bg-white px-2 text-[11px] dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="block">Bloco (Centralizado)</option>
              <option value="inline">Em linha</option>
            </select>
          </div>

          <div className="mt-3">
            <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Código da fórmula (sintaxe LibreOffice StarMath)
            </label>
            <textarea
              ref={textareaRef}
              rows={4}
              value={formula}
              onChange={(e) => {
                setFormula(e.target.value);
                onDirtyChange?.(true);
                window.setTimeout(() => onDirtyChange?.(false), 180);
              }}
              placeholder="Ex.: x = {-b pm sqrt {b^2 - 4 a c}} over {2 a}"
              className="w-full rounded border border-slate-300 bg-white p-2.5 font-mono-wiki text-xs focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        </main>

        {/* Saved Library */}
        <aside className="hidden w-52 shrink-0 flex-col border-l border-slate-200 bg-white p-2.5 text-xs lg:flex dark:border-slate-800 dark:bg-slate-900">
          <span className="mb-2 text-[10px] font-semibold uppercase text-slate-500">
            Biblioteca salva ({saved.length})
          </span>
          <div className="flex-1 space-y-1.5 overflow-y-auto">
            {saved.map((item) => (
              <div
                key={item.id}
                className="group rounded border border-slate-200 p-2 hover:border-rose-400 dark:border-slate-800"
              >
                <div className="flex items-start justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setTitle(item.title);
                      setFormula(item.formula);
                      setColor(item.color);
                      setFontSize(item.fontSize);
                      setDisplayMode(item.displayMode);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-[11px] font-semibold">{item.title}</div>
                    <div className="mt-0.5 truncate font-mono-wiki text-[10px] text-slate-500">
                      {item.formula}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSaved((prev) => prev.filter((x) => x.id !== item.id))}
                    className="opacity-0 text-rose-500 transition-opacity group-hover:opacity-100"
                    title="Remover"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {toast && (
        <div className="pointer-events-none absolute right-4 bottom-4 z-50 rounded-md bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg dark:bg-rose-600">
          {toast}
        </div>
      )}
    </div>
  );
}
