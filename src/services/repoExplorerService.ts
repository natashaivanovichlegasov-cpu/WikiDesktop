import type { User } from 'firebase/auth';
import { BLUEPRINT_LIMITS, slugify, truncate } from '../lib/validation';
import type { WikiNamespace, WikiPage, WikiPageStatus } from '../types/wiki';
import { createWikiPage, type CreatePagePayload } from './wikiService';

export interface RepoSourceInfo {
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

export interface AcademicCollectionPack {
  id: string;
  label: string;
  query: string;
  description: string;
}

export const ACADEMIC_COLLECTION_PACKS: AcademicCollectionPack[] = [
  {
    id: 'ai-ml',
    label: 'Inteligência Artificial',
    query: 'machine learning transformer',
    description: 'Redes neurais, LLMs e aprendizado de máquina',
  },
  {
    id: 'quantum',
    label: 'Física Quântica',
    query: 'quantum computing',
    description: 'Computação quântica, emaranhamento e óptica',
  },
  {
    id: 'biomed',
    label: 'Biotecnologia & Saúde',
    query: 'crispr gene therapy',
    description: 'Genômica, terapêutica e biomedicina',
  },
  {
    id: 'climate',
    label: 'Clima & Energia',
    query: 'renewable energy climate',
    description: 'Sustentabilidade, matriz energética e clima',
  },
  {
    id: 'brasil',
    label: 'Ciência no Brasil',
    query: 'Brazil biodiversity amazon',
    description: 'Pesquisas sobre biodiversidade e ciência brasileira',
  },
  {
    id: 'space',
    label: 'Astronomia & Espaço',
    query: 'exoplanet james webb',
    description: 'Astrofísica, missões espaciais e cosmologia',
  },
  {
    id: 'education',
    label: 'Educação & Sociedade',
    query: 'open science education',
    description: 'Pedagogia, ciência aberta e políticas educacionais',
  },
];

export type CitationFormat = 'abnt' | 'apa' | 'vancouver' | 'mla' | 'chicago' | 'bibtex';

export async function fetchRepoSources(signal?: AbortSignal): Promise<RepoSourceInfo[]> {
  const res = await fetch('/api/repos/sources', { signal });
  if (!res.ok) throw new Error('Não foi possível listar os repositórios científicos.');
  const data = (await res.json()) as { sources?: RepoSourceInfo[] };
  return Array.isArray(data.sources) ? data.sources : [];
}

export async function searchAcademicRepos(params: {
  query: string;
  repo?: string;
  yearFrom?: number | null;
  yearTo?: number | null;
  oaOnly?: boolean;
  limit?: number;
  fresh?: boolean;
  signal?: AbortSignal;
}): Promise<RepoSearchResponse> {
  const sp = new URLSearchParams();
  sp.set('q', params.query.trim().slice(0, 120));
  sp.set('repo', params.repo || 'all');
  if (params.yearFrom) sp.set('yearFrom', String(params.yearFrom));
  if (params.yearTo) sp.set('yearTo', String(params.yearTo));
  if (params.oaOnly) sp.set('oaOnly', '1');
  sp.set('limit', String(params.limit ?? 60));
  if (params.fresh) sp.set('fresh', '1');

  const res = await fetch(`/api/repos/search?${sp.toString()}`, {
    signal: params.signal,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Não foi possível consultar os repositórios científicos no momento.');
  }
  return (await res.json()) as RepoSearchResponse;
}

export function isSafeAcademicUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getPaperCode(paper: AcademicPaperItem): string {
  if (paper.doi) {
    const clean = paper.doi.replace(/[^a-zA-Z0-9._/-]/g, '').slice(0, 34);
    return truncate(`DOI:${clean}`, BLUEPRINT_LIMITS.infoboxCodeMax);
  }
  return truncate(`ART-${paper.id.replace(/^paper-/i, '')}`, BLUEPRINT_LIMITS.infoboxCodeMax);
}

export function findExistingPaperPage(
  paper: AcademicPaperItem,
  existingPages: WikiPage[]
): WikiPage | undefined {
  const code = getPaperCode(paper);
  const titleKey = paper.title.trim().toLowerCase();
  return existingPages.find(
    (p) =>
      (p.infoboxCode && p.infoboxCode === code) ||
      (p.title.trim().toLowerCase() === titleKey &&
        p.categories.some((c) => c.toLowerCase().includes('científ') || c.toLowerCase().includes('cientif')))
  );
}

function formatAbntAuthor(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].toUpperCase();
  const last = parts.pop()!.toUpperCase();
  return `${last}, ${parts.join(' ')}`;
}

function formatApaAuthor(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  const last = parts.pop()!;
  const initials = parts.map((p) => `${p[0]?.toUpperCase() || ''}.`).join(' ');
  return `${last}, ${initials}`;
}

export function generatePaperCitations(
  paper: AcademicPaperItem
): Record<CitationFormat, string> {
  const authors = paper.authors.length > 0 ? paper.authors : [paper.repoName];
  const year = paper.year ? String(paper.year) : 's.d.';
  const doiUrl = paper.doi ? `https://doi.org/${paper.doi}` : paper.landingUrl;
  const venue = paper.venue || paper.repoName;
  const firstAuthorSurname = (authors[0].split(/\s+/).pop() || 'autor')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
  const bibKey = `${firstAuthorSurname}${paper.year || 'nd'}`;

  const abntAuthors =
    authors.length <= 3
      ? authors.map(formatAbntAuthor).join('; ')
      : `${formatAbntAuthor(authors[0])} et al.`;
  const apaAuthors = authors.slice(0, 5).map(formatApaAuthor).join(', ') + (authors.length > 5 ? ', et al.' : '');
  const vancouverAuthors =
    authors.slice(0, 6).join(', ') + (authors.length > 6 ? ', et al.' : '');
  const mlaAuthors =
    authors.length === 1
      ? formatAbntAuthor(authors[0]).replace(/^([A-ZÀ-Ú]+)/, (m) => m[0] + m.slice(1).toLowerCase())
      : authors.length === 2
        ? `${authors[0]}, and ${authors[1]}`
        : `${authors[0]}, et al.`;

  return {
    abnt: `${abntAuthors}. ${paper.title}. ${venue}, ${year}.${doiUrl ? ` Disponível em: ${doiUrl}.` : ''}`,
    apa: `${apaAuthors} (${year}). ${paper.title}. ${venue}.${doiUrl ? ` ${doiUrl}` : ''}`,
    vancouver: `${vancouverAuthors}. ${paper.title}. ${venue}. ${year}.${paper.doi ? ` doi:${paper.doi}` : ''}`,
    mla: `${mlaAuthors}. "${paper.title}." ${venue}, ${year}.${doiUrl ? ` ${doiUrl}` : ''}`,
    chicago: `${authors.join(', ')}. "${paper.title}." ${venue} (${year}).${doiUrl ? ` ${doiUrl}.` : ''}`,
    bibtex: `@article{${bibKey},\n  title = {${paper.title}},\n  author = {${authors.join(' and ')}},\n  journal = {${venue}},\n  year = {${year}}${paper.doi ? `,\n  doi = {${paper.doi}}` : ''}${doiUrl ? `,\n  url = {${doiUrl}}` : ''}\n}`,
  };
}

export function buildAcademicPagePayload(
  paper: AcademicPaperItem,
  namespace: WikiNamespace,
  status: WikiPageStatus
): CreatePagePayload {
  const code = getPaperCode(paper);
  const yearLabel = paper.year ? String(paper.year) : 's.d.';
  const citations = generatePaperCitations(paper);
  const safeLanding = isSafeAcademicUrl(paper.landingUrl) ? paper.landingUrl : '';
  const safePdf = isSafeAcademicUrl(paper.pdfUrl) ? paper.pdfUrl : '';
  const authorsText = paper.authors.length > 0 ? paper.authors.join(', ') : 'Autoria institucional';
  const cleanCell = (v: string) => v.replace(/\|/g, '—');

  const lines = [
    '[[info]]',
    `**Artigo científico importado** — Repositório: **${paper.repoName}** | Ano: **${yearLabel}** | Acesso: **${paper.openAccess ? 'Acesso Aberto' : 'Registro Bibliográfico'}**`,
    '[[/info]]',
    '',
    '== Resumo (Abstract) ==',
    '',
    paper.abstract || 'Resumo não disponibilizado diretamente pelo repositório de origem.',
    '',
    '== Ficha Bibliográfica ==',
    '',
    '|| Campo || Informação ||',
    `|| Título || ${cleanCell(paper.title)} ||`,
    `|| Autores || ${cleanCell(authorsText)} ||`,
    `|| Ano || ${yearLabel} ||`,
    `|| Veículo / Periódico || ${cleanCell(paper.venue)} ||`,
    `|| Repositório || ${cleanCell(paper.repoName)} ||`,
    `|| Área || ${cleanCell(paper.area)} ||`,
    `|| Idioma || ${cleanCell(paper.language)} ||`,
    `|| DOI || ${paper.doi ? cleanCell(paper.doi) : '—'} ||`,
    `|| Citações reportadas || ${paper.citationCount} ||`,
    `|| Código na Wiki || ${code} ||`,
    '',
    '== Citações Prontas ==',
    '',
    `**ABNT:** ${citations.abnt}`,
    '',
    `**APA 7:** ${citations.apa}`,
    '',
    '[[spoiler|Exportar citação em BibTeX]]',
    '```bibtex',
    citations.bibtex,
    '```',
    '[[/spoiler]]',
    '',
    '== Acesso ao Documento Original ==',
    '',
  ];

  if (safeLanding) {
    lines.push(`- [Abrir registro em ${paper.repoName}](${safeLanding})`);
  }
  if (safePdf) {
    lines.push(`- [Baixar PDF completo (Acesso Aberto)](${safePdf})`);
  }
  if (!safeLanding && !safePdf) {
    lines.push(`- Registro localizado no repositório **${paper.repoName}**.`);
  }

  const tags = [
    'cientifico',
    'academico',
    slugify(paper.repoId).slice(0, 24),
    slugify(paper.area).slice(0, 24),
    ...(paper.openAccess ? ['acesso-aberto'] : []),
  ];

  const shortHash = paper.id.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 12);
  const slugInput = slugify(`${namespace}:artigo-${shortHash}-${slugify(paper.title).slice(0, 68)}`);

  return {
    slugInput,
    namespace,
    title: truncate(paper.title, BLUEPRINT_LIMITS.titleMax),
    subtitle: truncate(`${paper.repoName} · ${yearLabel} · ${authorsText}`, BLUEPRINT_LIMITS.subtitleMax),
    summary: truncate(`Importado de ${paper.repoName} (${yearLabel}): ${paper.abstract || paper.title}`, BLUEPRINT_LIMITS.summaryMax),
    content: lines.join('\n'),
    infoboxTitle: truncate(paper.title, BLUEPRINT_LIMITS.infoboxTitleMax),
    infoboxType: 'Artigo Científico',
    infoboxStatus: paper.openAccess ? 'Acesso Aberto' : 'Referência',
    infoboxOrigin: truncate(paper.repoName, BLUEPRINT_LIMITS.infoboxOriginMax),
    infoboxEra: yearLabel,
    infoboxCode: code,
    infoboxBanner: '',
    tags,
    categories: ['Artigos Científicos', truncate(paper.area, 40) || 'Multidisciplinar'],
    status,
  };
}

export interface ImportPapersResult {
  importedIds: string[];
  createdPageIds: string[];
  skippedCount: number;
  failed: Array<{ title: string; error: string }>;
}

export async function importAcademicPapers(params: {
  user: User;
  papers: AcademicPaperItem[];
  existingPages: WikiPage[];
  namespace: WikiNamespace;
  status: WikiPageStatus;
  onProgress?: (current: number, total: number, title: string) => void;
}): Promise<ImportPapersResult> {
  const { user, papers, existingPages, namespace, status, onProgress } = params;
  const importedIds: string[] = [];
  const createdPageIds: string[] = [];
  const failed: Array<{ title: string; error: string }> = [];
  let skippedCount = 0;

  const seenCodes = new Set(existingPages.map((p) => p.infoboxCode).filter(Boolean));
  const seenTitles = new Set(
    existingPages
      .filter((p) => p.categories.some((c) => c.toLowerCase().includes('científ') || c.toLowerCase().includes('cientif')))
      .map((p) => p.title.trim().toLowerCase())
  );

  for (let i = 0; i < papers.length; i += 1) {
    const paper = papers[i];
    onProgress?.(i + 1, papers.length, paper.title);
    const code = getPaperCode(paper);
    const titleKey = paper.title.trim().toLowerCase();
    if (seenCodes.has(code) || seenTitles.has(titleKey)) {
      skippedCount += 1;
      continue;
    }
    try {
      const payload = buildAcademicPagePayload(paper, namespace, status);
      const pageId = await createWikiPage(user, payload);
      seenCodes.add(code);
      seenTitles.add(titleKey);
      importedIds.push(paper.id);
      createdPageIds.push(pageId);
    } catch (err) {
      failed.push({
        title: paper.title,
        error: err instanceof Error ? err.message : 'Falha ao salvar artigo no Firestore.',
      });
    }
  }

  return { importedIds, createdPageIds, skippedCount, failed };
}
