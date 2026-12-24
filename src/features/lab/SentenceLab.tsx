import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eye,
  Volume2,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { Badge, Card } from '@/components/ui/primitives';
import {
  WordLookupPopover,
  type WordLookupTarget,
} from '@/components/ui/WordLookupPopover';
import { useAppStore } from '@/stores/useAppStore';
import type { ReadingTopic, SyntaxRole } from '@/types';

const ROLE_META: Record<SyntaxRole, { label: string; className: string }> = {
  subject: { label: '主语', className: 'syntax-subject' },
  verb: { label: '谓语', className: 'syntax-verb' },
  object: { label: '宾语', className: 'syntax-object' },
  attributive: { label: '定语/从句', className: 'syntax-attributive' },
  adverbial: { label: '状语', className: 'syntax-adverbial' },
  inversion: { label: '倒装结构', className: 'syntax-inversion' },
  parenthesis: { label: '插入语', className: 'syntax-parenthesis' },
  connector: { label: '连接词', className: 'syntax-connector' },
  core: { label: '核心主干', className: 'syntax-core' },
};

const ALL_ROLES = Object.keys(ROLE_META) as SyntaxRole[];

const TOPIC_FILTERS: Array<{ key: ReadingTopic | 'all'; label: string }> = [
  { key: 'all', label: '全部题材' },
  { key: 'economy', label: '经济' },
  { key: 'sociology', label: '社会' },
  { key: 'science', label: '科技' },
  { key: 'law', label: '法律' },
  { key: 'psychology', label: '心理' },
  { key: 'culture', label: '文化' },
  { key: 'education', label: '教育' },
];

type RevealStage = 1 | 2 | 3 | 4;

export const SentenceLab: React.FC = () => {
  const readingSentences = useAppStore((s) => s.readingSentences);
  const readingBookmarks = useAppStore((s) => s.readingBookmarks);
  const toggleReadingBookmark = useAppStore((s) => s.toggleReadingBookmark);
  const settings = useAppStore((s) => s.settings);
  const showToast = useAppStore((s) => s.showToast);

  const [topicFilter, setTopicFilter] = useState<ReadingTopic | 'all'>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<0 | 1 | 2 | 3>(0);
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [stage, setStage] = useState<RevealStage>(3);
  const [enabledRoles, setEnabledRoles] = useState<Record<SyntaxRole, boolean>>({
    subject: true,
    verb: true,
    object: true,
    attributive: true,
    adverbial: true,
    inversion: true,
    parenthesis: true,
    connector: true,
    core: true,
  });
  const [lookupTarget, setLookupTarget] = useState<WordLookupTarget | null>(null);

  const filtered = useMemo(() => {
    return readingSentences.filter((s) => {
      if (topicFilter !== 'all' && s.topic !== topicFilter) return false;
      if (difficultyFilter !== 0 && s.difficulty !== difficultyFilter) return false;
      if (bookmarkedOnly && !readingBookmarks[s.id]) return false;
      return true;
    });
  }, [readingSentences, topicFilter, difficultyFilter, bookmarkedOnly, readingBookmarks]);

  const safeIdx = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : 0;
  const sentence = filtered[safeIdx];

  const handleToggleRole = (role: SyntaxRole): void => {
    setEnabledRoles((prev) => ({ ...prev, [role]: !prev[role] }));
  };

  const handleWordClick = (e: React.MouseEvent<HTMLButtonElement>, token: string): void => {
    const clean = token.replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, '');
    if (!clean) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setLookupTarget({
      rawWord: clean,
      anchorRect: {
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        right: rect.right,
        width: rect.width,
        height: rect.height,
      },
    });
  };

  const handleBookmark = async (): Promise<void> => {
    if (!sentence) return;
    const next = await toggleReadingBookmark(sentence.id);
    showToast(next ? '已收藏该真题长难句' : '已取消收藏该句', 'info');
  };

  const renderClickableText = (text: string): React.ReactNode => {
    const parts = text.split(/(\s+)/);
    return parts.map((part, idx) => {
      if (/^\s+$/.test(part)) return <React.Fragment key={idx}>{part}</React.Fragment>;
      const hasLetters = /[a-zA-Z]/.test(part);
      if (!hasLetters) return <React.Fragment key={idx}>{part}</React.Fragment>;
      return (
        <button
          key={idx}
          type="button"
          onClick={(e) => handleWordClick(e, part)}
          className="inline rounded px-0.5 transition-colors hover:bg-muted-bg hover:underline decoration-dotted underline-offset-4 cursor-pointer"
          title="点击即时查词与加入 FSRS"
        >
          {part}
        </button>
      );
    });
  };

  const difficultyLabel = (d: 1 | 2 | 3): string =>
    d === 1 ? '基础 ★' : d === 2 ? '进阶 ★★' : '硬核 ★★★';

  return (
    <div className="space-y-5">
      {/* Filters */}
      <Card padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {TOPIC_FILTERS.map((t) => {
              const active = topicFilter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setTopicFilter(t.key);
                    setActiveIndex(0);
                    setLookupTarget(null);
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
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={difficultyFilter}
              onChange={(e) => {
                setDifficultyFilter(Number(e.target.value) as 0 | 1 | 2 | 3);
                setActiveIndex(0);
              }}
              aria-label="按难度筛选长难句"
              className="rounded-xl border border-edge bg-surface px-2.5 py-1.5 text-xs text-ink outline-none"
            >
              <option value={0}>全部难度</option>
              <option value={1}>基础 ★</option>
              <option value={2}>进阶 ★★</option>
              <option value={3}>硬核 ★★★</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setBookmarkedOnly((v) => !v);
                setActiveIndex(0);
              }}
              className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors"
              style={
                bookmarkedOnly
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
              <Bookmark className={`h-3.5 w-3.5 ${bookmarkedOnly ? 'fill-current' : ''}`} />
              仅看收藏
            </button>
          </div>
        </div>
      </Card>

      {!sentence ? (
        <Card className="py-12 text-center text-sm text-ink-muted">
          当前筛选下没有匹配的长难句，请切换题材或取消「仅看收藏」。
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Main Anatomy Stage */}
          <div className="space-y-4 lg:col-span-8">
            <Card variant="elevated" padding="lg" className="space-y-5">
              {/* Sentence header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">{sentence.topicLabel}</Badge>
                  <Badge tone="outline">{difficultyLabel(sentence.difficulty)}</Badge>
                  <span className="font-mono-tech text-xs text-ink-muted">
                    第 {safeIdx + 1} / {filtered.length} 句
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void audioEngine.speakSentence(sentence.fullSentence, {
                        accent: settings.accent,
                        rate: settings.audioSpeed,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-edge bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:border-edge-strong hover:text-ink"
                  >
                    <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                    朗读全句
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBookmark()}
                    aria-label={readingBookmarks[sentence.id] ? '取消收藏句子' : '收藏句子'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors"
                    style={
                      readingBookmarks[sentence.id]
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
                    <Bookmark
                      className={`h-4 w-4 ${readingBookmarks[sentence.id] ? 'fill-current' : ''}`}
                    />
                  </button>
                </div>
              </div>

              {/* Progressive reveal step selector */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-subtle p-1">
                {(
                  [
                    { s: 1, label: '① 纯净原句' },
                    { s: 2, label: '② 提取主干' },
                    { s: 3, label: '③ 语法切片' },
                    { s: 4, label: '④ 译文解析' },
                  ] as const
                ).map((item) => {
                  const active = stage === item.s;
                  return (
                    <button
                      key={item.s}
                      type="button"
                      onClick={() => setStage(item.s)}
                      className="flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap"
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
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* Tip about clickable lookup */}
              <div className="flex items-center justify-between text-[11px] text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <Eye className="h-3 w-3" />
                  提示：点击句中任意英文单词可弹出即时词典释义、发音与一键加入 FSRS
                </span>
                <span className="hidden sm:inline">{sentence.sourceLabel}</span>
              </div>

              {/* Sentence canvas */}
              <div className="rounded-2xl border border-edge-subtle bg-subtle/55 p-5 sm:p-6">
                {stage < 3 ? (
                  <p className="font-editorial text-xl leading-[1.9] text-ink sm:text-[22px]">
                    {renderClickableText(sentence.fullSentence)}
                  </p>
                ) : (
                  <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-2.5 font-editorial text-lg leading-[1.9] sm:text-xl">
                    {sentence.segments.map((seg, idx) => {
                      const roleMeta = ROLE_META[seg.role];
                      const active = enabledRoles[seg.role];
                      return (
                        <span
                          key={idx}
                          className={`inline-flex flex-col items-start rounded-lg px-1.5 py-0.5 transition-all ${
                            active ? roleMeta.className : 'text-ink opacity-75'
                          }`}
                          title={seg.note ?? roleMeta.label}
                        >
                          <span>{renderClickableText(seg.text)}</span>
                          {active && seg.note && (
                            <span className="mt-0.5 font-ui text-[10px] font-medium leading-none opacity-80">
                              {seg.note}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Interactive 9-color syntax role legend */}
              {stage >= 3 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-ink-muted">
                    语法成分色块开关（点击图例显示/隐藏对应高亮）：
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_ROLES.map((role) => {
                      const meta = ROLE_META[role];
                      const on = enabledRoles[role];
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => handleToggleRole(role)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-all ${
                            on ? meta.className : 'bg-subtle text-ink-muted line-through opacity-55'
                          }`}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Stage >= 2: Core trunk extraction */}
              {stage >= 2 && (
                <div
                  className="rounded-2xl border p-4 animate-fade-up"
                  style={{
                    backgroundColor: 'var(--accent-emerald-soft)',
                    borderColor: 'var(--accent-emerald-border)',
                  }}
                >
                  <div className="text-xs font-semibold" style={{ color: 'var(--accent-emerald)' }}>
                    核心主干提取
                  </div>
                  <p className="mt-1.5 font-editorial text-base font-semibold text-ink">
                    {renderClickableText(sentence.trunkEn)}
                  </p>
                  <p className="mt-1 text-xs text-ink-secondary">{sentence.trunkCn}</p>
                </div>
              )}

              {/* Stage >= 4: Full translation & deep analysis */}
              {stage >= 4 && (
                <div className="space-y-3 animate-fade-up">
                  <div className="rounded-2xl border border-edge-subtle bg-surface p-4">
                    <div className="text-xs font-semibold text-ink">参考译文</div>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                      {sentence.translationCn}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-edge-subtle bg-subtle/60 p-4">
                    <div className="text-xs font-semibold text-ink">语法解剖与长句思路</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                      {sentence.analysisCn}
                    </p>
                    {sentence.grammarPoints.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {sentence.grammarPoints.map((gp) => (
                          <Badge key={gp} tone="outline">
                            {gp}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Prev / Next sentence controls */}
              <div className="flex items-center justify-between border-t border-edge-subtle pt-4">
                <button
                  type="button"
                  disabled={safeIdx <= 0}
                  onClick={() => {
                    setActiveIndex((i) => Math.max(0, i - 1));
                    setLookupTarget(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-edge bg-surface px-3.5 py-2 text-xs font-medium text-ink-secondary disabled:opacity-40 hover:border-edge-strong hover:text-ink"
                >
                  <ChevronLeft className="h-4 w-4" />
                  上一句
                </button>

                {stage < 4 && (
                  <button
                    type="button"
                    onClick={() => setStage((s) => Math.min(4, s + 1) as RevealStage)}
                    className="rounded-xl px-4 py-2 text-xs font-semibold text-ink-inverse hover:opacity-90"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    展开下一步解析
                  </button>
                )}

                <button
                  type="button"
                  disabled={safeIdx >= filtered.length - 1}
                  onClick={() => {
                    setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
                    setLookupTarget(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-edge bg-surface px-3.5 py-2 text-xs font-medium text-ink-secondary disabled:opacity-40 hover:border-edge-strong hover:text-ink"
                >
                  下一句
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </Card>

            {/* Key vocab chips */}
            {sentence.keyVocab.length > 0 && (
              <Card padding="sm">
                <div className="mb-2.5 text-xs font-semibold text-ink">本句高频核心词汇</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {sentence.keyVocab.map((kv) => (
                    <button
                      key={kv.word}
                      type="button"
                      onClick={(e) => handleWordClick(e, kv.word)}
                      className="flex items-center justify-between rounded-xl border border-edge-subtle bg-subtle/55 px-3 py-2 text-left transition-colors hover:border-edge-strong hover:bg-surface"
                    >
                      <div className="min-w-0">
                        <span className="font-editorial text-sm font-bold text-ink">{kv.word}</span>
                        <span className="ml-2 font-mono-tech text-[11px] text-ink-muted">
                          {kv.pos}
                        </span>
                      </div>
                      <span className="truncate ml-2 text-xs text-ink-secondary">{kv.cn}</span>
                    </button>
                  ))}
                </div>
              </Card>
            )}
          </div>

          {/* Right sidebar sentence list */}
          <Card padding="sm" className="lg:col-span-4 h-fit max-h-[680px] overflow-y-auto">
            <div className="mb-2.5 flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-ink">精读句库目录</span>
              <span className="font-mono-tech text-[11px] text-ink-muted">
                {filtered.length} 句
              </span>
            </div>
            <div className="space-y-1.5">
              {filtered.map((item, idx) => {
                const selected = idx === safeIdx;
                const saved = Boolean(readingBookmarks[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveIndex(idx);
                      setLookupTarget(null);
                    }}
                    className="w-full rounded-xl border px-3 py-2.5 text-left transition-all"
                    style={
                      selected
                        ? {
                            backgroundColor: 'var(--accent-primary-soft)',
                            borderColor: 'var(--accent-primary-border)',
                          }
                        : {
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'transparent',
                          }
                    }
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-ink-secondary">
                        #{idx + 1} · {item.topicLabel} · {'★'.repeat(item.difficulty)}
                      </span>
                      {saved && (
                        <Bookmark
                          className="h-3 w-3 shrink-0 fill-current"
                          style={{ color: 'var(--accent-amber)' }}
                        />
                      )}
                    </div>
                    <p className="mt-1 font-editorial text-xs leading-snug text-ink line-clamp-2">
                      {item.fullSentence}
                    </p>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      <WordLookupPopover target={lookupTarget} onClose={() => setLookupTarget(null)} />
    </div>
  );
};
