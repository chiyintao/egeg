import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  audioEngine,
  checkNeuralStatus,
  clearAudioCache,
  isNeuralAvailable,
  pickBestBrowserVoice,
  setDefaultVoices,
  splitTextIntoTtsChunks,
} from '@/audio/audioEngine';
import { clearAllUserData, dbService, importBackup, validateBackupPayload } from '@/db/database';
import { clearCorpusCache, CORPUS_PATHS } from '@/engine/corpusLoader';
import { useAppStore } from '@/stores/useAppStore';
import { DEFAULT_USER_SETTINGS, type BackupPayload } from '@/types';

function fakeVoice(name: string, lang: string, localService = true): SpeechSynthesisVoice {
  return {
    name,
    lang,
    localService,
    default: false,
    voiceURI: name,
  } as SpeechSynthesisVoice;
}

describe('pickBestBrowserVoice (Tier 3 smart neural ranking)', () => {
  it('ranks Edge/Online Natural neural voices above robotic SAPI5 voices for US, UK, and ZH', () => {
    const usVoices = [
      fakeVoice('Microsoft David - English (United States)', 'en-US', true),
      fakeVoice('Microsoft Zira - English (United States)', 'en-US', true),
      fakeVoice('Microsoft Aria Online (Natural) - English (United States)', 'en-US', false),
      fakeVoice('Google US English', 'en-US', false),
    ];
    expect(pickBestBrowserVoice(usVoices, 'en-US')?.name).toContain('Aria Online (Natural)');

    const ukVoices = [
      fakeVoice('Microsoft George - English (United Kingdom)', 'en-GB', true),
      fakeVoice('Microsoft Hazel - English (United Kingdom)', 'en-GB', true),
      fakeVoice('Microsoft Sonia Online (Natural) - English (United Kingdom)', 'en-GB', false),
    ];
    expect(pickBestBrowserVoice(ukVoices, 'en-GB')?.name).toContain('Sonia Online (Natural)');

    const zhVoices = [
      fakeVoice('Microsoft Huihui - Chinese (Simplified, PRC)', 'zh-CN', true),
      fakeVoice('Microsoft Kangkang - Chinese (Simplified, PRC)', 'zh-CN', true),
      fakeVoice('Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)', 'zh-CN', false),
    ];
    expect(pickBestBrowserVoice(zhVoices, 'zh-CN')?.name).toContain('Xiaoxiao Online (Natural)');

    // Without Edge Natural, Google/Samantha still beat robotic David
    const fallbackUs = [
      fakeVoice('Microsoft David - English (United States)', 'en-US', true),
      fakeVoice('Google US English', 'en-US', false),
    ];
    expect(pickBestBrowserVoice(fallbackUs, 'en-US')?.name).toBe('Google US English');

    expect(pickBestBrowserVoice([], 'en-US')).toBeNull();
    expect(pickBestBrowserVoice([fakeVoice('French', 'fr-FR')], 'en-US')).toBeNull();
  });
});

describe('audioEngine 4-tier Studio Neural waterfall', () => {
  beforeEach(() => {
    clearAudioCache();
  });

  afterEach(() => {
    clearAudioCache();
    vi.restoreAllMocks();
  });

  it('probes /api/tts/status once, plays Studio Neural MP3 with accent matching & no double rate scaling', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Chrome/130.0.0.0');

    const fetchSpy = vi.fn(async () =>
      new Response(JSON.stringify({ available: true, engine: 'msedge-tts', cacheCount: 4 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchSpy);

    const played: Array<{ src: string; playbackRate: number }> = [];
    const prefetchedUrls: string[] = [];

    class RecordingAudio {
      private _src = '';
      preload = '';
      currentTime = 0;
      playbackRate = 1;
      onplaying: (() => void) | null = null;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onabort: (() => void) | null = null;
      get src(): string {
        return this._src;
      }
      set src(val: string) {
        this._src = val;
        if (this.preload === 'auto') {
          prefetchedUrls.push(val);
        }
      }
      pause(): void {}
      play(): Promise<void> {
        played.push({ src: this._src, playbackRate: this.playbackRate });
        queueMicrotask(() => {
          this.onplaying?.();
          this.onended?.();
        });
        return Promise.resolve();
      }
    }
    vi.stubGlobal('Audio', RecordingAudio);

    expect(await checkNeuralStatus()).toBe(true);
    expect(await checkNeuralStatus()).toBe(true); // cached!
    expect(isNeuralAvailable()).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    setDefaultVoices('en-US-AndrewMultilingualNeural', 'zh-CN-YunxiNeural');

    // 1. Default US voice with 1.25 rate -> server scales rate, audio.playbackRate stays 1.0
    await audioEngine.speakWord('address', { accent: 'us', rate: 1.25 });
    expect(played[0].src).toBe(
      '/api/tts?text=address&voice=en-US-AndrewMultilingualNeural&rate=1.25',
    );
    expect(played[0].playbackRate).toBe(1.0);

    // 2. Clicking UK button while default is US -> auto-picks en-GB-SoniaNeural
    await audioEngine.speakWord('address', { accent: 'uk', rate: 0.9 });
    expect(played[1].src).toBe('/api/tts?text=address&voice=en-GB-SoniaNeural&rate=0.90');

    // 3. Explicit studio voice persona for sentence audition
    await audioEngine.speakSentence('Governments must address climate change.', {
      voice: 'en-GB-RyanNeural',
      accent: 'uk',
      rate: 1.0,
    });
    expect(played[2].src).toContain('voice=en-GB-RyanNeural');
    expect(played[2].playbackRate).toBe(1.0);

    // 4. Chinese Walkman broadcast uses configured zhVoicePersona
    await audioEngine.speakChinese('处理，着手解决', 1.0);
    expect(played[3].src).toContain('voice=zh-CN-YunxiNeural');

    // 5. Lookahead prefetch pre-warms /api/tts URLs
    audioEngine.prefetchWords(['ephemeral', 'compromise', 'harbor', 'ignored4th'], 'us');
    expect(prefetchedUrls).toHaveLength(3);
    expect(prefetchedUrls[0]).toContain('/api/tts?text=ephemeral&voice=en-US-AndrewMultilingualNeural');
  });

  it('falls back cleanly from /api/tts failure to Youdao and then ranked browser Web Speech', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Chrome/130.0.0.0');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ available: true, engine: 'msedge-tts', cacheCount: 0 }), {
          status: 200,
        }),
      ),
    );

    const attemptedUrls: string[] = [];
    let allowYoudao = true;

    class SelectiveAudio {
      src = '';
      preload = '';
      currentTime = 0;
      playbackRate = 1;
      onplaying: (() => void) | null = null;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onabort: (() => void) | null = null;
      pause(): void {}
      play(): Promise<void> {
        attemptedUrls.push(this.src);
        if (allowYoudao && this.src.includes('dict.youdao.com')) {
          queueMicrotask(() => {
            this.onplaying?.();
            this.onended?.();
          });
          return Promise.resolve();
        }
        queueMicrotask(() => this.onerror?.());
        return Promise.reject(new Error('503 unavailable'));
      }
    }
    vi.stubGlobal('Audio', SelectiveAudio);

    // Case A: /api/tts fails -> Youdao UK (type=1) succeeds!
    await audioEngine.speakWord('harbor', { accent: 'uk', rate: 1.0 });
    expect(attemptedUrls[0]).toContain('/api/tts?text=harbor');
    expect(attemptedUrls[1]).toBe('https://dict.youdao.com/dictvoice?audio=harbor&type=1');

    // Case B: Both /api/tts AND Youdao fail -> falls back to ranked browser Web Speech!
    allowYoudao = false;
    const spokenVoices: string[] = [];
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: SpeechSynthesisVoice | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: vi.fn(),
        getVoices: () => [
          fakeVoice('Microsoft Hazel - English (United Kingdom)', 'en-GB', true),
          fakeVoice('Microsoft Sonia Online (Natural) - English (United Kingdom)', 'en-GB', false),
        ],
        speak: (u: FakeUtterance) => {
          spokenVoices.push(u.voice?.name ?? 'none');
          u.onend?.();
        },
      },
    });

    await audioEngine.speakWord('harbor', { accent: 'uk', rate: 1.0 });
    expect(spokenVoices).toEqual(['Microsoft Sonia Online (Natural) - English (United Kingdom)']);
  });

  it('chunks long sentences along clauses and uses Baidu cross-origin MP3 when local /api/tts is unavailable', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 Chrome/130.0.0.0');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('not found', { status: 404 })),
    );

    const longSentence =
      'While technological innovation accelerates global productivity, policymakers must simultaneously address persistent inequality, environmental degradation, and institutional fragility across developing economies.';
    const chunks = splitTextIntoTtsChunks(longSentence, 140);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.every((c) => c.length <= 140)).toBe(true);
    expect(chunks.join(' ')).toBe(longSentence);

    const playedUrls: string[] = [];
    class RecordingAudio {
      src = '';
      preload = '';
      currentTime = 0;
      playbackRate = 1;
      onplaying: (() => void) | null = null;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onabort: (() => void) | null = null;
      pause(): void {}
      play(): Promise<void> {
        playedUrls.push(this.src);
        queueMicrotask(() => {
          this.onplaying?.();
          this.onended?.();
        });
        return Promise.resolve();
      }
    }
    vi.stubGlobal('Audio', RecordingAudio);

    await audioEngine.speakSentence(longSentence, { accent: 'uk', rate: 1.0 });
    expect(playedUrls.length).toBe(chunks.length);
    expect(playedUrls[0]).toContain('https://fanyi.baidu.com/gettts?lan=uk');

    await audioEngine.speakChinese('处理，着手解决', 1.0);
    expect(playedUrls[playedUrls.length - 1]).toContain('https://fanyi.baidu.com/gettts?lan=zh');
  });
});

describe('useAppStore voicePersona sync & v2.6 backup compatibility', () => {
  beforeEach(async () => {
    clearCorpusCache();
    clearAudioCache();
    await clearAllUserData();
    useAppStore.setState({
      initialized: false,
      isLoading: false,
      loadError: null,
      route: 'dashboard',
      activeLabTab: 'polysemy',
      focusedWordId: null,
      words: [],
      wordById: {},
      polysemyTraps: [],
      confusableGroups: [],
      confusableByWord: {},
      readingSentences: [],
      writingUpgrades: [],
      progressMap: {},
      dailyStatsMap: {},
      recentLogs: [],
      notesMap: {},
      readingBookmarks: {},
      settings: { ...DEFAULT_USER_SETTINGS },
      undoStack: [],
      pendingSessionConfig: null,
      celebrationEvent: null,
      toastMessage: null,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL | Request) => {
        const body = String(url) === CORPUS_PATHS.core ? [] : [];
        return new Response(JSON.stringify(body), { status: 200 });
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-syncs accent and voicePersona bidirectionally in useAppStore', async () => {
    await useAppStore.getState().initializeApp();
    expect(useAppStore.getState().settings.accent).toBe('us');
    expect(useAppStore.getState().settings.voicePersona).toBe('en-US-AvaMultilingualNeural');

    // Switching accent to UK auto-updates voicePersona to en-GB-SoniaNeural
    await useAppStore.getState().updateSettings({ accent: 'uk' });
    expect(useAppStore.getState().settings.voicePersona).toBe('en-GB-SoniaNeural');

    // Picking Ryan explicitly keeps UK accent
    await useAppStore.getState().updateSettings({ voicePersona: 'en-GB-RyanNeural' });
    expect(useAppStore.getState().settings.accent).toBe('uk');
    expect(useAppStore.getState().settings.voicePersona).toBe('en-GB-RyanNeural');

    // Switching accent back to US auto-updates voicePersona to en-US-AvaMultilingualNeural
    await useAppStore.getState().updateSettings({ accent: 'us' });
    expect(useAppStore.getState().settings.voicePersona).toBe('en-US-AvaMultilingualNeural');

    // Picking an explicit UK persona without accent auto-syncs accent to UK
    await useAppStore.getState().updateSettings({ voicePersona: 'en-GB-SoniaNeural' });
    expect(useAppStore.getState().settings.accent).toBe('uk');
  });

  it('accepts legacy backups missing voicePersona/zhVoicePersona and rejects unknown voice IDs', async () => {
    const legacyBackup = {
      version: 1,
      appName: 'KaoYanLex',
      exportedAt: '2026-12-24T00:00:00.000Z',
      settings: {
        theme: 'paper',
        examDate: '2027-12-18',
        dailyNewLimit: 25,
        dailyReviewLimit: 120,
        requestRetention: 0.9,
        accent: 'us',
        audioSpeed: 1.0,
        autoPronounce: true,
        soundEffects: true,
        activeDeck: 'all',
        leechThreshold: 6,
        pomodoroMinutes: 25,
        breakMinutes: 5,
      },
      wordProgress: [],
      reviewLogs: [],
      dailyStats: [],
    } as unknown as BackupPayload;

    await importBackup(legacyBackup, 'replace');
    const restored = await dbService.getSettings();
    expect(restored.voicePersona).toBe('en-US-AvaMultilingualNeural');
    expect(restored.zhVoicePersona).toBe('zh-CN-XiaoxiaoNeural');

    const badVoiceBackup = {
      ...legacyBackup,
      settings: { ...legacyBackup.settings, voicePersona: 'fake-robot-voice' },
    };
    expect(() => validateBackupPayload(badVoiceBackup)).toThrow('未知英文播音员');
  });
});
