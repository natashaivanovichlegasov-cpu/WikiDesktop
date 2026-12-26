export type DocPageSize = 'a4' | 'letter' | 'legal';
export type DocOrientation = 'portrait' | 'landscape';
export type DocMarginPreset = 'normal' | 'narrow' | 'moderate' | 'wide';

export interface DocCommentReply {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface DocComment {
  id: string;
  quote: string;
  text: string;
  author: string;
  createdAt: string;
  resolved: boolean;
  replies: DocCommentReply[];
}

export interface DocRevision {
  id: string;
  label: string;
  savedAt: string;
  contentHtml: string;
  wordCount: number;
}

export interface TextDocument {
  id: string;
  title: string;
  contentHtml: string;
  pageSize: DocPageSize;
  orientation: DocOrientation;
  marginPreset: DocMarginPreset;
  headerText: string;
  footerText: string;
  showPageNumbers: boolean;
  zoom: number; // 50..200
  comments: DocComment[];
  revisions: DocRevision[];
  starred: boolean;
  pageColor: string;
  columns: 1 | 2;
  watermarkText?: string;
  showPageBorder?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DocReadabilityStats extends DocStats {
  sentences: number;
  syllables: number;
  fleschPtBr: number;
  fleschLevel: string;
  headingsCount: number;
  tablesCount: number;
  imagesCount: number;
  linksCount: number;
  footnotesCount: number;
}

export interface DocStats {
  words: number;
  chars: number;
  charsNoSpaces: number;
  paragraphs: number;
  readingTimeMin: number;
  estimatedPages: number;
}

export interface DocOutlineItem {
  level: 1 | 2 | 3 | 4;
  text: string;
  index: number;
}

export const DOC_STORAGE_KEY = 'wazzima_docs_studio_v1';

export const DOC_PAGE_SIZES: Record<
  DocPageSize,
  { label: string; wPx: number; hPx: number; cssSize: string }
> = {
  a4: { label: 'A4 (21 × 29,7 cm)', wPx: 794, hPx: 1123, cssSize: 'A4' },
  letter: { label: 'Carta (21,6 × 27,9 cm)', wPx: 816, hPx: 1056, cssSize: 'letter' },
  legal: { label: 'Ofício (21,6 × 35,6 cm)', wPx: 816, hPx: 1344, cssSize: 'legal' },
};

export const DOC_MARGIN_PRESETS: Record<
  DocMarginPreset,
  { label: string; topPx: number; rightPx: number; bottomPx: number; leftPx: number; cssMm: string }
> = {
  normal: {
    label: 'Normal (2,5 cm)',
    topPx: 76,
    rightPx: 76,
    bottomPx: 76,
    leftPx: 76,
    cssMm: '22mm',
  },
  narrow: {
    label: 'Estreita (1,27 cm)',
    topPx: 42,
    rightPx: 42,
    bottomPx: 42,
    leftPx: 42,
    cssMm: '12.7mm',
  },
  moderate: {
    label: 'Moderada',
    topPx: 72,
    rightPx: 54,
    bottomPx: 72,
    leftPx: 54,
    cssMm: '20mm 16mm',
  },
  wide: {
    label: 'Larga (3,8 cm)',
    topPx: 92,
    rightPx: 114,
    bottomPx: 92,
    leftPx: 114,
    cssMm: '26mm 32mm',
  },
};

export const DOC_FONTS: Array<{ label: string; value: string }> = [
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Inter / Sans', value: 'Inter, system-ui, -apple-system, sans-serif' },
  { label: 'Calibri', value: 'Calibri, Candara, Segoe UI, sans-serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Georgia', value: 'Georgia, Cambria, serif' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", Helvetica, sans-serif' },
  { label: 'Palatino', value: '"Palatino Linotype", "Book Antiqua", Palatino, serif' },
  { label: 'Courier New', value: '"Courier New", Courier, monospace' },
  { label: 'Comic Sans MS', value: '"Comic Sans MS", cursive, sans-serif' },
  { label: 'Impact', value: 'Impact, Haettenschweiler, sans-serif' },
];

export const DOC_FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 64];

export const DOC_TEXT_COLORS = [
  '#0f172a',
  '#334155',
  '#64748b',
  '#dc2626',
  '#ea580c',
  '#ca8a04',
  '#16a34a',
  '#0284c7',
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#78350f',
];

export const DOC_HIGHLIGHT_COLORS = [
  'transparent',
  '#fef08a',
  '#bbf7d0',
  '#bae6fd',
  '#ddd6fe',
  '#fbcfe8',
  '#fed7aa',
  '#fecaca',
  '#e2e8f0',
];

export const DOC_PAGE_COLORS = [
  { label: 'Branco', value: '#ffffff' },
  { label: 'Papel creme', value: '#fdfbf4' },
  { label: 'Gelo suave', value: '#f4f8fc' },
  { label: 'Cinza claro', value: '#f1f5f9' },
  { label: 'Menta suave', value: '#f2fbf5' },
  { label: 'Rosa suave', value: '#fdf4f6' },
];

export const DOC_SPECIAL_CHARS = [
  '©', '®', '™', '§', '¶', '†', '‡', '•', '…', '—', '–', '«', '»',
  '“', '”', '‘', '’', '±', '×', '÷', '≈', '≠', '≤', '≥', '∞', '√',
  '∑', 'π', 'Ω', 'Δ', '°', 'µ', '€', '£', '¥', '¢', '←', '→', '↑',
  '↓', '↔', '✓', '✕', '★', '☆', '♠', '♣', '♥', '♦',
];

export interface DocTemplateDef {
  id: string;
  name: string;
  description: string;
  category: string;
  title: string;
  headerText: string;
  footerText: string;
  contentHtml: string;
}

export const DOC_TEMPLATES: DocTemplateDef[] = [
  {
    id: 'blank',
    name: 'Documento em branco',
    description: 'Página limpa pronta para escrever.',
    category: 'Básico',
    title: 'Documento sem título',
    headerText: '',
    footerText: '',
    contentHtml: '<p><br></p>',
  },
  {
    id: 'executive-report',
    name: 'Relatório Executivo',
    description: 'Estrutura completa com resumo, indicadores e próximos passos.',
    category: 'Negócios',
    title: 'Relatório Executivo — Trimestre Atual',
    headerText: 'Relatório Executivo · Uso Interno',
    footerText: 'Documento confidencial',
    contentHtml: `
      <h1 style="color:#1e3a8a;">Relatório Executivo</h1>
      <p style="color:#64748b;"><em>Resumo estratégico de resultados, metas e recomendações</em></p>
      <hr>
      <h2>1. Sumário Executivo</h2>
      <p>Apresente aqui os principais destaques do período, destacando conquistas relevantes, variação de desempenho e decisões recomendadas para a liderança.</p>
      <h2>2. Indicadores-Chave (KPIs)</h2>
      <table style="width:100%; border-collapse:collapse; margin:12px 0;">
        <thead>
          <tr style="background:#eff6ff;">
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Indicador</th>
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Meta</th>
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Realizado</th>
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Status</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="border:1px solid #cbd5e1; padding:8px;">Receita recorrente</td>
            <td style="border:1px solid #cbd5e1; padding:8px;">R$ 250.000</td>
            <td style="border:1px solid #cbd5e1; padding:8px;">R$ 268.400</td>
            <td style="border:1px solid #cbd5e1; padding:8px; color:#15803d;"><strong>Acima da meta</strong></td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1; padding:8px;">Satisfação (NPS)</td>
            <td style="border:1px solid #cbd5e1; padding:8px;">70</td>
            <td style="border:1px solid #cbd5e1; padding:8px;">74</td>
            <td style="border:1px solid #cbd5e1; padding:8px; color:#15803d;"><strong>Excelente</strong></td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1; padding:8px;">Prazo médio de entrega</td>
            <td style="border:1px solid #cbd5e1; padding:8px;">5 dias</td>
            <td style="border:1px solid #cbd5e1; padding:8px;">5,4 dias</td>
            <td style="border:1px solid #cbd5e1; padding:8px; color:#b45309;"><strong>Atenção</strong></td>
          </tr>
        </tbody>
      </table>
      <h2>3. Próximos Passos</h2>
      <ul>
        <li>Consolidar o plano de expansão para o próximo trimestre.</li>
        <li>Otimizar fluxos operacionais que impactam prazos de entrega.</li>
        <li>Agendar revisão mensal de métricas com todas as equipes.</li>
      </ul>
      <blockquote><p><strong>Nota:</strong> Utilize a aba <em>Revisão</em> para registrar comentários e a barra de ferramentas para exportar em formato Word (.doc) ou imprimir em PDF.</p></blockquote>
    `,
  },
  {
    id: 'resume',
    name: 'Currículo Profissional',
    description: 'Layout moderno e limpo pronto para personalizar.',
    category: 'Carreira',
    title: 'Currículo — Seu Nome',
    headerText: '',
    footerText: 'Currículo atualizado',
    contentHtml: `
      <h1 style="margin-bottom:4px;">SEU NOME COMPLETO</h1>
      <p style="color:#2563eb; margin-top:0;"><strong>Cargo / Especialidade</strong> · Cidade, Estado · email@exemplo.com · (00) 00000-0000</p>
      <hr>
      <h2>Resumo Profissional</h2>
      <p>Profissional com experiência em projetos digitais, colaboração em equipe e entrega de soluções orientadas a resultados. Buscando contribuir com inovação, qualidade e clareza técnica.</p>
      <h2>Experiência Profissional</h2>
      <h3>Empresa Exemplo — Cargo Sênior</h3>
      <p style="color:#64748b;"><em>Jan 2023 – Atual</em></p>
      <ul>
        <li>Liderou iniciativas de melhoria de desempenho e experiência do usuário.</li>
        <li>Reduziu tempo de entrega de projetos em 30% por meio de automações.</li>
        <li>Mentorou novos integrantes e documentou processos internos.</li>
      </ul>
      <h3>Outra Organização — Especialista</h3>
      <p style="color:#64748b;"><em>Mar 2020 – Dez 2022</em></p>
      <ul>
        <li>Desenvolveu relatórios executivos e painéis de acompanhamento.</li>
        <li>Atuou junto às áreas de produto e suporte em demandas estratégicas.</li>
      </ul>
      <h2>Formação Acadêmica</h2>
      <p><strong>Bacharelado em Área Relacionada</strong> — Universidade Exemplo (2016 – 2020)</p>
      <h2>Competências</h2>
      <p>Comunicação estratégica · Gestão de projetos · Análise de dados · Redação técnica · Inglês avançado</p>
    `,
  },
  {
    id: 'meeting-notes',
    name: 'Ata de Reunião',
    description: 'Pauta, decisões e tabela de tarefas com responsáveis.',
    category: 'Produtividade',
    title: 'Ata de Reunião — Alinhamento Semanal',
    headerText: 'Ata de Reunião',
    footerText: '',
    contentHtml: `
      <h1>Ata de Reunião</h1>
      <p><strong>Data:</strong> ${new Date().toLocaleDateString('pt-BR')} &nbsp;|&nbsp; <strong>Local / Link:</strong> Sala Principal &nbsp;|&nbsp; <strong>Horário:</strong> 10:00 – 11:00</p>
      <p><strong>Participantes:</strong> Equipe de Produto, Engenharia, Design</p>
      <hr>
      <h2>Pauta Discutida</h2>
      <ol>
        <li>Revisão das entregas concluídas na semana anterior.</li>
        <li>Definição de prioridades para o próximo ciclo.</li>
        <li>Riscos identificados e pontos de bloqueio.</li>
      </ol>
      <h2>Decisões Registradas</h2>
      <ul>
        <li>Aprovado o novo cronograma de lançamento para o fim do mês.</li>
        <li>Priorizado o refinamento de usabilidade antes de novas funcionalidades.</li>
      </ul>
      <h2>Plano de Ação</h2>
      <table style="width:100%; border-collapse:collapse; margin:12px 0;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Tarefa</th>
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Responsável</th>
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Prazo</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="border:1px solid #cbd5e1; padding:8px;">Atualizar documentação final</td>
            <td style="border:1px solid #cbd5e1; padding:8px;">Ana Silva</td>
            <td style="border:1px solid #cbd5e1; padding:8px;">Sexta-feira</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1; padding:8px;">Validar testes de aceitação</td>
            <td style="border:1px solid #cbd5e1; padding:8px;">Carlos Souza</td>
            <td style="border:1px solid #cbd5e1; padding:8px;">Segunda-feira</td>
          </tr>
        </tbody>
      </table>
    `,
  },
  {
    id: 'academic-paper',
    name: 'Artigo Acadêmico (ABNT)',
    description: 'Estrutura com resumo, seções numeradas e referências.',
    category: 'Educação',
    title: 'Artigo Acadêmico — Título do Trabalho',
    headerText: '',
    footerText: 'Formato acadêmico',
    contentHtml: `
      <p style="text-align:center;"><strong>INSTITUIÇÃO DE ENSINO SUPERIOR</strong><br>CURSO / DEPARTAMENTO</p>
      <h1 style="text-align:center; font-size:18pt;">TÍTULO DO ARTIGO CIENTÍFICO</h1>
      <p style="text-align:right; color:#475569;"><em>Nome do(a) Autor(a)</em></p>
      <hr>
      <h2>Resumo</h2>
      <p style="text-align:justify;">Este trabalho apresenta uma análise detalhada sobre o tema proposto, descrevendo os objetivos principais, a metodologia adotada e os resultados obtidos ao longo da pesquisa.</p>
      <p><strong>Palavras-chave:</strong> Palavra 1. Palavra 2. Palavra 3.</p>
      <h2>1. Introdução</h2>
      <p style="text-align:justify;">Contextualize o problema de pesquisa, apresentando sua relevância acadêmica e prática, bem como o objetivo geral do estudo.</p>
      <h2>2. Metodologia</h2>
      <p style="text-align:justify;">Descreva os procedimentos metodológicos, fontes de dados e ferramentas empregadas na investigação.</p>
      <h2>3. Resultados e Discussão</h2>
      <p style="text-align:justify;">Apresente os principais achados, comparando-os com a literatura existente.</p>
      <h2>4. Conclusão</h2>
      <p style="text-align:justify;">Sintetize as contribuições do estudo e sugira caminhos para pesquisas futuras.</p>
      <h2>Referências</h2>
      <p>SOBRENOME, Nome. <em>Título da obra</em>. Cidade: Editora, Ano.</p>
    `,
  },
  {
    id: 'formal-letter',
    name: 'Carta Formal',
    description: 'Modelo clássico de correspondência profissional.',
    category: 'Básico',
    title: 'Carta Formal',
    headerText: '',
    footerText: '',
    contentHtml: `
      <p style="text-align:right;">Cidade, ${new Date().toLocaleDateString('pt-BR')}</p>
      <p><br></p>
      <p>Prezado(a) Sr.(a) <strong>[Nome do Destinatário]</strong>,<br>[Cargo / Departamento]<br>[Nome da Instituição]</p>
      <p><br></p>
      <p style="text-align:justify;">Venho por meio desta apresentar, de forma clara e objetiva, o assunto referente a [descrever o tema principal].</p>
      <p style="text-align:justify;">Coloco-me à inteira disposição para esclarecer eventuais dúvidas ou agendar uma conversa no melhor horário para ambas as partes.</p>
      <p><br></p>
      <p>Atenciosamente,</p>
      <p><br><br></p>
      <p><strong>[Seu Nome]</strong><br>[Seu Cargo / Contato]</p>
    `,
  },
];

export function makeDocId(prefix = 'doc'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDocumentFromTemplate(tpl: DocTemplateDef = DOC_TEMPLATES[0]): TextDocument {
  const now = new Date().toISOString();
  return {
    id: makeDocId('doc'),
    title: tpl.title,
    contentHtml: tpl.contentHtml,
    pageSize: 'a4',
    orientation: 'portrait',
    marginPreset: 'normal',
    headerText: tpl.headerText,
    footerText: tpl.footerText,
    showPageNumbers: true,
    zoom: 100,
    comments: [],
    revisions: [],
    starred: false,
    pageColor: '#ffffff',
    columns: 1,
    watermarkText: '',
    showPageBorder: false,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Strips potentially unsafe elements/attributes when importing external HTML or .doc files.
 */
export function sanitizeDocHtml(rawHtml: string): string {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, 'text/html');
  parsed
    .querySelectorAll(
      'script, iframe, object, embed, form, meta, link, style, svg, math, base, template, noscript'
    )
    .forEach((el) => {
      el.remove();
    });

  const stripControlChars = (value: string) =>
    value.replace(/[\u0000-\u0020\u007f-\u009f]+/g, '');

  const isSafeUrl = (rawValue: string, allowDataImage: boolean): boolean => {
    const cleaned = stripControlChars(rawValue).toLowerCase();
    if (!cleaned) return true;
    if (cleaned.startsWith('#') || (cleaned.startsWith('/') && !cleaned.startsWith('//'))) {
      return true;
    }
    if (
      cleaned.startsWith('http://') ||
      cleaned.startsWith('https://') ||
      cleaned.startsWith('mailto:')
    ) {
      return true;
    }
    if (
      allowDataImage &&
      /^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(cleaned)
    ) {
      return true;
    }
    return false;
  };

  parsed.querySelectorAll('*').forEach((el) => {
    const tag = el.tagName.toLowerCase();
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (
        name.startsWith('on') ||
        name === 'srcdoc' ||
        name === 'formaction' ||
        name === 'xlink:href' ||
        name === 'action'
      ) {
        el.removeAttribute(attr.name);
      } else if (name === 'href') {
        if (!isSafeUrl(attr.value, false)) {
          el.removeAttribute(attr.name);
        }
      } else if (name === 'src') {
        if (!isSafeUrl(attr.value, tag === 'img')) {
          el.removeAttribute(attr.name);
        }
      }
    });
  });
  return parsed.body.innerHTML || '<p><br></p>';
}

export function loadStoredDocs(): TextDocument[] {
  try {
    const raw = window.localStorage.getItem(DOC_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((d): d is TextDocument => Boolean(d && typeof d === 'object' && typeof (d as TextDocument).id === 'string'))
      .map((d) => ({
        ...d,
        title: typeof d.title === 'string' && d.title.trim() ? d.title : 'Documento sem título',
        contentHtml: typeof d.contentHtml === 'string' ? d.contentHtml : '<p><br></p>',
        pageSize: d.pageSize in DOC_PAGE_SIZES ? d.pageSize : 'a4',
        orientation: d.orientation === 'landscape' ? 'landscape' : 'portrait',
        marginPreset: d.marginPreset in DOC_MARGIN_PRESETS ? d.marginPreset : 'normal',
        headerText: typeof d.headerText === 'string' ? d.headerText : '',
        footerText: typeof d.footerText === 'string' ? d.footerText : '',
        showPageNumbers: d.showPageNumbers !== false,
        zoom: typeof d.zoom === 'number' ? Math.max(50, Math.min(200, d.zoom)) : 100,
        comments: Array.isArray(d.comments) ? d.comments : [],
        revisions: Array.isArray(d.revisions) ? d.revisions : [],
        starred: Boolean(d.starred),
        pageColor: typeof d.pageColor === 'string' ? d.pageColor : '#ffffff',
        columns: d.columns === 2 ? 2 : 1,
        watermarkText: typeof d.watermarkText === 'string' ? d.watermarkText : '',
        showPageBorder: Boolean(d.showPageBorder),
      }));
  } catch {
    return [];
  }
}

export function saveStoredDocs(docs: TextDocument[]): void {
  try {
    window.localStorage.setItem(DOC_STORAGE_KEY, JSON.stringify(docs));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function computeDocStats(html: string): DocStats {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  const text = (tmp.innerText || tmp.textContent || '').replace(/\u00a0/g, ' ');
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const chars = text.length;
  const charsNoSpaces = text.replace(/\s+/g, '').length;
  const paragraphs = Math.max(
    1,
    tmp.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote').length
  );
  const readingTimeMin = Math.max(1, Math.ceil(words / 200));
  const estimatedPages = Math.max(1, Math.ceil(Math.max(1, words) / 420));
  return { words, chars, charsNoSpaces, paragraphs, readingTimeMin, estimatedPages };
}

export function extractDocOutline(html: string): DocOutlineItem[] {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  const items: DocOutlineItem[] = [];
  tmp.querySelectorAll('h1, h2, h3, h4').forEach((el, index) => {
    const text = (el.textContent || '').trim();
    if (!text) return;
    const tag = el.tagName.toLowerCase();
    const level = (tag === 'h1' ? 1 : tag === 'h2' ? 2 : tag === 'h3' ? 3 : 4) as 1 | 2 | 3 | 4;
    items.push({ level, text, index });
  });
  return items;
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function estimateSyllablesPtBr(word: string): number {
  const cleaned = word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
  if (!cleaned) return 0;
  if (cleaned.length <= 3) return 1;
  const groups = cleaned.match(/[aeiou]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

/**
 * Computes extended LibreOffice Writer-style statistics including
 * Flesch Reading Ease adapted for Brazilian Portuguese (Martins et al.).
 */
export function computeReadabilityPtBr(html: string): DocReadabilityStats {
  const base = computeDocStats(html);
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  const text = (tmp.innerText || tmp.textContent || '').replace(/\u00a0/g, ' ').trim();
  const sentences = text
    ? Math.max(1, text.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim().length > 0).length)
    : 0;
  const tokens = text ? text.split(/\s+/).filter(Boolean) : [];
  const syllables = tokens.reduce((sum, tok) => sum + estimateSyllablesPtBr(tok), 0);
  const fleschRaw =
    base.words > 0 && sentences > 0
      ? 248.835 - 1.015 * (base.words / sentences) - 84.6 * (syllables / base.words)
      : 0;
  const fleschPtBr = base.words > 0 ? Math.max(0, Math.min(100, Math.round(fleschRaw))) : 0;
  let fleschLevel = 'Sem texto suficiente';
  if (base.words >= 5) {
    if (fleschPtBr >= 75) fleschLevel = 'Muito fácil';
    else if (fleschPtBr >= 50) fleschLevel = 'Fácil / Adequado';
    else if (fleschPtBr >= 25) fleschLevel = 'Moderadamente difícil';
    else fleschLevel = 'Técnico / Difícil';
  }
  return {
    ...base,
    sentences,
    syllables,
    fleschPtBr,
    fleschLevel,
    headingsCount: tmp.querySelectorAll('h1, h2, h3, h4').length,
    tablesCount: tmp.querySelectorAll('table').length,
    imagesCount: tmp.querySelectorAll('img').length,
    linksCount: tmp.querySelectorAll('a[href]').length,
    footnotesCount: tmp.querySelectorAll('aside[data-footnote="true"], .doc-footnote').length,
  };
}

/**
 * Generates an automatic Table of Contents (Sumário) HTML block from H1-H4 headings.
 */
export function buildTocHtml(contentHtml: string): string {
  const outline = extractDocOutline(contentHtml);
  if (outline.length === 0) {
    return (
      '<div class="doc-toc" style="border:1px solid #cbd5e1;background:#f8fafc;padding:12px 16px;margin:12px 0;border-radius:4px;">' +
      '<p style="margin:0 0 6px;font-weight:bold;font-size:11pt;color:#1e3a8a;">Sumário</p>' +
      '<p style="margin:0;color:#64748b;font-size:9.5pt;"><em>Adicione títulos (Título 1 a 4) ao documento e insira o sumário novamente.</em></p>' +
      '</div><p><br></p>'
    );
  }
  const items = outline
    .map((item, idx) => {
      const indent = (item.level - 1) * 16;
      const weight = item.level === 1 ? '600' : '400';
      return `<li style="margin:3px 0 3px ${indent}px;font-weight:${weight};color:#1e293b;list-style:none;">${idx + 1}. ${escapeHtmlText(item.text)}</li>`;
    })
    .join('');
  return (
    '<div class="doc-toc" style="border:1px solid #cbd5e1;background:#f8fafc;padding:12px 16px;margin:12px 0;border-radius:4px;">' +
    '<p style="margin:0 0 8px;font-weight:bold;font-size:11.5pt;color:#1e3a8a;border-bottom:1px solid #e2e8f0;padding-bottom:4px;">Sumário</p>' +
    `<ul style="margin:0;padding:0;font-size:10pt;">${items}</ul>` +
    '</div><p><br></p>'
  );
}

function buildStandaloneHtml(doc: TextDocument, forWord: boolean): string {
  const pageDef = DOC_PAGE_SIZES[doc.pageSize];
  const marginDef = DOC_MARGIN_PRESETS[doc.marginPreset];
  const pageCss = `${pageDef.cssSize} ${doc.orientation}`;
  const headerBlock = doc.headerText
    ? `<div class="doc-header">${escapeHtmlText(doc.headerText)}</div>`
    : '';
  const footerBlock = doc.footerText
    ? `<div class="doc-footer">${escapeHtmlText(doc.footerText)}</div>`
    : '';
  const watermarkBlock = doc.watermarkText?.trim()
    ? `<div class="doc-watermark">${escapeHtmlText(doc.watermarkText.trim())}</div>`
    : '';
  const wordNs = forWord
    ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"'
    : '';
  const borderCss = doc.showPageBorder ? 'border: 1.5px solid #475569; padding: 18px;' : '';

  return `<!DOCTYPE html><html lang="pt-BR"${wordNs}><head><meta charset="utf-8"><title>${escapeHtmlText(
    doc.title
  )}</title><style>
@page { size: ${pageCss}; margin: ${marginDef.cssMm}; }
body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; background: ${doc.pageColor}; line-height: 1.5; font-size: 11pt; position: relative; ${borderCss} }
h1 { font-size: 20pt; margin: 14px 0 8px; }
h2 { font-size: 15pt; margin: 12px 0 6px; color: #1e293b; }
h3 { font-size: 12.5pt; margin: 10px 0 4px; color: #334155; }
p { margin: 0 0 8px; }
blockquote { border-left: 3px solid #3b82f6; margin: 10px 0; padding: 6px 14px; color: #334155; background: #f8fafc; }
table { border-collapse: collapse; width: 100%; margin: 10px 0; }
th, td { border: 1px solid #cbd5e1; padding: 6px 10px; }
th { background: #f1f5f9; }
img { max-width: 100%; height: auto; }
.doc-body { ${doc.columns === 2 ? 'column-count: 2; column-gap: 28px;' : ''} }
.doc-header { font-size: 9pt; color: #64748b; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 18px; }
.doc-footer { font-size: 9pt; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 6px; margin-top: 24px; }
.doc-watermark { position: fixed; top: 45%; left: 50%; transform: translate(-50%, -50%) rotate(-32deg); font-size: 54pt; font-weight: 700; letter-spacing: 0.14em; color: rgba(100,116,139,0.12); pointer-events: none; white-space: nowrap; z-index: 0; }
.doc-footnote { border-top: 1px solid #cbd5e1; font-size: 9pt; color: #475569; margin-top: 14px; padding-top: 6px; }
.doc-page-break { page-break-before: always; break-before: page; border: 0; margin: 0; }
@media print {
  .doc-header { position: running(header); }
  body { background: #fff !important; }
}
</style></head><body>${watermarkBlock}${headerBlock}<div class="doc-body">${doc.contentHtml}</div>${footerBlock}</body></html>`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function safeDocFilename(title: string, ext: string): string {
  const slug =
    title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'documento';
  return `${slug}.${ext}`;
}

export function exportDocAsWord(doc: TextDocument): void {
  const html = buildStandaloneHtml(doc, true);
  triggerDownload(
    new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' }),
    safeDocFilename(doc.title, 'doc')
  );
}

export function exportDocAsHtml(doc: TextDocument): void {
  const html = buildStandaloneHtml(doc, false);
  triggerDownload(
    new Blob([html], { type: 'text/html;charset=utf-8' }),
    safeDocFilename(doc.title, 'html')
  );
}

function htmlInlineToOdf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeXml(node.textContent || '');
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const inner = () => Array.from(el.childNodes).map(htmlInlineToOdf).join('');
  if (tag === 'strong' || tag === 'b') return `<text:span text:style-name="T_Bold">${inner()}</text:span>`;
  if (tag === 'em' || tag === 'i') return `<text:span text:style-name="T_Italic">${inner()}</text:span>`;
  if (tag === 'u') return `<text:span text:style-name="T_Underline">${inner()}</text:span>`;
  if (tag === 'br') return '<text:line-break/>';
  if (tag === 'a') {
    const href = el.getAttribute('href') || '';
    return `<text:a xlink:type="simple" xlink:href="${escapeXml(href)}">${inner()}</text:a>`;
  }
  return inner();
}

function htmlBlockToOdf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const txt = (node.textContent || '').trim();
    return txt ? `<text:p>${escapeXml(txt)}</text:p>` : '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (/^h[1-4]$/.test(tag)) {
    const level = tag[1];
    return `<text:h text:outline-level="${level}" text:style-name="Heading_${level}">${htmlInlineToOdf(el)}</text:h>`;
  }
  if (tag === 'ul' || tag === 'ol') {
    const items = Array.from(el.children)
      .filter((c) => c.tagName.toLowerCase() === 'li')
      .map((li) => `<text:list-item><text:p>${htmlInlineToOdf(li)}</text:p></text:list-item>`)
      .join('');
    return `<text:list>${items}</text:list>`;
  }
  if (tag === 'table') {
    const rows = Array.from(el.querySelectorAll('tr'))
      .map((tr) => {
        const cells = Array.from(tr.querySelectorAll('th,td'))
          .map(
            (cell) =>
              `<table:table-cell office:value-type="string"><text:p>${htmlInlineToOdf(cell)}</text:p></table:table-cell>`
          )
          .join('');
        return `<table:table-row>${cells}</table:table-row>`;
      })
      .join('');
    const maxCols = Math.max(
      1,
      ...Array.from(el.querySelectorAll('tr')).map((tr) => tr.querySelectorAll('th,td').length)
    );
    return `<table:table>${'<table:table-column/>'.repeat(maxCols)}${rows}</table:table>`;
  }
  if (tag === 'hr') {
    return '<text:p text:style-name="Horizontal_Rule"/>';
  }
  if (tag === 'blockquote' || tag === 'div' || tag === 'aside') {
    const children = Array.from(el.childNodes).map(htmlBlockToOdf).join('');
    return children || `<text:p>${htmlInlineToOdf(el)}</text:p>`;
  }
  return `<text:p>${htmlInlineToOdf(el)}</text:p>`;
}

/**
 * Exports the document as Flat OpenDocument Text (.fodt), natively opened by LibreOffice Writer.
 */
export function exportDocAsFodt(doc: TextDocument): void {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(doc.contentHtml, 'text/html');
  const bodyXml = Array.from(parsed.body.childNodes).map(htmlBlockToOdf).join('\n      ');
  const stats = computeDocStats(doc.contentHtml);
  const fodt = `<?xml version="1.0" encoding="UTF-8"?>
<office:document
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  xmlns:xlink="http://www.w3.org/1999/xlink"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"
  office:version="1.3"
  office:mimetype="application/vnd.oasis.opendocument.text">
  <office:meta>
    <dc:title>${escapeXml(doc.title)}</dc:title>
    <meta:generator>WazzimaGiygg Writer (LibreOffice FODT)</meta:generator>
    <meta:creation-date>${escapeXml(doc.createdAt)}</meta:creation-date>
    <dc:date>${escapeXml(doc.updatedAt)}</dc:date>
    <meta:document-statistic meta:page-count="${stats.estimatedPages}" meta:paragraph-count="${stats.paragraphs}" meta:word-count="${stats.words}" meta:character-count="${stats.chars}"/>
  </office:meta>
  <office:automatic-styles>
    <style:style style:name="T_Bold" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
    <style:style style:name="T_Italic" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>
    <style:style style:name="T_Underline" style:family="text"><style:text-properties style:text-underline-style="solid"/></style:style>
    <style:style style:name="Horizontal_Rule" style:family="paragraph"><style:paragraph-properties fo:border-bottom="0.75pt solid #94a3b8"/></style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>
      ${doc.headerText ? `<text:p><text:span text:style-name="T_Italic">${escapeXml(doc.headerText)}</text:span></text:p>` : ''}
      ${bodyXml || '<text:p/>'}
      ${doc.footerText ? `<text:p><text:span text:style-name="T_Italic">${escapeXml(doc.footerText)}</text:span></text:p>` : ''}
    </office:text>
  </office:body>
</office:document>`;
  triggerDownload(
    new Blob([fodt], { type: 'application/vnd.oasis.opendocument.text;charset=utf-8' }),
    safeDocFilename(doc.title, 'fodt')
  );
}

export function exportDocAsText(doc: TextDocument): void {
  const tmp = document.createElement('div');
  tmp.innerHTML = doc.contentHtml;
  const text = tmp.innerText || tmp.textContent || '';
  triggerDownload(
    new Blob([text], { type: 'text/plain;charset=utf-8' }),
    safeDocFilename(doc.title, 'txt')
  );
}

function htmlNodeToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const inner = () => Array.from(el.childNodes).map(htmlNodeToMarkdown).join('');

  switch (tag) {
    case 'h1':
      return `\n# ${inner().trim()}\n\n`;
    case 'h2':
      return `\n## ${inner().trim()}\n\n`;
    case 'h3':
      return `\n### ${inner().trim()}\n\n`;
    case 'h4':
      return `\n#### ${inner().trim()}\n\n`;
    case 'strong':
    case 'b':
      return `**${inner()}**`;
    case 'em':
    case 'i':
      return `*${inner()}*`;
    case 'u':
      return `<u>${inner()}</u>`;
    case 's':
    case 'strike':
    case 'del':
      return `~~${inner()}~~`;
    case 'code':
      return `\`${inner()}\``;
    case 'br':
      return '\n';
    case 'hr':
      return '\n---\n\n';
    case 'a':
      return `[${inner()}](${el.getAttribute('href') || ''})`;
    case 'img':
      return `![${el.getAttribute('alt') || 'imagem'}](${el.getAttribute('src') || ''})`;
    case 'blockquote':
      return `\n> ${inner().trim().replace(/\n/g, '\n> ')}\n\n`;
    case 'li':
      return `- ${inner().trim()}\n`;
    case 'ul':
    case 'ol':
      return `\n${inner()}\n`;
    case 'p':
    case 'div':
      return `${inner().trim()}\n\n`;
    default:
      return inner();
  }
}

export function exportDocAsMarkdown(doc: TextDocument): void {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(doc.contentHtml, 'text/html');
  const md = Array.from(parsed.body.childNodes)
    .map(htmlNodeToMarkdown)
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  triggerDownload(
    new Blob([`# ${doc.title}\n\n${md}\n`], { type: 'text/markdown;charset=utf-8' }),
    safeDocFilename(doc.title, 'md')
  );
}

/**
 * Exports a rich structured JSON representation of the document (wazzima-docs-json/v1),
 * including metadata, stats, outline headings, plain text, HTML, comments, and revisions.
 */
export function exportDocAsJson(doc: TextDocument): void {
  const parser = new DOMParser();
  const parsed = parser.parseFromString(doc.contentHtml, 'text/html');
  const plainText = (parsed.body.textContent ?? '').replace(/\u00a0/g, ' ').trim();
  const tables = Array.from(parsed.body.querySelectorAll('table')).map((tbl) =>
    Array.from(tbl.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.querySelectorAll('th,td')).map((cell) => (cell.textContent ?? '').trim())
    )
  );
  const payload = {
    schema: 'wazzima-docs-json/v1',
    exportedAt: new Date().toISOString(),
    document: {
      id: doc.id,
      title: doc.title,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      pageSize: doc.pageSize,
      orientation: doc.orientation,
      marginPreset: doc.marginPreset,
      columns: doc.columns,
      pageColor: doc.pageColor,
      headerText: doc.headerText,
      footerText: doc.footerText,
      showPageNumbers: doc.showPageNumbers,
      watermarkText: doc.watermarkText ?? '',
      showPageBorder: Boolean(doc.showPageBorder),
      stats: computeDocStats(doc.contentHtml),
      readability: computeReadabilityPtBr(doc.contentHtml),
      outline: extractDocOutline(doc.contentHtml),
      tables,
      plainText,
      contentHtml: doc.contentHtml,
      comments: doc.comments,
      revisions: doc.revisions,
    },
  };
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
    safeDocFilename(doc.title, 'json')
  );
}

/**
 * Prints the document cleanly via a hidden iframe (no window.open popup blocker issues).
 */
export function printDocument(doc: TextDocument): void {
  const html = buildStandaloneHtml(doc, false);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentWindow?.document;
  if (!frameDoc) {
    document.body.removeChild(iframe);
    return;
  }
  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}

function simpleMarkdownToHtml(md: string): string {
  const escape = escapeHtmlText;
  return md
    .split(/\r?\n/)
    .map((line) => {
      if (/^####\s+/.test(line)) return `<h4>${escape(line.replace(/^####\s+/, ''))}</h4>`;
      if (/^###\s+/.test(line)) return `<h3>${escape(line.replace(/^###\s+/, ''))}</h3>`;
      if (/^##\s+/.test(line)) return `<h2>${escape(line.replace(/^##\s+/, ''))}</h2>`;
      if (/^#\s+/.test(line)) return `<h1>${escape(line.replace(/^#\s+/, ''))}</h1>`;
      if (/^---+$/.test(line.trim())) return '<hr>';
      if (/^>\s+/.test(line)) return `<blockquote><p>${escape(line.replace(/^>\s+/, ''))}</p></blockquote>`;
      if (!line.trim()) return '<p><br></p>';
      let html = escape(line)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/~~(.+?)~~/g, '<s>$1</s>')
        .replace(/`(.+?)`/g, '<code>$1</code>');
      if (/^[-*]\s+/.test(line)) return `<ul><li>${html.replace(/^[-*]\s+/, '')}</li></ul>`;
      return `<p>${html}</p>`;
    })
    .join('');
}

function parseOdfInlineToHtml(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeHtmlText(node.textContent || '');
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const el = node as Element;
  const local = el.localName.toLowerCase();
  const inner = () => Array.from(el.childNodes).map(parseOdfInlineToHtml).join('');
  if (local === 'line-break') return '<br>';
  if (local === 's') return '&nbsp;';
  if (local === 'tab') return '&emsp;';
  if (local === 'a') {
    const href = el.getAttribute('xlink:href') || el.getAttribute('href') || '';
    return `<a href="${escapeHtmlText(href)}">${inner()}</a>`;
  }
  if (local === 'span') {
    const style = el.getAttribute('text:style-name') || el.getAttribute('style-name') || '';
    if (/bold/i.test(style)) return `<strong>${inner()}</strong>`;
    if (/italic/i.test(style)) return `<em>${inner()}</em>`;
    if (/underline/i.test(style)) return `<u>${inner()}</u>`;
  }
  return inner();
}

function parseFodtToHtml(xmlRaw: string): { title?: string; contentHtml: string } {
  const parser = new DOMParser();
  const xml = parser.parseFromString(xmlRaw, 'application/xml');
  const titleEl = xml.getElementsByTagName('dc:title')[0] || xml.getElementsByTagName('title')[0];
  const bodyEl =
    xml.getElementsByTagName('office:text')[0] || xml.getElementsByTagName('text')[0];
  if (!bodyEl) {
    throw new Error('Arquivo FODT inválido.');
  }
  const blocks: string[] = [];
  Array.from(bodyEl.children).forEach((child) => {
    const local = child.localName.toLowerCase();
    if (local === 'h') {
      const lvl = Math.min(4, Math.max(1, Number(child.getAttribute('text:outline-level') || '1')));
      blocks.push(`<h${lvl}>${parseOdfInlineToHtml(child)}</h${lvl}>`);
    } else if (local === 'p') {
      const inner = parseOdfInlineToHtml(child);
      blocks.push(inner ? `<p>${inner}</p>` : '<p><br></p>');
    } else if (local === 'list') {
      const items = Array.from(child.children)
        .filter((li) => li.localName.toLowerCase() === 'list-item')
        .map((li) => `<li>${parseOdfInlineToHtml(li)}</li>`)
        .join('');
      blocks.push(`<ul>${items}</ul>`);
    } else if (local === 'table') {
      const rows = Array.from(child.children)
        .filter((r) => r.localName.toLowerCase() === 'table-row')
        .map((r) => {
          const cells = Array.from(r.children)
            .filter((c) => c.localName.toLowerCase() === 'table-cell')
            .map((c) => `<td style="border:1px solid #cbd5e1;padding:6px 10px;">${parseOdfInlineToHtml(c)}</td>`)
            .join('');
          return `<tr>${cells}</tr>`;
        })
        .join('');
      blocks.push(`<table style="border-collapse:collapse;width:100%;margin:10px 0;"><tbody>${rows}</tbody></table>`);
    }
  });
  return {
    title: titleEl?.textContent?.trim() || undefined,
    contentHtml: sanitizeDocHtml(blocks.join('') || '<p><br></p>'),
  };
}

export async function importDocFile(file: File): Promise<{ title: string; contentHtml: string }> {
  const raw = await file.text();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'txt';
  const baseTitle = file.name.replace(/\.[^.]+$/, '') || 'Documento importado';

  if (ext === 'fodt' || ext === 'xml') {
    const parsed = parseFodtToHtml(raw);
    return { title: parsed.title || baseTitle, contentHtml: parsed.contentHtml };
  }
  if (ext === 'json') {
    try {
      const parsed = JSON.parse(raw) as {
        schema?: string;
        title?: string;
        contentHtml?: string;
        plainText?: string;
        document?: { title?: string; contentHtml?: string; plainText?: string };
      };
      const docObj = parsed.document ?? parsed;
      if (typeof docObj.contentHtml === 'string') {
        return {
          title: docObj.title || baseTitle,
          contentHtml: sanitizeDocHtml(docObj.contentHtml),
        };
      }
      if (typeof docObj.plainText === 'string') {
        return {
          title: docObj.title || baseTitle,
          contentHtml: docObj.plainText
            .split(/\r?\n/)
            .map((line) => (line.trim() ? `<p>${escapeHtmlText(line)}</p>` : '<p><br></p>'))
            .join(''),
        };
      }
      return {
        title: baseTitle,
        contentHtml: `<pre><code>${escapeHtmlText(JSON.stringify(parsed, null, 2))}</code></pre>`,
      };
    } catch {
      throw new Error('Arquivo JSON inválido.');
    }
  }
  if (ext === 'html' || ext === 'htm' || ext === 'doc') {
    return { title: baseTitle, contentHtml: sanitizeDocHtml(raw) };
  }
  if (ext === 'md' || ext === 'markdown') {
    return { title: baseTitle, contentHtml: simpleMarkdownToHtml(raw) };
  }
  const paragraphs = raw
    .split(/\r?\n/)
    .map((line) => (line.trim() ? `<p>${escapeHtmlText(line)}</p>` : '<p><br></p>'))
    .join('');
  return { title: baseTitle, contentHtml: paragraphs || '<p><br></p>' };
}
