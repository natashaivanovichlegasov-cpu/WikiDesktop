import { useEffect, useState } from 'react';

export const APPEARANCE_STORAGE_KEY = 'wazzima-appearance-v1';

export type AppearanceFontId = 'jakarta' | 'system' | 'serif' | 'mono';
export type TaskbarStyleMode = 'solid' | 'glass' | 'floating';
export type IconTileStyle = 'glass' | 'solid' | 'minimal';
export type CursorStyleMode = 'blue' | 'default';
export type BorderStrength = 'subtle' | 'normal' | 'strong';

export interface AppearancePreferences {
  // Tamanhos & Escala
  uiFontScale: number; // 0.85 – 1.30
  desktopIconSize: number; // 36 – 76 px
  desktopIconTileWidth: number; // 76 – 132 px
  desktopIconFontSize: number; // 9.5 – 14 px
  taskbarHeight: number; // 38 – 68 px
  windowRadius: number; // 0 – 24 px
  titleBarHeight: number; // 30 – 52 px

  // Cores & Vidro
  accentColor: string; // hex
  fontFamily: AppearanceFontId;
  windowOpacity: number; // 75 – 100 %
  windowBlur: number; // 0 – 24 px
  taskbarOpacity: number; // 50 – 100 %
  taskbarStyle: TaskbarStyleMode;
  iconStyle: IconTileStyle;

  // Papel de Parede
  wallpaperBrightness: number; // 40 – 140 %
  wallpaperBlur: number; // 0 – 20 px
  wallpaperSaturate: number; // 0 – 180 %
  wallpaperContrast: number; // 70 – 140 %
  wallpaperOverlayOpacity: number; // 0 – 70 %
  wallpaperZoom: number; // 100 – 130 %

  // Conforto & Acessibilidade
  reducedMotion: boolean;
  highContrast: boolean;
  showIconLabels: boolean;
  cursorStyle: CursorStyleMode;
  borderStrength: BorderStrength;
}

export const DEFAULT_APPEARANCE: AppearancePreferences = {
  uiFontScale: 1,
  desktopIconSize: 48,
  desktopIconTileWidth: 96,
  desktopIconFontSize: 11,
  taskbarHeight: 48,
  windowRadius: 12,
  titleBarHeight: 40,

  accentColor: '#0ea5e9',
  fontFamily: 'jakarta',
  windowOpacity: 95,
  windowBlur: 8,
  taskbarOpacity: 90,
  taskbarStyle: 'glass',
  iconStyle: 'glass',

  wallpaperBrightness: 100,
  wallpaperBlur: 0,
  wallpaperSaturate: 100,
  wallpaperContrast: 100,
  wallpaperOverlayOpacity: 35,
  wallpaperZoom: 100,

  reducedMotion: false,
  highContrast: false,
  showIconLabels: true,
  cursorStyle: 'blue',
  borderStrength: 'normal',
};

export interface AccentColorPreset {
  id: string;
  label: string;
  hex: string;
}

export const ACCENT_PRESETS: AccentColorPreset[] = [
  { id: 'sky', label: 'Azul Céu', hex: '#0ea5e9' },
  { id: 'indigo', label: 'Índigo', hex: '#6366f1' },
  { id: 'violet', label: 'Violeta', hex: '#8b5cf6' },
  { id: 'emerald', label: 'Esmeralda', hex: '#10b981' },
  { id: 'amber', label: 'Âmbar', hex: '#f59e0b' },
  { id: 'rose', label: 'Rosa', hex: '#f43f5e' },
  { id: 'cyan', label: 'Ciano', hex: '#06b6d4' },
  { id: 'slate', label: 'Grafite', hex: '#64748b' },
];

export interface AppearancePreset {
  id: string;
  name: string;
  description: string;
  values: Partial<AppearancePreferences>;
}

export const APPEARANCE_PRESETS: AppearancePreset[] = [
  {
    id: 'default',
    name: 'Padrão Wazzima',
    description: 'Equilíbrio original de escala, vidros e contraste.',
    values: { ...DEFAULT_APPEARANCE },
  },
  {
    id: 'compact',
    name: 'Compacto',
    description: 'Mais área útil na tela com barra, ícones e janelas enxutas.',
    values: {
      uiFontScale: 0.92,
      desktopIconSize: 40,
      desktopIconTileWidth: 82,
      desktopIconFontSize: 10,
      taskbarHeight: 40,
      titleBarHeight: 34,
      windowRadius: 8,
      taskbarStyle: 'solid',
    },
  },
  {
    id: 'comfortable',
    name: 'Confortável',
    description: 'Textos e ícones maiores para leitura prolongada.',
    values: {
      uiFontScale: 1.12,
      desktopIconSize: 58,
      desktopIconTileWidth: 112,
      desktopIconFontSize: 12.5,
      taskbarHeight: 56,
      titleBarHeight: 46,
      windowRadius: 16,
      wallpaperBrightness: 90,
      wallpaperOverlayOpacity: 45,
    },
  },
  {
    id: 'glass',
    name: 'Vidro Translúcido',
    description: 'Janelas e barra com desfoque suave e papel de parede destacado.',
    values: {
      windowOpacity: 84,
      windowBlur: 18,
      taskbarOpacity: 72,
      taskbarStyle: 'floating',
      windowRadius: 18,
      wallpaperBlur: 3,
      wallpaperSaturate: 125,
      iconStyle: 'glass',
      accentColor: '#8b5cf6',
    },
  },
  {
    id: 'minimal',
    name: 'Minimalista',
    description: 'Cantos retos, sem rótulos nos ícones e fundo discreto.',
    values: {
      windowRadius: 2,
      desktopIconSize: 42,
      desktopIconTileWidth: 78,
      showIconLabels: false,
      iconStyle: 'minimal',
      wallpaperSaturate: 35,
      wallpaperBrightness: 78,
      wallpaperOverlayOpacity: 50,
      borderStrength: 'subtle',
      accentColor: '#64748b',
    },
  },
  {
    id: 'high-contrast',
    name: 'Alto Contraste',
    description: 'Bordas nítidas, sem transparência e foco máximo na legibilidade.',
    values: {
      highContrast: true,
      reducedMotion: true,
      borderStrength: 'strong',
      windowOpacity: 100,
      windowBlur: 0,
      taskbarOpacity: 100,
      taskbarStyle: 'solid',
      iconStyle: 'solid',
      wallpaperBrightness: 65,
      wallpaperOverlayOpacity: 60,
      uiFontScale: 1.08,
      accentColor: '#f59e0b',
    },
  },
];

const FONT_STACKS: Record<AppearanceFontId, string> = {
  jakarta: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
  system: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  serif: '"Source Serif 4", Georgia, Cambria, serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
};

function clamp(val: number, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizeHex(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function sanitizeAppearance(input: unknown): AppearancePreferences {
  if (!input || typeof input !== 'object') return { ...DEFAULT_APPEARANCE };
  const p = input as Partial<AppearancePreferences>;
  return {
    uiFontScale: clamp(p.uiFontScale ?? DEFAULT_APPEARANCE.uiFontScale, 0.85, 1.3, DEFAULT_APPEARANCE.uiFontScale),
    desktopIconSize: Math.round(clamp(p.desktopIconSize ?? DEFAULT_APPEARANCE.desktopIconSize, 36, 76, DEFAULT_APPEARANCE.desktopIconSize)),
    desktopIconTileWidth: Math.round(clamp(p.desktopIconTileWidth ?? DEFAULT_APPEARANCE.desktopIconTileWidth, 76, 132, DEFAULT_APPEARANCE.desktopIconTileWidth)),
    desktopIconFontSize: clamp(p.desktopIconFontSize ?? DEFAULT_APPEARANCE.desktopIconFontSize, 9.5, 14, DEFAULT_APPEARANCE.desktopIconFontSize),
    taskbarHeight: Math.round(clamp(p.taskbarHeight ?? DEFAULT_APPEARANCE.taskbarHeight, 38, 68, DEFAULT_APPEARANCE.taskbarHeight)),
    windowRadius: Math.round(clamp(p.windowRadius ?? DEFAULT_APPEARANCE.windowRadius, 0, 24, DEFAULT_APPEARANCE.windowRadius)),
    titleBarHeight: Math.round(clamp(p.titleBarHeight ?? DEFAULT_APPEARANCE.titleBarHeight, 30, 52, DEFAULT_APPEARANCE.titleBarHeight)),

    accentColor: sanitizeHex(p.accentColor, DEFAULT_APPEARANCE.accentColor),
    fontFamily:
      p.fontFamily === 'system' || p.fontFamily === 'serif' || p.fontFamily === 'mono'
        ? p.fontFamily
        : 'jakarta',
    windowOpacity: Math.round(clamp(p.windowOpacity ?? DEFAULT_APPEARANCE.windowOpacity, 75, 100, DEFAULT_APPEARANCE.windowOpacity)),
    windowBlur: Math.round(clamp(p.windowBlur ?? DEFAULT_APPEARANCE.windowBlur, 0, 24, DEFAULT_APPEARANCE.windowBlur)),
    taskbarOpacity: Math.round(clamp(p.taskbarOpacity ?? DEFAULT_APPEARANCE.taskbarOpacity, 50, 100, DEFAULT_APPEARANCE.taskbarOpacity)),
    taskbarStyle:
      p.taskbarStyle === 'solid' || p.taskbarStyle === 'floating' ? p.taskbarStyle : 'glass',
    iconStyle:
      p.iconStyle === 'solid' || p.iconStyle === 'minimal' ? p.iconStyle : 'glass',

    wallpaperBrightness: Math.round(clamp(p.wallpaperBrightness ?? DEFAULT_APPEARANCE.wallpaperBrightness, 40, 140, DEFAULT_APPEARANCE.wallpaperBrightness)),
    wallpaperBlur: Math.round(clamp(p.wallpaperBlur ?? DEFAULT_APPEARANCE.wallpaperBlur, 0, 20, DEFAULT_APPEARANCE.wallpaperBlur)),
    wallpaperSaturate: Math.round(clamp(p.wallpaperSaturate ?? DEFAULT_APPEARANCE.wallpaperSaturate, 0, 180, DEFAULT_APPEARANCE.wallpaperSaturate)),
    wallpaperContrast: Math.round(clamp(p.wallpaperContrast ?? DEFAULT_APPEARANCE.wallpaperContrast, 70, 140, DEFAULT_APPEARANCE.wallpaperContrast)),
    wallpaperOverlayOpacity: Math.round(clamp(p.wallpaperOverlayOpacity ?? DEFAULT_APPEARANCE.wallpaperOverlayOpacity, 0, 70, DEFAULT_APPEARANCE.wallpaperOverlayOpacity)),
    wallpaperZoom: Math.round(clamp(p.wallpaperZoom ?? DEFAULT_APPEARANCE.wallpaperZoom, 100, 130, DEFAULT_APPEARANCE.wallpaperZoom)),

    reducedMotion: Boolean(p.reducedMotion),
    highContrast: Boolean(p.highContrast),
    showIconLabels: typeof p.showIconLabels === 'boolean' ? p.showIconLabels : true,
    cursorStyle: p.cursorStyle === 'default' ? 'default' : 'blue',
    borderStrength:
      p.borderStrength === 'subtle' || p.borderStrength === 'strong' ? p.borderStrength : 'normal',
  };
}

let cachedPrefs: AppearancePreferences | null = null;
const listeners = new Set<(prefs: AppearancePreferences) => void>();

export function getAppearancePrefs(): AppearancePreferences {
  if (cachedPrefs) return cachedPrefs;
  if (typeof window === 'undefined') {
    cachedPrefs = { ...DEFAULT_APPEARANCE };
    return cachedPrefs;
  }
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    cachedPrefs = raw ? sanitizeAppearance(JSON.parse(raw)) : { ...DEFAULT_APPEARANCE };
  } catch {
    cachedPrefs = { ...DEFAULT_APPEARANCE };
  }
  return cachedPrefs;
}

export function applyAppearanceToDocument(prefs: AppearancePreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.fontSize = `${Math.round(prefs.uiFontScale * 100)}%`;
  root.style.setProperty('--font-sans', FONT_STACKS[prefs.fontFamily]);
  root.style.setProperty('--os-icon-size', `${prefs.desktopIconSize}px`);
  root.style.setProperty('--os-icon-tile-width', `${prefs.desktopIconTileWidth}px`);
  root.style.setProperty('--os-icon-font-size', `${prefs.desktopIconFontSize}px`);
  root.style.setProperty('--os-taskbar-height', `${prefs.taskbarHeight}px`);
  root.style.setProperty('--os-window-radius', `${prefs.windowRadius}px`);
  root.style.setProperty('--os-titlebar-height', `${prefs.titleBarHeight}px`);
  root.style.setProperty('--os-accent', prefs.accentColor);
  root.style.setProperty('--os-window-opacity', `${(prefs.windowOpacity / 100).toFixed(2)}`);
  root.style.setProperty('--os-window-blur', `${prefs.windowBlur}px`);
  root.style.setProperty('--os-taskbar-opacity', `${(prefs.taskbarOpacity / 100).toFixed(2)}`);
  root.style.setProperty('--os-wp-brightness', `${prefs.wallpaperBrightness}%`);
  root.style.setProperty('--os-wp-blur', `${prefs.wallpaperBlur}px`);
  root.style.setProperty('--os-wp-saturate', `${prefs.wallpaperSaturate}%`);
  root.style.setProperty('--os-wp-contrast', `${prefs.wallpaperContrast}%`);
  root.style.setProperty('--os-wp-overlay', `${(prefs.wallpaperOverlayOpacity / 100).toFixed(2)}`);
  root.style.setProperty('--os-wp-zoom', `${(prefs.wallpaperZoom / 100).toFixed(2)}`);

  root.dataset.osReducedMotion = prefs.reducedMotion ? 'true' : 'false';
  root.dataset.osHighContrast = prefs.highContrast ? 'true' : 'false';
  root.dataset.osCursor = prefs.cursorStyle;
  root.dataset.osBorder = prefs.borderStrength;
  root.dataset.osTaskbarStyle = prefs.taskbarStyle;
  root.dataset.osIconStyle = prefs.iconStyle;
}

export function updateAppearancePrefs(
  patch: Partial<AppearancePreferences>
): AppearancePreferences {
  const next = sanitizeAppearance({ ...getAppearancePrefs(), ...patch });
  cachedPrefs = next;
  applyAppearanceToDocument(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  listeners.forEach((fn) => fn(next));
  return next;
}

export function resetAppearancePrefs(): AppearancePreferences {
  return updateAppearancePrefs({ ...DEFAULT_APPEARANCE });
}

export function subscribeAppearance(
  listener: (prefs: AppearancePreferences) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAppearancePrefs(): AppearancePreferences {
  const [prefs, setPrefs] = useState<AppearancePreferences>(() => getAppearancePrefs());
  useEffect(() => {
    applyAppearanceToDocument(getAppearancePrefs());
    return subscribeAppearance((next) => setPrefs(next));
  }, []);
  return prefs;
}
