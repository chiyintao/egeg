import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type FSRS,
  type Grade,
} from 'ts-fsrs';
import { getLocalDateKey } from '@/db/database';
import type {
  DeckId,
  ExamQuotaRecommendation,
  ForecastDay,
  ForgettingCurvePoint,
  FSRSStateCode,
  IFsrsEngine,
  ReviewLogEntry,
  ReviewRating,
  SchedulingOptionPreview,
  SchedulingPreviewMap,
  StudyMode,
  VocabWord,
  WordProgress,
  WordStatus,
} from '@/types';

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

const DEFAULT_LEECH_THRESHOLD = 6;
const MIN_RETENTION = 0.8;
const MAX_RETENTION = 0.97;

const RATING_META: Record<ReviewRating, { label: string; shortcut: '1' | '2' | '3' | '4'; grade: Grade }> = {
  1: { label: '重来', shortcut: '1', grade: Rating.Again },
  2: { label: '模糊', shortcut: '2', grade: Rating.Hard },
  3: { label: '认识', shortcut: '3', grade: Rating.Good },
  4: { label: '秒过', shortcut: '4', grade: Rating.Easy },
};

const schedulerCache = new Map<string, FSRS>();

function clampRetention(requestRetention: number): number {
  if (typeof requestRetention !== 'number' || !Number.isFinite(requestRetention)) {
    return 0.9;
  }
  return Math.min(MAX_RETENTION, Math.max(MIN_RETENTION, requestRetention));
}

function getScheduler(requestRetention: number): FSRS {
  const retention = clampRetention(requestRetention);
  const key = retention.toFixed(3);
  const cached = schedulerCache.get(key);
  if (cached) return cached;

  const params = generatorParameters({
    request_retention: retention,
    maximum_interval: 36500,
    enable_fuzz: true,
    enable_short_term: true,
    learning_steps: ['1m', '10m'],
    relearning_steps: ['10m'],
  });
  const instance = fsrs(params);
  schedulerCache.set(key, instance);
  return instance;
}

export function deriveWordStatus(state: FSRSStateCode, mastered: boolean): WordStatus {
  if (mastered) return 'mastered';
  switch (state) {
    case 0:
      return 'new';
    case 1:
      return 'learning';
    case 2:
      return 'review';
    case 3:
      return 'relearning';
  }
}

function isUnlearnedProgress(progress: WordProgress | undefined | null): boolean {
  if (!progress) return true;
  return !progress.mastered && progress.state === 0 && progress.reps === 0;
}

function progressToFsrsCard(progress: WordProgress | null, now: number): Card {
  if (!progress || (progress.state === 0 && progress.reps === 0 && progress.lastReviewedAt === null)) {
    return createEmptyCard(new Date(now));
  }
  return {
    due: new Date(progress.due),
    stability: progress.stability,
    difficulty: progress.difficulty,
    scheduled_days: progress.scheduledDays,
    learning_steps: progress.learningSteps,
    reps: progress.reps,
    lapses: progress.lapses,
    state: progress.state as State,
    last_review: progress.lastReviewedAt !== null ? new Date(progress.lastReviewedAt) : undefined,
  };
}

function mapCardToNextProgress(
  wordId: string,
  prevProgress: WordProgress,
  nextCard: Card,
  rating: ReviewRating,
  leechThreshold: number,
  now: number,
): WordProgress {
  const nextState = nextCard.state as FSRSStateCode;
  const isCorrect = rating !== 1;
  const nextMastered = rating === 1 ? false : prevProgress.mastered;
  const threshold = Math.max(1, Math.round(leechThreshold || DEFAULT_LEECH_THRESHOLD));

  return {
    wordId,
    due: nextCard.due.getTime(),
    stability: Number(nextCard.stability.toFixed(4)),
    difficulty: Number(nextCard.difficulty.toFixed(4)),
    scheduledDays: nextCard.scheduled_days,
    learningSteps: nextCard.learning_steps,
    reps: nextCard.reps,
    state: nextState,
    status: deriveWordStatus(nextState, nextMastered),
    starred: prevProgress.starred,
    mastered: nextMastered,
    lapses: nextCard.lapses,
    leech: nextCard.lapses >= threshold,
    lastReviewedAt: nextCard.last_review ? nextCard.last_review.getTime() : now,
    wrongCount: prevProgress.wrongCount + (isCorrect ? 0 : 1),
    correctCount: prevProgress.correctCount + (isCorrect ? 1 : 0),
    updatedAt: now,
  };
}

/**
 * Create a clean initial `WordProgress` record for an unstudied word.
 */
export function createInitialProgress(wordId: string, now: number = Date.now()): WordProgress {
  const empty = createEmptyCard(new Date(now));
  return {
    wordId,
    due: empty.due.getTime(),
    stability: empty.stability,
    difficulty: empty.difficulty,
    scheduledDays: empty.scheduled_days,
    learningSteps: empty.learning_steps,
    reps: empty.reps,
    state: empty.state as FSRSStateCode,
    status: 'new',
    starred: false,
    mastered: false,
    lapses: empty.lapses,
    leech: false,
    lastReviewedAt: null,
    wrongCount: 0,
    correctCount: 0,
    updatedAt: now,
  };
}

/**
 * Format the scheduled interval between `now` and `nextDue` in concise Chinese.
 */
export function formatInterval(nextDue: number, now: number = Date.now()): string {
  const diffMs = Math.max(0, nextDue - now);
  if (diffMs < MS_PER_MINUTE) {
    return '即将';
  }
  const minutes = diffMs / MS_PER_MINUTE;
  if (minutes < 60) {
    return `${Math.max(1, Math.round(minutes))}分钟`;
  }
  const hours = diffMs / MS_PER_HOUR;
  if (hours < 24) {
    return `${Math.max(1, Math.round(hours))}小时`;
  }
  const days = diffMs / MS_PER_DAY;
  if (days < 30) {
    return `${Math.max(1, Math.round(days))}天`;
  }
  if (days < 365) {
    const months = days / 30;
    const rounded = Number(months.toFixed(1));
    return `${rounded}个月`;
  }
  const years = days / 365;
  return `${years.toFixed(1)}年`;
}

/**
 * Preview all four FSRS rating outcomes (Again / Hard / Good / Easy) without mutating input state.
 */
export function previewRatings(
  progress: WordProgress | null,
  wordId: string,
  requestRetention: number,
  leechThreshold: number = DEFAULT_LEECH_THRESHOLD,
  now: number = Date.now(),
): SchedulingPreviewMap {
  const scheduler = getScheduler(requestRetention);
  const baseProgress = progress ?? createInitialProgress(wordId, now);
  const card = progressToFsrsCard(progress, now);
  const recordLog = scheduler.repeat(card, new Date(now));

  const ratings: ReviewRating[] = [1, 2, 3, 4];
  const previews = {} as SchedulingPreviewMap;

  for (const rating of ratings) {
    const meta = RATING_META[rating];
    const outcome = recordLog[meta.grade];
    const nextProgress = mapCardToNextProgress(
      wordId,
      baseProgress,
      outcome.card,
      rating,
      leechThreshold,
      now,
    );
    const option: SchedulingOptionPreview = {
      rating,
      label: meta.label,
      shortcut: meta.shortcut,
      intervalLabel: formatInterval(nextProgress.due, now),
      nextDue: nextProgress.due,
      scheduledDays: nextProgress.scheduledDays,
      nextProgress,
    };
    previews[rating] = option;
  }

  return previews;
}

/**
 * Apply a single user rating and produce both the updated `WordProgress` and an append-only `ReviewLogEntry`.
 */
export function applyReview(
  progress: WordProgress | null,
  wordId: string,
  rating: ReviewRating,
  mode: StudyMode,
  elapsedMs: number,
  requestRetention: number,
  leechThreshold: number = DEFAULT_LEECH_THRESHOLD,
  now: number = Date.now(),
): {
  nextProgress: WordProgress;
  reviewLog: ReviewLogEntry;
} {
  const scheduler = getScheduler(requestRetention);
  const prevProgress = progress ?? createInitialProgress(wordId, now);
  const card = progressToFsrsCard(progress, now);
  const grade = RATING_META[rating].grade;
  const result = scheduler.next(card, new Date(now), grade);

  const nextProgress = mapCardToNextProgress(
    wordId,
    prevProgress,
    result.card,
    rating,
    leechThreshold,
    now,
  );

  const reviewLog: ReviewLogEntry = {
    wordId,
    rating,
    mode,
    reviewedAt: now,
    elapsedMs: Math.max(0, Math.round(Number.isFinite(elapsedMs) ? elapsedMs : 0)),
    prevState: prevProgress.state,
    nextState: nextProgress.state,
    prevDue: prevProgress.due,
    nextDue: nextProgress.due,
    prevStability: prevProgress.stability,
    nextStability: nextProgress.stability,
    prevDifficulty: prevProgress.difficulty,
    nextDifficulty: nextProgress.difficulty,
    scheduledDays: nextProgress.scheduledDays,
    learningSteps: nextProgress.learningSteps,
    isCorrect: rating !== 1,
  };

  return { nextProgress, reviewLog };
}

/**
 * Compute real-time continuous FSRS-6 retrievability `R(t) ∈ [0, 1]`.
 * Returns `0` for never-reviewed (`New`) cards.
 */
export function getRetrievability(progress: WordProgress, now: number = Date.now()): number {
  if (progress.state === 0 || progress.lastReviewedAt === null || progress.stability <= 0) {
    return 0;
  }
  const elapsedDays = Math.max(0, (now - progress.lastReviewedAt) / MS_PER_DAY);
  if (elapsedDays === 0) return 1;
  const scheduler = getScheduler(0.9);
  const value = scheduler.model.forgettingCurve(
    {
      stability: progress.stability,
      difficulty: progress.difficulty,
    },
    elapsedDays,
  );
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Determine whether an active learned/learning card is currently due for review.
 * Unreviewed `New` cards and explicitly `mastered` cards are not counted as due reviews.
 */
export function isDue(progress: WordProgress, now: number = Date.now()): boolean {
  if (progress.mastered) return false;
  if (progress.state === 0 && progress.reps === 0) return false;
  return progress.due <= now;
}

/**
 * Filter a vocabulary list according to one of the 9 frozen `DeckId` presets.
 */
export function filterWordsByDeck(
  words: VocabWord[],
  progressMap: Record<string, WordProgress>,
  deck: DeckId,
  now: number = Date.now(),
): VocabWord[] {
  switch (deck) {
    case 'all':
      return words;
    case 'tier-s':
      return words.filter((w) => w.examFreq === 'S');
    case 'tier-a':
      return words.filter((w) => w.examFreq === 'A');
    case 'tier-b':
      return words.filter((w) => w.examFreq === 'B');
    case 'tier-c':
      return words.filter((w) => w.examFreq === 'C');
    case 'polysemy':
      return words.filter(
        (w) =>
          Boolean(w.polysemyTrap) ||
          w.tags.includes('熟词僻义') ||
          w.translations.some((t) => t.isExamTrap),
      );
    case 'starred':
      return words.filter((w) => progressMap[w.id]?.starred === true);
    case 'leech':
      return words.filter((w) => progressMap[w.id]?.leech === true);
    case 'due':
      return words.filter((w) => {
        const progress = progressMap[w.id];
        return Boolean(progress && isDue(progress, now));
      });
  }
}

/**
 * Build today's avalanche-safe study queue: overdue/due reviews first (capped), then new words by rank (capped).
 */
export function buildStudyQueue(
  words: VocabWord[],
  progressMap: Record<string, WordProgress>,
  deck: DeckId,
  dailyNewLimit: number,
  dailyReviewLimit: number,
  todayNewDone: number,
  todayReviewDone: number,
  now: number = Date.now(),
): {
  dueIds: string[];
  newIds: string[];
  queueIds: string[];
} {
  const deckWords = filterWordsByDeck(words, progressMap, deck, now);
  const reviewQuota = Math.max(0, Math.floor(dailyReviewLimit) - Math.max(0, Math.floor(todayReviewDone)));
  const newQuota =
    deck === 'due' ? 0 : Math.max(0, Math.floor(dailyNewLimit) - Math.max(0, Math.floor(todayNewDone)));

  const dueCandidates: Array<{ id: string; due: number; rank: number }> = [];
  const newCandidates: Array<{ id: string; rank: number }> = [];

  for (const word of deckWords) {
    const progress = progressMap[word.id];
    if (progress?.mastered) continue;

    if (progress && isDue(progress, now)) {
      dueCandidates.push({ id: word.id, due: progress.due, rank: word.rank });
    } else if (isUnlearnedProgress(progress)) {
      newCandidates.push({ id: word.id, rank: word.rank });
    }
  }

  dueCandidates.sort((a, b) => a.due - b.due || a.rank - b.rank);
  newCandidates.sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id));

  const dueIds = dueCandidates.slice(0, reviewQuota).map((item) => item.id);
  const newIds = newCandidates.slice(0, newQuota).map((item) => item.id);

  return {
    dueIds,
    newIds,
    queueIds: [...dueIds, ...newIds],
  };
}

/**
 * Compute an upcoming N-day (default 14) FSRS review load forecast anchored in local calendar days.
 * Overdue cards (`due <= endOfToday`) are rolled into Day 0 ("今天").
 */
export function getReviewForecast(
  progressMap: Record<string, WordProgress>,
  days: number = 14,
  now: number = Date.now(),
): ForecastDay[] {
  const span = Math.min(90, Math.max(1, Math.round(days)));
  const nowDate = new Date(now);
  const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();

  const buckets = new Array<number>(span).fill(0);

  for (const progress of Object.values(progressMap)) {
    if (progress.mastered) continue;
    if (progress.state === 0 && progress.reps === 0) continue;

    const dueDate = new Date(progress.due);
    const dueDayStart = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate()).getTime();
    const dayOffset = Math.floor((dueDayStart - todayStart) / MS_PER_DAY);

    if (dayOffset <= 0) {
      buckets[0] += 1;
    } else if (dayOffset < span) {
      buckets[dayOffset] += 1;
    }
  }

  let cumulative = 0;
  const result: ForecastDay[] = [];

  for (let i = 0; i < span; i++) {
    const dayDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + i);
    const dueCount = buckets[i];
    cumulative += dueCount;

    let label: string;
    if (i === 0) {
      label = '今天';
    } else if (i === 1) {
      label = '明天';
    } else if (i === 2) {
      label = '后天';
    } else {
      label = `${dayDate.getMonth() + 1}/${dayDate.getDate()}`;
    }

    result.push({
      date: getLocalDateKey(dayDate),
      label,
      dueCount,
      cumulativeCount: cumulative,
    });
  }

  return result;
}

/**
 * Compute an exam-countdown adaptive daily new-word quota plan.
 * Leaves a 14-day pre-exam pure consolidation sprint whenever more than 21 days remain.
 */
export function getExamQuotaPlan(
  totalWords: number,
  progressMap: Record<string, WordProgress>,
  examDate: string,
  dailyNewLimit: number,
  now: number = Date.now(),
): ExamQuotaRecommendation {
  const nowDate = new Date(now);
  const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(examDate);
  let daysLeft = 0;
  if (match) {
    const targetStart = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    daysLeft = Math.max(0, Math.ceil((targetStart.getTime() - todayStart.getTime()) / MS_PER_DAY));
  }

  let learnedCount = 0;
  for (const progress of Object.values(progressMap)) {
    if (progress.mastered || progress.reps > 0 || progress.state !== 0) {
      learnedCount += 1;
    }
  }
  const safeTotal = Math.max(0, Math.floor(totalWords));
  const unlearnedCount = Math.max(0, safeTotal - learnedCount);

  const effectiveStudyDays = daysLeft > 21 ? daysLeft - 14 : Math.max(1, daysLeft);
  const recommendedDailyNew =
    unlearnedCount === 0 ? 0 : Math.max(1, Math.ceil(unlearnedCount / effectiveStudyDays));

  const safeDailyLimit = Math.max(1, Math.floor(dailyNewLimit || 1));
  const daysToFinish = unlearnedCount === 0 ? 0 : Math.ceil(unlearnedCount / safeDailyLimit);
  const projectedDate = new Date(
    todayStart.getFullYear(),
    todayStart.getMonth(),
    todayStart.getDate() + daysToFinish,
  );
  const projectedCompletionDate = getLocalDateKey(projectedDate);

  let status: ExamQuotaRecommendation['status'];
  if (unlearnedCount === 0) {
    status = 'relaxed';
  } else if (daysLeft === 0) {
    status = 'urgent';
  } else if (safeDailyLimit >= recommendedDailyNew * 1.25 && recommendedDailyNew <= 40) {
    status = 'relaxed';
  } else if (safeDailyLimit >= recommendedDailyNew) {
    status = 'on-track';
  } else if (safeDailyLimit >= recommendedDailyNew * 0.7) {
    status = 'tight';
  } else {
    status = 'urgent';
  }

  return {
    daysLeft,
    unlearnedCount,
    recommendedDailyNew,
    projectedCompletionDate,
    status,
  };
}

/**
 * Estimate steady-state daily review workload for SettingsCenter retention slider guidance.
 */
export function estimateDailyWorkload(
  activeCards: number,
  requestRetention: number,
  dailyNew: number,
): { estimatedDailyReviews: number; loadLevel: 'light' | 'balanced' | 'intense' } {
  const safeActive = Math.max(0, activeCards);
  const safeNew = Math.max(0, dailyNew);
  const r = clampRetention(requestRetention);

  // Power-law workload sensitivity around baseline R = 0.90
  const retentionMultiplier = Math.pow(0.1 / Math.max(0.02, 1 - r), 0.72);
  const baselineReviews = safeNew * 4.5 + safeActive * 0.08;
  const estimatedDailyReviews = Math.max(0, Math.round(baselineReviews * retentionMultiplier));

  const loadLevel: 'light' | 'balanced' | 'intense' =
    estimatedDailyReviews < 100
      ? 'light'
      : estimatedDailyReviews <= 220
        ? 'balanced'
        : 'intense';

  return { estimatedDailyReviews, loadLevel };
}

const CURVE_SAMPLE_DAYS = [0, 1, 2, 3, 5, 7, 10, 14, 21, 30] as const;
const NATURAL_FORGETTING_STABILITY_DAYS = 1.2;

/**
 * Compute natural Ebbinghaus-like forgetting (`S = 1.2d`) vs FSRS-6 consolidation retention curve
 * across days `[0, 1, 2, 3, 5, 7, 10, 14, 21, 30]`.
 * Returns retention probabilities in `[0, 1]` (matching `getRetrievability` & `requestRetention`).
 */
export function getForgettingCurveData(
  progressMap: Record<string, WordProgress>,
  requestRetention: number,
): {
  avgStabilityDays: number;
  studiedCount: number;
  points: ForgettingCurvePoint[];
} {
  const scheduler = getScheduler(requestRetention);

  let studiedCount = 0;
  let stabilitySum = 0;
  let difficultySum = 0;

  for (const progress of Object.values(progressMap)) {
    if (progress.reps > 0 && progress.stability > 0) {
      studiedCount += 1;
      stabilitySum += progress.stability;
      difficultySum += progress.difficulty > 0 ? progress.difficulty : 5;
    }
  }

  let effectiveStability: number;
  let effectiveDifficulty: number;

  if (studiedCount > 0) {
    effectiveStability = stabilitySum / studiedCount;
    effectiveDifficulty = difficultySum / studiedCount;
  } else {
    // Projected post-3-review FSRS-6 consolidation curve so new learners see what FSRS achieves
    let simTime = new Date(2026, 0, 1, 9, 0, 0);
    let simCard = createEmptyCard(simTime);
    // Initial Good -> step 2 Good -> graduated Review Good -> 3rd Review Good
    for (let step = 0; step < 4; step++) {
      const next = scheduler.next(simCard, simTime, Rating.Good);
      simCard = next.card;
      simTime = simCard.due;
    }
    effectiveStability = Math.max(12, simCard.stability);
    effectiveDifficulty = simCard.difficulty || 5;
  }

  const points: ForgettingCurvePoint[] = CURVE_SAMPLE_DAYS.map((day) => {
    const nat =
      day === 0
        ? 1
        : scheduler.model.forgettingCurve(
            { stability: NATURAL_FORGETTING_STABILITY_DAYS, difficulty: 5 },
            day,
          );
    const fsrsR =
      day === 0
        ? 1
        : scheduler.model.forgettingCurve(
            { stability: effectiveStability, difficulty: effectiveDifficulty },
            day,
          );

    const clampProb = (v: number): number =>
      Number(Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0)).toFixed(4));

    return {
      day,
      label: day === 0 ? '今日' : `${day}天`,
      naturalRetention: clampProb(nat),
      fsrsRetention: clampProb(fsrsR),
    };
  });

  return {
    avgStabilityDays: Number(effectiveStability.toFixed(1)),
    studiedCount,
    points,
  };
}

export const fsrsEngine: IFsrsEngine = {
  createInitialProgress,
  previewRatings,
  applyReview,
  getRetrievability,
  isDue,
  formatInterval,
  buildStudyQueue,
  getReviewForecast,
  getExamQuotaPlan,
};
