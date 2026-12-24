import Dexie, { type Table } from 'dexie';
import {
  DEFAULT_USER_SETTINGS,
  VOICE_PERSONAS,
  ZH_VOICE_PERSONAS,
  type AnkiExportScope,
  type AppTheme,
  type BackupImportMode,
  type BackupPayload,
  type DailyStats,
  type IDatabaseService,
  type ReadingBookmark,
  type ReviewLogEntry,
  type UserSettings,
  type VocabWord,
  type VoicePersonaId,
  type WordNote,
  type WordProgress,
  type WordStatus,
  type ZhVoicePersonaId,
} from '@/types';

const VALID_THEMES = new Set<AppTheme>(['paper', 'midnight', 'forest']);
const VALID_ACCENTS = new Set(['us', 'uk']);
const VALID_CARD_DENSITIES = new Set(['zen', 'deep']);
const VALID_STATUSES = new Set<WordStatus>(['new', 'learning', 'review', 'relearning', 'mastered']);
const VALID_MODES = new Set(['flashcard', 'spelling', 'quiz', 'flashlist', 'polysemy']);
const VALID_VOICE_PERSONAS = new Set<string>(VOICE_PERSONAS.map((v) => v.id));
const VALID_ZH_VOICE_PERSONAS = new Set<string>(ZH_VOICE_PERSONAS.map((v) => v.id));
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Format a Date or Unix ms timestamp as a local-timezone calendar date (`YYYY-MM-DD`).
 * Prevents UTC midnight rollover bugs for Chinese learners studying past 00:00 CST.
 */
export function getLocalDateKey(date?: Date | number): string {
  const target =
    date instanceof Date
      ? date
      : typeof date === 'number' && Number.isFinite(date)
        ? new Date(date)
        : new Date();
  const safeDate = Number.isNaN(target.getTime()) ? new Date() : target;
  const year = safeDate.getFullYear();
  const month = String(safeDate.getMonth() + 1).padStart(2, '0');
  const day = String(safeDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export class KaoYanLexDB extends Dexie {
  wordProgress!: Table<WordProgress, string>;
  reviewLogs!: Table<ReviewLogEntry, number>;
  dailyStats!: Table<DailyStats, string>;
  settings!: Table<UserSettings, string>;
  customNotes!: Table<WordNote, string>;
  readingBookmarks!: Table<ReadingBookmark, string>;

  constructor(name = 'KaoYanLexDB') {
    super(name);
    this.version(1).stores({
      wordProgress: 'wordId, due, status, starred, mastered, leech, lastReviewedAt',
      reviewLogs: '++id, wordId, reviewedAt, mode',
      dailyStats: 'date',
      settings: 'id',
      customNotes: 'wordId, updatedAt',
      readingBookmarks: 'sentenceId, createdAt',
    });
  }
}

export { KaoYanLexDB as KaoyanLexDB };

export const db = new KaoYanLexDB();

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function sanitizeSettings(raw?: Partial<UserSettings> | null): UserSettings {
  const merged = {
    ...DEFAULT_USER_SETTINGS,
    ...(raw ?? {}),
    id: 'default',
  };

  return {
    id: 'default',
    theme: VALID_THEMES.has(merged.theme) ? merged.theme : DEFAULT_USER_SETTINGS.theme,
    examDate:
      typeof merged.examDate === 'string' && DATE_KEY_PATTERN.test(merged.examDate)
        ? merged.examDate
        : DEFAULT_USER_SETTINGS.examDate,
    dailyNewLimit: Math.round(clampNumber(merged.dailyNewLimit, 5, 200, DEFAULT_USER_SETTINGS.dailyNewLimit)),
    dailyReviewLimit: Math.round(
      clampNumber(merged.dailyReviewLimit, 10, 1000, DEFAULT_USER_SETTINGS.dailyReviewLimit),
    ),
    requestRetention: Number(
      clampNumber(merged.requestRetention, 0.8, 0.97, DEFAULT_USER_SETTINGS.requestRetention).toFixed(2),
    ),
    accent: VALID_ACCENTS.has(merged.accent) ? merged.accent : DEFAULT_USER_SETTINGS.accent,
    audioSpeed: Number(clampNumber(merged.audioSpeed, 0.5, 2.0, DEFAULT_USER_SETTINGS.audioSpeed).toFixed(2)),
    autoPronounce: Boolean(merged.autoPronounce),
    soundEffects: Boolean(merged.soundEffects),
    activeDeck: typeof merged.activeDeck === 'string' ? merged.activeDeck : DEFAULT_USER_SETTINGS.activeDeck,
    leechThreshold: Math.round(clampNumber(merged.leechThreshold, 2, 30, DEFAULT_USER_SETTINGS.leechThreshold)),
    pomodoroMinutes: Math.round(clampNumber(merged.pomodoroMinutes, 5, 90, DEFAULT_USER_SETTINGS.pomodoroMinutes)),
    breakMinutes: Math.round(clampNumber(merged.breakMinutes, 1, 30, DEFAULT_USER_SETTINGS.breakMinutes)),
    onboardingDone: Boolean(merged.onboardingDone),
    cardDensity: VALID_CARD_DENSITIES.has(merged.cardDensity)
      ? merged.cardDensity
      : DEFAULT_USER_SETTINGS.cardDensity,
    microLoopEnabled: Boolean(merged.microLoopEnabled),
    microCapsuleSize: Math.round(
      clampNumber(merged.microCapsuleSize, 3, 30, DEFAULT_USER_SETTINGS.microCapsuleSize),
    ),
    microGoalWords: Math.round(
      clampNumber(merged.microGoalWords, 1, 50, DEFAULT_USER_SETTINGS.microGoalWords),
    ),
    celebrationEffects: Boolean(merged.celebrationEffects),
    streakFreezes: Math.round(
      clampNumber(merged.streakFreezes, 0, 5, DEFAULT_USER_SETTINGS.streakFreezes),
    ),
    lastFreezeUsedDate:
      typeof merged.lastFreezeUsedDate === 'string' && DATE_KEY_PATTERN.test(merged.lastFreezeUsedDate)
        ? merged.lastFreezeUsedDate
        : null,
    lastFreezeEarnedStreak: Math.max(
      0,
      Math.round(
        clampNumber(
          merged.lastFreezeEarnedStreak,
          0,
          36500,
          DEFAULT_USER_SETTINGS.lastFreezeEarnedStreak,
        ),
      ),
    ),
    voicePersona: VALID_VOICE_PERSONAS.has(merged.voicePersona)
      ? (merged.voicePersona as VoicePersonaId)
      : DEFAULT_USER_SETTINGS.voicePersona,
    zhVoicePersona: VALID_ZH_VOICE_PERSONAS.has(merged.zhVoicePersona)
      ? (merged.zhVoicePersona as ZhVoicePersonaId)
      : DEFAULT_USER_SETTINGS.zhVoicePersona,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`备份文件格式无效：${label} 必须为有效数字`);
  }
  return value;
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`备份文件格式无效：${label} 必须为非空字符串`);
  }
  return value;
}

/**
 * Strictly validate an untrusted JSON backup payload before any DB mutation occurs.
 */
export function validateBackupPayload(input: unknown): BackupPayload {
  if (!isPlainObject(input)) {
    throw new Error('备份文件格式无效：根节点必须为 JSON 对象');
  }
  if (input.version !== 1) {
    throw new Error(`不支持的备份版本：期望 version=1，实际为 ${String(input.version)}`);
  }
  if (input.appName !== 'KaoYanLex') {
    throw new Error(`无效的应用标识：期望 appName="KaoYanLex"，实际为 ${String(input.appName)}`);
  }
  if (typeof input.exportedAt !== 'string' || input.exportedAt.length === 0) {
    throw new Error('备份文件格式无效：缺少 exportedAt 时间戳');
  }
  if (!isPlainObject(input.settings)) {
    throw new Error('备份文件格式无效：缺少 settings 配置对象');
  }
  if (!Array.isArray(input.wordProgress)) {
    throw new Error('备份文件格式无效：wordProgress 必须为数组');
  }
  if (!Array.isArray(input.reviewLogs)) {
    throw new Error('备份文件格式无效：reviewLogs 必须为数组');
  }
  if (!Array.isArray(input.dailyStats)) {
    throw new Error('备份文件格式无效：dailyStats 必须为数组');
  }

  const rawSettings = input.settings as Partial<UserSettings>;
  if (rawSettings.theme !== undefined && !VALID_THEMES.has(rawSettings.theme)) {
    throw new Error(`备份文件格式无效：未知主题 "${String(rawSettings.theme)}"`);
  }
  if (rawSettings.accent !== undefined && !VALID_ACCENTS.has(rawSettings.accent)) {
    throw new Error(`备份文件格式无效：未知发音口音 "${String(rawSettings.accent)}"`);
  }
  if (rawSettings.cardDensity !== undefined && !VALID_CARD_DENSITIES.has(rawSettings.cardDensity)) {
    throw new Error(`备份文件格式无效：未知卡片密度 "${String(rawSettings.cardDensity)}"`);
  }
  if (rawSettings.voicePersona !== undefined && !VALID_VOICE_PERSONAS.has(rawSettings.voicePersona)) {
    throw new Error(`备份文件格式无效：未知英文播音员 "${String(rawSettings.voicePersona)}"`);
  }
  if (
    rawSettings.zhVoicePersona !== undefined &&
    !VALID_ZH_VOICE_PERSONAS.has(rawSettings.zhVoicePersona)
  ) {
    throw new Error(`备份文件格式无效：未知中文播音员 "${String(rawSettings.zhVoicePersona)}"`);
  }
  const settings = sanitizeSettings(rawSettings);

  const wordProgress: WordProgress[] = input.wordProgress.map((item, idx) => {
    if (!isPlainObject(item)) {
      throw new Error(`备份文件格式无效：wordProgress[${idx}] 不是对象`);
    }
    const wordId = assertNonEmptyString(item.wordId, `wordProgress[${idx}].wordId`);
    const due = assertFiniteNumber(item.due, `wordProgress[${idx}].due`);
    const stability = assertFiniteNumber(item.stability, `wordProgress[${idx}].stability`);
    const difficulty = assertFiniteNumber(item.difficulty, `wordProgress[${idx}].difficulty`);
    const scheduledDays = assertFiniteNumber(
      item.scheduledDays ?? 0,
      `wordProgress[${idx}].scheduledDays`,
    );
    const learningSteps = assertFiniteNumber(
      item.learningSteps ?? 0,
      `wordProgress[${idx}].learningSteps`,
    );
    const reps = assertFiniteNumber(item.reps, `wordProgress[${idx}].reps`);
    const lapses = assertFiniteNumber(item.lapses, `wordProgress[${idx}].lapses`);
    const state = assertFiniteNumber(item.state, `wordProgress[${idx}].state`);
    if (state !== 0 && state !== 1 && state !== 2 && state !== 3) {
      throw new Error(`备份文件格式无效：wordProgress[${idx}].state 超出 0..3`);
    }
    const status = item.status as WordStatus;
    if (!VALID_STATUSES.has(status)) {
      throw new Error(`备份文件格式无效：wordProgress[${idx}].status 非法`);
    }
    const lastReviewedAt =
      item.lastReviewedAt === null || item.lastReviewedAt === undefined
        ? null
        : assertFiniteNumber(item.lastReviewedAt, `wordProgress[${idx}].lastReviewedAt`);
    const wrongCount = assertFiniteNumber(item.wrongCount ?? 0, `wordProgress[${idx}].wrongCount`);
    const correctCount = assertFiniteNumber(item.correctCount ?? 0, `wordProgress[${idx}].correctCount`);
    const updatedAt = assertFiniteNumber(item.updatedAt ?? due, `wordProgress[${idx}].updatedAt`);

    return {
      wordId,
      due,
      stability,
      difficulty,
      scheduledDays,
      learningSteps,
      reps,
      state,
      status,
      starred: Boolean(item.starred),
      mastered: Boolean(item.mastered),
      lapses,
      leech: Boolean(item.leech),
      lastReviewedAt,
      wrongCount,
      correctCount,
      updatedAt,
    };
  });

  const reviewLogs: ReviewLogEntry[] = input.reviewLogs.map((item, idx) => {
    if (!isPlainObject(item)) {
      throw new Error(`备份文件格式无效：reviewLogs[${idx}] 不是对象`);
    }
    const wordId = assertNonEmptyString(item.wordId, `reviewLogs[${idx}].wordId`);
    const rating = assertFiniteNumber(item.rating, `reviewLogs[${idx}].rating`);
    if (rating !== 1 && rating !== 2 && rating !== 3 && rating !== 4) {
      throw new Error(`备份文件格式无效：reviewLogs[${idx}].rating 超出 1..4`);
    }
    const mode = typeof item.mode === 'string' && VALID_MODES.has(item.mode) ? item.mode : 'flashcard';
    const reviewedAt = assertFiniteNumber(item.reviewedAt, `reviewLogs[${idx}].reviewedAt`);
    const elapsedMs = assertFiniteNumber(item.elapsedMs ?? 0, `reviewLogs[${idx}].elapsedMs`);
    const prevState = assertFiniteNumber(item.prevState ?? 0, `reviewLogs[${idx}].prevState`);
    const nextState = assertFiniteNumber(item.nextState ?? 1, `reviewLogs[${idx}].nextState`);
    if (![0, 1, 2, 3].includes(prevState) || ![0, 1, 2, 3].includes(nextState)) {
      throw new Error(`备份文件格式无效：reviewLogs[${idx}] 状态值非法`);
    }
    return {
      wordId,
      rating,
      mode: mode as ReviewLogEntry['mode'],
      reviewedAt,
      elapsedMs,
      prevState: prevState as ReviewLogEntry['prevState'],
      nextState: nextState as ReviewLogEntry['nextState'],
      prevDue: assertFiniteNumber(item.prevDue ?? reviewedAt, `reviewLogs[${idx}].prevDue`),
      nextDue: assertFiniteNumber(item.nextDue ?? reviewedAt, `reviewLogs[${idx}].nextDue`),
      prevStability: assertFiniteNumber(item.prevStability ?? 0, `reviewLogs[${idx}].prevStability`),
      nextStability: assertFiniteNumber(item.nextStability ?? 0, `reviewLogs[${idx}].nextStability`),
      prevDifficulty: assertFiniteNumber(item.prevDifficulty ?? 0, `reviewLogs[${idx}].prevDifficulty`),
      nextDifficulty: assertFiniteNumber(item.nextDifficulty ?? 0, `reviewLogs[${idx}].nextDifficulty`),
      scheduledDays: assertFiniteNumber(item.scheduledDays ?? 0, `reviewLogs[${idx}].scheduledDays`),
      learningSteps: assertFiniteNumber(item.learningSteps ?? 0, `reviewLogs[${idx}].learningSteps`),
      isCorrect: typeof item.isCorrect === 'boolean' ? item.isCorrect : rating >= 2,
    };
  });

  const dailyStats: DailyStats[] = input.dailyStats.map((item, idx) => {
    if (!isPlainObject(item)) {
      throw new Error(`备份文件格式无效：dailyStats[${idx}] 不是对象`);
    }
    const date = assertNonEmptyString(item.date, `dailyStats[${idx}].date`);
    if (!DATE_KEY_PATTERN.test(date)) {
      throw new Error(`备份文件格式无效：dailyStats[${idx}].date 非 YYYY-MM-DD 格式`);
    }
    return {
      date,
      newWordsCount: Math.max(0, assertFiniteNumber(item.newWordsCount ?? 0, `dailyStats[${idx}].newWordsCount`)),
      reviewedCount: Math.max(0, assertFiniteNumber(item.reviewedCount ?? 0, `dailyStats[${idx}].reviewedCount`)),
      correctCount: Math.max(0, assertFiniteNumber(item.correctCount ?? 0, `dailyStats[${idx}].correctCount`)),
      wrongCount: Math.max(0, assertFiniteNumber(item.wrongCount ?? 0, `dailyStats[${idx}].wrongCount`)),
      spellingCount: Math.max(0, assertFiniteNumber(item.spellingCount ?? 0, `dailyStats[${idx}].spellingCount`)),
      quizCount: Math.max(0, assertFiniteNumber(item.quizCount ?? 0, `dailyStats[${idx}].quizCount`)),
      studyDurationMs: Math.max(
        0,
        assertFiniteNumber(item.studyDurationMs ?? 0, `dailyStats[${idx}].studyDurationMs`),
      ),
      pomodoroCount: Math.max(0, assertFiniteNumber(item.pomodoroCount ?? 0, `dailyStats[${idx}].pomodoroCount`)),
      streakActive: Boolean(item.streakActive),
    };
  });

  let customNotes: WordNote[] | undefined;
  if (input.customNotes !== undefined) {
    if (!Array.isArray(input.customNotes)) {
      throw new Error('备份文件格式无效：customNotes 必须为数组');
    }
    customNotes = input.customNotes.map((item, idx) => {
      if (!isPlainObject(item)) {
        throw new Error(`备份文件格式无效：customNotes[${idx}] 不是对象`);
      }
      return {
        wordId: assertNonEmptyString(item.wordId, `customNotes[${idx}].wordId`),
        content: typeof item.content === 'string' ? item.content : '',
        updatedAt: assertFiniteNumber(item.updatedAt ?? Date.now(), `customNotes[${idx}].updatedAt`),
      };
    });
  }

  let readingBookmarks: ReadingBookmark[] | undefined;
  if (input.readingBookmarks !== undefined) {
    if (!Array.isArray(input.readingBookmarks)) {
      throw new Error('备份文件格式无效：readingBookmarks 必须为数组');
    }
    readingBookmarks = input.readingBookmarks.map((item, idx) => {
      if (!isPlainObject(item)) {
        throw new Error(`备份文件格式无效：readingBookmarks[${idx}] 不是对象`);
      }
      return {
        sentenceId: assertNonEmptyString(item.sentenceId, `readingBookmarks[${idx}].sentenceId`),
        createdAt: assertFiniteNumber(item.createdAt ?? Date.now(), `readingBookmarks[${idx}].createdAt`),
      };
    });
  }

  return {
    version: 1,
    appName: 'KaoYanLex',
    exportedAt: input.exportedAt,
    settings,
    wordProgress,
    reviewLogs,
    dailyStats,
    ...(customNotes !== undefined ? { customNotes } : {}),
    ...(readingBookmarks !== undefined ? { readingBookmarks } : {}),
  };
}

export async function getAllProgress(): Promise<WordProgress[]> {
  return db.wordProgress.toArray();
}

export async function getProgress(wordId: string): Promise<WordProgress | undefined> {
  return db.wordProgress.get(wordId);
}

export async function saveProgress(progress: WordProgress): Promise<void> {
  await db.wordProgress.put(progress);
}

export async function bulkSaveProgress(items: WordProgress[]): Promise<void> {
  if (items.length === 0) return;
  await db.wordProgress.bulkPut(items);
}

export async function deleteProgress(wordId: string): Promise<void> {
  await db.wordProgress.delete(wordId);
}

export async function addReviewLog(entry: ReviewLogEntry): Promise<number> {
  const { id: _ignored, ...record } = entry;
  return db.reviewLogs.add(record);
}

export async function deleteReviewLog(id: number): Promise<void> {
  await db.reviewLogs.delete(id);
}

export async function getRecentReviewLogs(limit = 200): Promise<ReviewLogEntry[]> {
  return db.reviewLogs.orderBy('reviewedAt').reverse().limit(Math.max(1, limit)).toArray();
}

export async function getAllDailyStats(): Promise<DailyStats[]> {
  return db.dailyStats.toArray();
}

export async function getDailyStats(date: string): Promise<DailyStats | undefined> {
  return db.dailyStats.get(date);
}

export async function upsertDailyStats(stats: DailyStats): Promise<void> {
  await db.dailyStats.put(stats);
}

export async function getSettings(): Promise<UserSettings> {
  const stored = await db.settings.get('default');
  return sanitizeSettings(stored);
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  await db.settings.put(sanitizeSettings(settings));
}

export async function getAllNotes(): Promise<WordNote[]> {
  return db.customNotes.toArray();
}

export async function saveNote(wordId: string, content: string): Promise<void> {
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    await db.customNotes.delete(wordId);
    return;
  }
  await db.customNotes.put({
    wordId,
    content,
    updatedAt: Date.now(),
  });
}

export async function deleteNote(wordId: string): Promise<void> {
  await db.customNotes.delete(wordId);
}

export async function getAllReadingBookmarks(): Promise<ReadingBookmark[]> {
  return db.readingBookmarks.toArray();
}

export async function toggleReadingBookmark(sentenceId: string): Promise<boolean> {
  const existing = await db.readingBookmarks.get(sentenceId);
  if (existing) {
    await db.readingBookmarks.delete(sentenceId);
    return false;
  }
  await db.readingBookmarks.put({
    sentenceId,
    createdAt: Date.now(),
  });
  return true;
}

export async function exportBackup(): Promise<BackupPayload> {
  return db.transaction(
    'r',
    [db.wordProgress, db.reviewLogs, db.dailyStats, db.settings, db.customNotes, db.readingBookmarks],
    async () => {
      const [wordProgress, reviewLogs, dailyStats, storedSettings, customNotes, readingBookmarks] =
        await Promise.all([
          db.wordProgress.toArray(),
          db.reviewLogs.orderBy('reviewedAt').toArray(),
          db.dailyStats.toArray(),
          db.settings.get('default'),
          db.customNotes.toArray(),
          db.readingBookmarks.toArray(),
        ]);

      return {
        version: 1,
        appName: 'KaoYanLex',
        exportedAt: new Date().toISOString(),
        settings: sanitizeSettings(storedSettings),
        wordProgress,
        reviewLogs,
        dailyStats,
        customNotes,
        readingBookmarks,
      };
    },
  );
}

export async function importBackup(
  payload: BackupPayload,
  mode: BackupImportMode = 'replace',
): Promise<void> {
  const validated = validateBackupPayload(payload);

  await db.transaction(
    'rw',
    [db.wordProgress, db.reviewLogs, db.dailyStats, db.settings, db.customNotes, db.readingBookmarks],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.wordProgress.clear(),
          db.reviewLogs.clear(),
          db.dailyStats.clear(),
          db.settings.clear(),
          db.customNotes.clear(),
          db.readingBookmarks.clear(),
        ]);

        await db.settings.put(validated.settings);
        if (validated.wordProgress.length > 0) {
          await db.wordProgress.bulkPut(validated.wordProgress);
        }
        if (validated.reviewLogs.length > 0) {
          const cleanLogs = validated.reviewLogs.map(({ id: _id, ...rest }) => rest);
          await db.reviewLogs.bulkAdd(cleanLogs);
        }
        if (validated.dailyStats.length > 0) {
          await db.dailyStats.bulkPut(validated.dailyStats);
        }
        if (validated.customNotes && validated.customNotes.length > 0) {
          await db.customNotes.bulkPut(validated.customNotes);
        }
        if (validated.readingBookmarks && validated.readingBookmarks.length > 0) {
          await db.readingBookmarks.bulkPut(validated.readingBookmarks);
        }
        return;
      }

      // Merge mode: preserve newer per-record state and avoid duplicating review logs
      const [existingSettings, existingProgress, existingLogs, existingStats, existingNotes, existingBookmarks] =
        await Promise.all([
          db.settings.get('default'),
          db.wordProgress.toArray(),
          db.reviewLogs.toArray(),
          db.dailyStats.toArray(),
          db.customNotes.toArray(),
          db.readingBookmarks.toArray(),
        ]);

      await db.settings.put(sanitizeSettings({ ...existingSettings, ...validated.settings }));

      const progressById = new Map(existingProgress.map((p) => [p.wordId, p]));
      const mergedProgress: WordProgress[] = [];
      for (const incoming of validated.wordProgress) {
        const current = progressById.get(incoming.wordId);
        if (!current) {
          mergedProgress.push(incoming);
        } else {
          const pickIncoming =
            incoming.updatedAt > current.updatedAt ||
            (incoming.updatedAt === current.updatedAt && incoming.reps > current.reps);
          const winner = pickIncoming ? incoming : current;
          mergedProgress.push({
            ...winner,
            starred: current.starred || incoming.starred,
          });
        }
      }
      if (mergedProgress.length > 0) {
        await db.wordProgress.bulkPut(mergedProgress);
      }

      const logSignatures = new Set(
        existingLogs.map((l) => `${l.wordId}|${l.reviewedAt}|${l.rating}|${l.mode}`),
      );
      const newLogs: ReviewLogEntry[] = [];
      for (const incoming of validated.reviewLogs) {
        const sig = `${incoming.wordId}|${incoming.reviewedAt}|${incoming.rating}|${incoming.mode}`;
        if (!logSignatures.has(sig)) {
          logSignatures.add(sig);
          const { id: _id, ...rest } = incoming;
          newLogs.push(rest);
        }
      }
      if (newLogs.length > 0) {
        await db.reviewLogs.bulkAdd(newLogs);
      }

      const statsByDate = new Map(existingStats.map((s) => [s.date, s]));
      const mergedStats: DailyStats[] = [];
      for (const incoming of validated.dailyStats) {
        const current = statsByDate.get(incoming.date);
        if (!current) {
          mergedStats.push(incoming);
        } else {
          mergedStats.push({
            date: incoming.date,
            newWordsCount: Math.max(current.newWordsCount, incoming.newWordsCount),
            reviewedCount: Math.max(current.reviewedCount, incoming.reviewedCount),
            correctCount: Math.max(current.correctCount, incoming.correctCount),
            wrongCount: Math.max(current.wrongCount, incoming.wrongCount),
            spellingCount: Math.max(current.spellingCount, incoming.spellingCount),
            quizCount: Math.max(current.quizCount, incoming.quizCount),
            studyDurationMs: Math.max(current.studyDurationMs, incoming.studyDurationMs),
            pomodoroCount: Math.max(current.pomodoroCount, incoming.pomodoroCount),
            streakActive: current.streakActive || incoming.streakActive,
          });
        }
      }
      if (mergedStats.length > 0) {
        await db.dailyStats.bulkPut(mergedStats);
      }

      if (validated.customNotes && validated.customNotes.length > 0) {
        const notesById = new Map(existingNotes.map((n) => [n.wordId, n]));
        const mergedNotes: WordNote[] = [];
        for (const incoming of validated.customNotes) {
          const current = notesById.get(incoming.wordId);
          if (!current || incoming.updatedAt >= current.updatedAt) {
            mergedNotes.push(incoming);
          }
        }
        if (mergedNotes.length > 0) {
          await db.customNotes.bulkPut(mergedNotes);
        }
      }

      if (validated.readingBookmarks && validated.readingBookmarks.length > 0) {
        const bookmarkIds = new Set(existingBookmarks.map((b) => b.sentenceId));
        const newBookmarks = validated.readingBookmarks.filter((b) => !bookmarkIds.has(b.sentenceId));
        if (newBookmarks.length > 0) {
          await db.readingBookmarks.bulkPut(newBookmarks);
        }
      }
    },
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeTsvField(html: string): string {
  return html.replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
}

function sanitizeAnkiTag(tag: string): string {
  return tag.trim().replace(/\s+/g, '_');
}

/**
 * Generate an Anki 2.1.54+ compatible TSV deck with rich HTML back cards.
 */
export function exportAnkiTsv(
  words: VocabWord[],
  progressMap: Record<string, WordProgress>,
  scope: AnkiExportScope,
  notesMap?: Record<string, string>,
): string {
  const filtered = words.filter((word) => {
    const progress = progressMap[word.id];
    switch (scope) {
      case 'starred':
        return progress?.starred === true;
      case 'leech':
        return progress?.leech === true;
      case 'polysemy':
        return (
          Boolean(word.polysemyTrap) ||
          word.tags.includes('熟词僻义') ||
          word.translations.some((t) => t.isExamTrap)
        );
      case 'studied':
        return Boolean(
          progress && (progress.reps > 0 || progress.mastered || progress.starred || progress.state !== 0),
        );
    }
  });

  const lines: string[] = [
    '#separator:tab',
    '#html:true',
    '#columns:Front\tBack\tTags',
    '#tags column:3',
  ];

  for (const word of filtered) {
    const progress = progressMap[word.id];
    const phoneticParts: string[] = [];
    if (word.usphone) phoneticParts.push(`US /${escapeHtml(word.usphone)}/`);
    if (word.ukphone && word.ukphone !== word.usphone) {
      phoneticParts.push(`UK /${escapeHtml(word.ukphone)}/`);
    }

    const frontHtml = [
      `<div style="font-size:24px;font-weight:700;font-family:Georgia,serif;">${escapeHtml(word.word)}</div>`,
      phoneticParts.length > 0
        ? `<div style="font-size:13px;color:#666;margin-top:4px;font-family:monospace;">${phoneticParts.join(' · ')}</div>`
        : '',
      `<div style="font-size:11px;color:#B91C1C;margin-top:4px;">考研英语一 · ${escapeHtml(word.examFreq)}级高频</div>`,
    ]
      .filter(Boolean)
      .join('');

    const backSections: string[] = [];
    const transHtml = word.translations
      .map((t) => {
        const badge = t.isExamTrap
          ? '<span style="color:#B91C1C;font-weight:700;">[熟词僻义] </span>'
          : '';
        return `<div><b>${escapeHtml(t.pos)}</b> ${badge}${escapeHtml(t.cn)}</div>`;
      })
      .join('');
    if (transHtml) {
      backSections.push(`<div>${transHtml}</div>`);
    }

    if (word.polysemyTrap) {
      backSections.push(
        `<div style="margin-top:8px;padding:6px 8px;border-left:3px solid #C2410C;background:#FFF7ED;">` +
          `<div><b>熟词僻义预警：</b>常见义「${escapeHtml(word.polysemyTrap.commonCn)}」 → 考研考「<b>${escapeHtml(word.polysemyTrap.examCn)}</b>」</div>` +
          `<div style="font-size:12px;color:#555;margin-top:2px;">${escapeHtml(word.polysemyTrap.tip)}</div>` +
          `<div style="font-size:12px;margin-top:4px;"><i>${escapeHtml(word.polysemyTrap.sentenceEn)}</i><br>${escapeHtml(word.polysemyTrap.sentenceCn)}</div>` +
          `</div>`,
      );
    }

    if (word.sentences.length > 0) {
      const sentenceHtml = word.sentences
        .slice(0, 2)
        .map(
          (s) =>
            `<div style="margin-top:4px;"><i>${escapeHtml(s.en)}</i><br><span style="color:#555;">${escapeHtml(s.cn)}</span></div>`,
        )
        .join('');
      backSections.push(`<div style="margin-top:8px;"><b>真题语境例句</b>${sentenceHtml}</div>`);
    }

    if (word.phrases.length > 0) {
      const phraseHtml = word.phrases
        .slice(0, 3)
        .map((p) => `${escapeHtml(p.en)}（${escapeHtml(p.cn)}）`)
        .join('；');
      backSections.push(`<div style="margin-top:6px;font-size:12px;"><b>常用搭配：</b>${phraseHtml}</div>`);
    }

    if (word.remMethod) {
      backSections.push(
        `<div style="margin-top:6px;font-size:12px;color:#0F766E;"><b>词根助记：</b>${escapeHtml(word.remMethod)}</div>`,
      );
    }

    const customNote = notesMap?.[word.id]?.trim();
    if (customNote) {
      backSections.push(
        `<div style="margin-top:6px;font-size:12px;color:#444;"><b>个人笔记：</b>${escapeHtml(customNote)}</div>`,
      );
    }

    const tags = new Set<string>(['KaoYanLex', `Tier_${word.examFreq}`]);
    for (const tag of word.tags) {
      const cleaned = sanitizeAnkiTag(tag);
      if (cleaned) tags.add(cleaned);
    }
    if (word.polysemyTrap) tags.add('PolysemyTrap');
    if (progress?.starred) tags.add('Starred');
    if (progress?.leech) tags.add('Leech');

    lines.push(
      `${sanitizeTsvField(frontHtml)}\t${sanitizeTsvField(backSections.join(''))}\t${Array.from(tags).join(' ')}`,
    );
  }

  return lines.join('\n');
}

export async function clearAllUserData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.wordProgress, db.reviewLogs, db.dailyStats, db.settings, db.customNotes, db.readingBookmarks],
    async () => {
      await Promise.all([
        db.wordProgress.clear(),
        db.reviewLogs.clear(),
        db.dailyStats.clear(),
        db.settings.clear(),
        db.customNotes.clear(),
        db.readingBookmarks.clear(),
      ]);
    },
  );
}

export const dbService: IDatabaseService = {
  getAllProgress,
  getProgress,
  saveProgress,
  bulkSaveProgress,
  deleteProgress,
  addReviewLog,
  deleteReviewLog,
  getRecentReviewLogs,
  getAllDailyStats,
  getDailyStats,
  upsertDailyStats,
  getSettings,
  saveSettings,
  getAllNotes,
  saveNote,
  deleteNote,
  getAllReadingBookmarks,
  toggleReadingBookmark,
  exportBackup,
  importBackup,
  exportAnkiTsv,
  clearAllUserData,
};
