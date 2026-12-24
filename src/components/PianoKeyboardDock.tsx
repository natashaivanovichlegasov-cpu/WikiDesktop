import React, { useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, Keyboard, X } from 'lucide-react';
import { midiPitchToName } from '../lib/midiCodec';

export type ChordMode = 'single' | 'maj' | 'min' | '7' | 'maj7' | 'min7' | 'sus4' | 'dim' | '5';

export const CHORD_DEFS: Record<ChordMode, { label: string; short: string; intervals: number[] }> = {
  single: { label: 'Nota simples', short: '1×', intervals: [0] },
  maj: { label: 'Acorde Maior', short: 'Maj', intervals: [0, 4, 7] },
  min: { label: 'Acorde Menor', short: 'Min', intervals: [0, 3, 7] },
  '7': { label: 'Dominante (7ª)', short: '7', intervals: [0, 4, 7, 10] },
  maj7: { label: 'Maior c/ 7M', short: 'Maj7', intervals: [0, 4, 7, 11] },
  min7: { label: 'Menor c/ 7ª', short: 'm7', intervals: [0, 3, 7, 10] },
  sus4: { label: 'Suspenso (Sus4)', short: 'Sus4', intervals: [0, 5, 7] },
  dim: { label: 'Diminuto', short: 'Dim', intervals: [0, 3, 6] },
  '5': { label: 'Power Chord (5ª)', short: '5ª', intervals: [0, 7, 12] },
};

/**
 * Physical `KeyboardEvent.code` -> semitone offset from base octave C.
 * Uses `e.code` so it works identically on Brazilian ABNT2 and US QWERTY layouts.
 */
export const PIANO_KEY_MAP: Array<{ code: string; label: string; offset: number; black: boolean }> = [
  { code: 'KeyA', label: 'A', offset: 0, black: false },
  { code: 'KeyW', label: 'W', offset: 1, black: true },
  { code: 'KeyS', label: 'S', offset: 2, black: false },
  { code: 'KeyE', label: 'E', offset: 3, black: true },
  { code: 'KeyD', label: 'D', offset: 4, black: false },
  { code: 'KeyF', label: 'F', offset: 5, black: false },
  { code: 'KeyT', label: 'T', offset: 6, black: true },
  { code: 'KeyG', label: 'G', offset: 7, black: false },
  { code: 'KeyY', label: 'Y', offset: 8, black: true },
  { code: 'KeyH', label: 'H', offset: 9, black: false },
  { code: 'KeyU', label: 'U', offset: 10, black: true },
  { code: 'KeyJ', label: 'J', offset: 11, black: false },
  { code: 'KeyK', label: 'K', offset: 12, black: false },
  { code: 'KeyO', label: 'O', offset: 13, black: true },
  { code: 'KeyL', label: 'L', offset: 14, black: false },
  { code: 'KeyP', label: 'P', offset: 15, black: true },
  { code: 'Semicolon', label: 'Ç/;', offset: 16, black: false },
  { code: 'Quote', label: '~/', offset: 17, black: false },
];

export const PIANO_CODE_TO_OFFSET = new Map<string, number>(
  PIANO_KEY_MAP.map((k) => [k.code, k.offset])
);

const OFFSET_TO_LABEL = new Map<number, string>(PIANO_KEY_MAP.map((k) => [k.offset, k.label]));

interface PianoKeyboardDockProps {
  octave: number;
  velocity: number;
  sustain: boolean;
  chordMode: ChordMode;
  isRecording: boolean;
  activePitches: Set<number>;
  heldPitches: Set<number>;
  onOctaveChange: (oct: number) => void;
  onVelocityChange: (vel: number) => void;
  onSustainChange: (sustain: boolean) => void;
  onChordModeChange: (mode: ChordMode) => void;
  onNoteOn: (pitch: number, sourceKey: string) => void;
  onNoteOff: (sourceKey: string) => void;
  onClose: () => void;
}

export function PianoKeyboardDock({
  octave,
  velocity,
  sustain,
  chordMode,
  isRecording,
  activePitches,
  heldPitches,
  onOctaveChange,
  onVelocityChange,
  onSustainChange,
  onChordModeChange,
  onNoteOn,
  onNoteOff,
  onClose,
}: PianoKeyboardDockProps) {
  const pointerPitchRef = useRef<number | null>(null);
  const basePitch = (octave + 1) * 12; // octave 4 => MIDI 60 (C4)

  // Display 2 full octaves starting from basePitch (C..B, C..B) so chords & black keys feel natural
  const { whiteKeys, blackKeys } = useMemo(() => {
    const whites: Array<{ pitch: number; label: string; keyHint?: string; index: number }> = [];
    const blacks: Array<{ pitch: number; label: string; keyHint?: string; whiteIndexBefore: number }> = [];
    const isBlackArr = [false, true, false, true, false, false, true, false, true, false, true, false];
    let wIdx = 0;
    for (let offset = 0; offset < 25; offset++) {
      const pitch = basePitch + offset;
      if (pitch > 108) break;
      const keyHint = OFFSET_TO_LABEL.get(offset);
      if (isBlackArr[offset % 12]) {
        blacks.push({
          pitch,
          label: midiPitchToName(pitch),
          keyHint,
          whiteIndexBefore: wIdx - 1,
        });
      } else {
        whites.push({
          pitch,
          label: midiPitchToName(pitch),
          keyHint,
          index: wIdx,
        });
        wIdx++;
      }
    }
    return { whiteKeys: whites, blackKeys: blacks };
  }, [basePitch]);

  const whitePct = 100 / Math.max(1, whiteKeys.length);

  const handlePointerStart = (pitch: number) => {
    if (pointerPitchRef.current !== null) {
      onNoteOff(`dock-${pointerPitchRef.current}`);
    }
    pointerPitchRef.current = pitch;
    onNoteOn(pitch, `dock-${pitch}`);
  };

  const handlePointerEnd = () => {
    if (pointerPitchRef.current !== null) {
      onNoteOff(`dock-${pointerPitchRef.current}`);
      pointerPitchRef.current = null;
    }
  };

  return (
    <div
      className="shrink-0 border-t border-slate-300 bg-slate-100 select-none dark:border-slate-700 dark:bg-slate-950"
      onMouseUp={handlePointerEnd}
      onMouseLeave={handlePointerEnd}
    >
      {/* Controls strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
            <Keyboard className="h-3.5 w-3.5 text-sky-500" />
            Piano no Teclado
            {isRecording && (
              <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white">
                REC
              </span>
            )}
          </span>

          <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-700" />

          {/* Octave controls */}
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-slate-500">Oitava</span>
            <button
              type="button"
              onClick={() => onOctaveChange(Math.max(1, octave - 1))}
              title="Descer oitava (Z)"
              className="rounded border border-slate-200 bg-slate-50 p-0.5 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <span className="w-8 text-center font-mono-wiki text-[10px] font-semibold tabular-nums">
              C{octave}
            </span>
            <button
              type="button"
              onClick={() => onOctaveChange(Math.min(6, octave + 1))}
              title="Subir oitava (X)"
              className="rounded border border-slate-200 bg-slate-50 p-0.5 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>

          {/* Velocity */}
          <label className="flex items-center gap-1.5 text-[10px] text-slate-500" title="Força das teclas (C / V)">
            <span>Força</span>
            <input
              type="range"
              min={20}
              max={127}
              value={velocity}
              onChange={(e) => onVelocityChange(Number(e.target.value))}
              className="h-1 w-14 cursor-pointer accent-sky-500"
            />
            <span className="w-6 font-mono-wiki tabular-nums text-slate-700 dark:text-slate-300">
              {velocity}
            </span>
          </label>

          {/* Sustain toggle */}
          <button
            type="button"
            onClick={() => onSustainChange(!sustain)}
            title="Manter notas soando mesmo ao soltar a tecla"
            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
              sustain
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            Sustain
          </button>

          {/* Auto-chord mode */}
          <label className="flex items-center gap-1 text-[10px] text-slate-500">
            <span>Acorde</span>
            <select
              value={chordMode}
              onChange={(e) => onChordModeChange(e.target.value as ChordMode)}
              className="rounded border border-slate-200 bg-white px-1 py-0.5 text-[10px] font-medium text-slate-700 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {(Object.entries(CHORD_DEFS) as Array<[ChordMode, { label: string }]>).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden text-[10px] text-slate-400 xl:inline">
            Teclas: <kbd className="font-mono-wiki">A–Ç</kbd> · Acidentes:{' '}
            <kbd className="font-mono-wiki">W E T Y U O P</kbd> · Oitava:{' '}
            <kbd className="font-mono-wiki">Z/X</kbd> · Força:{' '}
            <kbd className="font-mono-wiki">C/V</kbd>
          </span>
          <button
            type="button"
            onClick={onClose}
            title="Ocultar teclado de piano"
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive 2-octave piano bed */}
      <div className="relative h-24 w-full overflow-hidden bg-slate-900 px-1 pt-1 pb-1.5">
        <div className="relative flex h-full w-full">
          {/* White keys */}
          {whiteKeys.map((k) => {
            const isHeld = heldPitches.has(k.pitch);
            const isSounding = activePitches.has(k.pitch);
            const isC = k.pitch % 12 === 0;
            return (
              <button
                key={k.pitch}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handlePointerStart(k.pitch);
                }}
                onMouseEnter={() => {
                  if (pointerPitchRef.current !== null && pointerPitchRef.current !== k.pitch) {
                    handlePointerStart(k.pitch);
                  }
                }}
                className={`relative flex h-full flex-1 flex-col items-center justify-end rounded-b-md border-r border-b border-slate-300 pb-1.5 text-[10px] transition-colors last:border-r-0 ${
                  isHeld
                    ? 'bg-sky-400 text-slate-950 shadow-inner'
                    : isSounding
                      ? 'bg-sky-200 text-slate-900'
                      : 'bg-white text-slate-500 hover:bg-slate-100'
                }`}
              >
                {k.keyHint && (
                  <span
                    className={`mb-0.5 rounded px-1 font-mono-wiki text-[9px] font-bold leading-tight ${
                      isHeld
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {k.keyHint}
                  </span>
                )}
                <span className={`font-mono-wiki text-[9px] ${isC ? 'font-bold text-slate-800' : 'opacity-70'}`}>
                  {k.label}
                </span>
              </button>
            );
          })}

          {/* Black keys positioned cleanly over gaps */}
          {blackKeys.map((k) => {
            const isHeld = heldPitches.has(k.pitch);
            const isSounding = activePitches.has(k.pitch);
            const leftPct = (k.whiteIndexBefore + 1) * whitePct - whitePct * 0.34;
            const widthPct = whitePct * 0.68;
            return (
              <button
                key={k.pitch}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handlePointerStart(k.pitch);
                }}
                onMouseEnter={() => {
                  if (pointerPitchRef.current !== null && pointerPitchRef.current !== k.pitch) {
                    handlePointerStart(k.pitch);
                  }
                }}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                className={`absolute top-0 z-10 flex h-[60%] flex-col items-center justify-end rounded-b-md border border-slate-950 pb-1 text-[9px] shadow-md transition-colors ${
                  isHeld
                    ? 'bg-sky-500 text-white'
                    : isSounding
                      ? 'bg-sky-700 text-sky-100'
                      : 'bg-gradient-to-b from-slate-800 to-slate-950 text-slate-300 hover:from-slate-700'
                }`}
              >
                {k.keyHint && (
                  <span
                    className={`rounded px-0.5 font-mono-wiki text-[8px] font-bold ${
                      isHeld ? 'bg-white/25 text-white' : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {k.keyHint}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
