import React, { Component, type ReactNode } from 'react';
import { RotateCcw, Copy, Check, ChevronDown, ChevronUp } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorTitle: string;
  stopCode: string;
  message: string;
  source: string;
  stack: string;
  occurredAt: string;
  showDetails: boolean;
  copied: boolean;
}

const INITIAL_STATE: State = {
  hasError: false,
  errorTitle: '',
  stopCode: 'UNEXPECTED_SYSTEM_ERROR',
  message: '',
  source: '',
  stack: '',
  occurredAt: '',
  showDetails: false,
  copied: false,
};

function isBenignBrowserNoise(rawMessage: string): boolean {
  const lower = rawMessage.toLowerCase();
  if (!lower.trim()) return true;
  if (lower.includes('resizeobserver loop')) return true;
  if (lower.includes('websocket')) return true;
  if (lower.includes('hmr')) return true;
  if (lower.includes('vite')) return true;
  if (lower.includes('auth/popup-closed-by-user')) return true;
  if (lower.includes('auth/cancelled-popup-request')) return true;
  if (lower === 'script error.') return true;
  return false;
}

function formatErrorMessage(raw: string): {
  stopCode: string;
  message: string;
} {
  try {
    const parsed = JSON.parse(raw) as {
      error?: string;
      operationType?: string;
      path?: string;
    };
    if (parsed.error) {
      return {
        stopCode: 'FIRESTORE_SECURITY_EXCEPTION',
        message: `Operação "${parsed.operationType || 'dados'}" em "${parsed.path || 'banco'}" recusada: ${parsed.error}`,
      };
    }
  } catch {
    // Plain error string
  }
  return {
    stopCode: 'CRITICAL_SYSTEM_EXCEPTION',
    message: raw || 'Erro inesperado na execução do WazzimaGiygg Core.',
  };
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = INITIAL_STATE;

  static getDerivedStateFromError(error: Error): Partial<State> {
    const { stopCode, message } = formatErrorMessage(
      error?.message || 'Erro inesperado na aplicação.'
    );
    return {
      hasError: true,
      errorTitle: 'Falha crítica de renderização',
      stopCode,
      message,
      source: 'React ErrorBoundary',
      stack: error?.stack || '',
      occurredAt: new Date().toLocaleString('pt-BR'),
    };
  }

  componentDidMount(): void {
    window.addEventListener('error', this.handleWindowError);
    window.addEventListener('unhandledrejection', this.handleUnhandledRejection);
  }

  componentWillUnmount(): void {
    window.removeEventListener('error', this.handleWindowError);
    window.removeEventListener(
      'unhandledrejection',
      this.handleUnhandledRejection
    );
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary capturou erro:', error, info);
    if (info.componentStack) {
      this.setState((prev) => ({
        stack: [prev.stack || error?.stack || '', info.componentStack]
          .filter(Boolean)
          .join('\n\n'),
      }));
    }
  }

  handleWindowError = (event: ErrorEvent): void => {
    const rawMsg = event.error?.message || event.message || '';
    if (isBenignBrowserNoise(rawMsg)) return;
    // Ignore simple failed image/resource element loads without JS Error
    if (!event.error && event.target && event.target !== window) return;

    const { stopCode, message } = formatErrorMessage(rawMsg);
    this.setState({
      hasError: true,
      errorTitle: 'Erro inesperado em tempo de execução',
      stopCode,
      message,
      source: event.filename
        ? `${event.filename}${event.lineno ? `:${event.lineno}` : ''}${
            event.colno ? `:${event.colno}` : ''
          }`
        : 'Runtime JavaScript',
      stack: event.error?.stack || '',
      occurredAt: new Date().toLocaleString('pt-BR'),
    });
  };

  handleUnhandledRejection = (event: PromiseRejectionEvent): void => {
    const reason = event.reason;
    const rawMsg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
        ? reason
        : reason
        ? String(reason)
        : '';
    if (isBenignBrowserNoise(rawMsg)) return;

    const { stopCode, message } = formatErrorMessage(rawMsg);
    this.setState({
      hasError: true,
      errorTitle: 'Promessa assíncrona não tratada',
      stopCode:
        stopCode === 'CRITICAL_SYSTEM_EXCEPTION'
          ? 'UNHANDLED_ASYNC_EXCEPTION'
          : stopCode,
      message,
      source: 'Promise Rejection',
      stack: reason instanceof Error ? reason.stack || '' : '',
      occurredAt: new Date().toLocaleString('pt-BR'),
    });
  };

  handleReload = (): void => {
    this.setState(INITIAL_STATE);
    window.location.reload();
  };

  handleCopyReport = (): void => {
    const report = [
      'WazzimaGiygg Core — Relatório de Erro (Tela Azul)',
      `Código de parada: ${this.state.stopCode}`,
      `Título: ${this.state.errorTitle}`,
      `Origem: ${this.state.source}`,
      `Data/Hora: ${this.state.occurredAt}`,
      `Mensagem: ${this.state.message}`,
      this.state.stack ? `\nDetalhes técnicos:\n${this.state.stack}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    void navigator.clipboard?.writeText(report).then(() => {
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2000);
    });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed inset-0 z-[9999] flex flex-col justify-center overflow-y-auto bg-[#0078d7] px-6 py-10 text-white sm:px-14 lg:px-24"
        >
          <div className="mx-auto w-full max-w-4xl">
            <p className="mb-4 select-none text-7xl font-light leading-none tracking-tight sm:text-8xl">
              :(
            </p>

            <h1 className="max-w-3xl text-2xl font-normal leading-snug sm:text-3xl">
              O WazzimaGiygg Core encontrou um problema inesperado e interrompeu a
              operação para proteger o sistema.
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/95 sm:text-lg">
              Atualize a página para reiniciar o ambiente e continuar trabalhando.
            </p>

            <div className="mt-7 rounded-xl border border-white/25 bg-[#005a9e]/80 p-4 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/20 pb-2">
                <span className="font-semibold">
                  {this.state.errorTitle || 'Erro crítico do sistema'}
                </span>
                <span className="font-mono-wiki text-xs text-white/80 tabular-nums">
                  {this.state.occurredAt}
                </span>
              </div>
              <p className="mt-2.5 break-words font-mono-wiki text-xs leading-relaxed text-white/95">
                {this.state.message}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/85">
                <span>
                  Código de parada:{' '}
                  <strong className="font-mono-wiki font-semibold text-white">
                    {this.state.stopCode}
                  </strong>
                </span>
                {this.state.source && (
                  <span>
                    Origem:{' '}
                    <span className="font-mono-wiki text-white">
                      {this.state.source}
                    </span>
                  </span>
                )}
              </div>

              {this.state.stack && (
                <div className="mt-3 border-t border-white/15 pt-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      this.setState((s) => ({ showDetails: !s.showDetails }))
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90 hover:text-white hover:underline"
                  >
                    {this.state.showDetails ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" />
                        Ocultar detalhes técnicos
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" />
                        Mostrar detalhes técnicos
                      </>
                    )}
                  </button>
                  {this.state.showDetails && (
                    <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-[#003e6b]/85 p-3 font-mono-wiki text-[11px] leading-relaxed text-white/90 whitespace-pre-wrap break-words">
                      {this.state.stack}
                    </pre>
                  )}
                </div>
              )}
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#005a9e] shadow-sm transition-colors hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <RotateCcw className="h-4 w-4" />
                Atualizar página
              </button>
              <button
                type="button"
                onClick={this.handleCopyReport}
                className="inline-flex items-center gap-2 rounded-lg border border-white/40 bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {this.state.copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Relatório copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copiar relatório do erro
                  </>
                )}
              </button>
            </div>

            <p className="mt-6 text-xs text-white/75">
              Se o problema persistir após atualizar a página, copie o relatório acima e
              verifique sua sessão ou conexão com o servidor.
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
