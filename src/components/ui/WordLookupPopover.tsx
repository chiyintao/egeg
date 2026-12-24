import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Bookmark,
  Flame,
  Plus,
  Volume2,
  X,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { useAppStore } from '@/stores/useAppStore';
import type { VocabWord } from '@/types';
import { Badge, FreqBadge } from './primitives';

export interface WordLookupTarget {
  rawWord: string;
  anchorRect: { top: number; left: number; bottom: number; right: number; width: number; height: number };
}

export interface WordLookupPopoverProps {
  target: WordLookupTarget | null;
  onClose: () => void;
}

/**
 * Resolve an arbitrary inflected English token from a sentence against the loaded corpus.
 */
export function resolveWordFromCorpus(rawWord: string, words: VocabWord[]): VocabWord | null {
  const cleaned = rawWord.toLowerCase().replace(/^[^a-z]+|[^a-z'-]+$/gi, '');
  if (!cleaned) return null;

  const byText = new Map<string, VocabWord>();
  for (const w of words) {
    byText.set(w.word.toLowerCase(), w);
  }

  const tryLookup = (candidate: string): VocabWord | undefined => byText.get(candidate);

  const direct = tryLookup(cleaned);
  if (direct) return direct;

  // Common English inflectional candidates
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
  if (cleaned.endsWith('tion') && cleaned.length > 6) {
    candidates.push(`${cleaned.slice(0, -4)}te`);
  }

  for (const c of candidates) {
    const found = tryLookup(c);
    if (found) return found;
  }

  // Fallback: hyphenated compound parts
  if (cleaned.includes('-')) {
    for (const part of cleaned.split('-')) {
      const found = tryLookup(part);
      if (found) return found;
    }
  }

  return null;
}

export const WordLookupPopover: React.FC<WordLookupPopoverProps> = ({ target, onClose }) => {
  const words = useAppStore((s) => s.words);
  const progressMap = useAppStore((s) => s.progressMap);
  const settings = useAppStore((s) => s.settings);
  const toggleStarred = useAppStore((s) => s.toggleStarred);
  const pushWordToStudy = useAppStore((s) => s.pushWordToStudy);
  const navigate = useAppStore((s) => s.navigate);
  const showToast = useAppStore((s) => s.showToast);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const cleanToken = target ? target.rawWord.replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, '') : '';

  const matchedWord = useMemo(
    () => (target ? resolveWordFromCorpus(target.rawWord, words) : null),
    [target, words],
  );

  useEffect(() => {
    setAddedFeedback(false);
  }, [target?.rawWord]);

  useEffect(() => {
    if (!target) return;
    const handleOutside = (e: MouseEvent): void => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    let startY = window.scrollY;
    const handleScroll = (): void => {
      if (Math.abs(window.scrollY - startY) > 24) {
        onClose();
      }
    };
    // Defer listeners so the click/focus micro-scroll opening the popover does not immediately close it
    const id = window.setTimeout(() => {
      startY = window.scrollY;
      document.addEventListener('mousedown', handleOutside);
      window.addEventListener('scroll', handleScroll, { passive: true });
    }, 50);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [target, onClose]);

  if (!target) return null;

  const progress = matchedWord ? progressMap[matchedWord.id] : undefined;
  const isStarred = Boolean(progress?.starred);

  // Viewport-safe fixed coordinates
  const popWidth = 328;
  const margin = 12;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  let left = target.anchorRect.left + target.anchorRect.width / 2 - popWidth / 2;
  left = Math.max(margin, Math.min(vw - popWidth - margin, left));

  const estH = matchedWord?.polysemyTrap ? 350 : 260;
  const placeAbove = target.anchorRect.bottom + estH + margin > vh && target.anchorRect.top > estH;
  const stylePos: React.CSSProperties = placeAbove
    ? { left, bottom: Math.max(margin, vh - target.anchorRect.top + 8), width: popWidth }
    : {
        left,
        top: Math.max(margin, Math.min(vh - estH - margin, target.anchorRect.bottom + 8)),
        width: popWidth,
      };

  const handleSpeak = (accent: 'uk' | 'us', wordText: string): void => {
    void audioEngine.speakWord(wordText, { accent, rate: settings.audioSpeed });
  };

  const handleAddToFsrs = async (): Promise<void> => {
    if (!matchedWord) return;
    await pushWordToStudy(matchedWord.id);
    if (!isStarred) {
      await toggleStarred(matchedWord.id);
    }
    setAddedFeedback(true);
    showToast(`已将「${matchedWord.word}」加入生词本并排入 FSRS 学习队列`, 'success');
  };

  const handleStarToggle = async (): Promise<void> => {
    if (!matchedWord) return;
    const next = await toggleStarred(matchedWord.id);
    showToast(next ? `已收藏「${matchedWord.word}」` : `已取消收藏「${matchedWord.word}」`, 'info');
  };

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={matchedWord ? `${matchedWord.word} 查词卡片` : `${cleanToken} 查词卡片`}
      className="fixed z-50 rounded-2xl p-4 ky-card-elevated animate-pop-in"
      style={stylePos}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-editorial text-xl font-bold text-ink">
              {matchedWord ? matchedWord.word : cleanToken}
            </span>
            {matchedWord && <FreqBadge tier={matchedWord.examFreq} compact />}
            {matchedWord?.polysemyTrap && (
              <Badge tone="crimson" className="text-[10px]">
                <Flame className="h-2.5 w-2.5" />
                僻义
              </Badge>
            )}
          </div>
          {matchedWord && matchedWord.word.toLowerCase() !== cleanToken.toLowerCase() && (
            <p className="mt-0.5 text-[11px] text-ink-muted">
              句中变形：<span className="font-mono-tech">{cleanToken}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭查词浮窗"
          className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Audio & IPA row */}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleSpeak('us', matchedWord ? matchedWord.word : cleanToken)}
          className="inline-flex items-center gap-1 rounded-lg bg-subtle px-2 py-1 font-mono-tech text-[11px] text-ink-secondary transition-colors hover:bg-muted-bg hover:text-ink"
        >
          <Volume2 className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
          <span>美 {matchedWord?.usphone ? `/${matchedWord.usphone}/` : '朗读'}</span>
        </button>
        <button
          type="button"
          onClick={() => handleSpeak('uk', matchedWord ? matchedWord.word : cleanToken)}
          className="inline-flex items-center gap-1 rounded-lg bg-subtle px-2 py-1 font-mono-tech text-[11px] text-ink-secondary transition-colors hover:bg-muted-bg hover:text-ink"
        >
          <Volume2 className="h-3 w-3" style={{ color: 'var(--accent-emerald)' }} />
          <span>英 {matchedWord?.ukphone ? `/${matchedWord.ukphone}/` : '朗读'}</span>
        </button>
      </div>

      {matchedWord ? (
        <>
          {/* Polysemy Trap Alert */}
          {matchedWord.polysemyTrap && (
            <div
              className="mt-3 rounded-xl border px-3 py-2 text-xs leading-relaxed"
              style={{
                backgroundColor: 'var(--accent-crimson-soft)',
                borderColor: 'var(--accent-crimson-border)',
                color: 'var(--accent-crimson)',
              }}
            >
              <div className="font-semibold">🔥 熟词僻义预警：{matchedWord.polysemyTrap.examCn}</div>
              <div className="mt-0.5 text-[11px] opacity-90">常见义：{matchedWord.polysemyTrap.commonCn}</div>
            </div>
          )}

          {/* Core translations */}
          <div className="mt-3 space-y-1.5 border-t border-edge-subtle pt-2.5 text-xs">
            {matchedWord.translations.slice(0, 4).map((tr, idx) => (
              <div key={idx} className="flex items-baseline gap-2">
                <span className="w-8 shrink-0 font-mono-tech text-[11px] font-semibold text-ink-muted">
                  {tr.pos}
                </span>
                <span
                  className={tr.isExamTrap ? 'font-semibold' : 'text-ink-secondary'}
                  style={tr.isExamTrap ? { color: 'var(--accent-crimson)' } : undefined}
                >
                  {tr.cn}
                </span>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="mt-3.5 flex items-center gap-2 border-t border-edge-subtle pt-3">
            <button
              type="button"
              onClick={() => void handleAddToFsrs()}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-inverse transition-opacity hover:opacity-90"
              style={{
                backgroundColor: addedFeedback ? 'var(--accent-emerald)' : 'var(--accent-primary)',
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{addedFeedback ? '已加入 FSRS' : '加入 FSRS 强化'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleStarToggle()}
              aria-label={isStarred ? '取消收藏' : '收藏生词'}
              title={isStarred ? '取消收藏' : '收藏到星标词本'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border transition-colors"
              style={
                isStarred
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
              <Bookmark className={`h-3.5 w-3.5 ${isStarred ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('dictionary', { focusWordId: matchedWord.id });
              }}
              aria-label="在词典中查看详情"
              title="在全量词典中展开"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-edge bg-surface text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      ) : (
        <div className="mt-3 rounded-xl bg-subtle px-3 py-2.5 text-xs text-ink-muted">
          未在当前考研核心 5,600+ 词表中精确匹配到「<span className="font-mono-tech text-ink">{cleanToken}</span>」，点击上方按钮仍可听取地道发音。
        </div>
      )}
    </div>,
    document.body,
  );
};
