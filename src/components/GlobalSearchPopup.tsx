import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  BookOpen,
  FolderOpen,
  AppWindow,
  FileText,
  History,
  Compass,
  Code2,
  FilePlus,
  Info,
  Database,
  Settings,
  User as UserIcon,
  Users,
  X,
  CornerDownLeft,
  ShieldAlert,
} from 'lucide-react';
import type {
  ExtensionApp,
  RecentChange,
  WikiPage,
  WindowKind,
} from '../types/wiki';
import {
  EXTENSIONS_FOLDER_PATH,
  ROOT_FIRESTORE_FOLDERS,
} from '../services/fileSystemService';
import { NAMESPACE_LABELS } from '../lib/wikitext';
import {
  ALL_WIKI_CATEGORY_PRESETS,
  getWikiCategoryExplorerPath,
} from '../lib/wikiCategories';

type SearchCategory = 'todos' | 'paginas' | 'arquivos' | 'extensoes' | 'sistema';

interface SearchResultItem {
  id: string;
  category: Exclude<SearchCategory, 'todos'>;
  title: string;
  subtitle: string;
  typeLabel: string;
  keywords: string;
  icon: 'wiki' | 'folder' | 'folder-admin' | 'ext' | 'json' | 'recent' | 'system' | 'tool';
  onSelect: () => void;
}

interface GlobalSearchPopupProps {
  open: boolean;
  onClose: () => void;
  pages: WikiPage[];
  drafts: WikiPage[];
  extensions: ExtensionApp[];
  recentChanges: RecentChange[];
  canManageUsers: boolean;
  onOpenWindow: (
    kind: WindowKind,
    opts?: {
      pageId?: string;
      initialPath?: string;
      slugHint?: string;
      shortcutId?: string;
    }
  ) => void;
}

function renderResultIcon(kind: SearchResultItem['icon']) {
  switch (kind) {
    case 'wiki':
      return <BookOpen className="h-4 w-4 text-sky-500" />;
    case 'folder':
      return <FolderOpen className="h-4 w-4 text-amber-500" />;
    case 'folder-admin':
      return <ShieldAlert className="h-4 w-4 text-rose-500" />;
    case 'ext':
      return <AppWindow className="h-4 w-4 text-cyan-500" />;
    case 'json':
      return <FileText className="h-4 w-4 text-emerald-500" />;
    case 'recent':
      return <History className="h-4 w-4 text-indigo-400" />;
    case 'system':
      return <Info className="h-4 w-4 text-sky-400" />;
    case 'tool':
      return <Code2 className="h-4 w-4 text-slate-500 dark:text-slate-300" />;
  }
}

export function GlobalSearchPopup({
  open,
  onClose,
  pages,
  drafts,
  extensions,
  recentChanges,
  canManageUsers,
  onOpenWindow,
}: GlobalSearchPopupProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('todos');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setCategory('todos');
      setActiveIndex(0);
      const t = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const allItems = useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [];
    const launch = (
      kind: WindowKind,
      opts?: {
        pageId?: string;
        initialPath?: string;
        slugHint?: string;
        shortcutId?: string;
      }
    ) => {
      onOpenWindow(kind, opts);
      onClose();
    };

    // 1. Wiki pages & drafts
    for (const p of [...pages, ...drafts]) {
      const nsLabel = NAMESPACE_LABELS[p.namespace] || p.namespace;
      items.push({
        id: `page-${p.id}`,
        category: 'paginas',
        title: p.title,
        subtitle: `${p.slug}${p.subtitle ? ` · ${p.subtitle}` : ''}`,
        typeLabel: p.status === 'draft' ? 'Rascunho' : nsLabel,
        keywords: [
          p.title,
          p.slug,
          p.subtitle,
          p.summary,
          p.namespace,
          ...p.tags,
          ...p.categories,
          p.content.slice(0, 260),
        ]
          .join(' ')
          .toLowerCase(),
        icon: 'wiki',
        onSelect: () => launch('wiki', { pageId: p.id }),
      });
    }

    // 2. Editable extensions (.app)
    for (const ext of extensions) {
      items.push({
        id: `ext-${ext.id}`,
        category: 'extensoes',
        title: ext.name,
        subtitle: `${EXTENSIONS_FOLDER_PATH}/${ext.fileName}`,
        typeLabel: `Aplicação · v${ext.version}`,
        keywords: [
          ext.name,
          ext.fileName,
          ext.extId,
          ext.category,
          ext.description,
          EXTENSIONS_FOLDER_PATH,
        ]
          .join(' ')
          .toLowerCase(),
        icon: 'ext',
        onSelect: () =>
          launch('filebrowser', { initialPath: EXTENSIONS_FOLDER_PATH }),
      });
    }

    // 3. System JSON config text files (staff only)
    if (canManageUsers) {
      const configFiles = [
        {
          name: 'firebase-config-resumo.json',
          desc: 'Configuração lógica do banco Firestore',
        },
        {
          name: 'manifesto-wiki.json',
          desc: 'Manifesto de módulos ativos da plataforma desktop',
        },
      ];
      for (const cf of configFiles) {
        items.push({
          id: `json-${cf.name}`,
          category: 'arquivos',
          title: cf.name,
          subtitle: `sistema/config/${cf.name} · ${cf.desc}`,
          typeLabel: 'Arquivo de Texto (.json)',
          keywords: `${cf.name} ${cf.desc} sistema config json texto`.toLowerCase(),
          icon: 'json',
          onSelect: () => launch('filebrowser', { initialPath: 'sistema/config' }),
        });
      }
    }

    // 4. Unified root navigation folders & Firestore collection folders
    const navFolders: Array<{
      id: string;
      title: string;
      path: string;
      desc: string;
      type: string;
    }> = [
      {
        id: 'nav-raiz',
        title: 'Raiz (/) — Navegador de Arquivos',
        path: 'raiz',
        desc: 'Diretório principal com acesso a todas as páginas e setores',
        type: 'Pasta Raiz',
      },
      {
        id: 'nav-sistema',
        title: 'sistema',
        path: 'sistema',
        desc: 'Pasta principal do sistema contendo extensões e config',
        type: 'Pasta de Sistema',
      },
      {
        id: 'nav-ext-dir',
        title: 'extensões (aplicações editáveis)',
        path: EXTENSIONS_FOLDER_PATH,
        desc: 'Local oficial das extensões editáveis do sistema',
        type: 'Pasta de Extensões',
      },
      ...(canManageUsers
        ? [
            {
              id: 'nav-firebase',
              title: 'Banco Firebase',
              path: 'firebase',
              desc: 'Coleções como pastas e documentos como arquivos de texto (.json)',
              type: 'Banco de Dados',
            },
          ]
        : []),
      {
        id: 'nav-indice',
        title: 'Categorias & Índice',
        path: 'indice',
        desc: 'Navegação por categorias, tags, namespaces, vigias e rascunhos',
        type: 'Pasta de Navegação',
      },
      {
        id: 'nav-todas',
        title: 'Todas as Páginas (Wiki)',
        path: 'indice/todas',
        desc: 'Lista completa de artigos e páginas públicas em ordem alfabética',
        type: 'Pasta da Wiki',
      },
      {
        id: 'nav-categorias',
        title: 'Categorias Wiki',
        path: 'indice/categorias',
        desc: 'Categorias padrão, personalizadas e subpastas hierárquicas (/)',
        type: 'Pasta de Categorias',
      },
      {
        id: 'nav-sem-categoria',
        title: 'Sem categoria',
        path: 'indice/sem-categoria',
        desc: 'Artigos ainda sem nenhuma categoria atribuída',
        type: 'Pasta Virtual',
      },
      {
        id: 'nav-namespaces',
        title: 'Namespaces Wiki',
        path: 'indice/namespaces',
        desc: 'artigo:, arquivo:, lore:, guia:, sistema:',
        type: 'Pasta de Namespaces',
      },
      {
        id: 'nav-populares',
        title: 'Mais Vistas',
        path: 'indice/populares',
        desc: 'Artigos ordenados por número de visualizações',
        type: 'Pasta Virtual',
      },
      {
        id: 'nav-verificadas',
        title: 'Verificadas',
        path: 'indice/verificadas',
        desc: 'Páginas revisadas e verificadas por administradores/burocratas',
        type: 'Pasta de Curadoria',
      },
      {
        id: 'nav-recent',
        title: 'Artigos Recentes',
        path: 'artigos-recentes',
        desc: 'Histórico de criações, edições e discussões recentes',
        type: 'Pasta de Navegação',
      },
      {
        id: 'nav-config',
        title: 'Configurações da Wiki',
        path: 'configuracoes',
        desc: 'Papel de parede, aparência, backup e manutenção',
        type: 'Configurações',
      },
      {
        id: 'nav-usuario',
        title: 'Página do Usuário',
        path: 'usuario',
        desc: 'Perfil público, vigias, rascunhos, notificações e conta',
        type: 'Área do Usuário',
      },
      {
        id: 'nav-contrib',
        title: 'Contribuidores',
        path: 'contribuidores',
        desc: 'Diretório de editores e administradores da wiki',
        type: 'Diretório',
      },
    ];
    for (const nf of navFolders) {
      items.push({
        id: nf.id,
        category: 'arquivos',
        title: nf.title,
        subtitle: `${nf.path} · ${nf.desc}`,
        typeLabel: nf.type,
        keywords: `${nf.title} ${nf.path} ${nf.desc} ${nf.type}`.toLowerCase(),
        icon: 'folder',
        onSelect: () => launch('filebrowser', { initialPath: nf.path }),
      });
    }

    if (canManageUsers) {
      for (const col of ROOT_FIRESTORE_FOLDERS) {
        if (col.adminOnlyList && !canManageUsers) continue;
        items.push({
          id: `col-${col.id}`,
          category: 'arquivos',
          title: `firebase/${col.label}`,
          subtitle: col.description,
          typeLabel: 'Pasta de Coleção (Firebase)',
          keywords: `firebase ${col.id} ${col.label} ${col.description} colecao pasta json`.toLowerCase(),
          icon: 'folder',
          onSelect: () => launch('filebrowser', { initialPath: `firebase/${col.id}` }),
        });
      }
    }

    // 4b. Built-in Wiki categories & subcategories (admin-only hidden from non-admins)
    for (const cat of ALL_WIKI_CATEGORY_PRESETS) {
      if (cat.adminOnly && !canManageUsers) continue;
      const catPath = getWikiCategoryExplorerPath(cat.name);
      items.push({
        id: `wikicat-${cat.name}`,
        category: 'arquivos',
        title: cat.name,
        subtitle: cat.description,
        typeLabel: cat.adminOnly
          ? cat.parent
            ? 'Subcategoria Exclusiva Admin'
            : 'Categoria Exclusiva Admin'
          : cat.parent
            ? 'Subcategoria Wiki'
            : 'Categoria Wiki',
        keywords: `${cat.name} ${cat.segment} ${cat.parent ?? ''} ${cat.description} categoria subcategoria pasta wiki${cat.adminOnly ? ' admin administracao burocracia restrita exclusiva moderacao' : ''}`.toLowerCase(),
        icon: cat.adminOnly ? 'folder-admin' : 'folder',
        onSelect: () => launch('filebrowser', { initialPath: catPath }),
      });
    }

    // 5. System actions & tools
    items.push(
      {
        id: 'sys-properties',
        title: 'Propriedades — sistema',
        subtitle: 'Rodapés, licenças e informações do ecossistema WazzimaGiygg',
        typeLabel: 'Propriedades',
        category: 'sistema',
        keywords:
          'propriedades sistema rodapes ecossistema wazzimagiygg repositorios github lgpd marco civil',
        icon: 'system',
        onSelect: () => launch('properties'),
      },
      {
        id: 'sys-privacy',
        title: 'Central de Privacidade e Conformidade',
        subtitle: 'LGPD, Marco Civil da Internet, RGPD/GDPR, ePrivacy, DSA e NIS2',
        typeLabel: 'Privacidade',
        category: 'sistema',
        keywords:
          'privacidade lgpd marco civil rgpd gdpr eprivacy dsa nis2 cookies consentimento meus dados portabilidade dpo lei europeia',
        icon: 'system',
        onSelect: () => launch('privacy'),
      },
      {
        id: 'sys-sandbox',
        title: 'Laboratório Wikitext',
        subtitle: 'Testar sintaxe MediaWiki, Wikidot e tabelas em tempo real',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'laboratorio sandbox wikitext sintaxe editor preview',
        icon: 'tool',
        onSelect: () => launch('sandbox'),
      },
      {
        id: 'sys-paint',
        title: 'Editor de Imagens (JSON)',
        subtitle: 'Desenhar, redimensionar e anexar imagens JSON nos artigos',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'editor imagens paint desenho redimensionar json wazzima anexar banco',
        icon: 'tool',
        onSelect: () => launch('paint'),
      },
      {
        id: 'sys-aplicativos',
        title: 'Pasta Aplicativos',
        subtitle: 'Texto (Docs), Planilhas (Sheets), Imagem (GIMP), MIDI e Calculadora',
        typeLabel: 'Pasta',
        category: 'sistema',
        keywords: 'aplicativos apps pasta editores gimp word docs midi planilhas excel sheets calculadora',
        icon: 'folder',
        onSelect: () => launch('filebrowser', { initialPath: 'aplicativos' }),
      },
      {
        id: 'sys-sheets',
        title: 'Editor de Planilhas (Excel & Sheets)',
        subtitle: 'Múltiplas abas, 30+ fórmulas PT/EN, gráficos e exportação CSV, Excel (.xls) e JSON',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'planilha excel sheets tabela formulas soma media grafico csv xls json',
        icon: 'tool',
        onSelect: () => launch('sheets'),
      },
      {
        id: 'sys-calculator',
        title: 'Calculadora',
        subtitle: 'Modos Padrão, Científica, Programador (64-bit), Cálculo de Data e 13 conversores',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'calculadora calc matematica cientifica programador binario hex conversor temperatura moeda data',
        icon: 'tool',
        onSelect: () => launch('calculator'),
      },
      {
        id: 'sys-gimp',
        title: 'Editor de Imagem (GIMP)',
        subtitle: 'Camadas, modos de mesclagem, pincéis, seleções, filtros e exportação PNG/JPG/WebP',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'gimp imagem foto editor camadas filtros pincel varinha magica recorte photoshop png jpg',
        icon: 'tool',
        onSelect: () => launch('gimp'),
      },
      {
        id: 'sys-midi',
        title: 'Editor MIDI (.mid)',
        subtitle: 'Piano Roll multifixas, síntese Web Audio e exportação/importação .mid',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'midi mid musica audio piano roll sintetizador faixa partitura compositor bateria',
        icon: 'tool',
        onSelect: () => launch('midi'),
      },
      {
        id: 'sys-docs',
        title: 'LibreOffice Writer (Texto & Docs)',
        subtitle: 'Sumário automático, notas de rodapé, marcas ¶, marca d\'água, Flesch pt-BR e .fodt/.doc/PDF',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'libreoffice writer texto word docs fodt documento editor relatorio curriculo sumario pdf markdown tabela',
        icon: 'tool',
        onSelect: () => launch('docs'),
      },
      {
        id: 'sys-impress',
        title: 'LibreOffice Impress (Apresentações)',
        subtitle: 'Slides com temas, layouts, notas do apresentador, modo tela cheia e exportação .fodp/HTML',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'libreoffice impress apresentacao slides powerpoint fodp deck palestra tema',
        icon: 'tool',
        onSelect: () => launch('impress'),
      },
      {
        id: 'sys-draw',
        title: 'LibreOffice Draw (Diagramas)',
        subtitle: 'Editor vetorial de fluxogramas e diagramas com camadas, grade e exportação .fodg/SVG/PNG',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'libreoffice draw diagrama fluxograma vetor svg png fodg formas setas desenho',
        icon: 'tool',
        onSelect: () => launch('draw'),
      },
      {
        id: 'sys-math',
        title: 'LibreOffice Math (Fórmulas)',
        subtitle: 'Editor de equações StarMath com MathML nativo, paleta de símbolos e exportação .fodf/.mml',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'libreoffice math formula equacao matematica mathml starmath latex integral matriz fodf',
        icon: 'tool',
        onSelect: () => launch('math'),
      },
      {
        id: 'sys-sourcegame',
        title: 'Source Engine (Half-Life 2 Arena)',
        subtitle: 'FPS 3D inspirado na Source Engine da Valve com física de movimento, Arma de Gravidade, 3 mapas e Console [~]',
        typeLabel: 'Jogo 3D',
        category: 'sistema',
        keywords: 'source engine valve half life 2 hl2 jogo fps 3d gravity gun arma gravidade combine headcrab ravenholm cidade 17',
        icon: 'tool',
        onSelect: () => launch('sourcegame'),
      },
      {
        id: 'sys-alpha-player-v1',
        title: 'Alpha Player V1.007474 (Editor de Vídeo)',
        subtitle: 'Editor de vídeo multitrilha com modelos, gravação de tela/câmera, filtros, transições, áudio e exportação MP4/WebM',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'alpha player v1 video editor timeline cortes transicoes legendas exportar mp4 webm gravar tela',
        icon: 'tool',
        onSelect: () => launch('alphaPlayerV1'),
      },
      {
        id: 'sys-news',
        title: 'Importar Notícias Recentes',
        subtitle: 'Buscar e importar notícias atuais e recentes para a wiki',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'noticias recentes atuais importar jornal rss feed g1 bbc cnn google news',
        icon: 'tool',
        onSelect: () => launch('news'),
      },
      {
        id: 'sys-repos',
        title: 'Explorador Científico (Repositórios)',
        subtitle: 'Pesquisar artigos em 55 repositórios acadêmicos com citações ABNT/APA/BibTeX',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'repositorios cientificos academico artigos arxiv crossref pubmed doaj zenodo scielo doi bibtex abnt',
        icon: 'tool',
        onSelect: () => launch('repos'),
      },
      {
        id: 'sys-dictionary',
        title: 'Dicionário da Língua Portuguesa',
        subtitle: 'Definições, sílabas, IPA, sinônimos, antônimos, etimologia e consulta ao Dicionário Aberto',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'dicionario portugues palavra verbete significado sinonimos antonimos etimologia ortografia gramatica silabas',
        icon: 'tool',
        onSelect: () => launch('dictionary'),
      },
      {
        id: 'sys-notepad',
        title: 'Bloco de Notas',
        subtitle: 'Notas em abas com salvamento automático, localizar/substituir (Regex), Markdown seguro e backup JSON',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'bloco de notas notepad texto rascunho txt markdown log anotacoes lista tarefas',
        icon: 'tool',
        onSelect: () => launch('notepad'),
      },
      {
        id: 'sys-appearance',
        title: 'Personalização & Aparência',
        subtitle: 'Customizar tamanhos, escala de fonte, ícones, barra de tarefas, cores, vidro, papel de parede e acessibilidade',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'aparencia personalizacao customizar tamanho icones barra tarefas fonte cores vidro blur acessibilidade tema',
        icon: 'tool',
        onSelect: () => launch('appearance'),
      },
      {
        id: 'sys-vtf',
        title: 'Editor de Imagens VTF (Source / Sprays)',
        subtitle: 'Converter PNG/JPG/GIF/vídeo para .vtf (DXT1/3/5, RGBA8888), sprays animados, fading mipmaps, normal map e .vmt',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'vtf vmt valve source tf2 hl2 spray fading mipmap dxt1 dxt3 dxt5 textura imagem normal map mishcatt',
        icon: 'tool',
        onSelect: () => launch('vtf'),
      },
      {
        id: 'sys-bspsrc',
        title: 'BSPSRC — Descompilador Source (.BSP → .VMF)',
        subtitle: 'Inspecionar, analisar lumps, extrair pakfile ZIP e descompilar mapas .bsp Source Engine para .vmf (Hammer)',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'bspsrc bspsource bsp vmf hammer source engine hl2 tf2 css portal pakfile descompilador ata4 mapa lump entidade',
        icon: 'tool',
        onSelect: () => launch('bspsrc'),
      },
      {
        id: 'sys-cad',
        title: 'CAD Studio (DWG / DXF)',
        subtitle: 'Visualizador e modelador CAD estilo AutoCAD com motor LibreDWG WASM, camadas, cotas e exportação DXF/SVG',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'cad dwg dxf autocad libredwg planta baixa engenharia arquitetura camadas cotas desenho tecnico',
        icon: 'tool',
        onSelect: () => launch('cad'),
      },
      {
        id: 'sys-inventor3d',
        title: 'CAD WAZ v6 (Modelagem Paramétrica 3D)',
        subtitle: 'CAD 3D com 34 peças, 12 montagens, 14 materiais, comparador de peso/custo, escala uniforme, notas técnicas, ISO M3–M24, Flip de corte e exportação STL/GLB/OBJ/IDW/HTML',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'cad waz cadwaz waz cad-waz v6 inventor inventory autodesk 3d mecanica parametrico engrenagem polia gt2 corrente asa o-ring dobradica chaveta t-slot 4040 ptfe teflon nbr borracha delrin pom stl glb obj idw html',
        icon: 'tool',
        onSelect: () => launch('inventor3d'),
      },
      {
        id: 'sys-ytlive',
        title: 'livrewww V0.1 (Beta — Transmissão YouTube)',
        subtitle: 'Beta: transmissão ao vivo para o YouTube (via relay RTMP/FFmpeg) com câmera, microfone, janela externa, áudio do PC e gravação .webm',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'livrewww livrewww-v0.1 livre beta youtube live transmissao ao vivo stream rtmp rtmps camera microfone tela janela audio computador obs gravar webm broadcast',
        icon: 'tool',
        onSelect: () => launch('ytlive'),
      },
      {
        id: 'sys-console',
        title: 'Console da Wiki (CLI)',
        subtitle: 'Executar comandos de texto, ajuda, gerenciamento de páginas, categorias, Firebase e janelas (Ctrl+`)',
        typeLabel: 'Ferramenta',
        category: 'sistema',
        keywords: 'console terminal cli shell cmd comandos ajuda help script batch bash prompt',
        icon: 'tool',
        onSelect: () => launch('console'),
      },
      {
        id: 'sys-taskmanager',
        title: 'Gerenciador de Tarefas',
        subtitle: 'Monitorar janelas abertas, uso de memória, nós DOM e FPS (Ctrl+Shift+Esc)',
        typeLabel: 'Sistema',
        category: 'sistema',
        keywords: 'gerenciador tarefas janelas memoria ram heap desempenho processos fps dom finalizar',
        icon: 'system',
        onSelect: () => launch('taskmanager'),
      },
      {
        id: 'sys-newpage',
        title: 'Criar Nova Página',
        subtitle: 'Publicar novo verbete ou rascunho no Wiki Desktop',
        typeLabel: 'Ação',
        category: 'sistema',
        keywords: 'nova pagina criar artigo verbete rascunho',
        icon: 'tool',
        onSelect: () => launch('newpage'),
      }
    );

    if (canManageUsers) {
      items.push({
        id: 'sys-usermgmt',
        title: 'Gestão de Usuários',
        subtitle: 'Cargos (Editor, Burocrata, Admin), bloqueios e auditoria',
        typeLabel: 'Administração',
        category: 'sistema',
        keywords:
          'gestao usuarios administrar burocrata administrador cargos permissoes rbac bloqueio auditoria logs moderacao',
        icon: 'system',
        onSelect: () => launch('usermgmt'),
      });
    }

    // 6. Recent activity items (deduplicated slightly for cleaner search)
    for (const ch of recentChanges.slice(0, 15)) {
      items.push({
        id: `rc-${ch.id}`,
        category: 'paginas',
        title: ch.pageTitle,
        subtitle: `${ch.summary || 'Atualização recente'} · por ${ch.editorName}`,
        typeLabel: 'Recente',
        keywords: `${ch.pageTitle} ${ch.pageSlug} ${ch.summary} ${ch.editorName} recente`.toLowerCase(),
        icon: 'recent',
        onSelect: () => launch('wiki', { pageId: ch.pageId }),
      });
    }

    return items;
  }, [pages, drafts, extensions, recentChanges, canManageUsers, onOpenWindow, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byCategory =
      category === 'todos'
        ? allItems
        : allItems.filter((item) => item.category === category);

    if (!q) {
      // Curated quick-access list when query is empty
      const preferredIds = [
        'nav-raiz',
        'nav-sistema',
        ...(canManageUsers ? ['nav-firebase'] : []),
        'nav-indice',
        'nav-recent',
        'sys-properties',
        'sys-newpage',
        'sys-sandbox',
      ];
      const top = preferredIds
        .map((id) => byCategory.find((x) => x.id === id))
        .filter((x): x is SearchResultItem => Boolean(x));
      if (top.length > 0 && category === 'todos') {
        const extraPages = pages.slice(0, 4).map((p) =>
          byCategory.find((x) => x.id === `page-${p.id}`)
        );
        return [...top, ...extraPages.filter((x): x is SearchResultItem => Boolean(x))];
      }
      return byCategory.slice(0, 14);
    }

    const terms = q.split(/\s+/).filter(Boolean);
    return byCategory
      .filter((item) => terms.every((t) => item.keywords.includes(t)))
      .sort((a, b) => {
        const aTitle = a.title.toLowerCase().includes(q) ? 0 : 1;
        const bTitle = b.title.toLowerCase().includes(q) ? 0 : 1;
        if (aTitle !== bTitle) return aTitle - bTitle;
        return a.title.localeCompare(b.title, 'pt-BR');
      })
      .slice(0, 24);
  }, [allItems, category, query, pages]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, category]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-search-idx="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  const tabs: Array<{ id: SearchCategory; label: string }> = [
    { id: 'todos', label: 'Todos' },
    { id: 'paginas', label: 'Páginas' },
    { id: 'arquivos', label: 'Arquivos' },
    { id: 'extensoes', label: 'Extensões' },
    { id: 'sistema', label: 'Sistema' },
  ];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) =>
        filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[activeIndex];
      if (target) target.onSelect();
      else if (query.trim()) {
        onOpenWindow('newpage', { slugHint: query.trim() });
        onClose();
      }
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[920]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        id="globalSearchPopup"
        role="dialog"
        aria-label="Pesquisa global do Wiki Desktop"
        className="fixed bottom-14 left-2.5 z-[950] flex max-h-[min(560px,calc(100vh-80px))] w-[calc(100vw-20px)] max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 text-slate-900 shadow-2xl backdrop-blur-xl sm:left-4 dark:border-slate-700/80 dark:bg-slate-900/95 dark:text-slate-100"
      >
        {/* Search Input */}
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-3.5 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 shrink-0 text-sky-500" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Buscar páginas, arquivos .json, extensões, pastas..."
            aria-label="Buscar em todo o sistema"
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpar busca"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="hidden rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono-wiki text-[10px] text-slate-500 sm:inline-block dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            ESC
          </kbd>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-slate-50/80 px-3 py-1.5 dark:border-slate-800 dark:bg-slate-950/50">
          {tabs.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Results */}
        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-2">
          {!query.trim() && (
            <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Acesso rápido
            </p>
          )}

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
              <Search className="mb-2 h-6 w-6 text-slate-400" />
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Nenhum resultado para "{query.trim()}"
              </p>
              <button
                type="button"
                onClick={() => {
                  onOpenWindow('newpage', { slugHint: query.trim() });
                  onClose();
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
              >
                <FilePlus className="h-3.5 w-3.5" />
                Criar página "{query.trim()}"
              </button>
            </div>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-search-idx={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      isActive
                        ? 'bg-sky-500/15 text-slate-950 dark:bg-sky-500/20 dark:text-white'
                        : 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
                      {renderResultIcon(item.icon)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">{item.title}</p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {item.subtitle}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="hidden text-[10px] text-slate-500 sm:inline dark:text-slate-400">
                        {item.typeLabel}
                      </span>
                      {isActive && (
                        <CornerDownLeft className="h-3.5 w-3.5 text-sky-500" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Quick Hints */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/80 px-3.5 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                onOpenWindow('filebrowser', { initialPath: 'raiz' });
                onClose();
              }}
              className="inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-sky-400"
            >
              <Compass className="h-3 w-3" />
              Raiz
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenWindow('filebrowser', { initialPath: 'firebase' });
                onClose();
              }}
              className="inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-sky-400"
            >
              <Database className="h-3 w-3" />
              Firebase
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenWindow('filebrowser', { initialPath: 'configuracoes' });
                onClose();
              }}
              className="hidden items-center gap-1 hover:text-sky-600 sm:inline-flex dark:hover:text-sky-400"
            >
              <Settings className="h-3 w-3" />
              Config
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenWindow('filebrowser', { initialPath: 'usuario' });
                onClose();
              }}
              className="hidden items-center gap-1 hover:text-sky-600 sm:inline-flex dark:hover:text-sky-400"
            >
              <UserIcon className="h-3 w-3" />
              Usuário
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenWindow('filebrowser', { initialPath: 'contribuidores' });
                onClose();
              }}
              className="hidden items-center gap-1 hover:text-sky-600 md:inline-flex dark:hover:text-sky-400"
            >
              <Users className="h-3 w-3" />
              Equipe
            </button>
          </div>
          <span className="tabular-nums">{filtered.length} itens</span>
        </div>
      </div>
    </>
  );
}
