import { spawnSync } from 'child_process';
import express, { type Request, type Response } from 'express';
import ffmpeg, { type FfmpegCommand } from 'fluent-ffmpeg';
import http from 'http';
import { PassThrough } from 'stream';
import { WebSocketServer, type WebSocket } from 'ws';

export interface YouTubeIngestOption {
  id: string;
  label: string;
  url: string;
}

/** Strict allowlist of official YouTube Live RTMP/RTMPS ingest endpoints */
const YOUTUBE_INGEST_SERVERS: ReadonlyArray<YouTubeIngestOption> = [
  { id: 'yt-rtmp-a', label: 'YouTube Principal (RTMP)', url: 'rtmp://a.rtmp.youtube.com/live2' },
  { id: 'yt-rtmp-b', label: 'YouTube Backup (RTMP)', url: 'rtmp://b.rtmp.youtube.com/live2' },
  { id: 'yt-rtmps-a', label: 'YouTube Principal (RTMPS TLS)', url: 'rtmps://a.rtmps.youtube.com/live2' },
  { id: 'yt-rtmps-b', label: 'YouTube Backup (RTMPS TLS)', url: 'rtmps://b.rtmps.youtube.com/live2' },
];

const ALLOWED_INGEST_URLS = new Set(YOUTUBE_INGEST_SERVERS.map((s) => s.url));
const STREAM_KEY_RE = /^[A-Za-z0-9_-]{8,128}$/;

const PORT = Math.max(1, Math.min(65535, Number(process.env.PORT) || 8080));
const MAX_ACTIVE_STREAMS = Math.max(
  1,
  Math.min(10, Number(process.env.MAX_ACTIVE_STREAMS) || 2)
);
const MAX_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB safety ceiling per WebSocket frame
const WS_PATH = '/api/livestream-ws';

// Optional comma-separated allowlist (e.g. "https://wikidesktop.vercel.app,http://localhost:3000")
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const ALLOWED_ORIGIN_SET = new Set(ALLOWED_ORIGINS);

function isOriginAllowed(originHeader: string | undefined): boolean {
  if (ALLOWED_ORIGIN_SET.size === 0) return true;
  if (!originHeader) return false;
  return ALLOWED_ORIGIN_SET.has(originHeader.trim().replace(/\/+$/, ''));
}

function applyCorsHeaders(req: Request, res: Response): void {
  const origin = req.headers.origin;
  if (ALLOWED_ORIGIN_SET.size === 0) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

// Optional explicit FFmpeg binary path override via env
const customFfmpegPath = process.env.FFMPEG_PATH?.trim();
if (customFfmpegPath) {
  ffmpeg.setFfmpegPath(customFfmpegPath);
}

let cachedFfmpegAvailable: boolean | null = null;
function checkFfmpegAvailable(): boolean {
  if (cachedFfmpegAvailable !== null) return cachedFfmpegAvailable;
  const bin = customFfmpegPath || 'ffmpeg';
  try {
    const res = spawnSync(bin, ['-version'], { stdio: 'ignore', timeout: 3000 });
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

interface ActiveSession {
  command: FfmpegCommand;
  inputStream: PassThrough;
  kill: () => void;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing sockets
    }
  }
}

function sanitizeFfmpegError(raw: string, streamKey: string): string {
  let cleaned = raw || '';
  if (streamKey) {
    cleaned = cleaned.split(streamKey).join('****');
  }
  cleaned = cleaned.replace(/rtmps?:\/\/[^\s'"]+/gi, '[youtube-ingest]');
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines[lines.length - 1]?.slice(0, 220) || 'Falha no encoder FFmpeg.';
}

// Simple in-memory rate limit for status endpoint
interface RateBucket {
  count: number;
  resetAt: number;
}
const statusRateMap = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 120;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  if (statusRateMap.size > 500) {
    for (const [k, v] of statusRateMap.entries()) {
      if (v.resetAt <= now) statusRateMap.delete(k);
    }
  }
  const bucket = statusRateMap.get(key);
  if (!bucket || bucket.resetAt <= now) {
    statusRateMap.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_MAX_REQ) return false;
  bucket.count += 1;
  return true;
}

const activeSessions = new Set<ActiveSession>();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Minimal security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.get('/', (_req, res) => {
  res.json({
    service: 'livrewww V0.1 (BETA) — YouTube RTMP Relay',
    status: 'ok',
    ffmpegAvailable: checkFfmpegAvailable(),
    activeStreams: activeSessions.size,
    maxStreams: MAX_ACTIVE_STREAMS,
    endpoints: {
      health: '/health',
      status: '/api/livestream/status',
      websocket: WS_PATH,
    },
  });
});

app.get(['/health', '/healthz'], (_req, res) => {
  res.status(200).json({
    ok: true,
    ffmpegAvailable: checkFfmpegAvailable(),
    activeStreams: activeSessions.size,
  });
});

app.options('/api/livestream/status', (req, res) => {
  applyCorsHeaders(req, res);
  res.status(204).end();
});

app.get('/api/livestream/status', (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({ error: 'Muitas solicitações. Tente novamente em instantes.' });
    return;
  }
  applyCorsHeaders(req, res);
  res.json({
    ffmpegAvailable: checkFfmpegAvailable(),
    activeStreams: activeSessions.size,
    maxStreams: MAX_ACTIVE_STREAMS,
    ingestServers: YOUTUBE_INGEST_SERVERS,
  });
});

// Explicit JSON 404 for unknown routes
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint não encontrado.' });
});

const httpServer = http.createServer(app);
const wss = new WebSocketServer({
  noServer: true,
  maxPayload: MAX_CHUNK_BYTES,
});

httpServer.on('upgrade', (req, socket, head) => {
  try {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname !== WS_PATH) {
      socket.destroy();
      return;
    }
    if (!isOriginAllowed(req.headers.origin)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  } catch {
    socket.destroy();
  }
});

wss.on('connection', (ws: WebSocket) => {
  let session: ActiveSession | null = null;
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
    if (session) {
      const active = session;
      session = null;
      activeSessions.delete(active);
      active.kill();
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
        if (session) {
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
        if (activeSessions.size >= MAX_ACTIVE_STREAMS) {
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
            message:
              'Chave de transmissão inválida (use apenas letras, números, "-" ou "_", 8–128 caracteres).',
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

        const inputStream = new PassThrough();
        inputStream.on('error', () => {
          // Handled by FFmpeg error/end events
        });

        let lastStderr = '';
        let killForceTimer: NodeJS.Timeout | null = null;

        const command = ffmpeg(inputStream)
          .inputOptions(['-fflags', '+genpts'])
          .videoCodec('libx264')
          .audioCodec('aac')
          .format('flv')
          .outputOptions([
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
            '-b:a',
            `${audioBitrate}k`,
            '-ar',
            '44100',
            '-ac',
            '2',
          ])
          .output(targetUrl);

        const active: ActiveSession = {
          command,
          inputStream,
          kill: () => {
            try {
              inputStream.end();
            } catch {
              // ignore
            }
            try {
              command.kill('SIGTERM');
            } catch {
              // ignore
            }
            killForceTimer = setTimeout(() => {
              try {
                command.kill('SIGKILL');
              } catch {
                // ignore
              }
            }, 1500);
            killForceTimer.unref();
          },
        };

        command
          .on('stderr', (line: string) => {
            if (line) lastStderr = line;
          })
          .on('start', () => {
            if (cleanedUp) return;
            sendJson(ws, { type: 'live', message: 'Conectado ao servidor RTMP do YouTube Live!' });
            statsTimer = setInterval(() => {
              if (cleanedUp) return;
              sendJson(ws, {
                type: 'stats',
                bytesSent: bytesForwarded,
                elapsedSec: Math.floor((Date.now() - startedAt) / 1000),
              });
            }, 1500);
          })
          .on('error', (err: Error) => {
            if (killForceTimer) clearTimeout(killForceTimer);
            if (cleanedUp) return;
            const detail = sanitizeFfmpegError(lastStderr || err.message, streamKeySecret);
            cleanup(`Transmissão interrompida: ${detail}`, true);
          })
          .on('end', () => {
            if (killForceTimer) clearTimeout(killForceTimer);
            if (cleanedUp) return;
            cleanup('Transmissão finalizada.');
          });

        session = active;
        activeSessions.add(active);
        bytesForwarded = 0;
        startedAt = Date.now();
        cleanedUp = false;

        try {
          command.run();
          console.log(
            `[relay] Transmissão iniciada (${fps}fps, ${videoBitrate}k video, ${audioBitrate}k audio) | ativas=${activeSessions.size}/${MAX_ACTIVE_STREAMS}`
          );
        } catch (err) {
          const detail = sanitizeFfmpegError(
            err instanceof Error ? err.message : 'Erro ao iniciar FFmpeg.',
            streamKeySecret
          );
          cleanup(`Erro ao iniciar encoder FFmpeg: ${detail}`, true);
        }
      }
      return;
    }

    // Binary WebSocket frame -> feed FFmpeg PassThrough input
    if (!session || session.inputStream.destroyed || !session.inputStream.writable) return;
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
    if (buf.length === 0) return;
    bytesForwarded += buf.length;
    try {
      session.inputStream.write(buf);
    } catch {
      // Ignore broken pipe; FFmpeg error/end handlers report status
    }
  });

  ws.on('close', () => cleanup());
  ws.on('error', () => cleanup());
});

// Graceful shutdown (Render / Railway send SIGTERM on redeploy)
let shuttingDown = false;
const shutdown = () => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('[relay] Encerrando servidor e transmissões ativas…');
  for (const s of activeSessions) {
    s.kill();
  }
  activeSessions.clear();
  wss.close();
  httpServer.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2500).unref();
};

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);

httpServer.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[relay] Porta ${PORT} já está em uso.`);
  } else {
    console.error('[relay] Erro no servidor HTTP:', err.message);
  }
  process.exit(1);
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(
    `[relay] livrewww V0.1 (BETA) Relay ouvindo em http://0.0.0.0:${PORT} | ws=${WS_PATH} | ffmpeg=${checkFfmpegAvailable()} | maxStreams=${MAX_ACTIVE_STREAMS}`
  );
  if (ALLOWED_ORIGINS.length > 0) {
    console.log(`[relay] Origens CORS/WS permitidas: ${ALLOWED_ORIGINS.join(', ')}`);
  }
});
