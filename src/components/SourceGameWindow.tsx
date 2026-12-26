import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Flashlight,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Terminal,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { SourceEngine } from '../lib/sourceEngine/engine';
import {
  DEFAULT_CVARS,
  SOURCE_MAPS,
  WEAPON_DEFS,
  WEAPON_ORDER,
  type ConsoleEntry,
  type SourceHudSnapshot,
  type SourceMapId,
} from '../lib/sourceEngine/types';

export interface SourceGameWindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

const INITIAL_HUD: SourceHudSnapshot = {
  mode: 'menu',
  mapId: 'c17_plaza',
  mapName: SOURCE_MAPS[0].name,
  health: 100,
  suit: 60,
  auxPower: 100,
  flashlightOn: false,
  weapon: 'pistol',
  ammoInMag: 18,
  ammoReserve: 90,
  altAmmo: 0,
  reloading: false,
  holdingPropLabel: null,
  score: 0,
  kills: 0,
  headshots: 0,
  combo: 0,
  wave: 1,
  enemiesAlive: 0,
  speedU: 0,
  fps: 60,
  showFps: true,
  noclip: false,
  god: false,
  timescale: 1.0,
  pointerLocked: false,
  hitMarkerAlpha: 0,
  hitMarkerCrit: false,
  damageFlash: 0,
  damageAngleRad: null,
  pickupNotice: null,
  waveBanner: null,
  targetInfo: null,
  radarBlips: [],
  killfeed: [],
  bestScore: 0,
  bestWave: 1,
  totalHeadshots: 0,
};

const QUICK_CONSOLE_COMMANDS = [
  'help',
  'sv_cheats 1',
  'god',
  'noclip',
  'impulse 101',
  'timescale 0.4',
  'give all',
  'spawn combine',
  'nextwave',
];

function LambdaMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="32" cy="32" r="28" stroke="#f59e0b" strokeWidth="4.5" />
      <path
        d="M21 16h9.5l12.5 31h-7l-4.4-11.2L22.2 47h-6.8l12.7-16.8-3.6-8.7H21V16Z"
        fill="#f59e0b"
      />
    </svg>
  );
}

export const SourceGameWindow: React.FC<SourceGameWindowProps> = ({
  onDirtyChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SourceEngine | null>(null);
  const consoleInputRef = useRef<HTMLInputElement | null>(null);
  const consoleScrollRef = useRef<HTMLDivElement | null>(null);

  const [hud, setHud] = useState<SourceHudSnapshot>(INITIAL_HUD);
  const [selectedMap, setSelectedMap] = useState<SourceMapId>('c17_plaza');
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([]);
  const [consoleInput, setConsoleInput] = useState('');
  const [sensitivity, setSensitivity] = useState(DEFAULT_CVARS.sensitivity);
  const [volume, setVolume] = useState(DEFAULT_CVARS.volume);
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: SourceEngine | null = null;
    try {
      engine = new SourceEngine(
        container,
        (snapshot) => {
          setHud(snapshot);
        },
        (entries) => {
          setConsoleEntries(entries);
        }
      );
      engineRef.current = engine;
      setWebglError(null);
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : 'Não foi possível inicializar o contexto WebGL.'
      );
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    onDirtyChange?.(hud.mode === 'playing');
  }, [hud.mode, onDirtyChange]);

  useEffect(() => {
    if (!consoleOpen) return;
    const t = window.setTimeout(() => consoleInputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [consoleOpen]);

  useEffect(() => {
    if (!consoleOpen) return;
    const box = consoleScrollRef.current;
    if (box) {
      box.scrollTop = box.scrollHeight;
    }
  }, [consoleEntries, consoleOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Backquote') return;
      const target = e.target as HTMLElement | null;
      const isOtherInput =
        target &&
        target !== consoleInputRef.current &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isOtherInput) return;

      e.preventDefault();
      e.stopPropagation();
      setConsoleOpen((prev) => {
        const next = !prev;
        engineRef.current?.setConsoleOpen(next);
        return next;
      });
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);

  const toggleConsole = (next?: boolean) => {
    setConsoleOpen((prev) => {
      const value = typeof next === 'boolean' ? next : !prev;
      engineRef.current?.setConsoleOpen(value);
      return value;
    });
  };

  const handleStartMap = (mapId: SourceMapId) => {
    setSelectedMap(mapId);
    toggleConsole(false);
    engineRef.current?.startGame(mapId);
  };

  const handleSwitchMap = (mapId: SourceMapId) => {
    setSelectedMap(mapId);
    if (hud.mode === 'menu') {
      engineRef.current?.loadMap(mapId, true);
    } else {
      toggleConsole(false);
      engineRef.current?.startGame(mapId);
    }
  };

  const handleSensitivityChange = (val: number) => {
    setSensitivity(val);
    engineRef.current?.setSensitivity(val);
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    engineRef.current?.setVolume(val);
  };

  const runConsoleCommand = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    engineRef.current?.executeConsoleCommand(trimmed);
    setCommandHistory((prev) => {
      const next = [...prev.filter((item) => item !== trimmed), trimmed];
      return next.slice(-30);
    });
    setHistoryIndex(-1);
    setConsoleInput('');
  };

  const handleConsoleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runConsoleCommand(consoleInput);
  };

  const handleConsoleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (commandHistory.length === 0) return;
      const nextIdx =
        historyIndex === -1
          ? commandHistory.length - 1
          : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIdx);
      setConsoleInput(commandHistory[nextIdx] || '');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex === -1) return;
      const nextIdx = historyIndex + 1;
      if (nextIdx >= commandHistory.length) {
        setHistoryIndex(-1);
        setConsoleInput('');
      } else {
        setHistoryIndex(nextIdx);
        setConsoleInput(commandHistory[nextIdx] || '');
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      toggleConsole(false);
    }
  };

  const activeWeaponDef = WEAPON_DEFS[hud.weapon];
  const lowHealth = hud.health <= 25;
  const lowAmmo =
    activeWeaponDef.magSize > 0 && hud.ammoInMag <= Math.ceil(activeWeaponDef.magSize * 0.25);

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-[#0a0c10] text-amber-100">
      {/* Isolated WebGL canvas mount point (zero React children) */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        onMouseDown={() => {
          if (hud.mode === 'playing' && !consoleOpen && !hud.pointerLocked) {
            engineRef.current?.requestPointerLock();
          }
        }}
      />

      {/* WebGL Error Fallback */}
      {webglError && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#0c0e13] p-6 text-center">
          <LambdaMark className="mb-3 h-14 w-14 opacity-85" />
          <h2 className="text-lg font-bold tracking-wide text-amber-400">
            Wazzima Source — Falha no WebGL
          </h2>
          <p className="mt-2 max-w-md text-sm text-slate-300">{webglError}</p>
        </div>
      )}

      {/* Damage red vignette */}
      {hud.mode === 'playing' && hud.damageFlash > 0.01 && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background: `radial-gradient(circle at center, rgba(220,38,38,0) 45%, rgba(185,28,28,${Math.min(
              0.58,
              hud.damageFlash * 0.65
            ).toFixed(3)}) 100%)`,
          }}
        />
      )}

      {/* Active HUD */}
      {hud.mode === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-3">
            {/* Top-left: Stats + Radar */}
            <div className="flex flex-col items-start gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="border border-amber-500/40 bg-[#0c0f14]/88 px-2.5 py-1.5 font-mono-wiki text-[11px] tracking-wider text-amber-200">
                  <span className="font-bold text-amber-400">ONDA {hud.wave}</span>
                  <span className="mx-2 text-amber-500/50">|</span>
                  <span>ALVOS {hud.enemiesAlive}</span>
                  <span className="mx-2 text-amber-500/50">|</span>
                  <span>PTS {hud.score}</span>
                </div>
                {hud.showFps && (
                  <div className="border border-slate-600/60 bg-[#0c0f14]/85 px-2 py-1.5 font-mono-wiki text-[11px] text-emerald-300">
                    {hud.fps} FPS · {hud.speedU} u/s
                  </div>
                )}
                {hud.combo >= 2 && (
                  <div className="border border-amber-400/70 bg-[#231907]/92 px-2 py-1.5 font-mono-wiki text-[11px] font-bold text-amber-300">
                    COMBO ×{hud.combo}
                  </div>
                )}
                {hud.timescale !== 1 && (
                  <div className="border border-cyan-400/60 bg-[#0a1820]/90 px-2 py-1.5 font-mono-wiki text-[11px] font-bold text-cyan-300">
                    {hud.timescale.toFixed(1)}×
                  </div>
                )}
                {hud.god && (
                  <div className="border border-cyan-400/60 bg-[#0a1620]/90 px-2 py-1.5 font-mono-wiki text-[11px] font-bold text-cyan-300">
                    GOD
                  </div>
                )}
                {hud.noclip && (
                  <div className="border border-violet-400/60 bg-[#140e24]/90 px-2 py-1.5 font-mono-wiki text-[11px] font-bold text-violet-300">
                    NOCLIP
                  </div>
                )}
              </div>

              {/* Compact HL2 Motion-Tracker Radar */}
              <div
                className="relative h-24 w-24 overflow-hidden rounded-full border border-amber-500/45 bg-[#090c11]/86"
                aria-label="Radar de ameaças"
              >
                <div className="absolute inset-3 rounded-full border border-amber-500/20" />
                <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-amber-500/15" />
                <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-amber-500/15" />
                {/* Player center triangle */}
                <div
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-x-[4px] border-b-[7px] border-x-transparent border-b-amber-300"
                />
                {hud.radarBlips.map((b, i) => {
                  const px = 50 + Math.max(-0.92, Math.min(0.92, b.x)) * 46;
                  const py = 50 + Math.max(-0.92, Math.min(0.92, b.y)) * 46;
                  const cls =
                    b.kind === 'enemy'
                      ? 'h-2 w-2 bg-red-400'
                      : b.kind === 'turret'
                      ? 'h-2 w-2 border border-red-400 bg-rose-600'
                      : b.kind === 'barrel'
                      ? 'h-1.5 w-1.5 bg-orange-400'
                      : 'h-1.5 w-1.5 bg-emerald-400';
                  return (
                    <span
                      key={i}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${cls}`}
                      style={{ left: `${px}%`, top: `${py}%` }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Top-center: Target Info */}
            {hud.targetInfo && (
              <div className="hidden flex-col items-center border border-amber-500/40 bg-[#0d1016]/88 px-3 py-1 font-mono-wiki sm:flex">
                <span className="text-[11px] font-bold tracking-wider text-amber-200">
                  {hud.targetInfo.name}
                </span>
                <div className="mt-1 h-1.5 w-28 overflow-hidden bg-slate-800">
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      hud.targetInfo.kind === 'barrel'
                        ? 'bg-orange-500'
                        : hud.targetInfo.kind === 'crate'
                        ? 'bg-amber-400'
                        : 'bg-red-500'
                    }`}
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (hud.targetInfo.hp / hud.targetInfo.maxHp) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Top-right: Controls + Killfeed */}
            <div className="flex flex-col items-end gap-1.5">
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleConsole()}
                  className="flex items-center gap-1 border border-amber-500/40 bg-[#0c0f14]/90 px-2 py-1 font-mono-wiki text-[11px] text-amber-200 transition-colors hover:bg-amber-500/20"
                  title="Abrir Console do Desenvolvedor (~)"
                >
                  <Terminal className="h-3.5 w-3.5 text-amber-400" />
                  <span>Console [~]</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.pauseGame()}
                  className="flex items-center gap-1 border border-slate-600/70 bg-[#0c0f14]/90 px-2 py-1 font-mono-wiki text-[11px] text-slate-200 transition-colors hover:bg-slate-700/60"
                  title="Pausar (Esc)"
                >
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pausa</span>
                </button>
              </div>

              {hud.killfeed.length > 0 && (
                <div className="flex flex-col items-end gap-1">
                  {hud.killfeed.slice(-4).map((item) => (
                    <div
                      key={item.id}
                      className={`border px-2 py-0.5 font-mono-wiki text-[11px] ${
                        item.accent === 'red'
                          ? 'border-red-500/50 bg-[#1f0c0e]/88 text-red-200'
                          : item.accent === 'cyan'
                          ? 'border-cyan-500/50 bg-[#0b1b22]/88 text-cyan-200'
                          : 'border-amber-500/40 bg-[#16120a]/88 text-amber-200'
                      }`}
                    >
                      {item.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Center Crosshair + Hitmarker + Damage Arc + Notices */}
          <div className="relative flex flex-1 items-center justify-center">
            {/* Directional Damage Arc */}
            {hud.damageAngleRad !== null && (
              <div
                className="pointer-events-none absolute h-28 w-28"
                style={{
                  transform: `rotate(${hud.damageAngleRad}rad)`,
                }}
              >
                <div className="mx-auto h-2 w-12 rounded-full bg-red-500/85" />
              </div>
            )}

            {hud.holdingPropLabel ? (
              <div className="flex items-center gap-3 font-mono-wiki text-lg font-bold text-amber-400">
                <span>[</span>
                <span className="h-1.5 w-1.5 bg-amber-300" />
                <span>]</span>
              </div>
            ) : (
              <div className="relative flex h-6 w-6 items-center justify-center">
                <span className="absolute h-1 w-1 bg-amber-400" />
                <span className="absolute left-0 h-0.5 w-1.5 bg-amber-400/75" />
                <span className="absolute right-0 h-0.5 w-1.5 bg-amber-400/75" />
                <span className="absolute top-0 h-1.5 w-0.5 bg-amber-400/75" />
                <span className="absolute bottom-0 h-1.5 w-0.5 bg-amber-400/75" />
              </div>
            )}

            {hud.hitMarkerAlpha > 0.02 && (
              <div
                className="absolute h-7 w-7"
                style={{ opacity: Math.min(1, hud.hitMarkerAlpha) }}
              >
                <span
                  className={`absolute left-1 top-1 h-2.5 w-0.5 -rotate-45 ${
                    hud.hitMarkerCrit ? 'bg-amber-300' : 'bg-red-400'
                  }`}
                />
                <span
                  className={`absolute right-1 top-1 h-2.5 w-0.5 rotate-45 ${
                    hud.hitMarkerCrit ? 'bg-amber-300' : 'bg-red-400'
                  }`}
                />
                <span
                  className={`absolute bottom-1 left-1 h-2.5 w-0.5 rotate-45 ${
                    hud.hitMarkerCrit ? 'bg-amber-300' : 'bg-red-400'
                  }`}
                />
                <span
                  className={`absolute bottom-1 right-1 h-2.5 w-0.5 -rotate-45 ${
                    hud.hitMarkerCrit ? 'bg-amber-300' : 'bg-red-400'
                  }`}
                />
              </div>
            )}

            {hud.waveBanner && (
              <div className="absolute top-[12%] border-y-2 border-amber-400 bg-[#0d0f13]/90 px-8 py-1.5 font-mono-wiki text-lg font-black tracking-[0.28em] text-amber-300">
                {hud.waveBanner}
              </div>
            )}

            {hud.holdingPropLabel && (
              <div className="absolute top-[58%] border border-amber-500/45 bg-[#12100a]/88 px-2.5 py-0.5 font-mono-wiki text-[10px] tracking-wider text-amber-300">
                SEGURANDO: {hud.holdingPropLabel.toUpperCase()} · [E] SOLTAR · [CLIQUE ESQ] LANÇAR
              </div>
            )}

            {hud.pickupNotice && (
              <div className="absolute top-[26%] border border-amber-400/50 bg-[#14110b]/90 px-3 py-1 font-mono-wiki text-xs font-semibold text-amber-300">
                {hud.pickupNotice}
              </div>
            )}

            {hud.reloading && (
              <div className="absolute top-[65%] font-mono-wiki text-xs font-bold tracking-widest text-amber-300">
                RECARREGANDO...
              </div>
            )}
          </div>

          {/* Bottom HEV Suit HUD */}
          <div className="flex items-end justify-between gap-3">
            {/* Left: Health / Suit / Aux */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <div
                  className={`flex min-w-[104px] items-baseline justify-between gap-3 border px-3 py-1.5 font-mono-wiki ${
                    lowHealth
                      ? 'border-red-500/80 bg-[#240b0d]/90 text-red-400'
                      : 'border-amber-500/40 bg-[#0d0f13]/88 text-amber-400'
                  }`}
                >
                  <span className="text-[10px] font-semibold tracking-widest text-amber-200/75">
                    VIDA
                  </span>
                  <span className="text-2xl font-bold leading-none tabular-nums">
                    {Math.max(0, Math.round(hud.health))}
                  </span>
                </div>

                <div className="flex min-w-[104px] items-baseline justify-between gap-3 border border-amber-500/40 bg-[#0d0f13]/88 px-3 py-1.5 font-mono-wiki text-amber-400">
                  <span className="text-[10px] font-semibold tracking-widest text-amber-200/75">
                    TRAJE
                  </span>
                  <span className="text-2xl font-bold leading-none tabular-nums">
                    {Math.max(0, Math.round(hud.suit))}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 border border-amber-500/30 bg-[#0d0f13]/88 px-2.5 py-1 font-mono-wiki">
                <span className="text-[10px] tracking-widest text-amber-200/75">
                  AUX
                </span>
                <div className="h-2 w-28 overflow-hidden bg-amber-950/80">
                  <div
                    className="h-full bg-amber-400 transition-[width] duration-100"
                    style={{ width: `${Math.max(0, Math.min(100, hud.auxPower))}%` }}
                  />
                </div>
                <span
                  className={`flex items-center gap-1 text-[10px] ${
                    hud.flashlightOn ? 'text-amber-300' : 'text-slate-500'
                  }`}
                >
                  <Flashlight className="h-3 w-3" />
                  [F]
                </span>
              </div>
            </div>

            {/* Center: pointer lock hint */}
            {!hud.pointerLocked && !consoleOpen && (
              <div className="hidden border border-slate-600/60 bg-[#0c0f14]/88 px-3 py-1 font-mono-wiki text-[10px] text-slate-300 xl:block">
                Clique na tela para travar a mira (ou arraste / setas) · [Q / Botão Dir.] Alt-Fire · [E] Agarrar
              </div>
            )}

            {/* Right: Weapon Slots (clickable) & Ammo */}
            <div className="flex flex-col items-end gap-1.5">
              <div className="pointer-events-auto flex flex-wrap justify-end gap-1">
                {WEAPON_ORDER.map((wId) => {
                  const def = WEAPON_DEFS[wId];
                  const active = hud.weapon === wId;
                  return (
                    <button
                      key={wId}
                      type="button"
                      onClick={() => engineRef.current?.switchWeaponBySlot(wId)}
                      className={`border px-1.5 py-0.5 font-mono-wiki text-[10px] transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/25 font-bold text-amber-300'
                          : 'border-slate-700/80 bg-[#0d0f13]/82 text-slate-400 hover:border-amber-500/40 hover:text-amber-200'
                      }`}
                    >
                      {def.slot} {def.shortName.split(' ')[0]}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-stretch gap-1.5">
                {activeWeaponDef.altFireLabel && (hud.weapon === 'smg' || hud.weapon === 'ar2') && (
                  <div className="flex flex-col items-center justify-center border border-cyan-500/45 bg-[#09151c]/88 px-2.5 py-1 font-mono-wiki">
                    <span className="text-[9px] uppercase tracking-wider text-cyan-300/80">
                      [Q] {hud.weapon === 'smg' ? 'GRAN.' : 'ORBE'}
                    </span>
                    <span className="text-lg font-bold leading-none text-cyan-300 tabular-nums">
                      {hud.altAmmo}
                    </span>
                  </div>
                )}

                <div className="flex min-w-[172px] items-baseline justify-between gap-4 border border-amber-500/40 bg-[#0d0f13]/88 px-3 py-1.5 font-mono-wiki">
                  <div className="flex flex-col">
                    <span className="text-[10px] font-semibold tracking-widest text-amber-200/75">
                      MUNIÇÃO
                    </span>
                    <span className="text-[10px] text-amber-400/90">
                      {activeWeaponDef.shortName}
                    </span>
                  </div>

                  {activeWeaponDef.magSize > 0 ? (
                    <div className="flex items-baseline gap-1.5 tabular-nums">
                      <span
                        className={`text-2xl font-bold leading-none ${
                          lowAmmo ? 'text-red-400' : 'text-amber-400'
                        }`}
                      >
                        {hud.ammoInMag}
                      </span>
                      <span className="text-xs text-amber-200/70">
                        / {hud.ammoReserve}
                      </span>
                    </div>
                  ) : (
                    <span className="text-lg font-bold leading-none text-amber-400">
                      ∞
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Menu Overlay */}
      {hud.mode === 'menu' && (
        <div className="absolute inset-0 z-20 flex flex-col justify-between overflow-y-auto bg-[#090b10]/78 p-5 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <LambdaMark className="h-12 w-12 shrink-0 sm:h-14 sm:w-14" />
              <div>
                <div className="font-mono-wiki text-[10px] font-semibold uppercase tracking-[0.26em] text-amber-400">
                  Valve Source-Inspired Engine v2 · WazzimaGiygg
                </div>
                <h1 className="text-2xl font-black tracking-tight text-white sm:text-4xl">
                  WAZZIMA <span className="text-amber-400">SOURCE</span>
                </h1>
                <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">
                  6 armas HL2 (incl. SPAS-12 e AR2), 4 mapas, radar tático, headshots e Console [~]
                </p>
              </div>
            </div>

            <div className="hidden items-center gap-2 border border-amber-500/35 bg-[#12100b]/92 px-3 py-2 font-mono-wiki text-[11px] sm:flex">
              <Trophy className="h-4 w-4 text-amber-400" />
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Recorde Local
                </div>
                <div className="font-bold text-amber-300">
                  {hud.bestScore} PTS · Onda {hud.bestWave} · {hud.totalHeadshots} HS
                </div>
              </div>
            </div>
          </div>

          {/* Map Selector Grid */}
          <div className="my-auto py-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="font-mono-wiki text-[11px] font-semibold uppercase tracking-widest text-amber-300">
                Selecione o Mapa / Variante
              </span>
              <span className="font-mono-wiki text-[10px] text-slate-400">
                {SOURCE_MAPS.length} cenários procedurais WebGL
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {SOURCE_MAPS.map((map) => {
                const isSelected = selectedMap === map.id;
                return (
                  <button
                    key={map.id}
                    type="button"
                    onClick={() => handleSwitchMap(map.id)}
                    className={`flex flex-col items-start border p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'border-amber-400 bg-[#1a1408]/95 text-amber-50'
                        : 'border-slate-700/80 bg-[#0f1218]/92 text-slate-200 hover:border-amber-500/50 hover:bg-[#161a22]/95'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="font-mono-wiki text-[10px] uppercase tracking-wider text-amber-400">
                        {map.codeName}
                      </span>
                      <span className="border border-slate-600/70 bg-slate-900/90 px-1.5 py-0.5 font-mono-wiki text-[9px] text-slate-300">
                        {map.modeLabel}
                      </span>
                    </div>
                    <div className="mt-1.5 text-sm font-bold leading-snug text-white">
                      {map.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-amber-200/80">
                      {map.subtitle}
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                      {map.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom actions + quick controls */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-amber-500/25 pt-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-wiki text-[11px] text-slate-300">
              <span><strong className="text-amber-300">WASD</strong> Mover</span>
              <span><strong className="text-amber-300">Espaço</strong> Pular / Bhop</span>
              <span><strong className="text-amber-300">1–6 / G</strong> Armas</span>
              <span><strong className="text-amber-300">Q / Dir.</strong> Alt-Fire</span>
              <span><strong className="text-amber-300">E</strong> Agarrar Prop</span>
              <span><strong className="text-amber-300">~</strong> Console</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleConsole(true)}
                className="flex items-center gap-1.5 border border-slate-600/80 bg-[#12161f]/95 px-3.5 py-2.5 font-mono-wiki text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/60 hover:text-amber-200"
              >
                <Terminal className="h-4 w-4 text-amber-400" />
                Console
              </button>
              <button
                type="button"
                onClick={() => handleStartMap(selectedMap)}
                className="flex items-center gap-2 border border-amber-300 bg-amber-500 px-6 py-2.5 font-mono-wiki text-sm font-black uppercase tracking-wider text-slate-950 transition-colors hover:bg-amber-400"
              >
                <Play className="h-4 w-4 fill-slate-950" />
                Jogar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {hud.mode === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090b10]/82 p-4">
          <div className="w-full max-w-lg border border-amber-500/50 bg-[#101319]/96 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-amber-500/25 pb-3">
              <div className="flex items-center gap-2.5">
                <LambdaMark className="h-7 w-7" />
                <div>
                  <h2 className="font-mono-wiki text-base font-bold tracking-wider text-amber-400">
                    JOGO PAUSADO
                  </h2>
                  <p className="font-mono-wiki text-[10px] text-slate-400">
                    {hud.mapName} · Onda {hud.wave} · {hud.score} pts · {hud.headshots} HS
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="border border-slate-700 p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
                aria-label="Retomar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 border border-slate-700/70 bg-[#0b0e13] p-2.5 font-mono-wiki text-[11px]">
                <span className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                    Sensibilidade
                  </span>
                  <span className="text-amber-300">{sensitivity.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={sensitivity}
                  onChange={(e) => handleSensitivityChange(Number(e.target.value))}
                  className="accent-amber-400"
                />
              </label>

              <label className="flex flex-col gap-1 border border-slate-700/70 bg-[#0b0e13] p-2.5 font-mono-wiki text-[11px]">
                <span className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                    Volume
                  </span>
                  <span className="text-amber-300">{Math.round(volume * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  className="accent-amber-400"
                />
              </label>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 font-mono-wiki text-[10px] uppercase tracking-widest text-slate-400">
                Trocar Mapa
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SOURCE_MAPS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSwitchMap(m.id)}
                    className={`border px-2 py-1.5 font-mono-wiki text-[10px] transition-colors ${
                      hud.mapId === m.id
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-slate-700 bg-[#0b0e13] text-slate-300 hover:border-amber-500/50'
                    }`}
                  >
                    {m.codeName}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-800 pt-3 font-mono-wiki text-[10px] text-slate-400">
              <span>WASD Mover</span>
              <span>·</span>
              <span>1–6 Armas</span>
              <span>·</span>
              <span>Q/Dir. Alt-Fire</span>
              <span>·</span>
              <span>E Agarrar</span>
              <span>·</span>
              <span>R Recarregar</span>
              <span>·</span>
              <span>F Lanterna</span>
              <span>·</span>
              <span>~ Console</span>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="border border-slate-600 bg-slate-800 px-3 py-2 font-mono-wiki text-xs text-slate-200 hover:bg-slate-700"
              >
                Menu
              </button>
              <button
                type="button"
                onClick={() => handleStartMap(hud.mapId)}
                className="flex items-center gap-1.5 border border-amber-500/50 bg-[#1f190c] px-3 py-2 font-mono-wiki text-xs text-amber-300 hover:bg-amber-500/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reiniciar
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="flex items-center gap-1.5 bg-amber-500 px-4 py-2 font-mono-wiki text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <Play className="h-3.5 w-3.5 fill-slate-950" />
                Retomar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dead / Victory Overlay */}
      {(hud.mode === 'dead' || hud.mode === 'victory') && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0b0708]/86 p-4">
          <div className="w-full max-w-md border border-red-500/50 bg-[#130d0f]/96 p-6 text-center shadow-2xl">
            <Shield className="mx-auto mb-2 h-10 w-10 text-red-400" />
            <h2 className="font-mono-wiki text-xl font-black tracking-wider text-red-400">
              {hud.mode === 'victory' ? 'SETOR LIBERADO' : 'TRAJE HEV INOPERANTE'}
            </h2>
            <p className="mt-1 font-mono-wiki text-xs text-slate-300">
              {hud.mapName}
            </p>

            <div className="mt-4 grid grid-cols-4 gap-2 font-mono-wiki">
              <div className="border border-slate-700/80 bg-[#0b0e12] p-2">
                <div className="text-[9px] text-slate-400">PONTOS</div>
                <div className="text-base font-bold text-amber-300">{hud.score}</div>
              </div>
              <div className="border border-slate-700/80 bg-[#0b0e12] p-2">
                <div className="text-[9px] text-slate-400">ONDA</div>
                <div className="text-base font-bold text-amber-300">{hud.wave}</div>
              </div>
              <div className="border border-slate-700/80 bg-[#0b0e12] p-2">
                <div className="text-[9px] text-slate-400">ABATES</div>
                <div className="text-base font-bold text-amber-300">{hud.kills}</div>
              </div>
              <div className="border border-slate-700/80 bg-[#0b0e12] p-2">
                <div className="text-[9px] text-slate-400">HEADSHOTS</div>
                <div className="text-base font-bold text-cyan-300">{hud.headshots}</div>
              </div>
            </div>

            <div className="mt-2 font-mono-wiki text-[10px] text-slate-400">
              Recorde local: {hud.bestScore} pts · Melhor onda: {hud.bestWave} · Total HS: {hud.totalHeadshots}
            </div>

            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="border border-slate-600 bg-slate-800 px-4 py-2 font-mono-wiki text-xs text-slate-200 hover:bg-slate-700"
              >
                Mapas
              </button>
              <button
                type="button"
                onClick={() => handleStartMap(hud.mapId)}
                className="flex items-center gap-1.5 bg-amber-500 px-5 py-2 font-mono-wiki text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Jogar Novamente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Source Developer Console Overlay */}
      {consoleOpen && (
        <div className="absolute left-3 right-3 top-3 z-40 mx-auto max-w-2xl border border-amber-500/60 bg-[#0d0f13]/96 shadow-2xl">
          <div className="flex items-center justify-between border-b border-amber-500/30 bg-[#17191f] px-3 py-1.5 font-mono-wiki text-xs">
            <div className="flex items-center gap-2 font-bold text-amber-300">
              <Terminal className="h-3.5 w-3.5" />
              <span>Console do Desenvolvedor Source</span>
            </div>
            <button
              type="button"
              onClick={() => toggleConsole(false)}
              className="text-slate-400 hover:text-amber-300"
              aria-label="Fechar console"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            ref={consoleScrollRef}
            className="h-48 overflow-y-auto bg-[#08090c] p-2.5 font-mono-wiki text-[11px] leading-relaxed"
          >
            {consoleEntries.length === 0 ? (
              <div className="text-slate-500">
                Digite &quot;help&quot; para listar os comandos CVars disponíveis.
              </div>
            ) : (
              consoleEntries.map((entry) => (
                <div
                  key={entry.id}
                  className={
                    entry.kind === 'input'
                      ? 'text-amber-300'
                      : entry.kind === 'warn'
                      ? 'text-yellow-300'
                      : entry.kind === 'err'
                      ? 'text-red-400'
                      : 'text-slate-200'
                  }
                >
                  {entry.kind === 'input' ? `] ${entry.text}` : entry.text}
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 border-t border-slate-800 bg-[#12141a] px-2.5 py-1.5">
            {QUICK_CONSOLE_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => runConsoleCommand(cmd)}
                className="border border-slate-700 bg-[#1a1d24] px-1.5 py-0.5 font-mono-wiki text-[10px] text-amber-200/90 hover:border-amber-400/60 hover:text-amber-300"
              >
                {cmd}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleConsoleSubmit}
            className="flex items-center gap-2 border-t border-amber-500/30 bg-[#101218] p-2"
          >
            <span className="font-mono-wiki text-xs font-bold text-amber-400">]</span>
            <input
              ref={consoleInputRef}
              type="text"
              value={consoleInput}
              onChange={(e) => setConsoleInput(e.target.value)}
              onKeyDown={handleConsoleKeyDown}
              placeholder="Ex.: sv_cheats 1, timescale 0.4, give ar2, spawn turret, map nova_prospekt"
              className="flex-1 bg-transparent font-mono-wiki text-xs text-amber-100 outline-none placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 font-mono-wiki text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30"
            >
              Enviar
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
