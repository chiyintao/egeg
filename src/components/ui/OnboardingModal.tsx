import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Calendar, Flame, Leaf, Sparkles, Target, X } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import type { PacePreset } from '@/types';

interface PaceCardDef {
  id: PacePreset;
  emoji: string;
  name: string;
  badge?: string;
  dailyLine: string;
  desc: string;
  accentColor: string;
  accentSoft: string;
  accentBorder: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PACE_CARDS: readonly PaceCardDef[] = [
  {
    id: 'gentle',
    emoji: '🟢',
    name: '佛系防劝退',
    dailyLine: '每天 10 新词 · 3 分钟即打卡',
    desc: '适合没耐心或刚重启备考，先用极低门槛养成不断签的手感。',
    accentColor: 'var(--accent-emerald)',
    accentSoft: 'var(--accent-emerald-soft)',
    accentBorder: 'var(--accent-emerald-border)',
    icon: Leaf,
  },
  {
    id: 'steady',
    emoji: '🟡',
    name: '稳扎稳打',
    badge: '推荐',
    dailyLine: '每天 25 新词 · 约 15 分钟',
    desc: '经典考研英语一推进节奏，配合 FSRS-6 智能防遗忘稳步上岸。',
    accentColor: 'var(--accent-amber)',
    accentSoft: 'var(--accent-amber-soft)',
    accentBorder: 'var(--accent-amber-border)',
    icon: Target,
  },
  {
    id: 'sprint',
    emoji: '🔴',
    name: '硬核冲刺',
    dailyLine: '每天 50 新词 · 约 30 分钟',
    desc: '高强度深度模式，默认展开同根词族谱与详尽语法语境解析。',
    accentColor: 'var(--accent-crimson)',
    accentSoft: 'var(--accent-crimson-soft)',
    accentBorder: 'var(--accent-crimson-border)',
    icon: Flame,
  },
];

const EXAM_DATE_PRESETS: readonly { label: string; value: string }[] = [
  { label: '2026 届初试 (2026-12-19)', value: '2026-12-19' },
  { label: '2027 届初试 (2027-12-18)', value: '2027-12-18' },
];

export const OnboardingModal: React.FC = () => {
  const initialized = useAppStore((s) => s.initialized);
  const settings = useAppStore((s) => s.settings);
  const applyPacePreset = useAppStore((s) => s.applyPacePreset);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const navigate = useAppStore((s) => s.navigate);

  const [selectedPace, setSelectedPace] = useState<PacePreset>('steady');
  const [examDate, setExamDate] = useState<string>(settings.examDate || '2027-12-18');
  const [submitting, setSubmitting] = useState(false);

  const isOpen = initialized && !settings.onboardingDone;

  useEffect(() => {
    if (isOpen && settings.examDate) {
      setExamDate(settings.examDate);
    }
  }, [isOpen, settings.examDate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        void completeOnboarding();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, completeOnboarding]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSkipToHome = async (): Promise<void> => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await applyPacePreset(selectedPace);
      await completeOnboarding({ examDate });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartIcebreak = async (): Promise<void> => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await applyPacePreset(selectedPace);
      await completeOnboarding({ examDate });
      navigate('study', { sessionLimit: 5 });
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="欢迎来到研词破晓"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[3px]"
    >
      <div className="relative w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-3xl p-6 sm:p-8 ky-card-elevated animate-pop-in ky-paper-dots">
        <button
          type="button"
          onClick={() => void completeOnboarding()}
          aria-label="跳过新手引导"
          className="absolute right-5 top-5 rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Masthead */}
        <div className="flex items-center gap-3 pr-8">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="研词破晓" className="h-11 w-11 shrink-0 rounded-xl shadow-xs" />
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}>
              <Sparkles className="h-3 w-3" />
              20 秒轻量启程
            </div>
            <h2 className="mt-1 font-editorial text-xl font-bold leading-snug text-ink sm:text-2xl">
              欢迎来到研词破晓 · 先选一个让你毫无压力的节奏
            </h2>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-ink-muted sm:text-sm">
          随时都能在「设置与备份」里调整。我们帮你准备了 5,615 个考研英语一核心词与 294 条熟词僻义，今天先轻松迈出第一步。
        </p>

        {/* 3 Tactile Pace Preset Cards */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PACE_CARDS.map((card) => {
            const Icon = card.icon;
            const active = selectedPace === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedPace(card.id)}
                className="flex flex-col items-start rounded-2xl border p-4 text-left transition-all"
                style={
                  active
                    ? {
                        backgroundColor: card.accentSoft,
                        borderColor: card.accentBorder,
                        boxShadow: `0 0 0 2px ${card.accentSoft}`,
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-default)',
                      }
                }
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: active ? 'var(--bg-surface)' : card.accentSoft,
                      color: card.accentColor,
                    }}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  {card.badge && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--text-inverse)',
                      }}
                    >
                      {card.badge}
                    </span>
                  )}
                </div>

                <div className="mt-3 font-editorial text-base font-bold text-ink">
                  <span className="mr-1" aria-hidden="true">
                    {card.emoji}
                  </span>
                  {card.name}
                </div>
                <div
                  className="mt-1 font-mono-tech text-[11px] font-semibold"
                  style={{ color: card.accentColor }}
                >
                  {card.dailyLine}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                  {card.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* Exam Date Quick Picker */}
        <div className="mt-5 rounded-2xl border border-edge-subtle bg-subtle/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Calendar className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              目标考研初试日期
            </span>
            <input
              type="date"
              value={examDate}
              onChange={(e) => {
                if (e.target.value) setExamDate(e.target.value);
              }}
              aria-label="选择目标考研初试日期"
              className="rounded-lg border border-edge bg-surface px-2.5 py-1 font-mono-tech text-xs text-ink outline-none focus:border-accent"
            />
          </div>

          <div className="mt-2.5 flex flex-wrap gap-2">
            {EXAM_DATE_PRESETS.map((preset) => {
              const selected = examDate === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setExamDate(preset.value)}
                  className="rounded-lg border px-2.5 py-1 font-mono-tech text-xs font-medium transition-all"
                  style={
                    selected
                      ? {
                          backgroundColor: 'var(--accent-primary-soft)',
                          borderColor: 'var(--accent-primary-border)',
                          color: 'var(--accent-primary)',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary & Secondary CTAs */}
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSkipToHome()}
            className="rounded-xl border border-edge bg-surface px-4 py-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
          >
            先逛逛主页
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleStartIcebreak()}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-ink-inverse shadow-sm transition-all hover:opacity-92 active:scale-[0.99]"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Sparkles className="h-4 w-4" />
            <span>立刻破冰 · 先背 5 个词（约 90 秒）</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
