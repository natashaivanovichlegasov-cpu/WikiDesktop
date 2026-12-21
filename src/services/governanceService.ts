import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  makeSafeDocId,
  sanitizeStringList,
  slugify,
  truncate,
} from '../lib/validation';
import { extractWikiLinks } from '../lib/wikitext';
import type {
  BotCategory,
  BotStatus,
  TemplateCategory,
  UserAuditAction,
  WikiBot,
  WikiNamespace,
  WikiPage,
  WikiTemplate,
} from '../types/wiki';

export const BOT_CATEGORY_LABELS: Record<BotCategory, string> = {
  moderacao: 'Moderação',
  indexacao: 'Indexação',
  backup: 'Backup & Exportação',
  linkagem: 'Verificação de Links',
  formatacao: 'Padronização / Formatação',
};

export const BOT_STATUS_LABELS: Record<BotStatus, string> = {
  active: 'Ativo',
  paused: 'Pausado',
  disabled: 'Desativado',
};

export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  infobox: 'Infobox',
  aviso: 'Aviso Editorial',
  artigo: 'Artigo Completo',
  tabela: 'Tabela',
  navegacao: 'Navegação',
  lore: 'Dossiê / Lore',
};

export function isAdminTemplate(
  tpl: Pick<WikiTemplate, 'defaultNamespace' | 'defaultCategories'>
): boolean {
  if (tpl.defaultNamespace === 'sistema') return true;
  return tpl.defaultCategories.some((cat) => {
    const norm = cat.trim().toLowerCase();
    return norm === 'administração' || norm === 'administracao' || norm === 'governança' || norm === 'governanca';
  });
}

const VALID_NAMESPACES: WikiNamespace[] = [
  'artigo',
  'arquivo',
  'lore',
  'guia',
  'sistema',
  'rascunho',
];

function normalizeNamespaces(items: string[]): WikiNamespace[] {
  const valid = items.filter((ns): ns is WikiNamespace =>
    VALID_NAMESPACES.includes(ns as WikiNamespace)
  );
  return valid.length > 0 ? valid.slice(0, 6) : ['artigo'];
}

export async function recordGovernanceAudit(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  targetUid: string;
  targetName: string;
  action: UserAuditAction;
  previousValue: string;
  newValue: string;
  reason: string;
}): Promise<void> {
  const logId = makeSafeDocId('aud');
  const safeTargetUid =
    params.targetUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, BLUEPRINT_LIMITS.idMax) ||
    'sistema';
  try {
    await setDoc(doc(db, 'userAuditLogs', logId), {
      targetUid: safeTargetUid,
      targetName: truncate(params.targetName || 'Sistema', BLUEPRINT_LIMITS.displayNameMax) || 'Sistema',
      actorId: params.actor.uid,
      actorName:
        truncate(
          params.actorName || params.actor.displayName || 'Gestor',
          BLUEPRINT_LIMITS.displayNameMax
        ) || 'Gestor',
      actorRole: params.actorRole,
      action: params.action,
      previousValue: truncate(params.previousValue || '—', BLUEPRINT_LIMITS.auditValueMax) || '—',
      newValue: truncate(params.newValue || '—', BLUEPRINT_LIMITS.auditValueMax) || '—',
      reason: truncate(params.reason || 'Ação de governança', BLUEPRINT_LIMITS.auditReasonMax) || 'Ação de governança',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `userAuditLogs/${logId}`);
  }
}

// ------------------------------------------------------------------
// Default Seeds for Bots & Templates
// ------------------------------------------------------------------
export const DEFAULT_BOTS_SEED: Array<{
  botId: string;
  name: string;
  handle: string;
  category: BotCategory;
  status: BotStatus;
  description: string;
  rateLimitPerMin: number;
  scopeNamespaces: WikiNamespace[];
  autoApproveEdits: boolean;
  scheduleLabel: string;
  configJson: string;
}> = [
  {
    botId: 'linkcheck-bot',
    name: 'LinkCheck Bot',
    handle: '@linkcheck-bot',
    category: 'linkagem',
    status: 'active',
    description:
      'Varre todos os verbetes em busca de links internos [[slug]] quebrados ou pendentes de criação.',
    rateLimitPerMin: 20,
    scopeNamespaces: ['artigo', 'arquivo', 'lore', 'guia', 'sistema'],
    autoApproveEdits: false,
    scheduleLabel: 'A cada 30 min',
    configJson: JSON.stringify(
      {
        detectRedLinks: true,
        ignoreDrafts: true,
        reportBrokenLimit: 25,
      },
      null,
      2
    ),
  },
  {
    botId: 'indexador-bot',
    name: 'Indexador Bot',
    handle: '@indexador-bot',
    category: 'indexacao',
    status: 'active',
    description:
      'Identifica páginas sem categorias, sem tags ou sem metadados de infobox para padronização do índice.',
    rateLimitPerMin: 15,
    scopeNamespaces: ['artigo', 'arquivo', 'lore', 'guia'],
    autoApproveEdits: false,
    scheduleLabel: 'A cada 1 hora',
    configJson: JSON.stringify(
      {
        requireCategory: true,
        requireTags: true,
        minTagsCount: 1,
      },
      null,
      2
    ),
  },
  {
    botId: 'moderador-bot',
    name: 'Moderador Bot',
    handle: '@moderador-bot',
    category: 'moderacao',
    status: 'paused',
    description:
      'Audita artigos curtos, páginas sem subtítulo ou sem resumo de revisão para apoio à equipe burocrata.',
    rateLimitPerMin: 10,
    scopeNamespaces: ['artigo', 'lore', 'arquivo'],
    autoApproveEdits: false,
    scheduleLabel: 'Manual / Diário',
    configJson: JSON.stringify(
      {
        minContentLength: 120,
        requireSubtitle: true,
        flagProtectedWithoutSummary: true,
      },
      null,
      2
    ),
  },
  {
    botId: 'arquivista-backup-bot',
    name: 'Arquivista Backup Bot',
    handle: '@arquivista-bot',
    category: 'backup',
    status: 'active',
    description:
      'Consolida inventário do acervo, revisões totais e prepara verificação rápida para cópia de segurança.',
    rateLimitPerMin: 5,
    scopeNamespaces: ['artigo', 'arquivo', 'lore', 'guia', 'sistema'],
    autoApproveEdits: false,
    scheduleLabel: 'Diário às 03:00',
    configJson: JSON.stringify(
      {
        format: 'json',
        includeProtected: true,
        verifyChecksums: true,
      },
      null,
      2
    ),
  },
  {
    botId: 'formatador-wikitext-bot',
    name: 'Formatador Wikitext Bot',
    handle: '@formatador-bot',
    category: 'formatacao',
    status: 'active',
    description:
      'Detecta blocos wikitext abertos sem fechamento ([[note]], [[warning]], [[lore]], [[spoiler]]) e ausência de seções.',
    rateLimitPerMin: 25,
    scopeNamespaces: ['artigo', 'arquivo', 'lore', 'guia', 'sistema'],
    autoApproveEdits: false,
    scheduleLabel: 'A cada 45 min',
    configJson: JSON.stringify(
      {
        checkBalancedTags: ['note', 'warning', 'info', 'lore', 'spoiler'],
        requireHeadings: true,
        checkTrailingWhitespace: false,
      },
      null,
      2
    ),
  },
  {
    botId: 'antiespam-guard-bot',
    name: 'Sentinela Anti-Spam Bot',
    handle: '@sentinela-bot',
    category: 'moderacao',
    status: 'active',
    description:
      'Sinaliza links HTTP inseguros, excesso de caracteres em caixa alta e termos suspeitos em verbetes públicos.',
    rateLimitPerMin: 30,
    scopeNamespaces: ['artigo', 'arquivo', 'lore', 'guia', 'sistema'],
    autoApproveEdits: false,
    scheduleLabel: 'Contínuo / Manual',
    configJson: JSON.stringify(
      {
        flagInsecureHttpLinks: true,
        maxUppercaseRatio: 0.45,
        checkExternalLinkBurst: 6,
      },
      null,
      2
    ),
  },
  {
    botId: 'orfaos-grafo-bot',
    name: 'Caçador de Órfãos Bot',
    handle: '@orfaos-bot',
    category: 'linkagem',
    status: 'active',
    description:
      'Mapeia o grafo de backlinks [[slug]] e aponta páginas órfãs que não recebem nenhum link interno.',
    rateLimitPerMin: 15,
    scopeNamespaces: ['artigo', 'arquivo', 'lore', 'guia'],
    autoApproveEdits: false,
    scheduleLabel: 'A cada 2 horas',
    configJson: JSON.stringify(
      {
        ignoreSlugs: ['inicio', 'artigo:inicio'],
        minIncomingLinks: 1,
      },
      null,
      2
    ),
  },
  {
    botId: 'lgpd-compliance-bot',
    name: 'Auditor LGPD / Privacidade Bot',
    handle: '@lgpd-bot',
    category: 'moderacao',
    status: 'active',
    description:
      'Inspeciona páginas públicas em busca de possíveis dados pessoais expostos (e-mail, CPF, telefone) segundo LGPD, Marco Civil e RGPD.',
    rateLimitPerMin: 12,
    scopeNamespaces: ['artigo', 'arquivo', 'lore', 'guia', 'sistema'],
    autoApproveEdits: false,
    scheduleLabel: 'Diário às 06:00',
    configJson: JSON.stringify(
      {
        scanEmailPatterns: true,
        scanCpfPatterns: true,
        scanPhonePatterns: true,
        reportOnly: true,
      },
      null,
      2
    ),
  },
  {
    botId: 'taxonomia-tags-bot',
    name: 'Taxonomia & Tags Bot',
    handle: '@taxonomia-bot',
    category: 'indexacao',
    status: 'paused',
    description:
      'Analisa consistência de tags e categorias, identificando duplicações de caixa e etiquetas isoladas.',
    rateLimitPerMin: 10,
    scopeNamespaces: ['artigo', 'arquivo', 'lore', 'guia', 'sistema'],
    autoApproveEdits: false,
    scheduleLabel: 'Semanal / Manual',
    configJson: JSON.stringify(
      {
        detectCaseDuplicates: true,
        flagSingletonTags: true,
        maxTagsPerPage: 10,
      },
      null,
      2
    ),
  },
  {
    botId: 'espelho-revisoes-bot',
    name: 'Fiscal de Revisões Bot',
    handle: '@revisoes-bot',
    category: 'backup',
    status: 'paused',
    description:
      'Audita páginas com histórico intenso de edições, distribuição por status e integridade de códigos de infobox.',
    rateLimitPerMin: 8,
    scopeNamespaces: ['artigo', 'arquivo', 'lore', 'guia', 'sistema'],
    autoApproveEdits: false,
    scheduleLabel: 'Diário às 23:00',
    configJson: JSON.stringify(
      {
        highRevisionThreshold: 5,
        requireCodeOnProtected: true,
      },
      null,
      2
    ),
  },
];

export const DEFAULT_TEMPLATES_SEED: Array<{
  templateId: string;
  name: string;
  syntaxTag: string;
  category: TemplateCategory;
  description: string;
  defaultNamespace: WikiNamespace;
  defaultTags: string[];
  defaultCategories: string[];
  content: string;
  enabled: boolean;
}> = [
  {
    templateId: 'infobox-entidade',
    name: 'Infobox de Entidade',
    syntaxTag: '{{InfoboxEntidade}}',
    category: 'infobox',
    description:
      'Estrutura padrão para verbetes de personagens, sistemas, projetos ou conceitos centrais.',
    defaultNamespace: 'artigo',
    defaultTags: ['entidade', 'infobox', 'canon'],
    defaultCategories: ['Enciclopédia'],
    enabled: true,
    content: `[[info]]
**Resumo Rápido:** Preencha os campos do **Infobox Lateral** ao publicar este verbete para exibir código, tipo, origem e época.
[[/info]]

== Visão Geral ==

Apresente em 1 ou 2 parágrafos a definição principal da entidade e sua importância dentro do **Wiki Desktop**.

== Características ==

|| Atributo || Detalhe ||
|| Classificação || [[color:#0ea5e9|Padrão]] ||
|| Status || Ativo ||
|| Referência Principal || [[inicio|Página Inicial]] ||

== Notas Adicionais ==

- Adicione conexões usando links internos \`[[slug|Título]]\`.
- Registre fontes com \`[[ref|Fonte ou documento de referência]]\`.`,
  },
  {
    templateId: 'aviso-revisao-editorial',
    name: 'Aviso de Revisão Editorial',
    syntaxTag: '{{RevisaoEditorial}}',
    category: 'aviso',
    description:
      'Bloco de alerta para páginas em atualização, pendentes de fontes ou sob análise de burocratas.',
    defaultNamespace: 'sistema',
    defaultTags: ['moderacao', 'revisao', 'aviso'],
    defaultCategories: ['Administração'],
    enabled: true,
    content: `[[warning]]
**Revisão Editorial Necessária**
Este verbete está sob verificação da equipe de **Administradores e Burocratas**. Contribua com fontes verificáveis na aba **Discussão** antes de remover este aviso.
[[/warning]]

== Pendências Identificadas ==

- [ ] Confirmar fontes primárias e referências externas
- [ ] Padronizar categorias e tags do verbete
- [ ] Revisar links internos quebrados`,
  },
  {
    templateId: 'artigo-enciclopedico',
    name: 'Artigo Enciclopédico Completo',
    syntaxTag: '{{ArtigoCompleto}}',
    category: 'artigo',
    description:
      'Modelo completo com sumário, histórico, estrutura técnica, tabela e seção de referências.',
    defaultNamespace: 'artigo',
    defaultTags: ['artigo', 'modelo'],
    defaultCategories: ['Artigos'],
    enabled: true,
    content: `[[toc]]

== Introdução ==

Descreva de forma objetiva o tema central deste artigo. Utilize **negrito** para termos-chave e *itálico* para obras ou conceitos estrangeiros.

== Contexto Histórico ==

Explique a origem, evolução cronológica e principais marcos relacionados ao tema.

=== Marcos Principais ===

1. **Fase Inicial:** Definição do escopo e primeiros registros.
2. **Consolidação:** Ampliação colaborativa e revisão editorial.
3. **Estado Atual:** Manutenção contínua e documentação técnica.

== Especificações / Comparativo ==

|| Critério || Descrição || Observação ||
|| Escopo || Abrangência do registro || Revisado ||
|| Integridade || Fontes cruzadas || Em verificação ||

== Ver Também ==

- [[inicio|Página Inicial do Wiki Desktop]]
- [[guia:sintaxe-wiki|Guia de Sintaxe Wikitext]]`,
  },
  {
    templateId: 'dossie-lore-arquivo',
    name: 'Dossiê de Lore / Arquivo',
    syntaxTag: '{{DossieArquivo}}',
    category: 'lore',
    description:
      'Predefinição narrativa inspirada em arquivos Wikidot/Fandom com citação, registro e spoiler.',
    defaultNamespace: 'lore',
    defaultTags: ['lore', 'arquivo', 'dossie'],
    defaultCategories: ['Arquivos', 'Lore'],
    enabled: true,
    content: `[[lore]]
"E onde o registro é mantido íntegro, a memória permanece acessível."
[[/lore]]

== Identificação do Registro ==

- **Classificação:** Arquivo Restrito / Público
- **Origem:** [[lore:wazzimagiygg|Acervo Principal]]
- **Revisão:** Versão 1.0

== Transcrição ==

> Insira aqui o trecho documental, depoimento ou nota histórica principal.

[[spoiler|Exibir anotação complementar da curadoria]]
Conteúdo reservado, hipótese editorial ou conexão avançada com outros dossiês do acervo.
[[/spoiler]]`,
  },
  {
    templateId: 'tabela-comparativa',
    name: 'Tabela Comparativa Padrão',
    syntaxTag: '{{TabelaComparativa}}',
    category: 'tabela',
    description:
      'Bloco pronto para comparar versões, módulos, permissões ou especificações em artigos e guias.',
    defaultNamespace: 'guia',
    defaultTags: ['tabela', 'comparativo', 'guia'],
    defaultCategories: ['Guias'],
    enabled: true,
    content: `== Tabela Comparativa ==

|| Item || Categoria || Status || Responsável ||
|| Módulo A || Infraestrutura || Ativo || Administração ||
|| Módulo B || Documentação || Em revisão || Burocratas ||
|| Módulo C || Editoração || Planejado || Editores ||

[[note]]
Substitua os valores acima preservando as barras duplas \`||\` para manter o alinhamento automático.
[[/note]]`,
  },
  {
    templateId: 'politica-protecao-pagina',
    name: 'Aviso de Página Protegida',
    syntaxTag: '{{Protegida}}',
    category: 'aviso',
    description:
      'Comunicado administrativo para verbetes bloqueados contra edição direta por segurança ou estabilidade.',
    defaultNamespace: 'sistema',
    defaultTags: ['protegida', 'administracao', 'politica'],
    defaultCategories: ['Administração'],
    enabled: true,
    content: `[[warning]]
**Página Protegida pela Administração**
A edição direta deste verbete está restrita a **Administradores** para preservar integridade técnica ou evitar vandalismo.
[[/warning]]

== Informações da Proteção ==

|| Campo || Registro ||
|| Nível || Proteção Administrativa ||
|| Motivo || Estabilidade do documento oficial ||
|| Responsável || Equipe de Administração / Burocracia ||
|| Canal para sugestões || Aba **Discussão** deste verbete ||

== Como Propor Alterações ==

1. Abra a aba **Discussão** desta página.
2. Descreva a alteração desejada e inclua as fontes verificáveis.
3. Aguarde a revisão de um Administrador ou Burocrata.`,
  },
  {
    templateId: 'aviso-advertencia-conduta',
    name: 'Advertência / Moderação Editorial',
    syntaxTag: '{{Advertencia}}',
    category: 'aviso',
    description:
      'Modelo formal para registro de advertências, orientações de conduta e contestação conforme diretrizes internas.',
    defaultNamespace: 'sistema',
    defaultTags: ['moderacao', 'advertencia', 'conduta'],
    defaultCategories: ['Administração', 'Moderação'],
    enabled: true,
    content: `[[warning]]
**Aviso Formal de Moderação**
Esta página registra uma orientação editorial emitida por **Administradores ou Burocratas** do Wiki Desktop.
[[/warning]]

== Detalhes da Ocorrência ==

- **Motivo principal:** Descumprimento de diretriz editorial ou política de convivência.
- **Cláusula aplicável:** Diretriz de Qualidade e Conformidade.
- **Medida aplicada:** Orientação / Revisão / Bloqueio temporário.
- **Prazo para adequação:** 7 dias corridos.

== Direito de Resposta ==

Caso deseje contestar ou esclarecer este registro, responda de forma objetiva na aba **Discussão** ou acione a equipe responsável pela governança.`,
  },
  {
    templateId: 'diretriz-burocracia-rbac',
    name: 'Diretriz Administrativa & RBAC',
    syntaxTag: '{{DiretrizAdmin}}',
    category: 'artigo',
    description:
      'Estrutura oficial para políticas internas, papéis de acesso (RBAC) e fluxos de decisão administrativa.',
    defaultNamespace: 'sistema',
    defaultTags: ['rbac', 'governanca', 'politica', 'burocracia'],
    defaultCategories: ['Administração', 'Políticas'],
    enabled: true,
    content: `[[toc]]

[[info]]
**Documento Normativo Interno** — Versão 1.0 · Aplicável a todos os colaboradores autenticados do **Wiki Desktop**.
[[/info]]

== Objetivo ==

Estabelecer responsabilidades, limites de permissão e procedimentos de auditoria para manter a integridade do acervo colaborativo.

== Matriz de Responsabilidades ==

|| Papel || Atribuições Principais || Escopo de Aprovação ||
|| Editor || Criar e revisar páginas publicadas || Rascunhos e edições próprias ||
|| Burocrata || Gerenciar usuários, extensões, bots e predefinições || Governança operacional ||
|| Administrador || Gestão completa, remoção de perfis e segurança || Infraestrutura e políticas ||

== Regras de Auditoria ==

- Toda alteração de função, status, bot, extensão ou predefinição deve conter justificativa clara.
- Contas bloqueadas ou banidas têm privilégios revogados imediatamente.
- Decisões críticas ficam preservadas em log imutável para rastreabilidade.`,
  },
  {
    templateId: 'relatorio-auditoria-lgpd',
    name: 'Relatório de Auditoria & LGPD',
    syntaxTag: '{{AuditoriaLGPD}}',
    category: 'tabela',
    description:
      'Checklist e parecer técnico de conformidade com LGPD, Marco Civil da Internet e RGPD europeu.',
    defaultNamespace: 'sistema',
    defaultTags: ['lgpd', 'rgpd', 'marco-civil', 'auditoria'],
    defaultCategories: ['Administração', 'Conformidade'],
    enabled: true,
    content: `[[info]]
**Relatório de Conformidade & Privacidade** — LGPD (Lei 13.709/2018) · Marco Civil (Lei 12.965/2014) · RGPD (UE 2016/679).
[[/info]]

== Controles Verificados ==

|| Controle || Base Legal || Situação || Evidência ||
|| Consentimento de cookies || LGPD Art. 7º / RGPD Art. 6º || Conforme || Painel de Privacidade ||
|| Isolamento de PII (e-mail) || LGPD Art. 46 / RGPD Art. 32 || Conforme || Coleção privada isolada ||
|| Logs imutáveis de gestão || Marco Civil Art. 15 || Conforme || Coleção userAuditLogs ||
|| Direito de exclusão / portabilidade || LGPD Art. 18 / RGPD Art. 17 e 20 || Conforme || Exportação JSON ||

== Achados e Recomendações ==

- Executar periodicamente o **@lgpd-bot** para detectar exposição acidental de dados pessoais em artigos públicos.
- Revisar contas inativas com privilégios elevados a cada trimestre.

== Aprovação ==

- **Responsável pela auditoria:** Administração / Burocracia
- **Próxima revisão agendada:** 90 dias`,
  },
  {
    templateId: 'caixa-navegacao-sistema',
    name: 'Navbox / Índice de Administração',
    syntaxTag: '{{NavAdmin}}',
    category: 'navegacao',
    description:
      'Bloco de navegação rápida para páginas de sistema, políticas, guias e portais centrais da wiki.',
    defaultNamespace: 'sistema',
    defaultTags: ['navegacao', 'navbox', 'indice'],
    defaultCategories: ['Administração', 'Navegação'],
    enabled: true,
    content: `[[info]]
**Navegação Rápida — Portal Administrativo do Wiki Desktop**
[[/info]]

|| Seção || Páginas Recomendadas ||
|| Portais || [[inicio|Página Inicial]] · [[lore:wazzimagiygg|Acervo Principal]] ||
|| Documentação || [[guia:sintaxe-wiki|Guia de Sintaxe Wikitext]] ||
|| Governança || Use o console **Admin. Burocrata** no desktop para usuários, extensões, bots e predefinições ||

[[note]]
Inclua esta barra no rodapé de páginas oficiais para facilitar o acesso entre políticas e guias internos.
[[/note]]`,
  },
  {
    templateId: 'proposta-burocracia-rfc',
    name: 'Proposta Burocrata (RFC / Votação)',
    syntaxTag: '{{PropostaRFC}}',
    category: 'artigo',
    description:
      'Modelo formal para abrir solicitações de mudança (RFC), nomeações de cargo ou revisões de regras.',
    defaultNamespace: 'sistema',
    defaultTags: ['rfc', 'proposta', 'votacao', 'burocracia'],
    defaultCategories: ['Administração', 'Decisões'],
    enabled: true,
    content: `[[toc]]

[[note]]
**Status da Proposta:** Em discussão · Utilize o sistema de votos **+1 / -1** e a aba **Discussão** para registrar pareceres.
[[/note]]

== Resumo Executivo ==

Descreva em até 3 frases qual mudança está sendo proposta e qual problema ela resolve.

== Motivação ==

Explique o contexto atual, impactos para editores/leitores e riscos de manter o cenário sem alteração.

== Plano de Implementação ==

1. **Preparação:** Validar impacto em regras, predefinições e extensões.
2. **Aprovação:** Registrar quórum e parecer da equipe burocrata.
3. **Execução:** Aplicar alterações e auditar o resultado em \`userAuditLogs\`.

== Critério de Aprovação ==

- Aprovação mínima pela administração/burocracia ativa.
- Ausência de objeções técnicas de segurança ou privacidade.`,
  },
  {
    templateId: 'changelog-sistema',
    name: 'Registro de Mudanças (Changelog)',
    syntaxTag: '{{Changelog}}',
    category: 'tabela',
    description:
      'Tabela padronizada para documentar versões, recursos, correções e manutenções da wiki.',
    defaultNamespace: 'sistema',
    defaultTags: ['changelog', 'versao', 'sistema'],
    defaultCategories: ['Administração', 'Infraestrutura'],
    enabled: true,
    content: `== Registro de Mudanças (Changelog) ==

|| Versão || Data || Tipo || Descrição || Responsável ||
|| 1.2.0 || AAAA-MM-DD || Recurso || Expansão de bots e predefinições administrativas || Burocracia ||
|| 1.1.0 || AAAA-MM-DD || Segurança || Validação RBAC para gerenciamento de extensões || Administração ||
|| 1.0.0 || AAAA-MM-DD || Lançamento || Publicação inicial do Wiki Desktop || Fundação ||

[[note]]
Mantenha a versão mais recente sempre no topo da tabela para facilitar a leitura rápida.
[[/note]]`,
  },
  // --- Predefinições Administrativas Adicionais (sistema:) ---
  {
    templateId: 'aviso-exclusao-marcada',
    name: 'Aviso de Exclusão / Arquivamento',
    syntaxTag: '{{MarcadaExclusao}}',
    category: 'aviso',
    description:
      'Sinaliza uma página proposta para exclusão ou arquivamento, com motivo, prazo e espaço de contestação.',
    defaultNamespace: 'sistema',
    defaultTags: ['moderacao', 'exclusao', 'arquivamento'],
    defaultCategories: ['Administração', 'Moderação'],
    enabled: true,
    content: `[[warning]]
**Página Marcada para Revisão de Exclusão**
Este verbete foi sinalizado pela moderação para possível **remoção ou arquivamento**. Caso deseje defender sua permanência ou propor melhorias, registre seus argumentos na aba **Discussão** dentro do prazo informado.
[[/warning]]

== Dados da Solicitação ==

|| Campo || Detalhe ||
|| Motivo || Duplicidade / ausência de fontes / fora do escopo ||
|| Prazo para revisão || 7 dias corridos ||
|| Alternativa sugerida || Fundir conteúdo em verbete principal ou mover para rascunho ||

== Checklist da Curadoria ==

- [ ] Notificar o autor principal
- [ ] Conferir links internos que apontam para esta página
- [ ] Registrar decisão final após análise da discussão`,
  },
  {
    templateId: 'aviso-fusao-redirecionamento',
    name: 'Nota de Fusão / Redirecionamento',
    syntaxTag: '{{Fusao}}',
    category: 'aviso',
    description:
      'Indica que dois ou mais verbetes tratam do mesmo tema e devem ser unificados em uma página canônica.',
    defaultNamespace: 'sistema',
    defaultTags: ['fusao', 'redirecionamento', 'organizacao'],
    defaultCategories: ['Administração', 'Curadoria'],
    enabled: true,
    content: `[[info]]
**Proposta de Fusão de Conteúdo**
Este verbete possui sobreposição temática com outro artigo do acervo. A administração recomenda consolidar as informações em uma única página de referência.
[[/info]]

== Páginas Envolvidas ==

- **Página de destino sugerida:** [[inicio|Inserir link do verbete principal]]
- **Página de origem:** Inserir slug desta página

== Critérios para Unificação ==

- Preservar trechos relevantes e todas as referências válidas com \`[[ref|Fonte]]\`.
- Atualizar tags e categorias após a transferência do texto.
- Evitar perda de histórico registrando o resumo da fusão ao salvar.`,
  },
  {
    templateId: 'solicitacao-desbloqueio',
    name: 'Recurso de Revisão de Bloqueio',
    syntaxTag: '{{RecursoBloqueio}}',
    category: 'artigo',
    description:
      'Formulário formal para pedido de revisão, reavaliação de advertência ou desbloqueio de conta.',
    defaultNamespace: 'sistema',
    defaultTags: ['recurso', 'bloqueio', 'burocracia', 'revisao'],
    defaultCategories: ['Administração', 'Moderação'],
    enabled: true,
    content: `[[note]]
**Pedido de Revisão de Penalidade**
Preencha os campos abaixo de forma objetiva e respeitosa. Todo recurso é avaliado por **Burocratas ou Administradores** com base no histórico em auditoria.
[[/note]]

== Identificação ==

- **Nome de exibição da conta:** Inserir nome público
- **Data aproximada da ação:** AAAA-MM-DD
- **Tipo de restrição:** Advertência / Bloqueio temporário / Banimento

== Explicação e Contexto ==

Descreva brevemente o ocorrido e apresente esclarecimentos ou correções realizadas.

== Compromisso Editorial ==

- [ ] Li e compreendo as diretrizes de conduta da comunidade
- [ ] Comprometo-me a citar fontes e respeitar decisões de curadoria

== Parecer da Administração ==

- **Status:** Pendente de análise
- **Observações:** (A ser preenchido pelo gestor responsável)`,
  },
  // --- Predefinições Não Administrativas de Uso Comum ---
  {
    templateId: 'aviso-esboco-stub',
    name: 'Esboço (Artigo em Expansão)',
    syntaxTag: '{{Esboco}}',
    category: 'aviso',
    description:
      'Aviso leve de uso comum para artigos curtos que já trazem informação útil, mas aguardam ampliação.',
    defaultNamespace: 'artigo',
    defaultTags: ['esboco', 'em-expansao', 'artigo'],
    defaultCategories: ['Enciclopédia'],
    enabled: true,
    content: `[[tip]]
**Esboço — Este artigo ainda está em crescimento.**
Você conhece mais detalhes, referências ou curiosidades sobre este tema? Clique em **Editar** para ajudar a expandir o verbete!
[[/tip]]

== Resumo Inicial ==

Escreva em 2 ou 3 frases o conceito essencial deste verbete.

== Tópicos Sugeridos para Expansão ==

- Contexto ou origem
- Exemplos práticos ou obras relacionadas
- Referências e leituras complementares`,
  },
  {
    templateId: 'desambiguacao-pagina',
    name: 'Página de Desambiguação',
    syntaxTag: '{{Desambiguacao}}',
    category: 'navegacao',
    description:
      'Lista organizada para termos que podem se referir a múltiplos artigos, conceitos ou personagens.',
    defaultNamespace: 'artigo',
    defaultTags: ['desambiguacao', 'navegacao', 'indice'],
    defaultCategories: ['Navegação', 'Enciclopédia'],
    enabled: true,
    content: `[[info]]
**Desambiguação** — Este termo possui mais de um significado neste acervo. Escolha abaixo o verbete desejado.
[[/info]]

== Significados Principais ==

- [[inicio|Nome do primeiro significado]] — Breve explicação em uma linha.
- [[lore:wazzimagiygg|Nome do segundo significado]] — Breve explicação em uma linha.
- **Outro uso possível** — Ainda não possui página (crie com um título mais específico).

== Ver Também ==

- [[guia:sintaxe-wiki|Como criar links internos]]`,
  },
  {
    templateId: 'biografia-perfil',
    name: 'Biografia / Perfil',
    syntaxTag: '{{Biografia}}',
    category: 'infobox',
    description:
      'Modelo comum para biografias de pessoas, autores, cientistas ou fichas de personagens.',
    defaultNamespace: 'artigo',
    defaultTags: ['biografia', 'perfil', 'pessoa'],
    defaultCategories: ['Biografias', 'Enciclopédia'],
    enabled: true,
    content: `[[toc]]

== Resumo ==

Apresente quem é a pessoa ou personagem, sua área de atuação e por que é relevante no acervo.

== Ficha Rápida ==

|| Campo || Informação ||
|| Nome completo || Inserir nome ||
|| Nascimento / Origem || Data e local ||
|| Ocupação / Papel || Função principal ||
|| Período ativo || Ex.: 2015–presente ||

== Trajetória ==

Descreva os principais capítulos de vida, formação ou arco narrativo em ordem cronológica.

== Obras e Contribuições ==

- **Título 1** (Ano) — Breve descrição.
- **Título 2** (Ano) — Breve descrição.

== Referências ==

- Adicione fontes com \`[[ref|Autor, Obra, Ano]]\`.`,
  },
  {
    templateId: 'tutorial-passo-a-passo',
    name: 'Tutorial Passo a Passo',
    syntaxTag: '{{Tutorial}}',
    category: 'artigo',
    description:
      'Guia prático de uso comum com objetivos, pré-requisitos, etapas numeradas e dúvidas frequentes.',
    defaultNamespace: 'guia',
    defaultTags: ['tutorial', 'guia', 'passo-a-passo'],
    defaultCategories: ['Guias', 'Tutoriais'],
    enabled: true,
    content: `[[toc]]

== Objetivo ==

Explique o que o leitor aprenderá a fazer ao final deste tutorial.

== Pré-requisitos ==

- [ ] Conta ativa ou acesso ao ambiente necessário
- [ ] Conhecimento básico do tema relacionado

== Passo a Passo ==

=== 1. Preparação ===

Descreva o primeiro ajuste ou material necessário antes de começar.

=== 2. Execução Principal ===

1. Execute a primeira ação claramente.
2. Confira o resultado esperado antes de avançar.
3. Finalize com o comando ou configuração indicada.

=== 3. Verificação ===

[[tip]]
Confirme se o resultado corresponde ao esperado e anote qualquer erro recorrente abaixo.
[[/tip]]

== Problemas Comuns ==

- **Erro ou dificuldade:** Possível solução rápida.`,
  },
  {
    templateId: 'faq-perguntas-frequentes',
    name: 'FAQ / Perguntas Frequentes',
    syntaxTag: '{{FAQ}}',
    category: 'navegacao',
    description:
      'Bloco expansível de perguntas e respostas rápidas usando seções recolhíveis.',
    defaultNamespace: 'guia',
    defaultTags: ['faq', 'duvidas', 'ajuda'],
    defaultCategories: ['Guias', 'Ajuda'],
    enabled: true,
    content: `== Perguntas Frequentes (FAQ) ==

Clique em cada pergunta abaixo para expandir a resposta correspondente.

[[spoiler|1. Como encontro um verbete rapidamente?]]
Use a busca do Wiki Desktop ou navegue pelos links internos \`[[slug|Título]]\` presentes nas páginas principais.
[[/spoiler]]

[[spoiler|2. Preciso ter conta para editar páginas?]]
Sim. A leitura é aberta, mas criar e editar páginas requer login verificado para manter a segurança e o histórico de revisões.
[[/spoiler]]

[[spoiler|3. Como faço para sugerir melhorias em um artigo existente?]]
Abra a aba **Discussão** da própria página para propor correções, incluir fontes ou conversar com outros editores.
[[/spoiler]]

[[spoiler|4. Onde testo formatação antes de publicar?]]
Utilize o **Laboratório Wikitext** disponível no desktop para experimentar tabelas, cores, listas e blocos especiais.
[[/spoiler]]`,
  },
  {
    templateId: 'glossario-termos',
    name: 'Glossário de Termos',
    syntaxTag: '{{Glossario}}',
    category: 'tabela',
    description:
      'Tabela organizada em ordem alfabética para explicar siglas, jargões e conceitos recorrentes.',
    defaultNamespace: 'guia',
    defaultTags: ['glossario', 'termos', 'conceitos'],
    defaultCategories: ['Guias', 'Referência'],
    enabled: true,
    content: `== Glossário de Termos ==

Consulte abaixo as definições rápidas dos principais termos utilizados nesta seção da wiki.

|| Termo || Sigla / Alias || Definição || Página Relacionada ||
|| Acervo || Base || Conjunto completo de verbetes publicados || [[inicio|Página Inicial]] ||
|| Namespace || Prefixo || Categoria estrutural que organiza o endereço (\`artigo:\`, \`guia:\`, \`lore:\`) || [[guia:sintaxe-wiki|Sintaxe]] ||
|| Predefinição || Template || Modelo reutilizável para padronizar seções e avisos || [[guia:sintaxe-wiki|Sintaxe]] ||
|| Wikitext || Marcação || Linguagem de formatação usada nos artigos do Wiki Desktop || [[guia:sintaxe-wiki|Sintaxe]] ||

[[note]]
Mantenha os novos termos inseridos em ordem alfabética para facilitar a consulta.
[[/note]]`,
  },
  {
    templateId: 'ficha-projeto-tecnico',
    name: 'Ficha Técnica de Projeto / Obra',
    syntaxTag: '{{FichaProjeto}}',
    category: 'infobox',
    description:
      'Estrutura versátil para documentar aplicativos, livros, estudos, módulos ou projetos colaborativos.',
    defaultNamespace: 'arquivo',
    defaultTags: ['projeto', 'ficha-tecnica', 'documentacao'],
    defaultCategories: ['Projetos', 'Arquivos'],
    enabled: true,
    content: `[[toc]]

== Visão Geral do Projeto ==

Descreva o propósito central, o público-alvo e o problema que o projeto ou obra resolve.

== Ficha Técnica ==

|| Atributo || Detalhe ||
|| Nome / Título || Inserir nome do projeto ||
|| Versão / Edição || 1.0 ||
|| Status atual || Em desenvolvimento / Concluído / Arquivado ||
|| Responsáveis || Equipe ou autor(es) ||
|| Licença / Acesso || Aberto / Restrito ||

== Recursos e Componentes ==

- **Módulo principal:** Descrição breve.
- **Documentação:** Links de referência internos ou externos.

== Próximos Passos ==

- [ ] Revisar documentação técnica
- [ ] Adicionar exemplos de uso
- [ ] Publicar versão consolidada`,
  },
  {
    templateId: 'cronologia-linha-tempo',
    name: 'Linha do Tempo / Cronologia',
    syntaxTag: '{{Cronologia}}',
    category: 'lore',
    description:
      'Tabela cronológica e notas de época para eventos históricos, lançamentos ou linhas narrativas.',
    defaultNamespace: 'lore',
    defaultTags: ['cronologia', 'linha-do-tempo', 'eventos'],
    defaultCategories: ['História', 'Lore'],
    enabled: true,
    content: `[[lore]]
"Compreender a ordem dos acontecimentos é o primeiro passo para decifrar o presente."
[[/lore]]

== Linha do Tempo ==

|| Data / Período || Evento || Local / Escopo || Referência ||
|| Ano 01 || Marco inaugural || Registro inicial || [[inicio|Página Inicial]] ||
|| Ano 02 || Expansão ou descoberta || Fase intermediária || [[ref|Fonte documental]] ||
|| Ano 03 || Evento decisivo || Fase atual || [[ref|Arquivo histórico]] ||

== Notas de Contexto ==

- Use *itálico* para nomes de tratados, obras ou eras.
- Caso haja divergência entre fontes, documente as versões na aba **Discussão**.`,
  },
  {
    templateId: 'rascunho-rapido-checklist',
    name: 'Rascunho Rápido & Notas',
    syntaxTag: '{{RascunhoRapido}}',
    category: 'artigo',
    description:
      'Estrutura minimalista de uso diário para começar ideias, atas de pesquisa ou anotações antes de publicar.',
    defaultNamespace: 'rascunho',
    defaultTags: ['rascunho', 'notas', 'ideia'],
    defaultCategories: ['Rascunhos'],
    enabled: true,
    content: `[[note]]
**Rascunho em andamento** — Organize suas ideias aqui e mude o status para **Publicado** quando estiver pronto.
[[/note]]

== Ideia Principal ==

Escreva livremente o tema, título provisório e objetivo do verbete.

== Pontos para Desenvolver ==

- [ ] Escrever introdução clara
- [ ] Organizar seções com \`== Título ==\`
- [ ] Adicionar links internos \`[[slug|Título]]\`
- [ ] Incluir ao menos uma referência \`[[ref|Fonte]]\`

== Anotações Soltas ==

- Cole aqui rascunhos, citações e links para revisar depois.`,
  },
  // --- Novas Predefinições Administrativas Inéditas (sistema:) ---
  {
    templateId: 'aviso-carece-fontes',
    name: 'Aviso: Carece de Fontes',
    syntaxTag: '{{CareceFontes}}',
    category: 'aviso',
    description:
      'Sinaliza afirmações ou seções que ainda precisam de fontes verificáveis e citações de referência.',
    defaultNamespace: 'sistema',
    defaultTags: ['fontes', 'verificabilidade', 'moderacao'],
    defaultCategories: ['Administração', 'Qualidade'],
    enabled: true,
    content: `[[warning]]
**Este verbete carece de fontes verificáveis.**
Ajude a melhorar este artigo adicionando referências confiáveis com \`[[ref|Autor, Obra, Ano]]\`. Afirmações sem fonte podem ser questionadas ou removidas após revisão editorial.
[[/warning]]

== Pontos que Precisam de Citação ==

- Indicar seção ou parágrafo pendente de comprovação.
- Sugerir fontes primárias ou secundárias na aba **Discussão**.`,
  },
  {
    templateId: 'aviso-parcialidade-pov',
    name: 'Aviso: Ponto de Vista / Imparcialidade',
    syntaxTag: '{{Parcialidade}}',
    category: 'aviso',
    description:
      'Alerta editorial para textos cuja neutralidade está em disputa e requer debate equilibrado.',
    defaultNamespace: 'sistema',
    defaultTags: ['neutralidade', 'imparcialidade', 'moderacao'],
    defaultCategories: ['Administração', 'Moderação'],
    enabled: true,
    content: `[[warning]]
**A neutralidade deste artigo está em discussão.**
Alguns trechos podem apresentar ponto de vista parcial. Evite guerras de edição e utilize a aba **Discussão** para propor uma redação equilibrada com múltiplas fontes.
[[/warning]]

== Diretrizes de Revisão ==

- Substituir adjetivos opinativos por fatos verificáveis.
- Representar interpretações divergentes com o devido peso documental.
- Remover este aviso somente após consenso ou validação pela curadoria.`,
  },
  {
    templateId: 'aviso-conteudo-obsoleto',
    name: 'Aviso: Conteúdo Desatualizado',
    syntaxTag: '{{Desatualizado}}',
    category: 'aviso',
    description:
      'Indica que um guia, política ou artigo descreve informações antigas que precisam de atualização.',
    defaultNamespace: 'sistema',
    defaultTags: ['desatualizado', 'manutencao', 'revisao'],
    defaultCategories: ['Administração', 'Manutenção'],
    enabled: true,
    content: `[[info]]
**Informação potencialmente desatualizada.**
Partes deste verbete podem não refletir o estado atual do tema ou do sistema. Caso tenha dados recentes, edite a página e informe a fonte no resumo da revisão.
[[/info]]

== O Que Atualizar ==

- [ ] Revisar datas, versões ou estatísticas antigas
- [ ] Conferir links internos e externos
- [ ] Validar após atualização na aba **Verificação**`,
  },
  {
    templateId: 'relatorio-patrulha-verificacao',
    name: 'Relatório de Patrulha & Verificação',
    syntaxTag: '{{RelatorioPatrulha}}',
    category: 'tabela',
    description:
      'Modelo de acompanhamento periódico das páginas verificadas, alteradas pós-verificação e alterações patrulhadas.',
    defaultNamespace: 'sistema',
    defaultTags: ['patrulha', 'verificacao', 'relatorio', 'curadoria'],
    defaultCategories: ['Administração', 'Curadoria'],
    enabled: true,
    content: `[[info]]
**Relatório Periódico de Verificação & Patrulha** — Consolidado do painel **Admin. Burocrata → Verificação**.
[[/info]]

== Resumo do Ciclo ==

|| Indicador || Quantidade || Meta || Situação ||
|| Alterações pendentes || 0 || 0 || Em dia ||
|| Alterações patrulhadas || 0 || — || Concluído ||
|| Páginas verificadas || 0 || 100% || Em progresso ||
|| Alteradas pós-verificação || 0 || 0 || Monitorando ||

== Ocorrências Relevantes ==

- Registre aqui páginas que exigiram correção, reversão ou nota editorial.

== Responsável pelo Fechamento ==

- **Curador(a):** Administração / Burocracia
- **Data:** AAAA-MM-DD`,
  },
  {
    templateId: 'ata-reuniao-conselho',
    name: 'Ata de Reunião do Conselho Editorial',
    syntaxTag: '{{AtaConselho}}',
    category: 'artigo',
    description:
      'Registro formal de pauta, participantes, decisões e encaminhamentos de reuniões administrativas.',
    defaultNamespace: 'sistema',
    defaultTags: ['ata', 'reuniao', 'conselho', 'burocracia'],
    defaultCategories: ['Administração', 'Decisões'],
    enabled: true,
    content: `== Ata de Reunião — Conselho Editorial ==

- **Data:** AAAA-MM-DD
- **Moderador(a):** Nome do responsável
- **Participantes:** Listar administradores, burocratas e editores convidados

== Pauta ==

1. Revisão de propostas abertas (RFC)
2. Avaliação de verificação e patrulha recente
3. Melhorias em predefinições, extensões ou bots

== Deliberações ==

|| Item || Decisão || Responsável || Prazo ||
|| Item 1 || Aprovado / Adiado || Nome || AAAA-MM-DD ||

== Encaminhamentos ==

- [ ] Registrar decisões críticas nos logs ou políticas correspondentes
- [ ] Comunicar a comunidade sobre alterações relevantes`,
  },
  {
    templateId: 'aviso-direitos-autorais',
    name: 'Aviso: Direitos Autorais & Licença',
    syntaxTag: '{{DireitosAutorais}}',
    category: 'aviso',
    description:
      'Aviso para páginas ou mídias que exigem comprovação de licença, atribuição de autoria ou substituição.',
    defaultNamespace: 'sistema',
    defaultTags: ['licenca', 'direitos-autorais', 'atribuicao'],
    defaultCategories: ['Administração', 'Conformidade'],
    enabled: true,
    content: `[[warning]]
**Revisão de Licença e Direitos Autorais**
O texto ou mídia presente nesta página precisa ter sua origem e licença de uso confirmadas. Evite copiar conteúdo protegido sem autorização expressa.
[[/warning]]

== Informações de Atribuição ==

- **Autor(a) original:** Informar nome ou organização
- **Licença informada:** Domínio público / CC BY-SA / Uso autorizado
- **Link de origem:** Informar fonte verificável

[[note]]
Caso não haja comprovação de licença em até 7 dias, o trecho ou arquivo poderá ser removido pela administração.
[[/note]]`,
  },
  {
    templateId: 'pedido-renomeacao-pagina',
    name: 'Solicitação de Renomeação / Movimento',
    syntaxTag: '{{RenomearPagina}}',
    category: 'artigo',
    description:
      'Formulário para solicitar mudança de título ou namespace de uma página mantendo integridade dos links.',
    defaultNamespace: 'sistema',
    defaultTags: ['renomeacao', 'movimento', 'namespace', 'burocracia'],
    defaultCategories: ['Administração', 'Organização'],
    enabled: true,
    content: `[[note]]
**Solicitação de Renomeação ou Troca de Namespace**
Utilize este modelo para propor um título mais preciso ou mover o verbete para o prefixo adequado (\`artigo:\`, \`guia:\`, \`lore:\`, \`arquivo:\`).
[[/note]]

== Dados do Pedido ==

- **Endereço atual:** \`namespace:slug-atual\`
- **Novo título / endereço sugerido:** \`namespace:novo-slug\`
- **Justificativa:** Descreva por que a mudança melhora a clareza ou organização do acervo.

== Impacto em Links ==

- [ ] Verificar páginas que apontam para o endereço atual
- [ ] Atualizar referências internas após aprovação`,
  },
  // --- Novas Predefinições de Uso Comum Inéditas ---
  {
    templateId: 'aviso-spoiler-sinalizacao',
    name: 'Aviso de Spoiler (Leitura)',
    syntaxTag: '{{AvisoSpoiler}}',
    category: 'aviso',
    description:
      'Alerta amigável indicando que o artigo revela acontecimentos importantes de uma obra, campanha ou lore.',
    defaultNamespace: 'lore',
    defaultTags: ['spoiler', 'aviso', 'narrativa'],
    defaultCategories: ['Lore', 'Avisos'],
    enabled: true,
    content: `[[warning]]
**Aviso de Spoiler!**
As seções abaixo revelam detalhes cruciais da trama, desfechos ou arquivos secretos. Prossiga apenas se já conhecer a obra ou registro principal.
[[/warning]]

[[spoiler|Clique aqui para ler o conteúdo sensível]]
Insira aqui os trechos que revelam informações avançadas da história ou do dossiê.
[[/spoiler]]`,
  },
  {
    templateId: 'aviso-artigo-em-construcao',
    name: 'Em Construção (Edição Ativa)',
    syntaxTag: '{{EmConstrucao}}',
    category: 'aviso',
    description:
      'Banner temporário indicando que o autor está trabalhando ativamente na página para evitar conflitos de edição.',
    defaultNamespace: 'rascunho',
    defaultTags: ['em-construcao', 'wip', 'edicao'],
    defaultCategories: ['Rascunhos'],
    enabled: true,
    content: `[[info]]
**Página em construção ativa.**
Este artigo está recebendo uma grande revisão no momento. Para evitar conflitos de edição, aguarde alguns minutos ou deixe sugestões na aba **Discussão**.
[[/info]]

- **Responsável pela revisão:** Inserir nome do editor
- **Previsão de conclusão:** Hoje / Em breve`,
  },
  {
    templateId: 'citacao-destacada',
    name: 'Citação Destacada',
    syntaxTag: '{{CitacaoDestacada}}',
    category: 'artigo',
    description:
      'Bloco elegante para epígrafes, falas históricas ou trechos literários com autoria e fonte.',
    defaultNamespace: 'artigo',
    defaultTags: ['citacao', 'epigrafe', 'referencia'],
    defaultCategories: ['Enciclopédia'],
    enabled: true,
    content: `> "Insira aqui a citação literal, fala histórica ou trecho marcante que deseja destacar no artigo."

[[right]]
— **Nome do Autor ou Personagem**, *Título da Obra ou Documento* (Ano)[[ref|Indique página, capítulo ou link da fonte]]
[[/right]]`,
  },
  {
    templateId: 'lista-referencias-fontes',
    name: 'Seção de Referências & Bibliografia',
    syntaxTag: '{{Referencias}}',
    category: 'navegacao',
    description:
      'Rodapé padronizado para listar fontes bibliográficas, documentos primários, links externos e leituras extras.',
    defaultNamespace: 'artigo',
    defaultTags: ['referencias', 'bibliografia', 'fontes'],
    defaultCategories: ['Enciclopédia', 'Referência'],
    enabled: true,
    content: `---

== Referências ==

Use \`[[ref|Texto da fonte]]\` ao longo do texto para gerar numeração automática.

== Bibliografia ==

- **SOBRENOME, Nome.** *Título da Obra.* Editora, Ano.
- **AUTOR, Outro.** *Artigo ou Documento Técnico.* Publicação, Ano.

== Ligações Externas e Leitura Adicional ==

- [[inicio|Página Inicial do Wiki Desktop]]
- [Site oficial ou documentação externa](https://exemplo.org)`,
  },
  {
    templateId: 'infobox-local-geografia',
    name: 'Infobox de Local / Região',
    syntaxTag: '{{InfoboxLocal}}',
    category: 'infobox',
    description:
      'Ficha informativa para cidades, regiões, edifícios, instalações ou cenários geográficos/ficcionais.',
    defaultNamespace: 'artigo',
    defaultTags: ['local', 'geografia', 'regiao', 'infobox'],
    defaultCategories: ['Locais', 'Enciclopédia'],
    enabled: true,
    content: `[[toc]]

== Visão Geral ==

Apresente o local, sua localização geral e o papel que desempenha no contexto histórico ou narrativo.

== Ficha do Local ==

|| Atributo || Informação ||
|| Nome oficial || Inserir nome ||
|| Tipo || Cidade / Região / Instalação / Edifício ||
|| Localização / Setor || Coordenadas ou região maior ||
|| População / Ocupação || Estimativa ou status ||
|| Clima / Ambiente || Descrição breve ||
|| Situação atual || Ativo / Preservado / Abandonado ||

== História e Marcos ==

Descreva fundação, transformações importantes e pontos de interesse.

== Locais Relacionados ==

- [[inicio|Verbete principal relacionado]]`,
  },
  {
    templateId: 'infobox-organizacao-faccao',
    name: 'Infobox de Organização / Grupo',
    syntaxTag: '{{InfoboxOrganizacao}}',
    category: 'infobox',
    description:
      'Modelo completo para instituições, coletivos, empresas, ordens ou facções.',
    defaultNamespace: 'lore',
    defaultTags: ['organizacao', 'faccao', 'grupo', 'infobox'],
    defaultCategories: ['Organizações', 'Lore'],
    enabled: true,
    content: `[[toc]]

== Apresentação ==

Explique o propósito, área de atuação e origem da organização ou grupo.

== Dados da Organização ==

|| Campo || Detalhe ||
|| Nome completo || Inserir nome ||
|| Sigla / Abreviação || SIGLA ||
|| Fundação || Data ou era ||
|| Sede || Local principal ||
|| Liderança || Fundador(a) ou conselho ||
|| Situação || Ativa / Dissolvida / Inativa ||

== Estrutura e Princípios ==

- **Objetivo principal:** Missão central.
- **Divisões / Núcleos:** Principais equipes ou frentes de trabalho.

== Atuação Histórica ==

Relacione eventos e parcerias marcantes com links internos \`[[slug|Título]]\`.`,
  },
  {
    templateId: 'infobox-evento-historico',
    name: 'Infobox de Evento / Marco',
    syntaxTag: '{{InfoboxEvento}}',
    category: 'infobox',
    description:
      'Estrutura para documentar acontecimentos, lançamentos, incidentes ou datas históricas.',
    defaultNamespace: 'artigo',
    defaultTags: ['evento', 'historia', 'incidente', 'infobox'],
    defaultCategories: ['Eventos', 'História'],
    enabled: true,
    content: `[[toc]]

== Resumo do Evento ==

Descreva o que aconteceu, quando ocorreu e qual foi o seu impacto imediato.

== Ficha do Acontecimento ==

|| Campo || Informação ||
|| Data / Período || AAAA-MM-DD (início – fim) ||
|| Local || Onde ocorreu ||
|| Envolvidos || Pessoas, grupos ou sistemas ||
|| Causa principal || Gatilho ou contexto ||
|| Desfecho || Resultado consolidado ||

== Desenvolvimento ==

1. **Antecedentes:** Cenário anterior ao evento.
2. **Acontecimentos principais:** Sequência dos fatos.
3. **Consequências:** Mudanças duradouras geradas.`,
  },
  {
    templateId: 'infobox-item-artefato',
    name: 'Infobox de Item / Artefato',
    syntaxTag: '{{InfoboxArtefato}}',
    category: 'infobox',
    description:
      'Ficha técnica estilo Fandom/Wikidot para objetos, ferramentas, equipamentos, documentos físicos ou relíquias.',
    defaultNamespace: 'lore',
    defaultTags: ['item', 'artefato', 'objeto', 'infobox'],
    defaultCategories: ['Artefatos', 'Lore'],
    enabled: true,
    content: `[[toc]]

== Descrição ==

Apresente o item ou artefato, sua aparência e função conhecida.

== Especificações ==

|| Propriedade || Valor ||
|| Classificação || Ferramenta / Documento / Relíquia / Equipamento ||
|| Origem || Autor, época ou procedência ||
|| Material / Composição || Descrição física ||
|| Estado de conservação || Íntegro / Restaurado / Desaparecido ||
|| Localização atual || Acervo / Coleção / Desconhecida ||

== Histórico e Registro ==

Anote transferências de posse, descobertas ou uso documentado com \`[[ref|Fonte]]\`.`,
  },
  {
    templateId: 'galeria-midia-imagens',
    name: 'Galeria de Mídia & Legendas',
    syntaxTag: '{{Galeria}}',
    category: 'tabela',
    description:
      'Organiza imagens, diagramas ou registros visuais acompanhados de legendas, datas e créditos.',
    defaultNamespace: 'arquivo',
    defaultTags: ['galeria', 'imagens', 'midia', 'arquivo'],
    defaultCategories: ['Arquivos', 'Mídia'],
    enabled: true,
    content: `== Galeria de Registros ==

[[tip]]
Substitua os endereços abaixo por URLs válidas (\`https://...\` ou \`/assets/...\`) e mantenha sempre o crédito de autoria.
[[/tip]]

|| Arquivo / Prévia || Legenda || Data || Crédito / Licença ||
|| \`![Legenda 1](https://exemplo.org/imagem1.jpg)\` || Descrição objetiva da imagem 1 || AAAA-MM-DD || Autor / CC BY-SA ||
|| \`![Legenda 2](https://exemplo.org/imagem2.jpg)\` || Descrição objetiva da imagem 2 || AAAA-MM-DD || Autor / Domínio Público ||`,
  },
  {
    templateId: 'portal-tematico-hub',
    name: 'Portal Temático (Página Central)',
    syntaxTag: '{{Portal}}',
    category: 'navegacao',
    description:
      'Hub visual de navegação para reunir artigos principais, guias, categorias e pendências de um grande tema.',
    defaultNamespace: 'artigo',
    defaultTags: ['portal', 'hub', 'navegacao', 'indice'],
    defaultCategories: ['Portais', 'Navegação'],
    enabled: true,
    content: `[[center]]
== Portal: Nome do Tema ==
*Ponto de partida para explorar verbetes, guias e arquivos relacionados.*
[[/center]]

---

== Artigos em Destaque ==

- [[inicio|Artigo principal 1]] — Resumo curto em uma frase.
- [[lore:wazzimagiygg|Artigo principal 2]] — Resumo curto em uma frase.

== Guias e Referências ==

|| Área || Acesso Rápido ||
|| Introdução || [[guia:sintaxe-wiki|Guia de Sintaxe Wikitext]] ||
|| Consulta || Glossários, tabelas e fichas técnicas ||
|| Colaboração || Deixe sugestões na aba **Discussão** ||

== Como Contribuir ==

- [ ] Revisar artigos marcados como **Esboço**
- [ ] Adicionar fontes verificáveis com \`[[ref|Fonte]]\`
- [ ] Propor novos verbetes para este portal`,
  },
  {
    templateId: 'tabela-receita-guia',
    name: 'Folha de Referência Rápida (Cheat Sheet)',
    syntaxTag: '{{GuiaReferencia}}',
    category: 'tabela',
    description:
      'Tabela compacta de comandos, atalhos, códigos ou regras para consulta rápida no dia a dia.',
    defaultNamespace: 'guia',
    defaultTags: ['referencia', 'atalhos', 'cheatsheet', 'guia'],
    defaultCategories: ['Guias', 'Referência'],
    enabled: true,
    content: `== Referência Rápida ==

Tabela sintética para consulta imediata de comandos, sintaxe ou atalhos.

|| Ação / Comando || Sintaxe ou Atalho || Resultado / Observação ||
|| Negrito || \`Ctrl+B\` / \`**texto**\` || **texto** ||
|| Itálico || \`Ctrl+I\` / \`*texto*\` || *texto* ||
|| Link interno || \`Ctrl+K\` / \`[[slug|Rótulo]]\` || Conecta a outro verbete ||
|| Referência || \`[[ref|Fonte]]\` || Cria nota de rodapé numerada ||
|| Bloco recolhível || \`[[spoiler|Título]]...[[/spoiler]]\` || Oculta detalhes longos ||`,
  },
  {
    templateId: 'anexo-transcricao-audio',
    name: 'Transcrição de Áudio / Entrevista / Log',
    syntaxTag: '{{Transcricao}}',
    category: 'lore',
    description:
      'Formatação limpa para transcrições de entrevistas, reuniões, gravações ou logs cronológicos.',
    defaultNamespace: 'arquivo',
    defaultTags: ['transcricao', 'entrevista', 'audio', 'log'],
    defaultCategories: ['Arquivos', 'Documentos'],
    enabled: true,
    content: `[[lore]]
**Registro de Transcrição** · Origem: Gravação / Entrevista · Duração: 00:00 · Revisado por: Curadoria
[[/lore]]

== Participantes ==

- **[E1] Entrevistador(a):** Nome ou função
- **[E2] Entrevistado(a):** Nome ou função

== Conteúdo Transcrito ==

- **[00:00] E1:** Pergunta inicial ou abertura do registro.
- **[00:18] E2:** Resposta transcrita fielmente. *(pausa breve)*
- **[01:05] E1:** Pergunta complementar ou encerramento.

[[note]]
Marque trechos inaudíveis como \`[inaudível 00:42]\` e preserve comentários contextuais entre colchetes.
[[/note]]`,
  },
  {
    templateId: 'nota-traducao-adaptacao',
    name: 'Nota de Tradução / Adaptação',
    syntaxTag: '{{Traducao}}',
    category: 'aviso',
    description:
      'Atribuição de origem para artigos traduzidos ou adaptados de outro idioma ou acervo.',
    defaultNamespace: 'artigo',
    defaultTags: ['traducao', 'adaptacao', 'atribuicao'],
    defaultCategories: ['Enciclopédia', 'Referência'],
    enabled: true,
    content: `[[info]]
**Nota de Tradução:** Este verbete foi traduzido e/ou adaptado de uma fonte original em outro idioma. Caso encontre termos técnicos ou expressões imprecisas, ajuste o texto e sinalize na aba **Discussão**.
[[/info]]

- **Idioma original:** Inglês / Espanhol / Outro
- **Título original:** Inserir título
- **Versão/Data da fonte:** AAAA-MM-DD
- **Revisão terminológica:** Pendente / Concluída`,
  },
  {
    templateId: 'checklist-revisao-qualidade',
    name: 'Checklist Pré-Publicação (Qualidade)',
    syntaxTag: '{{ChecklistQualidade}}',
    category: 'tabela',
    description:
      'Lista prática para autores conferirem estrutura, links, fontes e clareza antes de publicar ou pedir verificação.',
    defaultNamespace: 'rascunho',
    defaultTags: ['checklist', 'qualidade', 'revisao', 'rascunho'],
    defaultCategories: ['Rascunhos', 'Qualidade'],
    enabled: true,
    content: `== Checklist de Qualidade Pré-Publicação ==

|| Critério || Meta || Status ||
|| Título e subtítulo || Claros, objetivos e sem erros || [ ] Pendente ||
|| Estrutura || Seções H2/H3 organizadas e \`[[toc]]\` se longo || [ ] Pendente ||
|| Verificabilidade || Ao menos 1 fonte citada com \`[[ref|Fonte]]\` || [ ] Pendente ||
|| Navegação || Links internos válidos \`[[slug|Título]]\` || [ ] Pendente ||
|| Metadados || Tags e categorias preenchidas corretamente || [ ] Pendente ||

[[tip]]
Após marcar todos os itens, altere o status da página para **Publicado** e, se desejar, solicite revisão no console **Verificação**.
[[/tip]]`,
  },
  {
    templateId: 'diario-pesquisa-estudo',
    name: 'Nota de Pesquisa / Estudo',
    syntaxTag: '{{NotaPesquisa}}',
    category: 'artigo',
    description:
      'Estrutura para documentar investigações, hipóteses, evidências encontradas e perguntas em aberto.',
    defaultNamespace: 'rascunho',
    defaultTags: ['pesquisa', 'estudo', 'notas', 'investigacao'],
    defaultCategories: ['Rascunhos', 'Pesquisa'],
    enabled: true,
    content: `== Nota de Pesquisa ==

- **Tema / Pergunta central:** Qual questão esta pesquisa busca responder?
- **Data de início:** AAAA-MM-DD
- **Status:** Coletando fontes / Em análise / Concluído

== Hipótese Inicial ==

Descreva a suposição ou linha de investigação inicial.

== Achados e Evidências ==

1. **Achado 1:** Descrição com referência \`[[ref|Fonte]]\`.
2. **Achado 2:** Comparação ou dado relevante.

== Questões em Aberto ==

- [ ] Validar dado pendente
- [ ] Consolidar conclusões em um artigo definitivo`,
  },
  {
    templateId: 'resumo-artigo-destaque',
    name: 'Artigo em Destaque (Vitrine)',
    syntaxTag: '{{ArtigoDestaque}}',
    category: 'navegacao',
    description:
      'Card editorial para destacar um verbete verificado na página inicial ou em portais temáticos.',
    defaultNamespace: 'artigo',
    defaultTags: ['destaque', 'vitrine', 'curadoria'],
    defaultCategories: ['Enciclopédia', 'Navegação'],
    enabled: true,
    content: `[[info]]
**Artigo em Destaque da Curadoria**
[[/info]]

=== [[inicio|Título do Artigo em Destaque]] ===

Escreva um parágrafo envolvente de 3 a 4 linhas resumindo por que este verbete foi selecionado como leitura recomendada.

- **Situação editorial:** Verificado
- **Leitura sugerida:** [[inicio|Ler artigo completo]]`,
  },
  {
    templateId: 'ficha-obra-entretenimento',
    name: 'Ficha de Obra (Livro / Filme / Jogo)',
    syntaxTag: '{{FichaObra}}',
    category: 'infobox',
    description:
      'Modelo de uso comum para resenhas e verbetes de livros, filmes, séries, álbuns ou jogos.',
    defaultNamespace: 'artigo',
    defaultTags: ['obra', 'livro', 'filme', 'jogo', 'infobox'],
    defaultCategories: ['Cultura', 'Enciclopédia'],
    enabled: true,
    content: `[[toc]]

== Sinopse ==

Apresente a premissa da obra sem spoilers críticos.

== Ficha da Obra ==

|| Campo || Detalhe ||
|| Título original || Inserir título ||
|| Formato / Mídia || Livro / Filme / Série / Álbum / Jogo ||
|| Autoria / Direção || Nome(s) ||
|| Lançamento || Ano ||
|| Gênero || Categoria principal ||

== Recepção e Legado ==

Registre análise crítica, prêmios ou influência cultural com \`[[ref|Fonte]]\`.

== Ver Também ==

- [[inicio|Verbete ou autor relacionado]]`,
  },
];

// ------------------------------------------------------------------
// Bots CRUD & Real Diagnostic Execution
// ------------------------------------------------------------------
export async function seedDefaultBotsIfMissing(user: User): Promise<boolean> {
  const markerRef = doc(db, 'seedMeta', 'bots');
  try {
    const snap = await getDoc(markerRef);
    if (snap.exists()) return false;
  } catch {
    return false;
  }

  const authorName =
    truncate(user.displayName || user.email?.split('@')[0] || 'Gestor', BLUEPRINT_LIMITS.displayNameMax) ||
    'Gestor';

  const batch = writeBatch(db);
  batch.set(markerRef, {
    seededBy: user.uid,
    version: 1,
    createdAt: serverTimestamp(),
  });

  for (const bot of DEFAULT_BOTS_SEED) {
    batch.set(doc(db, 'bots', bot.botId), {
      ...bot,
      tasksRunCount: 0,
      lastRunSummary: 'Aguardando primeira execução manual.',
      authorId: user.uid,
      authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return true;
  } catch (error) {
    const recheck = await getDoc(markerRef).catch(() => null);
    if (recheck?.exists()) return false;
    handleFirestoreError(error, OperationType.WRITE, 'bots (seed)');
  }
}

export async function installMissingDefaultBots(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  existingBots: WikiBot[];
}): Promise<number> {
  const { actor, actorName, actorRole, existingBots } = params;
  const existingIds = new Set(existingBots.map((b) => b.botId));
  const missing = DEFAULT_BOTS_SEED.filter((b) => !existingIds.has(b.botId));
  if (missing.length === 0) return 0;

  const authorName =
    truncate(
      actorName || actor.displayName || actor.email?.split('@')[0] || 'Gestor',
      BLUEPRINT_LIMITS.displayNameMax
    ) || 'Gestor';

  const batch = writeBatch(db);
  for (const bot of missing) {
    batch.set(doc(db, 'bots', bot.botId), {
      ...bot,
      tasksRunCount: 0,
      lastRunSummary: 'Instalado pelo pacote administrativo.',
      authorId: actor.uid,
      authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'bots (package)');
  }

  await recordGovernanceAudit({
    actor,
    actorName: authorName,
    actorRole,
    targetUid: 'pacote-bots',
    targetName: 'Pacote de Bots',
    action: 'bot_change',
    previousValue: `${existingBots.length} bots`,
    newValue: `${existingBots.length + missing.length} bots`,
    reason: `${missing.length} novo(s) bot(s) padrão instalado(s): ${missing.map((m) => m.handle).join(', ')}.`,
  });

  return missing.length;
}

export function subscribeBots(onData: (items: WikiBot[]) => void): Unsubscribe {
  const q = query(collection(db, 'bots'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const list: WikiBot[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<WikiBot, 'id'>) });
      });
      list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'bots')
  );
}

export interface SaveBotInput {
  botId?: string;
  name: string;
  handle: string;
  category: BotCategory;
  status: BotStatus;
  description: string;
  rateLimitPerMin: number;
  scopeNamespaces: WikiNamespace[];
  autoApproveEdits: boolean;
  scheduleLabel: string;
  configJson: string;
}

export async function saveBot(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  existing?: WikiBot | null;
  input: SaveBotInput;
}): Promise<string> {
  const { actor, actorName, actorRole, existing, input } = params;
  const authorName =
    truncate(actorName || actor.displayName || 'Gestor', BLUEPRINT_LIMITS.displayNameMax) ||
    'Gestor';
  const rawId = existing
    ? existing.botId
    : slugify(input.botId || input.name).replace(/:/g, '-');
  const botId = (rawId || makeSafeDocId('bot')).slice(0, BLUEPRINT_LIMITS.botIdMax);
  const safeRate = Math.max(1, Math.min(120, Math.round(input.rateLimitPerMin || 10)));
  const safeHandleRaw = input.handle.trim() || `@${botId}`;
  const safeHandle = truncate(
    safeHandleRaw.startsWith('@') ? safeHandleRaw : `@${safeHandleRaw}`,
    BLUEPRINT_LIMITS.botHandleMax
  );
  const safeName = truncate(input.name || 'Novo Bot', BLUEPRINT_LIMITS.botNameMax);
  const safeConfig = input.configJson.slice(0, BLUEPRINT_LIMITS.botConfigJsonMax) || '{}';

  try {
    if (existing) {
      await updateDoc(doc(db, 'bots', botId), {
        name: safeName,
        handle: safeHandle,
        category: input.category,
        status: input.status,
        description: truncate(input.description, BLUEPRINT_LIMITS.botDescriptionMax),
        rateLimitPerMin: safeRate,
        scopeNamespaces: normalizeNamespaces(input.scopeNamespaces),
        autoApproveEdits: Boolean(input.autoApproveEdits),
        scheduleLabel: truncate(input.scheduleLabel || 'Manual', BLUEPRINT_LIMITS.botScheduleMax),
        configJson: safeConfig,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'bots', botId), {
        botId,
        name: safeName,
        handle: safeHandle,
        category: input.category,
        status: input.status,
        description: truncate(input.description, BLUEPRINT_LIMITS.botDescriptionMax),
        rateLimitPerMin: safeRate,
        scopeNamespaces: normalizeNamespaces(input.scopeNamespaces),
        autoApproveEdits: Boolean(input.autoApproveEdits),
        scheduleLabel: truncate(input.scheduleLabel || 'Manual', BLUEPRINT_LIMITS.botScheduleMax),
        configJson: safeConfig,
        tasksRunCount: 0,
        lastRunSummary: 'Bot criado e aguardando execução.',
        authorId: actor.uid,
        authorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existing ? OperationType.UPDATE : OperationType.CREATE,
      `bots/${botId}`
    );
  }

  await recordGovernanceAudit({
    actor,
    actorName: authorName,
    actorRole,
    targetUid: botId,
    targetName: safeName,
    action: 'bot_change',
    previousValue: existing ? BOT_STATUS_LABELS[existing.status] : 'Não existia',
    newValue: BOT_STATUS_LABELS[input.status],
    reason: existing
      ? `Configuração do bot ${safeHandle} atualizada (${BOT_CATEGORY_LABELS[input.category]}).`
      : `Novo bot ${safeHandle} criado (${BOT_CATEGORY_LABELS[input.category]}).`,
  });

  return botId;
}

export async function deleteBot(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  bot: WikiBot;
}): Promise<void> {
  const { actor, actorName, actorRole, bot } = params;
  try {
    await deleteDoc(doc(db, 'bots', bot.botId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bots/${bot.botId}`);
  }

  await recordGovernanceAudit({
    actor,
    actorName,
    actorRole,
    targetUid: bot.botId,
    targetName: bot.name,
    action: 'bot_change',
    previousValue: BOT_STATUS_LABELS[bot.status],
    newValue: 'Removido',
    reason: `Bot ${bot.handle} removido da plataforma.`,
  });
}

export interface BotRunReport {
  botId: string;
  botName: string;
  scannedPages: number;
  summary: string;
  findings: string[];
  ranAt: string;
}

export async function executeBotCycle(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  bot: WikiBot;
  pages: WikiPage[];
}): Promise<BotRunReport> {
  const { actor, actorName, actorRole, bot, pages } = params;
  const scoped = pages.filter(
    (p) =>
      bot.scopeNamespaces.length === 0 ||
      bot.scopeNamespaces.includes(p.namespace)
  );
  const findings: string[] = [];
  let summary = '';

  if (bot.botId === 'orfaos-grafo-bot') {
    const incoming = new Set<string>();
    for (const p of pages) {
      for (const lnk of extractWikiLinks(p.content)) {
        const lower = lnk.toLowerCase();
        incoming.add(lower);
        if (lower.includes(':')) incoming.add(lower.split(':')[1]);
      }
    }
    const orphans = scoped.filter((p) => {
      const slugLower = p.slug.toLowerCase();
      const shortSlug = slugLower.includes(':') ? slugLower.split(':')[1] : slugLower;
      if (shortSlug === 'inicio') return false;
      return (
        !incoming.has(slugLower) &&
        !incoming.has(shortSlug) &&
        !incoming.has(p.title.toLowerCase())
      );
    });
    for (const p of orphans) {
      findings.push(`Página órfã: ${p.title} (${p.slug}) sem backlinks recebidos.`);
    }
    summary = `Análise de grafo em ${scoped.length} página(s): ${orphans.length} página(s) órfã(s).`;
  } else if (bot.botId === 'lgpd-compliance-bot') {
    const emailRe = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
    const cpfRe = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/;
    const phoneRe = /\b(?:\+?55\s?)?(?:\(\d{2}\)\s?|\d{2}\s?)\d{4,5}-\d{4}\b/;
    let alerts = 0;
    for (const p of scoped) {
      const hits: string[] = [];
      if (emailRe.test(p.content)) hits.push('possível e-mail');
      if (cpfRe.test(p.content)) hits.push('padrão CPF');
      if (phoneRe.test(p.content)) hits.push('possível telefone');
      if (hits.length > 0) {
        alerts += 1;
        findings.push(`${p.title} (${p.slug}): revisão LGPD sugerida (${hits.join(', ')}).`);
      }
    }
    summary = `Auditoria LGPD em ${scoped.length} página(s): ${alerts} alerta(s) preventivo(s) de PII.`;
  } else if (bot.botId === 'antiespam-guard-bot') {
    let flagged = 0;
    for (const p of scoped) {
      const issues: string[] = [];
      const httpMatches = p.content.match(/http:\/\/[^\s)\]]+/gi) ?? [];
      if (httpMatches.length > 0) issues.push(`${httpMatches.length} link(s) HTTP inseguro(s)`);
      const letters = p.content.replace(/[^a-zA-ZÀ-ÿ]/g, '');
      const upper = p.content.replace(/[^A-ZÀ-Ý]/g, '');
      if (letters.length >= 60 && upper.length / letters.length > 0.45) {
        issues.push('excesso de MAIÚSCULAS');
      }
      if (issues.length > 0) {
        flagged += 1;
        findings.push(`${p.title}: ${issues.join(', ')}.`);
      }
    }
    summary = `Sentinela em ${scoped.length} página(s): ${flagged} página(s) sinalizada(s).`;
  } else if (bot.botId === 'taxonomia-tags-bot') {
    const tagCount = new Map<string, number>();
    const tagVariants = new Map<string, Set<string>>();
    for (const p of scoped) {
      for (const rawTag of p.tags) {
        const key = rawTag.trim().toLowerCase();
        if (!key) continue;
        tagCount.set(key, (tagCount.get(key) ?? 0) + 1);
        const set = tagVariants.get(key) ?? new Set<string>();
        set.add(rawTag.trim());
        tagVariants.set(key, set);
      }
    }
    const duplicates = Array.from(tagVariants.entries()).filter(([, v]) => v.size > 1);
    const singletons = Array.from(tagCount.entries()).filter(([, c]) => c === 1);
    for (const [k, vars] of duplicates) {
      findings.push(`Variação de caixa na tag "${k}": ${Array.from(vars).join(' / ')}.`);
    }
    if (singletons.length > 0) {
      findings.push(
        `${singletons.length} tag(s) usada(s) apenas uma vez: ${singletons
          .slice(0, 8)
          .map(([k]) => `#${k}`)
          .join(', ')}.`
      );
    }
    summary = `Taxonomia em ${scoped.length} página(s): ${duplicates.length} duplicação(ões), ${singletons.length} tag(s) isolada(s).`;
  } else if (bot.botId === 'espelho-revisoes-bot') {
    const byStatus: Record<string, number> = {};
    let heavyPages = 0;
    for (const p of scoped) {
      byStatus[p.status] = (byStatus[p.status] ?? 0) + 1;
      if ((p.revisionCount || 1) >= 5) {
        heavyPages += 1;
        findings.push(`${p.title}: ${p.revisionCount} revisões acumuladas.`);
      }
      if ((p.status === 'protected' || p.status === 'archived') && !p.infoboxCode) {
        findings.push(`${p.title} (${p.status}): sem código de infobox.`);
      }
    }
    const statusSummary = Object.entries(byStatus)
      .map(([k, v]) => `${k}=${v}`)
      .join(', ');
    summary = `Fiscalização em ${scoped.length} página(s) (${statusSummary || 'vazio'}): ${heavyPages} com ≥5 revisões.`;
  } else if (bot.category === 'linkagem') {
    const slugSet = new Set<string>();
    const titleSet = new Set<string>();
    for (const p of pages) {
      slugSet.add(p.slug.toLowerCase());
      titleSet.add(p.title.toLowerCase());
      if (p.slug.includes(':')) slugSet.add(p.slug.split(':')[1].toLowerCase());
    }
    let brokenCount = 0;
    for (const p of scoped) {
      const links = extractWikiLinks(p.content);
      const missing = links.filter((lnk) => {
        const lower = lnk.toLowerCase();
        const short = lower.includes(':') ? lower.split(':')[1] : lower;
        return !slugSet.has(lower) && !titleSet.has(lower) && !slugSet.has(short);
      });
      if (missing.length > 0) {
        brokenCount += missing.length;
        findings.push(
          `${p.title} (${p.slug}): ${missing.length} link(s) pendente(s) → ${missing.slice(0, 3).join(', ')}`
        );
      }
    }
    summary = `Varredura em ${scoped.length} página(s): ${brokenCount} link(s) pendente(s) encontrados.`;
  } else if (bot.category === 'indexacao') {
    let missingMeta = 0;
    for (const p of scoped) {
      const gaps: string[] = [];
      if (p.categories.length === 0) gaps.push('sem categoria');
      if (p.tags.length === 0) gaps.push('sem tags');
      if (!p.infoboxCode && !p.infoboxType) gaps.push('sem infobox');
      if (gaps.length > 0) {
        missingMeta += 1;
        findings.push(`${p.title}: ${gaps.join(', ')}.`);
      }
    }
    summary = `Indexação em ${scoped.length} página(s): ${missingMeta} com metadados incompletos.`;
  } else if (bot.category === 'moderacao') {
    let flagged = 0;
    for (const p of scoped) {
      const issues: string[] = [];
      if (p.content.trim().length < 120) issues.push('texto curto (< 120 caracteres)');
      if (!p.subtitle.trim()) issues.push('sem subtítulo');
      if (!p.summary.trim()) issues.push('sem resumo');
      if (issues.length > 0) {
        flagged += 1;
        findings.push(`${p.title}: ${issues.join(', ')}.`);
      }
    }
    summary = `Moderação em ${scoped.length} página(s): ${flagged} página(s) sinalizada(s) para revisão.`;
  } else if (bot.category === 'backup') {
    const totalRevs = scoped.reduce((acc, p) => acc + (p.revisionCount || 1), 0);
    const totalChars = scoped.reduce((acc, p) => acc + p.content.length, 0);
    summary = `Inventário verificado: ${scoped.length} página(s), ${totalRevs} revisão(ões), ${(totalChars / 1024).toFixed(1)} KB.`;
    findings.push(
      `Total de páginas elegíveis no escopo: ${scoped.length}`,
      `Total acumulado de revisões: ${totalRevs}`,
      `Volume textual aproximado: ${(totalChars / 1024).toFixed(1)} KB`
    );
  } else {
    const blockTags = ['note', 'warning', 'info', 'lore', 'spoiler'];
    let unformatted = 0;
    for (const p of scoped) {
      const issues: string[] = [];
      if (!/^==\s+/m.test(p.content) && !/^##\s+/m.test(p.content)) {
        issues.push('sem subtítulos de seção (== Título ==)');
      }
      for (const tag of blockTags) {
        const opens = (p.content.match(new RegExp(`\\[\\[${tag}(?:\\|[^\\]]*)?\\]\\]`, 'gi')) ?? []).length;
        const closes = (p.content.match(new RegExp(`\\[\\[/${tag}\\]\\]`, 'gi')) ?? []).length;
        if (opens !== closes) {
          issues.push(`bloco [[${tag}]] desbalanceado (${opens} aberto(s) / ${closes} fechado(s))`);
        }
      }
      if (issues.length > 0) {
        unformatted += 1;
        findings.push(`${p.title}: ${issues.join('; ')}.`);
      }
    }
    summary = `Checagem de formatação em ${scoped.length} página(s): ${unformatted} sugestão(ões) de estrutura.`;
  }

  const safeSummary = truncate(summary, BLUEPRINT_LIMITS.botLastRunSummaryMax);
  try {
    await updateDoc(doc(db, 'bots', bot.botId), {
      tasksRunCount: (bot.tasksRunCount || 0) + 1,
      lastRunSummary: safeSummary,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bots/${bot.botId}`);
  }

  await recordGovernanceAudit({
    actor,
    actorName,
    actorRole,
    targetUid: bot.botId,
    targetName: bot.name,
    action: 'bot_run',
    previousValue: `${bot.tasksRunCount || 0} exec.`,
    newValue: `${(bot.tasksRunCount || 0) + 1} exec.`,
    reason: safeSummary,
  });

  return {
    botId: bot.botId,
    botName: bot.name,
    scannedPages: scoped.length,
    summary: safeSummary,
    findings: findings.length > 0 ? findings : ['Nenhuma pendência encontrada neste ciclo.'],
    ranAt: new Date().toLocaleTimeString('pt-BR'),
  };
}

// ------------------------------------------------------------------
// Templates / Predefinições CRUD
// ------------------------------------------------------------------
export async function seedDefaultTemplatesIfMissing(user: User): Promise<boolean> {
  const markerRef = doc(db, 'seedMeta', 'templates');
  try {
    const snap = await getDoc(markerRef);
    if (snap.exists()) return false;
  } catch {
    return false;
  }

  const authorName =
    truncate(user.displayName || user.email?.split('@')[0] || 'Gestor', BLUEPRINT_LIMITS.displayNameMax) ||
    'Gestor';

  const batch = writeBatch(db);
  batch.set(markerRef, {
    seededBy: user.uid,
    version: 1,
    createdAt: serverTimestamp(),
  });

  for (const tpl of DEFAULT_TEMPLATES_SEED) {
    batch.set(doc(db, 'wikiTemplates', tpl.templateId), {
      ...tpl,
      authorId: user.uid,
      authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return true;
  } catch (error) {
    const recheck = await getDoc(markerRef).catch(() => null);
    if (recheck?.exists()) return false;
    handleFirestoreError(error, OperationType.WRITE, 'wikiTemplates (seed)');
  }
}

export async function installMissingDefaultTemplates(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  existingTemplates: WikiTemplate[];
}): Promise<number> {
  const { actor, actorName, actorRole, existingTemplates } = params;
  const existingIds = new Set(existingTemplates.map((t) => t.templateId));
  const missing = DEFAULT_TEMPLATES_SEED.filter((t) => !existingIds.has(t.templateId));
  if (missing.length === 0) return 0;

  const authorName =
    truncate(
      actorName || actor.displayName || actor.email?.split('@')[0] || 'Gestor',
      BLUEPRINT_LIMITS.displayNameMax
    ) || 'Gestor';

  const batch = writeBatch(db);
  for (const tpl of missing) {
    batch.set(doc(db, 'wikiTemplates', tpl.templateId), {
      ...tpl,
      authorId: actor.uid,
      authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'wikiTemplates (package)');
  }

  await recordGovernanceAudit({
    actor,
    actorName: authorName,
    actorRole,
    targetUid: 'pacote-predefinicoes',
    targetName: 'Pacote de Predefinições',
    action: 'template_change',
    previousValue: `${existingTemplates.length} modelos`,
    newValue: `${existingTemplates.length + missing.length} modelos`,
    reason: truncate(
      `${missing.length} nova(s) predefinição(ões) padrão instalada(s): ${missing.map((m) => m.syntaxTag).join(', ')}.`,
      BLUEPRINT_LIMITS.auditReasonMax
    ),
  });

  return missing.length;
}

export function subscribeTemplates(
  onData: (items: WikiTemplate[]) => void,
  includeDisabled = false
): Unsubscribe {
  const q = includeDisabled
    ? query(collection(db, 'wikiTemplates'), limit(100))
    : query(
        collection(db, 'wikiTemplates'),
        where('enabled', '==', true),
        limit(100)
      );
  return onSnapshot(
    q,
    (snap) => {
      const list: WikiTemplate[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<WikiTemplate, 'id'>) });
      });
      list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'wikiTemplates')
  );
}

export interface SaveTemplateInput {
  templateId?: string;
  name: string;
  syntaxTag: string;
  category: TemplateCategory;
  description: string;
  defaultNamespace: WikiNamespace;
  defaultTags: string[];
  defaultCategories: string[];
  content: string;
  enabled: boolean;
}

export async function saveTemplate(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  existing?: WikiTemplate | null;
  input: SaveTemplateInput;
}): Promise<string> {
  const { actor, actorName, actorRole, existing, input } = params;
  const authorName =
    truncate(actorName || actor.displayName || 'Gestor', BLUEPRINT_LIMITS.displayNameMax) ||
    'Gestor';
  const rawId = existing
    ? existing.templateId
    : slugify(input.templateId || input.name).replace(/:/g, '-');
  const templateId = (rawId || makeSafeDocId('tpl')).slice(
    0,
    BLUEPRINT_LIMITS.templateIdMax
  );
  const safeName = truncate(input.name || 'Nova Predefinição', BLUEPRINT_LIMITS.templateNameMax);
  const safeSyntax = truncate(
    input.syntaxTag.trim() || `{{${templateId}}}`,
    BLUEPRINT_LIMITS.templateSyntaxTagMax
  );

  try {
    if (existing) {
      await updateDoc(doc(db, 'wikiTemplates', templateId), {
        name: safeName,
        syntaxTag: safeSyntax,
        category: input.category,
        description: truncate(input.description, BLUEPRINT_LIMITS.templateDescriptionMax),
        defaultNamespace: input.defaultNamespace,
        defaultTags: sanitizeStringList(input.defaultTags, BLUEPRINT_LIMITS.tagsMax),
        defaultCategories: sanitizeStringList(
          input.defaultCategories,
          BLUEPRINT_LIMITS.categoriesMax
        ),
        content: input.content.slice(0, BLUEPRINT_LIMITS.templateContentMax),
        enabled: Boolean(input.enabled),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'wikiTemplates', templateId), {
        templateId,
        name: safeName,
        syntaxTag: safeSyntax,
        category: input.category,
        description: truncate(input.description, BLUEPRINT_LIMITS.templateDescriptionMax),
        defaultNamespace: input.defaultNamespace,
        defaultTags: sanitizeStringList(input.defaultTags, BLUEPRINT_LIMITS.tagsMax),
        defaultCategories: sanitizeStringList(
          input.defaultCategories,
          BLUEPRINT_LIMITS.categoriesMax
        ),
        content: input.content.slice(0, BLUEPRINT_LIMITS.templateContentMax),
        enabled: Boolean(input.enabled),
        authorId: actor.uid,
        authorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existing ? OperationType.UPDATE : OperationType.CREATE,
      `wikiTemplates/${templateId}`
    );
  }

  await recordGovernanceAudit({
    actor,
    actorName: authorName,
    actorRole,
    targetUid: templateId,
    targetName: safeName,
    action: 'template_change',
    previousValue: existing ? (existing.enabled ? 'Ativa' : 'Inativa') : 'Não existia',
    newValue: input.enabled ? 'Ativa' : 'Inativa',
    reason: existing
      ? `Predefinição ${safeSyntax} atualizada (${TEMPLATE_CATEGORY_LABELS[input.category]}).`
      : `Nova predefinição ${safeSyntax} criada (${TEMPLATE_CATEGORY_LABELS[input.category]}).`,
  });

  return templateId;
}

export async function deleteTemplate(params: {
  actor: User;
  actorName: string;
  actorRole: 'admin' | 'bureaucrat';
  template: WikiTemplate;
}): Promise<void> {
  const { actor, actorName, actorRole, template } = params;
  try {
    await deleteDoc(doc(db, 'wikiTemplates', template.templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `wikiTemplates/${template.templateId}`);
  }

  await recordGovernanceAudit({
    actor,
    actorName,
    actorRole,
    targetUid: template.templateId,
    targetName: template.name,
    action: 'template_change',
    previousValue: template.enabled ? 'Ativa' : 'Inativa',
    newValue: 'Removida',
    reason: `Predefinição ${template.syntaxTag} removida do sistema.`,
  });
}
