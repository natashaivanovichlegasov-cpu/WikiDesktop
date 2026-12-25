export type RepoGroup =
  | 'core'
  | 'brasil'
  | 'portugal_espanha'
  | 'latam'
  | 'norteamerica'
  | 'europa'
  | 'saude_ciencia'
  | 'global';

export type AcademicDocType =
  | 'artigo'
  | 'preprint'
  | 'tese'
  | 'dataset'
  | 'livro'
  | 'relatorio';

export type SearchField = 'all' | 'title' | 'author' | 'abstract';
export type LangFilter = 'all' | 'pt' | 'en' | 'es';
export type DocTypeFilter = 'all' | AcademicDocType;
export type SortMode = 'relevance' | 'year_desc' | 'year_asc' | 'title' | 'citations';

export interface RepoSourceConfig {
  id: string;
  name: string;
  shortName: string;
  area: string;
  country: string;
  defaultDocType: AcademicDocType;
  groups: RepoGroup[];
  description: string;
  siteUrl: string;
}

export interface AcademicPaperItem {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  publishedDate: string | null;
  abstract: string;
  doi: string;
  venue: string;
  repoId: string;
  repoName: string;
  area: string;
  docType: AcademicDocType;
  language: string;
  openAccess: boolean;
  citationCount: number;
  landingUrl: string;
  pdfUrl: string;
  subjects: string[];
}

export interface ParsedScholarQuery {
  raw: string;
  upstreamQuery: string;
  allTerms: string[];
  exactPhrases: string[];
  anyTerms: string[];
  excludedTerms: string[];
  authorFilter: string[];
  titleFilter: string[];
  sourceFilter: string[];
}

export interface RepoSearchResponse {
  query: string;
  effectiveQuery: string;
  group: string;
  fetchedAt: string;
  cached: boolean;
  total: number;
  activeRepos: number;
  targetedRepos: number;
  failedRepos: string[];
  items: AcademicPaperItem[];
  appliedOperators: {
    exactPhrases: string[];
    anyTerms: string[];
    excludedTerms: string[];
    authorFilter: string[];
    titleFilter: string[];
    sourceFilter: string[];
  };
}

export const REPO_GROUP_IDS: RepoGroup[] = [
  'core',
  'brasil',
  'portugal_espanha',
  'latam',
  'norteamerica',
  'europa',
  'saude_ciencia',
  'global',
];

// Strict static allowlist of 55 verified HTTP 200 live open scientific repositories (zero API keys, zero SSRF)
export const REPO_SOURCES: RepoSourceConfig[] = [
  // ---- Core / Principais (14 rápidos) ----
  {
    id: 'crossref',
    name: 'Crossref',
    shortName: 'Crossref',
    area: 'Multidisciplinar',
    country: 'Global',
    defaultDocType: 'artigo',
    groups: ['core', 'global'],
    description: 'Registro oficial de DOIs para artigos, periódicos, livros e anais.',
    siteUrl: 'https://www.crossref.org',
  },
  {
    id: 'arxiv',
    name: 'arXiv',
    shortName: 'arXiv',
    area: 'Física & Computação',
    country: 'EUA',
    defaultDocType: 'preprint',
    groups: ['core', 'norteamerica', 'saude_ciencia'],
    description: 'Preprints abertos de Física, Matemática, IA, Estatística e Computação.',
    siteUrl: 'https://arxiv.org',
  },
  {
    id: 'europepmc',
    name: 'Europe PMC',
    shortName: 'Europe PMC',
    area: 'Biomedicina',
    country: 'Europa',
    defaultDocType: 'artigo',
    groups: ['core', 'europa', 'saude_ciencia'],
    description: 'Literatura biomédica e ciências da vida com textos completos abertos.',
    siteUrl: 'https://europepmc.org',
  },
  {
    id: 'doaj',
    name: 'DOAJ',
    shortName: 'DOAJ',
    area: 'Multidisciplinar',
    country: 'Global',
    defaultDocType: 'artigo',
    groups: ['core', 'europa', 'global'],
    description: 'Diretório mundial de periódicos científicos de acesso aberto.',
    siteUrl: 'https://doaj.org',
  },
  {
    id: 'zenodo',
    name: 'Zenodo (CERN)',
    shortName: 'Zenodo',
    area: 'Ciência Aberta',
    country: 'Suíça',
    defaultDocType: 'dataset',
    groups: ['core', 'europa', 'saude_ciencia'],
    description: 'Artigos, relatórios, softwares e conjuntos de dados científicos do CERN.',
    siteUrl: 'https://zenodo.org',
  },
  {
    id: 'plos',
    name: 'PLOS',
    shortName: 'PLOS',
    area: 'Biologia & Saúde',
    country: 'EUA',
    defaultDocType: 'artigo',
    groups: ['core', 'saude_ciencia'],
    description: 'Publicações revisadas por pares em Biologia, Medicina e Sustentabilidade.',
    siteUrl: 'https://plos.org',
  },
  {
    id: 'hal',
    name: 'HAL Archives',
    shortName: 'HAL',
    area: 'Multidisciplinar',
    country: 'França',
    defaultDocType: 'preprint',
    groups: ['core', 'europa'],
    description: 'Arquivo científico aberto multidisciplinar (França / Europa).',
    siteUrl: 'https://hal.science',
  },
  {
    id: 'datacite',
    name: 'DataCite',
    shortName: 'DataCite',
    area: 'Dados Científicos',
    country: 'Global',
    defaultDocType: 'dataset',
    groups: ['core', 'saude_ciencia', 'global'],
    description: 'Metadados e DOIs de datasets, pesquisas, pré-impressões e softwares.',
    siteUrl: 'https://datacite.org',
  },
  {
    id: 'pubmed',
    name: 'PubMed (NCBI)',
    shortName: 'PubMed',
    area: 'Medicina & Saúde',
    country: 'EUA',
    defaultDocType: 'artigo',
    groups: ['core', 'norteamerica', 'saude_ciencia'],
    description: 'Base clínica e biomédica da Biblioteca Nacional de Medicina (EUA).',
    siteUrl: 'https://pubmed.ncbi.nlm.nih.gov',
  },
  {
    id: 'openaire',
    name: 'OpenAIRE',
    shortName: 'OpenAIRE',
    area: 'Multidisciplinar',
    country: 'Europa',
    defaultDocType: 'artigo',
    groups: ['core', 'europa', 'global'],
    description: 'Grafo europeu de publicações e projetos científicos de acesso aberto.',
    siteUrl: 'https://www.openaire.eu',
  },
  {
    id: 'eric',
    name: 'ERIC',
    shortName: 'ERIC',
    area: 'Educação',
    country: 'EUA',
    defaultDocType: 'artigo',
    groups: ['core', 'norteamerica'],
    description: 'Artigos, relatórios e pesquisas em Educação e Ciências Sociais.',
    siteUrl: 'https://eric.ed.gov',
  },
  {
    id: 'inspire',
    name: 'INSPIRE-HEP',
    shortName: 'INSPIRE',
    area: 'Física Teórica',
    country: 'Suíça / EUA',
    defaultDocType: 'preprint',
    groups: ['core', 'europa', 'saude_ciencia'],
    description: 'Repositório de Física de Altas Energias, Partículas e Cosmologia.',
    siteUrl: 'https://inspirehep.net',
  },
  {
    id: 'nasa',
    name: 'NASA NTRS',
    shortName: 'NASA NTRS',
    area: 'Astronomia & Espaço',
    country: 'EUA',
    defaultDocType: 'relatorio',
    groups: ['core', 'norteamerica', 'saude_ciencia'],
    description: 'Relatórios técnicos, artigos e pesquisas aeroespaciais da NASA.',
    siteUrl: 'https://ntrs.nasa.gov',
  },
  {
    id: 'worldbank',
    name: 'World Bank',
    shortName: 'Banco Mundial',
    area: 'Economia',
    country: 'Global',
    defaultDocType: 'relatorio',
    groups: ['core', 'global'],
    description: 'Estudos, artigos e relatórios sobre economia e desenvolvimento global.',
    siteUrl: 'https://openknowledge.worldbank.org',
  },

  // ---- Batch A: APIs Globais, Saúde, Ciência, Livros & Teses (18 novos) ----
  {
    id: 'bdtd',
    name: 'BDTD (IBICT)',
    shortName: 'BDTD',
    area: 'Teses & Dissertações',
    country: 'Brasil',
    defaultDocType: 'tese',
    groups: ['brasil', 'latam'],
    description: 'Biblioteca Digital Brasileira de Teses e Dissertações (IBICT).',
    siteUrl: 'https://bdtd.ibict.br',
  },
  {
    id: 'clinicaltrials',
    name: 'ClinicalTrials.gov',
    shortName: 'ClinicalTrials',
    area: 'Ensaios Clínicos',
    country: 'EUA',
    defaultDocType: 'relatorio',
    groups: ['norteamerica', 'saude_ciencia'],
    description: 'Registro oficial de estudos e ensaios clínicos biomédicos.',
    siteUrl: 'https://clinicaltrials.gov',
  },
  {
    id: 'pmc',
    name: 'PubMed Central (PMC)',
    shortName: 'PMC',
    area: 'Medicina & Saúde',
    country: 'EUA',
    defaultDocType: 'artigo',
    groups: ['norteamerica', 'saude_ciencia'],
    description: 'Arquivo de texto completo em acesso aberto da NLM/NIH.',
    siteUrl: 'https://pmc.ncbi.nlm.nih.gov',
  },
  {
    id: 'ncbibooks',
    name: 'NCBI Bookshelf',
    shortName: 'NCBI Books',
    area: 'Livros & Saúde',
    country: 'EUA',
    defaultDocType: 'livro',
    groups: ['norteamerica', 'saude_ciencia'],
    description: 'Livros, manuais e relatórios biomédicos em acesso aberto.',
    siteUrl: 'https://www.ncbi.nlm.nih.gov/books/',
  },
  {
    id: 'gbif',
    name: 'GBIF Literature',
    shortName: 'GBIF',
    area: 'Biodiversidade',
    country: 'Global',
    defaultDocType: 'artigo',
    groups: ['saude_ciencia', 'global'],
    description: 'Publicações científicas ligadas a dados globais de biodiversidade.',
    siteUrl: 'https://www.gbif.org',
  },
  {
    id: 'chembl',
    name: 'ChEMBL (EBI)',
    shortName: 'ChEMBL',
    area: 'Química & Fármacos',
    country: 'Europa',
    defaultDocType: 'artigo',
    groups: ['europa', 'saude_ciencia'],
    description: 'Literatura e moléculas bioativas da EMBL-EBI.',
    siteUrl: 'https://www.ebi.ac.uk/chembl/',
  },
  {
    id: 'biostudies',
    name: 'BioStudies (EBI)',
    shortName: 'BioStudies',
    area: 'Biologia & Dados',
    country: 'Europa',
    defaultDocType: 'dataset',
    groups: ['europa', 'saude_ciencia'],
    description: 'Conjuntos de dados e suplementos de estudos biológicos da EMBL-EBI.',
    siteUrl: 'https://www.ebi.ac.uk/biostudies/',
  },
  {
    id: 'elife',
    name: 'eLife Sciences',
    shortName: 'eLife',
    area: 'Biologia & Medicina',
    country: 'Reino Unido',
    defaultDocType: 'artigo',
    groups: ['europa', 'saude_ciencia'],
    description: 'Periódico científico aberto de biologia e ciências biomédicas.',
    siteUrl: 'https://elifesciences.org',
  },
  {
    id: 'dryad',
    name: 'Dryad Digital Repository',
    shortName: 'Dryad',
    area: 'Dados Científicos',
    country: 'EUA / Global',
    defaultDocType: 'dataset',
    groups: ['norteamerica', 'saude_ciencia', 'global'],
    description: 'Repositório curado de datasets abertos ligados a artigos revisados.',
    siteUrl: 'https://datadryad.org',
  },
  {
    id: 'cernopendata',
    name: 'CERN Open Data',
    shortName: 'CERN Data',
    area: 'Física de Partículas',
    country: 'Suíça',
    defaultDocType: 'dataset',
    groups: ['europa', 'saude_ciencia'],
    description: 'Dados abertos e softwares dos experimentos do CERN/LHC.',
    siteUrl: 'https://opendata.cern.ch',
  },
  {
    id: 'usgs',
    name: 'USGS Publications',
    shortName: 'USGS',
    area: 'Geociências & Clima',
    country: 'EUA',
    defaultDocType: 'relatorio',
    groups: ['norteamerica', 'saude_ciencia'],
    description: 'Artigos e mapas do Serviço Geológico dos Estados Unidos.',
    siteUrl: 'https://pubs.er.usgs.gov',
  },
  {
    id: 'osti',
    name: 'OSTI.gov (DOE)',
    shortName: 'OSTI',
    area: 'Energia & Física',
    country: 'EUA',
    defaultDocType: 'relatorio',
    groups: ['norteamerica', 'saude_ciencia'],
    description: 'Pesquisas em energia, física e tecnologia do DOE (EUA).',
    siteUrl: 'https://www.osti.gov',
  },
  {
    id: 'medlineplus',
    name: 'MedlinePlus (NLM)',
    shortName: 'MedlinePlus',
    area: 'Saúde Pública',
    country: 'EUA',
    defaultDocType: 'relatorio',
    groups: ['norteamerica', 'saude_ciencia'],
    description: 'Tópicos clínicos e guias de saúde da NLM.',
    siteUrl: 'https://medlineplus.gov',
  },
  {
    id: 'cinii',
    name: 'CiNii Research',
    shortName: 'CiNii',
    area: 'Multidisciplinar',
    country: 'Japão',
    defaultDocType: 'artigo',
    groups: ['global'],
    description: 'Base acadêmica nacional do Japão (NII).',
    siteUrl: 'https://cir.nii.ac.jp',
  },
  {
    id: 'caltechdata',
    name: 'CaltechDATA',
    shortName: 'CaltechDATA',
    area: 'Dados & Engenharia',
    country: 'EUA',
    defaultDocType: 'dataset',
    groups: ['norteamerica', 'saude_ciencia'],
    description: 'Repositório institucional de dados e softwares do Caltech.',
    siteUrl: 'https://data.caltech.edu',
  },
  {
    id: 'crossrefbooks',
    name: 'Crossref Books',
    shortName: 'Crossref Livros',
    area: 'Livros Acadêmicos',
    country: 'Global',
    defaultDocType: 'livro',
    groups: ['global'],
    description: 'Catálogo mundial de livros e monografias registrados com DOI.',
    siteUrl: 'https://www.crossref.org',
  },
  {
    id: 'nber',
    name: 'NBER Working Papers',
    shortName: 'NBER',
    area: 'Economia',
    country: 'EUA',
    defaultDocType: 'preprint',
    groups: ['norteamerica', 'global'],
    description: 'Working papers de economia do National Bureau of Economic Research.',
    siteUrl: 'https://www.nber.org',
  },
  {
    id: 'undl',
    name: 'UN Digital Library',
    shortName: 'ONU',
    area: 'Relações Internacionais',
    country: 'Global',
    defaultDocType: 'relatorio',
    groups: ['global'],
    description: 'Documentos, resoluções e relatórios oficiais das Nações Unidas.',
    siteUrl: 'https://digitallibrary.un.org',
  },

  // ---- Batch B: Repositórios Institucionais DSpace 7+ (11 novos) ----
  {
    id: 'ufmg',
    name: 'UFMG Repositório',
    shortName: 'UFMG',
    area: 'Multidisciplinar',
    country: 'Brasil',
    defaultDocType: 'tese',
    groups: ['brasil', 'latam'],
    description: 'Produção acadêmica, teses e dissertações da UFMG.',
    siteUrl: 'https://repositorio.ufmg.br',
  },
  {
    id: 'ufscar',
    name: 'UFSCar Repositório',
    shortName: 'UFSCar',
    area: 'Multidisciplinar',
    country: 'Brasil',
    defaultDocType: 'tese',
    groups: ['brasil', 'latam'],
    description: 'Repositório institucional da Universidade Federal de São Carlos.',
    siteUrl: 'https://repositorio.ufscar.br',
  },
  {
    id: 'ufv',
    name: 'UFV Locus',
    shortName: 'UFV',
    area: 'Agrárias & Ciências',
    country: 'Brasil',
    defaultDocType: 'tese',
    groups: ['brasil', 'latam'],
    description: 'Acervo aberto da Universidade Federal de Viçosa.',
    siteUrl: 'https://locus.ufv.br',
  },
  {
    id: 'unila',
    name: 'UNILA DSpace',
    shortName: 'UNILA',
    area: 'Integração Latino-Americana',
    country: 'Brasil',
    defaultDocType: 'tese',
    groups: ['brasil', 'latam'],
    description: 'Repositório institucional da UNILA (Foz do Iguaçu).',
    siteUrl: 'https://dspace.unila.edu.br',
  },
  {
    id: 'unesp',
    name: 'UNESP Repositório',
    shortName: 'UNESP',
    area: 'Multidisciplinar',
    country: 'Brasil',
    defaultDocType: 'tese',
    groups: ['brasil', 'latam'],
    description: 'Produção científica da Universidade Estadual Paulista.',
    siteUrl: 'https://repositorio.unesp.br',
  },
  {
    id: 'ulisboa',
    name: 'ULisboa Repositório',
    shortName: 'ULisboa',
    area: 'Multidisciplinar',
    country: 'Portugal',
    defaultDocType: 'tese',
    groups: ['portugal_espanha', 'europa'],
    description: 'Repositório aberto da Universidade de Lisboa.',
    siteUrl: 'https://repositorio.ulisboa.pt',
  },
  {
    id: 'upv',
    name: 'RiuNet (UPV)',
    shortName: 'UPV',
    area: 'Engenharia & Ciências',
    country: 'Espanha',
    defaultDocType: 'artigo',
    groups: ['portugal_espanha', 'europa'],
    description: 'Repositório da Universitat Politècnica de València.',
    siteUrl: 'https://riunet.upv.es',
  },
  {
    id: 'cepal',
    name: 'CEPAL (ONU)',
    shortName: 'CEPAL',
    area: 'Economia & LATAM',
    country: 'América Latina',
    defaultDocType: 'relatorio',
    groups: ['latam', 'global'],
    description: 'Publicações da Comissão Econômica para a América Latina e Caribe.',
    siteUrl: 'https://repositorio.cepal.org',
  },
  {
    id: 'conicet',
    name: 'CONICET Digital',
    shortName: 'CONICET',
    area: 'Multidisciplinar',
    country: 'Argentina',
    defaultDocType: 'artigo',
    groups: ['latam'],
    description: 'Repositório científico nacional do CONICET (Argentina).',
    siteUrl: 'https://ri.conicet.gov.ar',
  },
  {
    id: 'mitdspace',
    name: 'DSpace@MIT',
    shortName: 'MIT',
    area: 'Engenharia & Tecnologia',
    country: 'EUA',
    defaultDocType: 'tese',
    groups: ['norteamerica'],
    description: 'Teses, artigos e relatórios técnicos do MIT.',
    siteUrl: 'https://dspace.mit.edu',
  },
  {
    id: 'okrbank',
    name: 'Open Knowledge (World Bank)',
    shortName: 'OKR Bank',
    area: 'Economia & Políticas',
    country: 'Global',
    defaultDocType: 'relatorio',
    groups: ['global'],
    description: 'Repositório DSpace de conhecimento aberto do Banco Mundial.',
    siteUrl: 'https://openknowledge.worldbank.org',
  },

  // ---- Batch C: Redes de Dados Científicos Dataverse (12 novos) ----
  {
    id: 'redu',
    name: 'REDU (Unicamp)',
    shortName: 'REDU',
    area: 'Dados de Pesquisa',
    country: 'Brasil',
    defaultDocType: 'dataset',
    groups: ['brasil', 'latam'],
    description: 'Repositório de Dados de Pesquisa da Unicamp.',
    siteUrl: 'https://redu.unicamp.br',
  },
  {
    id: 'borealis',
    name: 'Borealis (Canadá)',
    shortName: 'Borealis',
    area: 'Dados de Pesquisa',
    country: 'Canadá',
    defaultDocType: 'dataset',
    groups: ['norteamerica'],
    description: 'Consórcio canadense de dados científicos Dataverse.',
    siteUrl: 'https://borealisdata.ca',
  },
  {
    id: 'dataversenl',
    name: 'DataverseNL',
    shortName: 'DataverseNL',
    area: 'Dados de Pesquisa',
    country: 'Países Baixos',
    defaultDocType: 'dataset',
    groups: ['europa'],
    description: 'Repositório nacional holandês de dados de pesquisa.',
    siteUrl: 'https://dataverse.nl',
  },
  {
    id: 'dataverseno',
    name: 'DataverseNO',
    shortName: 'DataverseNO',
    area: 'Dados de Pesquisa',
    country: 'Noruega',
    defaultDocType: 'dataset',
    groups: ['europa'],
    description: 'Repositório nacional norueguês de dados científicos.',
    siteUrl: 'https://dataverse.no',
  },
  {
    id: 'heidata',
    name: 'heiDATA (Heidelberg)',
    shortName: 'heiDATA',
    area: 'Dados de Pesquisa',
    country: 'Alemanha',
    defaultDocType: 'dataset',
    groups: ['europa'],
    description: 'Repositório institucional de dados da Univ. de Heidelberg.',
    siteUrl: 'https://heidata.uni-heidelberg.de',
  },
  {
    id: 'aussda',
    name: 'AUSSDA (Áustria)',
    shortName: 'AUSSDA',
    area: 'Ciências Sociais',
    country: 'Áustria',
    defaultDocType: 'dataset',
    groups: ['europa'],
    description: 'Arquivo austríaco de dados em ciências sociais.',
    siteUrl: 'https://data.aussda.at',
  },
  {
    id: 'unimi',
    name: 'Dataverse UniMi',
    shortName: 'UniMi',
    area: 'Dados de Pesquisa',
    country: 'Itália',
    defaultDocType: 'dataset',
    groups: ['europa'],
    description: 'Dados científicos da Universidade de Milão.',
    siteUrl: 'https://dataverse.unimi.it',
  },
  {
    id: 'qdr',
    name: 'QDR (Syracuse)',
    shortName: 'QDR',
    area: 'Pesquisa Qualitativa',
    country: 'EUA',
    defaultDocType: 'dataset',
    groups: ['norteamerica'],
    description: 'Repositório de dados qualitativos da Syracuse University.',
    siteUrl: 'https://data.qdr.syr.edu',
  },
  {
    id: 'asu',
    name: 'ASU Dataverse',
    shortName: 'ASU',
    area: 'Dados de Pesquisa',
    country: 'EUA',
    defaultDocType: 'dataset',
    groups: ['norteamerica'],
    description: 'Dados abertos da Arizona State University.',
    siteUrl: 'https://dataverse.asu.edu',
  },
  {
    id: 'fiu',
    name: 'FIU Dataverse',
    shortName: 'FIU',
    area: 'Dados de Pesquisa',
    country: 'EUA',
    defaultDocType: 'dataset',
    groups: ['norteamerica'],
    description: 'Dados de pesquisa da Florida International University.',
    siteUrl: 'https://dataverse.fiu.edu',
  },
  {
    id: 'udel',
    name: 'UDel Dataverse',
    shortName: 'UDel',
    area: 'Dados de Pesquisa',
    country: 'EUA',
    defaultDocType: 'dataset',
    groups: ['norteamerica'],
    description: 'Dados científicos da University of Delaware.',
    siteUrl: 'https://dataverse.udel.edu',
  },
  {
    id: 'uva',
    name: 'UVA LibraData',
    shortName: 'UVA',
    area: 'Dados de Pesquisa',
    country: 'EUA',
    defaultDocType: 'dataset',
    groups: ['norteamerica'],
    description: 'Dados abertos da University of Virginia.',
    siteUrl: 'https://dataverse.lib.virginia.edu',
  },
];

const REPO_MAP = new Map(REPO_SOURCES.map((r) => [r.id, r]));
const UA = 'WikiDesktop/1.0 (+https://wazzimagiygg.com)';
const REPO_TIMEOUT_MS = 7500;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CONCURRENCY = 14;
const repoCache = new Map<string, { createdAt: number; payload: Omit<RepoSearchResponse, 'cached' | 'appliedOperators'> }>();

function hashPaperKey(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 8);
}

function decodeEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  const stripped = decodeEntities(raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const finalStr = decodeEntities(stripped).replace(/\s+/g, ' ').trim();
  return finalStr.length > maxLen ? `${finalStr.slice(0, maxLen - 1).trim()}…` : finalStr;
}

function isBlockedHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  // IPv4 literal checks (loopback, unspecified, RFC1918, link-local / metadata, CGNAT)
  const ipv4Match = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  // IPv6 loopback, unspecified, unique-local, link-local, and IPv4-mapped loopback/private
  if (h.includes(':')) {
    if (
      h === '::1' ||
      h === '::' ||
      h === '0:0:0:0:0:0:0:1' ||
      h.startsWith('fe80:') ||
      h.startsWith('fc') ||
      h.startsWith('fd') ||
      h.startsWith('::ffff:127.') ||
      h.startsWith('::ffff:10.') ||
      h.startsWith('::ffff:169.254.') ||
      h.startsWith('::ffff:192.168.') ||
      /^::ffff:172\.(?:1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return true;
    }
  }
  return false;
}

function safeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    if (parsed.username || parsed.password) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function safeRelativeJoin(baseUrl: string, rawPath: unknown): string {
  if (typeof rawPath !== 'string') return '';
  const trimmed = rawPath.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return safeUrl(trimmed);
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return safeUrl(`${baseUrl}${trimmed}`);
  }
  return '';
}

function cleanDoi(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .slice(0, 140);
}

function parseYear(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 1500 && raw <= 2100) {
    return Math.floor(raw);
  }
  if (typeof raw === 'string') {
    const match = raw.match(/\b(1[5-9]\d{2}|20\d{2}|2100)\b/);
    if (match) return Number(match[1]);
  }
  return null;
}

function inferDocType(repo: RepoSourceConfig, hint?: string): AcademicDocType {
  if (!hint) return repo.defaultDocType;
  const h = hint.toLowerCase();
  if (h.includes('thesis') || h.includes('dissert') || h.includes('tese') || h.includes('master')) {
    return 'tese';
  }
  if (h.includes('preprint') || h.includes('working paper') || h.includes('eprint')) {
    return 'preprint';
  }
  if (h.includes('dataset') || h.includes('data set') || h.includes('software')) {
    return 'dataset';
  }
  if (h.includes('book') || h.includes('livro') || h.includes('monograph')) {
    return 'livro';
  }
  if (h.includes('report') || h.includes('relatório') || h.includes('relatorio') || h.includes('trial')) {
    return 'relatorio';
  }
  if (h.includes('article') || h.includes('journal') || h.includes('artigo')) {
    return 'artigo';
  }
  return repo.defaultDocType;
}

function normalizeLang(raw: unknown): string {
  const s = cleanText(raw, 20).toLowerCase();
  if (!s) return '—';
  if (s.startsWith('pt') || s.includes('portug')) return 'pt';
  if (s.startsWith('en') || s.includes('engl')) return 'en';
  if (s.startsWith('es') || s.includes('span') || s.includes('espan')) return 'es';
  if (s.startsWith('fr') || s.includes('fren')) return 'fr';
  if (s.startsWith('de') || s.includes('germ')) return 'de';
  if (s.startsWith('ja') || s.includes('jpn')) return 'ja';
  return s.slice(0, 8);
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function extractAllXmlTags(block: string, tag: string): string[] {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'gi');
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    out.push(m[1]);
  }
  return out;
}

function buildPaper(
  repo: RepoSourceConfig,
  partial: Omit<AcademicPaperItem, 'id' | 'repoId' | 'repoName' | 'area' | 'docType'> & {
    area?: string;
    docType?: AcademicDocType;
    typeHint?: string;
  }
): AcademicPaperItem | null {
  const title = cleanText(partial.title, 260);
  if (!title) return null;
  const doi = cleanDoi(partial.doi);
  const landingUrl = safeUrl(partial.landingUrl) || (doi ? `https://doi.org/${doi}` : '');
  const pdfUrl = safeUrl(partial.pdfUrl);
  const key = doi ? `doi:${doi.toLowerCase()}` : `${repo.id}:${title.toLowerCase()}`;
  return {
    id: `paper-${hashPaperKey(key)}`,
    title,
    authors: partial.authors.map((a) => cleanText(a, 80)).filter(Boolean).slice(0, 12),
    year: partial.year,
    publishedDate: partial.publishedDate ? cleanText(partial.publishedDate, 32) : null,
    abstract: cleanText(partial.abstract, 1400),
    doi,
    venue: cleanText(partial.venue, 120) || repo.name,
    repoId: repo.id,
    repoName: repo.shortName,
    area: cleanText(partial.area || repo.area, 60) || repo.area,
    docType: partial.docType || inferDocType(repo, partial.typeHint),
    language: normalizeLang(partial.language),
    openAccess: Boolean(partial.openAccess || pdfUrl),
    citationCount: Number.isFinite(partial.citationCount)
      ? Math.max(0, Math.floor(partial.citationCount))
      : 0,
    landingUrl,
    pdfUrl,
    subjects: partial.subjects.map((s) => cleanText(s, 48)).filter(Boolean).slice(0, 6),
  };
}

function normMatch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function parseScholarQuery(raw: string): ParsedScholarQuery {
  const cleaned = raw.replace(/[\x00-\x1F\x7F]/g, ' ').trim().slice(0, 220);
  const exactPhrases: string[] = [];
  const anyTerms: string[] = [];
  const excludedTerms: string[] = [];
  const authorFilter: string[] = [];
  const titleFilter: string[] = [];
  const sourceFilter: string[] = [];
  const allTerms: string[] = [];

  const tokens =
    cleaned.match(/-?(?:author|intitle|source):"[^"]+"|-?"[^"]+"|(?:author|intitle|source):\S+|\S+/gi) || [];

  const stripQuotes = (v: string) => v.replace(/^"|"$/g, '').trim();

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const upper = tok.toUpperCase();
    if (upper === 'OR' || upper === 'AND') {
      if (upper === 'OR' && allTerms.length > 0 && i + 1 < tokens.length) {
        const prev = allTerms.pop()!;
        const nextTok = tokens[i + 1];
        anyTerms.push(prev, stripQuotes(nextTok));
        i += 1;
      }
      continue;
    }

    const low = tok.toLowerCase();
    if (low.startsWith('author:')) {
      const val = stripQuotes(tok.slice(7));
      if (val) authorFilter.push(val);
      continue;
    }
    if (low.startsWith('intitle:')) {
      const val = stripQuotes(tok.slice(8));
      if (val) titleFilter.push(val);
      continue;
    }
    if (low.startsWith('source:')) {
      const val = stripQuotes(tok.slice(7));
      if (val) sourceFilter.push(val);
      continue;
    }
    if (tok.startsWith('-') && tok.length > 1) {
      const val = stripQuotes(tok.slice(1));
      if (val) excludedTerms.push(val);
      continue;
    }
    if (tok.startsWith('"') && tok.endsWith('"') && tok.length > 2) {
      const phrase = stripQuotes(tok);
      if (phrase) {
        exactPhrases.push(phrase);
        allTerms.push(phrase);
      }
      continue;
    }
    allTerms.push(tok);
  }

  const upstreamParts = [
    ...allTerms,
    ...titleFilter,
    ...authorFilter,
    ...sourceFilter,
    ...(anyTerms.length > 0 ? [anyTerms[0]] : []),
  ].filter(Boolean);

  const upstreamQuery = (upstreamParts.join(' ') || cleaned).trim().slice(0, 120);

  return {
    raw: cleaned,
    upstreamQuery,
    allTerms,
    exactPhrases,
    anyTerms,
    excludedTerms,
    authorFilter,
    titleFilter,
    sourceFilter,
  };
}

function matchesSearchCriteria(
  paper: AcademicPaperItem,
  parsed: ParsedScholarQuery,
  field: SearchField
): boolean {
  const titleNorm = normMatch(paper.title);
  const authorsNorm = normMatch(paper.authors.join(' '));
  const abstractNorm = normMatch(paper.abstract);
  const venueNorm = normMatch(paper.venue);
  const fullNorm = `${titleNorm} ${authorsNorm} ${abstractNorm} ${venueNorm} ${normMatch(paper.subjects.join(' '))} ${normMatch(paper.doi)}`;

  const fieldTarget =
    field === 'title'
      ? titleNorm
      : field === 'author'
        ? authorsNorm
        : field === 'abstract'
          ? abstractNorm
          : fullNorm;

  for (const phrase of parsed.exactPhrases) {
    if (!fieldTarget.includes(normMatch(phrase))) return false;
  }
  for (const excl of parsed.excludedTerms) {
    if (fullNorm.includes(normMatch(excl))) return false;
  }
  for (const auth of parsed.authorFilter) {
    if (!authorsNorm.includes(normMatch(auth))) return false;
  }
  for (const ti of parsed.titleFilter) {
    if (!titleNorm.includes(normMatch(ti))) return false;
  }
  for (const src of parsed.sourceFilter) {
    if (!venueNorm.includes(normMatch(src)) && !normMatch(paper.repoName).includes(normMatch(src))) {
      return false;
    }
  }
  if (parsed.anyTerms.length > 0) {
    const anyHit = parsed.anyTerms.some((t) => fieldTarget.includes(normMatch(t)));
    if (!anyHit) return false;
  }

  // Only enforce strict field containment when user explicitly picked a specific field
  if (field !== 'all' && parsed.allTerms.length > 0) {
    const hitsField = parsed.allTerms.some((t) => fieldTarget.includes(normMatch(t)));
    if (!hitsField) return false;
  }

  return true;
}

const MAX_UPSTREAM_BYTES = 3 * 1024 * 1024;
const MAX_REDIRECT_HOPS = 3;

async function readResponseTextWithLimit(res: Response, maxBytes: number): Promise<string> {
  const contentLength = Number(res.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error('RESPONSE_TOO_LARGE');
  }
  if (!res.body) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('RESPONSE_TOO_LARGE');
    }
    return text;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error('RESPONSE_TOO_LARGE');
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

async function safeFetchUpstream(url: string, accept: string): Promise<Response> {
  let currentUrl = url;
  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('UNSAFE_PROTOCOL');
    }
    if (parsed.username || parsed.password || isBlockedHost(parsed.hostname)) {
      throw new Error('UNSAFE_HOST');
    }
    const res = await fetch(parsed.toString(), {
      headers: { 'User-Agent': UA, Accept: accept },
      redirect: 'manual',
      signal: AbortSignal.timeout(REPO_TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === MAX_REDIRECT_HOPS) {
        throw new Error('INVALID_REDIRECT');
      }
      currentUrl = new URL(location, parsed).toString();
      continue;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return res;
  }
  throw new Error('TOO_MANY_REDIRECTS');
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await safeFetchUpstream(url, 'application/json');
  const raw = await readResponseTextWithLimit(res, MAX_UPSTREAM_BYTES);
  return JSON.parse(raw) as T;
}

async function fetchText(url: string): Promise<string> {
  const res = await safeFetchUpstream(
    url,
    'application/atom+xml, application/xml, text/xml'
  );
  return readResponseTextWithLimit(res, MAX_UPSTREAM_BYTES);
}

async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  limit: number
): Promise<PromiseSettledResult<T>[]> {
  const results = new Array<PromiseSettledResult<T>>(tasks.length);
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < tasks.length) {
      const idx = nextIdx;
      nextIdx += 1;
      try {
        const value = await tasks[idx]();
        results[idx] = { status: 'fulfilled', value };
      } catch (reason) {
        results[idx] = { status: 'rejected', reason };
      }
    }
  }

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

type RepoAdapter = (q: string, rows: number, field: SearchField) => Promise<AcademicPaperItem[]>;

// ------------------------------------------------------------------
// Individual repository adapters (all zero-key, strictly allowlisted)
// ------------------------------------------------------------------
function mapCrossrefItems(
  repo: RepoSourceConfig,
  items: Array<Record<string, unknown>>
): AcademicPaperItem[] {
  return items
    .map((it) => {
      const titles = Array.isArray(it.title) ? it.title : [];
      const container = Array.isArray(it['container-title']) ? it['container-title'] : [];
      const authorsRaw = Array.isArray(it.author) ? (it.author as Array<Record<string, unknown>>) : [];
      const authors = authorsRaw
        .map((a) => `${String(a.given ?? '').trim()} ${String(a.family ?? '').trim()}`.trim())
        .filter(Boolean);
      const issued = it.issued as { 'date-parts'?: number[][] } | undefined;
      const year = issued?.['date-parts']?.[0]?.[0] ?? null;
      const links = Array.isArray(it.link) ? (it.link as Array<Record<string, unknown>>) : [];
      const pdfLink = links.find((l) => String(l['content-type'] ?? '').includes('pdf'));
      return buildPaper(repo, {
        title: String(titles[0] ?? ''),
        authors,
        year: parseYear(year),
        publishedDate: year ? String(year) : null,
        abstract: typeof it.abstract === 'string' ? it.abstract : '',
        doi: typeof it.DOI === 'string' ? it.DOI : '',
        venue: String(container[0] ?? it.publisher ?? repo.name),
        language: typeof it.language === 'string' ? it.language : 'en',
        openAccess: Boolean(pdfLink),
        citationCount: Number(it['is-referenced-by-count'] ?? 0),
        landingUrl: typeof it.URL === 'string' ? it.URL : '',
        pdfUrl: typeof pdfLink?.URL === 'string' ? pdfLink.URL : '',
        subjects: Array.isArray(it.subject) ? (it.subject as string[]) : [],
        typeHint: typeof it.type === 'string' ? it.type : undefined,
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchCrossref(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('crossref')!;
  const fieldParam =
    field === 'title'
      ? `query.title=${encodeURIComponent(q)}`
      : field === 'author'
        ? `query.author=${encodeURIComponent(q)}`
        : `query=${encodeURIComponent(q)}`;
  const url = `https://api.crossref.org/works?${fieldParam}&rows=${rows}&mailto=academico@wazzimagiygg.org`;
  const data = await fetchJson<{ message?: { items?: Array<Record<string, unknown>> } }>(url);
  return mapCrossrefItems(repo, data.message?.items || []);
}

async function searchCrossrefBooks(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('crossrefbooks')!;
  const fieldParam =
    field === 'title'
      ? `query.title=${encodeURIComponent(q)}`
      : field === 'author'
        ? `query.author=${encodeURIComponent(q)}`
        : `query=${encodeURIComponent(q)}`;
  const url = `https://api.crossref.org/works?${fieldParam}&filter=type:book&rows=${rows}&mailto=academico@wazzimagiygg.org`;
  const data = await fetchJson<{ message?: { items?: Array<Record<string, unknown>> } }>(url);
  return mapCrossrefItems(repo, data.message?.items || []);
}

async function searchArxiv(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('arxiv')!;
  const prefix =
    field === 'title' ? 'ti' : field === 'author' ? 'au' : field === 'abstract' ? 'abs' : 'all';
  const url = `https://export.arxiv.org/api/query?search_query=${prefix}:${encodeURIComponent(q)}&start=0&max_results=${rows}&sortBy=relevance`;
  const xml = await fetchText(url);
  const entries = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  return entries
    .map((entry) => {
      const title = extractXmlTag(entry, 'title');
      const summary = extractXmlTag(entry, 'summary');
      const idUrl = extractXmlTag(entry, 'id').trim();
      const published = extractXmlTag(entry, 'published').trim();
      const authors = extractAllXmlTags(entry, 'author').map((a) => extractXmlTag(a, 'name'));
      const pdfMatch = entry.match(/<link[^>]+title=["']pdf["'][^>]+href=["']([^"']+)["']/i);
      const doiMatch = extractXmlTag(entry, 'arxiv:doi');
      const cats = [...entry.matchAll(/<category[^>]+term=["']([^"']+)["']/gi)].map((m) => m[1]);
      return buildPaper(repo, {
        title,
        authors,
        year: parseYear(published),
        publishedDate: published ? published.slice(0, 10) : null,
        abstract: summary,
        doi: doiMatch,
        venue: 'arXiv Preprint',
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: idUrl,
        pdfUrl: pdfMatch?.[1] || (idUrl.includes('/abs/') ? idUrl.replace('/abs/', '/pdf/') : ''),
        subjects: cats,
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchEuropePmc(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('europepmc')!;
  const queryExpr =
    field === 'title' ? `TITLE:"${q}"` : field === 'author' ? `AUTH:"${q}"` : field === 'abstract' ? `ABSTRACT:"${q}"` : q;
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(queryExpr)}&format=json&pageSize=${rows}`;
  const data = await fetchJson<{ resultList?: { result?: Array<Record<string, unknown>> } }>(url);
  const items = data.resultList?.result || [];
  return items
    .map((it) => {
      const authorStr = typeof it.authorString === 'string' ? it.authorString : '';
      const authors = authorStr.split(',').map((s) => s.trim()).filter(Boolean);
      const pmid = typeof it.pmid === 'string' ? it.pmid : '';
      const pmcid = typeof it.pmcid === 'string' ? it.pmcid : '';
      const landingUrl = pmcid
        ? `https://europepmc.org/article/PMC/${pmcid}`
        : pmid
          ? `https://europepmc.org/article/MED/${pmid}`
          : '';
      const isOa = it.isOpenAccess === 'Y';
      const pdfUrl =
        pmcid && isOa
          ? `https://europepmc.org/backend/ptpmcrender.fcgi?accid=${encodeURIComponent(pmcid)}&blobtype=pdf`
          : '';
      return buildPaper(repo, {
        title: String(it.title ?? ''),
        authors,
        year: parseYear(it.pubYear),
        publishedDate: typeof it.firstPublicationDate === 'string' ? it.firstPublicationDate : null,
        abstract: typeof it.abstractText === 'string' ? it.abstractText : '',
        doi: typeof it.doi === 'string' ? it.doi : '',
        venue: String(it.journalTitle ?? 'Europe PMC'),
        language: typeof it.language === 'string' ? it.language : 'en',
        openAccess: isOa,
        citationCount: Number(it.citedByCount ?? 0),
        landingUrl,
        pdfUrl,
        subjects: ['Biomedicina', 'Saúde'],
        typeHint: typeof it.pubType === 'string' ? it.pubType : undefined,
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchDoaj(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('doaj')!;
  const expr =
    field === 'title' ? `bibjson.title:${q}` : field === 'author' ? `bibjson.author.name:${q}` : field === 'abstract' ? `bibjson.abstract:${q}` : q;
  const url = `https://doaj.org/api/search/articles/${encodeURIComponent(expr)}?pageSize=${rows}`;
  const data = await fetchJson<{ results?: Array<{ bibjson?: Record<string, unknown> }> }>(url);
  const items = data.results || [];
  return items
    .map((row) => {
      const b = row.bibjson || {};
      const authorsRaw = Array.isArray(b.author) ? (b.author as Array<Record<string, unknown>>) : [];
      const ids = Array.isArray(b.identifier) ? (b.identifier as Array<Record<string, unknown>>) : [];
      const doiObj = ids.find((i) => i.type === 'doi');
      const links = Array.isArray(b.link) ? (b.link as Array<Record<string, unknown>>) : [];
      const fulltext = links.find((l) => l.type === 'fulltext');
      const journal = b.journal as { title?: string; language?: string[] } | undefined;
      const subjects = Array.isArray(b.subject)
        ? (b.subject as Array<{ term?: string }>).map((s) => String(s.term ?? ''))
        : [];
      return buildPaper(repo, {
        title: String(b.title ?? ''),
        authors: authorsRaw.map((a) => String(a.name ?? '')).filter(Boolean),
        year: parseYear(b.year),
        publishedDate: b.year ? String(b.year) : null,
        abstract: typeof b.abstract === 'string' ? b.abstract : '',
        doi: typeof doiObj?.id === 'string' ? doiObj.id : '',
        venue: String(journal?.title ?? 'DOAJ'),
        language: journal?.language?.[0] || 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: typeof fulltext?.url === 'string' ? fulltext.url : '',
        pdfUrl: typeof fulltext?.url === 'string' && String(fulltext.content_type ?? '').includes('pdf') ? fulltext.url : '',
        subjects,
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchZenodo(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('zenodo')!;
  const url = `https://zenodo.org/api/records?q=${encodeURIComponent(q)}&size=${rows}`;
  const data = await fetchJson<{ hits?: { hits?: Array<Record<string, unknown>> } }>(url);
  const items = data.hits?.hits || [];
  return items
    .map((hit) => {
      const m = (hit.metadata as Record<string, unknown>) || {};
      const creators = Array.isArray(m.creators) ? (m.creators as Array<{ name?: string }>) : [];
      const files = Array.isArray(hit.files) ? (hit.files as Array<Record<string, unknown>>) : [];
      const pdfFile = files.find((f) => String(f.key ?? '').toLowerCase().endsWith('.pdf'));
      const links = (hit.links as Record<string, unknown>) || {};
      const pdfLinks = (pdfFile?.links as Record<string, unknown>) || {};
      const accessRight = String(m.access_right ?? '');
      const resourceType = (m.resource_type as { type?: string; subtype?: string } | undefined);
      return buildPaper(repo, {
        title: String(m.title ?? ''),
        authors: creators.map((c) => String(c.name ?? '')).filter(Boolean),
        year: parseYear(m.publication_date),
        publishedDate: typeof m.publication_date === 'string' ? m.publication_date : null,
        abstract: typeof m.description === 'string' ? m.description : '',
        doi: typeof hit.doi === 'string' ? hit.doi : typeof m.doi === 'string' ? m.doi : '',
        venue: 'Zenodo (CERN)',
        language: typeof m.language === 'string' ? m.language : 'en',
        openAccess: accessRight === 'open' || Boolean(pdfFile),
        citationCount: 0,
        landingUrl: typeof links.self_html === 'string' ? links.self_html : typeof hit.doi_url === 'string' ? hit.doi_url : '',
        pdfUrl: typeof pdfLinks.self === 'string' ? pdfLinks.self : '',
        subjects: Array.isArray(m.keywords) ? (m.keywords as string[]) : [],
        typeHint: resourceType?.subtype || resourceType?.type,
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchPlos(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('plos')!;
  const fieldKey =
    field === 'title' ? 'title' : field === 'author' ? 'author' : field === 'abstract' ? 'abstract' : 'everything';
  const url = `https://api.plos.org/search?q=${fieldKey}:${encodeURIComponent(q)}&rows=${rows}&wt=json&fl=id,title_display,author_display,publication_date,abstract,journal,subject`;
  const data = await fetchJson<{ response?: { docs?: Array<Record<string, unknown>> } }>(url);
  const docs = data.response?.docs || [];
  return docs
    .map((d) => {
      const doi = typeof d.id === 'string' ? d.id : '';
      const abs = Array.isArray(d.abstract) ? String(d.abstract[0] ?? '') : String(d.abstract ?? '');
      return buildPaper(repo, {
        title: String(d.title_display ?? ''),
        authors: Array.isArray(d.author_display) ? (d.author_display as string[]) : [],
        year: parseYear(d.publication_date),
        publishedDate: typeof d.publication_date === 'string' ? d.publication_date.slice(0, 10) : null,
        abstract: abs,
        doi,
        venue: String(d.journal ?? 'PLOS'),
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: doi ? `https://journals.plos.org/plosone/article?id=${encodeURIComponent(doi)}` : '',
        pdfUrl: doi ? `https://journals.plos.org/plosone/article/file?id=${encodeURIComponent(doi)}&type=printable` : '',
        subjects: Array.isArray(d.subject) ? (d.subject as string[]) : [],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchHal(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('hal')!;
  const queryExpr =
    field === 'title' ? `title_t:(${q})` : field === 'author' ? `authFullName_t:(${q})` : field === 'abstract' ? `abstract_t:(${q})` : q;
  const url = `https://api.archives-ouvertes.fr/search/?q=${encodeURIComponent(queryExpr)}&rows=${rows}&wt=json&fl=title_s,authFullName_s,uri_s,doiId_s,publicationDateY_i,abstract_s,journalTitle_s,language_s,fileMain_s,keyword_s,docType_s`;
  const data = await fetchJson<{ response?: { docs?: Array<Record<string, unknown>> } }>(url);
  const docs = data.response?.docs || [];
  return docs
    .map((d) => {
      const title = Array.isArray(d.title_s) ? String(d.title_s[0] ?? '') : String(d.title_s ?? '');
      const abs = Array.isArray(d.abstract_s) ? String(d.abstract_s[0] ?? '') : String(d.abstract_s ?? '');
      const dt = String(d.docType_s ?? '');
      const typeHint = dt === 'THESE' || dt === 'HDR' ? 'thesis' : dt === 'REPORT' ? 'report' : dt === 'ART' ? 'article' : undefined;
      return buildPaper(repo, {
        title,
        authors: Array.isArray(d.authFullName_s) ? (d.authFullName_s as string[]) : [],
        year: parseYear(d.publicationDateY_i),
        publishedDate: d.publicationDateY_i ? String(d.publicationDateY_i) : null,
        abstract: abs,
        doi: typeof d.doiId_s === 'string' ? d.doiId_s : '',
        venue: String(d.journalTitle_s ?? 'HAL Archives'),
        language: Array.isArray(d.language_s) ? String(d.language_s[0] ?? 'fr') : 'fr',
        openAccess: true,
        citationCount: 0,
        landingUrl: typeof d.uri_s === 'string' ? d.uri_s : '',
        pdfUrl: typeof d.fileMain_s === 'string' ? d.fileMain_s : '',
        subjects: Array.isArray(d.keyword_s) ? (d.keyword_s as string[]) : [],
        typeHint,
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchDataCite(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('datacite')!;
  const url = `https://api.datacite.org/dois?query=${encodeURIComponent(q)}&page[size]=${rows}`;
  const data = await fetchJson<{ data?: Array<{ id?: string; attributes?: Record<string, unknown> }> }>(url);
  const items = data.data || [];
  return items
    .map((row) => {
      const a = row.attributes || {};
      const titles = Array.isArray(a.titles) ? (a.titles as Array<{ title?: string }>) : [];
      const creators = Array.isArray(a.creators) ? (a.creators as Array<{ name?: string }>) : [];
      const descs = Array.isArray(a.descriptions) ? (a.descriptions as Array<{ description?: string }>) : [];
      const subjects = Array.isArray(a.subjects) ? (a.subjects as Array<{ subject?: string }>) : [];
      const types = a.types as { resourceTypeGeneral?: string } | undefined;
      return buildPaper(repo, {
        title: String(titles[0]?.title ?? ''),
        authors: creators.map((c) => String(c.name ?? '')).filter(Boolean),
        year: parseYear(a.publicationYear),
        publishedDate: a.publicationYear ? String(a.publicationYear) : null,
        abstract: String(descs[0]?.description ?? ''),
        doi: String(a.doi ?? row.id ?? ''),
        venue: String(a.publisher ?? 'DataCite'),
        language: typeof a.language === 'string' ? a.language : 'en',
        openAccess: true,
        citationCount: Number(a.citationCount ?? 0),
        landingUrl: typeof a.url === 'string' ? a.url : '',
        pdfUrl: '',
        subjects: subjects.map((s) => String(s.subject ?? '')).filter(Boolean),
        typeHint: types?.resourceTypeGeneral,
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchEntrez(
  repoId: 'pubmed' | 'pmc' | 'ncbibooks',
  db: 'pubmed' | 'pmc' | 'books',
  q: string,
  rows: number,
  field: SearchField
): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get(repoId)!;
  const term =
    field === 'title' ? `${q}[Title]` : field === 'author' ? `${q}[Author]` : q;
  const sUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=${db}&term=${encodeURIComponent(term)}&retmode=json&retmax=${rows}`;
  const searchData = await fetchJson<{ esearchresult?: { idlist?: string[] } }>(sUrl);
  const ids = (searchData.esearchresult?.idlist || [])
    .filter((id) => typeof id === 'string' && /^\d+$/.test(id))
    .slice(0, rows);
  if (ids.length === 0) return [];
  const sumUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=${db}&id=${encodeURIComponent(ids.join(','))}&retmode=json`;
  const sumData = await fetchJson<{ result?: Record<string, Record<string, unknown>> }>(sumUrl);
  const result = sumData.result || {};
  return ids
    .map((id) => {
      const it = result[id];
      if (!it) return null;
      const authorsRaw = Array.isArray(it.authors) ? (it.authors as Array<{ name?: string }>) : [];
      const articleIds = Array.isArray(it.articleids) ? (it.articleids as Array<{ idtype?: string; value?: string }>) : [];
      const doiObj = articleIds.find((a) => a.idtype === 'doi');
      const pmcObj = articleIds.find((a) => a.idtype === 'pmc');
      const landingUrl =
        db === 'pubmed'
          ? `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(id)}/`
          : db === 'pmc'
            ? `https://pmc.ncbi.nlm.nih.gov/articles/PMC${encodeURIComponent(id)}/`
            : `https://www.ncbi.nlm.nih.gov/books/${encodeURIComponent(String(it.rid ?? id))}/`;
      const pdfUrl =
        db === 'pmc'
          ? `https://pmc.ncbi.nlm.nih.gov/articles/PMC${encodeURIComponent(id)}/pdf/`
          : pmcObj?.value
            ? `https://pmc.ncbi.nlm.nih.gov/articles/${encodeURIComponent(pmcObj.value)}/pdf/`
            : '';
      return buildPaper(repo, {
        title: String(it.title ?? it.booktitle ?? ''),
        authors: authorsRaw.map((a) => String(a.name ?? '')).filter(Boolean),
        year: parseYear(it.pubdate ?? it.bookdate),
        publishedDate: typeof it.pubdate === 'string' ? it.pubdate : null,
        abstract: `Publicação indexada em ${repo.name} (${db.toUpperCase()} ${id}) — ${String(it.fulljournalname ?? it.publishername ?? it.source ?? 'NCBI')}.`,
        doi: doiObj?.value || '',
        venue: String(it.fulljournalname ?? it.publishername ?? it.source ?? repo.name),
        language: 'en',
        openAccess: db === 'pmc' || db === 'books' || Boolean(pmcObj?.value),
        citationCount: 0,
        landingUrl,
        pdfUrl,
        subjects: db === 'books' ? ['Livro', 'Saúde'] : ['Medicina', 'Biomedicina'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchOpenAire(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('openaire')!;
  const url = `https://api.openaire.eu/search/publications?keywords=${encodeURIComponent(q)}&size=${rows}&format=json`;
  const data = await fetchJson<{
    response?: {
      results?: {
        result?: Array<{
          metadata?: { 'oaf:entity'?: { 'oaf:result'?: Record<string, unknown> } };
        }>;
      };
    };
  }>(url);
  const results = data.response?.results?.result || [];
  const valOf = (v: unknown): string => {
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return valOf(v[0]);
    if (v && typeof v === 'object' && '$' in v) return String((v as { $?: unknown }).$ ?? '');
    return '';
  };
  return results
    .map((entry) => {
      const r = entry.metadata?.['oaf:entity']?.['oaf:result'];
      if (!r) return null;
      const creatorsRaw = Array.isArray(r.creator) ? r.creator : r.creator ? [r.creator] : [];
      const authors = creatorsRaw.map((c) => valOf(c)).filter(Boolean);
      const pidRaw = Array.isArray(r.pid) ? r.pid : r.pid ? [r.pid] : [];
      let doi = '';
      for (const p of pidRaw) {
        if (p && typeof p === 'object' && (p as { '@classid'?: string })['@classid'] === 'doi') {
          doi = valOf(p);
          break;
        }
      }
      const children = r.children as { instance?: unknown } | undefined;
      const instances = Array.isArray(children?.instance)
        ? children.instance
        : children?.instance
          ? [children.instance]
          : [];
      let landingUrl = '';
      let isOa = false;
      for (const inst of instances as Array<Record<string, unknown>>) {
        const access = (inst.accessright as { '@classid'?: string } | undefined)?.['@classid'];
        if (access === 'OPEN') isOa = true;
        const wr = inst.webresource as { url?: unknown } | Array<{ url?: unknown }> | undefined;
        const urlCandidate = Array.isArray(wr) ? valOf(wr[0]?.url) : valOf(wr?.url);
        if (!landingUrl && urlCandidate) landingUrl = urlCandidate;
      }
      return buildPaper(repo, {
        title: valOf(r.title),
        authors,
        year: parseYear(valOf(r.dateofacceptance)),
        publishedDate: valOf(r.dateofacceptance) || null,
        abstract: valOf(r.description),
        doi,
        venue: valOf(r.publisher) || 'OpenAIRE',
        language: valOf(r.language) || 'en',
        openAccess: isOa,
        citationCount: 0,
        landingUrl,
        pdfUrl: '',
        subjects: ['Ciência Aberta', 'OpenAIRE'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchEric(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('eric')!;
  const queryExpr =
    field === 'title' ? `title:"${q}"` : field === 'author' ? `author:"${q}"` : field === 'abstract' ? `description:"${q}"` : q;
  const url = `https://api.ies.ed.gov/eric/?search=${encodeURIComponent(queryExpr)}&rows=${rows}&format=json`;
  const data = await fetchJson<{ response?: { docs?: Array<Record<string, unknown>> } }>(url);
  const docs = data.response?.docs || [];
  return docs
    .map((d) => {
      const id = typeof d.id === 'string' ? d.id : '';
      const hasFullText = d.e_fulltextauth === 1 || d.e_fulltextauth === '1';
      return buildPaper(repo, {
        title: String(d.title ?? ''),
        authors: Array.isArray(d.author) ? (d.author as string[]) : [],
        year: parseYear(d.publicationdateyear),
        publishedDate: d.publicationdateyear ? String(d.publicationdateyear) : null,
        abstract: String(d.description ?? ''),
        doi: '',
        venue: String(d.source ?? 'ERIC'),
        language: 'en',
        openAccess: hasFullText,
        citationCount: 0,
        landingUrl: typeof d.url === 'string' ? d.url : id ? `https://eric.ed.gov/?id=${encodeURIComponent(id)}` : '',
        pdfUrl: hasFullText && id ? `https://files.eric.ed.gov/fulltext/${encodeURIComponent(id)}.pdf` : '',
        subjects: Array.isArray(d.subject) ? (d.subject as string[]) : [],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchInspire(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('inspire')!;
  const queryExpr =
    field === 'title' ? `t ${q}` : field === 'author' ? `a ${q}` : q;
  const url = `https://inspirehep.net/api/literature?q=${encodeURIComponent(queryExpr)}&size=${rows}`;
  const data = await fetchJson<{ hits?: { hits?: Array<{ id?: string; metadata?: Record<string, unknown> }> } }>(url);
  const hits = data.hits?.hits || [];
  return hits
    .map((h) => {
      const m = h.metadata || {};
      const titles = Array.isArray(m.titles) ? (m.titles as Array<{ title?: string }>) : [];
      const abstracts = Array.isArray(m.abstracts) ? (m.abstracts as Array<{ value?: string }>) : [];
      const authors = Array.isArray(m.authors) ? (m.authors as Array<{ full_name?: string }>) : [];
      const dois = Array.isArray(m.dois) ? (m.dois as Array<{ value?: string }>) : [];
      const arxiv = Array.isArray(m.arxiv_eprints) ? (m.arxiv_eprints as Array<{ value?: string }>) : [];
      const pubInfo = Array.isArray(m.publication_info) ? (m.publication_info as Array<{ journal_title?: string; year?: number }>) : [];
      const arxivId = arxiv[0]?.value || '';
      return buildPaper(repo, {
        title: String(titles[0]?.title ?? ''),
        authors: authors.map((a) => String(a.full_name ?? '')).filter(Boolean),
        year: parseYear(pubInfo[0]?.year ?? m.earliest_date),
        publishedDate: typeof m.earliest_date === 'string' ? m.earliest_date : null,
        abstract: String(abstracts[0]?.value ?? ''),
        doi: String(dois[0]?.value ?? ''),
        venue: String(pubInfo[0]?.journal_title ?? 'INSPIRE-HEP'),
        language: 'en',
        openAccess: Boolean(arxivId),
        citationCount: Number(m.citation_count ?? 0),
        landingUrl: h.id ? `https://inspirehep.net/literature/${encodeURIComponent(h.id)}` : '',
        pdfUrl: arxivId ? `https://arxiv.org/pdf/${encodeURIComponent(arxivId)}` : '',
        subjects: ['Física', 'Altas Energias'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchNasa(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('nasa')!;
  const param = field === 'title' ? 'title' : 'q';
  const url = `https://ntrs.nasa.gov/api/citations/search?${param}=${encodeURIComponent(q)}&page[size]=${rows}`;
  const data = await fetchJson<{ results?: Array<Record<string, unknown>> }>(url);
  const items = data.results || [];
  return items
    .map((it) => {
      const id = it.id ? String(it.id) : '';
      const affiliations = Array.isArray(it.authorAffiliations)
        ? (it.authorAffiliations as Array<{ meta?: { author?: { name?: string } } }>)
        : [];
      const downloads = Array.isArray(it.downloads)
        ? (it.downloads as Array<{ links?: { pdf?: string } }>)
        : [];
      const pdfPath = downloads[0]?.links?.pdf || '';
      const pdfUrl = safeRelativeJoin('https://ntrs.nasa.gov', pdfPath);
      return buildPaper(repo, {
        title: String(it.title ?? ''),
        authors: affiliations.map((a) => String(a.meta?.author?.name ?? '')).filter(Boolean),
        year: parseYear(it.distributionDate ?? it.created),
        publishedDate: typeof it.distributionDate === 'string' ? it.distributionDate.slice(0, 10) : null,
        abstract: String(it.abstract ?? ''),
        doi: '',
        venue: String((it.center as { name?: string } | undefined)?.name ?? 'NASA NTRS'),
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: id ? `https://ntrs.nasa.gov/citations/${encodeURIComponent(id)}` : '',
        pdfUrl,
        subjects: Array.isArray(it.subjectCategories) ? (it.subjectCategories as string[]) : [],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchWorldBank(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('worldbank')!;
  const url = `https://search.worldbank.org/api/v2/wds?format=json&qterm=${encodeURIComponent(q)}&rows=${rows}`;
  const data = await fetchJson<{ documents?: Record<string, Record<string, unknown>> }>(url);
  const docs = Object.values(data.documents || {});
  return docs
    .map((d) => {
      const authorsObj = d.authr;
      const authors = Array.isArray(authorsObj)
        ? authorsObj.map(String)
        : typeof authorsObj === 'string'
          ? authorsObj.split(/[,;]/).map((s) => s.trim())
          : [];
      const absObj = d.abstracts as { 'cdata!'?: string } | undefined;
      return buildPaper(repo, {
        title: String(d.display_title ?? ''),
        authors: authors.filter(Boolean),
        year: parseYear(d.docdt),
        publishedDate: typeof d.docdt === 'string' ? d.docdt.slice(0, 10) : null,
        abstract: typeof absObj?.['cdata!'] === 'string' ? absObj['cdata!'] : '',
        doi: '',
        venue: String(d.docty ?? 'World Bank'),
        language: typeof d.lang === 'string' ? d.lang : 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: typeof d.url === 'string' ? d.url : '',
        pdfUrl: typeof d.pdfurl === 'string' ? d.pdfurl : '',
        subjects: ['Economia', 'Desenvolvimento'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

// ---- Batch A new adapters ----
async function searchBdtd(q: string, rows: number, field: SearchField): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('bdtd')!;
  const typeParam = field === 'title' ? 'Title' : field === 'author' ? 'Author' : 'AllFields';
  const url = `https://bdtd.ibict.br/vufind/api/v1/search?lookfor=${encodeURIComponent(q)}&type=${typeParam}&limit=${rows}`;
  const data = await fetchJson<{ records?: Array<Record<string, unknown>> }>(url);
  return (data.records || [])
    .map((r) => {
      const authorsObj = r.authors as { primary?: Record<string, unknown>; secondary?: Record<string, unknown> } | undefined;
      const authors = [
        ...Object.keys(authorsObj?.primary || {}),
        ...Object.keys(authorsObj?.secondary || {}),
      ];
      const pubDates = Array.isArray(r.publicationDates) ? r.publicationDates : [];
      const summaries = Array.isArray(r.summary) ? r.summary : [];
      const urls = Array.isArray(r.urls) ? (r.urls as Array<{ url?: string }>) : [];
      const langs = Array.isArray(r.languages) ? r.languages : [];
      const formats = Array.isArray(r.formats) ? r.formats : [];
      const id = typeof r.id === 'string' ? r.id : '';
      return buildPaper(repo, {
        title: String(r.title ?? ''),
        authors,
        year: parseYear(pubDates[0]),
        publishedDate: pubDates[0] ? String(pubDates[0]) : null,
        abstract: typeof summaries[0] === 'string' ? summaries[0] : '',
        doi: '',
        venue: String(formats[0] ?? 'BDTD / IBICT'),
        language: typeof langs[0] === 'string' ? langs[0] : 'pt',
        openAccess: true,
        citationCount: 0,
        landingUrl: urls[0]?.url || (id ? `https://bdtd.ibict.br/vufind/Record/${encodeURIComponent(id)}` : ''),
        pdfUrl: '',
        subjects: ['Tese / Dissertação', 'Brasil'],
        typeHint: typeof formats[0] === 'string' ? formats[0] : 'tese',
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchClinicalTrials(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('clinicaltrials')!;
  const url = `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(q)}&pageSize=${rows}`;
  const data = await fetchJson<{ studies?: Array<{ protocolSection?: Record<string, unknown> }> }>(url);
  return (data.studies || [])
    .map((s) => {
      const p = s.protocolSection || {};
      const idMod = (p.identificationModule as Record<string, unknown>) || {};
      const statusMod = (p.statusModule as Record<string, unknown>) || {};
      const descMod = (p.descriptionModule as Record<string, unknown>) || {};
      const sponsorMod = (p.sponsorCollaboratorsModule as { leadSponsor?: { name?: string } }) || {};
      const condMod = (p.conditionsModule as { conditions?: string[] }) || {};
      const nctId = String(idMod.nctId ?? '');
      const startDate = (statusMod.startDateStruct as { date?: string } | undefined)?.date || '';
      return buildPaper(repo, {
        title: String(idMod.officialTitle ?? idMod.briefTitle ?? ''),
        authors: sponsorMod.leadSponsor?.name ? [sponsorMod.leadSponsor.name] : [],
        year: parseYear(startDate),
        publishedDate: startDate || null,
        abstract: String(descMod.briefSummary ?? ''),
        doi: '',
        venue: `ClinicalTrials.gov (${nctId})`,
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: nctId ? `https://clinicaltrials.gov/study/${encodeURIComponent(nctId)}` : '',
        pdfUrl: '',
        subjects: Array.isArray(condMod.conditions) ? condMod.conditions : ['Ensaio Clínico'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchGbif(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('gbif')!;
  const url = `https://api.gbif.org/v1/literature/search?q=${encodeURIComponent(q)}&limit=${rows}`;
  const data = await fetchJson<{ results?: Array<Record<string, unknown>> }>(url);
  return (data.results || [])
    .map((r) => {
      const authorsRaw = Array.isArray(r.authors) ? (r.authors as Array<Record<string, unknown>>) : [];
      const authors = authorsRaw
        .map((a) => `${String(a.firstName ?? '').trim()} ${String(a.lastName ?? '').trim()}`.trim())
        .filter(Boolean);
      const ids = (r.identifiers as { doi?: string } | undefined) || {};
      const sites = Array.isArray(r.websites) ? (r.websites as string[]) : [];
      return buildPaper(repo, {
        title: String(r.title ?? ''),
        authors,
        year: parseYear(r.year ?? r.published),
        publishedDate: typeof r.published === 'string' ? r.published.slice(0, 10) : null,
        abstract: typeof r.abstract === 'string' ? r.abstract : '',
        doi: ids.doi || '',
        venue: String(r.source ?? 'GBIF Literature'),
        language: typeof r.language === 'string' ? r.language : 'en',
        openAccess: Boolean(r.openAccess),
        citationCount: 0,
        landingUrl: sites[0] || '',
        pdfUrl: '',
        subjects: Array.isArray(r.topics) ? (r.topics as string[]) : ['Biodiversidade'],
        typeHint: typeof r.literatureType === 'string' ? r.literatureType : undefined,
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchChembl(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('chembl')!;
  const url = `https://www.ebi.ac.uk/chembl/api/data/document/search.json?q=${encodeURIComponent(q)}&limit=${rows}`;
  const data = await fetchJson<{ documents?: Array<Record<string, unknown>> }>(url);
  return (data.documents || [])
    .map((d) => {
      const docId = String(d.document_chembl_id ?? '');
      const authorsStr = typeof d.authors === 'string' ? d.authors : '';
      return buildPaper(repo, {
        title: String(d.title ?? ''),
        authors: authorsStr.split(',').map((s) => s.trim()).filter(Boolean),
        year: parseYear(d.year),
        publishedDate: d.year ? String(d.year) : null,
        abstract: typeof d.abstract === 'string' ? d.abstract : '',
        doi: typeof d.doi === 'string' ? d.doi : '',
        venue: String(d.journal ?? 'ChEMBL'),
        language: 'en',
        openAccess: false,
        citationCount: 0,
        landingUrl: docId ? `https://www.ebi.ac.uk/chembl/document_report_card/${encodeURIComponent(docId)}/` : '',
        pdfUrl: '',
        subjects: ['Química Medicinal', 'Bioatividade'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchBioStudies(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('biostudies')!;
  const url = `https://www.ebi.ac.uk/biostudies/api/v1/search?query=${encodeURIComponent(q)}&pageSize=${rows}`;
  const data = await fetchJson<{ hits?: Array<Record<string, unknown>> }>(url);
  return (data.hits || [])
    .map((h) => {
      const acc = String(h.accession ?? '');
      const authorStr = typeof h.author === 'string' ? h.author : '';
      return buildPaper(repo, {
        title: String(h.title ?? ''),
        authors: authorStr.split(/[,;]/).map((s) => s.trim()).filter(Boolean),
        year: parseYear(h.release_date),
        publishedDate: typeof h.release_date === 'string' ? h.release_date : null,
        abstract: typeof h.content === 'string' ? h.content : '',
        doi: '',
        venue: `BioStudies (${acc})`,
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: acc ? `https://www.ebi.ac.uk/biostudies/studies/${encodeURIComponent(acc)}` : '',
        pdfUrl: '',
        subjects: ['Biologia', 'Dataset'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchElife(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('elife')!;
  const url = `https://api.elifesciences.org/search?for=${encodeURIComponent(q)}&per-page=${rows}`;
  const data = await fetchJson<{ items?: Array<Record<string, unknown>> }>(url);
  return (data.items || [])
    .map((it) => {
      const id = String(it.id ?? '');
      const subjectsRaw = Array.isArray(it.subjects) ? (it.subjects as Array<{ name?: string }>) : [];
      return buildPaper(repo, {
        title: String(it.title ?? ''),
        authors: [],
        year: parseYear(it.published),
        publishedDate: typeof it.published === 'string' ? it.published.slice(0, 10) : null,
        abstract: String(it.impactStatement ?? ''),
        doi: id ? `10.7554/eLife.${id}` : '',
        venue: 'eLife',
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: id ? `https://elifesciences.org/articles/${encodeURIComponent(id)}` : '',
        pdfUrl: typeof it.pdf === 'string' ? it.pdf : '',
        subjects: subjectsRaw.map((s) => String(s.name ?? '')).filter(Boolean),
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchDryad(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('dryad')!;
  const url = `https://datadryad.org/api/v2/search?q=${encodeURIComponent(q)}&per_page=${rows}`;
  const data = await fetchJson<{ _embedded?: { 'stash:datasets'?: Array<Record<string, unknown>> } }>(url);
  return (data._embedded?.['stash:datasets'] || [])
    .map((d) => {
      const authorsRaw = Array.isArray(d.authors) ? (d.authors as Array<Record<string, unknown>>) : [];
      const authors = authorsRaw
        .map((a) => `${String(a.firstName ?? '').trim()} ${String(a.lastName ?? '').trim()}`.trim())
        .filter(Boolean);
      const doi = typeof d.identifier === 'string' ? d.identifier : '';
      const links = (d._links as Record<string, { href?: string }>) || {};
      const landingUrl = links['stash:html']?.href
        ? safeRelativeJoin('https://datadryad.org', links['stash:html'].href)
        : doi
          ? `https://doi.org/${encodeURIComponent(cleanDoi(doi))}`
          : '';
      return buildPaper(repo, {
        title: String(d.title ?? ''),
        authors,
        year: parseYear(d.publicationDate),
        publishedDate: typeof d.publicationDate === 'string' ? d.publicationDate : null,
        abstract: typeof d.abstract === 'string' ? d.abstract : '',
        doi,
        venue: 'Dryad Digital Repository',
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl,
        pdfUrl: '',
        subjects: Array.isArray(d.keywords) ? (d.keywords as string[]) : ['Dataset'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchCernOpenData(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('cernopendata')!;
  const url = `https://opendata.cern.ch/api/records/?q=${encodeURIComponent(q)}&size=${rows}`;
  const data = await fetchJson<{ hits?: { hits?: Array<{ id?: number | string; metadata?: Record<string, unknown> }> } }>(url);
  return (data.hits?.hits || [])
    .map((h) => {
      const m = h.metadata || {};
      const authorsRaw = Array.isArray(m.authors) ? (m.authors as Array<{ name?: string }>) : [];
      const absObj = m.abstract as { description?: string } | undefined;
      return buildPaper(repo, {
        title: String(m.title ?? ''),
        authors: authorsRaw.map((a) => String(a.name ?? '')).filter(Boolean),
        year: parseYear(m.date_published ?? m.publication_date),
        publishedDate: typeof m.date_published === 'string' ? m.date_published : null,
        abstract: typeof absObj?.description === 'string' ? absObj.description : '',
        doi: typeof m.doi === 'string' ? m.doi : '',
        venue: 'CERN Open Data',
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: h.id ? `https://opendata.cern.ch/record/${encodeURIComponent(String(h.id))}` : '',
        pdfUrl: '',
        subjects: Array.isArray(m.keywords) ? (m.keywords as string[]) : ['Física', 'CERN'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchUsgs(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('usgs')!;
  const url = `https://pubs.er.usgs.gov/pubs-services/publication/?q=${encodeURIComponent(q)}&page_size=${rows}`;
  const data = await fetchJson<{ records?: Array<Record<string, unknown>> }>(url);
  return (data.records || [])
    .map((r) => {
      const links = Array.isArray(r.links) ? (r.links as Array<{ rel?: string; linkType?: { text?: string }; url?: string }>) : [];
      const pdfLink = links.find((l) => String(l.linkType?.text ?? '').toLowerCase().includes('pdf'));
      const indexId = typeof r.indexId === 'string' ? r.indexId : '';
      return buildPaper(repo, {
        title: String(r.title ?? ''),
        authors: [],
        year: parseYear(r.publicationYear),
        publishedDate: r.publicationYear ? String(r.publicationYear) : null,
        abstract: typeof r.docAbstract === 'string' ? r.docAbstract : '',
        doi: typeof r.doi === 'string' ? r.doi : '',
        venue: String((r.publicationType as { text?: string } | undefined)?.text ?? 'USGS'),
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: indexId ? `https://pubs.usgs.gov/publication/${encodeURIComponent(indexId)}` : links[0]?.url || '',
        pdfUrl: pdfLink?.url || '',
        subjects: ['Geociências', 'USGS'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchOsti(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('osti')!;
  const url = `https://www.osti.gov/api/v1/records?q=${encodeURIComponent(q)}&rows=${rows}`;
  const data = await fetchJson<Array<Record<string, unknown>>>(url);
  if (!Array.isArray(data)) return [];
  return data
    .map((r) => {
      const ostiId = String(r.osti_id ?? '');
      const links = Array.isArray(r.links) ? (r.links as Array<{ rel?: string; href?: string }>) : [];
      const fulltext = links.find((l) => l.rel === 'fulltext');
      return buildPaper(repo, {
        title: String(r.title ?? ''),
        authors: Array.isArray(r.authors) ? (r.authors as string[]) : [],
        year: parseYear(r.publication_date),
        publishedDate: typeof r.publication_date === 'string' ? r.publication_date.slice(0, 10) : null,
        abstract: typeof r.description === 'string' ? r.description : '',
        doi: typeof r.doi === 'string' ? r.doi : '',
        venue: String(r.product_type ?? 'OSTI.gov'),
        language: typeof r.language === 'string' ? r.language : 'en',
        openAccess: Boolean(fulltext?.href),
        citationCount: 0,
        landingUrl: ostiId ? `https://www.osti.gov/biblio/${encodeURIComponent(ostiId)}` : '',
        pdfUrl: typeof fulltext?.href === 'string' ? fulltext.href : '',
        subjects: Array.isArray(r.subjects) ? (r.subjects as string[]) : ['Energia'],
        typeHint: typeof r.product_type === 'string' ? r.product_type : undefined,
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchMedlinePlus(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('medlineplus')!;
  const url = `https://wsearch.nlm.nih.gov/ws/query?db=healthTopics&term=${encodeURIComponent(q)}&retmax=${rows}`;
  const xml = await fetchText(url);
  const docs = xml.match(/<document\b[\s\S]*?<\/document>/gi) || [];
  return docs
    .map((doc) => {
      const urlMatch = doc.match(/<document[^>]+url=["']([^"']+)["']/i);
      const getContent = (name: string) => {
        const re = new RegExp(`<content[^>]+name=["']${name}["'][^>]*>([\\s\\S]*?)<\\/content>`, 'i');
        return doc.match(re)?.[1] || '';
      };
      const title = getContent('title');
      const summary = getContent('FullSummary') || getContent('snippet');
      const org = getContent('organizationName') || 'MedlinePlus / NLM';
      const group = getContent('groupName');
      return buildPaper(repo, {
        title,
        authors: [cleanText(org, 80) || 'NLM'],
        year: null,
        publishedDate: null,
        abstract: summary,
        doi: '',
        venue: org,
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: urlMatch?.[1] || '',
        pdfUrl: '',
        subjects: group ? [cleanText(group, 40)] : ['Saúde'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchCinii(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('cinii')!;
  const url = `https://cir.nii.ac.jp/opensearch/all?q=${encodeURIComponent(q)}&format=json&count=${rows}`;
  const data = await fetchJson<{ '@graph'?: Array<{ items?: Array<Record<string, unknown>> }> }>(url);
  const items = data['@graph']?.[0]?.items || [];
  return items
    .map((it) => {
      const creatorsRaw = it['dc:creator'];
      const authors = Array.isArray(creatorsRaw)
        ? creatorsRaw.map((c) => (typeof c === 'string' ? c : String((c as { '@value'?: string })?.['@value'] ?? '')))
        : typeof creatorsRaw === 'string'
          ? [creatorsRaw]
          : [];
      const linkObj = it.link as { '@id'?: string } | undefined;
      const pubDate = String(it['prism:publicationDate'] ?? '');
      return buildPaper(repo, {
        title: String(it.title ?? ''),
        authors: authors.filter(Boolean),
        year: parseYear(pubDate),
        publishedDate: pubDate || null,
        abstract: String(it.description ?? ''),
        doi: '',
        venue: String(it['prism:publicationName'] ?? 'CiNii Research'),
        language: 'ja',
        openAccess: false,
        citationCount: 0,
        landingUrl: linkObj?.['@id'] || String(it['@id'] ?? ''),
        pdfUrl: '',
        subjects: ['Japão', 'Multidisciplinar'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchCaltechData(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('caltechdata')!;
  const url = `https://data.caltech.edu/api/records?q=${encodeURIComponent(q)}&size=${rows}`;
  const data = await fetchJson<{ hits?: { hits?: Array<Record<string, unknown>> } }>(url);
  return (data.hits?.hits || [])
    .map((hit) => {
      const m = (hit.metadata as Record<string, unknown>) || {};
      const creators = Array.isArray(m.creators)
        ? (m.creators as Array<{ person_or_org?: { name?: string }; name?: string }>)
        : [];
      const pids = (hit.pids as { doi?: { identifier?: string } } | undefined) || {};
      const links = (hit.links as { self_html?: string } | undefined) || {};
      const resType = (m.resource_type as { id?: string; title?: { en?: string } } | undefined);
      return buildPaper(repo, {
        title: String(m.title ?? ''),
        authors: creators.map((c) => String(c.person_or_org?.name ?? c.name ?? '')).filter(Boolean),
        year: parseYear(m.publication_date),
        publishedDate: typeof m.publication_date === 'string' ? m.publication_date : null,
        abstract: typeof m.description === 'string' ? m.description : '',
        doi: pids.doi?.identifier || '',
        venue: 'CaltechDATA',
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: links.self_html || '',
        pdfUrl: '',
        subjects: ['Caltech', 'Dataset'],
        typeHint: resType?.title?.en || resType?.id,
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchNber(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('nber')!;
  const url = `https://www.nber.org/api/v1/working_page_listing/contentType/working_paper/_/_/search?page=1&perPage=${rows}&q=${encodeURIComponent(q)}`;
  const data = await fetchJson<{ results?: Array<Record<string, unknown>> }>(url);
  return (data.results || [])
    .map((r) => {
      const rawUrl = typeof r.url === 'string' ? r.url : '';
      const landingUrl = safeRelativeJoin('https://www.nber.org', rawUrl);
      return buildPaper(repo, {
        title: String(r.title ?? ''),
        authors: Array.isArray(r.authors) ? (r.authors as string[]) : [],
        year: parseYear(r.displaydate),
        publishedDate: typeof r.displaydate === 'string' ? r.displaydate : null,
        abstract: typeof r.abstract === 'string' ? r.abstract : '',
        doi: '',
        venue: 'NBER Working Papers',
        language: 'en',
        openAccess: false,
        citationCount: 0,
        landingUrl,
        pdfUrl: '',
        subjects: ['Economia', 'Working Paper'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchUndl(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('undl')!;
  const url = `https://digitallibrary.un.org/search?p=${encodeURIComponent(q)}&of=recjson&rg=${rows}`;
  const data = await fetchJson<Array<Record<string, unknown>>>(url);
  if (!Array.isArray(data)) return [];
  return data
    .map((r) => {
      const titleObj = r.title as { title?: string } | string | undefined;
      const title = typeof titleObj === 'string' ? titleObj : String(titleObj?.title ?? '');
      const authorsRaw = Array.isArray(r.authors)
        ? (r.authors as Array<{ full_name?: string; first_name?: string; last_name?: string } | string>)
        : [];
      const authors = authorsRaw
        .map((a) => (typeof a === 'string' ? a : a.full_name || `${a.first_name ?? ''} ${a.last_name ?? ''}`.trim()))
        .filter(Boolean);
      const absObj = r.abstract as { summary?: string } | string | undefined;
      const abstract = typeof absObj === 'string' ? absObj : String(absObj?.summary ?? '');
      const recid = r.recid ? String(r.recid) : '';
      return buildPaper(repo, {
        title,
        authors,
        year: parseYear(r.creation_date ?? r.publication_date),
        publishedDate: typeof r.creation_date === 'string' ? r.creation_date.slice(0, 10) : null,
        abstract,
        doi: typeof r.doi === 'string' ? r.doi : '',
        venue: 'UN Digital Library',
        language: 'en',
        openAccess: true,
        citationCount: 0,
        landingUrl: recid ? `https://digitallibrary.un.org/record/${encodeURIComponent(recid)}` : '',
        pdfUrl: '',
        subjects: ['ONU', 'Relações Internacionais'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

// ------------------------------------------------------------------
// Generic Reusable Adapters: DSpace 7+ & Dataverse
// ------------------------------------------------------------------
function createDspaceAdapter(repoId: string, baseUrl: string): RepoAdapter {
  return async (q: string, rows: number) => {
    const repo = REPO_MAP.get(repoId)!;
    const url = `${baseUrl}/server/api/discover/search/objects?query=${encodeURIComponent(q)}&size=${rows}`;
    const data = await fetchJson<{
      _embedded?: {
        searchResult?: {
          _embedded?: {
            objects?: Array<{ _embedded?: { indexableObject?: Record<string, unknown> } }>;
          };
        };
      };
    }>(url);
    const objs = data._embedded?.searchResult?._embedded?.objects || [];
    const getMetaVals = (meta: Record<string, Array<{ value?: string }>>, key: string): string[] =>
      Object.prototype.hasOwnProperty.call(meta, key) && Array.isArray(meta[key])
        ? meta[key].map((v) => String(v?.value ?? '')).filter(Boolean)
        : [];

    return objs
      .map((obj) => {
        const idx = obj._embedded?.indexableObject;
        if (!idx) return null;
        const meta = (idx.metadata as Record<string, Array<{ value?: string }>>) || {};
        const title = getMetaVals(meta, 'dc.title')[0] || String(idx.name ?? '');
        const authors = [
          ...getMetaVals(meta, 'dc.contributor.author'),
          ...getMetaVals(meta, 'dc.creator'),
        ];
        const dateVal = getMetaVals(meta, 'dc.date.issued')[0] || getMetaVals(meta, 'dc.date.available')[0] || '';
        const abs = getMetaVals(meta, 'dc.description.abstract')[0] || getMetaVals(meta, 'dc.description')[0] || '';
        const doi = getMetaVals(meta, 'dc.identifier.doi')[0] || '';
        const uri = getMetaVals(meta, 'dc.identifier.uri')[0] || '';
        const lang = getMetaVals(meta, 'dc.language.iso')[0] || getMetaVals(meta, 'dc.language')[0] || '';
        const typeHint = getMetaVals(meta, 'dc.type')[0] || '';
        const subjects = getMetaVals(meta, 'dc.subject');
        const publisher = getMetaVals(meta, 'dc.publisher')[0] || repo.name;
        const handle = typeof idx.handle === 'string' ? idx.handle.trim() : '';
        const safeHandle = /^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)*$/.test(handle) ? handle : '';
        const fallbackUrl = safeHandle ? `${baseUrl}/handle/${safeHandle}` : '';
        return buildPaper(repo, {
          title,
          authors,
          year: parseYear(dateVal),
          publishedDate: dateVal || null,
          abstract: abs,
          doi,
          venue: publisher,
          language: lang || (repo.country === 'Brasil' || repo.country === 'Portugal' ? 'pt' : repo.country === 'Espanha' || repo.country === 'Argentina' ? 'es' : 'en'),
          openAccess: true,
          citationCount: 0,
          landingUrl: uri || fallbackUrl,
          pdfUrl: '',
          subjects,
          typeHint,
        });
      })
      .filter((x): x is AcademicPaperItem => Boolean(x));
  };
}

function createDataverseAdapter(repoId: string, baseUrl: string): RepoAdapter {
  return async (q: string, rows: number) => {
    const repo = REPO_MAP.get(repoId)!;
    const url = `${baseUrl}/api/search?q=${encodeURIComponent(q)}&per_page=${rows}`;
    const data = await fetchJson<{ data?: { items?: Array<Record<string, unknown>> } }>(url);
    const items = data.data?.items || [];
    return items
      .map((it) => {
        const globalId = typeof it.global_id === 'string' ? it.global_id : '';
        const doi = globalId.toLowerCase().startsWith('doi:') ? globalId.slice(4) : '';
        return buildPaper(repo, {
          title: String(it.name ?? ''),
          authors: Array.isArray(it.authors) ? (it.authors as string[]) : [],
          year: parseYear(it.published_at),
          publishedDate: typeof it.published_at === 'string' ? it.published_at.slice(0, 10) : null,
          abstract: typeof it.description === 'string' ? it.description : typeof it.citation === 'string' ? it.citation : '',
          doi,
          venue: String(it.name_of_dataverse ?? it.publisher ?? repo.name),
          language: repo.country === 'Brasil' ? 'pt' : 'en',
          openAccess: true,
          citationCount: 0,
          landingUrl: typeof it.url === 'string' ? it.url : '',
          pdfUrl: '',
          subjects: Array.isArray(it.subjects) ? (it.subjects as string[]) : ['Dataset'],
          typeHint: typeof it.type === 'string' ? it.type : 'dataset',
        });
      })
      .filter((x): x is AcademicPaperItem => Boolean(x));
  };
}

const ADAPTERS: Record<string, RepoAdapter> = {
  // Core (14)
  crossref: searchCrossref,
  arxiv: searchArxiv,
  europepmc: searchEuropePmc,
  doaj: searchDoaj,
  zenodo: (q, rows) => searchZenodo(q, rows),
  plos: searchPlos,
  hal: searchHal,
  datacite: (q, rows) => searchDataCite(q, rows),
  pubmed: (q, rows, field) => searchEntrez('pubmed', 'pubmed', q, rows, field),
  openaire: (q, rows) => searchOpenAire(q, rows),
  eric: searchEric,
  inspire: searchInspire,
  nasa: searchNasa,
  worldbank: (q, rows) => searchWorldBank(q, rows),
  // Batch A (18)
  bdtd: searchBdtd,
  clinicaltrials: (q, rows) => searchClinicalTrials(q, rows),
  pmc: (q, rows, field) => searchEntrez('pmc', 'pmc', q, rows, field),
  ncbibooks: (q, rows, field) => searchEntrez('ncbibooks', 'books', q, rows, field),
  gbif: (q, rows) => searchGbif(q, rows),
  chembl: (q, rows) => searchChembl(q, rows),
  biostudies: (q, rows) => searchBioStudies(q, rows),
  elife: (q, rows) => searchElife(q, rows),
  dryad: (q, rows) => searchDryad(q, rows),
  cernopendata: (q, rows) => searchCernOpenData(q, rows),
  usgs: (q, rows) => searchUsgs(q, rows),
  osti: (q, rows) => searchOsti(q, rows),
  medlineplus: (q, rows) => searchMedlinePlus(q, rows),
  cinii: (q, rows) => searchCinii(q, rows),
  caltechdata: (q, rows) => searchCaltechData(q, rows),
  crossrefbooks: searchCrossrefBooks,
  nber: (q, rows) => searchNber(q, rows),
  undl: (q, rows) => searchUndl(q, rows),
  // Batch B: DSpace 7+ (11)
  ufmg: createDspaceAdapter('ufmg', 'https://repositorio.ufmg.br'),
  ufscar: createDspaceAdapter('ufscar', 'https://repositorio.ufscar.br'),
  ufv: createDspaceAdapter('ufv', 'https://locus.ufv.br'),
  unila: createDspaceAdapter('unila', 'https://dspace.unila.edu.br'),
  unesp: createDspaceAdapter('unesp', 'https://repositorio.unesp.br'),
  ulisboa: createDspaceAdapter('ulisboa', 'https://repositorio.ulisboa.pt'),
  upv: createDspaceAdapter('upv', 'https://riunet.upv.es'),
  cepal: createDspaceAdapter('cepal', 'https://repositorio.cepal.org'),
  conicet: createDspaceAdapter('conicet', 'https://ri.conicet.gov.ar'),
  mitdspace: createDspaceAdapter('mitdspace', 'https://dspace.mit.edu'),
  okrbank: createDspaceAdapter('okrbank', 'https://openknowledge.worldbank.org'),
  // Batch C: Dataverse (12)
  redu: createDataverseAdapter('redu', 'https://redu.unicamp.br'),
  borealis: createDataverseAdapter('borealis', 'https://borealisdata.ca'),
  dataversenl: createDataverseAdapter('dataversenl', 'https://dataverse.nl'),
  dataverseno: createDataverseAdapter('dataverseno', 'https://dataverse.no'),
  heidata: createDataverseAdapter('heidata', 'https://heidata.uni-heidelberg.de'),
  aussda: createDataverseAdapter('aussda', 'https://data.aussda.at'),
  unimi: createDataverseAdapter('unimi', 'https://dataverse.unimi.it'),
  qdr: createDataverseAdapter('qdr', 'https://data.qdr.syr.edu'),
  asu: createDataverseAdapter('asu', 'https://dataverse.asu.edu'),
  fiu: createDataverseAdapter('fiu', 'https://dataverse.fiu.edu'),
  udel: createDataverseAdapter('udel', 'https://dataverse.udel.edu'),
  uva: createDataverseAdapter('uva', 'https://dataverse.lib.virginia.edu'),
};

function normTitle(title: string): string {
  return normMatch(title)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 80);
}

export async function searchRepositories(params: {
  query: string;
  reposParam: string;
  group?: string;
  field?: SearchField;
  lang?: LangFilter;
  docType?: DocTypeFilter;
  sort?: SortMode;
  yearFrom?: number | null;
  yearTo?: number | null;
  oaOnly?: boolean;
  pdfOnly?: boolean;
  limit?: number;
  fresh?: boolean;
}): Promise<RepoSearchResponse> {
  const parsed = parseScholarQuery(params.query);
  const groupParam = (params.group || '').trim().toLowerCase();
  const field: SearchField = params.field || 'all';
  const langFilter: LangFilter = params.lang || 'all';
  const docTypeFilter: DocTypeFilter = params.docType || 'all';
  const sortMode: SortMode = params.sort || 'relevance';

  if (!parsed.raw) {
    return {
      query: '',
      effectiveQuery: '',
      group: groupParam || 'core',
      fetchedAt: new Date().toISOString(),
      cached: false,
      total: 0,
      activeRepos: 0,
      targetedRepos: 0,
      failedRepos: [],
      items: [],
      appliedOperators: {
        exactPhrases: [],
        anyTerms: [],
        excludedTerms: [],
        authorFilter: [],
        titleFilter: [],
        sourceFilter: [],
      },
    };
  }

  let selectedRepos: RepoSourceConfig[] = [];
  if (params.reposParam && params.reposParam !== 'all') {
    const requestedIds = [
      ...new Set(
        params.reposParam
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      ),
    ].slice(0, REPO_SOURCES.length);
    selectedRepos = requestedIds
      .map((id) => REPO_MAP.get(id))
      .filter((r): r is RepoSourceConfig => Boolean(r));
    if (selectedRepos.length === 0) {
      throw new Error('INVALID_REPO');
    }
  } else if (groupParam && groupParam !== 'all') {
    if (!REPO_GROUP_IDS.includes(groupParam as RepoGroup)) {
      throw new Error('INVALID_GROUP');
    }
    selectedRepos = REPO_SOURCES.filter((r) => r.groups.includes(groupParam as RepoGroup));
  } else if (groupParam === 'all') {
    selectedRepos = REPO_SOURCES;
  } else {
    selectedRepos = REPO_SOURCES.filter((r) => r.groups.includes('core'));
  }

  const maxTotal = Math.max(1, Math.min(100, Math.floor(params.limit ?? 60)));
  const upstreamKey = `${parsed.upstreamQuery.toLowerCase()}|${field}|${selectedRepos.map((r) => r.id).sort().join(',')}|${maxTotal}`;
  const cached = repoCache.get(upstreamKey);

  let basePayload: Omit<RepoSearchResponse, 'cached' | 'appliedOperators'>;
  if (!params.fresh && cached && Date.now() - cached.createdAt < CACHE_TTL_MS) {
    basePayload = cached.payload;
  } else {
    const perRepo =
      selectedRepos.length === 1
        ? Math.min(25, maxTotal)
        : selectedRepos.length <= 4
          ? 12
          : selectedRepos.length <= 15
            ? 6
            : selectedRepos.length <= 28
              ? 4
              : 3;

    const results = await runWithConcurrency(
      selectedRepos.map((repo) => () => ADAPTERS[repo.id](parsed.upstreamQuery, perRepo, field)),
      MAX_CONCURRENCY
    );

    const collected: AcademicPaperItem[] = [];
    const failedRepos: string[] = [];
    let activeRepos = 0;

    results.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        activeRepos += 1;
        collected.push(...res.value);
      } else {
        failedRepos.push(selectedRepos[idx].shortName);
      }
    });

    // Round-robin interleave so every responding repository appears prominently
    const byRepo = new Map<string, AcademicPaperItem[]>();
    for (const item of collected) {
      const list = byRepo.get(item.repoId) || [];
      list.push(item);
      byRepo.set(item.repoId, list);
    }

    const interleaved: AcademicPaperItem[] = [];
    let round = 0;
    let added = true;
    while (added && interleaved.length < maxTotal * 4) {
      added = false;
      for (const repo of selectedRepos) {
        const list = byRepo.get(repo.id);
        if (list && list[round]) {
          interleaved.push(list[round]);
          added = true;
        }
      }
      round += 1;
    }

    const seenDois = new Set<string>();
    const seenTitles = new Set<string>();
    const unique: AcademicPaperItem[] = [];
    for (const item of interleaved) {
      const dk = item.doi ? item.doi.toLowerCase() : '';
      const tk = normTitle(item.title);
      if ((dk && seenDois.has(dk)) || (tk.length >= 16 && seenTitles.has(tk))) {
        continue;
      }
      if (dk) seenDois.add(dk);
      if (tk.length >= 16) seenTitles.add(tk);
      unique.push(item);
    }

    basePayload = {
      query: parsed.raw,
      effectiveQuery: parsed.upstreamQuery,
      group: params.reposParam && params.reposParam !== 'all' ? 'custom' : groupParam || 'core',
      fetchedAt: new Date().toISOString(),
      total: unique.length,
      activeRepos,
      targetedRepos: selectedRepos.length,
      failedRepos,
      items: unique,
    };

    if (activeRepos > 0) {
      repoCache.set(upstreamKey, { createdAt: Date.now(), payload: basePayload });
      if (repoCache.size > 40) {
        const oldest = repoCache.keys().next().value;
        if (oldest) repoCache.delete(oldest);
      }
    }
  }

  let filtered = basePayload.items.filter((p) => matchesSearchCriteria(p, parsed, field));

  if (params.yearFrom && Number.isFinite(params.yearFrom)) {
    filtered = filtered.filter((p) => p.year !== null && p.year >= params.yearFrom!);
  }
  if (params.yearTo && Number.isFinite(params.yearTo)) {
    filtered = filtered.filter((p) => p.year !== null && p.year <= params.yearTo!);
  }
  if (params.oaOnly) {
    filtered = filtered.filter((p) => p.openAccess);
  }
  if (params.pdfOnly) {
    filtered = filtered.filter((p) => Boolean(p.pdfUrl));
  }
  if (langFilter !== 'all') {
    filtered = filtered.filter((p) => p.language === langFilter);
  }
  if (docTypeFilter !== 'all') {
    filtered = filtered.filter((p) => p.docType === docTypeFilter);
  }

  if (sortMode === 'year_desc') {
    filtered = [...filtered].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  } else if (sortMode === 'year_asc') {
    filtered = [...filtered].sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
  } else if (sortMode === 'title') {
    filtered = [...filtered].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  } else if (sortMode === 'citations') {
    filtered = [...filtered].sort((a, b) => b.citationCount - a.citationCount);
  }

  filtered = filtered.slice(0, maxTotal);

  return {
    ...basePayload,
    query: parsed.raw,
    effectiveQuery: parsed.upstreamQuery,
    cached: Boolean(!params.fresh && cached && Date.now() - cached.createdAt < CACHE_TTL_MS),
    total: filtered.length,
    items: filtered,
    appliedOperators: {
      exactPhrases: parsed.exactPhrases,
      anyTerms: parsed.anyTerms,
      excludedTerms: parsed.excludedTerms,
      authorFilter: parsed.authorFilter,
      titleFilter: parsed.titleFilter,
      sourceFilter: parsed.sourceFilter,
    },
  };
}
