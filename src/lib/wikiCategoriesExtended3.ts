import type { WikiCategoryPreset } from './wikiCategories';

/** Third wave of encyclopedic root categories (level 1 + level 2 subcategories). */
export const EXTRA_ROOT_CATEGORY_PRESETS_3: WikiCategoryPreset[] = [
  {
    name: 'Geopolítica e Diplomacia',
    description: 'Blocos econômicos, fronteiras, tratados, conflitos e diplomacia.',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    subcategories: [
      { name: 'Blocos Econômicos', description: 'Mercosul, UE, BRICS, ASEAN e NAFTA/USMCA.' },
      { name: 'Tratados Globais', description: 'Acordos climáticos, comerciais e de paz.' },
      { name: 'Fronteiras', description: 'Limites territoriais, águas internacionais e zonas.' },
      { name: 'Diplomacia', description: 'Embaixadas, consulados, missões e mediação.' },
      { name: 'Organismos Regionais', description: 'OEA, União Africana, Liga Árabe e CELAC.' },
      { name: 'Conflitos Históricos', description: 'Disputas territoriais, mediação e reconstrução.' },
    ],
  },
  {
    name: 'Cidades e Patrimônios',
    description: 'Metrópoles globais, centros históricos e patrimônios da humanidade.',
    badgeClass:
      'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
    subcategories: [
      { name: 'Capitais do Mundo', description: 'Sedes governamentais, urbanismo e demografia.' },
      { name: 'Cidades Históricas', description: 'Núcleos coloniais, medievais e arqueológicos.' },
      { name: 'Patrimônio UNESCO', description: 'Sítios culturais, naturais e mistos preservados.' },
      { name: 'Megacidades', description: 'Regiões metropolitanas com mais de 10 milhões.' },
      { name: 'Pontes e Obras', description: 'Viadutos, túneis, barragens e marcos urbanos.' },
      { name: 'Parques Urbanos', description: 'Áreas verdes, jardins botânicos e reservas.' },
    ],
  },
  {
    name: 'Arqueologia e Pré-História',
    description: 'Origens humanas, sítios arqueológicos, fósseis e civilizações antigas.',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    subcategories: [
      { name: 'Paleolítico', description: 'Ferramentas líticas, arte rupestre e caçadores.' },
      { name: 'Neolítico', description: 'Revolução agrícola, cerâmica e primeiros povoados.' },
      { name: 'Idade do Bronze', description: 'Metalurgia inicial, comércio e escrita.' },
      { name: 'Idade do Ferro', description: 'Impérios, ferramentas duráveis e fortificações.' },
      { name: 'Sítios Arqueológicos', description: 'Escavações famosas na América, África e Eurásia.' },
      { name: 'Arte Rupestre', description: 'Pinturas, gravuras em cavernas e registros antigos.' },
    ],
  },
  {
    name: 'Linguagens de Programação',
    description: 'Paradigmas, ecossistemas, compiladores e linguagens modernas.',
    badgeClass:
      'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
    subcategories: [
      { name: 'Web e Scripts', description: 'JavaScript, TypeScript, PHP, Ruby e HTML/CSS.' },
      { name: 'Dados e IA', description: 'Python, R, Julia, SQL e notebooks científicos.' },
      { name: 'Sistemas', description: 'C, C++, Rust, Go, Zig e Assembly.' },
      { name: 'Mobile', description: 'Kotlin, Swift, Dart e frameworks multiplataforma.' },
      { name: 'Funcionais', description: 'Haskell, Elixir, Clojure, Erlang e Scala.' },
      { name: 'Compiladores', description: 'AST, otimização, LLVM, VMs e interpretadores.' },
    ],
  },
  {
    name: 'Eletrônica e Circuitos',
    description: 'Componentes discretos, placas, microcontroladores e instrumentação.',
    badgeClass:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
    subcategories: [
      { name: 'Componentes', description: 'Resistores, capacitores, diodos e transistores.' },
      { name: 'Microcontroladores', description: 'Arduino, ESP32, RP2040, STM32 e PIC.' },
      { name: 'Placas e PCB', description: 'Esquemáticos, trilhas, soldagem SMD e fabricação.' },
      { name: 'Fontes e Energia', description: 'Reguladores, baterias, BMS e conversores DC-DC.' },
      { name: 'Instrumentação', description: 'Multímetro, osciloscópio, lógica e calibração.' },
      { name: 'Sinais e Áudio', description: 'Filtros, amplificadores operacionais e DSP.' },
    ],
  },
  {
    name: 'Astronomia Observacional',
    description: 'Observação do céu, constelações, instrumentos e fenômenos celestes.',
    badgeClass:
      'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    subcategories: [
      { name: 'Constelações', description: 'Hemisfério sul, norte, zodíaco e cartas celestes.' },
      { name: 'Eclipses e Trânsitos', description: 'Eclipses solares, lunares e ocultações.' },
      { name: 'Chuvas de Meteoros', description: 'Perseidas, Geminídeas, radiantes e calendário.' },
      { name: 'Astrofotografia', description: 'Longa exposição, rastreadores e empilhamento.' },
      { name: 'Catálogos Celestes', description: 'Messier, NGC, IC e mapas estelares.' },
      { name: 'Equipamentos', description: 'Refratores, refletores, montagens e oculares.' },
    ],
  },
  {
    name: 'Meio Ambiente e Clima',
    description: 'Preservação, reciclagem, energias limpas e gestão de resíduos.',
    badgeClass:
      'bg-green-50 text-green-800 border-green-200 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30',
    subcategories: [
      { name: 'Mudança Climática', description: 'Gases de efeito estufa, metas e mitigação.' },
      { name: 'Poluição', description: 'Qualidade do ar, água, solo e microplásticos.' },
      { name: 'Reciclagem', description: 'Coleta seletiva, compostagem e reutilização.' },
      { name: 'Energias Limpas', description: 'Solar, eólica, biomassa, geotérmica e hidrogênio.' },
      { name: 'Áreas Protegidas', description: 'Parques nacionais, reservas e corredores ecológicos.' },
      { name: 'Educação Ambiental', description: 'Conscientização, consumo responsável e projetos.' },
    ],
  },
  {
    name: 'Ciências da Saúde',
    description: 'Especialidades médicas, diagnóstico, fisiologia e políticas de saúde.',
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    subcategories: [
      { name: 'Anatomia', description: 'Sistemas musculoesquelético, circulatório e nervoso.' },
      { name: 'Fisiologia', description: 'Homeostase, respiração, metabolismo e órgãos.' },
      { name: 'Cardiologia', description: 'Coração, pressão arterial e prevenção cardiovascular.' },
      { name: 'Neurologia', description: 'Cérebro, medula, sono e distúrbios neurológicos.' },
      { name: 'Pediatria', description: 'Crescimento infantil, vacinação e puericultura.' },
      { name: 'Diagnóstico', description: 'Exames laboratoriais, imagem e biópsias.' },
    ],
  },
  {
    name: 'Reabilitação e Movimento',
    description: 'Fisioterapia, ergonomia, educação física e recuperação funcional.',
    badgeClass:
      'bg-pink-50 text-pink-800 border-pink-200 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/30',
    subcategories: [
      { name: 'Fisioterapia', description: 'Ortopédica, respiratória, neurológica e preventiva.' },
      { name: 'Ergonomia', description: 'Postura, ambiente de trabalho e prevenção de lesões.' },
      { name: 'Biomecânica', description: 'Alavancas corporais, marcha e análise de movimento.' },
      { name: 'Educação Física', description: 'Condicionamento, flexibilidade e atividade regular.' },
      { name: 'Fonoaudiologia', description: 'Voz, audição, fala e reabilitação oral.' },
      { name: 'Terapia Ocupacional', description: 'Autonomia, adaptações e inclusão diária.' },
    ],
  },
  {
    name: 'Turismo e Viagens',
    description: 'Roteiros culturais, ecoturismo, planejamento e destinos globais.',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    subcategories: [
      { name: 'Ecoturismo', description: 'Trilhas, cachoeiras, observação de fauna e parques.' },
      { name: 'Turismo Cultural', description: 'Museus, teatros, centros históricos e festivais.' },
      { name: 'Gastronômico', description: 'Rotas de café, queijos, feiras e pratos típicos.' },
      { name: 'Planejamento', description: 'Passaportes, vistos, seguros e organização.' },
      { name: 'Hospedagem', description: 'Hotéis, pousadas, hostels e camping sustentável.' },
      { name: 'Destinos Globais', description: 'Guias por continente, clima e melhor época.' },
    ],
  },
  {
    name: 'Culinária Mundial',
    description: 'Cozinhas regionais, ingredientes típicos e tradições gastronômicas.',
    badgeClass:
      'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
    subcategories: [
      { name: 'Italiana', description: 'Massas frescas, pizzas, risotos e molhos clássicos.' },
      { name: 'Japonesa', description: 'Sushi, ramen, tempura, caldos dashi e fermentados.' },
      { name: 'Mexicana', description: 'Tortilhas, chiles, mole, tacos e milho nixtamal.' },
      { name: 'Francesa', description: 'Molhos mãe, boulangerie, queijos e pâtisserie.' },
      { name: 'Árabe e Levantina', description: 'Húmus, esfirra, quibe, especiarias e pães.' },
      { name: 'Indiana', description: 'Masalas, curries, lentilhas, naan e chás.' },
      { name: 'Portuguesa', description: 'Bacalhau, caldos, azeites e doces conventuais.' },
    ],
  },
  {
    name: 'Quadrinhos e Mangás',
    description: 'Histórias em quadrinhos, graphic novels, escolas e criadores.',
    badgeClass:
      'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/30',
    subcategories: [
      { name: 'Mangás', description: 'Shonen, shojo, seinen, josei e demografias.' },
      { name: 'Super-Heróis', description: 'Eras dos quadrinhos, multiversos e editoras.' },
      { name: 'HQs Brasileiras', description: 'Tiras clássicas, independentes e autores nacionais.' },
      { name: 'Franco-Belga', description: 'Bande dessinée, álbum europeu e linha clara.' },
      { name: 'Webtoons', description: 'Rolagem vertical, formatos digitais e autores online.' },
      { name: 'Técnicas de HQ', description: 'Roteiro, arte-final, cores e letramento.' },
    ],
  },
  {
    name: 'Tabuleiro e RPG',
    description: 'Jogos analógicos, sistemas de RPG, cartas e estratégias clássicas.',
    badgeClass:
      'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
    subcategories: [
      { name: 'RPG de Mesa', description: 'Sistemas d20, narrativa compartilhada e campanhas.' },
      { name: 'Xadrez e Damas', description: 'Aberturas, finais, tática e campeonatos.' },
      { name: 'Eurogames', description: 'Gestão de recursos, alocação e baixa sorte.' },
      { name: 'Cartas e TCG', description: 'Deckbuilding, torneios e coleções.' },
      { name: 'Cooperativos', description: 'Vitória coletiva, cenários e campanhas legado.' },
      { name: 'Game Design', description: 'Balanceamento, protótipos e playtesting.' },
    ],
  },
  {
    name: 'Finanças e Contabilidade',
    description: 'Contabilidade, finanças pessoais, planejamento e indicadores.',
    badgeClass:
      'bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-500/15 dark:text-yellow-300 dark:border-yellow-500/30',
    subcategories: [
      { name: 'Orçamento Pessoal', description: 'Controle de gastos, metas e reserva financeira.' },
      { name: 'Contabilidade', description: 'Balanço patrimonial, DRE e fluxo de caixa.' },
      { name: 'Impostos', description: 'IRPF, tributação sobre consumo e planejamento.' },
      { name: 'Crédito e Dívidas', description: 'Juros compostos, financiamento e renegociação.' },
      { name: 'Aposentadoria', description: 'Previdência pública, privada e longo prazo.' },
      { name: 'Seguros', description: 'Cobertura patrimonial, saúde, vida e franquias.' },
    ],
  },
  {
    name: 'Náutica e Submarinos',
    description: 'Navegação, embarcações, história marítima e tecnologias oceânicas.',
    badgeClass:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
    subcategories: [
      { name: 'Navegação Clássica', description: 'Bússola, sextante, cartas náuticas e estrelas.' },
      { name: 'Embarcações', description: 'Veleiros, cargueiros, catamarãs e navios históricos.' },
      { name: 'Submarinos', description: 'Propulsão, sonar, pressão e exploração profunda.' },
      { name: 'Faróis', description: 'Sinalização costeira, lentes de Fresnel e história.' },
      { name: 'Nós e Manobras', description: 'Marinharia básica, amarrações e segurança.' },
      { name: 'Arqueologia Naval', description: 'Naufrágios históricos e preservação subaquática.' },
    ],
  },
  {
    name: 'Artesanato e Maker',
    description: 'Cultura faça você mesmo, marcenaria, impressão 3D e ofícios manuais.',
    badgeClass:
      'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    subcategories: [
      { name: 'Marcenaria', description: 'Madeiras, encaixes, serras e acabamento.' },
      { name: 'Impressão 3D', description: 'FDM, resina, modelagem CAD e filamentos.' },
      { name: 'Costura e Tricô', description: 'Moldes, bordado, crochê e tecelagem manual.' },
      { name: 'Cerâmica', description: 'Argila, torno, esmaltação e queima em forno.' },
      { name: 'Origami e Papel', description: 'Dobraduras, encadernação e papercraft.' },
      { name: 'Restauração', description: 'Reparos de móveis, relógios e eletrônicos.' },
    ],
  },
];

/**
 * Third wave of 3rd-level subcategories mapped by `"Root/Subcategory"` parent path.
 * Every full path (`Root/Subcategory/Item`) is verified strictly <= 60 characters.
 */
export const LEVEL3_SUBCATEGORY_PRESETS_3: Record<
  string,
  Array<{ name: string; description: string }>
> = {
  'Esportes/Basquete': [
    { name: 'NBA', description: 'Franquias, playoffs, draft e recordes.' },
    { name: 'NBB', description: 'Liga nacional brasileira e clubes.' },
    { name: 'Basquete 3x3', description: 'Modalidade olímpica de meia quadra.' },
    { name: 'Fundamentos', description: 'Drible, arremesso, rebote e defesa.' },
  ],
  'Esportes/Vôlei': [
    { name: 'Superliga', description: 'Campeonato brasileiro masculino e feminino.' },
    { name: 'Vôlei de Praia', description: 'Duplas, circuitos mundiais e técnica.' },
    { name: 'Posições e Rodízio', description: 'Levantador, líbero, ponteiro e central.' },
    { name: 'Mundiais e Ligas', description: 'Mundiais, Liga das Nações e Jogos Olímpicos.' },
  ],
  'Esportes/Automobilismo': [
    { name: 'Fórmula 1', description: 'Circuitos, equipes, aerodinâmica e títulos.' },
    { name: 'Rali', description: 'WRC, Dakar, navegação e terrenos mistos.' },
    { name: 'Resistência', description: '24 Horas de Le Mans, protótipos e GT.' },
    { name: 'Stock Car', description: 'Temporadas brasileiras, pilotos e autódromos.' },
  ],
  'Esportes/Artes Marciais': [
    { name: 'Judô', description: 'Quedas, imobilizações, graduação e competição.' },
    { name: 'Jiu-Jitsu', description: 'Solo, alavancas, finalizações e história.' },
    { name: 'Karatê', description: 'Kata, kumite, estilos e filosofia.' },
    { name: 'Boxe', description: 'Categorias de peso, guarda e história.' },
    { name: 'Taekwondo', description: 'Chutes, agilidade e modalidade olímpica.' },
  ],
  'Esportes/Esportes Eletrônicos': [
    { name: 'MOBA', description: 'Estratégia em equipe, mapa e campeonatos.' },
    { name: 'FPS Tático', description: 'Precisão, economia de rodada e mapas.' },
    { name: 'Luta', description: 'Frame data, combos e torneios presenciais.' },
    { name: 'Simulação', description: 'Automobilismo virtual e ligas esportivas.' },
  ],
  'História/História Medieval': [
    { name: 'Feudalismo', description: 'Suserania, vassalagem, campos e burgos.' },
    { name: 'Império Bizantino', description: 'Constantinopla, arte e direito bizantino.' },
    { name: 'Cruzadas', description: 'Rotas, conflitos e intercâmbio cultural.' },
    { name: 'Ciência Medieval', description: 'Universidades, alquimia e traduções.' },
    { name: 'Peste Negra', description: 'Impacto demográfico, social e econômico.' },
  ],
  'História/História Moderna': [
    { name: 'Renascimento', description: 'Humanismo, artes, imprensa e mecenato.' },
    { name: 'Grandes Navegações', description: 'Rotas oceânicas, cartografia e encontros.' },
    { name: 'Iluminismo', description: 'Razão, enciclopedismo e direitos civis.' },
    { name: 'Revolução Francesa', description: 'Queda da Bastilha, República e legado.' },
    { name: 'Revolução Industrial', description: 'Máquinas, fábricas, ferrovias e cidades.' },
  ],
  'Idiomas e Linguagens/Espanhol': [
    { name: 'Gramática', description: 'Verbos irregulares, subjuntivo e pronomes.' },
    { name: 'Vocabulário', description: 'Falsos amigos, expressões e uso diário.' },
    { name: 'Variedades', description: 'Rioplatense, andino, caribenho e europeu.' },
  ],
  'Idiomas e Linguagens/Francês': [
    { name: 'Gramática', description: 'Artigos, concordância e tempos compostos.' },
    { name: 'Fonética', description: 'Vogais nasais, liaison e entonação.' },
    { name: 'Cultura Francófona', description: 'França, Quebec, Bélgica, Suíça e África.' },
  ],
  'Idiomas e Linguagens/Alemão': [
    { name: 'Declinações', description: 'Nominativo, acusativo, dativo e genitivo.' },
    { name: 'Verbos', description: 'Verbos separáveis, modais e ordem frasal.' },
    { name: 'Palavras Compostas', description: 'Formação lexical e vocabulário técnico.' },
  ],
  'Computação e Software/Cibersegurança': [
    { name: 'Segurança Web', description: 'OWASP, XSS, CSRF, SQLi e headers.' },
    { name: 'Criptografia Aplicada', description: 'TLS, hashing, chaves públicas e JWT.' },
    { name: 'Pentest e Auditoria', description: 'Testes autorizados, enumeração e relatórios.' },
    { name: 'Resposta a Incidentes', description: 'Contenção, análise forense e recuperação.' },
  ],
  'Computação e Software/Engenharia de Software': [
    { name: 'Padrões', description: 'Padrões de projeto, SOLID, Factory, Observer e DDD.' },
    { name: 'Testes', description: 'Unitários, integração, E2E e mocks.' },
    { name: 'CI e CD', description: 'Automação de builds, deploy e observabilidade.' },
    { name: 'Versionamento', description: 'Git, branches, commits e revisão de código.' },
  ],
  'Computação e Software/Computação em Nuvem': [
    { name: 'Contêineres', description: 'Docker, imagens, volumes e orquestração.' },
    { name: 'Serverless', description: 'Funções sob demanda, eventos e escala.' },
    { name: 'Armazenamento', description: 'Buckets, CDN, snapshots e replicação.' },
    { name: 'Monitoramento', description: 'Logs, métricas, tracing e alertas.' },
  ],
  'Linguagens de Programação/Web e Scripts': [
    { name: 'JavaScript', description: 'ECMAScript, DOM, eventos e assincronia.' },
    { name: 'TypeScript', description: 'Tipagem estática, interfaces e genéricos.' },
    { name: 'PHP', description: 'Aplicações web, Composer e Laravel.' },
    { name: 'Ruby', description: 'Sintaxe expressiva e ecossistema Rails.' },
  ],
  'Linguagens de Programação/Dados e IA': [
    { name: 'Python', description: 'NumPy, pandas, SciPy e aprendizado de máquina.' },
    { name: 'R', description: 'Estatística aplicada, gráficos e bioestatística.' },
    { name: 'Julia', description: 'Computação científica de alta performance.' },
    { name: 'SQL', description: 'Consultas analíticas, CTEs e janelas.' },
  ],
  'Linguagens de Programação/Sistemas': [
    { name: 'C', description: 'Ponteiros, portabilidade e bibliotecas base.' },
    { name: 'C++', description: 'Orientação a objetos, templates e desempenho.' },
    { name: 'Rust', description: 'Ownership, borrow checker e segurança.' },
    { name: 'Go', description: 'Goroutines, concorrência e serviços em nuvem.' },
  ],
  'Astronomia Observacional/Constelações': [
    { name: 'Cruzeiro do Sul', description: 'Orientação austral e estrelas brilhantes.' },
    { name: 'Órion', description: 'Nebulosa M42, Betelgeuse e Rigel.' },
    { name: 'Escorpião', description: 'Antares, aglomerados e centro galáctico.' },
    { name: 'Ursa Maior', description: 'Estrela Polar e asterismo do Grande Carro.' },
  ],
  'Astronomia Observacional/Catálogos Celestes': [
    { name: 'Catálogo Messier', description: '110 objetos brilhantes para observação.' },
    { name: 'NGC', description: 'Novo Catálogo Geral de nebulosas e galáxias.' },
    { name: 'Índice IC', description: 'Suplemento histórico de objetos profundos.' },
  ],
  'Quadrinhos e Mangás/Mangás': [
    { name: 'Shonen', description: 'Ação, aventura, amizade e superação.' },
    { name: 'Shojo', description: 'Romance, drama emocional e estética delicada.' },
    { name: 'Seinen', description: 'Temáticas adultas, mistério e complexidade.' },
    { name: 'Josei', description: 'Cotidiano, relacionamentos e amadurecimento.' },
  ],
  'Tabuleiro e RPG/RPG de Mesa': [
    { name: 'Fantasia Medieval', description: 'Masmorras, magias e grupos de aventureiros.' },
    { name: 'Investigação', description: 'Mistérios, pistas, horror e sanidade.' },
    { name: 'Sci-Fi', description: 'Naves, implantes, colônias e exploração.' },
    { name: 'Mestrar Aventuras', description: 'Improviso, sessões zero e ritmo narrativo.' },
  ],
  'Meio Ambiente e Clima/Energias Limpas': [
    { name: 'Hidrogênio Verde', description: 'Eletrólise renovável e uso industrial.' },
    { name: 'Biomassa', description: 'Biogás, etanol e cogeração energética.' },
    { name: 'Geotérmica', description: 'Calor subterrâneo e geração contínua.' },
    { name: 'Maremotriz', description: 'Energia das ondas, marés e correntes.' },
  ],
  'Eletrônica e Circuitos/Microcontroladores': [
    { name: 'Arduino', description: 'Prototipagem acessível, shields e biblioteca C++.' },
    { name: 'ESP32', description: 'Wi-Fi, Bluetooth e automação residencial IoT.' },
    { name: 'RP2040', description: 'Dual-core ARM, PIO e MicroPython.' },
    { name: 'STM32', description: 'Controle industrial, periféricos e tempo real.' },
  ],
  'Ciências da Saúde/Anatomia': [
    { name: 'Sistema Nervoso', description: 'Encéfalo, medula espinhal e nervos periféricos.' },
    { name: 'Cardiovascular', description: 'Coração, artérias, veias e capilares.' },
    { name: 'Respiratório', description: 'Traqueia, brônquios, pulmões e alvéolos.' },
    { name: 'Digestório', description: 'Trato gastrointestinal, fígado e pâncreas.' },
    { name: 'Locomotor', description: 'Ossos, articulações, tendões e músculos.' },
  ],
  'Artesanato e Maker/Impressão 3D': [
    { name: 'FDM', description: 'Filamentos PLA, PETG, ABS e extrusão.' },
    { name: 'Resina SLA', description: 'Alta resolução, cura UV e pós-processamento.' },
    { name: 'Modelagem CAD', description: 'Peças paramétricas, tolerâncias e encaixes.' },
    { name: 'Fatiamento', description: 'Suportes, preenchimento, altura de camada.' },
  ],
  'Geopolítica e Diplomacia/Blocos Econômicos': [
    { name: 'Mercosul', description: 'Integração sul-americana, comércio e cidadania.' },
    { name: 'União Europeia', description: 'Mercado único, euro e parlamento europeu.' },
    { name: 'BRICS', description: 'Cooperação emergente, banco e desenvolvimento.' },
    { name: 'ASEAN', description: 'Sudeste asiático, comércio e diplomacia.' },
  ],
  'Turismo e Viagens/Destinos Globais': [
    { name: 'América Latina', description: 'Patagônia, Andes, Caribe e capitais.' },
    { name: 'Europa', description: 'Cidades históricas, Alpes e Mediterrâneo.' },
    { name: 'Ásia', description: 'Templos, gastronomia e rotas culturais.' },
    { name: 'África', description: 'Safáris, desertos e patrimônio histórico.' },
  ],
  'Finanças e Contabilidade/Contabilidade': [
    { name: 'Balanço', description: 'Ativo, passivo e patrimônio líquido.' },
    { name: 'DRE', description: 'Receitas, custos, despesas e resultado.' },
    { name: 'Fluxo de Caixa', description: 'Entradas, saídas e capital de giro.' },
    { name: 'Auditoria', description: 'Conformidade, conciliação e controle interno.' },
  ],
  'Culinária Mundial/Italiana': [
    { name: 'Massas', description: 'Espaguete, talharim, nhoque e lasanha.' },
    { name: 'Pizzas', description: 'Napolitana, romana, fermentação e fornos.' },
    { name: 'Risotos', description: 'Arroz arbóreo, caldo quente e mantecatura.' },
    { name: 'Sobremesas', description: 'Tiramisù, panna cotta, cannoli e gelato.' },
  ],
  'Culinária Mundial/Japonesa': [
    { name: 'Sushi e Sashimi', description: 'Arroz temperado, peixes crus, nigiri e maki.' },
    { name: 'Ramen e Caldos', description: 'Shoyu, miso, tonkotsu, dashi e macarrão.' },
    { name: 'Tempura e Frituras', description: 'Katsu, karaage, massa leve e vegetais.' },
    { name: 'Doces Wagashi', description: 'Mochi, dorayaki, matcha e anko.' },
  ],
  'Culinária Mundial/Francesa': [
    { name: 'Molhos Clássicos', description: 'Béchamel, velouté, espagnole, hollandaise.' },
    { name: 'Boulangerie', description: 'Baguetes, croissants, brioche e folhados.' },
    { name: 'Pâtisserie', description: 'Macarons, éclairs, tortas e crème brûlée.' },
    { name: 'Queijos', description: 'Brie, camembert, roquefort, comté e maturação.' },
  ],
  'Culinária Mundial/Mexicana': [
    { name: 'Tacos e Tortilhas', description: 'Milho nixtamalizado, carnitas e al pastor.' },
    { name: 'Salsas e Mole', description: 'Pimentas, guacamole, pico de gallo e mole.' },
    { name: 'Antojitos', description: 'Quesadillas, tamales, elotes e enchiladas.' },
  ],
  'Culinária Mundial/Portuguesa': [
    { name: 'Bacalhau', description: 'À Brás, com natas, à Gomes de Sá e bolinhos.' },
    { name: 'Caldos e Sopas', description: 'Caldo verde, açorda e sopa da pedra.' },
    { name: 'Doces Conventuais', description: 'Pastel de nata, ovos moles e toucinho do céu.' },
  ],
};
