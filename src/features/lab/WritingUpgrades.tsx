import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Plus,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { Badge, Card } from '@/components/ui/primitives';
import { useAppStore } from '@/stores/useAppStore';
import type { VocabWord, WritingCategory } from '@/types';

const WRITING_CATEGORIES: Array<WritingCategory | 'all'> = [
  'all',
  '观点论证',
  '因果分析',
  '现象趋势',
  '问题对策',
  '利弊评价',
  '重要程度',
  '衔接过渡',
];

export const WritingUpgrades: React.FC = () => {
  const writingUpgrades = useAppStore((s) => s.writingUpgrades);
  const words = useAppStore((s) => s.words);
  const settings = useAppStore((s) => s.settings);
  const pushWordToStudy = useAppStore((s) => s.pushWordToStudy);
  const showToast = useAppStore((s) => s.showToast);

  const wordByText = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of words) {
      map.set(w.word.toLowerCase(), w);
    }
    return map;
  }, [words]);

  const handleMemorizeExpr = async (expr: string): Promise<void> => {
    const firstToken = expr.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
    const match = wordByText.get(firstToken);
    if (!match) {
      void audioEngine.speakSentence(expr, { accent: settings.accent, rate: settings.audioSpeed });
      showToast(`已朗读「${expr}」`, 'info');
      return;
    }
    await pushWordToStudy(match.id);
    showToast(`已将核心替换词「${match.word}」加入 FSRS 背诵队列`, 'success');
  };

  const [category, setCategory] = useState<WritingCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(20);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return writingUpgrades.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.basicExpr.toLowerCase().includes(q) ||
        item.basicCn.toLowerCase().includes(q) ||
        item.upgrades.some((u) => u.toLowerCase().includes(q)) ||
        item.exampleEn.toLowerCase().includes(q)
      );
    });
  }, [writingUpgrades, category, query]);

  const handleCopy = async (key: string, text: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      showToast(`已复制：${text}`, 'success');
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      showToast('复制失败，请手动选中文本复制', 'warning');
    }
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
                setVisibleCount(20);
              }}
              placeholder="搜索平淡原词或一档替换表达…"
              className="w-full rounded-xl border border-edge bg-subtle/60 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted outline-none focus:border-accent focus:bg-surface"
            />
          </div>
          <span className="font-mono-tech text-xs text-ink-muted">
            命中 {filtered.length} / {writingUpgrades.length} 组
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-edge-subtle pt-2.5">
          {WRITING_CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setVisibleCount(20);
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
                {cat === 'all' ? '全部功能' : cat}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Upgrade cards grid */}
      {filtered.length === 0 ? (
        <Card className="py-12 text-center text-sm text-ink-muted">
          未找到匹配的写作替换词条。
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.slice(0, visibleCount).map((item) => (
            <Card key={item.id} padding="md" className="flex flex-col justify-between gap-3.5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Badge tone="accent">{item.category}</Badge>
                    {item.partType && (
                      <Badge tone="outline">
                        {item.partType === 'Both' ? '大小作文通用' : item.partType}
                      </Badge>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(`${item.id}-all`, item.upgrades.join(' / '))
                    }
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                  >
                    {copiedId === `${item.id}-all` ? (
                      <>
                        <Check className="h-3 w-3" style={{ color: 'var(--accent-emerald)' }} />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        复制全部
                      </>
                    )}
                  </button>
                </div>

                {/* Ordinary -> Upgraded band-1 visual */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-subtle/70 p-3">
                  <div className="min-w-0">
                    <div className="text-[10px] text-ink-muted">平淡基础表达</div>
                    <div className="font-editorial text-base text-ink-muted line-through">
                      {item.basicExpr}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-ink-muted" />
                  <div className="flex flex-wrap gap-1.5">
                    {item.upgrades.map((u) => {
                      const key = `${item.id}-${u}`;
                      const isCopied = copiedId === key;
                      return (
                        <div key={u} className="inline-flex items-center overflow-hidden rounded-lg border" style={{ backgroundColor: 'var(--accent-emerald-soft)', borderColor: 'var(--accent-emerald-border)' }}>
                          <button
                            type="button"
                            onClick={() => void handleCopy(key, u)}
                            title="点击复制该高分替换词"
                            className="inline-flex items-center gap-1 px-2.5 py-1 font-editorial text-sm font-bold transition-all hover:opacity-80"
                            style={{ color: 'var(--accent-emerald)' }}
                          >
                            <Sparkles className="h-3 w-3 shrink-0 opacity-75" />
                            <span>{u}</span>
                            {isCopied && <Check className="h-3 w-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleMemorizeExpr(u)}
                            title="加入 FSRS 记忆队列"
                            aria-label={`背诵 ${u}`}
                            className="border-l px-1.5 py-1 transition-colors hover:bg-surface/60"
                            style={{
                              borderColor: 'var(--accent-emerald-border)',
                              color: 'var(--accent-emerald)',
                            }}
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="text-xs text-ink-secondary leading-relaxed">
                  <span className="font-semibold text-ink">中文语义：</span>
                  {item.basicCn}
                  <span className="mx-1.5 text-edge-strong">·</span>
                  {item.registerNote}
                </div>
              </div>

              {/* Example sentence */}
              <div className="flex items-start justify-between gap-2 rounded-xl border border-edge-subtle bg-elevated px-3.5 py-2.5">
                <div className="text-xs leading-relaxed">
                  <p className="font-editorial text-sm text-ink">{item.exampleEn}</p>
                  <p className="mt-1 text-ink-muted">{item.exampleCn}</p>
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      void audioEngine.speakSentence(item.exampleEn, {
                        accent: settings.accent,
                        rate: settings.audioSpeed,
                      })
                    }
                    aria-label="朗读写作例句"
                    className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(`${item.id}-ex`, item.exampleEn)}
                    aria-label="复制写作例句"
                    className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle hover:text-ink"
                  >
                    {copiedId === `${item.id}-ex` ? (
                      <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-emerald)' }} />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {visibleCount < filtered.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 20)}
            className="rounded-xl border border-edge bg-surface px-5 py-2.5 text-sm font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
          >
            加载更多（剩余 {filtered.length - visibleCount} 组）
          </button>
        </div>
      )}
    </div>
  );
};
