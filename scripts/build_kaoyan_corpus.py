#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Reproducible Kaoyan English I (考研英语一) corpus builder.

Downloads (if not already cached in scripts/_cache/) authentic open-source
Kaoyan vocabulary datasets and merges them with curated Kaoyan English I
specialty content into 5 compact minified UTF-8 JSON files (no BOM) in
public/data/:

  1. public/data/kaoyan_core.json       -> VocabWord[]
  2. public/data/polysemy_traps.json    -> PolysemyItem[]
  3. public/data/confusable_groups.json -> ConfusableGroup[]
  4. public/data/reading_sentences.json -> ReadingSentence[]
  5. public/data/writing_upgrades.json  -> WritingUpgradeItem[]

Schema strictly matches src/types/vocab.ts.
"""

import json
import os
import re
import ssl
import sys
import urllib.parse
import urllib.request
import zipfile
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE_DIR = os.path.join(ROOT, "scripts", ".cache")
OUT_DIR = os.path.join(ROOT, "public", "data")

sys.path.insert(0, os.path.join(ROOT, "scripts"))
from curated.polysemy_data import POLYSEMY_TRAPS
from curated.confusable_data import CONFUSABLE_GROUPS
from curated.confusable_cn import CONFUSABLE_CONTRAST_CN
from curated.reading_data import READING_SENTENCES
from curated.writing_data import WRITING_UPGRADES

SOURCES = {
    "KaoYan_1.zip": [
        "https://raw.githubusercontent.com/kajweb/dict/master/book/1521164669833_KaoYan_1.zip",
        "https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164669833_KaoYan_1.zip",
    ],
    "KaoYan_2.zip": [
        "https://raw.githubusercontent.com/kajweb/dict/master/book/1521164654696_KaoYan_2.zip",
        "https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164654696_KaoYan_2.zip",
    ],
    "KaoYan_3.zip": [
        "https://raw.githubusercontent.com/kajweb/dict/master/book/1521164658897_KaoYan_3.zip",
        "https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164658897_KaoYan_3.zip",
    ],
    "KaoYanluan_1.zip": [
        "https://raw.githubusercontent.com/kajweb/dict/master/book/1521164661106_KaoYanluan_1.zip",
        "https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164661106_KaoYanluan_1.zip",
    ],
    "CET6_3.zip": [
        "https://raw.githubusercontent.com/kajweb/dict/master/book/1521164633851_CET6_3.zip",
        "https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164633851_CET6_3.zip",
    ],
    "CET4_3.zip": [
        "https://raw.githubusercontent.com/kajweb/dict/master/book/1521164643060_CET4_3.zip",
        "https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164643060_CET4_3.zip",
    ],
    "IELTS_3.zip": [
        "https://raw.githubusercontent.com/kajweb/dict/master/book/1521164666922_IELTS_3.zip",
        "https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164666922_IELTS_3.zip",
    ],
    "GRE_3.zip": [
        "https://raw.githubusercontent.com/kajweb/dict/master/book/1521164677706_GRE_3.zip",
        "https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164677706_GRE_3.zip",
    ],
    "2025KaoYanHongBaoShu.json": [
        "https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/2025KaoYanHongBaoShu.json",
        "https://cdn.jsdelivr.net/gh/RealKai42/qwerty-learner@master/public/dicts/2025KaoYanHongBaoShu.json",
    ],
    "KaoYanShanGuo_2023.json": [
        "https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/KaoYanShanGuo_2023.json",
        "https://cdn.jsdelivr.net/gh/RealKai42/qwerty-learner@master/public/dicts/KaoYanShanGuo_2023.zip",
    ],
    "kaoyanshanguo2025.json": [
        "https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/kaoyanshanguo2025.json",
        "https://cdn.jsdelivr.net/gh/RealKai42/qwerty-learner@master/public/dicts/kaoyanshanguo2025.json",
    ],
    "kylebing_kaoyan.json": [
        "https://cdn.jsdelivr.net/gh/KyleBing/english-vocabulary@master/json/" + urllib.parse.quote("5-考研-顺序.json"),
    ],
}

TOPIC_MAP = {
    "经济": "economy",
    "社会": "sociology",
    "科技": "science",
    "法律": "law",
    "心理": "psychology",
    "文化": "culture",
    "教育": "education",
}

WRITING_EXTRA_UPGRADES = {
    "fluctuate": ["fluctuate", "oscillate", "vacillate"],
    "account for": ["account for", "explain away", "shed light on"],
    "attribute A to B": ["attribute A to B", "ascribe A to B"],
    "a double-edged sword": ["a double-edged sword", "two-edged", "mixed blessing"],
    "exert a profound impact on": ["exert a profound impact on", "profoundly reshape"],
    "in the contemporary era": ["in the contemporary era", "in today's landscape"],
    "strike a balance between": ["strike a balance between", "reconcile A with B"],
}

def ensure_cached():
    os.makedirs(CACHE_DIR, exist_ok=True)
    ctx = ssl.create_default_context()
    for name, urls in SOURCES.items():
        path = os.path.join(CACHE_DIR, name)
        if os.path.exists(path) and os.path.getsize(path) > 1000:
            continue
        ok = False
        for url in urls:
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=60, context=ctx) as r:
                    data = r.read()
                with open(path, "wb") as f:
                    f.write(data)
                print(f"[download] {name}: {len(data)} bytes")
                ok = True
                break
            except Exception as e:
                print(f"[warn] failed {url}: {e}")
        if not ok:
            raise RuntimeError(f"Could not download {name}")

def clean_text(s):
    if not s:
        return ""
    s = re.sub(r"\s+", " ", str(s)).strip()
    return s

def clean_phone(p):
    p = clean_text(p)
    p = p.strip("/[] ")
    return p

def norm_pos(p):
    p = clean_text(p).lower().rstrip(".")
    mapping = {
        "vt": "v.", "vi": "v.", "v": "v.", "verb": "v.",
        "n": "n.", "noun": "n.", "pl": "n.",
        "a": "adj.", "adj": "adj.", "adjective": "adj.",
        "adv": "adv.", "ad": "adv.", "adverb": "adv.",
        "prep": "prep.", "conj": "conj.", "pron": "pron.",
        "num": "num.", "art": "art.", "int": "int.", "interj": "int.",
        "aux": "aux.", "phr": "phr.",
    }
    return mapping.get(p, (p + ".") if p and len(p) <= 5 else "")

def parse_kajweb_zip(filename):
    path = os.path.join(CACHE_DIR, filename)
    out = {}
    with zipfile.ZipFile(path) as z:
        raw = z.read(z.namelist()[0]).decode("utf-8")
        for line in raw.splitlines():
            line = line.strip()
            if not line:
                continue
            obj = json.loads(line)
            head = clean_text(obj.get("headWord", ""))
            key = head.lower()
            if not key or not re.fullmatch(r"[a-z][a-z\-' ]*", key):
                continue
            wc = obj.get("content", {}).get("word", {}).get("content", {})
            if key not in out:
                out[key] = {"head": head, "wc": wc, "rank": obj.get("wordRank", 9999)}
    return out

def merge_wc(base, extra):
    for k in ("usphone", "ukphone", "phone", "trans", "sentence", "phrase", "syno", "relWord", "remMethod"):
        val = extra.get(k)
        if not val:
            continue
        if k == "remMethod":
            if not base.get(k) or not clean_text(base[k].get("val", "")):
                if clean_text(val.get("val", "")):
                    base[k] = val
        elif k in ("sentence", "phrase", "syno", "relWord"):
            cur = base.get(k)
            if not cur:
                base[k] = val
        elif k == "trans":
            if not base.get(k):
                base[k] = val
        else:
            if not clean_phone(base.get(k, "")):
                base[k] = val

def extract_translations(wc, fallback_trans=None):
    items = []
    seen = set()
    for t in (wc.get("trans") or []):
        cn = clean_text(t.get("tranCn", ""))
        if not cn:
            continue
        pos = norm_pos(t.get("pos", ""))
        sig = (pos, cn)
        if sig not in seen:
            seen.add(sig)
            items.append({"pos": pos, "cn": cn})
    if not items and fallback_trans:
        for line in fallback_trans:
            line = clean_text(line)
            if not line:
                continue
            m = re.match(r"^([a-z]+\.)\s*(.+)$", line, re.I)
            if m:
                pos = norm_pos(m.group(1))
                cn = clean_text(m.group(2))
            else:
                pos = ""
                cn = line
            sig = (pos, cn)
            if cn and sig not in seen:
                seen.add(sig)
                items.append({"pos": pos, "cn": cn})
    return items[:6]

def extract_sentences(wc):
    out = []
    seen = set()
    sent_obj = wc.get("sentence") or {}
    for s in (sent_obj.get("sentences") or []):
        en = clean_text(s.get("sContent", ""))
        cn = clean_text(s.get("sCn", ""))
        if not en or not cn or len(en) < 8:
            continue
        key = en.lower()
        if key not in seen:
            seen.add(key)
            out.append({"en": en, "cn": cn, "source": "考研例句"})
        if len(out) >= 3:
            break
    return out

def extract_phrases(wc, kb_phrases=None):
    out = []
    seen = set()
    p_obj = wc.get("phrase") or {}
    for p in (p_obj.get("phrases") or []):
        en = clean_text(p.get("pContent", ""))
        cn = clean_text(p.get("pCn", ""))
        if not en or not cn:
            continue
        key = en.lower()
        if key not in seen:
            seen.add(key)
            out.append({"en": en, "cn": cn})
        if len(out) >= 5:
            break
    if len(out) < 4 and kb_phrases:
        for p in kb_phrases:
            en = clean_text(p.get("phrase", ""))
            cn = clean_text(p.get("translation", ""))
            if not en or not cn:
                continue
            key = en.lower()
            if key not in seen:
                seen.add(key)
                out.append({"en": en, "cn": cn})
            if len(out) >= 5:
                break
    return out

def extract_synonyms(wc):
    out = []
    s_obj = wc.get("syno") or {}
    for g in (s_obj.get("synos") or []):
        pos = norm_pos(g.get("pos", ""))
        cn = clean_text(g.get("tran", ""))
        words = []
        seen = set()
        for hw in (g.get("hwds") or []):
            w = clean_text(hw.get("w", ""))
            if w and w.lower() not in seen:
                seen.add(w.lower())
                words.append(w)
        if words and cn:
            out.append({"pos": pos, "cn": cn, "words": words[:6]})
        if len(out) >= 4:
            break
    return out

def extract_relwords(wc):
    out = []
    r_obj = wc.get("relWord") or {}
    for g in (r_obj.get("rels") or []):
        pos = norm_pos(g.get("pos", ""))
        words = []
        seen = set()
        for hw in (g.get("words") or []):
            w = clean_text(hw.get("hwd", ""))
            cn = clean_text(hw.get("tran", ""))
            if w and cn and w.lower() not in seen:
                seen.add(w.lower())
                words.append({"word": w, "cn": cn})
        if words:
            out.append({"pos": pos, "words": words[:5]})
        if len(out) >= 4:
            break
    return out

def infer_pos_from_exam_cn(exam_cn, word_entry=None):
    m = re.match(r"^((?:[a-z]+\./?)+)", exam_cn.strip(), re.I)
    if m:
        return m.group(1)
    if word_entry and word_entry.get("translations"):
        p = word_entry["translations"][0].get("pos", "")
        if p:
            return p
    return "v./n."

def infer_confusable_category(title, words):
    if any(k in title for k in ("动词",)):
        return "形近动词"
    if any(k in title for k in ("兄弟", "三胞胎", "巨头", "形容词")) and all(len(w) >= 5 for w in words):
        return "形近辨析"
    if len(words) >= 3 and len(os.path.commonprefix([w[::-1] for w in words])) >= 3:
        return "同根派生"
    return "近义与形近"

def build_key_hint(word, cn, distinction_tip):
    # Clean concise per-word hint anchored to meaning & spelling
    short_cn = cn.split("；")[0].split("，")[0].strip()
    return f"核心义：{short_cn}"

def infer_grammar_points(segments):
    pts = []
    roles = {s["role"] for s in segments}
    full = " ".join(s["text"] for s in segments).lower()
    if "inversion" in roles:
        pts.append("倒装结构")
    if "parenthesis" in roles:
        pts.append("插入语隔断")
    if "attributive" in roles:
        pts.append("定语从句/后置修饰")
    if "adverbial" in roles:
        if any(k in full for k in ("although ", "while ", "however ")):
            pts.append("让步状语")
        elif any(k in full for k in ("because ", "since ", "given ")):
            pts.append("原因状语")
        else:
            pts.append("状语从句/分词状语")
    if "not merely" in full or "not only" in full or "less from" in full or "less on" in full or "rather than" in full or "not a " in full or "far from" in full:
        pts.append("对比论证句式")
    if any(s["role"] == "subject" and len(s["text"].split()) >= 5 for s in segments):
        pts.append("长主语/主语从句")
    if "that" in full.split():
        pts.append("名词性从句")
    if not pts:
        pts.append("复合长难句结构")
    return pts[:4]

def build_trunk(segments):
    core_roles = {"inversion", "subject", "verb", "object", "core"}
    parts = [s["text"] for s in segments if s["role"] in core_roles]
    trunk = " ".join(parts)
    trunk = re.sub(r"\s+([,.;:])", r"\1", trunk)
    return trunk.strip(" ,;") + "."

def split_upgrades(raw_str):
    parts = [clean_text(x) for x in raw_str.split("/") if clean_text(x)]
    if raw_str in WRITING_EXTRA_UPGRADES:
        parts = WRITING_EXTRA_UPGRADES[raw_str]
    elif len(parts) < 2:
        parts.append(parts[0])
    return parts[:4]

def write_minified_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    size = os.path.getsize(path)
    print(f"[wrote] {os.path.relpath(path, ROOT)}: {len(data)} items, {size:,} bytes ({size/1024:.1f} KB)")

def main():
    ensure_cached()

    print("[load] Parsing kajweb Kaoyan dicts...")
    ky1 = parse_kajweb_zip("KaoYan_1.zip")
    ky2 = parse_kajweb_zip("KaoYan_2.zip")
    ky3 = parse_kajweb_zip("KaoYan_3.zip")
    kyl1 = parse_kajweb_zip("KaoYanluan_1.zip")

    print("[load] Parsing enrichment dicts (CET6/CET4/IELTS/GRE)...")
    enrich = {}
    for zname in ("CET6_3.zip", "CET4_3.zip", "IELTS_3.zip", "GRE_3.zip"):
        d = parse_kajweb_zip(zname)
        for k, v in d.items():
            if k not in enrich:
                enrich[k] = v
            else:
                merge_wc(enrich[k]["wc"], v["wc"])

    with open(os.path.join(CACHE_DIR, "2025KaoYanHongBaoShu.json"), encoding="utf-8") as f:
        hb_list = json.load(f)
    hb = {}
    for item in hb_list:
        w = clean_text(item.get("name", ""))
        k = w.lower()
        if re.fullmatch(r"[a-z][a-z\-]*", k) and k not in hb:
            hb[k] = item

    with open(os.path.join(CACHE_DIR, "KaoYanShanGuo_2023.json"), encoding="utf-8") as f:
        sg23 = {clean_text(x["name"]).lower() for x in json.load(f) if x.get("name")}
    with open(os.path.join(CACHE_DIR, "kaoyanshanguo2025.json"), encoding="utf-8") as f:
        sg25 = {clean_text(x["name"]).lower() for x in json.load(f) if x.get("name")}

    with open(os.path.join(CACHE_DIR, "kylebing_kaoyan.json"), encoding="utf-8") as f:
        kb_raw = json.load(f)
    kb_phrases = {}
    for item in kb_raw:
        k = clean_text(item.get("word", "")).lower()
        if not k:
            continue
        if k not in kb_phrases:
            kb_phrases[k] = []
        kb_phrases[k].extend(item.get("phrases") or [])

    # Build polysemy map first (unique lowercase word -> tuple)
    poly_map = {}
    for tup in POLYSEMY_TRAPS:
        w = tup[0].strip().lower()
        if w not in poly_map:
            poly_map[w] = tup

    conf_words = set()
    for _, words, _, _, _ in CONFUSABLE_GROUPS:
        for w in words:
            conf_words.add(w.strip().lower())

    # Assemble primary Kaoyan word pool: KY1+KY2+KY3+KYluan1 + enrichable HongBaoShu/Polysemy/Confusable words
    raw_pool = {}
    def add_record(key, head, wc, source_tag):
        if key not in raw_pool:
            raw_pool[key] = {"head": head, "wc": dict(wc), "tags": {source_tag}, "rank_hint": 9999}
        else:
            merge_wc(raw_pool[key]["wc"], wc)
            raw_pool[key]["tags"].add(source_tag)

    for src_name, dct in (("KY2", ky2), ("KY3", ky3), ("KY1", ky1), ("KYluan1", kyl1)):
        for k, v in dct.items():
            add_record(k, v["head"], v["wc"], src_name)
            if v["rank"] < raw_pool[k]["rank_hint"]:
                raw_pool[k]["rank_hint"] = v["rank"]

    # Add HongBaoShu words that have rich Youdao enrichment
    for k, item in hb.items():
        if k not in raw_pool and k in enrich:
            add_record(k, item["name"].strip(), enrich[k]["wc"], "HongBao2025")

    # Ensure any curated polysemy or confusable word present in enrich gets included too
    for k in (set(poly_map.keys()) | conf_words):
        if k not in raw_pool and k in enrich:
            add_record(k, enrich[k]["head"], enrich[k]["wc"], "KaoyanCore")

    # Backfill missing Youdao metadata from enrich pool (WITHOUT changing word membership)
    for k, rec in raw_pool.items():
        if k in enrich:
            merge_wc(rec["wc"], enrich[k]["wc"])

    # Compute priority score for S/A/B/C tiering & 1-based rank
    scored = []
    for k, rec in raw_pool.items():
        in_ky1 = k in ky1 or k in kyl1
        in_ky2 = k in ky2
        in_ky3 = k in ky3
        in_sg23 = k in sg23
        in_sg25 = k in sg25
        in_hb = k in hb
        in_poly = k in poly_map
        in_conf = k in conf_words

        score = 0
        if in_ky1: score += 45
        if in_sg23: score += 30
        if in_sg25: score += 20
        if in_poly: score += 35
        if in_conf: score += 18
        if in_ky2 and in_ky3: score += 22
        elif in_ky2 or in_ky3: score += 10
        if in_hb: score += 8
        if rec["wc"].get("sentence"): score += 2
        if rec["wc"].get("remMethod"): score += 1

        if score >= 85 or (in_ky1 and (in_sg23 or in_poly)):
            tier = "S"
        elif score >= 48 or in_ky1 or in_sg23 or in_poly:
            tier = "A"
        elif score >= 28 or (in_ky2 and in_ky3) or in_sg25:
            tier = "B"
        else:
            tier = "C"

        # Build clean VocabWord
        hb_item = hb.get(k) or {}
        usphone = clean_phone(rec["wc"].get("usphone") or hb_item.get("usphone") or rec["wc"].get("phone") or "")
        ukphone = clean_phone(rec["wc"].get("ukphone") or hb_item.get("ukphone") or usphone)
        if not usphone:
            usphone = ukphone

        translations = extract_translations(rec["wc"], hb_item.get("trans"))
        if not translations:
            # Skip truly broken entries with zero meaning
            continue

        sentences = extract_sentences(rec["wc"])
        phrases = extract_phrases(rec["wc"], kb_phrases.get(k))
        synonyms = extract_synonyms(rec["wc"])
        rel_words = extract_relwords(rec["wc"])
        rem = clean_text((rec["wc"].get("remMethod") or {}).get("val", ""))

        tags = []
        if tier == "S":
            tags.append("核心高频")
        elif tier == "A":
            tags.append("高频")
        if in_ky1:
            tags.append("核心词汇")
        if in_sg23 or in_sg25:
            tags.append("闪过高频")
        if in_poly:
            tags.append("熟词僻义")
        if in_conf:
            tags.append("易混词")
        if in_hb:
            tags.append("红宝书")
        if not tags:
            tags.append("大纲词汇")

        poly_obj = None
        if in_poly:
            _, common_cn, exam_cn, tip, s_en, s_cn = poly_map[k]
            poly_obj = {
                "commonCn": common_cn,
                "examCn": exam_cn,
                "tip": tip,
                "sentenceEn": s_en,
                "sentenceCn": s_cn,
            }
            # Prepend/flag exam trap sentence if useful & mark trap translation
            flagged = False
            for tr in translations:
                if any(tok in tr["cn"] for tok in re.findall(r"[\u4e00-\u9fff]{2,}", exam_cn)[:3]):
                    tr["isExamTrap"] = True
                    flagged = True
                    break
            if not flagged:
                trap_pos = infer_pos_from_exam_cn(exam_cn)
                clean_exam_cn = re.sub(r"^(?:[a-z]+\./?)+\s*", "", exam_cn).strip()
                translations.append({"pos": trap_pos, "cn": clean_exam_cn, "isExamTrap": True})
            # Also prepend authentic trap example sentence if not already present
            if all(s["en"].lower() != s_en.lower() for s in sentences):
                sentences.insert(0, {"en": s_en, "cn": s_cn, "source": "熟词僻义真题例句"})
                sentences = sentences[:3]

        scored.append((-score, rec["rank_hint"], k, {
            "word": rec["head"],
            "examFreq": tier,
            "usphone": usphone,
            "ukphone": ukphone,
            "translations": translations,
            "sentences": sentences,
            "phrases": phrases,
            "synonyms": synonyms,
            "relWords": rel_words,
            **({"remMethod": rem} if rem else {}),
            "tags": tags,
            **({"polysemyTrap": poly_obj} if poly_obj else {}),
        }))

    scored.sort(key=lambda x: (x[0], x[1], x[2]))

    kaoyan_core = []
    word_by_key = {}
    for idx, (_, _, k, obj) in enumerate(scored, start=1):
        wid = f"ky-{idx:04d}"
        entry = {"id": wid, "word": obj["word"], "rank": idx}
        entry.update({fk: fv for fk, fv in obj.items() if fk != "word"})
        kaoyan_core.append(entry)
        word_by_key[k] = entry

    # 2. Build polysemy_traps.json
    polysemy_json = []
    for idx, (word, common_cn, exam_cn, tip, s_en, s_cn) in enumerate(POLYSEMY_TRAPS, start=1):
        k = word.strip().lower()
        match = word_by_key.get(k)
        hb_item = hb.get(k) or {}
        usphone = (match["usphone"] if match else "") or clean_phone(hb_item.get("usphone", ""))
        ukphone = (match["ukphone"] if match else "") or clean_phone(hb_item.get("ukphone", "")) or usphone
        item = {
            "id": f"pt-{idx:03d}",
            "word": word,
            **({"wordId": match["id"]} if match else {}),
            "usphone": usphone,
            "ukphone": ukphone,
            "pos": infer_pos_from_exam_cn(exam_cn, match),
            "commonCn": common_cn,
            "examCn": exam_cn,
            "tip": tip,
            "sentenceEn": s_en,
            "sentenceCn": s_cn,
            **({"examFreq": match["examFreq"]} if match else {"examFreq": "A"}),
            "source": "考研英语一高频熟词僻义",
        }
        polysemy_json.append(item)

    # 3. Build confusable_groups.json
    confusable_json = []
    for idx, (title_cn, words, meanings, tip, contrast_en) in enumerate(CONFUSABLE_GROUPS, start=1):
        items = []
        for w, cn in zip(words, meanings):
            k = w.strip().lower()
            match = word_by_key.get(k)
            hb_item = hb.get(k) or {}
            usphone = (match["usphone"] if match else "") or clean_phone(hb_item.get("usphone", ""))
            pos = infer_pos_from_exam_cn(cn, match)
            clean_cn = re.sub(r"^(?:[a-z]+\./?)+\s*", "", cn).strip()
            ex_en = match["sentences"][0]["en"] if match and match.get("sentences") else ""
            ex_cn = match["sentences"][0]["cn"] if match and match.get("sentences") else ""
            entry = {
                "word": w,
                **({"wordId": match["id"]} if match else {}),
                "usphone": usphone,
                "pos": pos,
                "cn": clean_cn,
                "keyHint": build_key_hint(w, clean_cn, tip),
                **({"exampleEn": ex_en, "exampleCn": ex_cn} if ex_en and ex_cn else {}),
            }
            items.append(entry)
        contrast_cn = CONFUSABLE_CONTRAST_CN.get(title_cn, "")
        confusable_json.append({
            "id": f"cg-{idx:02d}",
            "title": " / ".join(words),
            "category": infer_confusable_category(title_cn, words),
            "distinctionTip": f"【{title_cn}】{tip}",
            "items": items,
            "contrastSentenceEn": contrast_en,
            "contrastSentenceCn": contrast_cn,
        })

    # 4. Build reading_sentences.json
    reading_json = []
    for idx, s in enumerate(READING_SENTENCES, start=1):
        topic_cn = s["topic"]
        topic_en = TOPIC_MAP[topic_cn]
        raw_diff = s["difficulty"]
        diff = 1 if raw_diff <= 3 else (2 if raw_diff == 4 else 3)
        segs = []
        for seg in s["segments"]:
            segs.append({
                "text": seg["text"],
                "role": seg["role"],
                **({"note": seg["label"]} if seg.get("label") else {}),
            })
        full_sentence = re.sub(r"\s+([,.;:])", r"\1", " ".join(seg["text"] for seg in segs)).strip()
        trunk_en = build_trunk(segs)
        # First concise Chinese sentence as trunk hint
        trunk_cn = s["analysis"].split("。")[0].replace("主干为", "").strip()
        if len(trunk_cn) > 68:
            trunk_cn = trunk_cn[:66] + "…"
        kv_list = []
        for kv in s["keyVocab"]:
            match = word_by_key.get(kv["word"].strip().lower())
            pos = match["translations"][0]["pos"] if match and match.get("translations") else "v./adj."
            if not pos:
                pos = "n./v."
            kv_list.append({"word": kv["word"], "pos": pos, "cn": kv["cn"]})

        reading_json.append({
            "id": f"rs-{idx:02d}",
            "topic": topic_en,
            "topicLabel": topic_cn,
            "difficulty": diff,
            "sourceLabel": s["year"],
            "fullSentence": full_sentence,
            "segments": segs,
            "trunkEn": trunk_en,
            "trunkCn": trunk_cn,
            "analysisCn": s["analysis"],
            "translationCn": s["translation"],
            "grammarPoints": infer_grammar_points(segs),
            "keyVocab": kv_list,
        })

    # 5. Build writing_upgrades.json
    writing_json = []
    for idx, (cat, basic, upgraded, cn, ex_en, ex_cn) in enumerate(WRITING_UPGRADES, start=1):
        up_list = split_upgrades(upgraded)
        part_type = "PartB" if cat in ("现象趋势", "因果分析", "利弊评价") else "Both"
        writing_json.append({
            "id": f"wu-{idx:03d}",
            "category": cat,
            "basicExpr": basic,
            "basicCn": cn,
            "upgrades": up_list,
            "registerNote": f"考研英语一书面论证高频替换：将平淡表达 “{basic}” 升级为更凝练的学术词组（{cn}）。",
            "exampleEn": ex_en,
            "exampleCn": ex_cn,
            "partType": part_type,
        })

    # Emit compact minified UTF-8 JSON (NO BOM)
    write_minified_json(os.path.join(OUT_DIR, "kaoyan_core.json"), kaoyan_core)
    write_minified_json(os.path.join(OUT_DIR, "polysemy_traps.json"), polysemy_json)
    write_minified_json(os.path.join(OUT_DIR, "confusable_groups.json"), confusable_json)
    write_minified_json(os.path.join(OUT_DIR, "reading_sentences.json"), reading_json)
    write_minified_json(os.path.join(OUT_DIR, "writing_upgrades.json"), writing_json)

    # Tier breakdown summary
    tiers = Counter(w["examFreq"] for w in kaoyan_core)
    linked = sum(1 for w in kaoyan_core if "polysemyTrap" in w)
    print("\n=== Corpus Tier & Quality Summary ===")
    print("  Total words:", len(kaoyan_core))
    print("  Tiers:", dict(sorted(tiers.items())))
    print(f"  Polysemy cross-linked in core: {linked}/{len(polysemy_json)}")
    for fn in ("usphone", "ukphone", "sentences", "phrases", "synonyms", "relWords", "remMethod"):
        c = sum(1 for w in kaoyan_core if w.get(fn))
        print(f"  has {fn}: {c} ({c*100/len(kaoyan_core):.1f}%)")

if __name__ == "__main__":
    main()
