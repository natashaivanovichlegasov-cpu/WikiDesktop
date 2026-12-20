import { useState } from 'react';
import {
  Cookie,
  ShieldCheck,
  SlidersHorizontal,
  Lock,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  PRIVACY_LEGAL_METADATA,
  type PrivacyConsentPreferences,
  savePrivacyConsent,
} from '../lib/privacyCompliance';

interface CookieOverlayProps {
  onAccept: (consent: PrivacyConsentPreferences) => void;
}

export function CookieOverlay({ onAccept }: CookieOverlayProps) {
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [preferences, setPreferences] = useState(true);
  const [externalIntegrations, setExternalIntegrations] = useState(true);
  const [showPolicySummary, setShowPolicySummary] = useState(false);

  const handleEssentialOnly = () => {
    const saved = savePrivacyConsent({
      preferences: false,
      externalIntegrations: false,
    });
    onAccept(saved);
  };

  const handleSaveCustom = () => {
    const saved = savePrivacyConsent({
      preferences,
      externalIntegrations,
    });
    onAccept(saved);
  };

  const handleAcceptAll = () => {
    const saved = savePrivacyConsent({
      preferences: true,
      externalIntegrations: true,
    });
    onAccept(saved);
  };

  return (
    <div
      id="cookieOverlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-title"
      className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-700/70 bg-slate-900/95 p-6 shadow-2xl md:p-7">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-800/80 text-amber-300">
            <Cookie className="h-5 w-5" />
          </div>
          <div>
            <h2 id="cookie-title" className="text-xl font-semibold text-white">
              Privacidade e Consentimento de Cookies
            </h2>
            <p className="text-xs text-slate-400">
              {PRIVACY_LEGAL_METADATA.siteName} · LGPD, Marco Civil e Leis Europeias (RGPD /
              ePrivacy / DSA / NIS2)
            </p>
          </div>
        </div>

        <p className="mb-4 text-sm leading-relaxed text-slate-300">
          O <strong className="font-semibold text-white">Wiki Desktop</strong> utiliza
          armazenamento essencial estritamente necessário para autenticação Google e
          segurança da sessão. Você pode escolher se autoriza os recursos opcionais abaixo
          conforme a <strong className="font-medium text-white">LGPD</strong>, o{' '}
          <strong className="font-medium text-white">Marco Civil da Internet</strong> e a{' '}
          <strong className="font-medium text-white">Diretiva ePrivacy / RGPD</strong>.
        </p>

        {/* Quick toggle summary */}
        <div className="mb-4 divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60 text-xs">
          <div className="flex items-start justify-between gap-3 p-3.5">
            <div>
              <p className="font-semibold text-white">Essenciais (obrigatórios)</p>
              <p className="mt-0.5 leading-relaxed text-slate-400">
                Autenticação Firebase/Google, validação das extensões em memória e proteção
                contra acessos não autorizados.
              </p>
            </div>
            <span className="shrink-0 font-medium text-emerald-400">Sempre ativo</span>
          </div>

          {customizeOpen && (
            <>
              <label className="flex cursor-pointer items-start justify-between gap-3 p-3.5">
                <div>
                  <p className="font-semibold text-white">Preferências de interface</p>
                  <p className="mt-0.5 leading-relaxed text-slate-400">
                    Memoriza tema claro/escuro, papel de parede e posição dos ícones do
                    desktop.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences}
                  onChange={(e) => setPreferences(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-sky-500"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-3 p-3.5">
                <div>
                  <p className="font-semibold text-white">Integrações e links externos</p>
                  <p className="mt-0.5 leading-relaxed text-slate-400">
                    Permite carregamento de imagens externas em infoboxes e links diretos
                    aos repositórios WazzimaGiygg.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={externalIntegrations}
                  onChange={(e) => setExternalIntegrations(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-sky-500"
                />
              </label>
            </>
          )}
        </div>

        {/* Policy summary collapsible */}
        <div className="mb-5">
          <button
            type="button"
            onClick={() => setShowPolicySummary((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 hover:underline"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Resumo legal (LGPD, Marco Civil, RGPD, DSA e NIS2)
            {showPolicySummary ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
          {showPolicySummary && (
            <div className="mt-2 space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-[11px] leading-relaxed text-slate-300">
              <p>
                <strong className="text-white">LGPD (Lei nº 13.709/2018):</strong> acesso,
                correção, portabilidade em JSON, revogação e eliminação disponíveis na
                Central de Privacidade.
              </p>
              <p>
                <strong className="text-white">
                  Marco Civil (Lei nº 12.965/2014):
                </strong>{' '}
                sem exposição pública de IPs; retenção de referência de{' '}
                {PRIVACY_LEGAL_METADATA.retentionMonths} meses (Art. 15).
              </p>
              <p>
                <strong className="text-white">UE (RGPD, ePrivacy, DSA, NIS2):</strong>{' '}
                consentimento granular, transparência de revisões, canal de moderação e
                validação de segurança.
              </p>
              <p className="text-slate-400">
                DPO: {PRIVACY_LEGAL_METADATA.dpoEmail} · Política{' '}
                {PRIVACY_LEGAL_METADATA.policyVersion}
              </p>
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          <button
            id="rejectCookies"
            type="button"
            onClick={handleEssentialOnly}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3.5 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700"
          >
            Apenas essenciais
          </button>

          {customizeOpen ? (
            <button
              type="button"
              onClick={handleSaveCustom}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2.5 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-500/25"
            >
              <Check className="h-3.5 w-3.5" />
              Salvar escolha
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Personalizar
            </button>
          )}

          <button
            id="acceptCookies"
            type="button"
            onClick={handleAcceptAll}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            <Check className="h-3.5 w-3.5" />
            Aceitar todos
          </button>
        </div>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
          <Lock className="h-3 w-3" />
          Você pode alterar ou revogar seu consentimento a qualquer momento na Central de
          Privacidade.
        </p>
      </div>
    </div>
  );
}
