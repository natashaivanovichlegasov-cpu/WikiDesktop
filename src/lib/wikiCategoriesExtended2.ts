import type { WikiCategoryPreset } from './wikiCategories';

/** Additional encyclopedic root categories (level 1 + level 2 subcategories). */
export const EXTRA_ROOT_CATEGORY_PRESETS_2: WikiCategoryPreset[] = [
  {
    name: 'Brasil e Regiões',
    description: 'Divisão regional, estados, cultura, geografia e patrimônio brasileiro.',
    badgeClass:
      'bg-green-50 text-green-800 border-green-200 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30',
    subcategories: [
      { name: 'Região Norte', description: 'Estados amazônicos, rios e biodiversidade do Norte.' },
      { name: 'Região Nordeste', description: 'Litoral, sertão, história colonial e cultura nordestina.' },
      { name: 'Região Centro-Oeste', description: 'Cerrado, Pantanal, agropecuária e capital federal.' },
      { name: 'Região Sudeste', description: 'Metrópoles, indústria, cultura e história do Sudeste.' },
      { name: 'Região Sul', description: 'Tradições, clima subtropical e cidades do Sul.' },
      { name: 'Patrimônio Brasileiro', description: 'Sítios tombados, parques nacionais e memória cultural.' },
    ],
  },
  {
    name: 'Geologia e Mineralogia',
    description: 'Estrutura terrestre, rochas, fósseis, vulcanismo e minerais.',
    badgeClass:
      'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
    subcategories: [
      { name: 'Rochas e Minerais', description: 'Classificação petrológica, cristais e jazidas.' },
      { name: 'Vulcões e Sismos', description: 'Erupções, falhas, escalas sísmicas e monitoramento.' },
      { name: 'Paleontologia', description: 'Fósseis, eras geológicas e evolução pré-histórica.' },
      { name: 'Estratigrafia', description: 'Camadas rochosas, datação e história da Terra.' },
      { name: 'Gemologia', description: 'Pedras preciosas, lapidação e propriedades ópticas.' },
      { name: 'Tectônica', description: 'Placas tectônicas, deriva continental e cordilheiras.' },
    ],
  },
  {
    name: 'Robótica e Automação',
    description: 'Sistemas autônomos, drones, sensores, controle e indústria 4.0.',
    badgeClass:
      'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
    subcategories: [
      { name: 'Manipuladores', description: 'Braços robóticos, cinemática e linhas de montagem.' },
      { name: 'Robôs Móveis', description: 'Veículos autônomos, SLAM e navegação em ambientes.' },
      { name: 'Drones', description: 'Aeronaves não tripuladas, voo e aplicações civis.' },
      { name: 'Visão Robótica', description: 'Câmeras estéreo, LiDAR e reconhecimento espacial.' },
      { name: 'Atuadores e Sensores', description: 'Servos, motores, giroscópios e encoders.' },
      { name: 'Indústria 4.0', description: 'Fábricas inteligentes, CLPs e gêmeos digitais.' },
    ],
  },
  {
    name: 'Idiomas e Linguagens',
    description: 'Estudo de línguas vivas, clássicas, de sinais e sistemas de escrita.',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    subcategories: [
      { name: 'Português', description: 'Língua portuguesa, gramática, ortografia e variantes.' },
      { name: 'Inglês', description: 'Gramática, vocabulário, escrita técnica e pronúncia.' },
      { name: 'Espanhol', description: 'Variedades hispânicas, verbos e comunicação prática.' },
      { name: 'Francês', description: 'Estruturas gramaticais, fonética e cultura francófona.' },
      { name: 'Alemão', description: 'Casos gramaticais, vocabulário composto e leitura.' },
      { name: 'Japonês', description: 'Sistemas de escrita, partículas e cultura japonesa.' },
      { name: 'Libras', description: 'Língua Brasileira de Sinais, parâmetros e inclusão.' },
      { name: 'Línguas Indígenas', description: 'Diversidade linguística originária e preservação.' },
      { name: 'Latim e Grego', description: 'Raízes clássicas, declinações e etimologia científica.' },
    ],
  },
  {
    name: 'Ciência da Informação',
    description: 'Bibliotecas, arquivos, organização do conhecimento e preservação digital.',
    badgeClass:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
    subcategories: [
      { name: 'Biblioteconomia', description: 'Catalogação, CDU/CDD, acervos e atendimento.' },
      { name: 'Arquivologia', description: 'Classificação documental, temporalidade e fundos.' },
      { name: 'Indexação', description: 'Taxonomias, tesauros e vocabulários controlados.' },
      { name: 'Metadados', description: 'Padrões Dublin Core, Schema.org e interoperabilidade.' },
      { name: 'Preservação Digital', description: 'Conservação de longo prazo, integridade e formatos.' },
      { name: 'Busca e Recuperação', description: 'Motores de busca, relevância e métricas de precisão.' },
    ],
  },
  {
    name: 'Administração e Gestão',
    description: 'Planejamento estratégico, projetos, equipes, qualidade e governança.',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    subcategories: [
      { name: 'Gestão de Projetos', description: 'Metodologias ágeis, escopo, prazo e riscos.' },
      { name: 'Estratégia', description: 'Visão de longo prazo, SWOT, OKRs e posicionamento.' },
      { name: 'Recursos Humanos', description: 'Recrutamento, treinamento, cultura e liderança.' },
      { name: 'Governança Corporativa', description: 'Conselhos, ética, compliance e transparência.' },
      { name: 'Qualidade', description: 'ISO, melhoria contínua, Lean e indicadores.' },
      { name: 'Processos', description: 'BPMN, mapeamento de fluxo e automação operacional.' },
    ],
  },
  {
    name: 'Marketing e Publicidade',
    description: 'Comunicação de marcas, campanhas, análise de público e mídia digital.',
    badgeClass:
      'bg-pink-50 text-pink-800 border-pink-200 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/30',
    subcategories: [
      { name: 'Branding', description: 'Identidade de marca, posicionamento e tom de voz.' },
      { name: 'Mídia Digital', description: 'SEO, tráfego pago, métricas e conversão.' },
      { name: 'Pesquisa de Mercado', description: 'Entrevistas, personas e inteligência competitiva.' },
      { name: 'Relações Públicas', description: 'Assessoria, reputação e gestão de crises.' },
      { name: 'Comportamento', description: 'Psicologia do consumo, jornada e fidelização.' },
      { name: 'Conteúdo', description: 'Copywriting, storytelling e estratégia editorial.' },
    ],
  },
  {
    name: 'Logística e Comércio Global',
    description: 'Cadeias de suprimento, terminais, comércio exterior e distribuição.',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    subcategories: [
      { name: 'Cadeias de Suprimento', description: 'Supply chain, fornecedores e resiliência global.' },
      { name: 'Portos e Terminais', description: 'Contêineres, docas, alfândega e despacho.' },
      { name: 'Transporte de Carga', description: 'Rodoviário, ferroviário, aéreo e intermodal.' },
      { name: 'Alfândega e Tarifas', description: 'Impostos, regras de origem e despacho aduaneiro.' },
      { name: 'E-commerce', description: 'Fulfillment, logística reversa e entrega final.' },
      { name: 'Armazenagem', description: 'Centros de distribuição, inventário e WMS.' },
    ],
  },
  {
    name: 'Química e Materiais',
    description: 'Materiais avançados, polímeros, nanotecnologia e química industrial.',
    badgeClass:
      'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    subcategories: [
      { name: 'Polímeros', description: 'Plásticos, borrachas, resinas e biopolímeros.' },
      { name: 'Nanotecnologia', description: 'Nanomateriais, grafeno e aplicações em escala nano.' },
      { name: 'Metalurgia', description: 'Ligas metálicas, aços, alumínio e tratamentos térmicos.' },
      { name: 'Catálise', description: 'Catalisadores industriais, eficiência e química verde.' },
      { name: 'Formulações', description: 'Cosméticos, tintas, solventes e emulsões.' },
      { name: 'Cerâmicas e Vidros', description: 'Compósitos, isolantes e materiais refratários.' },
    ],
  },
  {
    name: 'Física Aplicada',
    description: 'Aplicações experimentais e industriais da física moderna e clássica.',
    badgeClass:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
    subcategories: [
      { name: 'Acústica Aplicada', description: 'Isolamento, ultrassom e projetos de salas.' },
      { name: 'Mecânica dos Fluidos', description: 'Aerodinâmica, turbulência e hidráulica.' },
      { name: 'Termoenergia', description: 'Trocadores de calor, refrigeração e turbinas.' },
      { name: 'Supercondutividade', description: 'Zero resistência, levitação magnética e criogenia.' },
      { name: 'Física Médica', description: 'Raios X, ressonância magnética e radioterapia.' },
      { name: 'Plasmas', description: 'Descargas elétricas, fusão e propulsão iônica.' },
    ],
  },
  {
    name: 'Mídia, TV e Rádio',
    description: 'Televisão, radiodifusão, produção audiovisual e crítica de mídia.',
    badgeClass:
      'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/30',
    subcategories: [
      { name: 'Televisão Aberta', description: 'História da TV, redes, programação e audiência.' },
      { name: 'Rádio e Transmissão', description: 'AM, FM, rádio digital e rádio comunitária.' },
      { name: 'Documentarismo', description: 'Reportagens especiais, memória e entrevistas.' },
      { name: 'Crítica de Mídia', description: 'Análise editorial, viés e alfabetização midiática.' },
      { name: 'Produção de Estúdio', description: 'Cenários, cortes, áudio e transmissão ao vivo.' },
      { name: 'Anúncios Históricos', description: 'Campanhas clássicas e evolução publicitária.' },
    ],
  },
  {
    name: 'Fotografia e Imagem',
    description: 'Técnica fotográfica, equipamento óptico, edição e história visual.',
    badgeClass:
      'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    subcategories: [
      { name: 'Câmeras e Lentes', description: 'DSLR, mirrorless, sensores e distâncias focais.' },
      { name: 'Composição', description: 'Regra dos terços, contraste, cor e enquadramento.' },
      { name: 'Iluminação', description: 'Luz natural, estúdio, flashes e difusores.' },
      { name: 'Edição Digital', description: 'RAW, tratamento de cor, retoque e restauração.' },
      { name: 'Documental', description: 'Fotojornalismo, rua e registros históricos.' },
      { name: 'História Visual', description: 'Daguerreótipo, filme analógico e era digital.' },
    ],
  },
  {
    name: 'Dança e Teatro',
    description: 'Artes da cena, dramaturgia, coreografia e expressões corporais.',
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    subcategories: [
      { name: 'Teatro Clássico', description: 'Tragédia, comédia, Shakespeare e tradição antiga.' },
      { name: 'Teatro Contemporâneo', description: 'Experimentação, monólogos e teatro físico.' },
      { name: 'Balé e Moderna', description: 'Repertório clássico, dança contemporânea e técnica.' },
      { name: 'Danças Populares', description: 'Frevo, forró, maracatu, catira e ritmos mundiais.' },
      { name: 'Cenografia', description: 'Figurinos, iluminação cênica e adereços.' },
      { name: 'Atuação', description: 'Interpretação, voz, improvisação e direção.' },
    ],
  },
  {
    name: 'Mitologias do Mundo',
    description: 'Panteões, lendas, epopeias e narrativas ancestrais de diversos povos.',
    badgeClass:
      'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
    subcategories: [
      { name: 'Mitologia Egípcia', description: 'Rá, Osíris, Ísis, Anúbis e o Livro dos Mortos.' },
      { name: 'Mitologia Japonesa', description: 'Xintoísmo, kami, Amaterasu e yokai.' },
      { name: 'Mitologia Chinesa', description: 'Dragões, imperadores míticos e cosmologia.' },
      { name: 'Mitologia Celta', description: 'Druidas, Tuatha Dé Danann e folclore irlandês.' },
      { name: 'Mesoamérica e Andes', description: 'Quetzalcóatl, Viracocha e mitos pré-colombianos.' },
      { name: 'Afro-brasileira', description: 'Orixás, tradições iorubás e sincretismo.' },
      { name: 'Mesopotâmica', description: 'Gilgamesh, Marduk, Tiamat e mitos sumérios.' },
    ],
  },
  {
    name: 'Numismática e Filatelia',
    description: 'Estudo histórico e colecionismo de moedas, cédulas e selos.',
    badgeClass:
      'bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-500/15 dark:text-yellow-300 dark:border-yellow-500/30',
    subcategories: [
      { name: 'Moedas Brasileiras', description: 'Réis, cruzeiro, cruzado, real e comemorativas.' },
      { name: 'Moedas Mundiais', description: 'Cunhagens antigas, medievais e contemporâneas.' },
      { name: 'Cédulas', description: 'Papel-moeda, marcas d’água e séries históricas.' },
      { name: 'Selos Históricos', description: 'Olho de Boi, emissões clássicas e carimbos.' },
      { name: 'Medalhas', description: 'Condecorações, honrarias e peças comemorativas.' },
      { name: 'Conservação', description: 'Armazenamento, catalogação e estado de preservação.' },
    ],
  },
  {
    name: 'Biografias e Perfis',
    description: 'Trajetórias marcantes organizadas por área de atuação.',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    subcategories: [
      { name: 'Cientistas', description: 'Pesquisadores, físicos, químicos e biólogos.' },
      { name: 'Inventores', description: 'Engenheiros, pioneiros e criadores tecnológicos.' },
      { name: 'Escritores', description: 'Romancistas, poetas, ensaístas e jornalistas.' },
      { name: 'Artistas', description: 'Pintores, músicos, escultores e cineastas.' },
      { name: 'Educadores', description: 'Pedagogos, professores e pensadores do ensino.' },
      { name: 'Exploradores', description: 'Navegadores, cartógrafos e astronautas.' },
      { name: 'Líderes Históricos', description: 'Estadistas, ativistas e figuras públicas.' },
    ],
  },
  {
    name: 'Organizações e Instituições',
    description: 'Entidades acadêmicas, culturais, científicas e internacionais.',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    subcategories: [
      { name: 'Universidades', description: 'Instituições de ensino superior e campi.' },
      { name: 'Museus', description: 'Acervos históricos, científicos e artísticos.' },
      { name: 'Bibliotecas', description: 'Bibliotecas nacionais, digitais e comunitárias.' },
      { name: 'ONGs', description: 'Associações sem fins lucrativos e iniciativas civis.' },
      { name: 'Organismos Globais', description: 'ONU, OMS, UNESCO, OMC e agências multilaterais.' },
      { name: 'Institutos', description: 'Laboratórios, fundações e centros de pesquisa.' },
    ],
  },
  {
    name: 'Invenções e Descobertas',
    description: 'Marcos tecnológicos e científicos que transformaram a humanidade.',
    badgeClass:
      'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
    subcategories: [
      { name: 'Invenções Antigas', description: 'Roda, imprensa, bússola, papel e metalurgia.' },
      { name: 'Revolução Industrial', description: 'Máquina a vapor, tear, ferrovias e telégrafo.' },
      { name: 'Era Elétrica', description: 'Lâmpada, motor elétrico, rádio e telefone.' },
      { name: 'Era Digital', description: 'Transistor, computador pessoal, internet e smartphones.' },
      { name: 'Descobertas Médicas', description: 'Antibióticos, anestesia, vacinas e diagnóstico.' },
      { name: 'Patentes Históricas', description: 'Registros clássicos e evolução de projetos.' },
    ],
  },
];

/**
 * Additional 3rd-level subcategories mapped by `"Root/Subcategory"` parent path.
 * Every full path (`Root/Subcategory/Item`) is verified to stay <= 60 chars.
 */
export const LEVEL3_SUBCATEGORY_PRESETS_2: Record<
  string,
  Array<{ name: string; description: string }>
> = {
  'Brasil e Regiões/Região Norte': [
    { name: 'Acre', description: 'História, floresta e cultura acriana.' },
    { name: 'Amapá', description: 'Costa atlântica, Equinócio e Fortaleza de São José.' },
    { name: 'Amazonas', description: 'Manaus, Bacia Amazônica e reservas naturais.' },
    { name: 'Pará', description: 'Belém, Círio de Nazaré e bacia do Tocantins.' },
    { name: 'Rondônia', description: 'Porto Velho, Rio Madeira e fronteira oeste.' },
    { name: 'Roraima', description: 'Boa Vista, Monte Roraima e lavrado.' },
    { name: 'Tocantins', description: 'Palmas, Jalapão e história do estado.' },
  ],
  'Brasil e Regiões/Região Nordeste': [
    { name: 'Alagoas', description: 'Maceió, lagoas, recifes e patrimônio histórico.' },
    { name: 'Bahia', description: 'Salvador, Recôncavo, Chapada Diamantina e cultura.' },
    { name: 'Ceará', description: 'Fortaleza, praias, sertão e literatura.' },
    { name: 'Maranhão', description: 'São Luís, Lençóis Maranhenses e bumba meu boi.' },
    { name: 'Paraíba', description: 'João Pessoa, Campina Grande e ponto mais oriental.' },
    { name: 'Pernambuco', description: 'Recife, Olinda, frevo e história colonial.' },
    { name: 'Piauí', description: 'Teresina, Serra da Capivara e Delta do Parnaíba.' },
    { name: 'Rio Grande do Norte', description: 'Natal, dunas, salinas e cultura potiguar.' },
    { name: 'Sergipe', description: 'Aracaju, Cânion do Xingó e São Cristóvão.' },
  ],
  'Brasil e Regiões/Região Centro-Oeste': [
    { name: 'Distrito Federal', description: 'Brasília, arquitetura modernista e administração.' },
    { name: 'Goiás', description: 'Goiânia, Chapada dos Veadeiros e Goiás Velho.' },
    { name: 'Mato Grosso', description: 'Cuiabá, Pantanal Norte e Amazônia Legal.' },
    { name: 'Mato Grosso do Sul', description: 'Campo Grande, Bonito e Pantanal Sul.' },
  ],
  'Brasil e Regiões/Região Sudeste': [
    { name: 'Espírito Santo', description: 'Vitória, litoral, montanhas e moqueca capixaba.' },
    { name: 'Minas Gerais', description: 'Cidades históricas, gastronomia e relevo.' },
    { name: 'Rio de Janeiro', description: 'Baía de Guanabara, serra, cultura e história.' },
    { name: 'São Paulo', description: 'Metrópole, interior, indústria e universidades.' },
  ],
  'Brasil e Regiões/Região Sul': [
    { name: 'Paraná', description: 'Curitiba, Cataratas do Iguaçu e mata de araucárias.' },
    { name: 'Rio Grande do Sul', description: 'Porto Alegre, Pampa, serra e tradição gaúcha.' },
    { name: 'Santa Catarina', description: 'Florianópolis, serra catarinense e vales.' },
  ],
  'Idiomas e Linguagens/Português': [
    { name: 'Ortografia', description: 'Acordo Ortográfico, acentuação e hífen.' },
    { name: 'Morfologia', description: 'Classes gramaticais, flexão e formação de palavras.' },
    { name: 'Sintaxe', description: 'Concordância, regência, crase e pontuação.' },
    { name: 'Variantes Regionais', description: 'Sotaques, léxico brasileiro e lusofonia.' },
    { name: 'Redação Oficial', description: 'Ofícios, atas, relatórios e clareza formal.' },
  ],
  'Idiomas e Linguagens/Inglês': [
    { name: 'Gramática', description: 'Tempos verbais, modais e estruturas frasais.' },
    { name: 'Vocabulário', description: 'Expressões idiomáticas, falsos cognatos e uso.' },
    { name: 'Pronúncia', description: 'Fonética, entonação e variações regionais.' },
    { name: 'Inglês Técnico', description: 'Leitura científica, software e documentação.' },
  ],
  'Idiomas e Linguagens/Japonês': [
    { name: 'Hiragana e Katakana', description: 'Silabários fonéticos e ordem de traços.' },
    { name: 'Kanji', description: 'Ideogramas, radicais e leituras on/kun.' },
    { name: 'Gramática Básica', description: 'Partículas, conjugação e níveis de polidez.' },
  ],
  'Robótica e Automação/Drones': [
    { name: 'Multirotores', description: 'Quadricópteros, controladoras e estabilidade.' },
    { name: 'Asa Fixa', description: 'Longa autonomia, levantamento e alcance.' },
    { name: 'Mapeamento', description: 'Fotogrametria, ortofotos e modelos digitais.' },
    { name: 'Navegação Autônoma', description: 'Waypoints, desvio de obstáculos e GPS.' },
    { name: 'Regulamentação', description: 'Regras de voo, registro e segurança aérea.' },
  ],
  'Geologia e Mineralogia/Paleontologia': [
    { name: 'Fósseis', description: 'Tipos de fossilização e preservação mineral.' },
    { name: 'Dinossauros', description: 'Terópodes, saurópodes e achados brasileiros.' },
    { name: 'Era Mesozoica', description: 'Triássico, Jurássico e Cretáceo.' },
    { name: 'Paleobotânica', description: 'Plantas fósseis, âmbar e climas antigos.' },
    { name: 'Extinções', description: 'Grandes eventos de extinção em massa.' },
  ],
  'Geologia e Mineralogia/Rochas e Minerais': [
    { name: 'Ígneas', description: 'Granito, basalto, obsidiana e formação magmática.' },
    { name: 'Sedimentares', description: 'Arenito, calcário, argila e fósseis.' },
    { name: 'Metamórficas', description: 'Mármore, gnaisse, ardósia e pressão.' },
    { name: 'Silicatos', description: 'Quartzo, feldspato, micas e abundância crustal.' },
    { name: 'Minérios', description: 'Ferro, cobre, lítio, nióbio e bauxita.' },
  ],
  'Ciência da Informação/Preservação Digital': [
    { name: 'Formatos Abertos', description: 'PDF/A, PNG, FLAC, XML, JSON e longevidade.' },
    { name: 'Checksums', description: 'SHA-256, detecção de corrupção e fixidade.' },
    { name: 'Migração', description: 'Conversão segura entre gerações de software.' },
    { name: 'Arquivamento Web', description: 'WARC, snapshots e preservação de links.' },
    { name: 'Backup 3-2-1', description: 'Cópias, mídias distintas e armazenamento offline.' },
  ],
  'Administração e Gestão/Gestão de Projetos': [
    { name: 'Scrum e Ágil', description: 'Sprints, backlog, retrospectivas e papéis.' },
    { name: 'Kanban', description: 'Fluxo visual, limites WIP e entrega contínua.' },
    { name: 'PMBOK', description: 'Grupos de processos, escopo e partes interessadas.' },
    { name: 'Cronograma', description: 'Gantt, caminho crítico e marcos de projeto.' },
    { name: 'Gestão de Riscos', description: 'Matriz, mitigação e planos de contingência.' },
  ],
  'Educação e Pedagogia/Ensino Superior': [
    { name: 'Graduação', description: 'Bacharelado, licenciatura e cursos tecnológicos.' },
    { name: 'Pós-Graduação', description: 'Especialização, mestrado e doutorado.' },
    { name: 'Pesquisa Científica', description: 'Iniciação científica, dissertações e teses.' },
    { name: 'Extensão', description: 'Projetos comunitários, cursos e divulgação.' },
    { name: 'Bolsas e Fomento', description: 'Agências, editais e mobilidade acadêmica.' },
  ],
  'Justiça e Direito/Digital e Privacidade': [
    { name: 'LGPD', description: 'Bases legais, direitos do titular e ANPD.' },
    { name: 'Marco Civil', description: 'Neutralidade de rede, privacidade e guarda de logs.' },
    { name: 'RGPD e UE', description: 'GDPR, DSA, ePrivacy e transferência internacional.' },
    { name: 'Direitos Autorais', description: 'Licenças livres, Creative Commons e domínio público.' },
  ],
  'Artes e Design/Arquitetura': [
    { name: 'Modernismo', description: 'Linhas puras, concreto armado e função.' },
    { name: 'Brutalismo', description: 'Concreto aparente, monumentalidade e estrutura.' },
    { name: 'Barroco', description: 'Ornamentação, drama espacial e igrejas históricas.' },
    { name: 'Gótico', description: 'Arcos ogivais, vitrais e abóbadas altas.' },
    { name: 'Contemporânea', description: 'Sustentabilidade, parametrização e inovação.' },
  ],
  'Astronáutica e Espaço/Missões Espaciais': [
    { name: 'Apollo', description: 'Pouso lunar, módulos e resultados científicos.' },
    { name: 'Artemis', description: 'Retorno à Lua e exploração sustentável.' },
    { name: 'Voyager', description: 'Grand Tour, espaço interestelar e Disco de Ouro.' },
    { name: 'James Webb', description: 'Infravermelho, galáxias primitivas e exoplanetas.' },
    { name: 'Perseverance', description: 'Cratera Jezero, amostras em Marte e Ingenuity.' },
    { name: 'ISS', description: 'Estação Espacial Internacional e cooperação global.' },
  ],
  'Natureza e Ecologia/Ecossistemas': [
    { name: 'Amazônia', description: 'Floresta tropical, rios voadores e biodiversidade.' },
    { name: 'Cerrado', description: 'Savana brasileira, nascentes e flora endêmica.' },
    { name: 'Mata Atlântica', description: 'Floresta costeira, serras e conservação.' },
    { name: 'Caatinga', description: 'Bioma semiárido exclusivo do Brasil.' },
    { name: 'Pantanal', description: 'Maior planície alagável e fauna diversificada.' },
    { name: 'Pampa', description: 'Campos sulinos, pecuária sustentável e solos.' },
  ],
  'Ficção e Narrativas/Ficção Científica': [
    { name: 'Cyberpunk', description: 'Alta tecnologia, megacorporações e subculturas.' },
    { name: 'Hard Sci-Fi', description: 'Rigor científico e especulação plausível.' },
    { name: 'Ópera Espacial', description: 'Aventuras galácticas e impérios estelares.' },
    { name: 'Viagem no Tempo', description: 'Paradoxos, linhas temporais e causalidade.' },
    { name: 'Distopia', description: 'Crítica social, vigilância e mundos futuros.' },
  ],
  'Transporte e Mobilidade/Aviação': [
    { name: 'Aviação Comercial', description: 'Rotas aéreas, aeronaves e regulamentação.' },
    { name: 'Helicópteros', description: 'Voo vertical, resgate e operação urbana.' },
    { name: 'Planadores', description: 'Voo a vela, térmicas e aerodinâmica pura.' },
    { name: 'Segurança de Voo', description: 'Investigações, manutenção e prevenção.' },
    { name: 'Aeroportos', description: 'Pistas, controle de tráfego e terminais.' },
  ],
  'Energia e Indústria/Energia Nuclear': [
    { name: 'Fissão', description: 'Urânio, moderação e reação em cadeia controlada.' },
    { name: 'Fusão', description: 'Tokamak, plasma e pesquisa em energia limpa.' },
    { name: 'Reatores', description: 'PWR, BWR, SMR e segurança passiva.' },
    { name: 'Radioproteção', description: 'Dosimetria, blindagem e normas internacionais.' },
    { name: 'Rejeitos', description: 'Armazenamento seguro e gestão de longo prazo.' },
  ],
};
