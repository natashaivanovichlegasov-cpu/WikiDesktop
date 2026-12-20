import { Shield, LogIn, BookOpen, History, Layers } from 'lucide-react';
import { ASSETS } from '../lib/assets';

interface LoginScreenProps {
  onLogin: () => void;
  loading: boolean;
  error: string | null;
}

export function LoginScreen({ onLogin, loading, error }: LoginScreenProps) {
  return (
    <div
      id="login-screen"
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0a0f1a] p-6"
    >
      <img
        src={ASSETS.loginBackdrop}
        alt="Atrio de biblioteca arquivística ao anoitecer"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#070b14]/95 via-[#0a101d]/75 to-[#070b14]/85" />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-700/60 bg-slate-900/80 p-8 shadow-2xl backdrop-blur-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-slate-300/80 bg-white p-1.5 shadow-lg">
            <img
              src={ASSETS.coreEmblem}
              alt="Logotipo WazzimaGiygg Core"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          </div>
          <h1
            className="text-2xl font-bold tracking-tight text-white"
            style={{ textWrap: 'balance' }}
          >
            Wiki Not Pedia WZZM
          </h1>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-300">
            O login é obrigatório para entrar na página. Conecte-se com sua conta Google para
            acessar o <strong className="font-medium text-white">WazzimaGiygg Core</strong>.
          </p>
        </div>

        <div className="mb-6 space-y-2.5 border-y border-slate-800/80 py-4 text-xs text-slate-300">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 shrink-0 text-sky-400" />
            <span>Infoboxes estruturados, namespaces e links internos</span>
          </div>
          <div className="flex items-center gap-2.5">
            <History className="h-4 w-4 shrink-0 text-sky-400" />
            <span>Histórico de revisões com comparador de diferenças</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Layers className="h-4 w-4 shrink-0 text-sky-400" />
            <span>Janelas flutuantes e ícones salvos no Firebase</span>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-200">
            {error}
          </div>
        )}

        <button
          id="loginBtn"
          type="button"
          onClick={onLogin}
          disabled={loading}
          className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-slate-900 shadow-sm transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:cursor-wait disabled:opacity-70"
        >
          <LogIn className="h-4 w-4" />
          {loading ? 'Conectando ao Google...' : 'Entrar com Google'}
        </button>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
          <Shield className="h-3.5 w-3.5" />
          E onde o rei é um mentiroso, o rebelde é a verdade.
        </p>
      </div>
    </div>
  );
}
