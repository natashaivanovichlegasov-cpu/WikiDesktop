import { describe, expect, it } from 'vitest';
import {
  formatSafeBannerUrl,
  formatSafePhotoUrl,
  makeSafeDocId,
  parseCsvList,
  sanitizeStringList,
  slugify,
  truncate,
} from '../src/lib/validation';

describe('validation utilities', () => {
  it('slugifies accented Portuguese strings safely', () => {
    expect(slugify('Configuração & Aparência!')).toBe('configuracao-aparencia');
    expect(slugify('  Olá   Mundo  ')).toBe('ola-mundo');
    expect(slugify('!!!')).toMatch(/^pagina-\d+$/);
  });

  it('truncates trimmed text to max length', () => {
    expect(truncate('  WazzimaGiygg Core  ', 7)).toBe('Wazzima');
  });

  it('generates safe Firestore document IDs', () => {
    const id = makeSafeDocId('nota/teste!');
    expect(id).toMatch(/^[a-zA-Z0-9_-]+$/);
    expect(id.length).toBeLessThanOrEqual(128);
  });

  it('deduplicates and caps CSV/string lists case-insensitively', () => {
    expect(sanitizeStringList(['Wiki', 'wiki', '  Core ', ''], 10)).toEqual(['Wiki', 'Core']);
    expect(parseCsvList('a, b, A, c, d', 3)).toEqual(['a', 'b', 'c']);
  });

  it('restricts banner and photo URLs to safe schemes without whitespace', () => {
    expect(formatSafeBannerUrl('https://example.com/banner.jpg')).toBe('https://example.com/banner.jpg');
    expect(formatSafeBannerUrl('/assets/wall.png')).toBe('/assets/wall.png');
    expect(formatSafeBannerUrl('javascript:alert(1)')).toBe('');
    expect(formatSafeBannerUrl('http://insecure.example/x.png')).toBe('');
    expect(formatSafeBannerUrl('https://example.com/has space.png')).toBe('');

    expect(formatSafePhotoUrl('https://example.com/avatar.png')).toBe('https://example.com/avatar.png');
    expect(formatSafePhotoUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
    expect(formatSafePhotoUrl('javascript:void(0)')).toBe('');
  });
});
