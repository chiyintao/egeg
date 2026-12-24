import type {
  ConfusableGroup,
  ICorpusLoader,
  KaoyanCorpusBundle,
  PolysemyItem,
  ReadingSentence,
  VocabWord,
  WordFilterState,
  WordProgress,
  WritingUpgradeItem,
} from '@/types';

export const CORPUS_PATHS = {
  core: '/data/kaoyan_core.json',
  polysemy: '/data/polysemy_traps.json',
  confusable: '/data/confusable_groups.json',
  reading: '/data/reading_sentences.json',
  writing: '/data/writing_upgrades.json',
} as const;

interface SearchIndexEntry {
  word: VocabWord;
  wordLower: string;
  cnJoined: string;
  phrasesLower: string;
  tagsLower: string[];
  hasPolysemy: boolean;
}

const searchIndexCache = new WeakMap<VocabWord[], SearchIndexEntry[]>();

let corePromise: Promise<VocabWord[]> | null = null;
let polysemyPromise: Promise<PolysemyItem[]> | null = null;
let confusablePromise: Promise<ConfusableGroup[]> | null = null;
let readingPromise: Promise<ReadingSentence[]> | null = null;
let writingPromise: Promise<WritingUpgradeItem[]> | null = null;
let bundlePromise: Promise<KaoyanCorpusBundle> | null = null;

function resolveAssetUrl(path: string): string {
  const base = typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${path.replace(/^\/+/, '')}`;
}

async function fetchJsonArray<T>(url: string, label: string): Promise<T[]> {
  const response = await fetch(resolveAssetUrl(url), {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`加载${label}失败（HTTP ${response.status}）: ${url}`);
  }
  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    throw new Error(`${label}格式无效：顶层结构非 JSON 数组 (${url})`);
  }
  return data as T[];
}

function getOrBuildSearchIndex(words: VocabWord[]): SearchIndexEntry[] {
  const cached = searchIndexCache.get(words);
  if (cached) return cached;

  const entries: SearchIndexEntry[] = new Array(words.length);
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const cnParts: string[] = [];
    for (let j = 0; j < word.translations.length; j++) {
      cnParts.push(word.translations[j].cn);
    }
    if (word.polysemyTrap) {
      cnParts.push(word.polysemyTrap.commonCn, word.polysemyTrap.examCn);
    }

    const phraseParts: string[] = [];
    for (let j = 0; j < word.phrases.length; j++) {
      phraseParts.push(word.phrases[j].en, word.phrases[j].cn);
    }

    const tagsLower = word.tags.map((t) => t.toLowerCase());
    const hasPolysemy =
      Boolean(word.polysemyTrap) ||
      word.tags.includes('熟词僻义') ||
      word.translations.some((t) => t.isExamTrap);

    entries[i] = {
      word,
      wordLower: word.word.toLowerCase(),
      cnJoined: cnParts.join(' ').toLowerCase(),
      phrasesLower: phraseParts.join(' ').toLowerCase(),
      tagsLower,
      hasPolysemy,
    };
  }

  searchIndexCache.set(words, entries);
  return entries;
}

export function loadCoreWords(): Promise<VocabWord[]> {
  if (!corePromise) {
    corePromise = fetchJsonArray<VocabWord>(CORPUS_PATHS.core, '考研核心词库')
      .then((words) => {
        getOrBuildSearchIndex(words);
        return words;
      })
      .catch((err) => {
        corePromise = null;
        throw err;
      });
  }
  return corePromise;
}

export function loadPolysemyTraps(): Promise<PolysemyItem[]> {
  if (!polysemyPromise) {
    polysemyPromise = fetchJsonArray<PolysemyItem>(CORPUS_PATHS.polysemy, '熟词僻义词库').catch(
      (err) => {
        polysemyPromise = null;
        throw err;
      },
    );
  }
  return polysemyPromise;
}

export function loadConfusableGroups(): Promise<ConfusableGroup[]> {
  if (!confusablePromise) {
    confusablePromise = fetchJsonArray<ConfusableGroup>(
      CORPUS_PATHS.confusable,
      '形近易混词库',
    ).catch((err) => {
      confusablePromise = null;
      throw err;
    });
  }
  return confusablePromise;
}

export function loadReadingSentences(): Promise<ReadingSentence[]> {
  if (!readingPromise) {
    readingPromise = fetchJsonArray<ReadingSentence>(
      CORPUS_PATHS.reading,
      '考研真题长难句库',
    ).catch((err) => {
      readingPromise = null;
      throw err;
    });
  }
  return readingPromise;
}

export function loadWritingUpgrades(): Promise<WritingUpgradeItem[]> {
  if (!writingPromise) {
    writingPromise = fetchJsonArray<WritingUpgradeItem>(
      CORPUS_PATHS.writing,
      '考研写作替换词库',
    ).catch((err) => {
      writingPromise = null;
      throw err;
    });
  }
  return writingPromise;
}

export function loadAllCorpus(): Promise<KaoyanCorpusBundle> {
  if (!bundlePromise) {
    bundlePromise = Promise.all([
      loadCoreWords(),
      loadPolysemyTraps(),
      loadConfusableGroups(),
      loadReadingSentences(),
      loadWritingUpgrades(),
    ])
      .then(([words, polysemyTraps, confusableGroups, readingSentences, writingUpgrades]) => {
        const wordById = new Map<string, VocabWord>();
        const wordByText = new Map<string, VocabWord>();
        for (let i = 0; i < words.length; i++) {
          const w = words[i];
          wordById.set(w.id, w);
          wordByText.set(w.word.trim().toLowerCase(), w);
        }
        return {
          words,
          wordById,
          wordByText,
          polysemyTraps,
          confusableGroups,
          readingSentences,
          writingUpgrades,
        };
      })
      .catch((err) => {
        bundlePromise = null;
        throw err;
      });
  }
  return bundlePromise;
}

/**
 * Instant (<10ms on 5,600+ words) indexed search supporting English prefix/substring,
 * Chinese meaning, phrase/tag matching, examFreq tier, status, and multi-mode sorting.
 */
export function searchWords(
  words: VocabWord[],
  filter: Partial<WordFilterState>,
  progressMap?: Record<string, WordProgress>,
): VocabWord[] {
  const index = getOrBuildSearchIndex(words);
  const query = (filter.query ?? '').trim().toLowerCase();
  const examFreq = filter.examFreq ?? 'all';
  const status = filter.status ?? 'all';
  const tag = filter.tag ?? 'all';
  const sortBy = filter.sortBy ?? 'rank';

  const matches: Array<{ word: VocabWord; score: number }> = [];

  for (let i = 0; i < index.length; i++) {
    const entry = index[i];
    const word = entry.word;

    if (examFreq !== 'all' && word.examFreq !== examFreq) {
      continue;
    }

    if (tag !== 'all' && !word.tags.includes(tag)) {
      continue;
    }

    if (status !== 'all') {
      const progress = progressMap?.[word.id];
      if (status === 'starred') {
        if (!progress?.starred) continue;
      } else if (status === 'leech') {
        if (!progress?.leech) continue;
      } else if (status === 'polysemy') {
        if (!entry.hasPolysemy) continue;
      } else if (status === 'new') {
        if (progress && (progress.mastered || progress.status !== 'new')) continue;
      } else {
        if (!progress || progress.status !== status) continue;
      }
    }

    let score = 0;
    if (query.length > 0) {
      if (entry.wordLower === query) {
        score = 100;
      } else if (entry.wordLower.startsWith(query)) {
        score = 80;
      } else if (entry.wordLower.includes(query)) {
        score = 50;
      } else if (entry.cnJoined.includes(query)) {
        score = 40;
      } else if (entry.phrasesLower.includes(query)) {
        score = 25;
      } else if (entry.tagsLower.some((t) => t.includes(query))) {
        score = 20;
      } else {
        continue;
      }
    }

    matches.push({ word, score });
  }

  matches.sort((a, b) => {
    if (query.length > 0 && sortBy === 'rank' && a.score !== b.score) {
      return b.score - a.score;
    }
    switch (sortBy) {
      case 'alpha':
        return a.word.word.localeCompare(b.word.word);
      case 'due': {
        const pA = progressMap?.[a.word.id];
        const pB = progressMap?.[b.word.id];
        const dueA = pA && !pA.mastered && !(pA.state === 0 && pA.reps === 0) ? pA.due : Number.MAX_SAFE_INTEGER;
        const dueB = pB && !pB.mastered && !(pB.state === 0 && pB.reps === 0) ? pB.due : Number.MAX_SAFE_INTEGER;
        return dueA - dueB || a.word.rank - b.word.rank;
      }
      case 'lapses': {
        const pA = progressMap?.[a.word.id];
        const pB = progressMap?.[b.word.id];
        const lapsesDiff = (pB?.lapses ?? 0) - (pA?.lapses ?? 0);
        if (lapsesDiff !== 0) return lapsesDiff;
        const wrongDiff = (pB?.wrongCount ?? 0) - (pA?.wrongCount ?? 0);
        if (wrongDiff !== 0) return wrongDiff;
        return a.word.rank - b.word.rank;
      }
      case 'rank':
      default:
        return a.word.rank - b.word.rank;
    }
  });

  return matches.map((m) => m.word);
}

export function clearCorpusCache(): void {
  corePromise = null;
  polysemyPromise = null;
  confusablePromise = null;
  readingPromise = null;
  writingPromise = null;
  bundlePromise = null;
}

export const corpusLoader: ICorpusLoader = {
  loadAllCorpus,
  loadCoreWords,
  loadPolysemyTraps,
  loadConfusableGroups,
  loadReadingSentences,
  loadWritingUpgrades,
  searchWords,
  clearCorpusCache,
};
