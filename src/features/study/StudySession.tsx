import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  HelpCircle,
  Keyboard,
  Layers,
  Lightbulb,
  NotebookPen,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Undo2,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { fsrsEngine } from '@/engine/fsrsEngine';
import { analyzeMorphology, splitSyllables } from '@/engine/morphologyHelper';
import { useAppStore } from '@/stores/useAppStore';
import type { AccentType, DeckId, ReviewRating, VocabWord } from '@/types';
import { MicroLoopCheckpoint } from './MicroLoopCheckpoint';
import {
  QUICK_DECK_OPTIONS,
  formatDurationMs,
  getStatusLabel,
  getTierBadgeStyle,
  isEditableTarget,
  splitSentenceWithHighlight,
} from './studyHelpers';

const RATING_STYLES: Record<
  ReviewRating,
  { accent: string; softBg: string; hint: string }
> = {
  1: {
    accent: 'var(--accent-crimson)',
    softBg: 'var(--accent-crimson-soft)',
    hint: '本轮重背',
  },
  2: {
    accent: 'var(--accent-amber)',
    softBg: 'var(--accent-amber-soft)',
    hint: '后复习',
  },
  3: {
    accent: 'var(--accent-emerald)',
    softBg: 'var(--accent-emerald-soft)',
    hint: '后复习',
  },
  4: {
    accent: 'var(--accent-sky)',
    softBg: 'var(--accent-sky-soft)',
    hint: '后复习',
  },
};

function HighlightedSentence({ text, targetWord }: { text: string; targetWord: string }): React.ReactElement {
  const parts = useMemo(() => splitSentenceWithHighlight(text, targetWord), [text, targetWord]);
  return (
    <>
      {parts.map((part, idx) =>
        part.isMatch ? (
          <mark
            key={idx}
            className="rounded px-0.5 py-0 font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary)',
            }}
          >
            {part.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part.text}</React.Fragment>
        ),
      )}
    </>
  );
}

interface SessionStats {
  reviewed: number;
  correct: number;
  mastered: number;
  startedAt: number;
}

type ZenTab = 'cognates' | 'phrases' | 'synonyms' | 'sentences' | 'note' | null;

const MICRO_LOOP_INTERVAL = 7;

export const StudySession: React.FC = () => {
  const words = useAppStore((s) => s.words);
  const wordById = useAppStore((s) => s.wordById);
  const progressMap = useAppStore((s) => s.progressMap);
  const confusableByWord = useAppStore((s) => s.confusableByWord);
  const settings = useAppStore((s) => s.settings);
  const notesMap = useAppStore((s) => s.notesMap);
  const undoStack = useAppStore((s) => s.undoStack);
  const pendingSessionConfig = useAppStore((s) => s.pendingSessionConfig);
  const consumePendingSessionConfig = useAppStore((s) => s.consumePendingSessionConfig);
  const recordReview = useAppStore((s) => s.recordReview);
  const undoLastReview = useAppStore((s) => s.undoLastReview);
  const toggleStarred = useAppStore((s) => s.toggleStarred);
  const toggleMastered = useAppStore((s) => s.toggleMastered);
  const pushWordToStudy = useAppStore((s) => s.pushWordToStudy);
  const saveWordNote = useAppStore((s) => s.saveWordNote);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setActiveDeck = useAppStore((s) => s.setActiveDeck);
  const triggerCelebration = useAppStore((s) => s.triggerCelebration);
  const navigate = useAppStore((s) => s.navigate);
  const showToast = useAppStore((s) => s.showToast);
  const getDeckWords = useAppStore((s) => s.getDeckWords);
  const getTodayQueue = useAppStore((s) => s.getTodayQueue);

  const [sessionQueue, setSessionQueue] = useState<string[]>([]);
  const [cursor, setCursor] = useState(0);
  const [queueSeed, setQueueSeed] = useState(0);
  const [sessionTag, setSessionTag] = useState<'normal' | 'icebreak' | 'rescue' | 'extra'>('normal');

  const [revealed, setRevealed] = useState(false);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [activeZenTab, setActiveZenTab] = useState<ZenTab>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [syllableAssist, setSyllableAssist] = useState(true);
  const [missedEntries, setMissedEntries] = useState<{ wordId: string; rating: ReviewRating }[]>([]);
  const [activeCognate, setActiveCognate] = useState<{ word: string; cn: string; match?: VocabWord } | null>(null);
  const [speakingTag, setSpeakingTag] = useState<string | null>(null);

  const [combo, setCombo] = useState(0);
  const [comboTick, setComboTick] = useState(0);

  // 7-word active reinforcement micro-loop state
  const [microLoopTargets, setMicroLoopTargets] = useState<VocabWord[] | null>(null);
  const recentRatedRef = useRef<{ wordId: string; rating: ReviewRating }[]>([]);
  const ratedSinceLoopRef = useRef<number>(0);

  const [noteText, setNoteText] = useState('');
  const [noteSavedAt, setNoteSavedAt] = useState<number | null>(null);
  const noteSaveTimer = useRef<number | null>(null);

  const [sessionStats, setSessionStats] = useState<SessionStats>(() => ({
    reviewed: 0,
    correct: 0,
    mastered: 0,
    startedAt: Date.now(),
  }));

  const cardShownAtRef = useRef<number>(Date.now());
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const skipResetOnUndoRef = useRef<boolean>(false);
  const sessionQueueHistoryRef = useRef<{ splicedAt?: number; wasCorrect?: boolean; prevCombo?: number }[]>([]);
  const handledNonceRef = useRef<number | null>(null);

  const wordByLower = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of words) {
      map.set(w.word.toLowerCase(), w);
    }
    return map;
  }, [words]);

  const initFreshSession = useCallback(
    (ids: string[], tag: 'normal' | 'icebreak' | 'rescue' | 'extra') => {
      setSessionQueue(ids);
      sessionQueueHistoryRef.current = [];
      recentRatedRef.current = [];
      ratedSinceLoopRef.current = 0;
      setMicroLoopTargets(null);
      setCursor(0);
      setRevealed(false);
      setHintLevel(0);
      setActiveZenTab(null);
      setActiveCognate(null);
      setCombo(0);
      setSessionTag(tag);
      setMissedEntries([]);
      setSessionStats({
        reviewed: 0,
        correct: 0,
        mastered: 0,
        startedAt: Date.now(),
      });
    },
    [],
  );

  const applyPendingConfig = useCallback(
    (cfg: NonNullable<typeof pendingSessionConfig>) => {
      handledNonceRef.current = cfg.nonce;
      consumePendingSessionConfig();
      const q = getTodayQueue(settings.activeDeck);
      if (cfg.rescueMode) {
        const urgentPool = q.dueIds.length > 0 ? q.dueIds : q.queueIds;
        initFreshSession(urgentPool.slice(0, cfg.limit ?? 15), 'rescue');
        return;
      }
      if (cfg.limit) {
        const pool =
          q.queueIds.length > 0 ? q.queueIds : getDeckWords(settings.activeDeck).map((w) => w.id);
        initFreshSession(pool.slice(0, cfg.limit), cfg.limit <= 5 ? 'icebreak' : 'extra');
        return;
      }
      initFreshSession(q.queueIds, 'normal');
    },
    [consumePendingSessionConfig, getTodayQueue, getDeckWords, settings.activeDeck, initFreshSession],
  );

  // Effect A: Build queue on mount, deck switch, or explicit refresh seed.
  useEffect(() => {
    const latestPending = useAppStore.getState().pendingSessionConfig;
    if (latestPending && latestPending.nonce !== handledNonceRef.current) {
      applyPendingConfig(latestPending);
      return;
    }
    const q = getTodayQueue(settings.activeDeck);
    initFreshSession(q.queueIds, 'normal');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.activeDeck, queueSeed]);

  // Effect B: React to new pendingSessionConfig arrivals without clobbering on null reset.
  useEffect(() => {
    if (!pendingSessionConfig || pendingSessionConfig.nonce === handledNonceRef.current) return;
    applyPendingConfig(pendingSessionConfig);
  }, [pendingSessionConfig, applyPendingConfig]);

  const deckWordsCount = useMemo(
    () => getDeckWords(settings.activeDeck).length,
    [getDeckWords, settings.activeDeck, progressMap],
  );

  const currentWordId = sessionQueue[cursor] ?? null;
  const currentWord: VocabWord | null = currentWordId ? wordById[currentWordId] ?? null : null;
  const currentProgress = currentWordId ? progressMap[currentWordId] ?? null : null;

  const isSessionComplete = sessionQueue.length > 0 && cursor >= sessionQueue.length && !microLoopTargets;
  const isQueueEmpty = sessionQueue.length === 0;

  // Trigger celebratory feedback on icebreak/session completion
  const celebratedCompleteRef = useRef(false);
  useEffect(() => {
    if (!isSessionComplete) {
      celebratedCompleteRef.current = false;
      return;
    }
    if (celebratedCompleteRef.current) return;
    celebratedCompleteRef.current = true;
    if (sessionTag === 'icebreak') {
      triggerCelebration('破冰打卡达成！', '你刚刚战胜了拖延，顺手再来 5 词？', 'daily');
    } else if (sessionTag === 'rescue') {
      triggerCelebration('积压复习减负完成！', '最紧急的词已被温柔消化，明天更轻松。', 'capsule');
    } else if (sessionStats.reviewed >= 5) {
      triggerCelebration('本轮 FSRS 精背收官！', `共评定 ${sessionStats.reviewed} 词，记忆锚点已同步。`, 'capsule');
    }
  }, [isSessionComplete, sessionTag, sessionStats.reviewed, triggerCelebration]);

  const ratingPreviews = useMemo(() => {
    if (!currentWord) return null;
    return fsrsEngine.previewRatings(
      currentProgress,
      currentWord.id,
      settings.requestRetention,
      settings.leechThreshold,
    );
  }, [currentWord, currentProgress, settings.requestRetention, settings.leechThreshold]);

  const morphology = useMemo(
    () => (currentWord ? analyzeMorphology(currentWord.word) : null),
    [currentWord],
  );

  const displayHeadword = useMemo(() => {
    if (!currentWord) return '';
    if (syllableAssist && currentWord.word.length >= 8) {
      const parts = splitSyllables(currentWord.word);
      if (parts.length > 1) return parts.join('·');
    }
    return currentWord.word;
  }, [currentWord, syllableAssist]);

  const missedUniqueWords = useMemo(() => {
    const seen = new Set<string>();
    const list: VocabWord[] = [];
    for (const entry of missedEntries) {
      if (seen.has(entry.wordId)) continue;
      seen.add(entry.wordId);
      const w = wordById[entry.wordId];
      if (w) list.push(w);
    }
    return list;
  }, [missedEntries, wordById]);

  // Zero-latency audio lookahead for the next 3 cards in queue
  useEffect(() => {
    if (sessionQueue.length === 0) return;
    const upcoming: string[] = [];
    for (let i = 1; i <= 3; i += 1) {
      const nextId = sessionQueue[cursor + i];
      const nextWord = nextId ? wordById[nextId]?.word : undefined;
      if (nextWord) upcoming.push(nextWord);
    }
    if (upcoming.length > 0) {
      audioEngine.prefetchWords(upcoming, settings.accent);
    }
  }, [cursor, sessionQueue, wordById, settings.accent]);

  const confusableGroup = useMemo(() => {
    if (!currentWord) return null;
    return confusableByWord[currentWord.word.toLowerCase()] ?? null;
  }, [currentWord, confusableByWord]);

  // Sync card timer, auto-pronunciation, and personal note when active word changes (respecting Undo flag!).
  useEffect(() => {
    if (!currentWord) return;
    cardShownAtRef.current = Date.now();
    setActiveCognate(null);
    setHintLevel(0);
    setActiveZenTab(null);
    setNoteText(notesMap[currentWord.id] ?? '');
    setNoteSavedAt(null);

    if (skipResetOnUndoRef.current) {
      skipResetOnUndoRef.current = false;
      setRevealed(true);
    } else {
      setRevealed(false);
      if (settings.autoPronounce && !microLoopTargets) {
        void audioEngine.speakWord(currentWord.word, {
          accent: settings.accent,
          rate: settings.audioSpeed,
        });
      }
    }
    return () => {
      if (noteSaveTimer.current) {
        window.clearTimeout(noteSaveTimer.current);
      }
    };
  }, [currentWord?.id, settings.autoPronounce, settings.accent, settings.audioSpeed]);

  const handleSpeakWord = useCallback(
    (word: string, accent: AccentType = settings.accent, tag = 'word') => {
      setSpeakingTag(tag);
      void audioEngine
        .speakWord(word, { accent, rate: settings.audioSpeed })
        .finally(() => {
          setSpeakingTag((prev) => (prev === tag ? null : prev));
        });
    },
    [settings.accent, settings.audioSpeed],
  );

  const handleSpeakSentence = useCallback(
    (sentence: string, tag: string) => {
      setSpeakingTag(tag);
      void audioEngine
        .speakSentence(sentence, { accent: settings.accent, rate: settings.audioSpeed })
        .finally(() => {
          setSpeakingTag((prev) => (prev === tag ? null : prev));
        });
    },
    [settings.accent, settings.audioSpeed],
  );

  const handleReveal = useCallback(() => {
    if (!currentWord || revealed) return;
    setRevealed(true);
    audioEngine.playEffect('flip', settings.soundEffects);
  }, [currentWord, revealed, settings.soundEffects]);

  const handleStepHint = useCallback(() => {
    if (!currentWord || revealed) return;
    setHintLevel((prev) => {
      if (prev === 0) return 1;
      if (prev === 1) return 2;
      return 2;
    });
    audioEngine.playEffect('tick', settings.soundEffects);
  }, [currentWord, revealed, settings.soundEffects]);

  const handleRate = useCallback(
    async (rating: ReviewRating) => {
      if (!currentWord) return;
      if (noteSaveTimer.current) {
        window.clearTimeout(noteSaveTimer.current);
        noteSaveTimer.current = null;
        void saveWordNote(currentWord.id, noteText);
      }
      const elapsedMs = Math.max(0, Date.now() - cardShownAtRef.current);
      await recordReview(currentWord.id, rating, 'flashcard', elapsedMs);

      audioEngine.playEffect(rating === 1 ? 'wrong' : 'correct', settings.soundEffects);

      const prevCombo = combo;
      if (rating >= 2) {
        setCombo((c) => c + 1);
        setComboTick((t) => t + 1);
      } else {
        setCombo(0);
      }

      setSessionStats((prev) => ({
        ...prev,
        reviewed: prev.reviewed + 1,
        correct: prev.correct + (rating >= 2 ? 1 : 0),
      }));

      // Record for 7-word micro-loop & missed-words summary loop
      recentRatedRef.current.push({ wordId: currentWord.id, rating });
      ratedSinceLoopRef.current += 1;
      if (rating <= 2) {
        setMissedEntries((prev) => [...prev, { wordId: currentWord.id, rating }]);
      }

      const willComplete = rating !== 1 && cursor + 1 >= sessionQueue.length;

      // Anki-style intra-session re-queue when rating "重来" (Again)
      if (rating === 1) {
        const insertAt = Math.min(sessionQueue.length, cursor + 3);
        sessionQueueHistoryRef.current.push({ splicedAt: insertAt, wasCorrect: false, prevCombo });
        setSessionQueue((prev) => {
          const next = [...prev];
          next.splice(Math.min(next.length, insertAt), 0, currentWord.id);
          return next;
        });
        setCursor((c) => c + 1);
      } else {
        sessionQueueHistoryRef.current.push({ wasCorrect: true, prevCombo });
        setCursor((c) => {
          const nextCursor = c + 1;
          if (nextCursor >= sessionQueue.length) {
            audioEngine.playEffect('complete', settings.soundEffects);
          }
          return nextCursor;
        });
      }
      setRevealed(false);

      // Launch 7-word active reinforcement micro-loop when enabled & chunk has >= 4 unique words
      if (
        settings.microLoopEnabled &&
        !willComplete &&
        ratedSinceLoopRef.current >= MICRO_LOOP_INTERVAL
      ) {
        const scoreById = new Map<string, number>();
        for (const item of recentRatedRef.current) {
          const weight = item.rating === 1 ? 3 : item.rating === 2 ? 2 : 1;
          scoreById.set(item.wordId, Math.max(scoreById.get(item.wordId) ?? 0, weight));
        }
        const uniqueRanked = Array.from(scoreById.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([id]) => wordById[id])
          .filter((w): w is VocabWord => Boolean(w));

        if (uniqueRanked.length >= 4) {
          setMicroLoopTargets(uniqueRanked.slice(0, 5));
          recentRatedRef.current = [];
          ratedSinceLoopRef.current = 0;
        }
      }
    },
    [
      currentWord,
      cursor,
      noteText,
      combo,
      saveWordNote,
      recordReview,
      sessionQueue.length,
      settings.soundEffects,
      settings.microLoopEnabled,
      wordById,
    ],
  );

  const handleUndo = useCallback(async () => {
    const ok = await undoLastReview();
    if (!ok) {
      showToast('暂无可撤销的评分记录', 'info');
      return;
    }
    const lastEntry = sessionQueueHistoryRef.current.pop();
    if (lastEntry?.splicedAt !== undefined) {
      const removeIdx = lastEntry.splicedAt;
      setSessionQueue((prev) => {
        if (removeIdx >= 0 && removeIdx < prev.length) {
          const next = [...prev];
          next.splice(removeIdx, 1);
          return next;
        }
        return prev;
      });
    }
    if (lastEntry?.prevCombo !== undefined) {
      setCombo(lastEntry.prevCombo);
    }
    if (lastEntry?.wasCorrect === false) {
      setMissedEntries((prev) => prev.slice(0, -1));
    }
    if (ratedSinceLoopRef.current > 0) ratedSinceLoopRef.current -= 1;
    skipResetOnUndoRef.current = true;
    setCursor((c) => Math.max(0, c - 1));
    setSessionStats((prev) => ({
      ...prev,
      reviewed: Math.max(0, prev.reviewed - 1),
      correct: lastEntry?.wasCorrect ? Math.max(0, prev.correct - 1) : prev.correct,
    }));
    setRevealed(true);
  }, [undoLastReview, showToast]);

  const handleToggleStar = useCallback(async () => {
    if (!currentWord) return;
    await toggleStarred(currentWord.id);
  }, [currentWord, toggleStarred]);

  const handleToggleMaster = useCallback(async () => {
    if (!currentWord) return;
    const isNowMastered = await toggleMastered(currentWord.id);
    if (isNowMastered) {
      setSessionStats((prev) => ({ ...prev, mastered: prev.mastered + 1 }));
      audioEngine.playEffect('correct', settings.soundEffects);
      setCursor((c) => c + 1);
      setRevealed(false);
    }
  }, [currentWord, toggleMastered, settings.soundEffects]);

  const handleNoteChange = (value: string): void => {
    setNoteText(value);
    if (!currentWord) return;
    if (noteSaveTimer.current) window.clearTimeout(noteSaveTimer.current);
    noteSaveTimer.current = window.setTimeout(() => {
      void saveWordNote(currentWord.id, value);
      setNoteSavedAt(Date.now());
    }, 350);
  };

  const handleNoteBlur = (): void => {
    if (!currentWord) return;
    if (noteSaveTimer.current) window.clearTimeout(noteSaveTimer.current);
    void saveWordNote(currentWord.id, noteText);
    setNoteSavedAt(Date.now());
  };

  const handleStartExtraRound = (count = 15, tag: 'extra' | 'icebreak' = 'extra'): void => {
    const pool = getDeckWords(settings.activeDeck).filter((w) => !progressMap[w.id]?.mastered);
    if (pool.length === 0) {
      showToast('当前词本已全部掌握或暂无词条', 'info');
      return;
    }
    const unlearned = pool.filter((w) => !progressMap[w.id]);
    const learned = pool
      .filter((w) => Boolean(progressMap[w.id]))
      .sort((a, b) => (progressMap[a.id]?.due ?? 0) - (progressMap[b.id]?.due ?? 0));
    const chosen = [...unlearned, ...learned].slice(0, count).map((w) => w.id);
    initFreshSession(chosen, tag);
  };

  const handlePushCognateFamily = async (): Promise<void> => {
    if (!currentWord) return;
    let added = 0;
    for (const group of currentWord.relWords) {
      for (const entry of group.words) {
        const match = wordByLower.get(entry.word.toLowerCase());
        if (match && match.id !== currentWord.id && !progressMap[match.id]?.mastered) {
          await pushWordToStudy(match.id);
          added += 1;
        }
      }
    }
    if (added > 0) {
      showToast(`已将 ${added} 个同根词整族推入今日复习队列`, 'success');
    } else {
      showToast('当前词族暂无可额外加入的词条', 'info');
    }
  };

  // Keyboard-first flow
  useEffect(() => {
    if (microLoopTargets) return; // MicroLoopCheckpoint handles its own keys
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isEditableTarget(e.target)) return;
      const key = e.key.toLowerCase();

      if (e.key === '?' || (e.shiftKey && key === '/')) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        setShowShortcuts(false);
        setActiveCognate(null);
        return;
      }
      if (key === 'z' && (e.ctrlKey || e.metaKey || !e.altKey)) {
        e.preventDefault();
        void handleUndo();
        return;
      }
      if (!currentWord || isSessionComplete) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!revealed) {
          handleReveal();
        } else {
          void handleRate(3);
        }
        return;
      }
      if (!revealed && key === 'h') {
        e.preventDefault();
        handleStepHint();
        return;
      }
      if (revealed && (key === '1' || key === '2' || key === '3' || key === '4')) {
        e.preventDefault();
        void handleRate(Number(key) as ReviewRating);
        return;
      }
      if (key === 'r') {
        e.preventDefault();
        handleSpeakWord(currentWord.word, settings.accent, 'headword');
        return;
      }
      if (key === 'f' || key === 's') {
        e.preventDefault();
        void handleToggleStar();
        return;
      }
      if (key === 'm') {
        e.preventDefault();
        void handleToggleMaster();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    microLoopTargets,
    currentWord,
    isSessionComplete,
    revealed,
    handleReveal,
    handleStepHint,
    handleRate,
    handleUndo,
    handleSpeakWord,
    handleToggleStar,
    handleToggleMaster,
    settings.accent,
  ]);

  // Active 7-word reinforcement micro-loop overlay
  if (microLoopTargets) {
    return (
      <MicroLoopCheckpoint
        targetWords={microLoopTargets}
        corpus={words}
        soundEffects={settings.soundEffects}
        onComplete={(correct, total) => {
          setMicroLoopTargets(null);
          triggerCelebration(
            '巩固闭环完成！',
            `答对 ${correct}/${total} 题，记忆痕迹进一步加深`,
            'capsule',
          );
        }}
        onSkip={() => {
          setMicroLoopTargets(null);
          showToast('已跳过巩固关，继续推进主线队列', 'info');
        }}
      />
    );
  }

  const capsuleSize = Math.max(5, Math.min(10, settings.microCapsuleSize || 10));
  const capsuleIndex = Math.floor(cursor / capsuleSize);
  const capsuleStart = capsuleIndex * capsuleSize;
  const capsuleLength = Math.max(1, Math.min(capsuleSize, sessionQueue.length - capsuleStart));
  const posInCapsule = cursor - capsuleStart;

  const accuracyPct =
    sessionStats.reviewed > 0
      ? Math.round((sessionStats.correct / sessionStats.reviewed) * 100)
      : 100;

  const retrievability =
    currentProgress && currentProgress.reps > 0
      ? Math.round(fsrsEngine.getRetrievability(currentProgress) * 100)
      : null;

  const deckSelectorBar = (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-edge-subtle bg-surface p-2 shadow-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-1.5 px-2 text-xs font-medium text-ink-muted">
          <Layers className="h-3.5 w-3.5" />
          <span>词本</span>
        </div>
        {QUICK_DECK_OPTIONS.map((deck) => {
          const active = settings.activeDeck === deck.id;
          return (
            <button
              key={deck.id}
              type="button"
              onClick={() => void setActiveDeck(deck.id as DeckId)}
              className="rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all"
              style={
                active
                  ? { backgroundColor: 'var(--accent-primary)', color: 'var(--text-inverse)' }
                  : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
              }
            >
              {deck.label}
            </button>
          );
        })}
      </div>

      {/* Density & Micro-Loop toggles */}
      <div className="flex items-center gap-1.5 px-1">
        <button
          type="button"
          onClick={() =>
            void updateSettings({ cardDensity: settings.cardDensity === 'zen' ? 'deep' : 'zen' })
          }
          title="切换清爽 Zen / 深度学术视图"
          className="rounded-lg border border-edge-subtle bg-subtle px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-edge-strong hover:text-ink"
        >
          {settings.cardDensity === 'zen' ? '清爽 Zen' : '深度学术'}
        </button>
        <button
          type="button"
          onClick={() => void updateSettings({ microLoopEnabled: !settings.microLoopEnabled })}
          title="每 7 词触发 30 秒巩固闭环"
          className="rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors"
          style={
            settings.microLoopEnabled
              ? {
                  backgroundColor: 'var(--accent-emerald-soft)',
                  borderColor: 'var(--accent-emerald-border)',
                  color: 'var(--accent-emerald)',
                }
              : {
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }
          }
        >
          巩固闭环 {settings.microLoopEnabled ? 'ON' : 'OFF'}
        </button>
      </div>
    </div>
  );

  // Empty queue state
  if (isQueueEmpty) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        {deckSelectorBar}
        <div className="rounded-3xl p-8 text-center ky-card-elevated sm:p-12">
          <div
            className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl"
            style={{
              backgroundColor:
                deckWordsCount > 0 ? 'var(--accent-emerald-soft)' : 'var(--bg-subtle)',
              color: deckWordsCount > 0 ? 'var(--accent-emerald)' : 'var(--text-muted)',
            }}
          >
            {deckWordsCount > 0 ? (
              <CheckCircle2 className="h-8 w-8" />
            ) : (
              <BookOpen className="h-8 w-8" />
            )}
          </div>
          <h2 className="font-editorial text-2xl font-bold text-ink">
            {deckWordsCount > 0 ? '今日复习任务已全部清零' : '当前词本暂无待学词条'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
            {deckWordsCount > 0
              ? 'FSRS-6 算法已将今日所有到期与新词额度排程完毕。你可以顺手加练 5 词微回合，或切换听写拼写与磨耳朵听背。'
              : '可以在背词或词典中标星收藏重点词，或切换至「核心全库 / S级高频」继续今日学习。'}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {deckWordsCount > 0 && (
              <button
                type="button"
                onClick={() => handleStartExtraRound(5, 'icebreak')}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-ink-inverse transition-opacity hover:opacity-90"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <Sparkles className="h-4 w-4" />
                顺手再来 5 词
              </button>
            )}
            <button
              type="button"
              onClick={() => void setActiveDeck('all')}
              className="inline-flex items-center gap-2 rounded-xl border border-edge bg-surface px-5 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
            >
              切换核心全库
            </button>
            <button
              type="button"
              onClick={() => navigate('quiz')}
              className="inline-flex items-center gap-2 rounded-xl border border-edge bg-surface px-5 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
            >
              <Zap className="h-4 w-4" />
              语境闪电测
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Session completion summary
  if (isSessionComplete) {
    const elapsedMs = Date.now() - sessionStats.startedAt;
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        {deckSelectorBar}
        <div className="overflow-hidden rounded-3xl ky-card-elevated animate-pop-in">
          <div
            className="border-b border-edge-subtle px-8 py-9 text-center"
            style={{ background: 'linear-gradient(180deg, var(--accent-emerald-soft) 0%, transparent 100%)' }}
          >
            <div
              className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl shadow-sm"
              style={{ backgroundColor: 'var(--accent-emerald)', color: 'var(--text-inverse)' }}
            >
              <Award className="h-8 w-8" />
            </div>
            <h2 className="font-editorial text-3xl font-bold text-ink">
              {sessionTag === 'icebreak'
                ? '破冰微打卡达成！'
                : sessionTag === 'rescue'
                  ? '温和减负回合完成'
                  : sessionTag === 'extra'
                    ? '加练回合圆满收官'
                    : '本轮 FSRS 精背达成'}
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              {sessionTag === 'icebreak'
                ? '启动阻力已被打破！趁着手感温热，顺手再来 5 词或直接收工都超棒。'
                : '记忆曲线已同步至本地 IndexedDB，明天将在最优遗忘临界点再次唤醒。'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 p-6 sm:grid-cols-4 sm:p-8">
            <div className="rounded-2xl border border-edge-subtle bg-subtle p-4 text-center">
              <div className="font-mono-tech text-2xl font-bold text-ink">{sessionStats.reviewed}</div>
              <div className="mt-1 text-xs text-ink-muted">本轮评定词数</div>
            </div>
            <div className="rounded-2xl border border-edge-subtle bg-subtle p-4 text-center">
              <div
                className="font-mono-tech text-2xl font-bold"
                style={{ color: 'var(--accent-emerald)' }}
              >
                {accuracyPct}%
              </div>
              <div className="mt-1 text-xs text-ink-muted">回忆保持率</div>
            </div>
            <div className="rounded-2xl border border-edge-subtle bg-subtle p-4 text-center">
              <div className="font-mono-tech text-2xl font-bold text-ink">
                {formatDurationMs(elapsedMs)}
              </div>
              <div className="mt-1 text-xs text-ink-muted">专注用时</div>
            </div>
            <div className="rounded-2xl border border-edge-subtle bg-subtle p-4 text-center">
              <div
                className="font-mono-tech text-2xl font-bold"
                style={{ color: 'var(--accent-primary)' }}
              >
                {sessionStats.mastered}
              </div>
              <div className="mt-1 text-xs text-ink-muted">彻底斩词</div>
            </div>
          </div>

          {/* Cross-mode Missed-Words Reinforcement Loop */}
          {missedUniqueWords.length > 0 && (
            <div className="border-t border-edge-subtle px-6 py-5 sm:px-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold tracking-wider text-ink-muted uppercase">
                  本轮生疏词（重来 / 模糊 · {missedUniqueWords.length} 词）
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      for (const w of missedUniqueWords) {
                        await pushWordToStudy(w.id);
                      }
                      showToast(`已将 ${missedUniqueWords.length} 个生疏词推入复习并前往磨耳朵`, 'success');
                      navigate('radio');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-primary-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    推入复习并去磨耳朵
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('spelling')}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-amber-soft)',
                      color: 'var(--accent-amber)',
                    }}
                  >
                    <Keyboard className="h-3.5 w-3.5" />
                    去拼写强化一遍
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {missedUniqueWords.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => navigate('dictionary', { focusWordId: w.id })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-edge-subtle bg-surface px-3 py-1.5 text-xs transition-colors hover:border-edge-strong"
                  >
                    <span className="font-editorial font-bold text-ink">{w.word}</span>
                    <span className="max-w-[130px] truncate text-ink-muted">
                      {w.translations[0]?.cn}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 border-t border-edge-subtle bg-elevated px-6 py-5">
            <button
              type="button"
              onClick={() => handleStartExtraRound(5, 'icebreak')}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-ink-inverse transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <Sparkles className="h-4 w-4" />
              顺手再来 5 词
            </button>
            <button
              type="button"
              onClick={() => handleStartExtraRound(15, 'extra')}
              className="inline-flex items-center gap-2 rounded-xl border border-edge bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
            >
              加练 15 词
            </button>
            <button
              type="button"
              onClick={() => setQueueSeed((n) => n + 1)}
              className="inline-flex items-center gap-2 rounded-xl border border-edge bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
            >
              <RotateCcw className="h-4 w-4" />
              回到主队列
            </button>
            <button
              type="button"
              onClick={() => navigate('spelling')}
              className="inline-flex items-center gap-2 rounded-xl border border-edge bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
            >
              <Keyboard className="h-4 w-4" />
              轻填拼写
            </button>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="inline-flex items-center gap-2 rounded-xl border border-edge bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
            >
              返回总览
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentWord) return <div />;

  const tierStyle = getTierBadgeStyle(currentWord.examFreq);
  const statusStyle = getStatusLabel(currentProgress ?? undefined);
  const isDeep = settings.cardDensity === 'deep';
  const cognateList = currentWord.relWords.flatMap((g) => g.words.map((w) => ({ ...w, pos: g.pos })));
  const topSentence = currentWord.sentences[0] ?? null;
  const extraSentences = currentWord.sentences.slice(1, 4);

  const showCognates = isDeep || activeZenTab === 'cognates';
  const showPhrases = isDeep || activeZenTab === 'phrases';
  const showSynonyms = isDeep || activeZenTab === 'synonyms';
  const showExtraSentences = isDeep || activeZenTab === 'sentences';
  const showNote = isDeep || activeZenTab === 'note';

  return (
    <div className="mx-auto max-w-4xl space-y-3 pb-24 lg:pb-16">
      {/* Unified Sleek Study Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-edge-subtle bg-surface px-3 py-2 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Compact Deck Selector */}
          <label className="inline-flex items-center gap-1.5 rounded-xl bg-subtle px-2.5 py-1 text-xs text-ink-secondary">
            <Layers className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
            <select
              aria-label="选择学习词本"
              value={settings.activeDeck}
              onChange={(e) => void setActiveDeck(e.target.value as DeckId)}
              className="bg-transparent font-medium text-ink outline-none cursor-pointer"
            >
              {QUICK_DECK_OPTIONS.map((deck) => (
                <option key={deck.id} value={deck.id} style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}>
                  {deck.label}
                </option>
              ))}
            </select>
          </label>

          {/* Session Mode Tag */}
          {sessionTag === 'icebreak' && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
            >
              <Sparkles className="h-3 w-3" />
              破冰微回合 ({sessionQueue.length}词)
            </span>
          )}
          {sessionTag === 'rescue' && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              style={{ backgroundColor: 'var(--accent-amber-soft)', color: 'var(--accent-amber)' }}
            >
              <ShieldCheck className="h-3 w-3" />
              温和减负模式 · 暂停新词
            </span>
          )}

          {/* Tactile Capsule Dots */}
          <div className="flex items-center gap-1" aria-label={`本组进度 ${posInCapsule + 1}/${capsuleLength}`}>
            {Array.from({ length: capsuleLength }).map((_, idx) => {
              const done = idx < posInCapsule;
              const current = idx === posInCapsule;
              return (
                <span
                  key={idx}
                  className="h-2 rounded-full transition-all duration-300"
                  style={{
                    width: current ? '1.2rem' : '0.5rem',
                    backgroundColor: done
                      ? 'var(--accent-emerald)'
                      : current
                        ? 'var(--accent-primary)'
                        : 'var(--bg-muted)',
                  }}
                />
              );
            })}
          </div>
          <span className="font-mono-tech text-xs font-semibold text-ink">
            {cursor + 1} / {sessionQueue.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {/* Combo Flame Pill */}
          {combo >= 2 && (
            <span
              key={comboTick}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-tech text-[11px] font-bold animate-combo-pop"
              style={{
                backgroundColor:
                  combo >= 8 ? 'var(--accent-primary-soft)' : 'var(--accent-amber-soft)',
                color: combo >= 8 ? 'var(--accent-primary)' : 'var(--accent-amber)',
              }}
            >
              {combo >= 8 ? <Zap className="h-3 w-3" /> : <Flame className="h-3 w-3" />}
              {combo >= 8 ? `${combo}连心流` : `${combo}连胜`}
            </span>
          )}

          <button
            type="button"
            onClick={() =>
              void updateSettings({ cardDensity: settings.cardDensity === 'zen' ? 'deep' : 'zen' })
            }
            title="切换清爽 Zen / 深度学术视图"
            className="hidden rounded-lg border border-edge-subtle bg-subtle px-2 py-1 text-[11px] font-medium text-ink-secondary hover:border-edge-strong hover:text-ink sm:inline-flex"
          >
            {settings.cardDensity === 'zen' ? '清爽' : '深度'}
          </button>

          <button
            type="button"
            onClick={() => void updateSettings({ microLoopEnabled: !settings.microLoopEnabled })}
            title="每 7 词触发 30 秒巩固闭环"
            className="hidden rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors sm:inline-flex"
            style={
              settings.microLoopEnabled
                ? {
                    backgroundColor: 'var(--accent-emerald-soft)',
                    borderColor: 'var(--accent-emerald-border)',
                    color: 'var(--accent-emerald)',
                  }
                : {
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }
            }
          >
            闭环{settings.microLoopEnabled ? '开' : '关'}
          </button>

          <button
            type="button"
            onClick={() => void handleUndo()}
            disabled={undoStack.length === 0}
            title="撤销上一条评分 (Z)"
            className="inline-flex items-center gap-1 rounded-lg border border-edge-subtle bg-subtle px-2 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-3 w-3" />
            <span className="hidden sm:inline">撤销</span>
            {undoStack.length > 0 && (
              <span className="font-mono-tech text-[10px] opacity-75">({undoStack.length})</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowShortcuts((v) => !v)}
            title="快捷键说明 (?)"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-edge-subtle bg-subtle text-ink-muted transition-colors hover:border-edge-strong hover:text-ink"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Shortcut cheat-sheet popover */}
      {showShortcuts && (
        <div className="rounded-2xl border border-edge bg-elevated p-4 shadow-md animate-pop-in">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-ink-secondary uppercase">
              全键盘背词心流快捷键
            </span>
            <button
              type="button"
              onClick={() => setShowShortcuts(false)}
              className="rounded-lg p-1 text-ink-muted hover:bg-subtle hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">显示答案 / 认识</span>
              <span className="ky-kbd">Space</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">阶梯提示</span>
              <span className="ky-kbd">H</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">四档记忆评定</span>
              <span className="ky-kbd">1-4</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">重读发音</span>
              <span className="ky-kbd">R</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">撤销评分</span>
              <span className="ky-kbd">Z</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">标星收藏</span>
              <span className="ky-kbd">F</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">斩词掌握</span>
              <span className="ky-kbd">M</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-muted">快捷键提示</span>
              <span className="ky-kbd">?</span>
            </div>
          </div>
        </div>
      )}

      {/* Main Tactile Editorial Study Card */}
      <article
        key={currentWord.id}
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touchStartRef.current;
          touchStartRef.current = null;
          if (!start || !revealed) return;
          const t = e.changedTouches[0];
          if (!t) return;
          const dx = t.clientX - start.x;
          const dy = Math.abs(t.clientY - start.y);
          if (dy > 55) return;
          if (dx < -75) {
            void handleRate(1);
          } else if (dx > 75) {
            void handleRate(3);
          }
        }}
        className="overflow-hidden rounded-3xl ky-card-elevated animate-fade-up"
      >
        {/* Top Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge-subtle bg-elevated px-5 py-3 sm:px-7">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-md border px-2 py-0.5 font-mono-tech text-[11px] font-semibold"
              style={{
                backgroundColor: tierStyle.bg,
                color: tierStyle.color,
                borderColor: tierStyle.border,
              }}
            >
              {tierStyle.label}
            </span>
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-medium"
              style={{ backgroundColor: statusStyle.bg, color: statusStyle.color }}
            >
              {statusStyle.label}
            </span>
            <span className="font-mono-tech text-[11px] text-ink-muted">
              #{currentWord.rank}
            </span>
            {currentWord.polysemyTrap && (
              <span
                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--accent-crimson-soft)',
                  color: 'var(--accent-crimson)',
                  borderColor: 'var(--accent-crimson-border)',
                }}
              >
                <Flame className="h-3 w-3" />
                熟词僻义
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {currentWord.word.length >= 8 && (
              <button
                type="button"
                onClick={() => setSyllableAssist((v) => !v)}
                title="切换长难词音节中点拆读"
                className="inline-flex items-center rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors"
                style={
                  syllableAssist
                    ? {
                        backgroundColor: 'var(--accent-sky-soft)',
                        color: 'var(--accent-sky)',
                        borderColor: 'var(--accent-sky-border)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-muted)',
                        borderColor: 'var(--border-subtle)',
                      }
                }
              >
                音节
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleToggleStar()}
              title="标星收藏 (F)"
              aria-label="标星收藏"
              className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors"
              style={
                currentProgress?.starred
                  ? {
                      backgroundColor: 'var(--accent-amber-soft)',
                      color: 'var(--accent-amber)',
                      borderColor: 'var(--accent-amber-border)',
                    }
                  : {
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-muted)',
                      borderColor: 'var(--border-subtle)',
                    }
              }
            >
              <Star className={`h-3.5 w-3.5 ${currentProgress?.starred ? 'fill-current' : ''}`} />
              <span className="hidden sm:inline">{currentProgress?.starred ? '已收藏' : '收藏'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleMaster()}
              title="斩词 / 标记彻底掌握 (M)"
              className="inline-flex items-center gap-1 rounded-xl border border-edge-subtle bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
            >
              <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-emerald)' }} />
              <span className="hidden sm:inline">斩词</span>
            </button>
          </div>
        </div>

        {/* Headword Front Stage */}
        <div
          className={`px-6 text-center transition-all sm:px-10 ${
            revealed ? 'pb-5 pt-6' : 'py-11 sm:py-14'
          }`}
          style={
            !revealed
              ? {
                  backgroundImage:
                    'radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--accent-primary) 7%, transparent), transparent 62%)',
                }
              : undefined
          }
        >
          <div className="font-editorial text-4xl font-bold tracking-tight text-ink sm:text-6xl">
            {displayHeadword}
          </div>

          {/* UK / US IPA Phonetics */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {currentWord.ukphone && (
              <button
                type="button"
                onClick={() => handleSpeakWord(currentWord.word, 'uk', 'uk')}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono-tech text-xs transition-all hover:border-edge-strong"
                style={{
                  backgroundColor:
                    speakingTag === 'uk' ? 'var(--accent-primary-soft)' : 'var(--bg-subtle)',
                  borderColor:
                    speakingTag === 'uk' ? 'var(--accent-primary-border)' : 'var(--border-subtle)',
                  color: speakingTag === 'uk' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <Volume2 className="h-3.5 w-3.5" />
                英 /{currentWord.ukphone}/
              </button>
            )}
            {currentWord.usphone && (
              <button
                type="button"
                onClick={() => handleSpeakWord(currentWord.word, 'us', 'us')}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono-tech text-xs transition-all hover:border-edge-strong"
                style={{
                  backgroundColor:
                    speakingTag === 'us' || speakingTag === 'headword'
                      ? 'var(--accent-primary-soft)'
                      : 'var(--bg-subtle)',
                  borderColor:
                    speakingTag === 'us' || speakingTag === 'headword'
                      ? 'var(--accent-primary-border)'
                      : 'var(--border-subtle)',
                  color:
                    speakingTag === 'us' || speakingTag === 'headword'
                      ? 'var(--accent-primary)'
                      : 'var(--text-secondary)',
                }}
              >
                <Volume2 className="h-3.5 w-3.5" />
                美 /{currentWord.usphone}/
              </button>
            )}
          </div>

          {/* Polysemy teaser on front */}
          {currentWord.polysemyTrap && !revealed && (
            <div
              className="mx-auto mt-5 flex max-w-lg items-center justify-center gap-2 rounded-2xl border px-4 py-2 text-left text-xs font-medium sm:text-sm"
              style={{
                backgroundColor: 'var(--accent-crimson-soft)',
                borderColor: 'var(--accent-crimson-border)',
                color: 'var(--accent-crimson)',
              }}
            >
              <Flame className="h-4 w-4 shrink-0" />
              <span>
                熟词僻义预警：常见义多为「{currentWord.polysemyTrap.commonCn}」，你记得真题爱考哪个僻义吗？
              </span>
            </div>
          )}

          {/* Front Hint Ladder (H key) */}
          {!revealed && hintLevel >= 1 && (
            <div className="mx-auto mt-5 max-w-xl space-y-2.5 text-left">
              {topSentence && (
                <div className="rounded-2xl border border-edge bg-surface/95 px-4 py-3 animate-hint-reveal">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold tracking-wider text-ink-muted uppercase">
                      提示 1 · 英文语境（无中文）
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSpeakSentence(topSentence.en, 'hint-sent')}
                      aria-label="朗读提示例句"
                      title="朗读提示例句"
                      className="inline-flex items-center gap-1 rounded-lg bg-subtle px-2 py-0.5 text-[10px] font-medium text-ink-secondary transition-colors hover:text-ink"
                    >
                      <Volume2
                        className="h-3 w-3"
                        style={speakingTag === 'hint-sent' ? { color: 'var(--accent-primary)' } : undefined}
                      />
                      朗读
                    </button>
                  </div>
                  <p className="font-editorial text-sm leading-relaxed text-ink sm:text-[15px]">
                    <HighlightedSentence text={topSentence.en} targetWord={currentWord.word} />
                  </p>
                </div>
              )}

              {hintLevel >= 2 && (
                <div className="rounded-2xl border border-edge bg-surface/95 px-4 py-3 animate-hint-reveal">
                  <div className="mb-1.5 text-[10px] font-semibold tracking-wider text-ink-muted uppercase">
                    提示 2 · 构词拆解与助记线索
                  </div>
                  {morphology && morphology.parts.length > 0 && (
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      {morphology.parts.map((part, i) => (
                        <span
                          key={i}
                          className={
                            part.type === 'prefix'
                              ? 'ky-chip-prefix'
                              : part.type === 'root'
                                ? 'ky-chip-root'
                                : 'ky-chip-suffix'
                          }
                        >
                          <span className="font-mono-tech">{part.piece}</span>
                          <span className="font-normal opacity-85">{part.meaning}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                    {currentWord.translations[0]?.pos && (
                      <span className="rounded bg-subtle px-2 py-0.5 font-mono-tech italic">
                        {currentWord.translations[0].pos}
                      </span>
                    )}
                    {currentWord.remMethod ? (
                      <span>{currentWord.remMethod}</span>
                    ) : (
                      <span>结合上面的英文语境猜猜词义吧</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Front Action Row: Hint Ladder + Reveal */}
          {!revealed && (
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {hintLevel < 2 && (
                <button
                  type="button"
                  onClick={handleStepHint}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-edge bg-surface px-4 py-3 text-sm font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
                >
                  <Lightbulb className="h-4 w-4" style={{ color: 'var(--accent-amber)' }} />
                  {hintLevel === 0 ? '给点提示' : '再给构词提示'}
                  <span className="ky-kbd ml-0.5">H</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleReveal}
                className="inline-flex items-center gap-2.5 rounded-2xl px-7 py-3 text-sm font-semibold text-ink-inverse shadow-sm transition-transform active:scale-[0.98] hover:opacity-95"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <Eye className="h-4 w-4" />
                翻面查看释义
                <span className="ml-1 rounded border border-white/30 bg-white/15 px-1.5 py-0.5 font-mono-tech text-[11px]">
                  Space
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Revealed Editorial Back (Zen vs Deep) */}
        {revealed && (
          <div className="space-y-4 border-t border-edge-subtle bg-elevated px-5 py-5 animate-fade-up sm:px-7 sm:py-6">
            {/* 1. Meanings */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                  核心释义
                </h3>
                {retrievability !== null && currentProgress && (
                  <span className="font-mono-tech text-[11px] text-ink-muted">
                    稳定性 {currentProgress.stability.toFixed(1)}d · 难度 {currentProgress.difficulty.toFixed(1)} · 提取率 {retrievability}%
                  </span>
                )}
              </div>
              <div className="space-y-1.5">
                {currentWord.translations.map((tr, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-baseline gap-2 rounded-xl px-3.5 py-2"
                    style={
                      tr.isExamTrap
                        ? {
                            backgroundColor: 'var(--accent-crimson-soft)',
                            border: '1px solid var(--accent-crimson-border)',
                          }
                        : { backgroundColor: 'var(--bg-subtle)' }
                    }
                  >
                    <span className="min-w-[2.4rem] font-mono-tech text-xs font-semibold italic text-ink-muted">
                      {tr.pos}
                    </span>
                    <span className="flex-1 text-base font-medium leading-snug text-ink">
                      {tr.cn}
                    </span>
                    {tr.isExamTrap && (
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: 'var(--accent-crimson)',
                          color: 'var(--text-inverse)',
                        }}
                      >
                        熟词僻义
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* 2. Concise Polysemy Contrast */}
            {currentWord.polysemyTrap && (
              <section
                className="rounded-2xl border p-3.5"
                style={{
                  backgroundColor: 'var(--accent-crimson-soft)',
                  borderColor: 'var(--accent-crimson-border)',
                }}
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span
                    className="inline-flex items-center gap-1 font-bold"
                    style={{ color: 'var(--accent-crimson)' }}
                  >
                    <Flame className="h-3.5 w-3.5" />
                    僻义反差
                  </span>
                  <span className="text-ink-secondary">
                    常规义：<strong className="text-ink">{currentWord.polysemyTrap.commonCn}</strong>
                  </span>
                  <span className="text-ink-secondary">
                    考研考：
                    <strong style={{ color: 'var(--accent-crimson)' }}>
                      {currentWord.polysemyTrap.examCn}
                    </strong>
                  </span>
                </div>
                {currentWord.polysemyTrap.tip && (
                  <p className="mt-1.5 text-xs text-ink-secondary">{currentWord.polysemyTrap.tip}</p>
                )}
                {currentWord.polysemyTrap.sentenceEn && (
                  <div className="mt-2 flex items-start justify-between gap-2 rounded-xl bg-surface/80 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-editorial text-[13px] leading-snug text-ink">
                        <HighlightedSentence
                          text={currentWord.polysemyTrap.sentenceEn}
                          targetWord={currentWord.word}
                        />
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-secondary">
                        {currentWord.polysemyTrap.sentenceCn}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSpeakSentence(currentWord.polysemyTrap!.sentenceEn, 'poly-sent')}
                      aria-label="朗读熟词僻义例句"
                      className="shrink-0 rounded-lg border border-edge-subtle bg-subtle p-1 text-ink-secondary hover:text-ink"
                    >
                      <Volume2
                        className="h-3.5 w-3.5"
                        style={speakingTag === 'poly-sent' ? { color: 'var(--accent-crimson)' } : undefined}
                      />
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* 3. Top 1 Bilingual Sentence (Zen always keeps 1 crisp context sentence) */}
            {topSentence && (
              <section className="rounded-2xl border border-edge-subtle bg-surface p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-editorial text-[15px] leading-relaxed text-ink">
                    <HighlightedSentence text={topSentence.en} targetWord={currentWord.word} />
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSpeakSentence(topSentence.en, 'sent-0')}
                    aria-label="朗读例句"
                    className="shrink-0 rounded-lg border border-edge-subtle bg-subtle p-1.5 text-ink-secondary hover:text-ink"
                  >
                    <Volume2
                      className="h-3.5 w-3.5"
                      style={speakingTag === 'sent-0' ? { color: 'var(--accent-primary)' } : undefined}
                    />
                  </button>
                </div>
                <p className="mt-1 text-sm text-ink-secondary">{topSentence.cn}</p>
              </section>
            )}

            {/* 4. Visual Morphology Chips + remMethod */}
            {((morphology && morphology.parts.length > 0) || currentWord.remMethod) && (
              <section className="rounded-2xl border border-edge-subtle bg-surface p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Lightbulb className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-amber)' }} />
                  {morphology?.parts.map((part, i) => (
                    <span
                      key={i}
                      className={
                        part.type === 'prefix'
                          ? 'ky-chip-prefix'
                          : part.type === 'root'
                            ? 'ky-chip-root'
                            : 'ky-chip-suffix'
                      }
                    >
                      <span className="font-mono-tech">{part.piece}</span>
                      <span className="font-normal opacity-85">{part.meaning}</span>
                    </span>
                  ))}
                  {currentWord.remMethod && (
                    <span className="text-xs leading-relaxed text-ink-secondary">
                      {currentWord.remMethod}
                    </span>
                  )}
                </div>
              </section>
            )}

            {/* 5. Auto Confusable Alert Strip */}
            {confusableGroup && (
              <section
                className="rounded-2xl border px-4 py-3 text-xs"
                style={{
                  backgroundColor: 'var(--accent-amber-soft)',
                  borderColor: 'var(--accent-amber-border)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      className="inline-flex items-center gap-1 font-bold"
                      style={{ color: 'var(--accent-amber)' }}
                    >
                      <AlertCircle className="h-3.5 w-3.5" />
                      形近防踩坑：
                    </span>
                    <span className="font-medium text-ink">
                      {confusableGroup.items
                        .map((item) => `${item.word}(${item.cn.split(/[；;，,]/)[0]})`)
                        .join(' vs ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('lab', { labTab: 'confusable' })}
                    className="shrink-0 font-semibold underline-offset-2 hover:underline"
                    style={{ color: 'var(--accent-amber)' }}
                  >
                    辨析矩阵 →
                  </button>
                </div>
                {confusableGroup.distinctionTip && (
                  <p className="mt-1 text-ink-secondary">{confusableGroup.distinctionTip}</p>
                )}
              </section>
            )}

            {/* 6. Zen Mode Compact Accordion Pill Bar */}
            {!isDeep && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {cognateList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveZenTab((t) => (t === 'cognates' ? null : 'cognates'))}
                    className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors"
                    style={
                      activeZenTab === 'cognates'
                        ? {
                            backgroundColor: 'var(--accent-primary-soft)',
                            borderColor: 'var(--accent-primary-border)',
                            color: 'var(--accent-primary)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    同根词族 ({cognateList.length})
                    {activeZenTab === 'cognates' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </button>
                )}
                {currentWord.phrases.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveZenTab((t) => (t === 'phrases' ? null : 'phrases'))}
                    className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors"
                    style={
                      activeZenTab === 'phrases'
                        ? {
                            backgroundColor: 'var(--accent-primary-soft)',
                            borderColor: 'var(--accent-primary-border)',
                            color: 'var(--accent-primary)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    高频短语 ({currentWord.phrases.length})
                    {activeZenTab === 'phrases' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </button>
                )}
                {currentWord.synonyms.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveZenTab((t) => (t === 'synonyms' ? null : 'synonyms'))}
                    className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors"
                    style={
                      activeZenTab === 'synonyms'
                        ? {
                            backgroundColor: 'var(--accent-primary-soft)',
                            borderColor: 'var(--accent-primary-border)',
                            color: 'var(--accent-primary)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    近义词 ({currentWord.synonyms.length})
                    {activeZenTab === 'synonyms' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </button>
                )}
                {extraSentences.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveZenTab((t) => (t === 'sentences' ? null : 'sentences'))}
                    className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors"
                    style={
                      activeZenTab === 'sentences'
                        ? {
                            backgroundColor: 'var(--accent-primary-soft)',
                            borderColor: 'var(--accent-primary-border)',
                            color: 'var(--accent-primary)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    更多例句 ({extraSentences.length})
                    {activeZenTab === 'sentences' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveZenTab((t) => (t === 'note' ? null : 'note'))}
                  className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors"
                  style={
                    activeZenTab === 'note' || noteText.trim()
                      ? {
                          backgroundColor: 'var(--accent-primary-soft)',
                          borderColor: 'var(--accent-primary-border)',
                          color: 'var(--accent-primary)',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  <NotebookPen className="h-3 w-3" />
                  我的笔记{noteText.trim() ? ' •' : ''}
                </button>
              </div>
            )}

            {/* Secondary Panels */}
            {showCognates && cognateList.length > 0 && (
              <section className="rounded-2xl border border-edge-subtle bg-surface p-4 animate-hint-reveal">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold tracking-wider text-ink-muted uppercase">
                    同根词族谱（点击速查）
                  </h4>
                  <button
                    type="button"
                    onClick={() => void handlePushCognateFamily()}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-emerald-soft)',
                      color: 'var(--accent-emerald)',
                    }}
                  >
                    <Plus className="h-3 w-3" />
                    整族加入复习
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {cognateList.map((entry, idx) => {
                    const matched = wordByLower.get(entry.word.toLowerCase());
                    const isActive = activeCognate?.word === entry.word;
                    return (
                      <button
                        key={`${entry.pos}-${entry.word}-${idx}`}
                        type="button"
                        onClick={() =>
                          setActiveCognate(isActive ? null : { word: entry.word, cn: entry.cn, match: matched })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs transition-all"
                        style={
                          isActive
                            ? {
                                backgroundColor: 'var(--accent-primary-soft)',
                                borderColor: 'var(--accent-primary-border)',
                                color: 'var(--accent-primary)',
                              }
                            : {
                                backgroundColor: 'var(--bg-subtle)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }
                        }
                      >
                        <span className="font-mono-tech text-[10px] italic text-ink-muted">
                          {entry.pos}
                        </span>
                        <span className="font-editorial font-semibold">{entry.word}</span>
                        <span className="max-w-[110px] truncate text-ink-muted">{entry.cn}</span>
                      </button>
                    );
                  })}
                </div>
                {activeCognate && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge bg-elevated px-3.5 py-2 text-xs animate-pop-in">
                    <div>
                      <span className="font-editorial text-sm font-bold text-ink">
                        {activeCognate.word}
                      </span>
                      {activeCognate.match?.usphone && (
                        <span className="ml-2 font-mono-tech text-ink-muted">
                          /{activeCognate.match.usphone}/
                        </span>
                      )}
                      <span className="ml-2 text-ink-secondary">{activeCognate.cn}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSpeakWord(activeCognate.word, settings.accent, 'cognate')}
                        className="rounded-lg border border-edge-subtle bg-subtle px-2 py-1 text-ink-secondary hover:text-ink"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      {activeCognate.match && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate('dictionary', { focusWordId: activeCognate.match!.id })
                          }
                          className="rounded-lg px-2.5 py-1 font-medium"
                          style={{
                            backgroundColor: 'var(--accent-primary-soft)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          词典详情
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {showPhrases && currentWord.phrases.length > 0 && (
              <section className="rounded-2xl border border-edge-subtle bg-surface p-4 animate-hint-reveal">
                <h4 className="mb-2 text-xs font-semibold tracking-wider text-ink-muted uppercase">
                  高频搭配短语
                </h4>
                <ul className="space-y-1.5 text-xs">
                  {currentWord.phrases.slice(0, 6).map((ph, idx) => (
                    <li key={idx} className="flex items-baseline justify-between gap-3">
                      <span className="font-editorial text-sm font-medium text-ink">{ph.en}</span>
                      <span className="text-right text-ink-secondary">{ph.cn}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {showSynonyms && currentWord.synonyms.length > 0 && (
              <section className="rounded-2xl border border-edge-subtle bg-surface p-4 animate-hint-reveal">
                <h4 className="mb-2 text-xs font-semibold tracking-wider text-ink-muted uppercase">
                  近义词辨析组
                </h4>
                <div className="space-y-2 text-xs">
                  {currentWord.synonyms.slice(0, 3).map((syn, idx) => (
                    <div key={idx}>
                      <div className="text-ink-muted">
                        <span className="mr-1 font-mono-tech italic">{syn.pos}</span>
                        {syn.cn}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {syn.words.slice(0, 6).map((sw) => (
                          <span
                            key={sw}
                            className="rounded-md bg-subtle px-2 py-0.5 font-mono-tech text-[11px] text-ink-secondary"
                          >
                            {sw}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {showExtraSentences && extraSentences.length > 0 && (
              <section className="space-y-2 animate-hint-reveal">
                {extraSentences.map((sent, idx) => (
                  <div key={idx} className="rounded-2xl border border-edge-subtle bg-surface p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-editorial text-sm leading-relaxed text-ink">
                        <HighlightedSentence text={sent.en} targetWord={currentWord.word} />
                      </p>
                      <button
                        type="button"
                        onClick={() => handleSpeakSentence(sent.en, `sent-ex-${idx}`)}
                        className="shrink-0 rounded-lg border border-edge-subtle bg-subtle p-1.5 text-ink-secondary"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">{sent.cn}</p>
                  </div>
                ))}
              </section>
            )}

            {showNote && (
              <section className="rounded-2xl border border-edge-subtle bg-surface p-4 animate-hint-reveal">
                <div className="mb-2 flex items-center justify-between">
                  <label
                    htmlFor={`note-${currentWord.id}`}
                    className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary"
                  >
                    <NotebookPen className="h-3.5 w-3.5" />
                    我的助记笔记（自动保存）
                  </label>
                  {noteSavedAt && (
                    <span className="text-[11px]" style={{ color: 'var(--accent-emerald)' }}>
                      已保存
                    </span>
                  )}
                </div>
                <textarea
                  id={`note-${currentWord.id}`}
                  rows={2}
                  value={noteText}
                  onChange={(e) => handleNoteChange(e.target.value)}
                  onBlur={handleNoteBlur}
                  placeholder="记下你的联想口诀、易混词提醒或真题年份语境…"
                  className="w-full resize-none rounded-xl border border-edge-subtle bg-subtle px-3 py-2 text-xs leading-relaxed text-ink placeholder:text-ink-muted focus:border-edge-strong focus:outline-none"
                />
              </section>
            )}
          </div>
        )}
      </article>

      {/* Sleek Floating FSRS 4-Button Rating Dock */}
      {revealed && ratingPreviews && (
        <div
          className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 rounded-2xl border border-edge-subtle p-2 shadow-xl backdrop-blur-xl animate-fade-up lg:bottom-4"
          style={{
            backgroundColor: 'var(--bg-glass)',
            boxShadow: '0 12px 32px -12px rgba(28, 25, 23, 0.18)',
          }}
        >
          <div className="mb-1.5 flex items-center justify-between px-1.5 text-[11px] text-ink-muted">
            <span>按回忆清晰度选择，FSRS-6 智能安排下次复习</span>
            <span className="lg:hidden">左滑忘了 · 右滑认识</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {([1, 2, 3, 4] as const).map((rating) => {
              const preview = ratingPreviews[rating];
              const style = RATING_STYLES[rating];
              const timingText =
                rating === 1 ? '本轮重背' : `${preview.intervalLabel}后`;
              return (
                <button
                  key={rating}
                  type="button"
                  onClick={() => void handleRate(rating)}
                  className="group relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-edge-subtle bg-surface px-2 py-2.5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
                >
                  <span
                    className="hidden sm:inline-flex absolute right-1.5 top-1.5 h-4 min-w-[16px] items-center justify-center rounded bg-subtle px-1 font-mono-tech text-[9px] font-semibold text-ink-muted group-hover:text-ink"
                  >
                    {preview.shortcut}
                  </span>
                  <span
                    className="text-sm font-bold tracking-tight"
                    style={{ color: style.accent }}
                  >
                    {preview.label}
                  </span>
                  <span className="mt-0.5 font-mono-tech text-[11px] text-ink-muted">
                    {timingText}
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[3px] transition-all duration-150 group-hover:h-[4px]"
                    style={{ backgroundColor: style.accent }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
