import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  RotateCcw,
  Search,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { useAppStore } from '@/stores/useAppStore';
import type { ExamFreqTier, VocabWord, WordStatusFilter } from '@/types';
import {
  getStatusLabel,
  getTierBadgeStyle,
  isEditableTarget,
  splitSentenceWithHighlight,
  summarizeMeanings,
} from '../study/studyHelpers';

const PAGE_SIZE = 50;

const STATUS_FILTERS: readonly { id: WordStatusFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'new', label: '未学' },
  { id: 'learning', label: '学习中' },
  { id: 'review', label: '复习中' },
  { id: 'mastered', label: '已掌握' },
  { id: 'leech', label: '顽固词' },
  { id: 'polysemy', label: '熟词僻义' },
  { id: 'starred', label: '已收藏' },
] as const;

const TIER_FILTERS: readonly { id: ExamFreqTier | 'all'; label: string }[] = [
  { id: 'all', label: '全考频' },
  { id: 'S', label: 'S' },
  { id: 'A', label: 'A' },
  { id: 'B', label: 'B' },
  { id: 'C', label: 'C' },
] as const;

export const FlashWordList: React.FC = () => {
  const words = useAppStore((s) => s.words);
  const progressMap = useAppStore((s) => s.progressMap);
  const settings = useAppStore((s) => s.settings);
  const toggleStarred = useAppStore((s) => s.toggleStarred);
  const toggleMastered = useAppStore((s) => s.toggleMastered);
  const pushWordToStudy = useAppStore((s) => s.pushWordToStudy);
  const navigate = useAppStore((s) => s.navigate);

  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<ExamFreqTier | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<WordStatusFilter>('all');
  const [maskCn, setMaskCn] = useState(false);
  const [maskEn, setMaskEn] = useState(false);
  const [onlyPolysemy, setOnlyPolysemy] = useState(false);

  const [page, setPage] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [peekIds, setPeekIds] = useState<Record<string, boolean>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Fast in-memory filtering over all 5,615+ words
  const filteredWords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return words.filter((w) => {
      if (tierFilter !== 'all' && w.examFreq !== tierFilter) return false;
      if (onlyPolysemy && !w.polysemyTrap) return false;

      const prog = progressMap[w.id];
      if (statusFilter !== 'all') {
        if (statusFilter === 'starred' && !prog?.starred) return false;
        if (statusFilter === 'leech' && !prog?.leech) return false;
        if (statusFilter === 'polysemy' && !w.polysemyTrap) return false;
        if (statusFilter === 'new' && prog && prog.status !== 'new') return false;
        if (statusFilter === 'learning' && (!prog || (prog.status !== 'learning' && prog.status !== 'relearning'))) return false;
        if (statusFilter === 'review' && (!prog || prog.status !== 'review' || prog.mastered)) return false;
        if (statusFilter === 'mastered' && (!prog || !prog.mastered)) return false;
      }

      if (!q) return true;
      if (w.word.toLowerCase().includes(q)) return true;
      if (w.translations.some((t) => t.cn.toLowerCase().includes(q))) return true;
      if (w.phrases.some((p) => p.en.toLowerCase().includes(q) || p.cn.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [words, progressMap, query, tierFilter, statusFilter, onlyPolysemy]);

  const totalPages = Math.max(1, Math.ceil(filteredWords.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageWords = useMemo(
    () => filteredWords.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filteredWords, safePage],
  );

  // Reset to page 0 when filters change
  useEffect(() => {
    setPage(0);
    setSelectedIdx(0);
    setExpandedId(null);
  }, [query, tierFilter, statusFilter, onlyPolysemy]);

  const togglePeek = useCallback((id: string) => {
    setPeekIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handlePronounce = useCallback(
    (word: VocabWord, accent = settings.accent) => {
      void audioEngine.speakWord(word.word, { accent, rate: settings.audioSpeed });
    },
    [settings.accent, settings.audioSpeed],
  );

  const handlePushToReview = useCallback(
    async (wordId: string) => {
      await pushWordToStudy(wordId);
      audioEngine.playEffect('tick', settings.soundEffects);
    },
    [pushWordToStudy, settings.soundEffects],
  );

  // Keep selected row scrolled nicely into view during keyboard navigation
  useEffect(() => {
    const active = pageWords[selectedIdx];
    if (!active) return;
    rowRefs.current[active.id]?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedIdx, pageWords]);

  // Keyboard-first list navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isEditableTarget(e.target)) return;
      if (pageWords.length === 0) return;

      const key = e.key.toLowerCase();
      const activeWord = pageWords[selectedIdx];

      if (e.key === 'ArrowDown' || key === 'j') {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(pageWords.length - 1, i + 1));
        return;
      }
      if (e.key === 'ArrowUp' || key === 'k') {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
        return;
      }
      if (!activeWord) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePeek(activeWord.id);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        setExpandedId((id) => (id === activeWord.id ? null : activeWord.id));
        return;
      }
      if (key === 'r') {
        e.preventDefault();
        handlePronounce(activeWord);
        return;
      }
      if (key === 'f' || key === 's') {
        e.preventDefault();
        void toggleStarred(activeWord.id);
        return;
      }
      if (key === 'm') {
        e.preventDefault();
        void toggleMastered(activeWord.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pageWords, selectedIdx, togglePeek, handlePronounce, toggleStarred, toggleMastered]);

  return (
    <div className="space-y-4">
      {/* Sticky Filter & Mask Control Panel */}
      <div className="space-y-3 rounded-2xl border border-edge-subtle bg-surface p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Search box */}
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索英文单词、中文释义或常用短语…"
              className="w-full rounded-xl border border-edge-subtle bg-subtle py-2 pl-9 pr-8 text-sm text-ink placeholder:text-ink-muted focus:border-edge-strong focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* One-click Mask Toggles */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMaskCn((v) => !v);
                setPeekIds({});
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all"
              style={
                maskCn
                  ? {
                      backgroundColor: 'var(--accent-primary)',
                      borderColor: 'var(--accent-primary)',
                      color: 'var(--text-inverse)',
                    }
                  : {
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }
              }
            >
              {maskCn ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              遮盖中文
            </button>

            <button
              type="button"
              onClick={() => {
                setMaskEn((v) => !v);
                setPeekIds({});
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all"
              style={
                maskEn
                  ? {
                      backgroundColor: 'var(--accent-sky)',
                      borderColor: 'var(--accent-sky)',
                      color: 'var(--text-inverse)',
                    }
                  : {
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }
              }
            >
              {maskEn ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              遮盖英文
            </button>

            <button
              type="button"
              onClick={() => setOnlyPolysemy((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all"
              style={
                onlyPolysemy
                  ? {
                      backgroundColor: 'var(--accent-crimson)',
                      borderColor: 'var(--accent-crimson)',
                      color: 'var(--text-inverse)',
                    }
                  : {
                      backgroundColor: 'var(--accent-crimson-soft)',
                      borderColor: 'var(--accent-crimson-border)',
                      color: 'var(--accent-crimson)',
                    }
              }
            >
              <Flame className="h-3.5 w-3.5" />
              仅看熟词僻义
            </button>
          </div>
        </div>

        {/* Tier + Status Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {STATUS_FILTERS.map((sf) => {
              const active = statusFilter === sf.id;
              return (
                <button
                  key={sf.id}
                  type="button"
                  onClick={() => setStatusFilter(sf.id)}
                  className="rounded-lg px-2.5 py-1 text-xs font-medium transition-colors"
                  style={
                    active
                      ? { backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  {sf.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            {TIER_FILTERS.map((tf) => {
              const active = tierFilter === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTierFilter(tf.id)}
                  className="rounded-lg px-2.5 py-1 font-mono-tech text-xs font-bold transition-colors"
                  style={
                    active
                      ? { backgroundColor: 'var(--bg-muted)', color: 'var(--text-primary)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  {tf.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Pagination & Slice Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-ink-muted">
        <div className="flex items-center gap-3">
          <span>
            共筛选出 <strong className="font-mono-tech text-ink">{filteredWords.length.toLocaleString()}</strong> 词
          </span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <span className="ky-kbd">↑↓</span> 选择
            <span className="ml-1 ky-kbd">Space</span> 偷看
            <span className="ml-1 ky-kbd">R</span> 发音
            <span className="ml-1 ky-kbd">M</span> 斩词
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => {
              setPage((p) => Math.max(0, p - 1));
              setSelectedIdx(0);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-edge bg-surface text-ink-secondary disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-2 font-mono-tech text-xs font-semibold text-ink">
            {safePage + 1} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => {
              setPage((p) => Math.min(totalPages - 1, p + 1));
              setSelectedIdx(0);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-edge bg-surface text-ink-secondary disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Compact List Rows (50 words per slice for buttery 60fps scrolling) */}
      <div className="overflow-hidden rounded-2xl border border-edge-subtle bg-surface shadow-xs">
        {pageWords.length === 0 ? (
          <div className="py-16 text-center">
            <BookOpen className="mx-auto mb-3 h-9 w-9 text-ink-muted" />
            <p className="text-sm font-medium text-ink">没有符合当前筛选条件的单词</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setTierFilter('all');
                setStatusFilter('all');
                setOnlyPolysemy(false);
              }}
              className="mt-3 rounded-lg bg-subtle px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink"
            >
              重置所有筛选
            </button>
          </div>
        ) : (
          <div className="divide-y divide-edge-subtle">
            {pageWords.map((word, idx) => {
              const prog = progressMap[word.id];
              const isSelected = idx === selectedIdx;
              const isExpanded = expandedId === word.id;
              const isPeeked = Boolean(peekIds[word.id]);
              const tierStyle = getTierBadgeStyle(word.examFreq);
              const statusStyle = getStatusLabel(prog);
              const shouldHideCn = maskCn && !isPeeked;
              const shouldHideEn = maskEn && !isPeeked;

              return (
                <div
                  key={word.id}
                  ref={(el) => {
                    rowRefs.current[word.id] = el;
                  }}
                  style={
                    isSelected
                      ? { backgroundColor: 'var(--accent-primary-soft)' }
                      : undefined
                  }
                  className="transition-colors"
                >
                  {/* Main Row */}
                  <div
                    onClick={() => {
                      setSelectedIdx(idx);
                      if (maskCn || maskEn) {
                        togglePeek(word.id);
                      } else {
                        setExpandedId(isExpanded ? null : word.id);
                      }
                    }}
                    className="group flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-subtle/60"
                  >
                    {/* Tier Badge + Rank */}
                    <div className="flex w-12 shrink-0 flex-col items-center gap-0.5">
                      <span
                        className="rounded border px-1.5 py-0.5 font-mono-tech text-[10px] font-bold leading-none"
                        style={{
                          backgroundColor: tierStyle.bg,
                          color: tierStyle.color,
                          borderColor: tierStyle.border,
                        }}
                      >
                        {word.examFreq}
                      </span>
                      <span className="font-mono-tech text-[10px] text-ink-muted">
                        #{word.rank}
                      </span>
                    </div>

                    {/* Headword + IPA */}
                    <div className="min-w-[140px] max-w-[210px] flex-1 sm:flex-none sm:w-[190px]">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-editorial text-base font-bold transition-all ${
                            shouldHideEn
                              ? 'select-none rounded bg-muted-bg px-2 text-transparent blur-[5px] group-hover:bg-transparent group-hover:text-ink group-hover:blur-none'
                              : 'text-ink'
                          }`}
                        >
                          {word.word}
                        </span>
                        {word.polysemyTrap && (
                          <span
                            title="熟词僻义"
                            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                            style={{
                              backgroundColor: 'var(--accent-crimson-soft)',
                              color: 'var(--accent-crimson)',
                            }}
                          >
                            <Flame className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                      <div className="truncate font-mono-tech text-[11px] text-ink-muted">
                        /{settings.accent === 'uk' ? word.ukphone : word.usphone}/
                      </div>
                    </div>

                    {/* Chinese Meanings (Mask-aware) */}
                    <div className="min-w-0 flex-1">
                      <div
                        className={`truncate text-sm transition-all ${
                          shouldHideCn
                            ? 'inline-block max-w-full select-none rounded-md bg-muted-bg px-2 text-transparent blur-[6px] group-hover:bg-transparent group-hover:text-ink-secondary group-hover:blur-none'
                            : 'text-ink-secondary'
                        }`}
                      >
                        {summarizeMeanings(word, 2)}
                      </div>
                    </div>

                    {/* Status Pill (desktop) */}
                    <span
                      className="hidden shrink-0 rounded-md px-2 py-0.5 text-[10px] font-medium md:inline-block"
                      style={{ backgroundColor: statusStyle.bg, color: statusStyle.color }}
                    >
                      {statusStyle.label}
                    </span>

                    {/* Per-row Quick Actions */}
                    <div
                      className="flex shrink-0 items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handlePronounce(word)}
                        title="发音 (R)"
                        aria-label={`朗读 ${word.word}`}
                        className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void toggleStarred(word.id)}
                        title="标星 (F)"
                        aria-label={`收藏 ${word.word}`}
                        className="rounded-lg p-1.5 transition-colors hover:bg-subtle"
                        style={{
                          color: prog?.starred ? 'var(--accent-amber)' : 'var(--text-muted)',
                        }}
                      >
                        <Star className={`h-3.5 w-3.5 ${prog?.starred ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handlePushToReview(word.id)}
                        title="不熟，推入今日复习"
                        className="hidden rounded-lg border border-edge-subtle bg-subtle px-2 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink sm:inline-flex sm:items-center sm:gap-1"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>推入复习</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void toggleMastered(word.id)}
                        title="斩词 / 标记掌握 (M)"
                        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors"
                        style={
                          prog?.mastered
                            ? {
                                backgroundColor: 'var(--accent-emerald-soft)',
                                borderColor: 'var(--accent-emerald-border)',
                                color: 'var(--accent-emerald)',
                              }
                            : {
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-muted)',
                              }
                        }
                      >
                        <Check className="h-3 w-3" />
                        <span className="hidden sm:inline">{prog?.mastered ? '已斩' : '斩词'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : word.id)}
                        title="展开详情 (Enter)"
                        className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                      >
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Inline Expanded Detail Drawer */}
                  {isExpanded && (
                    <div className="space-y-3 border-t border-edge-subtle bg-elevated px-5 py-4 text-xs animate-fade-up sm:px-16">
                      <div className="space-y-1">
                        {word.translations.map((tr, i) => (
                          <div key={i} className="flex items-baseline gap-2">
                            <span className="w-10 shrink-0 font-mono-tech italic text-ink-muted">
                              {tr.pos}
                            </span>
                            <span className="text-sm text-ink">{tr.cn}</span>
                            {tr.isExamTrap && (
                              <span
                                className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                                style={{
                                  backgroundColor: 'var(--accent-crimson-soft)',
                                  color: 'var(--accent-crimson)',
                                }}
                              >
                                熟词僻义
                              </span>
                            )}
                          </div>
                        ))}
                      </div>

                      {word.polysemyTrap && (
                        <div
                          className="rounded-xl border px-3 py-2"
                          style={{
                            backgroundColor: 'var(--accent-crimson-soft)',
                            borderColor: 'var(--accent-crimson-border)',
                          }}
                        >
                          <span className="font-semibold" style={{ color: 'var(--accent-crimson)' }}>
                            僻义对比：
                          </span>
                          <span className="text-ink-secondary">
                            常见义「{word.polysemyTrap.commonCn}」→ 真题考义「{word.polysemyTrap.examCn}」
                          </span>
                          {word.polysemyTrap.tip && (
                            <span className="ml-2 text-ink-muted">{word.polysemyTrap.tip}</span>
                          )}
                        </div>
                      )}

                      {word.sentences[0] && (
                        <div className="rounded-xl border border-edge-subtle bg-surface p-3">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-editorial text-sm leading-relaxed text-ink">
                              {splitSentenceWithHighlight(word.sentences[0].en, word.word).map(
                                (seg, i) =>
                                  seg.isMatch ? (
                                    <mark
                                      key={i}
                                      className="rounded px-0.5 font-semibold"
                                      style={{
                                        backgroundColor: 'var(--accent-primary-soft)',
                                        color: 'var(--accent-primary)',
                                      }}
                                    >
                                      {seg.text}
                                    </mark>
                                  ) : (
                                    <React.Fragment key={i}>{seg.text}</React.Fragment>
                                  ),
                              )}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                void audioEngine.speakSentence(word.sentences[0].en, {
                                  accent: settings.accent,
                                  rate: settings.audioSpeed,
                                })
                              }
                              className="shrink-0 rounded p-1 text-ink-muted hover:bg-subtle hover:text-ink"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="mt-1 text-ink-secondary">{word.sentences[0].cn}</p>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {word.remMethod ? (
                          <span className="text-ink-muted">助记：{word.remMethod}</span>
                        ) : (
                          <span />
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handlePushToReview(word.id)}
                            className="rounded-lg bg-subtle px-2.5 py-1 font-medium text-ink-secondary hover:text-ink sm:hidden"
                          >
                            推入复习
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('dictionary', { focusWordId: word.id })}
                            className="rounded-lg px-2.5 py-1 font-medium"
                            style={{
                              backgroundColor: 'var(--accent-primary-soft)',
                              color: 'var(--accent-primary)',
                            }}
                          >
                            打开完整词典 →
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-1">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => {
              setPage((p) => Math.max(0, p - 1));
              setSelectedIdx(0);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-edge bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            上一组
          </button>
          <span className="px-3 font-mono-tech text-xs text-ink-muted">
            第 {safePage * PAGE_SIZE + 1}–{Math.min(filteredWords.length, (safePage + 1) * PAGE_SIZE)} 词
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => {
              setPage((p) => Math.min(totalPages - 1, p + 1));
              setSelectedIdx(0);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-edge bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary disabled:opacity-40"
          >
            下一组
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
