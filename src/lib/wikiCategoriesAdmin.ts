import type { WikiCategoryPreset } from './wikiCategories';

/**
 * Admin- and Bureaucrat-exclusive Wiki root categories (level 1 + level 2 subcategories).
 * Non-admin editors cannot browse, search, select, or assign these categories.
 */
export const ADMIN_ROOT_CATEGORY_PRESETS: WikiCategoryPreset[] = [
  {
    name: 'Administração',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: verificação de contas, desbloqueios, sanções, auditoria e segurança.',
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/40',
    subcategories: [
      {
        name: 'Verificação de Contas',
        description: 'Triagem, validação de identidade/e-mail e aprovações de contas de usuários.',
      },
      {
        name: 'Discurso de Desbloqueio',
        description: 'Pedidos de desbloqueio, argumentos, revisões e pareceres de reintegração.',
      },
      {
        name: 'Bloqueios e Banimentos',
        description: 'Registros de advertências, suspensões temporárias, bloqueios e banimentos.',
      },
      {
        name: 'Revisão de Conteúdo',
        description: 'Páginas protegidas, vandalismo, direitos autorais, fusões e restaurações.',
      },
      {
        name: 'Cargos e Permissões',
        description: 'Nomeações e revogações de burocratas, administradores e acessos especiais.',
      },
      {
        name: 'Auditoria e Logs',
        description: 'Logs de moderação, alterações críticas, relatórios de bots e extensões.',
      },
      {
        name: 'Segurança e Incidentes',
        description: 'Contas comprometidas, abusos detectados e planos de resposta.',
      },
      {
        name: 'Privacidade e Conformidade',
        description: 'Solicitações LGPD, exclusão de dados, portabilidade e pareceres legais.',
      },
    ],
  },
  {
    name: 'Moderação',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração e Burocracia: denúncias, mediação, patrulha e modelos de resposta.',
    badgeClass:
      'bg-orange-50 text-orange-800 border-orange-300 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/40',
    subcategories: [
      {
        name: 'Denúncias',
        description: 'Denúncias de artigos, usuários, discussões, spam e propaganda indevida.',
      },
      {
        name: 'Mediação de Conflitos',
        description: 'Disputas editoriais, guerra de edição e acordos de conduta.',
      },
      {
        name: 'Patrulha e Triagem',
        description: 'Revisão de mudanças suspeitas, contas novas, links e anexos JSON.',
      },
      {
        name: 'Modelos de Resposta',
        description: 'Textos padrão para advertências, bloqueios, desbloqueios e verificações.',
      },
    ],
  },
  {
    name: 'Burocracia',
    adminOnly: true,
    description:
      'Uso exclusivo de Burocratas e Admins: protocolos, credenciais, políticas internas e atas.',
    badgeClass:
      'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/40',
    subcategories: [
      {
        name: 'Processos',
        description: 'Abertura de protocolos, pareceres técnicos, decisões e arquivos encerrados.',
      },
      {
        name: 'Credenciais',
        description: 'Aprovação de bots, selos de confiança, parcerias e contas institucionais.',
      },
      {
        name: 'Regras e Diretrizes',
        description: 'Revisão de políticas, critérios de notoriedade e manuais internos.',
      },
      {
        name: 'Comunicação Interna',
        description: 'Atas de reunião, boletins da equipe, avisos de sistema e passagem de turno.',
      },
    ],
  },
  {
    name: 'Verificação e Confiança',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: selo verificado, autenticidade de mídias e checagem de contas.',
    badgeClass:
      'bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/40',
    subcategories: [
      {
        name: 'Verificação de Artigos',
        description: 'Fila de revisão, fontes primárias pendentes, verificados e desverificados.',
      },
      {
        name: 'Autenticidade de Mídias',
        description: 'Revisão de imagens JSON, avatares, ícones e atribuição de licenças.',
      },
      {
        name: 'Checagem de Contas',
        description: 'Análise de contas recentes, verificadas, em observação e padrões de edição.',
      },
    ],
  },
  {
    name: 'Operações do Sistema',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: manutenção, integridade, governança de extensões e bots.',
    badgeClass:
      'bg-indigo-50 text-indigo-900 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-500/40',
    subcategories: [
      {
        name: 'Manutenção',
        description: 'Janelas programadas, backups, integridade do banco e limpeza de cache.',
      },
      {
        name: 'Extensões',
        description: 'Extensões aprovadas, em revisão técnica, desativadas e notas de segurança.',
      },
      {
        name: 'Bots e Automação',
        description: 'Bots autorizados, incidentes operacionais, limites e quotas.',
      },
    ],
  },
  {
    name: 'Tribunal e Recursos',
    adminOnly: true,
    description:
      'Uso exclusivo da Administração: recursos de bloqueio, defesas formais e reabilitação de contas.',
    badgeClass:
      'bg-red-50 text-red-900 border-red-300 dark:bg-red-500/15 dark:text-red-200 dark:border-red-500/40',
    subcategories: [
      {
        name: 'Recursos de Bloqueio',
        description: 'Contestações em primeira instância, segunda instância e revisão de fundador.',
      },
      {
        name: 'Defesas e Justificativas',
        description: 'Declarações de boa-fé, compromissos editoriais e retratações públicas.',
      },
      {
        name: 'Reabilitação',
        description: 'Período probatório, acompanhamento e processos encerrados.',
      },
    ],
  },
];

/**
 * 3rd-level subcategories for admin-exclusive workflows.
 * Every full path (`Root/Subcategory/Item`) stays strictly <= 60 chars.
 */
export const ADMIN_LEVEL3_SUBCATEGORY_PRESETS: Record<
  string,
  Array<{ name: string; description: string }>
> = {
  'Administração/Verificação de Contas': [
    { name: 'Identidade e E-mail', description: 'Conferência de e-mail verificado e autenticidade.' },
    { name: 'Pedidos Pendentes', description: 'Solicitações aguardando análise administrativa.' },
    { name: 'Contas Aprovadas', description: 'Contas verificadas e liberadas para colaboração.' },
    { name: 'Contas Rejeitadas', description: 'Pedidos negados com justificativa registrada.' },
    { name: 'Duplicidade', description: 'Suspeitas de contas múltiplas ou fantoches.' },
  ],
  'Administração/Discurso de Desbloqueio': [
    { name: 'Abertas', description: 'Novas solicitações de desbloqueio aguardando leitura.' },
    { name: 'Em Análise', description: 'Casos em deliberação pela equipe de administração.' },
    { name: 'Aprovado', description: 'Desbloqueios concedidos após avaliação favorável.' },
    { name: 'Negado', description: 'Pedidos recusados com fundamentação registrada.' },
    { name: 'Reintegração', description: 'Termos e compromissos para retorno à atividade.' },
  ],
  'Administração/Bloqueios e Banimentos': [
    { name: 'Advertências', description: 'Avisos formais registrados antes de sanções.' },
    { name: 'Suspensão Temporária', description: 'Restrições com prazo definido de término.' },
    { name: 'Bloqueio Parcial', description: 'Limitação específica de páginas ou ferramentas.' },
    { name: 'Banimento Permanente', description: 'Encerramento definitivo por violações graves.' },
    { name: 'Evasão de Bloqueio', description: 'Tentativas de contornar restrição ativa.' },
  ],
  'Administração/Revisão de Conteúdo': [
    { name: 'Páginas Protegidas', description: 'Controle e justificativas de proteção de artigos.' },
    { name: 'Vandalismo', description: 'Registros de desinformação ou sabotagem editorial.' },
    { name: 'Direitos Autorais', description: 'Notificações, remoção e comprovação de licença.' },
    { name: 'Restauração', description: 'Pedidos de reversão e recuperação de revisões.' },
    { name: 'Fusões e Remoções', description: 'Consolidação, arquivamento e descarte de páginas.' },
  ],
  'Administração/Cargos e Permissões': [
    { name: 'Burocratas', description: 'Indicações, promoções e atribuições de burocrata.' },
    { name: 'Administradores', description: 'Nomeações e responsabilidades administrativas.' },
    { name: 'Revogações', description: 'Remoção de privilégios por inatividade ou decisão.' },
    { name: 'Acesso Especial', description: 'Autorizações pontuais e temporárias.' },
  ],
  'Administração/Auditoria e Logs': [
    { name: 'Moderação', description: 'Resumo de ações em contas, bloqueios e avisos.' },
    { name: 'Alterações Críticas', description: 'Mudanças sensíveis em páginas e configurações.' },
    { name: 'Relatórios de Bots', description: 'Execuções, alertas e conformidade de automações.' },
    { name: 'Extensões', description: 'Auditoria de alterações em código e manifestos.' },
  ],
  'Administração/Segurança e Incidentes': [
    { name: 'Ativos', description: 'Incidentes em investigação e contenção imediata.' },
    { name: 'Contas Comprometidas', description: 'Acessos suspeitos e recuperação segura.' },
    { name: 'Abusos', description: 'Ataques, spam coordenado e exploração de regras.' },
    { name: 'Resposta', description: 'Runbooks e planos de contingência.' },
  ],
  'Administração/Privacidade e Conformidade': [
    { name: 'Pedidos LGPD', description: 'Requisições de acesso, correção e oposição.' },
    { name: 'Exclusão de Dados', description: 'Solicitações formais de eliminação de conta/dados.' },
    { name: 'Portabilidade', description: 'Exportação estruturada de dados do titular.' },
    { name: 'Pareceres', description: 'Análises jurídicas e regulatórias (LGPD/RGPD/DSA).' },
  ],
  'Moderação/Denúncias': [
    { name: 'Artigos', description: 'Reportes envolvendo conteúdo de páginas públicas.' },
    { name: 'Usuários', description: 'Conduta inadequada ou violação de regras.' },
    { name: 'Discussões', description: 'Comentários ofensivos ou fora do escopo.' },
    { name: 'Spam', description: 'Divulgação indevida, links maliciosos e flood.' },
  ],
  'Moderação/Mediação de Conflitos': [
    { name: 'Disputas Editoriais', description: 'Divergências de conteúdo e neutralidade.' },
    { name: 'Guerra de Edição', description: 'Reversões sucessivas e congelamento temporário.' },
    { name: 'Acordos', description: 'Termos mediados entre colaboradores.' },
  ],
  'Moderação/Patrulha e Triagem': [
    { name: 'Mudanças Suspeitas', description: 'Edições pendentes de checagem manual.' },
    { name: 'Contas Novas', description: 'Acompanhamento inicial de novos editores.' },
    { name: 'Links Externos', description: 'Verificação de confiabilidade e segurança de URLs.' },
    { name: 'Anexos JSON', description: 'Triagem de imagens e ícones enviados.' },
  ],
  'Moderação/Modelos de Resposta': [
    { name: 'Advertência', description: 'Mensagens padrão para orientar e advertir.' },
    { name: 'Bloqueio', description: 'Comunicados claros de suspensão e motivo.' },
    { name: 'Desbloqueio', description: 'Respostas oficiais de aprovação ou recusa.' },
    { name: 'Verificação', description: 'Confirmações e pedidos de evidência adicional.' },
  ],
  'Burocracia/Processos': [
    { name: 'Abertura', description: 'Novos protocolos formais em andamento.' },
    { name: 'Pareceres', description: 'Análises técnicas e administrativas anexadas.' },
    { name: 'Decisões', description: 'Deliberações colegiadas concluídas.' },
    { name: 'Arquivados', description: 'Processos finalizados preservados para histórico.' },
  ],
  'Burocracia/Credenciais': [
    { name: 'Bots', description: 'Avaliação e autorização de contas automatizadas.' },
    { name: 'Selos', description: 'Critérios para emissão de selos de confiança.' },
    { name: 'Institucionais', description: 'Validação de contas oficiais e parcerias.' },
  ],
  'Burocracia/Regras e Diretrizes': [
    { name: 'Políticas', description: 'Atualizações e propostas de normas globais.' },
    { name: 'Notoriedade', description: 'Padrões de relevância e aceitação de verbetes.' },
    { name: 'Manual Staff', description: 'Procedimentos internos para admins e burocratas.' },
    { name: 'Sanções e Prazos', description: 'Escalonamento e durações recomendadas.' },
  ],
  'Burocracia/Comunicação Interna': [
    { name: 'Atas', description: 'Registros objetivos de reuniões da equipe.' },
    { name: 'Boletins', description: 'Resumo periódico de decisões e avisos.' },
    { name: 'Passagem de Turno', description: 'Pendências críticas transferidas entre moderadores.' },
  ],
  'Verificação e Confiança/Verificação de Artigos': [
    { name: 'Fila', description: 'Artigos aguardando checagem administrativa.' },
    { name: 'Sem Fontes', description: 'Conteúdos com fontes primárias pendentes.' },
    { name: 'Verificados', description: 'Artigos aprovados e com selo verificado.' },
    { name: 'Revogados', description: 'Selo removido após alteração relevante.' },
  ],
  'Verificação e Confiança/Autenticidade de Mídias': [
    { name: 'Imagens JSON', description: 'Revisão de integridade e conteúdo visual.' },
    { name: 'Avatares', description: 'Verificação de uso adequado em fotos de perfil.' },
    { name: 'Ícones', description: 'Verificação de ícones de atalhos enviados.' },
    { name: 'Licenças', description: 'Atribuição, autoria e autorização de uso.' },
  ],
  'Verificação e Confiança/Checagem de Contas': [
    { name: 'Recentes', description: 'Perfis recém-criados sob monitoramento básico.' },
    { name: 'Verificadas', description: 'Contas com histórico confiável confirmado.' },
    { name: 'Em Observação', description: 'Contas acompanhadas preventivamente.' },
  ],
  'Operações do Sistema/Manutenção': [
    { name: 'Programada', description: 'Avisos e roteiros de janelas de manutenção.' },
    { name: 'Backups', description: 'Registros de exportação e testes de restauração.' },
    { name: 'Integridade', description: 'Verificações de consistência no Firestore.' },
  ],
  'Operações do Sistema/Extensões': [
    { name: 'Aprovadas', description: 'Extensões revisadas e liberadas para uso.' },
    { name: 'Em Revisão', description: 'Pacotes e scripts aguardando aprovação técnica.' },
    { name: 'Desativadas', description: 'Extensões suspensas por erro ou risco.' },
  ],
  'Operações do Sistema/Bots e Automação': [
    { name: 'Autorizados', description: 'Lista oficial de bots ativos e responsáveis.' },
    { name: 'Incidentes', description: 'Falhas, loops ou edições incorretas por bots.' },
    { name: 'Limites e Quotas', description: 'Configuração de taxa por minuto e escopo.' },
  ],
  'Tribunal e Recursos/Recursos de Bloqueio': [
    { name: 'Primeira Instância', description: 'Análise inicial por burocrata ou admin.' },
    { name: 'Segunda Instância', description: 'Reavaliação independente por outro membro.' },
    { name: 'Fundador', description: 'Revisão final reservada ao administrador fundador.' },
  ],
  'Tribunal e Recursos/Defesas e Justificativas': [
    { name: 'Boa-Fé', description: 'Declarações explicando contexto e intenção.' },
    { name: 'Compromisso', description: 'Termos assumidos para evitar reincidência.' },
    { name: 'Retratações', description: 'Registros formais de pedido de desculpas.' },
  ],
  'Tribunal e Recursos/Reabilitação': [
    { name: 'Probatório', description: 'Acompanhamento durante período de teste.' },
    { name: 'Acompanhamento', description: 'Check-ins e avaliação de histórico recente.' },
    { name: 'Encerrados', description: 'Casos concluídos com retorno definitivo.' },
  ],
};
