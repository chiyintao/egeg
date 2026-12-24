import type { IncomingMessage, ServerResponse } from 'node:http';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const SYNC_DIR = path.resolve(process.cwd(), '.sync-data');
const SNAPSHOT_FILE = path.join(SYNC_DIR, 'snapshot.json');
const MAX_BODY_BYTES = 15 * 1024 * 1024; // 15 MB safety cap

function ensureSyncDir(): void {
  if (!existsSync(SYNC_DIR)) {
    mkdirSync(SYNC_DIR, { recursive: true });
  }
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Length', Buffer.byteLength(payload, 'utf8'));
  res.end(payload);
}

function readRawBody(req: IncomingMessage, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      total += buf.length;
      if (total > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', (err) => reject(err));
  });
}

function readSnapshotMeta(): { hasSnapshot: boolean; updatedAt: string | null } {
  if (!existsSync(SNAPSHOT_FILE)) {
    return { hasSnapshot: false, updatedAt: null };
  }
  try {
    const raw = readFileSync(SNAPSHOT_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { exportedAt?: unknown };
    return {
      hasSnapshot: true,
      updatedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
    };
  } catch {
    return { hasSnapshot: false, updatedAt: null };
  }
}

function createLanSyncMiddleware(): (
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
) => void {
  return (req, res, next) => {
    const rawUrl = req.url ?? '';
    const pathname = rawUrl.split('?')[0];

    if (pathname === '/api/sync/status' && req.method === 'GET') {
      const meta = readSnapshotMeta();
      sendJson(res, 200, {
        available: true,
        ...meta,
      });
      return;
    }

    if (pathname === '/api/sync' && req.method === 'GET') {
      if (!existsSync(SNAPSHOT_FILE)) {
        res.statusCode = 204;
        res.setHeader('Cache-Control', 'no-store');
        res.end();
        return;
      }
      try {
        const raw = readFileSync(SNAPSHOT_FILE, 'utf8');
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Length', Buffer.byteLength(raw, 'utf8'));
        res.end(raw);
      } catch (err) {
        sendJson(res, 500, {
          error: err instanceof Error ? err.message : '读取局域网同步快照失败',
        });
      }
      return;
    }

    if (pathname === '/api/sync' && req.method === 'POST') {
      void (async () => {
        try {
          const bodyText = await readRawBody(req, MAX_BODY_BYTES);
          const parsed = JSON.parse(bodyText) as {
            version?: unknown;
            appName?: unknown;
            wordProgress?: unknown;
            reviewLogs?: unknown;
            dailyStats?: unknown;
            exportedAt?: unknown;
          };

          if (
            !parsed ||
            typeof parsed !== 'object' ||
            parsed.version !== 1 ||
            parsed.appName !== 'KaoYanLex' ||
            !Array.isArray(parsed.wordProgress) ||
            !Array.isArray(parsed.reviewLogs) ||
            !Array.isArray(parsed.dailyStats)
          ) {
            sendJson(res, 400, { error: '同步数据格式无效（需为 KaoYanLex v1 BackupPayload）' });
            return;
          }

          ensureSyncDir();
          const updatedAt = new Date().toISOString();
          const normalized = JSON.stringify({ ...parsed, exportedAt: updatedAt });
          const tmpFile = `${SNAPSHOT_FILE}.tmp.${process.pid}.${Date.now()}`;
          writeFileSync(tmpFile, normalized, 'utf8');
          renameSync(tmpFile, SNAPSHOT_FILE);

          sendJson(res, 200, {
            ok: true,
            updatedAt,
            progressCount: parsed.wordProgress.length,
            dailyStatsCount: parsed.dailyStats.length,
          });
        } catch (err) {
          if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
            sendJson(res, 413, { error: '同步快照超过 15MB 限制' });
            return;
          }
          sendJson(res, 400, {
            error: err instanceof Error ? err.message : '写入局域网同步快照失败',
          });
        }
      })();
      return;
    }

    next();
  };
}

/**
 * Local LAN snapshot sync server for PC <-> Phone <-> Tablet on the same Wi-Fi.
 * Active in both `vite dev` and `vite preview` (`start-lan.bat`).
 */
export function lanSyncPlugin(): Plugin {
  const middleware = createLanSyncMiddleware();
  return {
    name: 'kaoyanlex-lan-sync',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
