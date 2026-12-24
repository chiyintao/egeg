import type { AccentType, IAudioEngine, SoundEffectType, SpeakOptions } from '@/types';

const MAX_PREFETCH_CACHE = 32;
const YOUDAO_LOAD_TIMEOUT_MS = 2500;
const NEURAL_LOAD_TIMEOUT_MS = 6500;
const STATUS_PROBE_TIMEOUT_MS = 1200;
const MAX_PLAYBACK_DURATION_MS = 60_000;

const DEFAULT_US_VOICE = 'en-US-AvaMultilingualNeural';
const DEFAULT_UK_VOICE = 'en-GB-SoniaNeural';
const DEFAULT_ZH_VOICE = 'zh-CN-XiaoxiaoNeural';

let defaultEnVoice: string = DEFAULT_US_VOICE;
let defaultZhVoice: string = DEFAULT_ZH_VOICE;

let neuralAvailable = false;
let neuralStatusChecked = false;
let neuralCheckPromise: Promise<boolean> | null = null;

let activeAudio: HTMLAudioElement | null = null;
let sharedAudioContext: AudioContext | null = null;
let voicesListenerAttached = false;
let speechGeneration = 0;

/** Cached HTMLAudioElement instances for 3-word lookahead prefetching. */
const prefetchCache = new Map<string, HTMLAudioElement>();

const BAIDU_TTS_TIMEOUT_MS = 4500;

function clampRate(rate?: number): number {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return 1.0;
  return Math.min(2.0, Math.max(0.5, rate));
}

function clampAndBucketNeuralRate(rate?: number): number {
  const safe = typeof rate === 'number' && Number.isFinite(rate) ? rate : 1.0;
  const clamped = Math.min(1.5, Math.max(0.6, safe));
  return Math.round(clamped * 20) / 20;
}

function buildNeuralUrl(text: string, voice: string, rate?: number): string {
  const bucketed = clampAndBucketNeuralRate(rate);
  return `/api/tts?text=${encodeURIComponent(text)}&voice=${encodeURIComponent(voice)}&rate=${bucketed.toFixed(2)}`;
}

function buildYoudaoUrl(word: string, accent: AccentType): string {
  const type = accent === 'uk' ? 1 : 2;
  return `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(word)}&type=${type}`;
}

function buildBaiduTtsUrl(text: string, lang: 'en' | 'uk' | 'zh', rate = 1.0): string {
  const spd = lang === 'zh' ? Math.round(Math.min(7, Math.max(3, 5 * rate))) : Math.round(Math.min(6, Math.max(2, 3 * rate)));
  return `https://fanyi.baidu.com/gettts?lan=${lang}&text=${encodeURIComponent(text)}&spd=${spd}&source=web`;
}

/**
 * Split long academic sentences cleanly along clause boundaries so online TTS MP3
 * endpoints read every single word without truncation.
 */
export function splitTextIntoTtsChunks(text: string, maxLen = 140): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const clauses = normalized.split(/(?<=[.!?;,，。！？；])\s*/);
  const chunks: string[] = [];
  let current = '';

  for (const rawClause of clauses) {
    const clause = rawClause.trim();
    if (!clause) continue;
    if (clause.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      const words = clause.split(/\s+/);
      let piece = '';
      for (const word of words) {
        if (piece && piece.length + 1 + word.length > maxLen) {
          chunks.push(piece);
          piece = word;
        } else {
          piece = piece ? `${piece} ${word}` : word;
        }
      }
      if (piece) chunks.push(piece);
      continue;
    }

    if (current && current.length + 1 + clause.length > maxLen) {
      chunks.push(current);
      current = clause;
    } else {
      current = current ? `${current} ${clause}` : clause;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
}

function isOnlineBrowser(): boolean {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  return true;
}

function voiceAccent(voice: string): AccentType {
  return voice.toLowerCase().startsWith('en-gb-') ? 'uk' : 'us';
}

function resolveEnglishVoice(options?: SpeakOptions): string {
  if (options?.voice && options.voice.trim().length > 0) {
    return options.voice.trim();
  }
  if (options?.accent) {
    const defaultAcc = voiceAccent(defaultEnVoice);
    if (options.accent !== defaultAcc) {
      return options.accent === 'uk' ? DEFAULT_UK_VOICE : DEFAULT_US_VOICE;
    }
  }
  return defaultEnVoice;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioContext && sharedAudioContext.state !== 'closed') {
    return sharedAudioContext;
  }
  try {
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedAudioContext = new AudioCtx();
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function ensureVoicesListener(): void {
  if (voicesListenerAttached || !isSpeechSupported()) return;
  voicesListenerAttached = true;
  try {
    const synth = window.speechSynthesis;
    if (typeof synth.getVoices === 'function') {
      synth.getVoices();
    }
    if ('onvoiceschanged' in synth) {
      synth.onvoiceschanged = () => {
        try {
          synth.getVoices();
        } catch {
          // ignore
        }
      };
    }
  } catch {
    // ignore
  }
}

/**
 * Score and pick the highest-quality browser speech synthesis voice for a locale,
 * strongly preferring Edge/Chrome Online Natural/Neural studio voices over robotic SAPI5 defaults.
 */
export function pickBestBrowserVoice(
  voices: readonly SpeechSynthesisVoice[],
  lang: string,
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) return null;

  const targetNormalized = lang.trim().replace('_', '-').toLowerCase();
  const langPrefix = targetNormalized.split('-')[0] || 'en';

  const candidates = voices.filter((v) => {
    const vLang = (v.lang || '').replace('_', '-').toLowerCase();
    return vLang === langPrefix || vLang.startsWith(`${langPrefix}-`);
  });

  if (candidates.length === 0) return null;

  let best: SpeechSynthesisVoice = candidates[0];
  let bestScore = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < candidates.length; i++) {
    const voice = candidates[i];
    const vLang = (voice.lang || '').replace('_', '-').toLowerCase();
    const name = voice.name || '';
    let score = 0;

    // 1. Exact locale match
    if (vLang === targetNormalized) {
      score += 45;
    } else if (
      targetNormalized === 'zh-cn' &&
      (vLang === 'zh-cn' || vLang === 'cmn-hans-cn' || vLang.startsWith('zh-hans'))
    ) {
      score += 35;
    }

    // 2. Neural / Natural / Premium Studio voice boosts
    const isNaturalOrNeural = /online\s*\(natural\)|\bnatural\b|\bneural\b/i.test(name);
    if (/online\s*\(natural\)/i.test(name)) {
      score += 130;
    } else if (/\bnatural\b/i.test(name)) {
      score += 115;
    } else if (/\bneural\b/i.test(name)) {
      score += 110;
    }

    if (
      /\b(ava|andrew|emma|brian|aria|jenny|guy|sonia|ryan|libby|xiaoxiao|yunxi|xiaoyi|yunjian|yunyang)\b/i.test(
        name,
      )
    ) {
      score += 80;
    }

    if (/google\s+(us|uk)\s+english|google\s*普通话|samantha|daniel|karen|moira|ting-?ting/i.test(name)) {
      score += 55;
    }

    if (/enhanced|premium|siri/i.test(name)) {
      score += 40;
    }

    // 3. Penalize legacy robotic SAPI5 / eSpeak voices unless explicitly Neural/Natural
    if (
      !isNaturalOrNeural &&
      /\b(david|zira|mark|hazel|george|susan|huihui|kangkang|yaoyao|espeak|festival)\b/i.test(name)
    ) {
      score -= 95;
    }

    // Slight tie-breaker favoring cloud voices over local legacy synth
    if (voice.localService === false) {
      score += 5;
    }

    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  return best;
}

/**
 * Probe the local Vite Studio Neural TTS middleware (`GET /api/tts/status`) once.
 * Skipped in `jsdom` or offline environments; caches result so repeated calls are O(1).
 */
export async function checkNeuralStatus(): Promise<boolean> {
  if (neuralStatusChecked) return neuralAvailable;
  if (neuralCheckPromise) return neuralCheckPromise;

  if (
    typeof window === 'undefined' ||
    typeof fetch !== 'function' ||
    isJsdomEnvironment() ||
    window.location.hostname.endsWith('.github.io') ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  ) {
    neuralAvailable = false;
    neuralStatusChecked = true;
    return false;
  }

  neuralCheckPromise = (async (): Promise<boolean> => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => controller?.abort(), STATUS_PROBE_TIMEOUT_MS);

    try {
      const response = await fetch('/api/tts/status', {
        signal: controller?.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        neuralAvailable = false;
        return false;
      }
      const data: unknown = await response.json();
      neuralAvailable =
        typeof data === 'object' &&
        data !== null &&
        (data as { available?: unknown }).available === true;
      return neuralAvailable;
    } catch {
      neuralAvailable = false;
      return false;
    } finally {
      window.clearTimeout(timer);
      neuralStatusChecked = true;
      neuralCheckPromise = null;
    }
  })();

  return neuralCheckPromise;
}

export function isNeuralAvailable(): boolean {
  return neuralAvailable;
}

export function setDefaultVoices(enVoice: string, zhVoice: string): void {
  if (typeof enVoice === 'string' && enVoice.trim().length > 0) {
    defaultEnVoice = enVoice.trim();
  }
  if (typeof zhVoice === 'string' && zhVoice.trim().length > 0) {
    defaultZhVoice = zhVoice.trim();
  }
}

function playAudioElement(
  url: string,
  playbackRate: number,
  loadTimeoutMs: number,
  existing?: HTMLAudioElement,
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (typeof Audio === 'undefined') {
      resolve(false);
      return;
    }

    let settled = false;
    let loadTimer: number | undefined;
    let maxTimer: number | undefined;
    const audio = existing ?? new Audio();

    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      if (loadTimer !== undefined) window.clearTimeout(loadTimer);
      if (maxTimer !== undefined) window.clearTimeout(maxTimer);
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      audio.onabort = null;
      if (activeAudio === audio) {
        activeAudio = null;
      }
      resolve(ok);
    };

    const onStartTimeout = (): void => {
      try {
        audio.pause();
      } catch {
        // ignore pause errors in headless environments
      }
      finish(false);
    };

    loadTimer = window.setTimeout(onStartTimeout, loadTimeoutMs);

    try {
      if (audio.src !== url) {
        audio.src = url;
      }
      audio.currentTime = 0;
      audio.playbackRate = playbackRate;
      activeAudio = audio;

      // Once audio actually starts playing, cancel load timeout so long reading sentences finish cleanly
      audio.onplaying = () => {
        if (loadTimer !== undefined) {
          window.clearTimeout(loadTimer);
          loadTimer = undefined;
        }
        if (maxTimer === undefined) {
          maxTimer = window.setTimeout(() => finish(true), MAX_PLAYBACK_DURATION_MS);
        }
      };
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      audio.onabort = () => finish(false);

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.catch(() => finish(false));
      } else if (isJsdomEnvironment()) {
        finish(false);
      }
    } catch {
      finish(false);
    }
  });
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

function speakViaWebSpeech(text: string, targetLang: string, rate: number, gen: number): Promise<void> {
  return new Promise<void>((resolve) => {
    if (!isSpeechSupported() || gen !== speechGeneration) {
      resolve();
      return;
    }

    ensureVoicesListener();

    const synth = window.speechSynthesis;
    const wasBusy = Boolean(synth.speaking || synth.pending);

    const startSpeak = (): void => {
      if (gen !== speechGeneration) {
        resolve();
        return;
      }
      try {
        if (typeof synth.resume === 'function') {
          synth.resume();
        }
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = targetLang;
        utterance.rate = clampRate(rate);

        const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
        const bestVoice = pickBestBrowserVoice(voices, targetLang);
        if (bestVoice) {
          utterance.voice = bestVoice;
        }

        let settled = false;
        const done = (): void => {
          if (settled) return;
          settled = true;
          resolve();
        };

        utterance.onend = done;
        utterance.onerror = done;
        synth.speak(utterance);

        // Guard against headless browsers where speechSynthesis never fires onend
        const timeoutMs = targetLang.startsWith('zh')
          ? Math.max(3500, text.length * 320)
          : Math.max(3500, text.length * 140);
        window.setTimeout(done, timeoutMs);
      } catch {
        resolve();
      }
    };

    try {
      // Chrome/Edge silently drops speak() if called in the same tick as cancel()
      if (wasBusy) {
        synth.cancel();
        window.setTimeout(startSpeak, 50);
      } else {
        startSpeak();
      }
    } catch {
      resolve();
    }
  });
}

async function playBaiduChunks(
  text: string,
  lang: 'en' | 'uk' | 'zh',
  rate: number,
  gen: number,
): Promise<boolean> {
  const chunks = splitTextIntoTtsChunks(text, lang === 'zh' ? 90 : 140);
  if (chunks.length === 0) return false;
  for (const chunk of chunks) {
    if (gen !== speechGeneration) return true;
    const url = buildBaiduTtsUrl(chunk, lang, rate);
    // Baidu already encodes spd slightly, keep HTMLAudioElement playbackRate at 1.0 unless extreme
    const ok = await playAudioElement(url, 1.0, BAIDU_TTS_TIMEOUT_MS);
    if (!ok) return false;
  }
  return true;
}

export function stopSpeaking(): void {
  speechGeneration += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (isSpeechSupported()) {
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
    } catch {
      // ignore
    }
  }
}

function evictOldestPrefetchIfNeeded(): void {
  if (prefetchCache.size >= MAX_PREFETCH_CACHE) {
    const oldestKey = prefetchCache.keys().next().value;
    if (oldestKey !== undefined) {
      prefetchCache.delete(oldestKey);
    }
  }
}

/**
 * 3-word lookahead audio prefetcher for zero-latency playback in StudySession & AudioWalkman.
 * Pre-warms `/api/tts` Studio Neural MP3 cache when active, else Youdao MP3 cache.
 */
export function prefetchWords(words: string[], accent: AccentType = 'us'): void {
  if (!isOnlineBrowser()) return;

  const slice = words.slice(0, 3);
  const useNeural = neuralAvailable;
  const resolvedVoice = resolveEnglishVoice({ accent });

  for (const raw of slice) {
    const word = raw.trim();
    if (!word) continue;

    const url = useNeural
      ? buildNeuralUrl(word, resolvedVoice, 1.0)
      : buildYoudaoUrl(word, accent);
    const key = useNeural ? `neural:${url}` : `youdao:${accent}:${word.toLowerCase()}`;

    if (prefetchCache.has(key)) continue;
    evictOldestPrefetchIfNeeded();

    try {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.onerror = () => {
        prefetchCache.delete(key);
      };
      audio.src = url;
      prefetchCache.set(key, audio);
    } catch {
      // ignore unsupported Audio construction
    }
  }
}

export function clearAudioCache(): void {
  prefetchCache.clear();
  neuralAvailable = false;
  neuralStatusChecked = false;
  neuralCheckPromise = null;
  defaultEnVoice = DEFAULT_US_VOICE;
  defaultZhVoice = DEFAULT_ZH_VOICE;
}

/**
 * Pronounce a word with 4-tier Studio Neural waterfall:
 * 1. Local Studio Neural TTS MP3 (`/api/tts`, auto-matched to UK/US accent or explicit `options.voice`)
 * 2. Online Dictionary MP3 (`dict.youdao.com/dictvoice`)
 * 3. Smart-ranked browser Neural Web Speech (`pickBestBrowserVoice`)
 * Never rejects so offline/headless environments stay 100% error-free.
 */
export async function speakWord(word: string, options?: SpeakOptions): Promise<void> {
  const cleanWord = word.trim();
  if (!cleanWord) return;

  const accent: AccentType = options?.accent ?? voiceAccent(defaultEnVoice);
  const rate = clampRate(options?.rate);
  const preferOnline = options?.preferOnline !== false;

  stopSpeaking();
  const gen = speechGeneration;

  if (preferOnline && isOnlineBrowser()) {
    // Tier 1: Local Studio Neural TTS (/api/tts)
    const neuralReady = await checkNeuralStatus();
    if (gen !== speechGeneration) return;
    if (neuralReady) {
      const voice = resolveEnglishVoice(options);
      const neuralUrl = buildNeuralUrl(cleanWord, voice, rate);
      const neuralKey = `neural:${neuralUrl}`;
      const prefetched = prefetchCache.get(neuralKey);

      // Server already scaled rate into the synthesized MP3 -> keep playbackRate = 1.0 (no double-scaling!)
      const neuralOk = await playAudioElement(neuralUrl, 1.0, NEURAL_LOAD_TIMEOUT_MS, prefetched);
      if (neuralOk || gen !== speechGeneration) return;
      if (prefetched) prefetchCache.delete(neuralKey);
    }

    // Tier 2: Youdao online human word pronunciation
    const youdaoUrl = buildYoudaoUrl(cleanWord, accent);
    const youdaoKey = `youdao:${accent}:${cleanWord.toLowerCase()}`;
    const prefetchedYoudao = prefetchCache.get(youdaoKey);

    const youdaoOk = await playAudioElement(
      youdaoUrl,
      rate,
      YOUDAO_LOAD_TIMEOUT_MS,
      prefetchedYoudao,
    );
    if (youdaoOk || gen !== speechGeneration) return;
    if (prefetchedYoudao) prefetchCache.delete(youdaoKey);

    // Tier 3: Baidu online cross-origin MP3 backup
    const baiduOk = await playBaiduChunks(cleanWord, accent === 'uk' ? 'uk' : 'en', rate, gen);
    if (baiduOk || gen !== speechGeneration) return;
  }

  // Tier 4: Smart-ranked browser Web Speech fallback
  await speakViaWebSpeech(cleanWord, accent === 'uk' ? 'en-GB' : 'en-US', rate, gen);
}

/**
 * Pronounce an example or reading sentence via:
 * 1. Local Studio Neural TTS (`/api/tts`) when running `start.bat` / `start-lan.bat`
 * 2. Cross-origin online MP3 chunks (works on GitHub Pages, iOS Safari & Android!)
 * 3. Smart-ranked browser Web Speech fallback (with Chrome cancel-timing fix)
 */
export async function speakSentence(sentence: string, options?: SpeakOptions): Promise<void> {
  const clean = sentence.trim();
  if (!clean) return;

  const accent: AccentType = options?.accent ?? voiceAccent(defaultEnVoice);
  const rate = clampRate(options?.rate);
  const preferOnline = options?.preferOnline !== false;

  stopSpeaking();
  const gen = speechGeneration;

  if (preferOnline && isOnlineBrowser()) {
    const neuralReady = await checkNeuralStatus();
    if (gen !== speechGeneration) return;
    if (neuralReady) {
      const voice = resolveEnglishVoice(options);
      const neuralUrl = buildNeuralUrl(clean, voice, rate);
      const neuralOk = await playAudioElement(neuralUrl, 1.0, NEURAL_LOAD_TIMEOUT_MS);
      if (neuralOk || gen !== speechGeneration) return;
    }

    // Tier 2: Cross-origin MP3 chunks for reliable sentence audio on GitHub Pages & mobile
    const baiduOk = await playBaiduChunks(clean, accent === 'uk' ? 'uk' : 'en', rate, gen);
    if (baiduOk || gen !== speechGeneration) return;
  }

  await speakViaWebSpeech(clean, accent === 'uk' ? 'en-GB' : 'en-US', rate, gen);
}

/**
 * Pronounce Chinese definitions/hints via Studio Neural TTS (`zh-CN-XiaoxiaoNeural` / `YunxiNeural`),
 * online Baidu Chinese MP3 fallback (works on GitHub Pages & mobile), and ranked Web Speech fallback.
 */
export async function speakChinese(
  text: string,
  rate: number = 1.0,
  voice?: string,
): Promise<void> {
  const clean = text.trim();
  if (!clean) return;

  const safeRate = clampRate(rate);
  stopSpeaking();
  const gen = speechGeneration;

  if (isOnlineBrowser()) {
    const neuralReady = await checkNeuralStatus();
    if (gen !== speechGeneration) return;
    if (neuralReady) {
      const resolvedZhVoice =
        typeof voice === 'string' && voice.trim().length > 0 ? voice.trim() : defaultZhVoice;
      const neuralUrl = buildNeuralUrl(clean, resolvedZhVoice, safeRate);
      const neuralOk = await playAudioElement(neuralUrl, 1.0, NEURAL_LOAD_TIMEOUT_MS);
      if (neuralOk || gen !== speechGeneration) return;
    }

    const baiduOk = await playBaiduChunks(clean, 'zh', safeRate, gen);
    if (baiduOk || gen !== speechGeneration) return;
  }

  await speakViaWebSpeech(clean, 'zh-CN', safeRate, gen);
}

function scheduleTone(
  ctx: AudioContext,
  startTime: number,
  durationSec: number,
  freqStart: number,
  freqEnd: number,
  gainPeak: number,
  oscType: OscillatorType = 'sine',
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = oscType;
  osc.frequency.setValueAtTime(freqStart, startTime);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.012, durationSec * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.01);
}

/**
 * Zero-asset Web Audio API synthesized UI sound effects.
 * Gracefully silent when disabled or unsupported (e.g. jsdom / muted).
 */
export function playEffect(type: SoundEffectType, enabled: boolean = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    switch (type) {
      case 'tick':
        scheduleTone(ctx, now, 0.022, 920, 420, 0.035, 'triangle');
        break;
      case 'flip':
        scheduleTone(ctx, now, 0.055, 310, 520, 0.032, 'triangle');
        break;
      case 'correct':
        scheduleTone(ctx, now, 0.09, 880, 880, 0.055, 'sine');
        scheduleTone(ctx, now + 0.075, 0.14, 1174.66, 1174.66, 0.055, 'sine');
        break;
      case 'wrong':
        scheduleTone(ctx, now, 0.14, 190, 125, 0.06, 'triangle');
        break;
      case 'complete':
        scheduleTone(ctx, now, 0.2, 523.25, 523.25, 0.05, 'sine');
        scheduleTone(ctx, now + 0.08, 0.22, 659.25, 659.25, 0.05, 'sine');
        scheduleTone(ctx, now + 0.16, 0.25, 783.99, 783.99, 0.05, 'sine');
        scheduleTone(ctx, now + 0.24, 0.34, 1046.5, 1046.5, 0.055, 'sine');
        break;
      case 'pomodoro':
        scheduleTone(ctx, now, 0.55, 528, 528, 0.055, 'sine');
        scheduleTone(ctx, now + 0.04, 0.6, 792, 792, 0.035, 'sine');
        break;
    }
  } catch {
    // Gracefully silence any Web Audio errors
  }
}

export const audioEngine: IAudioEngine & {
  prefetchWords: (words: string[], accent?: AccentType) => void;
  clearAudioCache: () => void;
  pickBestBrowserVoice: typeof pickBestBrowserVoice;
  splitTextIntoTtsChunks: typeof splitTextIntoTtsChunks;
} = {
  speakWord,
  speakSentence,
  speakChinese,
  stopSpeaking,
  playEffect,
  isSpeechSupported,
  checkNeuralStatus,
  isNeuralAvailable,
  setDefaultVoices,
  prefetchWords,
  clearAudioCache,
  pickBestBrowserVoice,
  splitTextIntoTtsChunks,
};
