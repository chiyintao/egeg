import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearCorpusCache,
  CORPUS_PATHS,
  corpusLoader,
  searchWords,
} from '@/engine/corpusLoader';
import { createInitialProgress } from '@/engine/fsrsEngine';
import type { ExamFreqTier, VocabWord, WordProgress } from '@/types';

const MOCK_WORDS: VocabWord[] = [
  {
    id: 'w_1',
    word: 'act',
    rank: 50,
    examFreq: 'S',
    usphone: 'ækt',
    ukphone: 'ækt',
    translations: [{ pos: 'v.', cn: '行动；扮演' }],
    sentences: [],
    phrases: [{ en: 'act as', cn: '充当' }],
    synonyms: [],
    relWords: [],
    tags: ['高频'],
  },
  {
    id: 'w_2',
    word: 'abstract',
    rank: 10,
    examFreq: 'S',
    usphone: 'ˈæbstrækt',
    ukphone: 'ˈæbstrækt',
    translations: [{ pos: 'adj.', cn: '抽象的' }],
    sentences: [],
    phrases: [],
    synonyms: [],
    relWords: [],
    tags: ['学术', '熟词僻义'],
    polysemyTrap: {
      commonCn: '抽象的',
      examCn: '论文摘要；提取',
      tip: '阅读常考名词摘要义',
      sentenceEn: 'Read the abstract carefully.',
      sentenceCn: '仔细阅读摘要。',
    },
  },
  {
    id: 'w_3',
    word: 'action',
    rank: 20,
    examFreq: 'A',
    usphone: 'ˈækʃn',
    ukphone: 'ˈækʃn',
    translations: [{ pos: 'n.', cn: '行动；诉讼' }],
    sentences: [],
    phrases: [{ en: 'take action', cn: '采取行动' }],
    synonyms: [],
    relWords: [],
    tags: ['常规'],
  },
];

describe('corpusLoader & search index', () => {
  afterEach(() => {
    clearCorpusCache();
    vi.restoreAllMocks();
  });

  it('loads all 5 datasets in parallel, builds O(1) maps, and deduplicates concurrent requests', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      const body = u === CORPUS_PATHS.core ? MOCK_WORDS : [];
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const [bundleA, bundleB] = await Promise.all([
      corpusLoader.loadAllCorpus(),
      corpusLoader.loadAllCorpus(),
    ]);

    expect(bundleA).toBe(bundleB);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(bundleA.wordById.get('w_2')?.word).toBe('abstract');
    expect(bundleA.wordByText.get('action')?.id).toBe('w_3');
  });

  it('clears failed cache promises so retries succeed cleanly', async () => {
    let attempts = 0;
    const fetchMock = vi.fn(async () => {
      attempts += 1;
      if (attempts <= 5) {
        return new Response('Server error', { status: 503 });
      }
      return new Response(JSON.stringify(MOCK_WORDS), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(corpusLoader.loadCoreWords()).rejects.toThrow('HTTP 503');
    attempts = 10;
    const words = await corpusLoader.loadCoreWords();
    expect(words).toHaveLength(3);
  });

  it('ranks English exact > prefix > substring, supports Chinese/phrase/status filters & sorting', () => {
    const progressMap: Record<string, WordProgress> = {
      w_1: { ...createInitialProgress('w_1'), starred: true, lapses: 1, wrongCount: 1 },
      w_2: { ...createInitialProgress('w_2'), reps: 4, state: 2, status: 'review', lapses: 6, leech: true, due: 1000 },
      w_3: { ...createInitialProgress('w_3'), mastered: true, status: 'mastered', due: 500 },
    };

    // Exact 'act' outranks prefix 'action' and substring 'abstract'
    const actResults = searchWords(MOCK_WORDS, { query: 'act' }, progressMap);
    expect(actResults.map((w) => w.word)).toEqual(['act', 'action', 'abstract']);

    // Chinese meaning & polysemyTrap examCn search
    const cnResults = searchWords(MOCK_WORDS, { query: '摘要' }, progressMap);
    expect(cnResults.map((w) => w.word)).toEqual(['abstract']);

    // Phrase match
    expect(searchWords(MOCK_WORDS, { query: 'take action' }, progressMap).map((w) => w.word)).toEqual([
      'action',
    ]);

    // Status & tier filters
    expect(searchWords(MOCK_WORDS, { status: 'starred' }, progressMap).map((w) => w.id)).toEqual(['w_1']);
    expect(searchWords(MOCK_WORDS, { status: 'leech' }, progressMap).map((w) => w.id)).toEqual(['w_2']);
    expect(searchWords(MOCK_WORDS, { status: 'polysemy' }, progressMap).map((w) => w.id)).toEqual(['w_2']);
    expect(searchWords(MOCK_WORDS, { status: 'mastered' }, progressMap).map((w) => w.id)).toEqual(['w_3']);
    expect(searchWords(MOCK_WORDS, { examFreq: 'S' }, progressMap).map((w) => w.id)).toEqual(['w_2', 'w_1']);

    // Sort by alpha & lapses
    expect(searchWords(MOCK_WORDS, { sortBy: 'alpha' }, progressMap).map((w) => w.word)).toEqual([
      'abstract',
      'act',
      'action',
    ]);
    expect(searchWords(MOCK_WORDS, { sortBy: 'lapses' }, progressMap).map((w) => w.id)).toEqual([
      'w_2',
      'w_1',
      'w_3',
    ]);
  });

  it('searches 5,615 words in under 10ms per query after WeakMap index warm-up', () => {
    const tiers: ExamFreqTier[] = ['S', 'A', 'B', 'C'];
    const largeCorpus: VocabWord[] = Array.from({ length: 5615 }, (_, idx) => {
      const hasTrap = idx < 254;
      return {
        id: `ky_${idx + 1}`,
        word: idx === 0 ? 'address' : idx % 17 === 0 ? `subword${idx}` : `lexicon${idx}`,
        rank: idx + 1,
        examFreq: tiers[idx % tiers.length],
        usphone: 'test',
        ukphone: 'test',
        translations: [
          {
            pos: 'v.',
            cn: idx % 23 === 0 ? '着手解决，处理关键问题' : `常规学术释义_${idx}`,
            isExamTrap: hasTrap,
          },
        ],
        sentences: [],
        phrases: [{ en: `take action ${idx}`, cn: '采取措施' }],
        synonyms: [],
        relWords: [],
        tags: hasTrap ? ['高频', '熟词僻义'] : ['大纲词'],
        ...(hasTrap
          ? {
              polysemyTrap: {
                commonCn: '常见义',
                examCn: '考研僻义',
                tip: '注意语境',
                sentenceEn: 'Sample exam sentence.',
                sentenceCn: '真题例句。',
              },
            }
          : {}),
      };
    });

    // Warm WeakMap index
    const warm = searchWords(largeCorpus, { query: 'address' });
    expect(warm[0]?.word).toBe('address');

    const t0 = performance.now();
    const enRes = searchWords(largeCorpus, { query: 'sub', examFreq: 'S' });
    const cnRes = searchWords(largeCorpus, { query: '解决' });
    const polyRes = searchWords(largeCorpus, { status: 'polysemy' });
    const elapsedPerQuery = (performance.now() - t0) / 3;

    expect(enRes.length).toBeGreaterThan(0);
    expect(cnRes.length).toBeGreaterThan(0);
    expect(polyRes).toHaveLength(254);
    expect(elapsedPerQuery).toBeLessThan(10);
  });
});
