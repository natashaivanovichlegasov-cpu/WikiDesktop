import { describe, expect, it } from 'vitest';
import {
  ACCENT_PRESETS,
  APPEARANCE_PRESETS,
  DEFAULT_APPEARANCE,
  sanitizeAppearance,
} from '../src/lib/appearanceStore';

describe('appearanceStore', () => {
  it('returns defaults when input is null, undefined or non-object', () => {
    expect(sanitizeAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(sanitizeAppearance(undefined)).toEqual(DEFAULT_APPEARANCE);
    expect(sanitizeAppearance('invalid')).toEqual(DEFAULT_APPEARANCE);
  });

  it('clamps numeric values into safe UI ranges and rounds pixel sizes', () => {
    const out = sanitizeAppearance({
      uiFontScale: 99,
      desktopIconSize: 12.6,
      desktopIconTileWidth: 500,
      desktopIconFontSize: 2,
      taskbarHeight: 15,
      windowRadius: 120,
      titleBarHeight: 99.4,
      windowOpacity: 10,
      windowBlur: 100,
      taskbarOpacity: 150,
      wallpaperBrightness: 5,
      wallpaperBlur: -4,
      wallpaperSaturate: 400,
      wallpaperContrast: 10,
      wallpaperOverlayOpacity: 99,
      wallpaperZoom: 50,
    });

    expect(out.uiFontScale).toBe(1.3);
    expect(out.desktopIconSize).toBe(36);
    expect(out.desktopIconTileWidth).toBe(132);
    expect(out.desktopIconFontSize).toBe(9.5);
    expect(out.taskbarHeight).toBe(38);
    expect(out.windowRadius).toBe(24);
    expect(out.titleBarHeight).toBe(52);
    expect(out.windowOpacity).toBe(75);
    expect(out.windowBlur).toBe(24);
    expect(out.taskbarOpacity).toBe(100);
    expect(out.wallpaperBrightness).toBe(40);
    expect(out.wallpaperBlur).toBe(0);
    expect(out.wallpaperSaturate).toBe(180);
    expect(out.wallpaperContrast).toBe(70);
    expect(out.wallpaperOverlayOpacity).toBe(70);
    expect(out.wallpaperZoom).toBe(100);
  });

  it('normalizes valid hex accent colors and falls back on malformed values', () => {
    expect(sanitizeAppearance({ accentColor: '  #ABCDEF ' }).accentColor).toBe('#abcdef');
    expect(sanitizeAppearance({ accentColor: 'red' }).accentColor).toBe(DEFAULT_APPEARANCE.accentColor);
    expect(sanitizeAppearance({ accentColor: '#123' }).accentColor).toBe(DEFAULT_APPEARANCE.accentColor);
    expect(sanitizeAppearance({ accentColor: 'url(javascript:alert(1))' }).accentColor).toBe(
      DEFAULT_APPEARANCE.accentColor
    );
  });

  it('falls back on unknown enum values while accepting valid ones', () => {
    expect(
      sanitizeAppearance({
        fontFamily: 'mono',
        taskbarStyle: 'floating',
        iconStyle: 'minimal',
        cursorStyle: 'default',
        borderStrength: 'strong',
      })
    ).toMatchObject({
      fontFamily: 'mono',
      taskbarStyle: 'floating',
      iconStyle: 'minimal',
      cursorStyle: 'default',
      borderStrength: 'strong',
    });

    expect(
      sanitizeAppearance({
        fontFamily: 'comic-sans' as never,
        taskbarStyle: 'broken' as never,
        iconStyle: 'broken' as never,
        cursorStyle: 'custom' as never,
        borderStrength: 'huge' as never,
      })
    ).toMatchObject({
      fontFamily: 'jakarta',
      taskbarStyle: 'glass',
      iconStyle: 'glass',
      cursorStyle: 'blue',
      borderStrength: 'normal',
    });
  });

  it('keeps all presets valid when sanitized', () => {
    expect(ACCENT_PRESETS.length).toBeGreaterThanOrEqual(6);
    expect(APPEARANCE_PRESETS.length).toBeGreaterThanOrEqual(5);
    for (const preset of APPEARANCE_PRESETS) {
      const merged = sanitizeAppearance({ ...DEFAULT_APPEARANCE, ...preset.values });
      expect(merged.accentColor).toMatch(/^#[0-9a-f]{6}$/);
      expect(merged.uiFontScale).toBeGreaterThanOrEqual(0.85);
      expect(merged.uiFontScale).toBeLessThanOrEqual(1.3);
    }
  });
});
