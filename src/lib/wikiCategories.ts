import type { WikiPage } from '../types/wiki';
import { BLUEPRINT_LIMITS, sanitizeStringList } from './validation';
import {
  EXTRA_ROOT_CATEGORY_PRESETS,
  LEVEL3_SUBCATEGORY_PRESETS,
} from './wikiCategoriesExtended';
import {
  EXTRA_ROOT_CATEGORY_PRESETS_2,
  LEVEL3_SUBCATEGORY_PRESETS_2,
} from './wikiCategoriesExtended2';
import {
  EXTRA_ROOT_CATEGORY_PRESETS_3,
  LEVEL3_SUBCATEGORY_PRESETS_3,
} from './wikiCategoriesExtended3';
import {
  ADMIN_LEVEL3_SUBCATEGORY_PRESETS,
  ADMIN_ROOT_CATEGORY_PRESETS,
} from './wikiCategoriesAdmin';
import {
  ADMIN_EXTRA_LEVEL3_SUBCATEGORY_PRESETS,
  ADMIN_EXTRA_ROOT_CATEGORY_PRESETS,
} from './wikiCategoriesAdminExtended';

export interface WikiCategoryPreset {
  name: string;
  description: string;
  badgeClass: string;
  adminOnly?: boolean;
  subcategories?: Array<{
    name: string;
    description: string;
  }>;
}

export interface FlattenedWikiCategoryPreset {
  name: string;
  parent: string | null;
  segment: string;
  description: string;
  badgeClass: string;
  adminOnly: boolean;
}

export const UNCATEGORIZED_CATEGORY_KEY = '__sem-categoria__';
export const UNCATEGORIZED_CATEGORY_LABEL = 'Sem categoria';

export const WIKI_CATEGORY_PRESETS: WikiCategoryPreset[] = [
  {
    name: 'Documentação Central',
    description: 'Portais, visões gerais e páginas estruturais do acervo.',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    subcategories: [
      { name: 'Portais', description: 'Páginas de entrada temáticas e diretórios principais.' },
      { name: 'Índices', description: 'Listagens organizadas e mapas de conteúdo da Wiki.' },
      { name: 'Visão Geral', description: 'Resumos introdutórios e guias rápidos de escopo.' },
      { name: 'Glossários', description: 'Definições de termos técnicos e vocabulário interno.' },
      { name: 'Perguntas Frequentes', description: 'Dúvidas comuns e respostas rápidas sobre a plataforma.' },
      { name: 'Mapas do Site', description: 'Estrutura completa de navegação e diretórios.' },
    ],
  },
  {
    name: 'Sistema',
    description: 'Políticas, arquitetura do desktop, extensões e diretrizes.',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    subcategories: [
      { name: 'Políticas e Regras', description: 'Normas editoriais, conduta e critérios de verificação.' },
      { name: 'Arquitetura', description: 'Estrutura técnica, módulos e fluxos internos.' },
      { name: 'Extensões', description: 'Aplicativos, plugins e integrações do ambiente desktop.' },
      { name: 'Governança', description: 'Papéis, moderação, auditoria e decisões administrativas.' },
      { name: 'Modelos e Predefinições', description: 'Templates reutilizáveis e estruturas padrão.' },
      { name: 'Ajuda', description: 'Suporte operacional e orientações aos colaboradores.' },
      { name: 'Segurança e Permissões', description: 'Controle de acesso, papéis e regras de proteção.' },
      { name: 'Backups e Recuperação', description: 'Procedimentos de exportação, restauração e integridade.' },
      { name: 'Logs e Auditoria', description: 'Registros de alterações, decisões e histórico técnico.' },
    ],
  },
  {
    name: 'Guias',
    description: 'Tutoriais, sintaxe wikitext e manuais de colaboração.',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    subcategories: [
      { name: 'Tutoriais', description: 'Passo a passo prático para novas tarefas e fluxos.' },
      { name: 'Sintaxe Wikitext', description: 'Marcação MediaWiki, Wikidot e plugins WikiWiki.' },
      { name: 'Edição Visual', description: 'Uso do editor formatado, tabelas e anexos JSON.' },
      { name: 'Boas Práticas', description: 'Recomendações de estilo, clareza e estruturação.' },
      { name: 'Pesquisa e Fontes', description: 'Como citar artigos, DOIs e referências confiáveis.' },
      { name: 'Criação de Imagens', description: 'Uso do Editor de Imagens JSON e padrões de anexo.' },
      { name: 'Categorias e Organização', description: 'Como estruturar categorias, subcategorias e tags.' },
      { name: 'Verificação de Artigos', description: 'Checklist de qualidade e revisão colaborativa.' },
    ],
  },
  {
    name: 'Lore',
    description: 'Cronologias, identidade, narrativas e universo do projeto.',
    badgeClass:
      'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    subcategories: [
      { name: 'Cronologias', description: 'Linhas do tempo e sequências de acontecimentos.' },
      { name: 'Personagens', description: 'Perfis biográficos e papéis dentro do universo.' },
      { name: 'Organizações', description: 'Grupos, facções, institutos e entidades.' },
      { name: 'Lugares', description: 'Locais, cenários, setores e regiões documentadas.' },
      { name: 'Conceitos e Fenômenos', description: 'Ideias centrais, anomalias e regras do cânone.' },
      { name: 'Linhas Alternativas', description: 'Cenários paralelos, variantes e hipóteses narrativas.' },
      { name: 'Artefatos e Objetos', description: 'Equipamentos, relíquias e itens catalogados.' },
      { name: 'Documentos In-Universe', description: 'Memorandos, diários e registros diegéticos.' },
    ],
  },
  {
    name: 'Arquivo',
    description: 'Dossiês preservados, registros públicos e documentação histórica.',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    subcategories: [
      { name: 'Dossiês', description: 'Compilações temáticas preservadas para consulta.' },
      { name: 'Documentos Públicos', description: 'Atas, pareceres, notas oficiais e registros abertos.' },
      { name: 'Registros Históricos', description: 'Versões antigas e eventos encerrados do acervo.' },
      { name: 'Transcrições', description: 'Entrevistas, diálogos e áudios transcritos.' },
      { name: 'Mídias Preservadas', description: 'Acervos gráficos, diagramas e capturas catalogadas.' },
      { name: 'Correspondências', description: 'Cartas, comunicados e trocas formais arquivadas.' },
      { name: 'Relatórios Oficiais', description: 'Balanços, estudos institucionais e notas técnicas.' },
      { name: 'Coleções Especiais', description: 'Séries documentais curadas sob temas específicos.' },
    ],
  },
  {
    name: 'Investigações',
    description: 'Refutações, contraprovas, checagens e análises factuais.',
    badgeClass:
      'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
    subcategories: [
      { name: 'Checagem de Fatos', description: 'Verificação objetiva de alegações e boatos.' },
      { name: 'Refutações', description: 'Demonstrações fundamentadas contra narrativas falsas.' },
      { name: 'Contraprovas', description: 'Evidências comparativas e documentação contestatória.' },
      { name: 'Análises Técnicas', description: 'Inspeções detalhadas de dados, mídias e metadados.' },
      { name: 'Fontes Primárias', description: 'Registros diretos, originais e cadeias de custódia.' },
      { name: 'OSINT e Rastreamento', description: 'Coleta e verificação em fontes abertas públicas.' },
      { name: 'Desinformação', description: 'Estudos de campanhas, boatos recorrentes e padrões.' },
      { name: 'Verificação de Imagens', description: 'Análise de autenticidade, contexto e manipulação visual.' },
    ],
  },
  {
    name: 'Tecnologia',
    description: 'Engenharia, software, infraestrutura e ferramentas digitais.',
    badgeClass:
      'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
    subcategories: [
      { name: 'Programação', description: 'Linguagens, algoritmos, frameworks e padrões de código.' },
      { name: 'Inteligência Artificial', description: 'Modelos, aprendizado de máquina e automação.' },
      { name: 'Redes e Segurança', description: 'Protocolos, criptografia, privacidade e defesa digital.' },
      { name: 'Hardware', description: 'Processadores, eletrônica digital e dispositivos.' },
      { name: 'Internet e Web', description: 'Plataformas, navegadores, padrões abertos e APIs.' },
      { name: 'Software Livre', description: 'Projetos open source, licenças e comunidades técnicas.' },
      { name: 'Telecomunicações', description: 'Fibra, redes móveis, rádio e conectividade global.' },
      { name: 'IoT e Embarcados', description: 'Sensores, microcontroladores e dispositivos conectados.' },
      { name: 'Realidade Virtual e AR', description: 'Ambientes imersivos, gráficos 3D e simulação.' },
    ],
  },
  {
    name: 'Computação e Software',
    description: 'Ciência da computação aplicada, plataformas, dados e sistemas.',
    badgeClass:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
    subcategories: [
      { name: 'Sistemas Operacionais', description: 'Kernel, processos, memória, arquivos e interfaces.' },
      { name: 'Bancos de Dados', description: 'Relacionais, NoSQL, indexação e modelagem.' },
      { name: 'Desenvolvimento Web', description: 'Frontend, backend, acessibilidade e performance.' },
      { name: 'Engenharia de Software', description: 'Arquitetura, testes, versionamento e DevOps.' },
      { name: 'Computação em Nuvem', description: 'Contêineres, serviços distribuídos e escalabilidade.' },
      { name: 'Cibersegurança', description: 'Defesa de aplicações, vulnerabilidades e auditoria.' },
      { name: 'Jogos Digitais', description: 'Engines, física, shaders e design interativo.' },
    ],
  },
  {
    name: 'Ciência',
    description: 'Artigos científicos, referências, estudos e descobertas.',
    badgeClass:
      'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    subcategories: [
      { name: 'Física', description: 'Mecânica, eletromagnetismo, óptica e física moderna.' },
      { name: 'Química', description: 'Reações, materiais, compostos e bioquímica.' },
      { name: 'Biologia', description: 'Genética, ecologia, evolução e biodiversidade.' },
      { name: 'Medicina e Saúde', description: 'Pesquisa clínica, saúde pública e bem-estar.' },
      { name: 'Matemática', description: 'Álgebra, cálculo, lógica matemática e estatística.' },
      { name: 'Astronomia', description: 'Astrofísica, sistema solar, cosmologia e observação.' },
      { name: 'Ciências da Terra', description: 'Geologia, oceanografia, meteorologia e clima.' },
      { name: 'Psicologia', description: 'Cognição, comportamento humano e processos mentais.' },
      { name: 'Neurociência', description: 'Sistema nervoso, sinapses e neuroimagem.' },
      { name: 'Genética e Biotecnologia', description: 'DNA, genômica, edição gênica e bioengenharia.' },
      { name: 'Óptica e Fotônica', description: 'Luz, lasers, lentes e instrumentação óptica.' },
      { name: 'Ciência dos Materiais', description: 'Polímeros, ligas, cerâmicas e nanomateriais.' },
    ],
  },
  {
    name: 'Matemática e Dados',
    description: 'Métodos quantitativos, estatística, probabilidade e modelagem.',
    badgeClass:
      'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
    subcategories: [
      { name: 'Estatística', description: 'Inferência, testes de hipótese e análise descritiva.' },
      { name: 'Ciência de Dados', description: 'Exploração, visualização e pipelines analíticos.' },
      { name: 'Criptografia', description: 'Cifras, assinaturas digitais e segurança matemática.' },
      { name: 'Teoria dos Jogos', description: 'Estratégias, equilíbrios e tomada de decisão.' },
      { name: 'Probabilidade', description: 'Distribuições, processos estocásticos e risco.' },
      { name: 'Modelagem Numérica', description: 'Simulações, métodos numéricos e otimização.' },
    ],
  },
  {
    name: 'Astronáutica e Espaço',
    description: 'Exploração espacial, missões, satélites e veículos lançadores.',
    badgeClass:
      'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    subcategories: [
      { name: 'Missões Espaciais', description: 'Expedições tripuladas, robóticas e planetárias.' },
      { name: 'Satélites e Sondas', description: 'Telemetria, observação da Terra e sondas profundas.' },
      { name: 'Foguetes e Lançadores', description: 'Propulsão, estágios e sistemas reutilizáveis.' },
      { name: 'Estações Espaciais', description: 'Laboratórios orbitais e habitats espaciais.' },
      { name: 'Agências Espaciais', description: 'Programas espaciais nacionais e internacionais.' },
      { name: 'Astrobiologia', description: 'Busca por vida fora da Terra e exoplanetas habitáveis.' },
    ],
  },
  {
    name: 'Saúde e Bem-Estar',
    description: 'Práticas de saúde, nutrição, prevenção e cuidado clínico.',
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    subcategories: [
      { name: 'Nutrição', description: 'Alimentação equilibrada, vitaminas e dietética.' },
      { name: 'Saúde Mental', description: 'Prevenção, autocuidado, sono e bem-estar emocional.' },
      { name: 'Epidemiologia', description: 'Monitoramento de doenças, surtos e vacinação.' },
      { name: 'Farmacologia', description: 'Medicamentos, mecanismos de ação e segurança clínica.' },
      { name: 'Primeiros Socorros', description: 'Orientações básicas de emergência e prevenção.' },
      { name: 'Medicina Preventiva', description: 'Check-ups, hábitos saudáveis e rastreamento.' },
      { name: 'Odontologia', description: 'Saúde bucal, higiene e procedimentos preventivos.' },
    ],
  },
  {
    name: 'Natureza e Ecologia',
    description: 'Mundo natural, flora, fauna, biomas e preservação ambiental.',
    badgeClass:
      'bg-green-50 text-green-800 border-green-200 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30',
    subcategories: [
      { name: 'Botânica', description: 'Plantas, fungos, árvores e fisiologia vegetal.' },
      { name: 'Zoologia', description: 'Fauna, comportamento animal e taxonomia.' },
      { name: 'Ecossistemas', description: 'Florestas, recifes, savanas, desertos e zonas úmidas.' },
      { name: 'Conservação', description: 'Áreas protegidas, espécies ameaçadas e restauração.' },
      { name: 'Recursos Naturais', description: 'Água, solo, minerais e manejo sustentável.' },
      { name: 'Biodiversidade', description: 'Riqueza de espécies e equilíbrio ecológico.' },
      { name: 'Sustentabilidade', description: 'Economia circular, reciclagem e baixo impacto.' },
    ],
  },
  {
    name: 'Notícias',
    description: 'Eventos atuais, boletins e registros importados.',
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    subcategories: [
      { name: 'Brasil', description: 'Fatos e atualizações nacionais.' },
      { name: 'Mundo', description: 'Cobertura internacional e geopolítica.' },
      { name: 'Economia', description: 'Mercados, indicadores e notícias financeiras.' },
      { name: 'Ciência e Saúde', description: 'Descobertas recentes e boletins médicos.' },
      { name: 'Tecnologia e Inovação', description: 'Lançamentos, segurança e mercado digital.' },
      { name: 'Política', description: 'Decisões governamentais, eleições e legislação.' },
      { name: 'Cultura e Esportes', description: 'Estreias, campeonatos e eventos culturais.' },
      { name: 'Educação e Sociedade', description: 'Concursos, escolas, programas e impactos sociais.' },
      { name: 'Meio Ambiente e Clima', description: 'Previsões, desastres, preservação e energia.' },
    ],
  },
  {
    name: 'História',
    description: 'Eventos passados, linhas do tempo e biografias.',
    badgeClass:
      'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
    subcategories: [
      { name: 'História Antiga', description: 'Primeiras civilizações, antiguidade clássica e achados.' },
      { name: 'História Medieval', description: 'Idade Média, reinos, comércio e transformações.' },
      { name: 'História Moderna', description: 'Renascimento, navegações e revoluções modernas.' },
      { name: 'História Contemporânea', description: 'Séculos XX e XXI, conflitos e mundo atual.' },
      { name: 'História do Brasil', description: 'Períodos colonial, imperial e republicano.' },
      { name: 'Biografias', description: 'Trajetórias de figuras históricas e notáveis.' },
      { name: 'Arqueologia', description: 'Escavações, sítios históricos e cultura material.' },
      { name: 'História da Ciência', description: 'Evolução de teorias, invenções e métodos científicos.' },
      { name: 'História da Arte', description: 'Movimentos artísticos e transformações estéticas.' },
      { name: 'História Regional', description: 'Memórias locais, cidades e tradições regionais.' },
    ],
  },
  {
    name: 'Cultura',
    description: 'Artes, mídia, conceitos culturais e obras de referência.',
    badgeClass:
      'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/30',
    subcategories: [
      { name: 'Literatura', description: 'Livros, autores, gêneros e movimentos literários.' },
      { name: 'Cinema e TV', description: 'Filmes, séries, documentários e análise audiovisual.' },
      { name: 'Música', description: 'Álbuns, estilos musicais, compositores e história sonora.' },
      { name: 'Artes Visuais', description: 'Pintura, escultura, fotografia e design gráfico.' },
      { name: 'Jogos', description: 'Videogames, RPGs, mecânicas e design interativo.' },
      { name: 'Quadrinhos e Animação', description: 'HQs, mangás, animações e novelas gráficas.' },
      { name: 'Folclore e Tradições', description: 'Festas populares, costumes e patrimônio imaterial.' },
      { name: 'Cultura Pop', description: 'Fenômenos contemporâneos, tendências e referências.' },
      { name: 'Patrimônio Cultural', description: 'Monumentos, museus, bibliotecas e bens tombados.' },
    ],
  },
  {
    name: 'Artes e Design',
    description: 'Expressões artísticas, arquitetura, fotografia e design.',
    badgeClass:
      'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/30',
    subcategories: [
      { name: 'Arquitetura', description: 'Estilos arquitetônicos, edifícios e projeto espacial.' },
      { name: 'Design Gráfico', description: 'Tipografia, identidade visual, layout e ilustração.' },
      { name: 'Design de Produto', description: 'Ergonomia, prototipagem e objetos industriais.' },
      { name: 'Fotografia', description: 'Técnicas, câmeras, iluminação e história fotográfica.' },
      { name: 'Moda e Têxtil', description: 'Vestuário, tecidos, estilistas e história da moda.' },
      { name: 'Escultura e Cerâmica', description: 'Modelagem tridimensional, materiais e ateliês.' },
      { name: 'Teatro e Dança', description: 'Artes cênicas, dramaturgia e coreografia.' },
    ],
  },
  {
    name: 'Música e Áudio',
    description: 'Teoria musical, instrumentos, gêneros e produção sonora.',
    badgeClass:
      'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
    subcategories: [
      { name: 'Teoria Musical', description: 'Harmonia, ritmo, melodia e notação.' },
      { name: 'Instrumentos', description: 'Cordas, sopros, percussão e sintetizadores.' },
      { name: 'Produção Musical', description: 'Gravação, mixagem, masterização e estúdios.' },
      { name: 'Gêneros Musicais', description: 'Rock, MPB, jazz, clássico, eletrônico e outros.' },
      { name: 'História da Música', description: 'Épocas, movimentos e compositores marcantes.' },
      { name: 'Acústica e Áudio', description: 'Física do som, microfones e engenharia acústica.' },
    ],
  },
  {
    name: 'Cinema, Mídia e Entretenimento',
    description: 'Produção audiovisual, animação, podcasts e cultura de mídia.',
    badgeClass:
      'bg-pink-50 text-pink-800 border-pink-200 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/30',
    subcategories: [
      { name: 'Roteiro e Direção', description: 'Estrutura narrativa, fotografia e montagem.' },
      { name: 'Animação', description: '2D, 3D, stop-motion e estúdios de animação.' },
      { name: 'Documentários', description: 'Não ficção, reportagem audiovisual e memória.' },
      { name: 'Podcasts e Rádio', description: 'Programas em áudio, jornalismo sonoro e narrativa.' },
      { name: 'Streaming e TV', description: 'Emissoras, plataformas e formatos seriados.' },
      { name: 'Efeitos Visuais', description: 'CGI, composição digital e pós-produção.' },
    ],
  },
  {
    name: 'Esportes',
    description: 'Modalidades esportivas, competições, história e regras.',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    subcategories: [
      { name: 'Futebol', description: 'Clubes, seleções, campeonatos, tática e história.' },
      { name: 'Basquete', description: 'Ligas, fundamentos, atletas e competições.' },
      { name: 'Vôlei', description: 'Quadra, praia, regras e torneios internacionais.' },
      { name: 'Atletismo', description: 'Corridas, saltos, arremessos e recordes.' },
      { name: 'Esportes Olímpicos', description: 'Jogos Olímpicos, modalidades e medalhistas.' },
      { name: 'Artes Marciais', description: 'Modalidades de combate, técnica e filosofia.' },
      { name: 'Automobilismo', description: 'Fórmulas, rali, resistência e engenharia de pista.' },
      { name: 'Esportes Eletrônicos', description: 'Cenário competitivo, torneios e equipes de esports.' },
    ],
  },
  {
    name: 'Culinária e Gastronomia',
    description: 'Sabores regionais, receitas, técnicas e ingredientes.',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    subcategories: [
      { name: 'Culinária Brasileira', description: 'Pratos típicos de todas as regiões do Brasil.' },
      { name: 'Culinária Internacional', description: 'Tradições gastronômicas ao redor do mundo.' },
      { name: 'Confeitaria e Panificação', description: 'Pães, fermentação natural, doces e sobremesas.' },
      { name: 'Bebidas', description: 'Café, chás, sucos, fermentados e infusões.' },
      { name: 'Técnicas Culinárias', description: 'Cortes, cocção, conservação e métodos clássicos.' },
      { name: 'Ingredientes', description: 'Especiarias, grãos, frutas, hortaliças e origens.' },
    ],
  },
  {
    name: 'Comunidade',
    description: 'Discussões coletivas, projetos colaborativos e eventos.',
    badgeClass:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
    subcategories: [
      { name: 'Projetos Colaborativos', description: 'Iniciativas temáticas coordenadas por editores.' },
      { name: 'Discussões', description: 'Debates abertos, consensos e alinhamentos.' },
      { name: 'Eventos', description: 'Encontros, maratonas de edição e calendários.' },
      { name: 'Propostas', description: 'Sugestões de melhorias para o acervo e o sistema.' },
      { name: 'Colaboradores', description: 'Equipes temáticas e reconhecimento de contribuições.' },
      { name: 'Tutoria', description: 'Apoio a novos editores e revisores em formação.' },
      { name: 'Concursos e Desafios', description: 'Atividades temáticas e metas da comunidade.' },
      { name: 'Notas da Versão', description: 'Novidades e atualizações publicadas na Wiki.' },
    ],
  },
  {
    name: 'Sociedade',
    description: 'Temas sociais, direito, educação, meio ambiente e vida pública.',
    badgeClass:
      'bg-lime-50 text-lime-800 border-lime-200 dark:bg-lime-500/15 dark:text-lime-300 dark:border-lime-500/30',
    subcategories: [
      { name: 'Direito e Legislação', description: 'Leis, direitos civis, LGPD e jurisprudência.' },
      { name: 'Educação', description: 'Ensino, metodologias, escolas e universidades.' },
      { name: 'Política Pública', description: 'Programas estatais, cidadania e serviços públicos.' },
      { name: 'Sociologia', description: 'Estruturas sociais, comportamento coletivo e cultura.' },
      { name: 'Meio Ambiente', description: 'Sustentabilidade, conservação e políticas ambientais.' },
      { name: 'Direitos Humanos', description: 'Convenções, igualdade e garantias fundamentais.' },
      { name: 'Urbanismo e Moradia', description: 'Planejamento urbano, habitação e espaços públicos.' },
      { name: 'Saúde Pública', description: 'Sistemas de saúde, saneamento e acesso universal.' },
      { name: 'Cidadania', description: 'Participação social, voto e organizações civis.' },
    ],
  },
  {
    name: 'Segurança e Defesa',
    description: 'Defesa civil, segurança pública, estratégia e proteção digital.',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    subcategories: [
      { name: 'Defesa Civil', description: 'Prevenção de riscos, resgate e resposta a desastres.' },
      { name: 'Segurança Pública', description: 'Políticas de prevenção, justiça e ordem urbana.' },
      { name: 'Forças Armadas', description: 'Organização militar, história e cooperação.' },
      { name: 'Ciberdefesa', description: 'Infraestruturas críticas e resposta a incidentes.' },
      { name: 'Tratados e Estratégia', description: 'Acordos internacionais, diplomacia e defesa.' },
      { name: 'Proteção de Dados', description: 'Privacidade institucional, compliance e normas.' },
    ],
  },
  {
    name: 'Economia',
    description: 'Finanças, mercados, trabalho, comércio e desenvolvimento.',
    badgeClass:
      'bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-500/15 dark:text-yellow-300 dark:border-yellow-500/30',
    subcategories: [
      { name: 'Macroeconomia', description: 'Inflação, juros, câmbio, PIB e política fiscal.' },
      { name: 'Finanças', description: 'Planejamento financeiro, bancos e investimentos.' },
      { name: 'Mercado de Trabalho', description: 'Emprego, profissões, renda e relações laborais.' },
      { name: 'Comércio', description: 'Comércio local, cadeias globais e logística.' },
      { name: 'Empresas', description: 'Histórico corporativo, setores e empreendedorismo.' },
      { name: 'Inovação e Startups', description: 'Ecossistemas de inovação e novos modelos.' },
      { name: 'Economia Digital', description: 'Plataformas, pagamentos e bens digitais.' },
      { name: 'Política Monetária', description: 'Bancos centrais, liquidez e metas econômicas.' },
      { name: 'Comércio Exterior', description: 'Exportações, tarifas, blocos e acordos comerciais.' },
    ],
  },
  {
    name: 'Energia e Indústria',
    description: 'Matriz energética, geração, manufatura e processos industriais.',
    badgeClass:
      'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
    subcategories: [
      { name: 'Energia Solar', description: 'Painéis fotovoltaicos, usinas e geração distribuída.' },
      { name: 'Energia Eólica', description: 'Turbinas, parques onshore/offshore e ventos.' },
      { name: 'Energia Nuclear', description: 'Fissão, fusão, segurança e reatores.' },
      { name: 'Hidrelétrica', description: 'Barragens, turbinas e geração hídrica.' },
      { name: 'Combustíveis e Petróleo', description: 'Gás, biocombustíveis, refino e transição.' },
      { name: 'Manufatura e Indústria', description: 'Produção em escala, qualidade e automação.' },
      { name: 'Mineração', description: 'Extração mineral, metalurgia e recuperação.' },
    ],
  },
  {
    name: 'Transporte e Mobilidade',
    description: 'Infraestrutura de deslocamento, logística e veículos.',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    subcategories: [
      { name: 'Aviação', description: 'Aeronaves, aeroportos, rotas e aviação civil.' },
      { name: 'Ferrovias', description: 'Trens, metrôs, linhas férreas e cargas.' },
      { name: 'Navegação Marítima', description: 'Navios, portos, canais e comércio oceânico.' },
      { name: 'Rodovias e Automóveis', description: 'Veículos terrestres, estradas e trânsito.' },
      { name: 'Transporte Público', description: 'Ônibus, BRT, VLT e mobilidade acessível.' },
      { name: 'Logística Urbana', description: 'Entregas, distribuição e planejamento viário.' },
    ],
  },
  {
    name: 'Agricultura e Campo',
    description: 'Produção rural, alimentos, manejo do solo e agronegócio.',
    badgeClass:
      'bg-lime-50 text-lime-800 border-lime-200 dark:bg-lime-500/15 dark:text-lime-300 dark:border-lime-500/30',
    subcategories: [
      { name: 'Agronomia', description: 'Cultivos, solos, irrigação e manejo agrícola.' },
      { name: 'Pecuária', description: 'Criação animal, pastagens e produção leiteira.' },
      { name: 'Silvicultura', description: 'Florestas plantadas, madeira e manejo florestal.' },
      { name: 'Agricultura Familiar', description: 'Cooperativas, feiras e produção local.' },
      { name: 'Segurança Alimentar', description: 'Abastecimento, nutrição e combate ao desperdício.' },
      { name: 'Tecnologia Rural', description: 'Sensores, drones, agricultura de precisão e máquinas.' },
    ],
  },
  {
    name: 'Geografia',
    description: 'Países, cidades, cartografia, biomas e população.',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    subcategories: [
      { name: 'Países e Territórios', description: 'Dados gerais, fronteiras e regiões geopolíticas.' },
      { name: 'Cidades', description: 'Centros urbanos, infraestrutura e história local.' },
      { name: 'Mapas e Cartografia', description: 'Sistemas de coordenadas, atlas e georreferenciamento.' },
      { name: 'Clima e Biomas', description: 'Ecossistemas, relevo, hidrografia e zonas climáticas.' },
      { name: 'Demografia', description: 'População, migrações e indicadores regionais.' },
      { name: 'Oceanos e Mares', description: 'Bacias oceânicas, correntes e costas marítimas.' },
      { name: 'Montanhas e Relevo', description: 'Cordilheiras, vales, planaltos e vulcões.' },
      { name: 'Fronteiras e Regiões', description: 'Divisões administrativas e zonas de integração.' },
      { name: 'Turismo e Patrimônio', description: 'Destinos naturais, históricos e culturais.' },
    ],
  },
  {
    name: 'Filosofia',
    description: 'Pensamento crítico, ética, lógica, ciência e grandes autores.',
    badgeClass:
      'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
    subcategories: [
      { name: 'Ética', description: 'Moral, responsabilidade, dilemas e filosofia prática.' },
      { name: 'Epistemologia', description: 'Teoria do conhecimento, método e justificação.' },
      { name: 'Lógica', description: 'Argumentação formal, falácias e inferência.' },
      { name: 'Metafísica', description: 'Natureza da realidade, tempo, mente e existência.' },
      { name: 'Pensadores', description: 'Correntes filosóficas e obras de referência.' },
      { name: 'Estética', description: 'Filosofia da arte, beleza e percepção.' },
      { name: 'Filosofia Política', description: 'Estado, justiça, liberdade e contrato social.' },
      { name: 'Filosofia da Ciência', description: 'Demarcação, paradigmas e explicação científica.' },
      { name: 'Filosofia da Mente', description: 'Consciência, linguagem mental e inteligência.' },
    ],
  },
  {
    name: 'Religião e Mitologia',
    description: 'Tradições espirituais, mitos clássicos, folclore e símbolos.',
    badgeClass:
      'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
    subcategories: [
      { name: 'Religiões Comparadas', description: 'Estudo histórico e cultural das tradições.' },
      { name: 'Mitologia Grega', description: 'Deuses, heróis, lendas e epopeias helênicas.' },
      { name: 'Mitologia Nórdica', description: 'Sagas, Eddas, divindades e cosmologia.' },
      { name: 'Mitologia Brasileira', description: 'Narrativas indígenas, regionais e lendas nacionais.' },
      { name: 'Folclore', description: 'Contos populares, seres lendários e celebrações.' },
      { name: 'Tradições e Ritos', description: 'Práticas cerimoniais, calendários e simbologia.' },
      { name: 'Textos Sagrados', description: 'Escrituras históricas, contexto e interpretação.' },
    ],
  },
  {
    name: 'Linguagem e Mídia',
    description: 'Linguística, jornalismo, comunicação digital e tradução.',
    badgeClass:
      'bg-pink-50 text-pink-800 border-pink-200 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/30',
    subcategories: [
      { name: 'Linguística', description: 'Gramática, semântica, idiomas e evolução das línguas.' },
      { name: 'Jornalismo', description: 'Prática jornalística, checagem e veículos de imprensa.' },
      { name: 'Comunicação Digital', description: 'Redes sociais, formatos multimídia e cibercultura.' },
      { name: 'Retórica', description: 'Análise do discurso, persuasão e estilo.' },
      { name: 'Tradução', description: 'Equivalência cultural, glossários e adaptação linguística.' },
      { name: 'Etimologia', description: 'Origem e transformação histórica das palavras.' },
      { name: 'Escrita Criativa', description: 'Técnicas de narrativa, edição e revisão textual.' },
      { name: 'Semiótica', description: 'Signos, códigos visuais e interpretação simbólica.' },
      { name: 'Acessibilidade Linguística', description: 'Linguagem simples, Libras e inclusão comunicacional.' },
    ],
  },
  {
    name: 'Engenharia',
    description: 'Aplicações práticas, projetos estruturais, sistemas e indústria.',
    badgeClass:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
    subcategories: [
      { name: 'Elétrica e Eletrônica', description: 'Circuitos, energia, telecomunicações e sensores.' },
      { name: 'Mecânica', description: 'Termodinâmica, máquinas, materiais e fabricação.' },
      { name: 'Civil', description: 'Estruturas, urbanismo, transporte e saneamento.' },
      { name: 'Aerospacial', description: 'Aviação, foguetes, satélites e propulsão.' },
      { name: 'Sistemas e Automação', description: 'Controle, robótica e engenharia de processos.' },
      { name: 'Engenharia Química', description: 'Reatores, separações e processos industriais.' },
      { name: 'Engenharia Biomédica', description: 'Próteses, equipamentos médicos e biossensores.' },
      { name: 'Engenharia de Produção', description: 'Operações, logística, qualidade e gestão industrial.' },
      { name: 'Engenharia Ambiental', description: 'Tratamento de resíduos, água e remediação.' },
    ],
  },
  {
    name: 'Cotidiano e Hobby',
    description: 'Interesses pessoais, viagens, artesanato, lazer e cultura prática.',
    badgeClass:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
    subcategories: [
      { name: 'Viagens e Turismo', description: 'Roteiros, dicas, museus e destinos culturais.' },
      { name: 'Colecionismo', description: 'Moedas, selos, miniaturas, edições raras e acervos.' },
      { name: 'DIY e Artesanato', description: 'Projetos manuais, marcenaria, costura e reparos.' },
      { name: 'Jardinagem', description: 'Cultivo doméstico, hortas, suculentas e paisagismo.' },
      { name: 'Astronomia Amadora', description: 'Telescópios, binóculos e observação do céu.' },
      { name: 'Leitura e Clubes', description: 'Recomendações, listas temáticas e resenhas.' },
    ],
  },
];

/** All built-in root categories (public + admin-exclusive). */
export const ALL_ROOT_WIKI_CATEGORY_PRESETS: WikiCategoryPreset[] = [
  ...WIKI_CATEGORY_PRESETS,
  ...EXTRA_ROOT_CATEGORY_PRESETS,
  ...EXTRA_ROOT_CATEGORY_PRESETS_2,
  ...EXTRA_ROOT_CATEGORY_PRESETS_3,
  ...ADMIN_ROOT_CATEGORY_PRESETS,
  ...ADMIN_EXTRA_ROOT_CATEGORY_PRESETS,
];

const ALL_LEVEL3_SUBCATEGORY_PRESETS: Record<
  string,
  Array<{ name: string; description: string }>
> = {
  ...LEVEL3_SUBCATEGORY_PRESETS,
  ...LEVEL3_SUBCATEGORY_PRESETS_2,
  ...LEVEL3_SUBCATEGORY_PRESETS_3,
  ...ADMIN_LEVEL3_SUBCATEGORY_PRESETS,
  ...ADMIN_EXTRA_LEVEL3_SUBCATEGORY_PRESETS,
};

/** Flattened list of all built-in root, 2nd-level (`Categoria/Sub`), and 3rd-level (`Categoria/Sub/Item`) presets. */
export const ALL_WIKI_CATEGORY_PRESETS: FlattenedWikiCategoryPreset[] =
  ALL_ROOT_WIKI_CATEGORY_PRESETS.flatMap((root) => {
    const isAdminOnly = Boolean(root.adminOnly);
    const out: FlattenedWikiCategoryPreset[] = [
      {
        name: root.name,
        parent: null,
        segment: root.name,
        description: root.description,
        badgeClass: root.badgeClass,
        adminOnly: isAdminOnly,
      },
    ];
    for (const sub of root.subcategories ?? []) {
      const subPath = `${root.name}/${sub.name}`;
      out.push({
        name: subPath,
        parent: root.name,
        segment: sub.name,
        description: sub.description,
        badgeClass: root.badgeClass,
        adminOnly: isAdminOnly,
      });
      const level3 = ALL_LEVEL3_SUBCATEGORY_PRESETS[subPath];
      if (level3) {
        for (const item of level3) {
          out.push({
            name: `${subPath}/${item.name}`,
            parent: subPath,
            segment: item.name,
            description: item.description,
            badgeClass: root.badgeClass,
            adminOnly: isAdminOnly,
          });
        }
      }
    }
    return out;
  });

export const ADMIN_ONLY_ROOT_NAMES_LOWER = new Set(
  ALL_ROOT_WIKI_CATEGORY_PRESETS.filter((preset) => preset.adminOnly).map((preset) =>
    preset.name.toLowerCase()
  )
);

export const ROOT_WIKI_CATEGORY_COUNT = ALL_ROOT_WIKI_CATEGORY_PRESETS.length;
export const SUB_WIKI_CATEGORY_COUNT =
  ALL_WIKI_CATEGORY_PRESETS.length - ROOT_WIKI_CATEGORY_COUNT;
export const PUBLIC_ROOT_WIKI_CATEGORY_COUNT = ALL_ROOT_WIKI_CATEGORY_PRESETS.filter(
  (r) => !r.adminOnly
).length;
export const ADMIN_ROOT_WIKI_CATEGORY_COUNT = ADMIN_ONLY_ROOT_NAMES_LOWER.size;
export const ADMIN_TOTAL_WIKI_CATEGORY_COUNT = ALL_WIKI_CATEGORY_PRESETS.filter(
  (p) => p.adminOnly
).length;
export const ADMIN_SUB_WIKI_CATEGORY_COUNT =
  ADMIN_TOTAL_WIKI_CATEGORY_COUNT - ADMIN_ROOT_WIKI_CATEGORY_COUNT;

const ROOT_PRESET_BY_LOWER = new Map(
  ALL_ROOT_WIKI_CATEGORY_PRESETS.map((preset) => [preset.name.toLowerCase(), preset])
);

const FLAT_PRESET_BY_LOWER = new Map(
  ALL_WIKI_CATEGORY_PRESETS.map((preset) => [preset.name.toLowerCase(), preset])
);

/** Returns true if a category or any parent prefix belongs to an admin-exclusive root. */
export function isAdminOnlyWikiCategory(categoryName: string): boolean {
  const clean = normalizeWikiCategoryName(categoryName).toLowerCase();
  if (!clean) return false;
  const root = clean.split('/')[0]?.trim();
  if (!root) return false;
  return ADMIN_ONLY_ROOT_NAMES_LOWER.has(root);
}

/** Filters out admin-exclusive categories when the user does not have Admin/Bureaucrat permissions. */
export function filterAllowedWikiCategories(
  items: string[],
  canManageAdmin: boolean
): string[] {
  const clean = sanitizeWikiCategories(items);
  if (canManageAdmin) return clean;
  return clean.filter((cat) => !isAdminOnlyWikiCategory(cat));
}

const CUSTOM_BADGE_CLASS =
  'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700';

/** Cleans a single category name to fit Firestore validation (<= 60 chars, no leading/trailing slashes). */
export function normalizeWikiCategoryName(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/\/{2,}/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .map((seg) => seg.trim())
    .filter(Boolean)
    .join('/')
    .slice(0, BLUEPRINT_LIMITS.tagItemMax);
}

/** Sanitizes a list of Wiki categories respecting Firestore limits (max 8, <= 60 chars each). */
export function sanitizeWikiCategories(items: string[]): string[] {
  const cleaned = items
    .map((item) => normalizeWikiCategoryName(item))
    .filter(Boolean);
  return sanitizeStringList(
    cleaned,
    BLUEPRINT_LIMITS.categoriesMax,
    BLUEPRINT_LIMITS.tagItemMax
  );
}

export function getWikiCategoryBadgeClass(categoryName: string): string {
  const lower = normalizeWikiCategoryName(categoryName).toLowerCase();
  const exact = FLAT_PRESET_BY_LOWER.get(lower);
  if (exact) return exact.badgeClass;
  const root = lower.split('/')[0]?.trim();
  if (root) {
    const rootPreset = ROOT_PRESET_BY_LOWER.get(root);
    if (rootPreset) return rootPreset.badgeClass;
  }
  return CUSTOM_BADGE_CLASS;
}

export function getWikiCategoryDescription(categoryName: string): string {
  const normalized = normalizeWikiCategoryName(categoryName);
  const exact = FLAT_PRESET_BY_LOWER.get(normalized.toLowerCase());
  if (exact) return exact.description;
  if (normalized.includes('/')) {
    const root = normalized.split('/')[0]?.trim();
    const rootPreset = root ? ROOT_PRESET_BY_LOWER.get(root.toLowerCase()) : undefined;
    if (rootPreset) {
      return `Subcategoria personalizada dentro de ${rootPreset.name}.`;
    }
    return 'Subcategoria personalizada criada pela comunidade.';
  }
  return 'Categoria personalizada criada pela comunidade.';
}

export function isWikiCategoryPreset(categoryName: string): boolean {
  return FLAT_PRESET_BY_LOWER.has(normalizeWikiCategoryName(categoryName).toLowerCase());
}

export interface WikiCategoryOption {
  name: string;
  parent: string | null;
  segment: string;
  count: number;
  totalCount: number;
  description: string;
  isPreset: boolean;
  adminOnly: boolean;
  pages: WikiPage[];
}

/**
 * Collects all categories & subcategories from pages (plus built-in presets when `includeEmptyPresets` is true),
 * sorted alphabetically in pt-BR with live direct & cumulative counts.
 * Admin-exclusive categories are excluded unless `includeAdmin` is true.
 */
export function collectWikiCategories(
  pages: WikiPage[],
  includeEmptyPresets = true,
  includeAdmin = false
): WikiCategoryOption[] {
  const map = new Map<
    string,
    {
      display: string;
      directPages: WikiPage[];
      directIds: Set<string>;
      totalIds: Set<string>;
    }
  >();

  const ensureEntry = (catName: string) => {
    const normalized = normalizeWikiCategoryName(catName);
    if (!normalized) return null;
    if (!includeAdmin && isAdminOnlyWikiCategory(normalized)) return null;
    const lower = normalized.toLowerCase();
    let entry = map.get(lower);
    if (!entry) {
      const preset = FLAT_PRESET_BY_LOWER.get(lower);
      entry = {
        display: preset?.name ?? normalized,
        directPages: [],
        directIds: new Set(),
        totalIds: new Set(),
      };
      map.set(lower, entry);
    }
    return entry;
  };

  if (includeEmptyPresets) {
    for (const preset of ALL_WIKI_CATEGORY_PRESETS) {
      if (!includeAdmin && preset.adminOnly) continue;
      ensureEntry(preset.name);
    }
  }

  for (const page of pages) {
    const seenDirect = new Set<string>();
    for (const rawCat of page.categories) {
      const cat = normalizeWikiCategoryName(rawCat);
      if (!cat) continue;
      if (!includeAdmin && isAdminOnlyWikiCategory(cat)) continue;
      const lower = cat.toLowerCase();
      if (!seenDirect.has(lower)) {
        seenDirect.add(lower);
        const directEntry = ensureEntry(cat);
        if (directEntry && !directEntry.directIds.has(page.id)) {
          directEntry.directIds.add(page.id);
          directEntry.directPages.push(page);
          directEntry.totalIds.add(page.id);
        }
      }

      // Accumulate into all parent prefixes so root categories display total article counts
      const parts = cat.split('/');
      let prefix = '';
      for (let i = 0; i < parts.length - 1; i++) {
        prefix = prefix ? `${prefix}/${parts[i]}` : parts[i];
        const parentEntry = ensureEntry(prefix);
        if (parentEntry) {
          parentEntry.totalIds.add(page.id);
        }
      }
    }
  }

  return Array.from(map.entries())
    .map(([lower, value]) => {
      const parts = value.display.split('/');
      const segment = parts[parts.length - 1] ?? value.display;
      const parent = parts.length > 1 ? parts.slice(0, -1).join('/') : null;
      return {
        name: value.display,
        parent,
        segment,
        count: value.directIds.size,
        totalCount: value.totalIds.size,
        description: getWikiCategoryDescription(value.display),
        isPreset: FLAT_PRESET_BY_LOWER.has(lower),
        adminOnly: isAdminOnlyWikiCategory(value.display),
        pages: value.directPages,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export interface WikiCategoryTreeNode {
  name: string;
  segment: string;
  directCount: number;
  totalCount: number;
  description: string;
  badgeClass: string;
  isPreset: boolean;
  adminOnly: boolean;
  children: WikiCategoryTreeNode[];
}

/**
 * Builds a recursive OS-folder tree of Wiki categories & subcategories (built-in + custom).
 * Admin-exclusive categories are excluded unless `includeAdmin` is true.
 */
export function buildWikiCategoryTree(
  pages: WikiPage[],
  includeEmptyPresets = true,
  includeAdmin = false
): WikiCategoryTreeNode[] {
  interface MutableNode {
    name: string;
    segment: string;
    directIds: Set<string>;
    totalIds: Set<string>;
    children: Map<string, MutableNode>;
  }

  const roots = new Map<string, MutableNode>();

  const ensurePath = (rawPath: string): MutableNode | null => {
    const clean = normalizeWikiCategoryName(rawPath);
    if (!clean) return null;
    const parts = clean.split('/');
    let level = roots;
    let accum = '';
    let current: MutableNode | null = null;
    for (const part of parts) {
      accum = accum ? `${accum}/${part}` : part;
      const key = part.toLowerCase();
      let node = level.get(key);
      if (!node) {
        const preset = FLAT_PRESET_BY_LOWER.get(accum.toLowerCase());
        const canonicalName = preset?.name ?? accum;
        const canonicalSeg = preset?.segment ?? part;
        node = {
          name: canonicalName,
          segment: canonicalSeg,
          directIds: new Set(),
          totalIds: new Set(),
          children: new Map(),
        };
        level.set(key, node);
      }
      current = node;
      level = node.children;
    }
    return current;
  };

  if (includeEmptyPresets) {
    for (const preset of ALL_WIKI_CATEGORY_PRESETS) {
      if (!includeAdmin && preset.adminOnly) continue;
      ensurePath(preset.name);
    }
  }

  for (const page of pages) {
    for (const rawCat of page.categories) {
      const clean = normalizeWikiCategoryName(rawCat);
      if (!clean) continue;
      if (!includeAdmin && isAdminOnlyWikiCategory(clean)) continue;
      const parts = clean.split('/');
      let level = roots;
      let accum = '';
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        accum = accum ? `${accum}/${part}` : part;
        const key = part.toLowerCase();
        let node = level.get(key);
        if (!node) {
          const preset = FLAT_PRESET_BY_LOWER.get(accum.toLowerCase());
          node = {
            name: preset?.name ?? accum,
            segment: preset?.segment ?? part,
            directIds: new Set(),
            totalIds: new Set(),
            children: new Map(),
          };
          level.set(key, node);
        }
        node.totalIds.add(page.id);
        if (i === parts.length - 1) {
          node.directIds.add(page.id);
        }
        level = node.children;
      }
    }
  }

  const freeze = (map: Map<string, MutableNode>): WikiCategoryTreeNode[] =>
    Array.from(map.values())
      .map((node) => ({
        name: node.name,
        segment: node.segment,
        directCount: node.directIds.size,
        totalCount: node.totalIds.size,
        description: getWikiCategoryDescription(node.name),
        badgeClass: getWikiCategoryBadgeClass(node.name),
        isPreset: isWikiCategoryPreset(node.name),
        adminOnly: isAdminOnlyWikiCategory(node.name),
        children: freeze(node.children),
      }))
      .sort((a, b) => a.segment.localeCompare(b.segment, 'pt-BR'));

  return freeze(roots);
}

/** Returns pages that have no categories assigned. */
export function getUncategorizedPages(pages: WikiPage[]): WikiPage[] {
  return pages.filter(
    (p) => !Array.isArray(p.categories) || p.categories.every((c) => !c.trim())
  );
}

/**
 * Resolves a human-friendly Wiki Explorer category folder path.
 */
export function getWikiCategoryExplorerPath(categoryName: string): string {
  const clean = normalizeWikiCategoryName(categoryName);
  if (!clean) return 'indice/categorias';
  return `indice/categorias/${encodeURIComponent(clean)}`;
}

/**
 * Builds an OS-like hierarchical folder structure from category names using `/` as separator.
 * When `includePresets` is true, built-in root categories and subcategories are included even if empty.
 * Admin-exclusive categories are excluded unless `includeAdmin` is true.
 */
export interface CategoryFolderListing {
  subfolders: Array<{
    segment: string;
    fullPrefix: string;
    directCount: number;
    totalCount: number;
    subfolderCount: number;
    isPreset: boolean;
    adminOnly: boolean;
    description: string;
  }>;
  pages: WikiPage[];
}

export function getCategoryFolderListing(
  pages: WikiPage[],
  prefix: string | null,
  includePresets = true,
  includeAdmin = false
): CategoryFolderListing {
  const normalizedPrefix = prefix ? normalizeWikiCategoryName(prefix) : '';
  const prefixLower = normalizedPrefix.toLowerCase();

  const subfolderMap = new Map<
    string,
    {
      segment: string;
      fullPrefix: string;
      directIds: Set<string>;
      totalIds: Set<string>;
      childFolders: Set<string>;
    }
  >();
  const directPagesMap = new Map<string, WikiPage>();

  const registerCategoryPath = (cat: string, pageId: string | null) => {
    const catLower = cat.toLowerCase();

    if (!prefixLower) {
      const parts = cat.split('/');
      const firstSeg = parts[0]?.trim();
      if (!firstSeg) return;
      const segLower = firstSeg.toLowerCase();
      const preset = ROOT_PRESET_BY_LOWER.get(segLower);
      let entry = subfolderMap.get(segLower);
      if (!entry) {
        entry = {
          segment: preset?.name ?? firstSeg,
          fullPrefix: preset?.name ?? firstSeg,
          directIds: new Set(),
          totalIds: new Set(),
          childFolders: new Set(),
        };
        subfolderMap.set(segLower, entry);
      }
      if (pageId) {
        entry.totalIds.add(pageId);
        if (parts.length === 1) {
          entry.directIds.add(pageId);
        }
      }
      if (parts.length > 1 && parts[1]?.trim()) {
        entry.childFolders.add(parts[1].trim().toLowerCase());
      }
      return;
    }

    if (catLower === prefixLower) {
      if (pageId) {
        const pageObj = pages.find((p) => p.id === pageId);
        if (pageObj) directPagesMap.set(pageObj.id, pageObj);
      }
      return;
    }

    if (catLower.startsWith(`${prefixLower}/`)) {
      const rest = cat.slice(normalizedPrefix.length + 1);
      const restParts = rest.split('/');
      const nextSeg = restParts[0]?.trim();
      if (!nextSeg) return;
      const candidateFull = `${normalizedPrefix}/${nextSeg}`;
      const preset = FLAT_PRESET_BY_LOWER.get(candidateFull.toLowerCase());
      const fullPrefix = preset?.name ?? candidateFull;
      const segment = preset?.segment ?? nextSeg;
      const segLower = nextSeg.toLowerCase();
      let entry = subfolderMap.get(segLower);
      if (!entry) {
        entry = {
          segment,
          fullPrefix,
          directIds: new Set(),
          totalIds: new Set(),
          childFolders: new Set(),
        };
        subfolderMap.set(segLower, entry);
      }
      if (pageId) {
        entry.totalIds.add(pageId);
        if (restParts.length === 1) {
          entry.directIds.add(pageId);
        }
      }
      if (restParts.length > 1 && restParts[1]?.trim()) {
        entry.childFolders.add(restParts[1].trim().toLowerCase());
      }
    }
  };

  if (includePresets) {
    for (const preset of ALL_WIKI_CATEGORY_PRESETS) {
      if (!includeAdmin && preset.adminOnly) continue;
      registerCategoryPath(preset.name, null);
    }
  }

  for (const page of pages) {
    for (const rawCat of page.categories) {
      const cat = normalizeWikiCategoryName(rawCat);
      if (!cat) continue;
      if (!includeAdmin && isAdminOnlyWikiCategory(cat)) continue;
      registerCategoryPath(cat, page.id);
    }
  }

  const subfolders = Array.from(subfolderMap.values())
    .map((e) => ({
      segment: e.segment,
      fullPrefix: e.fullPrefix,
      directCount: e.directIds.size,
      totalCount: e.totalIds.size,
      subfolderCount: e.childFolders.size,
      isPreset: isWikiCategoryPreset(e.fullPrefix),
      adminOnly: isAdminOnlyWikiCategory(e.fullPrefix),
      description: getWikiCategoryDescription(e.fullPrefix),
    }))
    .sort((a, b) => a.segment.localeCompare(b.segment, 'pt-BR'));

  const directPages = Array.from(directPagesMap.values()).sort((a, b) =>
    a.title.localeCompare(b.title, 'pt-BR')
  );

  return { subfolders, pages: directPages };
}
