import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearSyncedData,
  estimateApproxBytes,
  formatFirestoreDelta,
  getSyncedDataCount,
  getSyncedDataRecord,
  getSyncedDataRecords,
  recordSyncedData,
} from '../src/lib/promptwLogger';

describe('promptwLogger sync monitor', () => {
  beforeEach(() => {
    clearSyncedData();
  });

  it('formats Firestore deltas accurately', () => {
    expect(formatFirestoreDelta([])).toBe('sem delta');
    expect(formatFirestoreDelta([{ type: 'added' }, { type: 'added' }])).toBe('+2');
    expect(
      formatFirestoreDelta([
        { type: 'added' },
        { type: 'modified' },
        { type: 'modified' },
        { type: 'removed' },
      ])
    ).toBe('+1 ~2 -1');
  });

  it('estimates approximate serialized byte length safely', () => {
    expect(estimateApproxBytes(null)).toBe(0);
    expect(estimateApproxBytes(undefined)).toBe(0);
    expect(estimateApproxBytes('abc')).toBe(3);
    expect(estimateApproxBytes({ ok: true })).toBe(JSON.stringify({ ok: true }).length);
  });

  it('records synced snapshots, increments updateCount and redacts secrets', () => {
    recordSyncedData('wiki.pages', 'Sincronizado token=superSecret123', {
      label: 'Páginas Wiki',
      source: 'firestore',
      count: 12,
      sizeBytes: 2048,
      delta: '+2 ~1',
      preview: {
        title: 'Página Inicial',
        apiKey: 'AIzaSyFakeKeyValue',
        email: 'user@example.com',
        password: '123',
      },
    });

    expect(getSyncedDataCount()).toBe(1);
    const rec = getSyncedDataRecord('wiki.pages');
    expect(rec).toBeDefined();
    expect(rec?.label).toBe('Páginas Wiki');
    expect(rec?.source).toBe('firestore');
    expect(rec?.count).toBe(12);
    expect(rec?.updateCount).toBe(1);
    expect(rec?.summary).not.toContain('superSecret123');
    expect(rec?.summary).toContain('[oculto]');
    expect(rec?.preview).not.toContain('AIzaSyFakeKeyValue');
    expect(rec?.preview).not.toContain('user@example.com');
    expect(rec?.preview).toContain('[oculto]');

    recordSyncedData('wiki.pages', 'Atualização incremental', { count: 13 });
    expect(getSyncedDataRecord('wiki.pages')?.updateCount).toBe(2);
    expect(getSyncedDataRecord('wiki.pages')?.count).toBe(13);
    expect(getSyncedDataRecords()).toHaveLength(1);
  });
});
