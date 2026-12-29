import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'child_process';
import type { Express } from 'express';
import type http from 'http';
import { WebSocketServer, type WebSocket } from 'ws';

export interface YouTubeIngestOption {
  id: string;
  label: string;
  url: string;
}

/** Strict allowlist of official YouTube Live RTMP/RTMPS ingest servers (prevents SSRF) */
export const YOUTUBE_INGEST_SERVERS: ReadonlyArray<YouTubeIngestOption> = [
  { id: 'yt-rtmp-a', label: 'YouTube Principal (RTMP)', url: 'rtmp://a.rtmp.youtube.com/live2' },
  { id: 'yt-rtmp-b', label: 'YouTube Backup (RTMP)', url: 'rtmp://b.rtmp.youtube.com/live2' },
  { id: 'yt-rtmps-a', label: 'YouTube Principal (RTMPS TLS)', url: 'rtmps://a.rtmps.youtube.com/live2' },
  { id: 'yt-rtmps-b', label: 'YouTube Backup (RTMPS TLS)', url: 'rtmps://b.rtmps.youtube.com/live2' },
];

const ALLOWED_INGEST_URLS = new Set(YOUTUBE_INGEST_SERVERS.map((s) => s.url));
const STREAM_KEY_RE = /^[A-Za-z0-9_-]{8,128}$/;
const MAX_ACTIVE_STREAMS = 2;
const MAX_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB safety ceiling per WS frame

let cachedFfmpegAvailable: boolean | null = null;
function checkFfmpegAvailable(): boolean {
  if (cachedFfmpegAvailable !== null) return cachedFfmpegAvailable;
  try {
    const res = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 3000 });
    cachedFfmpegAvailable = res.status === 0;
  } catch {
    cachedFfmpegAvailable = false;
  }
  return cachedFfmpegAvailable;
}

interface StartControlMessage {
  type: 'start';
  serverUrl?: unknown;
  streamKey?: unknown;
  videoBitrateKbps?: unknown;
  audioBitrateKbps?: unknown;
  fps?: unknown;
}

interface StopControlMessage {
  type: 'stop';
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket send errors
    }
  }
}

function sanitizeFfmpegError(raw: string, streamKey: string): string {
  let cleaned = raw;
  if (streamKey) {
    cleaned = cleaned.split(streamKey).join('****');
  }
  // Strip any accidental RTMP URL credentials/paths
  cleaned = cleaned.replace(/rtmps?:\/\/[^\s'"]+/gi, '[youtube-ingest]');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines[lines.length - 1]?.slice(0, 220) || 'Falha no encoder FFmpeg.';
}

export function attachLiveStreamServer(app: Express, httpServer: http.Server): () => void {
  const activeProcesses = new Set<ChildProcessWithoutNullStreams>();

  app.options('/api/livestream/status', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.status(204).end();
  });

  app.get('/api/livestream/status', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({
      ffmpegAvailable: checkFfmpegAvailable(),
      activeStreams: activeProcesses.size,
      maxStreams: MAX_ACTIVE_STREAMS,
      ingestServers: YOUTUBE_INGEST_SERVERS,
    });
  });

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_CHUNK_BYTES,
  });

  const onUpgrade = (req: http.IncomingMessage, socket: any, head: Buffer) => {
    try {
      const pathname = new URL(req.url || '/', 'http://localhost').pathname;
      if (pathname !== '/api/livestream-ws') return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  };

  httpServer.on('upgrade', onUpgrade);

  wss.on('connection', (ws: WebSocket) => {
    let ffmpeg: ChildProcessWithoutNullStreams | null = null;
    let streamKeySecret = '';
    let bytesForwarded = 0;
    let startedAt = 0;
    let statsTimer: NodeJS.Timeout | null = null;
    let cleanedUp = false;

    const cleanup = (notifyMessage?: string, isError = false) => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (statsTimer) {
        clearInterval(statsTimer);
        statsTimer = null;
      }
      if (ffmpeg) {
        const proc = ffmpeg;
        ffmpeg = null;
        activeProcesses.delete(proc);
        try {
          if (proc.stdin.writable) proc.stdin.end();
        } catch {
          // ignore
        }
        try {
          proc.kill('SIGTERM');
          setTimeout(() => {
            if (!proc.killed) {
              try {
                proc.kill('SIGKILL');
              } catch {
                // ignore
              }
            }
          }, 1500).unref();
        } catch {
          // ignore
        }
      }
      if (notifyMessage) {
        sendJson(ws, { type: isError ? 'error' : 'stopped', message: notifyMessage });
      }
      streamKeySecret = '';
    };

    ws.on('message', (data, isBinary) => {
      if (!isBinary) {
        let msg: StartControlMessage | StopControlMessage;
        try {
          msg = JSON.parse(data.toString('utf8')) as StartControlMessage | StopControlMessage;
        } catch {
          sendJson(ws, { type: 'error', message: 'Mensagem de controle inválida.' });
          return;
        }

        if (msg.type === 'stop') {
          cleanup('Transmissão encerrada pelo usuário.');
          return;
        }

        if (msg.type === 'start') {
          if (ffmpeg) {
            sendJson(ws, { type: 'error', message: 'Já existe uma transmissão ativa nesta sessão.' });
            return;
          }
          if (!checkFfmpegAvailable()) {
            sendJson(ws, {
              type: 'error',
              message: 'FFmpeg não está disponível no servidor para envio RTMP.',
            });
            return;
          }
          if (activeProcesses.size >= MAX_ACTIVE_STREAMS) {
            sendJson(ws, {
              type: 'error',
              message: 'Limite de transmissões simultâneas atingido no servidor.',
            });
            return;
          }

          const serverUrl = typeof msg.serverUrl === 'string' ? msg.serverUrl.trim() : '';
          const streamKey = typeof msg.streamKey === 'string' ? msg.streamKey.trim() : '';
          if (!ALLOWED_INGEST_URLS.has(serverUrl)) {
            sendJson(ws, {
              type: 'error',
              message: 'Servidor de ingestão inválido. Use um endpoint oficial do YouTube Live.',
            });
            return;
          }
          if (!STREAM_KEY_RE.test(streamKey)) {
            sendJson(ws, {
              type: 'error',
              message: 'Chave de transmissão inválida (verifique se contém apenas letras, números, "-" ou "_").',
            });
            return;
          }

          const rawVBitrate = Number(msg.videoBitrateKbps) || 3000;
          const videoBitrate = Math.max(500, Math.min(8000, Math.round(rawVBitrate)));
          const rawABitrate = Number(msg.audioBitrateKbps) || 128;
          const audioBitrate = Math.max(64, Math.min(256, Math.round(rawABitrate)));
          const rawFps = Number(msg.fps) || 30;
          const fps = Math.max(15, Math.min(60, Math.round(rawFps)));
          const gop = fps * 2;

          const targetUrl = `${serverUrl}/${streamKey}`;
          streamKeySecret = streamKey;

          const args = [
            '-hide_banner',
            '-loglevel',
            'warning',
            '-fflags',
            '+genpts',
            '-i',
            'pipe:0',
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-tune',
            'zerolatency',
            '-pix_fmt',
            'yuv420p',
            '-r',
            String(fps),
            '-g',
            String(gop),
            '-keyint_min',
            String(gop),
            '-b:v',
            `${videoBitrate}k`,
            '-maxrate',
            `${Math.round(videoBitrate * 1.15)}k`,
            '-bufsize',
            `${videoBitrate * 2}k`,
            '-c:a',
            'aac',
            '-b:a',
            `${audioBitrate}k`,
            '-ar',
            '44100',
            '-ac',
            '2',
            '-f',
            'flv',
            targetUrl,
          ];

          try {
            const proc = spawn('ffmpeg', args, { shell: false, stdio: ['pipe', 'pipe', 'pipe'] });
            ffmpeg = proc;
            activeProcesses.add(proc);
            bytesForwarded = 0;
            startedAt = Date.now();
            cleanedUp = false;

            let lastStderr = '';
            proc.stderr.on('data', (chunk: Buffer) => {
              const text = chunk.toString('utf8');
              lastStderr = text;
            });

            proc.stdin.on('error', () => {
              // handled by exit/close
            });

            proc.on('error', () => {
              cleanup('Não foi possível iniciar o encoder FFmpeg.', true);
            });

            proc.on('close', (code) => {
              if (cleanedUp) return;
              if (code && code !== 0) {
                const detail = sanitizeFfmpegError(lastStderr, streamKeySecret);
                cleanup(`Transmissão interrompida (código ${code}): ${detail}`, true);
              } else {
                cleanup('Transmissão finalizada.');
              }
            });

            sendJson(ws, { type: 'live', message: 'Conectado ao servidor RTMP do YouTube Live!' });

            statsTimer = setInterval(() => {
              if (cleanedUp) return;
              sendJson(ws, {
                type: 'stats',
                bytesSent: bytesForwarded,
                elapsedSec: Math.floor((Date.now() - startedAt) / 1000),
              });
            }, 1500);
          } catch {
            cleanup('Erro inesperado ao abrir conexão com o YouTube.', true);
          }
        }
        return;
      }

      // Binary media chunk -> forward to ffmpeg stdin
      if (!ffmpeg || !ffmpeg.stdin.writable) return;
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
      if (buf.length === 0) return;
      bytesForwarded += buf.length;
      try {
        ffmpeg.stdin.write(buf);
      } catch {
        // ignore broken pipe; close event handles notification
      }
    });

    ws.on('close', () => cleanup());
    ws.on('error', () => cleanup());
  });

  // Shutdown hook to kill any running ffmpeg processes cleanly
  return () => {
    httpServer.off('upgrade', onUpgrade);
    for (const proc of activeProcesses) {
      try {
        proc.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
    activeProcesses.clear();
    wss.close();
  };
}
