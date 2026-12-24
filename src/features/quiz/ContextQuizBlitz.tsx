import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  Layers,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
  XCircle,
  Zap,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { useAppStore } from '@/stores/useAppStore';
import type { DeckId, VocabWord } from '@/types';
import {
  QUICK_DECK_OPTIONS,
  formatDurationMs,
  getTierBadgeStyle,
  isEditableTarget,
  maskWordInSentence,
  shuffleArray,
  splitSentenceWithHighlight,
  summarizeMeanings,
} from '../study/studyHelpers';

type QuizSubMode = 'cloze' | 'polysemy' | 'meaning';

const QUIZ_MODES: readonly {
  id: QuizSubMode;
  label: string;
  desc: string;
}[] = [
  { id: 'cloze', label: '真题例句挖空', desc: '在真实学术长句中补全核心词' },
  { id: 'polysemy', label: '熟词僻义狙击', desc: '避开常见义陷阱，直击考研僻义' },
  { id: 'meaning', label: '英译中极速选', desc: '快速反应词头精准核心释义' },
] as const;

const COUNT_OPTIONS = [10, 20, 30] as const;
const QUESTION_SECONDS = 15;

interface QuizOption {
  id: string;
  label: string;
  subLabel?: string;
  isCorrect: boolean;
  isTrapBait?: boolean;
}

interface QuizQuestion {
  word: VocabWord;
  mode: QuizSubMode;
  promptEn?: string;
  promptCn?: string;
  source?: string;
  options: QuizOption[];
  explanationTitle: string;
  explanationBody: string;
}

function getPrimaryPos(word: VocabWord): string {
  return (word.translations[0]?.pos ?? '').toLowerCase().trim();
}

function getShortCn(word: VocabWord): string {
  const trap = word.translations.find((t) => t.isExamTrap);
  if (trap) return trap.cn;
  return word.translations[0]?.cn ?? '';
}

function buildQuestion(word: VocabWord, mode: QuizSubMode, corpus: VocabWord[]): QuizQuestion {
  const primaryPos = getPrimaryPos(word);
  const usedLabels = new Set<string>();

  if (mode === 'cloze') {
    const sentence =
      word.sentences.find((s) => maskWordInSentence(s.en, word.word) !== s.en) ??
      word.sentences[0];
    const correctLabel = word.word;
    usedLabels.add(correctLabel.toLowerCase());

    const samePosPool = corpus.filter(
      (c) =>
        c.id !== word.id &&
        c.word.toLowerCase() !== word.word.toLowerCase() &&
        getPrimaryPos(c) === primaryPos,
    );
    const sameTierPool = samePosPool.filter((c) => c.examFreq === word.examFreq);
    const distractorSource =
      sameTierPool.length >= 12 ? sameTierPool : samePosPool.length >= 6 ? samePosPool : corpus;

    const distractors: QuizOption[] = [];
    for (const candidate of shuffleArray(distractorSource.slice(0, Math.min(distractorSource.length, 160)))) {
      if (distractors.length >= 3) break;
      const key = candidate.word.toLowerCase();
      if (usedLabels.has(key)) continue;
      usedLabels.add(key);
      distractors.push({
        id: candidate.id,
        label: candidate.word,
        subLabel: candidate.translations[0]?.pos,
        isCorrect: false,
      });
    }

    const options = shuffleArray<QuizOption>([
      { id: word.id, label: correctLabel, subLabel: word.translations[0]?.pos, isCorrect: true },
      ...distractors,
    ]);

    return {
      word,
      mode,
      promptEn: sentence ? maskWordInSentence(sentence.en, word.word) : `Choose the best word for: ${summarizeMeanings(word, 1)}`,
      promptCn: sentence?.cn,
      source: sentence?.source,
      options,
      explanationTitle: `${word.word} · ${summarizeMeanings(word, 2)}`,
      explanationBody: sentence?.en ?? '',
    };
  }

  if (mode === 'polysemy' && word.polysemyTrap) {
    const trap = word.polysemyTrap;
    const correctLabel = trap.examCn;
    usedLabels.add(correctLabel);

    const distractors: QuizOption[] = [];
    // Intentionally include common meaning as the realistic Kaoyan distractor bait!
    if (trap.commonCn && trap.commonCn !== correctLabel) {
      usedLabels.add(trap.commonCn);
      distractors.push({
        id: `${word.id}-common-bait`,
        label: trap.commonCn,
        subLabel: '常见义陷阱',
        isCorrect: false,
        isTrapBait: true,
      });
    }

    const trapPool = corpus.filter((c) => c.id !== word.id && Boolean(c.polysemyTrap));
    for (const candidate of shuffleArray(trapPool)) {
      if (distractors.length >= 3) break;
      const label = candidate.polysemyTrap!.examCn;
      if (!label || usedLabels.has(label)) continue;
      usedLabels.add(label);
      distractors.push({
        id: candidate.id,
        label,
        isCorrect: false,
      });
    }

    return {
      word,
      mode,
      promptEn: trap.sentenceEn,
      promptCn: trap.sentenceCn,
      source: '考研熟词僻义狙击',
      options: shuffleArray<QuizOption>([
        { id: word.id, label: correctLabel, isCorrect: true },
        ...distractors,
      ]),
      explanationTitle: `熟词僻义：常考「${trap.examCn}」而非「${trap.commonCn}」`,
      explanationBody: trap.tip,
    };
  }

  // Default: 'meaning' (English -> Chinese)
  const correctLabel = getShortCn(word) || summarizeMeanings(word, 1);
  usedLabels.add(correctLabel);

  const samePos = corpus.filter(
    (c) => c.id !== word.id && getPrimaryPos(c) === primaryPos && c.translations.length > 0,
  );
  const candidatePool = samePos.length >= 20 ? samePos : corpus.filter((c) => c.id !== word.id);
  const distractors: QuizOption[] = [];
  for (const candidate of shuffleArray(candidatePool.slice(0, Math.min(candidatePool.length, 200)))) {
    if (distractors.length >= 3) break;
    const label = candidate.translations[0]?.cn ?? '';
    if (!label || usedLabels.has(label)) continue;
    usedLabels.add(label);
    distractors.push({
      id: candidate.id,
      label,
      subLabel: candidate.translations[0]?.pos,
      isCorrect: false,
    });
  }

  return {
    word,
    mode: 'meaning',
    promptEn: word.word,
    promptCn: word.usphone ? `/${word.usphone}/` : undefined,
    options: shuffleArray<QuizOption>([
      {
        id: word.id,
        label: correctLabel,
        subLabel: word.translations[0]?.pos,
        isCorrect: true,
      },
      ...distractors,
    ]),
    explanationTitle: `${word.word} · ${summarizeMeanings(word, 2)}`,
    explanationBody: word.sentences[0]?.en ?? '',
  };
}

export const ContextQuizBlitz: React.FC = () => {
  const words = useAppStore((s) => s.words);
  const settings = useAppStore((s) => s.settings);
  const setActiveDeck = useAppStore((s) => s.setActiveDeck);
  const recordReview = useAppStore((s) => s.recordReview);
  const getDeckWords = useAppStore((s) => s.getDeckWords);
  const navigate = useAppStore((s) => s.navigate);

  const [subMode, setSubMode] = useState<QuizSubMode>('cloze');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [timedMode, setTimedMode] = useState(true);
  const [seed, setSeed] = useState(0);

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [cursor, setCursor] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(QUESTION_SECONDS);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongWords, setWrongWords] = useState<VocabWord[]>([]);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const questionStartRef = useRef<number>(Date.now());

  const generateRound = useCallback(
    (sourceWords?: VocabWord[]) => {
      let pool = sourceWords ?? getDeckWords(settings.activeDeck);
      if (subMode === 'polysemy' && !sourceWords) {
        const traps = pool.filter((w) => Boolean(w.polysemyTrap));
        pool = traps.length >= 4 ? traps : words.filter((w) => Boolean(w.polysemyTrap));
      } else if (subMode === 'cloze' && !sourceWords) {
        const withSentences = pool.filter((w) => w.sentences.length > 0);
        pool = withSentences.length >= 4 ? withSentences : words.filter((w) => w.sentences.length > 0);
      }

      const selected = shuffleArray(pool).slice(0, Math.min(pool.length, questionCount));
      const built = selected.map((w) => buildQuestion(w, subMode, words));
      setQuestions(built);
      setCursor(0);
      setSelectedId(null);
      setTimedOut(false);
      setSecondsLeft(QUESTION_SECONDS);
      setScore(0);
      setCombo(0);
      setMaxCombo(0);
      setCorrectCount(0);
      setWrongWords([]);
      setStartedAt(Date.now());
      questionStartRef.current = Date.now();
    },
    [getDeckWords, settings.activeDeck, subMode, questionCount, words],
  );

  useEffect(() => {
    generateRound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.activeDeck, subMode, questionCount, seed]);

  const currentQuestion = questions[cursor] ?? null;
  const isAnswered = selectedId !== null || timedOut;
  const isComplete = questions.length > 0 && cursor >= questions.length;

  const multiplier = combo >= 8 ? 3 : combo >= 4 ? 2 : 1;

  const handleSelectOption = useCallback(
    async (option: QuizOption | null, isTimeout = false) => {
      if (!currentQuestion || isAnswered) return;
      const elapsedMs = Math.max(0, Date.now() - questionStartRef.current);

      if (isTimeout || !option) {
        setTimedOut(true);
        setSelectedId('__timeout__');
        setCombo(0);
        setWrongWords((prev) => [...prev, currentQuestion.word]);
        audioEngine.playEffect('wrong', settings.soundEffects);
        await recordReview(currentQuestion.word.id, 1, 'quiz', elapsedMs);
        return;
      }

      setSelectedId(option.id);
      if (option.isCorrect) {
        const nextCombo = combo + 1;
        const nextMult = nextCombo >= 8 ? 3 : nextCombo >= 4 ? 2 : 1;
        const timeBonus = timedMode ? Math.max(0, Math.round(secondsLeft * 2)) : 10;
        setScore((s) => s + (100 + timeBonus) * nextMult);
        setCombo(nextCombo);
        setMaxCombo((m) => Math.max(m, nextCombo));
        setCorrectCount((c) => c + 1);
        audioEngine.playEffect('correct', settings.soundEffects);
        await recordReview(currentQuestion.word.id, 3, 'quiz', elapsedMs);
      } else {
        setCombo(0);
        setWrongWords((prev) => [...prev, currentQuestion.word]);
        audioEngine.playEffect('wrong', settings.soundEffects);
        await recordReview(currentQuestion.word.id, 1, 'quiz', elapsedMs);
      }
    },
    [currentQuestion, isAnswered, combo, timedMode, secondsLeft, recordReview, settings.soundEffects],
  );

  const handleNext = useCallback(() => {
    if (!currentQuestion) return;
    setCursor((c) => {
      const next = c + 1;
      if (next >= questions.length) {
        audioEngine.playEffect('complete', settings.soundEffects);
      }
      return next;
    });
    setSelectedId(null);
    setTimedOut(false);
    setSecondsLeft(QUESTION_SECONDS);
    questionStartRef.current = Date.now();
  }, [currentQuestion, questions.length, settings.soundEffects]);

  // Countdown timer (pure state decrement)
  useEffect(() => {
    if (!timedMode || !currentQuestion || isAnswered || isComplete || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timedMode, currentQuestion, isAnswered, isComplete, secondsLeft]);

  // Trigger timeout transition safely outside setState updater
  useEffect(() => {
    if (!timedMode || !currentQuestion || isAnswered || isComplete) return;
    if (secondsLeft === 0) {
      void handleSelectOption(null, true);
    }
  }, [timedMode, currentQuestion, isAnswered, isComplete, secondsLeft, handleSelectOption]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isEditableTarget(e.target)) return;
      if (!currentQuestion || isComplete) return;
      const key = e.key.toLowerCase();

      if (key === 'r') {
        e.preventDefault();
        void audioEngine.speakWord(currentQuestion.word.word, {
          accent: settings.accent,
          rate: settings.audioSpeed,
        });
        return;
      }

      if (!isAnswered && (key === '1' || key === '2' || key === '3' || key === '4')) {
        const option = currentQuestion.options[Number(key) - 1];
        if (option) {
          e.preventDefault();
          void handleSelectOption(option);
        }
        return;
      }

      if (isAnswered && (e.key === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentQuestion, isComplete, isAnswered, handleSelectOption, handleNext, settings.accent, settings.audioSpeed]);

  const highlightedExplanation = useMemo(() => {
    if (!currentQuestion) return [];
    const sentence =
      currentQuestion.mode === 'polysemy'
        ? currentQuestion.word.polysemyTrap?.sentenceEn ?? ''
        : currentQuestion.explanationBody;
    return splitSentenceWithHighlight(sentence, currentQuestion.word.word);
  }, [currentQuestion]);

  const controlsHeader = (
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
          {COUNT_OPTIONS.map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => setQuestionCount(cnt)}
              className="rounded-lg px-2 py-1 font-mono-tech text-[11px] font-semibold"
              style={
                questionCount === cnt
                  ? { backgroundColor: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              {cnt}题
            </button>
          ))}
        </div>
      </div>

      {/* Sub-mode tabs + Timer toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-edge-subtle bg-surface p-1">
          {QUIZ_MODES.map((m) => {
            const active = subMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSubMode(m.id)}
                title={m.desc}
                className="rounded-xl px-3 py-1.5 text-xs font-medium transition-all"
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
                {m.label}
              </button>
            );
          })}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-edge-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary">
          <Timer className="h-3.5 w-3.5" style={{ color: timedMode ? 'var(--accent-amber)' : 'var(--text-muted)' }} />
          <span>15秒倒计时</span>
          <input
            type="checkbox"
            checked={timedMode}
            onChange={(e) => setTimedMode(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-[var(--accent-primary)]"
          />
        </label>
      </div>
    </div>
  );

  // Empty state
  if (questions.length === 0) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        {controlsHeader}
        <div className="rounded-3xl p-10 text-center ky-card-elevated">
          <Zap className="mx-auto mb-3 h-10 w-10 text-ink-muted" />
          <h2 className="font-editorial text-xl font-bold text-ink">当前词本暂无足够题目</h2>
          <p className="mt-2 text-sm text-ink-muted">切换「核心全库」或「熟词僻义」即可开始语境闪电测。</p>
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

  // Summary screen
  if (isComplete) {
    const accuracy = Math.round((correctCount / questions.length) * 100);
    const elapsedMs = Date.now() - startedAt;
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        {controlsHeader}
        <div className="overflow-hidden rounded-3xl ky-card-elevated animate-pop-in">
          <div
            className="border-b border-edge-subtle px-8 py-8 text-center"
            style={{ background: 'linear-gradient(180deg, var(--accent-amber-soft) 0%, transparent 100%)' }}
          >
            <div
              className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <Award className="h-7 w-7" />
            </div>
            <h2 className="font-editorial text-2xl font-bold text-ink">语境闪电测结束</h2>
            <p className="mt-1.5 text-sm text-ink-muted">答错词汇已自动按「重来」记入 FSRS 曲线，等待下一轮狙击。</p>
          </div>

          <div className="grid grid-cols-2 gap-4 p-6 sm:grid-cols-4">
            <div className="rounded-2xl bg-subtle p-4 text-center">
              <div
                className="font-mono-tech text-2xl font-bold"
                style={{ color: 'var(--accent-primary)' }}
              >
                {score}
              </div>
              <div className="mt-1 text-xs text-ink-muted">本轮总分</div>
            </div>
            <div className="rounded-2xl bg-subtle p-4 text-center">
              <div
                className="font-mono-tech text-2xl font-bold"
                style={{ color: 'var(--accent-emerald)' }}
              >
                {accuracy}%
              </div>
              <div className="mt-1 text-xs text-ink-muted">
                正确 {correctCount}/{questions.length}
              </div>
            </div>
            <div className="rounded-2xl bg-subtle p-4 text-center">
              <div
                className="font-mono-tech text-2xl font-bold"
                style={{ color: 'var(--accent-amber)' }}
              >
                {maxCombo}
              </div>
              <div className="mt-1 text-xs text-ink-muted">最高连击</div>
            </div>
            <div className="rounded-2xl bg-subtle p-4 text-center">
              <div className="font-mono-tech text-2xl font-bold text-ink">
                {formatDurationMs(elapsedMs)}
              </div>
              <div className="mt-1 text-xs text-ink-muted">作答耗时</div>
            </div>
          </div>

          {wrongWords.length > 0 && (
            <div className="border-t border-edge-subtle px-6 py-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-wider text-ink-muted uppercase">
                  错题复盘清单 ({wrongWords.length})
                </h3>
                <button
                  type="button"
                  onClick={() => generateRound(wrongWords)}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-crimson-soft)',
                    color: 'var(--accent-crimson)',
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  复习错题
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {wrongWords.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-edge-subtle bg-surface px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <span className="font-editorial text-sm font-bold text-ink">{w.word}</span>
                      <p className="truncate text-xs text-ink-muted">
                        {summarizeMeanings(w, 1)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('dictionary', { focusWordId: w.id })}
                      className="shrink-0 rounded-md bg-subtle px-2 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink"
                    >
                      详情
                    </button>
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
              <Sparkles className="h-4 w-4" />
              再来一局
            </button>
            <button
              type="button"
              onClick={() => navigate('study')}
              className="inline-flex items-center gap-2 rounded-xl border border-edge bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
            >
              回到 FSRS 精背
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!currentQuestion) return <div />;
  const tierStyle = getTierBadgeStyle(currentQuestion.word.examFreq);
  const timerPct = Math.round((secondsLeft / QUESTION_SECONDS) * 100);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {controlsHeader}

      {/* Score & Combo Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-edge-subtle bg-surface px-4 py-3 shadow-xs">
        <div className="flex items-center gap-4 text-xs">
          <span className="font-mono-tech font-bold text-ink">
            第 {cursor + 1} / {questions.length} 题
          </span>
          <span className="text-ink-muted">
            得分 <strong className="font-mono-tech text-sm text-ink">{score}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {combo >= 2 && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono-tech text-xs font-bold animate-pop-in"
              style={{
                backgroundColor: 'var(--accent-amber-soft)',
                color: 'var(--accent-amber)',
              }}
            >
              <Flame className="h-3.5 w-3.5" />
              {combo} 连击 · ×{multiplier}
            </span>
          )}
          <span className="hidden items-center gap-1 text-[11px] text-ink-muted sm:inline-flex">
            <span className="ky-kbd">1-4</span> 作答
            <span className="ml-1 ky-kbd">Enter</span> 下一题
          </span>
        </div>
      </div>

      {/* Question Card */}
      <div key={currentQuestion.word.id + cursor} className="overflow-hidden rounded-3xl ky-card-elevated animate-fade-up">
        {/* Optional 15s countdown bar */}
        {timedMode && (
          <div className="relative h-1.5 w-full bg-subtle">
            <div
              className="h-full transition-all duration-1000 linear"
              style={{
                width: `${isAnswered ? 0 : timerPct}%`,
                backgroundColor:
                  secondsLeft <= 4
                    ? 'var(--accent-crimson)'
                    : secondsLeft <= 8
                      ? 'var(--accent-amber)'
                      : 'var(--accent-emerald)',
              }}
            />
          </div>
        )}

        <div className="p-6 sm:p-8">
          {/* Meta row */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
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
              {currentQuestion.source && (
                <span className="rounded-md bg-subtle px-2 py-0.5 text-[11px] text-ink-muted">
                  {currentQuestion.source}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {timedMode && !isAnswered && (
                <span
                  className="font-mono-tech text-xs font-bold"
                  style={{
                    color: secondsLeft <= 4 ? 'var(--accent-crimson)' : 'var(--text-secondary)',
                  }}
                >
                  {secondsLeft}s
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  void audioEngine.speakWord(currentQuestion.word.word, {
                    accent: settings.accent,
                    rate: settings.audioSpeed,
                  })
                }
                title="朗读目标词 (R)"
                className="inline-flex items-center gap-1 rounded-xl border border-edge-subtle bg-subtle px-2.5 py-1 text-xs text-ink-secondary hover:text-ink"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>发音</span>
              </button>
            </div>
          </div>

          {/* Prompt Display */}
          <div className="mb-7 rounded-2xl border border-edge-subtle bg-subtle/70 p-5 sm:p-6">
            {currentQuestion.mode === 'meaning' ? (
              <div className="text-center">
                <div className="font-editorial text-4xl font-bold tracking-tight text-ink sm:text-5xl">
                  {currentQuestion.promptEn}
                </div>
                {currentQuestion.promptCn && (
                  <div className="mt-2 font-mono-tech text-sm text-ink-muted">
                    {currentQuestion.promptCn}
                  </div>
                )}
              </div>
            ) : currentQuestion.mode === 'polysemy' ? (
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <span className="font-editorial text-2xl font-bold text-ink">
                    {currentQuestion.word.word}
                  </span>
                  <span
                    className="rounded px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: 'var(--accent-crimson-soft)',
                      color: 'var(--accent-crimson)',
                    }}
                  >
                    在下列真题句中含义为？
                  </span>
                </div>
                <p className="font-editorial text-lg leading-relaxed text-ink">
                  {splitSentenceWithHighlight(currentQuestion.promptEn ?? '', currentQuestion.word.word).map(
                    (seg, idx) =>
                      seg.isMatch ? (
                        <mark
                          key={idx}
                          className="rounded px-1 font-bold"
                          style={{
                            backgroundColor: 'var(--accent-crimson-soft)',
                            color: 'var(--accent-crimson)',
                          }}
                        >
                          {seg.text}
                        </mark>
                      ) : (
                        <React.Fragment key={idx}>{seg.text}</React.Fragment>
                      ),
                  )}
                </p>
              </div>
            ) : (
              <div>
                <p className="font-editorial text-lg leading-relaxed text-ink sm:text-xl">
                  {currentQuestion.promptEn}
                </p>
                {currentQuestion.promptCn && (
                  <p className="mt-2.5 text-sm text-ink-secondary">{currentQuestion.promptCn}</p>
                )}
              </div>
            )}
          </div>

          {/* 4 Options Grid */}
          <div className="grid gap-3 sm:grid-cols-2">
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = selectedId === opt.id;
              let bg = 'var(--bg-surface)';
              let border = 'var(--border-default)';
              let color = 'var(--text-primary)';

              if (isAnswered) {
                if (opt.isCorrect) {
                  bg = 'var(--accent-emerald-soft)';
                  border = 'var(--accent-emerald-border)';
                  color = 'var(--accent-emerald)';
                } else if (isSelected) {
                  bg = 'var(--accent-crimson-soft)';
                  border = 'var(--accent-crimson-border)';
                  color = 'var(--accent-crimson)';
                } else {
                  bg = 'var(--bg-subtle)';
                  border = 'var(--border-subtle)';
                  color = 'var(--text-muted)';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => void handleSelectOption(opt)}
                  className="flex items-start gap-3 rounded-2xl border p-4 text-left transition-all hover:border-edge-strong disabled:cursor-default"
                  style={{ backgroundColor: bg, borderColor: border, color }}
                >
                  <span
                    className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono-tech text-xs font-bold"
                    style={{
                      backgroundColor: isAnswered && opt.isCorrect ? 'var(--accent-emerald)' : 'var(--bg-subtle)',
                      color: isAnswered && opt.isCorrect ? 'var(--text-inverse)' : 'var(--text-secondary)',
                    }}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-semibold leading-snug sm:text-base ${
                        currentQuestion.mode === 'cloze' ? 'font-editorial' : ''
                      }`}
                    >
                      {opt.label}
                    </div>
                    {isAnswered && opt.isTrapBait && (
                      <div className="mt-0.5 text-[11px] font-medium" style={{ color: 'var(--accent-crimson)' }}>
                        ⚠ 常见义干扰项
                      </div>
                    )}
                    {!isAnswered && opt.subLabel && currentQuestion.mode !== 'polysemy' && (
                      <div className="mt-0.5 font-mono-tech text-[11px] italic text-ink-muted">
                        {opt.subLabel}
                      </div>
                    )}
                  </div>
                  {isAnswered && opt.isCorrect && <CheckCircle2 className="h-5 w-5 shrink-0" />}
                  {isAnswered && isSelected && !opt.isCorrect && <XCircle className="h-5 w-5 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Instant Answer Explanation */}
          {isAnswered && (
            <div className="mt-6 rounded-2xl border border-edge bg-elevated p-4 animate-pop-in sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div
                    className="text-xs font-bold"
                    style={{
                      color:
                        selectedId && currentQuestion.options.find((o) => o.id === selectedId)?.isCorrect
                          ? 'var(--accent-emerald)'
                          : 'var(--accent-crimson)',
                    }}
                  >
                    {timedOut
                      ? '时间到！已记入重学队列'
                      : currentQuestion.options.find((o) => o.id === selectedId)?.isCorrect
                        ? '回答正确！'
                        : '再仔细辨析一下'}
                  </div>
                  <div className="mt-1 font-editorial text-base font-bold text-ink">
                    {currentQuestion.explanationTitle}
                  </div>
                  {currentQuestion.explanationBody && (
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary sm:text-sm">
                      {currentQuestion.mode === 'polysemy'
                        ? currentQuestion.word.polysemyTrap?.tip
                        : highlightedExplanation.map((part, idx) =>
                            part.isMatch ? (
                              <strong
                                key={idx}
                                className="rounded px-1"
                                style={{
                                  backgroundColor: 'var(--accent-primary-soft)',
                                  color: 'var(--accent-primary)',
                                }}
                              >
                                {part.text}
                              </strong>
                            ) : (
                              <React.Fragment key={idx}>{part.text}</React.Fragment>
                            ),
                          )}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-ink-inverse shadow-xs transition-opacity hover:opacity-90"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  <span>{cursor + 1 >= questions.length ? '查看结算' : '下一题'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
