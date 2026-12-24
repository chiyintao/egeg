import React, { useMemo, useState } from 'react';
import {
  Flame,
  Plus,
  ScanText,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge, Card, FreqBadge } from '@/components/ui/primitives';
import {
  WordLookupPopover,
  type WordLookupTarget,
} from '@/components/ui/WordLookupPopover';
import { useAppStore } from '@/stores/useAppStore';
import type { VocabWord } from '@/types';

const SAMPLE_PASSAGES: readonly { title: string; source: string; text: string }[] = [
  {
    title: '示例一 · 制度韧性与经济转型',
    source: '经济学人风格',
    text: 'To address prolonged structural stagnation, policymakers must reconcile immediate fiscal discipline with substantial investment in digital infrastructure. Critics contend that rigid regulation stifles innovation, yet empirical evidence increasingly demonstrates that resilient economies exploit institutional flexibility to reallocate capital when external shocks erode legacy industries. Rather than merely hedging against volatility, forward-looking central banks should articulate transparent frameworks that bolster public confidence and sustain long-term growth.',
  },
  {
    title: '示例二 · 算法伦理与隐私边界',
    source: '社会科技评论风格',
    text: 'As predictive algorithms permeate judicial sentencing and credit allocation, the notion of informed consent risks becoming an elaborate fiction. Legal scholars caution that opaque automated systems can amplify entrenched bias while shielding commercial vendors from meaningful scrutiny. Unless statutory safeguards compel rigorous independent audits, efficiency gains will undermine democratic accountability and compromise fundamental civil liberties.',
  },
];

function lookupFast(rawWord: string, byText: Map<string, VocabWord>): VocabWord | null {
  const cleaned = rawWord.toLowerCase().replace(/^[^a-z]+|[^a-z'-]+$/gi, '');
  if (!cleaned || cleaned.length < 3) return null;

  const direct = byText.get(cleaned);
  if (direct) return direct;

  const candidates: string[] = [];
  if (cleaned.endsWith('ies') && cleaned.length > 4) candidates.push(`${cleaned.slice(0, -3)}y`);
  if (cleaned.endsWith('es') && cleaned.length > 4) {
    candidates.push(cleaned.slice(0, -2));
    candidates.push(cleaned.slice(0, -1));
  }
  if (cleaned.endsWith('s') && cleaned.length > 3) candidates.push(cleaned.slice(0, -1));
  if (cleaned.endsWith('ied') && cleaned.length > 4) candidates.push(`${cleaned.slice(0, -3)}y`);
  if (cleaned.endsWith('ed') && cleaned.length > 4) {
    candidates.push(cleaned.slice(0, -2));
    candidates.push(cleaned.slice(0, -1));
    if (cleaned.length > 5 && cleaned[cleaned.length - 3] === cleaned[cleaned.length - 4]) {
      candidates.push(cleaned.slice(0, -3));
    }
  }
  if (cleaned.endsWith('ing') && cleaned.length > 5) {
    candidates.push(cleaned.slice(0, -3));
    candidates.push(`${cleaned.slice(0, -3)}e`);
    if (cleaned.length > 6 && cleaned[cleaned.length - 4] === cleaned[cleaned.length - 5]) {
      candidates.push(cleaned.slice(0, -4));
    }
  }
  if (cleaned.endsWith('ly') && cleaned.length > 4) {
    candidates.push(cleaned.slice(0, -2));
    if (cleaned.endsWith('ily') && cleaned.length > 5) candidates.push(`${cleaned.slice(0, -3)}y`);
  }
  if (cleaned.endsWith('ers') && cleaned.length > 5) candidates.push(cleaned.slice(0, -3));
  if (cleaned.endsWith('er') && cleaned.length > 4) {
    candidates.push(cleaned.slice(0, -2));
    candidates.push(cleaned.slice(0, -1));
  }
  for (const c of candidates) {
    const found = byText.get(c);
    if (found) return found;
  }
  if (cleaned.includes('-')) {
    for (const part of cleaned.split('-')) {
      const found = byText.get(part);
      if (found) return found;
    }
  }
  return null;
}

type TokenHighlight = 'trap' | 'tier-s-new' | 'core-new' | 'mastered' | 'none';

export const PassageScanner: React.FC = () => {
  const words = useAppStore((s) => s.words);
  const progressMap = useAppStore((s) => s.progressMap);
  const pushWordToStudy = useAppStore((s) => s.pushWordToStudy);
  const showToast = useAppStore((s) => s.showToast);

  const [passage, setPassage] = useState<string>(SAMPLE_PASSAGES[0].text);
  const [lookupTarget, setLookupTarget] = useState<WordLookupTarget | null>(null);
  const [bulkAdding, setBulkAdding] = useState(false);

  const wordByText = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of words) {
      map.set(w.word.toLowerCase(), w);
    }
    return map;
  }, [words]);

  // Fast offline diagnostic scan (< 20ms for full paragraphs)
  const scanResult = useMemo(() => {
    const rawTokens = passage.split(/(\s+)/);
    const seenIds = new Set<string>();
    const traps: VocabWord[] = [];
    const sTierUnlearned: VocabWord[] = [];
    const abUnlearned: VocabWord[] = [];
    let totalEnglishWords = 0;
    let syllabusMatchedWords = 0;

    const renderedTokens = rawTokens.map((tok, idx) => {
      const isSpace = /^\s+$/.test(tok);
      const hasLetters = /[a-zA-Z]/.test(tok);
      if (isSpace || !hasLetters) {
        return { key: idx, raw: tok, isWord: false, word: null as VocabWord | null, highlight: 'none' as TokenHighlight };
      }

      totalEnglishWords += 1;
      const match = lookupFast(tok, wordByText);
      if (!match) {
        return { key: idx, raw: tok, isWord: true, word: null, highlight: 'none' as TokenHighlight };
      }

      syllabusMatchedWords += 1;
      const p = progressMap[match.id];
      const isMastered = Boolean(p?.mastered);
      const isLearned = Boolean(p && (p.reps > 0 || p.state !== 0));
      const isTrap = Boolean(match.polysemyTrap);

      let highlight: TokenHighlight = 'none';
      if (isTrap) {
        highlight = 'trap';
      } else if (!isMastered && !isLearned && match.examFreq === 'S') {
        highlight = 'tier-s-new';
      } else if (!isMastered && !isLearned && (match.examFreq === 'A' || match.examFreq === 'B')) {
        highlight = 'core-new';
      } else if (isMastered) {
        highlight = 'mastered';
      }

      if (!seenIds.has(match.id)) {
        seenIds.add(match.id);
        if (isTrap) {
          traps.push(match);
        } else if (!isMastered && !isLearned && match.examFreq === 'S') {
          sTierUnlearned.push(match);
        } else if (!isMastered && !isLearned && (match.examFreq === 'A' || match.examFreq === 'B')) {
          abUnlearned.push(match);
        }
      }

      return { key: idx, raw: tok, isWord: true, word: match, highlight };
    });

    const unlearnedCoreIds = Array.from(
      new Set([...traps, ...sTierUnlearned, ...abUnlearned].filter((w) => !progressMap[w.id]?.mastered && (!progressMap[w.id] || progressMap[w.id].reps === 0)).map((w) => w.id)),
    );

    const coveragePct =
      totalEnglishWords > 0
        ? Math.round((syllabusMatchedWords / totalEnglishWords) * 100)
        : 0;

    return {
      renderedTokens,
      traps,
      sTierUnlearned,
      abUnlearned,
      unlearnedCoreIds,
      totalEnglishWords,
      syllabusMatchedWords,
      coveragePct,
      uniqueMatched: seenIds.size,
    };
  }, [passage, wordByText, progressMap]);

  const handleWordClick = (e: React.MouseEvent<HTMLButtonElement>, rawToken: string): void => {
    const clean = rawToken.replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, '');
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

  const handleBulkAddToFsrs = async (): Promise<void> => {
    if (scanResult.unlearnedCoreIds.length === 0 || bulkAdding) return;
    setBulkAdding(true);
    try {
      for (const wordId of scanResult.unlearnedCoreIds) {
        await pushWordToStudy(wordId);
      }
      showToast(
        `已将本段 ${scanResult.unlearnedCoreIds.length} 个未学核心词加入今日 FSRS 强化队列`,
        'success',
      );
    } finally {
      setBulkAdding(false);
    }
  };

  const highlightStyle = (h: TokenHighlight): React.CSSProperties | undefined => {
    if (h === 'trap') {
      return {
        backgroundColor: 'var(--accent-crimson-soft)',
        color: 'var(--accent-crimson)',
        textDecoration: 'underline wavy var(--accent-crimson)',
        textUnderlineOffset: '4px',
        fontWeight: 600,
      };
    }
    if (h === 'tier-s-new') {
      return {
        backgroundColor: 'var(--accent-primary-soft)',
        color: 'var(--accent-primary)',
        fontWeight: 600,
      };
    }
    if (h === 'core-new') {
      return {
        backgroundColor: 'var(--accent-amber-soft)',
        color: 'var(--text-primary)',
      };
    }
    return undefined;
  };

  return (
    <div className="space-y-5">
      {/* Input & Sample Bar */}
      <Card padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScanText className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <h3 className="font-editorial text-base font-bold text-ink">
              粘贴真题阅读 / 外刊段落，离线秒析考研词汇
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {SAMPLE_PASSAGES.map((sample) => (
              <button
                key={sample.title}
                type="button"
                onClick={() => {
                  setPassage(sample.text);
                  setLookupTarget(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-edge bg-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
              >
                <Sparkles className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
                {sample.title}
              </button>
            ))}
            {passage && (
              <button
                type="button"
                onClick={() => {
                  setPassage('');
                  setLookupTarget(null);
                }}
                aria-label="清空段落"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-ink-muted hover:bg-subtle hover:text-ink"
              >
                <Trash2 className="h-3 w-3" />
                清空
              </button>
            )}
          </div>
        </div>

        <textarea
          rows={4}
          value={passage}
          onChange={(e) => setPassage(e.target.value)}
          placeholder="在此粘贴任意考研英语一阅读真题段落、The Economist / Nature 选段…"
          className="w-full rounded-2xl border border-edge bg-subtle/50 p-3.5 font-editorial text-sm leading-relaxed text-ink placeholder:font-ui placeholder:text-ink-muted outline-none transition-colors focus:border-accent focus:bg-surface"
        />

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded"
              style={{ backgroundColor: 'var(--accent-crimson-soft)', border: '1px solid var(--accent-crimson-border)' }}
            />
            🔥 熟词僻义陷阱（红色波浪线）
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded"
              style={{ backgroundColor: 'var(--accent-primary-soft)', border: '1px solid var(--accent-primary-border)' }}
            />
            S 级超高频未掌握词
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-3 w-3 rounded"
              style={{ backgroundColor: 'var(--accent-amber-soft)', border: '1px solid var(--accent-amber-border)' }}
            />
            A / B 级未掌握核心词
          </span>
          <span className="ml-auto hidden sm:inline">点击任意英文单词即刻弹词典卡</span>
        </div>
      </Card>

      {/* Split Reading & Diagnostics */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Interactive Highlighted Passage */}
        <Card variant="elevated" padding="lg" className="lg:col-span-7">
          {!passage.trim() ? (
            <div className="py-16 text-center text-sm text-ink-muted">
              在上方输入框粘贴英文段落，或点击「示例一 / 示例二」立即体验。
            </div>
          ) : (
            <p className="font-editorial text-[19px] leading-[2.05] text-ink">
              {scanResult.renderedTokens.map((tok) => {
                if (!tok.isWord) {
                  return <React.Fragment key={tok.key}>{tok.raw}</React.Fragment>;
                }
                return (
                  <button
                    key={tok.key}
                    type="button"
                    onClick={(e) => handleWordClick(e, tok.raw)}
                    className="inline rounded px-0.5 transition-opacity hover:opacity-80 cursor-pointer"
                    style={highlightStyle(tok.highlight)}
                    title={
                      tok.word
                        ? `${tok.word.word}: ${tok.word.polysemyTrap ? `僻义→${tok.word.polysemyTrap.examCn}` : tok.word.translations[0]?.cn ?? ''}`
                        : '点击查词'
                    }
                  >
                    {tok.raw}
                  </button>
                );
              })}
            </p>
          )}
        </Card>

        {/* Diagnostic Panel */}
        <Card padding="md" className="lg:col-span-5 flex flex-col gap-4 max-h-[640px] overflow-y-auto">
          <div>
            <h3 className="font-editorial text-base font-bold text-ink">本段考研词汇诊断面板</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              离线毫秒级对照 5,615 个英语一大纲核心词
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-subtle/80 p-2.5">
              <div className="font-mono-tech text-lg font-bold text-ink">
                {scanResult.coveragePct}%
              </div>
              <div className="text-[10px] text-ink-muted">大纲覆盖率</div>
            </div>
            <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--accent-crimson-soft)' }}>
              <div className="font-mono-tech text-lg font-bold" style={{ color: 'var(--accent-crimson)' }}>
                {scanResult.traps.length}
              </div>
              <div className="text-[10px]" style={{ color: 'var(--accent-crimson)' }}>
                熟词僻义
              </div>
            </div>
            <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--accent-primary-soft)' }}>
              <div className="font-mono-tech text-lg font-bold" style={{ color: 'var(--accent-primary)' }}>
                {scanResult.unlearnedCoreIds.length}
              </div>
              <div className="text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                未学核心
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={scanResult.unlearnedCoreIds.length === 0 || bulkAdding}
            onClick={() => void handleBulkAddToFsrs()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-ink-inverse shadow-xs transition-opacity hover:opacity-90 disabled:opacity-45"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            {bulkAdding
              ? '正在加入队列…'
              : `一键将本段全部未学核心词加入今日 FSRS (${scanResult.unlearnedCoreIds.length})`}
          </button>

          {/* Categorized Lists */}
          {scanResult.traps.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--accent-crimson)' }}>
                <Flame className="h-3.5 w-3.5" />
                熟词僻义陷阱词 ({scanResult.traps.length})
              </div>
              <div className="space-y-1.5">
                {scanResult.traps.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={(e) => handleWordClick(e, w.word)}
                    className="flex w-full items-start justify-between gap-2 rounded-xl border p-2.5 text-left transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--accent-crimson-soft)',
                      borderColor: 'var(--accent-crimson-border)',
                    }}
                  >
                    <div className="min-w-0">
                      <span className="font-editorial text-sm font-bold text-ink">{w.word}</span>
                      <p className="mt-0.5 text-[11px] font-medium" style={{ color: 'var(--accent-crimson)' }}>
                        考：{w.polysemyTrap?.examCn}
                      </p>
                    </div>
                    <Badge tone="crimson" className="shrink-0 text-[10px]">
                      {w.examFreq} 级
                    </Badge>
                  </button>
                ))}
              </div>
            </div>
          )}

          {scanResult.sTierUnlearned.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
                S 级超高频未掌握词 ({scanResult.sTierUnlearned.length})
              </div>
              <div className="space-y-1">
                {scanResult.sTierUnlearned.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={(e) => handleWordClick(e, w.word)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-edge-subtle bg-subtle/60 px-3 py-2 text-left hover:border-edge-strong"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-editorial text-sm font-bold text-ink">{w.word}</span>
                      <span className="ml-2 text-xs text-ink-muted">
                        {w.translations[0]?.cn}
                      </span>
                    </div>
                    <FreqBadge tier={w.examFreq} compact />
                  </button>
                ))}
              </div>
            </div>
          )}

          {scanResult.abUnlearned.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-ink-secondary">
                A / B 级未掌握核心词 ({scanResult.abUnlearned.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {scanResult.abUnlearned.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={(e) => handleWordClick(e, w.word)}
                    className="inline-flex items-center gap-1 rounded-lg border border-edge bg-surface px-2.5 py-1 text-xs hover:border-accent"
                  >
                    <span className="font-editorial font-semibold text-ink">{w.word}</span>
                    <span className="font-mono-tech text-[10px] text-ink-muted">{w.examFreq}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <WordLookupPopover target={lookupTarget} onClose={() => setLookupTarget(null)} />
    </div>
  );
};
