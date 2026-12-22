import { useState } from 'react';
import {
  BookOpen,
  Compass,
  Archive,
  History,
  FilePlus,
  Code2,
  Users,
  Settings,
  Database,
  FolderOpen,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
  Image as ImageIcon,
  Newspaper,
  Library,
} from 'lucide-react';
import type { DesktopShortcutDef } from '../types/wiki';

interface ShortcutPropertiesWindowProps {
  shortcut: DesktopShortcutDef;
  position: { x: number; y: number };
  onLaunch: () => void;
  onClose: () => void;
}

const SHORTCUT_DESCRIPTIONS: Record<string, string> = {
  'wiki-home':
    'Abre a página principal do Wiki Desktop com infoboxes, namespaces, sumário automático e links internos.',
  'explorer-index':
    'Abre o Índice Geral e as Categorias da wiki dentro do Navegador de Arquivos unificado.',
  'archive-manifesto':
    'Acessa diretamente o documento de arquivo central (arquivo:refutacao-chronus) no leitor da wiki.',
  'recent-changes':
    'Abre o registro de artigos e alterações recentes organizados como arquivos no navegador unificado.',
  'new-page':
    'Abre o assistente de criação para publicar um novo artigo ou rascunho no banco Firebase.',
  'syntax-sandbox':
    'Abre o Laboratório Wikitext para testar marcações MediaWiki, Wikidot e predefinições em tempo real.',
  contributors:
    'Exibe o diretório de contribuidores da wiki dentro do navegador unificado.',
  'system-settings':
    'Abre as configurações da wiki, papel de parede, tema claro/escuro e organização dos ícones.',
  'system-files':
    'Abre o Navegador de Arquivos unificado na pasta Raiz (/) com atalho para todos os setores do sistema.',
  'db-browser':
    'Abre o gerenciamento do banco de dados Firebase Firestore com coleções como pastas e documentos como arquivos de texto (.json).',
  'bureaucrat-admin':
    'Abre a área restrita de Gestão de Usuários para Administradores e Burocratas editarem funções (de Administrador até Banido ou Bloqueado), enviarem avisos e consultarem logs de auditoria.',
  'paint-editor':
    'Abre o Editor de Imagens para desenhar, redimensionar, importar/exportar arquivos JSON (wazzima-paint-json/v1) e anexá-los ao banco de dados para uso nos artigos.',
  'news-importer':
    'Consulta feeds públicos em tempo real (Google Notícias, G1, Agência Brasil, BBC Brasil, CNN Brasil e Tecnoblog) e importa notícias recentes e atuais diretamente como artigos da wiki.',
  'repo-explorer':
    'Explora e importa artigos científicos de 14 repositórios abertos (Crossref, arXiv, Europe PMC, DOAJ, Zenodo, PLOS, HAL, DataCite, PubMed, OpenAIRE, ERIC, INSPIRE-HEP, NASA NTRS e World Bank) com citações prontas em ABNT, APA, Vancouver, MLA, Chicago e BibTeX.',
};

const ACTION_KIND_LABELS: Record<DesktopShortcutDef['actionKind'], string> = {
  wiki: 'Artigo da Wiki',
  explorer: 'Pasta de Índice & Categorias',
  recent: 'Artigos Recentes',
  contributors: 'Diretório de Contribuidores',
  sandbox: 'Laboratório Wikitext',
  paint: 'Editor de Imagens (JSON)',
  news: 'Central de Notícias Recentes',
  repos: 'Explorador de Repositórios Científicos',
  settings: 'Configurações da Wiki',
  newpage: 'Criador de Nova Página',
  dbbrowser: 'Navegador Firebase (.json)',
  filebrowser: 'Navegador de Arquivos Unificado',
  properties: 'Janela de Propriedades',
  privacy: 'Central de Privacidade e Conformidade',
  usermgmt: 'Gestão de Usuários (Admin / Burocrata)',
};

function renderLargeIcon(kind: DesktopShortcutDef['icon']) {
  switch (kind) {
    case 'book':
      return <BookOpen className="h-6 w-6 text-sky-500" />;
    case 'compass':
      return <Compass className="h-6 w-6 text-indigo-500" />;
    case 'archive':
      return <Archive className="h-6 w-6 text-amber-500" />;
    case 'history':
      return <History className="h-6 w-6 text-emerald-500" />;
    case 'filePlus':
      return <FilePlus className="h-6 w-6 text-cyan-500" />;
    case 'code':
      return <Code2 className="h-6 w-6 text-sky-400" />;
    case 'image':
      return <ImageIcon className="h-6 w-6 text-cyan-500" />;
    case 'newspaper':
      return <Newspaper className="h-6 w-6 text-rose-500" />;
    case 'library':
      return <Library className="h-6 w-6 text-indigo-500" />;
    case 'users':
      return <Users className="h-6 w-6 text-slate-600 dark:text-slate-300" />;
    case 'settings':
      return <Settings className="h-6 w-6 text-slate-600 dark:text-slate-300" />;
    case 'database':
      return <Database className="h-6 w-6 text-sky-500" />;
    case 'folder':
      return <FolderOpen className="h-6 w-6 text-amber-500" />;
    case 'shieldAlert':
      return <ShieldAlert className="h-6 w-6 text-amber-500" />;
  }
}

export function ShortcutPropertiesWindow({
  shortcut,
  position,
  onLaunch,
  onClose,
}: ShortcutPropertiesWindowProps) {
  const [activeTab, setActiveTab] = useState<'geral' | 'detalhes'>('geral');
  const [copied, setCopied] = useState(false);

  const resolvedTarget =
    shortcut.pageSlug ||
    shortcut.initialPath ||
    (shortcut.explorerFilter ? `indice/${shortcut.explorerFilter}` : shortcut.actionKind);

  const description =
    SHORTCUT_DESCRIPTIONS[shortcut.id] ||
    `Atalho do desktop vinculado à ação "${ACTION_KIND_LABELS[shortcut.actionKind]}".`;

  const shortcutType =
    shortcut.actionKind === 'wiki'
      ? 'Atalho de Página Wiki'
      : shortcut.actionKind === 'filebrowser' || shortcut.actionKind === 'dbbrowser'
      ? 'Atalho de Pasta / Navegador'
      : 'Atalho de Aplicativo Desktop';

  const handleCopyTarget = () => {
    const info = [
      `Atalho: ${shortcut.label}`,
      `ID: ${shortcut.id}`,
      `Tipo: ${shortcutType}`,
      `Ação: ${shortcut.actionKind}`,
      `Destino: ${resolvedTarget}`,
      `Posição: X=${Math.round(position.x)}, Y=${Math.round(position.y)}`,
    ].join('\n');
    void navigator.clipboard?.writeText(info).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900 dark:bg-[#0f1724] dark:text-slate-100">
      {/* Header */}
      <div className="flex items-center gap-3.5 border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
          {renderLargeIcon(shortcut.icon)}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold tracking-tight">
            {shortcut.label}
          </h2>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {shortcutType} · Área de Trabalho
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Abas de propriedades do atalho"
        className="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-slate-100/80 px-4 pt-2 dark:border-slate-800 dark:bg-slate-950/50"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'geral'}
          onClick={() => setActiveTab('geral')}
          className={`rounded-t-lg border-x border-t px-3 py-1.5 text-xs font-medium transition-colors ${
            activeTab === 'geral'
              ? 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-[#0f1724] dark:text-slate-100'
              : 'border-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
          }`}
        >
          Geral
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'detalhes'}
          onClick={() => setActiveTab('detalhes')}
          className={`rounded-t-lg border-x border-t px-3 py-1.5 text-xs font-medium transition-colors ${
            activeTab === 'detalhes'
              ? 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-[#0f1724] dark:text-slate-100'
              : 'border-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
          }`}
        >
          Detalhes
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 text-xs">
        {activeTab === 'geral' && (
          <div className="space-y-4">
            <p className="rounded-xl border border-slate-200 bg-white p-3.5 leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
              {description}
            </p>

            <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">Nome</dt>
                <dd className="font-medium">{shortcut.label}</dd>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">Tipo</dt>
                <dd>{shortcutType}</dd>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Módulo / Ação
                </dt>
                <dd>{ACTION_KIND_LABELS[shortcut.actionKind]}</dd>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">Destino</dt>
                <dd className="break-all font-mono-wiki">{resolvedTarget}</dd>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Posição atual
                </dt>
                <dd className="tabular-nums">
                  X: {Math.round(position.x)} px · Y: {Math.round(position.y)} px
                </dd>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Ativação
                </dt>
                <dd>Duplo clique ou tecla Enter com o ícone selecionado</dd>
              </div>
            </dl>
          </div>
        )}

        {activeTab === 'detalhes' && (
          <div className="space-y-4">
            <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Identificador
                </dt>
                <dd className="font-mono-wiki">{shortcut.id}</dd>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  actionKind
                </dt>
                <dd className="font-mono-wiki">{shortcut.actionKind}</dd>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">Ícone</dt>
                <dd className="font-mono-wiki">{shortcut.icon}</dd>
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Posição padrão
                </dt>
                <dd className="font-mono-wiki tabular-nums">
                  ({shortcut.defaultX}, {shortcut.defaultY})
                </dd>
              </div>
              {shortcut.pageSlug && (
                <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                  <dt className="font-medium text-slate-500 dark:text-slate-400">
                    pageSlug
                  </dt>
                  <dd className="font-mono-wiki">{shortcut.pageSlug}</dd>
                </div>
              )}
              {shortcut.initialPath && (
                <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                  <dt className="font-medium text-slate-500 dark:text-slate-400">
                    initialPath
                  </dt>
                  <dd className="font-mono-wiki">{shortcut.initialPath}</dd>
                </div>
              )}
              {shortcut.explorerFilter && (
                <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                  <dt className="font-medium text-slate-500 dark:text-slate-400">
                    explorerFilter
                  </dt>
                  <dd className="font-mono-wiki">{shortcut.explorerFilter}</dd>
                </div>
              )}
              <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                <dt className="font-medium text-slate-500 dark:text-slate-400">
                  Persistência
                </dt>
                <dd>Posição salva no Firebase Firestore por conta Google</dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={handleCopyTarget}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Informações copiadas
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar informações do atalho
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-slate-100/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
        <button
          type="button"
          onClick={onLaunch}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <ExternalLink className="h-3.5 w-3.5 text-sky-500" />
          Abrir atalho
        </button>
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
