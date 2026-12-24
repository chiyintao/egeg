/**
 * Frozen application routes, decks, filter states, UI widget props, and service/store contracts.
 */

import type {
  AccentType,
  AnkiExportScope,
  BackupImportMode,
  BackupPayload,
  DailyStats,
  ExamQuotaRecommendation,
  ForecastDay,
  PacePreset,
  ReadingBookmark,
  ReviewLogEntry,
  ReviewRating,
  SchedulingPreviewMap,
  StudyMode,
  UndoReviewSnapshot,
  UserSettings,
  WordNote,
  WordProgress,
  WordStatus,
} from './study';
import type {
  ConfusableGroup,
  ExamFreqTier,
  KaoyanCorpusBundle,
  PolysemyItem,
  ReadingSentence,
  VocabWord,
  WritingUpgradeItem,
} from './vocab';

/** Top-level navigation views corresponding 1:1 with the 9 feature modules. */
export type AppRoute =
  | 'dashboard'
  | 'study'
  | 'spelling'
  | 'quiz'
  | 'flashlist'
  | 'radio'
  | 'lab'
  | 'dictionary'
  | 'settings';

/** Sub-tabs inside `KaoyanLab`. */
export type KaoyanLabTab = 'polysemy' | 'confusable' | 'reading' | 'writing' | 'scanner';

/** Vocabulary deck presets available across Dashboard, StudySession, SpellingTrainer, and Quiz. */
export type DeckId =
  | 'all'
  | 'tier-s'
  | 'tier-a'
  | 'tier-b'
  | 'tier-c'
  | 'polysemy'
  | 'starred'
  | 'leech'
  | 'due';

export interface DeckMeta {
  id: DeckId;
  name: string;
  shortName: string;
  description: string;
  badge?: string;
}

export const DECK_CATALOG: readonly DeckMeta[] = [
  {
    id: 'all',
    name: '考研英语一全量核心词',
    shortName: '全部核心',
    description: '完整覆盖考研英语一大纲 5500+ 核心词汇，按考频优先级智能推进',
    badge: '全量',
  },
  {
    id: 'tier-s',
    name: 'S 级真题超高频必背',
    shortName: 'S 级必背',
    description: '近 15 年阅读与完形反复命中的核心高频词，提分性价比最高',
    badge: 'S',
  },
  {
    id: 'tier-a',
    name: 'A 级阅读高频骨干词',
    shortName: 'A 级高频',
    description: '学术阅读与翻译主力词汇，决定长难句理解准确率',
    badge: 'A',
  },
  {
    id: 'tier-b',
    name: 'B 级大纲常考进阶词',
    shortName: 'B 级进阶',
    description: '区分高分段与中等分段的关键大纲进阶词',
    badge: 'B',
  },
  {
    id: 'tier-c',
    name: 'C 级大纲拓展与低频词',
    shortName: 'C 级拓展',
    description: '补齐考场死角词与偏难学术词，冲刺 80+ 必备',
    badge: 'C',
  },
  {
    id: 'polysemy',
    name: '熟词僻义避坑词本',
    shortName: '熟词僻义',
    description: '集中攻克考研英语一最易失分的“眼熟却译错”词条',
    badge: '陷阱',
  },
  {
    id: 'starred',
    name: '我的星标重点本',
    shortName: '星标词本',
    description: '手动星标收藏的重点词、生词与作文高频词',
  },
  {
    id: 'leech',
    name: '顽固词攻坚本',
    shortName: '顽固错词',
    description: '多次遗忘或屡背屡错的高遗忘风险词，集中清剿',
    badge: '重点',
  },
  {
    id: 'due',
    name: '今日到期复习队列',
    shortName: '今日待复习',
    description: 'FSRS 算法精准计算出的今日最优遗忘临界复习词',
  },
] as const;

export type WordStatusFilter = 'all' | WordStatus | 'starred' | 'leech' | 'polysemy';

export interface WordFilterState {
  query: string;
  examFreq: ExamFreqTier | 'all';
  status: WordStatusFilter;
  tag: string | 'all';
  sortBy: 'rank' | 'alpha' | 'due' | 'lapses';
}

export interface NavigationOptions {
  labTab?: KaoyanLabTab;
  deck?: DeckId;
  focusWordId?: string;
  sessionLimit?: number;
  rescueMode?: boolean;
}

/** Single morpheme segment for English word root/affix dissection. */
export interface MorphologyPart {
  type: 'prefix' | 'root' | 'suffix';
  piece: string;
  meaning: string;
}

/** Structured prefix / root / suffix morphology breakdown of an English word. */
export interface MorphologyBreakdown {
  word: string;
  parts: MorphologyPart[];
  summary: string;
}

/** Built-in Kaoyan study achievement identifiers. */
export type AchievementId =
  | 'first-icebreak'
  | 'micro-checkin'
  | 'combo-10'
  | 'master-50'
  | 'polysemy-hunter'
  | 'spelling-ace'
  | 'sentence-scholar'
  | 'streak-7';

/** Evaluable achievement badge shown in Dashboard / celebration milestones. */
export interface AchievementBadge {
  id: AchievementId;
  title: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
  accent: 'primary' | 'emerald' | 'amber' | 'crimson' | 'sky';
}

/** Streak & low-friction micro-goal telemetry including streak-freeze shield status. */
export interface EffectiveStreakInfo {
  streakDays: number;
  freezesAvailable: number;
  frozeYesterday: boolean;
  todayMicroDone: boolean;
  todayWordsDone: number;
  microGoal: number;
  nextShieldInDays: number;
}

/** One-shot launch payload consumed by StudySession when opened via micro-capsule or rescue CTA. */
export interface PendingSessionConfig {
  limit?: number;
  rescueMode?: boolean;
  label?: string;
  nonce: number;
}

/** Transient celebratory milestone overlay event. */
export interface CelebrationEvent {
  id: number;
  title: string;
  subtitle: string;
  kind: 'capsule' | 'daily' | 'achievement' | 'streak';
}

export interface StudyQueueSummary {
  dueCount: number;
  newRemainingCount: number;
  learningCount: number;
  masteredCount: number;
  totalDeckWords: number;
  todayReviewedCount: number;
  todayNewCount: number;
  streakDays: number;
}

/** FSRS-6 scheduling engine contract (`src/engine/fsrsEngine.ts`). */
export interface IFsrsEngine {
  createInitialProgress(wordId: string, now?: number): WordProgress;
  previewRatings(
    progress: WordProgress | null,
    wordId: string,
    requestRetention: number,
    leechThreshold?: number,
    now?: number,
  ): SchedulingPreviewMap;
  applyReview(
    progress: WordProgress | null,
    wordId: string,
    rating: ReviewRating,
    mode: StudyMode,
    elapsedMs: number,
    requestRetention: number,
    leechThreshold?: number,
    now?: number,
  ): {
    nextProgress: WordProgress;
    reviewLog: ReviewLogEntry;
  };
  getRetrievability(progress: WordProgress, now?: number): number;
  isDue(progress: WordProgress, now?: number): boolean;
  formatInterval(nextDue: number, now?: number): string;
  buildStudyQueue(
    words: VocabWord[],
    progressMap: Record<string, WordProgress>,
    deck: DeckId,
    dailyNewLimit: number,
    dailyReviewLimit: number,
    todayNewDone: number,
    todayReviewDone: number,
    now?: number,
  ): {
    dueIds: string[];
    newIds: string[];
    queueIds: string[];
  };
  getReviewForecast(
    progressMap: Record<string, WordProgress>,
    days?: number,
    now?: number,
  ): ForecastDay[];
  getExamQuotaPlan(
    totalWords: number,
    progressMap: Record<string, WordProgress>,
    examDate: string,
    dailyNewLimit: number,
    now?: number,
  ): ExamQuotaRecommendation;
}

/** Static corpus loader contract (`src/engine/corpusLoader.ts`). */
export interface ICorpusLoader {
  loadAllCorpus(): Promise<KaoyanCorpusBundle>;
  loadCoreWords(): Promise<VocabWord[]>;
  loadPolysemyTraps(): Promise<PolysemyItem[]>;
  loadConfusableGroups(): Promise<ConfusableGroup[]>;
  loadReadingSentences(): Promise<ReadingSentence[]>;
  loadWritingUpgrades(): Promise<WritingUpgradeItem[]>;
  searchWords(
    words: VocabWord[],
    filter: Partial<WordFilterState>,
    progressMap?: Record<string, WordProgress>,
  ): VocabWord[];
  clearCorpusCache(): void;
}

/** Audio & pronunciation engine contract (`src/audio/audioEngine.ts`). */
export type SoundEffectType = 'correct' | 'wrong' | 'flip' | 'complete' | 'tick' | 'pomodoro';

export interface SpeakOptions {
  accent?: AccentType;
  rate?: number;
  preferOnline?: boolean;
  voice?: string;
}

export interface IAudioEngine {
  speakWord(word: string, options?: SpeakOptions): Promise<void>;
  speakSentence(sentence: string, options?: SpeakOptions): Promise<void>;
  speakChinese(text: string, rate?: number): Promise<void>;
  stopSpeaking(): void;
  playEffect(type: SoundEffectType, enabled?: boolean): void;
  isSpeechSupported(): boolean;
  checkNeuralStatus(): Promise<boolean>;
  isNeuralAvailable(): boolean;
  setDefaultVoices(enVoice: string, zhVoice: string): void;
}

/** Persistence layer contract (`src/db/database.ts`). */
export interface IDatabaseService {
  getAllProgress(): Promise<WordProgress[]>;
  getProgress(wordId: string): Promise<WordProgress | undefined>;
  saveProgress(progress: WordProgress): Promise<void>;
  bulkSaveProgress(items: WordProgress[]): Promise<void>;
  deleteProgress(wordId: string): Promise<void>;
  addReviewLog(entry: ReviewLogEntry): Promise<number>;
  deleteReviewLog(id: number): Promise<void>;
  getRecentReviewLogs(limit?: number): Promise<ReviewLogEntry[]>;
  getAllDailyStats(): Promise<DailyStats[]>;
  getDailyStats(date: string): Promise<DailyStats | undefined>;
  upsertDailyStats(stats: DailyStats): Promise<void>;
  getSettings(): Promise<UserSettings>;
  saveSettings(settings: UserSettings): Promise<void>;
  getAllNotes(): Promise<WordNote[]>;
  saveNote(wordId: string, content: string): Promise<void>;
  deleteNote(wordId: string): Promise<void>;
  getAllReadingBookmarks(): Promise<ReadingBookmark[]>;
  toggleReadingBookmark(sentenceId: string): Promise<boolean>;
  exportBackup(): Promise<BackupPayload>;
  importBackup(payload: BackupPayload, mode?: BackupImportMode): Promise<void>;
  exportAnkiTsv(
    words: VocabWord[],
    progressMap: Record<string, WordProgress>,
    scope: AnkiExportScope,
    notesMap?: Record<string, string>,
  ): string;
  clearAllUserData(): Promise<void>;
}

/** Pomodoro widget props contract (`src/components/ui/PomodoroWidget.tsx`). */
export interface PomodoroWidgetProps {
  /** Compact mode renders as a sleek header pill; expanded renders full card controls. */
  compact?: boolean;
  className?: string;
}

/** Root Zustand application store state (`src/stores/useAppStore.ts`). */
export interface AppStoreState {
  /** Lifecycle flags */
  initialized: boolean;
  isLoading: boolean;
  loadError: string | null;

  /** Navigation */
  route: AppRoute;
  activeLabTab: KaoyanLabTab;
  focusedWordId: string | null;

  /** Loaded static Kaoyan English I corpus */
  words: VocabWord[];
  wordById: Record<string, VocabWord>;
  polysemyTraps: PolysemyItem[];
  confusableGroups: ConfusableGroup[];
  confusableByWord: Record<string, ConfusableGroup>;
  readingSentences: ReadingSentence[];
  writingUpgrades: WritingUpgradeItem[];

  /** Persisted user learning state */
  progressMap: Record<string, WordProgress>;
  dailyStatsMap: Record<string, DailyStats>;
  recentLogs: ReviewLogEntry[];
  notesMap: Record<string, string>;
  readingBookmarks: Record<string, boolean>;
  settings: UserSettings;

  /** Session undo stack (last 20 reviews) */
  undoStack: UndoReviewSnapshot[];

  /** v2.0: One-shot session launch config & milestone celebration overlay */
  pendingSessionConfig: PendingSessionConfig | null;
  celebrationEvent: CelebrationEvent | null;

  /** Toast notification slot */
  toastMessage: { id: number; text: string; tone: 'info' | 'success' | 'warning' | 'error' } | null;
}

/** Root Zustand application store actions (`src/stores/useAppStore.ts`). */
export interface AppStoreActions {
  /** Hydrate corpus JSON + Dexie user progress, stats, and settings. Idempotent. */
  initializeApp: () => Promise<void>;
  /** Force retry loading after an initialization error. */
  retryInitialize: () => Promise<void>;

  /** Navigation & UI helpers */
  navigate: (route: AppRoute, options?: NavigationOptions) => void;
  setActiveLabTab: (tab: KaoyanLabTab) => void;
  setFocusedWordId: (wordId: string | null) => void;
  showToast: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
  dismissToast: () => void;
  consumePendingSessionConfig: () => PendingSessionConfig | null;
  triggerCelebration: (title: string, subtitle: string, kind?: CelebrationEvent['kind']) => void;
  dismissCelebration: () => void;

  /** Settings & deck mutations (persisted to Dexie + updates document theme) */
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  setActiveDeck: (deck: DeckId) => Promise<void>;
  applyPacePreset: (preset: PacePreset) => Promise<void>;
  completeOnboarding: (patch?: Partial<UserSettings>) => Promise<void>;

  /** Study & FSRS actions (persisted to Dexie) */
  recordReview: (
    wordId: string,
    rating: ReviewRating,
    mode: StudyMode,
    elapsedMs?: number,
  ) => Promise<WordProgress>;
  undoLastReview: () => Promise<boolean>;
  toggleStarred: (wordId: string) => Promise<boolean>;
  toggleMastered: (wordId: string) => Promise<boolean>;
  pushWordToStudy: (wordId: string) => Promise<WordProgress>;
  saveWordNote: (wordId: string, content: string) => Promise<void>;
  toggleReadingBookmark: (sentenceId: string) => Promise<boolean>;
  resetWordProgress: (wordId: string) => Promise<void>;
  recordPomodoroComplete: (durationMs: number) => Promise<void>;
  recordStudyTime: (durationMs: number) => Promise<void>;

  /** Data backup / restore / reset */
  exportUserData: () => Promise<BackupPayload>;
  importUserData: (payload: BackupPayload, mode?: BackupImportMode) => Promise<void>;
  exportAnkiDeck: (scope: AnkiExportScope) => string;
  resetAllProgress: () => Promise<void>;

  /** Derived selectors */
  getDeckWords: (deck?: DeckId) => VocabWord[];
  getTodayQueue: (deck?: DeckId) => { dueIds: string[]; newIds: string[]; queueIds: string[] };
  getQueueSummary: (deck?: DeckId) => StudyQueueSummary;
  getReviewForecast: (days?: number) => ForecastDay[];
  getExamQuotaPlan: () => ExamQuotaRecommendation;
  getTodayStats: () => DailyStats;
  getStreakDays: () => number;
  getAchievements: () => AchievementBadge[];
  getEffectiveStreakInfo: () => EffectiveStreakInfo;
}

export type AppStore = AppStoreState & AppStoreActions;
