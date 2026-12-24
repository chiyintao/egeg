import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Flame,
  FlaskConical,
  Headphones,
  Keyboard,
  Layers,
  ListChecks,
  RefreshCw,
  Shield,
  Sparkles,
  TrendingUp,
  Volume2,
  Zap,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { Badge, Card, FreqBadge } from '@/components/ui/primitives';
import { getForgettingCurveData } from '@/engine/fsrsEngine';
import { useAppStore } from '@/stores/useAppStore';
import { DECK_CATALOG, type AchievementBadge, type DeckId, type ForgettingCurvePoint } from '@/types';

function getTimeAwareGreeting(): { label: string; hint: string } {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 9) {
    return { label: '清晨好，研友', hint: '晨光最适合唤醒记忆，先来 5 个词轻盈开场' };
  }
  if (hour >= 9 && hour < 12) {
    return { label: '上午好，研友', hint: '黄金专注时段，优先清掉今天的到期词条' };
  }
  if (hour >= 12 && hour < 14) {
    return { label: '午后小憩前', hint: '精力略低时不妨开启「磨耳朵听背」护眼过渡' };
  }
  if (hour >= 14 && hour < 18) {
    return { label: '下午好，研友', hint: '稳住节奏，每一组 10 词微胶囊都在复利积累' };
  }
  if (hour >= 18 && hour < 22) {
    return { label: '傍晚好，研友', hint: '睡前过一遍熟词僻义与顽固词，记忆留存翻倍' };
  }
  return { label: '夜深了，辛苦了', hint: '可切到「深夜自习室」主题，轻刷 5 词早点休息' };
}

const ACHIEVEMENT_COLORS: Record<AchievementBadge['accent'], { bg: string; fg: string; border: string }> = {
  primary: {
    bg: 'var(--accent-primary-soft)',
    fg: 'var(--accent-primary)',
    border: 'var(--accent-primary-border)',
  },
  emerald: {
    bg: 'var(--accent-emerald-soft)',
    fg: 'var(--accent-emerald)',
    border: 'var(--accent-emerald-border)',
  },
  amber: {
    bg: 'var(--accent-amber-soft)',
    fg: 'var(--accent-amber)',
    border: 'var(--accent-amber-border)',
  },
  crimson: {
    bg: 'var(--accent-crimson-soft)',
    fg: 'var(--accent-crimson)',
    border: 'var(--accent-crimson-border)',
  },
  sky: {
    bg: 'var(--accent-sky-soft)',
    fg: 'var(--accent-sky)',
    border: 'var(--accent-sky-border)',
  },
};

function formatLocalKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortMonthDay(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

interface ForecastPoint {
  key: string;
  label: string;
  fullLabel: string;
  count: number;
  isToday: boolean;
}

interface HeatmapCell {
  key: string;
  label: string;
  total: number;
  reviewed: number;
  newWords: number;
  minutes: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const HEATMAP_WEEKS = 18;
const WEEKDAY_LABELS = ['', '一', '', '三', '', '五', ''];

export const Dashboard: React.FC = () => {
  const words = useAppStore((s) => s.words);
  const polysemyTraps = useAppStore((s) => s.polysemyTraps);
  const progressMap = useAppStore((s) => s.progressMap);
  const dailyStatsMap = useAppStore((s) => s.dailyStatsMap);
  const settings = useAppStore((s) => s.settings);
  const navigate = useAppStore((s) => s.navigate);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setActiveDeck = useAppStore((s) => s.setActiveDeck);
  const getQueueSummary = useAppStore((s) => s.getQueueSummary);
  const getTodayStats = useAppStore((s) => s.getTodayStats);
  const getReviewForecast = useAppStore((s) => s.getReviewForecast);
  const getExamQuotaPlan = useAppStore((s) => s.getExamQuotaPlan);
  const getEffectiveStreakInfo = useAppStore((s) => s.getEffectiveStreakInfo);
  const getAchievements = useAppStore((s) => s.getAchievements);
  const readingBookmarks = useAppStore((s) => s.readingBookmarks);
  const recentLogs = useAppStore((s) => s.recentLogs);
  const showToast = useAppStore((s) => s.showToast);

  const [editingDate, setEditingDate] = useState(false);
  const [hoveredForecast, setHoveredForecast] = useState<ForecastPoint | null>(null);
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);
  const [hoveredCurveIdx, setHoveredCurveIdx] = useState<number | null>(null);
  const [trapOffset, setTrapOffset] = useState(0);

  const summary = useMemo(() => {
    void progressMap;
    void dailyStatsMap;
    void settings.activeDeck;
    void settings.dailyNewLimit;
    void settings.dailyReviewLimit;
    return getQueueSummary();
  }, [getQueueSummary, progressMap, dailyStatsMap, settings.activeDeck, settings.dailyNewLimit, settings.dailyReviewLimit]);

  const todayStats = useMemo(() => {
    void dailyStatsMap;
    return getTodayStats();
  }, [getTodayStats, dailyStatsMap]);

  const quotaPlan = useMemo(() => {
    void progressMap;
    void settings.examDate;
    void settings.dailyNewLimit;
    return getExamQuotaPlan();
  }, [getExamQuotaPlan, progressMap, settings.examDate, settings.dailyNewLimit]);

  const daysLeft = quotaPlan.daysLeft;

  const greeting = useMemo(() => getTimeAwareGreeting(), []);

  const streakInfo = useMemo(() => {
    void dailyStatsMap;
    void settings.streakFreezes;
    void settings.lastFreezeUsedDate;
    void settings.microGoalWords;
    return getEffectiveStreakInfo();
  }, [
    getEffectiveStreakInfo,
    dailyStatsMap,
    settings.streakFreezes,
    settings.lastFreezeUsedDate,
    settings.microGoalWords,
  ]);

  const achievements = useMemo(() => {
    void progressMap;
    void dailyStatsMap;
    void recentLogs;
    void readingBookmarks;
    return getAchievements();
  }, [getAchievements, progressMap, dailyStatsMap, recentLogs, readingBookmarks]);

  const unlockedAchievementsCount = achievements.filter((a) => a.unlocked).length;

  // Vocabulary mastery breakdown across the full corpus
  const mastery = useMemo(() => {
    let mastered = 0;
    let review = 0;
    let learning = 0;
    let leech = 0;
    let starred = 0;
    let polysemyTotal = 0;

    for (const w of words) {
      if (w.polysemyTrap) polysemyTotal += 1;
      const p = progressMap[w.id];
      if (!p) continue;
      if (p.starred) starred += 1;
      if (p.leech) leech += 1;
      if (p.mastered || p.status === 'mastered') {
        mastered += 1;
      } else if (p.status === 'review') {
        review += 1;
      } else if (p.status === 'learning' || p.status === 'relearning') {
        learning += 1;
      }
    }

    const total = Math.max(1, words.length);
    const unseen = Math.max(0, words.length - mastered - review - learning);
    return {
      total: words.length,
      unseen,
      learning,
      review,
      mastered,
      leech,
      starred,
      polysemyTotal,
      masteredPct: Math.round((mastered / total) * 100),
      reviewPct: Math.round((review / total) * 100),
      learningPct: Math.round((learning / total) * 100),
    };
  }, [words, progressMap]);

  // Smart recommended daily new quota from FSRS exam quota planner
  const recommendedDailyNew = quotaPlan.recommendedDailyNew;

  // Today progress ring
  const todayTotalDone = todayStats.reviewedCount + todayStats.newWordsCount;
  const todayGoalTarget = Math.max(1, todayTotalDone + summary.dueCount + summary.newRemainingCount);
  const todayRatio = todayTotalDone === 0 && (summary.dueCount + summary.newRemainingCount) > 0
    ? 0
    : Math.min(1, todayTotalDone / todayGoalTarget);
  const ringR = 54;
  const ringC = 2 * Math.PI * ringR;
  const ringDashOffset = ringC * (1 - todayRatio);

  const todayAccuracy = useMemo(() => {
    const attempts = todayStats.correctCount + todayStats.wrongCount;
    if (attempts === 0) return null;
    return Math.round((todayStats.correctCount / attempts) * 100);
  }, [todayStats.correctCount, todayStats.wrongCount]);

  const todayMinutes = Math.round(todayStats.studyDurationMs / 60_000);

  // 14-day FSRS review load forecast via store/fsrsEngine
  const forecastData = useMemo<ForecastPoint[]>(() => {
    void progressMap;
    const raw = getReviewForecast(14);
    return raw.map((entry, idx) => ({
      key: entry.date,
      label: idx === 0 ? '今' : idx === 1 ? '明' : entry.label,
      fullLabel: idx === 0 ? `今日 (${entry.date})` : entry.date,
      count: entry.dueCount,
      isToday: idx === 0,
    }));
  }, [getReviewForecast, progressMap]);

  const maxForecastCount = Math.max(8, ...forecastData.map((d) => d.count));

  const forgettingCurve = useMemo(
    () => getForgettingCurveData(progressMap, settings.requestRetention),
    [progressMap, settings.requestRetention],
  );

  const curveGeometry = useMemo(() => {
    const pts: ForgettingCurvePoint[] = forgettingCurve.points;
    const xFor = (i: number): number => 38 + (i / Math.max(1, pts.length - 1)) * 504;
    const yFor = (r: number): number => 136 - Math.max(0, Math.min(1, r)) * 112;
    const naturalPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.naturalRetention).toFixed(1)}`)
      .join(' ');
    const fsrsPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.fsrsRetention).toFixed(1)}`)
      .join(' ');
    const fsrsArea = `${fsrsPath} L ${xFor(pts.length - 1).toFixed(1)} 136 L ${xFor(0).toFixed(1)} 136 Z`;
    return { pts, xFor, yFor, naturalPath, fsrsPath, fsrsArea };
  }, [forgettingCurve.points]);

  // 18-week Anki-style activity heatmap
  const heatmapWeeks = useMemo<HeatmapCell[][]>(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayOfWeek = todayStart.getDay(); // 0=Sun..6=Sat
    const totalDays = HEATMAP_WEEKS * 7;
    const endOffset = 6 - dayOfWeek;
    const startMs = todayStart.getTime() - (totalDays - 1 - endOffset) * 86_400_000;

    const cells: HeatmapCell[] = [];
    for (let i = 0; i < totalDays; i += 1) {
      const d = new Date(startMs + i * 86_400_000);
      const key = formatLocalKey(d);
      const isFuture = d.getTime() > todayStart.getTime();
      const stat = dailyStatsMap[key];
      const reviewed = stat?.reviewedCount ?? 0;
      const newWords = stat?.newWordsCount ?? 0;
      const total = isFuture ? -1 : reviewed + newWords;
      const minutes = Math.round((stat?.studyDurationMs ?? 0) / 60_000);

      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (total > 0) {
        if (total < 15) level = 1;
        else if (total < 40) level = 2;
        else if (total < 80) level = 3;
        else level = 4;
      }

      cells.push({
        key,
        label: formatShortMonthDay(d),
        total,
        reviewed,
        newWords,
        minutes,
        level,
      });
    }

    const weeks: HeatmapCell[][] = [];
    for (let w = 0; w < HEATMAP_WEEKS; w += 1) {
      weeks.push(cells.slice(w * 7, w * 7 + 7));
    }
    return weeks;
  }, [dailyStatsMap]);

  // Daily deterministic polysemy trap preview
  const dailyTrap = useMemo(() => {
    if (polysemyTraps.length === 0) return null;
    const now = new Date();
    const daySeed = now.getFullYear() * 366 + now.getMonth() * 31 + now.getDate();
    return polysemyTraps[(daySeed + trapOffset) % polysemyTraps.length];
  }, [polysemyTraps, trapOffset]);

  const activeDeckMeta = DECK_CATALOG.find((d) => d.id === settings.activeDeck) ?? DECK_CATALOG[0];

  const handleApplyRecommendedQuota = (): void => {
    void updateSettings({ dailyNewLimit: recommendedDailyNew });
    showToast(`已将每日新词上限调整为推荐值 ${recommendedDailyNew} 词/天`, 'success');
  };

  const handleSwitchDeck = (deckId: DeckId): void => {
    void setActiveDeck(deckId);
    const meta = DECK_CATALOG.find((d) => d.id === deckId);
    if (meta) showToast(`已切换当前词本：${meta.shortName}`, 'info');
  };

  const getHeatColor = (cell: HeatmapCell): string => {
    if (cell.total < 0) return 'transparent';
    switch (cell.level) {
      case 0:
        return 'var(--bg-muted)';
      case 1:
        return 'color-mix(in srgb, var(--accent-primary) 26%, var(--bg-surface))';
      case 2:
        return 'color-mix(in srgb, var(--accent-primary) 48%, var(--bg-surface))';
      case 3:
        return 'color-mix(in srgb, var(--accent-primary) 72%, var(--bg-surface))';
      case 4:
        return 'var(--accent-primary)';
    }
  };

  return (
    <div className="space-y-6">
      {/* Review Avalanche Rescue Banner */}
      {summary.dueCount > 40 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 animate-fade-up"
          style={{
            backgroundColor: 'var(--accent-amber-soft)',
            borderColor: 'var(--accent-amber-border)',
          }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Shield className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--accent-amber)' }} />
            <div className="text-xs leading-relaxed">
              <div className="font-semibold text-ink">
                复习积压了 <span className="font-mono-tech">{summary.dueCount}</span> 词？别慌也别弃坑！
              </div>
              <p className="mt-0.5 text-ink-secondary">
                先暂停新词，花 5 分钟温和消化最紧急的 15 词，把复习曲线温柔拉回正轨。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('study', { rescueMode: true, sessionLimit: 15 })}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-ink-inverse shadow-xs transition-opacity hover:opacity-90 whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent-amber)' }}
          >
            <Shield className="h-3.5 w-3.5" />
            温和消化 15 词
          </button>
        </div>
      )}

      {/* Row 1: Editorial Hero Countdown + Today Progress Launch */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Countdown & Daily Briefing */}
        <Card
          variant="elevated"
          padding="lg"
          className="relative overflow-hidden lg:col-span-7 ky-paper-dots"
        >
          <div className="relative flex h-full flex-col justify-between gap-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-muted">
                  <CalendarClock className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                  <span className="font-medium text-ink-secondary">{greeting.label}</span>
                  <span className="text-edge-strong">/</span>
                  {editingDate ? (
                    <input
                      type="date"
                      value={settings.examDate}
                      onChange={(e) => {
                        if (e.target.value) {
                          void updateSettings({ examDate: e.target.value });
                        }
                        setEditingDate(false);
                      }}
                      onBlur={() => setEditingDate(false)}
                      autoFocus
                      className="rounded-lg border border-edge bg-surface px-2 py-0.5 font-mono-tech text-xs text-ink outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingDate(true)}
                      title="点击修改考研目标日期"
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono-tech text-xs text-ink-secondary transition-colors hover:bg-subtle hover:text-ink"
                    >
                      <Calendar className="h-3 w-3" />
                      {settings.examDate}
                    </button>
                  )}
                </div>

                <div className="mt-3.5 flex items-baseline gap-3">
                  <span className="font-editorial text-6xl font-bold leading-none tracking-tight text-ink sm:text-7xl">
                    {daysLeft}
                  </span>
                  <div>
                    <div className="font-editorial text-lg font-semibold text-ink-secondary">
                      天后初试开考
                    </div>
                    <div className="mt-1 text-xs text-ink-muted">
                      {greeting.hint}
                    </div>
                    <div className="mt-1 text-[11px] text-ink-muted">
                      剩余未学 <span className="font-mono-tech font-semibold text-ink">{mastery.unseen.toLocaleString()}</span> 词 · 建议每日新词{' '}
                      <span className="font-mono-tech font-semibold" style={{ color: 'var(--accent-primary)' }}>
                        {recommendedDailyNew}
                      </span>{' '}
                      词
                      {settings.dailyNewLimit !== recommendedDailyNew && (
                        <button
                          type="button"
                          onClick={handleApplyRecommendedQuota}
                          className="ml-2 underline decoration-dotted underline-offset-2 transition-colors hover:text-ink"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          一键采纳
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5">
                <Badge tone="accent">
                  <Flame className="h-3 w-3" />
                  连续打卡 {streakInfo.streakDays} 天
                </Badge>
                <span
                  title="每连签 3 天自动获赠 1 枚，漏签 1 天自动护盾不断签"
                  className="inline-flex items-center gap-1 rounded-full border border-edge-subtle bg-subtle px-2 py-0.5 font-mono-tech text-[11px] font-medium text-ink-secondary cursor-help"
                >
                  <Shield className="h-3 w-3" style={{ color: 'var(--accent-sky)' }} />
                  复活盾 ×{streakInfo.freezesAvailable}
                </span>
                <span className="font-mono-tech text-[11px] text-ink-muted">
                  当前词本：{activeDeckMeta.shortName}
                </span>
              </div>
            </div>

            {/* Anti-friction Hero CTAs: balanced two-tier layout (zero orphan buttons) */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('study', { sessionLimit: 5 })}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-all hover:opacity-90 whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--accent-emerald-soft)',
                    borderColor: 'var(--accent-emerald-border)',
                    color: 'var(--accent-emerald)',
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>3 分钟破冰 · 5 词</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('study')}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-ink-inverse shadow-sm transition-all hover:opacity-92 active:scale-[0.99] whitespace-nowrap"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  <BookOpenCheck className="h-3.5 w-3.5" />
                  <span>开始 FSRS 精背</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('radio')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-3.5 py-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink whitespace-nowrap"
                >
                  <Headphones className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                  <span>磨耳朵听背</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('spelling')}
                  className="inline-flex items-center gap-1 rounded-lg bg-subtle/80 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-muted-bg hover:text-ink whitespace-nowrap"
                >
                  <Keyboard className="h-3 w-3" style={{ color: 'var(--accent-emerald)' }} />
                  听写拼写
                </button>
                <button
                  type="button"
                  onClick={() => navigate('quiz')}
                  className="inline-flex items-center gap-1 rounded-lg bg-subtle/80 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-muted-bg hover:text-ink whitespace-nowrap"
                >
                  <Zap className="h-3 w-3" style={{ color: 'var(--accent-amber)' }} />
                  语境快测
                </button>
                <button
                  type="button"
                  onClick={() => navigate('flashlist')}
                  className="inline-flex items-center gap-1 rounded-lg bg-subtle/80 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-muted-bg hover:text-ink whitespace-nowrap"
                >
                  <ListChecks className="h-3 w-3" style={{ color: 'var(--accent-sky)' }} />
                  考前刷词
                </button>
                <button
                  type="button"
                  onClick={() => navigate('lab')}
                  className="inline-flex items-center gap-1 rounded-lg bg-subtle/80 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-muted-bg hover:text-ink whitespace-nowrap"
                >
                  <FlaskConical className="h-3 w-3" style={{ color: 'var(--accent-crimson)' }} />
                  考研实验室
                </button>
              </div>
            </div>
          </div>
        </Card>

        {/* Right: Today's Ring & Breakdown */}
        <Card variant="default" padding="lg" className="lg:col-span-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-lg font-bold text-ink">今日任务进度</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                FSRS-6 目标留存率{' '}
                <span className="font-mono-tech font-semibold text-ink-secondary">
                  {Math.round(settings.requestRetention * 100)}%
                </span>
              </p>
            </div>
            <span className="rounded-full bg-subtle px-2.5 py-1 font-mono-tech text-[11px] font-medium text-ink-secondary">
              {todayMinutes} 分钟
            </span>
          </div>

          <div className="my-4 flex items-center gap-5">
            <div className="relative h-32 w-32 shrink-0">
              <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90" aria-label="今日学习进度环">
                <circle
                  cx="64"
                  cy="64"
                  r={ringR}
                  fill="none"
                  stroke="var(--bg-muted)"
                  strokeWidth="10"
                />
                <circle
                  cx="64"
                  cy="64"
                  r={ringR}
                  fill="none"
                  stroke={todayRatio >= 1 ? 'var(--accent-emerald)' : 'var(--accent-primary)'}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringDashOffset}
                  style={{ transition: 'stroke-dashoffset 500ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono-tech text-2xl font-bold text-ink">
                  {Math.round(todayRatio * 100)}%
                </span>
                <span className="text-[11px] text-ink-muted">
                  已完成 {todayTotalDone}
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5">
              <div className="flex items-center justify-between rounded-xl bg-subtle px-3 py-2">
                <span className="text-xs text-ink-secondary">到期复习</span>
                <span className="font-mono-tech text-sm font-bold" style={{ color: 'var(--accent-primary)' }}>
                  {summary.dueCount}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-subtle px-3 py-2">
                <span className="text-xs text-ink-secondary">剩余新词</span>
                <span className="font-mono-tech text-sm font-bold" style={{ color: 'var(--accent-emerald)' }}>
                  {summary.newRemainingCount}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-subtle px-3 py-2">
                <span className="text-xs text-ink-secondary">今日正确率</span>
                <span className="font-mono-tech text-sm font-bold text-ink">
                  {todayAccuracy !== null ? `${todayAccuracy}%` : '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-edge-subtle pt-3 text-xs text-ink-muted">
            <span>今日已学新词 {summary.todayNewCount} / {settings.dailyNewLimit}</span>
            <span>今日已复习 {summary.todayReviewedCount} / {settings.dailyReviewLimit}</span>
          </div>
        </Card>
      </div>

      {/* Micro-Habit Check-In + Streak Freeze Shield & Editorial Achievements */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Micro-Habit & Streak Freeze */}
        <Card className="lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4" style={{ color: 'var(--accent-sky)' }} />
                <h2 className="font-editorial text-base font-bold text-ink">微打卡与不断签护盾</h2>
              </div>
              {streakInfo.todayMicroDone ? (
                <Badge tone="emerald">
                  <CheckCircle2 className="h-3 w-3" />
                  今日已印章打卡
                </Badge>
              ) : (
                <Badge tone="outline">
                  再背 {Math.max(1, streakInfo.microGoal - streakInfo.todayWordsDone)} 词完成
                </Badge>
              )}
            </div>

            {streakInfo.frozeYesterday && (
              <div
                className="rounded-xl border px-3 py-2 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--accent-sky-soft)',
                  borderColor: 'var(--accent-sky-border)',
                  color: 'var(--accent-sky)',
                }}
              >
                🛡️ 昨日已自动启用 1 枚复活盾，成功为你守住 <strong>{streakInfo.streakDays} 天</strong> 连续打卡纪录！
              </div>
            )}

            <div className="rounded-xl bg-subtle/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-ink-secondary">
                  今日破冰 {Math.min(streakInfo.todayWordsDone, streakInfo.microGoal)} / {streakInfo.microGoal} 词
                </span>
                <span className="font-mono-tech font-semibold text-ink">
                  {Math.min(100, Math.round((streakInfo.todayWordsDone / Math.max(1, streakInfo.microGoal)) * 100))}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted-bg">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.min(100, Math.round((streakInfo.todayWordsDone / Math.max(1, streakInfo.microGoal)) * 100))}%`,
                    backgroundColor: streakInfo.todayMicroDone
                      ? 'var(--accent-emerald)'
                      : 'var(--accent-primary)',
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-ink-muted">
                <span>🛡️ 拥有复活盾：{streakInfo.freezesAvailable} 枚（上限 2）</span>
                <span>
                  {streakInfo.freezesAvailable >= 2
                    ? '护盾已满格'
                    : `再连签 ${streakInfo.nextShieldInDays} 天自动 +1`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('study', { sessionLimit: streakInfo.microGoal })}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-edge bg-surface px-3 py-2 text-xs font-semibold text-ink transition-colors hover:border-edge-strong"
          >
            <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent-emerald)' }} />
            {streakInfo.todayMicroDone ? '手感不错，再来 5 词' : `立刻完成今日 ${streakInfo.microGoal} 词破冰`}
          </button>
        </Card>

        {/* Compact Editorial Achievements Strip */}
        <Card className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4" style={{ color: 'var(--accent-amber)' }} />
              <h2 className="font-editorial text-base font-bold text-ink">备考里程碑徽章</h2>
            </div>
            <span className="font-mono-tech text-xs text-ink-muted">
              已解锁 {unlockedAchievementsCount} / {achievements.length}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {achievements.map((badge) => {
              const palette = ACHIEVEMENT_COLORS[badge.accent];
              const pct = Math.min(100, Math.round((badge.progress / Math.max(1, badge.target)) * 100));
              return (
                <div
                  key={badge.id}
                  title={badge.description}
                  className="rounded-xl border p-2.5 transition-all"
                  style={
                    badge.unlocked
                      ? {
                          backgroundColor: palette.bg,
                          borderColor: palette.border,
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          opacity: 0.78,
                        }
                  }
                >
                  <div className="flex items-center justify-between gap-1">
                    <Award
                      className="h-4 w-4 shrink-0"
                      style={{ color: badge.unlocked ? palette.fg : 'var(--text-muted)' }}
                    />
                    <span
                      className="font-mono-tech text-[10px] font-semibold"
                      style={{ color: badge.unlocked ? palette.fg : 'var(--text-muted)' }}
                    >
                      {badge.unlocked ? '已达成' : `${badge.progress}/${badge.target}`}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs font-bold text-ink truncate">
                    {badge.title}
                  </div>
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-surface/70">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: badge.unlocked ? palette.fg : 'var(--border-strong)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Row 2: 4 Core KPI Tiles */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card padding="sm" className="transition-colors hover:border-edge-strong">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>待复习到期</span>
            <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 font-mono-tech text-2xl font-bold text-ink">
            {summary.dueCount}
          </div>
          <div className="mt-1 text-[11px] text-ink-muted">
            遗忘临界点精准调度
          </div>
        </Card>

        <Card padding="sm" className="transition-colors hover:border-edge-strong">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>已掌握 / 斩词</span>
            <CheckCircle2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-emerald)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono-tech text-2xl font-bold text-ink">
              {mastery.mastered.toLocaleString()}
            </span>
            <span className="font-mono-tech text-xs font-medium" style={{ color: 'var(--accent-emerald)' }}>
              {mastery.masteredPct}%
            </span>
          </div>
          <div className="mt-1 text-[11px] text-ink-muted">
            共收录 {mastery.total.toLocaleString()} 个核心词
          </div>
        </Card>

        <Card padding="sm" className="transition-colors hover:border-edge-strong">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>学习中词条</span>
            <TrendingUp className="h-3.5 w-3.5" style={{ color: 'var(--accent-amber)' }} />
          </div>
          <div className="mt-2 font-mono-tech text-2xl font-bold text-ink">
            {mastery.learning + mastery.review}
          </div>
          <div className="mt-1 text-[11px] text-ink-muted">
            巩固中 {mastery.review} · 初学 {mastery.learning}
          </div>
        </Card>

        <Card padding="sm" className="transition-colors hover:border-edge-strong">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>顽固词 / 星标</span>
            <Flame className="h-3.5 w-3.5" style={{ color: 'var(--accent-crimson)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-tech text-2xl font-bold" style={{ color: mastery.leech > 0 ? 'var(--accent-crimson)' : 'var(--text-primary)' }}>
              {mastery.leech}
            </span>
            <span className="font-mono-tech text-xs text-ink-muted">
              / ★ {mastery.starred}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-ink-muted">
            连续遗忘 ≥ {settings.leechThreshold} 次标红
          </div>
        </Card>
      </div>

      {/* Row 3: 14-Day Forecast Bar Chart + Mastery Breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 14-Day FSRS Review Load Forecast */}
        <Card className="lg:col-span-7 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-base font-bold text-ink">未来 14 天复习负荷预测</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                依据 FSRS-6 下次到期时间戳实时分布（悬停查看每日数量）
              </p>
            </div>
            <div className="h-6 text-right font-mono-tech text-xs text-ink-secondary">
              {hoveredForecast ? (
                <span className="rounded-lg bg-subtle px-2 py-1">
                  {hoveredForecast.fullLabel}：<strong>{hoveredForecast.count}</strong> 词
                </span>
              ) : (
                <span className="text-ink-muted">
                  总计 {forecastData.reduce((acc, d) => acc + d.count, 0)} 词
                </span>
              )}
            </div>
          </div>

          <div className="mt-5">
            <svg viewBox="0 0 560 175" className="w-full h-auto overflow-visible" role="img" aria-label="未来14天复习预测柱状图">
              {/* Subtle horizontal reference lines */}
              {[0, 0.5, 1].map((ratio) => {
                const y = 132 - ratio * 108;
                return (
                  <g key={ratio}>
                    <line
                      x1="28"
                      x2="554"
                      y1={y}
                      y2={y}
                      stroke="var(--border-subtle)"
                      strokeDasharray={ratio === 0 ? undefined : '3 3'}
                    />
                    <text
                      x="22"
                      y={y + 3}
                      textAnchor="end"
                      fill="var(--text-muted)"
                      fontSize="10"
                      fontFamily="var(--font-mono-code)"
                    >
                      {Math.round(maxForecastCount * ratio)}
                    </text>
                  </g>
                );
              })}

              {forecastData.map((point, idx) => {
                const slotW = 524 / 14;
                const barW = 22;
                const x = 32 + idx * slotW + (slotW - barW) / 2;
                const rawH = (point.count / maxForecastCount) * 108;
                const barH = point.count > 0 ? Math.max(5, rawH) : 2;
                const y = 132 - barH;
                const isHovered = hoveredForecast?.key === point.key;
                const fill =
                  point.count === 0
                    ? 'var(--bg-muted)'
                    : point.isToday
                      ? 'var(--accent-primary)'
                      : isHovered
                        ? 'var(--accent-emerald)'
                        : 'color-mix(in srgb, var(--accent-emerald) 62%, var(--bg-surface))';

                return (
                  <g
                    key={point.key}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredForecast(point)}
                    onMouseLeave={() => setHoveredForecast(null)}
                  >
                    <rect
                      x={x - 5}
                      y="16"
                      width={barW + 10}
                      height="136"
                      fill="transparent"
                    />
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx="5"
                      fill={fill}
                      style={{ transition: 'fill 160ms ease, height 280ms ease, y 280ms ease' }}
                    />
                    {point.count > 0 && (isHovered || point.isToday) && (
                      <text
                        x={x + barW / 2}
                        y={y - 6}
                        textAnchor="middle"
                        fill="var(--text-primary)"
                        fontSize="10"
                        fontWeight="600"
                        fontFamily="var(--font-mono-code)"
                      >
                        {point.count}
                      </text>
                    )}
                    <text
                      x={x + barW / 2}
                      y="154"
                      textAnchor="middle"
                      fill={point.isToday ? 'var(--accent-primary)' : 'var(--text-muted)'}
                      fontWeight={point.isToday ? '700' : '400'}
                      fontSize="10"
                      fontFamily="var(--font-mono-code)"
                    >
                      {point.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </Card>

        {/* Mastery Distribution Breakdown */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <h2 className="font-editorial text-base font-bold text-ink">词库记忆分布</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              全量 {mastery.total.toLocaleString()} 词记忆阶段结构一览
            </p>

            {/* Stacked progress bar */}
            <div className="mt-5 flex h-3.5 w-full overflow-hidden rounded-full bg-muted-bg">
              {mastery.mastered > 0 && (
                <div
                  title={`已掌握 ${mastery.mastered}`}
                  style={{
                    width: `${(mastery.mastered / Math.max(1, mastery.total)) * 100}%`,
                    backgroundColor: 'var(--accent-emerald)',
                  }}
                />
              )}
              {mastery.review > 0 && (
                <div
                  title={`复习巩固 ${mastery.review}`}
                  style={{
                    width: `${(mastery.review / Math.max(1, mastery.total)) * 100}%`,
                    backgroundColor: 'var(--accent-sky)',
                  }}
                />
              )}
              {mastery.learning > 0 && (
                <div
                  title={`学习中 ${mastery.learning}`}
                  style={{
                    width: `${(mastery.learning / Math.max(1, mastery.total)) * 100}%`,
                    backgroundColor: 'var(--accent-amber)',
                  }}
                />
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
              {[
                { label: '未学词条', count: mastery.unseen, color: 'var(--border-strong)' },
                { label: '学习中', count: mastery.learning, color: 'var(--accent-amber)' },
                { label: '复习巩固', count: mastery.review, color: 'var(--accent-sky)' },
                { label: '已掌握斩词', count: mastery.mastered, color: 'var(--accent-emerald)' },
                { label: '顽固词', count: mastery.leech, color: 'var(--accent-crimson)' },
                { label: '熟词僻义', count: mastery.polysemyTotal, color: 'var(--accent-primary)' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-xl border border-edge-subtle bg-subtle/60 px-3 py-2"
                >
                  <span className="flex items-center gap-2 text-ink-secondary">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.label}
                  </span>
                  <span className="font-mono-tech font-semibold text-ink">
                    {item.count.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('dictionary')}
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-edge bg-surface px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
          >
            前往全量词典细查
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </Card>
      </div>

      {/* Row 4: FSRS-6 Dual Forgetting Curve Comparison */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-base font-bold text-ink">
                FSRS-6 记忆巩固曲线 vs 自然遗忘
              </h2>
              <Badge tone={forgettingCurve.studiedCount > 0 ? 'emerald' : 'outline'}>
                {forgettingCurve.studiedCount > 0
                  ? `基于已学 ${forgettingCurve.studiedCount} 词（均值 S=${forgettingCurve.avgStabilityDays.toFixed(1)}d）`
                  : '预估演示曲线（开始背词后切换真实数据）'}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-ink-muted">
              对比不复习的自然遗忘与 FSRS-6 科学巩固后的 30 天记忆留存率（悬停查看各节点数值）
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-ink-secondary">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--accent-emerald)' }} />
              FSRS-6 巩固
            </span>
            <span className="inline-flex items-center gap-1.5 text-ink-muted">
              <span className="h-0.5 w-4 rounded-full border-t-2 border-dashed border-ink-muted" />
              自然遗忘 (S=1.2d)
            </span>
            {hoveredCurveIdx !== null && curveGeometry.pts[hoveredCurveIdx] && (
              <span className="rounded-lg bg-subtle px-2 py-1 font-mono-tech text-ink">
                {curveGeometry.pts[hoveredCurveIdx].label}：巩固{' '}
                <strong style={{ color: 'var(--accent-emerald)' }}>
                  {Math.round(curveGeometry.pts[hoveredCurveIdx].fsrsRetention * 100)}%
                </strong>{' '}
                vs 自然{' '}
                <strong>
                  {Math.round(curveGeometry.pts[hoveredCurveIdx].naturalRetention * 100)}%
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="mt-4">
          <svg
            viewBox="0 0 560 168"
            className="h-auto w-full overflow-visible"
            role="img"
            aria-label="FSRS-6 记忆巩固曲线对比自然遗忘图"
            onMouseLeave={() => setHoveredCurveIdx(null)}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = curveGeometry.yFor(ratio);
              return (
                <g key={ratio}>
                  <line
                    x1="38"
                    x2="542"
                    y1={y}
                    y2={y}
                    stroke="var(--border-subtle)"
                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  />
                  <text
                    x="32"
                    y={y + 3}
                    textAnchor="end"
                    fill="var(--text-muted)"
                    fontSize="10"
                    fontFamily="var(--font-mono-code)"
                  >
                    {Math.round(ratio * 100)}%
                  </text>
                </g>
              );
            })}

            {/* Soft emerald area under FSRS curve */}
            <path
              d={curveGeometry.fsrsArea}
              fill="var(--accent-emerald-soft)"
              opacity="0.7"
            />

            {/* Natural forgetting dashed curve */}
            <path
              d={curveGeometry.naturalPath}
              fill="none"
              stroke="var(--text-muted)"
              strokeWidth="2"
              strokeDasharray="5 4"
            />

            {/* FSRS-6 consolidation curve */}
            <path
              d={curveGeometry.fsrsPath}
              fill="none"
              stroke="var(--accent-emerald)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Interactive crosshair & data points */}
            {curveGeometry.pts.map((pt, i) => {
              const x = curveGeometry.xFor(i);
              const yf = curveGeometry.yFor(pt.fsrsRetention);
              const yn = curveGeometry.yFor(pt.naturalRetention);
              const active = hoveredCurveIdx === i;
              return (
                <g
                  key={pt.day}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredCurveIdx(i)}
                >
                  {active && (
                    <line
                      x1={x}
                      x2={x}
                      y1="20"
                      y2="136"
                      stroke="var(--border-strong)"
                      strokeDasharray="3 3"
                    />
                  )}
                  <rect x={x - 20} y="16" width="40" height="132" fill="transparent" />
                  <circle
                    cx={x}
                    cy={yn}
                    r={active ? 4.5 : 2.5}
                    fill="var(--text-muted)"
                  />
                  <circle
                    cx={x}
                    cy={yf}
                    r={active ? 5 : 3}
                    fill="var(--accent-emerald)"
                    stroke="var(--bg-surface)"
                    strokeWidth="1.5"
                  />
                  <text
                    x={x}
                    y="154"
                    textAnchor="middle"
                    fill={active ? 'var(--text-primary)' : 'var(--text-muted)'}
                    fontWeight={active ? '700' : '400'}
                    fontSize="10"
                    fontFamily="var(--font-mono-code)"
                  >
                    {pt.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </Card>

      {/* Row 5: Study Activity Heatmap */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-base font-bold text-ink">近 18 周备考热力图</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              每日复习与新词总强度分布，保持不断签的稳定复习节律
            </p>
          </div>
          <div className="flex items-center gap-3">
            {hoveredCell && hoveredCell.total >= 0 && (
              <span className="rounded-lg bg-subtle px-2.5 py-1 font-mono-tech text-[11px] text-ink-secondary">
                {hoveredCell.key} · 共 {hoveredCell.total} 词（新 {hoveredCell.newWords} / 复 {hoveredCell.reviewed}）· {hoveredCell.minutes}m
              </span>
            )}
            <div className="flex items-center gap-1 text-[11px] text-ink-muted">
              <span>少</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  className="h-3 w-3 rounded-[3px]"
                  style={{
                    backgroundColor:
                      lvl === 0
                        ? 'var(--bg-muted)'
                        : lvl === 4
                          ? 'var(--accent-primary)'
                          : `color-mix(in srgb, var(--accent-primary) ${lvl * 24}%, var(--bg-surface))`,
                  }}
                />
              ))}
              <span>多</span>
            </div>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto pb-1">
          <div className="inline-flex items-start gap-1.5 min-w-max">
            <div className="flex flex-col gap-1 pr-1 pt-0.5 text-[10px] text-ink-muted">
              {WEEKDAY_LABELS.map((lbl, idx) => (
                <span key={idx} className="h-3.5 leading-[14px]">
                  {lbl}
                </span>
              ))}
            </div>
            <div className="flex gap-1">
              {heatmapWeeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-1">
                  {week.map((cell) => (
                    <div
                      key={cell.key}
                      onMouseEnter={() => setHoveredCell(cell)}
                      onMouseLeave={() => setHoveredCell(null)}
                      title={cell.total >= 0 ? `${cell.key}: ${cell.total} 词` : undefined}
                      className="h-3.5 w-3.5 rounded-[3px] transition-transform hover:scale-125"
                      style={{
                        backgroundColor: getHeatColor(cell),
                        cursor: cell.total >= 0 ? 'pointer' : 'default',
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Row 5: Quick Deck Switcher + Daily Polysemy Trap Preview */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <h2 className="font-editorial text-base font-bold text-ink">词本快速切换</h2>
            </div>
            <span className="text-xs text-ink-muted">同步作用于精背 / 拼写 / 快测</span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {DECK_CATALOG.slice(0, 9).map((deck) => {
              const selected = settings.activeDeck === deck.id;
              return (
                <button
                  key={deck.id}
                  type="button"
                  onClick={() => handleSwitchDeck(deck.id)}
                  className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all"
                  style={
                    selected
                      ? {
                          backgroundColor: 'var(--accent-primary-soft)',
                          borderColor: 'var(--accent-primary-border)',
                          color: 'var(--accent-primary)',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  <span className="truncate">{deck.shortName}</span>
                  {deck.badge && (
                    <span className="ml-1 shrink-0 rounded px-1.5 py-0.5 font-mono-tech text-[10px] opacity-80 bg-surface">
                      {deck.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Daily Polysemy Trap Spotlight */}
        <Card variant="elevated" className="lg:col-span-5 flex flex-col justify-between">
          {dailyTrap ? (
            <>
              <div>
                <div className="flex items-center justify-between">
                  <Badge tone="crimson">
                    <Sparkles className="h-3 w-3" />
                    今日一陷阱 · 熟词僻义
                  </Badge>
                  <button
                    type="button"
                    onClick={() => setTrapOffset((v) => v + 1)}
                    title="换一个熟词僻义"
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                  >
                    <RefreshCw className="h-3 w-3" />
                    换一词
                  </button>
                </div>

                <div className="mt-3 flex items-center gap-2.5">
                  <span className="font-editorial text-3xl font-bold text-ink">
                    {dailyTrap.word}
                  </span>
                  {dailyTrap.examFreq && <FreqBadge tier={dailyTrap.examFreq} compact />}
                  <button
                    type="button"
                    onClick={() =>
                      void audioEngine.speakWord(dailyTrap.word, {
                        accent: settings.accent,
                        rate: settings.audioSpeed,
                      })
                    }
                    aria-label={`朗读 ${dailyTrap.word}`}
                    className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-subtle p-2.5">
                    <div className="text-[11px] text-ink-muted">你以为的常见义</div>
                    <div className="mt-1 font-medium text-ink-secondary">{dailyTrap.commonCn}</div>
                  </div>
                  <div
                    className="rounded-xl border p-2.5"
                    style={{
                      backgroundColor: 'var(--accent-crimson-soft)',
                      borderColor: 'var(--accent-crimson-border)',
                    }}
                  >
                    <div className="text-[11px]" style={{ color: 'var(--accent-crimson)' }}>
                      考研真题常考义
                    </div>
                    <div className="mt-1 font-semibold" style={{ color: 'var(--accent-crimson)' }}>
                      {dailyTrap.examCn}
                    </div>
                  </div>
                </div>

                <p className="mt-3 font-editorial text-xs italic leading-relaxed text-ink-secondary">
                  “{dailyTrap.sentenceEn}”
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-edge-subtle pt-3">
                <span className="text-[11px] text-ink-muted">
                  已收录 {polysemyTraps.length} 条熟词僻义
                </span>
                <button
                  type="button"
                  onClick={() => navigate('lab', { labTab: 'polysemy' })}
                  className="inline-flex items-center gap-1 text-xs font-semibold transition-opacity hover:opacity-80"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  进入避坑擂台
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          ) : (
            <div className="py-10 text-center text-sm text-ink-muted">
              暂无熟词僻义预览数据
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
