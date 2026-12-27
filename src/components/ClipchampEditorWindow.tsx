import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Copy,
  Download,
  Film,
  FolderPlus,
  Layers,
  LayoutTemplate,
  Magnet,
  Mic,
  Monitor,
  Music,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  RotateCcw,
  Save,
  Scissors,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { AUDIO_SYNTH_LIBRARY, ClipchampAudioEngine } from '../lib/clipchamp/audio';
import { renderFrameToCanvas } from '../lib/clipchamp/renderer';
import {
  createDefaultProject,
  loadSavedProject,
  makeBaseClip,
  PROCEDURAL_SCENES,
  saveProject,
  STICKER_PRESETS,
  TEXT_PRESETS,
  VIDEO_TEMPLATES,
} from '../lib/clipchamp/templates';
import {
  ASPECT_RATIOS,
  DEFAULT_ADJUSTMENTS,
  FILTER_PRESETS,
  formatTimecode,
  TEXT_ANIM_LABELS,
  TRANSITION_LABELS,
  uid,
  type AspectRatioId,
  type AudioSynthId,
  type ClipchampProject,
  type ClipItem,
  type FilterPresetId,
  type MediaAsset,
  type TextAnimId,
  type TrackId,
  type TransitionId,
} from '../lib/clipchamp/types';

export interface ClipchampEditorWindowProps {
  onDirtyChange?: (dirty: boolean) => void;
}

type LeftTab =
  | 'media'
  | 'record'
  | 'templates'
  | 'text'
  | 'transitions'
  | 'filters'
  | 'music'
  | 'elements';

const LEFT_NAV: Array<{ id: LeftTab; label: string; icon: React.ReactNode }> = [
  { id: 'media', label: 'Mídia', icon: <FolderPlus className="h-4 w-4" /> },
  { id: 'record', label: 'Gravar', icon: <Camera className="h-4 w-4" /> },
  { id: 'templates', label: 'Modelos', icon: <LayoutTemplate className="h-4 w-4" /> },
  { id: 'text', label: 'Texto', icon: <Type className="h-4 w-4" /> },
  { id: 'transitions', label: 'Transições', icon: <Wand2 className="h-4 w-4" /> },
  { id: 'filters', label: 'Filtros', icon: <Sparkles className="h-4 w-4" /> },
  { id: 'music', label: 'Música', icon: <Music className="h-4 w-4" /> },
  { id: 'elements', label: 'Elementos', icon: <Layers className="h-4 w-4" /> },
];

const TRACK_META: Array<{ id: TrackId; label: string; height: number; icon: React.ReactNode }> = [
  { id: 'text', label: 'Texto', height: 42, icon: <Type className="h-3.5 w-3.5" /> },
  { id: 'overlay', label: 'Elementos', height: 38, icon: <Layers className="h-3.5 w-3.5" /> },
  { id: 'video', label: 'Vídeo', height: 56, icon: <Film className="h-3.5 w-3.5" /> },
  { id: 'audio', label: 'Áudio', height: 46, icon: <Music className="h-3.5 w-3.5" /> },
];

interface DragState {
  clipId: string;
  mode: 'move' | 'trimLeft' | 'trimRight';
  startX: number;
  origStart: number;
  origDuration: number;
  origTrimStart: number;
}

export const ClipchampEditorWindow: React.FC<ClipchampEditorWindowProps> = ({
  onDirtyChange,
}) => {
  const [project, setProject] = useState<ClipchampProject>(() => loadSavedProject());
  const [history, setHistory] = useState<ClipItem[][]>([]);
  const [future, setFuture] = useState<ClipItem[][]>([]);
  const [activeTab, setActiveTab] = useState<LeftTab>('media');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<'edit' | 'color' | 'fade'>('edit');

  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    () => project.clips[0]?.id ?? null
  );
  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [globalMuted, setGlobalMuted] = useState(false);
  const [mutedTracks, setMutedTracks] = useState<Record<TrackId, boolean>>({
    text: false,
    overlay: false,
    video: false,
    audio: false,
  });
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [pxPerSec, setPxPerSec] = useState(64);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [previewingAudioId, setPreviewingAudioId] = useState<AudioSynthId | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Export dialog state
  const [exportOpen, setExportOpen] = useState(false);
  const [exportRes, setExportRes] = useState<'480p' | '720p' | '1080p'>('720p');
  const [exportFps, setExportFps] = useState<24 | 30 | 60>(30);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);

  // Recording state
  const [recordingMode, setRecordingMode] = useState<'screen' | 'camera' | 'audio' | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioEngineRef = useRef<ClipchampAudioEngine | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const videoCacheRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const audioCacheRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const dragStateRef = useRef<DragState | null>(null);
  const scrubbingRef = useRef(false);
  const exportCancelRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const triggeredSfxRef = useRef<Set<string>>(new Set());
  const playheadRef = useRef(playhead);
  playheadRef.current = playhead;
  const projectRef = useRef(project);
  projectRef.current = project;

  const totalDuration = useMemo(() => {
    const maxEnd = project.clips.reduce((acc, c) => Math.max(acc, c.start + c.duration), 0);
    return Math.max(5, Math.ceil(maxEnd * 10) / 10);
  }, [project.clips]);

  const timelineWidth = useMemo(() => {
    return Math.max(920, Math.ceil((totalDuration + 8) * pxPerSec));
  }, [totalDuration, pxPerSec]);

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? null,
    [project.clips, selectedClipId]
  );

  const aspectInfo = ASPECT_RATIOS[project.aspectRatio];

  const notifyStatus = useCallback((msg: string) => {
    setStatusNote(msg);
    window.setTimeout(() => {
      setStatusNote((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Initialize audio engine & cleanup on unmount
  useEffect(() => {
    audioEngineRef.current = new ClipchampAudioEngine();
    return () => {
      audioEngineRef.current?.dispose();
      audioEngineRef.current = null;
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      videoCacheRef.current.forEach((v) => {
        v.pause();
        v.src = '';
      });
      audioCacheRef.current.forEach((a) => {
        a.pause();
        a.src = '';
      });
    };
  }, []);

  const commitClips = useCallback(
    (updater: (prev: ClipItem[]) => ClipItem[]) => {
      setProject((prev) => {
        const nextClips = updater(prev.clips);
        setHistory((h) => [...h.slice(-39), prev.clips]);
        setFuture([]);
        onDirtyChange?.(true);
        return { ...prev, clips: nextClips, updatedAt: Date.now() };
      });
    },
    [onDirtyChange]
  );

  const updateClipLive = useCallback((id: string, patch: Partial<ClipItem>) => {
    setProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
    onDirtyChange?.(true);
  }, [onDirtyChange]);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setProject((curr) => {
        setFuture((f) => [curr.clips, ...f.slice(0, 39)]);
        return { ...curr, clips: previous };
      });
      return h.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setProject((curr) => {
        setHistory((h) => [...h.slice(-39), curr.clips]);
        return { ...curr, clips: next };
      });
      return f.slice(1);
    });
  }, []);

  const handleSave = useCallback(() => {
    saveProject(projectRef.current);
    onDirtyChange?.(false);
    notifyStatus('Projeto salvo localmente');
  }, [notifyStatus, onDirtyChange]);

  const handleSplitAtPlayhead = useCallback(() => {
    const t = playheadRef.current;
    const target =
      (selectedClipId &&
        projectRef.current.clips.find(
          (c) => c.id === selectedClipId && t > c.start + 0.15 && t < c.start + c.duration - 0.15
        )) ||
      projectRef.current.clips.find(
        (c) => c.track === 'video' && t > c.start + 0.15 && t < c.start + c.duration - 0.15
      );
    if (!target) {
      notifyStatus('Posicione a agulha dentro de um clipe para dividir');
      return;
    }
    const leftDur = Number((t - target.start).toFixed(2));
    const rightDur = Number((target.duration - leftDur).toFixed(2));
    const secondId = uid('clip');
    commitClips((prev) =>
      prev.flatMap((c) => {
        if (c.id !== target.id) return [c];
        return [
          { ...c, duration: leftDur, fadeOut: 0 },
          {
            ...c,
            id: secondId,
            start: t,
            duration: rightDur,
            trimStart: Number((c.trimStart + leftDur * c.speed).toFixed(2)),
            fadeIn: 0,
            transitionIn: 'none',
          },
        ];
      })
    );
    setSelectedClipId(secondId);
    notifyStatus('Clipe dividido');
  }, [commitClips, notifyStatus, selectedClipId]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedClip) return;
    const copyId = uid('clip');
    const clone: ClipItem = {
      ...selectedClip,
      id: copyId,
      start: Number((selectedClip.start + selectedClip.duration).toFixed(2)),
      adjustments: { ...selectedClip.adjustments },
    };
    commitClips((prev) => [...prev, clone]);
    setSelectedClipId(copyId);
    notifyStatus('Clipe duplicado');
  }, [commitClips, notifyStatus, selectedClip]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedClipId) return;
    commitClips((prev) => prev.filter((c) => c.id !== selectedClipId));
    setSelectedClipId(null);
    notifyStatus('Clipe removido');
  }, [commitClips, notifyStatus, selectedClipId]);

  const drawCanvas = useCallback(
    (time: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const assetMap = new Map(assets.map((a) => [a.id, a]));
      const visibleClips = projectRef.current.clips.filter((c) => !mutedTracks[c.track]);
      renderFrameToCanvas(ctx, canvas.width, canvas.height, visibleClips, projectRef.current.bgColor, time, {
        assets: assetMap,
        images: imageCacheRef.current,
        videos: videoCacheRef.current,
      });
    },
    [assets, mutedTracks]
  );

  // Sync HTMLVideoElement & HTMLAudioElement playback positions when scrubbing or playing
  const syncMediaElements = useCallback(
    (time: number, playing: boolean) => {
      for (const clip of projectRef.current.clips) {
        if (!clip.assetId) continue;
        const active = time >= clip.start && time < clip.start + clip.duration;
        const targetTime = Math.max(0, clip.trimStart + (time - clip.start) * clip.speed);

        if (clip.kind === 'video') {
          const vid = videoCacheRef.current.get(clip.assetId);
          if (!vid) continue;
          vid.muted = globalMuted || mutedTracks.video || clip.muted;
          vid.volume = Math.min(1, Math.max(0, clip.volume));
          vid.playbackRate = Math.min(4, Math.max(0.25, clip.speed));
          if (active && playing) {
            if (Math.abs(vid.currentTime - targetTime) > 0.35) {
              vid.currentTime = targetTime;
            }
            if (vid.paused) void vid.play().catch(() => {});
          } else {
            if (!vid.paused) vid.pause();
            if (active && Math.abs(vid.currentTime - targetTime) > 0.08) {
              vid.currentTime = targetTime;
            }
          }
        } else if (clip.kind === 'audio') {
          const aud = audioCacheRef.current.get(clip.assetId);
          if (!aud) continue;
          aud.muted = globalMuted || mutedTracks.audio || clip.muted;
          aud.volume = Math.min(1, Math.max(0, clip.volume));
          aud.playbackRate = Math.min(4, Math.max(0.25, clip.speed));
          if (active && playing) {
            if (Math.abs(aud.currentTime - targetTime) > 0.35) {
              aud.currentTime = targetTime;
            }
            if (aud.paused) void aud.play().catch(() => {});
          } else if (!aud.paused) {
            aud.pause();
          }
        }
      }
    },
    [globalMuted, mutedTracks]
  );

  // Redraw canvas whenever non-playback state changes
  useEffect(() => {
    if (!isPlaying) {
      drawCanvas(playhead);
      syncMediaElements(playhead, false);
    }
  }, [drawCanvas, isPlaying, playhead, project, syncMediaElements]);

  // Real-time playback loop
  useEffect(() => {
    if (!isPlaying) {
      audioEngineRef.current?.stopAll();
      triggeredSfxRef.current.clear();
      return;
    }

    // Start ambient loop if any synth music clip is active at start
    const startMusic = projectRef.current.clips.find(
      (c) =>
        c.track === 'audio' &&
        c.synthId &&
        (c.synthId === 'electronic' ||
          c.synthId === 'lofi' ||
          c.synthId === 'ambient' ||
          c.synthId === 'epic') &&
        !c.muted &&
        !globalMuted &&
        !mutedTracks.audio &&
        playheadRef.current >= c.start &&
        playheadRef.current < c.start + c.duration
    );
    if (startMusic && startMusic.synthId) {
      audioEngineRef.current?.startLoop(startMusic.synthId, startMusic.volume);
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      let next = playheadRef.current + dt;

      if (next >= totalDuration) {
        if (loopEnabled) {
          next = 0;
          triggeredSfxRef.current.clear();
        } else {
          next = totalDuration;
          setPlayhead(next);
          drawCanvas(next);
          syncMediaElements(next, false);
          setIsPlaying(false);
          return;
        }
      }

      // Fire one-shot synth SFX when playhead crosses clip start
      if (!globalMuted && !mutedTracks.audio) {
        for (const c of projectRef.current.clips) {
          if (
            c.track === 'audio' &&
            c.synthId &&
            !c.muted &&
            (c.synthId === 'whoosh' || c.synthId === 'pop' || c.synthId === 'ding' || c.synthId === 'boom') &&
            next >= c.start &&
            next < c.start + 0.15 &&
            !triggeredSfxRef.current.has(c.id)
          ) {
            triggeredSfxRef.current.add(c.id);
            audioEngineRef.current?.triggerOnce(c.synthId, c.volume);
          }
        }
      }

      playheadRef.current = next;
      setPlayhead(next);
      drawCanvas(next);
      syncMediaElements(next, true);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      audioEngineRef.current?.stopAll();
    };
  }, [drawCanvas, globalMuted, isPlaying, loopEnabled, mutedTracks.audio, syncMediaElements, totalDuration]);

  // Global keyboard shortcuts when focused inside editor
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedClipId) {
          e.preventDefault();
          handleDeleteSelected();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    handleDeleteSelected,
    handleDuplicateSelected,
    handleRedo,
    handleSave,
    handleSplitAtPlayhead,
    handleUndo,
    selectedClipId,
  ]);

  // Drag / trim timeline clips
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const st = dragStateRef.current;
      if (st) {
        const dtSec = (e.clientX - st.startX) / pxPerSec;
        const clip = projectRef.current.clips.find((c) => c.id === st.clipId);
        if (!clip) return;

        if (st.mode === 'move') {
          let nextStart = Math.max(0, st.origStart + dtSec);
          if (snapEnabled) {
            const snapTargets = [
              0,
              playheadRef.current,
              ...projectRef.current.clips
                .filter((c) => c.id !== st.clipId)
                .flatMap((c) => [c.start, c.start + c.duration]),
            ];
            for (const target of snapTargets) {
              if (Math.abs(nextStart - target) < 0.16) {
                nextStart = target;
                break;
              }
              if (Math.abs(nextStart + st.origDuration - target) < 0.16) {
                nextStart = Math.max(0, target - st.origDuration);
                break;
              }
            }
          }
          updateClipLive(st.clipId, { start: Number(nextStart.toFixed(2)) });
        } else if (st.mode === 'trimLeft') {
          const maxShift = st.origDuration - 0.35;
          const shift = Math.max(-st.origStart, Math.min(maxShift, dtSec));
          updateClipLive(st.clipId, {
            start: Number((st.origStart + shift).toFixed(2)),
            duration: Number((st.origDuration - shift).toFixed(2)),
            trimStart: Math.max(0, Number((st.origTrimStart + shift * clip.speed).toFixed(2))),
          });
        } else {
          const nextDur = Math.max(0.35, st.origDuration + dtSec);
          updateClipLive(st.clipId, { duration: Number(nextDur.toFixed(2)) });
        }
        return;
      }

      if (scrubbingRef.current && timelineScrollRef.current) {
        const rect = timelineScrollRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left + timelineScrollRef.current.scrollLeft - 116;
        const sec = Math.max(0, Math.min(totalDuration + 4, x / pxPerSec));
        setPlayhead(sec);
      }
    };

    const onUp = () => {
      dragStateRef.current = null;
      scrubbingRef.current = false;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [pxPerSec, snapEnabled, totalDuration, updateClipLive]);

  // Register uploaded files into media library
  const ingestFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      Array.from(files).forEach((file) => {
        const url = URL.createObjectURL(file);
        const id = uid('asset');
        if (file.type.startsWith('image/')) {
          const img = new Image();
          img.onload = () => {
            imageCacheRef.current.set(id, img);
            setAssets((prev) => [
              {
                id,
                name: file.name,
                kind: 'image',
                duration: 5,
                url,
                width: img.naturalWidth,
                height: img.naturalHeight,
                color: '#0284c7',
              },
              ...prev,
            ]);
          };
          img.src = url;
        } else if (file.type.startsWith('video/')) {
          const vid = document.createElement('video');
          vid.preload = 'metadata';
          vid.src = url;
          vid.onloadedmetadata = () => {
            videoCacheRef.current.set(id, vid);
            setAssets((prev) => [
              {
                id,
                name: file.name,
                kind: 'video',
                duration: Number(Math.max(1, vid.duration || 8).toFixed(1)),
                url,
                width: vid.videoWidth,
                height: vid.videoHeight,
                color: '#7c5cff',
              },
              ...prev,
            ]);
          };
        } else if (file.type.startsWith('audio/')) {
          const aud = new Audio();
          aud.preload = 'metadata';
          aud.src = url;
          aud.onloadedmetadata = () => {
            audioCacheRef.current.set(id, aud);
            const dur = Number(Math.max(1, aud.duration || 10).toFixed(1));
            const wf = Array.from({ length: 40 }, (_, i) =>
              Math.min(1, 0.25 + Math.abs(Math.sin(i * 0.7)) * 0.65)
            );
            setAssets((prev) => [
              {
                id,
                name: file.name,
                kind: 'audio',
                duration: dur,
                url,
                color: '#10b981',
                waveform: wf,
              },
              ...prev,
            ]);
          };
        }
      });
      notifyStatus('Mídia adicionada à biblioteca');
    },
    [notifyStatus]
  );

  // Add clip helpers
  const appendToTrack = useCallback(
    (track: TrackId): number => {
      const existing = projectRef.current.clips.filter((c) => c.track === track);
      if (existing.length === 0) return 0;
      return Number(
        existing.reduce((acc, c) => Math.max(acc, c.start + c.duration), 0).toFixed(2)
      );
    },
    []
  );

  const addAssetToTimeline = useCallback(
    (asset: MediaAsset) => {
      const track: TrackId = asset.kind === 'audio' ? 'audio' : 'video';
      const start = appendToTrack(track);
      const clip = makeBaseClip({
        track,
        name: asset.name,
        kind: asset.kind === 'scene' ? 'scene' : asset.kind,
        assetId: asset.id,
        sceneId: asset.sceneId,
        start,
        duration: asset.duration,
        color: asset.color,
        waveform: asset.waveform,
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`${asset.name} na linha do tempo`);
    },
    [appendToTrack, commitClips, notifyStatus]
  );

  const addSceneToTimeline = useCallback(
    (sceneId: (typeof PROCEDURAL_SCENES)[number]['id']) => {
      const def = PROCEDURAL_SCENES.find((s) => s.id === sceneId)!;
      const clip = makeBaseClip({
        track: 'video',
        name: def.name,
        kind: 'scene',
        sceneId: def.id,
        start: appendToTrack('video'),
        duration: def.duration,
        color: def.color,
        transitionIn: 'fade',
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`Cena "${def.name}" adicionada`);
    },
    [appendToTrack, commitClips, notifyStatus]
  );

  const addTextPreset = useCallback(
    (preset: (typeof TEXT_PRESETS)[number]) => {
      const clip = makeBaseClip({
        track: 'text',
        name: preset.label,
        kind: 'text',
        start: playheadRef.current,
        duration: 4,
        color: '#8b5cf6',
        text: preset.text,
        subText: preset.subText,
        fontSize: preset.fontSize,
        textStyle: preset.textStyle,
        textAnim: preset.textAnim,
        posY: preset.posY,
        textColor: preset.textColor,
        bgColor: preset.bgColor,
        fadeOut: 0.3,
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`Texto "${preset.label}" inserido`);
    },
    [commitClips, notifyStatus]
  );

  const addStickerPreset = useCallback(
    (preset: (typeof STICKER_PRESETS)[number]) => {
      const clip = makeBaseClip({
        track: 'overlay',
        name: preset.label,
        kind: 'sticker',
        stickerKind: preset.id,
        start: playheadRef.current,
        duration: 4.5,
        color: preset.color,
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`Elemento "${preset.label}" adicionado`);
    },
    [commitClips, notifyStatus]
  );

  const addSynthAudioToTimeline = useCallback(
    (id: AudioSynthId) => {
      const def = AUDIO_SYNTH_LIBRARY.find((a) => a.id === id)!;
      const clip = makeBaseClip({
        track: 'audio',
        name: def.name,
        kind: 'audio',
        synthId: def.id,
        start: def.category === 'sfx' ? playheadRef.current : 0,
        duration: def.duration,
        color: def.color,
        volume: def.category === 'sfx' ? 0.55 : 0.42,
        waveform: def.waveform,
      });
      commitClips((prev) => [...prev, clip]);
      setSelectedClipId(clip.id);
      notifyStatus(`Áudio "${def.name}" adicionado`);
    },
    [commitClips, notifyStatus]
  );

  const applyTemplate = useCallback(
    (tpl: (typeof VIDEO_TEMPLATES)[number]) => {
      setIsPlaying(false);
      const nextClips = tpl.build();
      setProject((prev) => {
        setHistory((h) => [...h.slice(-39), prev.clips]);
        return {
          ...prev,
          name: tpl.name,
          aspectRatio: tpl.aspectRatio,
          clips: nextClips,
        };
      });
      setPlayhead(0);
      setSelectedClipId(nextClips[0]?.id ?? null);
      onDirtyChange?.(true);
      notifyStatus(`Modelo "${tpl.name}" carregado`);
    },
    [notifyStatus, onDirtyChange]
  );

  const applyTransitionToSelected = useCallback(
    (tId: TransitionId) => {
      const target =
        selectedClip ??
        projectRef.current.clips.find(
          (c) => c.track === 'video' && playheadRef.current >= c.start && playheadRef.current < c.start + c.duration
        );
      if (!target) {
        notifyStatus('Selecione um clipe de vídeo primeiro');
        return;
      }
      commitClips((prev) =>
        prev.map((c) => (c.id === target.id ? { ...c, transitionIn: tId } : c))
      );
      setSelectedClipId(target.id);
      notifyStatus(`Transição: ${TRANSITION_LABELS[tId]}`);
    },
    [commitClips, notifyStatus, selectedClip]
  );

  const applyFilterToSelected = useCallback(
    (fId: FilterPresetId) => {
      const target =
        (selectedClip && selectedClip.track !== 'audio' ? selectedClip : null) ??
        projectRef.current.clips.find(
          (c) => c.track === 'video' && playheadRef.current >= c.start && playheadRef.current < c.start + c.duration
        );
      if (!target) {
        notifyStatus('Selecione um clipe de vídeo ou cena');
        return;
      }
      commitClips((prev) =>
        prev.map((c) => (c.id === target.id ? { ...c, filter: fId } : c))
      );
      setSelectedClipId(target.id);
      notifyStatus(`Filtro: ${FILTER_PRESETS[fId].label}`);
    },
    [commitClips, notifyStatus, selectedClip]
  );

  // Real Screen / Camera / Voice Recording via MediaRecorder
  const startRecording = useCallback(
    async (mode: 'screen' | 'camera' | 'audio') => {
      setRecordError(null);
      try {
        let stream: MediaStream;
        if (mode === 'screen') {
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        } else if (mode === 'camera') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        } else {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
        mediaStreamRef.current = stream;
        const mime = mode === 'audio' ? 'audio/webm' : 'video/webm';
        const recorder = new MediaRecorder(
          stream,
          MediaRecorder.isTypeSupported(mime) ? { mimeType: mime } : undefined
        );
        const chunks: Blob[] = [];
        const startedAt = Date.now();
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => {
          const dur = Math.max(1, Number(((Date.now() - startedAt) / 1000).toFixed(1)));
          const blob = new Blob(chunks, { type: mime });
          const url = URL.createObjectURL(blob);
          const id = uid('rec');
          if (mode === 'audio') {
            const aud = new Audio(url);
            audioCacheRef.current.set(id, aud);
            const asset: MediaAsset = {
              id,
              name: `Gravação de Voz (${dur}s)`,
              kind: 'audio',
              duration: dur,
              url,
              color: '#10b981',
              waveform: Array.from({ length: 32 }, () => 0.25 + Math.random() * 0.65),
            };
            setAssets((p) => [asset, ...p]);
            addAssetToTimeline(asset);
          } else {
            const vid = document.createElement('video');
            vid.src = url;
            vid.preload = 'metadata';
            videoCacheRef.current.set(id, vid);
            const asset: MediaAsset = {
              id,
              name: `${mode === 'screen' ? 'Captura de Tela' : 'Webcam'} (${dur}s)`,
              kind: 'video',
              duration: dur,
              url,
              color: '#7c5cff',
            };
            setAssets((p) => [asset, ...p]);
            addAssetToTimeline(asset);
          }
          stream.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
          setRecordingMode(null);
          setRecordSeconds(0);
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
        setRecordingMode(mode);
        setRecordSeconds(0);
      } catch {
        setRecordError('Permissão negada ou dispositivo indisponível neste navegador.');
      }
    },
    [addAssetToTimeline]
  );

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  useEffect(() => {
    if (!recordingMode) return;
    const t = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [recordingMode]);

  // Real client-side WebM Video Export via Canvas captureStream + MediaRecorder
  const runExport = useCallback(async () => {
    setExportError(null);
    setExportedUrl(null);
    exportCancelRef.current = false;
    setIsPlaying(false);
    setExporting(true);
    setExportProgress(0);

    try {
      const ratio = ASPECT_RATIOS[projectRef.current.aspectRatio];
      const scaleMap = { '480p': 0.66, '720p': 1, '1080p': 1.5 };
      const k = scaleMap[exportRes];
      const w = Math.round((ratio.w * k) / 2) * 2;
      const h = Math.round((ratio.h * k) / 2) * 2;

      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const ctx = off.getContext('2d');
      if (!ctx) throw new Error('Contexto 2D indisponível');

      const stream = off.captureStream(exportFps);
      const preferredTypes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
      const mimeType = preferredTypes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 });
      const chunks: Blob[] = [];

      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
        recorder.onerror = () => reject(new Error('Falha ao codificar vídeo WebM'));
      });

      const assetMap = new Map(assets.map((a) => [a.id, a]));
      const visibleClips = projectRef.current.clips.filter((c) => !mutedTracks[c.track]);
      const frameMs = 1000 / exportFps;
      const dur = totalDuration;
      const totalFrames = Math.max(1, Math.ceil(dur * exportFps));

      recorder.start();
      for (let i = 0; i <= totalFrames; i++) {
        if (exportCancelRef.current) {
          recorder.stop();
          setExporting(false);
          return;
        }
        const t = Math.min(dur, i / exportFps);
        renderFrameToCanvas(ctx, w, h, visibleClips, projectRef.current.bgColor, t, {
          assets: assetMap,
          images: imageCacheRef.current,
          videos: videoCacheRef.current,
        });
        setExportProgress(Math.round((i / totalFrames) * 100));
        await new Promise((r) => window.setTimeout(r, Math.max(8, frameMs * 0.65)));
      }
      recorder.stop();
      const blob = await finished;
      const url = URL.createObjectURL(blob);
      setExportedUrl(url);
      setExporting(false);
      notifyStatus('Vídeo exportado em WebM');
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Erro ao exportar vídeo.');
      setExporting(false);
    }
  }, [assets, exportFps, exportRes, mutedTracks, notifyStatus, totalDuration]);

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    scrubbingRef.current = true;
    const scroller = timelineScrollRef.current;
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const x = e.clientX - rect.left + scroller.scrollLeft - 116;
    setPlayhead(Math.max(0, Math.min(totalDuration + 4, x / pxPerSec)));
  };

  const handleNewProject = () => {
    const fresh = createDefaultProject();
    setProject(fresh);
    setSelectedClipId(fresh.clips[0]?.id ?? null);
    setHistory([]);
    setFuture([]);
    setPlayhead(0);
    setIsPlaying(false);
    onDirtyChange?.(false);
    notifyStatus('Novo projeto iniciado');
  };

  const tickMarks = useMemo(() => {
    const step = pxPerSec < 36 ? 5 : pxPerSec < 75 ? 2 : 1;
    const maxSec = Math.ceil(totalDuration + 8);
    const out: number[] = [];
    for (let s = 0; s <= maxSec; s += step) out.push(s);
    return out;
  }, [pxPerSec, totalDuration]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#14151b] text-[#f1f2f6] select-none">
      {/* Top Studio Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[#2a2c38] bg-[#191a22] px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#7c5cff] text-white">
            <Clapperboard className="h-4 w-4" />
          </div>
          <input
            type="text"
            value={project.name}
            onChange={(e) => {
              setProject((p) => ({ ...p, name: e.target.value }));
              onDirtyChange?.(true);
            }}
            aria-label="Nome do projeto"
            className="w-44 truncate rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-[#f1f2f6] focus:border-[#7c5cff] focus:bg-[#232530] focus:outline-none sm:w-56"
          />
          <button
            type="button"
            onClick={handleNewProject}
            title="Novo projeto"
            className="rounded px-2 py-1 text-xs font-medium text-[#a3a7b8] transition-colors hover:bg-[#252734] hover:text-white whitespace-nowrap shrink-0"
          >
            Novo
          </button>
          {statusNote && (
            <span className="hidden text-xs text-[#a5b4fc] md:inline whitespace-nowrap">
              · {statusNote}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Aspect Ratio Picker */}
          <div className="hidden items-center gap-0.5 rounded-md border border-[#2d2f3c] bg-[#14151b] p-0.5 lg:flex">
            {(Object.keys(ASPECT_RATIOS) as AspectRatioId[]).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => {
                  setProject((p) => ({ ...p, aspectRatio: ratio }));
                  onDirtyChange?.(true);
                }}
                title={ASPECT_RATIOS[ratio].desc}
                className={`rounded px-2 py-1 text-[11px] font-medium tabular-nums transition-colors whitespace-nowrap ${
                  project.aspectRatio === ratio
                    ? 'bg-[#7c5cff] text-white'
                    : 'text-[#a3a7b8] hover:text-white'
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Desfazer (Ctrl+Z)"
            className="rounded p-1.5 text-[#c8cbd8] transition-colors hover:bg-[#252734] disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Refazer (Ctrl+Y)"
            className="rounded p-1.5 text-[#c8cbd8] transition-colors hover:bg-[#252734] disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleSave}
            title="Salvar localmente (Ctrl+S)"
            className="flex items-center gap-1.5 rounded-md border border-[#323544] bg-[#22242e] px-2.5 py-1.5 text-xs font-medium text-[#e6e8f0] transition-colors hover:bg-[#2b2d3a] whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Salvar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setExportedUrl(null);
              setExportError(null);
              setExportOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-md bg-[#7c5cff] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#6a48f5] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar</span>
          </button>
        </div>
      </header>

      {/* Main Middle Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Navigation Rail */}
        <nav className="flex w-[68px] shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-[#2a2c38] bg-[#181921] py-2">
          {LEFT_NAV.map((item) => {
            const active = activeTab === item.id && drawerOpen;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (activeTab === item.id && drawerOpen) setDrawerOpen(false);
                  else {
                    setActiveTab(item.id);
                    setDrawerOpen(true);
                  }
                }}
                className={`flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[10px] font-medium transition-colors ${
                  active
                    ? 'bg-[#2a283d] text-[#c4b5fd]'
                    : 'text-[#9ea3b5] hover:bg-[#22242f] hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Left Contextual Drawer */}
        {drawerOpen && (
          <aside className="flex w-[256px] shrink-0 flex-col border-r border-[#2a2c38] bg-[#1d1e27]">
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#2a2c38] px-3">
              <span className="text-xs font-semibold text-[#e6e8f0]">
                {LEFT_NAV.find((n) => n.id === activeTab)?.label}
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Recolher painel"
                className="rounded p-1 text-[#9ea3b5] hover:bg-[#282a36] hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {activeTab === 'media' && (
                <div className="flex flex-col gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="video/*,image/*,audio/*"
                    onChange={(e) => {
                      ingestFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-2 rounded-md bg-[#7c5cff] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#6a48f5]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Importar mídia</span>
                  </button>
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      ingestFiles(e.dataTransfer.files);
                    }}
                    className="rounded-md border border-dashed border-[#3a3d4d] bg-[#16171f] px-3 py-3 text-center text-[11px] text-[#9ea3b5]"
                  >
                    Arraste vídeos, imagens ou áudios do computador aqui
                  </div>

                  {assets.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <p className="text-[11px] font-medium text-[#8d92a5]">Seus arquivos</p>
                      {assets.map((asset) => (
                        <div
                          key={asset.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-[#2f313f] bg-[#242632] p-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-[#eceef4]">
                              {asset.name}
                            </p>
                            <p className="text-[10px] text-[#9ea3b5] tabular-nums">
                              {asset.kind === 'video' ? 'Vídeo' : asset.kind === 'image' ? 'Imagem' : 'Áudio'} · {asset.duration}s
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => addAssetToTimeline(asset)}
                            title="Adicionar à linha do tempo"
                            className="rounded bg-[#7c5cff] p-1.5 text-white hover:bg-[#6a48f5]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <p className="text-[11px] font-medium text-[#8d92a5]">Cenas animadas prontas</p>
                    <div className="grid grid-cols-1 gap-2">
                      {PROCEDURAL_SCENES.map((scene) => (
                        <button
                          key={scene.id}
                          type="button"
                          onClick={() => addSceneToTimeline(scene.id)}
                          className="group flex items-center gap-2.5 rounded-md border border-[#2e303e] bg-[#232531] p-1.5 text-left transition-colors hover:border-[#7c5cff]"
                        >
                          <div
                            className="h-10 w-16 shrink-0 rounded"
                            style={{ background: scene.preview }}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-[#f1f2f6]">
                              {scene.name}
                            </p>
                            <p className="text-[10px] text-[#9ea3b5] tabular-nums">
                              {scene.duration}s · Cena
                            </p>
                          </div>
                          <Plus className="h-3.5 w-3.5 shrink-0 text-[#9ea3b5] group-hover:text-white" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'record' && (
                <div className="flex flex-col gap-2.5">
                  <p className="text-xs text-[#a3a7b8]">
                    Capture diretamente no navegador e insira na linha do tempo.
                  </p>
                  {recordingMode ? (
                    <div className="flex flex-col gap-3 rounded-md border border-[#dc2626]/50 bg-[#2a191b] p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#fca5a5]">
                          Gravando {recordingMode === 'screen' ? 'tela' : recordingMode === 'camera' ? 'câmera' : 'áudio'}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-white">
                          {formatTimecode(recordSeconds)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="flex items-center justify-center gap-2 rounded-md bg-[#dc2626] px-3 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c]"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span>Parar e adicionar</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void startRecording('screen')}
                        className="flex items-center gap-3 rounded-md border border-[#2f3241] bg-[#242632] p-3 text-left transition-colors hover:border-[#7c5cff]"
                      >
                        <Monitor className="h-5 w-5 shrink-0 text-[#a5b4fc]" />
                        <div>
                          <p className="text-xs font-semibold text-white">Gravar tela</p>
                          <p className="text-[11px] text-[#9ea3b5]">Janela, aba ou monitor</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void startRecording('camera')}
                        className="flex items-center gap-3 rounded-md border border-[#2f3241] bg-[#242632] p-3 text-left transition-colors hover:border-[#7c5cff]"
                      >
                        <Camera className="h-5 w-5 shrink-0 text-[#38bdf8]" />
                        <div>
                          <p className="text-xs font-semibold text-white">Gravar câmera</p>
                          <p className="text-[11px] text-[#9ea3b5]">Webcam + microfone</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void startRecording('audio')}
                        className="flex items-center gap-3 rounded-md border border-[#2f3241] bg-[#242632] p-3 text-left transition-colors hover:border-[#7c5cff]"
                      >
                        <Mic className="h-5 w-5 shrink-0 text-[#34d399]" />
                        <div>
                          <p className="text-xs font-semibold text-white">Gravar narração</p>
                          <p className="text-[11px] text-[#9ea3b5]">Áudio para a trilha</p>
                        </div>
                      </button>
                    </>
                  )}
                  {recordError && (
                    <p className="rounded-md border border-[#7f1d1d] bg-[#2a1517] p-2.5 text-[11px] text-[#fca5a5]">
                      {recordError}
                    </p>
                  )}
                </div>
              )}

              {activeTab === 'templates' && (
                <div className="flex flex-col gap-2.5">
                  <p className="text-[11px] text-[#9ea3b5]">
                    Substitui a linha do tempo por um modelo pronto editável.
                  </p>
                  {VIDEO_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="group flex flex-col overflow-hidden rounded-md border border-[#2e303e] bg-[#232531] text-left transition-colors hover:border-[#7c5cff]"
                    >
                      <div
                        className="flex h-20 w-full items-center justify-center text-sm font-bold text-white"
                        style={{ background: tpl.preview }}
                      >
                        {tpl.aspectRatio}
                      </div>
                      <div className="p-2.5">
                        <p className="text-xs font-semibold text-[#f1f2f6]">{tpl.name}</p>
                        <p className="text-[11px] text-[#9ea3b5]">{tpl.subtitle}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {activeTab === 'text' && (
                <div className="flex flex-col gap-2">
                  {TEXT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => addTextPreset(preset)}
                      className="group flex items-center justify-between gap-2 rounded-md border border-[#2f313f] bg-[#242632] p-2.5 text-left transition-colors hover:border-[#7c5cff]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">{preset.label}</p>
                        <p className="truncate text-[11px] text-[#9ea3b5]">
                          {preset.text} · {TEXT_ANIM_LABELS[preset.textAnim]}
                        </p>
                      </div>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-[#9ea3b5] group-hover:text-white" />
                    </button>
                  ))}
                </div>
              )}

              {activeTab === 'transitions' && (
                <div className="flex flex-col gap-2">
                  <p className="text-[11px] text-[#9ea3b5]">
                    Clique para aplicar na entrada do clipe selecionado.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(TRANSITION_LABELS) as TransitionId[]).map((tId) => {
                      const active = selectedClip?.transitionIn === tId;
                      return (
                        <button
                          key={tId}
                          type="button"
                          onClick={() => applyTransitionToSelected(tId)}
                          className={`rounded-md border px-2 py-3 text-center text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                              : 'border-[#2f313f] bg-[#242632] text-[#d5d7e0] hover:border-[#7c5cff]'
                          }`}
                        >
                          {TRANSITION_LABELS[tId]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'filters' && (
                <div className="flex flex-col gap-2">
                  <p className="text-[11px] text-[#9ea3b5]">
                    Aplica instantaneamente ao clipe visual selecionado.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(FILTER_PRESETS) as FilterPresetId[]).map((fId) => {
                      const preset = FILTER_PRESETS[fId];
                      const active = selectedClip?.filter === fId;
                      return (
                        <button
                          key={fId}
                          type="button"
                          onClick={() => applyFilterToSelected(fId)}
                          className={`overflow-hidden rounded-md border text-left transition-colors ${
                            active
                              ? 'border-[#7c5cff] bg-[#2f294a]'
                              : 'border-[#2f313f] bg-[#242632] hover:border-[#7c5cff]'
                          }`}
                        >
                          <div className="h-12 w-full" style={{ background: preset.preview }} />
                          <p className="truncate px-2 py-1.5 text-[11px] font-medium text-[#eceef4]">
                            {preset.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'music' && (
                <div className="flex flex-col gap-2">
                  <p className="text-[11px] text-[#9ea3b5]">
                    Trilhas e efeitos sintetizados localmente sem direitos autorais.
                  </p>
                  {AUDIO_SYNTH_LIBRARY.map((a) => {
                    const playingThis = previewingAudioId === a.id;
                    return (
                      <div
                        key={a.id}
                        className="flex items-center gap-2 rounded-md border border-[#2f313f] bg-[#242632] p-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (playingThis) {
                              audioEngineRef.current?.stopAll();
                              setPreviewingAudioId(null);
                            } else {
                              audioEngineRef.current?.startLoop(a.id, 0.45);
                              setPreviewingAudioId(a.id);
                            }
                          }}
                          title={playingThis ? 'Parar prévia' : 'Ouvir prévia'}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#323544] text-white hover:bg-[#7c5cff]"
                        >
                          {playingThis ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-[#eceef4]">{a.name}</p>
                          <p className="text-[10px] text-[#9ea3b5] tabular-nums">
                            {a.category === 'music' ? `Música · ${a.bpm} BPM` : 'Efeito SFX'} · {a.duration}s
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => addSynthAudioToTimeline(a.id)}
                          title="Adicionar à trilha de áudio"
                          className="rounded bg-[#7c5cff] p-1.5 text-white hover:bg-[#6a48f5]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {activeTab === 'elements' && (
                <div className="flex flex-col gap-2">
                  {STICKER_PRESETS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => addStickerPreset(st)}
                      className="group flex items-center justify-between gap-2 rounded-md border border-[#2f313f] bg-[#242632] p-2.5 text-left transition-colors hover:border-[#7c5cff]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-6 w-6 shrink-0 rounded"
                          style={{ backgroundColor: st.color }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">{st.label}</p>
                          <p className="truncate text-[11px] text-[#9ea3b5]">{st.desc}</p>
                        </div>
                      </div>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-[#9ea3b5] group-hover:text-white" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Center Video Preview Stage */}
        <main className="flex min-w-0 flex-1 flex-col bg-[#0e0f14]">
          <div className="flex min-h-0 flex-1 items-center justify-center p-4">
            <canvas
              ref={canvasRef}
              width={aspectInfo.w}
              height={aspectInfo.h}
              onClick={() => setIsPlaying((p) => !p)}
              className="max-h-full max-w-full cursor-pointer rounded border border-[#2a2c38] bg-black shadow-2xl"
              style={{
                aspectRatio: `${aspectInfo.w} / ${aspectInfo.h}`,
              }}
            />
          </div>

          {/* Playback Transport Strip */}
          <div className="flex h-11 shrink-0 items-center justify-between border-t border-[#262834] bg-[#16171f] px-4">
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-[#cfd2df]">
              <span>{formatTimecode(playhead)}</span>
              <span className="text-[#6c7082]">/</span>
              <span className="text-[#8e92a6]">{formatTimecode(totalDuration)}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPlayhead((p) => Math.max(0, p - 5))}
                title="Voltar 5s"
                className="rounded p-1.5 text-[#c8cbd8] hover:bg-[#252734] hover:text-white"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isPlaying && playhead >= totalDuration - 0.05) setPlayhead(0);
                  setIsPlaying((p) => !p);
                }}
                title="Reproduzir / Pausar (Espaço)"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f1f2f6] text-[#11131a] transition-colors hover:bg-white"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setPlayhead((p) => Math.min(totalDuration, p + 5))}
                title="Avançar 5s"
                className="rounded p-1.5 text-[#c8cbd8] hover:bg-[#252734] hover:text-white"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setLoopEnabled((v) => !v)}
                title="Repetir reprodução"
                className={`rounded p-1.5 transition-colors ${
                  loopEnabled ? 'bg-[#2f294a] text-[#c4b5fd]' : 'text-[#9ea3b5] hover:bg-[#252734] hover:text-white'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setGlobalMuted((v) => !v)}
                title={globalMuted ? 'Ativar áudio' : 'Silenciar tudo'}
                className={`rounded p-1.5 transition-colors ${
                  globalMuted ? 'bg-[#3b1d22] text-[#fca5a5]' : 'text-[#9ea3b5] hover:bg-[#252734] hover:text-white'
                }`}
              >
                {globalMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                title="Alternar painel de propriedades"
                className="rounded p-1.5 text-[#9ea3b5] hover:bg-[#252734] hover:text-white"
              >
                {inspectorOpen ? (
                  <PanelRightClose className="h-3.5 w-3.5" />
                ) : (
                  <PanelRightOpen className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </main>

        {/* Right Contextual Properties Inspector */}
        {inspectorOpen && (
          <aside className="flex w-[256px] shrink-0 flex-col border-l border-[#2a2c38] bg-[#1d1e27]">
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-[#2a2c38] px-3">
              <span className="truncate text-xs font-semibold text-[#e6e8f0]">
                {selectedClip ? selectedClip.name : 'Propriedades'}
              </span>
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#8e92a6]" />
            </div>

            {selectedClip ? (
              <>
                <div className="flex shrink-0 border-b border-[#2a2c38] px-2 pt-1.5">
                  {(
                    [
                      { id: 'edit', label: 'Editar' },
                      { id: 'color', label: 'Cor' },
                      { id: 'fade', label: 'Fade' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setInspectorTab(tab.id)}
                      className={`flex-1 border-b-2 pb-1.5 text-[11px] font-medium transition-colors ${
                        inspectorTab === tab.id
                          ? 'border-[#7c5cff] text-white'
                          : 'border-transparent text-[#8e92a6] hover:text-[#d5d7e0]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3 text-xs">
                  {inspectorTab === 'edit' && (
                    <>
                      {selectedClip.kind === 'text' && (
                        <>
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] text-[#9ea3b5]">Texto principal</span>
                            <textarea
                              rows={2}
                              value={selectedClip.text ?? ''}
                              onChange={(e) => updateClipLive(selectedClip.id, { text: e.target.value })}
                              className="rounded border border-[#323544] bg-[#14151c] px-2 py-1.5 text-xs text-white focus:border-[#7c5cff] focus:outline-none"
                            />
                          </label>
                          {selectedClip.textStyle === 'lowerThird' && (
                            <label className="flex flex-col gap-1">
                              <span className="text-[11px] text-[#9ea3b5]">Subtítulo</span>
                              <input
                                type="text"
                                value={selectedClip.subText ?? ''}
                                onChange={(e) => updateClipLive(selectedClip.id, { subText: e.target.value })}
                                className="rounded border border-[#323544] bg-[#14151c] px-2 py-1 text-xs text-white focus:border-[#7c5cff] focus:outline-none"
                              />
                            </label>
                          )}
                          <div className="grid grid-cols-2 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="text-[11px] text-[#9ea3b5]">Cor</span>
                              <input
                                type="color"
                                value={selectedClip.textColor ?? '#f8fafc'}
                                onChange={(e) => updateClipLive(selectedClip.id, { textColor: e.target.value })}
                                className="h-7 w-full cursor-pointer rounded border border-[#323544] bg-[#14151c]"
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-[11px] text-[#9ea3b5]">Animação</span>
                              <select
                                value={selectedClip.textAnim ?? 'fade'}
                                onChange={(e) =>
                                  updateClipLive(selectedClip.id, { textAnim: e.target.value as TextAnimId })
                                }
                                className="h-7 rounded border border-[#323544] bg-[#14151c] px-1.5 text-[11px] text-white"
                              >
                                {(Object.keys(TEXT_ANIM_LABELS) as TextAnimId[]).map((id) => (
                                  <option key={id} value={id}>
                                    {TEXT_ANIM_LABELS[id]}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Tamanho</span>
                              <span className="tabular-nums">{selectedClip.fontSize ?? 52}px</span>
                            </div>
                            <input
                              type="range"
                              min={18}
                              max={110}
                              value={selectedClip.fontSize ?? 52}
                              onChange={(e) =>
                                updateClipLive(selectedClip.id, { fontSize: Number(e.target.value) })
                              }
                              className="accent-[#7c5cff]"
                            />
                          </label>
                        </>
                      )}

                      {selectedClip.kind !== 'audio' && (
                        <>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Escala</span>
                              <span className="tabular-nums">{Math.round(selectedClip.scale * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0.4}
                              max={2.4}
                              step={0.05}
                              value={selectedClip.scale}
                              onChange={(e) => updateClipLive(selectedClip.id, { scale: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Posição X</span>
                              <span className="tabular-nums">{selectedClip.posX}%</span>
                            </div>
                            <input
                              type="range"
                              min={-45}
                              max={45}
                              value={selectedClip.posX}
                              onChange={(e) => updateClipLive(selectedClip.id, { posX: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Posição Y</span>
                              <span className="tabular-nums">{selectedClip.posY}%</span>
                            </div>
                            <input
                              type="range"
                              min={-45}
                              max={45}
                              value={selectedClip.posY}
                              onChange={(e) => updateClipLive(selectedClip.id, { posY: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Opacidade</span>
                              <span className="tabular-nums">{Math.round(selectedClip.opacity * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0.05}
                              max={1}
                              step={0.05}
                              value={selectedClip.opacity}
                              onChange={(e) => updateClipLive(selectedClip.id, { opacity: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Rotação</span>
                              <span className="tabular-nums">{selectedClip.rotation}°</span>
                            </div>
                            <input
                              type="range"
                              min={-180}
                              max={180}
                              value={selectedClip.rotation}
                              onChange={(e) => updateClipLive(selectedClip.id, { rotation: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </label>
                        </>
                      )}

                      {(selectedClip.kind === 'video' || selectedClip.kind === 'audio' || selectedClip.kind === 'scene') && (
                        <>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Velocidade</span>
                              <span className="tabular-nums">{selectedClip.speed.toFixed(2)}x</span>
                            </div>
                            <input
                              type="range"
                              min={0.25}
                              max={4}
                              step={0.05}
                              value={selectedClip.speed}
                              onChange={(e) => updateClipLive(selectedClip.id, { speed: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                              <span>Volume</span>
                              <span className="tabular-nums">{Math.round(selectedClip.volume * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={1.5}
                              step={0.05}
                              value={selectedClip.volume}
                              onChange={(e) => updateClipLive(selectedClip.id, { volume: Number(e.target.value) })}
                              className="accent-[#7c5cff]"
                            />
                          </label>
                        </>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        {selectedClip.kind !== 'audio' && (
                          <button
                            type="button"
                            onClick={() => updateClipLive(selectedClip.id, { flipH: !selectedClip.flipH })}
                            className={`flex-1 rounded border py-1.5 text-[11px] font-medium ${
                              selectedClip.flipH
                                ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                                : 'border-[#323544] bg-[#242632] text-[#c8cbd8]'
                            }`}
                          >
                            Espelhar H
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => updateClipLive(selectedClip.id, { muted: !selectedClip.muted })}
                          className={`flex-1 rounded border py-1.5 text-[11px] font-medium ${
                            selectedClip.muted
                              ? 'border-[#dc2626] bg-[#3b1d22] text-[#fca5a5]'
                              : 'border-[#323544] bg-[#242632] text-[#c8cbd8]'
                          }`}
                        >
                          {selectedClip.muted ? 'Silenciado' : 'Silenciar'}
                        </button>
                      </div>
                    </>
                  )}

                  {inspectorTab === 'color' && (
                    <>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-[#9ea3b5]">Filtro</span>
                        <select
                          value={selectedClip.filter}
                          onChange={(e) =>
                            updateClipLive(selectedClip.id, { filter: e.target.value as FilterPresetId })
                          }
                          className="h-8 rounded border border-[#323544] bg-[#14151c] px-2 text-xs text-white"
                        >
                          {(Object.keys(FILTER_PRESETS) as FilterPresetId[]).map((id) => (
                            <option key={id} value={id}>
                              {FILTER_PRESETS[id].label}
                            </option>
                          ))}
                        </select>
                      </label>
                      {(
                        [
                          { key: 'brightness', label: 'Brilho', min: 20, max: 200, unit: '%' },
                          { key: 'contrast', label: 'Contraste', min: 20, max: 200, unit: '%' },
                          { key: 'saturation', label: 'Saturação', min: 0, max: 200, unit: '%' },
                          { key: 'hueRotate', label: 'Matiz', min: -180, max: 180, unit: '°' },
                          { key: 'blur', label: 'Desfoque', min: 0, max: 10, unit: 'px' },
                          { key: 'vignette', label: 'Vinheta', min: 0, max: 100, unit: '%' },
                        ] as const
                      ).map((row) => (
                        <label key={row.key} className="flex flex-col gap-1">
                          <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                            <span>{row.label}</span>
                            <span className="tabular-nums">
                              {selectedClip.adjustments[row.key]}
                              {row.unit}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={row.min}
                            max={row.max}
                            value={selectedClip.adjustments[row.key]}
                            onChange={(e) =>
                              updateClipLive(selectedClip.id, {
                                adjustments: {
                                  ...selectedClip.adjustments,
                                  [row.key]: Number(e.target.value),
                                },
                              })
                            }
                            className="accent-[#7c5cff]"
                          />
                        </label>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateClipLive(selectedClip.id, {
                            filter: 'none',
                            adjustments: { ...DEFAULT_ADJUSTMENTS },
                          })
                        }
                        className="mt-1 flex items-center justify-center gap-1.5 rounded border border-[#323544] bg-[#242632] py-1.5 text-[11px] font-medium text-[#d5d7e0] hover:bg-[#2d303f]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Redefinir cor</span>
                      </button>
                    </>
                  )}

                  {inspectorTab === 'fade' && (
                    <>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-[#9ea3b5]">Transição de entrada</span>
                        <select
                          value={selectedClip.transitionIn}
                          onChange={(e) =>
                            updateClipLive(selectedClip.id, { transitionIn: e.target.value as TransitionId })
                          }
                          className="h-8 rounded border border-[#323544] bg-[#14151c] px-2 text-xs text-white"
                        >
                          {(Object.keys(TRANSITION_LABELS) as TransitionId[]).map((id) => (
                            <option key={id} value={id}>
                              {TRANSITION_LABELS[id]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                          <span>Fade In</span>
                          <span className="tabular-nums">{selectedClip.fadeIn.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={selectedClip.fadeIn}
                          onChange={(e) => updateClipLive(selectedClip.id, { fadeIn: Number(e.target.value) })}
                          className="accent-[#7c5cff]"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <div className="flex justify-between text-[11px] text-[#9ea3b5]">
                          <span>Fade Out</span>
                          <span className="tabular-nums">{selectedClip.fadeOut.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={selectedClip.fadeOut}
                          onChange={(e) => updateClipLive(selectedClip.id, { fadeOut: Number(e.target.value) })}
                          className="accent-[#7c5cff]"
                        />
                      </label>
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-4 text-center text-xs text-[#8e92a6]">
                Selecione um clipe na linha do tempo para ajustar cor, movimento, velocidade e áudio.
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Multi-Track Timeline */}
      <section className="flex h-[248px] shrink-0 flex-col border-t border-[#2a2c38] bg-[#171820]">
        {/* Timeline Toolbar */}
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#252734] px-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleSplitAtPlayhead}
              title="Dividir na agulha (S)"
              className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#d5d7e0] hover:bg-[#252734] hover:text-white"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Dividir</span>
            </button>
            <button
              type="button"
              onClick={handleDuplicateSelected}
              disabled={!selectedClip}
              title="Duplicar clipe (Ctrl+D)"
              className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#d5d7e0] hover:bg-[#252734] hover:text-white disabled:opacity-35"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Duplicar</span>
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              disabled={!selectedClip}
              title="Excluir clipe (Del)"
              className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#fca5a5] hover:bg-[#3b1d22] disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Excluir</span>
            </button>
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              title="Alinhamento magnético"
              className={`ml-1 flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                snapEnabled ? 'bg-[#2f294a] text-[#c4b5fd]' : 'text-[#9ea3b5] hover:bg-[#252734]'
              }`}
            >
              <Magnet className="h-3.5 w-3.5" />
              <span>Ímã</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#9ea3b5]">
            <span>Zoom</span>
            <input
              type="range"
              min={24}
              max={160}
              value={pxPerSec}
              onChange={(e) => setPxPerSec(Number(e.target.value))}
              className="w-24 accent-[#7c5cff]"
            />
            <button
              type="button"
              onClick={() => setPxPerSec(64)}
              className="rounded px-1.5 py-0.5 text-[11px] text-[#d5d7e0] hover:bg-[#252734]"
            >
              Ajustar
            </button>
          </div>
        </div>

        {/* Scrollable Tracks Grid */}
        <div
          ref={timelineScrollRef}
          className="relative flex-1 overflow-x-auto overflow-y-auto"
        >
          <div className="relative min-w-full" style={{ width: `${timelineWidth + 116}px` }}>
            {/* Time Ruler Row */}
            <div className="sticky top-0 z-20 flex h-6 border-b border-[#262834] bg-[#1a1b24]">
              <div className="sticky left-0 z-30 flex w-[116px] shrink-0 items-center border-r border-[#262834] bg-[#1a1b24] px-2.5 text-[10px] font-medium text-[#8e92a6]">
                Trilhas
              </div>
              <div
                onPointerDown={handleRulerPointerDown}
                className="relative flex-1 cursor-ew-resize"
              >
                {tickMarks.map((s) => (
                  <div
                    key={s}
                    style={{ left: `${s * pxPerSec}px` }}
                    className="absolute top-0 flex h-full flex-col justify-between border-l border-[#303344] pl-1 text-[10px] tabular-nums text-[#8e92a6]"
                  >
                    <span>{formatTimecode(s).slice(0, 5)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Track Rows */}
            {TRACK_META.map((track) => {
              const trackClips = project.clips.filter((c) => c.track === track.id);
              const isMuted = mutedTracks[track.id];
              return (
                <div
                  key={track.id}
                  style={{ height: `${track.height}px` }}
                  className="flex border-b border-[#232530]"
                >
                  <div className="sticky left-0 z-20 flex w-[116px] shrink-0 items-center justify-between border-r border-[#262834] bg-[#1b1c26] px-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#cfd2df]">
                      {track.icon}
                      <span>{track.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setMutedTracks((m) => ({ ...m, [track.id]: !m[track.id] }))
                      }
                      title={isMuted ? 'Mostrar/ativar trilha' : 'Ocultar/silenciar trilha'}
                      className={`rounded p-1 ${
                        isMuted ? 'text-[#f87171]' : 'text-[#8e92a6] hover:text-white'
                      }`}
                    >
                      {isMuted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                    </button>
                  </div>

                  <div
                    className={`relative flex-1 bg-[#14151b] ${isMuted ? 'opacity-45' : ''}`}
                    onPointerDown={(e) => {
                      if (e.target === e.currentTarget) {
                        setSelectedClipId(null);
                      }
                    }}
                  >
                    {trackClips.map((clip) => {
                      const selected = clip.id === selectedClipId;
                      const widthPx = Math.max(20, clip.duration * pxPerSec);
                      return (
                        <div
                          key={clip.id}
                          style={{
                            left: `${clip.start * pxPerSec}px`,
                            width: `${widthPx}px`,
                            backgroundColor: clip.color,
                          }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                            dragStateRef.current = {
                              clipId: clip.id,
                              mode: 'move',
                              startX: e.clientX,
                              origStart: clip.start,
                              origDuration: clip.duration,
                              origTrimStart: clip.trimStart,
                            };
                          }}
                          className={`group absolute top-1 bottom-1 flex cursor-grab flex-col justify-center overflow-hidden rounded-md px-2 active:cursor-grabbing ${
                            selected ? 'ring-2 ring-white z-10' : 'opacity-90 hover:opacity-100'
                          }`}
                        >
                          {/* Waveform preview for audio clips */}
                          {clip.kind === 'audio' && clip.waveform && (
                            <div className="pointer-events-none absolute inset-0 flex items-center gap-[2px] px-1 opacity-40">
                              {clip.waveform.map((amp, idx) => (
                                <div
                                  key={idx}
                                  style={{ height: `${Math.round(amp * 80)}%` }}
                                  className="min-w-[2px] flex-1 rounded-full bg-white"
                                />
                              ))}
                            </div>
                          )}

                          <span className="relative z-10 truncate text-[11px] font-semibold text-white drop-shadow">
                            {clip.name}
                          </span>
                          <span className="relative z-10 text-[9px] tabular-nums text-white/80">
                            {clip.duration.toFixed(1)}s
                          </span>

                          {/* Left & right trim handles */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setSelectedClipId(clip.id);
                              dragStateRef.current = {
                                clipId: clip.id,
                                mode: 'trimLeft',
                                startX: e.clientX,
                                origStart: clip.start,
                                origDuration: clip.duration,
                                origTrimStart: clip.trimStart,
                              };
                            }}
                            title="Aparar início"
                            className="absolute top-0 bottom-0 left-0 w-2 cursor-col-resize bg-white/0 transition-colors hover:bg-white/60"
                          />
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setSelectedClipId(clip.id);
                              dragStateRef.current = {
                                clipId: clip.id,
                                mode: 'trimRight',
                                startX: e.clientX,
                                origStart: clip.start,
                                origDuration: clip.duration,
                                origTrimStart: clip.trimStart,
                              };
                            }}
                            title="Aparar fim"
                            className="absolute top-0 right-0 bottom-0 w-2 cursor-col-resize bg-white/0 transition-colors hover:bg-white/60"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Playhead Indicator Line */}
            <div
              style={{ left: `${116 + playhead * pxPerSec}px` }}
              className="pointer-events-none absolute top-0 bottom-0 z-30 w-[2px] bg-[#f8fafc]"
            >
              <div className="h-3 w-3 -translate-x-[5px] rounded-b bg-[#f8fafc]" />
            </div>
          </div>
        </div>
      </section>

      {/* Export Modal */}
      {exportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#323544] bg-[#1c1d26] p-5 text-white shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold">Exportar vídeo</h2>
              <button
                type="button"
                onClick={() => {
                  if (exporting) exportCancelRef.current = true;
                  setExportOpen(false);
                }}
                aria-label="Fechar"
                className="rounded p-1 text-[#9ea3b5] hover:bg-[#2a2c38] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 flex flex-col gap-3 text-xs">
              <div className="flex justify-between rounded-md bg-[#14151c] px-3 py-2 text-[#c8cbd8]">
                <span>Duração total</span>
                <span className="font-mono tabular-nums text-white">
                  {formatTimecode(totalDuration)} · {project.aspectRatio}
                </span>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-[#9ea3b5]">Qualidade</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['480p', '720p', '1080p'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={exporting}
                      onClick={() => setExportRes(r)}
                      className={`rounded-md border py-2 text-xs font-semibold transition-colors ${
                        exportRes === r
                          ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                          : 'border-[#2f313f] bg-[#242632] text-[#c8cbd8]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-[#9ea3b5]">Quadros por segundo</p>
                <div className="grid grid-cols-3 gap-2">
                  {([24, 30, 60] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      disabled={exporting}
                      onClick={() => setExportFps(f)}
                      className={`rounded-md border py-2 text-xs font-semibold tabular-nums transition-colors ${
                        exportFps === f
                          ? 'border-[#7c5cff] bg-[#2f294a] text-white'
                          : 'border-[#2f313f] bg-[#242632] text-[#c8cbd8]'
                      }`}
                    >
                      {f} FPS
                    </button>
                  ))}
                </div>
              </div>

              {exporting && (
                <div className="flex flex-col gap-1.5 rounded-md bg-[#14151c] p-3">
                  <div className="flex justify-between text-[11px] text-[#c8cbd8]">
                    <span>Renderizando vídeo WebM…</span>
                    <span className="tabular-nums text-white">{exportProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#2a2c38]">
                    <div
                      className="h-full bg-[#7c5cff] transition-all"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {exportError && (
                <p className="rounded-md border border-[#7f1d1d] bg-[#2a1517] p-2.5 text-[11px] text-[#fca5a5]">
                  {exportError}
                </p>
              )}

              {exportedUrl && (
                <div className="flex flex-col gap-2 rounded-md border border-[#166534] bg-[#14291e] p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#86efac]">
                    <Check className="h-4 w-4" />
                    <span>Vídeo pronto para download!</span>
                  </div>
                  <a
                    href={exportedUrl}
                    download={`${project.name.replace(/\s+/g, '_') || 'video'}.webm`}
                    className="flex items-center justify-center gap-2 rounded-md bg-[#16a34a] py-2 text-xs font-semibold text-white hover:bg-[#15803d]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar arquivo .webm</span>
                  </a>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  if (exporting) exportCancelRef.current = true;
                  setExportOpen(false);
                }}
                className="rounded-md border border-[#323544] bg-[#242632] px-3 py-1.5 text-xs font-medium text-[#d5d7e0] hover:bg-[#2d303f]"
              >
                {exporting ? 'Cancelar' : 'Fechar'}
              </button>
              {!exporting && !exportedUrl && (
                <button
                  type="button"
                  onClick={() => void runExport()}
                  className="flex items-center gap-1.5 rounded-md bg-[#7c5cff] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#6a48f5]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                  <span>Iniciar exportação</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
