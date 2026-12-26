export type SlideLayout = 'title' | 'title_content' | 'two_column' | 'section' | 'quote' | 'blank';
export type SlideTransition = 'none' | 'fade' | 'slide';

export interface ImpressTheme {
  id: string;
  name: string;
  bg: string;
  surface: string;
  accent: string;
  text: string;
  muted: string;
}

export interface ImpressSlide {
  id: string;
  layout: SlideLayout;
  title: string;
  subtitle: string;
  body: string; // newline-separated bullets or text
  rightBody: string; // used for two_column layout
  notes: string;
  accentOverride?: string;
}

export interface ImpressDeck {
  id: string;
  title: string;
  themeId: string;
  transition: SlideTransition;
  slides: ImpressSlide[];
  createdAt: string;
  updatedAt: string;
}

export const IMPRESS_STORAGE_KEY = 'wazzima_impress_studio_v1';

export const IMPRESS_THEMES: ImpressTheme[] = [
  {
    id: 'libre-orange',
    name: 'Impress Laranja',
    bg: '#ffffff',
    surface: '#fff7ed',
    accent: '#c2410c',
    text: '#1c1917',
    muted: '#78716c',
  },
  {
    id: 'obsidian-pro',
    name: 'Obsidiana',
    bg: '#0f172a',
    surface: '#1e293b',
    accent: '#38bdf8',
    text: '#f8fafc',
    muted: '#94a3b8',
  },
  {
    id: 'academic-blue',
    name: 'Acadêmico Azul',
    bg: '#f8fafc',
    surface: '#eff6ff',
    accent: '#1d4ed8',
    text: '#0f172a',
    muted: '#475569',
  },
  {
    id: 'forest-clean',
    name: 'Verde Botânico',
    bg: '#fcfdf9',
    surface: '#f0fdf4',
    accent: '#15803d',
    text: '#14261c',
    muted: '#4d6b57',
  },
  {
    id: 'editorial-paper',
    name: 'Papel Editorial',
    bg: '#faf6ef',
    surface: '#f2eadb',
    accent: '#7c2d12',
    text: '#292524',
    muted: '#78716c',
  },
];

export const SLIDE_LAYOUT_LABELS: Record<SlideLayout, string> = {
  title: 'Capa / Título',
  title_content: 'Título e conteúdo',
  two_column: 'Duas colunas',
  section: 'Divisor de seção',
  quote: 'Citação / Destaque',
  blank: 'Livre',
};

export function makeImpressId(prefix = 'sld'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getImpressTheme(themeId: string): ImpressTheme {
  return IMPRESS_THEMES.find((t) => t.id === themeId) ?? IMPRESS_THEMES[0];
}

export function createSlide(layout: SlideLayout = 'title_content', index = 1): ImpressSlide {
  if (layout === 'title') {
    return {
      id: makeImpressId('sld'),
      layout,
      title: 'Título da Apresentação',
      subtitle: 'Subtítulo · Autor · Data',
      body: '',
      rightBody: '',
      notes: '',
    };
  }
  if (layout === 'section') {
    return {
      id: makeImpressId('sld'),
      layout,
      title: `Seção ${index}`,
      subtitle: 'Resumo breve deste bloco',
      body: '',
      rightBody: '',
      notes: '',
    };
  }
  if (layout === 'quote') {
    return {
      id: makeImpressId('sld'),
      layout,
      title: '“A simplicidade é o último grau de sofisticação.”',
      subtitle: '— Autor / Referência',
      body: '',
      rightBody: '',
      notes: '',
    };
  }
  if (layout === 'two_column') {
    return {
      id: makeImpressId('sld'),
      layout,
      title: 'Comparativo',
      subtitle: '',
      body: 'Cenário atual\nPontos fortes\nLimitações observadas',
      rightBody: 'Proposta futura\nMelhorias esperadas\nIndicadores de sucesso',
      notes: '',
    };
  }
  if (layout === 'blank') {
    return {
      id: makeImpressId('sld'),
      layout,
      title: '',
      subtitle: '',
      body: '',
      rightBody: '',
      notes: '',
    };
  }
  return {
    id: makeImpressId('sld'),
    layout,
    title: `Slide ${index}`,
    subtitle: '',
    body: 'Primeiro ponto principal\nSegundo ponto com evidências\nPróximo passo recomendado',
    rightBody: '',
    notes: '',
  };
}

export function createStarterDeck(title = 'Apresentação WazzimaGiygg'): ImpressDeck {
  const now = new Date().toISOString();
  return {
    id: makeImpressId('deck'),
    title,
    themeId: 'libre-orange',
    transition: 'fade',
    slides: [
      {
        id: makeImpressId('sld'),
        layout: 'title',
        title: 'Suíte de Produtividade LibreOffice',
        subtitle: 'Writer · Calc · Impress · Draw · Math',
        body: '',
        rightBody: '',
        notes: 'Apresente rapidamente os aplicativos disponíveis diretamente no WikiDesktop.',
      },
      {
        id: makeImpressId('sld'),
        layout: 'title_content',
        title: 'Agenda da Reunião',
        subtitle: '',
        body: 'Arquitetura de documentos abertos (ODF)\nDemonstração prática do Impress e Draw\nFórmulas científicas no MathML nativo\nExportação para .fodt, .fodp, .fodg e .fodf',
        rightBody: '',
        notes: 'Reserve cerca de 2 minutos por tópico.',
      },
      {
        id: makeImpressId('sld'),
        layout: 'two_column',
        title: 'Padrões Abertos vs. Proprietários',
        subtitle: '',
        body: 'OpenDocument (.fodt/.fodp/.fodg)\nXML legível e auditável\nInteroperabilidade multiplataforma\nSem aprisionamento de fornecedor',
        rightBody: 'Fluxo WazzimaGiygg\nEdição local instantânea\nAutosave no navegador\nExportação HTML, JSON e impressão PDF',
        notes: 'Destaque a vantagem de versionar arquivos Flat ODF em controle de versão.',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export function loadStoredDecks(): ImpressDeck[] {
  try {
    const raw = window.localStorage.getItem(IMPRESS_STORAGE_KEY);
    if (!raw) return [createStarterDeck()];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return [createStarterDeck()];
    const valid = parsed.filter(
      (d): d is ImpressDeck =>
        Boolean(d && typeof d === 'object' && typeof (d as ImpressDeck).id === 'string' && Array.isArray((d as ImpressDeck).slides))
    );
    return valid.length > 0 ? valid : [createStarterDeck()];
  } catch {
    return [createStarterDeck()];
  }
}

export function saveStoredDecks(decks: ImpressDeck[]): void {
  try {
    window.localStorage.setItem(IMPRESS_STORAGE_KEY, JSON.stringify(decks));
  } catch {
    // ignore quota errors
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeFilename(title: string, ext: string): string {
  const slug =
    title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'apresentacao';
  return `${slug}.${ext}`;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportDeckAsJson(deck: ImpressDeck): void {
  const payload = {
    schema: 'wazzima-impress-json/v1',
    exportedAt: new Date().toISOString(),
    deck,
  };
  downloadBlob(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
    safeFilename(deck.title, 'json')
  );
}

/**
 * Exports as Flat OpenDocument Presentation (.fodp), compatible with LibreOffice Impress.
 */
export function exportDeckAsFodp(deck: ImpressDeck): void {
  const theme = getImpressTheme(deck.themeId);
  const pagesXml = deck.slides
    .map((slide, idx) => {
      const bullets = slide.body
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => `<text:p>• ${escapeXml(line)}</text:p>`)
        .join('');
      const rightBullets = slide.rightBody
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => `<text:p>• ${escapeXml(line)}</text:p>`)
        .join('');
      const accent = slide.accentOverride || theme.accent;
      return `
      <draw:page draw:name="Slide_${idx + 1}" draw:style-name="dp1" draw:master-page-name="Default">
        <draw:frame svg:width="24cm" svg:height="2.4cm" svg:x="2cm" svg:y="1.6cm">
          <draw:text-box>
            <text:p text:style-name="P_Title"><text:span text:style-name="T_Accent">${escapeXml(slide.title)}</text:span></text:p>
          </draw:text-box>
        </draw:frame>
        ${
          slide.subtitle
            ? `<draw:frame svg:width="24cm" svg:height="1.6cm" svg:x="2cm" svg:y="4.2cm"><draw:text-box><text:p>${escapeXml(slide.subtitle)}</text:p></draw:text-box></draw:frame>`
            : ''
        }
        ${
          bullets
            ? `<draw:frame svg:width="${slide.layout === 'two_column' ? '11.5cm' : '24cm'}" svg:height="9.5cm" svg:x="2cm" svg:y="5cm"><draw:text-box>${bullets}</draw:text-box></draw:frame>`
            : ''
        }
        ${
          slide.layout === 'two_column' && rightBullets
            ? `<draw:frame svg:width="11.5cm" svg:height="9.5cm" svg:x="14.5cm" svg:y="5cm"><draw:text-box>${rightBullets}</draw:text-box></draw:frame>`
            : ''
        }
        <presentation:notes>
          <draw:frame svg:width="17cm" svg:height="10cm" svg:x="2cm" svg:y="14cm">
            <draw:text-box><text:p>${escapeXml(slide.notes || `Cor de destaque: ${accent}`)}</text:p></draw:text-box>
          </draw:frame>
        </presentation:notes>
      </draw:page>`;
    })
    .join('\n');

  const fodp = `<?xml version="1.0" encoding="UTF-8"?>
<office:document
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"
  xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"
  office:version="1.3"
  office:mimetype="application/vnd.oasis.opendocument.presentation">
  <office:meta>
    <dc:title>${escapeXml(deck.title)}</dc:title>
    <meta:generator>WazzimaGiygg Impress (LibreOffice FODP)</meta:generator>
    <dc:date>${escapeXml(deck.updatedAt)}</dc:date>
  </office:meta>
  <office:automatic-styles>
    <style:page-layout style:name="pm1">
      <style:page-layout-properties fo:page-width="28cm" fo:page-height="15.75cm" style:print-orientation="landscape"/>
    </style:page-layout>
    <style:style style:name="dp1" style:family="drawing-page">
      <style:drawing-page-properties draw:fill="solid" draw:fill-color="${escapeXml(theme.bg)}"/>
    </style:style>
    <style:style style:name="P_Title" style:family="paragraph">
      <style:text-properties fo:font-size="26pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="T_Accent" style:family="text">
      <style:text-properties fo:color="${escapeXml(theme.accent)}"/>
    </style:style>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Default" style:page-layout-name="pm1"/>
  </office:master-styles>
  <office:body>
    <office:presentation>
      ${pagesXml}
    </office:presentation>
  </office:body>
</office:document>`;

  downloadBlob(
    new Blob([fodp], { type: 'application/vnd.oasis.opendocument.presentation;charset=utf-8' }),
    safeFilename(deck.title, 'fodp')
  );
}

export function buildDeckStandaloneHtml(deck: ImpressDeck): string {
  const theme = getImpressTheme(deck.themeId);
  const slidesHtml = deck.slides
    .map((s, i) => {
      const accent = s.accentOverride || theme.accent;
      const lines = (raw: string) =>
        raw
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map((l) => `<li>${escapeHtml(l)}</li>`)
          .join('');
      const inner =
        s.layout === 'title' || s.layout === 'section'
          ? `<div class="center"><div class="bar" style="background:${accent}"></div><h1>${escapeHtml(s.title)}</h1><p class="sub">${escapeHtml(s.subtitle)}</p></div>`
          : s.layout === 'quote'
            ? `<div class="center"><blockquote>${escapeHtml(s.title)}</blockquote><p class="sub">${escapeHtml(s.subtitle)}</p></div>`
            : s.layout === 'two_column'
              ? `<h2 style="color:${accent}">${escapeHtml(s.title)}</h2><div class="cols"><ul>${lines(s.body)}</ul><ul>${lines(s.rightBody)}</ul></div>`
              : `<h2 style="color:${accent}">${escapeHtml(s.title)}</h2><ul>${lines(s.body)}</ul>`;
      return `<section class="slide${i === 0 ? ' active' : ''}" data-index="${i}">${inner}<span class="num">${i + 1} / ${deck.slides.length}</span></section>`;
    })
    .join('\n');

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(deck.title)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#020617;color:${theme.text};font-family:system-ui,-apple-system,sans-serif;height:100vh;display:flex;align-items:center;justify-content:center;overflow:hidden}
.slide{display:none;position:relative;width:min(96vw,1200px);aspect-ratio:16/9;background:${theme.bg};padding:56px 68px;border-radius:8px;box-shadow:0 24px 60px rgba(0,0,0,.45)}
.slide.active{display:flex;flex-direction:column;justify-content:center}
.center{text-align:center;max-width:85%;margin:0 auto}.bar{width:72px;height:6px;margin:0 auto 20px;border-radius:3px}
h1{font-size:clamp(28px,4vw,52px);margin:0 0 14px;line-height:1.12}h2{font-size:clamp(22px,3vw,36px);margin:0 0 22px}
.sub{font-size:clamp(14px,1.8vw,22px);color:${theme.muted};margin:0}
ul{font-size:clamp(14px,1.8vw,22px);line-height:1.65;margin:0;padding-left:28px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:40px}
blockquote{font-size:clamp(20px,2.8vw,34px);font-style:italic;border-left:5px solid ${theme.accent};padding-left:24px;margin:0 0 16px;text-align:left}
.num{position:absolute;right:24px;bottom:18px;font-size:13px;color:${theme.muted}}
.hint{position:fixed;bottom:12px;left:50%;transform:translateX(-50%);font-size:12px;color:#94a3b8}
@media print{body{display:block;background:#fff;height:auto;overflow:visible}.slide{display:flex!important;width:100%;margin:0 auto;box-shadow:none;page-break-after:always}.hint{display:none}}
</style></head><body>${slidesHtml}<div class="hint">Use ← e → ou Espaço para navegar</div><script>
const slides=[...document.querySelectorAll('.slide')];let i=0;
function show(n){slides[i].classList.remove('active');i=(n+slides.length)%slides.length;slides[i].classList.add('active');}
addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' '){e.preventDefault();show(i+1)}if(e.key==='ArrowLeft'){e.preventDefault();show(i-1)}});
</script></body></html>`;
}

export function exportDeckAsHtml(deck: ImpressDeck): void {
  const html = buildDeckStandaloneHtml(deck);
  downloadBlob(
    new Blob([html], { type: 'text/html;charset=utf-8' }),
    safeFilename(deck.title, 'html')
  );
}

export function printDeck(deck: ImpressDeck): void {
  const html = buildDeckStandaloneHtml(deck);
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

export async function importDeckFile(file: File): Promise<ImpressDeck> {
  const raw = await file.text();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'json';
  const baseTitle = file.name.replace(/\.[^.]+$/, '') || 'Apresentação importada';

  if (ext === 'fodp' || ext === 'xml') {
    const parser = new DOMParser();
    const xml = parser.parseFromString(raw, 'application/xml');
    const pages = Array.from(xml.getElementsByTagName('draw:page'));
    if (pages.length === 0) throw new Error('Arquivo FODP sem slides válidos.');
    const slides: ImpressSlide[] = pages.map((p, idx) => {
      const texts = Array.from(p.getElementsByTagName('text:p'))
        .map((t) => (t.textContent || '').trim())
        .filter(Boolean);
      const title = texts[0] || `Slide ${idx + 1}`;
      const body = texts
        .slice(1)
        .map((line) => line.replace(/^[•\-*]\s*/, ''))
        .join('\n');
      return {
        id: makeImpressId('sld'),
        layout: idx === 0 ? 'title' : 'title_content',
        title,
        subtitle: idx === 0 ? texts[1] || '' : '',
        body: idx === 0 ? '' : body,
        rightBody: '',
        notes: '',
      };
    });
    const now = new Date().toISOString();
    return {
      id: makeImpressId('deck'),
      title: baseTitle,
      themeId: 'libre-orange',
      transition: 'fade',
      slides,
      createdAt: now,
      updatedAt: now,
    };
  }

  const parsed = JSON.parse(raw) as { deck?: ImpressDeck } & Partial<ImpressDeck>;
  const candidate = parsed.deck ?? parsed;
  if (!candidate || !Array.isArray(candidate.slides) || candidate.slides.length === 0) {
    throw new Error('Arquivo JSON de apresentação inválido.');
  }
  const now = new Date().toISOString();
  return {
    id: makeImpressId('deck'),
    title: typeof candidate.title === 'string' && candidate.title.trim() ? candidate.title : baseTitle,
    themeId: typeof candidate.themeId === 'string' ? candidate.themeId : 'libre-orange',
    transition:
      candidate.transition === 'fade' || candidate.transition === 'slide' ? candidate.transition : 'none',
    slides: candidate.slides.map((s, idx) => ({
      id: makeImpressId('sld'),
      layout: (s.layout && s.layout in SLIDE_LAYOUT_LABELS ? s.layout : 'title_content') as SlideLayout,
      title: typeof s.title === 'string' ? s.title : `Slide ${idx + 1}`,
      subtitle: typeof s.subtitle === 'string' ? s.subtitle : '',
      body: typeof s.body === 'string' ? s.body : '',
      rightBody: typeof s.rightBody === 'string' ? s.rightBody : '',
      notes: typeof s.notes === 'string' ? s.notes : '',
      accentOverride: typeof s.accentOverride === 'string' ? s.accentOverride : undefined,
    })),
    createdAt: now,
    updatedAt: now,
  };
}
