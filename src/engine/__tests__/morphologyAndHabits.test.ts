import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audioEngine } from '@/audio/audioEngine';
import { clearAllUserData, dbService, getLocalDateKey, importBackup } from '@/db/database';
import { clearCorpusCache, CORPUS_PATHS } from '@/engine/corpusLoader';
import { applyReview, getForgettingCurveData } from '@/engine/fsrsEngine';
import {
  analyzeMorphology,
  PREFIX_DICT,
  ROOT_DICT,
  splitSyllables,
  SUFFIX_DICT,
} from '@/engine/morphologyHelper';
import { useAppStore } from '@/stores/useAppStore';
import {
  DEFAULT_USER_SETTINGS,
  type BackupPayload,
  type ConfusableGroup,
  type DailyStats,
  type VocabWord,
  type WordProgress,
} from '@/types';

const TEST_WORDS: VocabWord[] = Array.from({ length: 12 }, (_, idx) => ({
  id: `w_${idx + 1}`,
  word: idx === 0 ? 'adapt' : idx === 1 ? 'adopt' : idx === 2 ? 'address' : `vocab${idx + 1}`,
  rank: idx + 1,
  examFreq: idx < 4 ? 'S' : 'A',
  usphone: 'test',
  ukphone: 'test',
  translations: [{ pos: 'v.', cn: '测试释义', isExamTrap: idx === 2 }],
  sentences: [],
  phrases: [],
  synonyms: [],
  relWords: [],
  tags: idx === 2 ? ['熟词僻义'] : ['高频'],
  ...(idx === 2
    ? {
        polysemyTrap: {
          commonCn: '地址',
          examCn: '处理，解决',
          tip: '真题高频义',
          sentenceEn: 'Address the issue.',
          sentenceCn: '解决问题。',
        },
      }
    : {}),
}));

const TEST_CONFUSABLES: ConfusableGroup[] = [
  {
    id: 'cg_1',
    title: 'adapt / adopt / adept',
    category: '形近动词',
    distinctionTip: 'a-apt 适应，o-opt 选择采纳，e-ept 熟练',
    items: [
      { word: 'adapt', wordId: 'w_1', usphone: 'əˈdæpt', pos: 'v.', cn: '适应；改编', keyHint: 'apt 恰当→适应' },
      { word: 'adopt', wordId: 'w_2', usphone: 'əˈdɑːpt', pos: 'v.', cn: '采纳；收养', keyHint: 'opt 选择→采纳' },
    ],
    contrastSentenceEn: 'Companies adapt strategies and adopt new tools.',
    contrastSentenceCn: '企业调整策略并采纳新工具。',
  },
];

function stubV2CorpusFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL | Request) => {
      const target = String(url);
      let body: unknown = [];
      if (target === CORPUS_PATHS.core) body = TEST_WORDS;
      if (target === CORPUS_PATHS.confusable) body = TEST_CONFUSABLES;
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
}

function makeDayKey(daysAgo: number): string {
  const now = new Date();
  return getLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo));
}

function makeActiveDay(date: string, words = 6): DailyStats {
  return {
    date,
    newWordsCount: words,
    reviewedCount: 0,
    correctCount: words,
    wrongCount: 0,
    spellingCount: 0,
    quizCount: 0,
    studyDurationMs: 60_000,
    pomodoroCount: 0,
    streakActive: true,
  };
}

describe('morphologyHelper (analyzeMorphology & splitSyllables)', () => {
  it('contains rich curated Kaoyan prefix (120+), root (70+), and suffix (45+) dictionaries', () => {
    expect(PREFIX_DICT.length).toBeGreaterThanOrEqual(120);
    expect(ROOT_DICT.length).toBeGreaterThanOrEqual(70);
    expect(SUFFIX_DICT.length).toBeGreaterThanOrEqual(45);
  });

  it('analyzes Kaoyan English I words accurately and rejects short or monomorphemic false splits', () => {
    const predict = analyzeMorphology('predict');
    expect(predict).not.toBeNull();
    expect(predict!.parts.map((p) => `${p.type}:${p.piece}`)).toEqual(['prefix:pre-', 'root:dict']);
    expect(predict!.summary).toContain('pre-');
    expect(predict!.summary).toContain('dict');

    const contradict = analyzeMorphology('contradict');
    expect(contradict).not.toBeNull();
    expect(contradict!.parts.map((p) => `${p.type}:${p.piece}`)).toEqual([
      'prefix:contra-',
      'root:dict',
    ]);

    const transport = analyzeMorphology('transportation');
    expect(transport).not.toBeNull();
    expect(transport!.parts.map((p) => `${p.type}:${p.piece}`)).toEqual([
      'prefix:trans-',
      'root:port',
      'suffix:-ation',
    ]);

    const unpredictable = analyzeMorphology('unpredictable');
    expect(unpredictable).not.toBeNull();
    expect(unpredictable!.parts.map((p) => p.piece)).toEqual(['un-', 'pre-', 'dict', '-able']);

    // Short words & common false-positive words return null
    for (const w of ['act', 'cat', 'time', 'book', 'apple', 'table', 'under', 'metal', 'union', '']) {
      expect(analyzeMorphology(w)).toBeNull();
    }
  });

  it('splits long Kaoyan words into readable syllables without ever losing a single character', () => {
    const words = [
      'unprecedented',
      'infrastructure',
      'sustainability',
      'conscientious',
      'compromise',
      'internationalization',
      'Infrastructure',
      'abandon',
      'cat',
    ];

    for (const w of words) {
      const syllables = splitSyllables(w);
      expect(syllables.join('')).toBe(w);
      expect(syllables.every((s) => s.length > 0)).toBe(true);
    }

    expect(splitSyllables('unprecedented').length).toBeGreaterThanOrEqual(4);
    expect(splitSyllables('infrastructure').length).toBeGreaterThanOrEqual(3);
    expect(splitSyllables('sustainability').length).toBeGreaterThanOrEqual(5);
    expect(splitSyllables('conscientious').length).toBeGreaterThanOrEqual(3);
    expect(splitSyllables('cat')).toEqual(['cat']);
  });
});

describe('getForgettingCurveData (v2.5)', () => {
  it('returns a projected post-3-review curve when studiedCount === 0 and real stability curve once studied', () => {
    const projected = getForgettingCurveData({}, 0.9);
    expect(projected.studiedCount).toBe(0);
    expect(projected.avgStabilityDays).toBeGreaterThan(5);
    expect(projected.points.map((p) => p.day)).toEqual([0, 1, 2, 3, 5, 7, 10, 14, 21, 30]);
    expect(projected.points[0].naturalRetention).toBe(1);
    expect(projected.points[0].fsrsRetention).toBe(1);

    for (const pt of projected.points.slice(1)) {
      expect(pt.naturalRetention).toBeGreaterThan(0);
      expect(pt.naturalRetention).toBeLessThanOrEqual(1);
      expect(pt.fsrsRetention).toBeGreaterThan(pt.naturalRetention);
      expect(pt.fsrsRetention).toBeLessThanOrEqual(1);
    }

    // With real studied cards
    const now = Date.now();
    const p1 = applyReview(null, 'w_1', 4, 'flashcard', 500, 0.9, 6, now).nextProgress;
    const p2 = { ...p1, wordId: 'w_2', stability: 20 };
    const progressMap: Record<string, WordProgress> = { w_1: p1, w_2: p2 };

    const realCurve = getForgettingCurveData(progressMap, 0.9);
    expect(realCurve.studiedCount).toBe(2);
    expect(realCurve.avgStabilityDays).toBeCloseTo((p1.stability + 20) / 2, 1);
    expect(realCurve.points[realCurve.points.length - 1].fsrsRetention).toBeGreaterThan(
      realCurve.points[realCurve.points.length - 1].naturalRetention,
    );
  });
});

describe('v2.0 habits, streak freeze, achievements, pace presets, speakChinese & v1 backup compat', () => {
  beforeEach(async () => {
    clearCorpusCache();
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
    stubV2CorpusFetch();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('indexes confusableByWord, handles pendingSessionConfig, pace presets, and onboarding', async () => {
    await useAppStore.getState().initializeApp();

    // confusableByWord index
    expect(useAppStore.getState().confusableByWord.adapt?.id).toBe('cg_1');
    expect(useAppStore.getState().confusableByWord.adopt?.id).toBe('cg_1');

    // pendingSessionConfig one-shot consumption
    useAppStore.getState().navigate('study', { sessionLimit: 5 });
    const cfg1 = useAppStore.getState().consumePendingSessionConfig();
    expect(cfg1).not.toBeNull();
    expect(cfg1!.limit).toBe(5);
    expect(cfg1!.label).toContain('5词');
    expect(useAppStore.getState().consumePendingSessionConfig()).toBeNull();

    useAppStore.getState().navigate('study', { rescueMode: true, sessionLimit: 15 });
    const cfg2 = useAppStore.getState().consumePendingSessionConfig();
    expect(cfg2!.rescueMode).toBe(true);
    expect(cfg2!.limit).toBe(15);
    expect(cfg2!.nonce).toBeGreaterThan(cfg1!.nonce);

    // Pace presets
    await useAppStore.getState().applyPacePreset('gentle');
    expect(useAppStore.getState().settings.dailyNewLimit).toBe(10);
    expect(useAppStore.getState().settings.microCapsuleSize).toBe(5);
    expect(useAppStore.getState().settings.cardDensity).toBe('zen');

    await useAppStore.getState().applyPacePreset('sprint');
    expect(useAppStore.getState().settings.dailyNewLimit).toBe(50);
    expect(useAppStore.getState().settings.dailyReviewLimit).toBe(250);
    expect(useAppStore.getState().settings.microGoalWords).toBe(10);
    expect(useAppStore.getState().settings.cardDensity).toBe('deep');

    // Onboarding completion
    expect(useAppStore.getState().settings.onboardingDone).toBe(false);
    await useAppStore.getState().completeOnboarding({ examDate: '2026-12-19' });
    expect(useAppStore.getState().settings.onboardingDone).toBe(true);
    expect((await dbService.getSettings()).onboardingDone).toBe(true);
    expect((await dbService.getSettings()).examDate).toBe('2026-12-19');
  });

  it('bridges missed yesterday with a Streak Freeze shield and auto-earns +1 shield at 3-day streak', async () => {
    // Seed 2 studied days before yesterday (days -2 and -3), leaving yesterday missed!
    await dbService.upsertDailyStats(makeActiveDay(makeDayKey(2), 6));
    await dbService.upsertDailyStats(makeActiveDay(makeDayKey(3), 6));
    await dbService.saveSettings({
      ...DEFAULT_USER_SETTINGS,
      streakFreezes: 1,
      lastFreezeUsedDate: null,
      lastFreezeEarnedStreak: 0,
    });

    await useAppStore.getState().initializeApp();

    // Yesterday was automatically bridged by 1 freeze shield -> streak preserved at 2!
    const afterInit = useAppStore.getState().getEffectiveStreakInfo();
    expect(afterInit.frozeYesterday).toBe(true);
    expect(afterInit.streakDays).toBe(2);
    expect(afterInit.freezesAvailable).toBe(0);
    expect(useAppStore.getState().settings.lastFreezeUsedDate).toBe(makeDayKey(1));

    // Studying 1 word today activates today -> streak becomes 3 -> auto-earns +1 shield!
    await useAppStore.getState().recordReview('w_1', 3, 'flashcard', 800);
    const afterStudy = useAppStore.getState().getEffectiveStreakInfo();
    expect(afterStudy.streakDays).toBe(3);
    expect(afterStudy.freezesAvailable).toBe(1);
    expect(useAppStore.getState().settings.lastFreezeEarnedStreak).toBe(3);
  });

  it('fires daily micro-goal celebration and computes all 8 achievements dynamically', async () => {
    await useAppStore.getState().initializeApp();
    await useAppStore.getState().updateSettings({ microGoalWords: 5, celebrationEffects: true });

    // Review 5 distinct words -> 5th triggers daily micro-goal celebration
    for (let i = 1; i <= 5; i++) {
      await useAppStore.getState().recordReview(`w_${i}`, 3, 'spelling', 700);
    }

    const celebration = useAppStore.getState().celebrationEvent;
    expect(celebration).not.toBeNull();
    expect(celebration!.kind).toBe('daily');
    expect(celebration!.title).toContain('微打卡');

    useAppStore.getState().dismissCelebration();
    expect(useAppStore.getState().celebrationEvent).toBeNull();

    // Review 5 more words -> reaches combo-10!
    for (let i = 6; i <= 10; i++) {
      await useAppStore.getState().recordReview(`w_${i}`, 3, 'flashcard', 600);
    }
    await useAppStore.getState().toggleReadingBookmark('rs_1');

    const achievements = useAppStore.getState().getAchievements();
    expect(achievements).toHaveLength(8);

    const byId = Object.fromEntries(achievements.map((a) => [a.id, a]));
    expect(byId['first-icebreak'].unlocked).toBe(true);
    expect(byId['micro-checkin'].unlocked).toBe(true);
    expect(byId['combo-10'].unlocked).toBe(true);
    expect(byId['polysemy-hunter'].progress).toBe(1); // w_3 has polysemyTrap
    expect(byId['spelling-ace'].progress).toBe(5);
    expect(byId['sentence-scholar'].progress).toBe(1);
  });

  it('imports legacy v1 JSON backups without v2 settings fields cleanly (100% backwards-compatible)', async () => {
    const legacyV1Backup = {
      version: 1,
      appName: 'KaoYanLex',
      exportedAt: '2026-12-24T00:00:00.000Z',
      settings: {
        id: 'default',
        theme: 'midnight',
        examDate: '2027-12-18',
        dailyNewLimit: 30,
        dailyReviewLimit: 150,
        requestRetention: 0.9,
        accent: 'uk',
        audioSpeed: 1.0,
        autoPronounce: true,
        soundEffects: true,
        activeDeck: 'tier-s',
        leechThreshold: 6,
        pomodoroMinutes: 25,
        breakMinutes: 5,
      },
      wordProgress: [],
      reviewLogs: [],
      dailyStats: [],
    } as unknown as BackupPayload;

    await importBackup(legacyV1Backup, 'replace');
    const restored = await dbService.getSettings();
    expect(restored.theme).toBe('midnight');
    expect(restored.accent).toBe('uk');
    expect(restored.activeDeck).toBe('tier-s');
    // All v2 defaults safely merged
    expect(restored.onboardingDone).toBe(false);
    expect(restored.cardDensity).toBe('zen');
    expect(restored.microLoopEnabled).toBe(true);
    expect(restored.microCapsuleSize).toBe(10);
    expect(restored.microGoalWords).toBe(5);
    expect(restored.streakFreezes).toBe(1);
  });

  it('speaks Chinese cleanly via speakChinese and degrades safely when speechSynthesis is unavailable', async () => {
    const speakSpy = vi.fn((u: { lang: string; onend?: () => void }) => {
      u.onend?.();
    });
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
        cancel: vi.fn(),
        getVoices: () => [{ lang: 'zh-CN' }],
      },
    });

    await audioEngine.speakChinese('处理，着手解决', 1.1);
    expect(speakSpy).toHaveBeenCalledTimes(1);
    expect(speakSpy.mock.calls[0][0].lang).toBe('zh-CN');

    // Remove speechSynthesis -> must resolve silently without throwing
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: undefined,
    });
    await expect(audioEngine.speakChinese('无语音环境回退')).resolves.toBeUndefined();
  });
});
