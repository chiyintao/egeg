import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audioEngine, clearAudioCache } from '@/audio/audioEngine';
import { clearAllUserData, dbService, getLocalDateKey } from '@/db/database';
import { clearCorpusCache, CORPUS_PATHS } from '@/engine/corpusLoader';
import { useAppStore } from '@/stores/useAppStore';
import { DEFAULT_USER_SETTINGS, type VocabWord } from '@/types';

const TEST_WORDS: VocabWord[] = [
  {
    id: 'w_address',
    word: 'address',
    rank: 1,
    examFreq: 'S',
    usphone: 'əˈdres',
    ukphone: 'əˈdres',
    translations: [
      { pos: 'n.', cn: '地址' },
      { pos: 'v.', cn: '处理，解决', isExamTrap: true },
    ],
    sentences: [{ en: 'Address the problem.', cn: '解决这个问题。' }],
    phrases: [],
    synonyms: [],
    relWords: [],
    tags: ['熟词僻义'],
    polysemyTrap: {
      commonCn: '地址',
      examCn: '处理，解决',
      tip: '真题高频动词义',
      sentenceEn: 'Address the problem.',
      sentenceCn: '解决这个问题。',
    },
  },
  {
    id: 'w_court',
    word: 'court',
    rank: 2,
    examFreq: 'S',
    usphone: 'kɔːrt',
    ukphone: 'kɔːt',
    translations: [{ pos: 'v.', cn: '招致；讨好', isExamTrap: true }],
    sentences: [],
    phrases: [],
    synonyms: [],
    relWords: [],
    tags: ['高频'],
  },
  {
    id: 'w_novel',
    word: 'novel',
    rank: 3,
    examFreq: 'A',
    usphone: 'ˈnɑːvl',
    ukphone: 'ˈnɒvl',
    translations: [{ pos: 'adj.', cn: '新颖的', isExamTrap: true }],
    sentences: [],
    phrases: [],
    synonyms: [],
    relWords: [],
    tags: [],
  },
];

function stubCorpusFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      const data = target === CORPUS_PATHS.core ? TEST_WORDS : [];
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
}

describe('useAppStore end-to-end persistence, undo rollback, and audioEngine', () => {
  beforeEach(async () => {
    clearCorpusCache();
    clearAudioCache();
    await clearAllUserData();
    useAppStore.setState({
      initialized: false,
      isLoading: false,
      loadError: null,
      route: 'dashboard',
      activeLabTab: 'polysemy',
      focusedWordId: null,
      words: [],
      wordById: {},
      polysemyTraps: [],
      confusableGroups: [],
      confusableByWord: {},
      readingSentences: [],
      writingUpgrades: [],
      progressMap: {},
      dailyStatsMap: {},
      recentLogs: [],
      notesMap: {},
      readingBookmarks: {},
      settings: { ...DEFAULT_USER_SETTINGS },
      undoStack: [],
      pendingSessionConfig: null,
      celebrationEvent: null,
      toastMessage: null,
    });
    stubCorpusFetch();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hydrates store, persists FSRS review, and cleanly rolls back both DB and state on undoLastReview', async () => {
    await useAppStore.getState().initializeApp();
    expect(useAppStore.getState().initialized).toBe(true);
    expect(useAppStore.getState().words).toHaveLength(3);
    expect(document.documentElement.dataset.theme).toBe('paper');

    // First review of a brand-new word
    const p1 = await useAppStore.getState().recordReview('w_address', 3, 'flashcard', 1800);
    expect(p1.reps).toBe(1);
    expect(useAppStore.getState().undoStack).toHaveLength(1);
    expect(useAppStore.getState().getTodayStats().newWordsCount).toBe(1);
    expect(await dbService.getProgress('w_address')).toEqual(p1);
    expect(await dbService.getRecentReviewLogs(10)).toHaveLength(1);

    // Second review of the same word
    const p2 = await useAppStore.getState().recordReview('w_address', 4, 'spelling', 1200);
    expect(p2.reps).toBe(2);
    expect(useAppStore.getState().getTodayStats().reviewedCount).toBe(1);
    expect(useAppStore.getState().getTodayStats().spellingCount).toBe(1);
    expect(await dbService.getRecentReviewLogs(10)).toHaveLength(2);

    // Undo second review -> restores p1 cleanly
    expect(await useAppStore.getState().undoLastReview()).toBe(true);
    expect(useAppStore.getState().progressMap.w_address).toEqual(p1);
    expect(await dbService.getProgress('w_address')).toEqual(p1);
    expect(await dbService.getRecentReviewLogs(10)).toHaveLength(1);
    expect(useAppStore.getState().getTodayStats().reviewedCount).toBe(0);
    expect(useAppStore.getState().getTodayStats().spellingCount).toBe(0);

    // Undo first review -> deletes progress completely & zeros today's new count
    expect(await useAppStore.getState().undoLastReview()).toBe(true);
    expect(useAppStore.getState().progressMap.w_address).toBeUndefined();
    expect(await dbService.getProgress('w_address')).toBeUndefined();
    expect(await dbService.getRecentReviewLogs(10)).toHaveLength(0);
    expect(useAppStore.getState().getTodayStats().newWordsCount).toBe(0);

    // Nothing left to undo
    expect(await useAppStore.getState().undoLastReview()).toBe(false);
  });

  it('syncs theme immediately, handles star/master/push/notes/bookmarks/pomodoro, and calculates streaks', async () => {
    await useAppStore.getState().initializeApp();

    await useAppStore.getState().updateSettings({ theme: 'midnight' });
    expect(document.documentElement.dataset.theme).toBe('midnight');
    expect((await dbService.getSettings()).theme).toBe('midnight');

    // Star & master toggles
    expect(await useAppStore.getState().toggleStarred('w_court')).toBe(true);
    expect(useAppStore.getState().progressMap.w_court.starred).toBe(true);

    expect(await useAppStore.getState().toggleMastered('w_novel')).toBe(true);
    expect(useAppStore.getState().progressMap.w_novel.status).toBe('mastered');
    expect(await useAppStore.getState().toggleMastered('w_novel')).toBe(false);
    expect(useAppStore.getState().progressMap.w_novel.status).toBe('new');

    // Push word to immediate due queue
    const pushed = await useAppStore.getState().pushWordToStudy('w_novel');
    expect(pushed.status).toBe('learning');
    expect(useAppStore.getState().getTodayQueue('due').dueIds).toContain('w_novel');

    // Notes & reading bookmarks
    await useAppStore.getState().saveWordNote('w_address', '英一阅读高频动词');
    expect(useAppStore.getState().notesMap.w_address).toBe('英一阅读高频动词');

    expect(await useAppStore.getState().toggleReadingBookmark('rs_1')).toBe(true);
    expect(useAppStore.getState().readingBookmarks.rs_1).toBe(true);
    expect(await useAppStore.getState().toggleReadingBookmark('rs_1')).toBe(false);
    expect(useAppStore.getState().readingBookmarks.rs_1).toBeUndefined();

    // Streak calculation: preserve yesterday's 2-day streak before today's first study
    const now = new Date();
    const y1 = getLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    const y2 = getLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2));
    useAppStore.setState({
      dailyStatsMap: {
        [y1]: {
          date: y1,
          newWordsCount: 5,
          reviewedCount: 10,
          correctCount: 14,
          wrongCount: 1,
          spellingCount: 0,
          quizCount: 0,
          studyDurationMs: 60_000,
          pomodoroCount: 0,
          streakActive: true,
        },
        [y2]: {
          date: y2,
          newWordsCount: 8,
          reviewedCount: 0,
          correctCount: 8,
          wrongCount: 0,
          spellingCount: 0,
          quizCount: 0,
          studyDurationMs: 60_000,
          pomodoroCount: 0,
          streakActive: true,
        },
      },
    });
    expect(useAppStore.getState().getStreakDays()).toBe(2);

    // Completing a Pomodoro activates today -> streak becomes 3
    await useAppStore.getState().recordPomodoroComplete(1_500_000);
    expect(useAppStore.getState().getTodayStats().pomodoroCount).toBe(1);
    expect(useAppStore.getState().getStreakDays()).toBe(3);

    // Anki TSV export & full reset
    const anki = useAppStore.getState().exportAnkiDeck('polysemy');
    expect(anki).toContain('address');

    const backup = await useAppStore.getState().exportUserData();
    await useAppStore.getState().resetAllProgress();
    expect(Object.keys(useAppStore.getState().progressMap)).toHaveLength(0);
    expect(document.documentElement.dataset.theme).toBe('paper');

    await useAppStore.getState().importUserData(backup, 'replace');
    expect(useAppStore.getState().settings.theme).toBe('midnight');
    expect(useAppStore.getState().notesMap.w_address).toBe('英一阅读高频动词');
  });

  it('degrades audioEngine gracefully across Youdao -> Free Dictionary -> Web Speech fallbacks', async () => {
    expect(() => audioEngine.playEffect('correct', false)).not.toThrow();
    expect(() => audioEngine.playEffect('tick', true)).not.toThrow();
    expect(() => audioEngine.playEffect('complete', true)).not.toThrow();

    // Simulate online Audio failing so speakWord cascades Youdao -> Free Dictionary -> Web Speech
    class FailingAudio {
      src = '';
      preload = '';
      currentTime = 0;
      playbackRate = 1;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onabort: (() => void) | null = null;
      pause(): void {}
      play(): Promise<void> {
        return Promise.reject(new Error('blocked'));
      }
    }
    vi.stubGlobal('Audio', FailingAudio);
    expect(() => audioEngine.prefetchWords(['address', 'court', 'novel'], 'uk')).not.toThrow();
    expect(() => audioEngine.stopSpeaking()).not.toThrow();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify([{ phonetics: [{ audio: 'https://cdn.example.com/address-uk.mp3' }] }]), { status: 200 })),
    );

    const speakSpy = vi.fn((utterance: { onend?: () => void }) => {
      utterance.onend?.();
    });
    const cancelSpy = vi.fn();
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak: speakSpy,
        cancel: cancelSpy,
        getVoices: () => [{ lang: 'en-GB' }],
      },
    });

    await audioEngine.speakWord('address', { accent: 'uk', rate: 0.75, preferOnline: true });
    expect(speakSpy).toHaveBeenCalledTimes(1);

    await audioEngine.speakSentence('Address the root cause.', { accent: 'us', rate: 1.25 });
    expect(speakSpy).toHaveBeenCalledTimes(2);
    expect(audioEngine.isSpeechSupported()).toBe(true);
  });

  it('supports navigation options, queue summary, forecast, exam quota plan, and leech toast', async () => {
    await useAppStore.getState().initializeApp();

    useAppStore.getState().navigate('lab', { labTab: 'reading', focusWordId: 'w_address' });
    expect(useAppStore.getState().route).toBe('lab');
    expect(useAppStore.getState().activeLabTab).toBe('reading');
    expect(useAppStore.getState().focusedWordId).toBe('w_address');

    // Trigger leech warning toast at minimum sanitized threshold=2
    await useAppStore.getState().updateSettings({ leechThreshold: 2 });
    await useAppStore.getState().recordReview('w_address', 4, 'flashcard', 500); // Graduate to Review
    await useAppStore.getState().recordReview('w_address', 1, 'flashcard', 500); // Lapse 1 -> Relearning
    await useAppStore.getState().recordReview('w_address', 3, 'flashcard', 500); // Recover to Review
    await useAppStore.getState().recordReview('w_address', 1, 'flashcard', 500); // Lapse 2 -> Leech!
    expect(useAppStore.getState().progressMap.w_address.leech).toBe(true);
    expect(useAppStore.getState().toastMessage?.tone).toBe('warning');
    expect(useAppStore.getState().toastMessage?.text).toContain('顽固词本');

    const summary = useAppStore.getState().getQueueSummary('all');
    expect(summary.totalDeckWords).toBe(3);
    expect(summary.learningCount).toBe(1);

    const forecast = useAppStore.getState().getReviewForecast(14);
    expect(forecast).toHaveLength(14);

    const quota = useAppStore.getState().getExamQuotaPlan();
    expect(quota.unlearnedCount).toBe(2);
  });
});
