import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { ExamFreqTier } from '@/types';

export type BadgeTone = 'neutral' | 'accent' | 'crimson' | 'emerald' | 'amber' | 'sky' | 'outline';

export interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
  title?: string;
}

const BADGE_STYLES: Record<BadgeTone, React.CSSProperties> = {
  neutral: {
    backgroundColor: 'var(--bg-subtle)',
    color: 'var(--text-secondary)',
    borderColor: 'var(--border-subtle)',
  },
  accent: {
    backgroundColor: 'var(--accent-primary-soft)',
    color: 'var(--accent-primary)',
    borderColor: 'var(--accent-primary-border)',
  },
  crimson: {
    backgroundColor: 'var(--accent-crimson-soft)',
    color: 'var(--accent-crimson)',
    borderColor: 'var(--accent-crimson-border)',
  },
  emerald: {
    backgroundColor: 'var(--accent-emerald-soft)',
    color: 'var(--accent-emerald)',
    borderColor: 'var(--accent-emerald-border)',
  },
  amber: {
    backgroundColor: 'var(--accent-amber-soft)',
    color: 'var(--accent-amber)',
    borderColor: 'var(--accent-amber-border)',
  },
  sky: {
    backgroundColor: 'var(--accent-sky-soft)',
    color: 'var(--accent-sky)',
    borderColor: 'var(--accent-sky-border)',
  },
  outline: {
    backgroundColor: 'transparent',
    color: 'var(--text-secondary)',
    borderColor: 'var(--border-default)',
  },
};

export const Badge: React.FC<BadgeProps> = ({ children, tone = 'neutral', className = '', title }) => (
  <span
    title={title}
    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight ${className}`}
    style={BADGE_STYLES[tone]}
  >
    {children}
  </span>
);

const FREQ_META: Record<ExamFreqTier, { tone: BadgeTone; label: string }> = {
  S: { tone: 'crimson', label: 'S 级超高频' },
  A: { tone: 'accent', label: 'A 级高频' },
  B: { tone: 'sky', label: 'B 级进阶' },
  C: { tone: 'neutral', label: 'C 级拓展' },
};

export const FreqBadge: React.FC<{ tier: ExamFreqTier; compact?: boolean; className?: string }> = ({
  tier,
  compact = false,
  className = '',
}) => {
  const meta = FREQ_META[tier];
  return (
    <Badge tone={meta.tone} className={`font-mono-tech font-semibold ${className}`} title={meta.label}>
      {compact ? tier : `${tier} 级`}
    </Badge>
  );
};

export const Keycap: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <kbd className={`ky-kbd ${className}`}>{children}</kbd>;

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'subtle';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const CARD_PADDING = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6 sm:p-7',
};

export const Card: React.FC<CardProps> = ({
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  ...rest
}) => {
  const surfaceClass =
    variant === 'elevated'
      ? 'ky-card-elevated'
      : variant === 'subtle'
        ? 'bg-subtle border border-edge-subtle'
        : 'ky-card';
  return (
    <div className={`rounded-2xl ${surfaceClass} ${CARD_PADDING[padding]} ${className}`} {...rest}>
      {children}
    </div>
  );
};

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[88dvh] overflow-y-auto rounded-3xl p-6 ky-card-elevated animate-pop-in`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-editorial text-lg font-bold text-ink">{title}</h3>
            {subtitle && <p className="mt-1 text-xs text-ink-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭窗口"
            className="shrink-0 rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
};

/**
 * Highlight occurrences of a target word (including simple inflections) inside a sentence.
 */
export const HighlightText: React.FC<{ text: string; targetWord: string; className?: string }> = ({
  text,
  targetWord,
  className = '',
}) => {
  const clean = targetWord.trim();
  if (!clean) return <span className={className}>{text}</span>;

  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const splitPattern = new RegExp(`(\\b${escaped}(?:s|es|ed|d|ing|er|ers|ly)?\\b)`, 'gi');
  const matchPattern = new RegExp(`^${escaped}(?:s|es|ed|d|ing|er|ers|ly)?$`, 'i');
  const parts = text.split(splitPattern);

  return (
    <span className={className}>
      {parts.map((part, idx) =>
        matchPattern.test(part) ? (
          <mark
            key={idx}
            className="rounded px-0.5 font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary)',
            }}
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        ),
      )}
    </span>
  );
};
