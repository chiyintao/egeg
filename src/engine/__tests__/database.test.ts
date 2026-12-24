import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAllUserData,
  dbService,
  exportAnkiTsv,
  exportBackup,
  getLocalDateKey,
  importBackup,
  validateBackupPayload,
} from '@/db/database';
import { applyReview, createInitialProgress } from '@/engine/fsrsEngine';
import {
  DEFAULT_USER_SETTINGS,
  type BackupPayload,
  type DailyStats,
  type VocabWord,
  type WordProgress,
} from '@/types';

const SAMPLE_WORDS: VocabWord[] = [
  {
    id: 'ky_1',
    word: 'address',
    rank: 1,
    examFreq: 'S',
    usphone: 'əˈdres',
    ukphone: 'əˈdres',
    translations: [
      { pos: 'n.', cn: '地址；演讲' },
      { pos: 'v.', cn: '着手解决，处理（问题）', isExamTrap: true },
    ],
    sentences: [
      {
        en: 'Governments must address climate change decisively.',
        cn: '各国政府必须果断应对气候变化。',
      },
    ],
    phrases: [{ en: 'address the issue', cn: '解决问题' }],
    synonyms: [],
    relWords: [],
    remMethod: 'ad(朝向)+dress(整理)→整理问题→处理',
    tags: ['高频', '熟词僻义'],
    polysemyTrap: {
      commonCn: '地址；演讲',
      examCn: '处理，着手解决',
      tip: '考研阅读高频动词义',
      sentenceEn: 'The committee failed to address the root cause.',
      sentenceCn: '委员会未能解决根本原因。',
    },
  },
  {
    id: 'ky_2',
    word: 'ephemeral',
    rank: 2,
    examFreq: 'B',
    usphone: 'ɪˈfemərəl',
    ukphone: 'ɪˈfemərəl',
    translations: [{ pos: 'adj.', cn: '短暂的；转瞬即逝的' }],
    sentences: [],
    phrases: [],
    synonyms: [],
    relWords: [],
    tags: ['阅读进阶'],
  },
];

describe('database service (Dexie + fake-indexeddb)', () => {
  beforeEach(async () => {
    await clearAllUserData();
  });

  it('formats local calendar date keys consistently as YYYY-MM-DD', () => {
    const d = new Date(2026, 0, 5, 23, 59, 0); // Jan 5, 2026 local
    expect(getLocalDateKey(d)).toBe('2026-01-05');
    expect(getLocalDateKey(d.getTime())).toBe('2026-01-05');
  });

  it('persists word progress, review logs, daily stats, settings, notes, and reading bookmarks', async () => {
    const now = Date.now();
    const { nextProgress, reviewLog } = applyReview(null, 'ky_1', 3, 'flashcard', 1400, 0.9, 6, now);

    await dbService.saveProgress(nextProgress);
    const loadedProgress = await dbService.getProgress('ky_1');
    expect(loadedProgress).toEqual(nextProgress);

    const logId = await dbService.addReviewLog(reviewLog);
    expect(typeof logId).toBe('number');
    const logs = await dbService.getRecentReviewLogs(10);
    expect(logs).toHaveLength(1);
    expect(logs[0].wordId).toBe('ky_1');
    await dbService.deleteReviewLog(logId);
    expect(await dbService.getRecentReviewLogs(10)).toHaveLength(0);

    const todayStats: DailyStats = {
      date: '2026-12-24',
      newWordsCount: 15,
      reviewedCount: 40,
      correctCount: 50,
      wrongCount: 5,
      spellingCount: 10,
      quizCount: 8,
      studyDurationMs: 1_200_000,
      pomodoroCount: 2,
      streakActive: true,
    };
    await dbService.upsertDailyStats(todayStats);
    expect(await dbService.getDailyStats('2026-12-24')).toEqual(todayStats);

    await dbService.saveSettings({ ...DEFAULT_USER_SETTINGS, theme: 'midnight', dailyNewLimit: 45 });
    const settings = await dbService.getSettings();
    expect(settings.theme).toBe('midnight');
    expect(settings.dailyNewLimit).toBe(45);

    await dbService.saveNote('ky_1', '真题常见搭配 address the concern');
    expect((await dbService.getAllNotes())[0].content).toContain('address the concern');
    await dbService.saveNote('ky_1', '   '); // whitespace clears note
    expect(await dbService.getAllNotes()).toHaveLength(0);

    expect(await dbService.toggleReadingBookmark('rs_01')).toBe(true);
    expect(await dbService.getAllReadingBookmarks()).toHaveLength(1);
    expect(await dbService.toggleReadingBookmark('rs_01')).toBe(false);
    expect(await dbService.getAllReadingBookmarks()).toHaveLength(0);
  });

  it('roundtrips full JSON backup export/import in replace and merge modes cleanly', async () => {
    const now = Date.now();
    const p1 = { ...applyReview(null, 'ky_1', 4, 'flashcard', 900, 0.9, 6, now - 1000).nextProgress, starred: true };
    const log1 = applyReview(null, 'ky_1', 4, 'flashcard', 900, 0.9, 6, now - 1000).reviewLog;

    await dbService.saveProgress(p1);
    await dbService.addReviewLog(log1);
    await dbService.upsertDailyStats({
      date: '2026-12-24',
      newWordsCount: 5,
      reviewedCount: 10,
      correctCount: 14,
      wrongCount: 1,
      spellingCount: 2,
      quizCount: 3,
      studyDurationMs: 60_000,
      pomodoroCount: 1,
      streakActive: true,
    });
    await dbService.saveSettings({ ...DEFAULT_USER_SETTINGS, theme: 'forest', requestRetention: 0.93 });
    await dbService.saveNote('ky_1', '核心熟词僻义');
    await dbService.toggleReadingBookmark('rs_02');

    const backup = await exportBackup();
    expect(backup.version).toBe(1);
    expect(backup.appName).toBe('KaoYanLex');
    expect(backup.wordProgress).toHaveLength(1);
    expect(backup.reviewLogs).toHaveLength(1);
    expect(backup.customNotes).toHaveLength(1);
    expect(backup.readingBookmarks).toHaveLength(1);

    // Wipe DB then restore via replace mode
    await clearAllUserData();
    expect(await dbService.getAllProgress()).toHaveLength(0);

    await importBackup(backup, 'replace');
    expect(await dbService.getProgress('ky_1')).toEqual(p1);
    expect((await dbService.getSettings()).theme).toBe('forest');
    expect((await dbService.getAllNotes())[0].content).toBe('核心熟词僻义');
    expect((await dbService.getAllReadingBookmarks())[0].sentenceId).toBe('rs_02');

    // Add a newer local word, then merge the same backup again (must keep local word & not duplicate review logs!)
    const p2 = createInitialProgress('ky_2', now);
    await dbService.saveProgress({ ...p2, reps: 2, state: 2, status: 'review', updatedAt: now + 5000 });
    await importBackup(backup, 'merge');

    const allProgress = await dbService.getAllProgress();
    expect(allProgress).toHaveLength(2);
    expect(await dbService.getRecentReviewLogs(50)).toHaveLength(1); // deduplicated!
  });

  it('strictly rejects malformed backup payloads without corrupting existing data', async () => {
    const existing = createInitialProgress('ky_1');
    await dbService.saveProgress(existing);

    const invalidPayloads: unknown[] = [
      null,
      'not-an-object',
      { version: 2, appName: 'KaoYanLex' },
      { version: 1, appName: 'WrongApp', exportedAt: '2026-12-24', settings: {}, wordProgress: [], reviewLogs: [], dailyStats: [] },
      {
        version: 1,
        appName: 'KaoYanLex',
        exportedAt: '2026-12-24',
        settings: { theme: 'neon-purple' },
        wordProgress: [],
        reviewLogs: [],
        dailyStats: [],
      },
      {
        version: 1,
        appName: 'KaoYanLex',
        exportedAt: '2026-12-24',
        settings: DEFAULT_USER_SETTINGS,
        wordProgress: [{ wordId: 'ky_1', due: 'bad-number', stability: 1, difficulty: 5, reps: 1, lapses: 0, state: 1, status: 'learning' }],
        reviewLogs: [],
        dailyStats: [],
      },
      {
        version: 1,
        appName: 'KaoYanLex',
        exportedAt: '2026-12-24',
        settings: DEFAULT_USER_SETTINGS,
        wordProgress: [],
        reviewLogs: [],
        dailyStats: [{ date: '2026/12/24', newWordsCount: 1 }],
      },
    ];

    for (const bad of invalidPayloads) {
      expect(() => validateBackupPayload(bad)).toThrow();
      await expect(importBackup(bad as BackupPayload, 'replace')).rejects.toThrow();
    }

    // Existing DB data remains untouched
    expect(await dbService.getProgress('ky_1')).toEqual(existing);
  });

  it('exports valid Anki-compatible TSV across starred, leech, polysemy, and studied scopes', () => {
    const progressMap: Record<string, WordProgress> = {
      ky_1: {
        ...createInitialProgress('ky_1'),
        reps: 3,
        state: 2,
        status: 'review',
        starred: true,
        lapses: 6,
        leech: true,
      },
      ky_2: {
        ...createInitialProgress('ky_2'),
        reps: 1,
        state: 1,
        status: 'learning',
        starred: false,
      },
    };

    const starredTsv = exportAnkiTsv(SAMPLE_WORDS, progressMap, 'starred', {
      ky_1: '注意动词义\n真题常考',
    });
    const lines = starredTsv.split('\n');
    expect(lines[0]).toBe('#separator:tab');
    expect(lines[1]).toBe('#html:true');
    expect(lines).toHaveLength(5); // 4 header directives + 1 card
    const cols = lines[4].split('\t');
    expect(cols).toHaveLength(3);
    expect(cols[0]).toContain('address');
    expect(cols[1]).toContain('熟词僻义预警');
    expect(cols[1]).toContain('注意动词义<br>真题常考');
    expect(cols[2]).toContain('Starred');
    expect(cols[2]).toContain('Leech');

    expect(exportAnkiTsv(SAMPLE_WORDS, progressMap, 'leech').split('\n')).toHaveLength(5);
    expect(exportAnkiTsv(SAMPLE_WORDS, progressMap, 'polysemy').split('\n')).toHaveLength(5);
    expect(exportAnkiTsv(SAMPLE_WORDS, progressMap, 'studied').split('\n')).toHaveLength(6); // 4 headers + 2 studied cards
  });
});
