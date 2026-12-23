import { BLUEPRINT_LIMITS, truncate } from './validation';

export interface WikiMentionRef {
  uid: string;
  displayName: string;
}

export const MENTION_NOTIFICATION_TITLE = 'Você foi mencionado';
export const MAX_MENTION_NOTIFICATIONS_PER_SAVE = 15;

/**
 * Canonical mention token format inside Wikitext:
 *   [[@<uid>|<Nome de Exibição>]]
 * or short form:
 *   [[@<uid>]]
 *
 * Matches Firestore `isValidId` constraints for `uid` (1..128 alphanumeric, `_`, `-`).
 */
export const MENTION_TOKEN_SOURCE =
  '\\[\\[@([a-zA-Z0-9_-]{1,128})(?:\\|([^\\]\\n]{1,100}))?\\]\\]';

export const MENTION_ROLE_LABELS: Record<'editor' | 'bureaucrat' | 'admin', string> = {
  editor: 'Editor',
  bureaucrat: 'Burocrata',
  admin: 'Administrador',
};

export function sanitizeMentionDisplayName(raw: string): string {
  const cleaned = raw
    .replace(/[\[\]|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return truncate(cleaned, BLUEPRINT_LIMITS.displayNameMax) || 'Colaborador';
}

export function isValidMentionUid(uid: string): boolean {
  const trimmed = uid.trim();
  return (
    trimmed.length >= 1 &&
    trimmed.length <= BLUEPRINT_LIMITS.idMax &&
    BLUEPRINT_LIMITS.idPattern.test(trimmed)
  );
}

/** Formats a safe canonical Wikitext user mention token. */
export function formatWikiMentionToken(uid: string, displayName: string): string {
  const safeUid = uid.trim();
  if (!isValidMentionUid(safeUid)) return sanitizeMentionDisplayName(displayName);
  const safeName = sanitizeMentionDisplayName(displayName);
  return `[[@${safeUid}|${safeName}]]`;
}

/**
 * Removes fenced code blocks and inline code spans so literal examples
 * (e.g., inside ``` or `...`) never trigger user mention notifications.
 */
function stripCodeSections(source: string): string {
  if (!source) return '';
  return source
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]+`/g, ' ')
    .replace(/\{\{[^}\n]+\}\}/g, ' ');
}

/** Extracts unique user mentions referenced inside Wikitext content. */
export function extractWikiMentions(source: string): WikiMentionRef[] {
  const cleaned = stripCodeSections(source);
  const re = new RegExp(MENTION_TOKEN_SOURCE, 'g');
  const seen = new Map<string, WikiMentionRef>();
  let match: RegExpExecArray | null;
  while ((match = re.exec(cleaned)) !== null) {
    const uid = match[1].trim();
    if (!isValidMentionUid(uid) || seen.has(uid)) continue;
    const displayName = sanitizeMentionDisplayName(match[2] || uid);
    seen.set(uid, { uid, displayName });
  }
  return Array.from(seen.values());
}

/**
 * Parses a single exact mention token `[[@uid|Name]]` or `[[@uid]]`.
 * Returns null if the string is not a valid mention token.
 */
export function parseWikiMentionToken(token: string): WikiMentionRef | null {
  const re = new RegExp(`^${MENTION_TOKEN_SOURCE}$`);
  const match = re.exec(token.trim());
  if (!match) return null;
  const uid = match[1].trim();
  if (!isValidMentionUid(uid)) return null;
  const displayName = sanitizeMentionDisplayName(match[2] || uid);
  return { uid, displayName };
}

/**
 * Computes distinct users newly referenced in `nextContent` compared to `prevContent`,
 * excluding `actorUid` and capping results at `maxCount` to protect Firestore quotas.
 */
export function getNewlyMentionedUsers(
  nextContent: string,
  prevContent: string,
  actorUid: string,
  maxCount = MAX_MENTION_NOTIFICATIONS_PER_SAVE
): WikiMentionRef[] {
  const prevUids = new Set(extractWikiMentions(prevContent).map((m) => m.uid));
  const out: WikiMentionRef[] = [];
  for (const mention of extractWikiMentions(nextContent)) {
    if (mention.uid === actorUid) continue;
    if (prevUids.has(mention.uid)) continue;
    out.push(mention);
    if (out.length >= maxCount) break;
  }
  return out;
}

export function isMentionNotification(title?: string): boolean {
  if (!title) return false;
  const lower = title.toLowerCase();
  return lower.includes('mencionado') || lower.includes('menção') || lower.includes('referência a você');
}
