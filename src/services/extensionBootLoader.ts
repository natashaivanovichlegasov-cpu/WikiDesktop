import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { ExtensionApp } from '../types/wiki';
import { INITIAL_EXTENSIONS } from './fileSystemService';

export type ExtensionBootEntryStatus = 'loaded' | 'missing' | 'error';

export interface ExtensionBootEntry {
  extId: string;
  name: string;
  fileName: string;
  version: string;
  status: ExtensionBootEntryStatus;
  reason?: string;
  memoryBytes: number;
  required: boolean;
  loadedAt?: string;
}

export interface LoadedExtensionMemoryRecord {
  extId: string;
  name: string;
  fileName: string;
  version: string;
  category: string;
  config: Record<string, unknown>;
  sourceCode: string;
  memoryBytes: number;
  loadedAt: string;
  checksum: string;
}

export interface ExtensionBootReport {
  ok: boolean;
  totalExpected: number;
  totalLoaded: number;
  totalFailed: number;
  bootedAt: string;
  durationMs: number;
  fatalError?: string;
  entries: ExtensionBootEntry[];
}

export interface ExtensionBootProgress {
  loaded: number;
  total: number;
  currentName: string;
}

// Browser-memory registry holding all validated & loaded extensions for the active session.
const memoryRegistry = new Map<string, LoadedExtensionMemoryRecord>();
let lastBootReport: ExtensionBootReport | null = null;

function computeSimpleChecksum(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function measureBytes(text: string): number {
  return new Blob([text]).size;
}

/**
 * Validates delimiter balance (ignoring quotes and comments) without using eval/new Function.
 */
function validateSourceStructure(code: string): { valid: boolean; reason?: string } {
  const trimmed = code.trim();
  if (!trimmed) {
    return { valid: false, reason: 'Código-fonte da extensão está vazio.' };
  }

  const stack: string[] = [];
  const pairs: Record<string, string> = { ')': '(', '}': '{', ']': '[' };
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    const next = trimmed[i + 1];
    const prev = trimmed[i - 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inSingle) {
      if (ch === "'" && prev !== '\\') inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"' && prev !== '\\') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '`' && prev !== '\\') inTemplate = false;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      continue;
    }

    if (ch === '(' || ch === '{' || ch === '[') {
      stack.push(ch);
    } else if (ch === ')' || ch === '}' || ch === ']') {
      const expected = pairs[ch];
      const top = stack.pop();
      if (top !== expected) {
        return {
          valid: false,
          reason: `Estrutura sintática inválida no código-fonte (delimitador "${ch}" inesperado).`,
        };
      }
    }
  }

  if (inSingle || inDouble || inTemplate) {
    return { valid: false, reason: 'String não fechada no código-fonte da extensão.' };
  }
  if (inBlockComment) {
    return { valid: false, reason: 'Comentário de bloco não fechado no código-fonte.' };
  }
  if (stack.length > 0) {
    return {
      valid: false,
      reason: `Delimitador "${stack[stack.length - 1]}" não fechado no código-fonte.`,
    };
  }

  return { valid: true };
}

function validateAndInstantiateExtension(
  ext: ExtensionApp,
  required: boolean
): { entry: ExtensionBootEntry; record?: LoadedExtensionMemoryRecord } {
  const extId = (ext.extId || ext.id || '').trim();
  const name = (ext.name || extId || 'Extensão sem nome').trim();
  const fileName = (ext.fileName || '').trim();
  const version = (ext.version || '').trim();
  const rawPayload = `${ext.configJson || ''}\n${ext.sourceCode || ''}`;
  const memoryBytes = measureBytes(rawPayload);

  if (!extId || !ext.name?.trim() || !fileName || !version) {
    return {
      entry: {
        extId: extId || 'sem-id',
        name,
        fileName: fileName || 'indefinido.app',
        version: version || '0.0.0',
        status: 'error',
        reason: 'Metadados obrigatórios ausentes (extId, nome, arquivo ou versão).',
        memoryBytes,
        required,
      },
    };
  }

  if (ext.fileType !== 'application') {
    return {
      entry: {
        extId,
        name,
        fileName,
        version,
        status: 'error',
        reason: 'Tipo de arquivo inválido: esperado Arquivo de Aplicação Editável.',
        memoryBytes,
        required,
      },
    };
  }

  if (!ext.enabled) {
    return {
      entry: {
        extId,
        name,
        fileName,
        version,
        status: 'error',
        reason: 'Extensão desativada — todas as extensões devem estar ativas e carregadas.',
        memoryBytes,
        required,
      },
    };
  }

  let parsedConfig: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(ext.configJson || '');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('O JSON de configuração precisa ser um objeto válido.');
    }
    parsedConfig = parsed as Record<string, unknown>;
  } catch (err) {
    return {
      entry: {
        extId,
        name,
        fileName,
        version,
        status: 'error',
        reason:
          err instanceof Error
            ? `Falha ao interpretar configJson: ${err.message}`
            : 'configJson inválido.',
        memoryBytes,
        required,
      },
    };
  }

  const codeCheck = validateSourceStructure(ext.sourceCode || '');
  if (!codeCheck.valid) {
    return {
      entry: {
        extId,
        name,
        fileName,
        version,
        status: 'error',
        reason: codeCheck.reason || 'Código-fonte inválido.',
        memoryBytes,
        required,
      },
    };
  }

  const loadedAt = new Date().toISOString();
  const record: LoadedExtensionMemoryRecord = {
    extId,
    name,
    fileName,
    version,
    category: ext.category || 'Geral',
    config: parsedConfig,
    sourceCode: ext.sourceCode,
    memoryBytes,
    loadedAt,
    checksum: computeSimpleChecksum(rawPayload),
  };

  return {
    entry: {
      extId,
      name,
      fileName,
      version,
      status: 'loaded',
      memoryBytes,
      required,
      loadedAt,
    },
    record,
  };
}

function syncGlobalMemorySnapshot(report: ExtensionBootReport): void {
  try {
    (window as unknown as Record<string, unknown>).__WIKI_DESKTOP_EXTENSIONS__ = {
      ok: report.ok,
      bootedAt: report.bootedAt,
      totalExpected: report.totalExpected,
      totalLoaded: report.totalLoaded,
      totalFailed: report.totalFailed,
      registry: Array.from(memoryRegistry.values()),
    };
  } catch {
    // Ignore read-only window environments
  }
}

export function getLoadedExtensionsMemorySnapshot(): LoadedExtensionMemoryRecord[] {
  return Array.from(memoryRegistry.values());
}

export function getLastExtensionBootReport(): ExtensionBootReport | null {
  return lastBootReport;
}

export function getLoadedExtensionById(
  extId: string
): LoadedExtensionMemoryRecord | undefined {
  return memoryRegistry.get(extId);
}

/**
 * Loads every required core extension and every extension stored in Firestore
 * into browser memory. Fails closed (ok: false) if ANY extension fails to load,
 * is missing, is disabled, or cannot be validated.
 */
export async function fetchAndBootExtensions(
  onProgress?: (progress: ExtensionBootProgress) => void
): Promise<ExtensionBootReport> {
  const started = performance.now();
  memoryRegistry.clear();

  const requiredIds = new Set(INITIAL_EXTENSIONS.map((e) => e.extId));

  try {
    onProgress?.({
      loaded: 0,
      total: INITIAL_EXTENSIONS.length,
      currentName: 'Consultando extensões no Firebase...',
    });

    const q = query(
      collection(db, 'extensions'),
      where('fileType', '==', 'application'),
      limit(100)
    );
    const snap = await getDocs(q);

    const fetched: ExtensionApp[] = [];
    snap.forEach((docSnap) => {
      fetched.push({ id: docSnap.id, ...(docSnap.data() as Omit<ExtensionApp, 'id'>) });
    });
    fetched.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    const fetchedByExtId = new Map<string, ExtensionApp>();
    for (const item of fetched) {
      const key = (item.extId || item.id).trim();
      if (key) fetchedByExtId.set(key, item);
    }

    const allEntries: ExtensionBootEntry[] = [];

    // Estimate total expected: union of required core extensions and fetched extensions
    const expectedIds = new Set<string>([
      ...INITIAL_EXTENSIONS.map((e) => e.extId),
      ...Array.from(fetchedByExtId.keys()),
    ]);
    const totalExpected = expectedIds.size;
    let processed = 0;

    // 1. Validate & load every fetched extension into browser memory
    for (const ext of fetched) {
      const key = (ext.extId || ext.id).trim();
      processed++;
      onProgress?.({
        loaded: processed,
        total: totalExpected,
        currentName: ext.name || key,
      });

      const { entry, record } = validateAndInstantiateExtension(
        ext,
        requiredIds.has(key)
      );
      allEntries.push(entry);
      if (record) {
        memoryRegistry.set(record.extId, record);
      }

      // Yield briefly so progress feedback renders smoothly
      await new Promise<void>((resolve) => window.setTimeout(resolve, 45));
    }

    // 2. Ensure every required core extension was present in Firestore & loaded
    for (const req of INITIAL_EXTENSIONS) {
      if (!fetchedByExtId.has(req.extId)) {
        processed++;
        onProgress?.({
          loaded: processed,
          total: totalExpected,
          currentName: req.name,
        });
        allEntries.push({
          extId: req.extId,
          name: req.name,
          fileName: req.fileName,
          version: req.version,
          status: 'missing',
          reason:
            'Extensão obrigatória não encontrada em sistema/extensões/extensões no Firebase.',
          memoryBytes: 0,
          required: true,
        });
      }
    }

    const totalLoaded = allEntries.filter((e) => e.status === 'loaded').length;
    const totalFailed = allEntries.filter((e) => e.status !== 'loaded').length;
    const ok =
      totalExpected > 0 &&
      totalLoaded === totalExpected &&
      totalFailed === 0 &&
      memoryRegistry.size === totalExpected;

    const report: ExtensionBootReport = {
      ok,
      totalExpected,
      totalLoaded,
      totalFailed,
      bootedAt: new Date().toLocaleString('pt-BR'),
      durationMs: Math.round(performance.now() - started),
      entries: allEntries,
    };

    lastBootReport = report;
    syncGlobalMemorySnapshot(report);
    return report;
  } catch (err) {
    memoryRegistry.clear();
    const message =
      err instanceof Error
        ? err.message
        : 'Falha desconhecida ao carregar extensões do banco de dados.';

    const report: ExtensionBootReport = {
      ok: false,
      totalExpected: INITIAL_EXTENSIONS.length,
      totalLoaded: 0,
      totalFailed: INITIAL_EXTENSIONS.length,
      bootedAt: new Date().toLocaleString('pt-BR'),
      durationMs: Math.round(performance.now() - started),
      fatalError: `Não foi possível acessar as extensões do sistema: ${message}`,
      entries: INITIAL_EXTENSIONS.map((req) => ({
        extId: req.extId,
        name: req.name,
        fileName: req.fileName,
        version: req.version,
        status: 'error',
        reason: 'Carregamento interrompido por falha de leitura no Firebase.',
        memoryBytes: 0,
        required: true,
      })),
    };

    lastBootReport = report;
    syncGlobalMemorySnapshot(report);
    return report;
  }
}
