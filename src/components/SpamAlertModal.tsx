import { AlertTriangle, Bot, ShieldAlert, ArrowLeft, Flag } from 'lucide-react';
import {
  POSSIBLE_SPAM_SYNTAX,
  SEVERITY_LABELS,
  type SpamScanReport,
  type SpamSeverity,
} from '../lib/spamCheck';

interface SpamAlertModalProps {
  open: boolean;
  actionLabel: 'criar' | 'editar';
  pageTitle: string;
  report: SpamScanReport;
  busy?: boolean;
  onCancel: () => void;
  onIgnoreAndProceed: () => void;
}

function severityStyles(severity: SpamSeverity): string {
  if (severity === 'high') {
    return 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300';
  }
  if (severity === 'medium') {
    return 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }
  return 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300';
}

export function SpamAlertModal({
  open,
  actionLabel,
  pageTitle,
  report,
  busy = false,
  onCancel,
  onIgnoreAndProceed,
}: SpamAlertModalProps) {
  if (!open || !report.hasIssues) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spam-alert-title"
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-amber-500/40 bg-white text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-start gap-3 border-b border-slate-200 bg-amber-500/10 px-5 py-4 dark:border-slate-800">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/20 text-amber-600 dark:text-amber-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="spam-alert-title" className="text-sm font-semibold">
                Alerta dos Robôs Anti-Spam
              </h3>
              <span
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${severityStyles(
                  report.maxSeverity
                )}`}
              >
                Risco {SEVERITY_LABELS[report.maxSeverity]}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Antes de {actionLabel === 'criar' ? 'publicar' : 'salvar as alterações em'}{' '}
              <strong className="font-semibold">"{pageTitle || 'Sem título'}"</strong>,{' '}
              foram detectadas{' '}
              <strong className="font-semibold">{report.findings.length}</strong>{' '}
              irregularidade(s) por {report.botsTriggered.length} robô(s) de verificação.
            </p>
          </div>
        </div>

        {/* Findings List */}
        <div className="max-h-72 space-y-2.5 overflow-y-auto px-5 py-4">
          {report.findings.map((finding, idx) => (
            <div
              key={`${finding.botId}-${idx}`}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <Bot className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  {finding.rule}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono-wiki text-[10px] ${severityStyles(
                    finding.severity
                  )}`}
                >
                  {finding.botHandle}
                </span>
              </div>
              <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-300">
                {finding.detail}
              </p>
            </div>
          ))}
        </div>

        {/* Consequence Notice */}
        <div className="mx-5 mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[11px] leading-relaxed text-rose-900 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <p>
            Ao clicar em <strong>Ignorar</strong>, a predefinição{' '}
            <code className="rounded bg-rose-500/15 px-1 py-0.5 font-mono-wiki text-[10px]">
              {POSSIBLE_SPAM_SYNTAX}
            </code>{' '}
            será adicionada ao topo do artigo marcando-o como possível spam, e a página de notificações da{' '}
            <strong>Administração</strong>, dos <strong>Burocratas</strong> e a{' '}
            <strong>sua própria página de notificações</strong> receberão este alerta.
          </p>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar e corrigir
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onIgnoreAndProceed}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
          >
            <Flag className="h-3.5 w-3.5" />
            {busy ? 'Salvando e notificando...' : 'Ignorar e publicar'}
          </button>
        </div>
      </div>
    </div>
  );
}
