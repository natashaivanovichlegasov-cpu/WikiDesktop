import { useRef, useState, type ChangeEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  BookA,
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
  Activity,
  Upload,
  RotateCcw,
  Download,
  Loader2,
  AlertCircle,
  CheckCircle2,
  FileJson,
  Music,
  FileText,
  Layers,
  Calculator,
  FileSpreadsheet,
  Terminal,
} from 'lucide-react';
import type { DesktopShortcutDef, WikiImageAsset } from '../types/wiki';
import { formatByteSize, WAZZIMA_PAINT_JSON_SCHEMA } from '../lib/paintProject';
import {
  buildShortcutIconDescription,
  downloadShortcutIconJson,
  encodeImageFileToShortcutJson,
  makeShortcutIconImageId,
  SHORTCUT_ICON_MAX_JSON_BYTES,
  SHORTCUT_ICON_ONE_MB_BYTES,
} from '../lib/shortcutIconJson';
import { deleteWikiImageAsset, saveWikiImageAsset } from '../services/wikiImagesService';
import { ShortcutIconGraphic } from './ShortcutIconGraphic';

interface ShortcutPropertiesWindowProps {
  shortcut: DesktopShortcutDef;
  position: { x: number; y: number };
  user?: User | null;
  actorName?: string;
  customIconAsset?: WikiImageAsset;
  canEditIcon?: boolean;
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
    'Explora e importa artigos científicos de 55 repositórios abertos com busca avançada e citações prontas em ABNT, APA, Vancouver, MLA, Chicago e BibTeX.',
  'task-manager':
    'Monitora janelas abertas, processos em segundo plano, uso de memória JS, nós DOM e taxa de quadros (FPS) em tempo real, com controles estilo Gerenciador de Tarefas do Windows (Ctrl+Shift+Esc).',
  'midi-editor':
    'Abre o Editor MIDI (.mid) com Piano Roll multifixas, sintetizador Web Audio integrado, kit de bateria GM, edição de velocidade, quantização, transposição, desfazer/refazer e importação/exportação de arquivos .mid.',
  'docs-editor':
    'Abre o Editor de Texto completo estilo Microsoft Word e Google Docs, com faixas de opções, régua, tabelas, modelos, comentários, histórico de versões, localizar/substituir e exportação para Word (.doc), PDF, HTML, Markdown e TXT.',
  'aplicativos-folder':
    'Abre a pasta Aplicativos contendo os editores de Texto (Word & Docs), Planilhas (Excel & Sheets), Imagem (GIMP), MIDI (.mid) e Calculadora.',
  'gimp-editor':
    'Abre o Editor de Imagem estilo GIMP com camadas, modos de mesclagem, pincéis, seleções, varinha mágica, filtros, ajustes de cor ao vivo e exportação PNG/JPEG/WebP.',
  calculator:
    'Abre a Calculadora estilo Windows com modos Padrão, Científica, Programador (64-bit), Cálculo de Data e 13 conversores de unidades.',
  sheets:
    'Abre o Editor de Planilhas estilo Excel e Google Planilhas com fórmulas PT/EN, múltiplas abas, gráficos e exportação CSV, Excel (.xls) e JSON.',
  'wiki-console':
    'Abre o Console da Wiki para executar funções do site via comandos de texto, consultar ajuda completa, usar autocompletar (Tab), histórico e catálogo de comandos (Ctrl+`).',
};

const ACTION_KIND_LABELS: Record<DesktopShortcutDef['actionKind'], string> = {
  wiki: 'Artigo da Wiki',
  explorer: 'Pasta de Índice & Categorias',
  recent: 'Artigos Recentes',
  contributors: 'Diretório de Contribuidores',
  sandbox: 'Laboratório Wikitext',
  paint: 'Editor de Imagens (JSON)',
  gimp: 'Editor de Imagem (GIMP)',
  midi: 'Editor MIDI (.mid)',
  docs: 'LibreOffice Writer (Texto & Docs)',
  sheets: 'LibreOffice Calc (Planilhas)',
  impress: 'LibreOffice Impress (Apresentações)',
  draw: 'LibreOffice Draw (Diagramas)',
  math: 'LibreOffice Math (Fórmulas)',
  calculator: 'Calculadora',
  news: 'Central de Notícias Recentes',
  repos: 'Explorador de Repositórios Científicos',
  settings: 'Configurações da Wiki',
  newpage: 'Criador de Nova Página',
  dbbrowser: 'Navegador Firebase (.json)',
  filebrowser: 'Navegador de Arquivos Unificado',
  properties: 'Janela de Propriedades',
  privacy: 'Central de Privacidade e Conformidade',
  usermgmt: 'Gestão de Usuários (Admin / Burocrata)',
  taskmanager: 'Gerenciador de Tarefas',
  console: 'Console da Wiki (CLI)',
  sourcegame: 'Source Engine (Half-Life 2 Arena)',
  alphaPlayerV1: 'Alpha Player V1.007474 (Editor de Vídeo)',
  dictionary: 'Dicionário da Língua Portuguesa',
  cad: 'CAD Studio (DWG / DXF)',
  inventor3d: 'CAD WAZ (Paramétrico 3D)',
  ytlive: 'livrewww V0.1 (Beta — YouTube Live)',
  notepad: 'Bloco de Notas',
  appearance: 'Personalização & Aparência',
  vtf: 'Editor de Imagens VTF (Source / Sprays)',
  bspsrc: 'BSPSRC (Descompilador .BSP → .VMF)',
};

function renderLargeIcon(kind: DesktopShortcutDef['icon']) {
  switch (kind) {
    case 'book':
      return <BookOpen className="h-6 w-6 text-sky-500" />;
    case 'bookA':
      return <BookA className="h-6 w-6 text-amber-500" />;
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
    case 'layers':
      return <Layers className="h-6 w-6 text-violet-500" />;
    case 'music':
      return <Music className="h-6 w-6 text-emerald-500" />;
    case 'fileText':
      return <FileText className="h-6 w-6 text-blue-500" />;
    case 'spreadsheet':
      return <FileSpreadsheet className="h-6 w-6 text-emerald-600" />;
    case 'calculator':
      return <Calculator className="h-6 w-6 text-sky-500" />;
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
    case 'activity':
      return <Activity className="h-6 w-6 text-sky-500" />;
    case 'terminal':
      return <Terminal className="h-6 w-6 text-emerald-500" />;
  }
}

export function ShortcutPropertiesWindow({
  shortcut,
  position,
  user,
  actorName,
  customIconAsset,
  canEditIcon = false,
  onLaunch,
  onClose,
}: ShortcutPropertiesWindowProps) {
  const [activeTab, setActiveTab] = useState<'geral' | 'detalhes'>('geral');
  const [copied, setCopied] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [removingIcon, setRemovingIcon] = useState(false);
  const [iconStatus, setIconStatus] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
      customIconAsset
        ? `Ícone: JSON customizado (${customIconAsset.imageId}, ${formatByteSize(
            customIconAsset.sizeBytes
          )})`
        : `Ícone: Padrão (${shortcut.icon})`,
    ].join('\n');
    void navigator.clipboard?.writeText(info).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  const handleIconFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!user || !canEditIcon) {
      setIconStatus({
        kind: 'error',
        message: 'Sua conta precisa estar ativa e autenticada para alterar ícones.',
      });
      return;
    }

    setUploadingIcon(true);
    setIconStatus(null);
    try {
      const displayAuthor = actorName || user.displayName || 'Colaborador';
      const encoded = await encodeImageFileToShortcutJson(file, {
        uid: user.uid,
        authorName: displayAuthor,
        shortcutId: shortcut.id,
        shortcutLabel: shortcut.label,
      });

      const saved = await saveWikiImageAsset({
        actor: user,
        actorName: displayAuthor,
        existingId: customIconAsset?.imageId,
        createId: customIconAsset
          ? undefined
          : makeShortcutIconImageId(user.uid, shortcut.id),
        title: encoded.project.title,
        description: buildShortcutIconDescription(shortcut.id),
        published: false,
        project: encoded.project,
      });

      setIconStatus({
        kind: 'success',
        message: `Ícone salvo em JSON (${formatByteSize(saved.sizeBytes)} · ${saved.width}×${saved.height} px · < 1 MB) e recompilado na Área de Trabalho.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível converter ou salvar a imagem do ícone.';
      setIconStatus({ kind: 'error', message: msg });
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleResetIcon = async () => {
    if (!customIconAsset || !canEditIcon) return;
    setRemovingIcon(true);
    setIconStatus(null);
    try {
      await deleteWikiImageAsset(customIconAsset.imageId);
      setIconStatus({
        kind: 'success',
        message: 'Ícone padrão restaurado e JSON removido do Firebase.',
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível remover o ícone personalizado.';
      setIconStatus({ kind: 'error', message: msg });
    } finally {
      setRemovingIcon(false);
    }
  };

  const iconBytes = customIconAsset?.sizeBytes ?? 0;
  const iconPercentOf1Mb = Math.min(
    100,
    Math.max(0, (iconBytes / SHORTCUT_ICON_ONE_MB_BYTES) * 100)
  );
  const iconBusy = uploadingIcon || removingIcon;

  return (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900 dark:bg-[#0f1724] dark:text-slate-100">
      {/* Header */}
      <div className="flex items-center gap-3.5 border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
          <ShortcutIconGraphic
            customImageId={customIconAsset?.imageId}
            alt={shortcut.label}
            className="h-full w-full rounded-lg object-contain"
            fallback={renderLargeIcon(shortcut.icon)}
          />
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

            {/* Custom Icon Upload (JSON < 1 MB) */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-1.5 dark:border-slate-700 dark:bg-slate-800/90">
                    <ShortcutIconGraphic
                      customImageId={customIconAsset?.imageId}
                      alt={shortcut.label}
                      className="h-full w-full rounded-lg object-contain"
                      fallback={renderLargeIcon(shortcut.icon)}
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <FileJson className="h-3.5 w-3.5 text-sky-500" />
                      Ícone do Atalho (JSON &lt; 1 MB)
                    </h3>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      Envie PNG, JPG, WebP, GIF ou SVG. A imagem é compactada em JSON ({WAZZIMA_PAINT_JSON_SCHEMA}) e recompilada automaticamente ao exibir o atalho.
                    </p>
                  </div>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                className="hidden"
                onChange={(e) => void handleIconFileChange(e)}
              />

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canEditIcon || iconBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {uploadingIcon ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {customIconAsset ? 'Trocar imagem' : 'Enviar imagem'}
                </button>

                {customIconAsset && (
                  <>
                    <button
                      type="button"
                      disabled={iconBusy}
                      onClick={() => downloadShortcutIconJson(customIconAsset, shortcut.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar JSON
                    </button>

                    <button
                      type="button"
                      disabled={!canEditIcon || iconBusy}
                      onClick={() => void handleResetIcon()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/40"
                    >
                      {removingIcon ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      Restaurar padrão
                    </button>
                  </>
                )}
              </div>

              {customIconAsset && (
                <div className="mt-3 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      JSON gravado · {customIconAsset.width}×{customIconAsset.height} px
                    </span>
                    <span className="font-mono-wiki tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatByteSize(iconBytes)} ({iconBytes.toLocaleString('pt-BR')} B) ·{' '}
                      {iconPercentOf1Mb.toFixed(1)}% de 1 MB
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        iconBytes <= SHORTCUT_ICON_MAX_JSON_BYTES
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.max(2, iconPercentOf1Mb)}%` }}
                    />
                  </div>
                </div>
              )}

              {!canEditIcon && (
                <p className="mt-2.5 text-[11px] text-amber-700 dark:text-amber-400">
                  Apenas contas autenticadas e ativas podem personalizar ícones de atalhos.
                </p>
              )}

              {iconStatus && (
                <div
                  className={`mt-2.5 flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] leading-snug ${
                    iconStatus.kind === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  {iconStatus.kind === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{iconStatus.message}</span>
                </div>
              )}
            </section>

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
                <dd className="font-mono-wiki">
                  {customIconAsset
                    ? `JSON customizado (${customIconAsset.imageId})`
                    : shortcut.icon}
                </dd>
              </div>
              {customIconAsset && (
                <div className="grid grid-cols-[140px_1fr] gap-2 px-4 py-2.5">
                  <dt className="font-medium text-slate-500 dark:text-slate-400">
                    Payload JSON
                  </dt>
                  <dd className="font-mono-wiki tabular-nums">
                    {formatByteSize(customIconAsset.sizeBytes)} · {customIconAsset.width}×
                    {customIconAsset.height} px · {customIconAsset.schema}
                  </dd>
                </div>
              )}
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
