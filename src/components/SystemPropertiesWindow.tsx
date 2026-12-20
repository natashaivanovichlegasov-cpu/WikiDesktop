import { useState } from 'react';
import {
  Folder,
  ExternalLink,
  Copy,
  Check,
  Shield,
  GitBranch,
  Globe,
  FileText,
  Layers,
  FolderOpen,
} from 'lucide-react';
import {
  ECOSYSTEM_FOOTER_HIGHLIGHTS,
  SYSTEM_FOLDER_METADATA,
  WAZZIMAGIYGG_REPOSITORIES,
} from '../lib/ecosystemInfo';
import { getLastExtensionBootReport } from '../services/extensionBootLoader';

type PropertiesTab = 'geral' | 'rodapes' | 'ecossistema' | 'repositorios';

interface SystemPropertiesWindowProps {
  extensionsCount: number;
  pagesCount: number;
  onOpenSystemFolder: () => void;
  onOpenPrivacy?: () => void;
  onClose: () => void;
}

export function SystemPropertiesWindow({
  extensionsCount,
  pagesCount,
  onOpenSystemFolder,
  onOpenPrivacy,
  onClose,
}: SystemPropertiesWindowProps) {
  const [activeTab, setActiveTab] = useState<PropertiesTab>('geral');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    });
  };

  const tabs: Array<{ id: PropertiesTab; label: string }> = [
    { id: 'geral', label: 'Geral' },
    { id: 'rodapes', label: 'Rodapés' },
    { id: 'ecossistema', label: 'Ecossistema' },
    { id: 'repositorios', label: 'Repositórios (3)' },
  ];

  return (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900 dark:bg-[#0f1724] dark:text-slate-100">
      {/* Header summary */}
      <div className="flex items-center gap-3.5 border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/10 text-amber-600 dark:text-amber-300">
          <Folder className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold tracking-tight">
            {SYSTEM_FOLDER_METADATA.folderName}
          </h2>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {SYSTEM_FOLDER_METADATA.typeLabel} · {SYSTEM_FOLDER_METADATA.ecosystemName}
          </p>
        </div>
      </div>

      {/* Tab strip */}
      <div
        role="tablist"
        aria-label="Abas de propriedades da pasta sistema"
        className="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-slate-100/80 px-4 pt-2 dark:border-slate-800 dark:bg-slate-950/50"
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
              className={`rounded-t-lg border-x border-t px-3 py-1.5 text-xs font-medium transition-colors ${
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

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto p-5">
        {activeTab === 'geral' && (
          <div className="space-y-5 text-xs">
            <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">Tipo</dt>
                <dd>{SYSTEM_FOLDER_METADATA.typeLabel}</dd>
              </div>
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">Local</dt>
                <dd className="font-mono-wiki">{SYSTEM_FOLDER_METADATA.location}</dd>
              </div>
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">Conteúdo</dt>
                <dd className="tabular-nums">
                  {extensionsCount} extensões editáveis (.app) · 2 arquivos de texto (.json) ·{' '}
                  {pagesCount} páginas indexadas
                </dd>
              </div>
              {(() => {
                const boot = getLastExtensionBootReport();
                if (!boot) return null;
                return (
                  <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                    <dt className="font-medium text-slate-500 dark:text-slate-400">
                      Memória (Boot)
                    </dt>
                    <dd className="tabular-nums">
                      {boot.totalLoaded}/{boot.totalExpected} extensões carregadas na memória
                      do navegador · {boot.durationMs} ms
                    </dd>
                  </div>
                );
              })()}
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">Subpastas</dt>
                <dd className="space-y-1">
                  {SYSTEM_FOLDER_METADATA.subfolders.map((sub) => (
                    <div key={sub.path} className="flex flex-wrap items-baseline gap-1.5">
                      <span className="font-mono-wiki text-slate-800 dark:text-slate-200">
                        {sub.path}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">· {sub.role}</span>
                    </div>
                  ))}
                </dd>
              </div>
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">Política</dt>
                <dd className="font-mono-wiki">{SYSTEM_FOLDER_METADATA.policyVersion}</dd>
              </div>
              <div className="grid grid-cols-[150px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">Portal Core</dt>
                <dd className="flex flex-wrap items-center gap-3">
                  <a
                    href={SYSTEM_FOLDER_METADATA.portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sky-600 hover:underline dark:text-sky-400"
                  >
                    wazzimagiygg.com
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={SYSTEM_FOLDER_METADATA.corePortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sky-600 hover:underline dark:text-sky-400"
                  >
                    core.wazzimagiygg.com
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </dd>
              </div>
            </dl>

            <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Shield className="h-3.5 w-3.5 text-emerald-500" />
                Resumo dos Rodapés e Conformidade
              </h3>
              <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                {SYSTEM_FOLDER_METADATA.coreNotice}. Esta pasta integra as referências
                institucionais, licenças abertas (CC BY-SA 4.0 e Apache 2.0) e obrigações de
                privacidade compartilhadas pelos três repositórios do ecossistema WazzimaGiygg.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>DPO: {SYSTEM_FOLDER_METADATA.dpoEmail}</span>
                <span>·</span>
                <span>Retenção: {SYSTEM_FOLDER_METADATA.dataRetention}</span>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'rodapes' && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold">
                <FileText className="h-3.5 w-3.5 text-sky-500" />
                Padrão consolidado dos rodapés
              </h3>
              <dl className="divide-y divide-slate-200 dark:divide-slate-800">
                {ECOSYSTEM_FOOTER_HIGHLIGHTS.map((item) => (
                  <div key={item.label} className="py-2 first:pt-0 last:pb-0">
                    <dt className="font-medium text-slate-500 dark:text-slate-400">
                      {item.label}
                    </dt>
                    <dd className="mt-0.5 leading-relaxed text-slate-800 dark:text-slate-200">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {WAZZIMAGIYGG_REPOSITORIES.map((repo) => (
              <section
                key={repo.id}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                  <div>
                    <h4 className="text-sm font-semibold">{repo.displayTitle}</h4>
                    <p className="font-mono-wiki text-[11px] text-slate-500 dark:text-slate-400">
                      {repo.name} · {repo.domain}
                    </p>
                  </div>
                  <a
                    href={repo.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                  >
                    Ver no GitHub
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div className="mt-3 space-y-2.5">
                  <div>
                    <p className="font-medium text-slate-500 dark:text-slate-400">
                      Texto de copyright / aviso
                    </p>
                    <p className="mt-0.5 text-slate-800 dark:text-slate-200">
                      {repo.footerCopyright}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-500 dark:text-slate-400">
                      Licenças exibidas no rodapé
                    </p>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                      {repo.footerLicenses.join(' · ')}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-500 dark:text-slate-400">
                      Conformidade legal
                    </p>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                      {repo.footerCompliance.join(' · ')}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-500 dark:text-slate-400">
                      Selos 88×31 no rodapé
                    </p>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                      {repo.footerBadges.join(' · ')}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium text-slate-500 dark:text-slate-400">
                      Links institucionais
                    </p>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                      {repo.footerLinks.map((lk) =>
                        lk.url ? (
                          <a
                            key={lk.label}
                            href={lk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-sky-600 hover:underline dark:text-sky-400"
                          >
                            {lk.label}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ) : (
                          <span
                            key={lk.label}
                            className="text-slate-600 dark:text-slate-400"
                          >
                            {lk.label}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                  <p className="pt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {repo.footerNotes}
                  </p>
                </div>
              </section>
            ))}
          </div>
        )}

        {activeTab === 'ecossistema' && (
          <div className="space-y-4 text-xs">
            <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
                <Layers className="h-4 w-4 text-sky-500" />
                Visão geral do Ecossistema WazzimaGiygg
              </h3>
              <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                Conjunto de plataformas de enciclopédia colaborativa e ferramentas independentes
                em TypeScript + React + Firebase que adaptam fluxos de MediaWiki, Wikidot e
                Fandom para uma arquitetura serverless leve, com foco em transparência, edição em
                tempo real e conformidade direta com a LGPD e o Marco Civil da Internet.
              </p>
            </section>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                    <th className="px-3.5 py-2.5">Repositório</th>
                    <th className="px-3.5 py-2.5">Domínio</th>
                    <th className="px-3.5 py-2.5">Licença</th>
                    <th className="px-3.5 py-2.5">Último envio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {WAZZIMAGIYGG_REPOSITORIES.map((repo) => (
                    <tr key={repo.id}>
                      <td className="px-3.5 py-2.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {repo.displayTitle}
                        </p>
                        <p className="font-mono-wiki text-[11px] text-slate-500 dark:text-slate-400">
                          {repo.name}
                        </p>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono-wiki text-[11px]">
                        <a
                          href={repo.demoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-600 hover:underline dark:text-sky-400"
                        >
                          {repo.domain}
                        </a>
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                        {repo.license}
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums text-slate-600 dark:text-slate-400">
                        {repo.pushedAt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <h4 className="mb-2 flex items-center gap-1.5 font-semibold">
                <Globe className="h-3.5 w-3.5 text-emerald-500" />
                Marcos legais compartilhados
              </h4>
              <ul className="list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-300">
                {SYSTEM_FOLDER_METADATA.complianceSummary.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {activeTab === 'repositorios' && (
          <div className="space-y-4 text-xs">
            {WAZZIMAGIYGG_REPOSITORIES.map((repo) => (
              <article
                key={repo.id}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                      <GitBranch className="h-4 w-4 shrink-0 text-sky-500" />
                      <span>WazzimaGiygg/{repo.name}</span>
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {repo.displayTitle}
                      {repo.version ? ` · ${repo.version}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(repo.id, repo.repoUrl)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
                    >
                      {copiedId === repo.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-500" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copiar URL
                        </>
                      )}
                    </button>
                    <a
                      href={repo.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-sky-500"
                    >
                      Abrir
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <p className="mt-2.5 leading-relaxed text-slate-700 dark:text-slate-300">
                  {repo.description}
                </p>

                <div className="mt-3 grid gap-2 border-t border-slate-200 pt-2.5 text-[11px] text-slate-600 sm:grid-cols-2 dark:border-slate-800 dark:text-slate-400">
                  <div>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Linguagem:
                    </span>{' '}
                    {repo.language}
                  </div>
                  <div>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Criado / Atualizado:
                    </span>{' '}
                    <span className="tabular-nums">
                      {repo.createdAt} · {repo.pushedAt}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Stack:
                    </span>{' '}
                    {repo.stack.join(' · ')}
                  </div>
                  <div className="sm:col-span-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      Publicação:
                    </span>{' '}
                    <a
                      href={repo.demoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono-wiki text-sky-600 hover:underline dark:text-sky-400"
                    >
                      {repo.demoUrl}
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-slate-100/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenSystemFolder}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-500" />
            Abrir pasta sistema
          </button>
          {onOpenPrivacy && (
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Shield className="h-3.5 w-3.5 text-emerald-500" />
              Privacidade & LGPD
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}
