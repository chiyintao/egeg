import { describe, expect, it } from 'vitest';
import {
  applyReview,
  buildStudyQueue,
  createInitialProgress,
  estimateDailyWorkload,
  filterWordsByDeck,
  formatInterval,
  fsrsEngine,
  getExamQuotaPlan,
  getRetrievability,
  getReviewForecast,
  isDue,
  previewRatings,
} from '@/engine/fsrsEngine';
import type { VocabWord, WordProgress } from '@/types';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MIN_MS = 60_000;

function makeWord(overrides: Partial<VocabWord> & { id: string; word: string; rank: number }): VocabWord {
  return {
    examFreq: 'A',
    usphone: 'test',
    ukphone: 'test',
    translations: [{ pos: 'n.', cn: '测试词义' }],
    sentences: [],
    phrases: [],
    synonyms: [],
    relWords: [],
    tags: [],
    ...overrides,
  };
}

describe('fsrsEngine', () => {
  const baseNow = new Date(2026, 11, 24, 10, 0, 0).getTime();

  it('creates clean initial progress with state=0 and status=new', () => {
    const progress = createInitialProgress('w_1', baseNow);
    expect(progress.wordId).toBe('w_1');
    expect(progress.state).toBe(0);
    expect(progress.status).toBe('new');
    expect(progress.reps).toBe(0);
    expect(progress.lapses).toBe(0);
    expect(progress.starred).toBe(false);
    expect(progress.mastered).toBe(false);
    expect(progress.leech).toBe(false);
    expect(progress.lastReviewedAt).toBeNull();
    expect(progress.due).toBe(baseNow);
  });

  it('previews all 4 ratings with Chinese labels, shortcuts, and non-decreasing due times', () => {
    const previews = previewRatings(null, 'w_1', 0.9, 6, baseNow);

    expect(previews[1].label).toBe('忘了');
    expect(previews[1].shortcut).toBe('1');
    expect(previews[2].label).toBe('模糊');
    expect(previews[2].shortcut).toBe('2');
    expect(previews[3].label).toBe('认识');
    expect(previews[3].shortcut).toBe('3');
    expect(previews[4].label).toBe('太简单');
    expect(previews[4].shortcut).toBe('4');

    expect(previews[1].nextDue).toBeLessThanOrEqual(previews[2].nextDue);
    expect(previews[2].nextDue).toBeLessThanOrEqual(previews[3].nextDue);
    expect(previews[3].nextDue).toBeLessThan(previews[4].nextDue);

    // Single intuitive 10m learning step: Again=10m, Good/Easy graduate cleanly to Review days
    expect(previews[1].intervalLabel).toBe('10分钟');
    expect(previews[3].nextProgress.state).toBe(2);
    expect(previews[3].scheduledDays).toBeGreaterThanOrEqual(1);
    expect(previews[4].nextProgress.state).toBe(2);
    expect(previews[4].nextProgress.status).toBe('review');
    expect(previews[4].scheduledDays).toBeGreaterThanOrEqual(1);
  });

  it('graduates cards cleanly and schedules longer intervals for lower retention', () => {
    // New -> Good graduates directly to Review with single 10m learning step
    const r1 = applyReview(null, 'w_grad', 3, 'flashcard', 1500, 0.9, 6, baseNow);
    expect(r1.nextProgress.state).toBe(2);
    expect(r1.nextProgress.status).toBe('review');
    expect(r1.reviewLog.isCorrect).toBe(true);
    expect(r1.reviewLog.prevState).toBe(0);
    expect(r1.reviewLog.nextState).toBe(2);

    const t2 = r1.nextProgress.due;
    const r2 = applyReview(r1.nextProgress, 'w_grad', 3, 'flashcard', 1200, 0.9, 6, t2);
    expect(r2.nextProgress.state).toBe(2);
    expect(r2.nextProgress.status).toBe('review');
    expect(r2.nextProgress.scheduledDays).toBeGreaterThanOrEqual(1);

    // Compare interval sensitivity across request_retention (0.82 vs 0.96)
    const t3 = r2.nextProgress.due;
    const lowRet = applyReview(r2.nextProgress, 'w_grad', 3, 'flashcard', 900, 0.82, 6, t3);
    const highRet = applyReview(r2.nextProgress, 'w_grad', 3, 'flashcard', 900, 0.96, 6, t3);
    expect(lowRet.nextProgress.scheduledDays).toBeGreaterThan(highRet.nextProgress.scheduledDays);
  });

  it('detects leech cards accurately at the configured lapse threshold and clears mastered on Again', () => {
    // Graduate card immediately via Easy
    let current = applyReview(null, 'w_leech', 4, 'flashcard', 800, 0.9, 3, baseNow).nextProgress;
    current = { ...current, mastered: true, status: 'mastered' };
    expect(current.state).toBe(2);
    expect(current.lapses).toBe(0);

    let t = current.due;
    for (let i = 1; i <= 3; i++) {
      // Fail from Review -> Relearning (increments lapses)
      const fail = applyReview(current, 'w_leech', 1, 'flashcard', 1000, 0.9, 3, t);
      expect(fail.nextProgress.lapses).toBe(i);
      expect(fail.nextProgress.mastered).toBe(false);
      expect(fail.nextProgress.state).toBe(3);
      expect(fail.nextProgress.status).toBe('relearning');
      expect(fail.reviewLog.isCorrect).toBe(false);

      if (i < 3) {
        expect(fail.nextProgress.leech).toBe(false);
      } else {
        expect(fail.nextProgress.leech).toBe(true);
      }

      // Graduate back to Review for next lapse cycle
      const recover = applyReview(
        fail.nextProgress,
        'w_leech',
        3,
        'flashcard',
        1000,
        0.9,
        3,
        fail.nextProgress.due,
      );
      current = recover.nextProgress;
      expect(current.state).toBe(2);
      t = current.due;
    }

    expect(current.leech).toBe(true);
    expect(current.wrongCount).toBe(3);
    expect(current.correctCount).toBe(4); // initial Easy + 3 recoveries
  });

  it('formats Chinese intervals cleanly across minutes, hours, days, months, and years', () => {
    expect(formatInterval(baseNow + 20_000, baseNow)).toBe('即将');
    expect(formatInterval(baseNow + MIN_MS, baseNow)).toBe('1分钟');
    expect(formatInterval(baseNow + 10 * MIN_MS, baseNow)).toBe('10分钟');
    expect(formatInterval(baseNow + 5 * HOUR_MS, baseNow)).toBe('5小时');
    expect(formatInterval(baseNow + 1 * DAY_MS, baseNow)).toBe('1天');
    expect(formatInterval(baseNow + 4 * DAY_MS, baseNow)).toBe('4天');
    expect(formatInterval(baseNow + 30 * DAY_MS, baseNow)).toBe('1个月');
    expect(formatInterval(baseNow + 36 * DAY_MS, baseNow)).toBe('1.2个月');
    expect(formatInterval(baseNow + Math.round(1.5 * 365 * DAY_MS), baseNow)).toBe('1.5年');
  });

  it('computes real-time retrievability R(t) with smooth decay and 0 for new cards', () => {
    const fresh = createInitialProgress('w_r', baseNow);
    expect(getRetrievability(fresh, baseNow)).toBe(0);

    const graduated = applyReview(null, 'w_r', 4, 'flashcard', 600, 0.9, 6, baseNow).nextProgress;
    const r0 = getRetrievability(graduated, baseNow);
    const r6h = getRetrievability(graduated, baseNow + 6 * HOUR_MS);
    const r2d = getRetrievability(graduated, baseNow + 2 * DAY_MS);
    const r14d = getRetrievability(graduated, baseNow + 14 * DAY_MS);

    expect(r0).toBe(1);
    expect(r6h).toBeLessThan(1);
    expect(r6h).toBeGreaterThan(r2d);
    expect(r2d).toBeGreaterThan(r14d);
    expect(r14d).toBeGreaterThan(0);
  });

  it('determines due status accurately (excluding unreviewed new cards and mastered cards)', () => {
    const unreviewedStarred: WordProgress = {
      ...createInitialProgress('w_star', baseNow - HOUR_MS),
      starred: true,
    };
    expect(isDue(unreviewedStarred, baseNow)).toBe(false);

    const learningDue = applyReview(null, 'w_due', 1, 'flashcard', 500, 0.9, 6, baseNow - 15 * MIN_MS)
      .nextProgress;
    expect(isDue(learningDue, baseNow)).toBe(true);
    expect(isDue({ ...learningDue, mastered: true, status: 'mastered' }, baseNow)).toBe(false);
    expect(isDue({ ...learningDue, due: baseNow + HOUR_MS }, baseNow)).toBe(false);
  });

  it('builds avalanche-safe queues across decks with due-first priority and quotas', () => {
    const words: VocabWord[] = [
      makeWord({ id: 'w1', word: 'address', rank: 1, examFreq: 'S', tags: ['熟词僻义'], polysemyTrap: { commonCn: '地址', examCn: '处理', tip: 'tip', sentenceEn: 'en', sentenceCn: 'cn' } }),
      makeWord({ id: 'w2', word: 'abandon', rank: 2, examFreq: 'S' }),
      makeWord({ id: 'w3', word: 'balance', rank: 3, examFreq: 'A' }),
      makeWord({ id: 'w4', word: 'candid', rank: 4, examFreq: 'B' }),
      makeWord({ id: 'w5', word: 'dwindle', rank: 5, examFreq: 'C' }),
      makeWord({ id: 'w6', word: 'erode', rank: 6, examFreq: 'A' }),
    ];

    const dueEarly = applyReview(null, 'w3', 1, 'flashcard', 500, 0.9, 6, baseNow - 2 * HOUR_MS).nextProgress;
    const dueLater = applyReview(null, 'w4', 1, 'flashcard', 500, 0.9, 6, baseNow - 30 * MIN_MS).nextProgress;
    const masteredWord: WordProgress = {
      ...applyReview(null, 'w2', 4, 'flashcard', 500, 0.9, 6, baseNow - DAY_MS).nextProgress,
      mastered: true,
      status: 'mastered',
    };
    const starredNew: WordProgress = {
      ...createInitialProgress('w5', baseNow - HOUR_MS),
      starred: true,
    };
    const leechCard: WordProgress = {
      ...dueLater,
      wordId: 'w4',
      lapses: 7,
      leech: true,
    };

    const progressMap: Record<string, WordProgress> = {
      w2: masteredWord,
      w3: dueEarly,
      w4: leechCard,
      w5: starredNew,
    };

    // All deck with quota limits
    const q = buildStudyQueue(words, progressMap, 'all', 2, 5, 0, 0, baseNow);
    expect(q.dueIds).toEqual(['w3', 'w4']); // sorted by earliest due first; starredNew w5 is NOT due
    expect(q.newIds).toEqual(['w1', 'w5']); // rank 1 & rank 5 (w2 is mastered, w6 cut by dailyNewLimit=2)
    expect(q.queueIds).toEqual(['w3', 'w4', 'w1', 'w5']);

    // Already completed 1 review and 1 new word today
    const qCapped = buildStudyQueue(words, progressMap, 'all', 2, 2, 1, 1, baseNow);
    expect(qCapped.dueIds).toEqual(['w3']);
    expect(qCapped.newIds).toEqual(['w1']);

    // Deck filters
    expect(filterWordsByDeck(words, progressMap, 'tier-s', baseNow).map((w) => w.id)).toEqual(['w1', 'w2']);
    expect(filterWordsByDeck(words, progressMap, 'polysemy', baseNow).map((w) => w.id)).toEqual(['w1']);
    expect(filterWordsByDeck(words, progressMap, 'starred', baseNow).map((w) => w.id)).toEqual(['w5']);
    expect(filterWordsByDeck(words, progressMap, 'leech', baseNow).map((w) => w.id)).toEqual(['w4']);

    // 'due' deck contains zero newIds
    const dueOnly = buildStudyQueue(words, progressMap, 'due', 30, 100, 0, 0, baseNow);
    expect(dueOnly.dueIds).toEqual(['w3', 'w4']);
    expect(dueOnly.newIds).toEqual([]);
  });

  it('computes 14-day review load forecast with overdue cards rolled into today', () => {
    const overdue = {
      ...applyReview(null, 'w_over', 4, 'flashcard', 500, 0.9, 6, baseNow - 10 * DAY_MS).nextProgress,
      due: baseNow - 2 * DAY_MS,
    };
    const dueToday = {
      ...applyReview(null, 'w_today', 1, 'flashcard', 500, 0.9, 6, baseNow).nextProgress,
      due: baseNow + 10 * MIN_MS,
    };
    const dueIn3Days = {
      ...applyReview(null, 'w_3d', 4, 'flashcard', 500, 0.9, 6, baseNow).nextProgress,
      due: baseNow + 3 * DAY_MS,
    };
    const masteredIgnored = {
      ...dueToday,
      wordId: 'w_master',
      mastered: true,
      status: 'mastered' as const,
    };
    const newIgnored = createInitialProgress('w_new', baseNow);

    const forecast = getReviewForecast(
      {
        w_over: overdue,
        w_today: dueToday,
        w_3d: dueIn3Days,
        w_master: masteredIgnored,
        w_new: newIgnored,
      },
      14,
      baseNow,
    );

    expect(forecast).toHaveLength(14);
    expect(forecast[0].label).toBe('今天');
    expect(forecast[1].label).toBe('明天');
    expect(forecast[2].label).toBe('后天');
    expect(forecast[0].dueCount).toBe(2); // overdue + dueToday
    expect(forecast[3].dueCount).toBe(1);
    expect(forecast[3].cumulativeCount).toBe(3);
    expect(forecast[13].cumulativeCount).toBe(3);
  });

  it('computes adaptive exam-countdown quota plans and retention workload estimates', () => {
    const progressMap: Record<string, WordProgress> = {};
    for (let i = 0; i < 600; i++) {
      progressMap[`w_${i}`] = {
        ...createInitialProgress(`w_${i}`, baseNow),
        reps: 2,
        state: 2,
        status: 'review',
      };
    }

    // 114 days left -> 100 effective study days (reserves 14-day sprint), 5000 unlearned -> 50/day
    const examIn114Days = new Date(2026, 11, 24 + 114);
    const examDateStr = `${examIn114Days.getFullYear()}-${String(examIn114Days.getMonth() + 1).padStart(2, '0')}-${String(examIn114Days.getDate()).padStart(2, '0')}`;

    const onTrack = getExamQuotaPlan(5600, progressMap, examDateStr, 50, baseNow);
    expect(onTrack.daysLeft).toBe(114);
    expect(onTrack.unlearnedCount).toBe(5000);
    expect(onTrack.recommendedDailyNew).toBe(50);
    expect(onTrack.status).toBe('on-track');

    const urgent = getExamQuotaPlan(5600, progressMap, examDateStr, 20, baseNow);
    expect(urgent.status).toBe('urgent');

    const done = fsrsEngine.getExamQuotaPlan(600, progressMap, examDateStr, 30, baseNow);
    expect(done.unlearnedCount).toBe(0);
    expect(done.recommendedDailyNew).toBe(0);
    expect(done.status).toBe('relaxed');

    // Workload estimator monotonicity
    const w85 = estimateDailyWorkload(500, 0.85, 30);
    const w90 = estimateDailyWorkload(500, 0.9, 30);
    const w96 = estimateDailyWorkload(500, 0.96, 30);
    expect(w90.estimatedDailyReviews).toBeGreaterThan(w85.estimatedDailyReviews);
    expect(w96.estimatedDailyReviews).toBeGreaterThan(w90.estimatedDailyReviews);
    expect(w96.loadLevel).toBe('intense');
  });
});
