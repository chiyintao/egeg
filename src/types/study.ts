/**
 * Frozen FSRS-6 scheduling, study progress, statistics, settings, and backup contracts.
 *
 * Timestamps (`due`, `lastReviewedAt`, `reviewedAt`, `updatedAt`) are stored as Unix epoch
 * milliseconds (`number`) so IndexedDB range queries (`due <= now`) and JSON export/import
 * stay deterministic across timezones and restarts.
 */

import type { DeckId } from './app';

/** Numeric FSRS card state code matching `ts-fsrs` `State` enum (0=New, 1=Learning, 2=Review, 3=Relearning). */
export type FSRSStateCode = 0 | 1 | 2 | 3;

/** User-facing FSRS rating grade matching `ts-fsrs` `Rating` (1=Again, 2=Hard, 3=Good, 4=Easy). */
export type ReviewRating = 1 | 2 | 3 | 4;

/** High-level mastery status derived from FSRS state + explicit user mastery override. */
export type WordStatus = 'new' | 'learning' | 'review' | 'relearning' | 'mastered';

/** Learning mode that generated a review log entry. */
export type StudyMode = 'flashcard' | 'spelling' | 'quiz' | 'flashlist' | 'polysemy';

/** Three handcrafted editorial themes. */
export type AppTheme = 'paper' | 'midnight' | 'forest';

/** Pronunciation accent preference. */
export type AccentType = 'us' | 'uk';

/** Study workload pace preset applied by onboarding or settings quick-switch. */
export type PacePreset = 'gentle' | 'steady' | 'sprint';

/** Studio Neural English voice personas powered by Edge Neural TTS. */
export type VoicePersonaId =
  | 'en-US-AvaMultilingualNeural'
  | 'en-US-AndrewMultilingualNeural'
  | 'en-US-EmmaMultilingualNeural'
  | 'en-US-BrianMultilingualNeural'
  | 'en-GB-SoniaNeural'
  | 'en-GB-RyanNeural';

/** Studio Neural Chinese voice personas for bilingual AudioWalkman playback. */
export type ZhVoicePersonaId = 'zh-CN-XiaoxiaoNeural' | 'zh-CN-YunxiNeural';

/** Metadata describing a selectable studio neural voice persona. */
export interface VoicePersonaMeta {
  id: VoicePersonaId | ZhVoicePersonaId;
  name: string;
  shortName: string;
  accent: 'us' | 'uk' | 'zh';
  gender: 'female' | 'male';
  tag: string;
  description: string;
  previewText: string;
}

export const VOICE_PERSONAS: readonly VoicePersonaMeta[] = [
  {
    id: 'en-US-AvaMultilingualNeural',
    name: 'Ava · 美音知性女声',
    shortName: 'Ava (美女)',
    accent: 'us',
    gender: 'female',
    tag: '默认推荐',
    description: '吐字饱满亲和、语调自然流畅，兼具播客质感与长难句清晰度',
    previewText: 'Governments must address climate change with unprecedented urgency.',
  },
  {
    id: 'en-US-AndrewMultilingualNeural',
    name: 'Andrew · 美音沉稳男声',
    shortName: 'Andrew (美男)',
    accent: 'us',
    gender: 'male',
    tag: '醇厚磁性',
    description: '温暖低沉的美式新闻主播声线，久听不累，最适合深夜磨耳朵',
    previewText: 'Empirical evidence tends to substantiate this compelling argument.',
  },
  {
    id: 'en-US-EmmaMultilingualNeural',
    name: 'Emma · 美音明快女声',
    shortName: 'Emma (美女)',
    accent: 'us',
    gender: 'female',
    tag: '清脆利落',
    description: '重音分明、节奏利落，拼写听写与易混词辨音体验极佳',
    previewText: 'Economic policies must reconcile innovation with social equity.',
  },
  {
    id: 'en-US-BrianMultilingualNeural',
    name: 'Brian · 美音书卷男声',
    shortName: 'Brian (美男)',
    accent: 'us',
    gender: 'male',
    tag: '学术讲堂',
    description: '外刊学者般娓娓道来，适合学术长难句精读与作文范文跟读',
    previewText: 'Technological disruption rarely unfolds without unforeseen consequences.',
  },
  {
    id: 'en-GB-SoniaNeural',
    name: 'Sonia · 英音优雅女声',
    shortName: 'Sonia (英女)',
    accent: 'uk',
    gender: 'female',
    tag: '纯正英伦',
    description: '标准 BBC 伦敦腔调，清雅细腻，英音备考与英式拼读首选',
    previewText: 'Nevertheless, critics remain sceptical of the proposed reforms.',
  },
  {
    id: 'en-GB-RyanNeural',
    name: 'Ryan · 英音绅士男声',
    shortName: 'Ryan (英男)',
    accent: 'uk',
    gender: 'male',
    tag: '经济学人',
    description: '克制深沉的英伦学术男声，还原《经济学人》有声精读氛围',
    previewText: 'The committee will harbour no illusion about the structural deficit.',
  },
] as const;

export const ZH_VOICE_PERSONAS: readonly VoicePersonaMeta[] = [
  {
    id: 'zh-CN-XiaoxiaoNeural',
    name: '晓晓 · 温暖知性女声',
    shortName: '晓晓',
    accent: 'zh',
    gender: 'female',
    tag: '默认推荐',
    description: '自然细腻、呼吸感真实，磨耳朵双语播报中文释义柔和悦耳',
    previewText: '处理，着手解决。考研英语一高频熟词僻义，请结合真题语境牢记。',
  },
  {
    id: 'zh-CN-YunxiNeural',
    name: '云希 · 清朗书卷男声',
    shortName: '云希',
    accent: 'zh',
    gender: 'male',
    tag: '清朗沉稳',
    description: '干净沉着的青年男声，适合深夜自习室专注听背中文提示',
    previewText: '妥协，折中；同时警惕动词义“危害、损害”，谨防阅读踩坑。',
  },
] as const;

/**
 * Persisted per-word learning & FSRS scheduling state stored in Dexie `wordProgress` table.
 * Primary key: `wordId`.
 */
export interface WordProgress {
  wordId: string;
  /** Next scheduled review timestamp in Unix ms (indexed for due queue queries). */
  due: number;
  /** FSRS memory stability (in days). */
  stability: number;
  /** FSRS item difficulty (1–10 scale). */
  difficulty: number;
  /** Last scheduled interval in days. */
  scheduledDays: number;
  /** Current intra-day (re)learning step index (`ts-fsrs` `learning_steps`). */
  learningSteps: number;
  /** Total FSRS repetitions completed. */
  reps: number;
  /** Raw FSRS state code (0=New, 1=Learning, 2=Review, 3=Relearning). */
  state: FSRSStateCode;
  /** Derived status shown in UI badges & filters. */
  status: WordStatus;
  /** User bookmark /重点收藏 flag. */
  starred: boolean;
  /** Explicit "已彻底掌握 / 斩词" flag (excluded from future due reviews unless unmastered). */
  mastered: boolean;
  /** Number of times this card lapsed from Review back to Relearning. */
  lapses: number;
  /** Marked true when `lapses >= leechThreshold` (顽固词). */
  leech: boolean;
  /** Timestamp (Unix ms) of the most recent review, or `null` if never reviewed. */
  lastReviewedAt: number | null;
  /** Cumulative incorrect / Again count across all study modes. */
  wrongCount: number;
  /** Cumulative successful recall count across all study modes. */
  correctCount: number;
  /** Last mutation timestamp (Unix ms). */
  updatedAt: number;
}

/**
 * Append-only review event log stored in Dexie `reviewLogs` table.
 * Primary key: auto-increment `id`.
 */
export interface ReviewLogEntry {
  id?: number;
  wordId: string;
  rating: ReviewRating;
  mode: StudyMode;
  reviewedAt: number;
  /** Response latency in milliseconds. */
  elapsedMs: number;
  prevState: FSRSStateCode;
  nextState: FSRSStateCode;
  prevDue: number;
  nextDue: number;
  prevStability: number;
  nextStability: number;
  prevDifficulty: number;
  nextDifficulty: number;
  scheduledDays: number;
  learningSteps: number;
  isCorrect: boolean;
}

/**
 * Aggregated per-day study telemetry stored in Dexie `dailyStats` table.
 * Primary key: `date` (`YYYY-MM-DD` in local timezone).
 */
export interface DailyStats {
  /** Local calendar date key in `YYYY-MM-DD` format. */
  date: string;
  newWordsCount: number;
  reviewedCount: number;
  correctCount: number;
  wrongCount: number;
  spellingCount: number;
  quizCount: number;
  studyDurationMs: number;
  pomodoroCount: number;
  streakActive: boolean;
}

/**
 * Persisted user preferences stored in Dexie `settings` table under singleton key `'default'`.
 */
export interface UserSettings {
  id?: string;
  theme: AppTheme;
  /** Target Kaoyan exam date in `YYYY-MM-DD` format (e.g. "2027-12-18"). */
  examDate: string;
  /** Max new words introduced per day (5–200). */
  dailyNewLimit: number;
  /** Max due review cards per day (20–500). */
  dailyReviewLimit: number;
  /** FSRS desired retention probability (0.80–0.97, default 0.90). */
  requestRetention: number;
  accent: AccentType;
  /** Speech playback rate multiplier (0.75–1.5, default 1.0). */
  audioSpeed: number;
  /** Automatically play headword pronunciation when a new card appears. */
  autoPronounce: boolean;
  /** Enable subtle Web Audio feedback cues on answer / mastery / timer complete. */
  soundEffects: boolean;
  /** Currently selected vocabulary deck for Study / Spelling / Quiz sessions. */
  activeDeck: DeckId;
  /** Lapses threshold to flag a word as a stubborn leech (default 5). */
  leechThreshold: number;
  /** Pomodoro focus duration in minutes (default 25). */
  pomodoroMinutes: number;
  /** Pomodoro short break duration in minutes (default 5). */
  breakMinutes: number;
  /** v2.0: Whether the first-time editorial onboarding flow has been completed. */
  onboardingDone: boolean;
  /** v2.0: Study card visual density ('zen' minimalist front/back vs 'deep' full lexicon). */
  cardDensity: 'zen' | 'deep';
  /** v2.0: Enable 10-word micro-capsule sessions with mid-session breathing celebration. */
  microLoopEnabled: boolean;
  /** v2.0: Number of words per micro-capsule loop (default 10). */
  microCapsuleSize: number;
  /** v2.0: Minimum daily words needed to satisfy a low-friction micro check-in (default 5). */
  microGoalWords: number;
  /** v2.0: Enable milestone celebration overlay & gentle confetti/sound effects. */
  celebrationEffects: boolean;
  /** v2.0: Available streak-freeze shields protecting against accidental 1-day breaks. */
  streakFreezes: number;
  /** v2.0: Local YYYY-MM-DD date when a freeze shield was most recently consumed. */
  lastFreezeUsedDate: string | null;
  /** v2.0: Streak milestone count at which the last bonus freeze shield was awarded. */
  lastFreezeEarnedStreak: number;
  /** v2.6: Preferred Studio Neural English voice persona. */
  voicePersona: VoicePersonaId;
  /** v2.6: Preferred Studio Neural Chinese voice persona for bilingual Walkman mode. */
  zhVoicePersona: ZhVoicePersonaId;
}

/** Single button preview for one of the four FSRS rating options. */
export interface SchedulingOptionPreview {
  rating: ReviewRating;
  label: string;
  shortcut: '1' | '2' | '3' | '4';
  intervalLabel: string;
  nextDue: number;
  scheduledDays: number;
  nextProgress: WordProgress;
}

/** Map of all four FSRS rating previews for the active study card. */
export type SchedulingPreviewMap = Record<ReviewRating, SchedulingOptionPreview>;

/** Snapshot stored in memory so the user can immediately undo the last review (`Z` / Ctrl+Z). */
export interface UndoReviewSnapshot {
  wordId: string;
  previousProgress: WordProgress | null;
  reviewLogId?: number;
  wasNewToday: boolean;
  wasCorrect: boolean;
  mode: StudyMode;
  dateKey: string;
}

/** Personal user study note attached to a word (Dexie `customNotes` table). */
export interface WordNote {
  wordId: string;
  content: string;
  updatedAt: number;
}

/** Saved bookmark for a Kaoyan reading long sentence (Dexie `readingBookmarks` table). */
export interface ReadingBookmark {
  sentenceId: string;
  createdAt: number;
}

/** Single day entry in the 14-day FSRS upcoming review load forecast. */
export interface ForecastDay {
  /** Local date key (`YYYY-MM-DD`). */
  date: string;
  /** Short Chinese display label (e.g. "今天", "明天", "12/26"). */
  label: string;
  dueCount: number;
  cumulativeCount: number;
}

/** Point on the natural forgetting curve vs FSRS-scheduled retention comparison chart. */
export interface ForgettingCurvePoint {
  day: number;
  label: string;
  naturalRetention: number;
  fsrsRetention: number;
}

/** Exam-countdown adaptive daily quota recommendation. */
export interface ExamQuotaRecommendation {
  daysLeft: number;
  unlearnedCount: number;
  recommendedDailyNew: number;
  projectedCompletionDate: string;
  status: 'relaxed' | 'on-track' | 'tight' | 'urgent';
}

export type AnkiExportScope = 'starred' | 'leech' | 'polysemy' | 'studied';

export type BackupImportMode = 'replace' | 'merge';

/** Full portable backup payload for JSON export & import in SettingsCenter. */
export interface BackupPayload {
  version: 1;
  appName: 'KaoYanLex';
  exportedAt: string;
  settings: UserSettings;
  wordProgress: WordProgress[];
  reviewLogs: ReviewLogEntry[];
  dailyStats: DailyStats[];
  customNotes?: WordNote[];
  readingBookmarks?: ReadingBookmark[];
}

/** Default user settings constant shared across store, DB initialization, and reset flow. */
export const DEFAULT_USER_SETTINGS: UserSettings = {
  id: 'default',
  theme: 'paper',
  examDate: '2027-12-18',
  dailyNewLimit: 30,
  dailyReviewLimit: 150,
  requestRetention: 0.9,
  accent: 'us',
  audioSpeed: 1.0,
  autoPronounce: true,
  soundEffects: true,
  activeDeck: 'all',
  leechThreshold: 6,
  pomodoroMinutes: 25,
  breakMinutes: 5,
  onboardingDone: false,
  cardDensity: 'zen',
  microLoopEnabled: true,
  microCapsuleSize: 10,
  microGoalWords: 5,
  celebrationEffects: true,
  streakFreezes: 1,
  lastFreezeUsedDate: null,
  lastFreezeEarnedStreak: 0,
  voicePersona: 'en-US-AvaMultilingualNeural',
  zhVoicePersona: 'zh-CN-XiaoxiaoNeural',
};
