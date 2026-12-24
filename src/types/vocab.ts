/**
 * Frozen vocabulary & Kaoyan English I corpus data contracts.
 *
 * All five JSON assets in `public/data/` are UTF-8 (no BOM) minified JSON top-level arrays:
 * - `public/data/kaoyan_core.json`       -> `VocabWord[]`
 * - `public/data/polysemy_traps.json`    -> `PolysemyItem[]`
 * - `public/data/confusable_groups.json` -> `ConfusableGroup[]`
 * - `public/data/reading_sentences.json` -> `ReadingSentence[]`
 * - `public/data/writing_upgrades.json`  -> `WritingUpgradeItem[]`
 */

/** Kaoyan English I exam frequency tier (S = ultra-high frequency core, C = syllabus extended). */
export type ExamFreqTier = 'S' | 'A' | 'B' | 'C';

export interface WordTranslation {
  pos: string;
  cn: string;
  /** True when this meaning is a notorious Kaoyan polysemy/熟词僻义 trap. */
  isExamTrap?: boolean;
}

export interface WordSentence {
  en: string;
  cn: string;
  /** Optional provenance label such as "考研阅读例句" or exam topic/year. */
  source?: string;
}

export interface WordPhrase {
  en: string;
  cn: string;
}

export interface WordSynonymGroup {
  pos: string;
  cn: string;
  words: string[];
}

export interface WordCognateEntry {
  word: string;
  cn: string;
}

export interface WordCognateGroup {
  pos: string;
  words: WordCognateEntry[];
}

/** Inline cross-linked polysemy trap attached directly onto a matching VocabWord. */
export interface WordPolysemyTrap {
  commonCn: string;
  examCn: string;
  tip: string;
  sentenceEn: string;
  sentenceCn: string;
}

/** Core vocabulary item stored in `public/data/kaoyan_core.json`. */
export interface VocabWord {
  id: string;
  word: string;
  /** 1-based Kaoyan priority/frequency rank (lower = higher exam priority). */
  rank: number;
  examFreq: ExamFreqTier;
  usphone: string;
  ukphone: string;
  translations: WordTranslation[];
  sentences: WordSentence[];
  phrases: WordPhrase[];
  synonyms: WordSynonymGroup[];
  relWords: WordCognateGroup[];
  remMethod?: string;
  tags: string[];
  polysemyTrap?: WordPolysemyTrap;
}

/** Curated 考研英语一熟词僻义 entry stored in `public/data/polysemy_traps.json`. */
export interface PolysemyItem {
  id: string;
  word: string;
  /** Optional cross-link to `VocabWord.id` when the word exists in `kaoyan_core.json`. */
  wordId?: string;
  usphone: string;
  ukphone?: string;
  pos: string;
  commonCn: string;
  examCn: string;
  tip: string;
  sentenceEn: string;
  sentenceCn: string;
  examFreq?: ExamFreqTier;
  source?: string;
}

/** Individual word entry inside a confusable comparison group. */
export interface ConfusableWordItem {
  word: string;
  wordId?: string;
  usphone: string;
  pos: string;
  cn: string;
  /** Root/spelling memory anchor highlighting how to tell this word apart. */
  keyHint: string;
  exampleEn?: string;
  exampleCn?: string;
}

/** Curated 形近易混词 comparison group stored in `public/data/confusable_groups.json`. */
export interface ConfusableGroup {
  id: string;
  /** Display title, e.g. "adapt / adopt / adept". */
  title: string;
  /** Classification label, e.g. "形近动词" | "同根派生" | "音近易混" | "近义辨析". */
  category: string;
  /** Concise distinction rule or mnemonic. */
  distinctionTip: string;
  /** 2 to 4 confusable words compared side-by-side. */
  items: ConfusableWordItem[];
  contrastSentenceEn: string;
  contrastSentenceCn: string;
}

/** Syntax chunk role for color-coded Kaoyan long-sentence dissection. */
export type SyntaxRole =
  | 'subject'
  | 'verb'
  | 'object'
  | 'attributive'
  | 'adverbial'
  | 'inversion'
  | 'parenthesis'
  | 'connector'
  | 'core';

export interface SyntaxSegment {
  text: string;
  role: SyntaxRole;
  /** Optional concise Chinese grammatical note for this chunk. */
  note?: string;
}

export interface ReadingKeyVocab {
  word: string;
  pos: string;
  cn: string;
}

export type ReadingTopic =
  | 'economy'
  | 'sociology'
  | 'science'
  | 'law'
  | 'psychology'
  | 'culture'
  | 'education';

/** Authentic Kaoyan English I academic long sentence stored in `public/data/reading_sentences.json`. */
export interface ReadingSentence {
  id: string;
  topic: ReadingTopic;
  topicLabel: string;
  difficulty: 1 | 2 | 3;
  sourceLabel: string;
  fullSentence: string;
  segments: SyntaxSegment[];
  trunkEn: string;
  trunkCn: string;
  analysisCn: string;
  translationCn: string;
  grammarPoints: string[];
  keyVocab: ReadingKeyVocab[];
}

export type WritingCategory =
  | '观点论证'
  | '因果分析'
  | '现象趋势'
  | '问题对策'
  | '利弊评价'
  | '重要程度'
  | '衔接过渡';

/** Curated Kaoyan English I writing upgrade pair stored in `public/data/writing_upgrades.json`. */
export interface WritingUpgradeItem {
  id: string;
  category: WritingCategory;
  /** Ordinary or lower-band expression to avoid overusing. */
  basicExpr: string;
  basicCn: string;
  /** 2 to 4 Band-1 academic replacement expressions. */
  upgrades: string[];
  /** Collocation and register advice for Part A / Part B writing. */
  registerNote: string;
  exampleEn: string;
  exampleCn: string;
  partType?: 'PartA' | 'PartB' | 'Both';
}

/** Bundled in-memory corpus container returned by `corpusLoader`. */
export interface KaoyanCorpusBundle {
  words: VocabWord[];
  wordById: Map<string, VocabWord>;
  wordByText: Map<string, VocabWord>;
  polysemyTraps: PolysemyItem[];
  confusableGroups: ConfusableGroup[];
  readingSentences: ReadingSentence[];
  writingUpgrades: WritingUpgradeItem[];
}
