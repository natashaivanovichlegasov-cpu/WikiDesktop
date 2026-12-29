import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  Eye,
  EyeOff,
  Headphones,
  Layers,
  Mic,
  MicOff,
  MonitorUp,
  Radio,
  RefreshCw,
  Settings2,
  Sliders,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_LIVE_OVERLAY,
  LIVE_QUALITY_PRESETS,
  LIVE_SCENE_OPTIONS,
  type LiveIngestServer,
  type LiveOverlaySettings,
  type LivePipCorner,
  type LivePipShape,
  type LiveSceneLayout,
  formatBroadcastDuration,
  formatBytesCompact,
} from '../lib/ytlive/types';

const OVERLAY_STORAGE_KEY = 'wazzima-ytlive-overlay-v1';
const RELAY_URL_STORAGE_KEY = 'wazzima-ytlive-relay-v1';
const ENV_DEFAULT_RELAY_URL = (import.meta.env.VITE_LIVE_RELAY_URL as string | undefined)?.trim() || '';

const FALLBACK_INGEST: LiveIngestServer[] = [
  { id: 'yt-rtmp-a', label: 'YouTube Principal (RTMP)', url: 'rtmp://a.rtmp.youtube.com/live2' },
  { id: 'yt-rtmp-b', label: 'YouTube Backup (RTMP)', url: 'rtmp://b.rtmp.youtube.com/live2' },
  { id: 'yt-rtmps-a', label: 'YouTube Principal (RTMPS TLS)', url: 'rtmps://a.rtmps.youtube.com/live2' },
];

interface RelayEndpoints {
  statusUrl: string;
  wsUrl: string;
  hostLabel: string;
  isExternal: boolean;
  error?: string;
}

function resolveRelayEndpoints(rawUrl: string): RelayEndpoints {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    return {
      statusUrl: '/api/livestream/status',
      wsUrl: `${proto}://${window.location.host}/api/livestream-ws`,
      hostLabel: window.location.host,
      isExternal: false,
    };
  }
  try {
    const withProto = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(parsed.protocol)) {
      return {
        statusUrl: '',
        wsUrl: '',
        hostLabel: trimmed,
        isExternal: true,
        error: 'Use uma URL http(s):// ou ws(s):// válida.',
      };
    }
    if (parsed.username || parsed.password) {
      return {
        statusUrl: '',
        wsUrl: '',
        hostLabel: parsed.host,
        isExternal: true,
        error: 'Não inclua usuário ou senha na URL do servidor relay.',
      };
    }
    const isSecure = parsed.protocol === 'https:' || parsed.protocol === 'wss:';
    const basePath = parsed.pathname.replace(/\/api\/livestream(?:-ws|\/status)\/?$/i, '').replace(/\/+$/, '');
    const httpProto = isSecure ? 'https:' : 'http:';
    const wsProto = isSecure ? 'wss:' : 'ws:';
    return {
      statusUrl: `${httpProto}//${parsed.host}${basePath}/api/livestream/status`,
      wsUrl: `${wsProto}//${parsed.host}${basePath}/api/livestream-ws`,
      hostLabel: parsed.host,
      isExternal: true,
    };
  } catch {
    return {
      statusUrl: '',
      wsUrl: '',
      hostLabel: trimmed,
      isExternal: true,
      error: 'URL do servidor relay inválida.',
    };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawVideoFitted(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  fit: 'contain' | 'cover',
  mirror = false
): void {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return;
  const vRatio = vw / vh;
  const dRatio = dw / dh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;
  let tx = dx;
  let ty = dy;
  let tw = dw;
  let th = dh;

  if (fit === 'cover') {
    if (vRatio > dRatio) {
      sw = vh * dRatio;
      sx = (vw - sw) / 2;
    } else {
      sh = vw / dRatio;
      sy = (vh - sh) / 2;
    }
  } else {
    if (vRatio > dRatio) {
      th = dw / vRatio;
      ty = dy + (dh - th) / 2;
    } else {
      tw = dh * vRatio;
      tx = dx + (dw - tw) / 2;
    }
  }

  ctx.save();
  if (mirror) {
    ctx.translate(tx + tw, ty);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, tw, th);
  } else {
    ctx.drawImage(video, sx, sy, sw, sh, tx, ty, tw, th);
  }
  ctx.restore();
}

function pickRecorderMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=h264,opus',
    'video/webm',
  ];
  for (const m of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
      return m;
    }
  }
  return '';
}

export default function YouTubeLiveWindow() {
  // Devices & sources state
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCamId, setSelectedCamId] = useState('');
  const [selectedMicId, setSelectedMicId] = useState('');

  const [camActive, setCamActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [screenActive, setScreenActive] = useState(false);
  const [sysAudioActive, setSysAudioActive] = useState(false);
  const [screenLabel, setScreenLabel] = useState('');

  // Audio mixer state
  const [micGain, setMicGain] = useState(1.0);
  const [micMuted, setMicMuted] = useState(false);
  const [sysGain, setSysGain] = useState(0.9);
  const [sysMuted, setSysMuted] = useState(false);
  const [monitorAudio, setMonitorAudio] = useState(false);
  const [echoCancel, setEchoCancel] = useState(true);
  const [noiseSuppress, setNoiseSuppress] = useState(true);
  const [micLevel, setMicLevel] = useState(0);
  const [sysLevel, setSysLevel] = useState(0);
  const [masterLevel, setMasterLevel] = useState(0);

  // Scene & Overlay
  const [scene, setScene] = useState<LiveSceneLayout>('screen_pip_cam');
  const [overlay, setOverlay] = useState<LiveOverlaySettings>(() => {
    try {
      const raw = localStorage.getItem(OVERLAY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LiveOverlaySettings>;
        const migratedSubline =
          parsed.subline === 'WAZ Live Studio · YouTube'
            ? DEFAULT_LIVE_OVERLAY.subline
            : parsed.subline;
        return { ...DEFAULT_LIVE_OVERLAY, ...parsed, subline: migratedSubline ?? DEFAULT_LIVE_OVERLAY.subline };
      }
    } catch {
      // ignore
    }
    return DEFAULT_LIVE_OVERLAY;
  });
  const [rightTab, setRightTab] = useState<'stream' | 'overlay' | 'audio'>('stream');
  const [showRelayGuide, setShowRelayGuide] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // YouTube Broadcast state
  const [relayBaseUrl, setRelayBaseUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(RELAY_URL_STORAGE_KEY);
      if (saved !== null) return saved;
    } catch {
      // ignore
    }
    return ENV_DEFAULT_RELAY_URL;
  });
  const [relayInput, setRelayInput] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(RELAY_URL_STORAGE_KEY);
      if (saved !== null) return saved;
    } catch {
      // ignore
    }
    return ENV_DEFAULT_RELAY_URL;
  });
  const [relayCheckKey, setRelayCheckKey] = useState(0);
  const [relayStatus, setRelayStatus] = useState<'checking' | 'ready' | 'no-ffmpeg' | 'unavailable'>('checking');
  const [relayErrorDetail, setRelayErrorDetail] = useState('');
  const [ingestServers, setIngestServers] = useState<LiveIngestServer[]>(FALLBACK_INGEST);
  const [ffmpegAvailable, setFfmpegAvailable] = useState<boolean | null>(null);
  const [selectedIngestUrl, setSelectedIngestUrl] = useState(FALLBACK_INGEST[0].url);
  const [streamKey, setStreamKey] = useState(''); // memory only — never persisted!
  const [showKey, setShowKey] = useState(false);
  const [presetId, setPresetId] = useState('720p30');

  const [streamState, setStreamState] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [streamElapsedSec, setStreamElapsedSec] = useState(0);
  const [streamBytesSent, setStreamBytesSent] = useState(0);

  // Local recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recElapsedSec, setRecElapsedSec] = useState(0);
  const [recBytes, setRecBytes] = useState(0);

  const [statusMsg, setStatusMsg] = useState<{ text: string; tone: 'info' | 'ok' | 'warn' | 'err' } | null>(null);

  const preset = useMemo(
    () => LIVE_QUALITY_PRESETS.find((p) => p.id === presetId) ?? LIVE_QUALITY_PRESETS[0],
    [presetId]
  );

  // Hidden media & compositor refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const camVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);

  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const sysSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micGainNodeRef = useRef<GainNode | null>(null);
  const sysGainNodeRef = useRef<GainNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const sysAnalyserRef = useRef<AnalyserNode | null>(null);
  const masterAnalyserRef = useRef<AnalyserNode | null>(null);
  const masterDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const monitorGainNodeRef = useRef<GainNode | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const liveRecorderRef = useRef<MediaRecorder | null>(null);
  const localRecorderRef = useRef<MediaRecorder | null>(null);
  const localChunksRef = useRef<Blob[]>([]);

  // Latest refs for 60fps compositor loop without restarting
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const isLiveRef = useRef(false);
  isLiveRef.current = streamState === 'live';
  const camActiveRef = useRef(false);
  camActiveRef.current = camActive;
  const screenActiveRef = useRef(false);
  screenActiveRef.current = screenActive;

  const notify = useCallback((text: string, tone: 'info' | 'ok' | 'warn' | 'err' = 'info') => {
    setStatusMsg({ text, tone });
  }, []);

  const copyCommand = useCallback(
    (id: string, value: string) => {
      navigator.clipboard
        ?.writeText(value)
        .then(() => {
          setCopiedKey(id);
          window.setTimeout(() => setCopiedKey((cur) => (cur === id ? null : cur)), 1800);
        })
        .catch(() => {
          notify('Não foi possível copiar automaticamente.', 'warn');
        });
    },
    [notify]
  );

  // Save overlay preferences (never stream key)
  useEffect(() => {
    try {
      localStorage.setItem(OVERLAY_STORAGE_KEY, JSON.stringify(overlay));
    } catch {
      // ignore quota
    }
  }, [overlay]);

  const relayEndpoints = useMemo(() => resolveRelayEndpoints(relayBaseUrl), [relayBaseUrl]);
  const isLikelyStaticHost = useMemo(() => {
    const h = window.location.hostname.toLowerCase();
    return h.endsWith('.vercel.app') || h.endsWith('.netlify.app') || h.endsWith('.pages.dev') || h.endsWith('.github.io');
  }, []);

  // Check backend FFmpeg/WebSocket relay availability & official YouTube ingest list
  useEffect(() => {
    if (relayEndpoints.error || !relayEndpoints.statusUrl) {
      setFfmpegAvailable(false);
      setRelayStatus('unavailable');
      setRelayErrorDetail(relayEndpoints.error || 'URL do relay inválida.');
      return;
    }

    let cancelled = false;
    const ctrl = new AbortController();
    const timeout = window.setTimeout(() => ctrl.abort(), 6000);
    setRelayStatus('checking');
    setRelayErrorDetail('');

    fetch(relayEndpoints.statusUrl, { signal: ctrl.signal, cache: 'no-store' })
      .then(async (r) => {
        const contentType = r.headers.get('content-type') || '';
        if (!r.ok || !contentType.toLowerCase().includes('application/json')) {
          throw new Error(
            r.status === 404
              ? 'Endpoint /api/livestream/status não encontrado neste servidor.'
              : 'Este host não expõe um servidor WebSocket + FFmpeg.'
          );
        }
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        const ok = Boolean(data?.ffmpegAvailable);
        setFfmpegAvailable(ok);
        setRelayStatus(ok ? 'ready' : 'no-ffmpeg');
        setRelayErrorDetail(ok ? '' : 'Servidor conectado, mas o FFmpeg não está instalado no host.');
        if (Array.isArray(data?.ingestServers) && data.ingestServers.length > 0) {
          setIngestServers(data.ingestServers);
          setSelectedIngestUrl((prev) =>
            data.ingestServers.some((s: LiveIngestServer) => s.url === prev)
              ? prev
              : data.ingestServers[0].url
          );
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setFfmpegAvailable(false);
        setRelayStatus('unavailable');
        if (err instanceof Error && err.name === 'AbortError') {
          setRelayErrorDetail(`Tempo esgotado ao contactar ${relayEndpoints.hostLabel}.`);
        } else {
          setRelayErrorDetail(
            err instanceof Error ? err.message : `Não foi possível conectar a ${relayEndpoints.hostLabel}.`
          );
        }
      })
      .finally(() => {
        window.clearTimeout(timeout);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      ctrl.abort();
    };
  }, [relayEndpoints, relayCheckKey]);

  const applyRelayUrl = useCallback(
    (nextRaw: string) => {
      const cleaned = nextRaw.trim();
      setRelayInput(cleaned);
      setRelayBaseUrl(cleaned);
      setRelayCheckKey((k) => k + 1);
      try {
        if (cleaned) localStorage.setItem(RELAY_URL_STORAGE_KEY, cleaned);
        else localStorage.removeItem(RELAY_URL_STORAGE_KEY);
      } catch {
        // ignore quota
      }
      notify(
        cleaned
          ? 'Testando servidor relay externo…'
          : 'Voltando para o servidor relay local desta origem…',
        'info'
      );
    },
    [notify]
  );

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams = list.filter((d) => d.kind === 'videoinput');
      const mics = list.filter((d) => d.kind === 'audioinput');
      setVideoDevices(cams);
      setAudioDevices(mics);
      if (!selectedCamId && cams[0]?.deviceId) setSelectedCamId(cams[0].deviceId);
      if (!selectedMicId && mics[0]?.deviceId) setSelectedMicId(mics[0].deviceId);
    } catch {
      // ignore
    }
  }, [selectedCamId, selectedMicId]);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices]);

  // Initialize shared Web Audio API mixer bus
  const ensureAudioGraph = useCallback(() => {
    if (audioCtxRef.current) {
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
      return audioCtxRef.current;
    }
    const ctx = new AudioContext();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.12;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 1;

    const masterAnalyser = ctx.createAnalyser();
    masterAnalyser.fftSize = 256;

    const dest = ctx.createMediaStreamDestination();

    const monitorGain = ctx.createGain();
    monitorGain.gain.value = monitorAudio ? 0.65 : 0;

    // Gentle inaudible keepalive oscillator so FLV/AAC never stalls with zero audio tracks
    const keepaliveOsc = ctx.createOscillator();
    const keepaliveGain = ctx.createGain();
    keepaliveGain.gain.value = 0.00001;
    keepaliveOsc.connect(keepaliveGain);
    keepaliveGain.connect(compressor);
    keepaliveOsc.start();

    const micGainNode = ctx.createGain();
    micGainNode.gain.value = micMuted ? 0 : micGain;
    const micAnalyser = ctx.createAnalyser();
    micAnalyser.fftSize = 256;
    micGainNode.connect(micAnalyser);
    micAnalyser.connect(compressor);

    const sysGainNode = ctx.createGain();
    sysGainNode.gain.value = sysMuted ? 0 : sysGain;
    const sysAnalyser = ctx.createAnalyser();
    sysAnalyser.fftSize = 256;
    sysGainNode.connect(sysAnalyser);
    sysAnalyser.connect(compressor);

    compressor.connect(masterGain);
    masterGain.connect(masterAnalyser);
    masterAnalyser.connect(dest);
    masterGain.connect(monitorGain);
    monitorGain.connect(ctx.destination);

    audioCtxRef.current = ctx;
    micGainNodeRef.current = micGainNode;
    sysGainNodeRef.current = sysGainNode;
    micAnalyserRef.current = micAnalyser;
    sysAnalyserRef.current = sysAnalyser;
    masterAnalyserRef.current = masterAnalyser;
    masterDestRef.current = dest;
    monitorGainNodeRef.current = monitorGain;
    return ctx;
  }, [micGain, micMuted, sysGain, sysMuted, monitorAudio]);

  // Sync audio mixer gains dynamically
  useEffect(() => {
    if (micGainNodeRef.current) micGainNodeRef.current.gain.value = micMuted ? 0 : micGain;
  }, [micGain, micMuted]);

  useEffect(() => {
    if (sysGainNodeRef.current) sysGainNodeRef.current.gain.value = sysMuted ? 0 : sysGain;
  }, [sysGain, sysMuted]);

  useEffect(() => {
    if (monitorGainNodeRef.current) monitorGainNodeRef.current.gain.value = monitorAudio ? 0.65 : 0;
  }, [monitorAudio]);

  // VU meter polling
  useEffect(() => {
    const buf = new Uint8Array(128);
    const computeRms = (an: AnalyserNode | null): number => {
      if (!an) return 0;
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i += 1) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / buf.length) * 3.2);
    };
    const timer = window.setInterval(() => {
      setMicLevel(micActive && !micMuted ? computeRms(micAnalyserRef.current) : 0);
      setSysLevel(sysAudioActive && !sysMuted ? computeRms(sysAnalyserRef.current) : 0);
      setMasterLevel(computeRms(masterAnalyserRef.current));
    }, 85);
    return () => window.clearInterval(timer);
  }, [micActive, micMuted, sysAudioActive, sysMuted]);

  // Toggle Camera
  const toggleCamera = async () => {
    if (camActive) {
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
      if (camVideoRef.current) camVideoRef.current.srcObject = null;
      setCamActive(false);
      notify('Câmera desconectada.', 'info');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: selectedCamId ? { exact: selectedCamId } : undefined,
          width: { ideal: preset.width },
          height: { ideal: preset.height },
          frameRate: { ideal: preset.fps },
        },
        audio: false,
      });
      camStreamRef.current = stream;
      if (camVideoRef.current) {
        camVideoRef.current.srcObject = stream;
        await camVideoRef.current.play().catch(() => undefined);
      }
      setCamActive(true);
      void refreshDevices();
      notify('Câmera conectada e pronta no palco.', 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Permissão negada.';
      notify(`Não foi possível abrir a câmera: ${msg}`, 'err');
    }
  };

  // Toggle Microphone
  const toggleMic = async () => {
    if (micActive) {
      try {
        micSourceRef.current?.disconnect();
      } catch {
        // ignore
      }
      micSourceRef.current = null;
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      setMicActive(false);
      notify('Microfone desligado.', 'info');
      return;
    }
    try {
      const ctx = ensureAudioGraph();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: selectedMicId ? { exact: selectedMicId } : undefined,
          echoCancellation: echoCancel,
          noiseSuppression: noiseSuppress,
          autoGainControl: true,
        },
        video: false,
      });
      micStreamRef.current = stream;
      const src = ctx.createMediaStreamSource(stream);
      if (micGainNodeRef.current) src.connect(micGainNodeRef.current);
      micSourceRef.current = src;
      setMicActive(true);
      void refreshDevices();
      notify('Microfone conectado ao mixer de áudio.', 'ok');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Permissão negada.';
      notify(`Não foi possível abrir o microfone: ${msg}`, 'err');
    }
  };

  const stopScreenCapture = useCallback(() => {
    try {
      sysSourceRef.current?.disconnect();
    } catch {
      // ignore
    }
    sysSourceRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    if (screenVideoRef.current) screenVideoRef.current.srcObject = null;
    setScreenActive(false);
    setSysAudioActive(false);
    setScreenLabel('');
  }, []);

  // Capture external application window / screen + computer audio
  const toggleScreenCapture = async () => {
    if (screenActive) {
      stopScreenCapture();
      notify('Captura de janela/tela encerrada.', 'info');
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      notify('Seu navegador não suporta captura de janela externa (use Chrome ou Edge).', 'err');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: 'window',
          width: { ideal: preset.width },
          height: { ideal: preset.height },
          frameRate: { ideal: preset.fps },
        } as MediaTrackConstraints,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        } as MediaTrackConstraints,
      });

      screenStreamRef.current = stream;
      const vTrack = stream.getVideoTracks()[0];
      if (vTrack) {
        setScreenLabel(vTrack.label || 'Janela / Tela');
        vTrack.onended = () => {
          stopScreenCapture();
          notify('A janela capturada foi encerrada.', 'info');
        };
      }
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        await screenVideoRef.current.play().catch(() => undefined);
      }
      setScreenActive(true);

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length > 0) {
        const ctx = ensureAudioGraph();
        const audioOnlyStream = new MediaStream(audioTracks);
        const sysSrc = ctx.createMediaStreamSource(audioOnlyStream);
        if (sysGainNodeRef.current) sysSrc.connect(sysGainNodeRef.current);
        sysSourceRef.current = sysSrc;
        setSysAudioActive(true);
        notify('Janela externa + áudio do computador capturados!', 'ok');
      } else {
        setSysAudioActive(false);
        notify(
          'Janela capturada SEM áudio do PC. Para capturar áudio, refaça a captura marcando "Compartilhar áudio" (no Windows/Chrome funciona melhor em Tela Inteira ou Guia).',
          'warn'
        );
      }
    } catch {
      notify('Captura de janela cancelada ou bloqueada.', 'warn');
    }
  };

  // Real-time Canvas Broadcast Compositor
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = preset.width;
    canvas.height = preset.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let stopped = false;
    let timer = 0;

    const renderFrame = () => {
      if (stopped) return;
      const W = canvas.width;
      const H = canvas.height;
      const ov = overlayRef.current;
      const sc = sceneRef.current;
      const camVid = camVideoRef.current;
      const scrVid = screenVideoRef.current;
      const hasCam = camActiveRef.current && camVid && camVid.readyState >= 2;
      const hasScr = screenActiveRef.current && scrVid && scrVid.readyState >= 2;

      // Background
      ctx.fillStyle = ov.bgColor || '#0b1017';
      ctx.fillRect(0, 0, W, H);

      const drawPlaceholder = (x: number, y: number, w: number, h: number) => {
        const grad = ctx.createLinearGradient(x, y, x + w, y + h);
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(1, '#1e1b4b');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        // Subtle studio grid
        ctx.strokeStyle = 'rgba(255,255,255,0.04)';
        ctx.lineWidth = 1;
        const step = Math.round(W / 24);
        ctx.beginPath();
        for (let gx = x; gx < x + w; gx += step) {
          ctx.moveTo(gx, y);
          ctx.lineTo(gx, y + h);
        }
        for (let gy = y; gy < y + h; gy += step) {
          ctx.moveTo(x, gy);
          ctx.lineTo(x + w, gy);
        }
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.textAlign = 'center';
        ctx.font = `700 ${Math.round(H * 0.048)}px system-ui, sans-serif`;
        ctx.fillText(ov.channelName || 'livrewww V0.1', x + w / 2, y + h / 2 - 8);
        ctx.fillStyle = 'rgba(148,163,184,0.8)';
        ctx.font = `500 ${Math.round(H * 0.025)}px monospace`;
        ctx.fillText('Ative Câmera ou Captura de Janela para iniciar', x + w / 2, y + h / 2 + 28);
        ctx.textAlign = 'left';
      };

      const drawPip = (vid: HTMLVideoElement, mirror: boolean) => {
        const pad = Math.round(W * 0.024);
        const pw = Math.round(W * ov.pipScale);
        const ph = ov.pipShape === 'circle' ? pw : Math.round((pw * 9) / 16);
        let px = W - pw - pad;
        let py = H - ph - pad;
        if (ov.pipCorner === 'top-left') {
          px = pad;
          py = pad + (ov.showLiveBadge ? Math.round(H * 0.07) : 0);
        } else if (ov.pipCorner === 'top-right') {
          px = W - pw - pad;
          py = pad;
        } else if (ov.pipCorner === 'bottom-left') {
          px = pad;
          py = H - ph - pad - (ov.showLowerThird ? Math.round(H * 0.13) : 0);
        } else {
          px = W - pw - pad;
          py = H - ph - pad - (ov.showLowerThird ? Math.round(H * 0.02) : 0);
        }

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 18;
        if (ov.pipShape === 'circle') {
          ctx.beginPath();
          ctx.arc(px + pw / 2, py + ph / 2, pw / 2, 0, Math.PI * 2);
          ctx.closePath();
        } else if (ov.pipShape === 'rounded') {
          drawRoundedRect(ctx, px, py, pw, ph, Math.round(pw * 0.06));
        } else {
          ctx.beginPath();
          ctx.rect(px, py, pw, ph);
        }
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.clip();
        drawVideoFitted(ctx, vid, px, py, pw, ph, 'cover', mirror);
        ctx.restore();

        // Crisp accent border
        ctx.save();
        if (ov.pipShape === 'circle') {
          ctx.beginPath();
          ctx.arc(px + pw / 2, py + ph / 2, pw / 2, 0, Math.PI * 2);
          ctx.closePath();
        } else if (ov.pipShape === 'rounded') {
          drawRoundedRect(ctx, px, py, pw, ph, Math.round(pw * 0.06));
        } else {
          ctx.beginPath();
          ctx.rect(px, py, pw, ph);
        }
        ctx.strokeStyle = ov.accentColor || '#ef4444';
        ctx.lineWidth = Math.max(2, Math.round(W * 0.0028));
        ctx.stroke();
        ctx.restore();
      };

      if (!hasCam && !hasScr) {
        drawPlaceholder(0, 0, W, H);
      } else if (sc === 'screen_only') {
        if (hasScr) drawVideoFitted(ctx, scrVid!, 0, 0, W, H, ov.screenFit, false);
        else drawVideoFitted(ctx, camVid!, 0, 0, W, H, 'cover', ov.mirrorCamera);
      } else if (sc === 'cam_only') {
        if (hasCam) drawVideoFitted(ctx, camVid!, 0, 0, W, H, 'cover', ov.mirrorCamera);
        else drawVideoFitted(ctx, scrVid!, 0, 0, W, H, ov.screenFit, false);
      } else if (sc === 'side_by_side') {
        const hw = Math.floor(W / 2);
        const gap = Math.round(W * 0.004);
        if (hasScr) drawVideoFitted(ctx, scrVid!, 0, 0, hw - gap, H, ov.screenFit, false);
        else drawPlaceholder(0, 0, hw - gap, H);
        if (hasCam) drawVideoFitted(ctx, camVid!, hw + gap, 0, W - hw - gap, H, 'cover', ov.mirrorCamera);
        else drawPlaceholder(hw + gap, 0, W - hw - gap, H);
      } else if (sc === 'cam_pip_screen') {
        if (hasCam) drawVideoFitted(ctx, camVid!, 0, 0, W, H, 'cover', ov.mirrorCamera);
        else drawPlaceholder(0, 0, W, H);
        if (hasScr) drawPip(scrVid!, false);
      } else {
        // screen_pip_cam
        if (hasScr) drawVideoFitted(ctx, scrVid!, 0, 0, W, H, ov.screenFit, false);
        else if (hasCam) drawVideoFitted(ctx, camVid!, 0, 0, W, H, 'cover', ov.mirrorCamera);
        if (hasScr && hasCam) drawPip(camVid!, ov.mirrorCamera);
      }

      // Live Badge + Channel Name top-left
      if (ov.showLiveBadge) {
        const pad = Math.round(W * 0.022);
        const bh = Math.round(H * 0.052);
        const badgeText = isLiveRef.current ? '● AO VIVO' : 'PRÉVIA';
        ctx.font = `700 ${Math.round(bh * 0.48)}px system-ui, sans-serif`;
        const bw = ctx.measureText(badgeText).width + bh * 0.8;
        drawRoundedRect(ctx, pad, pad, bw, bh, 6);
        ctx.fillStyle = isLiveRef.current ? '#dc2626' : 'rgba(15,23,42,0.78)';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(badgeText, pad + bh * 0.4, pad + bh * 0.67);

        if (ov.channelName.trim()) {
          const cw = ctx.measureText(ov.channelName.trim()).width + bh * 0.7;
          drawRoundedRect(ctx, pad + bw + 8, pad, cw, bh, 6);
          ctx.fillStyle = 'rgba(15,23,42,0.72)';
          ctx.fill();
          ctx.fillStyle = '#e2e8f0';
          ctx.fillText(ov.channelName.trim(), pad + bw + 8 + bh * 0.35, pad + bh * 0.67);
        }
      }

      // Lower Third Banner
      if (ov.showLowerThird && (ov.headline.trim() || ov.subline.trim())) {
        const padX = Math.round(W * 0.024);
        const padB = Math.round(H * 0.042);
        const boxH = Math.round(H * 0.11);
        const boxW = Math.min(W * 0.56, Math.max(W * 0.28, 420));
        const y0 = H - boxH - padB;

        ctx.save();
        drawRoundedRect(ctx, padX, y0, boxW, boxH, 8);
        ctx.fillStyle = 'rgba(11,16,23,0.84)';
        ctx.fill();
        ctx.fillStyle = ov.accentColor || '#ef4444';
        ctx.fillRect(padX, y0 + 6, Math.max(5, Math.round(W * 0.005)), boxH - 12);

        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${Math.round(boxH * 0.36)}px system-ui, sans-serif`;
        ctx.fillText(ov.headline.trim().slice(0, 44), padX + 20, y0 + boxH * 0.44);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = `500 ${Math.round(boxH * 0.25)}px monospace`;
        ctx.fillText(ov.subline.trim().slice(0, 56), padX + 20, y0 + boxH * 0.78);
        ctx.restore();
      }

      timer = window.setTimeout(renderFrame, Math.round(1000 / preset.fps));
    };

    renderFrame();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [preset.width, preset.height, preset.fps]);

  // Build combined broadcast MediaStream (Canvas video + mixed Web Audio)
  const buildProgramStream = useCallback((): MediaStream | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    ensureAudioGraph();
    const vStream = canvas.captureStream(preset.fps);
    const tracks: MediaStreamTrack[] = [...vStream.getVideoTracks()];
    const mixedAudioTracks = masterDestRef.current?.stream.getAudioTracks() ?? [];
    if (mixedAudioTracks.length > 0) tracks.push(mixedAudioTracks[0]);
    return new MediaStream(tracks);
  }, [ensureAudioGraph, preset.fps]);

  // Timers for live & recording durations
  useEffect(() => {
    if (streamState !== 'live') return;
    const t = window.setInterval(() => setStreamElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [streamState]);

  useEffect(() => {
    if (!isRecording) return;
    const t = window.setInterval(() => setRecElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [isRecording]);

  // Stop live broadcast safely
  const stopLiveStream = useCallback(() => {
    try {
      liveRecorderRef.current?.stop();
    } catch {
      // ignore
    }
    liveRecorderRef.current = null;
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setStreamState('idle');
  }, []);

  // Start REAL YouTube Live RTMP broadcast via /api/livestream-ws -> FFmpeg -> YouTube
  const startLiveStream = () => {
    const key = streamKey.trim();
    if (!key) {
      notify('Informe a chave de transmissão do YouTube Studio antes de entrar ao vivo.', 'warn');
      setRightTab('stream');
      return;
    }
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(key)) {
      notify('Chave de transmissão inválida (verifique se copiou corretamente do YouTube Studio).', 'err');
      return;
    }
    if (relayEndpoints.error || !relayEndpoints.wsUrl) {
      notify(relayEndpoints.error || 'URL do servidor relay inválida.', 'err');
      setRightTab('stream');
      return;
    }
    if (relayStatus === 'unavailable' || ffmpegAvailable === false) {
      const hint = !relayEndpoints.isExternal && isLikelyStaticHost
        ? `Conecte um servidor relay em ${window.location.host} (veja o guia rápido na aba YouTube) para transmitir ao vivo via RTMP, ou use Gravar (.webm) localmente.`
        : relayStatus === 'no-ffmpeg'
        ? `O servidor ${relayEndpoints.hostLabel} não tem FFmpeg disponível. Use a Gravação Local (.webm) ou instale o FFmpeg no host.`
        : `Servidor relay (${relayEndpoints.hostLabel}) ainda não respondeu. Confira o guia na aba YouTube ou use Gravar (.webm).`;
      notify(hint, 'warn');
      setRightTab('stream');
      setShowRelayGuide(true);
      return;
    }

    const programStream = buildProgramStream();
    if (!programStream) {
      notify('Falha ao criar o stream de saída do palco.', 'err');
      return;
    }

    setStreamState('connecting');
    setStreamElapsedSec(0);
    setStreamBytesSent(0);

    let wsFailed = false;
    let ws: WebSocket;
    try {
      ws = new WebSocket(relayEndpoints.wsUrl);
    } catch {
      notify(`Não foi possível abrir WebSocket para ${relayEndpoints.hostLabel}.`, 'err');
      setStreamState('error');
      return;
    }
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'start',
          serverUrl: selectedIngestUrl,
          streamKey: key,
          videoBitrateKbps: preset.videoBitrateKbps,
          audioBitrateKbps: preset.audioBitrateKbps,
          fps: preset.fps,
        })
      );
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type: string;
          message?: string;
          bytesSent?: number;
          elapsedSec?: number;
        };
        if (msg.type === 'live') {
          setStreamState('live');
          notify(msg.message || 'Transmitindo ao vivo para o YouTube!', 'ok');
          // Start feeding MediaRecorder chunks into WS
          const mime = pickRecorderMimeType();
          const rec = new MediaRecorder(programStream, {
            mimeType: mime || undefined,
            videoBitsPerSecond: preset.videoBitrateKbps * 1000,
            audioBitsPerSecond: preset.audioBitrateKbps * 1000,
          });
          rec.ondataavailable = (e) => {
            if (e.data && e.data.size > 0 && ws.readyState === WebSocket.OPEN) {
              void e.data.arrayBuffer().then((buf) => {
                if (ws.readyState === WebSocket.OPEN) ws.send(buf);
              });
            }
          };
          rec.start(500);
          liveRecorderRef.current = rec;
        } else if (msg.type === 'stats') {
          if (typeof msg.bytesSent === 'number') setStreamBytesSent(msg.bytesSent);
          if (typeof msg.elapsedSec === 'number') setStreamElapsedSec(msg.elapsedSec);
        } else if (msg.type === 'error') {
          wsFailed = true;
          notify(msg.message || 'Erro na transmissão ao vivo.', 'err');
          stopLiveStream();
          setStreamState('error');
        } else if (msg.type === 'stopped') {
          stopLiveStream();
          notify(msg.message || 'Transmissão encerrada.', 'info');
        }
      } catch {
        // ignore non-JSON message
      }
    };

    ws.onerror = () => {
      wsFailed = true;
      const errMsg = !relayEndpoints.isExternal && isLikelyStaticHost
        ? `Sem servidor WebSocket/FFmpeg em ${window.location.host} (hospedagem estática). Configure um relay na aba YouTube ou grave em .webm.`
        : `Falha de conexão WebSocket com ${relayEndpoints.hostLabel}. Verifique se o servidor relay está rodando com FFmpeg.`;
      notify(errMsg, 'err');
      stopLiveStream();
      setStreamState('error');
    };

    ws.onclose = () => {
      if (wsRef.current === ws && !wsFailed) {
        stopLiveStream();
      }
    };
  };

  // Toggle Local .webm Recording
  const toggleRecording = () => {
    if (isRecording) {
      try {
        localRecorderRef.current?.stop();
      } catch {
        // ignore
      }
      setIsRecording(false);
      return;
    }
    const stream = buildProgramStream();
    if (!stream) return;
    localChunksRef.current = [];
    setRecBytes(0);
    setRecElapsedSec(0);
    const mime = pickRecorderMimeType();
    const rec = new MediaRecorder(stream, {
      mimeType: mime || undefined,
      videoBitsPerSecond: preset.videoBitrateKbps * 1000,
      audioBitsPerSecond: preset.audioBitrateKbps * 1000,
    });
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        localChunksRef.current.push(e.data);
        setRecBytes((b) => b + e.data.size);
      }
    };
    rec.onstop = () => {
      const blob = new Blob(localChunksRef.current, { type: mime || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `livrewww_v0.1_${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      notify(`Gravação salva (${formatBytesCompact(blob.size)})!`, 'ok');
    };
    rec.start(1000);
    localRecorderRef.current = rec;
    setIsRecording(true);
    notify('Gravação local (.webm) iniciada.', 'ok');
  };

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      stopLiveStream();
      try {
        localRecorderRef.current?.stop();
      } catch {
        // ignore
      }
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      void audioCtxRef.current?.close();
    };
  }, [stopLiveStream]);

  const vuBarColor = (lvl: number) =>
    lvl > 0.85 ? 'bg-rose-500' : lvl > 0.62 ? 'bg-amber-400' : 'bg-emerald-400';

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0b0f16] text-slate-100 select-none text-xs">
      {/* Hidden backing video elements fed into compositor */}
      <video ref={camVideoRef} muted playsInline className="hidden" />
      <video ref={screenVideoRef} muted playsInline className="hidden" />

      {/* Top Broadcast Header */}
      <header className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10 bg-[#111722] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <div className={`h-6 w-6 rounded flex items-center justify-center border ${
            streamState === 'live'
              ? 'bg-red-500/25 border-red-400/60 text-red-400 animate-pulse'
              : 'bg-red-500/15 border-red-400/30 text-red-400'
          }`}>
            <Radio className="h-3.5 w-3.5" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-[11.5px] tracking-tight">livrewww V0.1</span>
              <span className="px-1.5 py-[1px] rounded border border-amber-400/40 bg-amber-500/15 text-amber-300 font-mono text-[8.5px] font-bold uppercase tracking-wider">
                BETA
              </span>
            </div>
            <div className="text-[9px] font-mono text-slate-400">YouTube Live · RTMP & Gravação (Beta)</div>
          </div>
        </div>

        {/* Live Telemetry */}
        <div className="flex items-center gap-2.5 font-mono text-[10.5px] shrink-0">
          <span
            className={`px-2 py-0.5 rounded font-bold uppercase ${
              streamState === 'live'
                ? 'bg-red-600 text-white'
                : streamState === 'connecting'
                ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40'
                : 'bg-white/10 text-slate-400'
            }`}
          >
            {streamState === 'live'
              ? `● AO VIVO ${formatBroadcastDuration(streamElapsedSec)}`
              : streamState === 'connecting'
              ? 'Conectando…'
              : 'Offline'}
          </span>
          {streamState === 'live' && (
            <span className="text-emerald-400 tabular-nums">
              {formatBytesCompact(streamBytesSent)}
            </span>
          )}
          {isRecording && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/40 text-rose-300 tabular-nums">
              <Circle className="h-2 w-2 fill-rose-400" />
              REC {formatBroadcastDuration(recElapsedSec)}
            </span>
          )}
        </div>

        {/* Primary Capture & Broadcast Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleRecording}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border font-medium whitespace-nowrap ${
              isRecording
                ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                : 'border-white/15 hover:bg-white/10 text-slate-200'
            }`}
            title="Gravar transmissão localmente em .webm"
          >
            {isRecording ? <Square className="h-3 w-3 fill-current" /> : <Download className="h-3 w-3" />}
            {isRecording ? 'Parar REC' : 'Gravar'}
          </button>

          {streamState === 'live' || streamState === 'connecting' ? (
            <button
              type="button"
              onClick={stopLiveStream}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-slate-200 text-slate-950 font-bold hover:bg-white whitespace-nowrap"
            >
              <Square className="h-3 w-3 fill-current" />
              Encerrar Live
            </button>
          ) : (
            <button
              type="button"
              onClick={startLiveStream}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-red-600 text-white font-bold hover:bg-red-500 whitespace-nowrap"
            >
              <Radio className="h-3.5 w-3.5" />
              Transmitir ao Vivo
            </button>
          )}
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left: Capture Sources & Scenes */}
        <aside className="w-56 shrink-0 border-r border-white/10 bg-[#0f141e] flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
            {/* Capture Sources */}
            <div className="space-y-1.5">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                Fontes de Captura
              </div>

              <button
                type="button"
                onClick={toggleCamera}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded border text-left transition-colors ${
                  camActive
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                    : 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-300'
                }`}
              >
                <span className="inline-flex items-center gap-2 font-medium text-[11px]">
                  {camActive ? <Camera className="h-3.5 w-3.5 text-emerald-400" /> : <CameraOff className="h-3.5 w-3.5 opacity-60" />}
                  Câmera
                </span>
                <span className="text-[9px] font-mono uppercase">
                  {camActive ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleMic}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded border text-left transition-colors ${
                  micActive
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                    : 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-300'
                }`}
              >
                <span className="inline-flex items-center gap-2 font-medium text-[11px]">
                  {micActive ? <Mic className="h-3.5 w-3.5 text-emerald-400" /> : <MicOff className="h-3.5 w-3.5 opacity-60" />}
                  Microfone
                </span>
                <span className="text-[9px] font-mono uppercase">
                  {micActive ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleScreenCapture}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded border text-left transition-colors ${
                  screenActive
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                    : 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-300'
                }`}
              >
                <span className="inline-flex items-center gap-2 font-medium text-[11px] truncate">
                  <MonitorUp className={`h-3.5 w-3.5 shrink-0 ${screenActive ? 'text-sky-400' : 'opacity-60'}`} />
                  <span className="truncate">Janela + Áudio PC</span>
                </span>
                <span className="text-[9px] font-mono uppercase shrink-0">
                  {screenActive ? 'ON' : 'OFF'}
                </span>
              </button>

              {screenActive && (
                <div className={`rounded border px-2 py-1 text-[9.5px] space-y-0.5 ${
                  sysAudioActive
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                }`}>
                  <div className="font-mono truncate">{screenLabel || 'Janela externa'}</div>
                  <div className="flex items-center gap-1">
                    {sysAudioActive ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <AlertTriangle className="h-3 w-3 shrink-0" />}
                    {sysAudioActive
                      ? 'Áudio do computador ativo!'
                      : 'Sem faixa de áudio (marque "Compartilhar áudio").'}
                  </div>
                </div>
              )}
            </div>

            {/* Scene Layouts */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Layers className="h-3 w-3" />
                Cenas / Layouts
              </div>
              <div className="space-y-1">
                {LIVE_SCENE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScene(opt.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded border text-[10.5px] transition-colors ${
                      scene === opt.id
                        ? 'bg-red-500/20 border-red-400/50 text-red-200 font-semibold'
                        : 'border-transparent hover:bg-white/5 text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Live Audio VU Bars */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                Níveis de Áudio
              </div>
              {[
                { label: 'MIC', val: micLevel, muted: micMuted, toggle: () => setMicMuted((v) => !v) },
                { label: 'PC', val: sysLevel, muted: sysMuted, toggle: () => setSysMuted((v) => !v) },
                { label: 'OUT', val: masterLevel, muted: false, toggle: null },
              ].map((ch) => (
                <div key={ch.label} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[9px] font-mono">
                    <span className={ch.muted ? 'text-rose-400' : 'text-slate-300'}>{ch.label}</span>
                    {ch.toggle && (
                      <button
                        type="button"
                        onClick={ch.toggle}
                        className="opacity-70 hover:opacity-100"
                        title={ch.muted ? 'Ativar som' : 'Mutar'}
                      >
                        {ch.muted ? <VolumeX className="h-3 w-3 text-rose-400" /> : <Volume2 className="h-3 w-3" />}
                      </button>
                    )}
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${vuBarColor(ch.val)}`}
                      style={{ width: `${Math.round(ch.val * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Center: Live Program Monitor */}
        <main className="flex-1 min-w-0 flex flex-col items-center justify-center p-3 bg-[#070a0f] relative overflow-hidden">
          <div className="w-full max-w-5xl aspect-video rounded-md overflow-hidden border border-white/15 bg-black shadow-2xl relative">
            <canvas ref={canvasRef} className="w-full h-full object-contain block" />
          </div>

          {statusMsg && (
            <div
              className={`mt-2.5 max-w-2xl px-3 py-1.5 rounded border text-[10.5px] font-mono flex items-center gap-2 ${
                statusMsg.tone === 'err'
                  ? 'bg-rose-500/15 border-rose-400/50 text-rose-200'
                  : statusMsg.tone === 'warn'
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                  : statusMsg.tone === 'ok'
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                  : 'bg-white/10 border-white/15 text-slate-200'
              }`}
            >
              <span>{statusMsg.text}</span>
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-[10px] font-mono text-slate-400">
            <span>{preset.width}×{preset.height} · {preset.fps} fps</span>
            <span>Vídeo: {preset.videoBitrateKbps} kbps</span>
            <span>Áudio: {preset.audioBitrateKbps} kbps AAC</span>
            {isRecording && <span className="text-rose-400">REC: {formatBytesCompact(recBytes)}</span>}
          </div>
        </main>

        {/* Right: Settings Inspector */}
        <aside className="w-72 shrink-0 border-l border-white/10 bg-[#0f141e] flex flex-col overflow-hidden">
          <div className="grid grid-cols-3 border-b border-white/10 shrink-0 text-[10px] font-medium">
            {(
              [
                { id: 'stream', label: 'YouTube', icon: Settings2 },
                { id: 'overlay', label: 'Visual', icon: Layers },
                { id: 'audio', label: 'Áudio', icon: Sliders },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRightTab(tab.id)}
                  className={`flex flex-col items-center gap-0.5 py-1.5 border-b-2 transition-colors ${
                    rightTab === tab.id
                      ? 'border-red-500 text-red-400'
                      : 'border-transparent opacity-65 hover:opacity-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {rightTab === 'stream' && (
              <div className="space-y-3">
                <div
                  className={`rounded border px-2.5 py-2 text-[10px] space-y-1.5 ${
                    relayStatus === 'ready'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : relayStatus === 'checking'
                      ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5 font-medium">
                      {relayStatus === 'ready' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : relayStatus === 'checking' ? (
                        <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      )}
                      {relayStatus === 'checking'
                        ? 'Verificando servidor relay RTMP…'
                        : relayStatus === 'ready'
                        ? 'Encoder RTMP (FFmpeg H.264/AAC) pronto!'
                        : relayStatus === 'no-ffmpeg'
                        ? 'Relay conectado, sem FFmpeg.'
                        : 'Servidor relay WebSocket indisponível'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRelayCheckKey((k) => k + 1)}
                      className="p-0.5 rounded hover:bg-white/10 shrink-0"
                      title="Testar conexão com o servidor relay novamente"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                  </div>
                  {relayStatus === 'unavailable' && (
                    <div className="space-y-1.5">
                      <p className="text-[9px] text-amber-100/85 leading-snug">
                        {!relayEndpoints.isExternal && isLikelyStaticHost ? (
                          <>
                            <strong>{window.location.host}</strong> serve apenas o site estático (sem WebSocket/FFmpeg). Para ativar a transmissão ao vivo <strong>Beta</strong> fora do AI Studio, conecte um relay externo (Render, Railway, Docker ou PC local) ou use <strong>Gravar (.webm)</strong>.
                          </>
                        ) : (
                          relayErrorDetail || 'Não foi possível contactar o servidor de transmissão.'
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowRelayGuide((v) => !v)}
                        className="text-[9px] font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-2"
                      >
                        {showRelayGuide ? 'Ocultar guia rápido do relay' : 'Ver guia rápido para ativar o relay (Beta)'}
                      </button>
                      {showRelayGuide && (
                        <div className="rounded bg-black/45 border border-amber-400/25 p-2 space-y-2 text-[9px] text-slate-200">
                          <div className="font-semibold text-amber-200">
                            Como conectar o backend RTMP (Render / Railway / Local):
                          </div>
                          {[
                            {
                              id: 'relay-npm',
                              label: '1. Rodar localmente (com FFmpeg):',
                              cmd: 'npm run start:relay',
                            },
                            {
                              id: 'relay-docker',
                              label: '2. Ou via Docker (Render / Railway):',
                              cmd: 'docker build -t livrewww-relay . && docker run -p 8080:8080 livrewww-relay',
                            },
                            {
                              id: 'relay-env',
                              label: '3. Na Vercel, defina a variável:',
                              cmd: 'VITE_LIVE_RELAY_URL=https://sua-url-do-relay',
                            },
                          ].map((item) => (
                            <div key={item.id} className="space-y-0.5">
                              <div className="text-slate-400">{item.label}</div>
                              <div className="flex items-center gap-1 rounded bg-black/60 border border-white/10 px-1.5 py-1">
                                <code className="flex-1 min-w-0 truncate font-mono text-[8.5px] text-emerald-300">
                                  {item.cmd}
                                </code>
                                <button
                                  type="button"
                                  onClick={() => copyCommand(item.id, item.cmd)}
                                  className="p-0.5 rounded hover:bg-white/10 text-slate-300 shrink-0"
                                  title="Copiar comando"
                                >
                                  {copiedKey === item.id ? (
                                    <Check className="h-3 w-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </div>
                            </div>
                          ))}
                          <div className="text-[8.5px] text-slate-400 leading-snug">
                            Depois, cole a URL pública do relay no campo abaixo e clique em <strong>Usar</strong>.
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {relayStatus === 'no-ffmpeg' && relayErrorDetail && (
                    <p className="text-[9px] text-amber-100/85 leading-snug">{relayErrorDetail}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400">Servidor Relay RTMP (opcional)</span>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={relayInput}
                      onChange={(e) => setRelayInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') applyRelayUrl(relayInput);
                      }}
                      disabled={streamState === 'live'}
                      placeholder="Mesmo servidor (ou https://seu-relay.com)"
                      className="flex-1 min-w-0 px-2 py-1 rounded bg-black/40 border border-white/15 font-mono text-[9.5px]"
                    />
                    <button
                      type="button"
                      onClick={() => applyRelayUrl(relayInput)}
                      disabled={streamState === 'live'}
                      className="px-2 py-1 rounded border border-white/15 hover:bg-white/10 text-[9.5px] shrink-0"
                    >
                      Usar
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[8.5px] text-slate-500">
                    <span className="truncate font-mono">Alvo: {relayEndpoints.hostLabel}</span>
                    {relayBaseUrl && (
                      <button
                        type="button"
                        onClick={() => applyRelayUrl('')}
                        className="text-sky-400 hover:underline shrink-0 ml-1"
                      >
                        Usar padrão
                      </button>
                    )}
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">Servidor YouTube (Ingest)</span>
                  <select
                    value={selectedIngestUrl}
                    onChange={(e) => setSelectedIngestUrl(e.target.value)}
                    disabled={streamState === 'live'}
                    className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/15 text-[10.5px]"
                  >
                    {ingestServers.map((s) => (
                      <option key={s.id} value={s.url}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">Chave de Transmissão (Stream Key)</span>
                  <div className="flex gap-1">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={streamKey}
                      onChange={(e) => setStreamKey(e.target.value)}
                      disabled={streamState === 'live'}
                      placeholder="xxxx-xxxx-xxxx-xxxx-xxxx"
                      className="flex-1 min-w-0 px-2 py-1.5 rounded bg-black/40 border border-white/15 font-mono text-[10.5px]"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="px-2 rounded border border-white/15 hover:bg-white/10"
                      title={showKey ? 'Ocultar chave' : 'Mostrar chave'}
                    >
                      {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <p className="text-[9px] text-slate-400 leading-snug">
                    A chave permanece apenas na memória desta sessão e nunca é salva no navegador ou no banco de dados.
                  </p>
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">Qualidade de Saída</span>
                  <select
                    value={presetId}
                    onChange={(e) => setPresetId(e.target.value)}
                    disabled={streamState === 'live' || isRecording}
                    className="w-full px-2 py-1.5 rounded bg-black/40 border border-white/15 text-[10.5px]"
                  >
                    {LIVE_QUALITY_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="rounded border border-white/10 bg-black/25 p-2.5 text-[9.5px] text-slate-300 space-y-1 leading-snug">
                  <div className="font-semibold text-white">Como capturar janela externa + áudio:</div>
                  <div>1. Clique em <strong>Janela + Áudio PC</strong>.</div>
                  <div>2. Escolha a aba <strong>Janela</strong> ou <strong>Tela Inteira</strong> no diálogo do navegador.</div>
                  <div>3. Marque a caixa <strong>Compartilhar áudio</strong> para enviar o som do computador junto com o microfone.</div>
                  <div>4. Cole sua chave do <strong>YouTube Studio → Transmitir ao vivo</strong> e clique em <strong>Transmitir ao Vivo</strong>.</div>
                </div>
              </div>
            )}

            {rightTab === 'overlay' && (
              <div className="space-y-3">
                <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={overlay.showLiveBadge}
                    onChange={(e) => setOverlay((o) => ({ ...o, showLiveBadge: e.target.checked }))}
                    className="accent-red-500"
                  />
                  Selo AO VIVO / Nome do canal
                </label>
                <input
                  type="text"
                  value={overlay.channelName}
                  onChange={(e) => setOverlay((o) => ({ ...o, channelName: e.target.value }))}
                  placeholder="Nome do canal"
                  className="w-full px-2 py-1 rounded bg-black/35 border border-white/15 text-[11px]"
                />

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={overlay.showLowerThird}
                      onChange={(e) => setOverlay((o) => ({ ...o, showLowerThird: e.target.checked }))}
                      className="accent-red-500"
                    />
                    Banner Inferior (Lower Third)
                  </label>
                  <input
                    type="text"
                    value={overlay.headline}
                    onChange={(e) => setOverlay((o) => ({ ...o, headline: e.target.value }))}
                    placeholder="Título principal"
                    className="w-full px-2 py-1 rounded bg-black/35 border border-white/15 text-[11px]"
                  />
                  <input
                    type="text"
                    value={overlay.subline}
                    onChange={(e) => setOverlay((o) => ({ ...o, subline: e.target.value }))}
                    placeholder="Subtítulo / tema"
                    className="w-full px-2 py-1 rounded bg-black/35 border border-white/15 text-[10.5px]"
                  />
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-400">Cor de destaque</span>
                    <input
                      type="color"
                      value={overlay.accentColor}
                      onChange={(e) => setOverlay((o) => ({ ...o, accentColor: e.target.value }))}
                      className="h-6 w-10 rounded border border-white/15 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Ajustes de Câmera / PiP</div>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={overlay.mirrorCamera}
                      onChange={(e) => setOverlay((o) => ({ ...o, mirrorCamera: e.target.checked }))}
                      className="accent-sky-500"
                    />
                    Espelhar câmera horizontalmente
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={overlay.pipCorner}
                      onChange={(e) => setOverlay((o) => ({ ...o, pipCorner: e.target.value as LivePipCorner }))}
                      className="px-1.5 py-1 rounded bg-black/35 border border-white/15 text-[10px]"
                    >
                      <option value="bottom-right">Inf. Direita</option>
                      <option value="bottom-left">Inf. Esquerda</option>
                      <option value="top-right">Sup. Direita</option>
                      <option value="top-left">Sup. Esquerda</option>
                    </select>
                    <select
                      value={overlay.pipShape}
                      onChange={(e) => setOverlay((o) => ({ ...o, pipShape: e.target.value as LivePipShape }))}
                      className="px-1.5 py-1 rounded bg-black/35 border border-white/15 text-[10px]"
                    >
                      <option value="rounded">Arredondado</option>
                      <option value="circle">Circular</option>
                      <option value="rect">Retangular</option>
                    </select>
                  </div>
                  <label className="block space-y-0.5 text-[10px]">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Tamanho PiP</span>
                      <span className="font-mono">{Math.round(overlay.pipScale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.16}
                      max={0.38}
                      step={0.01}
                      value={overlay.pipScale}
                      onChange={(e) => setOverlay((o) => ({ ...o, pipScale: Number(e.target.value) }))}
                      className="w-full accent-sky-500"
                    />
                  </label>
                  <label className="block space-y-1 text-[10px]">
                    <span className="text-slate-400">Ajuste da Janela/Tela</span>
                    <select
                      value={overlay.screenFit}
                      onChange={(e) => setOverlay((o) => ({ ...o, screenFit: e.target.value as 'contain' | 'cover' }))}
                      className="w-full px-2 py-1 rounded bg-black/35 border border-white/15 text-[10.5px]"
                    >
                      <option value="contain">Mostrar inteira (sem cortar)</option>
                      <option value="cover">Preencher tela toda</option>
                    </select>
                  </label>
                </div>
              </div>
            )}

            {rightTab === 'audio' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[9.5px] uppercase tracking-wider text-slate-400">Dispositivos</span>
                  <button
                    type="button"
                    onClick={() => void refreshDevices()}
                    className="inline-flex items-center gap-1 text-[9.5px] text-sky-400 hover:underline"
                  >
                    <RefreshCw className="h-2.5 w-2.5" /> Atualizar
                  </button>
                </div>

                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">Câmera</span>
                  <select
                    value={selectedCamId}
                    onChange={(e) => setSelectedCamId(e.target.value)}
                    disabled={camActive}
                    className="w-full px-2 py-1 rounded bg-black/35 border border-white/15 text-[10px]"
                  >
                    {videoDevices.length === 0 && <option value="">Câmera padrão</option>}
                    {videoDevices.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Câmera ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-400">Microfone</span>
                  <select
                    value={selectedMicId}
                    onChange={(e) => setSelectedMicId(e.target.value)}
                    disabled={micActive}
                    className="w-full px-2 py-1 rounded bg-black/35 border border-white/15 text-[10px]"
                  >
                    {audioDevices.length === 0 && <option value="">Microfone padrão</option>}
                    {audioDevices.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Microfone ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-2 pt-2 border-t border-white/10">
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span>Ganho Microfone</span>
                      <span className="font-mono">{Math.round(micGain * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={micGain}
                      onChange={(e) => setMicGain(Number(e.target.value))}
                      className="w-full accent-emerald-500"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span>Volume Áudio do PC</span>
                      <span className="font-mono">{Math.round(sysGain * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={sysGain}
                      onChange={(e) => setSysGain(Number(e.target.value))}
                      className="w-full accent-sky-500"
                    />
                  </label>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  <label className="flex items-center gap-2 cursor-pointer text-[10.5px]">
                    <input
                      type="checkbox"
                      checked={echoCancel}
                      onChange={(e) => setEchoCancel(e.target.checked)}
                      disabled={micActive}
                      className="accent-emerald-500"
                    />
                    Cancelamento de eco (Mic)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[10.5px]">
                    <input
                      type="checkbox"
                      checked={noiseSuppress}
                      onChange={(e) => setNoiseSuppress(e.target.checked)}
                      disabled={micActive}
                      className="accent-emerald-500"
                    />
                    Supressão de ruído (Mic)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[10.5px] pt-1">
                    <input
                      type="checkbox"
                      checked={monitorAudio}
                      onChange={(e) => setMonitorAudio(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <Headphones className="h-3.5 w-3.5 text-amber-400" />
                    Ouvir retorno (use fones!)
                  </label>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
