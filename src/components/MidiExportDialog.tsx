import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileAudio, Loader2, Music, SlidersHorizontal, X } from 'lucide-react';
import { formatDurationClock, ticksPerBar, ticksToSeconds, type MidiProject } from '../lib/midiCodec';
import { midiSynth } from '../lib/midiSynth';
import {
  encodeAudioBufferToMp3,
  encodeAudioBufferToWav,
  estimateAudioExportBytes,
  formatFileSize,
  sanitizeAudioFilename,
  type AudioExportFormat,
  type Mp3BitrateKbps,
} from '../lib/audioExport';

import { type MasterFxState } from '../lib/synthPresets';

interface MidiExportDialogProps {
  open: boolean;
  project: MidiProject;
  masterVolume: number;
  reverbMix: number;
  masterFx?: MasterFxState;
  onClose: () => void;
  onExported: (message: string) => void;
}

const BITRATE_OPTIONS: Array<{ value: Mp3BitrateKbps; label: string; hint: string }> = [
  { value: 128, label: '128 kbps', hint: 'Leve' },
  { value: 192, label: '192 kbps', hint: 'Equilibrado' },
  { value: 256, label: '256 kbps', hint: 'Alta' },
  { value: 320, label: '320 kbps', hint: 'Estúdio' },
];

export function MidiExportDialog({
  open,
  project,
  masterVolume,
  reverbMix,
  masterFx,
  onClose,
  onExported,
}: MidiExportDialogProps) {
  const [format, setFormat] = useState<AudioExportFormat>('mp3');
  const [bitrate, setBitrate] = useState<Mp3BitrateKbps>(192);
  const [loopOnly, setLoopOnly] = useState<boolean>(false);
  const [normalize, setNormalize] = useState<boolean>(true);
  const [includeReverb, setIncludeReverb] = useState<boolean>(true);
  const [phase, setPhase] = useState<'idle' | 'rendering' | 'encoding'>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loopAvailable = project.loopEnabled && project.loopEndBar > project.loopStartBar;

  useEffect(() => {
    if (!loopAvailable && loopOnly) {
      setLoopOnly(false);
    }
  }, [loopAvailable, loopOnly]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setPhase('idle');
      setProgress(0);
      setErrorMsg(null);
    }
  }, [open]);

  const stats = useMemo(() => {
    const barTicks = ticksPerBar(project);
    const anySolo = project.tracks.some((t) => t.solo);
    const audibleTracks = project.tracks.filter((t) => (anySolo ? t.solo : !t.mute));
    const startTick = loopOnly && loopAvailable ? project.loopStartBar * barTicks : 0;
    let endTick =
      loopOnly && loopAvailable
        ? project.loopEndBar * barTicks
        : Math.max(barTicks, project.totalBars * barTicks);

    if (!(loopOnly && loopAvailable)) {
      for (const trk of audibleTracks) {
        for (const n of trk.notes) {
          if (n.startTick + n.durationTicks > endTick) {
            endTick = n.startTick + n.durationTicks;
          }
        }
      }
    }

    const tailSec = includeReverb ? 1.8 : 0.85;
    const durationSec = Math.min(
      600,
      Math.max(0.5, ticksToSeconds(Math.max(0, endTick - startTick), project.bpm, project.ppq) + tailSec)
    );
    const estimatedBytes = estimateAudioExportBytes(durationSec, format, bitrate);
    const noteCount = audibleTracks.reduce((a, t) => a + t.notes.length, 0);
    return {
      audibleTracks: audibleTracks.length,
      noteCount,
      durationSec,
      estimatedBytes,
      filename: sanitizeAudioFilename(project.title, format),
    };
  }, [bitrate, format, includeReverb, loopAvailable, loopOnly, project]);

  if (!open) return null;

  const isBusy = phase !== 'idle';

  const handleStartExport = async () => {
    if (stats.audibleTracks === 0 || stats.noteCount === 0) {
      setErrorMsg('Não há notas audíveis para exportar. Verifique se as faixas não estão silenciadas.');
      return;
    }

    setErrorMsg(null);
    setPhase('rendering');
    setProgress(0.12);
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const audioBuffer = await midiSynth.renderProjectToAudioBuffer(project, {
        sampleRate: 44100,
        loopOnly: loopOnly && loopAvailable,
        includeReverb,
        reverbMix,
        masterVolume,
        masterFx,
      });

      if (ac.signal.aborted) {
        throw new DOMException('Exportação cancelada.', 'AbortError');
      }

      setPhase('encoding');
      setProgress(0.2);

      let blob: Blob;
      if (format === 'mp3') {
        blob = await encodeAudioBufferToMp3(audioBuffer, {
          bitrateKbps: bitrate,
          normalize,
          onProgress: (f) => setProgress(0.2 + f * 0.8),
          signal: ac.signal,
        });
      } else {
        setProgress(0.65);
        await new Promise<void>((r) => window.setTimeout(r, 0));
        blob = encodeAudioBufferToWav(audioBuffer, { normalize });
        setProgress(1);
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = stats.filename;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      onExported(
        `Exportado ${stats.filename} (${formatFileSize(blob.size)}${format === 'mp3' ? `, ${bitrate} kbps` : ', WAV 16-bit'}).`
      );
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setPhase('idle');
        setProgress(0);
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao exportar áudio.');
      setPhase('idle');
      setProgress(0);
    } finally {
      abortRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (!isBusy && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <FileAudio className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Exportar Áudio
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Renderize sua composição em MP3 ou WAV estéreo
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Fechar janela de exportação"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-4 py-4 text-xs">
          {/* Format */}
          <div>
            <label className="mb-1.5 block font-medium text-slate-700 dark:text-slate-300">
              Formato de arquivo
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['mp3', 'MP3 (.mp3)', 'Compacto e universal'],
                  ['wav', 'WAV (.wav)', 'Sem perdas · 16-bit PCM'],
                ] as const
              ).map(([id, title, sub]) => (
                <button
                  key={id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setFormat(id)}
                  className={`flex flex-col rounded-lg border px-3 py-2 text-left transition-colors ${
                    format === id
                      ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="font-semibold">{title}</span>
                  <span className="text-[10px] opacity-75">{sub}</span>
                </button>
              ))}
            </div>
          </div>

          {/* MP3 Bitrate */}
          {format === 'mp3' && (
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <SlidersHorizontal className="h-3.5 w-3.5 text-sky-500" />
                Qualidade MP3 (Taxa de bits)
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {BITRATE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setBitrate(opt.value)}
                    className={`rounded-md border px-2 py-1.5 text-center transition-colors ${
                      bitrate === opt.value
                        ? 'border-sky-500 bg-sky-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    <div className="font-mono-wiki text-[11px] font-semibold tabular-nums">
                      {opt.value}
                    </div>
                    <div className="text-[9px] opacity-80">{opt.hint}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Options */}
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-slate-700 dark:text-slate-300">Normalizar volume final</span>
              <input
                type="checkbox"
                disabled={isBusy}
                checked={normalize}
                onChange={(e) => setNormalize(e.target.checked)}
                className="h-3.5 w-3.5 accent-sky-500"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-slate-700 dark:text-slate-300">
                Incluir reverb estéreo ({Math.round(reverbMix * 100)}%)
              </span>
              <input
                type="checkbox"
                disabled={isBusy}
                checked={includeReverb}
                onChange={(e) => setIncludeReverb(e.target.checked)}
                className="h-3.5 w-3.5 accent-sky-500"
              />
            </label>
            <label
              className={`flex items-center justify-between gap-2 ${
                loopAvailable ? 'cursor-pointer' : 'opacity-50'
              }`}
            >
              <span className="text-slate-700 dark:text-slate-300">
                Apenas região de loop{' '}
                {loopAvailable
                  ? `(c. ${project.loopStartBar + 1}–${project.loopEndBar})`
                  : '(desativado)'}
              </span>
              <input
                type="checkbox"
                disabled={isBusy || !loopAvailable}
                checked={loopOnly && loopAvailable}
                onChange={(e) => setLoopOnly(e.target.checked)}
                className="h-3.5 w-3.5 accent-sky-500"
              />
            </label>
          </div>

          {/* Summary */}
          <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-[11px] dark:border-slate-800">
            <div className="flex min-w-0 items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <Music className="h-3.5 w-3.5 shrink-0 text-sky-500" />
              <span className="truncate font-mono-wiki">{stats.filename}</span>
            </div>
            <div className="shrink-0 font-mono-wiki text-slate-500 tabular-nums dark:text-slate-400">
              {formatDurationClock(stats.durationSec)} · ~{formatFileSize(stats.estimatedBytes)}
            </div>
          </div>

          {/* Progress */}
          {isBusy && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-medium text-sky-600 dark:text-sky-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {phase === 'rendering'
                    ? 'Sintetizando faixas e reverb...'
                    : `Codificando ${format.toUpperCase()}...`}
                </span>
                <span className="font-mono-wiki tabular-nums text-slate-500">
                  {Math.round(progress * 100)}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-sky-500 transition-[width] duration-150"
                  style={{ width: `${Math.max(4, Math.min(100, Math.round(progress * 100)))}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              if (isBusy) {
                abortRef.current?.abort();
              } else {
                onClose();
              }
            }}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {isBusy ? 'Cancelar' : 'Fechar'}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleStartExport()}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {isBusy ? 'Exportando...' : `Exportar ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
