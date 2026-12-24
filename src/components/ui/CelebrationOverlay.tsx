import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Award, Flame, Sparkles, Trophy } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import type { CelebrationEvent } from '@/types';

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  color: string;
  alpha: number;
  shape: 'rect' | 'circle';
}

const EDITORIAL_PALETTE = [
  '#C2410C', // vermilion red-ink
  '#D97706', // warm amber gold
  '#0F766E', // mastery emerald
  '#F59E0B', // study lamp gold
  '#0369A1', // scholar ink blue
  '#B91C1C', // seal crimson
];

const KIND_META: Record<
  CelebrationEvent['kind'],
  { colorVar: string; softVar: string; borderVar: string; icon: React.ComponentType<{ className?: string }> }
> = {
  capsule: {
    colorVar: 'var(--accent-primary)',
    softVar: 'var(--accent-primary-soft)',
    borderVar: 'var(--accent-primary-border)',
    icon: Sparkles,
  },
  daily: {
    colorVar: 'var(--accent-emerald)',
    softVar: 'var(--accent-emerald-soft)',
    borderVar: 'var(--accent-emerald-border)',
    icon: Trophy,
  },
  achievement: {
    colorVar: 'var(--accent-amber)',
    softVar: 'var(--accent-amber-soft)',
    borderVar: 'var(--accent-amber-border)',
    icon: Award,
  },
  streak: {
    colorVar: 'var(--accent-crimson)',
    softVar: 'var(--accent-crimson-soft)',
    borderVar: 'var(--accent-crimson-border)',
    icon: Flame,
  },
};

export const CelebrationOverlay: React.FC = () => {
  const event = useAppStore((s) => s.celebrationEvent);
  const celebrationEffects = useAppStore((s) => s.settings.celebrationEffects);
  const dismissCelebration = useAppStore((s) => s.dismissCelebration);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Auto-dismiss after 2.8s
  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(() => {
      dismissCelebration();
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [event, dismissCelebration]);

  // Tasteful editorial confetti burst on lightweight canvas
  useEffect(() => {
    if (!event || !celebrationEffects) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.scale(dpr, dpr);

    const originX = width / 2;
    const originY = Math.min(130, height * 0.16);
    const particles: ConfettiParticle[] = Array.from({ length: 42 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 42 + (Math.random() - 0.5) * 0.45;
      const speed = 3.2 + Math.random() * 5.8;
      return {
        x: originX + (Math.random() - 0.5) * 60,
        y: originY + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed * 1.15,
        vy: Math.sin(angle) * speed * 0.8 - 2.6,
        size: 5 + Math.random() * 5,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.24,
        color: EDITORIAL_PALETTE[i % EDITORIAL_PALETTE.length],
        alpha: 1,
        shape: i % 3 === 0 ? 'circle' : 'rect',
      };
    });

    let rafId = 0;
    const startMs = performance.now();
    const durationMs = 2100;

    const renderFrame = (now: number): void => {
      const elapsed = now - startMs;
      ctx.clearRect(0, 0, width, height);

      const fadeRatio = Math.max(0, 1 - Math.max(0, elapsed - 950) / (durationMs - 950));
      let anyVisible = false;

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.16; // gentle paper gravity
        p.vx *= 0.985;
        p.rotation += p.vRot;
        p.alpha = fadeRatio;

        if (p.alpha <= 0.02 || p.y > height + 30) continue;
        anyVisible = true;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.48, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size * 0.6, -p.size * 0.32, p.size * 1.2, p.size * 0.64);
        }
        ctx.restore();
      }

      if (elapsed < durationMs && anyVisible) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [event, celebrationEffects]);

  if (!event || typeof document === 'undefined') return null;

  const meta = KIND_META[event.kind];
  const Icon = meta.icon;

  return createPortal(
    <>
      {celebrationEffects && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[69]"
        />
      )}

      <div
        role="status"
        aria-live="polite"
        onClick={dismissCelebration}
        className="fixed left-1/2 top-[4.5rem] z-[70] flex max-w-md -translate-x-1/2 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 shadow-xl backdrop-blur-md animate-combo-pop"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: meta.borderVar,
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{
            backgroundColor: meta.softVar,
            color: meta.colorVar,
          }}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 pr-1">
          <div className="font-editorial text-sm font-bold text-ink">{event.title}</div>
          <div className="mt-0.5 text-xs text-ink-secondary">{event.subtitle}</div>
        </div>
      </div>
    </>,
    document.body,
  );
};
