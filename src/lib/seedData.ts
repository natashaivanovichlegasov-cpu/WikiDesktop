import type { WikiNamespace, WikiPageStatus } from '../types/wiki';
import { ASSETS } from './assets';

export interface SeedWikiPageInput {
  id: string;
  slug: string;
  namespace: WikiNamespace;
  title: string;
  subtitle: string;
  summary: string;
  content: string;
  infoboxTitle: string;
  infoboxType: string;
  infoboxStatus: string;
  infoboxOrigin: string;
  infoboxEra: string;
  infoboxCode: string;
  infoboxBanner: string;
  tags: string[];
  categories: string[];
  status: WikiPageStatus;
}

export const INITIAL_SEED_PAGES: SeedWikiPageInput[] = [
  {
    id: 'page-inicio',
    slug: 'inicio',
    namespace: 'sistema',
    title: 'Wiki Not Pédia — WazzimaGiygg Core',
    subtitle: 'Enciclopédia colaborativa desktop para documentação histórica, lore e pesquisa aberta.',
    summary: 'Criação da página principal do arquivo central',
    infoboxTitle: 'WazzimaGiygg Core',
    infoboxType: 'Portal Principal',
    infoboxStatus: 'Ativo',
    infoboxOrigin: 'wazzimagiygg.com',
    infoboxEra: 'Acervo Contemporâneo',
    infoboxCode: 'WZZM-001',
    infoboxBanner: ASSETS.featuredArchive,
    tags: ['portal', 'wazzimagiygg', 'indice', 'core'],
    categories: ['Sistema', 'Documentação Central'],
    status: 'published',
    content: `Bem-vindo ao **Wiki Not Pédia**, o núcleo enciclopédico do ambiente desktop **WazzimaGiygg Core**. Este espaço reúne o melhor de três tradições editoriais: o rigor de histórico e revisões do **MediaWiki**, o sistema modular de namespaces, notas e avaliação do **Wikidot**, e os infoboxes estruturados e atividade comunitária do **Fandom**.

[[note]]
Todas as páginas, revisões, discussões e preferências da sua área de trabalho são salvas diretamente no **Firebase Firestore** com autenticação via conta Google.
[[/note]]

== Navegação Rápida ==

Explore os principais dossiês e manuais registrados no acervo:

- [[lore:wazzimagiygg|WazzimaGiygg — Origem e Legado]] — Visão geral da identidade, objetivos e cronologia do projeto.
- [[arquivo:refutacao-chronus|Dossiê: Refutação a Chronus e Edmond Dantès]] — Registro documental e contraprovas arquivadas.
- [[guia:sintaxe-wiki|Guia de Sintaxe Wikitext]] — Aprenda a usar links internos, infoboxes, tabelas e avisos.
- [[artigo:arquitetura-desktop|Arquitetura do Desktop Core]] — Como funcionam janelas, atalhos persistentes e barra de tarefas.
- [[sistema:diretrizes-editoriais|Diretrizes Editoriais]] — Boas práticas de revisão, discussão e curadoria.

== Princípio do Arquivo ==

> E onde o rei é um mentiroso, o rebelde é a verdade.

Nosso compromisso editorial é preservar fontes verificáveis, manter um histórico transparente de cada edição e garantir que qualquer colaborador possa consultar versões anteriores por meio do comparador de diferenças (diff) na aba **Histórico**.

== Como Contribuir ==

1. Abra uma página existente e clique em **Editar** para aprimorar o texto, atualizar o infobox ou adicionar tags.
2. Sempre preencha o campo **Resumo da edição** para que outros editores acompanhem o que mudou em **Mudanças Recentes**.
3. Use a aba **Discussão** para propor ajustes estruturais, debater fontes ou sugerir novos tópicos.
4. Precisa testar uma formatação complexa? Abra o ícone **Laboratório Wiki** na área de trabalho.

== Recursos Integrados ==

|| Recurso || Inspiração || Função no WazzimaGiygg Core ||
|| Histórico e Diff || MediaWiki || Compara revisões linha por linha e restaura versões ||
|| Avaliação (+1 / -1) || Wikidot || Mede a relevância e clareza documental de cada verbete ||
|| Infobox Lateral || Fandom || Resume metadados, código de arquivo e imagem de capa ||
|| Namespaces e Tags || Wikidot || Organiza conteúdo em artigo:, arquivo:, lore:, guia: e sistema: ||
|| Aba Discussão || MediaWiki / Fandom || Fórum contextual vinculado a cada página ||`,
  },
  {
    id: 'page-lore-wazzimagiygg',
    slug: 'lore:wazzimagiygg',
    namespace: 'lore',
    title: 'WazzimaGiygg — Origem e Legado',
    subtitle: 'Síntese histórica da iniciativa documental e da plataforma Wiki World Web.',
    summary: 'Registro inicial da lore e missão institucional de WazzimaGiygg',
    infoboxTitle: 'WazzimaGiygg',
    infoboxType: 'Projeto e Legado',
    infoboxStatus: 'Documentado',
    infoboxOrigin: 'Wiki World Web',
    infoboxEra: '2024 – Atual',
    infoboxCode: 'LORE-014',
    infoboxBanner: ASSETS.loginBackdrop,
    tags: ['wazzimagiygg', 'legado', 'historia', 'wiki-world-web'],
    categories: ['Lore', 'Documentação Central'],
    status: 'published',
    content: `**WazzimaGiygg** nasceu como uma plataforma independente dedicada à memória digital, à verificação documental e à construção de um legado duradouro frente a narrativas distorcidas.

== Contexto e Propósito ==

O site surgiu para ser um espaço de registro transparente, reunindo documentação estruturada sobre eventos, autores e refutações. Ao contrário de repositórios fechados, a estrutura em wiki permite auditar cada parágrafo e acompanhar a evolução de cada fonte ao longo do tempo.

Veja também o registro completo em [[arquivo:refutacao-chronus|Dossiê de Refutação a Chronus]].

== Pilares do Projeto ==

- **Memória Verificável**: preservação de históricos completos sem apagamento silencioso.
- **Autonomia Editorial**: ambiente próprio com estética desktop dedicada à leitura e organização.
- **Colaboração Auditável**: edição vinculada a contas verificadas e logs de mudanças recentes.

[[lore]]
"Preservar o contexto é impedir que a versão mais ruidosa substitua o registro factual."
[[/lore]]

== Relação com o Core Desktop ==

O ambiente **WazzimaGiygg Core** transforma a wiki em um sistema operacional leve no navegador. Consulte [[artigo:arquitetura-desktop|Arquitetura do Desktop Core]] para entender os módulos da barra de tarefas e janelas flutuantes.`,
  },
  {
    id: 'page-arquivo-chronus',
    slug: 'arquivo:refutacao-chronus',
    namespace: 'arquivo',
    title: 'Dossiê: Refutação a Chronus e Edmond Dantès',
    subtitle: 'Compilado de declarações, linha do tempo e esclarecimentos públicos do acervo.',
    summary: 'Catalogação do dossiê de refutação no namespace arquivo:',
    infoboxTitle: 'Dossiê Chronus',
    infoboxType: 'Arquivo Documental',
    infoboxStatus: 'Em Revisão',
    infoboxOrigin: 'Acervo WZZM',
    infoboxEra: 'Registro Público',
    infoboxCode: 'ARQ-007',
    infoboxBanner: ASSETS.featuredArchive,
    tags: ['arquivo', 'chronus', 'refutacao', 'documentos'],
    categories: ['Arquivo', 'Investigações'],
    status: 'published',
    content: `Este dossiê reúne os registros centrais destinados a refutar acusações infundadas atribuídas a **WazzimaGiygg**, incluindo alegações de vandalismo e envio de ameaças por e-mail associadas a **Chronus** e à persona **Conde Edmond Dantès**.

[[warning]]
Ao editar este arquivo, sempre cite o motivo da alteração no resumo da edição e evite remover argumentos ou notas históricas sem consenso na aba **Discussão**.
[[/warning]]

== Declaração Central ==

WazzimaGiygg **não** pratica vandalismo digital e **não** realiza ameaças por correio eletrônico. O objetivo deste verbete é organizar contraprovas de forma serena, objetiva e verificável.

== Linha do Tempo de Verificação ==

|| Etapa || Foco do Registro || Situação ||
|| 01. Catalogação inicial || Levantamento das alegações públicas e contextos || Registrado ||
|| 02. Separação de fatos || Distinção entre acusação não comprovada e evidência || Em curso ||
|| 03. Revisão comunitária || Validação cruzada via aba Discussão || Aberto ||

== Páginas Relacionadas ==

- [[inicio|Voltar ao Portal Principal]]
- [[lore:wazzimagiygg|WazzimaGiygg — Origem e Legado]]
- [[sistema:diretrizes-editoriais|Diretrizes Editoriais para Dossiês]]`,
  },
  {
    id: 'page-guia-sintaxe',
    slug: 'guia:sintaxe-wiki',
    namespace: 'guia',
    title: 'Guia de Sintaxe Wikitext',
    subtitle: 'Referência rápida de formatação inspirada em Wikidot, MediaWiki e Fandom.',
    summary: 'Documentação da sintaxe suportada pelo renderizador do WazzimaGiygg Core',
    infoboxTitle: 'Sintaxe Wiki',
    infoboxType: 'Manual Técnico',
    infoboxStatus: 'Estável',
    infoboxOrigin: 'Core Engine',
    infoboxEra: 'Versão Atual',
    infoboxCode: 'GUIA-002',
    infoboxBanner: '',
    tags: ['guia', 'sintaxe', 'wikidot', 'mediawiki', 'ajuda'],
    categories: ['Guias', 'Documentação Central'],
    status: 'published',
    content: `O editor do **WazzimaGiygg Core** aceita uma sintaxe híbrida limpa, combinando marcações clássicas de **MediaWiki**, blocos de aviso do **Wikidot** e links internos automáticos.

== Títulos e Índice Automático ==

Use dois sinais de igual \`== Título ==\` para seções principais e três \`=== Subtítulo ===\` para subseções. O **Índice (Sumário)** da página é gerado automaticamente a partir desses títulos.

== Links Internos e Backlinks ==

Para criar links para outras páginas da wiki, utilize colchetes duplos:

\`\`\`wikitext
[[inicio]]
[[lore:wazzimagiygg|Conheça a origem do projeto]]
\`\`\`

Qualquer página que aponte para outro verbete aparecerá automaticamente na lista de **Páginas que apontam para cá (Backlinks)** no painel lateral direito.

== Destaques e Blocos de Aviso ==

Você pode destacar notas editoriais com blocos Wikidot:

\`\`\`wikitext
[[note]]
Esta é uma nota informativa de contexto.
[[/note]]

[[warning]]
Este bloco alerta sobre fontes em revisão ou regras críticas.
[[/warning]]

[[lore]]
Este bloco destaca citações de arquivo ou registros históricos.
[[/lore]]
\`\`\`

== Tabelas ==

Separe colunas usando barras duplas \`||\`:

\`\`\`wikitext
|| Coluna A || Coluna B ||
|| Valor 1 || Valor 2 ||
\`\`\`

Experimente todas essas marcações em tempo real no **Laboratório Wiki** acessível pela área de trabalho ou pelo menu **Ferramentas**.`,
  },
  {
    id: 'page-artigo-arquitetura',
    slug: 'artigo:arquitetura-desktop',
    namespace: 'artigo',
    title: 'Arquitetura do Desktop Core',
    subtitle: 'Design de janelas flutuantes, atalhos persistentes e barra de tarefas.',
    summary: 'Descrição técnica dos componentes da interface desktop',
    infoboxTitle: 'Desktop Core',
    infoboxType: 'Arquitetura UI',
    infoboxStatus: 'Ativo',
    infoboxOrigin: 'WazzimaGiygg Core',
    infoboxEra: 'Edição Web',
    infoboxCode: 'ART-010',
    infoboxBanner: ASSETS.desktopWallpaper,
    tags: ['desktop', 'interface', 'firebase', 'typescript'],
    categories: ['Tecnologia', 'Sistema'],
    status: 'published',
    content: `A interface do **WazzimaGiygg Core** reproduz a sensação tátil de um sistema operacional de mesa diretamente no navegador, utilizando **React**, **TypeScript** e **Firebase Firestore**.

== Componentes Principais ==

- **Área de Trabalho com Ícones Arrastáveis**: reposicione seus atalhos livremente; as coordenadas são salvas automaticamente na sua conta em \`privateUsers/{uid}/desktopIcons\`.
- **Gerenciador de Janelas**: suporte a múltiplas janelas simultâneas com arraste, redimensionamento, minimização, maximização e alternância pela barra de tarefas.
- **Barra de Tarefas**: reúne os menus **Iniciar**, **Wiki Not Pédia** e **Ferramentas**, além de ícones de janelas minimizadas, botão de organizar todas as janelas, sino de notificações e relógio digital.

== Segurança e Privacidade ==

Os dados pessoais (como e-mail, tema, papel de parede e lista de páginas vigiadas) ficam isolados na coleção privada do usuário, enquanto o conteúdo público e as revisões seguem regras granulares de validação no Firestore.

Volte para [[inicio|Página Inicial]] ou consulte [[sistema:diretrizes-editoriais|Diretrizes Editoriais]].`,
  },
  {
    id: 'page-sistema-diretrizes',
    slug: 'sistema:diretrizes-editoriais',
    namespace: 'sistema',
    title: 'Diretrizes Editoriais',
    subtitle: 'Regras de convivência, qualidade documental e curadoria de arquivos.',
    summary: 'Publicação das diretrizes editoriais da comunidade',
    infoboxTitle: 'Diretrizes',
    infoboxType: 'Política Editorial',
    infoboxStatus: 'Vigente',
    infoboxOrigin: 'Administração',
    infoboxEra: 'Permanente',
    infoboxCode: 'SYS-003',
    infoboxBanner: '',
    tags: ['regras', 'sistema', 'curadoria', 'editorial'],
    categories: ['Sistema', 'Guias'],
    status: 'published',
    content: `Para manter a credibilidade do **Wiki Not Pédia**, todos os colaboradores devem observar os seguintes princípios ao criar ou editar artigos:

== 1. Clareza e Resumo de Edição ==

Toda edição significativa deve conter um **resumo conciso** explicando a alteração. Isso facilita o trabalho de revisão na janela **Mudanças Recentes** e preserva o valor do histórico.

== 2. Uso Correto de Namespaces ==

- **artigo:** — verbetes enciclopédicos gerais e temas técnicos.
- **arquivo:** — dossiês, refutações e documentos de registro histórico.
- **lore:** — narrativas, cronologias e identidade do universo WazzimaGiygg.
- **guia:** — manuais de uso, sintaxe e tutoriais de colaboração.
- **sistema:** — políticas, índices e páginas de infraestrutura da wiki.
- **rascunho:** — textos em construção visíveis apenas ao autor até a publicação.

== 3. Discussão Antes de Conflitos ==

Ao discordar de uma passagem em [[arquivo:refutacao-chronus|dossiês sensíveis]] ou verbetes centrais, utilize primeiro a aba **Discussão** para registrar argumentos e buscar consenso.

== 4. Avaliação Consciente ==

O placar **+1 / -1** inspirado no Wikidot deve refletir a qualidade de redação, organização e verificação documental do artigo.`,
  },
];
