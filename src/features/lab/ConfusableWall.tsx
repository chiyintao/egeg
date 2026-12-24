import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  GitCompareArrows,
  HelpCircle,
  RefreshCw,
  Search,
  Volume2,
  XCircle,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { Badge, Card } from '@/components/ui/primitives';
import { useAppStore } from '@/stores/useAppStore';
import type { ConfusableGroup } from '@/types';

interface QuizAnswerState {
  selectedWord: string;
  correctWord: string;
  promptCn: string;
}

export const ConfusableWall: React.FC = () => {
  const confusableGroups = useAppStore((s) => s.confusableGroups);
  const settings = useAppStore((s) => s.settings);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [quizMode, setQuizMode] = useState<boolean>(false);
  const [quizRound, setQuizRound] = useState<Record<string, number>>({});
  const [answers, setAnswers] = useState<Record<string, QuizAnswerState>>({});
  const [visibleCount, setVisibleCount] = useState<number>(12);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const g of confusableGroups) {
      set.add(g.category);
    }
    return ['all', ...Array.from(set)];
  }, [confusableGroups]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return confusableGroups.filter((g) => {
      if (category !== 'all' && g.category !== category) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.distinctionTip.toLowerCase().includes(q) ||
        g.items.some(
          (item) =>
            item.word.toLowerCase().includes(q) || item.cn.toLowerCase().includes(q),
        )
      );
    });
  }, [confusableGroups, query, category]);

  const getActiveTarget = (group: ConfusableGroup) => {
    const idx = (quizRound[group.id] ?? 0) % group.items.length;
    return group.items[idx];
  };

  const handleAnswer = (group: ConfusableGroup, pickedWord: string): void => {
    const target = getActiveTarget(group);
    const isCorrect = pickedWord === target.word;
    audioEngine.playEffect(isCorrect ? 'correct' : 'wrong', settings.soundEffects);
    setAnswers((prev) => ({
      ...prev,
      [group.id]: {
        selectedWord: pickedWord,
        correctWord: target.word,
        promptCn: target.cn,
      },
    }));
  };

  const handleNextQuestion = (groupId: string): void => {
    setQuizRound((prev) => ({ ...prev, [groupId]: (prev[groupId] ?? 0) + 1 }));
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[groupId];
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <Card padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(12);
              }}
              placeholder="搜索易混词组（如 adapt / adopt）…"
              className="w-full rounded-xl border border-edge bg-subtle/60 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted outline-none focus:border-accent focus:bg-surface"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setQuizMode((v) => !v);
              setAnswers({});
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all"
            style={
              quizMode
                ? {
                    backgroundColor: 'var(--accent-primary)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--text-inverse)',
                  }
                : {
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }
            }
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>{quizMode ? '退出随堂辨析测验' : '开启随堂辨析测验'}</span>
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-edge-subtle pt-2.5">
          {categories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setVisibleCount(12);
                }}
                className="rounded-lg px-2.5 py-1 text-xs font-medium transition-all"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-primary-soft)',
                        color: 'var(--accent-primary)',
                      }
                    : {
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-muted)',
                      }
                }
              >
                {cat === 'all' ? `全部分类 (${confusableGroups.length})` : cat}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Group Comparison Matrix */}
      <div className="space-y-4">
        {filtered.slice(0, visibleCount).map((group) => {
          const target = getActiveTarget(group);
          const ans = answers[group.id];

          return (
            <Card key={group.id} padding="md" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: 'var(--accent-sky-soft)',
                      color: 'var(--accent-sky)',
                    }}
                  >
                    <GitCompareArrows className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-editorial text-xl font-bold text-ink">{group.title}</h3>
                  </div>
                </div>
                <Badge tone="sky">{group.category}</Badge>
              </div>

              {/* Quiz Prompt Banner */}
              {quizMode ? (
                <div
                  className="rounded-2xl border p-4"
                  style={{
                    backgroundColor: 'var(--accent-amber-soft)',
                    borderColor: 'var(--accent-amber-border)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-ink">
                      辨析快测：哪一个单词表示「<span style={{ color: 'var(--accent-primary)' }}>{target.cn}</span>」？
                    </div>
                    {ans && (
                      <button
                        type="button"
                        onClick={() => handleNextQuestion(group.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary hover:text-ink"
                      >
                        <RefreshCw className="h-3 w-3" />
                        下一题
                      </button>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {group.items.map((item) => {
                      const picked = ans?.selectedWord === item.word;
                      const isRight = ans && item.word === ans.correctWord;
                      const isWrongPick = ans && picked && item.word !== ans.correctWord;
                      return (
                        <button
                          key={item.word}
                          type="button"
                          disabled={Boolean(ans)}
                          onClick={() => handleAnswer(group, item.word)}
                          className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 font-editorial text-sm font-bold transition-all"
                          style={
                            isRight
                              ? {
                                  backgroundColor: 'var(--accent-emerald-soft)',
                                  borderColor: 'var(--accent-emerald-border)',
                                  color: 'var(--accent-emerald)',
                                }
                              : isWrongPick
                                ? {
                                    backgroundColor: 'var(--accent-crimson-soft)',
                                    borderColor: 'var(--accent-crimson-border)',
                                    color: 'var(--accent-crimson)',
                                  }
                                : {
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-default)',
                                    color: 'var(--text-primary)',
                                  }
                          }
                        >
                          {isRight && <CheckCircle2 className="h-4 w-4" />}
                          {isWrongPick && <XCircle className="h-4 w-4" />}
                          {item.word}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* Side-by-side comparison columns */
                <div
                  className={`grid grid-cols-1 gap-3 ${
                    group.items.length === 2
                      ? 'md:grid-cols-2'
                      : group.items.length === 3
                        ? 'md:grid-cols-3'
                        : 'md:grid-cols-2 xl:grid-cols-4'
                  }`}
                >
                  {group.items.map((item) => (
                    <div
                      key={item.word}
                      className="flex flex-col justify-between rounded-xl border border-edge-subtle bg-subtle/55 p-3.5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-editorial text-lg font-bold text-ink">
                              {item.word}
                            </div>
                            <div className="font-mono-tech text-[11px] text-ink-muted">
                              /{item.usphone}/ · {item.pos}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void audioEngine.speakWord(item.word, {
                                accent: settings.accent,
                                rate: settings.audioSpeed,
                              })
                            }
                            aria-label={`朗读 ${item.word}`}
                            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="mt-2.5 text-sm font-medium text-ink">{item.cn}</div>
                        <div
                          className="mt-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: 'var(--accent-primary-soft)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          锚点：{item.keyHint}
                        </div>
                      </div>

                      {item.exampleEn && (
                        <div className="mt-3 border-t border-edge-subtle pt-2 text-[11px] leading-relaxed">
                          <p className="font-editorial text-ink-secondary">{item.exampleEn}</p>
                          {item.exampleCn && (
                            <p className="mt-0.5 text-ink-muted">{item.exampleCn}</p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Distinction tip + contrast sentence */}
              {(!quizMode || ans) && (
                <div className="space-y-2.5 border-t border-edge-subtle pt-3">
                  <div className="rounded-xl bg-subtle px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
                    <strong className="text-ink">辨析口诀：</strong>
                    {group.distinctionTip}
                  </div>
                  <div className="flex items-start justify-between gap-3 rounded-xl border border-edge-subtle bg-elevated px-3.5 py-2.5">
                    <div className="text-xs leading-relaxed">
                      <p className="font-editorial text-sm text-ink">{group.contrastSentenceEn}</p>
                      <p className="mt-1 text-ink-muted">{group.contrastSentenceCn}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void audioEngine.speakSentence(group.contrastSentenceEn, {
                          accent: settings.accent,
                          rate: settings.audioSpeed,
                        })
                      }
                      aria-label="朗读辨析例句"
                      className="shrink-0 rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {visibleCount < filtered.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 12)}
            className="rounded-xl border border-edge bg-surface px-5 py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
          >
            加载更多（剩余 {filtered.length - visibleCount} 组）
          </button>
        </div>
      )}
    </div>
  );
};
