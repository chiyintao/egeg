import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Flame,
  Plus,
  RotateCw,
  Search,
  Volume2,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { Badge, Card, FreqBadge, HighlightText } from '@/components/ui/primitives';
import { useAppStore } from '@/stores/useAppStore';
import type { ExamFreqTier, PolysemyItem } from '@/types';

const FREQ_FILTERS: Array<{ key: ExamFreqTier | 'all'; label: string }> = [
  { key: 'all', label: '全部考频' },
  { key: 'S', label: 'S 级' },
  { key: 'A', label: 'A 级' },
  { key: 'B', label: 'B 级' },
  { key: 'C', label: 'C 级' },
];

export const PolysemyArena: React.FC = () => {
  const polysemyTraps = useAppStore((s) => s.polysemyTraps);
  const progressMap = useAppStore((s) => s.progressMap);
  const settings = useAppStore((s) => s.settings);
  const toggleStarred = useAppStore((s) => s.toggleStarred);
  const toggleMastered = useAppStore((s) => s.toggleMastered);
  const pushWordToStudy = useAppStore((s) => s.pushWordToStudy);
  const showToast = useAppStore((s) => s.showToast);

  const [query, setQuery] = useState('');
  const [freqFilter, setFreqFilter] = useState<ExamFreqTier | 'all'>('all');
  const [hideMastered, setHideMastered] = useState(false);
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [visibleCount, setVisibleCount] = useState(24);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return polysemyTraps.filter((item) => {
      if (freqFilter !== 'all' && item.examFreq !== freqFilter) return false;
      if (hideMastered && item.wordId && progressMap[item.wordId]?.mastered) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.commonCn.toLowerCase().includes(q) ||
        item.examCn.toLowerCase().includes(q) ||
        item.tip.toLowerCase().includes(q)
      );
    });
  }, [polysemyTraps, query, freqFilter, hideMastered, progressMap]);

  const masteredCount = useMemo(
    () =>
      polysemyTraps.filter((item) => item.wordId && progressMap[item.wordId]?.mastered).length,
    [polysemyTraps, progressMap],
  );

  const toggleFlip = (id: string): void => {
    audioEngine.playEffect('flip', settings.soundEffects);
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRevealAll = (): void => {
    const next: Record<string, boolean> = {};
    for (const item of filtered.slice(0, visibleCount)) {
      next[item.id] = true;
    }
    setFlippedIds(next);
  };

  const handleResetAll = (): void => {
    setFlippedIds({});
  };

  const handlePush = async (e: React.MouseEvent, item: PolysemyItem): Promise<void> => {
    e.stopPropagation();
    if (!item.wordId) {
      showToast('该词条未关联核心词库 ID，仅支持卡片复习', 'info');
      return;
    }
    await pushWordToStudy(item.wordId);
    showToast(`已将熟词僻义「${item.word}」推送至 FSRS 复习队列`, 'success');
  };

  const handleStar = async (e: React.MouseEvent, item: PolysemyItem): Promise<void> => {
    e.stopPropagation();
    if (!item.wordId) return;
    const next = await toggleStarred(item.wordId);
    showToast(next ? `已收藏「${item.word}」` : `已取消收藏「${item.word}」`, 'info');
  };

  const handleMaster = async (e: React.MouseEvent, item: PolysemyItem): Promise<void> => {
    e.stopPropagation();
    if (!item.wordId) return;
    const next = await toggleMastered(item.wordId);
    showToast(next ? `已斩词掌握「${item.word}」` : `已恢复学习「${item.word}」`, 'success');
  };

  const displayed = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <Card padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(24);
              }}
              placeholder="搜索熟词僻义英文 / 常见义 / 陷阱义…"
              className="w-full rounded-xl border border-edge bg-subtle/60 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted outline-none transition-colors focus:border-accent focus:bg-surface"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl bg-subtle p-1">
              {FREQ_FILTERS.map((f) => {
                const active = freqFilter === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => {
                      setFreqFilter(f.key);
                      setVisibleCount(24);
                    }}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium transition-all"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--accent-primary)',
                            boxShadow: 'var(--shadow-xs)',
                          }
                        : { color: 'var(--text-muted)' }
                    }
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setHideMastered((v) => !v)}
              className="rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors"
              style={
                hideMastered
                  ? {
                      backgroundColor: 'var(--accent-emerald-soft)',
                      borderColor: 'var(--accent-emerald-border)',
                      color: 'var(--accent-emerald)',
                    }
                  : {
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-secondary)',
                    }
              }
            >
              仅看未掌握
            </button>

            <button
              type="button"
              onClick={handleRevealAll}
              className="rounded-xl border border-edge bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-edge-strong hover:text-ink"
            >
              全部翻开
            </button>
            <button
              type="button"
              onClick={handleResetAll}
              className="rounded-xl border border-edge bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary hover:border-edge-strong hover:text-ink"
            >
              全部合上
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-edge-subtle pt-2.5 text-xs text-ink-muted">
          <span>
            命中 <strong className="font-mono-tech text-ink">{filtered.length}</strong> 条 · 共收录{' '}
            <span className="font-mono-tech">{polysemyTraps.length}</span> 条考研英语一熟词僻义
          </span>
          <span className="font-mono-tech">
            已掌握 {masteredCount} / {polysemyTraps.length}
          </span>
        </div>
      </Card>

      {/* Flip Card Grid */}
      {displayed.length === 0 ? (
        <Card className="py-12 text-center text-sm text-ink-muted">
          未找到符合筛选条件的熟词僻义词条，请尝试放宽关键词或筛选。
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {displayed.map((item) => {
            const isFlipped = Boolean(flippedIds[item.id]);
            const progress = item.wordId ? progressMap[item.wordId] : undefined;
            const isStarred = Boolean(progress?.starred);
            const isMastered = Boolean(progress?.mastered);

            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => toggleFlip(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleFlip(item.id);
                  }
                }}
                className="flip-scene group h-[268px] cursor-pointer text-left outline-none"
                aria-label={`${item.word} 熟词僻义翻转卡片`}
              >
                <div className={`flip-card h-full ${isFlipped ? 'is-flipped' : ''}`}>
                  {/* FRONT: Common meaning trap setup */}
                  <div className="flip-face absolute inset-0 flex flex-col justify-between rounded-2xl border border-edge-subtle bg-surface p-5 shadow-sm transition-colors group-hover:border-edge-strong">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {item.examFreq && <FreqBadge tier={item.examFreq} compact />}
                          <Badge tone="crimson">
                            <Flame className="h-2.5 w-2.5" />
                            真题陷阱
                          </Badge>
                          {isMastered && <Badge tone="emerald">已掌握</Badge>}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void audioEngine.speakWord(item.word, {
                              accent: settings.accent,
                              rate: settings.audioSpeed,
                            });
                          }}
                          aria-label={`发音 ${item.word}`}
                          className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-4">
                        <h3 className="font-editorial text-3xl font-bold text-ink">
                          {item.word}
                        </h3>
                        <p className="mt-1 font-mono-tech text-xs text-ink-muted">
                          /{item.usphone}/ · {item.pos}
                        </p>
                      </div>

                      <div className="mt-5 rounded-xl bg-subtle px-3.5 py-2.5">
                        <div className="text-[11px] text-ink-muted">高频常见义（你以为它考…）</div>
                        <div className="mt-1 text-sm font-medium text-ink-secondary">
                          {item.commonCn}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-ink-muted">
                      <span className="truncate">{item.source ?? '点击翻转揭晓考研陷阱义'}</span>
                      <span className="inline-flex shrink-0 items-center gap-1 font-medium" style={{ color: 'var(--accent-primary)' }}>
                        <RotateCw className="h-3.5 w-3.5" />
                        翻面揭秘
                      </span>
                    </div>
                  </div>

                  {/* BACK: Exam Trap meaning + authentic sentence + tip + actions */}
                  <div
                    className="flip-face flip-face-back absolute inset-0 flex flex-col justify-between rounded-2xl border p-5 shadow-md"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--accent-crimson-border)',
                    }}
                  >
                    <div className="space-y-2.5 overflow-hidden">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-editorial text-lg font-bold text-ink">
                          {item.word}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: 'var(--accent-crimson-soft)',
                            color: 'var(--accent-crimson)',
                          }}
                        >
                          考研英一陷阱义
                        </span>
                      </div>

                      <div
                        className="rounded-xl border px-3 py-2 text-sm font-bold leading-snug"
                        style={{
                          backgroundColor: 'var(--accent-crimson-soft)',
                          borderColor: 'var(--accent-crimson-border)',
                          color: 'var(--accent-crimson)',
                        }}
                      >
                        {item.examCn}
                      </div>

                      <p className="text-xs leading-relaxed text-ink-secondary line-clamp-2">
                        {item.tip}
                      </p>

                      <div className="rounded-xl bg-subtle px-3 py-2 text-xs leading-relaxed">
                        <p className="font-editorial text-ink line-clamp-2">
                          <HighlightText text={item.sentenceEn} targetWord={item.word} />
                        </p>
                        <p className="mt-1 text-[11px] text-ink-muted line-clamp-1">
                          {item.sentenceCn}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-edge-subtle">
                      <div className="flex items-center gap-1.5">
                        {item.wordId && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => void handlePush(e, item)}
                              title="加入 FSRS 队列强化"
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-ink-inverse hover:opacity-90"
                              style={{ backgroundColor: 'var(--accent-primary)' }}
                            >
                              <Plus className="h-3 w-3" />
                              加学习
                            </button>
                            <button
                              type="button"
                              onClick={(e) => void handleStar(e, item)}
                              title={isStarred ? '取消星标' : '星标收藏'}
                              aria-label={isStarred ? '取消星标' : '星标收藏'}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-edge bg-surface"
                              style={isStarred ? { color: 'var(--accent-amber)', borderColor: 'var(--accent-amber-border)' } : { color: 'var(--text-muted)' }}
                            >
                              <Bookmark className={`h-3 w-3 ${isStarred ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => void handleMaster(e, item)}
                              title={isMastered ? '取消已掌握' : '标记已掌握'}
                              aria-label={isMastered ? '取消已掌握' : '标记已掌握'}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-edge bg-surface"
                              style={isMastered ? { color: 'var(--accent-emerald)', borderColor: 'var(--accent-emerald-border)' } : { color: 'var(--text-muted)' }}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void audioEngine.speakSentence(item.sentenceEn, {
                            accent: settings.accent,
                            rate: settings.audioSpeed,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-ink-muted hover:bg-subtle hover:text-ink"
                      >
                        <Volume2 className="h-3 w-3" />
                        读例句
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {visibleCount < filtered.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 24)}
            className="rounded-xl border border-edge bg-surface px-5 py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
          >
            加载更多（剩余 {filtered.length - visibleCount} 条）
          </button>
        </div>
      )}
    </div>
  );
};
