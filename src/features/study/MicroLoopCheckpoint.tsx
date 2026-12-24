import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FastForward,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import type { VocabWord } from '@/types';
import { maskWordInSentence, shuffleArray, summarizeMeanings } from './studyHelpers';

type MicroKind = 'meaning' | 'cloze' | 'fill';

interface MicroQuestion {
  word: VocabWord;
  kind: MicroKind;
  prompt: string;
  subPrompt?: string;
  options?: { id: string; label: string; isCorrect: boolean }[];
  blankIndices?: number[];
}

/** Deterministic interior letter indices to hide (always keeps index 0 visible). */
export function pickClozeLetterIndices(word: string, maxFraction = 0.4): number[] {
  const letters = word.split('');
  const candidates: number[] = [];
  for (let i = 1; i < letters.length; i += 1) {
    if (/[a-zA-Z]/.test(letters[i])) {
      candidates.push(i);
    }
  }
  if (candidates.length === 0) return [];
  const targetCount = Math.max(1, Math.min(candidates.length, Math.round(candidates.length * maxFraction)));
  const stride = Math.max(1, candidates.length / targetCount);
  const picked = new Set<number>();
  for (let k = 0; k < targetCount; k += 1) {
    const idx = candidates[Math.min(candidates.length - 1, Math.floor(k * stride))];
    picked.add(idx);
  }
  return Array.from(picked).sort((a, b) => a - b);
}

function buildMicroQuestions(targets: VocabWord[], corpus: VocabWord[]): MicroQuestion[] {
  const unique = targets.slice(0, 5);
  return unique.map((word, idx) => {
    const pattern = idx % 3;
    if (pattern === 2 && word.word.length >= 4 && /^[a-zA-Z-]+$/.test(word.word)) {
      return {
        word,
        kind: 'fill',
        prompt: summarizeMeanings(word, 2),
        subPrompt: `补全缺失的字母（共需输入 ${pickClozeLetterIndices(word.word, 0.38).length} 个字母）`,
        blankIndices: pickClozeLetterIndices(word.word, 0.38),
      };
    }

    if (pattern === 1 && word.sentences.length > 0) {
      const sentence = word.sentences[0];
      const masked = maskWordInSentence(sentence.en, word.word);
      if (masked !== sentence.en) {
        const distractors = shuffleArray(
          corpus.filter((w) => w.id !== word.id && w.translations[0]?.pos === word.translations[0]?.pos).slice(0, 120),
        ).slice(0, 3);
        const options = shuffleArray([
          { id: word.id, label: word.word, isCorrect: true },
          ...distractors.map((d) => ({ id: d.id, label: d.word, isCorrect: false })),
        ]);
        return {
          word,
          kind: 'cloze',
          prompt: masked,
          subPrompt: sentence.cn,
          options,
        };
      }
    }

    const distractors = shuffleArray(
      corpus.filter((w) => w.id !== word.id && w.translations.length > 0).slice(0, 160),
    ).slice(0, 3);
    const options = shuffleArray([
      { id: word.id, label: summarizeMeanings(word, 1), isCorrect: true },
      ...distractors.map((d) => ({ id: d.id, label: summarizeMeanings(d, 1), isCorrect: false })),
    ]);
    return {
      word,
      kind: 'meaning',
      prompt: word.word,
      subPrompt: word.usphone ? `/${word.usphone}/` : undefined,
      options,
    };
  });
}

interface MicroLoopCheckpointProps {
  targetWords: VocabWord[];
  corpus: VocabWord[];
  soundEffects: boolean;
  onComplete: (correctCount: number, totalCount: number) => void;
  onSkip: () => void;
}

export const MicroLoopCheckpoint: React.FC<MicroLoopCheckpointProps> = ({
  targetWords,
  corpus,
  soundEffects,
  onComplete,
  onSkip,
}) => {
  const questions = useMemo(() => buildMicroQuestions(targetWords, corpus), [targetWords, corpus]);
  const [cursor, setCursor] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fillTyped, setFillTyped] = useState<string>('');
  const [fillWrong, setFillWrong] = useState(false);
  const [fillDone, setFillDone] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);

  const q = questions[cursor] ?? null;

  const advance = useCallback(() => {
    const next = cursor + 1;
    if (next >= questions.length) {
      audioEngine.playEffect('complete', soundEffects);
      onComplete(correctCount, questions.length);
      return;
    }
    setCursor(next);
    setSelectedId(null);
    setFillTyped('');
    setFillWrong(false);
    setFillDone(false);
  }, [cursor, questions.length, correctCount, onComplete, soundEffects]);

  const handleChoose = useCallback(
    (opt: { id: string; isCorrect: boolean }) => {
      if (selectedId !== null) return;
      setSelectedId(opt.id);
      if (opt.isCorrect) {
        setCorrectCount((c) => c + 1);
        audioEngine.playEffect('correct', soundEffects);
      } else {
        audioEngine.playEffect('wrong', soundEffects);
      }
    },
    [selectedId, soundEffects],
  );

  const handleFillChar = useCallback(
    (ch: string) => {
      if (!q || q.kind !== 'fill' || fillDone || !q.blankIndices) return;
      if (!/^[a-zA-Z]$/.test(ch)) return;
      const expectedIdx = q.blankIndices[fillTyped.length];
      if (expectedIdx === undefined) return;
      const expectedChar = q.word.word[expectedIdx];
      if (ch.toLowerCase() === expectedChar.toLowerCase()) {
        const next = fillTyped + expectedChar;
        setFillTyped(next);
        setFillWrong(false);
        if (next.length === q.blankIndices.length) {
          setFillDone(true);
          setCorrectCount((c) => c + 1);
          audioEngine.playEffect('correct', soundEffects);
        } else {
          audioEngine.playEffect('tick', soundEffects);
        }
      } else {
        setFillWrong(true);
        audioEngine.playEffect('wrong', soundEffects);
        window.setTimeout(() => setFillWrong(false), 320);
      }
    },
    [q, fillDone, fillTyped, soundEffects],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!q || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
        return;
      }
      if (q.kind === 'fill') {
        if (fillDone && (e.key === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          advance();
        } else if (e.key.length === 1 && /^[a-zA-Z]$/.test(e.key)) {
          e.preventDefault();
          handleFillChar(e.key);
        }
        return;
      }
      if (selectedId === null && ['1', '2', '3', '4'].includes(e.key)) {
        const opt = q.options?.[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          handleChoose(opt);
        }
      } else if (selectedId !== null && (e.key === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [q, fillDone, selectedId, onSkip, advance, handleFillChar, handleChoose]);

  if (!q) return null;
  const isAnswered = q.kind === 'fill' ? fillDone : selectedId !== null;

  return (
    <div className="mx-auto max-w-4xl space-y-4 animate-pop-in">
      <div className="overflow-hidden rounded-3xl ky-card-elevated">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b border-edge-subtle px-6 py-4"
          style={{ background: 'linear-gradient(90deg, var(--accent-primary-soft) 0%, transparent 100%)' }}
        >
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-editorial text-base font-bold text-ink">
                趁热打铁 · 30 秒巩固关
              </h2>
              <p className="text-[11px] text-ink-muted">
                从刚背过的词中抽取 {questions.length} 题轻测，强化短期→长期记忆转码
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono-tech text-xs font-bold text-ink">
              {cursor + 1} / {questions.length}
            </span>
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex items-center gap-1 rounded-xl border border-edge bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-edge-strong hover:text-ink"
            >
              <FastForward className="h-3.5 w-3.5" />
              跳过本关
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <div className="mb-3 text-center">
            <span className="rounded-full bg-subtle px-3 py-1 text-[11px] font-semibold text-ink-secondary">
              {q.kind === 'fill'
                ? '轻填关键字母'
                : q.kind === 'cloze'
                  ? '语境补全'
                  : '看词秒选义'}
            </span>
          </div>

          <div className="mb-6 rounded-2xl border border-edge-subtle bg-subtle/70 p-5 text-center">
            <div
              className={`${
                q.kind === 'cloze' ? 'text-lg leading-relaxed' : q.kind === 'meaning' ? 'text-3xl sm:text-4xl font-bold' : 'text-lg font-medium'
              } font-editorial text-ink`}
            >
              {q.prompt}
            </div>
            {q.subPrompt && (
              <p className="mt-2 text-xs text-ink-muted sm:text-sm">{q.subPrompt}</p>
            )}
          </div>

          {q.kind === 'fill' && q.blankIndices ? (
            <div className="space-y-5 text-center">
              <div
                className={`flex flex-wrap items-center justify-center gap-1.5 ${
                  fillWrong ? 'animate-shake' : ''
                }`}
              >
                {q.word.word.split('').map((ch, i) => {
                  const blankPos = q.blankIndices!.indexOf(i);
                  const isBlank = blankPos !== -1;
                  const isFilled = isBlank && blankPos < fillTyped.length;
                  const isCurrent = isBlank && blankPos === fillTyped.length;
                  return (
                    <span
                      key={i}
                      className="inline-flex h-12 w-9 items-center justify-center rounded-xl border-b-[3px] font-mono-tech text-2xl font-bold"
                      style={
                        isCurrent && fillWrong
                          ? {
                              backgroundColor: 'var(--accent-crimson-soft)',
                              borderColor: 'var(--accent-crimson)',
                              color: 'var(--accent-crimson)',
                            }
                          : isFilled
                            ? {
                                backgroundColor: 'var(--accent-emerald-soft)',
                                borderColor: 'var(--accent-emerald)',
                                color: 'var(--accent-emerald)',
                              }
                            : isCurrent
                              ? {
                                  backgroundColor: 'var(--accent-primary-soft)',
                                  borderColor: 'var(--accent-primary)',
                                  color: 'var(--text-primary)',
                                }
                              : isBlank
                                ? {
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-default)',
                                    color: 'transparent',
                                  }
                                : {
                                    backgroundColor: 'var(--bg-subtle)',
                                    borderColor: 'transparent',
                                    color: 'var(--text-secondary)',
                                  }
                      }
                    >
                      {isBlank && !isFilled ? '\u00A0' : ch}
                    </span>
                  );
                })}
              </div>
              {!fillDone && (
                <p className="text-xs text-ink-muted">直接用键盘敲入缺失字母即可自动推进</p>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {q.options?.map((opt, idx) => {
                const picked = selectedId === opt.id;
                let bg = 'var(--bg-surface)';
                let border = 'var(--border-default)';
                let color = 'var(--text-primary)';
                if (selectedId !== null) {
                  if (opt.isCorrect) {
                    bg = 'var(--accent-emerald-soft)';
                    border = 'var(--accent-emerald-border)';
                    color = 'var(--accent-emerald)';
                  } else if (picked) {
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
                    disabled={selectedId !== null}
                    onClick={() => handleChoose(opt)}
                    className="flex items-center gap-3 rounded-2xl border p-4 text-left text-sm font-semibold transition-all hover:border-edge-strong disabled:cursor-default"
                    style={{ backgroundColor: bg, borderColor: border, color }}
                  >
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-subtle font-mono-tech text-xs font-bold text-ink-secondary">
                      {idx + 1}
                    </span>
                    <span className={`flex-1 ${q.kind === 'cloze' ? 'font-editorial' : ''}`}>
                      {opt.label}
                    </span>
                    {selectedId !== null && opt.isCorrect && <CheckCircle2 className="h-4 w-4" />}
                    {selectedId !== null && picked && !opt.isCorrect && <XCircle className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>
          )}

          {isAnswered && (
            <div className="mt-6 flex justify-end animate-hint-reveal">
              <button
                type="button"
                onClick={advance}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-ink-inverse"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <span>{cursor + 1 >= questions.length ? '完成巩固，继续背词' : '下一题'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
