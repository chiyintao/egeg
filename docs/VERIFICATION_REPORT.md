# 研词破晓 · KaoYanLex — 独立 QA 与实机视觉验收报告

> **最终结论**：**PASS（零遗留缺陷，全部自动化校验、单元测试、生产构建与实机浏览器 E2E/视觉审计均通过）**  
> **验收日期**：2026-12-24  
> **验收环境**：Windows · PowerShell 5.1 · Node `v24.13.0` · pnpm `11.5.1` · Python Playwright (Chromium / Edge Headless) · `1440×900` 桌面视口  
> **验收范围**：全量 5 份考研英语一语料、TypeScript 严格类型检查、Vitest 单元/集成测试、Vite 生产包构建、以及覆盖全部 8 大功能视图与 3 套编辑级主题的真实浏览器端到端交互与视觉走查。

---

## 1. 自动化质量门禁结果（最终冻结版本）

### 1.1 静态语料严格校验

**执行命令**：
```powershell
node scripts/validate_corpus.mjs
```

**实测结果**（Exit Code `0`）：
```text
1. kaoyan_core.json: 5615 words (6357.0 KB)
   Tiers: S=1021 A=1974 B=1225 C=1395
   Coverage: phone=100.0% sent=98.8% phrase=78.8% syno=94.6% rel=82.6% rem=64.5% poly=254

2. polysemy_traps.json: 294 entries (148.7 KB), cross-linked=254/294

3. confusable_groups.json: 68 groups, 228 words (219 linked) (89.8 KB)

4. reading_sentences.json: 42 sentences (73.1 KB)
   Topics: {"economy":6,"sociology":6,"science":6,"law":6,"psychology":6,"culture":6,"education":6}

5. writing_upgrades.json: 112 entries (53.1 KB)
   Categories: {"观点论证":16,"因果分析":16,"现象趋势":16,"问题对策":16,"利弊评价":16,"重要程度":16,"衔接过渡":16}

Total corpus size: 6.56 MB (minified UTF-8, no BOM)

PASS: All 5 corpus JSON files strictly match src/types/vocab.ts!
```

| 语料文件 | 验收标准 | 实测规模 | 达标情况 |
| --- | ---: | ---: | --- |
| `public/data/kaoyan_core.json` | ≥ 4,500 真实考研词 | **5,615 词**（S=1,021 / A=1,974 / B=1,225 / C=1,395；100% 音标、98.8% 例句、0 空释义） | **PASS** |
| `public/data/polysemy_traps.json` | ≥ 180 条熟词僻义 | **294 条**（0 重复，254 条与主词库精准互链） | **PASS** |
| `public/data/confusable_groups.json` | ≥ 60 组形近易混词 | **68 组 / 228 词**（219 词关联主词库） | **PASS** |
| `public/data/reading_sentences.json` | ≥ 40 句长难句解剖 | **42 句**（7 大题材每类 6 句，9 色语法角色校验通过） | **PASS** |
| `public/data/writing_upgrades.json` | ≥ 100 组写作一档替换 | **112 组**（7 大论证功能每类 16 组，0 重复项） | **PASS** |

---

### 1.2 TypeScript 严格类型检查

**执行命令**：
```powershell
pnpm tsc --noEmit
pnpm exec tsc --noEmit -p tsconfig.app.json
pnpm exec tsc --noEmit -p tsconfig.node.json
```

**实测结果**：全部返回 Exit Code `0`，全项目 **0 TypeScript 错误**。

---

### 1.3 Vitest 单元与集成测试

**执行命令**：
```powershell
pnpm vitest run
```

**实测结果**（Exit Code `0`，`23/23` 全部通过）：
```text
 RUN  v5.1.2 D:/BaiduNetdiskDownload/egeg

 ✓ src/engine/__tests__/fsrsEngine.test.ts (10 tests) 14ms
 ✓ src/engine/__tests__/corpusLoader.test.ts (4 tests) 31ms
 ✓ src/engine/__tests__/database.test.ts (5 tests) 42ms
 ✓ src/engine/__tests__/storeAndAudio.test.ts (4 tests) 54ms

 Test Files  4 passed (4)
      Tests  23 passed (23)
   Duration  1.15s
```

---

### 1.4 生产构建

**执行命令**：
```powershell
pnpm build
```

**实测结果**（Exit Code `0`，`tsc -b && vite build` 耗时 `531ms`）：
```text
dist/index.html                             1.44 kB │ gzip:  0.71 kB
dist/assets/index-B0n4_U9V.css             60.51 kB │ gzip: 11.33 kB
dist/assets/rolldown-runtime-Dl_DZoUm.js    0.59 kB │ gzip:  0.35 kB
dist/assets/icons-CpaQsjBn.js              28.00 kB │ gzip: 10.24 kB
dist/assets/storage-DVnIgBgH.js           121.95 kB │ gzip: 38.69 kB
dist/assets/vendor-Dtdd7Dcc.js            210.29 kB │ gzip: 65.86 kB
dist/assets/index-CWJGQRMh.js             265.97 kB │ gzip: 62.95 kB
✓ built in 531ms
```

---

## 2. 实机浏览器 E2E 交互与控制台零报错验收

**测试方式**：使用 `pnpm preview --port 4173 --host 127.0.0.1` 启动生产构建预览服务器（测试完毕后已干净终止），通过 Playwright 驱动真实 Chromium/Edge 在 **`1440×900`** 视口下执行完整端到端交互流。

### 2.1 运行时稳定性与布局指标

- **Console Errors**：`0`
- **Console Warnings**：`0`
- **Uncaught Page Errors**：`0`
- **外部音频降级验证**：当第三方 `api.dictionaryapi.dev` MP3 返回 `net::ERR_BLOCKED_BY_ORB` 时，`audioEngine` 静默捕获并优雅降级至 Web Speech，**未产生任何控制台报错或未捕获 Promise 拒绝**。
- **横向溢出检查（`docScrollWidth <= innerWidth`）**：全部 **15 个视图/主题组合**均为 `1440px == 1440px`（`overflow_x: false`）。

### 2.2 全功能端到端用例验收矩阵

| 模块 | 实机交互测试步骤 | 验证结果 |
| --- | --- | --- |
| **学习总览 (`Dashboard`)** | 校验 5,615 词加载、359 天考研倒计时、21 处 SVG 图表元素（进度环 + 14 天 FSRS 负荷预测柱图 + 18 周热力图）、词库记忆分布；依次切换三套主题（`暖纸书卷` / `深夜自习室` / `护眼墨韵`）并验证 `document.documentElement.dataset.theme` 与样式同步。 | **PASS** |
| **FSRS 精背 (`StudySession`)** | 打开首张词卡 `prospect` → 点击英/美音标朗读 → `Space` 翻面验证 4 档 FSRS 按钮（`重来/模糊/认识/秒过`）及吸底浮窗位于首屏视口内（`y=804, h=75, bottom=879 ≤ 900`） → 按 `3`（认识）推进至 `inform` → 按 `Z`（撤销）精准回退至 `prospect` 且保持翻开态 → 直接按 `1`（重来）再次推进至 `inform` → 翻面按 `3` 推进至 `subscribe`。 | **PASS** |
| **IndexedDB 跨刷新持久化** | 评分后读取 `KaoYanLexDB`（`wordProgress: 2`, `reviewLogs: 2`, `dailyStats[2026-12-24]: newWordsCount=2, correctCount=1, wrongCount=1`）→ 执行整页 `page.reload()` → 重新读取 `KaoYanLexDB` 与总览 UI（剩余未学 `5,613` 词、已完成 `2`、正确率 `50%`、连续打卡 `1 天`），数据 **100% 精确留存**。 | **PASS** |
| **听写拼写 (`SpellingTrainer`)** | 识别当前词 `sensible` → 刻意错敲 1 个字母验证准确率即时下降与纠错反馈 → 拼完 `sensible` 展示完整单词、助记与例句 → 回车进入 `pose` 并零错完成拼写。 | **PASS** |
| **语境快测 (`ContextQuizBlitz`)** | 在「真题例句挖空」模式下按 `1` 作答并验证高亮解析卡片；切换至「熟词僻义狙击」模式继续作答并验证陷阱义解析正常渲染。 | **PASS** |
| **考前刷词 (`FlashWordList`)** | 开启「遮盖中文」模糊遮罩 → 筛选 `S` 级高频词（精准显示 `1,021` 词）→ 恢复全考频并搜索 `address` 命中目标词条。 | **PASS** |
| **考研实验室 (`KaoyanLab`)** | ① **熟词僻义擂台**：验证 294 词卡渲染与翻面；② **形近易混墙**：验证 68 组对照矩阵与增量分页（初始高度 `5,989px`）；③ **长难句精读工坊**：切换「④ 译文解析」展示 9 色语法切片 → 点击句中动词变形 `distinguishes` 弹出精准锚定的 `WordLookupPopover`（词形还原为 `distinguish`，含音标与释义）→ 点击「加入 FSRS 强化」变为「已加入 FSRS」并弹出成功 Toast → 主动滚动页面验证浮窗自动收起；④ **写作一档替换**：验证 112 组与 7 大功能分类及增量分页（初始高度 `3,521px`）。 | **PASS** |
| **全量词典 (`DictionaryExplorer`)** | 英文搜索 `address` 命中并打开右侧详情面板（含红印熟词僻义预警、例句与同根词）；中文搜索 `经济` 准确命中 `economy` 等相关考研词条。 | **PASS** |
| **设置与备份 (`SettingsCenter`) & 番茄钟** | 点击主题预览卡切换至「深夜自习室」；点击「导出 JSON 备份」并校验下载的 `kaoyanlex-backup-2026-12-24.json` 结构合法（`appName="KaoYanLex"`, `version=1`, `wordProgress=7`, `reviewLogs=6`, `dailyStats=1`）；点击顶栏番茄钟徽章验证弹窗展开正常。 | **PASS** |

---

## 3. 缺陷发现与闭环修复记录

本轮独立 QA 共经过 **3 轮实机验证**，共拦截并推动修复 **4 处功能/布局缺陷** 与 **2 项体验优化**，最终全部回归验证通过：

| ID | 发现轮次 | 责任角色 | 缺陷描述与根因 | 修复方案与回归结果 |
| --- | --- | --- | --- | --- |
| **BUG-01** | Round 1 | `@study-ui-dev` | **`StudySession` 撤销（`Z`）后词卡被重置为未翻面**：`handleUndo()` 调用 `setCursor(c - 1)` 与 `setRevealed(true)` 后，`useEffect([currentWord?.id])` 重新触发并执行 `setRevealed(false)`，导致撤销后立即按 `1-4` 重评失效。 | 引入 `skipResetOnUndoRef`，撤销时跳过重置并保留 `revealed = true`（跳过重复自动发音）。Round 3 实机复测 `3 → Z → 1` 一次通过。 |
| **BUG-02** | Round 1 | `@study-ui-dev` | **`StudySession` 撤销未回退 `sessionStats.correct`**：撤销 `Good/Hard/Easy` 评分时仅递减 `reviewed` 未递减 `correct`，反复撤销重评会导致结课正确率超过 `100%`。 | 在 `sessionQueueHistoryRef` 记录 `wasCorrect`，撤销时同步回退 `correct` 计数。代码与实机复核通过。 |
| **UX-01** | Round 1 | `@study-ui-dev` | **翻面后 FSRS 四档评分栏落在 `1440×900` 视口首屏外**：详情丰满词条（如 `prospect`）卡片总高达 `1814px`，用户每词均需下滚约 `900px` 才可见评分按钮。 | 将 4 档 FSRS 评分栏升级为半透明毛玻璃吸底悬浮条（`sticky bottom-20 lg:bottom-3 z-20` + `var(--bg-glass)`）。Round 3 实测按钮坐标 `y=804..879`，三套主题首屏立即可见可点。 |
| **UX-02** | Round 1 | `@kaoyan-lab-dev` | **总览 Hero 快捷启动栏出现孤立折行**：`1440×900` 下 5 枚模式按钮中「考研实验室」单独折至第二行。 | 紧凑化按钮间距与内边距（`gap-2`、`whitespace-nowrap`），Round 2/3 截图确认 5 枚按钮单行齐整排列。 |
| **PERF-01** | Round 1 | `@kaoyan-lab-dev` | **`ConfusableWall` 与 `WritingUpgrades` 全量挂载 DOM**：分别造成 `32,374px` 与 `17,945px` 超长页面。 | 增加与 `PolysemyArena` 一致的增量「加载更多」分页（默认 12 组 / 20 组），页面高度分别降至 `5,989px` 与 `3,521px`。 |
| **BUG-03** | Round 2 | `@kaoyan-lab-dev` | **`WordLookupPopover` 受祖先 `transform` 影响发生 `fixed` 坐标偏移并被底边裁切**：父容器 `.animate-fade-up` 保留的 `transform: translateY(0)` 使其成为 `position: fixed` 包含块，导致点击 `(413, 501)` 处单词时弹窗偏至 `(606, 762.5)`、「加入 FSRS 强化」按钮落至 `y=928`（超出 `900px` 视口），点击触发滚屏并误触滚屏关闭。 | 将 `WordLookupPopover` 与 `Modal` 改为 `createPortal(..., document.body)` 脱离祖先变换上下文，升级纵向安全夹紧高度（`350px/260px`），并增加 50ms 延迟与 `>24px` 滚动阈值防微抖动误关。Round 3 实机复测弹窗精准贴合词下、点击加入 FSRS 与主动滚屏自动关闭均 100% 通过。 |

---

## 4. 视觉设计批评与截图清单（`1440×900`）

所有截图均已人工逐帧审阅：
- **配色与主题**：三套手工编辑级主题（暖纸朱砂 `paper`、黑曜暖金 `midnight`、青竹松烟 `forest`）对比度克制舒适、层次分明，完全规避廉价紫色 SaaS 渐变。
- **排版与信息密度**：英文词头与长难句采用经典衬线体，中文 UI 采用清晰无衬线体，IPA 音标、倒计时、FSRS 间隔与按键帽采用等宽表格数字对齐；卡片阴影、微点阵笔记纸底纹与 9 色语法切片清晰耐读。
- **零裁切、零溢出**：所有桌面端 1440×900 页面均无横向滚动条，弹窗、吸底评分栏与 Toast 均在视口内干净排布。

关键实机验收截图（均保存在独立验收产物目录）：
1. `01_dashboard_light.png` — Dashboard Warm Paper light theme with single-row launch strip
2. `02_dashboard_dark.png` — Dashboard Midnight Study dark theme with countdown and charts
3. `03_dashboard_forest.png` — Dashboard Forest Ink eye-care theme layout check
4. `04_study_front_light.png` — FSRS Study Session card front with polysemy teaser
5. `05_study_revealed_light.png` — FSRS Study Session revealed card with sticky rating dock
6. `06_study_revealed_dark.png` — FSRS Study Session revealed card in Midnight Study dark
7. `07_spelling_trainer_light.png` — Spelling Trainer tactile tiles, typo recovery and telemetry
8. `08_quiz_blitz_light.png` — Context Quiz Blitz answered cloze with highlighted explanation
9. `09_flashlist_light.png` — Flash Word List S-tier filter with Chinese mask enabled
10. `10_lab_sentence_lookup_light.png` — Kaoyan Lab Sentence Lab syntax colors and WordLookupPopover
11. `11_lab_polysemy_dark.png` — Kaoyan Lab Polysemy Arena cards in Midnight Study dark
12. `12_dictionary_explorer_light.png` — Dictionary Explorer split-pane inspector for address polysemy
13. `13_settings_dark.png` — Settings Center theme previews, FSRS slider and export toast

---

## 5. v2.0 + v2.5 + v2.6 旗舰升级增量验收（反劝退心流 · 段落秒析 · 真人神经网络语音引擎）

> **最终结论**：**PASS（零遗留缺陷，6 组测试 37/37 全通过，真人神经网络 MP3 合成与缓存实测通过，全部 v2.0 / v2.5 / v2.6 实机交互与 1440×900 视觉走查通过）**

### 5.1 最终冻结版本自动化门禁结果

| 校验项 | 执行命令 | 实测结果 |
| --- | --- | --- |
| 语料严格校验 | `node scripts/validate_corpus.mjs` | **PASS**（5,615 词、294 熟词僻义、68 组易混词、42 长难句、112 写作替换；0 errors, 0 warnings） |
| TypeScript 严格检查 | `pnpm tsc --noEmit`（含 app / node） | **PASS**（Exit 0，全仓 0 错误） |
| Vitest 单元与集成测试 | `pnpm vitest run` | **PASS**（**6 个测试文件，37/37 通过**，耗时 `1.23s`，新增 `morphologyAndHabits.test.ts` 9 项 + `neuralAudio.test.ts` 5 项） |
| 生产包构建 | `pnpm build` | **PASS**（`tsc -b && vite build`，`521ms` 零错误完成） |

### 5.2 v2.6 真人级神经网络语音引擎（`msedge-tts@2.1.1` + `/api/tts`）实机接口验收

针对 `pnpm preview --port 4173 --host 127.0.0.1` 实测（测试后已干净关闭后台预览进程）：

- `GET /api/tts/status` → **`200 application/json`** `{ "available": true, "engine": "msedge-tts", "cacheCount": 9 }`
- `GET /api/tts?text=address&voice=en-US-AvaMultilingualNeural&rate=1` → **`200 audio/mpeg`**，实测 **`6,624 bytes`**，二次请求 **`X-TTS-Cache: HIT`**，耗时 **`1ms`**（`< 25ms`）
- `GET /api/tts?text=Governments%20must%20address%20climate%20change.&voice=en-GB-RyanNeural&rate=0.9` → **`200 audio/mpeg`**，实测 **`20,880 bytes`**（`> 10 KB`）
- `GET /api/tts?text=处理，着手解决&voice=zh-CN-XiaoxiaoNeural&rate=1` → **`200 audio/mpeg`**，实测 **`14,256 bytes`**（`> 5 KB`）
- **设置页「真人播音员选声台」实机试听**：绿印状态徽章 `真人级神经网络播音引擎 · 高保真 MP3 缓存` 实时点亮；全部 6 位英文主播（Ava / Andrew / Emma / Brian / Sonia / Ryan）与 2 位中文解说（晓晓 / 云希）渲染完整；点击 `Sonia` 自动同步 `英音 UK`，点击试听触发真实 `/api/tts?text=...&voice=en-GB-SoniaNeural&rate=1.00` 返回 **HTTP 200**，且中文主播试听同步展现 `播放中` 状态。

### 5.3 v2.0 + v2.5 + v2.6 实机 E2E 交互与零缺陷回归矩阵（`1440×900`）

- **Console Errors / Warnings / Uncaught Page Errors**：`0` / `0` / `0`
- **横向溢出检查（`docScrollWidth <= innerWidth`）**：全部页面均 `1440px == 1440px`（`overflow_x: false`）
- **核心交互验证项**：
  1. **新手 20 秒引导 (`OnboardingModal`)**：空白 IndexedDB 首次进入弹出 → 选择「佛系防劝退」→ 点击「立刻破冰 · 先背 5 个词（约 90 秒）」→ 精准进入 `破冰微回合 (5词)`（`1 / 5`）→ 整页刷新后不再重复弹出。
  2. **全局 `Ctrl+K` 快捷指令与查词面板 (`CommandPalette`)**：顶栏按钮与 `Ctrl+K` 均可唤起，`>` 快捷指令、英/中文毫秒搜索（`infrastructure` / `adapt` / `经济`）、一键推入 FSRS、`Esc` 关闭均通过。
  3. **FSRS 精背 v2.5 (`StudySession`)**：`音节拆读` 清晰呈现 `in·fra·struc·ture`；`H` 阶梯提示 L1（纯英文语境）→ L2（三色构词芯片 + 助记）；Zen/Deep 切换与吸底四档评分栏（首屏内）；`adapt` 自动触发「形近防踩坑」对比条与「同根词族 / + 整族加入复习」；`Z` 撤销保持翻开且回退准确率；5 词完赛弹出 `CelebrationOverlay` 祝贺横幅与跨模式错词闭环（`顺手再来 5 词` / `推入复习并去磨耳朵` / `去拼写强化一遍`）；连续 7 词触发「趁热打铁 · 30 秒巩固关 (`MicroLoopCheckpoint`)」及「跳过本关」。
  4. **听写拼写 Cloze 模式 (`SpellingTrainer`)**：「半遮挡轻填」首标签准确挖空内部字母，错字即时纠错降准确率，补全后顺利过关。
  5. **磨耳朵听背电台 v2.6 (`AudioWalkman`)**：顶栏集成英文 6 音色 / 中文 2 音色快切器，切换 `Ryan (英男)·英式` 实时同步英式音标 `/'prɒspekt/`，整页高度 **`900px == 900px`** 零滚动完整落于首屏，`Space` 播报流转与组件卸载停声零报错。
  6. **总览 v2.5 与积压减负护航 (`Dashboard`)**：时段问候、双层平衡快捷入口、微打卡进度与 `复活盾 ×1`、8 枚里程碑徽章、FSRS-6 记忆巩固 vs 自然遗忘双曲线 SVG 图表均正常；隔离环境注入 45 个到期词后正确弹出琥珀色「复习积压了 45 词？别慌也别弃坑！」横幅，一键进入 **`温和减负模式 · 暂停新词` (`1 / 15`)**。
  7. **考研实验室「段落秒析」(`PassageScanner`)**：示例一秒级标出 6 个红色波浪线熟词僻义词与 34 个未学核心词（大纲覆盖率 62%），点击 `address` 精准贴词弹出 `WordLookupPopover`（Portal 零偏移），点击「一键将本段全部未学核心词加入今日 FSRS (34)」批量入队成功。
  8. **词典生命周期条 (`DictionaryExplorer`) & 设置 v2 (`SettingsCenter`)**：词条详情清晰渲染 4 阶段「单词记忆生命周期条」（未学 → 短期记忆 → 中期巩固 → 长期烙印）；设置页三档节奏预设、防劝退微调开关与「重新打开新手引导」全部生效。

### 5.4 v2.5 回归拦截缺陷闭环记录

| ID | 发现轮次 | 责任角色 | 缺陷描述与根因 | 修复方案与回归结果 |
| --- | --- | --- | --- | --- |
| **BUG-V25-01** | v2.5 Round 1 | `@study-ui-dev` | **`pendingSessionConfig` 被二次 `useEffect` 立即覆写**：`StudySession.tsx` 消费 `pendingSessionConfig` 使其归 `null` 后，`pendingSessionConfig?.nonce` 从 `N` 变为 `undefined` 再次触发同一 `useEffect` 并回退为普通全队列，导致「3 分钟破冰 · 5 词」与「温和消化 15 词」均失效。 | 拆分为独立 `Effect A`（`[settings.activeDeck, queueSeed]`）与早退 `Effect B`（`[pendingSessionConfig]` 空值直接 `return`）。复测 `1 / 5` 破冰与 `1 / 15` 减负均 100% 锁定通过。 |
| **UX-V25-01** | v2.5 Round 1 | `@study-ui-dev` | **`AudioWalkman` 在 `1440×900` 底部快捷键提示略超首屏（`988px`）**。 | 收紧舞台纵向留白并将 v2.6 音色选择器内嵌至顶栏状态行，最终高度 **`900px`** 完美零滚动适配 `1440×900`。 |

### 5.5 v2.5 + v2.6 实机验收截图清单（`1440×900`）

1. `v25_01_onboarding_light.png` — Fresh-user Onboarding modal with 3 pace presets
2. `v25_02_study_hint_morphology_light.png` — 5-word icebreak StudySession with syllable split and Hint L2
3. `v25_03_study_zen_confusable_light.png` — StudySession Zen revealed card with confusable alert and sticky dock
4. `v25_04_study_microloop_light.png` — 7-word MicroLoop checkpoint with daily micro-checkin celebration banner
5. `v25_05_dashboard_v25_light.png` — Dashboard v2.5 Warm Paper with micro-checkin, shield and badges
6. `v25_06_dashboard_forgetting_curve_light.png` — Dashboard v2.5 FSRS-6 dual forgetting curve and 18-week heatmap
7. `v25_07_dashboard_rescue_dark.png` — Dashboard Midnight dark with 45-word review avalanche rescue banner
8. `v25_08_spelling_cloze_light.png` — SpellingTrainer Cloze mode with letter tiles and feedback
9. `v25_09_audio_walkman_dark.png` — AudioWalkman dark with Ryan/Xiaoxiao voice pickers above fold
10. `v25_10_passage_scanner_light.png` — KaoyanLab Passage Scanner polysemy highlights and WordLookupPopover
11. `v25_11_command_palette_light.png` — Global Ctrl+K Command Palette instant search and FSRS push
12. `v25_12_dictionary_lifecycle_light.png` — Dictionary Explorer with 4-stage memory lifecycle progress bar
13. `v26_14_settings_voice_studio_light.png` — Settings v2.6 Neural Voice Studio with 8 personas and audition
14. `v25_13_settings_v2_dark.png` — Settings v2 pace presets and anti-quit tuning in dark theme
