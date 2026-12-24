#!/usr/bin/env node
/**
 * Strict validator for all 5 Kaoyan English I corpus JSON files in public/data/.
 * Validates schema fields, types, enums, min counts, duplicates, cross-links,
 * UTF-8 (no BOM), non-empty strings, and prints quality statistics.
 */
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve('public/data');
const VALID_TIERS = new Set(['S', 'A', 'B', 'C']);
const VALID_SYNTAX_ROLES = new Set([
  'subject',
  'verb',
  'object',
  'attributive',
  'adverbial',
  'inversion',
  'parenthesis',
  'connector',
  'core',
]);
const VALID_TOPICS = new Set([
  'economy',
  'sociology',
  'science',
  'law',
  'psychology',
  'culture',
  'education',
]);
const VALID_WRITING_CATS = new Set([
  '观点论证',
  '因果分析',
  '现象趋势',
  '问题对策',
  '利弊评价',
  '重要程度',
  '衔接过渡',
]);

const errors = [];
const warnings = [];

function fail(msg) {
  errors.push(msg);
}
function warn(msg) {
  warnings.push(msg);
}
function isNonEmptyStr(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function loadJson(filename) {
  const full = path.join(DATA_DIR, filename);
  if (!fs.existsSync(full)) {
    fail(`Missing file: ${full}`);
    return null;
  }
  const buf = fs.readFileSync(full);
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    fail(`${filename} has UTF-8 BOM (must be UTF-8 without BOM)`);
  }
  const text = buf.toString('utf-8');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    fail(`${filename} invalid JSON: ${e.message}`);
    return null;
  }
  if (!Array.isArray(parsed)) {
    fail(`${filename} top-level must be a JSON array`);
    return null;
  }
  return { data: parsed, bytes: buf.length };
}

// 1. kaoyan_core.json
const coreRes = loadJson('kaoyan_core.json');
const wordById = new Map();
const wordByText = new Map();
const corePolyIds = new Set();

if (coreRes) {
  const words = coreRes.data;
  if (words.length < 4500) {
    fail(`kaoyan_core.json count ${words.length} < minimum 4500`);
  }
  const seenIds = new Set();
  const seenWords = new Set();
  let withPhone = 0, withSent = 0, withPhrase = 0, withSyno = 0, withRel = 0, withRem = 0, withPoly = 0;
  const tierCounts = { S: 0, A: 0, B: 0, C: 0 };

  for (const [i, w] of words.entries()) {
    const loc = `kaoyan_core[${i}] (${w?.word})`;
    if (!isNonEmptyStr(w.id)) fail(`${loc}: empty id`);
    if (seenIds.has(w.id)) fail(`${loc}: duplicate id ${w.id}`);
    seenIds.add(w.id);

    if (!isNonEmptyStr(w.word)) fail(`${loc}: empty word`);
    const wk = w.word.toLowerCase();
    if (seenWords.has(wk)) fail(`${loc}: duplicate word ${w.word}`);
    seenWords.add(wk);

    if (typeof w.rank !== 'number' || w.rank < 1) fail(`${loc}: invalid rank`);
    if (!VALID_TIERS.has(w.examFreq)) fail(`${loc}: invalid examFreq ${w.examFreq}`);
    else tierCounts[w.examFreq]++;

    if (typeof w.usphone !== 'string' || typeof w.ukphone !== 'string') fail(`${loc}: missing phone strings`);
    if (isNonEmptyStr(w.usphone) || isNonEmptyStr(w.ukphone)) withPhone++;

    if (!Array.isArray(w.translations) || w.translations.length === 0) {
      fail(`${loc}: empty translations`);
    } else {
      for (const t of w.translations) {
        if (typeof t.pos !== 'string' || !isNonEmptyStr(t.cn)) fail(`${loc}: broken translation`);
      }
    }

    if (!Array.isArray(w.sentences)) fail(`${loc}: sentences not array`);
    else {
      if (w.sentences.length > 0) withSent++;
      for (const s of w.sentences) {
        if (!isNonEmptyStr(s.en) || !isNonEmptyStr(s.cn)) fail(`${loc}: broken sentence`);
      }
    }

    if (!Array.isArray(w.phrases)) fail(`${loc}: phrases not array`);
    else {
      if (w.phrases.length > 0) withPhrase++;
      for (const p of w.phrases) {
        if (!isNonEmptyStr(p.en) || !isNonEmptyStr(p.cn)) fail(`${loc}: broken phrase`);
      }
    }

    if (!Array.isArray(w.synonyms)) fail(`${loc}: synonyms not array`);
    else if (w.synonyms.length > 0) withSyno++;

    if (!Array.isArray(w.relWords)) fail(`${loc}: relWords not array`);
    else if (w.relWords.length > 0) withRel++;

    if (w.remMethod !== undefined) {
      if (!isNonEmptyStr(w.remMethod)) fail(`${loc}: empty remMethod string`);
      else withRem++;
    }

    if (!Array.isArray(w.tags) || w.tags.length === 0) fail(`${loc}: empty tags`);

    if (w.polysemyTrap) {
      withPoly++;
      corePolyIds.add(w.id);
      const pt = w.polysemyTrap;
      if (!isNonEmptyStr(pt.commonCn) || !isNonEmptyStr(pt.examCn) || !isNonEmptyStr(pt.tip) || !isNonEmptyStr(pt.sentenceEn) || !isNonEmptyStr(pt.sentenceCn)) {
        fail(`${loc}: broken polysemyTrap object`);
      }
    }

    wordById.set(w.id, w);
    wordByText.set(wk, w);
  }

  console.log(`\n1. kaoyan_core.json: ${words.length} words (${(coreRes.bytes / 1024).toFixed(1)} KB)`);
  console.log(`   Tiers: S=${tierCounts.S} A=${tierCounts.A} B=${tierCounts.B} C=${tierCounts.C}`);
  console.log(`   Coverage: phone=${((withPhone / words.length) * 100).toFixed(1)}% sent=${((withSent / words.length) * 100).toFixed(1)}% phrase=${((withPhrase / words.length) * 100).toFixed(1)}% syno=${((withSyno / words.length) * 100).toFixed(1)}% rel=${((withRel / words.length) * 100).toFixed(1)}% rem=${((withRem / words.length) * 100).toFixed(1)}% poly=${withPoly}`);
}

// 2. polysemy_traps.json
const polyRes = loadJson('polysemy_traps.json');
if (polyRes) {
  const items = polyRes.data;
  if (items.length < 180) fail(`polysemy_traps.json count ${items.length} < minimum 180`);
  const seenWords = new Set();
  const seenIds = new Set();
  let linked = 0;
  for (const [i, it] of items.entries()) {
    const loc = `polysemy_traps[${i}] (${it?.word})`;
    if (!isNonEmptyStr(it.id) || seenIds.has(it.id)) fail(`${loc}: invalid/dup id`);
    seenIds.add(it.id);
    if (!isNonEmptyStr(it.word)) fail(`${loc}: empty word`);
    const wk = it.word.toLowerCase();
    if (seenWords.has(wk)) fail(`${loc}: duplicate word ${it.word}`);
    seenWords.add(wk);
    if (!isNonEmptyStr(it.commonCn) || !isNonEmptyStr(it.examCn) || !isNonEmptyStr(it.tip) || !isNonEmptyStr(it.sentenceEn) || !isNonEmptyStr(it.sentenceCn) || !isNonEmptyStr(it.pos)) {
      fail(`${loc}: missing required text fields`);
    }
    if (it.examFreq && !VALID_TIERS.has(it.examFreq)) fail(`${loc}: invalid examFreq ${it.examFreq}`);
    if (it.wordId) {
      const target = wordById.get(it.wordId);
      if (!target) fail(`${loc}: broken wordId cross-link ${it.wordId}`);
      else if (!target.polysemyTrap) fail(`${loc}: target word ${target.word} missing inline polysemyTrap`);
      else linked++;
    } else if (wordByText.has(wk)) {
      fail(`${loc}: word exists in kaoyan_core (${wk}) but missing wordId link`);
    }
  }
  if (linked !== corePolyIds.size) {
    fail(`polysemy cross-link mismatch: polysemy_traps linked=${linked} vs kaoyan_core inline=${corePolyIds.size}`);
  }
  console.log(`\n2. polysemy_traps.json: ${items.length} entries (${(polyRes.bytes / 1024).toFixed(1)} KB), cross-linked=${linked}/${items.length}`);
}

// 3. confusable_groups.json
const confRes = loadJson('confusable_groups.json');
if (confRes) {
  const groups = confRes.data;
  if (groups.length < 60) fail(`confusable_groups.json count ${groups.length} < minimum 60`);
  const seenIds = new Set();
  let linkedItems = 0, totalItems = 0;
  for (const [i, g] of groups.entries()) {
    const loc = `confusable_groups[${i}] (${g?.id})`;
    if (!isNonEmptyStr(g.id) || seenIds.has(g.id)) fail(`${loc}: invalid/dup id`);
    seenIds.add(g.id);
    if (!isNonEmptyStr(g.title) || !isNonEmptyStr(g.category) || !isNonEmptyStr(g.distinctionTip) || !isNonEmptyStr(g.contrastSentenceEn) || !isNonEmptyStr(g.contrastSentenceCn)) {
      fail(`${loc}: missing required group fields`);
    }
    if (!Array.isArray(g.items) || g.items.length < 2 || g.items.length > 4) {
      fail(`${loc}: items length must be 2..4, got ${g.items?.length}`);
    } else {
      for (const it of g.items) {
        totalItems++;
        if (!isNonEmptyStr(it.word) || !isNonEmptyStr(it.pos) || !isNonEmptyStr(it.cn) || !isNonEmptyStr(it.keyHint)) {
          fail(`${loc}: broken word item ${it?.word}`);
        }
        if (it.wordId) {
          if (!wordById.has(it.wordId)) fail(`${loc}: broken wordId ${it.wordId}`);
          else linkedItems++;
        }
      }
    }
  }
  console.log(`\n3. confusable_groups.json: ${groups.length} groups, ${totalItems} words (${linkedItems} linked) (${(confRes.bytes / 1024).toFixed(1)} KB)`);
}

// 4. reading_sentences.json
const readRes = loadJson('reading_sentences.json');
if (readRes) {
  const sents = readRes.data;
  if (sents.length < 40) fail(`reading_sentences.json count ${sents.length} < minimum 40`);
  const seenIds = new Set();
  const topicCounts = {};
  for (const [i, s] of sents.entries()) {
    const loc = `reading_sentences[${i}] (${s?.id})`;
    if (!isNonEmptyStr(s.id) || seenIds.has(s.id)) fail(`${loc}: invalid/dup id`);
    seenIds.add(s.id);
    if (!VALID_TOPICS.has(s.topic)) fail(`${loc}: invalid topic ${s.topic}`);
    else topicCounts[s.topic] = (topicCounts[s.topic] || 0) + 1;
    if (![1, 2, 3].includes(s.difficulty)) fail(`${loc}: difficulty must be 1|2|3, got ${s.difficulty}`);
    if (!isNonEmptyStr(s.topicLabel) || !isNonEmptyStr(s.sourceLabel) || !isNonEmptyStr(s.fullSentence) || !isNonEmptyStr(s.trunkEn) || !isNonEmptyStr(s.trunkCn) || !isNonEmptyStr(s.analysisCn) || !isNonEmptyStr(s.translationCn)) {
      fail(`${loc}: missing required sentence fields`);
    }
    if (!Array.isArray(s.segments) || s.segments.length < 3) fail(`${loc}: segments too short`);
    else {
      for (const seg of s.segments) {
        if (!isNonEmptyStr(seg.text) || !VALID_SYNTAX_ROLES.has(seg.role)) {
          fail(`${loc}: invalid segment role ${seg?.role}`);
        }
      }
    }
    if (!Array.isArray(s.grammarPoints) || s.grammarPoints.length === 0) fail(`${loc}: empty grammarPoints`);
    if (!Array.isArray(s.keyVocab) || s.keyVocab.length === 0) fail(`${loc}: empty keyVocab`);
    else {
      for (const kv of s.keyVocab) {
        if (!isNonEmptyStr(kv.word) || !isNonEmptyStr(kv.pos) || !isNonEmptyStr(kv.cn)) fail(`${loc}: broken keyVocab`);
      }
    }
  }
  console.log(`\n4. reading_sentences.json: ${sents.length} sentences (${(readRes.bytes / 1024).toFixed(1)} KB)`);
  console.log(`   Topics: ${JSON.stringify(topicCounts)}`);
}

// 5. writing_upgrades.json
const writRes = loadJson('writing_upgrades.json');
if (writRes) {
  const items = writRes.data;
  if (items.length < 100) fail(`writing_upgrades.json count ${items.length} < minimum 100`);
  const seenIds = new Set();
  const catCounts = {};
  for (const [i, it] of items.entries()) {
    const loc = `writing_upgrades[${i}] (${it?.id})`;
    if (!isNonEmptyStr(it.id) || seenIds.has(it.id)) fail(`${loc}: invalid/dup id`);
    seenIds.add(it.id);
    if (!VALID_WRITING_CATS.has(it.category)) fail(`${loc}: invalid category ${it.category}`);
    else catCounts[it.category] = (catCounts[it.category] || 0) + 1;
    if (!isNonEmptyStr(it.basicExpr) || !isNonEmptyStr(it.basicCn) || !isNonEmptyStr(it.registerNote) || !isNonEmptyStr(it.exampleEn) || !isNonEmptyStr(it.exampleCn)) {
      fail(`${loc}: missing required fields`);
    }
    if (!Array.isArray(it.upgrades) || it.upgrades.length < 2 || it.upgrades.length > 4) {
      fail(`${loc}: upgrades length must be 2..4, got ${it.upgrades?.length}`);
    } else if (new Set(it.upgrades.map((u) => u.toLowerCase())).size !== it.upgrades.length) {
      fail(`${loc}: duplicate strings in upgrades: ${JSON.stringify(it.upgrades)}`);
    }
    if (it.partType && !['PartA', 'PartB', 'Both'].includes(it.partType)) fail(`${loc}: invalid partType ${it.partType}`);
  }
  console.log(`\n5. writing_upgrades.json: ${items.length} entries (${(writRes.bytes / 1024).toFixed(1)} KB)`);
  console.log(`   Categories: ${JSON.stringify(catCounts)}`);
}

// Summary
const totalBytes = [coreRes, polyRes, confRes, readRes, writRes].reduce((sum, r) => sum + (r ? r.bytes : 0), 0);
console.log(`\nTotal corpus size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB (minified UTF-8, no BOM)`);

if (warnings.length > 0) {
  console.log(`\nWARNINGS (${warnings.length}):`);
  for (const w of warnings.slice(0, 15)) console.log('  [WARN]', w);
}

if (errors.length > 0) {
  console.error(`\nFAILED with ${errors.length} error(s):`);
  for (const e of errors.slice(0, 25)) console.error('  [ERR]', e);
  process.exit(1);
} else {
  console.log('\nPASS: All 5 corpus JSON files strictly match src/types/vocab.ts!');
}
