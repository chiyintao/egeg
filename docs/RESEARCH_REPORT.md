# 研词破晓 · KaoYanLex — 开源生态、商业竞品与考研英语一教学法深度调研报告

> **调研日期**：2026-12-24  
> **数据验证方式**：所有 GitHub 仓库元数据、npm 包版本、原始数据下载 URL（GitHub Raw 与 jsDelivr CDN）、ZIP/JSON 条目数与字段覆盖率、本地已安装的 `ts-fsrs@6.0.1` 类型导出均经过实时 HTTP `HEAD`/`GET` 与本地文件核验。  
> **适用对象**：`@architect`（契约与 FSRS 引擎选型）、`@data-engineer`（真实考研词库抓取与清洗管线）、前端与 UI 开发团队（UX 与教学闭环落地）。

---

## 目录

1. [执行摘要与关键发现](#1-执行摘要与关键发现)
2. [开源英语学习 / SRS / 考研词库生态调研](#2-开源英语学习--srs--考研词库生态调研)
3. [已验证可达的考研词库下载 URL 总表与数据管线建议](#3-已验证可达的考研词库下载-url-总表与数据管线建议)
4. [成熟商业背词 App 对比与经典教辅方法论](#4-成熟商业背词-app-对比与经典教辅方法论)
5. [考研英语一（English I）考纲特性与教学法深度拆解](#5-考研英语一english-i考纲特性与教学法深度拆解)
6. [Top 10 UX 与核心功能落地建议](#6-top-10-ux-与核心功能落地建议)
7. [开源协议与版权合规提醒](#7-开源协议与版权合规提醒)

---

## 1. 执行摘要与关键发现

本次调研横跨**开源 SRS/词汇生态**与**商业 App / 考研英语一教学法**两条主轴，得出 4 个直接影响工程与产品决策的**关键事实**：

1. **`ts-fsrs` 最新版为 `6.0.1`（本项目 `package.json` 已安装 `^6.0.1`），且同时导出两套 API**：新版异步模块化 `DefaultScheduler({ version: 'FSRS-5' | 'FSRS-6' | 'FSRS-7', desiredRetention })` 与经典同步兼容层 `fsrs({ request_retention })` + `createEmptyCard()`。工程需明确统一选型并避免混用不同版本 FSRS 模型的权重数组。
2. **`kajweb/dict` 中考研压缩包实为 4 个（无 `KaoYanluan_2`）**：经 GitHub API 全量核查，不存在 `KaoYanluan_2` 文件。现有 4 个包为 `KaoYan_2`（4,533）、`KaoYan_3`（3,728）、`KaoYan_1`（1,341）、`KaoYanluan_1`（1,341，乱序版）。去重并集为 **5,047 个唯一词头**，且例句、同义词、短语、词根与助记覆盖率极高。
3. **`RealKai42/qwerty-learner` 现提供 `2025KaoYanHongBaoShu.json`（6,705 条 / 6,702 唯一词头，100% 含英美音标）**：与 `kajweb/dict` 合并后唯一词头可达 **6,832 个**，完整覆盖并超越考研英语一 5,500+ 大纲。
4. **`KyleBing/english-vocabulary` 的 `5-考研-顺序.json` 含 9,602 条记录，但唯一词头仅 5,047 个**：`4,533 + 3,728 + 1,341 = 9,602`，系对 `kajweb/dict` 三个考研词书的未去重聚合（优势是平均每词带 7.5 条短语）。若 `@data-engineer` 使用该文件，**必须按小写词头去重并合并短语**。

---

## 2. 开源英语学习 / SRS / 考研词库生态调研

### 2.1 开源仓库全景速览（实时核验数据）

| 仓库 | Stars | License | 最近推送 | 定位与核心价值 |
| --- | ---: | --- | --- | --- |
| [`open-spaced-repetition/ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs) | 928 | MIT | 2026-12-24 | TypeScript 版 FSRS 调度器，npm `6.0.1`，支持 FSRS-3/4/4.5/5/6/7 |
| [`ankitects/anki`](https://github.com/ankitects/anki) | 33,701 | NOASSERTION (AGPL-3.0为主) | 2026-12-23 | 间隔重复标杆，FSRS 调度 UX、学习步、Leech、Undo、间隔预览参考源 |
| [`RealKai42/qwerty-learner`](https://github.com/RealKai42/qwerty-learner) | 24,308 | GPL-3.0 | 2026-12-24 | 键入肌肉记忆单词练习工具，内置 5 套考研 JSON 词典（含 2025 红宝书） |
| [`zyronon/TypeWords`](https://github.com/zyronon/TypeWords) | 12,782 | GPL-3.0 | 2026-12-16 | Nuxt/Vue 单词与文章跟打背诵工具（前身/同类参考 `typing-word`） |
| [`cuixueshe/earthworm`](https://github.com/cuixueshe/earthworm) | 11,372 | AGPL-3.0 | 2026-11-30 | 游戏化造句与连词成句英语学习工具（原 `cuixiaorui/earthworm`） |
| [`skywind3000/ECDICT`](https://github.com/skywind3000/ECDICT) | 8,817 | MIT | 2026-11-02 | 76 万+词条开源英汉词典数据库，含 `ky` 考试标签、BNC/当代语料双词频与 `exchange` |
| [`kajweb/dict`](https://github.com/kajweb/dict) | 3,901 | None | 2024-04-05 | 源自有道的富结构词书合集，含例句/短语/同近词/同根词/助记/英释 |
| [`mahavivo/english-wordlists`](https://github.com/mahavivo/english-wordlists) | 2,576 | None | 2024-05-11 | 校对级纯文本词表，含 `NPEE_Wordlist.txt`（5,398 行考研词表）、COCA、GRE 等 |
| [`KyleBing/english-vocabulary`](https://github.com/KyleBing/english-vocabulary) | 2,335 | BSD-3-Clause | 2026-11-08 | 提供 TXT/JSON/JSONL/TSV/SQL 多格式词表，考研词书短语极为丰富 |
| [`LinXueyuanStdio/DictionaryData`](https://github.com/LinXueyuanStdio/DictionaryData) | 680 | Apache-2.0 | 2025-03-28 | 400+ 词书、60,000+ 单词的结构化 CSV 关系数据库（含考研/考博） |

> 注：另值一提的生态工具是 **`vocably/vocably.pro`**（跨平台网页/视频划词自动生成 FSRS 复习卡片，支持 CEFR A1–C2 追踪），适合作为未来浏览器扩展或外刊划词导入功能的架构参考。

---

### 2.2 `open-spaced-repetition/ts-fsrs`（核心调度引擎）

本项目 `package.json` 已安装 `ts-fsrs: ^6.0.1`（要求 Node.js `>=24.0.0`）。经直接检查本地 `node_modules/ts-fsrs/dist/index.d.mts` 与官方 README，要点如下：

- **包版本与算法模型版本解耦**：`ts-fsrs` v6 同时支持 `FSRS-3`、`FSRS-4`、`FSRS-4.5`、`FSRS-5`、`FSRS-6`、`FSRS-7`。
- **双 API 导出（本地实测确认）**：
  1. **经典同步 API（兼容 v4/v5 写法，底层使用 `default_w` 与 FSRS-6 边界）**：
     - `fsrs({ request_retention, maximum_interval, enable_fuzz, enable_short_term })`
     - `createEmptyCard(now)`
     - `generatorParameters(props)`
     - `f.repeat(card, now)` → 返回 4 档 `{ card, log }` 预览（Again / Hard / Good / Easy）
     - `Grades`、`show_diff_message(due, last_review, ...)`、`dateDiffInDays`、`get_fuzz_range`
  2. **新版异步模块化 API（推荐新架构，可显式锁定 `version: 'FSRS-5'` 或 `'FSRS-6'`）**：
     ```ts
     import { DefaultScheduler, Rating } from 'ts-fsrs'

     const scheduler = await DefaultScheduler({
       version: 'FSRS-5',            // 显式指定 FSRS-5；若省略则默认 FSRS-7
       desiredRetention: 0.9,        // 对应旧版 request_retention
       enableShortTerm: true,
       learningSteps: ['1m', '10m'],
       relearningSteps: ['10m'],
       enableFuzz: true,             // 防止复习日扎堆（“雪崩”）
       maximumInterval: 36_500,
     })

     const now = new Date()
     const card = scheduler.newCard({ now })
     const preview = scheduler.preview({ card, now })   // 不可变预览 4 档结果
     const result = scheduler.review({ card, grade: Rating.Good, now }) // 返回 { card, revlog }
     ```
- **关键参数与最佳实践**：
  - `request_retention` / `desiredRetention`：目标回忆保留率，默认 `0.90`。**考研冲刺期建议支持用户动态调节（`0.85`–`0.95`）**：基础期 `0.88–0.90` 降低复习债压力；考前 60 天可升至 `0.92–0.94`，并配套展示“预估每日复习量变化”提示，防止盲目拉高导致复习雪崩。
  - `enableFuzz: true`：给长间隔增加微小随机抖动，避免某一天大量卡片同时到期。
  - **禁止跨模型复用权重**：若切换 `FSRS-5` / `FSRS-6` / `FSRS-7`，不可混用参数数组（参数维度与内存状态不同）；若未来引入 `@open-spaced-repetition/binding` 训练个人参数，需基于完整 `revlog` 用 `Reschedule.replay()` 重放。
  - **纯函数 / 不可变状态**：`review()` 与 `preview()` 不修改原 `card`，非常适合配合 IndexedDB (Dexie) 与 Zustand 实现一键撤销（Undo）。

---

### 2.3 `ankitects/anki`（FSRS 调度 UX 标杆）

Anki 在 FSRS 集成中沉淀了经过数百万用户验证的 UX 细节：

1. **学习步（Learning Steps）防冲突**：FSRS 擅长中长期稳定性建模。实践推荐**仅保留简短的日内学习步**（如 `['1m', '10m']` 或 `['10m']`，重学 `['10m']`），**严禁设置 `>= 1d` 的多日学习步**，否则会出现 `Hard` 按钮间隔反超 `Good` 的反直觉现象。
2. **四档动态间隔预览（Interval Preview）**：在评分按钮（生疏 Again / 困难 Hard / 认识 Good / 秒记 Easy）上方实时显示下次复习间隔（如 `10分钟`、`1天`、`4天`、`12天`），消除学习者对算法的“黑盒焦虑”。
3. **一键撤销（Undo / `Ctrl+Z`）**：误触评分在高频刷词中极为常见。必须维护内存撤销栈，同步回滚 `WordProgress` 快照与对应 `ReviewLogEntry`，避免一次手滑污染稳定性 `stability` 与遗忘次数 `lapses`。
4. **顽固词（Leech）识别与处置**：当某词 `lapses >= 8`（考研高压周期可设阈值 `6` 或 `8`）时自动打上 `leech: true` 标记，**不应简单粗暴无限循环惩罚**，而应提供三选一策略：
   - 推送至「形近易混 / 熟词僻义 / 助记攻坚」专题卡强化记忆钩子；
   - 暂挂（Suspend）或重置为自定义短期复习日期；
   - 手动重置为新词（谨慎使用，仅限彻底换记法时，以免丢失复习历史）。

---

### 2.4 `RealKai42/qwerty-learner`（打字肌肉记忆 UX）

- **核心定位**：“键入即记忆”，将背单词与英文键盘输入肌肉记忆结合。
- **可借鉴 UX**：
  - **错即重打（防错肌肉记忆）**：输错单个字母时触发清脆错误音效 + 输入框轻抖（shake animation），并重置当前单词或标记错误字母，避免强化错误拼写印象。
  - **音标 + 释义 + 盲打切换**：支持默写模式（隐藏英文仅看中文+音标听写）与跟打模式（灰字提示逐字母高亮）。
  - **即时正反馈节奏**：按键机械音、完成一词的正确音效、实时 WPM 与正确率仪表盘。
- **数据格式（极简轻量）**：
  ```json
  {"name": "embrace", "trans": ["v. 拥抱，抱；欣然接受，乐于接受；包含，包括", "n. 拥抱"], "usphone": "ɪmˈbreɪs", "ukphone": "ɪmˈbreɪs"}
  ```
- **局限**：缺少例句、短语、同义词、词根词缀、助记与 SRS 调度，适合作为拼写训练词源或词表超集补全（尤其 `2025KaoYanHongBaoShu.json`）。

---

### 2.5 `zyronon/TypeWords`（全功能背词 + 文章跟打）

- **技术栈与演进**：Nuxt / Vue 现代化极简无广告架构（在 `qwerty-learner` 启发下转向“真正背单词”而非单纯打字测试）。
- **核心亮点**：
  - **多模式渐进**：跟打（Follow-along）/ 默写（Dictation）/ 自测（Self-test）/ 背写（Spelling from memory），配合“智能模式”（按记忆曲线动态调度 + 默写加深）。
  - **文章/长难句语境跟打**：内置经典篇章与双语对照，逐句输入 + 自动朗读，极其契合考研英语一的**长难句与翻译语感训练**。
  - **三池管理机制**：自动收集拼错词进入「错词本」，并分离「已掌握（后续跳过）」与「收藏夹」。
  - **丰富词条面板**：美/英双音、音标、例句、短语、同近词、词根词源、错误统计、可配置快捷键与多种键盘音效。

---

### 2.6 `kajweb/dict`（富结构主词库首选）

经实时下载解析其全部 4 个考研 ZIP 包（JSONL 格式，每行一个 JSON 对象），字段覆盖率精确统计如下：

| 文件名 | 词书名 | 条目数 | 例句 `sentence` | 同近词 `syno` | 短语 `phrase` | 助记 `remMethod` | 同根词 `relWord` | `exam` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `1521164654696_KaoYan_2.zip` | 考研英语词汇（有道） | **4,533** | 4,433 (97.8%) | 4,315 (95.2%) | 3,727 (82.2%) | 2,058 (45.4%) | 3,748 (82.7%) | 0 |
| `1521164658897_KaoYan_3.zip` | 新东方考研词汇 | **3,728** | 3,644 (97.7%) | 3,534 (94.8%) | 2,917 (78.2%) | 2,240 (60.1%) | 3,029 (81.3%) | 0 |
| `1521164661106_KaoYanluan_1.zip` | 考研必考词汇（乱序） | **1,341** | 1,336 (99.6%) | 1,288 (96.0%) | 1,088 (81.1%) | 655 (48.8%) | 1,174 (87.5%) | 0 |
| `1521164669833_KaoYan_1.zip` | 考研必考词汇（正序） | **1,341** | 1,320 (98.4%) | 1,288 (96.0%) | 1,088 (81.1%) | 658 (49.1%) | 1,174 (87.5%) | 0 |

> **关键核查警示**：
> - `kajweb/dict/book/` 目录中**不存在 `KaoYanluan_2`**！任何脚本不要再尝试请求 `KaoYanluan_2.zip`。
> - 集合重叠实测：`KY1=1,340`（唯一），`KY2=4,533`，`KY3=3,728`；`Overlap(KY2, KY3) = 3,310`，`Overlap(KY2, KY1) = 1,175`；**`Union(KY1, KY2, KY3) = 5,047` 唯一词头**。
> - `KY1` 与 `KYluan_1` 同源（1,341 词，后者为乱序版），`KY1/KY2` 还额外包含 `antos`（反义词）与 `star` 字段。
> - `content.word.content.trans` 内含 `tranCn`（中文）、`pos`（词性）与 `tranOther`（英英释义），可直接映射至本项目 `VocabWord` 契约。

**典型 JSONL 单条结构样本（`KaoYan_2.json`）**：
```json
{
  "wordRank": 1,
  "headWord": "paragraph",
  "content": {
    "word": {
      "wordHead": "paragraph",
      "wordId": "KaoYan_2_1",
      "content": {
        "usphone": "'pærəɡræf",
        "ukphone": "'pærəgrɑːf",
        "trans": [
          {"pos": "n", "tranCn": "段落；短评；段落符号", "tranOther": "part of a piece of writing..."},
          {"pos": "v", "tranCn": "将…分段"}
        ],
        "sentence": {"sentences": [{"sContent": "the opening paragraphs of the novel", "sCn": "小说开篇的几个段落"}]},
        "phrase": {"phrases": [{"pContent": "new paragraph", "pCn": "另起一行，新段落"}]},
        "syno": {"synos": [{"pos": "n", "tran": "影响…", "hwds": [{"w": "effect"}]}]},
        "remMethod": {"val": "para(在旁边)+graph(写)→写在文字旁边→段；短评"},
        "relWord": {"rels": [{"pos": "n", "words": [{"hwd": "paragrapher", "tran": "短评记者"}]}]}
      }
    }
  },
  "bookId": "KaoYan_2"
}
```

---

### 2.7 `skywind3000/ECDICT`（词频校准与词形离线库）

- **文件体量**：`ecdict.csv` 约 **66.0 MB**（76 万+词条，UTF-8），`stardict.7z` 约 **51.6 MB**，官方提供 `stardict.py` 支持 CSV / SQLite / MySQL 互转。**绝对禁止浏览器端直接下载**，仅适用于 `@data-engineer` 的构建期离线脚本。
- **核心列格式（13 个常用字段，部分文档计入自增 ID 为 14）**：
  `word`, `phonetic`, `definition`, `translation`, `pos`（如 `n:46/v:54`）, `collins`（0–5 星）, `oxford`（0/1 牛津 3000）, **`tag`**（空格分隔：`zk` 中考 / `gk` 高考 / `cet4` / `cet6` / **`ky` 考研** / `toefl` / `ielts` / `gre`）, **`bnc`**（英国国家语料库词频排名）, **`frq`**（当代语料库词频排名）, **`exchange`**（词形变换如 `d:abandoned/p:abandoned/...`）, `detail`, `audio`。
- **对本项目的独特价值**：
  - 用 `bnc` + `frq` + `collins` + `tag`（如是否仅 `ky` 或同时覆盖 `cet4 cet6 ky`）辅助计算 **`examFreq: 'S' | 'A' | 'B' | 'C'`** 分层，比单一 `wordRank` 更贴近真实考试难度与高频度。
  - 利用 `exchange` 自动补充不规则动词变形、复数与派生词，支撑完型填空与拼写测试中的词形提示。
  - 注意：`bnc` 偏传统文学/书面语，`frq` 偏现代外刊科技——**二者结合正好契合考研英语一《经济学人》/社科评论语料特征**。

---

### 2.8 `KyleBing/english-vocabulary`（短语扩充数据源）

- 提供 `json/`、`full_line_jsonl/`、`full_line_tsv/`、`乱序sql/` 与根目录 TXT 多格式。
- **实测 `5-考研-顺序.json`**（6.11 MB）：
  - 总条目：**9,602**，唯一小写词头：**5,047**（`4,533 + 3,728 + 1,341 = 9,602`，系 `kajweb` 三本考研书聚合且未去重）。
  - **独特亮点**：每词平均附带 **7.5 条短语**（`phrases: [{phrase, translation}]`），远多于单一 `KaoYan_2`（可作为去重合并后的短语补充源）。
  - 格式：`{"word": "act", "translations": [{"translation": "...", "type": "v"}], "phrases": [{"phrase": "act as", "translation": "担当"}]}`。

---

### 2.9 其他值得关注的开源项目

- **`mahavivo/english-wordlists`**：纯文本校对级词表库。`NPEE_Wordlist.txt` 实测 **5,398 行**，格式 `abandon [əˈbændən] vt.离弃,丢弃;遗弃,抛弃;放弃`，适合做**考研大纲覆盖率校验基准集**（以及 `COCA_20000.txt`、`柯林斯词频-5星至0星.xlsx`）。
- **`cuixueshe/earthworm`**：以“连词成句 / 积木式造句 + 听写”将英语学习游戏化，灵感可应用于本项目的「长难句拆解 / 句型重组练习」交互。
- **`LinXueyuanStdio/DictionaryData`**：Apache-2.0 协议，包含 `book.csv`、`word.csv`、`word_translation.csv` 与 `relation_book_word.zip`，收词超 60,000+，400+ 词书，适合作为版权友好、可扩展的词库备用源。

---

## 3. 已验证可达的考研词库下载 URL 总表与数据管线建议

### 3.1 实时核验 HTTP 200 下载清单

> 以下 URL 均已于 2026-12-24 经过 `HEAD` / `GET` 实测返回 **HTTP 200**。若构建环境直连 GitHub 较慢，优先选用同行的 **jsDelivr CDN** 镜像。

| 数据集 | 条目数 / 唯一词头 | 大小 | GitHub Raw URL（已验 200） | jsDelivr CDN URL（已验 200） |
| --- | ---: | ---: | --- | --- |
| **kajweb `KaoYan_2.zip`**（主力） | 4,533 / 4,533 | 2.43 MB | `https://raw.githubusercontent.com/kajweb/dict/master/book/1521164654696_KaoYan_2.zip` | `https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164654696_KaoYan_2.zip` |
| **kajweb `KaoYan_3.zip`**（新东方） | 3,728 / 3,728 | 1.84 MB | `https://raw.githubusercontent.com/kajweb/dict/master/book/1521164658897_KaoYan_3.zip` | `https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164658897_KaoYan_3.zip` |
| **kajweb `KaoYanluan_1.zip`**（核心乱序） | 1,341 / 1,340 | 772 KB | `https://raw.githubusercontent.com/kajweb/dict/master/book/1521164661106_KaoYanluan_1.zip` | `https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164661106_KaoYanluan_1.zip` |
| **kajweb `KaoYan_1.zip`**（核心正序） | 1,341 / 1,340 | 686 KB | `https://raw.githubusercontent.com/kajweb/dict/master/book/1521164669833_KaoYan_1.zip` | `https://cdn.jsdelivr.net/gh/kajweb/dict@master/book/1521164669833_KaoYan_1.zip` |
| **qwerty `2025KaoYanHongBaoShu.json`** | 6,705 / 6,702 | 1.31 MB | `https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/2025KaoYanHongBaoShu.json` | `https://cdn.jsdelivr.net/gh/RealKai42/qwerty-learner@master/public/dicts/2025KaoYanHongBaoShu.json` |
| **qwerty `KaoYan_2024.json`** | 3,731 | 787 KB | `https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/KaoYan_2024.json` | `https://cdn.jsdelivr.net/gh/RealKai42/qwerty-learner@master/public/dicts/KaoYan_2024.json` |
| **qwerty `KaoYan_3_T.json`** | 3,728 | 695 KB | `https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/KaoYan_3_T.json` | `https://cdn.jsdelivr.net/gh/RealKai42/qwerty-learner@master/public/dicts/KaoYan_3_T.json` |
| **qwerty `KaoYanShanGuo_2023.json`** | 1,771 | 338 KB | `https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/KaoYanShanGuo_2023.json` | `https://cdn.jsdelivr.net/gh/RealKai42/qwerty-learner@master/public/dicts/KaoYanShanGuo_2023.json` |
| **qwerty `kaoyanshanguo2025.json`** | 2,257 | 139 KB | `https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public/dicts/kaoyanshanguo2025.json` | `https://cdn.jsdelivr.net/gh/RealKai42/qwerty-learner@master/public/dicts/kaoyanshanguo2025.json` |
| **KyleBing `5-考研-顺序.json`** | 9,602 / 5,047 | 6.11 MB | `https://raw.githubusercontent.com/KyleBing/english-vocabulary/master/json/5-%E8%80%83%E7%A0%94-%E9%A1%BA%E5%BA%8F.json` | `https://cdn.jsdelivr.net/gh/KyleBing/english-vocabulary@master/json/5-%E8%80%83%E7%A0%94-%E9%A1%BA%E5%BA%8F.json` |
| **mahavivo `NPEE_Wordlist.txt`** | 5,398 行 | 300 KB | `https://raw.githubusercontent.com/mahavivo/english-wordlists/master/NPEE_Wordlist.txt` | `https://cdn.jsdelivr.net/gh/mahavivo/english-wordlists@master/NPEE_Wordlist.txt` |
| **ECDICT `ecdict.csv`**（仅离线脚本） | 76 万+ | 66.0 MB | `https://raw.githubusercontent.com/skywind3000/ECDICT/master/ecdict.csv` | 超大文件不建议走 CDN，离线拉取 |
| **LinXueyuan `book.csv`**（备选索引） | 400+ 书 | — | `https://raw.githubusercontent.com/LinXueyuanStdio/DictionaryData/master/book.csv` | `https://cdn.jsdelivr.net/gh/LinXueyuanStdio/DictionaryData@master/book.csv` |

### 3.2 给 `@data-engineer` 的最优构建管线（零冗余、立即可跑）

1. **核心富字段骨架（5,047 唯一词头）**：拉取 `kajweb` 的 `KaoYan_2.zip`（主）+ `KaoYan_3.zip` + `KaoYan_1.zip`，按 `headWord.trim().toLowerCase()` 合并去重；优先级 `KaoYan_2` 优先，缺失的 `remMethod` / `sentence` / `syno` / `relWord` / `phrase` 由 `KaoYan_3`、`KaoYan_1` 补齐（注意 `KaoYan_3` 的助记覆盖率达 **60.1%**，高于 `KaoYan_2` 的 45.4%！）。
2. **扩充至 5,500–6,832 完整大纲词**：叠加 `qwerty-learner/2025KaoYanHongBaoShu.json`（6,702 唯一词头，已覆盖 `KaoYan_2` 中 4,432/4,533 词），可补充约 1,785 个新大纲/超纲高频词及 100% 标准英美音标。
3. **打标分层（`examFreq: 'S' | 'A' | 'B' | 'C'`）**：
   - 同时出现在 `KaoYan_1`（考研必考核心 1,341 词）或 `kaoyanshanguo2025`（高频闪过词）→ 优先标为 **`S`** 级；
   - 出现在 `KaoYan_2` & `KaoYan_3` 交集（3,310 词）且非基础初高中词 → **`A`** 级；
   - 其余 `KaoYan_2`/`KaoYan_3` 独有及红宝书常规大纲词 → **`B`** 级；
   - 红宝书低频/补充扩展词（或可叠加 `ECDICT` `bnc`/`frq` 靠后）→ **`C`** 级。
   - **可选强化**：若构建机允许下载 66 MB `ecdict.csv`，可按 `word` 精确匹配提取 `bnc`、`frq`、`collins`、`tag`（校验 `ky` 标签）、`exchange` 词形变化，进一步校准 `S/A/B/C` 并填补缺失音标。
4. **体积优化**：`public/data/kaoyan_core.json` 建议按需裁剪 `phrases` 上限（如每词 3–5 条）、`sentences` 上限（1–3 条）、`synonyms`（最多 3 组），使 5,500–6,800 词控制在合理 gzip 体积内，保障前端首屏与离线 PWA 缓存秒开。

---

## 4. 成熟商业背词 App 对比与经典教辅方法论

### 4.1 六大商业背词 App 深度对比矩阵

| 产品 | 记忆机制 / 核心定位 | 核心留存流程 | UX 亮点 | 最大痛点（考研党高频吐槽） |
| --- | --- | --- | --- | --- |
| **墨墨背单词 (MaiMemo)** | 抗遗忘曲线算法 + 数据流 | 主动回忆（看词想义）→ 三档自评（认识/模糊/忘记）→ 曲线预测复习 | 无开屏广告、界面极简；遗忘曲线/记忆持久度/规划图表极直观；考研词书覆盖全 | **“单词上限”付费焦虑最重**（考研 5500+ 远远超出免费额度）；语境较枯燥，偏纯刷词 |
| **不背单词 (BBDC)** | 真实语境派 + 原声沉浸 | 原声例句听辨/理解 → 柯林斯多义项 → 拼写/听写巩固 | 真题/外刊/美剧海量原声例句；熟词僻义与搭配出色；UI 审美顶级无广告 | **“复习高利贷”雪崩现象**：断签几天或错误率高时复习债滚雪球，极易崩盘弃坑 |
| **欧路词典** | 专业查词工具 + 生态扩展 | 真题查词 → 一键加入生词本 → 艾宾浩斯卡片复习 | 查背闭环强，支持 `.mdx` 扩展权威词典与 COCA/机构分频词库 | 背单词体验不如专精 App，算法较传统；主界面功能杂易分心 |
| **百词斩** | 图像联想 + 入门破冰 | 图片提示 + 四选一选择题 → 象形助记 | 零基础友好、趣味强、免费门槛低 | **“只认图不认词”**：靠选项排除和图片印象作答，进考场真题翻译/完型立刻现原形 |
| **扇贝单词** | AI 预测遗忘 + 词文串学 | 智能筛熟词 → 词根/派生/例句 → 联动同源短文填词 | 智能筛词显著压缩复习量；短文填词贴近考研题型；多端同步 | 主流程略中规中矩；核心 AI 训练与外刊精读付费墙较重 |
| **List背单词** | 极简小 List 分组打卡 | 大词书拆为 20–50 词小 List → 看忆/听忆/默写快过 | 心理压力小，完成感与节奏感强；轻量化专注 | 无精细个性化 SRS 动态调度，例句与考纲深度较弱 |

### 4.2 考研英语一经典教辅方法论提炼

| 教辅 / 名师 | 核心教学方法论 | 应转化至本应用的数字功能 |
| --- | --- | --- |
| **《红宝书》** | 体量全面覆盖 5500+ 大纲，分必考词/基础词/超纲词 + 真题例句 + 熟词僻义角标 | 词库分层（`S/A/B/C`）、词卡上对考纲陷阱释义打醒目 `isExamTrap` 红印角标 |
| **《考研真相》** | 主打“逐句精解”，用语法图解拆解长难句结构，详尽标注文章核心词与熟词僻义 | `KaoyanLab` 中提供**结构化成分色块标注**（主/谓/宾/定/状/倒装/插入语/连接词）+ 译文对照折叠 |
| **田静《句句真研》** | 强调“**先找主干，再切从句修饰，最后顺译/倒译重组**”的可操作阅读法 | 长难句模块提供「仅看原句 → 高亮主干 → 展开修饰层 → 查看参考译文」**渐进式脚手架**交互 |

### 4.3 「研词破晓 · KaoYanLex」差异化破局点

针对上述竞品痛点，本项目天然具备 5 大降维优势：
1. **彻底消除额度焦虑**：本地 IndexedDB (Dexie) 存储 + 开源词库，**5,000–6,800+ 词全量免费、零上限、零广告、离线 PWA 可用**。
2. **用 FSRS + 可控复习配额根治“复习高利贷”**：通过 `dailyNewLimit` / `dailyReviewLimit` 硬上限、`enableFuzz` 削峰填谷，以及“考前目标保留率平滑调节（0.85–0.95）”，杜绝雪崩。
3. **破除“只认图不认词”**：以**主动回忆卡片（StudySession）+ 键盘拼写肌肉记忆（SpellingTrainer）+ 真题语境快测（ContextQuizBlitz）**构成多模态输出闭环。
4. **单页“查-背-练-析”无缝闭环**：`DictionaryExplorer` 查词即时收藏/加入学习队列，联动 `KaoyanLab` 四大考研专项（熟词僻义、形近易混、长难句拆解、写作升级）。
5. **编辑级学术审美（反廉价刷题感）**：暖纸书卷 / 深夜自习室 / 护眼墨韵三套克制主题，衬线体排印英文词头与真题例句，等宽字体排印音标、FSRS 间隔与快捷键帽。

---

## 5. 考研英语一（English I）考纲特性与教学法深度拆解

### 5.1 试卷结构与分值权重（满分 100 分 / 180 分钟）

| 部分 | 题型 | 题量 | 分值 | 对词汇与语言能力的真实考察 |
| --- | --- | --- | ---: | --- |
| 第一部分 | 完型填空（英语知识运用） | 20 小题 × 0.5 分 | **10 分** | 上下文逻辑、复现原则、介词/连词搭配、**形近/近义辨析** |
| 第二部分 Part A | 传统阅读理解（4 篇外刊） | 20 小题 × 2 分 | **40 分** | 同义改写（Paraphrase）、态度褒贬、**熟词僻义**、主干长难句 |
| 第二部分 Part B | 新题型（七选五/排序/小标题） | 5 小题 × 2 分 | **10 分** | 段落主旨、逻辑衔接词、代词指代与信息复现 |
| 第二部分 Part C | 英译汉（翻译 5 句划线长难句） | 5 句 × 2 分 | **10 分** | **复杂句法切分**、专业/熟词准确转换、中文重组 |
| 第三部分 A 节 | 小作文（书信/通知/告示） | 1 题 | **10 分** | 格式规范、要点齐全、得体交际表达 |
| 第三部分 B 节 | 大作文（图画/图表议论文） | 1 题 | **20 分** | **高级替换词汇**、多元论证句式（倒装/强调/独立主格） |

> **教学法启示**：阅读 + 翻译 + 写作占 **90 分**，真正拉开差距的不是“会不会 `abandon`”，而是**高频核心词的多义深度、形近干扰抗性、长难句剥离速度、以及输出级高分替换词**。

### 5.2 五大考研英语一专属能力维度

1. **5500+ 大纲与 S/A/B/C 四级高频分层**：
   - `S`（核心高频 800–1,400 词）：阅读/完型题干与正确选项高频词（如 *argue, address, account, maintain, attribute*），要求**四会**（听读义拼 + 搭配 + 僻义）。
   - `A`（真题常考 ~2,000 词）：决定能否顺畅读懂《经济学人》等外刊主体段落，要求熟知多义项与近义改写。
   - `B`（大纲基础/常规 ~1,800 词）：保障覆盖率无盲区，适合快速过脑筛熟词。
   - `C`（低频/拓展/超纲进阶词）：避免在冷僻词上耗费冲刺时间，支持按需开启。
2. **熟词僻义（Polysemy Traps）高频命题陷阱**：
   - 典型真题词例：
     - `address`：常见义“地址/演讲” → 考研高频义 **“着手解决、处理（问题）”**（*address the issue*）
     - `fraction`：常见义“分数” → 考研高频义 **“小部分、微量”**
     - `current`：常见义“当前的” → 考研高频义 **“洋流、气流、趋势”**
     - `faculty`：常见义“全体教职员” → 考研高频义 **“（心智）机能、官能、天赋”**
     - `account`：常见义“账户” → 考研高频义 **“解释、说明；占（比例）”**（*account for*）
     - `store`：常见义“商店” → 考研高频义 **“储存、储备；即将发生（in store）”**
   - **产品设计要求**：学习卡正面先测主干回忆，翻转后用朱砂红标（`#C2410C`/`#B91C1C`）突出「考研陷阱义」，并在 `KaoyanLab` 设专页反差训练（“你以为 vs 真题考”）。
3. **形近易混词（Confusable Groups）**：
   - 命题人极易利用词形相似制造干扰项，如：*adapt / adopt / adept*，*attribute / contribute / distribute*，*compliment / complement*，*discrete / discreet*，*affect / effect*。
   - **产品设计要求**：以**词组对照卡**形式并排展示，标红差异字母、简述词根差异与真题选词场景，并附即时二选一/填空测验。
4. **长难句语法复杂度（Reading Syntax Complexity）**：
   - 特征：多层嵌套定语从句、后置分词/介词短语分隔主谓宾、部分/全部倒装、插入语打断语流、长主语/形式主语。
   - 本项目已定义的 9 类语法成分标签（`subject` / `verb` / `object` / `attributive` / `adverbial` / `inversion` / `parenthesis` / `connector` / `core`）恰好完整对应田静《句句真研》与《考研真相》的图解拆分体系。
5. **写作高分替换词（Writing Upgrades）**：
   - 避免通篇初高中基础词（*important, good, bad, people, think, cause, show*）。
   - 按功能维度组织替换梯队：例如 *important → crucial / paramount / indispensable / of vital significance*；*cause → trigger / give rise to / account for / precipitate*；配大作文图画寓意与小作文应用文高分例句。

---

## 6. Top 10 UX 与核心功能落地建议

| # | 建议 | 借鉴来源 | 对应模块 |
| ---: | --- | --- | --- |
| **1** | **FSRS-5/6 动态调度 + 四档间隔实时预览**：显式锁定 `ts-fsrs` 模型版本（推荐 `DefaultScheduler({ version: 'FSRS-5' 或 'FSRS-6', desiredRetention })`），在 Again/Hard/Good/Easy 上方展示精确间隔（如 `10分钟`/`3天`），并保留 `enableFuzz: true` 防扎堆。 | `ts-fsrs`, Anki | `fsrsEngine.ts`, `StudySession` |
| **2** | **复习债防火墙（反“高利贷”崩盘）**：设置硬性 `dailyNewLimit` / `dailyReviewLimit`，在仪表盘直观展示今日到期量、预测曲线与考研倒计时；调整 `requestRetention`（0.85–0.95）时实时给出每日工作量预估。 | 墨墨（数据规划）, 不背（痛点警示） | `Dashboard`, `SettingsCenter` |
| **3** | **一键撤销（`Ctrl+Z`）与全键盘心流**：刷词支持 `Space` 翻面、`1/2/3/4` 评分、`Z` 或 `Ctrl+Z` 回滚上一步（同步恢复 DB 快照与删除对应 `revlog`）、`R` 重读、`S` 标星。 | Anki, `qwerty-learner`, `TypeWords` | `StudySession` |
| **4** | **“错即重打”肌肉记忆拼写 + 盲打切换**：拼写训练中错字母即轻抖+错误音效反馈，支持跟打提示 / 盲打听写双模式，完成后记录错误次数并自动加入待强化池。 | `qwerty-learner`, `TypeWords` | `SpellingTrainer` |
| **5** | **顽固词（Leech）智能分流**：连续遗忘达阈值（如 `lapses >= 6` 或 `8`）自动标记 `leech`，推送至专项攻坚视图，建议结合助记/易混/熟词僻义卡片重构记忆钩子，而非机械死循环。 | Anki Leech 机制 | `fsrsEngine.ts`, `Dashboard`, `FlashWordList` |
| **6** | **熟词僻义“朱砂红印”反差强化**：卡片释义中对 `isExamTrap` 释义做红印徽章高亮；`KaoyanLab` 提供“常见义遮挡 → 揭晓真题僻义 + 真题语境句”的认知冲突训练。 | 红宝书, 考研真相, 不背单词 | `StudySession`, `KaoyanLab` |
| **7** | **渐进式长难句解剖台**：默认呈现纯英文长难句模拟考场阅读；点击切换「① 标出主干 → ② 展开定/状/插入语色块 → ③ 对照切分译文」，并支持关键生词点击发音与查义。 | 田静《句句真研》, 考研真相, `earthworm` | `KaoyanLab` |
| **8** | **多模态防“伪掌握”闭环**：将“词卡自评 + 语境选择题快测（含倒计时连击，干扰项优先取同词性/形近词）+ 拼写输出”打通，且同一错误会写回 `wrongCount` 与 FSRS 状态。 | 百词斩避坑, 扇贝, `TypeWords` | `ContextQuizBlitz`, `StudySession` |
| **9** | **列表快刷与三池筛选（List 化减压）**：按 S/A/B/C 分层、状态（新词/学习/复习/已掌握/收藏/顽固）及 50 词小分组切片浏览，支持「快过筛熟词（一键标为已掌握）」，模拟《List背单词》+ 扇贝筛熟词爽感。 | List背单词, 扇贝单词 | `FlashWordList`, `DictionaryExplorer` |
| **10** | **无上限本地优先 + PWA 离线自习 + 番茄钟陪伴**：依托 Dexie IndexedDB 与 Service Worker 缓存全量词库，零登录/零付费墙/断网可用；顶栏内嵌克制番茄钟与 Web Speech / 有道回退双音（US/UK）自动朗读，营造专注自习室体验。 | 墨墨痛点反制, 欧路本地查词 | `database.ts`, `audioEngine.ts`, `PomodoroWidget`, `App.tsx` |

---

## 7. 开源协议与版权合规提醒

| 资源 | 许可证 | 商用/分发合规要点 |
| --- | --- | --- |
| `ts-fsrs` | MIT | 自由使用、修改与分发，保留版权声明即可 |
| `ECDICT` | MIT | 自由使用与衍生，保留版权声明即可 |
| `KyleBing/english-vocabulary` | BSD-3-Clause | 自由使用，保留版权声明且不以其名义背书 |
| `LinXueyuanStdio/DictionaryData` | Apache-2.0 | 自由使用，保留 LICENSE 与变更说明 |
| `qwerty-learner` / `TypeWords` | GPL-3.0 | 若直接复制**源代码**将触发传染性开源；**仅借鉴交互思路、并独立编写代码**不受 GPL 约束 |
| `earthworm` | AGPL-3.0 | 同上，仅借鉴产品方法论，不复制其源码 |
| `kajweb/dict` / `mahavivo/english-wordlists` | 未声明 LICENSE | 词库数据来源于公开考试词表与词典聚合，建议本项目作为个人/开源学习工具并在 README 明确标注数据来源与致谢，若未来商业化需替换或自行授权词条释义 |

---

*报告完成。建议 `@data-engineer` 立即依据第 3.2 节管线拉取 `kajweb` 3 本主书 + `qwerty-learner/2025KaoYanHongBaoShu.json` 生成 5,047–6,832 词全量真实词库，并请 `@architect` / 引擎开发人员留意 `ts-fsrs@6.0.1` 的 `DefaultScheduler` 与经典 `fsrs()` 双 API 选型一致性。*
