# WazzimaGiygg Core — Wiki Desktop

Plataforma colaborativa de wiki em formato de sistema operacional desktop (**MediaWiki + Wikidot + WikiWiki/PukiWiki + Fandom**), construída com **React 19**, **TypeScript**, **Vite**, **Tailwind CSS v4**, **Express** e **Firebase Firestore**.

---

## Principais Recursos

### 1. Experiência Desktop, Navegador Unificado & Wiki Colaborativa
- Interface de área de trabalho com múltiplas janelas redimensionáveis, barra de tarefas (incluindo atalho direto para o repositório oficial no [GitHub](https://github.com/natashaivanovichlegasov-cpu/WikiDesktop)), **18 atalhos padrão** no desktop (todos preservados), busca global (`Ctrl+K`) e propriedades de atalhos.
- **Navegador de Arquivos Unificado (`UnifiedFileExplorerWindow`)**: centraliza em uma única janela toda a navegação de artigos (`/indice`, `/artigos-recentes`), **Aplicativos** (`/aplicativos/*`), **Configurações** (`/configuracoes`), **Minha Conta / Usuário** (`/usuario`), **Comunidade / Contribuidores** (`/contribuidores`), **Administração & Burocracia** (`/administracao`), **Arquivos do Sistema** (`/sistema`) e **Banco Firebase** (`/firebase`). Qualquer aplicativo também pode ser destacado em janela independente quando desejado.
- **Menus de contexto globais (botão direito em todo o site)**: menu inteligente com ajuste automático às bordas da tela para ícones da área de trabalho, barra de tarefas, janelas e barras de título, campos de texto e **Editor Wikitext** (recortar, copiar, colar, formatação rápida), texto selecionado, links internos `[[slug]]`, links externos, imagens, tabelas (copiar célula, linha TSV ou tabela CSV), blocos de código, títulos com âncora e artigos da wiki (abrir, editar, discussão, histórico, código-fonte, vigiar e imprimir). Segure `Shift + botão direito` para acessar o menu nativo do navegador.
- **Gerenciador de Tarefas (`Ctrl+Shift+Esc`)**: janela estilo Windows com abas **Processos**, **Desempenho** e **Dados em memória**. Lista todas as janelas abertas e serviços em segundo plano com uso de memória (`performance.memory` real em navegadores Chromium, com estimativa DOM + dados nos demais), contagem de nós DOM por janela, tempo ativo, gráficos históricos ao vivo (Memória, DOM e FPS), mapa de calor de consumo e controles para focar, minimizar, maximizar, colocar em cascata ou finalizar tarefas.
- **Editor duplo (Formatado & Código)** e **proteção contra perda de dados**: alterne a qualquer momento entre **Formatado** (edição visual estilo documento com títulos, negrito/itálico/sublinhado, cores, tabelas editáveis, checklists clicáveis, imagens `wiki-img://`, links e preservação automática de blocos/macros), **Dividido** (código + prévia lado a lado), **Código** (Wikitext completo) e **Prévia**. Cola texto puro com segurança, inclui barra de formatação, modelos e namespaces `artigo:`, `arquivo:` e `rascunho:`, verificação antispam (`spamCheck`) e exibe indicador âmbar na barra de tarefas/janela + alerta de confirmação antes de fechar janelas (ou a aba do navegador) com alterações não salvas.
- **Recursos importados do Wikidot**:
  - **Abas interativas**: `[[tabview]]` com `[[tab Título]]...[[/tab]]`.
  - **Módulos dinâmicos**: `[[module ListPages]]`, `[[module TagCloud]]`, `[[module Backlinks]]`, `[[module WantedPages]]`, `[[module OrphanPages]]`, `[[module PageTree]]`, `[[module Rate]]` e `[[footnoteblock]]`.
  - **Transclusão e blocos**: `[[include slug]]` (com proteção contra ciclos e profundidade máxima), caixas `[[box|Título]]...[[/box]]` / `[[div]]...[[/div]]` e botões `[[button|Rótulo|destino]]`.
  - **Sintaxe inline**: notas de rodapé `[[footnote]]...[[/footnote]]`, texto monoespaçado `{{mono}}` e tamanho `[[size:small|large|xl|texto]]`.
  - **Ferramentas Wikidot na barra lateral**: página aleatória, copiar link `[[slug|Título]]`, baixar código-fonte (`.wikitext`), imprimir e clonar página para `rascunho:`.
- **Recursos importados do WikiWiki (PukiWiki)**:
  - **Plugins de bloco**: `#recent(N)` (atualizações agrupadas por data), `#popular(N)` (mais acessadas), `#ls2(prefixo)` (subpáginas), `#region(Título)` / `#endregion` (seção recolhível), `#tablesort` (tabelas ordenáveis e filtráveis), `#comment` (atalho para Discussão), `#counter`, `#contents`, `#taglist`, `#aname(id)`, `#includex(slug)`, `#br` e `#hr`.
  - **Listas de definição e tabelas interativas**: `:Termo|Descrição`, cabeçalhos de célula com `~`, alinhamento `LEFT:`/`CENTER:`/`RIGHT:`, ordenação por coluna e filtro de linhas.
  - **Sintaxe inline**: furigana/leitura `&ruby(leitura){texto};`, cores `&color(cor,fundo){texto};`, tamanho `&size(px){texto};`, glossário `&tooltip(dica){texto};`, selo `&new;`, `&counter;`, `&page;`, `&lastmod;`, tachado `%%texto%%` e notas `((nota))`.
  - **MenuBar WikiWiki e navegação**: painel lateral com abas **Recentes** e **Populares** e botão **Voltar ao topo** no rodapé dos artigos.
- **Categorias Wiki e Navegador de Arquivos (estilo SO)**: **80 categorias principais públicas** e **922 subcategorias públicas integradas** (**563 de 2º nível** `Categoria/Subcategoria` + **359 de 3º nível** `Categoria/Subcategoria/Sub-subcategoria`, totalizando **1.002 pastas públicas**), além de criação livre com `/`. Para **Administradores e Burocratas**, há ainda **18 categorias exclusivas da administração** e **360 subcategorias** (**73 de 2º nível** + **287 de 3º nível**, totalizando **378 pastas restritas**, **1.380 pastas no total** sem duplicatas e dentro do limite de 60 caracteres do Firestore): *Administração* (incluindo *Verificação de Contas*, *Discurso de Desbloqueio*, *Bloqueios e Banimentos*, *Revisão de Conteúdo*, *Cargos e Permissões*, *Auditoria e Logs*, *Segurança e Incidentes* e *Privacidade e Conformidade*), *Moderação*, *Burocracia*, *Verificação e Confiança*, *Operações do Sistema*, *Tribunal e Recursos*, *Antifraude e Contas*, *Jurídico e Compliance*, *Qualidade Editorial*, *Governança e Votações*, *Segurança Cibernética*, *Arquivo Administrativo*, *Saúde da Comunidade*, *Gestão de Mídias*, *Infraestrutura e Banco*, *Ferramentas e Automação*, *Relações e Comunicação* e *Qualidade da Staff*. Usuários comuns não visualizam, não pesquisam (`Ctrl+K`) nem podem atribuir essas categorias restritas no *Seletor*, em *Nova Página*, na aba *Editar* ou no *Navegador de Arquivos*. O seletor visual permite expandir até o 3º nível, filtrar por escopo (*Todas*, *Públicas*, *Exclusivas Admin* para admins/burocratas) e buscar em tempo real. O **Navegador de Arquivos** exibe árvore lateral expansível de múltiplos níveis (com contagens acumuladas ao vivo), pastas virtuais (*Todas as Páginas*, *Categorias*, *Sem categoria*, *Namespaces*, *Tags*, *Mais Vistas*, *Verificadas*, *Protegidas*, *Arquivadas*, *Vigias* e *Rascunhos*), colunas ordenáveis, barra de endereço editável (com aliases como `docs`, `sheets`, `gimp`, `midi`, `calc`, `console`), navegação por teclado (`↑`/`↓`, `Enter`, `Backspace`, `Alt+←/→`, `Ctrl+F`), painel lateral de prévia/inspetor, menu de botão direito, ação *"Criar artigo aqui"* já preenchendo categoria/subcategoria/namespace e links clicáveis direto dos artigos.
- **Menções e referências a usuários (`@` / `[[@uid|Nome]]`)**: no editor de artigos (modos *Formatado*, *Dividido* e *Código*), o botão **Usuário (`@`)** abre um seletor pesquisável de colaboradores registrados — e no modo *Código* também é possível digitar `@` para autocompletar diretamente no texto. Ao renderizar o artigo, cada referência aparece como um selo clicável que abre o cartão de perfil público do usuário (avatar, cargo, biografia e total de edições). Ao criar ou atualizar um artigo **publicado** (ou ao publicar um rascunho), cada usuário recém-referenciado recebe automaticamente um aviso destacado com ícone `@` em sua página de **Notificações** (e no sino da barra de tarefas), com link direto para abrir o artigo e proteção contra notificações duplicadas em edições seguintes.
- **Visualização e compartilhamento de diffs (`?page=&tab=history&diff=&base=`)**: na aba **Histórico**, é possível comparar qualquer par de revisões (seletores *De* e *Para*, inversão rápida e contagem `+N / -N / iguais`), alternar entre visualização **Unificada** e **Lado a lado**, ativar o filtro **Somente alterações**, copiar ou baixar o patch unificado (`.diff`) e compartilhar links diretos para uma página, aba ou diff específico (além de botão rápido de compartilhamento em cada revisão, em *Ferramentas Wikidot* e atalho *Ver diff / histórico* em *Artigos Recentes* no Navegador de Arquivos). Links diretos abrem automaticamente a janela da Wiki na revisão e comparação indicadas.
- Sistema completo de revisões, comentários, favoritos, verificação de páginas, patrulhamento de mudanças recentes, lixeira e restauração.
- **Resiliência de conexão com Firestore**: long polling forçado com cache persistente multi-abas (fallback automático para memória), retentativas automáticas em erros transitórios de rede e botão de reconexão na inicialização.

### 2. Suíte de Aplicativos Integrados (24 apps em `/aplicativos`)
Todos os aplicativos abrem dentro do **Navegador de Arquivos Unificado** (`/aplicativos/<app>`) e também podem ser executados em janela independente:

- **Alpha Player V1.007474 (Editor de Vídeo + recursos Sony Vegas Pro)** (`/aplicativos/alphaPlayerV1`): editor multipista completo com linha do tempo interativa, prévias animadas em tempo real e exportação real em **MP4 (H.264/AAC via WebCodecs + `mp4-muxer`, com fallback MediaRecorder)** e **WebM**.
  - **66 modelos prontos (`VIDEO_TEMPLATES`)** em 6 categorias (`todos`, `social`, `youtube`, `negocios`, `cinema`, `musica`) com barra de busca.
  - **36 cenas procedurais animadas (`PROCEDURAL_SCENES`)** renderizadas via `<canvas>`.
  - **108 filtros e LUTs de cor (`FILTER_PRESETS`)** em 6 categorias (`todos`, `cinema`, `vintage`, `cor`, `pb`, `criativo`) com busca e botão **Aplicar em todos** em 1 clique.
  - **Biblioteca de músicas MP3 do repositório**: leitura automática ao abrir o projeto de arquivos `.mp3` em `public/music/` (subpastas `lofi`, `eletronica`, `cinema`, `ambiente`), prévia ao vivo, filtro por pasta, inserção persistente por `sourceUrl` na linha do tempo e mixagem offline na exportação.
  - **Recursos avançados estilo Sony Vegas Pro**: marcadores (`M`) com navegador de salto e edição de rótulos, região de loop (`I`/`O`), *Auto-Ripple* (`Ctrl+L`), compactação magnética de lacunas (**Compactar**), divisão total (`Shift+S`), controle de faixa (*Mute*, *Solo*, *Lock*, volume e modo de mesclagem), *crossfades* (`X`), curvas de *fade*, *keyframes* de *Pan/Crop*, espelhamento horizontal e vertical (**Esp. H / Esp. V**), presets rápidos de velocidade (`0.5x` a `3x`), controle numérico de **Início / Duração**, botão de reset/centralizar transformação, rack de efeitos FX (*Chroma Keyer*, *Glow*, temperatura, *RGB Split*, *Scanlines*, pixelização), áudio (*Pan*, EQ de 3 bandas, *Pitch*), medidor VU estéreo ao vivo, timecode SMPTE e *shuttle* `J`/`K`/`L`.
  - **Legendas SRT/VTT, Snapshot PNG, Guias & Backup JSON**: nova aba **Legendas** com importação `.srt`/`.vtt`, exportação `.srt`, criação rápida e gerador em lote na agulha; estilos de texto editáveis (**Limpo**, **Caixa**, **Lower Third**, **Contorno**, **Título Bold**), alinhamento e cor da caixa com aplicação em lote; captura de **Snapshot PNG** do quadro atual (`Shift` salva direto na Mídia); guias visuais de composição (**Regra dos Terços** e **Zona Segura**, apenas na prévia); cor de fundo do projeto no inspetor; exportação/importação de backup `.alpha.json`; **título/nome de arquivo personalizável** na renderização; **vinheta de encerramento automática de 3s** (*"Ecossistema WazzimaGiygg. Don't Play fool, Chronus!"*) em todo vídeo exportado; e **propriedades/metadados automáticos em arquivos MP4** (`©cmt` Comentários, `desc` Descrição e `©too` Codificador) com a frase *"Feito com a ferramenta do ecossistema WazzimaGiygg Alpha Player. Don't Play Fool, Chronus!"*.
  - **Fluxo profissional na linha do tempo**: menu de contexto com botão direito nos clipes, copiar/recortar/colar na agulha (`Ctrl+C`/`X`/`V`), **copiar e colar atributos** (`Ctrl+Shift+V`), **congelar quadro (3s)**, mover entre trilhas, ajustar loop ao clipe, **transição de saída** (`transitionOut`) simétrica na prévia e na exportação, aplicação em lote de **Cor**, **FX**, **Fade** e **EQ de áudio**, presets rápidos de fade (`Sem` a `1.2s`) e de nível/ducking de áudio (`Mudo`, `Fundo 25%`, `Normal`, `Boost 135%`), zoom suave com **`Ctrl + Scroll`**, atalhos `Home`/`End`/`F` e modal interativo de **Atalhos de teclado (`?`)**.
  - **Biblioteca de Projetos, Auto-Save & Controle de Preview**: modal **Projetos** para salvar, abrir, duplicar e excluir múltiplos projetos localmente com **Auto-Save automático** a cada 10 segundos; modo **Mover** ativo por padrão para clicar e arrastar **qualquer objeto visível direto no `<canvas>`** (com seleção automática ao clicar, guias magnéticas de centro, suporte a desfazer `Ctrl+Z`, duplo clique para *play/pause*, *scroll* para ajustar escala e controles numéricos de posição `-100%` a `100%` com botão **Centralizar**); alternância de qualidade da prévia (**HD** / **½x** sem afetar a exportação); seletor de **FPS do projeto (`24` / `30` / `60`)**; e **Barras de Cinema (`Letterbox 2.39:1`)** aplicadas na prévia e nos vídeos exportados.
  - **Camadas dinâmicas, arraste entre camadas e limpeza total**: botão **`+ Camada`** na barra da linha do tempo e no cabeçalho **Trilhas** para inserir novas camadas de **Texto**, **Elementos**, **Vídeo** ou **Áudio** (com remoção individual das camadas extras, suporte no menu **Mover:**, na renderização, na exportação de vídeo/áudio e nos backups `.alpha.json`); **arraste direto de clipes entre camadas** compatíveis e desbloqueadas na linha do tempo (com destaque visual de destino válido/inválido e suporte a desfazer `Ctrl+Z`); **ajuste de tamanho de objetos** pelas **4 alças de redimensionamento** no modo **Tamanho** diretamente na prévia (`15%`–`400%`) e por campo numérico/presets rápidos (`25%` a `200%`) no inspetor; **Amassar / Esticar** independente pelas **4 alças laterais** da caixa de seleção ou pelos controles **Largura (X)** e **Altura (Y)** (`10%`–`400%`, com botão **Normal (100%)**), além da ação **Amassar às camadas acima** (no inspetor e no menu de clique direito) que ajusta automaticamente o objeto ao maior espaço livre sem colidir com camadas superiores; **12 objetos geométricos com cor customizada** (**Retângulo**, **Retângulo Arredondado**, **Círculo**, **Elipse**, **Triângulo**, **Losango**, **Pentágono**, **Hexágono**, **Estrela**, **Coração**, **Seta** e **Linha**) disponíveis nas abas **Mídia** e **Elementos**, com seletor de cor, paleta rápida, modo **Preenchido / Contorno**, cor/espessura de borda e edição ao vivo no inspetor; e botão **Limpar tudo** com modal de confirmação (com opção para também remover mídias importadas do painel **Mídia**) para zerar clipes, camadas extras, marcadores, loop e histórico de desfazer.
  - **Motor Profissional V1.007474**: nova aba **Másc.** com **Recorte de Bordas (Crop)**, **10 Máscaras Geométricas** (*Retângulo*, *Arredondado*, *Círculo*, *Oval*, *Losango*, *Coração*, *Estrela*, *Metade Esq./Dir.*) com suavização (*Feather*), escala, deslocamento X/Y e modo **Inverter**, **Borda & Cantos Arredondados** e **Sombra Projetada** (tudo aplicado na prévia e na exportação); **Color Grading Cinema** com 6 presets (*Teal & Orange Pro*, *Kodak 2383*, *Noir Prata*, *Cyber Neon*, *Matte Filme*, *Azul Ártico*), Exposição, Desbotar Pretos, Microcontraste/Nitidez, Grão de Filme 35mm, Split Toning (Sombras/Realces) e **Escopo RGB ao vivo** (Luma/R/G/B); **6 Curvas de Velocidade (Speed Ramp)** com miniatura SVG; **Alinhamento & Picture-in-Picture (PiP)** em 1 clique; **4 novas animações de texto** (*Descer*, *Zoom suave*, *Glitch* e *Onda*); **Dinâmica de Estúdio** no áudio (High-Pass 90Hz, Compressor 4:1, Normalização de pico na exportação e **Auto-Ducking 30%**), leitura **dBFS** ao lado do VU estéreo; **Guias de composição em 5 modos** (*Off*, *Terços*, *Zona segura*, *Proporção áurea*, *Cruz central*); **Minimapa da linha do tempo** com navegação por clique; e modal de **Diagnóstico do Projeto** com estatísticas de FX/máscaras/grade e exportação de **Capítulos YouTube** e **CSV**.
- **Console da Wiki / Prompt (`promptw.exe`)** (`Ctrl+\``): terminal interativo com **79 comandos** em 7 categorias, ajuda contextual (`help` / `help <comando>`), catálogo lateral pesquisável, **busca na saída do terminal**, **pausa/retomada da auto-rolagem**, autocompletar (`Tab`), histórico persistente (`↑`/`↓`), links clicáveis nas saídas, execução em lote (`batch`), avaliador matemático seguro (`calc`, sem `eval`/`new Function`), ajuste de tamanho de fonte e **exportação do log do prompt, daemon e snapshot de sincronização para `.txt` e `.json`** (pelo botão **Exportar .txt** na barra superior ou via CLI com **`logs --export`**, **`export txt`** e **`export logs`**). Inclui o **Monitor de Dados Sincronizados** (botão **Sincronizados** com contador ao vivo e nível de filtro `SYNC`), exibindo em tempo real todas as atualizações de **Firestore** (`pages`, `drafts`, `recentChanges`, `notifications`, `wikiImages`, `extensions`, `bots`, `wikiTemplates`, `discussions`), **`localStorage`** (aba atual e sincronização entre abas via evento `storage`) e **estado em memória** (janelas, vigias, perfil e preferências de desktop), com prévia expansível segura (segredos, tokens e e-mails ocultos), cópia rápida e comandos CLI **`sync`**, **`sync-inspect <canal>`** e **`sync-clear`**. Opera em conjunto com o **daemon oculto `promptw.exe` (PID 4)**, que inicia antes da interface e coleta continuamente em segundo plano logs de ações TypeScript (`console.*`, `localStorage`, erros globais e promessas rejeitadas), chamadas `fetch`/API (com *fallback* passivo via `PerformanceObserver` em ambientes com `window.fetch` somente leitura e ocultação automática de chaves/tokens), abertura/fechamento de janelas, cliques de interface e atalhos globais. O processo é **protegido e não pode ser encerrado** pelo botão fechar (apenas se oculta em segundo plano), pelo Gerenciador de Tarefas ou por `close console`; encerrá-lo via **`taskkill promptw`** dispara uma **Tela Azul da Morte (`CRITICAL_PROCESS_DIED · 0x000000EF`)** em *softlock* que exige atualizar o navegador (`F5` / `Ctrl+R`). Ações destrutivas (`delete`, `db-del`, `reset-consent`, `logout`) exigem `--confirm`.
  - **Sistema & Ajuda (18)**: `help`, `clear`, `echo`, `history`, `whoami`, `status`, `time`, `version`, `calc`, `export`, `shortcuts`, `batch`, `tasklist`, `taskkill`, `logs`, `sync`, `sync-inspect`, `sync-clear`
  - **Páginas & Artigos (23)**: `ls`, `search`, `read`, `cat`, `info`, `revisions`, `create`, `edit`, `delete`, `comment`, `vote`, `watch`, `unwatch`, `watchlist`, `drafts`, `recent`, `popular`, `backlinks`, `wanted`, `orphans`, `verify`, `unverify`, `patrol`
  - **Categorias & Tags (7)**: `categories`, `cat-add`, `cat-rm`, `tags`, `tag-add`, `tag-rm`, `namespaces`
  - **Navegação & Janelas (12)**: `open`, `cd`, `windows`, `focus`, `minimize`, `maximize`, `close`, `cascade`, `restore`, `theme`, `wallpaper`, `reset-icons`
  - **Usuários & Conta (7)**: `users`, `profile`, `notifs`, `notif-read`, `notif-del`, `reset-consent`, `logout`
  - **Extensões, Bots & Modelos (8)**: `ext`, `ext-info`, `ext-toggle`, `bots`, `bot-run`, `templates`, `tpl-info`, `tpl-use`
  - **Banco Firebase (4)**: `db-ls`, `db-get`, `db-del`, `db-refresh`
- **Editor de Texto (Word & Docs)** (`/aplicativos/docs`): processador de texto completo com modelos (`DOC_TEMPLATES`), tamanhos/orientações/margens de página, fontes, cores, tabelas, comentários com respostas, histórico de revisões, estatísticas, sumário automático e exportação para **Word (`.doc`)**, **HTML**, **Markdown**, **TXT**, **JSON** e impressão/PDF.
- **Editor de Planilhas (Excel & Sheets)** (`/aplicativos/sheets`): múltiplas abas, modelos (orçamento e vendas), estilos e formatos numéricos, avaliação de fórmulas e exportação para **CSV**, **Excel (`.xls` HTML)** e **JSON** (`wazzima-sheets-json/v1`, registros ou matriz), além de importação de arquivos JSON.
- **Apresentações (LibreOffice Impress)** (`/aplicativos/impress`): editor de slides com temas, transições, formas e exportação (`impressCodec`).
- **Desenho Vetorial (LibreOffice Draw)** (`/aplicativos/draw`): criação e edição de diagramas e ilustrações vetoriais (`drawCodec`).
- **Fórmulas Matemáticas (LibreOffice Math)** (`/aplicativos/math`): compositor de equações e expressões matemáticas com prévia formatada (`mathCodec`).
- **Source Engine (Half-Life 2 Arena)** (`/aplicativos/sourcegame`): arena 3D interativa construída com **Three.js**, contendo modelos, texturas procedurais, mapas e áudio próprios (`src/lib/sourceEngine/`).
- **Editor de Imagem (GIMP)** (`/aplicativos/gimp`): edição raster avançada com camadas, modos de mesclagem, pincéis, seleções, filtros, ajustes de cor e exportação PNG/JPEG/WebP (`gimpEngine`).
- **Editor de Imagens (JSON)** (`/aplicativos/paint`, `wazzima-paint-json/v1`): criação, edição, redimensionamento e exportação/importação em JSON (`< 1 MB`) e GIF/PNG/JPG, integrado aos anexos dos artigos.
- **Editor MIDI & Sintetizador** (`/aplicativos/midi`): Piano Roll multifixas, rack de sintetizador avançado (`SynthRackPanel`, presets em `synthPresets`), teclado virtual (`PianoKeyboardDock`), sequenciador, importação/exportação `.mid` e renderização/exportação de áudio **MP3/WAV** (`@breezystack/lamejs`).
- **Calculadora** (`/aplicativos/calculator`): inspirada na Calculadora do Windows, com modos Padrão, Científica, Programador (64-bit), Cálculo de Data e conversores de unidades (`calculatorEngine`).
- **Dicionário da Língua Portuguesa** (`/aplicativos/dictionary`): acervo editorial curado com **194 verbetes em português**, definições, divisão e contagem silábica/letras, tonicidade (com filtro), transcrição IPA, pronúncia em áudio (`pt-BR`), sinônimos/antônimos e **família lexical** clicáveis, **expressões comuns**, **traduções de referência (EN/ES)**, **regência**, dicas do **Acordo Ortográfico**, etimologia, **Palavra do Dia**, **Guia da Língua Portuguesa** (Acentuação, Uso do Hífen, Dúvidas Frequentes e Figuras de Linguagem), favoritos/histórico locais, cópia em **Wikitext** e consulta online ao **Dicionário Aberto** (`/api/dictionary`).
- **Bloco de Notas** (`/aplicativos/notepad` · aliases: `notepad`, `notas`, `nota`, `bloco`, `bloco-de-notas`, `txt`): editor rápido de notas em **múltiplas abas** com barra lateral recolhível (busca em tempo real, filtro por fixadas/formato, ordenação, tags, fixar no topo, duplicar e renomear inline), **salvamento automático local** (`wazzima-notepad-notes-v1` / `wazzima-notepad-prefs-v1`, visível também no monitor **Sincronizados** do Console), **Localizar e Substituir** (`Ctrl+F` / `Ctrl+H`) com suporte a maiúsculas/minúsculas e **Regex**, **Ir para linha** (`Ctrl+G`), números de linha sincronizados com a rolagem, quebra de linha automática, **fontes** (*Mono*, *Sans*, *Serif*), **4 temas** (*Escuro*, *Sépia*, *Claro*, *Matrix*), **transformações de texto** (MAIÚSCULAS, minúsculas, Título, ordenar linhas A–Z/Z–A, remover duplicadas, remover espaços finais e converter tabs), inserção rápida de data/hora (`F5`), tarefas `[ ]` e separadores, **prévia Markdown segura em React** (modo Editar, Dividir ou Prévia), abertura de arquivos locais (`.txt`, `.md`, `.log`, `.json`, `.csv`, `.js`, `.ts`, `.html`, `.css`, `.xml`, `.ini`, `.wikitext`), exportação (`.txt`, `.md`, `.log`, `.wikitext`, `.json`, `.html` seguro), **backup/importação JSON de todas as notas**, cópia em **Wikitext**, impressão e barra de status com linha/coluna, seleção, palavras, caracteres, linhas, tempo estimado de leitura e codificação `UTF-8 · LF`.
- **Personalização & Aparência** (`/aplicativos/appearance` · aliases: `appearance`, `aparencia`, `aparência`, `personalizacao`, `personalização`, `visual`, `tamanho`, `tamanhos`): estúdio de customização visual com prévia ao vivo em 6 abas (**Presets**, **Tamanhos**, **Cores & Vidro**, **Papel de Parede**, **Ícones & Barra** e **Acessibilidade**), 6 presets prontos, escala tipográfica, dimensões de ícones/barra/título/raio de janelas, cor de destaque, desfoque e opacidade de vidro, filtros de papel de parede, modo alto contraste e movimento reduzido, persistidos em `wazzima-appearance-v1` com importação/exportação `.json`.
- **Editor de Imagens VTF (Source / Sprays)** (`/aplicativos/vtf` · aliases: `vtf`, `vtf-editor`, `vtfeditor`, `spray`, `sprays`, `tf2`, `vmt`, `textura`): implementação completa em TypeScript inspirada no **`Mishcatt/VTF-Editor`**, com decodificador e codificador binário nativo **Valve Texture Format (`v7.1`–`v7.5`)** em `src/lib/vtf/vtfCodec.ts`, compressão **DXT1 / DXT1α / DXT3 / DXT5** e formatos sem perda (**RGBA8888, BGRA8888, BGRX8888, RGB888, BGR888, ABGR8888, RGB565, IA88, I8, A8**), **sprays animados** a partir de múltiplas imagens, **GIF animado** e **vídeo**, **Fading Sprays** (substituição individual de qualquer nível de mipmap com simulador de distância ao vivo), **alerta automático de 512 KB (TF2)**, ajustes de brilho/contraste/saturação/nitidez/espelhamento, **gerador de Normal Map (Sobel)**, edição de **flags `TEXTUREFLAGS_*`**, refletividade VRAD, visualização de recursos `v7.3+` e exportação de **`.vtf`**, **`.vmt`**, **PNG** e **Sprite Sheet PNG**.
- **BSPSRC (Descompilador Source `.BSP` → `.VMF`)** (`/aplicativos/bspsrc` · aliases: `bspsrc`, `bspsource`, `bsp`, `vmf`, `hammer`, `decompiler`, `descompilador`): implementação em TypeScript puro inspirada no **`ata4/bspsrc`**, com parser binário **VBSP** (`src/lib/bspsrc/bspParser.ts`) para cabeçalho, **64 lumps**, entidades e I/O, planos, `texdata`/`texinfo`, modelos, brushes, `prop_static` (`LUMP_GAME_LUMP` / `sprp`), navegador e extrator de **pakfile ZIP** embutido, detecção heurística anti-decompilação (`info_no_decomp`, flags em `worldspawn`), **prévia 2D interativa (XY/XZ/YZ)** em `<canvas>`, mapa de demonstração embutido e descompilador para **Hammer `.vmf`** (`src/lib/bspsrc/vmfDecompiler.ts`) com opções filtráveis e log detalhado.
- **CAD Studio Pro (DWG / DXF)** (`/aplicativos/cad`): visualizador e modelador CAD estilo AutoCAD com **múltiplas abas (MDI)** e autosave local, alimentado por **`@mlightcad/libredwg-web` (LibreDWG WASM)** em `/wasm/` para abertura nativa de `.dwg` e `.dxf`, **Visualizador Multi-Ângulo 3D** (`Ângulos 3D` / CLI `3D`, `ORBIT`, `QUAD`, `ISO`) com **Órbita 360°**, **4 Vistas simultâneas** (*Topo, Frontal, Lateral, Órbita 3D*), **comparação 4 ISO** (*NE/NO/SE/SO*), **10 ângulos predefinidos**, **Extrusão Z automática por camada** (paredes, portas, janelas), projeção **Perspectiva/Ortográfica**, rotação 360° automática e exportação PNG, ferramentas de desenho (**Linha, Polilinha, Parede dupla/MLine com cantos chanfrados e hachura opcional, Retângulo, Polígono regular, Círculo, Arco, Elipse, Spline, Hachura ANSI31/Cruzado/Grade/Pontos/Sólido, Nuvem de revisão, Chamada/Seta Leader, Linha auxiliar XLine, Tabela técnica, Escada paramétrica, Gerador de Eixos Estruturais com bolhas, Texto, Cota Linear, Cota de Raio/Diâmetro, Cota Angular/DAN, Cota Rápida/QDIM, Marca de Centro/CM, Ponto**), **Biblioteca de Blocos CAD** (12 símbolos arquitetônicos/mobiliário/elétricos/mecânicos + criação de blocos personalizados), **Dynamic Input HUD perto do cursor (`F12`)**, **prévia fantasma multi-entidades** (Mover, Copiar, Rotacionar, Espelhar, Alinhar e MLine), **Localizar e Substituir texto (`Ctrl+F` / `FIND`)**, **Seleção Rápida (`QS` / `QSELECT`)**, **Vistas Salvas (`VIEW`)**, medição (**Distância e Área/Perímetro ao vivo**), operações de engenharia (**Mover, Copiar, Rotacionar, Escala, Espelhar, Alinhar 2 pontos, Alinhar & Distribuir limites, Ordem de desenho FRONT/BACK, Offset, Fillet, Chamfer, Trim, Extend, Quebrar/Break, Dividir/Divide, Copiar Propriedades/MatchProp, Matriz Retangular/Polar, Explodir, Unir, Selecionar Similares, Isolar/Restaurar camadas LAYISO/LAYUNISO, Zoom na Seleção/ZS, Limpar XLines/CLRXL**), **CLI com distância direta (DDE) e execução em lote (`;`)**, **OSNAP com Interseção**, **Rastreamento Polar (45°)**, **réguas técnicas**, **minimapa clicável**, modo **monocromático CTB**, **Quantitativo / BOM (CSV)**, **Purge/Auditoria** e exportação em **DXF R2000**, **WBlock DXF (seleção)**, **SVG**, **PNG**, **JSON** e **Prancha ABNT (A4–A1 com carimbo técnico)**.
- **CAD WAZ v6 (Modelagem Paramétrica 3D)** (`/aplicativos/cadwaz` · `/aplicativos/inventor3d`): CAD mecânico 3D em **Three.js PBR** com **34 peças paramétricas** (*Engrenagem Cilíndrica, Engrenagem Cônica, Rosca Sem-Fim, Cremalheira Linear, Polia em V, Polia Dentada GT2, Coroa de Corrente ASA, Acoplamento de Garras, Cubo Chavetado DIN 6885, Came Excêntrico, Flange PCD, Suporte em L, Mancal de Pedestal, Volante de Válvula, Dissipador Aletado, Dobradiça Industrial, Anel O-Ring ISO 3601, Eixo Escalonado, Fuso Roscado, Guia Linear CNC, Rolamento de Esferas, Parafuso Sextavado, Parafuso Allen, Porca Sextavada, Arruela Lisa, Espaçador Sextavado, Curva 90°, Conexão T, Mola Helicoidal, Bocal Cônico, Viga I, Perfil U, Perfil T-Slot 4040 e Bloco Extrudado*), **12 montagens prontas** (incluindo *Pórtico CNC Perfil T-Slot 4040* e *Transmissão Sincronizada GT2 & Corrente*), **14 materiais de engenharia** (incluindo *Bronze SAE 660*, *Nylon PA12*, *Delrin POM*, *PTFE/Teflon* e *Borracha NBR 70*) com **comparador rápido de peso e custo (1 clique)**, **biblioteca local de projetos salvos**, **notas técnicas e tolerâncias por peça**, **escala uniforme rápida (`0.5×`–`2×`)**, **foco na peça selecionada (`Z`)**, **inversão do plano de corte (`Flip`)**, **controles em lote**, **3 presets de iluminação de estúdio**, **Turntable 360° (`R`)**, **gizmo 3D com Snap (`G`)**, **espelhamento de cópia X/Y/Z**, **leitura `Box3` em tempo real**, **calculadora de engrenagens e torque com aplicação direta da distância entre centros (`a`)**, **tabela ISO M3–M24**, **medição 3D**, **detector de interferências**, **mapa σ/SF**, **Prancha Técnica 2D (IDW / ABNT SVG)**, **Relatório Técnico imprimível (`.html`)**, **BOM CSV Excel (UTF-8 BOM)** e exportação completa em **STL Binário/ASCII**, **STL da peça selecionada**, **glTF 2.0 (`.glb`)**, **OBJ**, **SVG**, **HTML**, **CSV**, **JSON** e **PNG**.
- **livrewww V0.1 (Beta — Transmissão ao Vivo YouTube)** (`/aplicativos/ytlive` · aliases: `livrewww`, `livrewww-v0.1`, `livre`, `live`, `youtube`, `stream`, `rtmp`, `obs`): estúdio em fase **Beta** para transmissão ao vivo no **YouTube Live** via relay **RTMP/RTMPS** (`/api/livestream-ws` + `ffmpeg` `libx264`/`aac`), com captura simultânea de **câmera**, **microfone** (com cancelamento de eco e supressão de ruído), **janela fora do navegador** e **áudio do computador** (`getDisplayMedia`), **mixer Web Audio** com medidores VU e compressor, **5 cenas em `<canvas>`** (PiP, lado a lado, tela cheia, câmera cheia e câmera com janela em PiP), overlays editáveis (*AO VIVO*, nome do canal e *lower third*), controle de qualidade (`480p30`–`1080p30`), campo de **Servidor Relay RTMP externo** com guia rápido copiável e **gravação local em `.webm`** (funciona 100% no navegador, inclusive na Vercel). A chave de transmissão é mantida apenas em memória de sessão.
- **Gerenciador de Tarefas** (`Ctrl+Shift+Esc`), **Laboratório Wikitext**, **Notícias Recentes** e **Explorador Científico**.

### 3. Explorador Científico (55 Repositórios Abertos Ativos)
Janela integrada que consulta **55 repositórios acadêmicos reais** em paralelo (sem necessidade de chaves de API), com deduplicação automática por DOI/título e importação direta para a wiki como páginas formatadas com infobox, tabela bibliográfica e citações prontas.

#### Opções de Busca e Filtros
- **Grupos / Regiões**:
  - **Principais (14 rápidos)**: Crossref, arXiv, Europe PMC, DOAJ, Zenodo, PLOS, HAL Archives, DataCite, PubMed, OpenAIRE, ERIC, INSPIRE-HEP, NASA NTRS e World Bank.
  - **Todos os repositórios (55)** ou seleção de um **repositório individual**.
  - **Brasil (7)**: BDTD (IBICT), UFMG, UFSCar, UFV Locus, UNILA, UNESP e REDU (Unicamp).
  - **Portugal & Espanha (2)**: ULisboa e RiuNet (UPV).
  - **América Latina (9)**: Brasil (7) + CEPAL (ONU) e CONICET Digital (Argentina).
  - **EUA & Canadá (20)**: arXiv, PubMed, PMC, NCBI Bookshelf, ERIC, NASA NTRS, ClinicalTrials.gov, USGS, OSTI.gov, MedlinePlus, CaltechDATA, NBER, DSpace@MIT, Dryad, Borealis, QDR, ASU, FIU, UDel e UVA LibraData.
  - **Europa (17)**: Europe PMC, DOAJ, Zenodo, HAL, OpenAIRE, INSPIRE-HEP, ChEMBL, BioStudies, eLife, CERN Open Data, ULisboa, UPV, DataverseNL, DataverseNO, heiDATA, AUSSDA e UniMi.
  - **Saúde, Ciência & Dados (21)**: bases biomédicas, clínicas, biodiversidade, química, física e datasets científicos.
  - **Globais, ONU & Livros (13)**: Crossref, Crossref Books, DOAJ, DataCite, World Bank, Open Knowledge (World Bank), UN Digital Library, CiNii Research, OpenAIRE, CEPAL, GBIF, Dryad e NBER.
- **Campo de busca**: `Tudo`, `Título`, `Autor` ou `Resumo` (enviando filtros nativos às APIs compatíveis, como arXiv, Crossref, Europe PMC, DOAJ, PLOS, HAL, PubMed/PMC, ERIC, INSPIRE, NASA e BDTD).
- **Painel de Busca Avançada (operadores acadêmicos)**:
  - Todas as palavras
  - Frase exata (`"termo exato"`)
  - Qualquer uma das palavras (`OR`)
  - Excluir palavras (`-termo`)
  - Onde ocorrem os termos (`qualquer lugar` ou `intitle:`)
  - Autor (`author:nome`)
  - Periódico / veículo (`source:revista`)
- **Filtros combinados**: tipo de documento (`Artigo`, `Preprint`, `Tese / Dissertação`, `Dataset`, `Livro`, `Relatório / Estudo`), idioma (`Todos`, `Português`, `Inglês`, `Espanhol`), intervalo de ano (`De` – `Até`), **Acesso aberto** e **Com PDF**.
- **Ordenação**: `Relevância`, `Mais recentes`, `Mais antigos`, `Título (A–Z)` e `Mais citados`.
- **Citações instantâneas** com cópia rápida em **ABNT**, **APA 7**, **Vancouver**, **MLA 9**, **Chicago 17** e **BibTeX**.
- **Importação em lote** com detecção de duplicatas já existentes na wiki (por código DOI/ID ou título), escolha de namespace (`artigo:`, `arquivo:`, `rascunho:`) e status inicial (`publicado` ou `rascunho`).

### 4. Central de Notícias Recentes (10 Feeds RSS em PT-BR)
Agregador ao vivo com cache de 3 minutos, deduplicação por link/título e importação para a wiki:
- Google Notícias (Principais, Mundo, Economia, Tecnologia e Ciência)
- G1
- Agência Brasil
- BBC Brasil
- CNN Brasil
- Tecnoblog
- Busca personalizada via Google Notícias (PT-BR)

### 5. Imagens JSON (`wazzima-paint-json/v1`), Ícones e Foto de Perfil
- **Upload direto de imagens em artigos**: no botão *Inserir imagem* do editor (*Formatado*, *Dividido* ou *Código*), a aba **Enviar JSON** permite enviar ou arrastar imagens (PNG, JPG, WebP, GIF ou SVG) compactadas preservando proporção em JSON (`wazzima-paint-json/v1`, sempre **abaixo de 1 MB**, teto seguro de 700 KB), gravadas no Firestore (`wikiImages`), recompiladas sob demanda via `wiki-img://` e disponíveis para download em `.json`.
- **Categorias de imagens anexadas**: 10 categorias integradas (*Geral*, *Fotografias*, *Ilustrações*, *Diagramas & Fluxos*, *Gráficos & Dados*, *Capturas de Tela*, *Mapas & Plantas*, *Ícones & Emblemas*, *Documentos & Fontes* e *Científico*) + criação de categorias personalizadas. Inclui filtro com contagem, selos visuais no seletor do editor e na biblioteca do Editor de Imagens, além de recategorização rápida pelo proprietário ou administrador.
- **Customização de ícones de atalho**: em *Propriedades do Atalho*, é possível enviar uma imagem (PNG, JPG, WebP, GIF ou SVG) que é compactada em JSON (`wazzima-paint-json/v1`, sempre **abaixo de 1 MB**, teto seguro de 700 KB), salva de forma privada no Firestore por usuário, recompilada automaticamente ao exibir o atalho e disponível para download do `.json` ou restauração do ícone padrão.
- **Customização da foto do usuário**: na aba *Perfil Público* (em `usuario/perfil` no Navegador e em **Configurações**), o usuário pode enviar uma foto recortada em formato quadrado, compactada em JSON (`wazzima-paint-json/v1`, sempre **abaixo de 1 MB**, teto seguro de 700 KB), salva no Firestore vinculada à conta e recompilada em menus, contas, diretório de contribuidores e gestão de usuários — com download do `.json` e restauração da foto padrão.
- **Separação automática**: ícones de atalho e fotos de perfil personalizados não poluem o seletor de imagens dos artigos nem a biblioteca do Editor de Imagens.

### 6. Governança, Controle de Acesso e 90 Predefinições
- Autenticação via Google Sign-In com papéis e status de conta (`admin`, `bureaucrat`, `editor`, bloqueio/banimento e logs de auditoria).
- Catálogo expandido com **90 predefinições** integradas (58 de uso comum + 32 administrativas).
- Gerenciadores integrados de **Extensões**, **Bots**, **Predefinições** e **Verificação/Patrulhamento** (`src/components/governance/`).
- Conformidade de privacidade/cookies (LGPD, Marco Civil da Internet, RGPD/GDPR, ePrivacy, DSA e NIS2).

---

## Configurações do Wiki-site

### 1. Metadados da Aplicação (`metadata.json`)
- **Nome**: `WazzimaGiygg Core`
- **Descrição**: Wiki desktop colaborativa inspirada em Wikidot, MediaWiki e Fandom com autenticação Google e persistência em Firebase Firestore.
- **Capacidades declaradas**: `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`
- **Permissões de frame**: `[]`

### 2. Variáveis de Ambiente (`.env.example`)
Configure as variáveis no ambiente de execução (sem nunca commitar segredos no repositório):

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `GEMINI_API_KEY` | Para recursos de IA no servidor | Chave da API Gemini injetada em tempo de execução via painel de segredos |
| `APP_URL` | Opcional / hospedagem | URL pública da aplicação para links autorreferenciais e endpoints |
| `PORT` | Opcional (padrão `3000`) | Porta do servidor Express (`server.ts`) |
| `NODE_ENV` | Opcional | Define modo de desenvolvimento (`vite.middlewares`) ou produção |
| `DISABLE_HMR` | Opcional | Desativa Hot Module Replacement quando definido no ambiente gerenciado |
| `VITE_LIVE_RELAY_URL` | Opcional (hospedagem estática) | URL pública do servidor relay Node.js/FFmpeg para o **livrewww V0.1 (Beta)** (ex.: `https://seu-relay.example.com`) |
| `ALLOWED_ORIGINS` | Opcional (relay standalone) | Origens separadas por vírgula permitidas para CORS e WebSocket no `start:relay` (ex.: `https://wikidesktop.vercel.app`) |
| `MAX_ACTIVE_STREAMS` | Opcional (padrão `2`) | Limite máximo de transmissões RTMP simultâneas no servidor relay |

### 3. Firebase (Firestore & Google Sign-In)
A aplicação utiliza Firebase configurado em `firebase-applet-config.json` (sem chaves ou segredos expostos neste README) com *long polling* forçado e cache persistente multi-abas (com fallback automático para memória):

| Campo | Valor |
| --- | --- |
| **Project ID** | `gen-lang-client-0068826282` |
| **Auth Domain** | `gen-lang-client-0068826282.firebaseapp.com` |
| **Firestore Database ID** | `ai-studio-6ccdf1ad-450a-4d73-bcc7-cca0592ae1aa` |
| **Provedor de Login** | Google Sign-In |
| **Regras de Segurança** | `firestore.rules` |
| **Esquema (Blueprint)** | `firebase-blueprint.json` |

#### Coleções do Cloud Firestore (16 coleções)
| Coleção / Subcoleção | Finalidade |
| --- | --- |
| `/admins/{uid}` | Registro de contas com privilégios de administrador |
| `/publicUsers/{uid}` | Perfil público (nome, foto JSON, biografia, cargo, contagem de edições) |
| `/privateUsers/{uid}` | Preferências privadas da conta e consentimento |
| `/privateUsers/{uid}/desktopIcons/{iconId}` | Atalhos e ícones personalizados privados por usuário |
| `/pages/{pageId}` | Artigos, namespaces, categorias, tags, proteção e metadados da wiki |
| `/pages/{pageId}/revisions/{revisionId}` | Histórico imutável de revisões para visualização e *diffs* |
| `/pages/{pageId}/discussions/{commentId}` | Comentários e páginas de discussão |
| `/pages/{pageId}/votes/{voterUid}` | Avaliações e votos por usuário |
| `/recentChanges/{changeId}` | Registro global de alterações recentes e patrulhamento |
| `/notifications/{notificationId}` | Avisos, menções `@` e eventos da conta |
| `/seedMeta/{docId}` | Controle de inicialização (*seed*) do conteúdo padrão |
| `/extensions/{extId}` | Extensões registradas e status de ativação |
| `/userAuditLogs/{logId}` | Logs de auditoria de moderação e alterações de papel |
| `/bots/{botId}` | Definições e execuções dos bots da wiki |
| `/wikiTemplates/{templateId}` | Catálogo de predefinições (90 integradas + customizadas) |
| `/wikiImages/{imageId}` | Imagens anexadas em formato JSON (`wazzima-paint-json/v1`, `< 1 MB`) |

### 4. Biblioteca de Músicas MP3 do Repositório (`public/music/`)
O **Alpha Player V1** carrega automaticamente músicas em `.mp3` presentes em `public/music/` assim que o projeto é aberto:
- **Estrutura de pastas padrão**: `public/music/lofi/`, `public/music/eletronica/`, `public/music/cinema/` e `public/music/ambiente/` (com 6 faixas estéreo iniciais inclusas).
- **Como adicionar músicas**: copie arquivos `.mp3` para qualquer subpasta (até **3 níveis** de profundidade, limite de **200 arquivos**). O servidor detecta os arquivos automaticamente via `GET /api/music` e os serve em `/music/*.mp3` com suporte a *HTTP Range* (seek instantâneo).
- **Regras de segurança**: apenas arquivos com extensão `.mp3` são expostos; arquivos ocultos (iniciados por `.`), documentos (como `README.md`), extensões diferentes e tentativas de *path traversal* retornam `404`.

### 5. Configurações de Rede & Cache do Servidor
- Porta padrão **`3000`** (`process.env.PORT`) com `trust proxy` habilitado para ambientes atrás de proxy reverso.
- **Rate limiting**: até `90 req/min` em `/api/*` e `12 req/min` quando `?fresh=1` é informado.
- **Cache em memória**: `3 minutos` para notícias RSS e `5 minutos` para buscas científicas; cabeçalho `Cache-Control: no-store` nas respostas de `/api/*`.

### 6. Build, Vite & TypeScript (`vite.config.ts` / `tsconfig.json`)
- **Vite 8.3.0**: plugins `@vitejs/plugin-react`, `@tailwindcss/vite` e plugin interno `copy-unbundled-src-assets` (copia `src/assets` para `dist/src/assets` no build).
- **Otimização e aliases**: `optimizeDeps.include` com `react`, `react-dom`, `react-dom/client` e `lucide-react`; `resolve.dedupe` para React; alias `@` apontando para a raiz do projeto.
- **Modo HMR e proteção de arquivos (`server.fs.deny`)**: `hmr` e `watch` são desativados quando `DISABLE_HMR=true`; acesso estático bloqueado para `.env`, `.env.*`, `*.rules`, `firestore.rules`, `DRAFT_firestore.rules`, `firebase-blueprint.json`, `security_spec.md`, `server.ts`, `server/**`, `*.pem` e `*.key`.
- **TypeScript (`tsconfig.json`)**: `target: ES2022`, `module: ESNext`, `moduleResolution: bundler`, `jsx: react-jsx`, `isolatedModules: true`, `allowImportingTsExtensions: true`, `noEmit: true` e `paths: { "@/*": ["./*"] }`.

### 7. HTML, SEO & Tipografia (`index.html`)
- **Idioma e tema inicial**: `<html lang="pt-br" class="dark">`, título `Wiki Desktop` e fundo padrão `#0b111c`.
- **Metadados sociais e estruturados**: OpenGraph (`og:title`, `og:description`, `og:image`, `og:type`), Twitter Card (`summary_large_image`) e Schema.org `JSON-LD` (`WebSite` em `https://wazzimagiygg.com`).
- **Fontes (Google Fonts)**: `Plus Jakarta Sans`, `Source Serif 4` e `JetBrains Mono`.

### 8. Inicialização e Resiliência do Cliente Firebase (`src/lib/firebase.ts`)
- **Transporte**: `experimentalForceLongPolling: true` com `timeoutSeconds: 15`.
- **Cache offline**: `persistentLocalCache` com `persistentMultipleTabManager()` e fallback automático para `memoryLocalCache()`.
- **Autenticação**: `GoogleAuthProvider` com `prompt: 'select_account'`.
- **Retentativas**: `withFirestoreRetry` com reconexão automática (`enableNetwork`) em erros transitórios de rede e teste inicial de conexão (`testConnection`).

### 9. Conformidade, Domínios & Licenciamento (`src/lib/ecosystemInfo.ts`)
- **Ecossistema**: **WazzimaGiygg** (`https://wazzimagiygg.com` e Core em `https://core.wazzimagiygg.com`).
- **Repositório do Projeto (GitHub)**: `https://github.com/natashaivanovichlegasov-cpu/WikiDesktop` (linkado diretamente na barra inferior `Taskbar`).
- **Política e retenção**: versão `2026.1-LGPD-MCI` (`ecosystemInfo.ts`) / `2026.1-LGPD-MCI-UE` (`privacyCompliance.ts`), retenção de **6 meses** conforme o Art. 15 da Lei nº 12.965/2014 (Marco Civil da Internet).
- **Base legal**: LGPD (Lei nº 13.709/2018), Marco Civil da Internet, Decreto nº 8.771/2016 e diretrizes europeias RGPD (UE 2016/679), ePrivacy, DSA e NIS2.
- **Licenças**: conteúdo sob **Creative Commons CC BY-SA 4.0**; referências de código incluem **Apache 2.0** (`NotMediaWiki-Beta-`) e notas **GPLv2/GPLv3**.
- **Encarregado (DPO)**: `pedrohenriquecardonaperes@gmail.com`.

### 10. Limites de Validação do Esquema (`src/lib/validation.ts`)
Sincronizados diretamente com `firebase-blueprint.json`:

| Campo / Recurso | Limite Máximo |
| --- | --- |
| `id` (`[a-zA-Z0-9_-]+`) | `128` caracteres |
| `slug` (`[a-zA-Z0-9_\-:]+`) | `120` caracteres |
| Título / Subtítulo / Resumo | `160` / `240` / `500` caracteres |
| Conteúdo de artigo (`contentMax`) | `120.000` caracteres |
| Tags por página / Tamanho da tag | `10` itens / `60` caracteres |
| Categorias por página / Lista de vigias | `8` itens / `50` páginas |
| Comentário de discussão (`discussionBodyMax`) | `4.000` caracteres |
| Código-fonte de extensão / Modelo (`extSourceCodeMax` / `templateContentMax`) | `60.000` caracteres |
| Imagem JSON (`wazzima-paint-json/v1`) | `< 1 MB` (teto seguro de `700 KB`) |

### 11. Armazenamento Local & Papéis de Parede (`src/lib/assets.ts` / `privacyCompliance.ts`)
- **4 papéis de parede integrados**: `horizon` (*Horizonte de Vidro*), `archive` (*Biblioteca Noturna*), `slate` (*Ardósia Minimalista*) e `midnight` (*Meia-Noite Safira*).
- **Chaves `localStorage` utilizadas**:
  - `wzzm_privacy_consent_v1` — preferências granulares de consentimento (`essential`, `preferences`, `externalIntegrations`, `policyVersion`, `updatedAt`).
  - `wzzm_cookies_accepted` — compatibilidade legada do banner de cookies.
  - `wazzima-alpha-player-v1` — estado persistido do projeto ativo no **Alpha Player V1** (incluindo faixas `/music/*.mp3` referenciadas por `sourceUrl`, marcadores, região de loop, `letterbox` e configurações de faixa).
  - `wazzima-alpha-player-projects-v1` — biblioteca local de múltiplos projetos salvos no **Alpha Player V1**.
  - `wazzima-dictionary-favorites-v1` e `wazzima-dictionary-history-v1` — palavras salvas e histórico de consultas do **Dicionário da Língua Portuguesa**.
  - `wazzima-notepad-notes-v1` e `wazzima-notepad-prefs-v1` — notas salvas automaticamente e preferências do editor no **Bloco de Notas**.
  - `wazzima-appearance-v1` — preferências de escala, tamanhos, cores, vidro, papel de parede e acessibilidade do app **Personalização & Aparência**.
  - `wazzima-cadwaz-autosave-v2` (legado: `wazzima-inventor3d-autosave-v1`) e `wazzima-cadwaz-projects-v1` — autosave da montagem ativa e biblioteca local de projetos salvos do **CAD WAZ v6**.
  - `wazzima-cad-autosave-v1` e `wazzima-cad-custom-blocks-v1` — autosave das abas abertas e blocos personalizados do **CAD Studio Pro**.
  - `wazzima-ytlive-overlay-v1` e `wazzima-ytlive-relay-v1` — preferências de overlay visual e URL do servidor relay RTMP do **livrewww V0.1 (Beta)** (a chave de transmissão **nunca** é salva no navegador).

---

## Atalhos de Teclado

| Atalho | Ação |
| --- | --- |
| `Ctrl+K` | Abrir busca global do sistema desktop |
| ``Ctrl+` `` | Abrir / focar o Console da Wiki |
| `Ctrl+Shift+Esc` | Abrir Gerenciador de Tarefas |
| `Botão direito` | Abrir menu de contexto inteligente |
| `Shift + botão direito` | Abrir menu nativo do navegador |
| `Alt + ← / →` | Voltar / avançar no Navegador de Arquivos |
| `Backspace` | Subir um nível de pasta no Navegador de Arquivos |
| `Ctrl + F` | Focar busca dentro do Navegador de Arquivos |
| `Tab` (no Console) | Autocompletar comandos, flags, slugs e coleções |
| `↑ / ↓` (no Console) | Navegar pelo histórico de comandos |
| `Ctrl + L` (no Console) | Limpar saída do Console |
| `Z` (no CAD WAZ v6) | Focar câmera na peça selecionada |
| `R` (no CAD WAZ v6) | Alternar rotação automática Turntable 360° |
| `G` (no CAD WAZ v6) | Alternar Snap do gizmo 3D |

---

## Arquitetura do Projeto

```text
├── public/
│   └── music/                         # Biblioteca automática de faixas .mp3 (lofi, eletronica, cinema, ambiente)
│       └── README.md                  # Guia rápido para adicionar músicas ao repositório
├── server.ts                          # Servidor Express + Vite (dev/prod), rotas /api/* e /music/*.mp3
├── server/
│   ├── repoExplorer.ts                # Allowlist e adaptadores dos 55 repositórios + parser de busca
│   ├── liveRelay.ts                   # Relay WebSocket/FFmpeg integrado ao server.ts (/api/livestream-ws)
│   └── relayServer.ts                 # Servidor relay standalone (Express + ws + fluent-ffmpeg) p/ Render/Railway
├── src/
│   ├── App.tsx                        # Shell do desktop OS, janelas, atalhos globais e guarda de alterações
│   ├── contexts/
│   │   └── WikiImagesContext.tsx      # Cache e recompilação sob demanda de imagens JSON
│   ├── components/
│   │   ├── UnifiedFileExplorerWindow.tsx # Navegador de arquivos unificado (Wiki, 24 Apps, Config, Usuário, Firebase)
│   │   ├── OsExplorerChrome.tsx       # Barra de endereço editável, árvore lateral e inspetor do explorador
│   │   ├── OsFileExplorerWindow.tsx   # Visualização auxiliar de arquivos do sistema
│   │   ├── AlphaPlayerV1Window.tsx    # Editor de vídeo multipista (Alpha Player V1 + Sony Vegas Pro + MP3 repo)
│   │   ├── VegasInspectorPanels.tsx   # Painéis avançados (FX Rack, Pan/Crop Keyframes, EQ/Audio, Track controls)
│   │   ├── ConsoleWindow.tsx          # Terminal interativo + logs ao vivo do daemon oculto promptw (76 comandos)
│   │   ├── BlueScreenOfDeath.tsx      # Tela Azul da Morte (softlock CRITICAL_PROCESS_DIED ao executar taskkill promptw)
│   │   ├── DocsEditorWindow.tsx       # Editor de Texto completo (Word & Docs)
│   │   ├── SheetsEditorWindow.tsx     # Editor de Planilhas (Excel & Sheets) com exportação/importação JSON
│   │   ├── ImpressEditorWindow.tsx    # Editor de Apresentações (LibreOffice Impress)
│   │   ├── DrawEditorWindow.tsx       # Editor de Desenho Vetorial (LibreOffice Draw)
│   │   ├── MathEditorWindow.tsx       # Editor de Fórmulas Matemáticas (LibreOffice Math)
│   │   ├── SourceGameWindow.tsx       # Arena 3D Source Engine (Half-Life 2 Arena)
│   │   ├── GimpEditorWindow.tsx       # Editor de Imagem com camadas, filtros e mesclagem (estilo GIMP)
│   │   ├── PaintEditorWindow.tsx      # Editor de Imagens JSON (wazzima-paint-json/v1)
│   │   ├── MidiEditorWindow.tsx       # Editor MIDI multifixas com Piano Roll e sequenciador
│   │   ├── MidiExportDialog.tsx       # Modal de exportação de áudio (.mid, .mp3, .wav)
│   │   ├── SynthRackPanel.tsx         # Rack de sintetizador avançado e modulação
│   │   ├── PianoKeyboardDock.tsx      # Teclado virtual interativo do estúdio MIDI
│   │   ├── CalculatorWindow.tsx       # Calculadora (Padrão, Científica, Programador, Data, Conversores)
│   │   ├── DictionaryWindow.tsx       # Dicionário da Língua Portuguesa (194 verbetes + Guia + Dicionário Aberto)
│   │   ├── NotepadWindow.tsx          # Bloco de Notas (abas, auto-save, localizar/substituir Regex, prévia MD, backup JSON)
│   │   ├── AppearanceWindow.tsx       # Personalização & Aparência (escala, tamanhos, vidro, cores, papel de parede e presets)
│   │   ├── VtfEditorWindow.tsx        # Editor de Imagens VTF (Source / TF2 Sprays, animação GIF/vídeo, fading mipmaps, .vmt)
│   │   ├── BspSrcWindow.tsx           # BSPSRC — Descompilador Source (.BSP → .VMF, lumps, pakfile ZIP e prévia 2D)
│   │   ├── CadStudioWindow.tsx        # CAD Studio Pro DWG/DXF (multi-abas, Offset/Fillet/Trim/Array, ABNT)
│   │   ├── CadModals.tsx              # Modais de Matriz (Array), Prancha ABNT (Plot) e Texto do CAD Studio
│   │   ├── CadPowerModals.tsx         # Biblioteca de Blocos, Tabela Técnica e Quantitativo/Purge do CAD Studio
│   │   ├── Inventor3DWindow.tsx       # CAD WAZ v6 (34 peças, 12 montagens, 14 materiais, comparador, notas, Flip, exports)
│   │   ├── YouTubeLiveWindow.tsx      # livrewww V0.1 (Beta — captura câmera/mic/janela/áudio PC, mixer, RTMP, .webm)
│   │   ├── RepoExplorerWindow.tsx     # Explorador Científico + painel de Busca Avançada
│   │   ├── NewsImporterWindow.tsx     # Central de Notícias Recentes
│   │   ├── WikiBrowserWindow.tsx      # Leitor e editor de páginas da wiki
│   │   ├── RichWikiEditor.tsx         # Editor duplo (Formatado, Dividido, Código e Prévia)
│   │   ├── VisualWikiEditor.tsx       # Editor visual WYSIWYG sincronizado com Wikitext
│   │   ├── WikiRenderer.tsx           # Renderizador seguro MediaWiki + Wikidot + WikiWiki
│   │   ├── WikiCategoryPicker.tsx     # Seletor visual de categorias Wiki (padrão, customizadas e /)
│   │   ├── TaskManagerWindow.tsx      # Gerenciador de Tarefas (memória, DOM e FPS)
│   │   ├── GlobalContextMenu.tsx      # Menu de contexto flutuante global
│   │   ├── UnsavedChangesModal.tsx    # Modal de confirmação para alterações não salvas
│   │   ├── SpamAlertModal.tsx         # Alerta de proteção antispam ao salvar conteúdo
│   │   ├── ShortcutPropertiesWindow.tsx # Propriedades do atalho e upload de ícone JSON (< 1 MB)
│   │   ├── ShortcutIconGraphic.tsx    # Recompilação sob demanda do ícone do atalho
│   │   ├── SystemPropertiesWindow.tsx # Propriedades e informações do ecossistema
│   │   ├── UserAvatarEditor.tsx       # Upload/download/restauração da foto de perfil JSON (< 1 MB)
│   │   ├── UserAvatar.tsx             # Exibição de avatar recompilado com fallback
│   │   ├── SpecialToolsWindows.tsx    # Nova página, Laboratório Wikitext e utilitários
│   │   ├── DesktopMenus.tsx           # Menu iniciar, ferramentas, notificações e usuário
│   │   ├── GlobalSearchPopup.tsx      # Busca global do sistema desktop
│   │   ├── UserManagementWindow.tsx   # Administração de usuários, papéis e auditoria
│   │   ├── PrivacyComplianceWindow.tsx # Central de privacidade, LGPD e cookies
│   │   └── governance/                # Painéis de extensões, bots, modelos e verificação
│   ├── lib/
│   │   ├── alphaPlayerV1/             # Motor do editor de vídeo (66 modelos, 36 cenas, 108 filtros, MP4/WebM)
│   │   │   ├── types.ts               # Tipagens, FILTER_PRESETS (108 filtros) e cenas procedurais (36)
│   │   │   ├── templates.ts           # PROCEDURAL_SCENES (36) e VIDEO_TEMPLATES (66)
│   │   │   ├── renderer.ts            # Renderizador canvas de cenas animadas, efeitos FX e transições
│   │   │   ├── audio.ts               # Motor Web Audio, EQ 3 bandas, Pan, Pitch e mixagem
│   │   │   ├── subtitles.ts           # Parser/exportador SRT/VTT, gerador em lote e validação JSON
│   │   │   ├── projectsLibrary.ts     # Biblioteca local de múltiplos projetos salvos
│   │   │   └── exporter.ts            # Exportação MP4 (WebCodecs + mp4-muxer) e WebM com outro 3s
│   │   ├── sourceEngine/              # Motor 3D Three.js do Half-Life 2 Arena
│   │   │   ├── types.ts               # Tipos de entidades, armas e estado do jogo
│   │   │   ├── models.ts              # Modelos 3D aprimorados (armas, inimigos e props)
│   │   │   ├── textures.ts            # Texturas procedurais PBR
│   │   │   ├── maps.ts                # Geometria e layout das arenas
│   │   │   ├── audio.ts               # Efeitos sonoros espaciais
│   │   │   └── engine.ts              # Loop físico, combate e renderização Three.js
│   │   ├── cad/                       # Motor do CAD Studio Pro (DWG/DXF, LibreDWG WASM, blocos, geometria e exportação)
│   │   │   ├── types.ts               # Entidades, camadas, estilos e tipagens CAD 2D
│   │   │   ├── geometry.ts            # Cálculos geométricos, interseções e OSNAP
│   │   │   ├── advancedOps.ts         # Offset, Fillet, Chamfer, Trim, Extend, Array e Alinhamento
│   │   │   ├── powerTools.ts          # Quantitativo/BOM, Purge, auditoria e seleção rápida
│   │   │   ├── blockLibrary.ts        # 12 blocos padrão + persistência de blocos personalizados
│   │   │   ├── libredwgLoader.ts      # Carregador LibreDWG WASM para abertura nativa de .dwg
│   │   │   ├── dxfParser.ts           # Parser de arquivos DXF
│   │   │   ├── dxfExporter.ts         # Exportação DXF R2000 e WBlock DXF
│   │   │   ├── renderer.ts            # Renderizador 2D/canvas e modo monocromático CTB
│   │   │   └── samples.ts             # Plantas e desenhos CAD de exemplo
│   │   ├── inventor3d/                # Motor paramétrico 3D do CAD WAZ v6 (Three.js PBR)
│   │   │   ├── types.ts               # 34 peças paramétricas, defaults e tipos de montagem
│   │   │   ├── materials.ts           # 14 materiais de engenharia (densidade, escoamento, custo R$/kg)
│   │   │   ├── geometryBuilder.ts     # Construtores Three.js PBR, volume e área superficial
│   │   │   ├── samples.ts             # 12 montagens e templates prontos
│   │   │   └── exporters.ts           # Exportação STL Binário/ASCII, glTF 2.0 (.glb), OBJ, SVG, HTML e CSV (BOM)
│   │   ├── promptwLogger.ts           # Daemon oculto promptw.exe (PID 4): interceptação TS/fetch/DOM/erros e gatilho BSOD
│   │   ├── consoleCommands.ts         # Motor, parser, autocompletar e 76 comandos do Console (incl. taskkill/tasklist/logs)
│   │   ├── docsCodec.ts               # Modelos, sanitização e exportação (.doc/.html/.md/.txt/.json)
│   │   ├── sheetsEngine.ts            # Fórmulas, templates, exportação CSV/Excel/JSON e importação JSON
│   │   ├── impressCodec.ts            # Codec e exportação do editor de apresentações (Impress)
│   │   ├── drawCodec.ts               # Codec e exportação do editor vetorial (Draw)
│   │   ├── mathCodec.ts               # Codec e formatação de fórmulas matemáticas (Math)
│   │   ├── gimpEngine.ts              # Motor de camadas, filtros e operações raster
│   │   ├── calculatorEngine.ts        # Operações Padrão, Científica, Programador, Data e conversores
│   │   ├── midiCodec.ts               # Parser/serializador de arquivos MIDI (.mid)
│   │   ├── midiSynth.ts               # Sintetizador Web Audio em tempo real
│   │   ├── synthPresets.ts            # Presets e parâmetros do rack de síntese
│   │   ├── audioExport.ts             # Exportação de áudio WAV/MP3 (lamejs)
│   │   ├── firebase.ts                # Inicialização resiliente do Firestore (long polling + cache)
│   │   ├── paintProject.ts            # Formato wazzima-paint-json/v1 e compressão automática
│   │   ├── articleImageJson.ts        # Upload e compressão de imagens de artigos em JSON (< 1 MB)
│   │   ├── imageCategories.ts         # Categorias integradas/personalizadas e filtros de anexos
│   │   ├── wikiCategories.ts          # Categorias Wiki padrão, hierárquicas (/) e helpers de pastas
│   │   ├── wikiCategoriesExtended.ts  # Categorias extras e subcategorias de 3º nível (parte 1)
│   │   ├── wikiCategoriesExtended2.ts # Categorias extras e subcategorias de 3º nível (parte 2)
│   │   ├── wikiCategoriesExtended3.ts # Categorias extras e subcategorias de 3º nível (parte 3)
│   │   ├── wikiCategoriesAdmin.ts     # Categorias e subcategorias exclusivas da administração (RBAC)
│   │   ├── wikiCategoriesAdminExtended.ts # Extensão de categorias exclusivas da administração (RBAC)
│   │   ├── shortcutIconJson.ts        # Conversão de ícones de atalho para JSON (< 1 MB)
│   │   ├── userAvatarJson.ts          # Conversão de foto do usuário para JSON (< 1 MB)
│   │   ├── wikiVisualCodec.ts         # Conversão bidirecional Wikitext <-> HTML seguro
│   │   ├── wikiMentions.ts            # Sintaxe, extração e detecção de menções [[@uid|Nome]]
│   │   ├── wikiDiff.ts                # Comparação lado a lado, patch .diff e links diretos de revisão
│   │   ├── spamCheck.ts               # Detecção heurística de spam em edições
│   │   ├── seedData.ts                # Conteúdo inicial da wiki
│   │   ├── ecosystemInfo.ts           # Metadados do ecossistema WazzimaGiygg
│   │   ├── buildContextMenu.tsx       # Construtor das ações de botão direito
│   │   ├── wikitext.ts                # Utilitários e parser de sintaxe wiki
│   │   ├── gifEncoder.ts              # Exportação GIF no Editor de Imagens
│   │   ├── assets.ts                  # 18 atalhos padrão e papéis de parede
│   │   ├── privacyCompliance.ts       # Preferências de consentimento e privacidade
│   │   ├── appearanceStore.ts         # Engine de aparência (wazzima-appearance-v1, sanitização e CSS vars --os-*)
│   │   ├── vtf/                       # Motor binário Valve Texture Format (vtfCodec.ts + canvasHelpers.ts)
│   │   ├── bspsrc/                    # Parser VBSP e descompilador Hammer .vmf (bspParser.ts + vmfDecompiler.ts)
│   │   └── validation.ts              # Sanitização, slugs e limites do blueprint
│   ├── services/
│   │   ├── repoExplorerService.ts     # Tipos, operadores, citações e importação científica
│   │   ├── newsService.ts             # Integração com /api/news
│   │   ├── wikiService.ts             # Operações CRUD e seed no Firestore
│   │   ├── governanceService.ts       # 90 predefinições, bots e governança
│   │   ├── verificationService.ts     # Verificação de páginas e patrulhamento de mudanças
│   │   ├── userManagementService.ts   # Gestão de papéis, status e logs de auditoria
│   │   ├── fileSystemService.ts       # Explorador virtual do banco Firestore e extensões
│   │   ├── extensionBootLoader.ts     # Carregamento e boot de extensões do sistema
│   │   └── wikiImagesService.ts       # Persistência e cache de imagens JSON no Firestore
│   └── types/
│       └── wiki.ts                    # Tipagens centrais da aplicação
├── Dockerfile                         # Imagem Linux com FFmpeg + start:relay para Render/Railway/Fly.io
├── .dockerignore                      # Exclusões para manter o build Docker enxuto e sem segredos
├── .env.example                       # Modelo de variáveis de ambiente (sem segredos)
├── metadata.json                      # Nome, descrição e capacidades declaradas do aplicativo
├── firestore.rules                    # Regras de segurança do Cloud Firestore
├── firebase-blueprint.json            # Esquema das 16 coleções Firestore
├── firebase-applet-config.json        # Configuração não secreta de conexão do projeto Firebase
├── index.html                         # Entrada HTML, SEO (OG/Twitter/JSON-LD) e Google Fonts
├── package.json                       # Scripts e dependências (React 19, Vite 8.3, Express, Firebase, Three.js)
├── tests/                             # Testes unitários Vitest (appearanceStore, promptwLogger, validation, mp4Metadata, vtfCodec, bspsrc)
├── e2e/                               # Smoke tests end-to-end Playwright (saúde da API, Helmet, bloqueio e boot)
├── vitest.config.ts                   # Configuração do Vitest (Node)
├── playwright.config.ts               # Configuração do Playwright (Chromium)
├── lighthouserc.json                  # Configuração e metas do Lighthouse CI (performance, a11y, SEO, boas práticas)
├── tsconfig.json                      # Configuração TypeScript (ES2022, bundler, alias @/*)
└── vite.config.ts                     # Plugins, HMR condicional, assets e bloqueio server.fs.deny
```

---

## Rotas de API Internas e Mídia

| Rota | Método | Descrição |
| --- | --- | --- |
| `/api/health` | `GET` | Health check leve do servidor Express (`status`, `uptimeSec`, `timestamp`) |
| `/api/news/sources` | `GET` | Lista as 10 fontes RSS públicas em português |
| `/api/news` | `GET` | Retorna notícias agregadas (`source`, `q`, `limit`, `fresh`) |
| `/api/repos/sources` | `GET` | Lista os 55 repositórios científicos ativos e seus metadados |
| `/api/repos/search` | `GET` | Busca acadêmica paralela (`q`, `group`, `repo`, `field`, `lang`, `docType`, `sort`, `yearFrom`, `yearTo`, `oaOnly`, `pdfOnly`, `limit`, `fresh`) |
| `/api/music` | `GET` | Lista recursivamente os arquivos `.mp3` em `public/music/` (até profundidade 3 e 200 faixas), retornando `{ folder, total, tracks }` |
| `/music/*.mp3` | `GET` | Serve exclusivamente arquivos `.mp3` de `public/music/` com suporte a *HTTP Range* (bloqueia dotfiles, outras extensões e *path traversal*) |
| `/api/dictionary` | `GET` | Proxy seguro para consulta de verbetes em português na API pública do **Dicionário Aberto** (`word`), com cache em memória (15 min) e sanitização |
| `/api/livestream/status` | `GET` | Retorna disponibilidade do `ffmpeg`, streams ativos, limite simultâneo e lista oficial de endpoints RTMP/RTMPS do YouTube (`CORS` suportado para frontends externos como Vercel) |
| `/api/livestream-ws` | `WebSocket` | Recebe blocos de vídeo/áudio do **livrewww V0.1 (Beta)** e retransmite ao YouTube Live via `ffmpeg` (`libx264` + `aac` em `flv`) |
| `/health` · `/healthz` | `GET` | Health check do servidor relay standalone (`server/relayServer.ts`) para Render / Railway / Docker |

---

## Scripts Disponíveis

```bash
# Instalar dependências
npm install

# Executar em desenvolvimento (Express + Vite middlewares na porta 3000)
npm run dev

# Executar servidor Express em modo de produção/start
npm start

# Executar apenas o servidor relay standalone (livrewww V0.1 Beta — Express + ws + fluent-ffmpeg)
npm run start:relay

# Gerar build de produção do cliente
npm run build

# Pré-visualizar o build estático gerado pelo Vite
npm run preview

# Limpar diretórios/artefatos de build (dist e server.js)
npm run clean

# Verificar tipagem TypeScript
npm run lint

# Executar testes unitários com Vitest
npm test

# Executar testes unitários em modo observador
npm run test:watch

# Executar smoke tests E2E com Playwright
npm run test:e2e

# Executar auditoria Lighthouse CI sobre ./dist
npm run lhci
```

---

## Hospedando o Relay do `livrewww V0.1 (Beta)` (Render / Railway / Docker)

Como hospedagens estáticas (como a **Vercel**) não mantêm processos persistentes com **WebSocket** e **FFmpeg**, a transmissão ao vivo **RTMP/RTMPS** para o YouTube precisa de um backend relay ativo (a **gravação local `.webm`** funciona direto na Vercel sem backend).

1. **Deploy com Docker (Render ou Railway)**:
   - Crie um novo serviço web apontando para este repositório.
   - O `Dockerfile` na raiz instala automaticamente **FFmpeg**, certificados TLS (para `rtmps://`), define o usuário não-root `node` e executa `npm run start:relay` (com health check em `/health`).
   - Variáveis opcionais recomendadas:
     - `ALLOWED_ORIGINS=https://wikidesktop.vercel.app` (restringe CORS e conexões WebSocket à origem do seu frontend)
     - `MAX_ACTIVE_STREAMS=2` (limite de transmissões simultâneas)
2. **Ou localmente (com FFmpeg instalado)**:
   ```bash
   npm run start:relay
   ```
3. **Conectar o frontend**:
   - Na aba **YouTube** do **livrewww V0.1 (Beta)**, cole a URL pública do relay no campo **Servidor Relay RTMP** e clique em **Usar**.
   - Para pré-configurar na Vercel, defina a variável de ambiente `VITE_LIVE_RELAY_URL=https://sua-url-do-relay` e faça um novo deploy.

---

## Segurança e Boas Práticas
- **Lista fixa de destinos externos**: tanto os feeds RSS quanto os 55 repositórios acadêmicos são consultados exclusivamente a partir de listas estáticas no servidor, impedindo redirecionamento arbitrário de requisições.
- **Confinamento estrito da pasta `/music`**: o middleware `/music/*.mp3` valida extensão `.mp3`, bloqueia arquivos ocultos e caminhos com `..` e confirma o caminho físico (`realpath`) dentro de `public/music/`.
- **Cabeçalhos de segurança com Helmet e bloqueio de arquivos sensíveis**: o servidor aplica `helmet` (CSP compatível com WASM e iframe de prévia via `frame-ancestors *`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` para preservar o popup do Google Sign-In, `Cross-Origin-Resource-Policy: cross-origin`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-DNS-Prefetch-Control: off` e `HSTS` em produção), além de `Permissions-Policy`, `Cache-Control: no-store` em `/api/*`, *rate limiting* (`90 req/min` em `/api` e `12 req/min` em `?fresh=1`) e bloqueio de acesso direto a arquivos como `.env`, `firestore.rules`, `server.ts`, `firebase-blueprint.json`, `firebase-applet-config.json`, `tests/`, `e2e/` e `lighthouserc.json`.
- **Validação rigorosa de entrada**: grupos, campos de busca, idiomas, tipos de documento, ordenação, anos e limites numéricos são validados no servidor antes de executar consultas.
- **Execução segura no Console e coleta privada no `promptw`**: o comando `calc` utiliza parser aritmético recursivo próprio (sem `eval` ou `new Function`), ações administrativas/staff verificam permissões do usuário, operações destrutivas exigem a flag `--confirm`, e o daemon `promptw.exe` oculta automaticamente parâmetros sensíveis (tokens, chaves, senhas) e **nunca** registra valores de `localStorage` ou texto digitado em campos de formulário.
- **Sanitização de texto, imagens e links**: metadados externos e documentos HTML (como no Editor de Texto) têm conteúdo sanitizado com segurança, URLs aceitam apenas `http:` e `https:`, e uploads de imagem (incluindo SVG) são rasterizados em `<canvas>` antes de gravar no formato JSON (`< 1 MB`), impedindo injeção de scripts.
- **Propriedade verificada para avatares e ícones**: fotos de usuário e ícones de atalho só são aplicados quando `authorId` corresponde ao proprietário do documento no Firestore.
- **Concorrência controlada e cache em memória**: buscas amplas (como `Todos os repositórios`) usam limite de concorrência, timeout por repositório e cache de 5 minutos para manter resposta estável.
- **Proteção do relay RTMP (`livrewww V0.1 Beta`)**: apenas endpoints oficiais do YouTube Live (`rtmp(s)://a|b.rtmp.youtube.com/live2`) são aceitos, a chave de transmissão é validada por expressão regular e nunca é gravada/logada (nem mesmo em mensagens de erro), e o relay suporta restrição de origens via `ALLOWED_ORIGINS` e limite de transmissões via `MAX_ACTIVE_STREAMS`.
- **Firestore protegido**: todas as gravações de artigos, imagens JSON e governança respeitam `firestore.rules` e o controle de papéis/status da conta autenticada.

---

## Qualidade, Segurança & Testes
- **Helmet (`server.ts`)**: cabeçalhos HTTP de segurança configurados sem bloquear o iframe de prévia nem o popup de login do Google.
- **Vitest (`tests/`)**: suíte rápida de testes unitários para sanitização de aparência, monitor de sincronização e mascaramento de segredos do `promptw`, validadores de URL/ID e injetor de metadados MP4 (`npm test`).
- **Playwright (`e2e/`)**: smoke tests ponta a ponta validando `GET /api/health`, headers de segurança, bloqueio de arquivos sensíveis e inicialização do shell principal (`npm run test:e2e`).
- **Lighthouse CI (`lighthouserc.json`)**: orçamento automatizado de performance, acessibilidade, boas práticas e SEO sobre o build estático em `./dist` (`npm run lhci`).
