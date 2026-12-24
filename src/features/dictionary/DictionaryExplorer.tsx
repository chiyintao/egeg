import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookMarked,
  CheckCircle2,
  Flame,
  Lightbulb,
  Network,
  Plus,
  RotateCcw,
  Save,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { Badge, Card, FreqBadge, HighlightText } from '@/components/ui/primitives';
import { fsrsEngine } from '@/engine/fsrsEngine';
import { useAppStore } from '@/stores/useAppStore';
import type { ExamFreqTier, VocabWord, WordProgress, WordStatusFilter } from '@/types';

type QuickChipKey =
  | 'all'
  | 'S'
  | 'A'
  | 'B'
  | 'C'
  | 'polysemy'
  | 'starred'
  | 'leech'
  | 'mastered'
  | 'new';

const QUICK_CHIPS: readonly { key: QuickChipKey; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'S', label: 'S 级' },
  { key: 'A', label: 'A 级' },
  { key: 'B', label: 'B 级' },
  { key: 'C', label: 'C 级' },
  { key: 'polysemy', label: '熟词僻义' },
  { key: 'starred', label: '已收藏' },
  { key: 'leech', label: '顽固词' },
  { key: 'mastered', label: '已掌握' },
  { key: 'new', label: '未学' },
];

type SortKey = 'rank' | 'alpha' | 'due' | 'lapses';

const STATUS_BADGE_META: Record<
  WordProgress['status'],
  { label: string; tone: 'neutral' | 'amber' | 'sky' | 'crimson' | 'emerald' }
> = {
  new: { label: '未学', tone: 'neutral' },
  learning: { label: '初学中', tone: 'amber' },
  review: { label: '巩固中', tone: 'sky' },
  relearning: { label: '重学中', tone: 'crimson' },
  mastered: { label: '已掌握', tone: 'emerald' },
};

export const DictionaryExplorer: React.FC = () => {
  const words = useAppStore((s) => s.words);
  const wordById = useAppStore((s) => s.wordById);
  const progressMap = useAppStore((s) => s.progressMap);
  const notesMap = useAppStore((s) => s.notesMap);
  const settings = useAppStore((s) => s.settings);
  const focusedWordId = useAppStore((s) => s.focusedWordId);
  const setFocusedWordId = useAppStore((s) => s.setFocusedWordId);
  const toggleStarred = useAppStore((s) => s.toggleStarred);
  const toggleMastered = useAppStore((s) => s.toggleMastered);
  const pushWordToStudy = useAppStore((s) => s.pushWordToStudy);
  const saveWordNote = useAppStore((s) => s.saveWordNote);
  const resetWordProgress = useAppStore((s) => s.resetWordProgress);
  const showToast = useAppStore((s) => s.showToast);

  const [query, setQuery] = useState('');
  const [chip, setChip] = useState<QuickChipKey>('all');
  const [sortBy, setSortBy] = useState<SortKey>('rank');
  const [pageSize, setPageSize] = useState(60);
  const [selectedId, setSelectedId] = useState<string | null>(() => focusedWordId ?? words[0]?.id ?? null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  // Quick lowercase map for cognate / synonym clicking
  const wordByText = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of words) {
      map.set(w.word.toLowerCase(), w);
    }
    return map;
  }, [words]);

  // Honor external focus requests (e.g. from WordLookupPopover)
  useEffect(() => {
    if (focusedWordId && wordById[focusedWordId]) {
      setSelectedId(focusedWordId);
      setMobileDetailOpen(true);
      setFocusedWordId(null);
    }
  }, [focusedWordId, wordById, setFocusedWordId]);

  // Sync note draft whenever active word changes
  useEffect(() => {
    if (!selectedId) {
      setNoteDraft('');
      return;
    }
    setNoteDraft(notesMap[selectedId] ?? '');
  }, [selectedId, notesMap]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const freqFilter: ExamFreqTier | 'all' =
      chip === 'S' || chip === 'A' || chip === 'B' || chip === 'C' ? chip : 'all';
    const statusFilter: WordStatusFilter =
      chip === 'polysemy' ||
      chip === 'starred' ||
      chip === 'leech' ||
      chip === 'mastered' ||
      chip === 'new'
        ? chip
        : 'all';

    const list = words.filter((w) => {
      if (freqFilter !== 'all' && w.examFreq !== freqFilter) return false;
      const p = progressMap[w.id];
      if (statusFilter === 'polysemy' && !w.polysemyTrap && !w.tags.includes('熟词僻义')) {
        return false;
      }
      if (statusFilter === 'starred' && !p?.starred) return false;
      if (statusFilter === 'leech' && !p?.leech) return false;
      if (statusFilter === 'mastered' && !p?.mastered) return false;
      if (statusFilter === 'new' && p && p.state !== 0 && p.reps > 0) return false;

      if (!q) return true;
      if (w.word.toLowerCase().includes(q)) return true;
      if (w.translations.some((t) => t.cn.toLowerCase().includes(q))) return true;
      if (w.phrases.some((ph) => ph.en.toLowerCase().includes(q) || ph.cn.toLowerCase().includes(q))) {
        return true;
      }
      return false;
    });

    // Prioritize exact match & prefix match when searching
    list.sort((a, b) => {
      if (q) {
        const aExact = a.word.toLowerCase() === q ? 0 : a.word.toLowerCase().startsWith(q) ? 1 : 2;
        const bExact = b.word.toLowerCase() === q ? 0 : b.word.toLowerCase().startsWith(q) ? 1 : 2;
        if (aExact !== bExact) return aExact - bExact;
      }
      if (sortBy === 'alpha') return a.word.localeCompare(b.word);
      if (sortBy === 'due') {
        const ad = progressMap[a.id]?.due ?? Number.MAX_SAFE_INTEGER;
        const bd = progressMap[b.id]?.due ?? Number.MAX_SAFE_INTEGER;
        return ad - bd;
      }
      if (sortBy === 'lapses') {
        const al = progressMap[a.id]?.lapses ?? 0;
        const bl = progressMap[b.id]?.lapses ?? 0;
        return bl - al || a.rank - b.rank;
      }
      return a.rank - b.rank;
    });

    return list;
  }, [words, progressMap, query, chip, sortBy]);

  const activeWord = selectedId ? wordById[selectedId] ?? null : filtered[0] ?? null;
  const activeProgress = activeWord ? progressMap[activeWord.id] : undefined;
  const retrievability =
    activeProgress && activeProgress.reps > 0
      ? Math.round(fsrsEngine.getRetrievability(activeProgress) * 100)
      : null;

  const handleSelectWord = (wordId: string): void => {
    setSelectedId(wordId);
    setMobileDetailOpen(true);
  };

  const handleJumpByText = (text: string): void => {
    const match = wordByText.get(text.toLowerCase().trim());
    if (match) {
      setSelectedId(match.id);
      setMobileDetailOpen(true);
    } else {
      void audioEngine.speakWord(text, { accent: settings.accent, rate: settings.audioSpeed });
      showToast(`「${text}」不在主词表中，已为你朗读发音`, 'info');
    }
  };

  const handleSaveNote = async (): Promise<void> => {
    if (!activeWord) return;
    await saveWordNote(activeWord.id, noteDraft.trim());
    showToast(noteDraft.trim() ? `已保存「${activeWord.word}」的个人笔记` : '已清空个人笔记', 'success');
  };

  const displayedList = filtered.slice(0, pageSize);

  const renderDetailPanel = (word: VocabWord): React.ReactElement => {
    const p = progressMap[word.id];
    const statusMeta = STATUS_BADGE_META[p?.status ?? 'new'];

    return (
      <div className="space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-editorial text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                {word.word}
              </h2>
              <FreqBadge tier={word.examFreq} />
              <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
              {p?.leech && <Badge tone="crimson">顽固词 · 忘 {p.lapses} 次</Badge>}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void audioEngine.speakWord(word.word, { accent: 'us', rate: settings.audioSpeed })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-subtle px-2.5 py-1 font-mono-tech text-xs text-ink-secondary transition-colors hover:bg-muted-bg hover:text-ink"
              >
                <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                美 /{word.usphone}/
              </button>
              <button
                type="button"
                onClick={() =>
                  void audioEngine.speakWord(word.word, { accent: 'uk', rate: settings.audioSpeed })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-subtle px-2.5 py-1 font-mono-tech text-xs text-ink-secondary transition-colors hover:bg-muted-bg hover:text-ink"
              >
                <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-emerald)' }} />
                英 /{word.ukphone}/
              </button>
              <span className="font-mono-tech text-[11px] text-ink-muted">
                考频序 #{word.rank}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileDetailOpen(false)}
            aria-label="关闭详情"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action Strip */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void pushWordToStudy(word.id);
              showToast(`已将「${word.word}」排入 FSRS 学习队列`, 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-ink-inverse hover:opacity-90"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            加入 FSRS 队列
          </button>

          <button
            type="button"
            onClick={() => {
              void toggleStarred(word.id).then((starred) => {
                showToast(starred ? `已收藏「${word.word}」` : `已取消收藏「${word.word}」`, 'info');
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors"
            style={
              p?.starred
                ? {
                    backgroundColor: 'var(--accent-amber-soft)',
                    borderColor: 'var(--accent-amber-border)',
                    color: 'var(--accent-amber)',
                  }
                : {
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            <Bookmark className={`h-3.5 w-3.5 ${p?.starred ? 'fill-current' : ''}`} />
            {p?.starred ? '已星标' : '星标收藏'}
          </button>

          <button
            type="button"
            onClick={() => {
              void toggleMastered(word.id).then((mastered) => {
                showToast(mastered ? `已斩词掌握「${word.word}」` : `已恢复学习「${word.word}」`, 'success');
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors"
            style={
              p?.mastered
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
            <CheckCircle2 className="h-3.5 w-3.5" />
            {p?.mastered ? '已掌握' : '标记掌握'}
          </button>

          {p && (
            <button
              type="button"
              onClick={() => {
                void resetWordProgress(word.id);
                showToast(`已重置「${word.word}」的学习进度`, 'info');
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-edge bg-surface px-2.5 py-2 text-xs text-ink-muted hover:border-edge-strong hover:text-ink"
              title="重置该词 FSRS 记忆状态"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重置
            </button>
          )}
        </div>

        {/* Word Memory Lifecycle Bar */}
        {(() => {
          const stability = p?.stability ?? 0;
          const stageIdx =
            !p || p.reps === 0
              ? 0
              : p.mastered || stability >= 21
                ? 3
                : stability >= 3
                  ? 2
                  : 1;
          const stages = [
            { label: '未学', sub: '待启程', color: 'var(--border-strong)' },
            { label: '短期记忆', sub: 'S < 3 天', color: 'var(--accent-amber)' },
            { label: '中期巩固', sub: '3–21 天', color: 'var(--accent-sky)' },
            { label: '长期烙印', sub: 'S ≥ 21 天', color: 'var(--accent-emerald)' },
          ];
          return (
            <div className="rounded-2xl border border-edge-subtle bg-subtle/45 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-ink-secondary">单词记忆生命周期</span>
                <span className="font-mono-tech text-ink-muted">
                  当前阶段：{stages[stageIdx].label}
                  {p && p.reps > 0 ? ` · 稳定度 S=${stability.toFixed(1)}d` : ''}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {stages.map((st, idx) => {
                  const reached = idx <= stageIdx;
                  const current = idx === stageIdx;
                  return (
                    <div key={st.label} className="space-y-1">
                      <div
                        className="h-2 rounded-full transition-all"
                        style={{
                          backgroundColor: reached ? st.color : 'var(--bg-muted)',
                          opacity: current ? 1 : reached ? 0.55 : 0.7,
                        }}
                      />
                      <div className="flex items-baseline justify-between gap-1 text-[10px]">
                        <span className={current ? 'font-bold text-ink' : 'text-ink-muted'}>
                          {st.label}
                        </span>
                        <span className="hidden font-mono-tech text-ink-muted sm:inline">
                          {st.sub}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* FSRS Memory Telemetry Bar */}
        {p && p.reps > 0 && (
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-edge-subtle bg-subtle/60 p-3 sm:grid-cols-4">
            <div>
              <div className="text-[10px] text-ink-muted">当前记忆留存率</div>
              <div className="font-mono-tech text-sm font-bold text-ink">
                {retrievability !== null ? `${retrievability}%` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-ink-muted">记忆稳定度 (S)</div>
              <div className="font-mono-tech text-sm font-bold text-ink">
                {p.stability.toFixed(1)} 天
              </div>
            </div>
            <div>
              <div className="text-[10px] text-ink-muted">复习 / 遗忘</div>
              <div className="font-mono-tech text-sm font-bold text-ink">
                {p.reps} / {p.lapses}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-ink-muted">下次复习间隔</div>
              <div className="font-mono-tech text-sm font-bold" style={{ color: 'var(--accent-primary)' }}>
                {p.mastered ? '已斩' : fsrsEngine.formatInterval(p.due)}
              </div>
            </div>
          </div>
        )}

        {/* Polysemy Trap Alert */}
        {word.polysemyTrap && (
          <div
            className="rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--accent-crimson-soft)',
              borderColor: 'var(--accent-crimson-border)',
            }}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--accent-crimson)' }}>
              <Flame className="h-4 w-4" />
              考研英语一 · 熟词僻义预警
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
              <div className="rounded-xl bg-surface/80 p-2.5">
                <div className="text-[10px] text-ink-muted">常见义</div>
                <div className="mt-0.5 font-medium text-ink-secondary">{word.polysemyTrap.commonCn}</div>
              </div>
              <div className="rounded-xl bg-surface/90 p-2.5">
                <div className="text-[10px]" style={{ color: 'var(--accent-crimson)' }}>
                  真题陷阱义
                </div>
                <div className="mt-0.5 font-bold" style={{ color: 'var(--accent-crimson)' }}>
                  {word.polysemyTrap.examCn}
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{word.polysemyTrap.tip}</p>
            {word.polysemyTrap.sentenceEn && (
              <div className="mt-2.5 rounded-xl bg-surface/75 px-3 py-2 text-xs">
                <p className="font-editorial text-ink">
                  <HighlightText text={word.polysemyTrap.sentenceEn} targetWord={word.word} />
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">{word.polysemyTrap.sentenceCn}</p>
              </div>
            )}
          </div>
        )}

        {/* PoS Translations */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">核心释义</h3>
          <div className="space-y-1.5 rounded-2xl border border-edge-subtle bg-subtle/40 p-3.5">
            {word.translations.map((tr, idx) => (
              <div key={idx} className="flex items-baseline gap-2.5 text-sm">
                <span className="w-10 shrink-0 font-mono-tech text-xs font-semibold text-ink-muted">
                  {tr.pos}
                </span>
                <span
                  className={tr.isExamTrap ? 'font-bold' : 'text-ink'}
                  style={tr.isExamTrap ? { color: 'var(--accent-crimson)' } : undefined}
                >
                  {tr.cn}
                  {tr.isExamTrap && (
                    <span
                      className="ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-crimson-soft)',
                        color: 'var(--accent-crimson)',
                      }}
                    >
                      僻义陷阱
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Example Sentences */}
        {word.sentences.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              真题与学术例句
            </h3>
            <div className="space-y-2.5">
              {word.sentences.map((s, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-edge-subtle bg-elevated p-3.5"
                >
                  <div className="space-y-1 text-sm">
                    <p className="font-editorial leading-relaxed text-ink">
                      <HighlightText text={s.en} targetWord={word.word} />
                    </p>
                    <p className="text-xs text-ink-muted">{s.cn}</p>
                    {s.source && (
                      <span className="inline-block rounded bg-subtle px-1.5 py-0.5 text-[10px] text-ink-muted">
                        {s.source}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void audioEngine.speakSentence(s.en, {
                        accent: settings.accent,
                        rate: settings.audioSpeed,
                      })
                    }
                    aria-label="朗读例句"
                    className="shrink-0 rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Phrases & Synonyms */}
        {word.phrases.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">常考短语搭配</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {word.phrases.slice(0, 8).map((ph, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-edge-subtle bg-subtle/50 px-3 py-2 text-xs"
                >
                  <div className="font-editorial font-semibold text-ink">{ph.en}</div>
                  <div className="mt-0.5 text-ink-muted">{ph.cn}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Clickable Cognate / relWords Tree */}
        {word.relWords.length > 0 && (
          <section className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <Network className="h-3.5 w-3.5" style={{ color: 'var(--accent-sky)' }} />
              同根词族谱（点击词条可联动跳转）
            </h3>
            <div className="space-y-2 rounded-2xl border border-edge-subtle bg-subtle/40 p-3.5">
              {word.relWords.map((group, gIdx) => (
                <div key={gIdx} className="space-y-1.5">
                  <div className="font-mono-tech text-[11px] font-semibold text-ink-muted">
                    {group.pos}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.words.map((cog) => {
                      const inCorpus = wordByText.has(cog.word.toLowerCase());
                      return (
                        <button
                          key={cog.word}
                          type="button"
                          onClick={() => handleJumpByText(cog.word)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-2.5 py-1.5 text-xs transition-colors hover:border-accent"
                          title={inCorpus ? '点击跳转到该词详情' : '点击听取发音'}
                        >
                          <span
                            className="font-editorial font-bold"
                            style={{ color: inCorpus ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                          >
                            {cog.word}
                          </span>
                          <span className="text-ink-muted">{cog.cn}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Synonyms */}
        {word.synonyms.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">近义替换</h3>
            <div className="flex flex-wrap gap-1.5">
              {word.synonyms.flatMap((g) => g.words).slice(0, 12).map((syn) => (
                <button
                  key={syn}
                  type="button"
                  onClick={() => handleJumpByText(syn)}
                  className="rounded-lg border border-edge bg-subtle/70 px-2.5 py-1 font-editorial text-xs font-medium text-ink-secondary transition-colors hover:border-accent hover:text-ink"
                >
                  {syn}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Memory Tip */}
        {word.remMethod && (
          <div
            className="rounded-2xl border p-3.5 text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--accent-amber-soft)',
              borderColor: 'var(--accent-amber-border)',
            }}
          >
            <div className="mb-1 flex items-center gap-1.5 font-semibold" style={{ color: 'var(--accent-amber)' }}>
              <Lightbulb className="h-3.5 w-3.5" />
              助记技巧
            </div>
            <p className="text-ink-secondary">{word.remMethod}</p>
          </div>
        )}

        {/* Personal Note Editor */}
        <section className="space-y-2 border-t border-edge-subtle pt-4">
          <div className="flex items-center justify-between">
            <label htmlFor="dict-word-note" className="text-xs font-semibold text-ink">
              个人学习笔记（自动本地持久化）
            </label>
            <button
              type="button"
              onClick={() => void handleSaveNote()}
              className="inline-flex items-center gap-1 rounded-lg bg-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-muted-bg hover:text-ink"
            >
              <Save className="h-3 w-3" />
              保存笔记
            </button>
          </div>
          <textarea
            id="dict-word-note"
            rows={3}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="记录易混淆辨析、真题年份、写作搭配或助记联想…"
            className="w-full rounded-xl border border-edge bg-subtle/50 p-3 text-xs leading-relaxed text-ink placeholder:text-ink-muted outline-none transition-colors focus:border-accent focus:bg-surface"
          />
        </section>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Search & Multi-filter bar */}
      <Card padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPageSize(60);
              }}
              placeholder="瞬时检索 5,600+ 考研词汇（英文、中文释义或常考短语）…"
              className="w-full rounded-xl border border-edge bg-subtle/60 py-2.5 pl-10 pr-3 text-sm text-ink placeholder:text-ink-muted outline-none transition-colors focus:border-accent focus:bg-surface"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="排序方式"
            className="rounded-xl border border-edge bg-surface px-3 py-2.5 text-xs font-medium text-ink outline-none"
          >
            <option value="rank">考频优先</option>
            <option value="alpha">字母顺序</option>
            <option value="due">到期优先</option>
            <option value="lapses">遗忘次数</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CHIPS.map((item) => {
              const active = chip === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setChip(item.key);
                    setPageSize(60);
                  }}
                  className="rounded-lg px-2.5 py-1 text-xs font-medium transition-all"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--text-inverse)',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <span className="font-mono-tech text-xs text-ink-muted">
            匹配 {filtered.length.toLocaleString()} 词
          </span>
        </div>
      </Card>

      {/* Responsive Split-Pane Explorer */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Word List */}
        <Card padding="none" className="overflow-hidden lg:col-span-5">
          <div className="max-h-[calc(100dvh-260px)] min-h-[420px] overflow-y-auto divide-y divide-edge-subtle">
            {displayedList.length === 0 ? (
              <div className="px-6 py-16 text-center text-sm text-ink-muted">
                未检索到匹配的词条，请尝试更换关键词或筛选条件。
              </div>
            ) : (
              displayedList.map((word) => {
                const p = progressMap[word.id];
                const isActive = activeWord?.id === word.id;
                const firstMeaning = word.translations[0]?.cn ?? '';
                return (
                  <button
                    key={word.id}
                    type="button"
                    onClick={() => handleSelectWord(word.id)}
                    className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors"
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--accent-primary-soft)',
                            boxShadow: 'inset 3px 0 0 var(--accent-primary)',
                          }
                        : undefined
                    }
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-editorial text-base font-bold text-ink">
                          {word.word}
                        </span>
                        <FreqBadge tier={word.examFreq} compact />
                        {word.polysemyTrap && (
                          <Flame className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-crimson)' }} />
                        )}
                        {p?.starred && (
                          <Bookmark
                            className="h-3 w-3 shrink-0 fill-current"
                            style={{ color: 'var(--accent-amber)' }}
                          />
                        )}
                        {p?.mastered && (
                          <CheckCircle2
                            className="h-3 w-3 shrink-0"
                            style={{ color: 'var(--accent-emerald)' }}
                          />
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {word.translations[0]?.pos} {firstMeaning}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono-tech text-[11px] text-ink-muted">
                      #{word.rank}
                    </span>
                  </button>
                );
              })
            )}

            {pageSize < filtered.length && (
              <div className="p-3 text-center">
                <button
                  type="button"
                  onClick={() => setPageSize((s) => s + 60)}
                  className="w-full rounded-xl border border-edge bg-subtle py-2 text-xs font-medium text-ink-secondary hover:border-edge-strong hover:text-ink"
                >
                  继续加载（还有 {(filtered.length - pageSize).toLocaleString()} 词）
                </button>
              </div>
            )}
          </div>
        </Card>

        {/* Right Word Inspector (Desktop) */}
        <Card
          variant="elevated"
          padding="lg"
          className="hidden max-h-[calc(100dvh-260px)] min-h-[420px] overflow-y-auto lg:block lg:col-span-7"
        >
          {activeWord ? (
            renderDetailPanel(activeWord)
          ) : (
            <div className="flex h-full flex-col items-center justify-center py-20 text-center text-ink-muted">
              <BookMarked className="mb-3 h-10 w-10 opacity-40" />
              <p className="text-sm">点击左侧任意词条查看完整释义、例句与同根词谱</p>
            </div>
          )}
        </Card>
      </div>

      {/* Mobile Word Inspector Modal */}
      {mobileDetailOpen && activeWord && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileDetailOpen(false)}
        >
          <div
            className="max-h-[86dvh] w-full overflow-y-auto rounded-t-3xl border-t border-edge bg-elevated p-5 pb-8 shadow-2xl animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            {renderDetailPanel(activeWord)}
          </div>
        </div>
      )}
    </div>
  );
};
