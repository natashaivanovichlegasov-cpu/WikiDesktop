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

  if (bot.category === 'linkagem') {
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
    let unformatted = 0;
    for (const p of scoped) {
      if (!/^==\s+/m.test(p.content) && !/^##\s+/m.test(p.content)) {
        unformatted += 1;
        findings.push(`${p.title}: sem subtítulos de seção (== Título == ou ## Título).`);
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
