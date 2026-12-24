import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Bookmark,
  Download,
  Flame,
  Headphones,
  Leaf,
  Moon,
  Plus,
  ScanText,
  Search,
  Sparkles,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { Badge, FreqBadge, Keycap } from '@/components/ui/primitives';
import { corpusLoader } from '@/engine/corpusLoader';
import { useAppStore } from '@/stores/useAppStore';
import type { AppTheme, VocabWord } from '@/types';

interface PaletteCommand {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  run: () => void;
}

type PaletteRow =
  | { kind: 'command'; command: PaletteCommand }
  | { kind: 'word'; word: VocabWord };

export const CommandPalette: React.FC = () => {
  const words = useAppStore((s) => s.words);
  const progressMap = useAppStore((s) => s.progressMap);
  const settings = useAppStore((s) => s.settings);
  const navigate = useAppStore((s) => s.navigate);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const toggleStarred = useAppStore((s) => s.toggleStarred);
  const pushWordToStudy = useAppStore((s) => s.pushWordToStudy);
  const exportUserData = useAppStore((s) => s.exportUserData);
  const showToast = useAppStore((s) => s.showToast);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Global Ctrl+K / Cmd+K and custom header event
  useEffect(() => {
    const openPalette = (): void => {
      setOpen(true);
      setActiveIndex(0);
    };
    const handleKeyDown = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) setActiveIndex(0);
          return next;
        });
      }
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('kaoyanlex:open-palette', openPalette);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('kaoyanlex:open-palette', openPalette);
    };
  }, []);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 20);
      return () => window.clearTimeout(id);
    }
    setQuery('');
    setActiveIndex(0);
    return undefined;
  }, [open]);

  const commands = useMemo<PaletteCommand[]>(() => {
    const themeOrder: AppTheme[] = ['paper', 'midnight', 'forest'];
    const themeLabels: Record<AppTheme, string> = {
      paper: '暖纸书卷',
      midnight: '深夜自习室',
      forest: '护眼墨韵',
    };
    const nextTheme = themeOrder[(themeOrder.indexOf(settings.theme) + 1) % themeOrder.length];
    const ThemeIcon =
      nextTheme === 'paper' ? Sun : nextTheme === 'midnight' ? Moon : Leaf;

    return [
      {
        id: 'cmd-icebreak',
        title: '3 分钟破冰 · 先背 5 词',
        subtitle: '零压力开启一个微回合，快速进入心流状态',
        icon: Sparkles,
        accentColor: 'var(--accent-emerald)',
        run: () => {
          navigate('study', { sessionLimit: 5 });
          setOpen(false);
        },
      },
      {
        id: 'cmd-radio',
        title: '进入磨耳朵听背电台',
        subtitle: '闭眼听英汉释义与例句，通勤睡前零疲劳',
        icon: Headphones,
        accentColor: 'var(--accent-primary)',
        run: () => {
          navigate('radio');
          setOpen(false);
        },
      },
      {
        id: 'cmd-scanner',
        title: '真题段落秒析台',
        subtitle: '粘贴任意英文长段，毫秒级高亮熟词僻义与高频生词',
        icon: ScanText,
        accentColor: 'var(--accent-sky)',
        run: () => {
          navigate('lab', { labTab: 'scanner' });
          setOpen(false);
        },
      },
      {
        id: 'cmd-theme',
        title: `切换主题 → ${themeLabels[nextTheme]}`,
        subtitle: `当前：${themeLabels[settings.theme]}（暖纸 / 深夜 / 墨韵循环切换）`,
        icon: ThemeIcon,
        accentColor: 'var(--accent-amber)',
        run: () => {
          void updateSettings({ theme: nextTheme });
          showToast(`已切换主题：${themeLabels[nextTheme]}`, 'info');
          setOpen(false);
        },
      },
      {
        id: 'cmd-export',
        title: '导出 JSON 完整备份',
        subtitle: '包含 FSRS 进度、复习日志、个人笔记与长难句书签',
        icon: Download,
        accentColor: 'var(--accent-emerald)',
        run: () => {
          void exportUserData().then((payload) => {
            const stamp = new Date().toISOString().slice(0, 10);
            const blob = new Blob([JSON.stringify(payload, null, 2)], {
              type: 'application/json;charset=utf-8',
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `kaoyanlex-backup-${stamp}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            showToast(`已导出完整备份（${payload.wordProgress.length} 条记录）`, 'success');
          });
          setOpen(false);
        },
      },
    ];
  }, [settings.theme, navigate, updateSettings, exportUserData, showToast]);

  const isCommandPrefix = query.trimStart().startsWith('>');
  const effectiveQuery = isCommandPrefix ? query.trimStart().slice(1).trim() : query.trim();

  const rows = useMemo<PaletteRow[]>(() => {
    if (!open) return [];
    if (!effectiveQuery || isCommandPrefix) {
      const q = effectiveQuery.toLowerCase();
      const matchedCmds = q
        ? commands.filter(
            (c) =>
              c.title.toLowerCase().includes(q) || c.subtitle.toLowerCase().includes(q),
          )
        : commands;
      return matchedCmds.map((command) => ({ kind: 'command', command }));
    }

    const matchedWords = corpusLoader
      .searchWords(words, { query: effectiveQuery, sortBy: 'rank' }, progressMap)
      .slice(0, 12);
    return matchedWords.map((word) => ({ kind: 'word', word }));
  }, [open, effectiveQuery, isCommandPrefix, commands, words, progressMap]);

  useEffect(() => {
    setActiveIndex(0);
  }, [effectiveQuery, isCommandPrefix]);

  // Keep highlighted row visible when moving with arrow keys
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-palette-idx="${activeIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  if (!open || typeof document === 'undefined') return null;

  const executeRow = (row: PaletteRow): void => {
    if (row.kind === 'command') {
      row.command.run();
      return;
    }
    navigate('dictionary', { focusWordId: row.word.id });
    setOpen(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (rows.length > 0) setActiveIndex((i) => (i + 1) % rows.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (rows.length > 0) setActiveIndex((i) => (i - 1 + rows.length) % rows.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = rows[activeIndex];
      if (target) executeRow(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="全局随手查词与快捷指令"
      className="fixed inset-0 z-[65] flex items-start justify-center bg-black/45 px-4 pt-[12dvh] backdrop-blur-[2px]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-3xl ky-card-elevated animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search bar */}
        <div className="flex items-center gap-3 border-b border-edge-subtle px-4 py-3.5">
          <Search className="h-4.5 w-4.5 shrink-0 text-ink-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="输入英文 / 中文即时查 5,615 词，或输入 > 搜索快捷指令…"
            className="w-full bg-transparent text-sm text-ink placeholder:text-ink-muted outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="清空搜索"
              className="rounded-lg p-1 text-ink-muted hover:bg-subtle hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <Keycap>Esc</Keycap>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[56dvh] overflow-y-auto p-2">
          {!effectiveQuery && !isCommandPrefix && (
            <div className="px-3 pb-1.5 pt-1 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
              快捷指令（也可直接打字查词）
            </div>
          )}

          {rows.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-ink-muted">
              未找到匹配的{isCommandPrefix ? '指令' : '考研词汇'}，换个关键词试试？
            </div>
          ) : (
            <div className="space-y-0.5">
              {rows.map((row, idx) => {
                const selected = idx === activeIndex;

                if (row.kind === 'command') {
                  const Icon = row.command.icon;
                  return (
                    <button
                      key={row.command.id}
                      data-palette-idx={idx}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => executeRow(row)}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors"
                      style={{
                        backgroundColor: selected ? 'var(--accent-primary-soft)' : 'transparent',
                      }}
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-subtle"
                        style={{ color: row.command.accentColor }}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-ink">{row.command.title}</div>
                        <div className="truncate text-xs text-ink-muted">
                          {row.command.subtitle}
                        </div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted" />
                    </button>
                  );
                }

                const word = row.word;
                const p = progressMap[word.id];
                const isStarred = Boolean(p?.starred);

                return (
                  <div
                    key={word.id}
                    data-palette-idx={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => executeRow(row)}
                    role="button"
                    tabIndex={-1}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors"
                    style={{
                      backgroundColor: selected ? 'var(--accent-primary-soft)' : 'transparent',
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-editorial text-base font-bold text-ink">
                          {word.word}
                        </span>
                        <span className="font-mono-tech text-[11px] text-ink-muted">
                          /{word.usphone}/
                        </span>
                        <FreqBadge tier={word.examFreq} compact />
                        {word.polysemyTrap && (
                          <Badge tone="crimson" className="text-[10px]">
                            <Flame className="h-2.5 w-2.5" />
                            僻义
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-secondary">
                        {word.translations[0]?.pos} {word.translations[0]?.cn}
                      </p>
                    </div>

                    <div
                      className="flex shrink-0 items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void audioEngine.speakWord(word.word, {
                            accent: settings.accent,
                            rate: settings.audioSpeed,
                          })
                        }
                        aria-label={`发音 ${word.word}`}
                        title="朗读发音"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-surface hover:text-ink"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void toggleStarred(word.id).then((st) => {
                            showToast(st ? `已收藏「${word.word}」` : `已取消收藏「${word.word}」`, 'info');
                          });
                        }}
                        aria-label={isStarred ? `取消收藏 ${word.word}` : `收藏 ${word.word}`}
                        title={isStarred ? '取消收藏' : '星标收藏'}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-surface"
                        style={{ color: isStarred ? 'var(--accent-amber)' : 'var(--text-muted)' }}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isStarred ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void pushWordToStudy(word.id);
                          showToast(`已将「${word.word}」加入 FSRS 复习队列`, 'success');
                        }}
                        title="加入 FSRS 强化队列"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-ink-inverse hover:opacity-90"
                        style={{ backgroundColor: 'var(--accent-primary)' }}
                      >
                        <Plus className="h-3 w-3" />
                        <span className="hidden sm:inline">加入 FSRS</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer hints */}
        <div className="flex items-center justify-between border-t border-edge-subtle bg-subtle/50 px-4 py-2 text-[11px] text-ink-muted">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Keycap>↑</Keycap>
              <Keycap>↓</Keycap> 选择
            </span>
            <span className="inline-flex items-center gap-1">
              <Keycap>Enter</Keycap> {isCommandPrefix || !effectiveQuery ? '执行指令' : '打开词典'}
            </span>
          </div>
          <span className="font-mono-tech">共索引 {words.length.toLocaleString()} 词</span>
        </div>
      </div>
    </div>,
    document.body,
  );
};
