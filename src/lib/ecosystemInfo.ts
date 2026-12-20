export interface EcosystemRepositoryInfo {
  id: string;
  name: string;
  displayTitle: string;
  repoUrl: string;
  domain: string;
  demoUrl: string;
  language: string;
  license: string;
  version?: string;
  createdAt: string;
  pushedAt: string;
  description: string;
  stack: string[];
  footerCopyright: string;
  footerLicenses: string[];
  footerCompliance: string[];
  footerBadges: string[];
  footerLinks: Array<{ label: string; url?: string }>;
  footerNotes: string;
  dpoContact?: string;
}

export const SYSTEM_FOLDER_METADATA = {
  folderName: 'sistema',
  location: 'Raiz (/) › sistema',
  typeLabel: 'Pasta de Sistema (WazzimaGiygg Core)',
  ecosystemName: 'Ecossistema WazzimaGiygg',
  portalUrl: 'https://wazzimagiygg.com',
  corePortalUrl: 'https://core.wazzimagiygg.com',
  dpoEmail: 'pedrohenriquecardonaperes@gmail.com',
  dataRetention: '6 meses (Art. 15 da Lei nº 12.965/2014 — Marco Civil da Internet)',
  policyVersion: '2026.1-LGPD-MCI',
  coreNotice: '© 2026 WazzimaGiygg — wazzimagiygg.com',
  complianceSummary: [
    'LGPD — Lei nº 13.709/2018 (privacidade, portabilidade e anonimização de dados)',
    'Marco Civil da Internet — Lei nº 12.965/2014 e Decreto nº 8.771/2016',
    'RGPD (UE 2016/679), ePrivacy, DSA e NIS2 (referenciados no NotMediaWiki-Beta-)',
  ],
  subfolders: [
    { path: 'sistema/extensões/extensões', role: 'Arquivos de Aplicação Editáveis (.app)' },
    { path: 'sistema/config', role: 'Arquivos de texto de configuração (.json)' },
  ],
} as const;

export const WAZZIMAGIYGG_REPOSITORIES: EcosystemRepositoryInfo[] = [
  {
    id: 'wiki-wazzimagiygg-world',
    name: 'Wiki-WazzimaGiygg-World',
    displayTitle: 'WikiWazzimaGiygg',
    repoUrl: 'https://github.com/WazzimaGiygg/Wiki-WazzimaGiygg-World',
    domain: 'wikiwazzimagiygg.wazzimagiygg.com',
    demoUrl: 'https://wiki-wazzima-giygg-world.vercel.app',
    language: 'TypeScript',
    license: 'CC BY-SA 4.0 (conteúdo) / GPLv2 (ref. rodapé)',
    version: 'WZM1.9 (Update WZM1.9 · ciclo até 10/12/2026)',
    createdAt: '16/11/2026',
    pushedAt: '19/12/2026',
    description:
      'Reimplementação moderna do MediaWiki em TypeScript e React, adaptando a arquitetura clássica PHP/SQL para Firebase Firestore com suporte completo à sintaxe wikitexto, histórico de edições e páginas especiais.',
    stack: ['TypeScript', 'React', 'Vite', 'Firebase Firestore', 'Express', 'Gemini API'],
    footerCopyright: '© 2026 wazzimagiygg.com · Update WZM1.9',
    footerLicenses: [
      'Creative Commons CC BY-SA 4.0',
      'GNU General Public License v2.0 (referência de rodapé)',
    ],
    footerCompliance: [
      'LGPD (Lei nº 13.709/2018)',
      'Marco Civil da Internet (Lei nº 12.965/2014)',
      'Decreto nº 8.771/2016 · guarda de 6 meses (Art. 15)',
    ],
    footerBadges: [
      'Powered by WazzimaWiki (88×31)',
      'Wiki-Site Versão WZM1.9 (88×31)',
      'LGPD & Marco Civil (88×31)',
    ],
    footerLinks: [
      { label: 'Política de Privacidade' },
      { label: 'Termos de Uso' },
      { label: 'Portal LGPD & Marco Civil' },
      { label: 'Investigação LGPD (Wikipédia)' },
      {
        label: 'Dossiê PDF LGPD & Marco Civil',
        url: 'https://wazzimagiygg.com/Investiga%C3%A7%C3%A3o%20LGPD%20e%20Marco%20Civ%C3%ADl%20WMF%20e%20Wikip%C3%A9dia.pdf',
      },
      { label: 'Especial:Versão (WZM1.9)' },
    ],
    footerNotes:
      'Destaca privacidade sem exposição histórica de endereços IP e DPO no Brasil, com controle de consentimento granular via suíte lgpd-privacy-suite.',
    dpoContact: 'pedrohenriquecardonaperes@gmail.com',
  },
  {
    id: 'not-media-wiki-beta',
    name: 'NotMediaWiki-Beta-',
    displayTitle: 'NotMediaWiki | Projetos WazzimaGiygg',
    repoUrl: 'https://github.com/WazzimaGiygg/NotMediaWiki-Beta-',
    domain: 'core.wazzimagiygg.com',
    demoUrl: 'https://not-media-wiki-beta.vercel.app',
    language: 'TypeScript',
    license: 'Apache 2.0 (arquivo LICENSE do repositório)',
    createdAt: '15/10/2026',
    pushedAt: '20/12/2026',
    description:
      'Enciclopédia colaborativa moderna inspirada no ecossistema Wikimedia/MediaWiki, com editor dual (visual e wikitexto), parser Parsoid AST, categorias alfabéticas automáticas (A–Z), histórico imutável de revisões e PWA.',
    stack: [
      'React 19',
      'TypeScript',
      'Vite',
      'Tailwind CSS v4',
      'Express',
      'Parser Parsoid AST',
      'Firebase (Auth, Firestore e FCM)',
      'PrismJS',
      'html2pdf.js',
    ],
    footerCopyright:
      'NotMediaWiki · WikiWorldWeb Enciclopédia Aberta © 2026 — projeto do ecossistema WazzimaGiygg (wazzimagiygg.com)',
    footerLicenses: [
      'Apache 2.0 (código-fonte do repositório)',
      'Creative Commons Atribuição-CompartilhaIgual 4.0 (CC BY-SA 4.0)',
      'GNU GPLv3 (referência no rodapé)',
    ],
    footerCompliance: [
      'LGPD (Lei nº 13.709/2018)',
      'Marco Civil da Internet (Lei nº 12.965/2014)',
      'RGPD (UE 2016/679), ePrivacy, DSA e NIS2',
    ],
    footerBadges: [
      'WikiWorldWeb — Enciclopédia Aberta e Livre (88×31)',
      'LGPD & MCI / Leis UE (88×31)',
      'GitHub WazzimaGiygg/NotMediaWiki-Beta- (88×31)',
      'LICENSE CC BY-SA 4.0 (88×31)',
    ],
    footerLinks: [
      { label: 'Versão móvel / Versão para computador' },
      { label: 'Privacidade & LGPD' },
      { label: 'Marco Civil & Leis UE' },
      {
        label: 'Dossiê A Verdade',
        url: 'https://wazzimagiygg.com/averdade/',
      },
      {
        label: 'Repositório oficial no GitHub',
        url: 'https://github.com/WazzimaGiygg/NotMediaWiki-Beta-',
      },
    ],
    footerNotes:
      'Alterna modos de exibição (auto, móvel, desktop e TV), integra preferências de tema, opção de aplicativo PWA e referência ao selo paródico Wikiomite Foundation.',
  },
  {
    id: 'wiki-alternative',
    name: 'Wiki-alternative',
    displayTitle: 'WikiWorldWeb — Enciclopédia Livre',
    repoUrl: 'https://github.com/WazzimaGiygg/Wiki-alternative',
    domain: 'wikiworldweb.wazzimagiygg.com',
    demoUrl: 'https://wikialt.vercel.app',
    language: 'TypeScript',
    license: 'CC BY-SA 4.0 (conteúdo) / GPLv3 (ref. rodapé)',
    createdAt: '28/08/2026',
    pushedAt: '19/12/2026',
    description:
      'Plataforma de enciclopédia colaborativa serverless, rápida e sem anúncios, concebida como alternativa à Wikipédia, MediaWiki, Wikidot e Fandom. Inclui editor wikitexto em tempo real, Central de Dados (LGPD), sistema de extensões e PWA completo.',
    stack: [
      'React 19',
      'TypeScript 5.8',
      'Vite 6',
      'Tailwind CSS 4',
      'Firebase Auth + Firestore',
      'Google Gemini (@google/genai)',
      'Express + tsx',
      'vite-plugin-pwa',
      'jsPDF / JSZip / Recharts',
    ],
    footerCopyright: 'WikiWorldWeb Enciclopédia Aberta © 2026 — wazzimagiygg.com',
    footerLicenses: [
      'Creative Commons Atribuição-CompartilhaIgual 4.0 (CC BY-SA 4.0)',
      'GNU GPLv3 (referência de rodapé)',
    ],
    footerCompliance: [
      'LGPD (Lei nº 13.709/2018)',
      'Marco Civil da Internet (Lei nº 12.965/2014)',
      'Central de Dados (portabilidade, retificação e anonimização)',
    ],
    footerBadges: [
      'Powered by Google AI Studio (88×31)',
      'MediaWiki / Wikiomite Engine (88×31)',
      'LGPD & MCI (88×31)',
      'Creative Commons CC BY-SA 4.0 (88×31)',
    ],
    footerLinks: [
      { label: 'Versão móvel / Versão para computador / TV' },
      { label: 'Política de privacidade' },
      { label: 'Avisos gerais da Wikiomite' },
      { label: 'Central de Doação' },
      {
        label: 'Portal WikiWorldWeb',
        url: 'https://wikiworldweb.wazzimagiygg.com/',
      },
    ],
    footerNotes:
      'O rodapé inclui selos clássicos 88×31, alternância de modos visuais (incluindo skins retrô Windows 95 / XP / 7 / 10) e textos satíricos da Wikiomite Foundation sob CC BY-SA 4.0.',
    dpoContact: 'pedrohenriquecardonaperes@gmail.com',
  },
];

export const ECOSYSTEM_FOOTER_HIGHLIGHTS = [
  {
    label: 'Identificação Institucional',
    value: '© 2026 WazzimaGiygg — wazzimagiygg.com (Core: core.wazzimagiygg.com)',
  },
  {
    label: 'Licenciamento de Conteúdo',
    value: 'Creative Commons Atribuição-CompartilhaIgual 4.0 Internacional (CC BY-SA 4.0)',
  },
  {
    label: 'Licenciamento de Código',
    value: 'Apache 2.0 (NotMediaWiki-Beta-) · referências GPLv2 / GPLv3 nos rodapés dos projetos',
  },
  {
    label: 'Base Legal & Privacidade',
    value:
      'LGPD (Lei nº 13.709/2018), Marco Civil da Internet (Lei nº 12.965/2014), Decreto nº 8.771/2016 e diretrizes europeias RGPD/ePrivacy/DSA/NIS2',
  },
  {
    label: 'Encarregado (DPO)',
    value: 'pedrohenriquecardonaperes@gmail.com',
  },
] as const;
