import React, { useRef, useState } from 'react';
import {
  SlidersHorizontal,
  Sparkles,
  Maximize2,
  Palette,
  Image as ImageIcon,
  LayoutPanelTop,
  Accessibility,
  RotateCcw,
  Download,
  Upload,
  Sun,
  Moon,
  Check,
  Monitor,
} from 'lucide-react';
import type { ThemeMode, WallpaperId } from '../types/wiki';
import { WALLPAPERS } from '../lib/assets';
import {
  ACCENT_PRESETS,
  APPEARANCE_PRESETS,
  DEFAULT_APPEARANCE,
  resetAppearancePrefs,
  sanitizeAppearance,
  updateAppearancePrefs,
  useAppearancePrefs,
  type AppearanceFontId,
  type AppearancePreferences,
  type BorderStrength,
  type CursorStyleMode,
  type IconTileStyle,
  type TaskbarStyleMode,
} from '../lib/appearanceStore';

type TabId =
  | 'presets'
  | 'sizes'
  | 'colors'
  | 'wallpaper'
  | 'icons'
  | 'accessibility';

export interface AppearanceWindowProps {
  theme?: ThemeMode;
  wallpaper?: WallpaperId;
  onChangeTheme?: (theme: ThemeMode) => void;
  onChangeWallpaper?: (wp: WallpaperId) => void;
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

interface SliderRowProps {
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  defaultValue: number;
  onChange: (value: number) => void;
}

function SliderRow({
  label,
  description,
  value,
  min,
  max,
  step = 1,
  unit,
  defaultValue,
  onChange,
}: SliderRowProps) {
  const isDefault = Math.abs(value - defaultValue) < 0.001;
  return (
    <div className="rounded-lg border border-slate-200/80 bg-white/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{label}</p>
          {description && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{description}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono-wiki text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300">
            {step < 1 ? value.toFixed(2) : Math.round(value)}
            {unit}
          </span>
          {!isDefault && (
            <button
              type="button"
              onClick={() => onChange(defaultValue)}
              className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              title={`Restaurar (${defaultValue}${unit})`}
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-sky-500 dark:bg-slate-700"
      />
      <div className="mt-1 flex justify-between font-mono-wiki text-[9.5px] text-slate-400">
        <span>
          {min}
          {unit}
        </span>
        <span>
          {max}
          {unit}
        </span>
      </div>
    </div>
  );
}

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'presets', label: 'Presets', icon: Sparkles },
  { id: 'sizes', label: 'Tamanhos', icon: Maximize2 },
  { id: 'colors', label: 'Cores & Vidro', icon: Palette },
  { id: 'wallpaper', label: 'Papel de Parede', icon: ImageIcon },
  { id: 'icons', label: 'Ícones & Barra', icon: LayoutPanelTop },
  { id: 'accessibility', label: 'Acessibilidade', icon: Accessibility },
];

export function AppearanceWindow({
  theme,
  wallpaper,
  onChangeTheme,
  onChangeWallpaper,
}: AppearanceWindowProps) {
  const prefs = useAppearancePrefs();
  const [activeTab, setActiveTab] = useState<TabId>('presets');
  const [confirmReset, setConfirmReset] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2000);
  };

  const set = <K extends keyof AppearancePreferences>(
    key: K,
    value: AppearancePreferences[K]
  ) => {
    updateAppearancePrefs({ [key]: value });
  };

  const applyPreset = (name: string, values: Partial<AppearancePreferences>) => {
    updateAppearancePrefs({ ...DEFAULT_APPEARANCE, ...values });
    notify(`Preset "${name}" aplicado.`);
  };

  const handleExport = () => {
    downloadJson('wazzima-aparencia.json', {
      schema: 'wazzima-appearance/v1',
      exportedAt: new Date().toISOString(),
      preferences: prefs,
    });
    notify('Perfil de aparência exportado.');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as {
          preferences?: unknown;
        };
        const raw = parsed && typeof parsed === 'object' && 'preferences' in parsed
          ? parsed.preferences
          : parsed;
        updateAppearancePrefs(sanitizeAppearance(raw));
        notify('Perfil de aparência importado!');
      } catch {
        notify('Arquivo JSON inválido.');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const activeWallpaper = wallpaper ? WALLPAPERS[wallpaper] : WALLPAPERS.horizon;

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-[#0b1018] dark:text-slate-100">
      <input
        ref={importRef}
        type="file"
        accept=".json"
        onChange={handleImport}
        className="hidden"
      />

      {/* Top Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-[#0f1622]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-500">
            <SlidersHorizontal className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold leading-tight">Personalização & Aparência</h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Ajuste tamanhos, cores, vidro, papel de parede e acessibilidade em tempo real
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            title="Importar tema (.json)"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Importar</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            title="Exportar tema (.json)"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exportar</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
            title="Restaurar padrões"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Restaurar</span>
          </button>
        </div>
      </div>

      {/* Mini Live Preview Strip */}
      <div className="shrink-0 border-b border-slate-200 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-[#0d131d]">
        <div className="relative h-28 w-full overflow-hidden rounded-xl border border-slate-300/80 bg-slate-900 shadow-inner dark:border-slate-700">
          {activeWallpaper.image && (
            <img
              src={activeWallpaper.image}
              alt="Prévia do papel de parede"
              className="os-wallpaper-img pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div className="os-wallpaper-scrim pointer-events-none absolute inset-0" />

          {/* Preview Desktop Icons */}
          <div className="absolute top-2.5 left-3 flex flex-col gap-1.5">
            {['Wiki', 'Notas'].map((lbl) => (
              <div key={lbl} className="flex flex-col items-center gap-0.5">
                <div className="os-shortcut-box flex scale-50 items-center justify-center border border-white/25 bg-slate-900/65 text-white shadow">
                  <Monitor className="h-5 w-5" />
                </div>
                {prefs.showIconLabels && (
                  <span className="os-shortcut-label -mt-2 text-white drop-shadow">
                    {lbl}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Preview Floating Window */}
          <div className="os-window-frame absolute top-3 right-4 flex h-16 w-44 flex-col overflow-hidden border border-slate-300/60 bg-white/95 shadow-xl dark:border-slate-700 dark:bg-slate-900/95">
            <div className="flex h-5 items-center justify-between border-b border-slate-200 bg-slate-100/90 px-2 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-[8px] font-semibold">Prévia da Janela</span>
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: prefs.accentColor }}
              />
            </div>
            <div className="flex flex-1 items-center justify-between px-2.5 text-[9px] text-slate-600 dark:text-slate-300">
              <span>Escala {Math.round(prefs.uiFontScale * 100)}%</span>
              <span
                className="rounded px-1.5 py-0.5 text-[8px] font-semibold text-white"
                style={{ backgroundColor: prefs.accentColor }}
              >
                Destaque
              </span>
            </div>
          </div>

          {/* Preview Taskbar */}
          <div
            className={`absolute bottom-0 left-0 right-0 flex items-center justify-between border-t border-white/15 bg-slate-950/85 px-2.5 text-[9px] text-white backdrop-blur-md ${
              prefs.taskbarStyle === 'floating' ? 'right-2 bottom-1 left-2 rounded-lg border' : ''
            }`}
            style={{ height: Math.max(16, Math.round(prefs.taskbarHeight * 0.44)) }}
          >
            <span
              className="rounded px-1.5 py-0.5 text-[8px] font-semibold text-white"
              style={{ backgroundColor: prefs.accentColor }}
            >
              Iniciar
            </span>
            <span className="font-mono-wiki text-[8px] opacity-80">
              {prefs.taskbarHeight}px · Raio {prefs.windowRadius}px
            </span>
          </div>
        </div>
      </div>

      {/* Main Content: Tabs + Panel */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-[#0f1622] md:w-52 md:flex-col md:border-r md:border-b-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="mx-auto max-w-2xl space-y-4">
            {activeTab === 'presets' && (
              <>
                {(onChangeTheme || onChangeWallpaper) && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Tema & Papel de Parede
                    </h3>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {onChangeTheme && (
                        <>
                          <button
                            type="button"
                            onClick={() => onChangeTheme('dark')}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                              theme === 'dark'
                                ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                                : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800'
                            }`}
                          >
                            <Moon className="h-3.5 w-3.5" />
                            Escuro
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangeTheme('light')}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                              theme === 'light'
                                ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                                : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800'
                            }`}
                          >
                            <Sun className="h-3.5 w-3.5" />
                            Claro
                          </button>
                        </>
                      )}
                    </div>
                    {onChangeWallpaper && (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {(Object.keys(WALLPAPERS) as WallpaperId[]).map((id) => {
                          const wp = WALLPAPERS[id];
                          const active = wallpaper === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => onChangeWallpaper(id)}
                              className={`overflow-hidden rounded-lg border text-left transition-all ${
                                active
                                  ? 'border-sky-500 ring-2 ring-sky-500/30'
                                  : 'border-slate-200 hover:border-slate-400 dark:border-slate-700'
                              }`}
                            >
                              <div className={`relative h-12 w-full ${wp.className}`}>
                                {wp.image && (
                                  <img
                                    src={wp.image}
                                    alt={wp.label}
                                    className="h-full w-full object-cover"
                                  />
                                )}
                                {active && (
                                  <span className="absolute top-1 right-1 rounded-full bg-sky-500 p-0.5 text-white">
                                    <Check className="h-2.5 w-2.5" />
                                  </span>
                                )}
                              </div>
                              <p className="truncate px-2 py-1 text-[10px] font-medium">
                                {wp.label}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Perfis Rápidos de Aparência
                  </h3>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {APPEARANCE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset.name, preset.values)}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-sky-500/60 hover:bg-sky-500/5 dark:border-slate-800 dark:bg-slate-900/70"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {preset.name}
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                          {preset.description}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'sizes' && (
              <div className="space-y-3">
                <SliderRow
                  label="Escala Geral da Interface (Zoom)"
                  description="Aumenta ou diminui textos e componentes em todo o sistema."
                  value={prefs.uiFontScale}
                  min={0.85}
                  max={1.3}
                  step={0.02}
                  unit="×"
                  defaultValue={DEFAULT_APPEARANCE.uiFontScale}
                  onChange={(v) => set('uiFontScale', v)}
                />
                <SliderRow
                  label="Altura da Barra de Tarefas"
                  description="Ajusta a barra inferior e o espaço útil das janelas maximizadas."
                  value={prefs.taskbarHeight}
                  min={38}
                  max={68}
                  unit="px"
                  defaultValue={DEFAULT_APPEARANCE.taskbarHeight}
                  onChange={(v) => set('taskbarHeight', v)}
                />
                <SliderRow
                  label="Altura da Barra de Título das Janelas"
                  value={prefs.titleBarHeight}
                  min={30}
                  max={52}
                  unit="px"
                  defaultValue={DEFAULT_APPEARANCE.titleBarHeight}
                  onChange={(v) => set('titleBarHeight', v)}
                />
                <SliderRow
                  label="Arredondamento dos Cantos (Raio)"
                  description="De 0px (cantos retos) até 24px (bem arredondado)."
                  value={prefs.windowRadius}
                  min={0}
                  max={24}
                  unit="px"
                  defaultValue={DEFAULT_APPEARANCE.windowRadius}
                  onChange={(v) => set('windowRadius', v)}
                />
                <SliderRow
                  label="Tamanho dos Ícones da Área de Trabalho"
                  value={prefs.desktopIconSize}
                  min={36}
                  max={76}
                  unit="px"
                  defaultValue={DEFAULT_APPEARANCE.desktopIconSize}
                  onChange={(v) => set('desktopIconSize', v)}
                />
                <SliderRow
                  label="Largura da Célula dos Atalhos"
                  value={prefs.desktopIconTileWidth}
                  min={76}
                  max={132}
                  unit="px"
                  defaultValue={DEFAULT_APPEARANCE.desktopIconTileWidth}
                  onChange={(v) => set('desktopIconTileWidth', v)}
                />
                <SliderRow
                  label="Tamanho da Fonte dos Atalhos"
                  value={prefs.desktopIconFontSize}
                  min={9.5}
                  max={14}
                  step={0.5}
                  unit="px"
                  defaultValue={DEFAULT_APPEARANCE.desktopIconFontSize}
                  onChange={(v) => set('desktopIconFontSize', v)}
                />
              </div>
            )}

            {activeTab === 'colors' && (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold">Cor de Destaque (Acento)</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {ACCENT_PRESETS.map((c) => {
                      const active = prefs.accentColor.toLowerCase() === c.hex.toLowerCase();
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => set('accentColor', c.hex)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-all ${
                            active
                              ? 'border-slate-900 ring-2 ring-sky-500/40 dark:border-white'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span>{c.label}</span>
                        </button>
                      );
                    })}
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-medium dark:border-slate-700">
                      <input
                        type="color"
                        value={prefs.accentColor}
                        onChange={(e) => set('accentColor', e.target.value)}
                        className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="font-mono-wiki uppercase">{prefs.accentColor}</span>
                    </label>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold">Tipografia do Sistema</p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        ['jakarta', 'Jakarta Sans'],
                        ['system', 'Sistema'],
                        ['serif', 'Source Serif'],
                        ['mono', 'JetBrains Mono'],
                      ] as Array<[AppearanceFontId, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => set('fontFamily', id)}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          prefs.fontFamily === id
                            ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <SliderRow
                  label="Opacidade das Janelas"
                  value={prefs.windowOpacity}
                  min={75}
                  max={100}
                  unit="%"
                  defaultValue={DEFAULT_APPEARANCE.windowOpacity}
                  onChange={(v) => set('windowOpacity', v)}
                />
                <SliderRow
                  label="Desfoque de Vidro nas Janelas (Blur)"
                  value={prefs.windowBlur}
                  min={0}
                  max={24}
                  unit="px"
                  defaultValue={DEFAULT_APPEARANCE.windowBlur}
                  onChange={(v) => set('windowBlur', v)}
                />

                <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold">Espessura / Destaque das Bordas</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(
                      [
                        ['subtle', 'Sutil'],
                        ['normal', 'Normal'],
                        ['strong', 'Forte'],
                      ] as Array<[BorderStrength, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => set('borderStrength', id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          prefs.borderStrength === id
                            ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'wallpaper' && (
              <div className="space-y-3">
                <SliderRow
                  label="Brilho"
                  value={prefs.wallpaperBrightness}
                  min={40}
                  max={140}
                  unit="%"
                  defaultValue={DEFAULT_APPEARANCE.wallpaperBrightness}
                  onChange={(v) => set('wallpaperBrightness', v)}
                />
                <SliderRow
                  label="Desfoque (Blur)"
                  value={prefs.wallpaperBlur}
                  min={0}
                  max={20}
                  unit="px"
                  defaultValue={DEFAULT_APPEARANCE.wallpaperBlur}
                  onChange={(v) => set('wallpaperBlur', v)}
                />
                <SliderRow
                  label="Saturação"
                  value={prefs.wallpaperSaturate}
                  min={0}
                  max={180}
                  unit="%"
                  defaultValue={DEFAULT_APPEARANCE.wallpaperSaturate}
                  onChange={(v) => set('wallpaperSaturate', v)}
                />
                <SliderRow
                  label="Contraste"
                  value={prefs.wallpaperContrast}
                  min={70}
                  max={140}
                  unit="%"
                  defaultValue={DEFAULT_APPEARANCE.wallpaperContrast}
                  onChange={(v) => set('wallpaperContrast', v)}
                />
                <SliderRow
                  label="Camada de Escurecimento (Contraste dos ícones)"
                  value={prefs.wallpaperOverlayOpacity}
                  min={0}
                  max={70}
                  unit="%"
                  defaultValue={DEFAULT_APPEARANCE.wallpaperOverlayOpacity}
                  onChange={(v) => set('wallpaperOverlayOpacity', v)}
                />
                <SliderRow
                  label="Zoom"
                  value={prefs.wallpaperZoom}
                  min={100}
                  max={130}
                  unit="%"
                  defaultValue={DEFAULT_APPEARANCE.wallpaperZoom}
                  onChange={(v) => set('wallpaperZoom', v)}
                />
              </div>
            )}

            {activeTab === 'icons' && (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold">Estilo do Fundo dos Ícones</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(
                      [
                        ['glass', 'Vidro'],
                        ['solid', 'Sólido'],
                        ['minimal', 'Minimalista'],
                      ] as Array<[IconTileStyle, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => set('iconStyle', id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          prefs.iconStyle === id
                            ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div>
                    <p className="text-xs font-semibold">Exibir legendas dos ícones</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Mostra ou oculta os nomes abaixo dos atalhos na área de trabalho.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.showIconLabels}
                    onChange={(e) => set('showIconLabels', e.target.checked)}
                    className="h-4 w-4 accent-sky-500"
                  />
                </label>

                <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold">Estilo da Barra de Tarefas</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(
                      [
                        ['glass', 'Vidro'],
                        ['solid', 'Sólida'],
                        ['floating', 'Flutuante'],
                      ] as Array<[TaskbarStyleMode, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => set('taskbarStyle', id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          prefs.taskbarStyle === id
                            ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <SliderRow
                  label="Opacidade da Barra de Tarefas"
                  value={prefs.taskbarOpacity}
                  min={50}
                  max={100}
                  unit="%"
                  defaultValue={DEFAULT_APPEARANCE.taskbarOpacity}
                  onChange={(v) => set('taskbarOpacity', v)}
                />
              </div>
            )}

            {activeTab === 'accessibility' && (
              <div className="space-y-3">
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div>
                    <p className="text-xs font-semibold">Reduzir animações e transições</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Desativa efeitos de movimento contínuo em toda a interface.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.reducedMotion}
                    onChange={(e) => set('reducedMotion', e.target.checked)}
                    className="h-4 w-4 accent-sky-500"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div>
                    <p className="text-xs font-semibold">Modo de alto contraste</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Destaca janelas com bordas nítidas na cor de acento e sombra reforçada.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.highContrast}
                    onChange={(e) => set('highContrast', e.target.checked)}
                    className="h-4 w-4 accent-sky-500"
                  />
                </label>

                <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold">Estilo do Cursor do Mouse</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(
                      [
                        ['blue', 'Seta Azul Wazzima'],
                        ['default', 'Padrão do Sistema'],
                      ] as Array<[CursorStyleMode, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => set('cursorStyle', id)}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                          prefs.cursorStyle === id
                            ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirm Reset Modal */}
      {confirmReset && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xs rounded-xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-sm font-bold">Restaurar aparência padrão?</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Todos os tamanhos, cores, filtros do papel de parede e opções de acessibilidade voltarão ao padrão original.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  resetAppearancePrefs();
                  setConfirmReset(false);
                  notify('Aparência restaurada para o padrão.');
                }}
                className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Restaurar
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none absolute right-4 bottom-4 z-50 rounded-lg border border-sky-500/40 bg-slate-950/90 px-3 py-1.5 text-[11px] font-medium text-sky-200 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
