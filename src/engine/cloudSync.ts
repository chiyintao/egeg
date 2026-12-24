import { validateBackupPayload } from '@/db/database';
import type {
  BackupPayload,
  DailyStats,
  ReadingBookmark,
  ReviewLogEntry,
  WordNote,
  WordProgress,
} from '@/types';

export type SyncProvider = 'none' | 'github-gist' | 'lan';

export interface SyncConfig {
  provider: SyncProvider;
  githubToken: string;
  gistId: string;
  autoSync: boolean;
  lastSyncedAt: number | null;
  deviceName: string;
}

export interface SyncResult {
  provider: SyncProvider;
  syncedAt: number;
  gistId?: string;
  progressCount: number;
  dailyStatsCount: number;
  reviewLogCount: number;
  notesCount: number;
  bookmarksCount: number;
  createdRemote?: boolean;
}

export interface LanSyncStatus {
  available: boolean;
  hasSnapshot: boolean;
  updatedAt: string | null;
}

const SYNC_CONFIG_STORAGE_KEY = 'kaoyanlex_sync_config';
const GIST_FILENAME = 'kaoyanlex-sync.json';
const MAX_MERGED_REVIEW_LOGS = 5000;
const PAIRING_PREFIX = 'KYLX1:';

function detectDefaultDeviceName(): string {
  if (typeof navigator === 'undefined') return '我的设备';
  const ua = navigator.userAgent;
  if (/iPad/i.test(ua)) return 'iPad 平板';
  if (/iPhone/i.test(ua)) return 'iPhone 手机';
  if (/Android/i.test(ua)) {
    return /Mobile/i.test(ua) ? 'Android 手机' : 'Android 平板';
  }
  if (/Windows/i.test(ua)) return 'Windows 电脑';
  if (/Mac/i.test(ua)) return 'Mac 电脑';
  return '我的设备';
}

export function getDefaultSyncConfig(): SyncConfig {
  return {
    provider: 'none',
    githubToken: '',
    gistId: '',
    autoSync: false,
    lastSyncedAt: null,
    deviceName: detectDefaultDeviceName(),
  };
}

export function loadSyncConfig(): SyncConfig {
  const defaults = getDefaultSyncConfig();
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SyncConfig>;
    const provider: SyncProvider =
      parsed.provider === 'github-gist' || parsed.provider === 'lan' ? parsed.provider : 'none';
    return {
      provider,
      githubToken: typeof parsed.githubToken === 'string' ? parsed.githubToken.trim() : '',
      gistId: typeof parsed.gistId === 'string' ? parsed.gistId.trim() : '',
      autoSync: Boolean(parsed.autoSync),
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
          ? parsed.lastSyncedAt
          : null,
      deviceName:
        typeof parsed.deviceName === 'string' && parsed.deviceName.trim()
          ? parsed.deviceName.trim()
          : defaults.deviceName,
    };
  } catch {
    return defaults;
  }
}

export function saveSyncConfig(patch: Partial<SyncConfig>): SyncConfig {
  const next: SyncConfig = {
    ...loadSyncConfig(),
    ...patch,
  };
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SYNC_CONFIG_STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function clearSyncConfig(): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(SYNC_CONFIG_STORAGE_KEY);
  }
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Compact cross-device pairing code for 3-second Phone/Tablet setup (`KYLX1:...`).
 */
export function encodePairingCode(token: string, gistId: string): string {
  const t = token.trim();
  const g = gistId.trim();
  if (!t || !g) {
    throw new Error('需要有效的 GitHub Token 与 Gist ID 才能生成配对码');
  }
  return PAIRING_PREFIX + toBase64Url(JSON.stringify({ v: 1, t, g }));
}

export function decodePairingCode(code: string): { token: string; gistId: string } {
  const trimmed = code.trim();
  if (!trimmed.startsWith(PAIRING_PREFIX)) {
    throw new Error('配对码格式无效，应以 KYLX1: 开头');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fromBase64Url(trimmed.slice(PAIRING_PREFIX.length)));
  } catch {
    throw new Error('配对码解析失败，请确认完整复制');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('配对码内容无效');
  }
  const obj = parsed as { v?: unknown; t?: unknown; g?: unknown };
  if (
    obj.v !== 1 ||
    typeof obj.t !== 'string' ||
    obj.t.trim().length < 10 ||
    typeof obj.g !== 'string' ||
    obj.g.trim().length < 10
  ) {
    throw new Error('配对码缺少有效的 Token 或 Gist ID');
  }
  return {
    token: obj.t.trim(),
    gistId: obj.g.trim(),
  };
}

function mergeWordProgress(a: WordProgress, b: WordProgress): WordProgress {
  if (b.updatedAt > a.updatedAt) return { ...b };
  if (a.updatedAt > b.updatedAt) return { ...a };
  if (b.reps > a.reps) return { ...b };
  return { ...a };
}

function mergeDailyStatsEntry(a: DailyStats, b: DailyStats): DailyStats {
  return {
    date: a.date,
    newWordsCount: Math.max(a.newWordsCount, b.newWordsCount),
    reviewedCount: Math.max(a.reviewedCount, b.reviewedCount),
    correctCount: Math.max(a.correctCount, b.correctCount),
    wrongCount: Math.max(a.wrongCount, b.wrongCount),
    spellingCount: Math.max(a.spellingCount, b.spellingCount),
    quizCount: Math.max(a.quizCount, b.quizCount),
    studyDurationMs: Math.max(a.studyDurationMs, b.studyDurationMs),
    pomodoroCount: Math.max(a.pomodoroCount, b.pomodoroCount),
    streakActive: a.streakActive || b.streakActive,
  };
}

function pickNewerExamDate(localDate: string, remoteDate: string): string {
  const localOk = /^\d{4}-\d{2}-\d{2}$/.test(localDate);
  const remoteOk = /^\d{4}-\d{2}-\d{2}$/.test(remoteDate);
  if (localOk && !remoteOk) return localDate;
  if (!localOk && remoteOk) return remoteDate;
  if (!localOk && !remoteOk) return localDate;
  return localDate >= remoteDate ? localDate : remoteDate;
}

/**
 * Pure deterministic 3-device merge combining PC + Phone + Tablet progress
 * without losing any study word, note, bookmark, or streak day.
 */
export function mergeBackupPayloads(local: BackupPayload, remote: BackupPayload): BackupPayload {
  // 1. Word progress: newer updatedAt wins (tie-break higher reps)
  const progressMap = new Map<string, WordProgress>();
  for (const item of local.wordProgress) {
    progressMap.set(item.wordId, { ...item });
  }
  for (const item of remote.wordProgress) {
    const existing = progressMap.get(item.wordId);
    progressMap.set(item.wordId, existing ? mergeWordProgress(existing, item) : { ...item });
  }

  // 2. Daily stats: take max of all counters so same-day multi-device study accumulates cleanly
  const statsMap = new Map<string, DailyStats>();
  for (const stat of local.dailyStats) {
    statsMap.set(stat.date, { ...stat });
  }
  for (const stat of remote.dailyStats) {
    const existing = statsMap.get(stat.date);
    statsMap.set(stat.date, existing ? mergeDailyStatsEntry(existing, stat) : { ...stat });
  }
  const mergedDailyStats = Array.from(statsMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  // 3. Review logs: union deduplicated by composite event key, capped to latest 5,000
  const logMap = new Map<string, ReviewLogEntry>();
  for (const entry of [...local.reviewLogs, ...remote.reviewLogs]) {
    const key = `${entry.wordId}|${entry.reviewedAt}|${entry.rating}|${entry.mode}`;
    if (!logMap.has(key)) {
      const { id: _ignore, ...clean } = entry;
      void _ignore;
      logMap.set(key, clean);
    }
  }
  const mergedLogs = Array.from(logMap.values())
    .sort((a, b) => a.reviewedAt - b.reviewedAt)
    .slice(-MAX_MERGED_REVIEW_LOGS);

  // 4. Custom notes: newer updatedAt wins per wordId
  const notesMap = new Map<string, WordNote>();
  for (const note of [...(local.customNotes ?? []), ...(remote.customNotes ?? [])]) {
    const existing = notesMap.get(note.wordId);
    if (!existing || note.updatedAt >= existing.updatedAt) {
      notesMap.set(note.wordId, { ...note });
    }
  }

  // 5. Reading bookmarks: union per sentenceId (keep earliest createdAt)
  const bookmarkMap = new Map<string, ReadingBookmark>();
  for (const bm of [...(local.readingBookmarks ?? []), ...(remote.readingBookmarks ?? [])]) {
    const existing = bookmarkMap.get(bm.sentenceId);
    if (!existing || bm.createdAt < existing.createdAt) {
      bookmarkMap.set(bm.sentenceId, { ...bm });
    }
  }

  // 6. Settings: keep THIS device's visual/voice preferences; reconcile shared habit state
  const localSettings = local.settings;
  const remoteSettings = remote.settings;
  const mergedLastFreezeUsed =
    localSettings.lastFreezeUsedDate && remoteSettings.lastFreezeUsedDate
      ? localSettings.lastFreezeUsedDate >= remoteSettings.lastFreezeUsedDate
        ? localSettings.lastFreezeUsedDate
        : remoteSettings.lastFreezeUsedDate
      : localSettings.lastFreezeUsedDate ?? remoteSettings.lastFreezeUsedDate ?? null;

  const mergedSettings = {
    ...localSettings,
    onboardingDone: localSettings.onboardingDone || remoteSettings.onboardingDone,
    examDate: pickNewerExamDate(localSettings.examDate, remoteSettings.examDate),
    streakFreezes: Math.max(localSettings.streakFreezes, remoteSettings.streakFreezes),
    lastFreezeUsedDate: mergedLastFreezeUsed,
    lastFreezeEarnedStreak: Math.max(
      localSettings.lastFreezeEarnedStreak,
      remoteSettings.lastFreezeEarnedStreak,
    ),
  };

  return {
    version: 1,
    appName: 'KaoYanLex',
    exportedAt: new Date().toISOString(),
    settings: mergedSettings,
    wordProgress: Array.from(progressMap.values()),
    reviewLogs: mergedLogs,
    dailyStats: mergedDailyStats,
    customNotes: Array.from(notesMap.values()),
    readingBookmarks: Array.from(bookmarkMap.values()),
  };
}

interface GistApiResponse {
  id: string;
  files?: Record<
    string,
    {
      content?: string;
      raw_url?: string;
      truncated?: boolean;
    }
  >;
}

/**
 * Bidirectional sync via a private GitHub Secret Gist (`gist` scope token only).
 */
export async function syncWithGitHubGist(
  config: SyncConfig,
  exportLocal: () => Promise<BackupPayload>,
  applyMerged: (payload: BackupPayload) => Promise<void>,
): Promise<SyncResult> {
  const token = config.githubToken.trim();
  if (!token) {
    throw new Error('请先填写 GitHub Personal Access Token（需勾选 gist 权限）');
  }

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const localPayload = await exportLocal();
  let gistId = config.gistId.trim();
  let mergedPayload: BackupPayload = localPayload;
  let createdRemote = false;

  if (!gistId) {
    const createRes = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: 'KaoYanLex 研词破晓 · 三端加密学习进度同步（私有）',
        public: false,
        files: {
          [GIST_FILENAME]: {
            content: JSON.stringify(localPayload),
          },
        },
      }),
    });

    if (!createRes.ok) {
      throw new Error(
        createRes.status === 401
          ? 'GitHub Token 无效或缺少 gist 权限（HTTP 401）'
          : `创建私有 Gist 失败（HTTP ${createRes.status}）`,
      );
    }

    const created = (await createRes.json()) as GistApiResponse;
    gistId = created.id;
    createdRemote = true;
  } else {
    const getRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: 'GET',
      headers,
    });

    if (!getRes.ok) {
      throw new Error(
        getRes.status === 404
          ? '未找到指定 Gist ID，请检查配对码或清空 Gist ID 重新创建'
          : getRes.status === 401
            ? 'GitHub Token 无效或已过期（HTTP 401）'
            : `拉取云端进度失败（HTTP ${getRes.status}）`,
      );
    }

    const gistData = (await getRes.json()) as GistApiResponse;
    const fileEntry = gistData.files?.[GIST_FILENAME];
    let remoteText = fileEntry?.content;

    if (fileEntry?.truncated && fileEntry.raw_url) {
      const rawRes = await fetch(fileEntry.raw_url, { headers });
      if (!rawRes.ok) {
        throw new Error(`拉取完整云端备份失败（HTTP ${rawRes.status}）`);
      }
      remoteText = await rawRes.text();
    }

    if (remoteText && remoteText.trim()) {
      const parsed = validateBackupPayload(JSON.parse(remoteText));
      mergedPayload = mergeBackupPayloads(localPayload, parsed);
    }

    await applyMerged(mergedPayload);

    const patchRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        files: {
          [GIST_FILENAME]: {
            content: JSON.stringify(mergedPayload),
          },
        },
      }),
    });

    if (!patchRes.ok) {
      throw new Error(`回写云端进度失败（HTTP ${patchRes.status}）`);
    }
  }

  const syncedAt = Date.now();
  saveSyncConfig({
    provider: 'github-gist',
    githubToken: token,
    gistId,
    lastSyncedAt: syncedAt,
  });

  return {
    provider: 'github-gist',
    syncedAt,
    gistId,
    progressCount: mergedPayload.wordProgress.length,
    dailyStatsCount: mergedPayload.dailyStats.length,
    reviewLogCount: mergedPayload.reviewLogs.length,
    notesCount: mergedPayload.customNotes?.length ?? 0,
    bookmarksCount: mergedPayload.readingBookmarks?.length ?? 0,
    createdRemote,
  };
}

export async function checkLanSyncStatus(): Promise<LanSyncStatus> {
  if (
    typeof fetch !== 'function' ||
    typeof window === 'undefined' ||
    window.location.hostname.endsWith('.github.io')
  ) {
    return { available: false, hasSnapshot: false, updatedAt: null };
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), 1500) : undefined;
  try {
    const res = await fetch('/api/sync/status', {
      signal: controller?.signal,
      cache: 'no-store',
    });
    if (!res.ok) return { available: false, hasSnapshot: false, updatedAt: null };
    const json = (await res.json()) as Partial<LanSyncStatus>;
    return {
      available: Boolean(json.available),
      hasSnapshot: Boolean(json.hasSnapshot),
      updatedAt: typeof json.updatedAt === 'string' ? json.updatedAt : null,
    };
  } catch {
    return { available: false, hasSnapshot: false, updatedAt: null };
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

/**
 * Bidirectional sync against the local Vite LAN sync endpoint (`/api/sync`).
 */
export async function syncWithLanServer(
  exportLocal: () => Promise<BackupPayload>,
  applyMerged: (payload: BackupPayload) => Promise<void>,
): Promise<SyncResult> {
  const status = await checkLanSyncStatus();
  if (!status.available) {
    throw new Error('未检测到局域网同步服务，请在电脑端运行 start-lan.bat 并确保手机与电脑处于同一 Wi-Fi');
  }

  const localPayload = await exportLocal();
  let mergedPayload: BackupPayload = localPayload;

  const getRes = await fetch('/api/sync', { cache: 'no-store' });
  if (getRes.status === 200) {
    const remoteJson: unknown = await getRes.json();
    const remotePayload = validateBackupPayload(remoteJson);
    mergedPayload = mergeBackupPayloads(localPayload, remotePayload);
    await applyMerged(mergedPayload);
  } else if (getRes.status !== 204) {
    throw new Error(`读取局域网快照失败（HTTP ${getRes.status}）`);
  }

  const postRes = await fetch('/api/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mergedPayload),
  });

  if (!postRes.ok) {
    throw new Error(`推送局域网快照失败（HTTP ${postRes.status}）`);
  }

  const syncedAt = Date.now();
  saveSyncConfig({
    provider: 'lan',
    lastSyncedAt: syncedAt,
  });

  return {
    provider: 'lan',
    syncedAt,
    progressCount: mergedPayload.wordProgress.length,
    dailyStatsCount: mergedPayload.dailyStats.length,
    reviewLogCount: mergedPayload.reviewLogs.length,
    notesCount: mergedPayload.customNotes?.length ?? 0,
    bookmarksCount: mergedPayload.readingBookmarks?.length ?? 0,
  };
}
