export const PROMPTW_PROCESS_NAME = 'promptw';
export const PROMPTW_DISPLAY_NAME = 'promptw.exe';
export const PROMPTW_PID = 4;

export type PromptwLogLevel = 'sys' | 'ts' | 'action' | 'net' | 'dom' | 'sync' | 'warn' | 'error';

export type SyncDataSource = 'firestore' | 'localStorage' | 'memory' | 'broadcast' | 'network';

export interface SyncSnapshotRecord {
  channel: string;
  label: string;
  source: SyncDataSource;
  count: number;
  sizeBytes: number;
  delta: string;
  summary: string;
  preview: string;
  updatedAt: number;
  timestamp: string;
  seq: number;
  updateCount: number;
}

export interface SyncSnapshotMeta {
  label?: string;
  source?: SyncDataSource;
  count?: number;
  sizeBytes?: number;
  delta?: string;
  preview?: unknown;
  emitLog?: boolean;
}

export interface PromptwLogEntry {
  id: string;
  seq: number;
  timestamp: string;
  isoTime: string;
  level: PromptwLogLevel;
  source: string;
  message: string;
}

export interface PromptwCrashInfo {
  stopCode: string;
  stopHex: string;
  reason: string;
  crashedAt: string;
  uptimeMs: number;
  totalLogs: number;
  lastEntries: PromptwLogEntry[];
}

const MAX_LOG_ENTRIES = 1200;
const MAX_MSG_LEN = 360;
const MAX_SYNC_CHANNELS = 120;
const MAX_SYNC_PREVIEW_LEN = 4000;
const SENSITIVE_KEY_RE = /^(password|senha|secret|token|stream[-_]?key|api[-_]?key|apikey|access[-_]?token|id[-_]?token|auth[-_]?token|authorization|credential|email|private[-_]?key)$/i;

const bootTimeMs = Date.now();
const entries: PromptwLogEntry[] = [];
const logListeners = new Set<(entry: PromptwLogEntry) => void>();
const crashListeners = new Set<(info: PromptwCrashInfo) => void>();
const syncRecords = new Map<string, SyncSnapshotRecord>();
const syncListeners = new Set<(records: SyncSnapshotRecord[]) => void>();
const lastSyncLogSig = new Map<string, { sig: string; at: number }>();

let seqCounter = 0;
let syncSeqCounter = 0;
let interceptorsInstalled = false;
let crashInfo: PromptwCrashInfo | null = null;
let lastResizeLogAt = 0;
let lastClickSig = '';
let lastClickAt = 0;
let reentrancyDepth = 0;

function formatTimeNow(): { timestamp: string; isoTime: string } {
  const now = new Date();
  return {
    timestamp: now.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    isoTime: now.toISOString(),
  };
}

function redactSensitiveText(input: string): string {
  return input
    .replace(/(stream[-_]?key|api[-_]?key|apikey|access[-_]?token|id[-_]?token|auth[-_]?token|token|password|senha|secret)\s*([=:])\s*([^\s&"',;]+)/gi, '$1$2[oculto]')
    .replace(/([?&](?:key|token|auth|secret|streamKey|apiKey)=)[^&\s]+/gi, '$1[oculto]');
}

function safeStringifyArg(arg: unknown): string {
  if (arg === null) return 'null';
  if (arg === undefined) return 'undefined';
  if (typeof arg === 'string') return arg;
  if (typeof arg === 'number' || typeof arg === 'boolean' || typeof arg === 'bigint') {
    return String(arg);
  }
  if (arg instanceof Error) {
    return `${arg.name}: ${arg.message}`;
  }
  if (typeof arg === 'function') {
    return `[Function ${arg.name || 'anonymous'}]`;
  }
  if (typeof arg === 'object') {
    try {
      const seen = new WeakSet<object>();
      return JSON.stringify(arg, (_k, v) => {
        if (typeof v === 'object' && v !== null) {
          if (seen.has(v)) return '[Circular]';
          seen.add(v);
        }
        return v;
      });
    } catch {
      return Object.prototype.toString.call(arg);
    }
  }
  return String(arg);
}

function sanitizeMessage(msg: string): string {
  const cleaned = redactSensitiveText(msg.replace(/\s+/g, ' ').trim());
  return cleaned.length > MAX_MSG_LEN ? `${cleaned.slice(0, MAX_MSG_LEN - 1)}…` : cleaned;
}

function sanitizePreviewValue(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'bigint') return String(value);
  if (typeof value === 'string') {
    const redacted = redactSensitiveText(value);
    if (redacted.length > 180) return `${redacted.slice(0, 179)}… (${redacted.length} chars)`;
    return redacted;
  }
  if (typeof value === 'function') return `[Function ${value.name || 'anonymous'}]`;
  if (depth >= 4) {
    return Array.isArray(value) ? `[Array(${value.length})]` : '[Object]';
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      try {
        return maybeTs.toDate().toISOString();
      } catch {
        // Fallback below
      }
    }
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    if (Array.isArray(value)) {
      const sliced = value.slice(0, 15).map((item) => sanitizePreviewValue(item, depth + 1, seen));
      if (value.length > 15) sliced.push(`… +${value.length - 15} itens`);
      return sliced;
    }
    const out: Record<string, unknown> = {};
    const keys = Object.keys(value as Record<string, unknown>);
    for (const key of keys.slice(0, 24)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = '[oculto]';
      } else {
        out[key] = sanitizePreviewValue((value as Record<string, unknown>)[key], depth + 1, seen);
      }
    }
    if (keys.length > 24) {
      out['…'] = `+${keys.length - 24} campos`;
    }
    return out;
  }
  return String(value);
}

function formatSyncPreview(preview: unknown): string {
  if (preview === undefined) return '';
  try {
    const safe = sanitizePreviewValue(preview);
    const json = typeof safe === 'string' ? safe : JSON.stringify(safe, null, 2);
    if (!json) return '';
    return json.length > MAX_SYNC_PREVIEW_LEN
      ? `${json.slice(0, MAX_SYNC_PREVIEW_LEN - 1)}…`
      : json;
  } catch {
    return safeStringifyArg(preview).slice(0, MAX_SYNC_PREVIEW_LEN);
  }
}

export function formatFirestoreDelta(
  changes: ReadonlyArray<{ type: string }>
): string {
  let added = 0;
  let modified = 0;
  let removed = 0;
  for (const ch of changes) {
    if (ch.type === 'added') added += 1;
    else if (ch.type === 'modified') modified += 1;
    else if (ch.type === 'removed') removed += 1;
  }
  const parts: string[] = [];
  if (added > 0) parts.push(`+${added}`);
  if (modified > 0) parts.push(`~${modified}`);
  if (removed > 0) parts.push(`-${removed}`);
  return parts.length > 0 ? parts.join(' ') : 'sem delta';
}

export function estimateApproxBytes(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'string') return value.length;
  try {
    return JSON.stringify(value).length;
  } catch {
    return 0;
  }
}

function emitSyncListeners(): void {
  const snapshot = getSyncedDataRecords();
  syncListeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Never allow sync panel errors to break the daemon
    }
  });
}

export function getSyncedDataRecords(): SyncSnapshotRecord[] {
  return Array.from(syncRecords.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getSyncedDataRecord(channel: string): SyncSnapshotRecord | undefined {
  return syncRecords.get(channel);
}

export function getSyncedDataCount(): number {
  return syncRecords.size;
}

export function subscribeSyncedData(
  listener: (records: SyncSnapshotRecord[]) => void
): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

export function clearSyncedData(): void {
  syncRecords.clear();
  lastSyncLogSig.clear();
  emitSyncListeners();
  logPromptwAction('sync', 'Cache do monitor de dados sincronizados limpo (listeners permanecem ativos).', 'sys');
}

export function recordSyncedData(
  channel: string,
  summary: string,
  meta?: SyncSnapshotMeta
): void {
  if (crashInfo) return;
  const cleanChannel = channel.trim().slice(0, 64);
  if (!cleanChannel) return;

  const existing = syncRecords.get(cleanChannel);
  const { timestamp } = formatTimeNow();
  const now = Date.now();
  const source: SyncDataSource = meta?.source ?? existing?.source ?? 'memory';
  const count = typeof meta?.count === 'number' && Number.isFinite(meta.count)
    ? Math.max(0, Math.floor(meta.count))
    : (existing?.count ?? 0);
  const sizeBytes = typeof meta?.sizeBytes === 'number' && Number.isFinite(meta.sizeBytes)
    ? Math.max(0, Math.floor(meta.sizeBytes))
    : (existing?.sizeBytes ?? 0);
  const delta = (meta?.delta ?? '').trim() || existing?.delta || 'sync';
  const cleanSummary = sanitizeMessage(summary);
  const preview = meta?.preview !== undefined ? formatSyncPreview(meta.preview) : (existing?.preview ?? '');

  syncSeqCounter += 1;
  const record: SyncSnapshotRecord = {
    channel: cleanChannel,
    label: (meta?.label ?? existing?.label ?? cleanChannel).slice(0, 60),
    source,
    count,
    sizeBytes,
    delta: delta.slice(0, 48),
    summary: cleanSummary,
    preview,
    updatedAt: now,
    timestamp,
    seq: syncSeqCounter,
    updateCount: (existing?.updateCount ?? 0) + 1,
  };

  if (!syncRecords.has(cleanChannel) && syncRecords.size >= MAX_SYNC_CHANNELS) {
    let oldestKey: string | null = null;
    let oldestAt = Infinity;
    for (const [k, v] of syncRecords.entries()) {
      if (v.updatedAt < oldestAt) {
        oldestAt = v.updatedAt;
        oldestKey = k;
      }
    }
    if (oldestKey) syncRecords.delete(oldestKey);
  }

  syncRecords.set(cleanChannel, record);
  emitSyncListeners();

  const shouldLog = meta?.emitLog !== false;
  if (shouldLog) {
    const sig = `${source}|${count}|${sizeBytes}|${delta}|${cleanSummary}`;
    const prev = lastSyncLogSig.get(cleanChannel);
    if (!prev || prev.sig !== sig || now - prev.at > 1500) {
      lastSyncLogSig.set(cleanChannel, { sig, at: now });
      const sizeLabel = sizeBytes > 0 ? ` · ${sizeBytes >= 1024 ? `${(sizeBytes / 1024).toFixed(1)}KB` : `${sizeBytes}B`}` : '';
      logPromptwAction(
        cleanChannel,
        `[${source}] ${cleanSummary} (${count} itens · ${delta}${sizeLabel})`,
        'sync'
      );
    }
  }
}

export function getPromptwBootTimeMs(): number {
  return bootTimeMs;
}

export function getPromptwUptimeMs(): number {
  return Math.max(0, Date.now() - bootTimeMs);
}

export function getPromptwLogs(): PromptwLogEntry[] {
  return entries.slice();
}

export function getPromptwLogCount(): number {
  return seqCounter;
}

export function formatPromptwLogsAsTxt(
  list: PromptwLogEntry[] = entries,
  meta?: { user?: string; filterLabel?: string; extraSection?: string }
): string {
  const exportedAt = new Date().toLocaleString('pt-BR');
  const uptimeSec = Math.floor(getPromptwUptimeMs() / 1000);
  const header = [
    '====================================================================',
    `WazzimaGiygg Core — Log do Prompt & Daemon ${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID})`,
    `Exportado em: ${exportedAt}`,
    ...(meta?.user ? [`Usuário: ${meta.user}`] : []),
    `Tempo ativo: ${uptimeSec}s | Registros exportados: ${list.length} | Total coletado: ${seqCounter}`,
    ...(meta?.filterLabel ? [`Filtro aplicado: ${meta.filterLabel}`] : []),
    '====================================================================',
  ].join('\n');

  const body =
    list.length === 0
      ? '(nenhum evento registrado no filtro atual)'
      : list
          .map(
            (e) =>
              `[${e.timestamp}] [#${e.seq}] [${e.level.toUpperCase()}] ${e.source}: ${e.message}`
          )
          .join('\n');

  const sections = [header];
  if (meta?.extraSection) {
    sections.push('', '--- SAÍDA VISÍVEL DO PROMPT ---', meta.extraSection);
  }
  const syncList = getSyncedDataRecords();
  if (syncList.length > 0) {
    sections.push(
      '',
      `--- DADOS SINCRONIZADOS ATUAIS (${syncList.length} canais) ---`,
      syncList
        .map(
          (r) =>
            `[${r.timestamp}] [${r.source}] ${r.channel} (${r.count} itens · ${r.delta} · ${r.sizeBytes}B · ${r.updateCount}x): ${r.summary}`
        )
        .join('\n')
    );
  }
  sections.push('', `--- REGISTROS DO DAEMON ${PROMPTW_DISPLAY_NAME} ---`, body, '');
  return sections.join('\n');
}

export function clearPromptwLogs(): void {
  entries.length = 0;
  logPromptwAction('promptw', 'Visualização/buffer de logs reiniciado pelo usuário (coleta continua ativa).', 'sys');
}

export function isPromptwKilled(): boolean {
  return crashInfo !== null;
}

export function getPromptwCrashInfo(): PromptwCrashInfo | null {
  return crashInfo;
}

export function subscribePromptwLogs(listener: (entry: PromptwLogEntry) => void): () => void {
  logListeners.add(listener);
  return () => {
    logListeners.delete(listener);
  };
}

export function subscribePromptwKilled(listener: (info: PromptwCrashInfo) => void): () => void {
  if (crashInfo) {
    listener(crashInfo);
  }
  crashListeners.add(listener);
  return () => {
    crashListeners.delete(listener);
  };
}

export function logPromptwAction(
  source: string,
  message: string,
  level: PromptwLogLevel = 'action'
): void {
  if (crashInfo) return;
  if (reentrancyDepth > 2) return;

  reentrancyDepth += 1;
  try {
    seqCounter += 1;
    const { timestamp, isoTime } = formatTimeNow();
    const entry: PromptwLogEntry = {
      id: `pw-${Date.now()}-${seqCounter}`,
      seq: seqCounter,
      timestamp,
      isoTime,
      level,
      source: source.slice(0, 36) || 'sys',
      message: sanitizeMessage(message),
    };
    entries.push(entry);
    if (entries.length > MAX_LOG_ENTRIES) {
      entries.splice(0, entries.length - MAX_LOG_ENTRIES);
    }
    logListeners.forEach((fn) => {
      try {
        fn(entry);
      } catch {
        // Never allow subscriber errors to break the daemon
      }
    });
  } finally {
    reentrancyDepth -= 1;
  }
}

export function triggerPromptwBsod(reason = 'taskkill promptw executado pelo usuário'): PromptwCrashInfo {
  if (crashInfo) return crashInfo;
  logPromptwAction(
    'kernel',
    `ENCERRAMENTO FORÇADO RECEBIDO: ${reason} — abortando ${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID})`,
    'error'
  );
  const info: PromptwCrashInfo = {
    stopCode: 'CRITICAL_PROCESS_DIED',
    stopHex: '0x000000EF',
    reason: sanitizeMessage(reason),
    crashedAt: new Date().toLocaleString('pt-BR'),
    uptimeMs: getPromptwUptimeMs(),
    totalLogs: seqCounter,
    lastEntries: entries.slice(-6),
  };
  crashInfo = info;
  crashListeners.forEach((fn) => {
    try {
      fn(info);
    } catch {
      // Ignore listener errors during fatal crash
    }
  });
  return info;
}

export function isPromptwTarget(raw: string): boolean {
  const norm = raw.trim().toLowerCase().replace(/^["']|["']$/g, '');
  return (
    norm === 'promptw' ||
    norm === 'promptw.exe' ||
    norm === 'promptw-daemon' ||
    norm === String(PROMPTW_PID) ||
    norm === `pid:${PROMPTW_PID}`
  );
}

function describeElement(el: Element): string {
  const htmlEl = el as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const aria = el.getAttribute('aria-label');
  const title = el.getAttribute('title');
  const dataWin = el.getAttribute('data-window-id');
  const dataShortcut = el.getAttribute('data-shortcut-id');
  const role = el.getAttribute('role');
  const isSensitiveInput =
    tag === 'input' &&
    ['password', 'email', 'hidden'].includes((el as HTMLInputElement).type?.toLowerCase() ?? '');
  const textRaw =
    tag === 'input' || tag === 'textarea' || isSensitiveInput
      ? ''
      : (htmlEl.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 48);
  const label = aria || title || textRaw || dataShortcut || el.id || role || '';
  if (dataWin && !label) return `<${tag}#${dataWin}>`;
  return label ? `<${tag}> "${label}"` : `<${tag}>`;
}

function shouldIgnoreFetchUrl(urlStr: string): boolean {
  if (!urlStr) return true;
  if (urlStr.startsWith('data:') || urlStr.startsWith('blob:')) return true;
  // Reduce noise from Firestore persistent long-polling background streams
  if (urlStr.includes('firestore.googleapis.com') && urlStr.includes('/Listen/channel')) {
    return true;
  }
  return false;
}

function formatFetchPath(input: RequestInfo | URL): string {
  const raw =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  try {
    const u = new URL(raw, window.location.origin);
    if (u.origin === window.location.origin) {
      return redactSensitiveText(`${u.pathname}${u.search}`);
    }
    return redactSensitiveText(`${u.hostname}${u.pathname}`);
  } catch {
    return redactSensitiveText(raw.slice(0, 120));
  }
}

export function installPromptwInterceptors(): void {
  if (interceptorsInstalled || typeof window === 'undefined') return;
  interceptorsInstalled = true;

  logPromptwAction(
    'kernel',
    `${PROMPTW_DISPLAY_NAME} (PID ${PROMPTW_PID}) iniciado em segundo plano — modo daemon oculto e protegido.`,
    'sys'
  );
  logPromptwAction(
    'kernel',
    `Ambiente: ${navigator.platform || 'Web'} · Viewport ${window.innerWidth}×${window.innerHeight} · Online: ${navigator.onLine ? 'sim' : 'não'}`,
    'sys'
  );

  // 1. Intercept TypeScript/JS console.* methods
  const originalConsole = {
    log: console.log.bind(console),
    info: console.info.bind(console),
    warn: console.warn.bind(console),
    error: console.error.bind(console),
  };

  const wrapConsole = (
    method: 'log' | 'info' | 'warn' | 'error',
    level: PromptwLogLevel,
    source: string
  ) => {
    try {
      console[method] = (...args: unknown[]) => {
        originalConsole[method](...args);
        if (reentrancyDepth > 0 || args.length === 0) return;
        const joined = args.map(safeStringifyArg).join(' ');
        if (!joined.trim()) return;
        // Ignore noisy Vite HMR websocket logs
        if (joined.includes('[vite]') || joined.includes('WebSocket connection to')) return;
        logPromptwAction(source, joined, level);
      };
    } catch {
      // Host environment prevents overriding console methods
    }
  };

  wrapConsole('log', 'ts', 'console.log');
  wrapConsole('info', 'ts', 'console.info');
  wrapConsole('warn', 'warn', 'console.warn');
  wrapConsole('error', 'error', 'console.error');

  // 2. Capture global runtime errors and unhandled rejections
  window.addEventListener('error', (event) => {
    const loc = event.filename ? ` (${event.filename.split('/').pop()}:${event.lineno})` : '';
    logPromptwAction('runtime', `${event.message || 'Erro de execução'}${loc}`, 'error');
  });

  window.addEventListener('unhandledrejection', (event) => {
    logPromptwAction('promise', `Unhandled rejection: ${safeStringifyArg(event.reason)}`, 'error');
  });

  // 3. Observe HTTP/API actions safely (window.fetch can be getter-only in some environments)
  let fetchHooked = false;
  if (typeof window.fetch === 'function') {
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
    const canPatch = !desc || desc.writable || desc.configurable;
    if (canPatch) {
      const origFetch = window.fetch.bind(window);
      const wrappedFetch: typeof window.fetch = async (
        input: RequestInfo | URL,
        init?: RequestInit
      ): Promise<Response> => {
        const rawUrl =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        const skip = shouldIgnoreFetchUrl(rawUrl);
        const method = (
          init?.method ||
          (typeof input === 'object' && 'method' in input ? input.method : 'GET') ||
          'GET'
        ).toUpperCase();
        const target = formatFetchPath(input);
        const t0 = performance.now();
        try {
          const res = await origFetch(input, init);
          if (!skip) {
            const dt = Math.round(performance.now() - t0);
            logPromptwAction(
              'fetch',
              `${method} ${target} → ${res.status} (${dt}ms)`,
              res.ok ? 'net' : 'warn'
            );
          }
          return res;
        } catch (err) {
          if (!skip) {
            const dt = Math.round(performance.now() - t0);
            logPromptwAction(
              'fetch',
              `${method} ${target} FALHOU (${dt}ms): ${safeStringifyArg(err)}`,
              'error'
            );
          }
          throw err;
        }
      };

      try {
        if (!desc || desc.writable) {
          window.fetch = wrappedFetch;
          fetchHooked = true;
        } else if (desc.configurable) {
          Object.defineProperty(window, 'fetch', {
            value: wrappedFetch,
            configurable: true,
            writable: true,
          });
          fetchHooked = true;
        }
      } catch {
        fetchHooked = false;
      }
    }
  }

  // Fallback for getter-only window.fetch: observe resource timings passively
  if (!fetchHooked && typeof PerformanceObserver === 'function') {
    try {
      const observer = new PerformanceObserver((list) => {
        for (const item of list.getEntries()) {
          const res = item as PerformanceResourceTiming;
          if (res.initiatorType !== 'fetch' && res.initiatorType !== 'xmlhttprequest') continue;
          if (shouldIgnoreFetchUrl(res.name)) continue;
          const dt = Math.round(res.duration);
          const status =
            'responseStatus' in res && typeof (res as PerformanceResourceTiming & { responseStatus?: number }).responseStatus === 'number'
              ? ` → ${(res as PerformanceResourceTiming & { responseStatus?: number }).responseStatus}`
              : '';
          logPromptwAction(
            res.initiatorType === 'fetch' ? 'fetch' : 'xhr',
            `${formatFetchPath(res.name)}${status} (${dt}ms)`,
            'net'
          );
        }
      });
      observer.observe({ type: 'resource', buffered: false });
    } catch {
      // PerformanceObserver resource type unavailable
    }
  }

  // 4. Wrap Storage writes (keys and byte sizes ONLY — never log raw secret values!)
  try {
    const origSetItem = Storage.prototype.setItem;
    const origRemoveItem = Storage.prototype.removeItem;
    Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
      origSetItem.call(this, key, value);
      if (this === window.localStorage && reentrancyDepth === 0) {
        const byteLen = typeof value === 'string' ? value.length : 0;
        if (!key.startsWith('firebase:') && key !== 'wazzima-console-history-v1') {
          logPromptwAction('localStorage', `setItem("${key}", ${byteLen} bytes)`, 'ts');
          recordSyncedData(`storage:${key}`, `Chave localStorage atualizada (${byteLen} bytes)`, {
            label: key,
            source: 'localStorage',
            count: 1,
            sizeBytes: byteLen,
            delta: 'gravado',
            preview: { key, sizeBytes: byteLen, updatedFrom: 'aba atual' },
            emitLog: true,
          });
        }
      }
    };
    Storage.prototype.removeItem = function (this: Storage, key: string) {
      origRemoveItem.call(this, key);
      if (this === window.localStorage && reentrancyDepth === 0 && !key.startsWith('firebase:')) {
        logPromptwAction('localStorage', `removeItem("${key}")`, 'ts');
        if (key !== 'wazzima-console-history-v1') {
          recordSyncedData(`storage:${key}`, 'Chave localStorage removida', {
            label: key,
            source: 'localStorage',
            count: 0,
            sizeBytes: 0,
            delta: 'removido',
            preview: { key, removed: true },
            emitLog: true,
          });
        }
      }
    };
  } catch {
    // Ignore restricted Storage environments
  }

  // 4b. Cross-tab localStorage synchronization listener (keys + byte sizes only)
  window.addEventListener('storage', (event) => {
    const key = event.key;
    if (!key) {
      recordSyncedData('storage:clear', 'localStorage limpo em outra aba', {
        label: 'localStorage (clear)',
        source: 'localStorage',
        count: 0,
        sizeBytes: 0,
        delta: 'limpo',
        preview: { action: 'clear', origin: 'outra aba' },
      });
      return;
    }
    if (key.startsWith('firebase:') || key === 'wazzima-console-history-v1') return;
    const newLen = typeof event.newValue === 'string' ? event.newValue.length : 0;
    const oldLen = typeof event.oldValue === 'string' ? event.oldValue.length : 0;
    const delta = event.newValue === null ? 'removido (aba)' : event.oldValue === null ? 'criado (aba)' : 'alterado (aba)';
    recordSyncedData(
      `storage:${key}`,
      `Sincronizado de outra aba (${oldLen}B → ${newLen}B)`,
      {
        label: key,
        source: 'localStorage',
        count: event.newValue === null ? 0 : 1,
        sizeBytes: newLen,
        delta,
        preview: { key, oldBytes: oldLen, newBytes: newLen, origin: 'cross-tab' },
      }
    );
  });

  // 5. Passive DOM & user interaction listener (no input values or passwords captured)
  document.addEventListener(
    'click',
    (e) => {
      const target = e.target as Element | null;
      if (!target) return;
      const actionable = target.closest(
        'button, a, [role="button"], [role="menuitem"], [role="tab"], [data-shortcut-id]'
      );
      if (!actionable) return;
      const desc = describeElement(actionable);
      const now = Date.now();
      if (desc === lastClickSig && now - lastClickAt < 250) return;
      lastClickSig = desc;
      lastClickAt = now;
      logPromptwAction('ui.click', desc, 'dom');
    },
    { capture: true, passive: true }
  );

  // Capture system-level shortcuts only (avoid logging regular typing)
  document.addEventListener(
    'keydown',
    (e) => {
      const isMod = e.ctrlKey || e.metaKey || e.altKey;
      const isSpecial = e.key === 'Escape' || e.key === 'F5' || (isMod && e.key.length === 1) || (isMod && e.key === 'Escape');
      if (!isSpecial) return;
      const parts: string[] = [];
      if (e.ctrlKey) parts.push('Ctrl');
      if (e.metaKey) parts.push('Meta');
      if (e.altKey) parts.push('Alt');
      if (e.shiftKey) parts.push('Shift');
      parts.push(e.key === ' ' ? 'Space' : e.key);
      logPromptwAction('ui.key', parts.join('+'), 'dom');
    },
    { capture: true, passive: true }
  );

  // 6. Lifecycle & connectivity events
  window.addEventListener('online', () => {
    logPromptwAction('network', 'Conexão restabelecida (online).', 'sys');
  });
  window.addEventListener('offline', () => {
    logPromptwAction('network', 'Conexão perdida (offline).', 'warn');
  });
  document.addEventListener('visibilitychange', () => {
    logPromptwAction(
      'window',
      document.hidden ? 'Aba oculta / em segundo plano.' : 'Aba em foco.',
      'sys'
    );
  });
  window.addEventListener('popstate', () => {
    logPromptwAction('router', `popstate → ${redactSensitiveText(window.location.pathname + window.location.search)}`, 'net');
  });
  window.addEventListener('resize', () => {
    const now = Date.now();
    if (now - lastResizeLogAt < 1200) return;
    lastResizeLogAt = now;
    logPromptwAction('viewport', `Redimensionado para ${window.innerWidth}×${window.innerHeight}`, 'sys');
  });

  logPromptwAction(
    'promptw',
    'Interceptores ativos: console.*, fetch, localStorage (aba + cross-tab), sync Firestore, erros TS, cliques UI e atalhos.',
    'sys'
  );
}
