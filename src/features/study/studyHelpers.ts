import type { DeckId, ExamFreqTier, VocabWord, WordProgress } from '@/types';

/** Editorial tier badge visual styling using semantic CSS variables. */
export function getTierBadgeStyle(tier: ExamFreqTier): {
  label: string;
  bg: string;
  color: string;
  border: string;
} {
  switch (tier) {
    case 'S':
      return {
        label: 'S · 超高频',
        bg: 'var(--accent-crimson-soft)',
        color: 'var(--accent-crimson)',
        border: 'var(--accent-crimson-border)',
      };
    case 'A':
      return {
        label: 'A · 高频骨干',
        bg: 'var(--accent-primary-soft)',
        color: 'var(--accent-primary)',
        border: 'var(--accent-primary-border)',
      };
    case 'B':
      return {
        label: 'B · 常考进阶',
        bg: 'var(--accent-amber-soft)',
        color: 'var(--accent-amber)',
        border: 'var(--accent-amber-border)',
      };
    case 'C':
      return {
        label: 'C · 大纲拓展',
        bg: 'var(--accent-sky-soft)',
        color: 'var(--accent-sky)',
        border: 'var(--accent-sky-border)',
      };
  }
}

export function getStatusLabel(progress: WordProgress | undefined): {
  label: string;
  bg: string;
  color: string;
} {
  if (!progress || progress.status === 'new') {
    return {
      label: '新词',
      bg: 'var(--bg-muted)',
      color: 'var(--text-secondary)',
    };
  }
  if (progress.mastered || progress.status === 'mastered') {
    return {
      label: '已斩',
      bg: 'var(--accent-emerald-soft)',
      color: 'var(--accent-emerald)',
    };
  }
  if (progress.leech) {
    return {
      label: '顽固词',
      bg: 'var(--accent-crimson-soft)',
      color: 'var(--accent-crimson)',
    };
  }
  if (progress.status === 'relearning') {
    return {
      label: '重学中',
      bg: 'var(--accent-amber-soft)',
      color: 'var(--accent-amber)',
    };
  }
  if (progress.status === 'learning') {
    return {
      label: '学习中',
      bg: 'var(--accent-sky-soft)',
      color: 'var(--accent-sky)',
    };
  }
  return {
    label: '复习中',
    bg: 'var(--accent-emerald-soft)',
    color: 'var(--accent-emerald)',
  };
}

/** Escape string for safe RegExp construction. */
export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Build a forgiving stem-aware regex that matches headword and common English inflections. */
export function buildWordMatchRegex(word: string): RegExp {
  const clean = word.trim();
  if (!clean) return /(?!)/gi;
  const escaped = escapeRegExp(clean);
  // Allow simple inflection endings (-s, -es, -ed, -d, -ing, -er, -est, -ly)
  // and drop trailing 'e' or 'y' stem variations when length >= 4.
  const variants: string[] = [`${escaped}(?:s|es|ed|d|ing|er|est|ly)?`];
  if (clean.length >= 4 && clean.endsWith('e')) {
    const stem = escapeRegExp(clean.slice(0, -1));
    variants.push(`${stem}(?:ing|ed|er|est)`);
  }
  if (clean.length >= 4 && clean.endsWith('y')) {
    const stem = escapeRegExp(clean.slice(0, -1));
    variants.push(`${stem}(?:ies|ied|ier|iest|ily)`);
  }
  return new RegExp(`\\b(${variants.join('|')})\\b`, 'gi');
}

export interface TextSegment {
  text: string;
  isMatch: boolean;
}

/** Split an English sentence into plain and target-word matched segments for safe React highlighting. */
export function splitSentenceWithHighlight(sentence: string, targetWord: string): TextSegment[] {
  if (!sentence || !targetWord) return [{ text: sentence, isMatch: false }];
  const regex = buildWordMatchRegex(targetWord);
  const parts: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(sentence)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: sentence.slice(lastIndex, match.index), isMatch: false });
    }
    parts.push({ text: match[0], isMatch: true });
    lastIndex = match.index + match[0].length;
    if (match[0].length === 0) regex.lastIndex += 1;
  }
  if (lastIndex < sentence.length) {
    parts.push({ text: sentence.slice(lastIndex), isMatch: false });
  }
  return parts.length > 0 ? parts : [{ text: sentence, isMatch: false }];
}

/** Replace occurrences of the target word with a blank line for cloze quiz questions. */
export function maskWordInSentence(sentence: string, targetWord: string): string {
  const regex = buildWordMatchRegex(targetWord);
  return sentence.replace(regex, ' ________ ');
}

/** Format duration in milliseconds to readable Chinese string (e.g. `2分18秒`). */
export function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min <= 0) return `${sec}秒`;
  if (min < 60) return `${min}分${sec.toString().padStart(2, '0')}秒`;
  const hrs = Math.floor(min / 60);
  const remMin = min % 60;
  return `${hrs}时${remMin}分`;
}

/** Check whether an event target is an editable field where global study shortcuts must yield. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

/** Compact deck pills shared across Study / Spelling / Quiz screens. */
export const QUICK_DECK_OPTIONS: readonly { id: DeckId; label: string }[] = [
  { id: 'all', label: '核心全库' },
  { id: 'tier-s', label: 'S级高频' },
  { id: 'tier-a', label: 'A级重点' },
  { id: 'polysemy', label: '熟词僻义' },
  { id: 'leech', label: '顽固词' },
  { id: 'starred', label: '已收藏' },
  { id: 'due', label: '今日到期' },
] as const;

/** Summarize a word's primary Chinese meanings cleanly into one line. */
export function summarizeMeanings(word: VocabWord, maxItems = 2): string {
  return word.translations
    .slice(0, maxItems)
    .map((t) => `${t.pos ? `${t.pos} ` : ''}${t.cn}`)
    .join('；');
}

/** Fisher-Yates shuffle returning a new array. */
export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
