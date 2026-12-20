import { Cookie, ShieldCheck, AlertTriangle, Lock, Check } from 'lucide-react';

interface CookieOverlayProps {
  onAccept: () => void;
}

export function CookieOverlay({ onAccept }: CookieOverlayProps) {
  return (
    <div
      id="cookieOverlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-title"
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-700/70 bg-slate-900/95 p-6 shadow-2xl md:p-8">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-800/80 text-amber-300">
            <Cookie className="h-5 w-5" />
          </div>
          <div>
            <h2 id="cookie-title" className="text-xl font-semibold text-white">
              Aviso de Cookies Obrigatórios
            </h2>
            <p className="text-xs text-slate-400">
              WazzimaGiygg Core · Autenticação e Preferências
            </p>
          </div>
        </div>

        <p className="mb-4 text-sm leading-relaxed text-slate-300">
          Para garantir o funcionamento adequado e a segurança do sistema{' '}
          <strong className="font-semibold text-white">WazzimaGiygg Core</strong>,
          utilizamos armazenamento local e cookies essenciais que são{' '}
          <strong className="font-semibold text-white">obrigatórios</strong> para sua
          experiência.
        </p>

        <div className="mb-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-slate-200">
            <ShieldCheck className="h-4 w-4 text-sky-400" />
            Recursos essenciais utilizados
          </h3>
          <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
            <li>
              <strong className="font-medium text-white">Autenticação Firebase</strong> — Gerenciar seu login Google e sessão ativa
            </li>
            <li>
              <strong className="font-medium text-white">Preferências do Desktop</strong> — Salvar posição dos ícones e atalhos
            </li>
            <li>
              <strong className="font-medium text-white">Configurações de Interface</strong> — Lembrar tema e papel de parede
            </li>
            <li>
              <strong className="font-medium text-white">Segurança</strong> — Proteger contra acessos não autorizados
            </li>
          </ul>
        </div>

        <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>
            Estes cookies são essenciais e não podem ser desativados, pois são necessários
            para o funcionamento básico da plataforma.
          </span>
        </div>

        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
          <button
            id="rejectCookies"
            type="button"
            disabled
            className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-slate-700/70 bg-slate-800/50 px-4 py-2.5 text-sm font-medium text-slate-400 opacity-75"
          >
            Necessário
          </button>
          <button
            id="acceptCookies"
            type="button"
            onClick={onAccept}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <Check className="h-4 w-4" />
            Entendi e Continuar
          </button>
        </div>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
          <Lock className="h-3.5 w-3.5" />
          Seus dados estão protegidos conforme nossa Política de Privacidade
        </p>
      </div>
    </div>
  );
}
