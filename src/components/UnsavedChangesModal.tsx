import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface UnsavedChangesModalProps {
  open: boolean;
  windowTitles: string[];
  onCancel: () => void;
  onDiscard: () => void;
}

export function UnsavedChangesModal({
  open,
  windowTitles,
  onCancel,
  onDiscard,
}: UnsavedChangesModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const isMultiple = windowTitles.length > 1;
  const singleTitle = windowTitles[0] || 'esta janela';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsaved-modal-title"
      className="fixed inset-0 z-[1250] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-white p-5 text-slate-900 shadow-2xl dark:border-amber-500/35 dark:bg-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="unsaved-modal-title"
              className="text-sm font-bold tracking-tight text-slate-950 dark:text-white"
            >
              Alterações não salvas
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {isMultiple
                ? `Há ${windowTitles.length} janelas com alterações não salvas (${windowTitles.join(', ')}). Se você fechá-las agora, essas alterações serão perdidas.`
                : `A janela "${singleTitle}" possui alterações que ainda não foram salvas. Se você fechá-la agora, essas alterações serão perdidas.`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Continuar editando
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
          >
            Descartar e fechar
          </button>
        </div>
      </div>
    </div>
  );
}
