import { create } from 'zustand';
import { audioEngine } from '@/audio/audioEngine';
import { dbService, getLocalDateKey } from '@/db/database';
import { corpusLoader } from '@/engine/corpusLoader';
import { deriveWordStatus, filterWordsByDeck, fsrsEngine } from '@/engine/fsrsEngine';
import {
  DEFAULT_USER_SETTINGS,
  type AchievementBadge,
  type AnkiExportScope,
  type AppRoute,
  type AppStore,
  type AppTheme,
  type BackupImportMode,
  type BackupPayload,
  type CelebrationEvent,
  type ConfusableGroup,
  type DailyStats,
  type DeckId,
  type EffectiveStreakInfo,
  type ExamQuotaRecommendation,
  type ForecastDay,
  type KaoyanLabTab,
  type NavigationOptions,
  type PacePreset,
  type PendingSessionConfig,
  type ReviewRating,
  type StudyMode,
  type StudyQueueSummary,
  type UndoReviewSnapshot,
  type UserSettings,
  type VocabWord,
  type WordProgress,
} from '@/types';

const MAX_UNDO_STACK = 20;
const MAX_RECENT_LOGS = 200;
const MAX_SINGLE_CARD_ELAPSED_MS = 300_000;
const MAX_STREAK_FREEZES = 2;

const PACE_PRESETS: Record<PacePreset, Partial<UserSettings>> = {
  gentle: {
    dailyNewLimit: 10,
    dailyReviewLimit: 60,
    microGoalWords: 5,
    microCapsuleSize: 5,
    cardDensity: 'zen',
    microLoopEnabled: true,
  },
  steady: {
    dailyNewLimit: 25,
    dailyReviewLimit: 120,
    microGoalWords: 5,
    microCapsuleSize: 10,
    cardDensity: 'zen',
    microLoopEnabled: true,
  },
  sprint: {
    dailyNewLimit: 50,
    dailyReviewLimit: 250,
    microGoalWords: 10,
    microCapsuleSize: 10,
    cardDensity: 'deep',
    microLoopEnabled: true,
  },
};

let initInFlight: Promise<void> | null = null;
let toastSeq = 0;
let sessionNonceSeq = 0;
let celebrationSeq = 0;

function createEmptyDailyStats(date: string): DailyStats {
  return {
    date,
    newWordsCount: 0,
    reviewedCount: 0,
    correctCount: 0,
    wrongCount: 0,
    spellingCount: 0,
    quizCount: 0,
    studyDurationMs: 0,
    pomodoroCount: 0,
    streakActive: false,
  };
}

function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.theme = theme;
  }
}

function buildConfusableByWord(groups: ConfusableGroup[]): Record<string, ConfusableGroup> {
  const map: Record<string, ConfusableGroup> = {};
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    for (let j = 0; j < group.items.length; j++) {
      const key = group.items[j].word.trim().toLowerCase();
      if (key && !map[key]) {
        map[key] = group;
      }
    }
  }
  return map;
}

function getOffsetDateKey(baseDate: Date, daysOffset: number): string {
  return getLocalDateKey(
    new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysOffset),
  );
}

function isStatsActiveForStreak(stats: DailyStats | undefined, microGoal: number): boolean {
  if (!stats) return false;
  return (
    stats.newWordsCount + stats.reviewedCount >= microGoal ||
    stats.pomodoroCount > 0 ||
    stats.streakActive
  );
}

interface StreakCalculationResult {
  info: EffectiveStreakInfo;
  shouldConsumeFreezeForDate: string | null;
}

function computeStreakDetails(
  dailyStatsMap: Record<string, DailyStats>,
  settings: UserSettings,
  now: Date = new Date(),
): StreakCalculationResult {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = getOffsetDateKey(today, 0);
  const yesterdayKey = getOffsetDateKey(today, -1);
  const dayBeforeKey = getOffsetDateKey(today, -2);

  const microGoal = Math.max(1, settings.microGoalWords || 5);
  const todayStats = dailyStatsMap[todayKey];
  const todayWordsDone = (todayStats?.newWordsCount ?? 0) + (todayStats?.reviewedCount ?? 0);
  const todayMicroDone = todayWordsDone >= microGoal || (todayStats?.pomodoroCount ?? 0) > 0;

  const todayActive = isStatsActiveForStreak(todayStats, microGoal);
  const yesterdayActive = isStatsActiveForStreak(dailyStatsMap[yesterdayKey], microGoal);
  const dayBeforeActive = isStatsActiveForStreak(dailyStatsMap[dayBeforeKey], microGoal);

  const alreadyFrozeYesterday =
    !yesterdayActive && dayBeforeActive && settings.lastFreezeUsedDate === yesterdayKey;
  const canAutoFreezeYesterday =
    !yesterdayActive &&
    dayBeforeActive &&
    settings.streakFreezes > 0 &&
    settings.lastFreezeUsedDate !== yesterdayKey;

  const frozeYesterday = alreadyFrozeYesterday || canAutoFreezeYesterday;
  const effectiveFreezeDate = canAutoFreezeYesterday ? yesterdayKey : settings.lastFreezeUsedDate;
  const freezesAvailable = canAutoFreezeYesterday
    ? Math.max(0, settings.streakFreezes - 1)
    : settings.streakFreezes;

  const countFromOffset = (startOffset: number): number => {
    let count = 0;
    for (let step = 0; step < 3650; step++) {
      const key = getOffsetDateKey(today, -(startOffset + step));
      if (isStatsActiveForStreak(dailyStatsMap[key], microGoal)) {
        count += 1;
      } else if (effectiveFreezeDate && key === effectiveFreezeDate) {
        // Shield bridges the missed day without fabricating an extra studied day
        continue;
      } else {
        break;
      }
    }
    return count;
  };

  let streakDays = 0;
  if (todayActive) {
    streakDays = countFromOffset(0);
  } else if (yesterdayActive) {
    streakDays = countFromOffset(1);
  } else if (frozeYesterday) {
    streakDays = countFromOffset(2);
  }

  const remainder = streakDays % 3;
  const nextShieldInDays = remainder === 0 ? 3 : 3 - remainder;

  return {
    info: {
      streakDays,
      freezesAvailable,
      frozeYesterday,
      todayMicroDone,
      todayWordsDone,
      microGoal,
      nextShieldInDays,
    },
    shouldConsumeFreezeForDate: canAutoFreezeYesterday ? yesterdayKey : null,
  };
}

function isPolysemyWord(word: VocabWord | undefined): boolean {
  if (!word) return false;
  return (
    Boolean(word.polysemyTrap) ||
    word.tags.includes('熟词僻义') ||
    word.translations.some((t) => t.isExamTrap)
  );
}

export const useAppStore = create<AppStore>((set, get) => {
  const reconcileStreakShields = async (): Promise<void> => {
    const state = get();
    const { info, shouldConsumeFreezeForDate } = computeStreakDetails(
      state.dailyStatsMap,
      state.settings,
    );

    let nextSettings = state.settings;
    let changed = false;
    let toastText: string | null = null;
    let toastTone: 'info' | 'success' = 'info';

    // 1. Persist one-time freeze bridge for yesterday if needed
    if (shouldConsumeFreezeForDate) {
      nextSettings = {
        ...nextSettings,
        streakFreezes: Math.max(0, nextSettings.streakFreezes - 1),
        lastFreezeUsedDate: shouldConsumeFreezeForDate,
      };
      changed = true;
      toastText = '连击复活盾已自动生效，为你保住了昨日连签！';
      toastTone = 'info';
    }

    // 2. Auto-grant +1 shield at every 3-day streak milestone up to max stock (2)
    const milestone = Math.floor(info.streakDays / 3) * 3;
    if (
      info.streakDays >= 3 &&
      milestone > nextSettings.lastFreezeEarnedStreak &&
      nextSettings.streakFreezes < MAX_STREAK_FREEZES
    ) {
      nextSettings = {
        ...nextSettings,
        streakFreezes: Math.min(MAX_STREAK_FREEZES, nextSettings.streakFreezes + 1),
        lastFreezeEarnedStreak: milestone,
      };
      changed = true;
      toastText = `连续打卡 ${info.streakDays} 天！获赠 1 枚连击复活盾`;
      toastTone = 'success';
    }

    if (changed) {
      set({ settings: nextSettings });
      await dbService.saveSettings(nextSettings);
      if (toastText) {
        get().showToast(toastText, toastTone);
      }
    }
  };

  return {
    // Lifecycle
    initialized: false,
    isLoading: false,
    loadError: null,

    // Navigation
    route: 'dashboard',
    activeLabTab: 'polysemy',
    focusedWordId: null,

    // Loaded corpus
    words: [],
    wordById: {},
    polysemyTraps: [],
    confusableGroups: [],
    confusableByWord: {},
    readingSentences: [],
    writingUpgrades: [],

    // User persistence
    progressMap: {},
    dailyStatsMap: {},
    recentLogs: [],
    notesMap: {},
    readingBookmarks: {},
    settings: { ...DEFAULT_USER_SETTINGS },

    // Session state
    undoStack: [],
    pendingSessionConfig: null,
    celebrationEvent: null,
    toastMessage: null,

    initializeApp: async () => {
      if (get().initialized) return;
      if (initInFlight) {
        await initInFlight;
        return;
      }

      set({ isLoading: true, loadError: null });

      initInFlight = (async () => {
        try {
          const [
            corpus,
            settings,
            progressList,
            dailyStatsList,
            recentLogs,
            notesList,
            bookmarksList,
          ] = await Promise.all([
            corpusLoader.loadAllCorpus(),
            dbService.getSettings(),
            dbService.getAllProgress(),
            dbService.getAllDailyStats(),
            dbService.getRecentReviewLogs(MAX_RECENT_LOGS),
            dbService.getAllNotes(),
            dbService.getAllReadingBookmarks(),
          ]);

          const wordById: Record<string, VocabWord> = {};
          for (let i = 0; i < corpus.words.length; i++) {
            const w = corpus.words[i];
            wordById[w.id] = w;
          }

          const progressMap: Record<string, WordProgress> = {};
          for (let i = 0; i < progressList.length; i++) {
            progressMap[progressList[i].wordId] = progressList[i];
          }

          const dailyStatsMap: Record<string, DailyStats> = {};
          for (let i = 0; i < dailyStatsList.length; i++) {
            dailyStatsMap[dailyStatsList[i].date] = dailyStatsList[i];
          }

          const notesMap: Record<string, string> = {};
          for (let i = 0; i < notesList.length; i++) {
            notesMap[notesList[i].wordId] = notesList[i].content;
          }

          const readingBookmarks: Record<string, boolean> = {};
          for (let i = 0; i < bookmarksList.length; i++) {
            readingBookmarks[bookmarksList[i].sentenceId] = true;
          }

          const confusableByWord = buildConfusableByWord(corpus.confusableGroups);

          applyThemeToDocument(settings.theme);
          audioEngine.setDefaultVoices(settings.voicePersona, settings.zhVoicePersona);
          void audioEngine.checkNeuralStatus();

          set({
            initialized: true,
            isLoading: false,
            loadError: null,
            words: corpus.words,
            wordById,
            polysemyTraps: corpus.polysemyTraps,
            confusableGroups: corpus.confusableGroups,
            confusableByWord,
            readingSentences: corpus.readingSentences,
            writingUpgrades: corpus.writingUpgrades,
            progressMap,
            dailyStatsMap,
            recentLogs,
            notesMap,
            readingBookmarks,
            settings,
          });

          await reconcileStreakShields();
        } catch (error) {
          const message =
            error instanceof Error ? error.message : '加载语料或本地数据库时发生未知错误';
          set({
            initialized: false,
            isLoading: false,
            loadError: message,
          });
        } finally {
          initInFlight = null;
        }
      })();

      await initInFlight;
    },

    retryInitialize: async () => {
      corpusLoader.clearCorpusCache();
      initInFlight = null;
      set({ initialized: false, loadError: null });
      await get().initializeApp();
    },

    navigate: (route: AppRoute, options?: NavigationOptions) => {
      const patch: Partial<AppStore> = { route };
      if (options?.labTab) {
        patch.activeLabTab = options.labTab;
      }
      if (options?.focusWordId !== undefined) {
        patch.focusedWordId = options.focusWordId;
      }
      if (options?.sessionLimit !== undefined || options?.rescueMode !== undefined) {
        sessionNonceSeq += 1;
        const label = options.rescueMode
          ? '温和减负模式 · 暂停新词'
          : options.sessionLimit === 5
            ? '破冰微回合 (5词)'
            : options.sessionLimit !== undefined
              ? `微回合 (${options.sessionLimit}词)`
              : undefined;
        patch.pendingSessionConfig = {
          ...(options.sessionLimit !== undefined ? { limit: options.sessionLimit } : {}),
          ...(options.rescueMode !== undefined ? { rescueMode: options.rescueMode } : {}),
          ...(label !== undefined ? { label } : {}),
          nonce: sessionNonceSeq,
        };
      }
      set(patch);
      if (options?.deck) {
        void get().setActiveDeck(options.deck);
      }
    },

    setActiveLabTab: (tab: KaoyanLabTab) => {
      set({ activeLabTab: tab });
    },

    setFocusedWordId: (wordId: string | null) => {
      set({ focusedWordId: wordId });
    },

    showToast: (text: string, tone: 'info' | 'success' | 'warning' | 'error' = 'info') => {
      toastSeq += 1;
      set({ toastMessage: { id: toastSeq, text, tone } });
    },

    dismissToast: () => {
      set({ toastMessage: null });
    },

    consumePendingSessionConfig: (): PendingSessionConfig | null => {
      const current = get().pendingSessionConfig;
      if (!current) return null;
      set({ pendingSessionConfig: null });
      return current;
    },

    triggerCelebration: (
      title: string,
      subtitle: string,
      kind: CelebrationEvent['kind'] = 'daily',
    ) => {
      if (!get().settings.celebrationEffects) return;
      celebrationSeq += 1;
      set({
        celebrationEvent: {
          id: celebrationSeq,
          title,
          subtitle,
          kind,
        },
      });
    },

    dismissCelebration: () => {
      set({ celebrationEvent: null });
    },

    updateSettings: async (patch: Partial<UserSettings>) => {
      const current = get().settings;
      const normalizedPatch: Partial<UserSettings> = { ...patch };

      // Keep accent and English Studio Neural voicePersona aligned when only one is changed
      if (normalizedPatch.accent !== undefined && normalizedPatch.voicePersona === undefined) {
        const currentVoiceAccent = current.voicePersona.startsWith('en-GB-') ? 'uk' : 'us';
        if (normalizedPatch.accent !== currentVoiceAccent) {
          normalizedPatch.voicePersona =
            normalizedPatch.accent === 'uk' ? 'en-GB-SoniaNeural' : 'en-US-AvaMultilingualNeural';
        }
      } else if (
        normalizedPatch.voicePersona !== undefined &&
        normalizedPatch.accent === undefined
      ) {
        normalizedPatch.accent = normalizedPatch.voicePersona.startsWith('en-GB-') ? 'uk' : 'us';
      }

      const merged: UserSettings = {
        ...current,
        ...normalizedPatch,
        id: 'default',
      };
      if (normalizedPatch.theme) {
        applyThemeToDocument(normalizedPatch.theme);
      }
      audioEngine.setDefaultVoices(merged.voicePersona, merged.zhVoicePersona);
      set({ settings: merged });
      await dbService.saveSettings(merged);
      const saved = await dbService.getSettings();
      applyThemeToDocument(saved.theme);
      audioEngine.setDefaultVoices(saved.voicePersona, saved.zhVoicePersona);
      set({ settings: saved });
    },

    setActiveDeck: async (deck: DeckId) => {
      await get().updateSettings({ activeDeck: deck });
    },

    applyPacePreset: async (preset: PacePreset) => {
      const presetPatch = PACE_PRESETS[preset];
      if (!presetPatch) return;
      await get().updateSettings(presetPatch);
    },

    completeOnboarding: async (patch?: Partial<UserSettings>) => {
      await get().updateSettings({
        ...(patch ?? {}),
        onboardingDone: true,
      });
    },

    recordReview: async (
      wordId: string,
      rating: ReviewRating,
      mode: StudyMode,
      elapsedMs: number = 0,
    ) => {
      const state = get();
      const now = Date.now();
      const dateKey = getLocalDateKey(now);
      const previousProgress = state.progressMap[wordId] ?? null;
      const wasNewToday =
        previousProgress === null || (previousProgress.state === 0 && previousProgress.reps === 0);

      const { nextProgress, reviewLog } = fsrsEngine.applyReview(
        previousProgress,
        wordId,
        rating,
        mode,
        elapsedMs,
        state.settings.requestRetention,
        state.settings.leechThreshold,
        now,
      );

      const existingStats = state.dailyStatsMap[dateKey] ?? createEmptyDailyStats(dateKey);
      const prevTodayTotal = existingStats.newWordsCount + existingStats.reviewedCount;
      const boundedElapsed = Math.min(
        MAX_SINGLE_CARD_ELAPSED_MS,
        Math.max(0, Math.round(Number.isFinite(elapsedMs) ? elapsedMs : 0)),
      );

      const nextStats: DailyStats = {
        ...existingStats,
        newWordsCount: existingStats.newWordsCount + (wasNewToday ? 1 : 0),
        reviewedCount: existingStats.reviewedCount + (wasNewToday ? 0 : 1),
        correctCount: existingStats.correctCount + (reviewLog.isCorrect ? 1 : 0),
        wrongCount: existingStats.wrongCount + (reviewLog.isCorrect ? 0 : 1),
        spellingCount: existingStats.spellingCount + (mode === 'spelling' ? 1 : 0),
        quizCount: existingStats.quizCount + (mode === 'quiz' ? 1 : 0),
        studyDurationMs: existingStats.studyDurationMs + boundedElapsed,
        streakActive: true,
      };
      const nextTodayTotal = nextStats.newWordsCount + nextStats.reviewedCount;

      const [, reviewLogId] = await Promise.all([
        dbService.saveProgress(nextProgress),
        dbService.addReviewLog(reviewLog),
        dbService.upsertDailyStats(nextStats),
      ]);

      const savedLog = { ...reviewLog, id: reviewLogId };
      const snapshot: UndoReviewSnapshot = {
        wordId,
        previousProgress: previousProgress ? { ...previousProgress } : null,
        reviewLogId,
        wasNewToday,
        wasCorrect: reviewLog.isCorrect,
        mode,
        dateKey,
      };

      set((prev) => ({
        progressMap: {
          ...prev.progressMap,
          [wordId]: nextProgress,
        },
        dailyStatsMap: {
          ...prev.dailyStatsMap,
          [dateKey]: nextStats,
        },
        recentLogs: [savedLog, ...prev.recentLogs].slice(0, MAX_RECENT_LOGS),
        undoStack: [...prev.undoStack, snapshot].slice(-MAX_UNDO_STACK),
      }));

      // Reconcile streak freeze shields (bridge yesterday or grant +1 shield every 3 days)
      await reconcileStreakShields();

      // Auto-celebrate hitting today's low-friction micro goal for the first time
      const microGoal = get().settings.microGoalWords;
      if (prevTodayTotal < microGoal && nextTodayTotal >= microGoal) {
        get().triggerCelebration(
          '今日微打卡达成！',
          `已轻松完成今日 ${microGoal} 词破冰目标，连击火焰已点亮`,
          'daily',
        );
      }

      if (!previousProgress?.leech && nextProgress.leech) {
        get().showToast('已自动加入顽固词本，建议对照词根/易混词强化', 'warning');
      }

      return nextProgress;
    },

    undoLastReview: async () => {
      const state = get();
      if (state.undoStack.length === 0) return false;

      const snapshot = state.undoStack[state.undoStack.length - 1];
      const nextUndoStack = state.undoStack.slice(0, -1);

      const ops: Array<Promise<unknown>> = [];
      if (snapshot.previousProgress) {
        ops.push(dbService.saveProgress(snapshot.previousProgress));
      } else {
        ops.push(dbService.deleteProgress(snapshot.wordId));
      }

      if (snapshot.reviewLogId !== undefined) {
        ops.push(dbService.deleteReviewLog(snapshot.reviewLogId));
      }

      const currentDayStats = state.dailyStatsMap[snapshot.dateKey];
      let nextDayStats: DailyStats | undefined;
      if (currentDayStats) {
        const nextNew = Math.max(0, currentDayStats.newWordsCount - (snapshot.wasNewToday ? 1 : 0));
        const nextReviewed = Math.max(
          0,
          currentDayStats.reviewedCount - (snapshot.wasNewToday ? 0 : 1),
        );
        nextDayStats = {
          ...currentDayStats,
          newWordsCount: nextNew,
          reviewedCount: nextReviewed,
          correctCount: Math.max(0, currentDayStats.correctCount - (snapshot.wasCorrect ? 1 : 0)),
          wrongCount: Math.max(0, currentDayStats.wrongCount - (snapshot.wasCorrect ? 0 : 1)),
          spellingCount: Math.max(
            0,
            currentDayStats.spellingCount - (snapshot.mode === 'spelling' ? 1 : 0),
          ),
          quizCount: Math.max(0, currentDayStats.quizCount - (snapshot.mode === 'quiz' ? 1 : 0)),
          streakActive: nextNew + nextReviewed > 0 || currentDayStats.pomodoroCount > 0,
        };
        ops.push(dbService.upsertDailyStats(nextDayStats));
      }

      await Promise.all(ops);

      set((prev) => {
        const nextProgressMap = { ...prev.progressMap };
        if (snapshot.previousProgress) {
          nextProgressMap[snapshot.wordId] = snapshot.previousProgress;
        } else {
          delete nextProgressMap[snapshot.wordId];
        }

        const nextDailyStatsMap = { ...prev.dailyStatsMap };
        if (nextDayStats) {
          nextDailyStatsMap[snapshot.dateKey] = nextDayStats;
        }

        const nextRecentLogs =
          snapshot.reviewLogId !== undefined
            ? prev.recentLogs.filter((entry) => entry.id !== snapshot.reviewLogId)
            : prev.recentLogs;

        return {
          progressMap: nextProgressMap,
          dailyStatsMap: nextDailyStatsMap,
          recentLogs: nextRecentLogs,
          undoStack: nextUndoStack,
        };
      });

      return true;
    },

    toggleStarred: async (wordId: string) => {
      const now = Date.now();
      const existing = get().progressMap[wordId] ?? fsrsEngine.createInitialProgress(wordId, now);
      const nextStarred = !existing.starred;
      const updated: WordProgress = {
        ...existing,
        starred: nextStarred,
        updatedAt: now,
      };

      await dbService.saveProgress(updated);
      set((prev) => ({
        progressMap: {
          ...prev.progressMap,
          [wordId]: updated,
        },
      }));

      return nextStarred;
    },

    toggleMastered: async (wordId: string) => {
      const now = Date.now();
      const existing = get().progressMap[wordId] ?? fsrsEngine.createInitialProgress(wordId, now);
      const nextMastered = !existing.mastered;
      const updated: WordProgress = {
        ...existing,
        mastered: nextMastered,
        status: deriveWordStatus(existing.state, nextMastered),
        updatedAt: now,
      };

      await dbService.saveProgress(updated);
      set((prev) => ({
        progressMap: {
          ...prev.progressMap,
          [wordId]: updated,
        },
      }));

      return nextMastered;
    },

    pushWordToStudy: async (wordId: string) => {
      const now = Date.now();
      const existing = get().progressMap[wordId] ?? fsrsEngine.createInitialProgress(wordId, now);
      const nextState = existing.state === 0 ? 1 : existing.state;
      const updated: WordProgress = {
        ...existing,
        due: now,
        mastered: false,
        state: nextState,
        status: deriveWordStatus(nextState, false),
        updatedAt: now,
      };

      await dbService.saveProgress(updated);
      set((prev) => ({
        progressMap: {
          ...prev.progressMap,
          [wordId]: updated,
        },
      }));

      return updated;
    },

    saveWordNote: async (wordId: string, content: string) => {
      await dbService.saveNote(wordId, content);
      set((prev) => {
        const nextNotes = { ...prev.notesMap };
        if (content.trim().length === 0) {
          delete nextNotes[wordId];
        } else {
          nextNotes[wordId] = content;
        }
        return { notesMap: nextNotes };
      });
    },

    toggleReadingBookmark: async (sentenceId: string) => {
      const bookmarked = await dbService.toggleReadingBookmark(sentenceId);
      set((prev) => {
        const nextBookmarks = { ...prev.readingBookmarks };
        if (bookmarked) {
          nextBookmarks[sentenceId] = true;
        } else {
          delete nextBookmarks[sentenceId];
        }
        return { readingBookmarks: nextBookmarks };
      });
      return bookmarked;
    },

    resetWordProgress: async (wordId: string) => {
      await dbService.deleteProgress(wordId);
      set((prev) => {
        const nextProgressMap = { ...prev.progressMap };
        delete nextProgressMap[wordId];
        return { progressMap: nextProgressMap };
      });
    },

    recordPomodoroComplete: async (durationMs: number) => {
      const dateKey = getLocalDateKey();
      const existing = get().dailyStatsMap[dateKey] ?? createEmptyDailyStats(dateKey);
      const nextStats: DailyStats = {
        ...existing,
        pomodoroCount: existing.pomodoroCount + 1,
        studyDurationMs: existing.studyDurationMs + Math.max(0, Math.round(durationMs)),
        streakActive: true,
      };
      await dbService.upsertDailyStats(nextStats);
      set((prev) => ({
        dailyStatsMap: {
          ...prev.dailyStatsMap,
          [dateKey]: nextStats,
        },
      }));
      await reconcileStreakShields();
    },

    recordStudyTime: async (durationMs: number) => {
      const delta = Math.max(0, Math.round(durationMs));
      if (delta === 0) return;
      const dateKey = getLocalDateKey();
      const existing = get().dailyStatsMap[dateKey] ?? createEmptyDailyStats(dateKey);
      const nextStats: DailyStats = {
        ...existing,
        studyDurationMs: existing.studyDurationMs + delta,
      };
      await dbService.upsertDailyStats(nextStats);
      set((prev) => ({
        dailyStatsMap: {
          ...prev.dailyStatsMap,
          [dateKey]: nextStats,
        },
      }));
    },

    exportUserData: async (): Promise<BackupPayload> => {
      return dbService.exportBackup();
    },

    importUserData: async (payload: BackupPayload, mode: BackupImportMode = 'replace') => {
      await dbService.importBackup(payload, mode);
      const [settings, progressList, dailyStatsList, recentLogs, notesList, bookmarksList] =
        await Promise.all([
          dbService.getSettings(),
          dbService.getAllProgress(),
          dbService.getAllDailyStats(),
          dbService.getRecentReviewLogs(MAX_RECENT_LOGS),
          dbService.getAllNotes(),
          dbService.getAllReadingBookmarks(),
        ]);

      const progressMap: Record<string, WordProgress> = {};
      for (const p of progressList) progressMap[p.wordId] = p;

      const dailyStatsMap: Record<string, DailyStats> = {};
      for (const d of dailyStatsList) dailyStatsMap[d.date] = d;

      const notesMap: Record<string, string> = {};
      for (const n of notesList) notesMap[n.wordId] = n.content;

      const readingBookmarks: Record<string, boolean> = {};
      for (const b of bookmarksList) readingBookmarks[b.sentenceId] = true;

      applyThemeToDocument(settings.theme);
      audioEngine.setDefaultVoices(settings.voicePersona, settings.zhVoicePersona);

      set({
        settings,
        progressMap,
        dailyStatsMap,
        recentLogs,
        notesMap,
        readingBookmarks,
        undoStack: [],
        confusableByWord: buildConfusableByWord(get().confusableGroups),
      });
    },

    exportAnkiDeck: (scope: AnkiExportScope): string => {
      const state = get();
      return dbService.exportAnkiTsv(state.words, state.progressMap, scope, state.notesMap);
    },

    resetAllProgress: async () => {
      await dbService.clearAllUserData();
      const freshSettings: UserSettings = { ...DEFAULT_USER_SETTINGS };
      applyThemeToDocument(freshSettings.theme);
      audioEngine.setDefaultVoices(freshSettings.voicePersona, freshSettings.zhVoicePersona);
      set({
        progressMap: {},
        dailyStatsMap: {},
        recentLogs: [],
        notesMap: {},
        readingBookmarks: {},
        undoStack: [],
        pendingSessionConfig: null,
        celebrationEvent: null,
        settings: freshSettings,
      });
    },

    getDeckWords: (deck?: DeckId): VocabWord[] => {
      const state = get();
      return filterWordsByDeck(state.words, state.progressMap, deck ?? state.settings.activeDeck);
    },

    getTodayQueue: (deck?: DeckId) => {
      const state = get();
      const todayStats = state.getTodayStats();
      return fsrsEngine.buildStudyQueue(
        state.words,
        state.progressMap,
        deck ?? state.settings.activeDeck,
        state.settings.dailyNewLimit,
        state.settings.dailyReviewLimit,
        todayStats.newWordsCount,
        todayStats.reviewedCount,
      );
    },

    getQueueSummary: (deck?: DeckId): StudyQueueSummary => {
      const state = get();
      const activeDeck = deck ?? state.settings.activeDeck;
      const deckWords = filterWordsByDeck(state.words, state.progressMap, activeDeck);
      const todayStats = state.getTodayStats();
      const queue = fsrsEngine.buildStudyQueue(
        state.words,
        state.progressMap,
        activeDeck,
        state.settings.dailyNewLimit,
        state.settings.dailyReviewLimit,
        todayStats.newWordsCount,
        todayStats.reviewedCount,
      );

      let learningCount = 0;
      let masteredCount = 0;
      for (let i = 0; i < deckWords.length; i++) {
        const progress = state.progressMap[deckWords[i].id];
        if (!progress) continue;
        if (progress.mastered || progress.status === 'mastered') {
          masteredCount += 1;
        } else if (progress.status === 'learning' || progress.status === 'relearning') {
          learningCount += 1;
        }
      }

      return {
        dueCount: queue.dueIds.length,
        newRemainingCount: queue.newIds.length,
        learningCount,
        masteredCount,
        totalDeckWords: deckWords.length,
        todayReviewedCount: todayStats.reviewedCount,
        todayNewCount: todayStats.newWordsCount,
        streakDays: state.getStreakDays(),
      };
    },

    getReviewForecast: (days: number = 14): ForecastDay[] => {
      return fsrsEngine.getReviewForecast(get().progressMap, days);
    },

    getExamQuotaPlan: (): ExamQuotaRecommendation => {
      const state = get();
      return fsrsEngine.getExamQuotaPlan(
        state.words.length,
        state.progressMap,
        state.settings.examDate,
        state.settings.dailyNewLimit,
      );
    },

    getTodayStats: (): DailyStats => {
      const key = getLocalDateKey();
      return get().dailyStatsMap[key] ?? createEmptyDailyStats(key);
    },

    getEffectiveStreakInfo: (): EffectiveStreakInfo => {
      const state = get();
      return computeStreakDetails(state.dailyStatsMap, state.settings).info;
    },

    getStreakDays: (): number => {
      return get().getEffectiveStreakInfo().streakDays;
    },

    getAchievements: (): AchievementBadge[] => {
      const state = get();
      const streakInfo = state.getEffectiveStreakInfo();

      let studiedWords = 0;
      let masteredOrReviewWords = 0;
      let polysemyStudied = 0;
      for (const progress of Object.values(state.progressMap)) {
        const active = progress.reps > 0 || progress.mastered || progress.state !== 0;
        if (active) {
          studiedWords += 1;
          if (isPolysemyWord(state.wordById[progress.wordId])) {
            polysemyStudied += 1;
          }
        }
        if (progress.mastered || progress.state === 2) {
          masteredOrReviewWords += 1;
        }
      }

      let totalSpelling = 0;
      let totalDailyReviews = 0;
      for (const stats of Object.values(state.dailyStatsMap)) {
        totalSpelling += stats.spellingCount;
        totalDailyReviews += stats.newWordsCount + stats.reviewedCount;
      }

      // Longest consecutive correct streak across recent logs
      let maxCombo = 0;
      let currentCombo = 0;
      for (let i = 0; i < state.recentLogs.length; i++) {
        if (state.recentLogs[i].isCorrect) {
          currentCombo += 1;
          if (currentCombo > maxCombo) maxCombo = currentCombo;
        } else {
          currentCombo = 0;
        }
      }

      const bookmarkedSentences = Object.values(state.readingBookmarks).filter(Boolean).length;
      const icebreakProgress = Math.min(1, Math.max(studiedWords, totalDailyReviews));
      const microProgress = streakInfo.todayMicroDone
        ? streakInfo.microGoal
        : Math.min(streakInfo.microGoal, streakInfo.todayWordsDone);

      return [
        {
          id: 'first-icebreak',
          title: '破冰第一步',
          description: '完成首次考研词汇学习打卡',
          unlocked: icebreakProgress >= 1,
          progress: icebreakProgress,
          target: 1,
          accent: 'primary',
        },
        {
          id: 'micro-checkin',
          title: '今日微打卡',
          description: `今日轻松完成 ${streakInfo.microGoal} 词保底目标`,
          unlocked: microProgress >= streakInfo.microGoal,
          progress: microProgress,
          target: streakInfo.microGoal,
          accent: 'emerald',
        },
        {
          id: 'combo-10',
          title: '十连心流',
          description: '近期连续答对 10 次复习卡片',
          unlocked: maxCombo >= 10,
          progress: Math.min(10, maxCombo),
          target: 10,
          accent: 'amber',
        },
        {
          id: 'master-50',
          title: '斩词先锋',
          description: '累计进入巩固或掌握 50 个核心词',
          unlocked: masteredOrReviewWords >= 50,
          progress: Math.min(50, masteredOrReviewWords),
          target: 50,
          accent: 'emerald',
        },
        {
          id: 'polysemy-hunter',
          title: '熟词僻义猎手',
          description: '攻克 15 个考研熟词僻义陷阱词',
          unlocked: polysemyStudied >= 15,
          progress: Math.min(15, polysemyStudied),
          target: 15,
          accent: 'crimson',
        },
        {
          id: 'spelling-ace',
          title: '盲打拼写王',
          description: '累计完成 20 次拼写与听写训练',
          unlocked: totalSpelling >= 20,
          progress: Math.min(20, totalSpelling),
          target: 20,
          accent: 'sky',
        },
        {
          id: 'sentence-scholar',
          title: '长难句研学者',
          description: '收藏 5 句英一真题长难句精析',
          unlocked: bookmarkedSentences >= 5,
          progress: Math.min(5, bookmarkedSentences),
          target: 5,
          accent: 'sky',
        },
        {
          id: 'streak-7',
          title: '七日破晓',
          description: '连续坚持学习打卡达到 7 天',
          unlocked: streakInfo.streakDays >= 7,
          progress: Math.min(7, streakInfo.streakDays),
          target: 7,
          accent: 'amber',
        },
      ];
    },
  };
});
