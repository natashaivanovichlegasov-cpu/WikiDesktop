import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  SkipBack,
  Repeat,
  Upload,
  Download,
  FilePlus2,
  Undo2,
  Redo2,
  Pencil,
  MousePointer2,
  Eraser,
  Plus,
  Trash2,
  Copy,
  ZoomIn,
  ZoomOut,
  Volume2,
  Music,
  Drum,
  Wand2,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Layers,
  ListMusic,
  Sliders,
  AlertCircle,
  Check,
  Clock,
  FileAudio,
  Maximize2,
  Sparkles,
  RotateCcw,
  Circle,
  Keyboard,
  Scissors,
} from 'lucide-react';
import {
  clampMidiByte,
  createEmptyProject,
  createNocturneDemo,
  DEMO_PROJECTS,
  encodeMidiFile,
  formatBarBeatTick,
  formatDurationClock,
  GM_DRUM_MAP,
  GM_INSTRUMENTS,
  isBlackKey,
  makeMidiId,
  midiPitchToName,
  NOTE_NAMES,
  parseMidiFile,
  SCALE_DEFS,
  ticksPerBar,
  ticksToSeconds,
  TRACK_COLORS,
  type MidiNote,
  type MidiProject,
  type MidiTrack,
} from '../lib/midiCodec';
import { midiSynth } from '../lib/midiSynth';
import { MidiExportDialog } from './MidiExportDialog';
import {
  CHORD_DEFS,
  PIANO_CODE_TO_OFFSET,
  PianoKeyboardDock,
  type ChordMode,
} from './PianoKeyboardDock';
import { SynthRackPanel } from './SynthRackPanel';
import {
  ARP_RATE_BEATS,
  DEFAULT_ARP_STATE,
  type ArpState,
  type DrumKitId,
  type MasterFxState,
  type SynthPatch,
} from '../lib/synthPresets';

interface MidiEditorWindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

type ToolMode = 'pencil' | 'select' | 'eraser' | 'split';
type BottomTab = 'velocity' | 'inspector' | 'events';

const STORAGE_KEY = 'wazzima_midi_draft_v1';
const MIN_PITCH = 24; // C1
const MAX_PITCH = 96; // C7
const PITCH_ROWS = MAX_PITCH - MIN_PITCH + 1;
const KEY_WIDTH = 92;
const RULER_HEIGHT = 28;
const ROW_HEIGHT = 18;
const VEL_HEIGHT = 96;
const MAX_HISTORY = 50;

const SNAP_OPTIONS: Array<{ label: string; beats: number }> = [
  { label: '1/1', beats: 4 },
  { label: '1/2', beats: 2 },
  { label: '1/4', beats: 1 },
  { label: '1/8', beats: 0.5 },
  { label: '1/16', beats: 0.25 },
  { label: '1/32', beats: 0.125 },
  { label: '1/8T', beats: 1 / 3 },
  { label: 'Livre', beats: 0 },
];

const TIME_SIG_OPTIONS: Array<{ label: string; num: number; denom: number }> = [
  { label: '4/4', num: 4, denom: 4 },
  { label: '3/4', num: 3, denom: 4 },
  { label: '2/4', num: 2, denom: 4 },
  { label: '6/8', num: 6, denom: 8 },
  { label: '5/4', num: 5, denom: 4 },
  { label: '7/8', num: 7, denom: 8 },
];

function cloneProject(p: MidiProject): MidiProject {
  return {
    ...p,
    tracks: p.tracks.map((t) => ({
      ...t,
      notes: t.notes.map((n) => ({ ...n })),
    })),
  };
}

function loadInitialProject(): MidiProject {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MidiProject;
      if (parsed && Array.isArray(parsed.tracks) && parsed.tracks.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt draft
  }
  return createNocturneDemo();
}

export function MidiEditorWindow({ onDirtyChange }: MidiEditorWindowProps) {
  const [project, setProject] = useState<MidiProject>(() => loadInitialProject());
  const [activeTrackId, setActiveTrackId] = useState<string>(() => project.tracks[0]?.id ?? '');
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<string>>(() => new Set());
  const [tool, setTool] = useState<ToolMode>('pencil');
  const [snapIndex, setSnapIndex] = useState<number>(3); // 1/8
  const [scaleKey, setScaleKey] = useState<string>('minor');
  const [scaleRoot, setScaleRoot] = useState<number>(9); // A
  const [zoomPxPerBeat, setZoomPxPerBeat] = useState<number>(72);
  const [showGhostNotes, setShowGhostNotes] = useState<boolean>(true);
  const [metronome, setMetronome] = useState<boolean>(false);
  const [masterVolume, setMasterVolume] = useState<number>(0.8);
  const [masterFx, setMasterFx] = useState<MasterFxState>(() => midiSynth.getMasterFx());
  const [synthRackOpen, setSynthRackOpen] = useState<boolean>(false);
  const [arpState, setArpState] = useState<ArpState>({ ...DEFAULT_ARP_STATE });
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playheadTick, setPlayheadTick] = useState<number>(0);
  const [soundingPitches, setSoundingPitches] = useState<Set<number>>(() => new Set());
  const [bottomTab, setBottomTab] = useState<BottomTab>('velocity');
  const [bottomOpen, setBottomOpen] = useState<boolean>(true);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [demoMenuOpen, setDemoMenuOpen] = useState<boolean>(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState<boolean>(false);
  const [exportDialogOpen, setExportDialogOpen] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [dirty, setDirty] = useState<boolean>(false);

  // Computer-keyboard piano & live recording state
  const [pianoModeEnabled, setPianoModeEnabled] = useState<boolean>(false);
  const [pianoOctave, setPianoOctave] = useState<number>(4);
  const [pianoVelocity, setPianoVelocity] = useState<number>(100);
  const [pianoSustain, setPianoSustain] = useState<boolean>(false);
  const [chordMode, setChordMode] = useState<ChordMode>('single');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [countInEnabled, setCountInEnabled] = useState<boolean>(true);
  const [countInBeat, setCountInBeat] = useState<number | null>(null);
  const [heldPitches, setHeldPitches] = useState<Set<number>>(() => new Set());

  // Undo/redo stacks
  const [historyPast, setHistoryPast] = useState<MidiProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<MidiProject[]>([]);
  const clipboardRef = useRef<MidiNote[]>([]);

  // Viewport virtualization state (keeps canvases constant viewport size regardless of song length)
  const [scrollLeft, setScrollLeft] = useState<number>(0);
  const [viewportWidth, setViewportWidth] = useState<number>(960);

  // Refs for smooth 60fps canvas & scheduler reads
  const projectRef = useRef<MidiProject>(project);
  projectRef.current = project;
  const activeTrackIdRef = useRef<string>(activeTrackId);
  activeTrackIdRef.current = activeTrackId;
  const selectedIdsRef = useRef<Set<string>>(selectedNoteIds);
  selectedIdsRef.current = selectedNoteIds;
  const playheadRef = useRef<number>(playheadTick);
  playheadRef.current = playheadTick;
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const isRecordingRef = useRef<boolean>(isRecording);
  isRecordingRef.current = isRecording;
  const pianoSustainRef = useRef<boolean>(pianoSustain);
  pianoSustainRef.current = pianoSustain;
  const pianoOctaveRef = useRef<number>(pianoOctave);
  pianoOctaveRef.current = pianoOctave;
  const pianoVelocityRef = useRef<number>(pianoVelocity);
  pianoVelocityRef.current = pianoVelocity;
  const chordModeRef = useRef<ChordMode>(chordMode);
  chordModeRef.current = chordMode;
  const liveHeldMapRef = useRef<
    Map<string, { pitches: number[]; startTick: number; velocity: number }>
  >(new Map());
  const sustainedKeysRef = useRef<Set<string>>(new Set());
  const arpStateRef = useRef<ArpState>(arpState);
  arpStateRef.current = arpState;
  const arpStepRef = useRef<number>(0);
  const arpDirRef = useRef<1 | -1>(1);
  const countInTimerRef = useRef<number | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const rulerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const velCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rulerPlayheadElRef = useRef<HTMLDivElement | null>(null);
  const gridPlayheadElRef = useRef<HTMLDivElement | null>(null);
  const velPlayheadElRef = useRef<HTMLDivElement | null>(null);
  const hoverInfoElRef = useRef<HTMLSpanElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const demoMenuRef = useRef<HTMLDivElement | null>(null);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const isPianoDraggingRef = useRef<boolean>(false);
  const lastUiTickTimeRef = useRef<number>(0);

  // Active mouse interaction state inside piano roll
  const interactionRef = useRef<{
    kind: 'none' | 'create' | 'move' | 'resize' | 'erase' | 'marquee' | 'scrub' | 'velocity';
    startX: number;
    startY: number;
    originTick: number;
    originPitch: number;
    noteId?: string;
    initialNotes?: Map<string, MidiNote>;
    beforeSnapshot?: MidiProject;
    currentX?: number;
    currentY?: number;
    lastAuditionPitch?: number;
    moved?: boolean;
  }>({ kind: 'none', startX: 0, startY: 0, originTick: 0, originPitch: 60 });

  const activeTrack: MidiTrack | undefined = useMemo(
    () => project.tracks.find((t) => t.id === activeTrackId) ?? project.tracks[0],
    [project.tracks, activeTrackId]
  );

  const totalNotesCount = useMemo(
    () => project.tracks.reduce((acc, t) => acc + t.notes.length, 0),
    [project.tracks]
  );

  // Ensure activeTrackId always points at an existing track
  useEffect(() => {
    if (!project.tracks.some((t) => t.id === activeTrackId) && project.tracks[0]) {
      setActiveTrackId(project.tracks[0].id);
    }
  }, [project.tracks, activeTrackId]);

  // Track visible piano roll viewport width for canvas virtualization
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const measure = () => {
      const next = Math.max(320, Math.min(4096, Math.ceil(scroller.clientWidth - KEY_WIDTH)));
      setViewportWidth((prev) => (Math.abs(prev - next) >= 2 ? next : prev));
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(scroller);
    return () => {
      ro?.disconnect();
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [sidebarOpen]);

  // Autosave draft to localStorage (skip huge imported files to prevent main-thread freezes)
  useEffect(() => {
    if (totalNotesCount > 2000) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
      } catch {
        // storage quota fallback
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [project, totalNotesCount]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // Stop audio when unmounting window
  useEffect(() => {
    return () => {
      if (countInTimerRef.current !== null) {
        window.clearTimeout(countInTimerRef.current);
        countInTimerRef.current = null;
      }
      midiSynth.stopAllLiveNotes();
      midiSynth.stop();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Close dropdown menus on outside click
  useEffect(() => {
    if (!demoMenuOpen && !toolsMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (demoMenuOpen && demoMenuRef.current && !demoMenuRef.current.contains(e.target as Node)) {
        setDemoMenuOpen(false);
      }
      if (toolsMenuOpen && toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [demoMenuOpen, toolsMenuOpen]);

  // Global mouseup resets piano key glissando drag
  useEffect(() => {
    const onUp = () => {
      isPianoDraggingRef.current = false;
    };
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, []);

  // Sync synth parameters
  useEffect(() => {
    midiSynth.setMetronome(metronome);
  }, [metronome]);

  useEffect(() => {
    midiSynth.setMasterVolume(masterVolume);
  }, [masterVolume]);

  useEffect(() => {
    midiSynth.setMasterFx(masterFx, project.bpm);
  }, [masterFx, project.bpm]);

  // Scroll to middle C (C4) on initial mount
  useEffect(() => {
    const scroller = scrollRef.current;
    if (scroller) {
      const c4Row = MAX_PITCH - 60;
      const targetTop = Math.max(0, c4Row * ROW_HEIGHT - scroller.clientHeight / 2 + ROW_HEIGHT * 2);
      scroller.scrollTop = targetTop;
    }
  }, []);

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setStatusNotice({ kind, text });
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }, []);

  const getHistoryLimit = (p: MidiProject) => {
    const count = p.tracks.reduce((a, t) => a + t.notes.length, 0);
    return count > 2000 ? 12 : MAX_HISTORY;
  };

  const pushHistorySnapshot = useCallback((snapshot: MidiProject) => {
    const limit = getHistoryLimit(snapshot);
    setHistoryPast((prev) => [...prev.slice(-(limit - 1)), cloneProject(snapshot)]);
    setHistoryFuture([]);
  }, []);

  const commitProject = useCallback(
    (updater: (prev: MidiProject) => MidiProject, recordHistory = true) => {
      setProject((prev) => {
        if (recordHistory) {
          const limit = getHistoryLimit(prev);
          setHistoryPast((h) => [...h.slice(-(limit - 1)), cloneProject(prev)]);
          setHistoryFuture([]);
        }
        return updater(prev);
      });
      setDirty(true);
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      const limit = getHistoryLimit(projectRef.current);
      setHistoryFuture((f) => [cloneProject(projectRef.current), ...f.slice(0, limit - 1)]);
      setProject(cloneProject(previous));
      setSelectedNoteIds(new Set());
      setDirty(true);
      return past.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      const limit = getHistoryLimit(projectRef.current);
      setHistoryPast((p) => [...p.slice(-(limit - 1)), cloneProject(projectRef.current)]);
      setProject(cloneProject(next));
      setSelectedNoteIds(new Set());
      setDirty(true);
      return future.slice(1);
    });
  }, []);

  // Dimensions (virtualized canvas window over full logical song width)
  const barTicks = ticksPerBar(project);
  const totalTicks = project.totalBars * barTicks;
  const totalBeats = totalTicks / Math.max(1, project.ppq);
  const canvasWidth = Math.max(760, Math.ceil(totalBeats * zoomPxPerBeat));
  const canvasHeight = PITCH_ROWS * ROW_HEIGHT;
  const drawWidth = Math.max(1, Math.min(canvasWidth, Math.max(320, viewportWidth)));
  const viewLeft = Math.max(0, Math.min(scrollLeft, Math.max(0, canvasWidth - drawWidth)));

  const snapTicks = useMemo(() => {
    const opt = SNAP_OPTIONS[snapIndex] ?? SNAP_OPTIONS[3];
    if (opt.beats <= 0) return 1;
    return Math.max(1, Math.round(opt.beats * project.ppq));
  }, [snapIndex, project.ppq]);

  const snapValue = useCallback(
    (tick: number) => {
      if (snapTicks <= 1) return Math.max(0, Math.round(tick));
      return Math.max(0, Math.round(tick / snapTicks) * snapTicks);
    },
    [snapTicks]
  );

  const scalePitchSet = useMemo(() => {
    const def = SCALE_DEFS[scaleKey] ?? SCALE_DEFS.chromatic;
    const set = new Set<number>();
    for (const interval of def.intervals) {
      set.add((scaleRoot + interval) % 12);
    }
    return set;
  }, [scaleKey, scaleRoot]);

  // Move GPU-composited playhead overlays directly without triggering canvas redraws
  const syncPlayheadDom = useCallback(
    (tick: number) => {
      const px = (tick / Math.max(1, projectRef.current.ppq)) * zoomPxPerBeat;
      const t = `translateX(${px}px)`;
      if (rulerPlayheadElRef.current) rulerPlayheadElRef.current.style.transform = t;
      if (gridPlayheadElRef.current) gridPlayheadElRef.current.style.transform = t;
      if (velPlayheadElRef.current) velPlayheadElRef.current.style.transform = t;
    },
    [zoomPxPerBeat]
  );

  useEffect(() => {
    syncPlayheadDom(playheadTick);
  }, [playheadTick, syncPlayheadDom, bottomOpen, bottomTab]);

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setSoundingPitches((prev) => (prev.size === 0 ? prev : new Set()));
      return;
    }

    lastUiTickTimeRef.current = 0;

    const tickLoop = (now: number) => {
      if (!midiSynth.getPlaying()) {
        setIsPlaying(false);
        return;
      }
      const tick = midiSynth.getCurrentTick();
      playheadRef.current = tick;
      syncPlayheadDom(tick);

      // Throttle React numeric clock & sounding piano key highlights to ~12 Hz
      if (now - lastUiTickTimeRef.current >= 80) {
        lastUiTickTimeRef.current = now;
        setPlayheadTick(tick);
        const curTrk =
          projectRef.current.tracks.find((t) => t.id === activeTrackIdRef.current) ??
          projectRef.current.tracks[0];
        if (curTrk) {
          const active = new Set<number>();
          for (const n of curTrk.notes) {
            if (n.startTick <= tick && n.startTick + n.durationTicks > tick) {
              active.add(n.pitch);
            }
          }
          setSoundingPitches((prev) => {
            if (prev.size === active.size) {
              let same = true;
              for (const p of active) {
                if (!prev.has(p)) {
                  same = false;
                  break;
                }
              }
              if (same) return prev;
            }
            return active;
          });
        }
      }

      // Auto-scroll horizontally when playhead approaches right edge
      const scroller = scrollRef.current;
      if (scroller) {
        const px = (tick / Math.max(1, projectRef.current.ppq)) * zoomPxPerBeat;
        const left = scroller.scrollLeft;
        const width = scroller.clientWidth - KEY_WIDTH;
        if (px > left + width - 48 || px < left) {
          scroller.scrollLeft = Math.max(0, px - 64);
        }
      }

      rafRef.current = requestAnimationFrame(tickLoop);
    };

    rafRef.current = requestAnimationFrame(tickLoop);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, syncPlayheadDom, zoomPxPerBeat]);

  // ---------------------------------------------------------------------------
  // Computer-keyboard piano & live MIDI recording helpers
  // ---------------------------------------------------------------------------
  const clearCountIn = useCallback(() => {
    if (countInTimerRef.current !== null) {
      window.clearTimeout(countInTimerRef.current);
      countInTimerRef.current = null;
    }
    setCountInBeat(null);
  }, []);

  const recomputeHeldPitches = useCallback(() => {
    const next = new Set<number>();
    for (const entry of liveHeldMapRef.current.values()) {
      for (const p of entry.pitches) next.add(p);
    }
    setHeldPitches(next);
  }, []);

  const commitRecordedEntry = useCallback(
    (rec: { pitches: number[]; startTick: number; velocity: number }, endTick: number) => {
      const targetTrackId = activeTrackIdRef.current;
      const proj = projectRef.current;
      const minDur = snapTicks > 1 ? Math.max(40, Math.round(snapTicks / 2)) : 60;
      const bt = ticksPerBar(proj);
      let rawDur = endTick - rec.startTick;
      if (rawDur < 0) {
        // Handle loop wrap cleanly
        const loopEnd = proj.loopEnabled ? proj.loopEndBar * bt : proj.totalBars * bt;
        rawDur = Math.max(minDur, loopEnd - rec.startTick);
      }
      const durationTicks = Math.max(minDur, rawDur);
      const startTick = Math.max(0, Math.round(rec.startTick));
      const newNotes: MidiNote[] = rec.pitches.map((p) => ({
        id: makeMidiId('note'),
        pitch: p,
        startTick,
        durationTicks: Math.round(durationTicks),
        velocity: rec.velocity,
      }));
      setProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === targetTrackId ? { ...t, notes: [...t.notes, ...newNotes] } : t
        ),
      }));
      setDirty(true);
    },
    [snapTicks]
  );

  const releaseSourceKeyNow = useCallback(
    (sourceKey: string, commitIfRecording = true) => {
      const rec = liveHeldMapRef.current.get(sourceKey);
      if (!rec) return;
      liveHeldMapRef.current.delete(sourceKey);
      sustainedKeysRef.current.delete(sourceKey);
      for (const p of rec.pitches) {
        midiSynth.stopLiveNote(`${sourceKey}:${p}`);
      }
      if (commitIfRecording && isRecordingRef.current && midiSynth.getPlaying()) {
        commitRecordedEntry(rec, midiSynth.getCurrentTick());
      }
      recomputeHeldPitches();
    },
    [commitRecordedEntry, recomputeHeldPitches]
  );

  const releaseAllLiveKeys = useCallback(
    (commitIfRecording = true) => {
      const endTick = midiSynth.getCurrentTick();
      const entries = Array.from(liveHeldMapRef.current.entries());
      liveHeldMapRef.current.clear();
      sustainedKeysRef.current.clear();
      midiSynth.stopAllLiveNotes();
      if (commitIfRecording && isRecordingRef.current && entries.length > 0) {
        for (const [, rec] of entries) {
          commitRecordedEntry(rec, endTick);
        }
      }
      setHeldPitches((prev) => (prev.size === 0 ? prev : new Set()));
    },
    [commitRecordedEntry]
  );

  const triggerPianoOn = useCallback(
    (rootPitch: number, sourceKey: string) => {
      const trk =
        projectRef.current.tracks.find((t) => t.id === activeTrackIdRef.current) ??
        projectRef.current.tracks[0];
      if (!trk) return;
      // Release previous voice on the same source key if still lingering
      if (liveHeldMapRef.current.has(sourceKey)) {
        releaseSourceKeyNow(sourceKey, true);
      }
      const intervals =
        trk.channel === 9 ? [0] : CHORD_DEFS[chordModeRef.current].intervals;
      const pitches = Array.from(
        new Set(intervals.map((iv) => Math.max(0, Math.min(127, rootPitch + iv))))
      );
      const velocity = pianoVelocityRef.current;
      const useArp = arpStateRef.current.enabled && trk.channel !== 9;
      if (!useArp) {
        for (const p of pitches) {
          midiSynth.startLiveNote(
            `${sourceKey}:${p}`,
            trk.channel,
            trk.program,
            p,
            velocity,
            trk.volume,
            trk.pan,
            trk.synthPatch,
            trk.drumKit
          );
        }
      }
      const startTick = midiSynth.getPlaying() ? midiSynth.getCurrentTick() : playheadRef.current;
      liveHeldMapRef.current.set(sourceKey, { pitches, startTick, velocity });
      sustainedKeysRef.current.delete(sourceKey);
      recomputeHeldPitches();
    },
    [recomputeHeldPitches, releaseSourceKeyNow]
  );

  // Live BPM-synced Arpeggiator engine (cycles across all held keyboard/dock notes)
  useEffect(() => {
    if (!arpState.enabled) {
      arpStepRef.current = 0;
      arpDirRef.current = 1;
      return;
    }
    const beats = ARP_RATE_BEATS[arpState.rate].beats;
    const stepMs = Math.max(40, Math.round((60 / Math.max(20, project.bpm)) * beats * 1000));
    const gateSec = Math.max(0.035, (stepMs / 1000) * arpState.gate);

    const id = window.setInterval(() => {
      if (liveHeldMapRef.current.size === 0) {
        arpStepRef.current = 0;
        arpDirRef.current = 1;
        return;
      }
      const trk =
        projectRef.current.tracks.find((t) => t.id === activeTrackIdRef.current) ??
        projectRef.current.tracks[0];
      if (!trk || trk.channel === 9) return;

      const baseSet = new Set<number>();
      let vel = pianoVelocityRef.current;
      for (const entry of liveHeldMapRef.current.values()) {
        vel = entry.velocity;
        for (const p of entry.pitches) baseSet.add(p);
      }
      const sorted = Array.from(baseSet).sort((a, b) => a - b);
      if (sorted.length === 0) return;

      const seq: number[] = [];
      for (let oct = 0; oct < arpState.octaves; oct++) {
        for (const p of sorted) {
          const np = p + oct * 12;
          if (np <= 127) seq.push(np);
        }
      }
      if (seq.length === 0) return;

      let pitch = seq[0];
      if (arpState.mode === 'up') {
        pitch = seq[arpStepRef.current % seq.length];
        arpStepRef.current = (arpStepRef.current + 1) % seq.length;
      } else if (arpState.mode === 'down') {
        const idx = seq.length - 1 - (arpStepRef.current % seq.length);
        pitch = seq[Math.max(0, idx)];
        arpStepRef.current = (arpStepRef.current + 1) % seq.length;
      } else if (arpState.mode === 'updown') {
        const idx = Math.max(0, Math.min(seq.length - 1, arpStepRef.current));
        pitch = seq[idx];
        if (seq.length > 1) {
          let next = idx + arpDirRef.current;
          if (next >= seq.length) {
            arpDirRef.current = -1;
            next = seq.length - 2;
          } else if (next < 0) {
            arpDirRef.current = 1;
            next = 1;
          }
          arpStepRef.current = next;
        }
      } else {
        pitch = seq[Math.floor(Math.random() * seq.length)];
      }

      midiSynth.previewNote(
        trk.channel,
        trk.program,
        pitch,
        vel,
        gateSec,
        trk.volume,
        trk.pan,
        trk.synthPatch,
        trk.drumKit
      );
    }, stepMs);

    return () => window.clearInterval(id);
  }, [arpState.enabled, arpState.gate, arpState.mode, arpState.octaves, arpState.rate, project.bpm]);

  const triggerPianoOff = useCallback(
    (sourceKey: string) => {
      if (!liveHeldMapRef.current.has(sourceKey)) return;
      if (pianoSustainRef.current) {
        sustainedKeysRef.current.add(sourceKey);
        return;
      }
      releaseSourceKeyNow(sourceKey, true);
    },
    [releaseSourceKeyNow]
  );

  // Flush sustained keys when sustain pedal is released
  useEffect(() => {
    if (!pianoSustain && sustainedKeysRef.current.size > 0) {
      const keys = Array.from(sustainedKeysRef.current);
      sustainedKeysRef.current.clear();
      for (const k of keys) {
        releaseSourceKeyNow(k, true);
      }
    }
  }, [pianoSustain, releaseSourceKeyNow]);

  // Combined sounding + live held pitches for piano roll & dock highlighting
  const combinedActivePitches = useMemo(() => {
    if (heldPitches.size === 0) return soundingPitches;
    if (soundingPitches.size === 0) return heldPitches;
    const merged = new Set<number>(soundingPitches);
    for (const p of heldPitches) merged.add(p);
    return merged;
  }, [heldPitches, soundingPitches]);

  const handleTogglePlay = useCallback(() => {
    clearCountIn();
    if (isPlayingRef.current) {
      const cur = midiSynth.getCurrentTick();
      if (isRecordingRef.current) {
        releaseAllLiveKeys(true);
        setIsRecording(false);
      } else {
        releaseAllLiveKeys(false);
      }
      midiSynth.stop();
      setIsPlaying(false);
      playheadRef.current = cur;
      syncPlayheadDom(cur);
      setPlayheadTick(cur);
    } else {
      const barTicksNow = ticksPerBar(projectRef.current);
      const maxTickNow = projectRef.current.totalBars * barTicksNow;
      const startFrom =
        playheadRef.current >= maxTickNow - 10 ? 0 : playheadRef.current;
      playheadRef.current = startFrom;
      syncPlayheadDom(startFrom);
      setPlayheadTick(startFrom);
      setIsPlaying(true);
      midiSynth.start(
        () => projectRef.current,
        startFrom,
        () => {
          releaseAllLiveKeys(true);
          setIsRecording(false);
          setIsPlaying(false);
          playheadRef.current = 0;
          syncPlayheadDom(0);
          setPlayheadTick(0);
        }
      );
    }
  }, [clearCountIn, releaseAllLiveKeys, syncPlayheadDom]);

  const handleStop = useCallback(() => {
    clearCountIn();
    releaseAllLiveKeys(isRecordingRef.current);
    setIsRecording(false);
    midiSynth.stop();
    setIsPlaying(false);
    playheadRef.current = 0;
    syncPlayheadDom(0);
    setPlayheadTick(0);
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
    setScrollLeft(0);
  }, [clearCountIn, releaseAllLiveKeys, syncPlayheadDom]);

  const handleToggleRecord = useCallback(() => {
    if (isRecordingRef.current || countInBeat !== null) {
      clearCountIn();
      releaseAllLiveKeys(true);
      setIsRecording(false);
      const cur = midiSynth.getCurrentTick();
      midiSynth.stop();
      setIsPlaying(false);
      playheadRef.current = cur;
      syncPlayheadDom(cur);
      setPlayheadTick(cur);
      flash('ok', 'Gravação MIDI finalizada.');
      return;
    }

    setPianoModeEnabled(true);
    pushHistorySnapshot(projectRef.current);
    containerRef.current?.focus();

    const startRecordingNow = () => {
      clearCountIn();
      const barTicksNow = ticksPerBar(projectRef.current);
      const maxTickNow = projectRef.current.totalBars * barTicksNow;
      const startFrom = playheadRef.current >= maxTickNow - 10 ? 0 : playheadRef.current;
      playheadRef.current = startFrom;
      syncPlayheadDom(startFrom);
      setPlayheadTick(startFrom);
      setIsRecording(true);
      setIsPlaying(true);
      midiSynth.start(
        () => projectRef.current,
        startFrom,
        () => {
          releaseAllLiveKeys(true);
          setIsRecording(false);
          setIsPlaying(false);
          playheadRef.current = 0;
          syncPlayheadDom(0);
          setPlayheadTick(0);
        }
      );
      flash('ok', 'Gravando — toque no teclado (A–Ç) ou no piano inferior.');
    };

    if (!countInEnabled) {
      startRecordingNow();
      return;
    }

    const beatMs = Math.max(220, Math.round(60000 / Math.max(40, projectRef.current.bpm)));
    let step = 0;
    const runBeat = () => {
      if (step >= 4) {
        startRecordingNow();
        return;
      }
      setCountInBeat(4 - step);
      midiSynth.playCountInClick(step === 0);
      step++;
      countInTimerRef.current = window.setTimeout(runBeat, beatMs);
    };
    runBeat();
  }, [
    clearCountIn,
    countInBeat,
    countInEnabled,
    flash,
    pushHistorySnapshot,
    releaseAllLiveKeys,
    syncPlayheadDom,
  ]);

  const handleRewind = useCallback(() => {
    clearCountIn();
    const wasPlaying = isPlayingRef.current;
    midiSynth.stop();
    playheadRef.current = 0;
    syncPlayheadDom(0);
    setPlayheadTick(0);
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
    setScrollLeft(0);
    if (wasPlaying) {
      setIsPlaying(true);
      midiSynth.start(
        () => projectRef.current,
        0,
        () => {
          releaseAllLiveKeys(true);
          setIsRecording(false);
          setIsPlaying(false);
          playheadRef.current = 0;
          syncPlayheadDom(0);
          setPlayheadTick(0);
        }
      );
    }
  }, [clearCountIn, releaseAllLiveKeys, syncPlayheadDom]);

  // Reset transient state & release previous song snapshots before opening another project/file
  const resetTransientEditorState = useCallback(() => {
    interactionRef.current = { kind: 'none', startX: 0, startY: 0, originTick: 0, originPitch: 60 };
    clipboardRef.current = [];
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedNoteIds(new Set());
    playheadRef.current = 0;
    syncPlayheadDom(0);
    setPlayheadTick(0);
    setScrollLeft(0);
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
  }, [syncPlayheadDom]);

  // File Operations
  const handleNewProject = () => {
    handleStop();
    resetTransientEditorState();
    const fresh = createEmptyProject();
    setProject(fresh);
    setActiveTrackId(fresh.tracks[0].id);
    setDirty(false);
    flash('ok', 'Novo projeto MIDI criado.');
  };

  const handleLoadDemo = (demoId: string) => {
    const entry = DEMO_PROJECTS.find((d) => d.id === demoId);
    if (!entry) return;
    handleStop();
    resetTransientEditorState();
    const next = entry.create();
    setProject(next);
    setActiveTrackId(next.tracks[0].id);
    setDemoMenuOpen(false);
    setDirty(false);
    flash('ok', `Exemplo carregado: ${next.title}`);
  };

  const importMidiFromFile = useCallback(
    async (file: File) => {
      try {
        if (file.size > 4 * 1024 * 1024) {
          throw new Error('Arquivo maior que 4 MB.');
        }
        const buf = await file.arrayBuffer();
        const parsed = parseMidiFile(buf, file.name);
        handleStop();
        resetTransientEditorState();
        setProject(parsed);
        setActiveTrackId(parsed.tracks[0]?.id ?? '');
        setDirty(false);
        const noteCount = parsed.tracks.reduce((a, t) => a + t.notes.length, 0);
        flash(
          'ok',
          `Importado "${parsed.title}" (${parsed.tracks.length} faixa(s), ${noteCount} notas).`
        );
      } catch (err) {
        flash(
          'err',
          err instanceof Error ? err.message : 'Falha ao importar o arquivo MIDI.'
        );
      }
    },
    [flash, handleStop, resetTransientEditorState]
  );

  const handleExportMidi = () => {
    try {
      const bytes = encodeMidiFile(project);
      const buffer = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(buffer).set(bytes);
      const blob = new Blob([buffer], { type: 'audio/midi' });
      const url = URL.createObjectURL(blob);
      const safeName = (project.title || 'composicao')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/gi, '-')
        .replace(/^-|-$/g, '') || 'composicao';
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.mid`;
      a.click();
      URL.revokeObjectURL(url);
      setDirty(false);
      flash('ok', `Exportado ${safeName}.mid (${bytes.byteLength} bytes).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Erro ao exportar .mid.');
    }
  };

  // Track operations
  const handleAddTrack = (isDrum: boolean) => {
    const usedChannels = new Set(project.tracks.map((t) => t.channel));
    let ch = isDrum ? 9 : 0;
    if (!isDrum) {
      for (let i = 0; i < 16; i++) {
        if (i !== 9 && !usedChannels.has(i)) {
          ch = i;
          break;
        }
      }
    }
    const newTrack: MidiTrack = {
      id: makeMidiId('trk'),
      name: isDrum ? 'Bateria' : `Faixa ${project.tracks.length + 1}`,
      channel: ch,
      program: isDrum ? 0 : 0,
      volume: 100,
      pan: 64,
      mute: false,
      solo: false,
      color: TRACK_COLORS[project.tracks.length % TRACK_COLORS.length],
      notes: [],
    };
    commitProject((prev) => ({
      ...prev,
      tracks: [...prev.tracks, newTrack],
    }));
    setActiveTrackId(newTrack.id);
    setSelectedNoteIds(new Set());
  };

  const handleDuplicateTrack = (trkId: string) => {
    const src = project.tracks.find((t) => t.id === trkId);
    if (!src) return;
    const copy: MidiTrack = {
      ...src,
      id: makeMidiId('trk'),
      name: `${src.name} (Cópia)`,
      color: TRACK_COLORS[project.tracks.length % TRACK_COLORS.length],
      notes: src.notes.map((n) => ({ ...n, id: makeMidiId('note') })),
    };
    commitProject((prev) => ({
      ...prev,
      tracks: [...prev.tracks, copy],
    }));
    setActiveTrackId(copy.id);
  };

  const handleDeleteTrack = (trkId: string) => {
    if (project.tracks.length <= 1) {
      flash('err', 'O projeto precisa ter pelo menos uma faixa.');
      return;
    }
    commitProject((prev) => ({
      ...prev,
      tracks: prev.tracks.filter((t) => t.id !== trkId),
    }));
    if (activeTrackId === trkId) {
      const next = project.tracks.find((t) => t.id !== trkId);
      if (next) setActiveTrackId(next.id);
    }
    setSelectedNoteIds(new Set());
  };

  const updateTrack = (
    trkId: string,
    patch: Partial<Omit<MidiTrack, 'id' | 'notes'>>,
    recordHistory = false
  ) => {
    commitProject(
      (prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => (t.id === trkId ? { ...t, ...patch } : t)),
      }),
      recordHistory
    );
  };

  // Musical Editing Transforms (apply to selection or full active track)
  const mutateActiveNotes = useCallback(
    (fn: (notes: MidiNote[], selected: Set<string>) => MidiNote[]) => {
      if (!activeTrack) return;
      commitProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === activeTrack.id
            ? {
                ...t,
                notes: fn(t.notes, selectedIdsRef.current).sort(
                  (a, b) => a.startTick - b.startTick || a.pitch - b.pitch
                ),
              }
            : t
        ),
      }));
    },
    [activeTrack, commitProject]
  );

  const handleQuantize = () => {
    if (snapTicks <= 1) {
      flash('err', 'Escolha uma grade fixa (ex.: 1/8 ou 1/16) para quantizar.');
      return;
    }
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      return notes.map((n) =>
        all || sel.has(n.id)
          ? {
              ...n,
              startTick: snapValue(n.startTick),
              durationTicks: Math.max(snapTicks, Math.round(n.durationTicks / snapTicks) * snapTicks),
            }
          : n
      );
    });
    flash('ok', `Notas quantizadas na grade ${SNAP_OPTIONS[snapIndex].label}.`);
  };

  const handleTranspose = (semitones: number) => {
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      return notes.map((n) =>
        all || sel.has(n.id)
          ? { ...n, pitch: clampMidiByte(n.pitch + semitones, MIN_PITCH, MAX_PITCH) }
          : n
      );
    });
  };

  const handleHumanize = () => {
    if (!activeTrack || activeTrack.notes.length === 0) return;
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      const timingJitter = Math.max(8, Math.round(project.ppq / 28));
      return notes.map((n) => {
        if (!all && !sel.has(n.id)) return n;
        const dt = Math.round((Math.random() * 2 - 1) * timingJitter);
        const dv = Math.round((Math.random() * 2 - 1) * 11);
        return {
          ...n,
          startTick: Math.max(0, n.startTick + dt),
          velocity: clampMidiByte(n.velocity + dv, 18, 127),
        };
      });
    });
    setToolsMenuOpen(false);
    flash('ok', 'Variação natural aplicada às notas.');
  };

  const handleLegato = () => {
    if (!activeTrack || activeTrack.notes.length === 0) return;
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      const sorted = [...notes].sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch);
      const nextMap = new Map<string, number>();
      const targets = sorted.filter((n) => all || sel.has(n.id));
      for (let i = 0; i < targets.length; i++) {
        const cur = targets[i];
        const next = targets.find((t) => t.startTick > cur.startTick + 10);
        if (next) {
          nextMap.set(cur.id, Math.max(30, next.startTick - cur.startTick - 4));
        }
      }
      return notes.map((n) => (nextMap.has(n.id) ? { ...n, durationTicks: nextMap.get(n.id)! } : n));
    });
    setToolsMenuOpen(false);
    flash('ok', 'Notas conectadas (Legato).');
  };

  const handleStaccato = () => {
    if (!activeTrack || activeTrack.notes.length === 0) return;
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      return notes.map((n) =>
        all || sel.has(n.id)
          ? { ...n, durationTicks: Math.max(30, Math.round(n.durationTicks * 0.5)) }
          : n
      );
    });
    setToolsMenuOpen(false);
    flash('ok', 'Duração reduzida em 50% (Staccato).');
  };

  const handleVelocityPreset = (mode: 'pp' | 'mf' | 'ff' | 'crescendo') => {
    if (!activeTrack || activeTrack.notes.length === 0) return;
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      const targets = notes
        .filter((n) => all || sel.has(n.id))
        .sort((a, b) => a.startTick - b.startTick);
      if (mode === 'crescendo') {
        const map = new Map<string, number>();
        targets.forEach((n, idx) => {
          const frac = targets.length > 1 ? idx / (targets.length - 1) : 1;
          map.set(n.id, clampMidiByte(Math.round(42 + frac * 80), 1, 127));
        });
        return notes.map((n) => (map.has(n.id) ? { ...n, velocity: map.get(n.id)! } : n));
      }
      const fixed = mode === 'pp' ? 48 : mode === 'mf' ? 88 : 118;
      return notes.map((n) => (all || sel.has(n.id) ? { ...n, velocity: fixed } : n));
    });
    setToolsMenuOpen(false);
    flash(
      'ok',
      mode === 'crescendo'
        ? 'Crescendo aplicado (42 → 122).'
        : `Dinâmica definida para ${mode.toUpperCase()}.`
    );
  };

  const handleDuplicatePhrase = () => {
    if (!activeTrack || activeTrack.notes.length === 0) return;
    const bt = ticksPerBar(project);
    const maxEnd = Math.max(...activeTrack.notes.map((n) => n.startTick + n.durationTicks));
    const phraseBars = Math.max(1, Math.ceil(maxEnd / bt));
    const offset = phraseBars * bt;
    const newNotes = activeTrack.notes.map((n) => ({
      ...n,
      id: makeMidiId('note'),
      startTick: n.startTick + offset,
    }));
    const neededBars = Math.min(256, Math.max(project.totalBars, phraseBars * 2));
    commitProject((prev) => ({
      ...prev,
      totalBars: neededBars,
      tracks: prev.tracks.map((t) =>
        t.id === activeTrack.id ? { ...t, notes: [...t.notes, ...newNotes] } : t
      ),
    }));
    setSelectedNoteIds(new Set(newNotes.map((n) => n.id)));
    setToolsMenuOpen(false);
    flash('ok', `Frase duplicada (+${phraseBars} compasso(s)).`);
  };

  // Soundtrap-inspired MIDI transforms
  const handleSplitNote = useCallback(
    (noteId: string, splitTickRaw: number) => {
      if (!activeTrack) return;
      const target = activeTrack.notes.find((n) => n.id === noteId);
      if (!target) return;
      const snapped = snapValue(splitTickRaw);
      const cutTick =
        snapped > target.startTick + 20 && snapped < target.startTick + target.durationTicks - 20
          ? snapped
          : Math.round(splitTickRaw);
      if (cutTick <= target.startTick + 20 || cutTick >= target.startTick + target.durationTicks - 20) {
        flash('err', 'Clique mais para o meio da nota para dividi-la.');
        return;
      }
      const left: MidiNote = {
        ...target,
        durationTicks: cutTick - target.startTick,
      };
      const right: MidiNote = {
        ...target,
        id: makeMidiId('note'),
        startTick: cutTick,
        durationTicks: target.startTick + target.durationTicks - cutTick,
      };
      mutateActiveNotes((notes) => notes.flatMap((n) => (n.id === noteId ? [left, right] : [n])));
      setSelectedNoteIds(new Set([left.id, right.id]));
      flash('ok', 'Nota dividida em duas.');
    },
    [activeTrack, flash, mutateActiveNotes, snapValue]
  );

  const handleMakeMonophonic = () => {
    if (!activeTrack || activeTrack.notes.length < 2) return;
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      const targets = notes
        .filter((n) => all || sel.has(n.id))
        .sort((a, b) => a.startTick - b.startTick || b.pitch - a.pitch);
      const trimMap = new Map<string, number>();
      for (let i = 0; i < targets.length - 1; i++) {
        const cur = targets[i];
        const next = targets[i + 1];
        if (next.startTick > cur.startTick && cur.startTick + cur.durationTicks > next.startTick) {
          trimMap.set(cur.id, Math.max(30, next.startTick - cur.startTick - 2));
        }
      }
      return notes.map((n) => (trimMap.has(n.id) ? { ...n, durationTicks: trimMap.get(n.id)! } : n));
    });
    setToolsMenuOpen(false);
    flash('ok', 'Sobreposições removidas (Monofônico).');
  };

  const handleApplySwing = () => {
    if (!activeTrack || activeTrack.notes.length === 0) return;
    const grid = snapTicks > 1 && snapTicks <= project.ppq ? snapTicks : Math.round(project.ppq / 4);
    const shift = Math.round(grid * 0.25);
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      return notes.map((n) => {
        if (!all && !sel.has(n.id)) return n;
        const idx = Math.round(n.startTick / grid);
        if (idx % 2 === 1) {
          return { ...n, startTick: n.startTick + shift };
        }
        return n;
      });
    });
    setToolsMenuOpen(false);
    flash('ok', 'Swing (+25%) aplicado aos contratempos.');
  };

  const handleArpeggiate = () => {
    if (!activeTrack || activeTrack.notes.length < 2) return;
    const step = snapTicks > 1 ? snapTicks : Math.round(project.ppq / 4);
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      const targets = notes
        .filter((n) => all || sel.has(n.id))
        .sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch);
      const updated = new Map<string, MidiNote>();
      let i = 0;
      while (i < targets.length) {
        const baseTick = targets[i].startTick;
        const group: MidiNote[] = [targets[i]];
        let j = i + 1;
        while (j < targets.length && Math.abs(targets[j].startTick - baseTick) <= 15) {
          group.push(targets[j]);
          j++;
        }
        if (group.length > 1) {
          group.sort((a, b) => a.pitch - b.pitch);
          group.forEach((n, idx) => {
            updated.set(n.id, {
              ...n,
              startTick: baseTick + idx * step,
              durationTicks: Math.max(30, step - 6),
            });
          });
        }
        i = j;
      }
      return notes.map((n) => updated.get(n.id) ?? n);
    });
    setToolsMenuOpen(false);
    flash('ok', 'Acordes arpejados (ascendente).');
  };

  const handleStretchTime = (factor: 2 | 0.5) => {
    if (!activeTrack || activeTrack.notes.length === 0) return;
    const all = selectedNoteIds.size === 0;
    const targets = activeTrack.notes.filter((n) => all || selectedNoteIds.has(n.id));
    if (targets.length === 0) return;
    const anchor = Math.min(...targets.map((n) => n.startTick));
    const bt = ticksPerBar(project);
    let maxEnd = 0;
    const mapped = activeTrack.notes.map((n) => {
      if (!all && !selectedNoteIds.has(n.id)) {
        maxEnd = Math.max(maxEnd, n.startTick + n.durationTicks);
        return n;
      }
      const nextStart = Math.max(0, Math.round(anchor + (n.startTick - anchor) * factor));
      const nextDur = Math.max(30, Math.round(n.durationTicks * factor));
      maxEnd = Math.max(maxEnd, nextStart + nextDur);
      return { ...n, startTick: nextStart, durationTicks: nextDur };
    });
    const neededBars = Math.min(256, Math.max(project.totalBars, Math.ceil(maxEnd / bt)));
    commitProject((prev) => ({
      ...prev,
      totalBars: neededBars,
      tracks: prev.tracks.map((t) => (t.id === activeTrack.id ? { ...t, notes: mapped } : t)),
    }));
    setToolsMenuOpen(false);
    flash('ok', factor === 2 ? 'Tempo dobrado (×2).' : 'Tempo reduzido pela metade (÷2).');
  };

  const handleReverseTiming = () => {
    if (!activeTrack || activeTrack.notes.length < 2) return;
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      const targets = notes.filter((n) => all || sel.has(n.id));
      if (targets.length < 2) return notes;
      const minStart = Math.min(...targets.map((n) => n.startTick));
      const maxEnd = Math.max(...targets.map((n) => n.startTick + n.durationTicks));
      const map = new Map<string, number>();
      for (const n of targets) {
        map.set(n.id, Math.max(0, maxEnd - (n.startTick + n.durationTicks) + minStart));
      }
      return notes.map((n) => (map.has(n.id) ? { ...n, startTick: map.get(n.id)! } : n));
    });
    setToolsMenuOpen(false);
    flash('ok', 'Sequência revertida no tempo.');
  };

  const handleInvertPitch = () => {
    if (!activeTrack || activeTrack.notes.length === 0) return;
    mutateActiveNotes((notes, sel) => {
      const all = sel.size === 0;
      const targets = notes.filter((n) => all || sel.has(n.id));
      if (targets.length === 0) return notes;
      const minP = Math.min(...targets.map((n) => n.pitch));
      const maxP = Math.max(...targets.map((n) => n.pitch));
      const sum = minP + maxP;
      return notes.map((n) =>
        all || sel.has(n.id)
          ? { ...n, pitch: clampMidiByte(sum - n.pitch, MIN_PITCH, MAX_PITCH) }
          : n
      );
    });
    setToolsMenuOpen(false);
    flash('ok', 'Alturas invertidas (espelho melódico).');
  };

  const handleFitZoom = () => {
    const bt = ticksPerBar(project);
    const totalBeatsNow = Math.max(4, (project.totalBars * bt) / Math.max(1, project.ppq));
    const avail = Math.max(420, (scrollRef.current?.clientWidth ?? 960) - KEY_WIDTH - 24);
    const nextZoom = Math.max(14, Math.min(180, Math.floor(avail / totalBeatsNow)));
    setZoomPxPerBeat(nextZoom);
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
    setScrollLeft(0);
  };

  const handleUnmuteAll = () => {
    commitProject(
      (prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => ({ ...t, mute: false, solo: false })),
      }),
      false
    );
  };

  const handleClearTrack = () => {
    if (!activeTrack || activeTrack.notes.length === 0) return;
    mutateActiveNotes(() => []);
    setSelectedNoteIds(new Set());
    flash('ok', `Notas de "${activeTrack.name}" limpas.`);
  };

  const handleDeleteSelectedNotes = useCallback(() => {
    if (!activeTrack || selectedIdsRef.current.size === 0) return;
    const toRemove = new Set(selectedIdsRef.current);
    mutateActiveNotes((notes) => notes.filter((n) => !toRemove.has(n.id)));
    setSelectedNoteIds(new Set());
  }, [activeTrack, mutateActiveNotes]);

  const handleCopyNotes = useCallback(() => {
    if (!activeTrack || selectedIdsRef.current.size === 0) return;
    const copied = activeTrack.notes
      .filter((n) => selectedIdsRef.current.has(n.id))
      .map((n) => ({ ...n }));
    clipboardRef.current = copied;
    flash('ok', `${copied.length} nota(s) copiada(s).`);
  }, [activeTrack, flash]);

  const handlePasteNotes = useCallback(() => {
    if (!activeTrack || clipboardRef.current.length === 0) return;
    const minTick = Math.min(...clipboardRef.current.map((n) => n.startTick));
    const targetTick = snapValue(playheadRef.current);
    const newNotes = clipboardRef.current.map((n) => ({
      ...n,
      id: makeMidiId('note'),
      startTick: Math.max(0, targetTick + (n.startTick - minTick)),
    }));
    mutateActiveNotes((notes) => [...notes, ...newNotes]);
    setSelectedNoteIds(new Set(newNotes.map((n) => n.id)));
    flash('ok', `${newNotes.length} nota(s) colada(s) no cursor.`);
  }, [activeTrack, flash, mutateActiveNotes, snapValue]);

  const handleSelectAllNotes = useCallback(() => {
    if (!activeTrack) return;
    setSelectedNoteIds(new Set(activeTrack.notes.map((n) => n.id)));
  }, [activeTrack]);

  // Keyboard shortcuts + live QWERTY piano playing when pianoModeEnabled is ON
  useEffect(() => {
    const isEditable = (target: HTMLElement | null) =>
      Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target as HTMLElement | null)) return;
      if (
        !containerRef.current ||
        (!containerRef.current.contains(document.activeElement) &&
          document.activeElement !== document.body)
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) handleTogglePlay();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'a') {
        e.preventDefault();
        handleSelectAllNotes();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'c') {
        e.preventDefault();
        handleCopyNotes();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'v') {
        e.preventDefault();
        handlePasteNotes();
        return;
      }
      if (key === 'delete' || key === 'backspace') {
        e.preventDefault();
        handleDeleteSelectedNotes();
        return;
      }

      // Live computer-keyboard piano mode (uses e.code for ABNT2 & US compatibility)
      if (pianoModeEnabled && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.code === 'KeyZ') {
          e.preventDefault();
          if (!e.repeat) setPianoOctave((o) => Math.max(1, o - 1));
          return;
        }
        if (e.code === 'KeyX') {
          e.preventDefault();
          if (!e.repeat) setPianoOctave((o) => Math.min(6, o + 1));
          return;
        }
        if (e.code === 'KeyC') {
          e.preventDefault();
          if (!e.repeat) setPianoVelocity((v) => Math.max(20, v - 16));
          return;
        }
        if (e.code === 'KeyV') {
          e.preventDefault();
          if (!e.repeat) setPianoVelocity((v) => Math.min(127, v + 16));
          return;
        }
        const offset = PIANO_CODE_TO_OFFSET.get(e.code);
        if (offset !== undefined) {
          e.preventDefault();
          if (!e.repeat) {
            const pitch = (pianoOctaveRef.current + 1) * 12 + offset;
            triggerPianoOn(Math.min(127, pitch), e.code);
          }
          return;
        }
      }

      // Single-letter tool shortcuts only when QWERTY piano is closed
      if (!pianoModeEnabled && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (key === 'b' || key === 'd') setTool('pencil');
        else if (key === 'v') setTool('select');
        else if (key === 'e') setTool('eraser');
        else if (key === 's') setTool('split');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (PIANO_CODE_TO_OFFSET.has(e.code)) {
        triggerPianoOff(e.code);
      }
    };

    const onBlur = () => {
      releaseAllLiveKeys(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    handleCopyNotes,
    handleDeleteSelectedNotes,
    handlePasteNotes,
    handleRedo,
    handleSelectAllNotes,
    handleTogglePlay,
    handleUndo,
    pianoModeEnabled,
    releaseAllLiveKeys,
    triggerPianoOff,
    triggerPianoOn,
  ]);

  // Helper: coordinates <-> (tick, pitch)
  const xToTick = useCallback(
    (x: number) => Math.max(0, (x / zoomPxPerBeat) * project.ppq),
    [zoomPxPerBeat, project.ppq]
  );
  const tickToX = useCallback(
    (tick: number) => (tick / Math.max(1, project.ppq)) * zoomPxPerBeat,
    [zoomPxPerBeat, project.ppq]
  );
  const yToPitch = useCallback(
    (y: number) => Math.max(MIN_PITCH, Math.min(MAX_PITCH, MAX_PITCH - Math.floor(y / ROW_HEIGHT))),
    []
  );
  const pitchToY = useCallback((pitch: number) => (MAX_PITCH - pitch) * ROW_HEIGHT, []);

  // ---------------------------------------------------------------------------
  // Canvas Drawing: Virtualized Ruler, Piano Roll Grid + Notes, Velocity Lane
  // (Rendered strictly at viewport width & culled horizontally; playhead is a
  // separate GPU-composited overlay div so playback never triggers redraws.)
  // ---------------------------------------------------------------------------
  const drawRuler = useCallback(() => {
    const canvas = rulerCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.max(1, Math.round(drawWidth * dpr));
    const targetH = Math.max(1, Math.round(RULER_HEIGHT * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, -viewLeft * dpr, 0);

    const viewRight = viewLeft + drawWidth;
    const isDark = document.documentElement.classList.contains('dark');
    ctx.fillStyle = isDark ? '#0f172a' : '#f1f5f9';
    ctx.fillRect(viewLeft, 0, drawWidth, RULER_HEIGHT);

    // Loop highlight region
    if (project.loopEnabled && project.loopEndBar > project.loopStartBar) {
      const lx1 = Math.max(viewLeft, tickToX(project.loopStartBar * barTicks));
      const lx2 = Math.min(viewRight, tickToX(project.loopEndBar * barTicks));
      if (lx2 > lx1) {
        ctx.fillStyle = isDark ? 'rgba(56, 189, 248, 0.22)' : 'rgba(2, 132, 199, 0.18)';
        ctx.fillRect(lx1, 0, lx2 - lx1, RULER_HEIGHT);
        ctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
        ctx.fillRect(lx1, 0, lx2 - lx1, 3);
      }
    }

    const beatsPerBar = project.timeSigNum * (4 / Math.max(1, project.timeSigDenom));
    const startBar = Math.max(0, Math.floor(xToTick(viewLeft) / barTicks) - 1);
    const endBar = Math.min(project.totalBars, Math.ceil(xToTick(viewRight) / barTicks) + 1);
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';

    for (let bar = startBar; bar <= endBar; bar++) {
      const x = tickToX(bar * barTicks);
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.45)' : 'rgba(71, 85, 105, 0.45)';
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, RULER_HEIGHT);
      ctx.stroke();
      if (bar < project.totalBars) {
        ctx.fillStyle = isDark ? '#cbd5e1' : '#334155';
        ctx.fillText(`${bar + 1}`, x + 5, RULER_HEIGHT / 2 + 1);

        // Beat ticks
        for (let b = 1; b < Math.floor(beatsPerBar); b++) {
          const bx = tickToX(bar * barTicks + b * project.ppq);
          if (bx < viewLeft - 4 || bx > viewRight + 4) continue;
          ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.2)' : 'rgba(100, 116, 139, 0.25)';
          ctx.beginPath();
          ctx.moveTo(bx + 0.5, RULER_HEIGHT - 8);
          ctx.lineTo(bx + 0.5, RULER_HEIGHT);
          ctx.stroke();
        }
      }
    }

    // Bottom hairline
    ctx.strokeStyle = isDark ? '#1e293b' : '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(viewLeft, RULER_HEIGHT - 0.5);
    ctx.lineTo(viewRight, RULER_HEIGHT - 0.5);
    ctx.stroke();
  }, [barTicks, drawWidth, project, tickToX, viewLeft, xToTick]);

  const drawGrid = useCallback(() => {
    const canvas = gridCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.max(1, Math.round(drawWidth * dpr));
    const targetH = Math.max(1, Math.round(canvasHeight * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, -viewLeft * dpr, 0);

    const viewRight = viewLeft + drawWidth;
    const isDark = document.documentElement.classList.contains('dark');
    const isDrumTrack = activeTrack?.channel === 9;

    // 1. Horizontal pitch lanes
    for (let pitch = MIN_PITCH; pitch <= MAX_PITCH; pitch++) {
      const y = pitchToY(pitch);
      const black = isBlackKey(pitch);
      const inScale = scalePitchSet.has(pitch % 12);
      const isRoot = !isDrumTrack && scaleKey !== 'chromatic' && pitch % 12 === scaleRoot;
      const isC = pitch % 12 === 0;

      if (isDrumTrack) {
        const hasDrumName = Boolean(GM_DRUM_MAP[pitch]);
        ctx.fillStyle = hasDrumName
          ? isDark
            ? '#0f172a'
            : '#f8fafc'
          : isDark
            ? '#090e1a'
            : '#eef2f6';
      } else if (isRoot) {
        ctx.fillStyle = isDark ? 'rgba(56, 189, 248, 0.11)' : 'rgba(2, 132, 199, 0.1)';
      } else if (scaleKey !== 'chromatic' && inScale) {
        ctx.fillStyle = isDark
          ? black
            ? '#0d1526'
            : '#131d31'
          : black
            ? '#f1f5f9'
            : '#ffffff';
      } else if (black) {
        ctx.fillStyle = isDark ? '#090e1a' : '#e8edf3';
      } else {
        ctx.fillStyle = isDark ? '#0e1628' : '#f8fafc';
      }
      ctx.fillRect(viewLeft, y, drawWidth, ROW_HEIGHT);

      // Row divider
      ctx.strokeStyle = isC
        ? isDark
          ? 'rgba(148, 163, 184, 0.3)'
          : 'rgba(71, 85, 105, 0.28)'
        : isDark
          ? 'rgba(148, 163, 184, 0.08)'
          : 'rgba(148, 163, 184, 0.22)';
      ctx.beginPath();
      ctx.moveTo(viewLeft, y + ROW_HEIGHT - 0.5);
      ctx.lineTo(viewRight, y + ROW_HEIGHT - 0.5);
      ctx.stroke();
    }

    // 2. Vertical time grid lines (culled to visible horizontal range)
    const minVisibleTick = Math.max(0, xToTick(viewLeft));
    const maxVisibleTick = Math.min(totalTicks, xToTick(viewRight));
    const subStepTicks =
      snapTicks > 1 ? snapTicks : Math.round(project.ppq / 4);
    const showSubdivisions = tickToX(subStepTicks) >= 12;

    if (showSubdivisions) {
      const startSub = Math.floor(minVisibleTick / subStepTicks) * subStepTicks;
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(100, 116, 139, 0.12)';
      ctx.beginPath();
      for (let t = startSub; t <= maxVisibleTick; t += subStepTicks) {
        const x = Math.round(tickToX(t)) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvasHeight);
      }
      ctx.stroke();
    }

    // Beat lines
    const startBeat = Math.floor(minVisibleTick / project.ppq) * project.ppq;
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.22)';
    ctx.beginPath();
    for (let t = startBeat; t <= maxVisibleTick; t += project.ppq) {
      const x = Math.round(tickToX(t)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvasHeight);
    }
    ctx.stroke();

    // Bar lines
    const startBar = Math.max(0, Math.floor(minVisibleTick / barTicks));
    const endBar = Math.min(project.totalBars, Math.ceil(maxVisibleTick / barTicks));
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.36)' : 'rgba(51, 65, 85, 0.35)';
    ctx.beginPath();
    for (let bar = startBar; bar <= endBar; bar++) {
      const x = Math.round(tickToX(bar * barTicks)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvasHeight);
    }
    ctx.stroke();

    // Dim outside loop region
    if (project.loopEnabled && project.loopEndBar > project.loopStartBar) {
      const lx1 = tickToX(project.loopStartBar * barTicks);
      const lx2 = tickToX(project.loopEndBar * barTicks);
      ctx.fillStyle = isDark ? 'rgba(2, 6, 23, 0.35)' : 'rgba(148, 163, 184, 0.18)';
      if (lx1 > viewLeft) ctx.fillRect(viewLeft, 0, Math.min(viewRight, lx1) - viewLeft, canvasHeight);
      if (lx2 < viewRight) {
        const rxStart = Math.max(viewLeft, lx2);
        ctx.fillRect(rxStart, 0, viewRight - rxStart, canvasHeight);
      }
    }

    // 3. Ghost notes from other visible tracks (culled horizontally)
    if (showGhostNotes) {
      for (const trk of project.tracks) {
        if (trk.id === activeTrack?.id || trk.mute) continue;
        ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(100, 116, 139, 0.22)';
        for (const n of trk.notes) {
          if (n.pitch < MIN_PITCH || n.pitch > MAX_PITCH) continue;
          const x = tickToX(n.startTick);
          if (x > viewRight + 4) continue;
          const w = Math.max(4, tickToX(n.durationTicks) - 1);
          if (x + w < viewLeft - 4) continue;
          const y = pitchToY(n.pitch) + 2;
          ctx.fillRect(x, y, w, ROW_HEIGHT - 4);
        }
      }
    }

    // 4. Active track notes (culled horizontally)
    if (activeTrack) {
      ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
      ctx.textBaseline = 'middle';

      for (const n of activeTrack.notes) {
        if (n.pitch < MIN_PITCH || n.pitch > MAX_PITCH) continue;
        const x = tickToX(n.startTick);
        if (x > viewRight + 8) continue;
        const w = Math.max(6, tickToX(n.durationTicks) - 1);
        if (x + w < viewLeft - 8) continue;
        const y = pitchToY(n.pitch) + 1;
        const h = ROW_HEIGHT - 2;
        const isSel = selectedNoteIds.has(n.id);
        const alpha = 0.48 + (n.velocity / 127) * 0.52;

        ctx.save();
        ctx.globalAlpha = isSel ? 1 : alpha;
        ctx.fillStyle = activeTrack.color;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 3);
        ctx.fill();

        // Velocity brightness bar along bottom
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(x + 1, y + h - 3, Math.max(0, w - 2), 2);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(x + 1, y + h - 3, Math.max(0, (w - 2) * (n.velocity / 127)), 2);

        ctx.globalAlpha = 1;
        ctx.lineWidth = isSel ? 1.8 : 1;
        ctx.strokeStyle = isSel ? '#ffffff' : 'rgba(15, 23, 42, 0.55)';
        ctx.beginPath();
        ctx.roundRect(x + 0.5, y + 0.5, Math.max(1, w - 1), h - 1, 3);
        ctx.stroke();

        // Label inside wider notes
        if (w >= 30) {
          const label = isDrumTrack
            ? (GM_DRUM_MAP[n.pitch] || midiPitchToName(n.pitch)).slice(0, 10)
            : midiPitchToName(n.pitch);
          ctx.fillStyle = '#0f172a';
          ctx.save();
          ctx.beginPath();
          ctx.rect(x + 3, y, w - 8, h);
          ctx.clip();
          ctx.fillText(label, x + 4, y + h / 2 - 0.5);
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // 5. Marquee selection box
    const inter = interactionRef.current;
    if (
      inter.kind === 'marquee' &&
      inter.currentX !== undefined &&
      inter.currentY !== undefined
    ) {
      const rx = Math.min(inter.startX, inter.currentX);
      const ry = Math.min(inter.startY, inter.currentY);
      const rw = Math.abs(inter.currentX - inter.startX);
      const rh = Math.abs(inter.currentY - inter.startY);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw, rh);
    }
  }, [
    activeTrack,
    barTicks,
    canvasHeight,
    drawWidth,
    pitchToY,
    project,
    scaleKey,
    scalePitchSet,
    scaleRoot,
    selectedNoteIds,
    showGhostNotes,
    snapTicks,
    tickToX,
    totalTicks,
    viewLeft,
    xToTick,
  ]);

  const drawVelocity = useCallback(() => {
    const canvas = velCanvasRef.current;
    if (!canvas || !bottomOpen || bottomTab !== 'velocity') return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.max(1, Math.round(drawWidth * dpr));
    const targetH = Math.max(1, Math.round(VEL_HEIGHT * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, -viewLeft * dpr, 0);

    const viewRight = viewLeft + drawWidth;
    const isDark = document.documentElement.classList.contains('dark');
    ctx.fillStyle = isDark ? '#0b1220' : '#f8fafc';
    ctx.fillRect(viewLeft, 0, drawWidth, VEL_HEIGHT);

    // Horizontal reference lines (25%, 50%, 75%)
    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.1)' : 'rgba(100,116,139,0.18)';
    for (const frac of [0.25, 0.5, 0.75]) {
      const y = Math.round(VEL_HEIGHT * frac) + 0.5;
      ctx.beginPath();
      ctx.moveTo(viewLeft, y);
      ctx.lineTo(viewRight, y);
      ctx.stroke();
    }

    // Bar lines
    const startBar = Math.max(0, Math.floor(xToTick(viewLeft) / barTicks));
    const endBar = Math.min(project.totalBars, Math.ceil(xToTick(viewRight) / barTicks));
    ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.22)' : 'rgba(100,116,139,0.25)';
    for (let bar = startBar; bar <= endBar; bar++) {
      const x = Math.round(tickToX(bar * barTicks)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VEL_HEIGHT);
      ctx.stroke();
    }

    if (activeTrack) {
      for (const n of activeTrack.notes) {
        const x = tickToX(n.startTick);
        if (x < viewLeft - 12 || x > viewRight + 12) continue;
        const barH = Math.max(4, (n.velocity / 127) * (VEL_HEIGHT - 10));
        const y = VEL_HEIGHT - barH;
        const isSel = selectedNoteIds.has(n.id);
        ctx.fillStyle = isSel ? '#ffffff' : activeTrack.color;
        ctx.fillRect(x - 1, y, 7, barH);
        ctx.strokeStyle = isSel ? activeTrack.color : 'rgba(15,23,42,0.5)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x - 1, y, 7, barH);
      }
    }
  }, [
    activeTrack,
    barTicks,
    bottomOpen,
    bottomTab,
    drawWidth,
    project.totalBars,
    selectedNoteIds,
    tickToX,
    viewLeft,
    xToTick,
  ]);

  useEffect(() => {
    drawRuler();
    drawGrid();
    drawVelocity();
  }, [drawRuler, drawGrid, drawVelocity]);

  // Helper: map clientX to absolute musical X inside the scrolled piano roll
  const clientXToTimelineX = (clientX: number, fallbackEl: HTMLElement): number => {
    const scroller = scrollRef.current;
    if (scroller) {
      return Math.max(0, clientX - scroller.getBoundingClientRect().left - KEY_WIDTH + scroller.scrollLeft);
    }
    return Math.max(0, clientX - fallbackEl.getBoundingClientRect().left + viewLeft);
  };

  // ---------------------------------------------------------------------------
  // Piano Roll Pointer Handlers
  // ---------------------------------------------------------------------------
  const findNoteAt = (x: number, y: number): { note: MidiNote; nearRightEdge: boolean } | null => {
    if (!activeTrack) return null;
    for (let i = activeTrack.notes.length - 1; i >= 0; i--) {
      const n = activeTrack.notes[i];
      if (n.pitch < MIN_PITCH || n.pitch > MAX_PITCH) continue;
      const nx = tickToX(n.startTick);
      const nw = Math.max(8, tickToX(n.durationTicks) - 1);
      const ny = pitchToY(n.pitch) + 1;
      const nh = ROW_HEIGHT - 2;
      if (x >= nx && x <= nx + nw && y >= ny && y <= ny + nh) {
        return { note: n, nearRightEdge: x >= nx + nw - 7 };
      }
    }
    return null;
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const x = clientXToTimelineX(e.clientX, e.currentTarget);
    const tick = Math.min(totalTicks, snapValue(xToTick(x)));
    interactionRef.current = { kind: 'scrub', startX: x, startY: 0, originTick: tick, originPitch: 60 };
    playheadRef.current = tick;
    syncPlayheadDom(tick);
    setPlayheadTick(tick);
    if (isPlayingRef.current) {
      midiSynth.start(
        () => projectRef.current,
        tick,
        () => {
          setIsPlaying(false);
          playheadRef.current = 0;
          syncPlayheadDom(0);
          setPlayheadTick(0);
        }
      );
    }
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (interactionRef.current.kind !== 'scrub') return;
    const x = clientXToTimelineX(e.clientX, e.currentTarget);
    const tick = Math.min(totalTicks, snapValue(xToTick(x)));
    playheadRef.current = tick;
    syncPlayheadDom(tick);
    setPlayheadTick(tick);
  };

  const handleRulerPointerUp = () => {
    if (interactionRef.current.kind === 'scrub') {
      if (isPlayingRef.current) {
        midiSynth.start(
          () => projectRef.current,
          playheadRef.current,
          () => {
            setIsPlaying(false);
            playheadRef.current = 0;
            syncPlayheadDom(0);
            setPlayheadTick(0);
          }
        );
      }
      interactionRef.current = { kind: 'none', startX: 0, startY: 0, originTick: 0, originPitch: 60 };
    }
  };

  const handleGridPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeTrack) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = clientXToTimelineX(e.clientX, e.currentTarget);
    const y = e.clientY - rect.top;
    const pitch = yToPitch(y);
    const tick = xToTick(x);
    const hit = findNoteAt(x, y);

    // Right click always deletes note under cursor
    if (e.button === 2) {
      if (hit) {
        mutateActiveNotes((notes) => notes.filter((n) => n.id !== hit.note.id));
        setSelectedNoteIds((prev) => {
          const next = new Set(prev);
          next.delete(hit.note.id);
          return next;
        });
      }
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    // Eraser tool
    if (tool === 'eraser') {
      const before = cloneProject(projectRef.current);
      interactionRef.current = {
        kind: 'erase',
        startX: x,
        startY: y,
        originTick: tick,
        originPitch: pitch,
        beforeSnapshot: before,
        moved: false,
      };
      if (hit) {
        interactionRef.current.moved = true;
        setProject((prev) => ({
          ...prev,
          tracks: prev.tracks.map((t) =>
            t.id === activeTrack.id
              ? { ...t, notes: t.notes.filter((n) => n.id !== hit.note.id) }
              : t
          ),
        }));
        setDirty(true);
      }
      return;
    }

    // Split tool (Tesoura) or Alt+click on an existing note
    if (hit && (tool === 'split' || e.altKey)) {
      handleSplitNote(hit.note.id, tick);
      return;
    }

    // Clicked an existing note
    if (hit) {
      const before = cloneProject(projectRef.current);
      let nextSelection = new Set(selectedNoteIds);
      if (e.shiftKey) {
        if (nextSelection.has(hit.note.id)) nextSelection.delete(hit.note.id);
        else nextSelection.add(hit.note.id);
      } else if (!nextSelection.has(hit.note.id)) {
        nextSelection = new Set([hit.note.id]);
      }
      setSelectedNoteIds(nextSelection);

      midiSynth.previewNote(
        activeTrack.channel,
        activeTrack.program,
        hit.note.pitch,
        hit.note.velocity,
        0.22,
        activeTrack.volume,
        activeTrack.pan,
        activeTrack.synthPatch,
        activeTrack.drumKit
      );

      const initialNotes = new Map<string, MidiNote>();
      for (const n of activeTrack.notes) {
        if (nextSelection.has(n.id)) initialNotes.set(n.id, { ...n });
      }

      interactionRef.current = {
        kind: hit.nearRightEdge ? 'resize' : 'move',
        startX: x,
        startY: y,
        originTick: tick,
        originPitch: pitch,
        noteId: hit.note.id,
        initialNotes,
        beforeSnapshot: before,
        lastAuditionPitch: hit.note.pitch,
        moved: false,
      };
      return;
    }

    // Empty grid click
    if (tool === 'select' || tool === 'split') {
      if (!e.shiftKey) setSelectedNoteIds(new Set());
      if (tool === 'select') {
        interactionRef.current = {
          kind: 'marquee',
          startX: x,
          startY: y,
          currentX: x,
          currentY: y,
          originTick: tick,
          originPitch: pitch,
        };
      }
      return;
    }

    // Pencil: create new note (or full auto-chord when chordMode !== 'single')
    const snappedStart = snapValue(tick);
    const defaultDur = Math.max(snapTicks > 1 ? snapTicks : Math.round(project.ppq / 2), Math.round(project.ppq / 8));
    const intervals =
      activeTrack.channel === 9 || chordMode === 'single' ? [0] : CHORD_DEFS[chordMode].intervals;
    const pitches = Array.from(
      new Set(intervals.map((iv) => clampMidiByte(pitch + iv, MIN_PITCH, MAX_PITCH)))
    );
    const newNotes: MidiNote[] = pitches.map((p) => ({
      id: makeMidiId('note'),
      pitch: p,
      startTick: snappedStart,
      durationTicks: defaultDur,
      velocity: 96,
    }));
    const before = cloneProject(projectRef.current);
    for (const p of pitches) {
      midiSynth.previewNote(
        activeTrack.channel,
        activeTrack.program,
        p,
        96,
        0.26,
        activeTrack.volume,
        activeTrack.pan,
        activeTrack.synthPatch,
        activeTrack.drumKit
      );
    }
    setProject((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) =>
        t.id === activeTrack.id ? { ...t, notes: [...t.notes, ...newNotes] } : t
      ),
    }));
    setSelectedNoteIds(new Set(newNotes.map((n) => n.id)));
    setDirty(true);

    if (newNotes.length === 1) {
      interactionRef.current = {
        kind: 'create',
        startX: x,
        startY: y,
        originTick: snappedStart,
        originPitch: pitch,
        noteId: newNotes[0].id,
        beforeSnapshot: before,
        moved: true,
      };
    } else {
      pushHistorySnapshot(before);
    }
  };

  const handleGridPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const inter = interactionRef.current;
    if (!activeTrack) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = clientXToTimelineX(e.clientX, e.currentTarget);
    const y = Math.max(0, Math.min(canvasHeight - 1, e.clientY - rect.top));

    if (hoverInfoElRef.current) {
      const hPitch = yToPitch(y);
      const hTick = snapValue(xToTick(x));
      const pName =
        activeTrack.channel === 9
          ? GM_DRUM_MAP[hPitch] || midiPitchToName(hPitch)
          : midiPitchToName(hPitch);
      hoverInfoElRef.current.textContent = `${pName} (${hPitch}) · ${formatBarBeatTick(
        hTick,
        project.ppq,
        project.timeSigNum,
        project.timeSigDenom
      )}`;
    }

    if (inter.kind === 'none') {
      const hit = findNoteAt(x, y);
      if (tool === 'eraser') e.currentTarget.style.cursor = 'crosshair';
      else if (tool === 'split') e.currentTarget.style.cursor = hit ? 'col-resize' : 'not-allowed';
      else if (hit?.nearRightEdge) e.currentTarget.style.cursor = 'ew-resize';
      else if (hit) e.currentTarget.style.cursor = 'grab';
      else if (tool === 'select') e.currentTarget.style.cursor = 'default';
      else e.currentTarget.style.cursor = 'cell';
      return;
    }

    if (inter.kind === 'erase') {
      const hit = findNoteAt(x, y);
      if (hit) {
        inter.moved = true;
        setProject((prev) => ({
          ...prev,
          tracks: prev.tracks.map((t) =>
            t.id === activeTrack.id
              ? { ...t, notes: t.notes.filter((n) => n.id !== hit.note.id) }
              : t
          ),
        }));
        setDirty(true);
      }
      return;
    }

    if (inter.kind === 'create' && inter.noteId) {
      const curTick = snapValue(xToTick(x));
      const minDur = Math.max(snapTicks > 1 ? snapTicks : 60, 60);
      const nextDur = Math.max(minDur, curTick - inter.originTick);
      setProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === activeTrack.id
            ? {
                ...t,
                notes: t.notes.map((n) =>
                  n.id === inter.noteId ? { ...n, durationTicks: nextDur } : n
                ),
              }
            : t
        ),
      }));
      return;
    }

    if (inter.kind === 'move' && inter.initialNotes) {
      const deltaTickRaw = xToTick(x) - inter.originTick;
      const deltaTick =
        snapTicks > 1 ? Math.round(deltaTickRaw / snapTicks) * snapTicks : Math.round(deltaTickRaw);
      const deltaPitch = yToPitch(y) - inter.originPitch;
      if (deltaTick !== 0 || deltaPitch !== 0) inter.moved = true;

      const leader = inter.noteId ? inter.initialNotes.get(inter.noteId) : undefined;
      if (leader) {
        const nextPitch = clampMidiByte(leader.pitch + deltaPitch, MIN_PITCH, MAX_PITCH);
        if (nextPitch !== inter.lastAuditionPitch) {
          inter.lastAuditionPitch = nextPitch;
          midiSynth.previewNote(
            activeTrack.channel,
            activeTrack.program,
            nextPitch,
            leader.velocity,
            0.16,
            activeTrack.volume,
            activeTrack.pan,
            activeTrack.synthPatch,
            activeTrack.drumKit
          );
        }
      }

      setProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === activeTrack.id
            ? {
                ...t,
                notes: t.notes.map((n) => {
                  const orig = inter.initialNotes!.get(n.id);
                  if (!orig) return n;
                  return {
                    ...n,
                    startTick: Math.max(0, orig.startTick + deltaTick),
                    pitch: clampMidiByte(orig.pitch + deltaPitch, MIN_PITCH, MAX_PITCH),
                  };
                }),
              }
            : t
        ),
      }));
      setDirty(true);
      return;
    }

    if (inter.kind === 'resize' && inter.initialNotes) {
      const deltaTickRaw = xToTick(x) - inter.originTick;
      const deltaTick =
        snapTicks > 1 ? Math.round(deltaTickRaw / snapTicks) * snapTicks : Math.round(deltaTickRaw);
      if (deltaTick !== 0) inter.moved = true;
      const minDur = Math.max(snapTicks > 1 ? snapTicks : 60, 60);

      setProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === activeTrack.id
            ? {
                ...t,
                notes: t.notes.map((n) => {
                  const orig = inter.initialNotes!.get(n.id);
                  if (!orig) return n;
                  return { ...n, durationTicks: Math.max(minDur, orig.durationTicks + deltaTick) };
                }),
              }
            : t
        ),
      }));
      setDirty(true);
      return;
    }

    if (inter.kind === 'marquee') {
      inter.currentX = x;
      inter.currentY = y;
      const rx1 = Math.min(inter.startX, x);
      const ry1 = Math.min(inter.startY, y);
      const rx2 = Math.max(inter.startX, x);
      const ry2 = Math.max(inter.startY, y);
      const hits = new Set<string>();
      for (const n of activeTrack.notes) {
        const nx1 = tickToX(n.startTick);
        const nx2 = nx1 + Math.max(6, tickToX(n.durationTicks));
        const ny1 = pitchToY(n.pitch);
        const ny2 = ny1 + ROW_HEIGHT;
        if (nx2 >= rx1 && nx1 <= rx2 && ny2 >= ry1 && ny1 <= ry2) {
          hits.add(n.id);
        }
      }
      setSelectedNoteIds(hits);
      drawGrid();
    }
  };

  const handleGridPointerUp = () => {
    const inter = interactionRef.current;
    if (inter.beforeSnapshot && inter.moved) {
      pushHistorySnapshot(inter.beforeSnapshot);
    }
    interactionRef.current = { kind: 'none', startX: 0, startY: 0, originTick: 0, originPitch: 60 };
    drawGrid();
  };

  // Velocity lane pointer handlers
  const applyVelocityAt = (clientX: number, clientY: number, el: HTMLCanvasElement) => {
    if (!activeTrack) return;
    const rect = el.getBoundingClientRect();
    const x = clientXToTimelineX(clientX, el);
    const y = clientY - rect.top;
    const nextVel = clampMidiByte(Math.round((1 - y / VEL_HEIGHT) * 127), 1, 127);
    let updated = false;
    setProject((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => {
        if (t.id !== activeTrack.id) return t;
        return {
          ...t,
          notes: t.notes.map((n) => {
            const nx = tickToX(n.startTick);
            if (Math.abs(nx - x) <= 10 && (selectedNoteIds.size === 0 || selectedNoteIds.has(n.id))) {
              updated = true;
              return { ...n, velocity: nextVel };
            }
            return n;
          }),
        };
      }),
    }));
    if (updated) {
      interactionRef.current.moved = true;
      setDirty(true);
    }
  };

  const handleVelPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    interactionRef.current = {
      kind: 'velocity',
      startX: 0,
      startY: 0,
      originTick: 0,
      originPitch: 60,
      beforeSnapshot: cloneProject(projectRef.current),
      moved: false,
    };
    applyVelocityAt(e.clientX, e.clientY, e.currentTarget);
  };

  const handleVelPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (interactionRef.current.kind !== 'velocity') return;
    applyVelocityAt(e.clientX, e.clientY, e.currentTarget);
  };

  const handleVelPointerUp = () => {
    if (interactionRef.current.kind === 'velocity') {
      if (interactionRef.current.beforeSnapshot && interactionRef.current.moved) {
        pushHistorySnapshot(interactionRef.current.beforeSnapshot);
      }
      interactionRef.current = { kind: 'none', startX: 0, startY: 0, originTick: 0, originPitch: 60 };
    }
  };

  // Drag & Drop .mid files anywhere on editor
  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      setIsDraggingFile(true);
    }
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDraggingFile(false);
    }
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void importMidiFromFile(file);
  };

  // Single selected note for inspector
  const singleSelectedNote = useMemo(() => {
    if (!activeTrack || selectedNoteIds.size !== 1) return null;
    const id = Array.from(selectedNoteIds)[0];
    return activeTrack.notes.find((n) => n.id === id) ?? null;
  }, [activeTrack, selectedNoteIds]);

  const sortedActiveNotes = useMemo(() => {
    if (!activeTrack || !bottomOpen || bottomTab !== 'events') return [];
    return [...activeTrack.notes].sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch);
  }, [activeTrack, bottomOpen, bottomTab]);

  const totalDurationSec = ticksToSeconds(totalTicks, project.bpm, project.ppq);
  const currentSec = ticksToSeconds(playheadTick, project.bpm, project.ppq);
  const isDrumActive = activeTrack?.channel === 9;

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex h-full flex-col bg-slate-50 text-slate-900 outline-none dark:bg-[#0b1220] dark:text-slate-100"
    >
      {/* Drag & drop overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none absolute inset-0 z-50 flex flex-col items-center justify-center bg-sky-950/75 text-white backdrop-blur-sm">
          <Upload className="h-10 w-10 text-sky-300" />
          <p className="mt-2 text-sm font-semibold">Solte seu arquivo .mid ou .midi para importar</p>
        </div>
      )}

      {/* Count-in overlay */}
      {countInBeat !== null && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
          <div className="flex flex-col items-center rounded-2xl border border-rose-500/40 bg-slate-950/85 px-10 py-6 text-white shadow-2xl backdrop-blur-sm">
            <span className="font-mono-wiki text-6xl font-black leading-none text-rose-400 tabular-nums">
              {countInBeat}
            </span>
            <span className="mt-2 text-xs font-medium tracking-wide text-slate-300">
              Preparando gravação...
            </span>
          </div>
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".mid,.midi,audio/midi,audio/x-midi"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importMidiFromFile(f);
          e.target.value = '';
        }}
      />

      {/* Row 1: File & Transport Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/90">
        {/* Left: File actions + Project title */}
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleNewProject}
            title="Novo projeto MIDI"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Novo</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Abrir arquivo .mid ou .midi"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Abrir .mid</span>
          </button>

          <button
            type="button"
            onClick={handleExportMidi}
            title="Baixar arquivo MIDI padrão (.mid)"
            className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Salvar .mid</span>
          </button>

          <button
            type="button"
            onClick={() => setExportDialogOpen(true)}
            title="Exportar áudio renderizado em .mp3 ou .wav"
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap shrink-0"
          >
            <FileAudio className="h-3.5 w-3.5" />
            <span>Exportar MP3</span>
          </button>

          <div ref={demoMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setDemoMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Music className="h-3.5 w-3.5 text-sky-500" />
              <span className="hidden md:inline">Exemplos</span>
              <ChevronDown className="h-3 w-3" />
            </button>
            {demoMenuOpen && (
              <div className="absolute left-0 top-full z-40 mt-1 w-64 rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {DEMO_PROJECTS.map((demo) => (
                  <button
                    key={demo.id}
                    type="button"
                    onClick={() => handleLoadDemo(demo.id)}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Music className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                    <span className="truncate">{demo.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />

          <button
            type="button"
            onClick={handleUndo}
            disabled={historyPast.length === 0}
            title="Desfazer (Ctrl+Z)"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyFuture.length === 0}
            title="Refazer (Ctrl+Y)"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <input
            type="text"
            value={project.title}
            onChange={(e) => commitProject((p) => ({ ...p, title: e.target.value }), false)}
            aria-label="Título do projeto MIDI"
            className="ml-1 hidden w-36 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-semibold hover:border-slate-200 focus:border-sky-500 focus:bg-white focus:outline-none lg:block dark:hover:border-slate-700 dark:focus:bg-slate-800"
          />
        </div>

        {/* Center: Transport */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleRewind}
            title="Voltar ao início"
            className="rounded-md border border-slate-200 bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleTogglePlay}
            title={isPlaying ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)'}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-white transition-colors ${
              isPlaying
                ? 'bg-amber-600 hover:bg-amber-500'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isPlaying ? 'Pausar' : 'Tocar'}</span>
          </button>
          <button
            type="button"
            onClick={handleStop}
            title="Parar"
            className="rounded-md border border-slate-200 bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Square className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleToggleRecord}
            title={isRecording || countInBeat !== null ? 'Parar gravação MIDI' : 'Gravar notas ao vivo pelo teclado'}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors ${
              isRecording || countInBeat !== null
                ? 'border-rose-500 bg-rose-600 text-white shadow-sm'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 dark:text-rose-400'
            }`}
          >
            <Circle
              className={`h-3 w-3 fill-current ${
                isRecording || countInBeat !== null ? 'animate-pulse' : ''
              }`}
            />
            <span className="hidden sm:inline">REC</span>
          </button>

          <button
            type="button"
            onClick={() => setCountInEnabled((v) => !v)}
            title="Contagem regressiva de 4 tempos antes de gravar"
            className={`rounded-md border px-1.5 py-1.5 font-mono-wiki text-[10px] font-semibold transition-colors ${
              countInEnabled
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800'
            }`}
          >
            4t
          </button>

          <button
            type="button"
            onClick={() => {
              setPianoModeEnabled((v) => {
                if (v) releaseAllLiveKeys(true);
                return !v;
              });
            }}
            title="Usar teclado do computador como piano (A–Ç)"
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors ${
              pianoModeEnabled
                ? 'border-sky-500 bg-sky-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Piano</span>
          </button>

          <button
            type="button"
            onClick={() => setSynthRackOpen((v) => !v)}
            title="Abrir Sintetizador Pro, Kits de Bateria e Efeitos Master FX"
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors ${
              synthRackOpen
                ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Synth/FX</span>
          </button>

          <button
            type="button"
            onClick={() => commitProject((p) => ({ ...p, loopEnabled: !p.loopEnabled }), false)}
            title="Alternar repetição (Loop)"
            className={`rounded-md border p-1.5 transition-colors ${
              project.loopEnabled
                ? 'border-sky-500/60 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMetronome((v) => !v)}
            title="Alternar metrônomo"
            className={`rounded-md border p-1.5 transition-colors ${
              metronome
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
          </button>

          {/* Numeric position display */}
          <div className="ml-1 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono-wiki text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950">
            <span className="font-semibold text-slate-900 dark:text-sky-300">
              {formatBarBeatTick(playheadTick, project.ppq, project.timeSigNum, project.timeSigDenom)}
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-600 dark:text-slate-400">
              {formatDurationClock(currentSec)} / {formatDurationClock(totalDurationSec)}
            </span>
          </div>
        </div>

        {/* Right: Tempo, Time Sig, Bars, Master Volume */}
        <div className="flex items-center gap-2 text-xs">
          <label className="flex items-center gap-1 text-slate-600 dark:text-slate-400">
            <span>BPM</span>
            <input
              type="number"
              min={40}
              max={240}
              value={project.bpm}
              onChange={(e) => {
                const v = Math.max(40, Math.min(240, Number(e.target.value) || 120));
                commitProject((p) => ({ ...p, bpm: v }), false);
              }}
              className="w-14 rounded-md border border-slate-200 bg-white px-1.5 py-1 text-center font-mono-wiki text-xs tabular-nums focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>

          <select
            aria-label="Compasso"
            value={`${project.timeSigNum}/${project.timeSigDenom}`}
            onChange={(e) => {
              const found = TIME_SIG_OPTIONS.find((o) => o.label === e.target.value);
              if (found) {
                commitProject((p) => ({ ...p, timeSigNum: found.num, timeSigDenom: found.denom }), false);
              }
            }}
            className="rounded-md border border-slate-200 bg-white px-1.5 py-1 font-mono-wiki text-xs tabular-nums focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {TIME_SIG_OPTIONS.map((o) => (
              <option key={o.label} value={o.label}>
                {o.label}
              </option>
            ))}
          </select>

          <label className="hidden items-center gap-1 text-slate-600 xl:flex dark:text-slate-400">
            <span>Compassos</span>
            <input
              type="number"
              min={1}
              max={128}
              value={project.totalBars}
              onChange={(e) => {
                const v = Math.max(1, Math.min(128, Number(e.target.value) || 4));
                commitProject(
                  (p) => ({
                    ...p,
                    totalBars: v,
                    loopEndBar: Math.min(v, Math.max(1, p.loopEndBar)),
                  }),
                  false
                );
              }}
              className="w-12 rounded-md border border-slate-200 bg-white px-1 py-1 text-center font-mono-wiki text-xs tabular-nums focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>

          <div className="hidden items-center gap-2 md:flex">
            <label className="flex items-center gap-1 text-[11px] text-slate-500" title="Volume principal">
              <Volume2 className="h-3.5 w-3.5" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={masterVolume}
                onChange={(e) => setMasterVolume(Number(e.target.value))}
                aria-label="Volume principal"
                className="h-1.5 w-14 cursor-pointer accent-sky-500"
              />
            </label>
            <label className="hidden items-center gap-1 text-[10px] text-slate-500 xl:flex" title="Reverb de estúdio estéreo">
              <span>Reverb</span>
              <input
                type="range"
                min={0}
                max={0.75}
                step={0.02}
                value={masterFx.reverbMix}
                onChange={(e) => setMasterFx((prev) => ({ ...prev, reverbMix: Number(e.target.value) }))}
                aria-label="Reverb estéreo"
                className="h-1.5 w-12 cursor-pointer accent-indigo-500"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Row 2: Tools, Grid, Scale, Transform Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/80 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-950/70">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title="Alternar painel de faixas"
            className={`rounded-md border p-1 transition-colors ${
              sidebarOpen
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300'
                : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
          </button>

          {/* Tool selector */}
          <div className="flex items-center rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            {(
              [
                ['pencil', 'Lápis (B)', Pencil],
                ['select', 'Selecionar (V)', MousePointer2],
                ['split', 'Tesoura / Dividir nota (S ou Alt+clique)', Scissors],
                ['eraser', 'Borracha (E)', Eraser],
              ] as const
            ).map(([id, title, Icon]) => (
              <button
                key={id}
                type="button"
                title={title}
                onClick={() => setTool(id)}
                className={`rounded p-1 transition-colors ${
                  tool === id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>

          {chordMode !== 'single' && (
            <button
              type="button"
              onClick={() => setChordMode('single')}
              title="Desativar acorde automático"
              className="rounded-md border border-indigo-500/40 bg-indigo-500/10 px-1.5 py-0.5 font-mono-wiki text-[10px] font-semibold text-indigo-700 dark:text-indigo-300"
            >
              Acorde: {CHORD_DEFS[chordMode].short} ×
            </button>
          )}

          {/* Grid / Snap */}
          <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
            <span>Grade</span>
            <select
              value={snapIndex}
              onChange={(e) => setSnapIndex(Number(e.target.value))}
              className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono-wiki text-[11px] focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {SNAP_OPTIONS.map((o, idx) => (
                <option key={o.label} value={idx}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          {/* Scale highlight */}
          <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400">
            <span>Escala</span>
            <select
              value={scaleRoot}
              onChange={(e) => setScaleRoot(Number(e.target.value))}
              className="rounded-md border border-slate-200 bg-white px-1 py-0.5 font-mono-wiki text-[11px] focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {NOTE_NAMES.map((name, idx) => (
                <option key={name} value={idx}>
                  {name}
                </option>
              ))}
            </select>
            <select
              value={scaleKey}
              onChange={(e) => setScaleKey(e.target.value)}
              className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {Object.entries(SCALE_DEFS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>

          {/* Quick editing transforms */}
          <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />

          <button
            type="button"
            onClick={handleQuantize}
            title="Alinhar notas à grade selecionada"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Wand2 className="h-3 w-3 text-sky-500" />
            Quantizar
          </button>

          <div className="flex items-center overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
            <span className="px-1.5 text-[10px] text-slate-500">Tom</span>
            {[
              [-12, '-8ª'],
              [-1, '-1'],
              [1, '+1'],
              [12, '+8ª'],
            ].map(([val, label]) => (
              <button
                key={String(val)}
                type="button"
                onClick={() => handleTranspose(Number(val))}
                title={`Transpor ${label} semitons`}
                className="border-l border-slate-200 px-1.5 py-0.5 font-mono-wiki text-[10px] hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-700"
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowGhostNotes((v) => !v)}
            title="Mostrar/ocultar notas fantasma de outras faixas"
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
              showGhostNotes
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800'
            }`}
          >
            {showGhostNotes ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            Fantasma
          </button>

          {/* Advanced musical transforms dropdown */}
          <div ref={toolsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setToolsMenuOpen((v) => !v)}
              title="Transformações musicais e dinâmica"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Sparkles className="h-3 w-3 text-amber-500" />
              Ações
              <ChevronDown className="h-3 w-3" />
            </button>
            {toolsMenuOpen && (
              <div className="absolute left-0 top-full z-40 mt-1 w-56 rounded-lg border border-slate-200 bg-white p-1.5 text-[11px] shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <p className="px-2 py-1 text-[10px] font-semibold text-slate-400">Expressão & Fraseado</p>
                <button
                  type="button"
                  onClick={handleHumanize}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>Humanizar</span>
                  <span className="text-[10px] text-slate-400">Tempo ± / Vel ±</span>
                </button>
                <button
                  type="button"
                  onClick={handleLegato}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>Legato</span>
                  <span className="text-[10px] text-slate-400">Unir notas</span>
                </button>
                <button
                  type="button"
                  onClick={handleStaccato}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>Staccato</span>
                  <span className="text-[10px] text-slate-400">50% duração</span>
                </button>
                <button
                  type="button"
                  onClick={handleDuplicatePhrase}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>Duplicar frase</span>
                  <span className="text-[10px] text-slate-400">×2 compassos</span>
                </button>
                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                <p className="px-2 py-1 text-[10px] font-semibold text-slate-400">Edição Avançada (Soundtrap)</p>
                <button
                  type="button"
                  onClick={handleMakeMonophonic}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>Monofônico</span>
                  <span className="text-[10px] text-slate-400">Sem sobrepor</span>
                </button>
                <button
                  type="button"
                  onClick={handleApplySwing}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>Swing (+25%)</span>
                  <span className="text-[10px] text-slate-400">Groove</span>
                </button>
                <button
                  type="button"
                  onClick={handleArpeggiate}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>Arpegiar (↑)</span>
                  <span className="text-[10px] text-slate-400">Por grade</span>
                </button>
                <div className="grid grid-cols-2 gap-1 px-1 py-1">
                  <button
                    type="button"
                    onClick={() => handleStretchTime(2)}
                    className="rounded border border-slate-200 bg-slate-50 py-1 font-mono-wiki text-[10px] font-semibold hover:border-sky-400 hover:bg-sky-500/10 dark:border-slate-700 dark:bg-slate-800"
                  >
                    Dobrar ×2
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStretchTime(0.5)}
                    className="rounded border border-slate-200 bg-slate-50 py-1 font-mono-wiki text-[10px] font-semibold hover:border-sky-400 hover:bg-sky-500/10 dark:border-slate-700 dark:bg-slate-800"
                  >
                    Metade ÷2
                  </button>
                  <button
                    type="button"
                    onClick={handleReverseTiming}
                    className="rounded border border-slate-200 bg-slate-50 py-1 text-[10px] font-medium hover:border-sky-400 hover:bg-sky-500/10 dark:border-slate-700 dark:bg-slate-800"
                  >
                    Reverter tempo
                  </button>
                  <button
                    type="button"
                    onClick={handleInvertPitch}
                    className="rounded border border-slate-200 bg-slate-50 py-1 text-[10px] font-medium hover:border-sky-400 hover:bg-sky-500/10 dark:border-slate-700 dark:bg-slate-800"
                  >
                    Inverter altura
                  </button>
                </div>
                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                <p className="px-2 py-1 text-[10px] font-semibold text-slate-400">Dinâmica (Velocidade)</p>
                <div className="grid grid-cols-4 gap-1 px-1 pb-1">
                  {(
                    [
                      ['pp', 'pp'],
                      ['mf', 'mf'],
                      ['ff', 'ff'],
                      ['crescendo', '↗'],
                    ] as const
                  ).map(([mode, lbl]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleVelocityPreset(mode)}
                      title={mode === 'crescendo' ? 'Crescendo linear (42 → 122)' : `Definir dinâmica ${lbl}`}
                      className="rounded border border-slate-200 bg-slate-50 py-1 font-mono-wiki text-[10px] font-semibold hover:border-sky-400 hover:bg-sky-500/10 dark:border-slate-700 dark:bg-slate-800"
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleClearTrack}
            disabled={!activeTrack || activeTrack.notes.length === 0}
            title="Limpar todas as notas da faixa ativa"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-35 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-500/10"
          >
            <Trash2 className="h-3 w-3" />
            Limpar
          </button>
        </div>

        <div className="flex items-center gap-2">
          {statusNotice && (
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                statusNotice.kind === 'ok'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {statusNotice.kind === 'ok' ? (
                <Check className="h-3 w-3" />
              ) : (
                <AlertCircle className="h-3 w-3" />
              )}
              {statusNotice.text}
            </span>
          )}

          {/* Loop range quick inputs when enabled */}
          {project.loopEnabled && (
            <div className="flex items-center gap-1 font-mono-wiki text-[10px] text-slate-500 tabular-nums">
              <span>Loop</span>
              <input
                type="number"
                min={1}
                max={project.totalBars}
                value={project.loopStartBar + 1}
                onChange={(e) => {
                  const s = Math.max(0, Math.min(project.totalBars - 1, (Number(e.target.value) || 1) - 1));
                  commitProject(
                    (p) => ({ ...p, loopStartBar: s, loopEndBar: Math.max(s + 1, p.loopEndBar) }),
                    false
                  );
                }}
                className="w-10 rounded border border-slate-300 bg-white px-1 py-0.5 text-center dark:border-slate-700 dark:bg-slate-800"
              />
              <span>–</span>
              <input
                type="number"
                min={1}
                max={project.totalBars}
                value={project.loopEndBar}
                onChange={(e) => {
                  const end = Math.max(project.loopStartBar + 1, Math.min(project.totalBars, Number(e.target.value) || 1));
                  commitProject((p) => ({ ...p, loopEndBar: end }), false);
                }}
                className="w-10 rounded border border-slate-300 bg-white px-1 py-0.5 text-center dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}

          {/* Zoom */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoomPxPerBeat((z) => Math.max(14, z - 12))}
              title="Diminuir zoom horizontal (Ctrl+Roda)"
              className="rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-wiki text-[10px] text-slate-500 tabular-nums">
              {Math.round((zoomPxPerBeat / 72) * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoomPxPerBeat((z) => Math.min(180, z + 12))}
              title="Aumentar zoom horizontal (Ctrl+Roda)"
              className="rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFitZoom}
              title="Ajustar zoom à música inteira"
              className="rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace: Track Sidebar + Piano Roll */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Multi-track Panel */}
        {sidebarOpen && (
          <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-3 py-2 dark:border-slate-800">
              <span className="text-xs font-semibold">
                Faixas ({project.tracks.length})
              </span>
              <div className="flex items-center gap-1">
                {project.tracks.some((t) => t.mute || t.solo) && (
                  <button
                    type="button"
                    onClick={handleUnmuteAll}
                    title="Desativar todos os Mudos e Solos"
                    className="inline-flex items-center rounded border border-amber-500/40 bg-amber-500/10 p-0.5 text-amber-600 hover:bg-amber-500/20 dark:text-amber-300"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleAddTrack(false)}
                  title="Adicionar faixa melódica"
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3 w-3" />
                  Nota
                </button>
                <button
                  type="button"
                  onClick={() => handleAddTrack(true)}
                  title="Adicionar faixa de bateria (Canal 10)"
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Drum className="h-3 w-3" />
                  Bateria
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 divide-y divide-slate-200/80 overflow-y-auto dark:divide-slate-800">
              {(() => {
                const maxTrackNotes = Math.max(1, ...project.tracks.map((t) => t.notes.length));
                return project.tracks.map((trk) => {
                  const isActive = trk.id === activeTrack?.id;
                  const isDrum = trk.channel === 9;
                  const densityPct = Math.round((trk.notes.length / maxTrackNotes) * 100);
                  return (
                    <div
                      key={trk.id}
                      onClick={() => {
                        setActiveTrackId(trk.id);
                        setSelectedNoteIds(new Set());
                      }}
                      style={isActive ? { borderLeftColor: trk.color } : undefined}
                      className={`cursor-pointer border-l-[3px] p-2.5 transition-colors ${
                        isActive
                          ? 'bg-sky-500/10 dark:bg-sky-500/15'
                          : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      } ${trk.mute ? 'opacity-65' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <input
                          type="color"
                          value={trk.color}
                          aria-label={`Cor da faixa ${trk.name}`}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => updateTrack(trk.id, { color: e.target.value })}
                          className="h-4 w-4 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                        {editingTrackId === trk.id ? (
                          <input
                            type="text"
                            autoFocus
                            value={trk.name}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => updateTrack(trk.id, { name: e.target.value })}
                            onBlur={() => setEditingTrackId(null)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') setEditingTrackId(null);
                            }}
                            className="min-w-0 flex-1 rounded border border-sky-500 bg-white px-1 py-0.5 text-xs font-semibold focus:outline-none dark:bg-slate-800"
                          />
                        ) : (
                          <button
                            type="button"
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setEditingTrackId(trk.id);
                            }}
                            className="truncate text-left text-xs font-semibold"
                            title="Clique duplo para renomear"
                          >
                            {trk.name}
                          </button>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateTrack(trk.id, { mute: !trk.mute });
                          }}
                          title="Silenciar (Mute)"
                          className={`h-5 w-5 rounded text-[10px] font-bold ${
                            trk.mute
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-200/80 text-slate-600 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          M
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateTrack(trk.id, { solo: !trk.solo });
                          }}
                          title="Solar (Solo)"
                          className={`h-5 w-5 rounded text-[10px] font-bold ${
                            trk.solo
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-200/80 text-slate-600 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          S
                        </button>
                      </div>
                    </div>

                    {/* Instrument selector */}
                    <div className="mt-1.5 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      {isDrum ? (
                        <span className="flex-1 truncate font-mono-wiki text-[10px] text-slate-500">
                          Kit {(trk.drumKit ?? 'acoustic').toUpperCase()} · Ch 10
                        </span>
                      ) : (
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          {trk.synthPatch && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTrackId(trk.id);
                                setSynthRackOpen(true);
                              }}
                              title="Abrir este timbre no Sintetizador Pro"
                              className="inline-flex w-fit max-w-full items-center gap-1 truncate rounded bg-indigo-500/15 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700 hover:bg-indigo-500/25 dark:bg-indigo-500/20 dark:text-indigo-300"
                            >
                              <span>⚡</span>
                              <span className="truncate">{trk.synthPatch.name}</span>
                            </button>
                          )}
                          <select
                            aria-label={`Instrumento de ${trk.name}`}
                            value={trk.program}
                            onChange={(e) => {
                              const prog = Number(e.target.value);
                              updateTrack(trk.id, { program: prog, synthPatch: undefined }, true);
                              midiSynth.previewNote(trk.channel, prog, 60, 92, 0.25, trk.volume, trk.pan);
                            }}
                            className="min-w-0 flex-1 rounded border border-slate-200 bg-white px-1 py-0.5 text-[10px] focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {GM_INSTRUMENTS.map((inst) => (
                              <option key={inst.program} value={inst.program}>
                                {String(inst.program + 1).padStart(3, '0')} · {inst.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <select
                        aria-label={`Canal MIDI de ${trk.name}`}
                        value={trk.channel}
                        onChange={(e) => updateTrack(trk.id, { channel: Number(e.target.value) }, true)}
                        className="w-12 rounded border border-slate-200 bg-white px-0.5 py-0.5 font-mono-wiki text-[10px] focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {Array.from({ length: 16 }, (_, ch) => (
                          <option key={ch} value={ch}>
                            C{ch + 1}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Volume & Pan */}
                    <div
                      className="mt-1.5 grid grid-cols-2 gap-2 text-[10px] text-slate-500 tabular-nums"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <label className="flex flex-col gap-0.5">
                        <span className="flex justify-between">
                          <span>Vol</span>
                          <span className="font-mono-wiki">{Math.round((trk.volume / 127) * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={127}
                          value={trk.volume}
                          onChange={(e) => updateTrack(trk.id, { volume: Number(e.target.value) })}
                          className="h-1 cursor-pointer accent-sky-500"
                        />
                      </label>
                      <label className="flex flex-col gap-0.5">
                        <span className="flex justify-between">
                          <span>Pan</span>
                          <span className="font-mono-wiki">
                            {trk.pan === 64 ? 'C' : trk.pan < 64 ? `L${64 - trk.pan}` : `R${trk.pan - 64}`}
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={127}
                          value={trk.pan}
                          onChange={(e) => updateTrack(trk.id, { pan: Number(e.target.value) })}
                          className="h-1 cursor-pointer accent-indigo-500"
                        />
                      </label>
                    </div>

                    <div
                      className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="shrink-0 font-mono-wiki tabular-nums">{trk.notes.length} notas</span>
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full transition-[width]"
                            style={{ width: `${densityPct}%`, backgroundColor: trk.color }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDuplicateTrack(trk.id)}
                          title="Duplicar faixa"
                          className="rounded p-0.5 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTrack(trk.id)}
                          title="Excluir faixa"
                          className="rounded p-0.5 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-500/20 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              });
              })()}
            </div>

            <div className="shrink-0 border-t border-slate-200 px-3 py-1.5 font-mono-wiki text-[10px] text-slate-500 tabular-nums dark:border-slate-800">
              {totalNotesCount} notas · {project.ppq} PPQ · SMF Formato 1
            </div>
          </aside>
        )}

        {/* Right: Synchronized Piano Roll + Velocity / Inspector */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <div
            ref={scrollRef}
            onWheel={(e) => {
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                setZoomPxPerBeat((z) => {
                  const delta = e.deltaY < 0 ? 10 : -10;
                  return Math.max(14, Math.min(180, z + delta));
                });
              }
            }}
            onScroll={() => {
              if (scrollRafRef.current !== null) return;
              scrollRafRef.current = requestAnimationFrame(() => {
                scrollRafRef.current = null;
                const scroller = scrollRef.current;
                if (scroller) setScrollLeft(scroller.scrollLeft);
              });
            }}
            className="min-h-0 flex-1 overflow-auto bg-slate-100 dark:bg-[#090e1a]"
          >
            <div style={{ width: KEY_WIDTH + canvasWidth }} className="relative">
              {/* Sticky Top Ruler */}
              <div className="sticky top-0 z-20 flex bg-slate-100 dark:bg-slate-900">
                <div
                  style={{ width: KEY_WIDTH, height: RULER_HEIGHT }}
                  className="sticky left-0 z-30 flex shrink-0 items-center justify-between border-r border-b border-slate-300 bg-slate-200 px-2 font-mono-wiki text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                >
                  <span>{isDrumActive ? 'Bateria' : 'Teclado'}</span>
                  <span>C1–C7</span>
                </div>
                <div style={{ width: canvasWidth, height: RULER_HEIGHT }} className="relative shrink-0">
                  <canvas
                    ref={rulerCanvasRef}
                    style={{ position: 'sticky', left: KEY_WIDTH, width: drawWidth, height: RULER_HEIGHT }}
                    onPointerDown={handleRulerPointerDown}
                    onPointerMove={handleRulerPointerMove}
                    onPointerUp={handleRulerPointerUp}
                    className="block cursor-pointer"
                  />
                  {/* GPU-composited playhead marker */}
                  <div
                    ref={rulerPlayheadElRef}
                    className="pointer-events-none absolute top-0 left-0 will-change-transform"
                    style={{ transform: `translateX(${tickToX(playheadTick)}px)` }}
                  >
                    <div
                      className="h-0 w-0 -translate-x-1.5 border-x-[6px] border-t-[10px] border-x-transparent border-t-rose-500"
                    />
                  </div>
                </div>
              </div>

              {/* Piano Keys + Grid Canvas */}
              <div className="flex">
                {/* Sticky left piano keys */}
                <div
                  style={{ width: KEY_WIDTH }}
                  className="sticky left-0 z-10 shrink-0 border-r border-slate-300 bg-white select-none dark:border-slate-700 dark:bg-slate-950"
                >
                  {Array.from({ length: PITCH_ROWS }, (_, idx) => {
                    const pitch = MAX_PITCH - idx;
                    const black = isBlackKey(pitch);
                    const isC = pitch % 12 === 0;
                    const drumLabel = isDrumActive ? GM_DRUM_MAP[pitch] : undefined;
                    const label = isDrumActive
                      ? drumLabel || midiPitchToName(pitch)
                      : midiPitchToName(pitch);
                    const inScale = !isDrumActive && scaleKey !== 'chromatic' && scalePitchSet.has(pitch % 12);
                    const isSounding = combinedActivePitches.has(pitch);

                    return (
                      <button
                        key={pitch}
                        type="button"
                        style={{ height: ROW_HEIGHT }}
                        onMouseDown={() => {
                          isPianoDraggingRef.current = true;
                          if (!activeTrack) return;
                          midiSynth.previewNote(
                            activeTrack.channel,
                            activeTrack.program,
                            pitch,
                            104,
                            0.32,
                            activeTrack.volume,
                            activeTrack.pan,
                            activeTrack.synthPatch,
                            activeTrack.drumKit
                          );
                        }}
                        onMouseEnter={() => {
                          if (!isPianoDraggingRef.current || !activeTrack) return;
                          midiSynth.previewNote(
                            activeTrack.channel,
                            activeTrack.program,
                            pitch,
                            96,
                            0.24,
                            activeTrack.volume,
                            activeTrack.pan,
                            activeTrack.synthPatch,
                            activeTrack.drumKit
                          );
                        }}
                        className={`flex w-full items-center justify-between border-b px-1.5 text-left font-mono-wiki text-[10px] leading-none transition-colors hover:bg-sky-500/20 ${
                          isC
                            ? 'border-slate-300 dark:border-slate-600'
                            : 'border-slate-200/70 dark:border-slate-800/80'
                        } ${
                          isSounding
                            ? 'bg-sky-500 font-semibold text-white'
                            : isDrumActive
                              ? drumLabel
                                ? 'bg-slate-50 text-slate-800 dark:bg-slate-900 dark:text-slate-200'
                                : 'bg-slate-100/70 text-slate-400 dark:bg-slate-950 dark:text-slate-600'
                              : black
                                ? 'bg-slate-800 text-slate-200 dark:bg-slate-950 dark:text-slate-400'
                                : isC
                                  ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-slate-800 dark:text-white'
                                  : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <span className="truncate">{label}</span>
                        {inScale && (
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              isSounding
                                ? 'bg-white'
                                : pitch % 12 === scaleRoot
                                  ? 'bg-sky-500'
                                  : 'bg-sky-500/40'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Virtualized Piano Roll Canvas */}
                <div style={{ width: canvasWidth, height: canvasHeight }} className="relative shrink-0">
                  <canvas
                    ref={gridCanvasRef}
                    style={{ position: 'sticky', left: KEY_WIDTH, width: drawWidth, height: canvasHeight }}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={handleGridPointerDown}
                    onPointerMove={handleGridPointerMove}
                    onPointerUp={handleGridPointerUp}
                    className="block touch-none"
                  />
                  {/* GPU-composited playhead line */}
                  <div
                    ref={gridPlayheadElRef}
                    className="pointer-events-none absolute top-0 bottom-0 left-0 w-[2px] -translate-x-px bg-rose-500 will-change-transform"
                    style={{ transform: `translateX(${tickToX(playheadTick)}px)` }}
                  />
                </div>
              </div>

              {/* Velocity Lane synced directly inside horizontal scroll */}
              {bottomOpen && bottomTab === 'velocity' && (
                <div className="sticky bottom-0 z-20 flex border-t border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-[#0b1220]">
                  <div
                    style={{ width: KEY_WIDTH, height: VEL_HEIGHT }}
                    className="sticky left-0 z-30 flex shrink-0 flex-col justify-between border-r border-slate-300 bg-slate-100 p-2 font-mono-wiki text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  >
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Velocidade
                    </span>
                    <div className="flex flex-col text-[9px] tabular-nums">
                      <span>127 máx</span>
                      <span>64 méd</span>
                      <span>1 mín</span>
                    </div>
                  </div>
                  <div style={{ width: canvasWidth, height: VEL_HEIGHT }} className="relative shrink-0">
                    <canvas
                      ref={velCanvasRef}
                      style={{ position: 'sticky', left: KEY_WIDTH, width: drawWidth, height: VEL_HEIGHT }}
                      onPointerDown={handleVelPointerDown}
                      onPointerMove={handleVelPointerMove}
                      onPointerUp={handleVelPointerUp}
                      className="block cursor-ns-resize touch-none"
                    />
                    <div
                      ref={velPlayheadElRef}
                      className="pointer-events-none absolute top-0 bottom-0 left-0 w-[2px] -translate-x-px bg-rose-500 will-change-transform"
                      style={{ transform: `translateX(${tickToX(playheadTick)}px)` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Pro Synth, Drum Kits & Master FX Rack */}
          {synthRackOpen && (
            <SynthRackPanel
              activeTrack={activeTrack}
              bpm={project.bpm}
              masterFx={masterFx}
              arpState={arpState}
              onUpdateTrackPatch={(patch: SynthPatch | undefined) => {
                if (!activeTrack) return;
                updateTrack(activeTrack.id, { synthPatch: patch }, false);
              }}
              onUpdateTrackDrumKit={(kit: DrumKitId) => {
                if (!activeTrack) return;
                updateTrack(activeTrack.id, { drumKit: kit }, false);
              }}
              onUpdateMasterFx={setMasterFx}
              onUpdateArp={setArpState}
              onCommitStepSequence={({ kind, steps, swing }) => {
                if (!activeTrack) return;
                const proj = projectRef.current;
                const barT = ticksPerBar(proj);
                const startBar = Math.floor(Math.max(0, playheadTick) / Math.max(1, barT));
                const baseTick = startBar * barT;
                const stepTicks = Math.max(30, Math.round(proj.ppq / 4));
                const swingOffset = Math.round(stepTicks * swing * 0.42);
                const noteDur = kind === 'drum' ? Math.max(60, Math.round(stepTicks * 0.65)) : Math.max(60, Math.round(stepTicks * 0.85));

                const newNotes: MidiNote[] = steps.map((st) => {
                  const isOffbeat = st.stepIndex % 2 === 1;
                  return {
                    id: makeMidiId('note'),
                    pitch: st.pitch,
                    startTick: baseTick + st.stepIndex * stepTicks + (isOffbeat ? swingOffset : 0),
                    durationTicks: noteDur,
                    velocity: st.velocity,
                  };
                });

                pushHistorySnapshot(proj);
                const minEndBar = startBar + 2;
                setProject((prev) => ({
                  ...prev,
                  totalBars: Math.max(prev.totalBars, minEndBar),
                  tracks: prev.tracks.map((t) =>
                    t.id === activeTrack.id ? { ...t, notes: [...t.notes, ...newNotes] } : t
                  ),
                }));
                setDirty(true);
                flash(
                  'ok',
                  `${newNotes.length} nota(s) do Sequenciador adicionadas no compasso ${startBar + 1}!`
                );
              }}
              onAuditionNote={(pitch) => {
                if (!activeTrack) return;
                midiSynth.previewNote(
                  activeTrack.channel,
                  activeTrack.program,
                  pitch,
                  106,
                  activeTrack.channel === 9 ? 0.35 : 0.65,
                  activeTrack.volume,
                  activeTrack.pan,
                  activeTrack.synthPatch,
                  activeTrack.drumKit
                );
              }}
              onFlash={flash}
              onClose={() => setSynthRackOpen(false)}
            />
          )}

          {/* Collapsible Interactive Computer-Keyboard Piano Dock */}
          {pianoModeEnabled && (
            <PianoKeyboardDock
              octave={pianoOctave}
              velocity={pianoVelocity}
              sustain={pianoSustain}
              chordMode={chordMode}
              isRecording={isRecording}
              activePitches={combinedActivePitches}
              heldPitches={heldPitches}
              onOctaveChange={setPianoOctave}
              onVelocityChange={setPianoVelocity}
              onSustainChange={setPianoSustain}
              onChordModeChange={setChordMode}
              onNoteOn={triggerPianoOn}
              onNoteOff={triggerPianoOff}
              onClose={() => {
                releaseAllLiveKeys(true);
                setPianoModeEnabled(false);
              }}
            />
          )}

          {/* Bottom Tab Bar + Optional Inspector / Events Drawer */}
          <div className="shrink-0 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between px-3 py-1">
              <div className="flex items-center gap-1">
                {(
                  [
                    ['velocity', 'Velocidade', Sliders],
                    ['inspector', 'Inspetor de Nota', Music],
                    ['events', `Eventos (${activeTrack?.notes.length ?? 0})`, ListMusic],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setBottomTab(id);
                      setBottomOpen(true);
                    }}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                      bottomOpen && bottomTab === id
                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                <span
                  ref={hoverInfoElRef}
                  className="hidden font-mono-wiki text-[10px] text-sky-600 md:inline dark:text-sky-400"
                />
                <span>
                  {selectedNoteIds.size > 0
                    ? `${selectedNoteIds.size} selecionada(s)`
                    : activeTrack
                      ? `Faixa: ${activeTrack.name}`
                      : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setBottomOpen((v) => !v)}
                  title={bottomOpen ? 'Recolher painel inferior' : 'Expandir painel inferior'}
                  className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {bottomOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {bottomOpen && bottomTab === 'inspector' && (
              <div className="border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800">
                {!singleSelectedNote || !activeTrack ? (
                  <p className="text-slate-500">
                    Selecione exatamente uma nota no Piano Roll para editar altura, tempo de início, duração e velocidade com precisão.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-end gap-4">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-500">Altura (MIDI 0–127)</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={127}
                          value={singleSelectedNote.pitch}
                          onChange={(e) => {
                            const pitch = clampMidiByte(Number(e.target.value) || 60);
                            mutateActiveNotes((notes) =>
                              notes.map((n) => (n.id === singleSelectedNote.id ? { ...n, pitch } : n))
                            );
                          }}
                          className="w-16 rounded border border-slate-300 bg-white px-2 py-1 font-mono-wiki tabular-nums dark:border-slate-700 dark:bg-slate-800"
                        />
                        <span className="font-mono-wiki text-[11px] font-semibold text-sky-600 dark:text-sky-300">
                          {isDrumActive
                            ? GM_DRUM_MAP[singleSelectedNote.pitch] || midiPitchToName(singleSelectedNote.pitch)
                            : midiPitchToName(singleSelectedNote.pitch)}
                        </span>
                      </div>
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-500">Início (tempo/beat)</span>
                      <input
                        type="number"
                        min={0}
                        step={0.25}
                        value={Number((singleSelectedNote.startTick / project.ppq).toFixed(3))}
                        onChange={(e) => {
                          const startTick = Math.max(0, Math.round((Number(e.target.value) || 0) * project.ppq));
                          mutateActiveNotes((notes) =>
                            notes.map((n) => (n.id === singleSelectedNote.id ? { ...n, startTick } : n))
                          );
                        }}
                        className="w-20 rounded border border-slate-300 bg-white px-2 py-1 font-mono-wiki tabular-nums dark:border-slate-700 dark:bg-slate-800"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-500">Duração (beats)</span>
                      <input
                        type="number"
                        min={0.05}
                        step={0.25}
                        value={Number((singleSelectedNote.durationTicks / project.ppq).toFixed(3))}
                        onChange={(e) => {
                          const durationTicks = Math.max(30, Math.round((Number(e.target.value) || 0.25) * project.ppq));
                          mutateActiveNotes((notes) =>
                            notes.map((n) => (n.id === singleSelectedNote.id ? { ...n, durationTicks } : n))
                          );
                        }}
                        className="w-20 rounded border border-slate-300 bg-white px-2 py-1 font-mono-wiki tabular-nums dark:border-slate-700 dark:bg-slate-800"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-slate-500">
                        Velocidade ({singleSelectedNote.velocity})
                      </span>
                      <input
                        type="range"
                        min={1}
                        max={127}
                        value={singleSelectedNote.velocity}
                        onChange={(e) => {
                          const velocity = clampMidiByte(Number(e.target.value), 1, 127);
                          mutateActiveNotes((notes) =>
                            notes.map((n) => (n.id === singleSelectedNote.id ? { ...n, velocity } : n))
                          );
                        }}
                        className="w-28 cursor-pointer accent-sky-500"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() =>
                        midiSynth.previewNote(
                          activeTrack.channel,
                          activeTrack.program,
                          singleSelectedNote.pitch,
                          singleSelectedNote.velocity,
                          0.35,
                          activeTrack.volume,
                          activeTrack.pan,
                          activeTrack.synthPatch,
                          activeTrack.drumKit
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <Play className="h-3 w-3" />
                      Ouvir
                    </button>

                    <button
                      type="button"
                      onClick={handleDeleteSelectedNotes}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      Excluir
                    </button>
                  </div>
                )}
              </div>
            )}

            {bottomOpen && bottomTab === 'events' && (
              <div className="max-h-40 overflow-y-auto border-t border-slate-200 dark:border-slate-800">
                {sortedActiveNotes.length === 0 ? (
                  <p className="p-4 text-center text-xs text-slate-500">
                    Nenhum evento nesta faixa. Clique no Piano Roll com a ferramenta Lápis para adicionar notas.
                  </p>
                ) : (
                  <table className="w-full border-collapse text-left font-mono-wiki text-[11px] tabular-nums">
                    <thead className="sticky top-0 bg-slate-100 text-[10px] text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                      <tr>
                        <th className="px-3 py-1">Posição</th>
                        <th className="px-3 py-1">Nota</th>
                        <th className="px-3 py-1">Duração</th>
                        <th className="px-3 py-1">Velocidade</th>
                        <th className="px-3 py-1 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                      {sortedActiveNotes.slice(0, 500).map((n) => {
                        const isSel = selectedNoteIds.has(n.id);
                        return (
                          <tr
                            key={n.id}
                            onClick={() => setSelectedNoteIds(new Set([n.id]))}
                            onDoubleClick={() => {
                              playheadRef.current = n.startTick;
                              syncPlayheadDom(n.startTick);
                              setPlayheadTick(n.startTick);
                              if (scrollRef.current) {
                                const px = tickToX(n.startTick);
                                scrollRef.current.scrollLeft = Math.max(0, px - 80);
                              }
                            }}
                            title="Clique duplo para ir até a nota"
                            className={`cursor-pointer ${
                              isSel
                                ? 'bg-sky-500/15'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="px-3 py-1">
                              {formatBarBeatTick(n.startTick, project.ppq, project.timeSigNum, project.timeSigDenom)}
                            </td>
                            <td className="px-3 py-1 font-semibold">
                              {isDrumActive
                                ? GM_DRUM_MAP[n.pitch] || midiPitchToName(n.pitch)
                                : midiPitchToName(n.pitch)}{' '}
                              <span className="font-normal text-slate-400">({n.pitch})</span>
                            </td>
                            <td className="px-3 py-1">
                              {(n.durationTicks / project.ppq).toFixed(2)} b
                            </td>
                            <td className="px-3 py-1">{n.velocity}</td>
                            <td className="px-3 py-1 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  mutateActiveNotes((notes) => notes.filter((x) => x.id !== n.id));
                                }}
                                title="Excluir nota"
                                className="rounded p-0.5 text-slate-400 hover:text-rose-500"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {sortedActiveNotes.length > 500 && (
                        <tr>
                          <td colSpan={5} className="px-3 py-1.5 text-center text-[10px] text-slate-400">
                            Mostrando as primeiras 500 de {sortedActiveNotes.length} notas desta faixa.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <MidiExportDialog
        open={exportDialogOpen}
        project={project}
        masterVolume={masterVolume}
        reverbMix={masterFx.reverbMix}
        masterFx={masterFx}
        onClose={() => setExportDialogOpen(false)}
        onExported={(msg) => flash('ok', msg)}
      />
    </div>
  );
}
