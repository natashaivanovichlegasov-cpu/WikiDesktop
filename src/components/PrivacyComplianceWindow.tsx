import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ShieldCheck,
  Download,
  User as UserIcon,
  Cookie,
  Scale,
  Globe,
  RotateCcw,
  Check,
  Mail,
  AlertTriangle,
  Copy,
} from 'lucide-react';
import type {
  AppNotification,
  PrivateUser,
  PublicUser,
  ThemeMode,
  WallpaperId,
  WikiPage,
} from '../types/wiki';
import {
  downloadJsonFile,
  EU_COMPLIANCE_MATRIX,
  LGPD_MCI_MATRIX,
  PRIVACY_LEGAL_METADATA,
  type PrivacyConsentPreferences,
  savePrivacyConsent,
} from '../lib/privacyCompliance';

type PrivacyTab = 'resumo' | 'consentimento' | 'meus-dados' | 'lgpd-mci' | 'ue';

interface PrivacyComplianceWindowProps {
  user: User;
  publicUser: PublicUser | null;
  privateUser: PrivateUser | null;
  wallpaper: WallpaperId;
  theme: ThemeMode;
  drafts: WikiPage[];
  notifications: AppNotification[];
  consent: PrivacyConsentPreferences | null;
  onConsentUpdated: (next: PrivacyConsentPreferences) => void;
  onRevokeConsent: () => void;
  onOpenUserProfile: () => void;
}

export function PrivacyComplianceWindow({
  user,
  publicUser,
  privateUser,
  wallpaper,
  theme,
  drafts,
  notifications,
  consent,
  onConsentUpdated,
  onRevokeConsent,
  onOpenUserProfile,
}: PrivacyComplianceWindowProps) {
  const [activeTab, setActiveTab] = useState<PrivacyTab>('resumo');
  const [prefToggle, setPrefToggle] = useState(consent?.preferences ?? true);
  const [extToggle, setExtToggle] = useState(consent?.externalIntegrations ?? true);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const showFeedback = (msg: string) => {
    setSavedFeedback(msg);
    window.setTimeout(() => setSavedFeedback((cur) => (cur === msg ? null : cur)), 2800);
  };

  const handleSavePreferences = () => {
    const updated = savePrivacyConsent({
      preferences: prefToggle,
      externalIntegrations: extToggle,
    });
    onConsentUpdated(updated);
    showFeedback('Preferências de consentimento salvas com sucesso.');
  };

  const handleExportMyData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      policyVersion: PRIVACY_LEGAL_METADATA.policyVersion,
      legalBasis: ['LGPD Art. 18 (V) — Portabilidade', 'GDPR Art. 20 — Data Portability'],
      auth: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        emailVerified: user.emailVerified,
      },
      publicProfile: publicUser,
      privatePreferences: {
        wallpaper,
        theme,
        watchlistCount: privateUser?.watchlist?.length ?? 0,
        watchlist: privateUser?.watchlist ?? [],
      },
      consent,
      drafts: drafts.map((d) => ({
        id: d.id,
        slug: d.slug,
        title: d.title,
        namespace: d.namespace,
        status: d.status,
      })),
      notificationsCount: notifications.length,
    };
    downloadJsonFile(
      `meus-dados-wiki-desktop-${user.uid.slice(0, 8)}.json`,
      payload
    );
    showFeedback('Arquivo de portabilidade (.json) gerado e baixado.');
  };

  const handleCopyDpo = () => {
    void navigator.clipboard?.writeText(PRIVACY_LEGAL_METADATA.dpoEmail).then(() => {
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    });
  };

  const tabs: Array<{ id: PrivacyTab; label: string }> = [
    { id: 'resumo', label: 'Resumo & DPO' },
    { id: 'consentimento', label: 'Cookies / ePrivacy' },
    { id: 'meus-dados', label: 'Meus Dados' },
    { id: 'lgpd-mci', label: 'LGPD & Marco Civil' },
    { id: 'ue', label: 'Leis Europeias' },
  ];

  const dpoMailto = `mailto:${PRIVACY_LEGAL_METADATA.dpoEmail}?subject=${encodeURIComponent(
    `Solicitação LGPD / RGPD — Wiki Desktop (${user.uid.slice(0, 8)})`
  )}&body=${encodeURIComponent(
    `Olá Encarregado (DPO),\n\nSolicito atendimento referente aos meus dados no Wiki Desktop.\nUID da conta: ${user.uid}\nE-mail: ${user.email || 'não informado'}\nTipo de solicitação (acesso / retificação / eliminação / oposição / DSA):\n\nDescrição:\n`
  )}`;

  return (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900 dark:bg-[#0f1724] dark:text-slate-100">
      {/* Header */}
      <div className="flex items-center gap-3.5 border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold tracking-tight">
            Central de Privacidade e Conformidade
          </h2>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            LGPD · Marco Civil da Internet · RGPD/GDPR · ePrivacy · DSA · NIS2
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Seções da Central de Privacidade"
        className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-200 bg-slate-100/80 px-4 pt-2 dark:border-slate-800 dark:bg-slate-950/50"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 rounded-t-lg border-x border-t px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-[#0f1724] dark:text-slate-100'
                  : 'border-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {savedFeedback && (
        <div className="border-b border-emerald-500/25 bg-emerald-500/10 px-5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          {savedFeedback}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-5 text-xs">
        {activeTab === 'resumo' && (
          <div className="space-y-4">
            <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="grid grid-cols-[160px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Versão da política
                </dt>
                <dd className="font-mono-wiki">{PRIVACY_LEGAL_METADATA.policyVersion}</dd>
              </div>
              <div className="grid grid-cols-[160px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Encarregado (DPO)
                </dt>
                <dd className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-wiki">{PRIVACY_LEGAL_METADATA.dpoEmail}</span>
                  <button
                    type="button"
                    onClick={handleCopyDpo}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-500" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copiar
                      </>
                    )}
                  </button>
                </dd>
              </div>
              <div className="grid grid-cols-[160px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Retenção legal
                </dt>
                <dd>
                  {PRIVACY_LEGAL_METADATA.retentionMonths} meses para registros de aplicação
                  (Art. 15 do Marco Civil da Internet — Lei nº 12.965/2014)
                </dd>
              </div>
              <div className="grid grid-cols-[160px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Exposição de IP
                </dt>
                <dd>
                  Nenhuma — endereços IP não são exibidos em verbetes, revisões ou discussões.
                </dd>
              </div>
              <div className="grid grid-cols-[160px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Consentimento atual
                </dt>
                <dd>
                  {consent
                    ? `Essenciais: ativo · Preferências: ${
                        consent.preferences ? 'ativo' : 'recusado'
                      } · Externos: ${consent.externalIntegrations ? 'ativo' : 'recusado'}`
                    : 'Pendente'}
                </dd>
              </div>
            </dl>

            <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <h3 className="mb-2 text-xs font-semibold">
                Normas contempladas pelo Wiki Desktop
              </h3>
              <ul className="list-disc space-y-1 pl-5 leading-relaxed text-slate-600 dark:text-slate-300">
                <li>{PRIVACY_LEGAL_METADATA.laws.lgpd}</li>
                <li>{PRIVACY_LEGAL_METADATA.laws.marcoCivil}</li>
                <li>{PRIVACY_LEGAL_METADATA.laws.gdpr}</li>
                <li>{PRIVACY_LEGAL_METADATA.laws.ePrivacy}</li>
                <li>{PRIVACY_LEGAL_METADATA.laws.dsa}</li>
                <li>{PRIVACY_LEGAL_METADATA.laws.nis2}</li>
              </ul>
            </section>
          </div>
        )}

        {activeTab === 'consentimento' && (
          <div className="space-y-4">
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="flex items-start justify-between gap-4 p-4">
                <div>
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Cookie className="h-3.5 w-3.5 text-amber-500" />
                    Cookies e armazenamento essenciais
                  </p>
                  <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                    Autenticação Google/Firebase, proteção de sessão e carregamento das
                    extensões obrigatórias em memória. Não podem ser desativados.
                  </p>
                </div>
                <span className="shrink-0 font-medium text-emerald-600 dark:text-emerald-400">
                  Obrigatório
                </span>
              </div>

              <label className="flex cursor-pointer items-start justify-between gap-4 p-4">
                <div>
                  <p className="font-semibold">Preferências de interface</p>
                  <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                    Salva tema claro/escuro, papel de parede e organização dos ícones na área
                    de trabalho.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={prefToggle}
                  onChange={(e) => setPrefToggle(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-sky-600"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 p-4">
                <div>
                  <p className="font-semibold">Integrações e conteúdo externo</p>
                  <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                    Exibição de mídias externas em artigos e atalhos para os repositórios
                    oficiais do ecossistema WazzimaGiygg.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={extToggle}
                  onChange={(e) => setExtToggle(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-sky-600"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {!confirmRevoke ? (
                <button
                  type="button"
                  onClick={() => setConfirmRevoke(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 font-medium text-rose-700 hover:bg-rose-500/15 dark:text-rose-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Revogar consentimento
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-rose-800 dark:text-rose-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>O aviso inicial será reexibido.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmRevoke(false);
                      onRevokeConsent();
                    }}
                    className="rounded bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRevoke(false)}
                    className="rounded px-2 py-1 text-[11px] hover:bg-rose-500/20"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleSavePreferences}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-500"
              >
                <Check className="h-3.5 w-3.5" />
                Salvar preferências
              </button>
            </div>
          </div>
        )}

        {activeTab === 'meus-dados' && (
          <div className="space-y-4">
            <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">UID</dt>
                <dd className="break-all font-mono-wiki">{user.uid}</dd>
              </div>
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Nome público
                </dt>
                <dd>{publicUser?.displayName || user.displayName || 'Não definido'}</dd>
              </div>
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  E-mail (privado)
                </dt>
                <dd className="font-mono-wiki">{user.email || 'Não disponível'}</dd>
              </div>
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Registros pessoais
                </dt>
                <dd className="tabular-nums">
                  {drafts.length} rascunhos · {privateUser?.watchlist?.length ?? 0} vigias ·{' '}
                  {notifications.length} notificações
                </dd>
              </div>
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Preferências
                </dt>
                <dd>
                  Tema: {theme === 'dark' ? 'Escuro' : 'Claro'} · Papel de parede: {wallpaper}
                </dd>
              </div>
            </dl>

            <div className="grid gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={handleExportMyData}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                <Download className="h-4 w-4 text-sky-500" />
                Exportar dados (.json)
              </button>
              <button
                type="button"
                onClick={onOpenUserProfile}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                <UserIcon className="h-4 w-4 text-emerald-500" />
                Retificar perfil
              </button>
              <a
                href={dpoMailto}
                className="flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-3.5 py-2.5 font-semibold text-white hover:bg-sky-500"
              >
                <Mail className="h-4 w-4" />
                Contatar DPO
              </a>
            </div>
          </div>
        )}

        {activeTab === 'lgpd-mci' && (
          <div className="space-y-3">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Scale className="h-4 w-4 text-sky-500" />
              Conformidade Brasil — LGPD e Marco Civil da Internet
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
              <table className="w-full min-w-[520px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                    <th className="px-3.5 py-2.5">Norma</th>
                    <th className="px-3.5 py-2.5">Requisito</th>
                    <th className="px-3.5 py-2.5">Aplicação no Wiki Desktop</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {LGPD_MCI_MATRIX.map((row) => (
                    <tr key={row.norm}>
                      <td className="px-3.5 py-2.5 font-mono-wiki text-[11px] font-medium">
                        {row.norm}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium">{row.topic}</td>
                      <td className="px-3.5 py-2.5 leading-relaxed text-slate-600 dark:text-slate-300">
                        {row.implementation}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'ue' && (
          <div className="space-y-3">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Globe className="h-4 w-4 text-emerald-500" />
              Conformidade Europeia — RGPD, ePrivacy, DSA e NIS2
            </h3>
            <div className="space-y-3">
              {EU_COMPLIANCE_MATRIX.map((item) => (
                <section
                  key={item.norm}
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="text-sm font-semibold">{item.norm}</h4>
                    <span className="font-mono-wiki text-[11px] text-slate-500 dark:text-slate-400">
                      {item.scope}
                    </span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.implementation}
                  </p>
                </section>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
