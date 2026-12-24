import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Headphones,
  Mic,
  Moon,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Star,
  Volume2,
  Waves,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { splitSyllables } from '@/engine/morphologyHelper';
import { useAppStore } from '@/stores/useAppStore';
import {
  VOICE_PERSONAS,
  ZH_VOICE_PERSONAS,
  type DeckId,
  type VocabWord,
  type VoicePersonaId,
  type ZhVoicePersonaId,
} from '@/types';
import {
  getTierBadgeStyle,
  isEditableTarget,
  splitSentenceWithHighlight,
  summarizeMeanings,
} from '../study/studyHelpers';

type PlaybackPhase = 'idle' | 'word' | 'pause' | 'meaning' | 'sentence';

const PLAYLIST_OPTIONS: readonly { id: DeckId; label: string }[] = [
  { id: 'due', label: '今日待复习' },
  { id: 'tier-s', label: 'S 级超高频' },
  { id: 'polysemy', label: '熟词僻义' },
  { id: 'starred', label: '我的星标' },
  { id: 'leech', label: '顽固错词' },
  { id: 'all', label: '核心全库' },
] as const;

const REPEAT_OPTIONS = [1, 2, 3] as const;
const SPEED_OPTIONS = [0.8, 1.0, 1.2] as const;
const SLEEP_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 0, label: '不限时' },
  { value: 5, label: '5 分钟' },
  { value: 10, label: '10 分钟' },
  { value: 15, label: '15 分钟' },
] as const;

const PHASE_META: Record<PlaybackPhase, { label: string; color: string; bg: string }> = {
  idle: {
    label: '就绪 · 按 Space 开始磨耳',
    color: 'var(--text-secondary)',
    bg: 'var(--bg-subtle)',
  },
  word: {
    label: '朗读单词',
    color: 'var(--accent-primary)',
    bg: 'var(--accent-primary-soft)',
  },
  pause: {
    label: '留白回忆 1.5s',
    color: 'var(--accent-amber)',
    bg: 'var(--accent-amber-soft)',
  },
  meaning: {
    label: '揭晓中文释义',
    color: 'var(--accent-emerald)',
    bg: 'var(--accent-emerald-soft)',
  },
  sentence: {
    label: '真题例句磨耳',
    color: 'var(--accent-sky)',
    bg: 'var(--accent-sky-soft)',
  },
};

function formatSleepTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const AudioWalkman: React.FC = () => {
  const settings = useAppStore((s) => s.settings);
  const progressMap = useAppStore((s) => s.progressMap);
  const getDeckWords = useAppStore((s) => s.getDeckWords);
  const toggleStarred = useAppStore((s) => s.toggleStarred);
  const toggleMastered = useAppStore((s) => s.toggleMastered);
  const pushWordToStudy = useAppStore((s) => s.pushWordToStudy);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const showToast = useAppStore((s) => s.showToast);

  const [playlistId, setPlaylistId] = useState<DeckId>('tier-s');
  const [cursor, setCursor] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [phase, setPhase] = useState<PlaybackPhase>('idle');
  const [repeatStep, setRepeatStep] = useState(1);
  const [repeatCount, setRepeatCount] = useState<number>(2);
  const [speed, setSpeed] = useState<number>(1.0);
  const [readChinese, setReadChinese] = useState(true);
  const [readSentence, setReadSentence] = useState(true);
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number>(0);

  // Cancellation token for active async playback sequence
  const runTokenRef = useRef<number>(0);
  const sleepTimerRef = useRef<number | null>(null);

  const playlist: VocabWord[] = useMemo(() => {
    const raw = getDeckWords(playlistId);
    if (raw.length > 0) return raw;
    return [];
  }, [getDeckWords, playlistId, progressMap]);

  const safeCursor = playlist.length > 0 ? cursor % playlist.length : 0;
  const currentWord = playlist[safeCursor] ?? null;
  const currentProgress = currentWord ? progressMap[currentWord.id] : undefined;

  const syllableLabel = useMemo(() => {
    if (!currentWord || currentWord.word.length < 8) return null;
    const parts = splitSyllables(currentWord.word);
    return parts.length > 1 ? parts.join('·') : null;
  }, [currentWord]);

  // Zero-latency audio lookahead for the next 3 tracks
  useEffect(() => {
    if (playlist.length <= 1) return;
    const upcoming: string[] = [];
    for (let i = 1; i <= 3; i += 1) {
      const next = playlist[(safeCursor + i) % playlist.length];
      if (next?.word) upcoming.push(next.word);
    }
    if (upcoming.length > 0) {
      audioEngine.prefetchWords(upcoming, settings.accent);
    }
  }, [safeCursor, playlist, settings.accent]);

  const stopAll = useCallback(() => {
    runTokenRef.current += 1;
    audioEngine.stopSpeaking();
    setPhase('idle');
    setRepeatStep(1);
  }, []);

  // Stop speech cleanly on unmount
  useEffect(() => {
    return () => {
      runTokenRef.current += 1;
      audioEngine.stopSpeaking();
      if (sleepTimerRef.current) window.clearInterval(sleepTimerRef.current);
    };
  }, []);

  // Manage sleep countdown
  useEffect(() => {
    if (sleepTimerRef.current) {
      window.clearInterval(sleepTimerRef.current);
      sleepTimerRef.current = null;
    }
    if (sleepMinutes <= 0) {
      setSleepSecondsLeft(0);
      return;
    }
    setSleepSecondsLeft(sleepMinutes * 60);
    sleepTimerRef.current = window.setInterval(() => {
      setSleepSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsPlaying(false);
          stopAll();
          showToast('睡眠定时已到，磨耳电台已轻柔暂停', 'info');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (sleepTimerRef.current) {
        window.clearInterval(sleepTimerRef.current);
        sleepTimerRef.current = null;
      }
    };
  }, [sleepMinutes, stopAll, showToast]);

  const sleepMs = useCallback((ms: number, token: number): Promise<boolean> => {
    return new Promise((resolve) => {
      window.setTimeout(() => {
        resolve(runTokenRef.current === token);
      }, ms);
    });
  }, []);

  // Main hands-free playback sequencer
  useEffect(() => {
    if (!isPlaying || !currentWord) {
      return;
    }

    const token = ++runTokenRef.current;
    const isAlive = () => runTokenRef.current === token;

    const runSequence = async () => {
      // Phase 1: Speak headword repeatCount times
      for (let i = 1; i <= repeatCount; i += 1) {
        if (!isAlive()) return;
        setPhase('word');
        setRepeatStep(i);
        await audioEngine.speakWord(currentWord.word, {
          accent: settings.accent,
          voice: settings.voicePersona,
          rate: speed,
        });
        if (!isAlive()) return;
        if (i < repeatCount) {
          const ok = await sleepMs(450, token);
          if (!ok) return;
        }
      }

      // Phase 2: 1.5s mental recall breath pause
      if (!isAlive()) return;
      setPhase('pause');
      const okPause = await sleepMs(1500, token);
      if (!okPause) return;

      // Phase 3: Reveal & optionally speak Chinese meaning
      setPhase('meaning');
      if (readChinese) {
        const cnSpeech = summarizeMeanings(currentWord, 1)
          .replace(/[a-zA-Z.&/()[\]]+/g, ' ')
          .replace(/；/g, '，')
          .trim();
        if (cnSpeech) {
          await audioEngine.speakChinese(cnSpeech, Math.min(1.2, speed + 0.05));
        }
      } else {
        const okShow = await sleepMs(1800, token);
        if (!okShow) return;
      }
      if (!isAlive()) return;
      const okGap = await sleepMs(450, token);
      if (!okGap) return;

      // Phase 4: Optional context sentence audio
      const topSentence = currentWord.sentences[0];
      if (readSentence && topSentence?.en) {
        setPhase('sentence');
        await audioEngine.speakSentence(topSentence.en, {
          accent: settings.accent,
          voice: settings.voicePersona,
          rate: speed,
        });
        if (!isAlive()) return;
        const okEnd = await sleepMs(750, token);
        if (!okEnd) return;
      } else {
        const okEnd = await sleepMs(650, token);
        if (!okEnd) return;
      }

      if (!isAlive()) return;
      setCursor((c) => (playlist.length > 0 ? (c + 1) % playlist.length : 0));
    };

    void runSequence();

    return () => {
      runTokenRef.current += 1;
      audioEngine.stopSpeaking();
    };
  }, [
    isPlaying,
    safeCursor,
    currentWord,
    repeatCount,
    speed,
    readChinese,
    readSentence,
    settings.accent,
    settings.voicePersona,
    playlist.length,
    sleepMs,
  ]);

  const handleTogglePlay = useCallback(() => {
    if (playlist.length === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      stopAll();
    } else {
      setIsPlaying(true);
    }
  }, [playlist.length, isPlaying, stopAll]);

  const handlePrev = useCallback(() => {
    if (playlist.length === 0) return;
    stopAll();
    setCursor((c) => (c - 1 + playlist.length) % playlist.length);
  }, [playlist.length, stopAll]);

  const handleNext = useCallback(() => {
    if (playlist.length === 0) return;
    stopAll();
    setCursor((c) => (c + 1) % playlist.length);
  }, [playlist.length, stopAll]);

  const handleSwitchPlaylist = (id: DeckId): void => {
    stopAll();
    setIsPlaying(false);
    setPlaylistId(id);
    setCursor(0);
  };

  const handleBlindPush = useCallback(async () => {
    if (!currentWord) return;
    await pushWordToStudy(currentWord.id);
    audioEngine.playEffect('tick', settings.soundEffects);
  }, [currentWord, pushWordToStudy, settings.soundEffects]);

  const handleBlindStar = useCallback(async () => {
    if (!currentWord) return;
    await toggleStarred(currentWord.id);
  }, [currentWord, toggleStarred]);

  const handleBlindMaster = useCallback(async () => {
    if (!currentWord) return;
    const mastered = await toggleMastered(currentWord.id);
    if (mastered) {
      audioEngine.playEffect('correct', settings.soundEffects);
      handleNext();
    }
  }, [currentWord, toggleMastered, settings.soundEffects, handleNext]);

  // Keyboard controls for hands-free listening
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isEditableTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (key === 'f') {
        e.preventDefault();
        void handleBlindStar();
      } else if (key === '1') {
        e.preventDefault();
        void handleBlindPush();
      } else if (key === 'm') {
        e.preventDefault();
        void handleBlindMaster();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay, handlePrev, handleNext, handleBlindStar, handleBlindPush, handleBlindMaster]);

  const phaseMeta = PHASE_META[phase];
  const revealMeaning = phase === 'meaning' || phase === 'sentence' || !isPlaying;

  return (
    <div className="mx-auto max-w-4xl space-y-3.5">
      {/* Playlist Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-edge-subtle bg-surface p-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 px-2 text-xs font-medium text-ink-muted">
            <Headphones className="h-3.5 w-3.5" />
            歌单
          </span>
          {PLAYLIST_OPTIONS.map((pl) => {
            const active = playlistId === pl.id;
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => handleSwitchPlaylist(pl.id)}
                className="rounded-xl px-3 py-1.5 text-xs font-medium transition-all"
                style={
                  active
                    ? { backgroundColor: 'var(--accent-primary)', color: 'var(--text-inverse)' }
                    : { backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }
                }
              >
                {pl.label}
              </button>
            );
          })}
        </div>

        {sleepSecondsLeft > 0 && (
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono-tech text-[11px] font-semibold"
            style={{ backgroundColor: 'var(--accent-sky-soft)', color: 'var(--accent-sky)' }}
          >
            <Moon className="h-3 w-3" />
            {formatSleepTimer(sleepSecondsLeft)}
          </span>
        )}
      </div>

      {!currentWord ? (
        <div className="rounded-3xl p-12 text-center ky-card-elevated">
          <Headphones className="mx-auto mb-3 h-10 w-10 text-ink-muted" />
          <h2 className="font-editorial text-xl font-bold text-ink">当前歌单暂无可播放词汇</h2>
          <p className="mt-2 text-sm text-ink-muted">
            切换至「S 级超高频」或「熟词僻义」即可开启闭眼磨耳朵听背。
          </p>
          <button
            type="button"
            onClick={() => handleSwitchPlaylist('tier-s')}
            className="mt-5 rounded-xl px-5 py-2.5 text-sm font-semibold text-ink-inverse"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            播放 S 级高频歌单
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl ky-card-elevated">
          {/* Top Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge-subtle bg-elevated px-6 py-3.5">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                style={{ backgroundColor: phaseMeta.bg, color: phaseMeta.color }}
              >
                <Waves className="h-3.5 w-3.5" />
                {phase === 'word'
                  ? `朗读单词 (${repeatStep}/${repeatCount})`
                  : phaseMeta.label}
              </span>
              <span
                className="rounded-md border px-2 py-0.5 font-mono-tech text-[11px] font-semibold"
                style={{
                  backgroundColor: getTierBadgeStyle(currentWord.examFreq).bg,
                  color: getTierBadgeStyle(currentWord.examFreq).color,
                  borderColor: getTierBadgeStyle(currentWord.examFreq).border,
                }}
              >
                {currentWord.examFreq}
              </span>
              {currentWord.polysemyTrap && (
                <span
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-crimson-soft)',
                    color: 'var(--accent-crimson)',
                  }}
                >
                  <Flame className="h-3 w-3" />
                  僻义
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1 rounded-xl border border-edge-subtle bg-subtle px-2 py-1 text-[11px] text-ink-secondary">
                <Mic className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <span className="sr-only">英文播音员</span>
                <select
                  aria-label="选择英文播音员"
                  value={settings.voicePersona}
                  onChange={(e) => {
                    const id = e.target.value as VoicePersonaId;
                    const meta = VOICE_PERSONAS.find((v) => v.id === id);
                    void updateSettings({
                      voicePersona: id,
                      accent: meta?.accent === 'uk' ? 'uk' : 'us',
                    });
                  }}
                  className="bg-transparent text-[11px] font-medium text-ink focus:outline-none"
                >
                  {VOICE_PERSONAS.map((v) => (
                    <option
                      key={v.id}
                      value={v.id}
                      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                    >
                      {v.shortName} · {v.accent === 'uk' ? '英式' : '美式'}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-1 rounded-xl border border-edge-subtle bg-subtle px-2 py-1 text-[11px] text-ink-secondary">
                <span className="sr-only">中文播音员</span>
                <select
                  aria-label="选择中文播音员"
                  value={settings.zhVoicePersona}
                  onChange={(e) => {
                    const id = e.target.value as ZhVoicePersonaId;
                    void updateSettings({ zhVoicePersona: id });
                  }}
                  className="bg-transparent text-[11px] font-medium text-ink focus:outline-none"
                >
                  {ZH_VOICE_PERSONAS.map((v) => (
                    <option
                      key={v.id}
                      value={v.id}
                      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                    >
                      中文：{v.shortName}
                    </option>
                  ))}
                </select>
              </label>

              <span className="font-mono-tech text-xs text-ink-muted">
                {safeCursor + 1} / {playlist.length}
              </span>
            </div>
          </div>

          {/* Focal Lyric Stage */}
          <div className="px-6 py-7 text-center sm:px-10 sm:py-9 ky-paper-dots">
            {/* Subtle breathing audio equalizer bars */}
            <div className="mx-auto mb-4 flex h-7 items-end justify-center gap-1.5">
              {[0, 1, 2, 3, 4].map((bar) => (
                <span
                  key={bar}
                  className={`w-1.5 rounded-full transition-all ${
                    isPlaying ? 'animate-breathe-bar' : 'opacity-30'
                  }`}
                  style={{
                    height: isPlaying ? `${[16, 26, 32, 22, 14][bar]}px` : '8px',
                    backgroundColor:
                      phase === 'pause'
                        ? 'var(--accent-amber)'
                        : phase === 'meaning'
                          ? 'var(--accent-emerald)'
                          : 'var(--accent-primary)',
                    animationDelay: `${bar * 160}ms`,
                  }}
                />
              ))}
            </div>

            <div className="font-editorial text-5xl font-bold tracking-tight text-ink sm:text-6xl">
              {currentWord.word}
            </div>
            {syllableLabel && (
              <div className="mt-2 font-mono-tech text-xs tracking-wider text-ink-muted">
                {syllableLabel}
              </div>
            )}
            <div className="mt-2 font-mono-tech text-sm text-ink-muted">
              /{settings.accent === 'uk' ? currentWord.ukphone : currentWord.usphone}/
            </div>

            {/* Meaning Reveal Block */}
            <div className="mx-auto mt-5 min-h-[96px] max-w-xl">
              {revealMeaning ? (
                <div className="space-y-2 animate-hint-reveal">
                  {currentWord.translations.slice(0, 2).map((tr, i) => (
                    <div key={i} className="text-lg font-medium text-ink">
                      <span className="mr-2 font-mono-tech text-xs italic text-ink-muted">
                        {tr.pos}
                      </span>
                      <span>{tr.cn}</span>
                    </div>
                  ))}
                  {readSentence && currentWord.sentences[0] && (
                    <div className="mt-4 rounded-2xl border border-edge-subtle bg-surface/90 px-4 py-3 text-left">
                      <p className="font-editorial text-sm leading-relaxed text-ink">
                        {splitSentenceWithHighlight(currentWord.sentences[0].en, currentWord.word).map(
                          (seg, i) =>
                            seg.isMatch ? (
                              <mark
                                key={i}
                                className="rounded px-0.5 font-semibold"
                                style={{
                                  backgroundColor: 'var(--accent-primary-soft)',
                                  color: 'var(--accent-primary)',
                                }}
                              >
                                {seg.text}
                              </mark>
                            ) : (
                              <React.Fragment key={i}>{seg.text}</React.Fragment>
                            ),
                        )}
                      </p>
                      <p className="mt-1 text-xs text-ink-secondary">{currentWord.sentences[0].cn}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-4 text-sm text-ink-muted">
                  <span>{phase === 'pause' ? '闭眼默想词义…' : '仔细听清读音…'}</span>
                  <div className="mt-3 h-1.5 w-44 overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full rounded-full animate-pulse"
                      style={{
                        width: phase === 'pause' ? '65%' : '35%',
                        backgroundColor: 'var(--accent-amber)',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Main Transport Controls */}
            <div className="mt-5 flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="上一词"
                className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-edge bg-surface text-ink-secondary shadow-xs transition-colors hover:border-edge-strong hover:text-ink"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? '暂停播放' : '开始播放'}
                className="inline-flex h-16 w-16 items-center justify-center rounded-full text-ink-inverse shadow-md transition-transform active:scale-95 hover:opacity-95"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                {isPlaying ? <Pause className="h-7 w-7" /> : <Play className="ml-0.5 h-7 w-7" />}
              </button>

              <button
                type="button"
                onClick={handleNext}
                aria-label="下一词"
                className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-edge bg-surface text-ink-secondary shadow-xs transition-colors hover:border-edge-strong hover:text-ink"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {/* Blind One-Tap Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleBlindPush()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-3.5 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" style={{ color: 'var(--accent-crimson)' }} />
                不熟 · 推入复习
                <span className="ky-kbd ml-0.5">1</span>
              </button>

              <button
                type="button"
                onClick={() => void handleBlindStar()}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors"
                style={
                  currentProgress?.starred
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
                <Star className={`h-3.5 w-3.5 ${currentProgress?.starred ? 'fill-current' : ''}`} />
                {currentProgress?.starred ? '已收藏' : '收藏'}
                <span className="ky-kbd ml-0.5">F</span>
              </button>

              <button
                type="button"
                onClick={() => void handleBlindMaster()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-3.5 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
              >
                <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-emerald)' }} />
                已掌握斩词
                <span className="ky-kbd ml-0.5">M</span>
              </button>
            </div>
          </div>

          {/* Player Preferences Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-edge-subtle bg-elevated px-5 py-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1">
                <Repeat className="mr-0.5 h-3.5 w-3.5 text-ink-muted" />
                {REPEAT_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRepeatCount(r)}
                    className="rounded-lg px-2 py-1 font-mono-tech font-semibold"
                    style={
                      repeatCount === r
                        ? { backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }
                        : { color: 'var(--text-muted)' }
                    }
                  >
                    {r}x
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <Volume2 className="mr-0.5 h-3.5 w-3.5 text-ink-muted" />
                {SPEED_OPTIONS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpeed(sp)}
                    className="rounded-lg px-2 py-1 font-mono-tech font-semibold"
                    style={
                      speed === sp
                        ? { backgroundColor: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)' }
                        : { color: 'var(--text-muted)' }
                    }
                  >
                    {sp.toFixed(1)}x
                  </button>
                ))}
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-secondary">
                <input
                  type="checkbox"
                  checked={readChinese}
                  onChange={(e) => setReadChinese(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                />
                中文播报
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-secondary">
                <input
                  type="checkbox"
                  checked={readSentence}
                  onChange={(e) => setReadSentence(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                />
                朗读例句
              </label>
            </div>

            <div className="flex items-center gap-1">
              <Moon className="mr-0.5 h-3.5 w-3.5 text-ink-muted" />
              {SLEEP_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSleepMinutes(opt.value)}
                  className="rounded-lg px-2 py-1 font-medium"
                  style={
                    sleepMinutes === opt.value
                      ? { backgroundColor: 'var(--accent-sky-soft)', color: 'var(--accent-sky)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Subtle shortcut footer */}
      <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <span className="ky-kbd">Space</span> 播放/暂停
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="ky-kbd">←/→</span> 切词
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="ky-kbd">1</span> 推入复习
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="ky-kbd">F</span> 收藏
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="ky-kbd">M</span> 斩词
        </span>
      </div>
    </div>
  );
};
