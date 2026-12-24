import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const ALLOWED_VOICES = new Set<string>([
  'en-US-AvaMultilingualNeural',
  'en-US-AndrewMultilingualNeural',
  'en-US-EmmaMultilingualNeural',
  'en-US-BrianMultilingualNeural',
  'en-GB-SoniaNeural',
  'en-GB-RyanNeural',
  'zh-CN-XiaoxiaoNeural',
  'zh-CN-YunxiNeural',
]);

const ENGINE_NAME = 'msedge-tts';
const MAX_TEXT_LENGTH = 500;
const MIN_RATE = 0.6;
const MAX_RATE = 1.5;
const SYNTHESIS_TIMEOUT_MS = 6000;
const LRU_MAX_ENTRIES = 400;

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function clampAndBucketRate(rawRate: string | null): number {
  const parsed = rawRate === null || rawRate === '' ? 1.0 : Number(rawRate);
  const safe = Number.isFinite(parsed) ? parsed : 1.0;
  const clamped = Math.min(MAX_RATE, Math.max(MIN_RATE, safe));
  return Math.round(clamped * 20) / 20;
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

function sendAudio(res: ServerResponse, audio: Buffer, cacheStatus: 'HIT' | 'MISS'): void {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Content-Length', String(audio.length));
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-TTS-Cache', cacheStatus);
  res.end(audio);
}

async function synthesizeNeuralMp3(text: string, voice: string, rate: number): Promise<Buffer> {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: SYNTHESIS_TIMEOUT_MS,
    synthesisTimeoutMs: SYNTHESIS_TIMEOUT_MS,
  });

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

  const synthesisPromise = (async (): Promise<Buffer> => {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(escapeXml(text), { rate });
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const audio = Buffer.concat(chunks);
    if (audio.length < 256) {
      throw new Error('Neural TTS returned empty or truncated audio');
    }
    return audio;
  })();

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timeoutHandle = setTimeout(() => {
      try {
        tts.close();
      } catch {
        // ignore close errors during timeout
      }
      reject(new Error(`Neural TTS synthesis timed out after ${SYNTHESIS_TIMEOUT_MS}ms`));
    }, SYNTHESIS_TIMEOUT_MS);
  });

  try {
    return await Promise.race([synthesisPromise, timeoutPromise]);
  } finally {
    if (timeoutHandle !== undefined) {
      clearTimeout(timeoutHandle);
    }
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

export function neuralTtsPlugin(): Plugin {
  const cacheDir = path.resolve(process.cwd(), '.tts-cache');
  const memoryCache = new Map<string, Buffer>();
  const inFlight = new Map<string, Promise<Buffer>>();
  let diskCacheCount = 0;

  const ensureCacheDir = (): void => {
    try {
      if (!fs.existsSync(cacheDir)) {
        fs.mkdirSync(cacheDir, { recursive: true });
      }
      diskCacheCount = fs.readdirSync(cacheDir).filter((f) => f.endsWith('.mp3')).length;
    } catch {
      diskCacheCount = 0;
    }
  };

  const getFromLru = (key: string): Buffer | undefined => {
    const existing = memoryCache.get(key);
    if (!existing) return undefined;
    memoryCache.delete(key);
    memoryCache.set(key, existing);
    return existing;
  };

  const putInLru = (key: string, value: Buffer): void => {
    if (memoryCache.has(key)) {
      memoryCache.delete(key);
    } else if (memoryCache.size >= LRU_MAX_ENTRIES) {
      const oldestKey = memoryCache.keys().next().value;
      if (oldestKey !== undefined) {
        memoryCache.delete(oldestKey);
      }
    }
    memoryCache.set(key, value);
  };

  const attachMiddleware = (middlewares: Connect.Server): void => {
    ensureCacheDir();

    middlewares.use((req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
      const rawUrl = req.url;
      if (!rawUrl || !rawUrl.startsWith('/api/tts')) {
        next();
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'Method Not Allowed' });
        return;
      }

      const url = new URL(rawUrl, 'http://127.0.0.1');

      if (url.pathname === '/api/tts/status') {
        sendJson(res, 200, {
          available: true,
          engine: ENGINE_NAME,
          cacheCount: Math.max(diskCacheCount, memoryCache.size),
        });
        return;
      }

      if (url.pathname !== '/api/tts') {
        next();
        return;
      }

      const voice = (url.searchParams.get('voice') ?? '').trim();
      if (!ALLOWED_VOICES.has(voice)) {
        sendJson(res, 400, { error: 'Unsupported voice persona' });
        return;
      }

      const text = (url.searchParams.get('text') ?? '').trim();
      if (text.length === 0 || text.length > MAX_TEXT_LENGTH) {
        sendJson(res, 400, { error: `Text length must be between 1 and ${MAX_TEXT_LENGTH} characters` });
        return;
      }

      const rateBucket = clampAndBucketRate(url.searchParams.get('rate'));
      const rateKey = rateBucket.toFixed(2);
      const hash = crypto
        .createHash('sha1')
        .update(`${voice}|${rateKey}|${text}`)
        .digest('hex');

      const memHit = getFromLru(hash);
      if (memHit) {
        sendAudio(res, memHit, 'HIT');
        return;
      }

      const diskPath = path.join(cacheDir, `${hash}.mp3`);

      void (async () => {
        try {
          // 1. Check disk cache
          try {
            const diskBuf = await fsp.readFile(diskPath);
            if (diskBuf.length >= 256) {
              putInLru(hash, diskBuf);
              sendAudio(res, diskBuf, 'HIT');
              return;
            }
          } catch {
            // Disk miss — proceed to synthesis
          }

          // 2. Coalesce concurrent requests for the same (voice, rate, text)
          let pending = inFlight.get(hash);
          const isLeader = !pending;
          if (!pending) {
            pending = synthesizeNeuralMp3(text, voice, rateBucket);
            inFlight.set(hash, pending);
          }

          let audio: Buffer;
          try {
            audio = await pending;
          } finally {
            if (isLeader) {
              inFlight.delete(hash);
            }
          }

          putInLru(hash, audio);

          // 3. Persist to disk cache best-effort
          if (isLeader) {
            try {
              await fsp.mkdir(cacheDir, { recursive: true });
              const tmpPath = `${diskPath}.${process.pid}.${Date.now()}.tmp`;
              await fsp.writeFile(tmpPath, audio);
              await fsp.rename(tmpPath, diskPath);
              diskCacheCount += 1;
            } catch {
              // Disk cache persistence is best-effort
            }
          }

          sendAudio(res, audio, 'MISS');
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Neural TTS synthesis unavailable';
          if (!res.writableEnded) {
            sendJson(res, 503, { error: message });
          }
        }
      })();
    });
  };

  return {
    name: 'kaoyanlex-neural-tts',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}
