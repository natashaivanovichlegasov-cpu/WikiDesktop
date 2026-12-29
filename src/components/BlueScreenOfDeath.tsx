import React, { useEffect, useState } from 'react';
import type { PromptwCrashInfo } from '../lib/promptwLogger';

interface BlueScreenOfDeathProps {
  crash: PromptwCrashInfo;
}

function formatUptime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Full-screen Windows-style BSOD softlock triggered when the protected `promptw`
 * daemon is killed via `taskkill promptw`. Intentionally provides no close or
 * resume button so the user must refresh the browser (F5 / Ctrl+R).
 */
export function BlueScreenOfDeath({ crash }: BlueScreenOfDeathProps) {
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    // Animate dump progress and permanently lock at 100%
    const timer = window.setInterval(() => {
      setPercent((prev) => {
        if (prev >= 100) {
          window.clearInterval(timer);
          return 100;
        }
        const step = prev < 35 ? 7 : prev < 75 ? 11 : prev < 94 ? 4 : 2;
        return Math.min(100, prev + step);
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    // Lock all keyboard shortcuts except browser refresh (F5 / Ctrl+R / Cmd+R)
    const lockKeys = (e: KeyboardEvent) => {
      const isRefresh =
        e.key === 'F5' ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r');
      if (isRefresh) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', lockKeys, true);
    return () => window.removeEventListener('keydown', lockKeys, true);
  }, []);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Tela azul do sistema — erro crítico"
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-[999999] flex select-none flex-col justify-center overflow-y-auto bg-[#0078D7] px-6 py-10 text-white sm:px-14 md:px-24"
    >
      <div className="mx-auto w-full max-w-4xl">
        <div className="mb-6 text-[76px] leading-none font-light tracking-tight sm:text-[108px]">
          :(
        </div>

        <h1 className="max-w-3xl text-xl leading-snug font-normal sm:text-[28px]">
          O WazzimaGiygg Core encontrou um problema crítico e precisa ser recarregado.
          O processo essencial <span className="font-mono font-semibold">promptw.exe</span>{' '}
          foi encerrado inesperadamente e o sistema entrou em softlock.
        </h1>

        <p className="mt-6 text-lg font-light sm:text-2xl">
          {percent < 100
            ? `${percent}% concluído`
            : '100% concluído — sistema travado aguardando atualização do navegador'}
        </p>

        <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-start">
          {/* Decorative deterministic SVG matrix (no external network requests) */}
          <div
            aria-hidden="true"
            className="flex h-24 w-24 shrink-0 items-center justify-center bg-white p-2 sm:h-28 sm:w-28"
          >
            <svg viewBox="0 0 21 21" className="h-full w-full fill-[#0078D7]">
              <path d="M0 0h7v7H0V0zm1 1v5h5V1H1zm1 1h3v3H2V2zm12-2h7v7h-7V0zm1 1v5h5V1h-5zm1 1h3v3h-3V2zM0 14h7v7H0v-7zm1 1v5h5v-5H1zm1 1h3v3H2v-3z" />
              <rect x="9" y="1" width="1" height="2" />
              <rect x="11" y="0" width="1" height="3" />
              <rect x="9" y="5" width="3" height="1" />
              <rect x="8" y="8" width="2" height="2" />
              <rect x="12" y="8" width="3" height="1" />
              <rect x="16" y="9" width="2" height="2" />
              <rect x="19" y="8" width="2" height="3" />
              <rect x="2" y="9" width="4" height="1" />
              <rect x="0" y="11" width="3" height="1" />
              <rect x="5" y="11" width="2" height="2" />
              <rect x="9" y="11" width="3" height="3" />
              <rect x="13" y="12" width="2" height="2" />
              <rect x="16" y="13" width="3" height="2" />
              <rect x="9" y="16" width="2" height="2" />
              <rect x="12" y="15" width="3" height="1" />
              <rect x="14" y="17" width="2" height="4" />
              <rect x="18" y="17" width="3" height="1" />
              <rect x="17" y="19" width="2" height="2" />
              <rect x="8" y="19" width="4" height="2" />
            </svg>
          </div>

          <div className="space-y-1.5 text-sm leading-relaxed text-white/95 sm:text-[15px]">
            <p>
              Para recuperar a área de trabalho, <strong>atualize a página do navegador</strong>{' '}
              pressionando <kbd className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-xs">F5</kbd>{' '}
              ou <kbd className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-xs">Ctrl+R</kbd>.
            </p>
            <p className="text-white/85">
              Se você procurar informações sobre este evento, informe este código de parada:
            </p>
            <p className="font-mono text-sm font-semibold tracking-wide">
              Código de parada: {crash.stopCode} ({crash.stopHex})
            </p>
            <p className="font-mono text-xs text-white/85">
              Processo fatal: promptw.exe (PID 4) · Tempo ativo: {formatUptime(crash.uptimeMs)} ·{' '}
              Eventos coletados: {crash.totalLogs} · {crash.crashedAt}
            </p>
          </div>
        </div>

        {crash.lastEntries.length > 0 && (
          <div className="mt-8 rounded border border-white/25 bg-[#005A9E]/75 p-4 font-mono text-[11px] leading-relaxed text-white/90">
            <div className="mb-1.5 font-semibold tracking-wider text-white uppercase">
              Últimos registros do daemon promptw antes da falha:
            </div>
            {crash.lastEntries.map((entry) => (
              <div key={entry.id} className="truncate">
                [{entry.timestamp}] [{entry.level.toUpperCase()}] {entry.source}: {entry.message}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
