import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Coffee, Flame, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { useAppStore } from '@/stores/useAppStore';
import type { PomodoroWidgetProps } from '@/types';

type TimerPhase = 'focus' | 'shortBreak' | 'longBreak';

const PHASE_META: Record<TimerPhase, { label: string; badge: string; colorVar: string }> = {
  focus: { label: '深度专注', badge: '专注', colorVar: 'var(--accent-primary)' },
  shortBreak: { label: '短歇养神', badge: '短休', colorVar: 'var(--accent-emerald)' },
  longBreak: { label: '长歇恢复', badge: '长休', colorVar: 'var(--accent-sky)' },
};

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PomodoroWidget: React.FC<PomodoroWidgetProps> = ({ compact = false, className = '' }) => {
  const settings = useAppStore((s) => s.settings);
  const recordPomodoroComplete = useAppStore((s) => s.recordPomodoroComplete);
  const showToast = useAppStore((s) => s.showToast);
  const getTodayStats = useAppStore((s) => s.getTodayStats);
  const dailyStatsMap = useAppStore((s) => s.dailyStatsMap);

  const getPhaseDurationSeconds = useCallback(
    (p: TimerPhase): number => {
      if (p === 'focus') return Math.max(1, settings.pomodoroMinutes || 25) * 60;
      if (p === 'shortBreak') return Math.max(1, settings.breakMinutes || 5) * 60;
      return 15 * 60;
    },
    [settings.pomodoroMinutes, settings.breakMinutes],
  );

  const [phase, setPhase] = useState<TimerPhase>('focus');
  const [secondsLeft, setSecondsLeft] = useState<number>(() => getPhaseDurationSeconds('focus'));
  const [running, setRunning] = useState<boolean>(false);
  const [popoverOpen, setPopoverOpen] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const endTimeRef = useRef<number | null>(null);
  const secondsLeftRef = useRef<number>(secondsLeft);
  secondsLeftRef.current = secondsLeft;

  const totalSeconds = getPhaseDurationSeconds(phase);
  const progress = totalSeconds > 0 ? Math.min(1, Math.max(0, 1 - secondsLeft / totalSeconds)) : 0;

  // Sync remaining time when user edits pomodoro duration in Settings while idle
  useEffect(() => {
    if (!running && endTimeRef.current === null) {
      setSecondsLeft(getPhaseDurationSeconds(phase));
    }
  }, [getPhaseDurationSeconds, phase, running]);

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!popoverOpen) return;
    const handlePointer = (e: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [popoverOpen]);

  // Drift-free countdown tick loop
  useEffect(() => {
    if (!running) {
      endTimeRef.current = null;
      return;
    }

    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + secondsLeftRef.current * 1000;
    }

    const tick = (): void => {
      if (endTimeRef.current === null) return;
      const remainingMs = endTimeRef.current - Date.now();
      if (remainingMs <= 0) {
        endTimeRef.current = null;
        setRunning(false);
        setSecondsLeft(0);
        audioEngine.playEffect('pomodoro', settings.soundEffects);

        if (phase === 'focus') {
          const completedMs = totalSeconds * 1000;
          void recordPomodoroComplete(completedMs);
          showToast(`已完成一个专注番茄钟（${Math.round(totalSeconds / 60)} 分钟），休息一下吧`, 'success');
          setPhase('shortBreak');
          setSecondsLeft(getPhaseDurationSeconds('shortBreak'));
        } else {
          showToast('休息结束，点击开始新一轮专注背词', 'info');
          setPhase('focus');
          setSecondsLeft(getPhaseDurationSeconds('focus'));
        }
        return;
      }
      setSecondsLeft(Math.ceil(remainingMs / 1000));
    };

    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [
    running,
    phase,
    totalSeconds,
    settings.soundEffects,
    recordPomodoroComplete,
    showToast,
    getPhaseDurationSeconds,
  ]);

  const handleToggleRun = (e?: React.MouseEvent): void => {
    e?.stopPropagation();
    if (running) {
      setRunning(false);
    } else {
      const nextSeconds = secondsLeft <= 0 ? getPhaseDurationSeconds(phase) : secondsLeft;
      setSecondsLeft(nextSeconds);
      endTimeRef.current = Date.now() + nextSeconds * 1000;
      setRunning(true);
    }
  };

  const handleReset = (): void => {
    setRunning(false);
    endTimeRef.current = null;
    setSecondsLeft(getPhaseDurationSeconds(phase));
  };

  const handleSelectPhase = (nextPhase: TimerPhase): void => {
    setRunning(false);
    endTimeRef.current = null;
    setPhase(nextPhase);
    setSecondsLeft(getPhaseDurationSeconds(nextPhase));
  };

  const todayPomodoros = (() => {
    void dailyStatsMap;
    return getTodayStats().pomodoroCount;
  })();

  const phaseMeta = PHASE_META[phase];
  const ringRadius = 7;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progress);

  const presetButtons: Array<{ key: TimerPhase; label: string; mins: number }> = [
    { key: 'focus', label: '专注', mins: Math.max(1, settings.pomodoroMinutes || 25) },
    { key: 'shortBreak', label: '短休', mins: Math.max(1, settings.breakMinutes || 5) },
    { key: 'longBreak', label: '长休', mins: 15 },
  ];

  const panelContent = (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {phase === 'focus' ? (
            <Flame className="h-4 w-4" style={{ color: phaseMeta.colorVar }} />
          ) : (
            <Coffee className="h-4 w-4" style={{ color: phaseMeta.colorVar }} />
          )}
          <span className="text-sm font-semibold text-ink">{phaseMeta.label}</span>
        </div>
        <span className="rounded-full bg-subtle px-2 py-0.5 font-mono-tech text-[11px] text-ink-muted">
          今日 {todayPomodoros} 颗
        </span>
      </div>

      {/* Mode preset tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-subtle p-1">
        {presetButtons.map((preset) => {
          const active = phase === preset.key;
          return (
            <button
              key={preset.key}
              type="button"
              onClick={() => handleSelectPhase(preset.key)}
              className="rounded-lg px-2 py-1.5 text-xs font-medium transition-all"
              style={
                active
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      color: PHASE_META[preset.key].colorVar,
                      boxShadow: 'var(--shadow-xs)',
                    }
                  : { color: 'var(--text-muted)' }
              }
            >
              {preset.label} {preset.mins}m
            </button>
          );
        })}
      </div>

      {/* Countdown readout + slim progress bar */}
      <div className="rounded-2xl border border-edge-subtle bg-subtle/70 px-4 py-3 text-center">
        <div className="font-mono-tech text-3xl font-bold tracking-tight text-ink">
          {formatClock(secondsLeft)}
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-muted-bg">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${Math.round(progress * 100)}%`,
              backgroundColor: phaseMeta.colorVar,
            }}
          />
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleToggleRun}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-ink-inverse transition-opacity hover:opacity-90"
          style={{ backgroundColor: phaseMeta.colorVar }}
        >
          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{running ? '暂停计时' : secondsLeft < totalSeconds ? '继续计时' : '开始计时'}</span>
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="重置番茄钟"
          title="重置当前阶段"
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-edge bg-surface text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );

  if (!compact) {
    return (
      <div className={`rounded-2xl p-5 ky-card ${className}`}>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-ink-muted">
          <Timer className="h-3.5 w-3.5" style={{ color: phaseMeta.colorVar }} />
          专注番茄钟
        </div>
        {panelContent}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div
        className="flex h-9 items-center gap-1.5 rounded-xl border border-edge-subtle bg-surface pl-2.5 pr-1.5 transition-colors hover:border-edge-strong"
        style={
          running
            ? {
                borderColor:
                  phase === 'focus'
                    ? 'var(--accent-primary-border)'
                    : 'var(--accent-emerald-border)',
              }
            : undefined
        }
      >
        <button
          type="button"
          onClick={() => setPopoverOpen((prev) => !prev)}
          aria-expanded={popoverOpen}
          aria-label="展开番茄专注计时器"
          className="flex items-center gap-2 text-left"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" className="-rotate-90 shrink-0" aria-hidden="true">
            <circle
              cx="9"
              cy="9"
              r={ringRadius}
              fill="none"
              stroke="var(--border-default)"
              strokeWidth="2"
            />
            <circle
              cx="9"
              cy="9"
              r={ringRadius}
              fill="none"
              stroke={phaseMeta.colorVar}
              strokeWidth="2"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              strokeLinecap="round"
            />
          </svg>
          <span className="font-mono-tech text-xs font-semibold text-ink">
            {formatClock(secondsLeft)}
          </span>
          <span
            className="hidden rounded px-1.5 py-0.5 text-[10px] font-medium sm:inline"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: running ? phaseMeta.colorVar : 'var(--text-muted)',
            }}
          >
            {phaseMeta.badge}
          </span>
        </button>

        <button
          type="button"
          onClick={handleToggleRun}
          aria-label={running ? '暂停番茄钟' : '开始番茄钟'}
          title={running ? '暂停' : '开始'}
          className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-lg transition-colors hover:bg-subtle"
          style={{ color: running ? phaseMeta.colorVar : 'var(--text-secondary)' }}
        >
          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
      </div>

      {popoverOpen && (
        <div
          className="absolute right-0 top-11 z-40 w-68 rounded-2xl p-4 ky-card-elevated animate-pop-in"
          role="dialog"
          aria-label="番茄钟设置"
        >
          {panelContent}
        </div>
      )}
    </div>
  );
};
