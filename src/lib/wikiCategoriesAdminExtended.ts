import type { WikiCategoryPreset } from './wikiCategories';

/**
 * Extended Admin- and Bureaucrat-exclusive Wiki root categories (wave 2).
 * Non-admin editors cannot browse, search, select, or assign these categories.
 */
export const ADMIN_EXTRA_ROOT_CATEGORY_PRESETS: WikiCategoryPreset[] = [
  {
    name: 'Antifraude e Contas',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: detecção de sockpuppets, evasão, padrões de abuso e listas de risco.',
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/40',
    subcategories: [
      {
        name: 'Checagem de Contas',
        description: 'Investigações de sockpuppets, meatpuppets, evasão e contas falsas.',
      },
      {
        name: 'Verificação Avançada',
        description: 'Validação documental complementar, provas extras e revalidações.',
      },
      {
        name: 'Padrões de Abuso',
        description: 'Análise de proxies/VPNs abusivos, spam em rede, phishing e mass-edit.',
      },
      {
        name: 'Listas de Risco',
        description: 'Contas monitoradas, alto risco, bloqueios globais e exceções liberadas.',
      },
    ],
  },
  {
    name: 'Jurídico e Compliance',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: DMCA, requisições judiciais, LGPD/RGPD/DSA e termos legais.',
    badgeClass:
      'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
    subcategories: [
      {
        name: 'Direitos Autorais',
        description: 'Notificações DMCA, apuração de plágio, domínio público e licenças.',
      },
      {
        name: 'Requisições Legais',
        description: 'Ordens judiciais, ofícios, preservação de dados e casos sob sigilo.',
      },
      {
        name: 'Termos e Políticas',
        description: 'Revisão de termos de uso, política de privacidade, cookies e DSA/RGPD.',
      },
      {
        name: 'LGPD e Dados',
        description: 'Solicitações de titulares, ações do DPO, RIPD e notificação de incidentes.',
      },
    ],
  },
  {
    name: 'Qualidade Editorial',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: curadoria restrita, conflito de interesse, desinformação e manutenção.',
    badgeClass:
      'bg-teal-50 text-teal-900 border-teal-300 dark:bg-teal-500/15 dark:text-teal-200 dark:border-teal-500/40',
    subcategories: [
      {
        name: 'Curadoria Restrita',
        description: 'Indicações de destaque, revisão por pares, obsolescência e arquivamento.',
      },
      {
        name: 'Conflito de Interesse',
        description: 'Apuração de autopromoção, edição paga, declarações e remoções.',
      },
      {
        name: 'Desinformação',
        description: 'Checagem de fatos, fontes falsas, hoaxes e correções prioritárias.',
      },
      {
        name: 'Manutenção Crítica',
        description: 'Desambiguações complexas, links quebrados, duplicados e órfãos.',
      },
    ],
  },
  {
    name: 'Governança e Votações',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração e Burocracia: eleições, propostas de política, cargos e quórum.',
    badgeClass:
      'bg-violet-50 text-violet-900 border-violet-300 dark:bg-violet-500/15 dark:text-violet-200 dark:border-violet-500/40',
    subcategories: [
      {
        name: 'Eleições Internas',
        description: 'Candidaturas, sabatinas, votações fechadas e apuração de resultados.',
      },
      {
        name: 'Propostas de Política',
        description: 'Rascunhos normativos, consulta interna, aprovadas e rejeitadas.',
      },
      {
        name: 'Pedidos de Cargo',
        description: 'Processos de admins, burocratas, revisores e renúncias formais.',
      },
      {
        name: 'Consultas Colegiadas',
        description: 'Registro de quórum, vetos, pareceres e atas deliberativas.',
      },
    ],
  },
  {
    name: 'Segurança Cibernética',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: vulnerabilidades, forense digital, controle de acesso e defesa ativa.',
    badgeClass:
      'bg-red-50 text-red-900 border-red-300 dark:bg-red-500/15 dark:text-red-200 dark:border-red-500/40',
    subcategories: [
      {
        name: 'Vulnerabilidades',
        description: 'Triagem, falhas críticas, aplicação de patches e divulgação responsável.',
      },
      {
        name: 'Forense Digital',
        description: 'Evidências técnicas, linha do tempo, agentes e integridade de logs.',
      },
      {
        name: 'Controle de Acesso',
        description: 'Sessões ativas, tokens, MFA/OAuth e revisão de privilégios.',
      },
      {
        name: 'Defesa Ativa',
        description: 'Rate limit, regras de filtro, quarentena e alertas automáticos.',
      },
    ],
  },
  {
    name: 'Arquivo Administrativo',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: páginas eliminadas, casos encerrados, histórico de gestão e evidências.',
    badgeClass:
      'bg-stone-100 text-stone-800 border-stone-300 dark:bg-stone-800 dark:text-stone-200 dark:border-stone-600',
    subcategories: [
      {
        name: 'Páginas Eliminadas',
        description: 'Lixeira administrativa, restauráveis, vandalismo e páginas de teste.',
      },
      {
        name: 'Casos Encerrados',
        description: 'Histórico concluído de bloqueios, desbloqueios, denúncias e mediações.',
      },
      {
        name: 'Registros Históricos',
        description: 'Gestões anteriores, crises, evolução de regras e relatórios anuais.',
      },
      {
        name: 'Evidências Seladas',
        description: 'Capturas preservadas, revisões congeladas, anexos e cadeia de custódia.',
      },
    ],
  },
  {
    name: 'Saúde da Comunidade',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: conduta, proteção de pessoas, acompanhamento e clima editorial.',
    badgeClass:
      'bg-pink-50 text-pink-900 border-pink-300 dark:bg-pink-500/15 dark:text-pink-200 dark:border-pink-500/40',
    subcategories: [
      {
        name: 'Conduta e Ética',
        description: 'Casos graves de assédio, discurso de ódio, doxxing e ameaças.',
      },
      {
        name: 'Proteção de Pessoas',
        description: 'Salvaguarda de menores, privacidade, vítimas e canais de apoio.',
      },
      {
        name: 'Acompanhamento',
        description: 'Usuários advertidos, reincidentes, tutela e mentoria editorial.',
      },
      {
        name: 'Clima Editorial',
        description: 'Mapeamento de conflitos, sobrecarga da equipe, mediação e feedback.',
      },
    ],
  },
  {
    name: 'Gestão de Mídias',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: revisão de uploads JSON, violações visuais, cotas e autoria.',
    badgeClass:
      'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/40',
    subcategories: [
      {
        name: 'Revisão de Uploads',
        description: 'Fila de moderação de imagens JSON, avatares e ícones personalizados.',
      },
      {
        name: 'Violações Visuais',
        description: 'Remoção de NSFW, violência gráfica, plágio visual e SVGs maliciosos.',
      },
      {
        name: 'Otimização e Cota',
        description: 'Arquivos acima do limite, compressão, duplicatas e itens expirados.',
      },
      {
        name: 'Origem e Créditos',
        description: 'Comprovação de autoria, permissões, domínio livre e disputas.',
      },
    ],
  },
  {
    name: 'Infraestrutura e Banco',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: Firestore, regras de segurança, backups, desempenho e ambientes.',
    badgeClass:
      'bg-indigo-50 text-indigo-900 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-500/40',
    subcategories: [
      {
        name: 'Firestore e Regras',
        description: 'Índices compostos, regras de segurança CEL, quotas e auditoria.',
      },
      {
        name: 'Backup e Recuperação',
        description: 'Snapshots periódicos, testes de restauração, exportações e desastres.',
      },
      {
        name: 'Desempenho',
        description: 'Diagnóstico de latência, cache, erros de rede e gargalos de leitura.',
      },
      {
        name: 'Ambientes',
        description: 'Gestão de produção, homologação, variáveis de ambiente e deploys.',
      },
    ],
  },
  {
    name: 'Ferramentas e Automação',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: filtros de abuso, scripts de staff, integradores/APIs e alertas.',
    badgeClass:
      'bg-cyan-50 text-cyan-900 border-cyan-300 dark:bg-cyan-500/15 dark:text-cyan-200 dark:border-cyan-500/40',
    subcategories: [
      {
        name: 'Filtros de Abuso',
        description: 'Regras automáticas ativas, testes, falsos positivos e estatísticas.',
      },
      {
        name: 'Scripts de Staff',
        description: 'Catálogo de utilitários, revisão de código, aprovados e obsoletos.',
      },
      {
        name: 'Integradores e APIs',
        description: 'Feeds RSS, repositórios científicos, webhooks e tokens de serviço.',
      },
      {
        name: 'Alertas e Monitor',
        description: 'Alertas operacionais, filas críticas, métricas e relatórios.',
      },
    ],
  },
  {
    name: 'Relações e Comunicação',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: avisos oficiais, imprensa, ouvidoria interna e onboarding da equipe.',
    badgeClass:
      'bg-sky-50 text-sky-900 border-sky-300 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-500/40',
    subcategories: [
      {
        name: 'Avisos Oficiais',
        description: 'Comunicados gerais, janelas de manutenção, segurança e editais.',
      },
      {
        name: 'Imprensa e Externo',
        description: 'Notas públicas, parcerias, contatos oficiais e gestão de crise.',
      },
      {
        name: 'Ouvidoria Interna',
        description: 'Reclamações, sugestões, recursos contra staff e transparência.',
      },
      {
        name: 'Onboarding Staff',
        description: 'Guias de integração, checklists, treinamento e contatos internos.',
      },
    ],
  },
  {
    name: 'Qualidade da Staff',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração e Burocracia: auditoria de decisões, SLAs, inatividade e conformidade.',
    badgeClass:
      'bg-fuchsia-50 text-fuchsia-900 border-fuchsia-300 dark:bg-fuchsia-500/15 dark:text-fuchsia-200 dark:border-fuchsia-500/40',
    subcategories: [
      {
        name: 'Auditoria de Decisões',
        description: 'Amostragem de ações, revisões de mérito, reversões e indicadores.',
      },
      {
        name: 'Desempenho de Filas',
        description: 'Controle de SLA, gargalos de atendimento, pendências e backlog.',
      },
      {
        name: 'Inatividade Staff',
        description: 'Avisos de ausência, licenças, remoção por inatividade e sucessão.',
      },
      {
        name: 'Conformidade Interna',
        description: 'Acesso indevido, quebra de sigilo, conflitos e sanções disciplinares.',
      },
    ],
  },
];

/**
 * 3rd-level subcategories for extended admin-exclusive workflows.
 * Every full path (`Root/Subcategory/Item`) stays strictly <= 60 chars.
 */
export const ADMIN_EXTRA_LEVEL3_SUBCATEGORY_PRESETS: Record<
  string,
  Array<{ name: string; description: string }>
> = {
  // Antifraude e Contas
  'Antifraude e Contas/Checagem de Contas': [
    { name: 'Sockpuppets', description: 'Contas múltiplas operadas para simular apoio ou burlar regras.' },
    { name: 'Meatpuppets', description: 'Recrutamento coordenado para manipular decisões ou edições.' },
    { name: 'Evasão', description: 'Contas criadas para contornar bloqueio ou banimento ativo.' },
    { name: 'Contas Fake', description: 'Perfis impostores ou com identidade fabricada.' },
    { name: 'Bots Ocultos', description: 'Automação não declarada atuando como conta humana.' },
  ],
  'Antifraude e Contas/Verificação Avançada': [
    { name: 'Documentos', description: 'Conferência restrita de comprovantes quando aplicável.' },
    { name: 'Provas Extras', description: 'Evidências complementares solicitadas em casos complexos.' },
    { name: 'Revalidação', description: 'Revisão periódica de contas previamente aprovadas.' },
    { name: 'Suspensas', description: 'Verificações interrompidas por inconsistência detectada.' },
  ],
  'Antifraude e Contas/Padrões de Abuso': [
    { name: 'Proxy e VPN', description: 'Registros de tráfego anônimo utilizado para abuso.' },
    { name: 'Spam em Rede', description: 'Campanhas coordenadas de divulgação indevida.' },
    { name: 'Edição em Massa', description: 'Alterações automatizadas ou destrutivas em lote.' },
    { name: 'Phishing', description: 'Links enganosos e tentativas de captura de credenciais.' },
  ],
  'Antifraude e Contas/Listas de Risco': [
    { name: 'Monitoradas', description: 'Contas sob acompanhamento preventivo silencioso.' },
    { name: 'Alto Risco', description: 'Perfis com múltiplos sinais de fraude ou reincidência.' },
    { name: 'Bloqueio Global', description: 'Restrições aplicadas em todos os espaços da wiki.' },
    { name: 'Liberadas', description: 'Casos investigados e inocentados após análise.' },
  ],

  // Jurídico e Compliance
  'Jurídico e Compliance/Direitos Autorais': [
    { name: 'DMCA', description: 'Notificações formais de remoção por violação de copyright.' },
    { name: 'Plágio', description: 'Detecção e substituição de textos copiados sem autorização.' },
    { name: 'Domínio Público', description: 'Validação de obras livres de restrição autoral.' },
    { name: 'Licenças', description: 'Compatibilidade Creative Commons e termos de atribuição.' },
  ],
  'Jurídico e Compliance/Requisições Legais': [
    { name: 'Ordens Judiciais', description: 'Determinações de autoridades competentes em andamento.' },
    { name: 'Ofícios', description: 'Solicitações formais de órgãos públicos e reguladores.' },
    { name: 'Preservação', description: 'Retenção temporária de registros para instrução legal.' },
    { name: 'Sigilo', description: 'Demandas restritas sob segredo ou confidencialidade.' },
  ],
  'Jurídico e Compliance/Termos e Políticas': [
    { name: 'Termos de Uso', description: 'Revisões e versões vigentes dos termos da plataforma.' },
    { name: 'Privacidade', description: 'Atualizações da política de tratamento de dados pessoais.' },
    { name: 'Cookies', description: 'Auditoria de consentimento e categorias de armazenamento.' },
    { name: 'DSA e RGPD', description: 'Obrigações europeias de moderação e transparência.' },
  ],
  'Jurídico e Compliance/LGPD e Dados': [
    { name: 'Titulares', description: 'Atendimento de direitos de acesso, correção e oposição.' },
    { name: 'DPO', description: 'Comunicações e pareceres do Encarregado de Dados.' },
    { name: 'Impacto (RIPD)', description: 'Relatórios de impacto à proteção de dados pessoais.' },
    { name: 'Incidentes', description: 'Avaliação e comunicação de vazamentos de dados.' },
  ],

  // Qualidade Editorial
  'Qualidade Editorial/Curadoria Restrita': [
    { name: 'Destaque', description: 'Seleção editorial de artigos para destaque na página inicial.' },
    { name: 'Revisão Pares', description: 'Validação técnica aprofundada antes da aprovação.' },
    { name: 'Obsolescência', description: 'Conteúdos desatualizados que exigem revisão urgente.' },
    { name: 'Arquivamento', description: 'Encerramento editorial e congelamento histórico.' },
  ],
  'Qualidade Editorial/Conflito de Interesse': [
    { name: 'Autopromoção', description: 'Artigos criados para promover a si mesmo ou negócios.' },
    { name: 'Edição Paga', description: 'Colaborações comerciais não declaradas ou irregulares.' },
    { name: 'Declarações', description: 'Registros voluntários de vínculo institucional.' },
    { name: 'Remoções', description: 'Descarte de verbetes estritamente promocionais.' },
  ],
  'Qualidade Editorial/Desinformação': [
    { name: 'Checagem Fatos', description: 'Verificação independente de alegações controversas.' },
    { name: 'Fontes Falsas', description: 'Detecção de citações inventadas ou manipuladas.' },
    { name: 'Hoaxes', description: 'Boatos e páginas fictícias inseridas como fato real.' },
    { name: 'Correções', description: 'Retificações prioritárias de erros factuais críticos.' },
  ],
  'Qualidade Editorial/Manutenção Crítica': [
    { name: 'Desambiguação', description: 'Separação de títulos homônimos e termos ambíguos.' },
    { name: 'Quebra Links', description: 'Correção de wikilinks e referências externas inativas.' },
    { name: 'Duplicados', description: 'Fusão de artigos redundantes no acervo.' },
    { name: 'Órfãos', description: 'Páginas sem links de entrada aguardando integração.' },
  ],

  // Governança e Votações
  'Governança e Votações/Eleições Internas': [
    { name: 'Candidaturas', description: 'Inscrição e verificação de elegibilidade dos candidatos.' },
    { name: 'Debates', description: 'Perguntas da equipe e posicionamentos registrados.' },
    { name: 'Votações', description: 'Cédulas e controle de participação das eleições.' },
    { name: 'Resultados', description: 'Ata final de apuração e homologação dos eleitos.' },
  ],
  'Governança e Votações/Propostas de Política': [
    { name: 'Rascunhos', description: 'Textos em elaboração antes de consulta formal.' },
    { name: 'Consulta', description: 'Período aberto para comentários e emendas da staff.' },
    { name: 'Aprovadas', description: 'Novas diretrizes ratificadas para aplicação imediata.' },
    { name: 'Rejeitadas', description: 'Propostas arquivadas com justificativa da decisão.' },
  ],
  'Governança e Votações/Pedidos de Cargo': [
    { name: 'Admins', description: 'Solicitações e indicações para Administrador.' },
    { name: 'Burocratas', description: 'Processos de nomeação para Burocrata.' },
    { name: 'Revisores', description: 'Credenciamento de revisores e patrulheiros de confiança.' },
    { name: 'Renúncias', description: 'Pedidos voluntários de desligamento ou licença.' },
  ],
  'Governança e Votações/Consultas Colegiadas': [
    { name: 'Quórum', description: 'Conferência mínima de votos válidos por deliberação.' },
    { name: 'Veto', description: 'Exercício fundamentado de veto em decisões críticas.' },
    { name: 'Pareceres', description: 'Opiniões técnicas anexadas antes da votação final.' },
    { name: 'Atas', description: 'Síntese oficial e imutável das deliberações.' },
  ],

  // Segurança Cibernética
  'Segurança Cibernética/Vulnerabilidades': [
    { name: 'Triagem', description: 'Avaliação inicial de severidade de relatos de segurança.' },
    { name: 'Críticas', description: 'Falhas de alto impacto exigindo contenção imediata.' },
    { name: 'Patches', description: 'Correções implementadas e validadas em ambiente seguro.' },
    { name: 'Divulgação', description: 'Comunicados coordenados pós-correção.' },
  ],
  'Segurança Cibernética/Forense Digital': [
    { name: 'Evidências', description: 'Artefatos técnicos preservados durante incidentes.' },
    { name: 'Linha Tempo', description: 'Reconstrução cronológica de eventos suspeitos.' },
    { name: 'IPs e Agentes', description: 'Correlação de origens de rede e navegadores.' },
    { name: 'Hash e Logs', description: 'Verificação de integridade de registros exportados.' },
  ],
  'Segurança Cibernética/Controle de Acesso': [
    { name: 'Sessões', description: 'Revisão e encerramento forçado de sessões suspeitas.' },
    { name: 'Tokens', description: 'Gestão e revogação de tokens de autenticação.' },
    { name: 'MFA e OAuth', description: 'Políticas de duplo fator e provedores autorizados.' },
    { name: 'Privilégios', description: 'Princípio do menor privilégio e revisões periódicas.' },
  ],
  'Segurança Cibernética/Defesa Ativa': [
    { name: 'Rate Limit', description: 'Limites de requisição para conter abusos e floods.' },
    { name: 'Filtros', description: 'Bloqueio preventivo de padrões maliciosos conhecidos.' },
    { name: 'Quarentena', description: 'Isolamento temporário de conteúdos ou anexos suspeitos.' },
    { name: 'Alertas', description: 'Notificações em tempo real de anomalias críticas.' },
  ],

  // Arquivo Administrativo
  'Arquivo Administrativo/Páginas Eliminadas': [
    { name: 'Restauráveis', description: 'Páginas apagadas passíveis de recuperação.' },
    { name: 'Lixeira Staff', description: 'Fila de conferência antes da eliminação definitiva.' },
    { name: 'Vandalismo', description: 'Registros descartados por ataque ou desinformação.' },
    { name: 'Testes', description: 'Rascunhos e páginas de teste encerrados.' },
  ],
  'Arquivo Administrativo/Casos Encerrados': [
    { name: 'Bloqueios', description: 'Processos de suspensão e banimento já concluídos.' },
    { name: 'Desbloqueios', description: 'Discursos de desbloqueio julgados e arquivados.' },
    { name: 'Denúncias', description: 'Reportes finalizados com desfecho documentado.' },
    { name: 'Mediações', description: 'Acordos e conflitos resolvidos entre editores.' },
  ],
  'Arquivo Administrativo/Registros Históricos': [
    { name: 'Gestões', description: 'Composição e balanço de ciclos administrativos.' },
    { name: 'Crises', description: 'Pós-mortem de incidentes e grandes ocorrências.' },
    { name: 'Mudanças Regras', description: 'Histórico comparativo de versões das políticas.' },
    { name: 'Relatórios', description: 'Relatórios trimestrais e anuais consolidados.' },
  ],
  'Arquivo Administrativo/Evidências Seladas': [
    { name: 'Capturas', description: 'Registros visuais preservados para auditoria.' },
    { name: 'Revisões', description: 'Diffs e snapshots congelados de edições críticas.' },
    { name: 'Anexos', description: 'Arquivos de apoio e comprovantes em cofre lógico.' },
    { name: 'Cadeia Custódia', description: 'Rastreamento de quem acessou ou exportou cada prova.' },
  ],

  // Saúde da Comunidade
  'Saúde da Comunidade/Conduta e Ética': [
    { name: 'Assédio', description: 'Apuração de intimidação, perseguição ou hostilidade.' },
    { name: 'Discurso Ódio', description: 'Remoção e sanção por ataques discriminatórios.' },
    { name: 'Doxxing', description: 'Exposição indevida de dados pessoais privados.' },
    { name: 'Ameaças', description: 'Ocorrências graves com escalonamento imediato.' },
  ],
  'Saúde da Comunidade/Proteção de Pessoas': [
    { name: 'Menores', description: 'Medidas reforçadas de segurança para jovens usuários.' },
    { name: 'Privacidade', description: 'Supressão rápida de informações sensíveis expostas.' },
    { name: 'Vítimas', description: 'Protocolos discretos de acolhimento e proteção.' },
    { name: 'Apoio', description: 'Orientação segura para situações de vulnerabilidade.' },
  ],
  'Saúde da Comunidade/Acompanhamento': [
    { name: 'Advertidos', description: 'Histórico de contas em aviso formal recente.' },
    { name: 'Reincidentes', description: 'Monitoramento de violações repetidas.' },
    { name: 'Tutela', description: 'Edições supervisionadas durante reintegração.' },
    { name: 'Mentoria', description: 'Apoio positivo para reabilitação de colaboradores.' },
  ],
  'Saúde da Comunidade/Clima Editorial': [
    { name: 'Conflitos', description: 'Tensões recorrentes entre grupos ou editores.' },
    { name: 'Burnout Staff', description: 'Prevenção de sobrecarga na equipe de moderação.' },
    { name: 'Mediação', description: 'Boas práticas e registros de diálogo construtivo.' },
    { name: 'Feedback', description: 'Avaliações internas sobre decisões e atendimento.' },
  ],

  // Gestão de Mídias
  'Gestão de Mídias/Revisão de Uploads': [
    { name: 'Imagens JSON', description: 'Conferência de imagens anexadas aos artigos.' },
    { name: 'Avatares', description: 'Moderação de fotos de perfil em formato JSON.' },
    { name: 'Ícones', description: 'Validação de ícones personalizados de atalhos.' },
    { name: 'Pendentes', description: 'Fila de anexos aguardando inspeção manual.' },
  ],
  'Gestão de Mídias/Violações Visuais': [
    { name: 'NSFW', description: 'Conteúdo adulto ou impróprio removido da plataforma.' },
    { name: 'Violência', description: 'Imagens gráficas fora das diretrizes editoriais.' },
    { name: 'Plágio Visual', description: 'Uso indevido de arte ou foto protegida.' },
    { name: 'Malware SVG', description: 'Vetores suspeitos bloqueados na sanitização.' },
  ],
  'Gestão de Mídias/Otimização e Cota': [
    { name: 'Acima Limite', description: 'Arquivos que exigem redução para ficar abaixo de 1 MB.' },
    { name: 'Compressão', description: 'Ajustes de qualidade e proporção na recompilação.' },
    { name: 'Duplicatas', description: 'Remoção de imagens repetidas no repositório.' },
    { name: 'Expirados', description: 'Anexos órfãos sem referência em nenhum artigo.' },
  ],
  'Gestão de Mídias/Origem e Créditos': [
    { name: 'Autoria', description: 'Verificação do criador original da mídia.' },
    { name: 'Permissões', description: 'Autorizações escritas de republicação.' },
    { name: 'Domínio Livre', description: 'Obras em CC0 ou domínio público confirmadas.' },
    { name: 'Contestados', description: 'Imagens com reivindicação de créditos em disputa.' },
  ],

  // Infraestrutura e Banco
  'Infraestrutura e Banco/Firestore e Regras': [
    { name: 'Índices', description: 'Gerenciamento de índices compostos para consultas.' },
    { name: 'Regras Cel', description: 'Revisão e testes das regras de segurança do banco.' },
    { name: 'Quotas', description: 'Consumo de leituras, gravações e armazenamento.' },
    { name: 'Auditoria', description: 'Rastreamento de permissões e acessos negados.' },
  ],
  'Infraestrutura e Banco/Backup e Recuperação': [
    { name: 'Snapshots', description: 'Cópias de segurança programadas e retidas.' },
    { name: 'Testes Restore', description: 'Simulações periódicas de restauração integral.' },
    { name: 'Exportações', description: 'Geração de arquivos JSON e Wikitext de acervo.' },
    { name: 'Desastres', description: 'Plano de continuidade em caso de falha crítica.' },
  ],
  'Infraestrutura e Banco/Desempenho': [
    { name: 'Latência', description: 'Monitoramento de tempo de resposta em APIs e banco.' },
    { name: 'Cache', description: 'Estratégias de cache em memória e persistente.' },
    { name: 'Erros Rede', description: 'Diagnóstico de reconexões e falhas transitórias.' },
    { name: 'Gargalos', description: 'Identificação de consultas ou componentes pesados.' },
  ],
  'Infraestrutura e Banco/Ambientes': [
    { name: 'Produção', description: 'Configurações e checklists do ambiente ativo.' },
    { name: 'Homologação', description: 'Validações prévias antes de publicar atualizações.' },
    { name: 'Segredos', description: 'Gestão segura de variáveis de ambiente no servidor.' },
    { name: 'Deploys', description: 'Histórico de publicações e planos de rollback.' },
  ],

  // Ferramentas e Automação
  'Ferramentas e Automação/Filtros de Abuso': [
    { name: 'Regras Ativas', description: 'Expressões e heurísticas de detecção em execução.' },
    { name: 'Testes', description: 'Simulação de filtros antes da ativação em produção.' },
    { name: 'Falsos Positivos', description: 'Ajustes de regras que bloquearam edições válidas.' },
    { name: 'Métricas', description: 'Taxa de acerto e volume de interceptações.' },
  ],
  'Ferramentas e Automação/Scripts de Staff': [
    { name: 'Catálogo', description: 'Índice oficial de scripts internos suportados.' },
    { name: 'Revisão Código', description: 'Inspeção de segurança antes de liberar execução.' },
    { name: 'Aprovados', description: 'Ferramentas validadas para uso administrativo.' },
    { name: 'Obsoletos', description: 'Scripts descontinuados e substituídos.' },
  ],
  'Ferramentas e Automação/Integradores e APIs': [
    { name: 'Feeds RSS', description: 'Status e manutenção das 10 fontes de notícias PT-BR.' },
    { name: 'Repositórios', description: 'Saúde dos 55 adaptadores científicos integrados.' },
    { name: 'Webhooks', description: 'Configuração de notificações externas seguras.' },
    { name: 'Chaves', description: 'Rotação e controle de credenciais de integração.' },
  ],
  'Ferramentas e Automação/Alertas e Monitor': [
    { name: 'Incidentes', description: 'Painel de alertas abertos e em mitigação.' },
    { name: 'Filas', description: 'Volume de pendências em verificação e moderação.' },
    { name: 'Métricas', description: 'Indicadores operacionais de disponibilidade.' },
    { name: 'Relatórios', description: 'Resumos periódicos gerados automaticamente.' },
  ],

  // Relações e Comunicação
  'Relações e Comunicação/Avisos Oficiais': [
    { name: 'Comunicados', description: 'Notas institucionais divulgadas à comunidade.' },
    { name: 'Manutenções', description: 'Avisos prévios de indisponibilidade programada.' },
    { name: 'Notas Segurança', description: 'Orientações de proteção de contas aos usuários.' },
    { name: 'Editais', description: 'Convocações para eleições e consultas abertas.' },
  ],
  'Relações e Comunicação/Imprensa e Externo': [
    { name: 'Notas Públicas', description: 'Declarações oficiais para canais externos.' },
    { name: 'Parcerias', description: 'Alianças com projetos educativos e institucionais.' },
    { name: 'Contato Oficial', description: 'Fluxo de resposta a contatos externos.' },
    { name: 'Crise PR', description: 'Roteiros de comunicação em episódios sensíveis.' },
  ],
  'Relações e Comunicação/Ouvidoria Interna': [
    { name: 'Reclamações', description: 'Manifestações encaminhadas para análise independente.' },
    { name: 'Sugestões', description: 'Propostas de melhoria operacional e de processo.' },
    { name: 'Recursos Staff', description: 'Contestações sobre conduta ou decisões de staff.' },
    { name: 'Transparência', description: 'Balanços agregados preservando dados privados.' },
  ],
  'Relações e Comunicação/Onboarding Staff': [
    { name: 'Guias', description: 'Materiais introdutórios para novos admins/burocratas.' },
    { name: 'Checklists', description: 'Etapas obrigatórias de liberação de acesso.' },
    { name: 'Treinamento', description: 'Simulações de moderação, verificação e desbloqueio.' },
    { name: 'Contatos', description: 'Escalonamento interno e plantão administrativo.' },
  ],

  // Qualidade da Staff
  'Qualidade da Staff/Auditoria de Decisões': [
    { name: 'Amostragem', description: 'Seleção aleatória de bloqueios e verificações.' },
    { name: 'Revisões', description: 'Conferência de fundamentação e proporcionalidade.' },
    { name: 'Reversões', description: 'Casos reformados após revisão colegiada.' },
    { name: 'Indicadores', description: 'Consistência e qualidade das decisões da equipe.' },
  ],
  'Qualidade da Staff/Desempenho de Filas': [
    { name: 'SLA', description: 'Metas de tempo de resposta por tipo de solicitação.' },
    { name: 'Gargalos', description: 'Etapas com acúmulo recorrente de atendimentos.' },
    { name: 'Pendências', description: 'Casos antigos aguardando atribuição.' },
    { name: 'Backlog', description: 'Planejamento de limpeza de filas acumuladas.' },
  ],
  'Qualidade da Staff/Inatividade Staff': [
    { name: 'Ausências', description: 'Comunicados temporários de indisponibilidade.' },
    { name: 'Licenças', description: 'Afastamentos programados sem perda imediata de cargo.' },
    { name: 'Remoção Cargo', description: 'Protocolos de revogação por inatividade prolongada.' },
    { name: 'Sucessão', description: 'Transferência organizada de responsabilidades.' },
  ],
  'Qualidade da Staff/Conformidade Interna': [
    { name: 'Acesso Indevido', description: 'Investigações de consulta sem necessidade legítima.' },
    { name: 'Sigilo', description: 'Apuração de vazamento de informações restritas.' },
    { name: 'Conflitos', description: 'Abstenção obrigatória em casos de vínculo pessoal.' },
    { name: 'Sanções', description: 'Medidas disciplinares internas documentadas.' },
  ],
};
