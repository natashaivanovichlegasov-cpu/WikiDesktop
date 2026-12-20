import {
  AlertOctagon,
  CheckCircle2,
  Loader2,
  LogOut,
  RotateCcw,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { ASSETS } from '../lib/assets';
import type {
  ExtensionBootProgress,
  ExtensionBootReport,
} from '../services/extensionBootLoader';

interface ExtensionBootScreenProps {
  status: 'idle' | 'loading' | 'error';
  progress: ExtensionBootProgress;
  report: ExtensionBootReport | null;
  onRetry: () => void;
  onLogout: () => void;
}

export function ExtensionBootScreen({
  status,
  progress,
  report,
  onRetry,
  onLogout,
}: ExtensionBootScreenProps) {
  const isError = status === 'error' && report && !report.ok;
  const pct =
    progress.total > 0
      ? Math.min(100, Math.round((progress.loaded / progress.total) * 100))
      : 0;

  if (isError && report) {
    const failedItems = report.entries.filter((e) => e.status !== 'loaded');
    const loadedItems = report.entries.filter((e) => e.status === 'loaded');

    return (
      <div
        role="alert"
        aria-live="assertive"
        className="flex h-full w-full items-center justify-center overflow-y-auto bg-[#0b111c] p-5 text-slate-100"
      >
        <div className="w-full max-w-2xl rounded-2xl border border-rose-500/35 bg-slate-900/95 p-6 shadow-2xl sm:p-7">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/15 text-rose-400">
              <AlertOctagon className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
                Falha ao carregar extensões na memória
              </h1>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">
                O acesso ao <strong className="font-semibold text-white">Wiki Desktop</strong>{' '}
                foi bloqueado porque nem todas as extensões foram carregadas corretamente na
                memória do navegador.
              </p>
            </div>
          </div>

          {report.fatalError && (
            <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-950/40 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200">
              {report.fatalError}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-slate-800 py-2.5 text-xs text-slate-400 tabular-nums">
            <span>
              Carregadas:{' '}
              <strong className="font-semibold text-emerald-400">
                {report.totalLoaded}/{report.totalExpected}
              </strong>
            </span>
            <span>·</span>
            <span>
              Com erro ou ausentes:{' '}
              <strong className="font-semibold text-rose-400">
                {report.totalFailed}
              </strong>
            </span>
            <span>·</span>
            <span>Verificação: {report.bootedAt}</span>
          </div>

          <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
            {failedItems.map((item) => (
              <div
                key={item.extId}
                className="rounded-xl border border-rose-500/25 bg-slate-950/75 p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                    {item.name}
                  </span>
                  <span className="font-mono-wiki text-[11px] text-slate-400">
                    {item.fileName} · v{item.version}
                  </span>
                </div>
                <p className="mt-1.5 leading-relaxed text-rose-200/90">
                  {item.reason || 'Extensão não carregada.'}
                </p>
              </div>
            ))}

            {loadedItems.length > 0 && (
              <div className="pt-1">
                <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                  Carregadas na memória ({loadedItems.length})
                </p>
                <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/50 text-xs">
                  {loadedItems.map((item) => (
                    <div
                      key={item.extId}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-slate-300"
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="shrink-0 font-mono-wiki text-[11px] text-slate-500 tabular-nums">
                        {item.memoryBytes} B
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair da conta
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-500/25"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Atualizar página
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-[#0b111c] p-6 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-7 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-slate-300/80 bg-white p-1.5 shadow-md">
          <img
            src={ASSETS.coreEmblem}
            alt="Logotipo Wiki Desktop"
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain"
          />
        </div>
        <h1 className="text-lg font-semibold tracking-tight text-white">
          Wiki Desktop
        </h1>
        <p className="mt-1.5 flex items-center justify-center gap-2 text-xs text-slate-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
          Carregando extensões na memória do navegador...
        </p>

        <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-sky-500 transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="truncate">
            {progress.currentName || 'Inicializando registro em memória...'}
          </span>
          <span className="shrink-0 font-mono-wiki tabular-nums">
            {progress.loaded}/{progress.total}
          </span>
        </div>
      </div>
    </div>
  );
}
