import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Eye,
  Flame,
  Headphones,
  Keyboard,
  Layers,
  RotateCcw,
  SkipForward,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { splitSyllables } from '@/engine/morphologyHelper';
import { useAppStore } from '@/stores/useAppStore';
import type { DeckId, VocabWord } from '@/types';
import { pickClozeLetterIndices } from '../study/MicroLoopCheckpoint';
import {
  QUICK_DECK_OPTIONS,
  getTierBadgeStyle,
  isEditableTarget,
  shuffleArray,
  summarizeMeanings,
} from '../study/studyHelpers';

type SpellingMode = 'cloze' | 'meaning' | 'dictation' | 'hint';

const MODE_OPTIONS: readonly {
  id: SpellingMode;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'cloze', label: '半遮挡轻填', desc: '仅遮挡 ~40% 字母，低阻力建立拼写记忆', icon: Sparkles },
  { id: 'meaning', label: '看义拼写', desc: '展示释义与音标，完整盲打单词', icon: Keyboard },
  { id: 'dictation', label: '纯听写盲打', desc: '隐藏中文释义，靠耳朵听写', icon: Headphones },
  { id: 'hint', label: '首字母提示', desc: '保留首尾字母，平滑过渡盲打', icon: Eye },
] as const;

const BATCH_OPTIONS = [15, 30, 50] as const;

const ENCOURAGE_MESSAGES = [
  '手感顺滑，继续保持！',
  '肌肉记忆正在成型',
  '精准一击，节奏很稳',
  '这波拼写太丝滑了',
] as const;

interface MissedEntry {
  word: VocabWord;
  typos: number;
  skipped: boolean;
}

export const SpellingTrainer: React.FC = () => {
  const settings = useAppStore((s) => s.settings);
  const progressMap = useAppStore((s) => s.progressMap);
  const wordById = useAppStore((s) => s.wordById);
  const setActiveDeck = useAppStore((s) => s.setActiveDeck);
  const recordReview = useAppStore((s) => s.recordReview);
  const getDeckWords = useAppStore((s) => s.getDeckWords);
  const navigate = useAppStore((s) => s.navigate);

  const [mode, setMode] = useState<SpellingMode>('cloze');
  const [batchSize, setBatchSize] = useState<number>(15);
  const [resetOnTypo, setResetOnTypo] = useState(false);

  const [wordIds, setWordIds] = useState<string[]>([]);
  const [cursor, setCursor] = useState(0);
  const [seed, setSeed] = useState(0);

  const [typed, setTyped] = useState('');
  const [wrongFlash, setWrongFlash] = useState(false);
  const [shakeTick, setShakeTick] = useState(0);
  const [wordDone, setWordDone] = useState(false);
  const [wordSkipped, setWordSkipped] = useState(false);
  const [currentTypos, setCurrentTypos] = useState(0);
  const [recordedCurrent, setRecordedCurrent] = useState(false);

  const [combo, setCombo] = useState(0);
  const [showSyllableHint, setShowSyllableHint] = useState(false);
  const [comboTick, setComboTick] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [totalKeystrokes, setTotalKeystrokes] = useState(0);
  const [correctKeystrokes, setCorrectKeystrokes] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [missedList, setMissedList] = useState<MissedEntry[]>([]);
  const [sessionStartedAt, setSessionStartedAt] = useState(() => Date.now());
  const wordStartedAtRef = useRef<number>(Date.now());

  const hiddenInputRef = useRef<HTMLInputElement | null>(null);
  const wrongFlashTimer = useRef<number | null>(null);

  useEffect(() => {
    const pool = getDeckWords(settings.activeDeck);
    const prioritized = pool
      .filter((w) => w.word.length >= 2 && /^[a-zA-Z-]+$/.test(w.word))
      .sort((a, b) => {
        const pa = progressMap[a.id];
        const pb = progressMap[b.id];
        const scoreA = (pa?.leech ? -2 : 0) + (pa?.mastered ? 2 : 0) + (pa ? 0 : -1);
        const scoreB = (pb?.leech ? -2 : 0) + (pb?.mastered ? 2 : 0) + (pb ? 0 : -1);
        if (scoreA !== scoreB) return scoreA - scoreB;
        return a.rank - b.rank;
      });
    const candidate = prioritized.slice(0, Math.min(prioritized.length, batchSize * 3));
    const chosen = shuffleArray(candidate).slice(0, batchSize).map((w) => w.id);
    setWordIds(chosen);
    setCursor(0);
    setTyped('');
    setWordDone(false);
    setWordSkipped(false);
    setCurrentTypos(0);
    setRecordedCurrent(false);
    setShowSyllableHint(false);
    setCombo(0);
    setMaxCombo(0);
    setTotalKeystrokes(0);
    setCorrectKeystrokes(0);
    setCompletedCount(0);
    setMissedList([]);
    setSessionStartedAt(Date.now());
    wordStartedAtRef.current = Date.now();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.activeDeck, batchSize, seed]);

  const currentWordId = wordIds[cursor] ?? null;
  const currentWord: VocabWord | null = currentWordId ? wordById[currentWordId] ?? null : null;
  const target = currentWord?.word ?? '';
  const isSessionComplete = wordIds.length > 0 && cursor >= wordIds.length;

  // Deterministic cloze indices for 半遮挡轻填 mode
  const clozeIndices = useMemo(
    () => (currentWord && mode === 'cloze' ? pickClozeLetterIndices(currentWord.word, 0.4) : []),
    [currentWord, mode],
  );

  const currentSyllables = useMemo(
    () => (currentWord && currentWord.word.length >= 8 ? splitSyllables(currentWord.word) : []),
    [currentWord],
  );

  // What string the user actually needs to type for the current word & mode
  const requiredSequence = useMemo(() => {
    if (!currentWord) return '';
    if (mode === 'cloze') {
      return clozeIndices.map((idx) => currentWord.word[idx]).join('');
    }
    return currentWord.word;
  }, [currentWord, mode, clozeIndices]);

  const focusInput = useCallback(() => {
    hiddenInputRef.current?.focus({ preventScroll: true });
  }, []);

  const speakCurrent = useCallback(
    (accent = settings.accent) => {
      if (!currentWord) return;
      void audioEngine.speakWord(currentWord.word, { accent, rate: settings.audioSpeed });
    },
    [currentWord, settings.accent, settings.audioSpeed],
  );

  // Reset typing buffer when moving to a new word or toggling mode
  useEffect(() => {
    if (!currentWord || isSessionComplete) return;
    wordStartedAtRef.current = Date.now();
    setTyped('');
    setWordDone(false);
    setWordSkipped(false);
    setCurrentTypos(0);
    setRecordedCurrent(false);
    setShowSyllableHint(false);
    if (settings.autoPronounce || mode === 'dictation') {
      void audioEngine.speakWord(currentWord.word, {
        accent: settings.accent,
        rate: settings.audioSpeed,
      });
    }
    focusInput();
  }, [currentWord?.id, isSessionComplete, mode, settings.autoPronounce, settings.accent, settings.audioSpeed, focusInput]);

  useEffect(() => {
    return () => {
      if (wrongFlashTimer.current) window.clearTimeout(wrongFlashTimer.current);
    };
  }, []);

  const handleNextWord = useCallback(() => {
    if (wordIds.length === 0) return;
    setCursor((c) => {
      const next = c + 1;
      if (next >= wordIds.length) {
        audioEngine.playEffect('complete', settings.soundEffects);
      }
      return next;
    });
  }, [wordIds.length, settings.soundEffects]);

  const finalizeWord = useCallback(
    async (skipped: boolean, typos: number) => {
      if (!currentWord || recordedCurrent) return;
      setRecordedCurrent(true);
      setWordDone(true);
      setWordSkipped(skipped);
      setTyped(requiredSequence);

      const elapsedMs = Math.max(0, Date.now() - wordStartedAtRef.current);
      const hadError = skipped || typos > 0;
      await recordReview(currentWord.id, hadError ? 1 : 3, 'spelling', elapsedMs);

      if (hadError) {
        setMissedList((prev) => [...prev, { word: currentWord, typos, skipped }]);
        setCombo(0);
      } else {
        setCompletedCount((c) => c + 1);
        setCombo((prev) => {
          const next = prev + 1;
          setMaxCombo((m) => Math.max(m, next));
          setComboTick((t) => t + 1);
          return next;
        });
      }
      if (!skipped) {
        audioEngine.playEffect('correct', settings.soundEffects);
      }
    },
    [currentWord, recordedCurrent, requiredSequence, recordReview, settings.soundEffects],
  );

  const handleSkipWord = useCallback(() => {
    if (!currentWord || wordDone) return;
    audioEngine.playEffect('wrong', settings.soundEffects);
    void finalizeWord(true, currentTypos);
  }, [currentWord, wordDone, currentTypos, finalizeWord, settings.soundEffects]);

  const processChar = useCallback(
    (char: string) => {
      if (!currentWord || wordDone || isSessionComplete) return;
      if (!/^[a-zA-Z-]$/.test(char)) return;

      const idx = typed.length;
      if (idx >= requiredSequence.length) return;
      const expected = requiredSequence[idx];

      setTotalKeystrokes((n) => n + 1);
      if (char.toLowerCase() === expected.toLowerCase()) {
        const nextTyped = typed + expected;
        setCorrectKeystrokes((n) => n + 1);
        setTyped(nextTyped);
        setWrongFlash(false);

        if (nextTyped.length === requiredSequence.length) {
          void finalizeWord(false, currentTypos);
        } else {
          audioEngine.playEffect('tick', settings.soundEffects);
        }
      } else {
        setCurrentTypos((t) => t + 1);
        setCombo(0);
        setWrongFlash(true);
        setShakeTick((s) => s + 1);
        audioEngine.playEffect('wrong', settings.soundEffects);

        if (wrongFlashTimer.current) window.clearTimeout(wrongFlashTimer.current);
        wrongFlashTimer.current = window.setTimeout(() => setWrongFlash(false), 420);

        if (resetOnTypo) {
          setTyped('');
        }
      }
    },
    [
      currentWord,
      wordDone,
      isSessionComplete,
      typed,
      requiredSequence,
      currentTypos,
      finalizeWord,
      resetOnTypo,
      settings.soundEffects,
    ],
  );

  const handleBackspace = useCallback(() => {
    if (wordDone) return;
    setTyped((prev) => prev.slice(0, -1));
    setWrongFlash(false);
  }, [wordDone]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target) && e.target !== hiddenInputRef.current) return;
      if (!currentWord || isSessionComplete) return;

      if (e.key === 'Tab') {
        e.preventDefault();
        speakCurrent();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (wordDone) {
          handleNextWord();
        } else if (typed.length === 0) {
          speakCurrent();
        }
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        if (wordDone) {
          handleNextWord();
        } else {
          speakCurrent();
        }
        return;
      }
      if (e.key.length === 1 && /^[a-zA-Z-]$/.test(e.key)) {
        e.preventDefault();
        processChar(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentWord, isSessionComplete, wordDone, typed.length, speakCurrent, handleNextWord, handleBackspace, processChar]);

  const handleRetryMissed = (): void => {
    if (missedList.length === 0) return;
    setWordIds(missedList.map((m) => m.word.id));
    setCursor(0);
    setMissedList([]);
    setCompletedCount(0);
    setCombo(0);
    setMaxCombo(0);
    setTotalKeystrokes(0);
    setCorrectKeystrokes(0);
    setSessionStartedAt(Date.now());
  };

  const elapsedMinutes = Math.max(0.1, (Date.now() - sessionStartedAt) / 60_000);
  const wpm = Math.round(correctKeystrokes / 5 / elapsedMinutes);
  const accuracy =
    totalKeystrokes > 0 ? Math.round((correctKeystrokes / totalKeystrokes) * 100) : 100;
  const progressPct =
    wordIds.length > 0 ? Math.min(100, Math.round((cursor / wordIds.length) * 100)) : 0;

  const renderControlsBar = (
    <div className="space-y-3">
      {/* Deck selector */}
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

        <div className="flex items-center gap-1 px-1">
          {BATCH_OPTIONS.map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => setBatchSize(size)}
              className="rounded-lg px-2 py-1 font-mono-tech text-[11px] font-semibold transition-colors"
              style={
                batchSize === size
                  ? { backgroundColor: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              {size}词
            </button>
          ))}
        </div>
      </div>

      {/* Mode tabs + reset-on-typo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-edge-subtle bg-surface p-1">
          {MODE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                title={opt.desc}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-primary-soft)',
                        color: 'var(--accent-primary)',
                        boxShadow: 'inset 0 0 0 1px var(--accent-primary-border)',
                      }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-edge-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary">
          <input
            type="checkbox"
            checked={resetOnTypo}
            onChange={(e) => setResetOnTypo(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-[var(--accent-primary)]"
          />
          <span>错即重打</span>
        </label>
      </div>
    </div>
  );

  if (wordIds.length === 0) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        {renderControlsBar}
        <div className="rounded-3xl p-10 text-center ky-card-elevated">
          <Keyboard className="mx-auto mb-3 h-10 w-10 text-ink-muted" />
          <h2 className="font-editorial text-xl font-bold text-ink">当前词本暂无可听写词汇</h2>
          <p className="mt-2 text-sm text-ink-muted">请切换至「核心全库」或「S级高频」开始拼写训练。</p>
          <button
            type="button"
            onClick={() => void setActiveDeck('all')}
            className="mt-5 rounded-xl px-5 py-2.5 text-sm font-semibold text-ink-inverse"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            切换核心全库
          </button>
        </div>
      </div>
    );
  }

  if (isSessionComplete) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        {renderControlsBar}
        <div className="overflow-hidden rounded-3xl ky-card-elevated animate-pop-in">
          <div
            className="border-b border-edge-subtle px-8 py-8 text-center"
            style={{ background: 'linear-gradient(180deg, var(--accent-primary-soft) 0%, transparent 100%)' }}
          >
            <div
              className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <Award className="h-7 w-7" />
            </div>
            <h2 className="font-editorial text-2xl font-bold text-ink">听写拼写回合完成</h2>
            <p className="mt-1.5 text-sm text-ink-muted">
              拼写出错的词条已自动同步至 FSRS 复习池，帮你攻克肌肉记忆盲区。
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 p-6 sm:grid-cols-4">
            <div className="rounded-2xl bg-subtle p-4 text-center">
              <div className="font-mono-tech text-2xl font-bold text-ink">{wpm}</div>
              <div className="mt-1 text-xs text-ink-muted">平均 WPM</div>
            </div>
            <div className="rounded-2xl bg-subtle p-4 text-center">
              <div
                className="font-mono-tech text-2xl font-bold"
                style={{ color: 'var(--accent-emerald)' }}
              >
                {accuracy}%
              </div>
              <div className="mt-1 text-xs text-ink-muted">击键准确率</div>
            </div>
            <div className="rounded-2xl bg-subtle p-4 text-center">
              <div
                className="font-mono-tech text-2xl font-bold"
                style={{ color: 'var(--accent-amber)' }}
              >
                {maxCombo}
              </div>
              <div className="mt-1 text-xs text-ink-muted">最高连对</div>
            </div>
            <div className="rounded-2xl bg-subtle p-4 text-center">
              <div className="font-mono-tech text-2xl font-bold text-ink">
                {completedCount}/{wordIds.length}
              </div>
              <div className="mt-1 text-xs text-ink-muted">零错一次过</div>
            </div>
          </div>

          {missedList.length > 0 && (
            <div className="border-t border-edge-subtle px-6 py-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-wider text-ink-muted uppercase">
                  本轮需巩固拼写 ({missedList.length})
                </h3>
                <button
                  type="button"
                  onClick={handleRetryMissed}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-crimson-soft)',
                    color: 'var(--accent-crimson)',
                  }}
                >
                  <RotateCcw className="h-3 w-3" />
                  专练错词
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {missedList.map((entry) => (
                  <div
                    key={entry.word.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-edge-subtle bg-surface px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <span className="font-editorial text-sm font-bold text-ink">
                        {entry.word.word}
                      </span>
                      <p className="truncate text-xs text-ink-muted">
                        {summarizeMeanings(entry.word, 1)}
                      </p>
                    </div>
                    <span
                      className="shrink-0 rounded-md px-2 py-0.5 font-mono-tech text-[10px] font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-crimson-soft)',
                        color: 'var(--accent-crimson)',
                      }}
                    >
                      {entry.skipped ? '跳过' : `错 ${entry.typos} 次`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 border-t border-edge-subtle bg-elevated px-6 py-5">
            <button
              type="button"
              onClick={() => setSeed((n) => n + 1)}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-ink-inverse"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <RotateCcw className="h-4 w-4" />
              再来一组
            </button>
            <button
              type="button"
              onClick={() => navigate('study')}
              className="inline-flex items-center gap-2 rounded-xl border border-edge bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
            >
              转入 FSRS 精背
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentWord) return <div />;
  const tierStyle = getTierBadgeStyle(currentWord.examFreq);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {renderControlsBar}

      {/* Live Telemetry Bar */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-edge-subtle bg-surface px-4 py-2.5">
          <div className="text-[11px] text-ink-muted">进度</div>
          <div className="mt-0.5 flex items-baseline gap-1.5 font-mono-tech text-lg font-bold text-ink">
            <span>
              {cursor + 1}/{wordIds.length}
            </span>
            <span className="text-[11px] font-normal text-ink-muted">{progressPct}%</span>
          </div>
        </div>
        <div className="rounded-2xl border border-edge-subtle bg-surface px-4 py-2.5">
          <div className="text-[11px] text-ink-muted">实时速度</div>
          <div className="mt-0.5 font-mono-tech text-lg font-bold text-ink">
            {wpm} <span className="text-[11px] font-normal text-ink-muted">WPM</span>
          </div>
        </div>
        <div className="rounded-2xl border border-edge-subtle bg-surface px-4 py-2.5">
          <div className="text-[11px] text-ink-muted">击键准确率</div>
          <div
            className="mt-0.5 font-mono-tech text-lg font-bold"
            style={{ color: accuracy >= 90 ? 'var(--accent-emerald)' : 'var(--accent-amber)' }}
          >
            {accuracy}%
          </div>
        </div>
        <div className="rounded-2xl border border-edge-subtle bg-surface px-4 py-2.5">
          <div className="text-[11px] text-ink-muted">连对热度</div>
          <div
            key={comboTick}
            className={`mt-0.5 flex items-center gap-1 font-mono-tech text-lg font-bold ${
              combo >= 2 ? 'animate-combo-pop' : ''
            }`}
            style={{ color: combo >= 2 ? 'var(--accent-primary)' : 'var(--text-primary)' }}
          >
            {combo >= 2 && <Flame className="h-4 w-4" />}
            <span>{combo >= 2 ? `连对 ${combo} 词` : combo}</span>
          </div>
        </div>
      </div>

      {/* Tactile Typing Stage */}
      <div
        onClick={focusInput}
        className="relative cursor-text overflow-hidden rounded-3xl ky-card-elevated"
      >
        <div className="h-1 w-full bg-subtle">
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent-primary)' }}
          />
        </div>

        <input
          ref={hiddenInputRef}
          type="text"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          aria-label="拼写输入框"
          className="pointer-events-none absolute opacity-0"
          value=""
          onChange={(e) => {
            const val = e.target.value;
            if (val) processChar(val[val.length - 1]);
          }}
        />

        <div className="px-6 py-10 text-center sm:px-10 sm:py-14 ky-paper-dots">
          <div className="mb-6 flex flex-wrap items-center justify-center gap-2">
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
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                speakCurrent('uk');
              }}
              className="inline-flex items-center gap-1 rounded-full border border-edge-subtle bg-surface px-3 py-1 font-mono-tech text-xs text-ink-secondary hover:border-edge-strong"
            >
              <Volume2 className="h-3.5 w-3.5" />
              英 {mode === 'dictation' && !wordDone ? '' : `/${currentWord.ukphone}/`}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                speakCurrent('us');
              }}
              className="inline-flex items-center gap-1 rounded-full border border-edge-subtle bg-surface px-3 py-1 font-mono-tech text-xs text-ink-secondary hover:border-edge-strong"
            >
              <Volume2 className="h-3.5 w-3.5" />
              美 {mode === 'dictation' && !wordDone ? '' : `/${currentWord.usphone}/`}
            </button>
          </div>

          {mode === 'dictation' && !wordDone ? (
            <div className="mb-8 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakCurrent();
                }}
                className="inline-flex items-center gap-2 rounded-2xl border border-edge bg-surface px-5 py-2.5 text-sm font-medium text-ink shadow-xs hover:border-edge-strong"
              >
                <Headphones className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                点击重听发音（或按 Space / Tab）
              </button>
              <span className="text-xs text-ink-muted">纯听写盲打模式 · 完成后显示完整释义</span>
            </div>
          ) : (
            <div className="mx-auto mb-8 max-w-xl space-y-1">
              {currentWord.translations.slice(0, 3).map((tr, idx) => (
                <div key={idx} className="text-base font-medium text-ink sm:text-lg">
                  <span className="mr-2 font-mono-tech text-xs italic text-ink-muted">{tr.pos}</span>
                  <span>{tr.cn}</span>
                </div>
              ))}
              {mode === 'cloze' && !wordDone && (
                <p className="pt-1 text-xs text-ink-muted">
                  半遮挡轻填 · 只需敲入 {requiredSequence.length} 个空缺字母
                </p>
              )}
              {currentSyllables.length > 1 && !wordDone && (
                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowSyllableHint((v) => !v);
                    }}
                    className="rounded-full border border-edge-subtle bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-muted hover:border-edge-strong hover:text-ink"
                  >
                    {showSyllableHint
                      ? `音节节奏：${currentSyllables.map((s) => `${s.length}字母`).join(' · ')}`
                      : `长词减负 · 查看 ${currentSyllables.length} 音节提示`}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Letter Slots */}
          <div
            key={shakeTick}
            className={`mx-auto flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5 ${
              shakeTick > 0 && wrongFlash ? 'animate-shake' : ''
            }`}
          >
            {target.split('').map((ch, idx) => {
              if (mode === 'cloze') {
                const blankPos = clozeIndices.indexOf(idx);
                const isBlank = blankPos !== -1;
                const isFilled = isBlank && blankPos < typed.length;
                const isActive = isBlank && blankPos === typed.length && !wordDone;

                return (
                  <span
                    key={idx}
                    className="inline-flex h-12 w-9 items-center justify-center rounded-xl border-b-[3px] font-mono-tech text-2xl font-bold transition-all sm:h-16 sm:w-12 sm:text-4xl"
                    style={
                      !isBlank
                        ? {
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'transparent',
                            color: 'var(--text-secondary)',
                          }
                        : isActive && wrongFlash
                          ? {
                              backgroundColor: 'var(--accent-crimson-soft)',
                              borderColor: 'var(--accent-crimson)',
                              color: 'var(--accent-crimson)',
                            }
                          : isFilled
                            ? {
                                backgroundColor: wordSkipped
                                  ? 'var(--accent-amber-soft)'
                                  : 'var(--accent-emerald-soft)',
                                borderColor: wordSkipped
                                  ? 'var(--accent-amber)'
                                  : 'var(--accent-emerald)',
                                color: wordSkipped ? 'var(--accent-amber)' : 'var(--accent-emerald)',
                              }
                            : isActive
                              ? {
                                  backgroundColor: 'var(--accent-primary-soft)',
                                  borderColor: 'var(--accent-primary)',
                                  color: 'var(--text-primary)',
                                }
                              : {
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-default)',
                                  color: 'transparent',
                                }
                    }
                  >
                    {!isBlank || isFilled || wordDone ? ch : '\u00A0'}
                  </span>
                );
              }

              const isTyped = idx < typed.length;
              const isActive = idx === typed.length && !wordDone;
              const showHintChar =
                mode === 'hint' && (idx === 0 || (target.length > 4 && idx === target.length - 1));
              const displayChar = isTyped
                ? typed[idx]
                : wordDone
                  ? ch
                  : showHintChar
                    ? ch
                    : '\u00A0';

              return (
                <span
                  key={idx}
                  className="inline-flex h-12 w-9 items-center justify-center rounded-xl border-b-[3px] font-mono-tech text-2xl font-bold transition-all sm:h-16 sm:w-12 sm:text-4xl"
                  style={
                    isActive && wrongFlash
                      ? {
                          backgroundColor: 'var(--accent-crimson-soft)',
                          borderColor: 'var(--accent-crimson)',
                          color: 'var(--accent-crimson)',
                        }
                      : isTyped
                        ? {
                            backgroundColor: wordSkipped
                              ? 'var(--accent-amber-soft)'
                              : 'var(--accent-emerald-soft)',
                            borderColor: wordSkipped
                              ? 'var(--accent-amber)'
                              : 'var(--accent-emerald)',
                            color: wordSkipped ? 'var(--accent-amber)' : 'var(--accent-emerald)',
                          }
                        : isActive
                          ? {
                              backgroundColor: 'var(--accent-primary-soft)',
                              borderColor: 'var(--accent-primary)',
                              color: 'var(--text-primary)',
                            }
                          : {
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-default)',
                              color: showHintChar ? 'var(--text-muted)' : 'transparent',
                            }
                  }
                >
                  {displayChar}
                </span>
              );
            })}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {!wordDone ? (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSkipWord();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-4 py-2 text-xs font-medium text-ink-secondary hover:border-edge-strong hover:text-ink"
                >
                  <Eye className="h-3.5 w-3.5" />
                  不会拼，查看答案
                </button>
                <span className="hidden items-center gap-1.5 text-xs text-ink-muted sm:inline-flex">
                  <span className="ky-kbd">Space</span> 重听
                  <span className="ml-2 ky-kbd">Backspace</span> 回退
                </span>
              </>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNextWord();
                }}
                className="inline-flex items-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-semibold text-ink-inverse shadow-sm transition-transform active:scale-[0.98]"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                {cursor + 1 >= wordIds.length ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    查看本轮战绩
                  </>
                ) : (
                  <>
                    <SkipForward className="h-4 w-4" />
                    下一个单词
                  </>
                )}
                <span className="ml-1 rounded border border-white/30 bg-white/15 px-1.5 py-0.5 font-mono-tech text-[11px]">
                  Enter
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Post-word encouraging peek drawer */}
        {wordDone && (
          <div className="space-y-2 border-t border-edge-subtle bg-elevated px-6 py-4 text-left animate-fade-up sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor:
                      !wordSkipped && currentTypos === 0
                        ? 'var(--accent-emerald-soft)'
                        : 'var(--accent-amber-soft)',
                    color:
                      !wordSkipped && currentTypos === 0
                        ? 'var(--accent-emerald)'
                        : 'var(--accent-amber)',
                  }}
                >
                  {wordSkipped
                    ? '已跳过 · 已加入重学巩固'
                    : currentTypos === 0
                      ? `一次全对 · ${ENCOURAGE_MESSAGES[cursor % ENCOURAGE_MESSAGES.length]}`
                      : `纠正 ${currentTypos} 处 · 已温习加深印象`}
                </span>
                <span className="font-editorial text-sm font-bold text-ink">{currentWord.word}</span>
              </div>
              {currentWord.remMethod && (
                <span className="text-xs text-ink-muted">助记：{currentWord.remMethod}</span>
              )}
            </div>
            {currentWord.sentences[0] && (
              <div className="text-xs leading-relaxed text-ink-secondary">
                <p className="font-editorial text-sm text-ink">{currentWord.sentences[0].en}</p>
                <p className="mt-0.5 text-ink-muted">{currentWord.sentences[0].cn}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
