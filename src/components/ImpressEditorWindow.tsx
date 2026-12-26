import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FilePlus2,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Presentation,
  Printer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  createSlide,
  createStarterDeck,
  exportDeckAsFodp,
  exportDeckAsHtml,
  exportDeckAsJson,
  getImpressTheme,
  IMPRESS_THEMES,
  importDeckFile,
  loadStoredDecks,
  makeImpressId,
  printDeck,
  saveStoredDecks,
  SLIDE_LAYOUT_LABELS,
  type ImpressDeck,
  type ImpressSlide,
  type SlideLayout,
  type SlideTransition,
} from '../lib/impressCodec';

interface ImpressEditorWindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

export function ImpressEditorWindow({ onDirtyChange }: ImpressEditorWindowProps) {
  const [decks, setDecks] = useState<ImpressDeck[]>(() => loadStoredDecks());
  const [activeDeckId, setActiveDeckId] = useState<string>(() => loadStoredDecks()[0]?.id ?? '');
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [presenting, setPresenting] = useState(false);
  const [showNotesInPresent, setShowNotesInPresent] = useState(false);
  const [presentSeconds, setPresentSeconds] = useState(0);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const importRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === activeDeckId) ?? decks[0],
    [decks, activeDeckId]
  );

  const safeSlideIdx = activeDeck
    ? Math.min(Math.max(0, activeSlideIdx), Math.max(0, activeDeck.slides.length - 1))
    : 0;
  const activeSlide = activeDeck?.slides[safeSlideIdx];
  const theme = getImpressTheme(activeDeck?.themeId ?? 'libre-orange');

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    saveStoredDecks(decks);
  }, [decks]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!presenting) {
      setPresentSeconds(0);
      return;
    }
    const id = window.setInterval(() => setPresentSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [presenting]);

  useEffect(() => {
    if (!presenting || !activeDeck) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPresenting(false);
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setActiveSlideIdx((i) => Math.min(activeDeck.slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setActiveSlideIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting, activeDeck]);

  const updateDeck = useCallback(
    (updater: (deck: ImpressDeck) => ImpressDeck) => {
      onDirtyChange?.(true);
      setDecks((prev) =>
        prev.map((d) =>
          d.id === activeDeckId ? updater({ ...d, updatedAt: new Date().toISOString() }) : d
        )
      );
      window.setTimeout(() => onDirtyChange?.(false), 180);
    },
    [activeDeckId, onDirtyChange]
  );

  const updateSlide = useCallback(
    (patch: Partial<ImpressSlide>) => {
      updateDeck((d) => ({
        ...d,
        slides: d.slides.map((s, idx) => (idx === safeSlideIdx ? { ...s, ...patch } : s)),
      }));
    },
    [updateDeck, safeSlideIdx]
  );

  const handleAddSlide = (layout: SlideLayout = 'title_content') => {
    if (!activeDeck) return;
    const nextSlide = createSlide(layout, activeDeck.slides.length + 1);
    updateDeck((d) => {
      const copy = [...d.slides];
      copy.splice(safeSlideIdx + 1, 0, nextSlide);
      return { ...d, slides: copy };
    });
    setActiveSlideIdx(safeSlideIdx + 1);
  };

  const handleDuplicateSlide = () => {
    if (!activeSlide) return;
    const dup: ImpressSlide = { ...activeSlide, id: makeImpressId('sld') };
    updateDeck((d) => {
      const copy = [...d.slides];
      copy.splice(safeSlideIdx + 1, 0, dup);
      return { ...d, slides: copy };
    });
    setActiveSlideIdx(safeSlideIdx + 1);
  };

  const handleMoveSlide = (dir: -1 | 1) => {
    if (!activeDeck) return;
    const target = safeSlideIdx + dir;
    if (target < 0 || target >= activeDeck.slides.length) return;
    updateDeck((d) => {
      const copy = [...d.slides];
      const [moved] = copy.splice(safeSlideIdx, 1);
      copy.splice(target, 0, moved);
      return { ...d, slides: copy };
    });
    setActiveSlideIdx(target);
  };

  const handleDeleteSlide = () => {
    if (!activeDeck || activeDeck.slides.length <= 1) {
      flash('err', 'A apresentação precisa de pelo menos um slide.');
      return;
    }
    updateDeck((d) => ({
      ...d,
      slides: d.slides.filter((_, idx) => idx !== safeSlideIdx),
    }));
    setActiveSlideIdx(Math.max(0, safeSlideIdx - 1));
  };

  const handleNewDeck = () => {
    const next = createStarterDeck(`Apresentação ${decks.length + 1}`);
    setDecks((prev) => [next, ...prev]);
    setActiveDeckId(next.id);
    setActiveSlideIdx(0);
    flash('ok', 'Nova apresentação criada.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imported = await importDeckFile(file);
      setDecks((prev) => [imported, ...prev]);
      setActiveDeckId(imported.id);
      setActiveSlideIdx(0);
      flash('ok', `Importado: ${file.name}`);
    } catch {
      flash('err', 'Não foi possível importar o arquivo.');
    }
  };

  if (!activeDeck || !activeSlide) return null;

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const renderSlidePreview = (slide: ImpressSlide, compact = false) => {
    const accent = slide.accentOverride || theme.accent;
    const bullets = (raw: string) =>
      raw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

    return (
      <div
        className={`relative flex h-full w-full flex-col justify-center overflow-hidden ${
          compact ? 'p-2.5 text-[7px]' : 'p-10 text-base'
        }`}
        style={{ backgroundColor: theme.bg, color: theme.text }}
      >
        <div
          className={compact ? 'absolute inset-x-0 top-0 h-0.5' : 'absolute inset-x-0 top-0 h-1.5'}
          style={{ backgroundColor: accent }}
        />

        {(slide.layout === 'title' || slide.layout === 'section') && (
          <div className="mx-auto max-w-[88%] text-center">
            <div
              className={compact ? 'mx-auto mb-1 h-0.5 w-6' : 'mx-auto mb-5 h-1.5 w-20'}
              style={{ backgroundColor: accent }}
            />
            <h2
              className={compact ? 'font-bold leading-tight' : 'text-4xl font-bold leading-tight'}
            >
              {slide.title || 'Sem título'}
            </h2>
            {slide.subtitle && (
              <p
                className={compact ? 'mt-0.5 opacity-75' : 'mt-4 text-lg'}
                style={{ color: theme.muted }}
              >
                {slide.subtitle}
              </p>
            )}
          </div>
        )}

        {slide.layout === 'quote' && (
          <div
            className={compact ? 'border-l-2 pl-2' : 'mx-auto max-w-[85%] border-l-4 pl-6'}
            style={{ borderColor: accent }}
          >
            <p className={compact ? 'italic' : 'text-2xl italic leading-relaxed'}>
              {slide.title || '“Citação”'}
            </p>
            {slide.subtitle && (
              <p className={compact ? 'mt-1' : 'mt-3 text-sm font-medium'} style={{ color: theme.muted }}>
                {slide.subtitle}
              </p>
            )}
          </div>
        )}

        {slide.layout === 'title_content' && (
          <div className="flex h-full flex-col justify-start">
            <h2
              className={compact ? 'mb-1 font-bold' : 'mb-5 text-3xl font-bold'}
              style={{ color: accent }}
            >
              {slide.title || 'Título do slide'}
            </h2>
            <ul className={compact ? 'list-disc space-y-0.5 pl-3' : 'list-disc space-y-2.5 pl-6 text-lg'}>
              {bullets(slide.body).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        {slide.layout === 'two_column' && (
          <div className="flex h-full flex-col justify-start">
            <h2
              className={compact ? 'mb-1 font-bold' : 'mb-5 text-3xl font-bold'}
              style={{ color: accent }}
            >
              {slide.title || 'Duas colunas'}
            </h2>
            <div className={compact ? 'grid grid-cols-2 gap-2' : 'grid flex-1 grid-cols-2 gap-8'}>
              <div
                className={compact ? 'rounded p-1' : 'rounded-lg border p-5'}
                style={{ backgroundColor: theme.surface, borderColor: `${accent}33` }}
              >
                <ul className={compact ? 'list-disc pl-2.5' : 'list-disc space-y-2 pl-5 text-base'}>
                  {bullets(slide.body).map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
              <div
                className={compact ? 'rounded p-1' : 'rounded-lg border p-5'}
                style={{ backgroundColor: theme.surface, borderColor: `${accent}33` }}
              >
                <ul className={compact ? 'list-disc pl-2.5' : 'list-disc space-y-2 pl-5 text-base'}>
                  {bullets(slide.rightBody).map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {slide.layout === 'blank' && (
          <div className="text-center text-xs opacity-60">{slide.title || 'Slide livre'}</div>
        )}

        {!compact && (
          <span
            className="absolute right-5 bottom-3 font-mono-wiki text-xs"
            style={{ color: theme.muted }}
          >
            {safeSlideIdx + 1} / {activeDeck.slides.length}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <input
        ref={importRef}
        type="file"
        accept=".fodp,.xml,.json"
        className="hidden"
        onChange={handleImport}
      />

      {/* Header Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-orange-600 to-amber-500 text-white shadow-sm">
            <Presentation className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <input
              type="text"
              value={activeDeck.title}
              onChange={(e) => updateDeck((d) => ({ ...d, title: e.target.value }))}
              aria-label="Título da apresentação"
              className="w-52 max-w-full truncate rounded border border-transparent bg-transparent px-1 py-0.5 text-sm font-semibold hover:border-slate-300 focus:border-orange-500 focus:outline-none dark:hover:border-slate-700"
            />
            <div className="px-1 text-[10px] text-slate-500">
              LibreOffice Impress · {activeDeck.slides.length} slides
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            type="button"
            onClick={handleNewDeck}
            className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-orange-600" />
            Nova
          </button>
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5" />
            Abrir
          </button>
          <select
            value={activeDeck.themeId}
            onChange={(e) => updateDeck((d) => ({ ...d, themeId: e.target.value }))}
            aria-label="Tema dos slides"
            className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px] dark:border-slate-700 dark:bg-slate-800"
          >
            {IMPRESS_THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            value={activeDeck.transition}
            onChange={(e) =>
              updateDeck((d) => ({ ...d, transition: e.target.value as SlideTransition }))
            }
            aria-label="Transição"
            className="h-7 rounded border border-slate-200 bg-white px-2 text-[11px] dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="none">Sem transição</option>
            <option value="fade">Esmaecer</option>
            <option value="slide">Deslizar</option>
          </select>
          <button
            type="button"
            onClick={() => printDeck(activeDeck)}
            title="Imprimir / PDF"
            className="inline-flex h-7 items-center justify-center rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar
            </button>
            {exportOpen && (
              <div
                className="absolute right-0 z-40 mt-1 w-48 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                onMouseLeave={() => setExportOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => {
                    exportDeckAsFodp(activeDeck);
                    setExportOpen(false);
                    flash('ok', 'Exportado para LibreOffice Impress (.fodp).');
                  }}
                  className="flex w-full rounded px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Impress (.fodp)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportDeckAsHtml(activeDeck);
                    setExportOpen(false);
                    flash('ok', 'Exportado como apresentação HTML.');
                  }}
                  className="flex w-full rounded px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  HTML Interativo (.html)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportDeckAsJson(activeDeck);
                    setExportOpen(false);
                    flash('ok', 'Exportado em JSON.');
                  }}
                  className="flex w-full rounded px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Dados JSON (.json)
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setPresenting(true)}
            className="inline-flex h-7 items-center gap-1 rounded bg-orange-600 px-2.5 font-semibold text-white hover:bg-orange-500"
          >
            <Play className="h-3.5 w-3.5" />
            Apresentar
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Slides Thumbnail Rail */}
        <aside className="flex w-44 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-2 py-1.5 dark:border-slate-800">
            <span className="text-[11px] font-semibold">Slides</span>
            <button
              type="button"
              onClick={() => handleAddSlide('title_content')}
              title="Adicionar slide"
              className="rounded p-1 text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-2">
            {activeDeck.slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveSlideIdx(idx)}
                className={`group block w-full overflow-hidden rounded border text-left transition-all ${
                  idx === safeSlideIdx
                    ? 'border-orange-500 ring-2 ring-orange-500/30'
                    : 'border-slate-200 hover:border-slate-400 dark:border-slate-700'
                }`}
              >
                <div className="aspect-video w-full">{renderSlidePreview(s, true)}</div>
                <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] dark:border-slate-800 dark:bg-slate-800/70">
                  <span className="font-mono-wiki font-semibold">{idx + 1}</span>
                  <span className="truncate pl-1 text-slate-500">{s.title || 'Slide'}</span>
                </div>
              </button>
            ))}
          </div>
          <div className="flex items-center justify-around border-t border-slate-200 p-1.5 dark:border-slate-800">
            <button type="button" onClick={() => handleMoveSlide(-1)} title="Mover para cima" className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => handleMoveSlide(1)} title="Mover para baixo" className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={handleDuplicateSlide} title="Duplicar slide" className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={handleDeleteSlide} title="Excluir slide" className="rounded p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </aside>

        {/* Center Slide Stage + Notes */}
        <main className="flex min-w-0 flex-1 flex-col overflow-auto p-4">
          <div className="mx-auto w-full max-w-3xl flex-1">
            <div className="aspect-video w-full overflow-hidden rounded-md border border-slate-300 shadow-lg dark:border-slate-700">
              {renderSlidePreview(activeSlide, false)}
            </div>
          </div>
          <div className="mx-auto mt-3 w-full max-w-3xl">
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Notas do apresentador
            </label>
            <textarea
              rows={2}
              value={activeSlide.notes}
              onChange={(e) => updateSlide({ notes: e.target.value })}
              placeholder="Adicione lembretes visíveis apenas para o apresentador…"
              className="mt-1 w-full resize-none rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        </main>

        {/* Right Properties Inspector */}
        <aside className="flex w-64 shrink-0 flex-col gap-3 overflow-y-auto border-l border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <div>
            <label className="mb-1 block text-[11px] font-semibold">Layout do slide</label>
            <select
              value={activeSlide.layout}
              onChange={(e) => updateSlide({ layout: e.target.value as SlideLayout })}
              className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              {(Object.entries(SLIDE_LAYOUT_LABELS) as Array<[SlideLayout, string]>).map(
                ([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold">Título</label>
            <input
              type="text"
              value={activeSlide.title}
              onChange={(e) => updateSlide({ title: e.target.value })}
              className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {(activeSlide.layout === 'title' ||
            activeSlide.layout === 'section' ||
            activeSlide.layout === 'quote') && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold">
                {activeSlide.layout === 'quote' ? 'Autor / Fonte' : 'Subtítulo'}
              </label>
              <input
                type="text"
                value={activeSlide.subtitle}
                onChange={(e) => updateSlide({ subtitle: e.target.value })}
                className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}

          {(activeSlide.layout === 'title_content' || activeSlide.layout === 'two_column') && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold">
                {activeSlide.layout === 'two_column' ? 'Coluna esquerda (1 item/linha)' : 'Tópicos (1 por linha)'}
              </label>
              <textarea
                rows={5}
                value={activeSlide.body}
                onChange={(e) => updateSlide({ body: e.target.value })}
                className="w-full rounded border border-slate-300 p-2 text-xs focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}

          {activeSlide.layout === 'two_column' && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold">
                Coluna direita (1 item/linha)
              </label>
              <textarea
                rows={5}
                value={activeSlide.rightBody}
                onChange={(e) => updateSlide({ rightBody: e.target.value })}
                className="w-full rounded border border-slate-300 p-2 text-xs focus:border-orange-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}

          <div>
            <label className="mb-1 flex items-center justify-between text-[11px] font-semibold">
              <span>Cor de destaque</span>
              {activeSlide.accentOverride && (
                <button
                  type="button"
                  onClick={() => updateSlide({ accentOverride: undefined })}
                  className="text-[10px] font-normal text-orange-600 hover:underline"
                >
                  Usar tema
                </button>
              )}
            </label>
            <input
              type="color"
              value={activeSlide.accentOverride || theme.accent}
              onChange={(e) => updateSlide({ accentOverride: e.target.value })}
              className="h-8 w-full cursor-pointer rounded border border-slate-300 dark:border-slate-700"
            />
          </div>

          <div className="mt-auto border-t border-slate-200 pt-2 dark:border-slate-800">
            <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
              Apresentações salvas
            </label>
            <select
              value={activeDeck.id}
              onChange={(e) => {
                setActiveDeckId(e.target.value);
                setActiveSlideIdx(0);
              }}
              className="h-7 w-full rounded border border-slate-300 bg-white px-2 text-[11px] dark:border-slate-700 dark:bg-slate-800"
            >
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </div>
        </aside>
      </div>

      {/* Presentation Mode Overlay */}
      {presenting && (
        <div className="fixed inset-0 z-[9999] flex flex-col bg-slate-950 text-white">
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="aspect-video w-full max-w-6xl overflow-hidden rounded-lg shadow-2xl">
              {renderSlidePreview(activeSlide, false)}
            </div>
          </div>
          {showNotesInPresent && (
            <div className="border-t border-slate-800 bg-slate-900 px-6 py-3 text-sm text-slate-200">
              <strong className="text-orange-400">Notas:</strong>{' '}
              {activeSlide.notes || 'Sem notas para este slide.'}
            </div>
          )}
          <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/95 px-4 py-2 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-mono-wiki text-slate-300">{formatTimer(presentSeconds)}</span>
              <span className="text-slate-400">
                Slide {safeSlideIdx + 1} de {activeDeck.slides.length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                className="rounded border border-slate-700 px-2 py-1 hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveSlideIdx((i) => Math.min(activeDeck.slides.length - 1, i + 1))}
                className="rounded border border-slate-700 px-2 py-1 hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowNotesInPresent((v) => !v)}
                className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1 hover:bg-slate-800"
              >
                {showNotesInPresent ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                Notas
              </button>
              <button
                type="button"
                onClick={() => setPresenting(false)}
                className="inline-flex items-center gap-1 rounded bg-orange-600 px-2.5 py-1 font-semibold hover:bg-orange-500"
              >
                <X className="h-3.5 w-3.5" />
                Encerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`pointer-events-none absolute right-4 bottom-4 z-50 rounded-md px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg ${
            toast.kind === 'ok' ? 'bg-slate-900 dark:bg-orange-600' : 'bg-rose-600'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
