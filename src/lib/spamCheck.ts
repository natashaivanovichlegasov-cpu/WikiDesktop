import type { WikiBot, WikiPage } from '../types/wiki';
import { BLUEPRINT_LIMITS, truncate } from './validation';

export type SpamSeverity = 'low' | 'medium' | 'high';

export interface SpamFinding {
  botId: string;
  botName: string;
  botHandle: string;
  severity: SpamSeverity;
  rule: string;
  detail: string;
}

export interface SpamScanReport {
  hasIssues: boolean;
  maxSeverity: SpamSeverity;
  botsTriggered: string[];
  botHandles: string[];
  findings: SpamFinding[];
  summaryLine: string;
}

export interface SpamFlagPayload {
  botHandles: string[];
  reasons: string[];
  summary: string;
}

export const POSSIBLE_SPAM_TAG = 'possivel-spam';
export const POSSIBLE_SPAM_SYNTAX = '{{PossivelSpam}}';
export const SPAM_NOTICE_MARKER_START = '[[warning]]\n**Aviso Automático — Possível Conteúdo de Spam';

const SEVERITY_RANK: Record<SpamSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

export const SEVERITY_LABELS: Record<SpamSeverity, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
};

const SHORTENER_DOMAINS = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'cutt.ly',
  'is.gd',
  'shorturl.at',
  'rb.gy',
  'ow.ly',
  'buff.ly',
  'goo.gl',
  'tiny.cc',
  'rebrand.ly',
];

const SUSPICIOUS_TLDS = [
  '.xyz',
  '.top',
  '.click',
  '.loan',
  '.zip',
  '.tk',
  '.ml',
  '.ga',
  '.cf',
  '.gq',
  '.buzz',
  '.icu',
];

const COMMERCIAL_SPAM_PATTERNS: Array<{ re: RegExp; label: string; severity: SpamSeverity }> = [
  { re: /\b(ganhe\s+dinheiro|renda\s+extra|dinheiro\s+f[aá]cil|lucro\s+garantido)\b/i, label: 'promessa de ganho fácil', severity: 'high' },
  { re: /\b(pix\s+garantido|pix\s+dobrado|urubu\s+do\s+pix|duplique\s+seu\s+pix)\b/i, label: 'indício de golpe financeiro (Pix)', severity: 'high' },
  { re: /\b(cassino\s+online|casa\s+de\s+apostas?|b[oô]nus\s+gr[aá]tis|jogue\s+e\s+ganhe|tigrinho|fortune\s+tiger)\b/i, label: 'divulgação de apostas/cassino', severity: 'high' },
  { re: /\b(compre\s+agora|clique\s+aqui|promo[cç][aã]o\s+imperd[ií]vel|desconto\s+exclusivo|oferta\s+por\s+tempo\s+limitado|aproveite\s+j[aá])\b/i, label: 'linguagem promocional agressiva', severity: 'medium' },
  { re: /\b(chame\s+no\s+whatsapp|link\s+na\s+bio|grupo\s+vip|sinais\s+gr[aá]tis|mentoria\s+milion[aá]ria)\b/i, label: 'captação comercial externa', severity: 'medium' },
  { re: /\b(free\s+money|buy\s+now|crypto\s+giveaway|limited\s+offer|guaranteed\s+profit|cheap\s+viagra|seo\s+backlinks?)\b/i, label: 'termo clássico de spam comercial', severity: 'high' },
  { re: /(?:https?:\/\/)?(?:wa\.me\/|chat\.whatsapp\.com\/|t\.me\/|bit\.ly\/)/i, label: 'link de redirecionamento/mensageiro comercial', severity: 'medium' },
];

const KEYBOARD_SMASH_RE = /\b(?:asdfg|qwert|zxcvb|hjklç|lkjhg|mnbvc|1234567|9876543)[a-z0-9]*\b/i;

function stripOwnSpamNotice(content: string): string {
  return content.replace(
    /\[\[warning\]\]\s*\*\*Aviso Automático — Possível Conteúdo de Spam[\s\S]*?\[\[\/warning\]\]\s*/gi,
    ''
  );
}

function isBotEnabledForRealtime(botId: string, bots?: WikiBot[]): boolean {
  if (!bots || bots.length === 0) return true;
  const found = bots.find((b) => b.botId === botId);
  if (!found) return true;
  return found.status === 'active';
}

function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s)\]|<>"]+/gi);
  return matches ?? [];
}

function getHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function scanLinksAndPhishing(rawText: string): SpamFinding[] {
  const botId = 'antiespam-links-bot';
  const botName = 'Sentinela de Links & Phishing Bot';
  const botHandle = '@antiespam-links-bot';
  const findings: SpamFinding[] = [];
  const urls = extractUrls(rawText);

  if (urls.length === 0) return findings;

  const shortenersHit = new Set<string>();
  const suspiciousTldsHit = new Set<string>();
  const domainCounts = new Map<string, number>();

  for (const u of urls) {
    const host = getHostname(u);
    if (!host) continue;
    domainCounts.set(host, (domainCounts.get(host) ?? 0) + 1);
    for (const s of SHORTENER_DOMAINS) {
      if (host === s || host.endsWith(`.${s}`)) {
        shortenersHit.add(host);
      }
    }
    for (const tld of SUSPICIOUS_TLDS) {
      if (host.endsWith(tld)) {
        suspiciousTldsHit.add(host);
      }
    }
  }

  if (shortenersHit.size > 0) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'high',
      rule: 'Encurtador de URL detectado',
      detail: `Links encurtados podem ocultar destinos maliciosos (${Array.from(shortenersHit).slice(0, 3).join(', ')}).`,
    });
  }

  if (suspiciousTldsHit.size > 0) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'high',
      rule: 'Domínio de alto risco',
      detail: `Domínio(s) com extensão comumente associada a spam/phishing (${Array.from(suspiciousTldsHit).slice(0, 3).join(', ')}).`,
    });
  }

  if (urls.length >= 6) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'medium',
      rule: 'Excesso de links externos',
      detail: `Foram encontrados ${urls.length} links externos no texto (limite preventivo: 5).`,
    });
  }

  const repeatedDomain = Array.from(domainCounts.entries()).find(([, c]) => c >= 4);
  if (repeatedDomain) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'medium',
      rule: 'Repetição excessiva do mesmo domínio',
      detail: `O domínio "${repeatedDomain[0]}" aparece ${repeatedDomain[1]} vezes.`,
    });
  }

  const httpLinks = urls.filter((u) => u.toLowerCase().startsWith('http://'));
  if (httpLinks.length > 0) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'low',
      rule: 'Link HTTP inseguro',
      detail: `${httpLinks.length} link(s) usam protocolo HTTP sem criptografia (prefira HTTPS).`,
    });
  }

  return findings;
}

export function scanCommercialSpam(title: string, rawText: string): SpamFinding[] {
  const botId = 'antiespam-comercial-bot';
  const botName = 'Detector de Propaganda & Golpes Bot';
  const botHandle = '@antiespam-comercial-bot';
  const combined = `${title}\n${rawText}`;
  const findings: SpamFinding[] = [];
  const matchedLabels = new Set<string>();

  for (const pat of COMMERCIAL_SPAM_PATTERNS) {
    if (pat.re.test(combined) && !matchedLabels.has(pat.label)) {
      matchedLabels.add(pat.label);
      const match = pat.re.exec(combined)?.[0] ?? '';
      findings.push({
        botId,
        botName,
        botHandle,
        severity: pat.severity,
        rule: 'Padrão comercial ou golpe suspeito',
        detail: `Detectado: ${pat.label}${match ? ` ("${truncate(match, 40)}")` : ''}.`,
      });
    }
  }

  const phoneMatches = rawText.match(/\b(?:\+?55\s?)?(?:\(\d{2}\)\s?|\d{2}\s?)\d{4,5}[-\s]?\d{4}\b/g) ?? [];
  if (phoneMatches.length >= 2) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'medium',
      rule: 'Múltiplos telefones de contato',
      detail: `Foram detectados ${phoneMatches.length} números de telefone no texto (indício de divulgação comercial ou exposição de dados).`,
    });
  }

  return findings;
}

export function scanFloodAndRepetition(title: string, rawText: string): SpamFinding[] {
  const botId = 'antiespam-flood-bot';
  const botName = 'Guardião Anti-Flood & Repetição Bot';
  const botHandle = '@antiespam-flood-bot';
  const findings: SpamFinding[] = [];
  const combined = `${title}\n${rawText}`;

  const charRepeat = /(.)\1{6,}/.exec(combined);
  if (charRepeat) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'medium',
      rule: 'Caracteres repetidos em sequência',
      detail: `Sequência repetitiva detectada ("${truncate(charRepeat[0], 18)}").`,
    });
  }

  const punctBurst = /[!?$%*]{4,}/.exec(combined);
  if (punctBurst) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'low',
      rule: 'Excesso de pontuação ou símbolos',
      detail: `Sequência exagerada de símbolos ("${truncate(punctBurst[0], 12)}").`,
    });
  }

  // Repeated non-empty lines (ignoring markdown dividers/table rows)
  const lineCounts = new Map<string, number>();
  for (const line of rawText.split('\n')) {
    const clean = line.trim().toLowerCase();
    if (clean.length < 18 || clean.startsWith('||') || clean.startsWith('---')) continue;
    lineCounts.set(clean, (lineCounts.get(clean) ?? 0) + 1);
  }
  const dupLine = Array.from(lineCounts.entries()).find(([, c]) => c >= 3);
  if (dupLine) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'high',
      rule: 'Linhas idênticas repetidas (flood)',
      detail: `Uma mesma linha foi repetida ${dupLine[1]} vezes ("${truncate(dupLine[0], 45)}").`,
    });
  }

  // Word flooding
  const words = rawText
    .toLowerCase()
    .replace(/[^a-zà-ÿ0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  if (words.length >= 25) {
    const freq = new Map<string, number>();
    for (const w of words) {
      freq.set(w, (freq.get(w) ?? 0) + 1);
    }
    const top = Array.from(freq.entries()).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] / words.length >= 0.22 && top[1] >= 8) {
      findings.push({
        botId,
        botName,
        botHandle,
        severity: 'high',
        rule: 'Repetição anormal de palavra-chave',
        detail: `A palavra "${top[0]}" representa ${Math.round((top[1] / words.length) * 100)}% do texto (${top[1]} ocorrências).`,
      });
    }
  }

  return findings;
}

export function scanContentQualityAndDuplicates(params: {
  title: string;
  content: string;
  tags: string[];
  existingPages?: WikiPage[];
  currentPageId?: string;
}): SpamFinding[] {
  const { title, content, tags, existingPages, currentPageId } = params;
  const botId = 'antiespam-conteudo-bot';
  const botName = 'Validador de Qualidade & Duplicidade Bot';
  const botHandle = '@antiespam-conteudo-bot';
  const findings: SpamFinding[] = [];
  const trimmed = content.trim();
  const urls = extractUrls(trimmed);

  if (KEYBOARD_SMASH_RE.test(`${title} ${trimmed}`)) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'medium',
      rule: 'Texto aleatório / teste suspeito',
      detail: 'Foram encontradas sequências típicas de digitação aleatória (ex.: "asdfg", "qwerty").',
    });
  }

  if (trimmed.length < 180 && urls.length >= 2) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'high',
      rule: 'Texto curto concentrado em links',
      detail: `Artigo com apenas ${trimmed.length} caracteres e ${urls.length} links externos (padrão comum de link-drop spam).`,
    });
  }

  if (tags.length >= 8) {
    const normalized = tags.map((t) => t.trim().toLowerCase()).filter(Boolean);
    const unique = new Set(normalized);
    if (unique.size < normalized.length) {
      findings.push({
        botId,
        botName,
        botHandle,
        severity: 'low',
        rule: 'Possível excesso ou duplicação de tags',
        detail: `${tags.length} tags informadas com termos repetidos (indício de keyword stuffing).`,
      });
    }
  }

  if (existingPages && existingPages.length > 0) {
    const normTitle = title.trim().toLowerCase();
    const sameTitle = existingPages.find(
      (p) => p.id !== currentPageId && p.title.trim().toLowerCase() === normTitle
    );
    if (sameTitle && normTitle.length >= 4) {
      findings.push({
        botId,
        botName,
        botHandle,
        severity: 'medium',
        rule: 'Título duplicado no acervo',
        detail: `Já existe outra página chamada "${sameTitle.title}" (${sameTitle.slug}).`,
      });
    }
  }

  return findings;
}

export function scanSentinelaGeneral(title: string, rawText: string): SpamFinding[] {
  const botId = 'antiespam-guard-bot';
  const botName = 'Sentinela Anti-Spam Bot';
  const botHandle = '@sentinela-bot';
  const findings: SpamFinding[] = [];
  const combined = `${title}\n${rawText}`;
  const letters = combined.replace(/[^a-zA-ZÀ-ÿ]/g, '');
  const upper = combined.replace(/[^A-ZÀ-Ý]/g, '');
  if (letters.length >= 60 && upper.length / letters.length > 0.45) {
    findings.push({
      botId,
      botName,
      botHandle,
      severity: 'medium',
      rule: 'Excesso de letras MAIÚSCULAS',
      detail: `${Math.round((upper.length / letters.length) * 100)}% do texto está em caixa alta (limite preventivo: 45%).`,
    });
  }
  return findings;
}

export function runSpamBotsCheck(params: {
  title: string;
  subtitle?: string;
  summary?: string;
  content: string;
  tags?: string[];
  existingPages?: WikiPage[];
  currentPageId?: string;
  activeBots?: WikiBot[];
}): SpamScanReport {
  const cleanContent = stripOwnSpamNotice(params.content);
  const textToScan = [params.subtitle || '', params.summary || '', cleanContent].join('\n');
  const findings: SpamFinding[] = [];

  if (isBotEnabledForRealtime('antiespam-links-bot', params.activeBots)) {
    findings.push(...scanLinksAndPhishing(textToScan));
  }
  if (isBotEnabledForRealtime('antiespam-comercial-bot', params.activeBots)) {
    findings.push(...scanCommercialSpam(params.title, textToScan));
  }
  if (isBotEnabledForRealtime('antiespam-flood-bot', params.activeBots)) {
    findings.push(...scanFloodAndRepetition(params.title, textToScan));
  }
  if (isBotEnabledForRealtime('antiespam-conteudo-bot', params.activeBots)) {
    findings.push(
      ...scanContentQualityAndDuplicates({
        title: params.title,
        content: cleanContent,
        tags: params.tags ?? [],
        existingPages: params.existingPages,
        currentPageId: params.currentPageId,
      })
    );
  }
  if (isBotEnabledForRealtime('antiespam-guard-bot', params.activeBots)) {
    findings.push(...scanSentinelaGeneral(params.title, textToScan));
  }

  let maxSeverity: SpamSeverity = 'low';
  const botNamesSet = new Set<string>();
  const botHandlesSet = new Set<string>();
  for (const f of findings) {
    if (SEVERITY_RANK[f.severity] > SEVERITY_RANK[maxSeverity]) {
      maxSeverity = f.severity;
    }
    botNamesSet.add(f.botName);
    botHandlesSet.add(f.botHandle);
  }

  const botsTriggered = Array.from(botNamesSet);
  const botHandles = Array.from(botHandlesSet);
  const summaryLine =
    findings.length === 0
      ? 'Nenhuma irregularidade de spam detectada.'
      : `${findings.length} alerta(s) emitido(s) por ${botHandles.join(', ')}.`;

  return {
    hasIssues: findings.length > 0,
    maxSeverity,
    botsTriggered,
    botHandles,
    findings,
    summaryLine,
  };
}

export function hasPossibleSpamNotice(content: string): boolean {
  return (
    content.includes(POSSIBLE_SPAM_SYNTAX) ||
    content.includes(SPAM_NOTICE_MARKER_START)
  );
}

export function buildPossibleSpamNoticeBlock(report: SpamScanReport): string {
  const handles = report.botHandles.join(', ') || '@sentinela-bot';
  const uniqueRules = Array.from(new Set(report.findings.map((f) => f.rule))).slice(0, 6);
  const reasonsText = uniqueRules.join('; ') || 'irregularidade detectada na revisão automática';
  return `[[warning]]
**Aviso Automático — Possível Conteúdo de Spam (${POSSIBLE_SPAM_SYNTAX})**
Este artigo foi sinalizado pelos robôs de verificação automática (**${handles}**) durante uma publicação ou edição após o editor optar por **ignorar o alerta**.
- **Motivos detectados:** ${reasonsText}.
- **Situação:** Aguardando análise da **Administração / Burocracia**. Não remova este aviso antes da avaliação da moderação.
[[/warning]]`;
}

export function prependPossibleSpamNotice(content: string, report: SpamScanReport): string {
  const block = buildPossibleSpamNoticeBlock(report);
  const withoutOld = stripOwnSpamNotice(content).trimStart();
  const combined = `${block}\n\n${withoutOld}`;
  return combined.slice(0, BLUEPRINT_LIMITS.contentMax);
}

export function appendPossibleSpamTag(tags: string[]): string[] {
  const exists = tags.some((t) => t.trim().toLowerCase() === POSSIBLE_SPAM_TAG);
  if (exists) return tags.slice(0, BLUEPRINT_LIMITS.tagsMax);
  if (tags.length >= BLUEPRINT_LIMITS.tagsMax) {
    return [...tags.slice(0, BLUEPRINT_LIMITS.tagsMax - 1), POSSIBLE_SPAM_TAG];
  }
  return [...tags, POSSIBLE_SPAM_TAG];
}

export function toSpamFlagPayload(report: SpamScanReport): SpamFlagPayload {
  const reasons = Array.from(new Set(report.findings.map((f) => f.rule))).slice(0, 4);
  return {
    botHandles: report.botHandles,
    reasons,
    summary: truncate(reasons.join('; ') || 'irregularidades detectadas', 180),
  };
}
