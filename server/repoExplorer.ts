export interface RepoSourceConfig {
  id: string;
  name: string;
  shortName: string;
  area: string;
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
  language: string;
  openAccess: boolean;
  citationCount: number;
  landingUrl: string;
  pdfUrl: string;
  subjects: string[];
}

export interface RepoSearchResponse {
  query: string;
  fetchedAt: string;
  cached: boolean;
  total: number;
  activeRepos: number;
  failedRepos: string[];
  items: AcademicPaperItem[];
}

// Strict static allowlist of 14 verified live open scientific repositories (zero API keys, zero SSRF)
export const REPO_SOURCES: RepoSourceConfig[] = [
  {
    id: 'crossref',
    name: 'Crossref',
    shortName: 'Crossref',
    area: 'Multidisciplinar',
    description: 'Registro oficial de DOIs para artigos, periódicos, livros e anais.',
    siteUrl: 'https://www.crossref.org',
  },
  {
    id: 'arxiv',
    name: 'arXiv',
    shortName: 'arXiv',
    area: 'Física & Computação',
    description: 'Preprints abertos de Física, Matemática, IA, Estatística e Computação.',
    siteUrl: 'https://arxiv.org',
  },
  {
    id: 'europepmc',
    name: 'Europe PMC',
    shortName: 'Europe PMC',
    area: 'Biomedicina',
    description: 'Literatura biomédica e ciências da vida com textos completos abertos.',
    siteUrl: 'https://europepmc.org',
  },
  {
    id: 'doaj',
    name: 'DOAJ',
    shortName: 'DOAJ',
    area: 'Multidisciplinar',
    description: 'Diretório mundial de periódicos científicos de acesso aberto.',
    siteUrl: 'https://doaj.org',
  },
  {
    id: 'zenodo',
    name: 'Zenodo (CERN)',
    shortName: 'Zenodo',
    area: 'Ciência Aberta',
    description: 'Artigos, relatórios, softwares e conjuntos de dados científicos do CERN.',
    siteUrl: 'https://zenodo.org',
  },
  {
    id: 'plos',
    name: 'PLOS',
    shortName: 'PLOS',
    area: 'Biologia & Saúde',
    description: 'Publicações revisadas por pares em Biologia, Medicina e Sustentabilidade.',
    siteUrl: 'https://plos.org',
  },
  {
    id: 'hal',
    name: 'HAL Archives',
    shortName: 'HAL',
    area: 'Multidisciplinar',
    description: 'Arquivo científico aberto multidisciplinar (França / Europa).',
    siteUrl: 'https://hal.science',
  },
  {
    id: 'datacite',
    name: 'DataCite',
    shortName: 'DataCite',
    area: 'Dados Científicos',
    description: 'Metadados e DOIs de datasets, pesquisas, pré-impressões e softwares.',
    siteUrl: 'https://datacite.org',
  },
  {
    id: 'pubmed',
    name: 'PubMed (NCBI)',
    shortName: 'PubMed',
    area: 'Medicina & Saúde',
    description: 'Base clínica e biomédica da Biblioteca Nacional de Medicina (EUA).',
    siteUrl: 'https://pubmed.ncbi.nlm.nih.gov',
  },
  {
    id: 'openaire',
    name: 'OpenAIRE',
    shortName: 'OpenAIRE',
    area: 'Multidisciplinar',
    description: 'Grafo europeu de publicações e projetos científicos de acesso aberto.',
    siteUrl: 'https://www.openaire.eu',
  },
  {
    id: 'eric',
    name: 'ERIC',
    shortName: 'ERIC',
    area: 'Educação',
    description: 'Artigos, relatórios e pesquisas em Educação e Ciências Sociais.',
    siteUrl: 'https://eric.ed.gov',
  },
  {
    id: 'inspire',
    name: 'INSPIRE-HEP',
    shortName: 'INSPIRE',
    area: 'Física Teórica',
    description: 'Repositório de Física de Altas Energias, Partículas e Cosmologia.',
    siteUrl: 'https://inspirehep.net',
  },
  {
    id: 'nasa',
    name: 'NASA NTRS',
    shortName: 'NASA NTRS',
    area: 'Astronomia & Espaço',
    description: 'Relatórios técnicos, artigos e pesquisas aeroespaciais da NASA.',
    siteUrl: 'https://ntrs.nasa.gov',
  },
  {
    id: 'worldbank',
    name: 'World Bank',
    shortName: 'Banco Mundial',
    area: 'Economia',
    description: 'Estudos, artigos e relatórios sobre economia e desenvolvimento global.',
    siteUrl: 'https://openknowledge.worldbank.org',
  },
];

const REPO_MAP = new Map(REPO_SOURCES.map((r) => [r.id, r]));
const UA = 'WikiDesktop/1.0 (+https://wazzimagiygg.com)';
const REPO_TIMEOUT_MS = 8500;
const CACHE_TTL_MS = 5 * 60 * 1000;
const repoCache = new Map<string, { createdAt: number; payload: Omit<RepoSearchResponse, 'cached'> }>();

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

function safeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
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
  partial: Omit<AcademicPaperItem, 'id' | 'repoId' | 'repoName' | 'area'> & { area?: string }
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
    language: cleanText(partial.language, 16) || '—',
    openAccess: Boolean(partial.openAccess || pdfUrl),
    citationCount: Number.isFinite(partial.citationCount)
      ? Math.max(0, Math.floor(partial.citationCount))
      : 0,
    landingUrl,
    pdfUrl,
    subjects: partial.subjects.map((s) => cleanText(s, 48)).filter(Boolean).slice(0, 6),
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(REPO_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/atom+xml, application/xml, text/xml' },
    signal: AbortSignal.timeout(REPO_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

// ------------------------------------------------------------------
// Individual repository adapters (all zero-key, strictly allowlisted)
// ------------------------------------------------------------------
async function searchCrossref(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('crossref')!;
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=${rows}&mailto=academico@wazzimagiygg.org`;
  const data = await fetchJson<{ message?: { items?: Array<Record<string, unknown>> } }>(url);
  const items = data.message?.items || [];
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
        venue: String(container[0] ?? it.publisher ?? 'Crossref'),
        language: typeof it.language === 'string' ? it.language : 'en',
        openAccess: Boolean(pdfLink),
        citationCount: Number(it['is-referenced-by-count'] ?? 0),
        landingUrl: typeof it.URL === 'string' ? it.URL : '',
        pdfUrl: typeof pdfLink?.URL === 'string' ? pdfLink.URL : '',
        subjects: Array.isArray(it.subject) ? (it.subject as string[]) : [],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchArxiv(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('arxiv')!;
  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(q)}&start=0&max_results=${rows}&sortBy=relevance`;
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

async function searchEuropePmc(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('europepmc')!;
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q)}&format=json&pageSize=${rows}`;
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
      const pdfUrl = pmcid && isOa ? `https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcid}&blobtype=pdf` : '';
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
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchDoaj(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('doaj')!;
  const url = `https://doaj.org/api/search/articles/${encodeURIComponent(q)}?pageSize=${rows}`;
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
        language: journal?.language?.[0] || 'multi',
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
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchPlos(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('plos')!;
  const url = `https://api.plos.org/search?q=everything:${encodeURIComponent(q)}&rows=${rows}&wt=json&fl=id,title_display,author_display,publication_date,abstract,journal,counter_total_all,subject`;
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

async function searchHal(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('hal')!;
  const url = `https://api.archives-ouvertes.fr/search/?q=${encodeURIComponent(q)}&rows=${rows}&wt=json&fl=title_s,authFullName_s,uri_s,doiId_s,publicationDateY_i,abstract_s,journalTitle_s,language_s,fileMain_s,keyword_s`;
  const data = await fetchJson<{ response?: { docs?: Array<Record<string, unknown>> } }>(url);
  const docs = data.response?.docs || [];
  return docs
    .map((d) => {
      const title = Array.isArray(d.title_s) ? String(d.title_s[0] ?? '') : String(d.title_s ?? '');
      const abs = Array.isArray(d.abstract_s) ? String(d.abstract_s[0] ?? '') : String(d.abstract_s ?? '');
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
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchPubMed(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('pubmed')!;
  const sUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(q)}&retmode=json&retmax=${rows}`;
  const searchData = await fetchJson<{ esearchresult?: { idlist?: string[] } }>(sUrl);
  const ids = searchData.esearchresult?.idlist || [];
  if (ids.length === 0) return [];
  const sumUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json`;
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
      return buildPaper(repo, {
        title: String(it.title ?? ''),
        authors: authorsRaw.map((a) => String(a.name ?? '')).filter(Boolean),
        year: parseYear(it.pubdate),
        publishedDate: typeof it.pubdate === 'string' ? it.pubdate : null,
        abstract: `Publicação indexada no PubMed (PMID ${id}) em ${String(it.fulljournalname ?? it.source ?? 'periódico biomédico')}.`,
        doi: doiObj?.value || '',
        venue: String(it.fulljournalname ?? it.source ?? 'PubMed'),
        language: 'en',
        openAccess: Boolean(pmcObj?.value),
        citationCount: 0,
        landingUrl: `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(id)}/`,
        pdfUrl: pmcObj?.value ? `https://pmc.ncbi.nlm.nih.gov/articles/${encodeURIComponent(pmcObj.value)}/pdf/` : '',
        subjects: ['Medicina', 'Biomedicina'],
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
        language: valOf(r.language) || 'multi',
        openAccess: isOa,
        citationCount: 0,
        landingUrl,
        pdfUrl: '',
        subjects: ['Ciência Aberta', 'OpenAIRE'],
      });
    })
    .filter((x): x is AcademicPaperItem => Boolean(x));
}

async function searchEric(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('eric')!;
  const url = `https://api.ies.ed.gov/eric/?search=${encodeURIComponent(q)}&rows=${rows}&format=json`;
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

async function searchInspire(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('inspire')!;
  const url = `https://inspirehep.net/api/literature?q=${encodeURIComponent(q)}&size=${rows}`;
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

async function searchNasa(q: string, rows: number): Promise<AcademicPaperItem[]> {
  const repo = REPO_MAP.get('nasa')!;
  const url = `https://ntrs.nasa.gov/api/citations/search?q=${encodeURIComponent(q)}&page[size]=${rows}`;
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
      const pdfUrl = pdfPath ? (pdfPath.startsWith('http') ? pdfPath : `https://ntrs.nasa.gov${pdfPath}`) : '';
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

const ADAPTERS: Record<string, (q: string, rows: number) => Promise<AcademicPaperItem[]>> = {
  crossref: searchCrossref,
  arxiv: searchArxiv,
  europepmc: searchEuropePmc,
  doaj: searchDoaj,
  zenodo: searchZenodo,
  plos: searchPlos,
  hal: searchHal,
  datacite: searchDataCite,
  pubmed: searchPubMed,
  openaire: searchOpenAire,
  eric: searchEric,
  inspire: searchInspire,
  nasa: searchNasa,
  worldbank: searchWorldBank,
};

function normTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 80);
}

export async function searchRepositories(params: {
  query: string;
  reposParam: string;
  yearFrom?: number | null;
  yearTo?: number | null;
  oaOnly?: boolean;
  limit?: number;
  fresh?: boolean;
}): Promise<RepoSearchResponse> {
  const cleanQuery = params.query.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 120);
  if (!cleanQuery) {
    return {
      query: '',
      fetchedAt: new Date().toISOString(),
      cached: false,
      total: 0,
      activeRepos: 0,
      failedRepos: [],
      items: [],
    };
  }

  let selectedRepos: RepoSourceConfig[] = [];
  if (!params.reposParam || params.reposParam === 'all') {
    selectedRepos = REPO_SOURCES;
  } else {
    const requested = params.reposParam
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    selectedRepos = requested
      .map((id) => REPO_MAP.get(id))
      .filter((r): r is RepoSourceConfig => Boolean(r));
    if (selectedRepos.length === 0) {
      throw new Error('INVALID_REPO');
    }
  }

  const maxTotal = Math.max(1, Math.min(80, Math.floor(params.limit ?? 60)));
  const cacheKey = `${cleanQuery.toLowerCase()}|${selectedRepos.map((r) => r.id).sort().join(',')}|${maxTotal}`;
  const cached = repoCache.get(cacheKey);

  let basePayload: Omit<RepoSearchResponse, 'cached'>;
  if (!params.fresh && cached && Date.now() - cached.createdAt < CACHE_TTL_MS) {
    basePayload = cached.payload;
  } else {
    const perRepo = selectedRepos.length === 1 ? Math.min(25, maxTotal) : selectedRepos.length <= 4 ? 12 : 6;
    const results = await Promise.allSettled(
      selectedRepos.map((repo) => ADAPTERS[repo.id](cleanQuery, perRepo))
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
    while (added && interleaved.length < maxTotal * 2) {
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
      if (unique.length >= maxTotal) break;
    }

    basePayload = {
      query: cleanQuery,
      fetchedAt: new Date().toISOString(),
      total: unique.length,
      activeRepos,
      failedRepos,
      items: unique,
    };

    if (activeRepos > 0) {
      repoCache.set(cacheKey, { createdAt: Date.now(), payload: basePayload });
      if (repoCache.size > 40) {
        const oldest = repoCache.keys().next().value;
        if (oldest) repoCache.delete(oldest);
      }
    }
  }

  let filtered = basePayload.items;
  if (params.yearFrom && Number.isFinite(params.yearFrom)) {
    filtered = filtered.filter((p) => p.year !== null && p.year >= params.yearFrom!);
  }
  if (params.yearTo && Number.isFinite(params.yearTo)) {
    filtered = filtered.filter((p) => p.year !== null && p.year <= params.yearTo!);
  }
  if (params.oaOnly) {
    filtered = filtered.filter((p) => p.openAccess);
  }

  return {
    ...basePayload,
    cached: Boolean(!params.fresh && cached && Date.now() - cached.createdAt < CACHE_TTL_MS),
    total: filtered.length,
    items: filtered,
  };
}
