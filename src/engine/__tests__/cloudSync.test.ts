import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearSyncConfig,
  decodePairingCode,
  encodePairingCode,
  loadSyncConfig,
  mergeBackupPayloads,
  saveSyncConfig,
  syncWithGitHubGist,
  syncWithLanServer,
} from '@/engine/cloudSync';
import { createInitialProgress } from '@/engine/fsrsEngine';
import { DEFAULT_USER_SETTINGS, type BackupPayload } from '@/types';

function makePayload(overrides: Partial<BackupPayload> = {}): BackupPayload {
  return {
    version: 1,
    appName: 'KaoYanLex',
    exportedAt: '2026-12-24T10:00:00.000Z',
    settings: { ...DEFAULT_USER_SETTINGS },
    wordProgress: [],
    reviewLogs: [],
    dailyStats: [],
    customNotes: [],
    readingBookmarks: [],
    ...overrides,
  };
}

describe('cloudSync (3-device merge, pairing codes, GitHub Gist & LAN sync)', () => {
  beforeEach(() => {
    clearSyncConfig();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('merges concurrent PC and Phone backups cleanly without losing progress or local UI theme', () => {
    const localProgressOlder = {
      ...createInitialProgress('w_1', 1000),
      reps: 1,
      updatedAt: 2000,
    };
    const remoteProgressNewer = {
      ...createInitialProgress('w_1', 1000),
      reps: 3,
      starred: true,
      updatedAt: 5000,
    };
    const localOnly = {
      ...createInitialProgress('w_local', 1500),
      reps: 1,
      updatedAt: 3000,
    };
    const remoteOnly = {
      ...createInitialProgress('w_remote', 2500),
      reps: 2,
      updatedAt: 4000,
    };

    const local = makePayload({
      settings: {
        ...DEFAULT_USER_SETTINGS,
        theme: 'midnight',
        voicePersona: 'en-GB-RyanNeural',
        streakFreezes: 1,
        onboardingDone: true,
      },
      wordProgress: [localProgressOlder, localOnly],
      dailyStats: [
        {
          date: '2026-12-24',
          newWordsCount: 10,
          reviewedCount: 25,
          correctCount: 30,
          wrongCount: 5,
          spellingCount: 4,
          quizCount: 2,
          studyDurationMs: 300_000,
          pomodoroCount: 1,
          streakActive: true,
        },
      ],
      reviewLogs: [
        {
          wordId: 'w_1',
          rating: 3,
          mode: 'flashcard',
          reviewedAt: 2000,
          elapsedMs: 1200,
          prevState: 0,
          nextState: 1,
          prevDue: 1000,
          nextDue: 5000,
          prevStability: 0,
          nextStability: 2,
          prevDifficulty: 0,
          nextDifficulty: 5,
          scheduledDays: 0,
          learningSteps: 1,
          isCorrect: true,
        },
      ],
      customNotes: [{ wordId: 'w_1', content: '旧笔记', updatedAt: 100 }],
      readingBookmarks: [{ sentenceId: 'rs_1', createdAt: 100 }],
    });

    const remote = makePayload({
      settings: {
        ...DEFAULT_USER_SETTINGS,
        theme: 'paper',
        voicePersona: 'en-US-AvaMultilingualNeural',
        streakFreezes: 2,
        lastFreezeEarnedStreak: 6,
      },
      wordProgress: [remoteProgressNewer, remoteOnly],
      dailyStats: [
        {
          date: '2026-12-24',
          newWordsCount: 15,
          reviewedCount: 18,
          correctCount: 28,
          wrongCount: 5,
          spellingCount: 6,
          quizCount: 0,
          studyDurationMs: 420_000,
          pomodoroCount: 2,
          streakActive: true,
        },
        {
          date: '2026-12-23',
          newWordsCount: 5,
          reviewedCount: 5,
          correctCount: 10,
          wrongCount: 0,
          spellingCount: 0,
          quizCount: 0,
          studyDurationMs: 120_000,
          pomodoroCount: 0,
          streakActive: true,
        },
      ],
      reviewLogs: [
        // Duplicate of local log — must dedup
        {
          wordId: 'w_1',
          rating: 3,
          mode: 'flashcard',
          reviewedAt: 2000,
          elapsedMs: 1200,
          prevState: 0,
          nextState: 1,
          prevDue: 1000,
          nextDue: 5000,
          prevStability: 0,
          nextStability: 2,
          prevDifficulty: 0,
          nextDifficulty: 5,
          scheduledDays: 0,
          learningSteps: 1,
          isCorrect: true,
        },
        // Distinct phone log
        {
          wordId: 'w_remote',
          rating: 4,
          mode: 'spelling',
          reviewedAt: 4000,
          elapsedMs: 900,
          prevState: 0,
          nextState: 2,
          prevDue: 2500,
          nextDue: 99_000,
          prevStability: 0,
          nextStability: 4,
          prevDifficulty: 0,
          nextDifficulty: 4,
          scheduledDays: 4,
          learningSteps: 0,
          isCorrect: true,
        },
      ],
      customNotes: [{ wordId: 'w_1', content: '新笔记', updatedAt: 500 }],
      readingBookmarks: [{ sentenceId: 'rs_2', createdAt: 200 }],
    });

    const merged = mergeBackupPayloads(local, remote);
    expect(merged.wordProgress).toHaveLength(3);
    expect(merged.wordProgress.find((p) => p.wordId === 'w_1')?.reps).toBe(3);
    expect(merged.wordProgress.find((p) => p.wordId === 'w_1')?.starred).toBe(true);

    expect(merged.dailyStats).toHaveLength(2);
    const today = merged.dailyStats.find((s) => s.date === '2026-12-24')!;
    expect(today.newWordsCount).toBe(15);
    expect(today.reviewedCount).toBe(25);
    expect(today.spellingCount).toBe(6);
    expect(today.quizCount).toBe(2);
    expect(today.pomodoroCount).toBe(2);

    expect(merged.reviewLogs).toHaveLength(2);
    expect(merged.customNotes).toEqual([{ wordId: 'w_1', content: '新笔记', updatedAt: 500 }]);
    expect(merged.readingBookmarks).toHaveLength(2);

    // Local theme & voice persona stay untouched; shared streak freezes reconcile upward
    expect(merged.settings.theme).toBe('midnight');
    expect(merged.settings.voicePersona).toBe('en-GB-RyanNeural');
    expect(merged.settings.onboardingDone).toBe(true);
    expect(merged.settings.streakFreezes).toBe(2);
    expect(merged.settings.lastFreezeEarnedStreak).toBe(6);
  });

  it('roundtrips pairing codes and rejects malformed strings', () => {
    const code = encodePairingCode('ghp_abc1234567890', '0123456789abcdef0123');
    expect(code.startsWith('KYLX1:')).toBe(true);
    expect(decodePairingCode(code)).toEqual({
      token: 'ghp_abc1234567890',
      gistId: '0123456789abcdef0123',
    });

    expect(() => decodePairingCode('BAD:123')).toThrow();
    expect(() => decodePairingCode('KYLX1:!!!')).toThrow();
    expect(() => encodePairingCode('', '0123456789')).toThrow();
  });

  it('creates a private GitHub Secret Gist on first sync and pull-merge-patches on subsequent sync', async () => {
    const local = makePayload({ wordProgress: [createInitialProgress('w_pc', 1000)] });
    let applied: BackupPayload | null = null;

    const fetchMock = vi
      .fn()
      // First call: POST /gists to create secret gist
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'gist_secret_123456' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      // Second sync: GET existing gist
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'gist_secret_123456',
            files: {
              'kaoyanlex-sync.json': {
                content: JSON.stringify(
                  makePayload({ wordProgress: [createInitialProgress('w_phone', 2000)] }),
                ),
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      // Second sync: PATCH merged payload back
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'gist_secret_123456' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const created = await syncWithGitHubGist(
      { ...loadSyncConfig(), githubToken: 'ghp_validtoken12345' },
      async () => local,
      async (p) => {
        applied = p;
      },
    );
    expect(created.createdRemote).toBe(true);
    expect(created.gistId).toBe('gist_secret_123456');
    expect(loadSyncConfig().gistId).toBe('gist_secret_123456');

    const second = await syncWithGitHubGist(
      loadSyncConfig(),
      async () => local,
      async (p) => {
        applied = p;
      },
    );
    expect(second.createdRemote).toBe(false);
    expect(second.progressCount).toBe(2);
    expect((applied as BackupPayload | null)?.wordProgress).toHaveLength(2);
  });

  it('syncs cleanly with local LAN sync endpoint', async () => {
    const local = makePayload({ wordProgress: [createInitialProgress('w_a', 1000)] });
    const remote = makePayload({ wordProgress: [createInitialProgress('w_b', 2000)] });
    let appliedCount = 0;

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ available: true, hasSnapshot: true, updatedAt: '2026-12-24T10:00:00.000Z' }), {
            status: 200,
          }),
        )
        .mockResolvedValueOnce(new Response(JSON.stringify(remote), { status: 200 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 })),
    );

    const result = await syncWithLanServer(
      async () => local,
      async (merged) => {
        appliedCount = merged.wordProgress.length;
      },
    );
    expect(result.provider).toBe('lan');
    expect(result.progressCount).toBe(2);
    expect(appliedCount).toBe(2);
    expect(saveSyncConfig({ autoSync: true }).autoSync).toBe(true);
  });
});
