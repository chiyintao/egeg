# 研词破晓 · KaoYanLex — 架构设计与冻结契约文档

> **版本**：v2.0.0（Frozen Additive Contracts — 100% 向后兼容 v1.0 本地数据与备份）  
> **技术栈**：Vite 8.4 + React 19.3 + TypeScript 7.1 (strict) + Tailwind CSS v4.3 + `ts-fsrs@6.0.1` + `dexie@4.4.7` + `zustand@5.1.1` + `lucide-react@1.96.0` + `vitest@5.1.2`  
> **设计定位**：本地优先、零广告、零词量上限、离线 PWA 可用的**考研英语一（English I）**旗舰级 FSRS 词汇与学术语境学习工作台。

---

## 1. 目录与文件布局规范

```text
d:\BaiduNetdiskDownload\egeg\
├── index.html                           # 中文标题、PWA meta、默认 data-theme="paper"
├── package.json                         # 依赖与脚本（dev/build/typecheck/test/validate:corpus）
├── pnpm-lock.yaml
├── vite.config.ts                       # @vitejs/plugin-react + @tailwindcss/vite + neuralTtsPlugin + @ 别名
├── vitest.config.ts                     # jsdom + globals + @ 别名
├── server/
│   └── neuralTtsPlugin.ts               # [v2.6] Vite dev/preview 本地神经真人语音代理与磁盘/LRU 缓存 (.tts-cache/)
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── public/
│   ├── icon.svg                         # 朱砂印章 + 破晓地平线 SVG 图标
│   ├── manifest.webmanifest             # PWA 安装清单
│   ├── sw.js                            # 离线优先 Service Worker（/data/*.json SWR 缓存）
│   └── data/                            # 【@data-engineer 负责】5 个压缩 JSON 语料文件
│       ├── kaoyan_core.json             # VocabWord[] (≥ 4,500–6,800 词)
│       ├── polysemy_traps.json          # PolysemyItem[] (≥ 180 条熟词僻义)
│       ├── confusable_groups.json       # ConfusableGroup[] (≥ 60 组形近易混词)
│       ├── reading_sentences.json       # ReadingSentence[] (≥ 40 句真题长难句解剖)
│       └── writing_upgrades.json        # WritingUpgradeItem[] (≥ 100 组写作高分替换)
├── scripts/                             # 【@data-engineer 负责】可复现抓取与严格校验脚本
│   ├── build_kaoyan_corpus.py           # (或 .mjs) 词库构建脚本
│   └── validate_corpus.mjs              # 5 份 JSON 全量结构与一致性校验脚本
├── docs/
│   ├── RESEARCH_REPORT.md               # 【@researcher】生态、竞品与教学法深度调研
│   └── ARCHITECTURE.md                  # 本文档：冻结架构与模块契约
└── src/
    ├── main.tsx                         # React 19 挂载 + 生产环境 SW 注册
    ├── index.css                        # @import 'tailwindcss' + @theme 语义变量映射
    ├── styles/
    │   └── theme.css                    # 三套编辑级主题 + 3D 翻卡/抖动动画 + 9 色语法标签
    ├── types/                           # 【冻结类型契约】所有模块必须从 '@/types' 导入
    │   ├── vocab.ts                     # 5 份 JSON 语料结构与 KaoyanCorpusBundle
    │   ├── study.ts                     # WordProgress / ReviewLogEntry / DailyStats / UserSettings
    │   ├── app.ts                       # AppRoute / DeckId / Store & Service 接口契约
    │   └── index.ts                     # Barrel 统一导出
    ├── App.tsx                          # 顶层编辑级布局壳、主题同步、ErrorBoundary、骨架屏
    ├── db/
    │   └── database.ts                  # Dexie IndexedDB 持久化与 JSON 备份导入导出
    ├── engine/
    │   ├── fsrsEngine.ts                # ts-fsrs@6.0.1 调度封装、间隔预览、Leech 与队列构建
    │   └── corpusLoader.ts              # 5 份 JSON 并行懒加载与内存缓存
    ├── audio/
    │   └── audioEngine.ts               # US/UK 发音（有道/Web Speech 回退）与 Web Audio 反馈音效
    ├── stores/
    │   └── useAppStore.ts               # Zustand 唯一全局状态源（联动 DB + FSRS + Undo 栈）
    ├── components/
    │   └── ui/
    │       ├── PomodoroWidget.tsx       # 顶栏紧凑/展开双形态专注番茄钟
    │       ├── OnboardingModal.tsx      # [v2.0] 首次启动零摩擦引导与节奏选择弹窗（Portal）
    │       ├── CelebrationOverlay.tsx   # [v2.0] 微胶囊/每日目标/成就里程碑轻庆贺浮层（Portal）
    │       └── CommandPalette.tsx       # [v2.5] 全局 Ctrl+K 随手查词与快捷指令面板（Portal）
    └── features/                        # 9 大核心功能视图（严格按路径与命名导出）
        ├── dashboard/Dashboard.tsx
        ├── study/StudySession.tsx
        ├── spelling/SpellingTrainer.tsx
        ├── quiz/ContextQuizBlitz.tsx
        ├── flashlist/FlashWordList.tsx
        ├── radio/AudioWalkman.tsx       # [v2.0] 磨耳朵听背随身听模式
        ├── lab/KaoyanLab.tsx
        ├── dictionary/DictionaryExplorer.tsx
        └── settings/SettingsCenter.tsx
```

---

## 2. 静态 JSON 语料契约（`public/data/`）

所有 5 份文件必须满足：**UTF-8（无 BOM）**、**压缩单行或紧凑 JSON**、**顶层为 JSON 数组**，并与 [`src/types/vocab.ts`](file:///d:/BaiduNetdiskDownload/egeg/src/types/vocab.ts) 100% 字段名与类型一致：

| 路径 | TS 类型 | 最低规模 | 关键校验与联动规则 |
| --- | --- | ---: | --- |
| `/data/kaoyan_core.json` | `VocabWord[]` | ≥ 4,500 词（推荐 5,000–6,800） | `id` 唯一、`word` 小写去重、`rank` 连续递增、`examFreq ∈ {'S','A','B','C'}`、`translations.length >= 1`；若词头命中 `polysemy_traps.json`，必须同步挂载 `polysemyTrap` 对象并在 `tags` 中含 `'熟词僻义'` |
| `/data/polysemy_traps.json` | `PolysemyItem[]` | ≥ 180 条 | `word` 去重、`commonCn`/`examCn`/`tip`/`sentenceEn`/`sentenceCn` 均非空，尽量回填对应 `wordId` |
| `/data/confusable_groups.json` | `ConfusableGroup[]` | ≥ 60 组 | 每组 `items.length` 为 `2..4`，含音标、词性、精确中文、差异记忆锚点 `keyHint` 及双语辨析例句 |
| `/data/reading_sentences.json` | `ReadingSentence[]` | ≥ 40 句 | 覆盖全部 7 大题材（`economy`/`sociology`/`science`/`law`/`psychology`/`culture`/`education`）；`segments` 仅允许 9 种 `SyntaxRole`，拼接应还原原句；含 `trunkEn`/`trunkCn`/`analysisCn`/`translationCn`/`keyVocab` |
| `/data/writing_upgrades.json` | `WritingUpgradeItem[]` | ≥ 100 条 | 覆盖全部 7 类写作功能（`观点论证`/`因果分析`/`现象趋势`/`问题对策`/`利弊评价`/`重要程度`/`衔接过渡`），`upgrades.length >= 2` |

---

## 3. 核心基础设施模块导出契约

### 3.1 `src/db/database.ts`（Dexie IndexedDB 持久层）

- **数据库名**：`KaoYanLexDB`（Dexie v4，版本 `1`）
- **表结构（Stores Schema）**：
  - `wordProgress`: `'wordId, due, status, starred, mastered, leech, lastReviewedAt'`
  - `reviewLogs`: `'++id, wordId, reviewedAt, mode'`
  - `dailyStats`: `'date'`
  - `settings`: `'id'`（单例主键 `'default'`）
  - `customNotes`: `'wordId, updatedAt'`（个人单词笔记）
  - `readingBookmarks`: `'sentenceId, createdAt'`（长难句收藏）
- **必须导出**：
  - `export class KaoYanLexDB extends Dexie` 与单例 `export const db: KaoYanLexDB`
  - `export const dbService: IDatabaseService`（完整实现 `@/types` 中的 `IDatabaseService`，含 `customNotes`、`readingBookmarks`、`importBackup(payload, mode?: 'replace' | 'merge')`、`exportAnkiTsv(...)`）
  - 辅助函数：`export function getLocalDateKey(date?: Date | number): string`（返回本地时区 `YYYY-MM-DD`，避免 UTC 跨午夜断签 Bug）
  - 便捷具名导出：`getAllProgress`, `getProgress`, `saveProgress`, `bulkSaveProgress`, `deleteProgress`, `addReviewLog`, `deleteReviewLog`, `getRecentReviewLogs`, `getAllDailyStats`, `getDailyStats`, `upsertDailyStats`, `getSettings`, `saveSettings`, `getAllNotes`, `saveNote`, `deleteNote`, `getAllReadingBookmarks`, `toggleReadingBookmark`, `exportBackup`, `importBackup`, `exportAnkiTsv`, `clearAllUserData`。
- **事务与容错**：`importBackup` 必须校验 `payload.version === 1 && payload.appName === 'KaoYanLex'` 并在 Dexie `rw` 事务中按 `'replace'` 或 `'merge'` 原子写入；`getSettings` 缺失字段需与 `DEFAULT_USER_SETTINGS` 浅合并兜底。

### 3.2 `src/engine/fsrsEngine.ts`（FSRS-6 调度核心）

> **重要版本对齐（已核验 `node_modules/ts-fsrs@6.0.1`）**：
> - 统一使用 `ts-fsrs@6.0.1` 导出的同步 `fsrs()` + `generatorParameters()` + `createEmptyCard()` + `Rating` + `State`（底层为 FSRS-6 参数集，同步纯函数，零异步初始化竞态，天然兼容 React 渲染与 Vitest 单元测试）。
> - **注意字段差异**：`ts-fsrs@6.0.1` 的 `Card` 字段为 `{ due, stability, difficulty, scheduled_days, learning_steps, reps, lapses, state, last_review? }`（已移除 v4/v5 的 `elapsed_days`）。
> - **Anki 最佳实践防线**：
>   - `enable_fuzz: true`（削峰填谷，防止复习雪崩）
>   - `enable_short_term: true`，`learning_steps: ['1m', '10m']`，`relearning_steps: ['10m']`（严禁配置 `>= 1d` 的学习步）
>   - `maximum_interval: 36500`
>   - `request_retention` 动态取自 `settings.requestRetention`（钳位至 `[0.80, 0.97]`）
>   - `leech` 判定：`nextLapses >= (leechThreshold ?? 6)`

- **必须导出**：
  - `export const fsrsEngine: IFsrsEngine`
  - 具名纯函数：`createInitialProgress`, `previewRatings`, `applyReview`, `getRetrievability`, `isDue`, `formatInterval`, `buildStudyQueue`, `getReviewForecast`, `getExamQuotaPlan`
  - 额外工具：`export function estimateDailyWorkload(activeCards: number, requestRetention: number, dailyNew: number): { estimatedDailyReviews: number; loadLevel: 'light' | 'balanced' | 'intense' }`（供 `SettingsCenter` 调节目标留存率时展示复习债预警）
- **间隔中文格式化规范（`formatInterval`）**：
  - `< 1 分钟` → `'即将'`
  - `< 60 分钟` → `'{n}分钟'`
  - `< 24 小时` → `'{n}小时'`
  - `< 30 天` → `'{n}天'`
  - `< 365 天` → `'{n}个月'`
  - `>= 365 天` → `'{n.toFixed(1)}年'`
- **四档中文标签**：`1: '重来'`, `2: '模糊'`, `3: '认识'`, `4: '秒过'`。
- **队列构建防雪崩规则（`buildStudyQueue`）**：
  1. 先按 `deck` 过滤词集，排除 `progress.mastered === true` 的已斩词（除非在全量词典显式查看）。
  2. 到期复习池（`dueIds`）：`progress` 已存在且 `progress.due <= now`，按 `due` 升序排列，最多截取 `Math.max(0, dailyReviewLimit - todayReviewDone)`。
  3. 今日新词池（`newIds`）：尚未学习的词，按 `word.rank` 升序（S 级高频优先），最多截取 `Math.max(0, dailyNewLimit - todayNewDone)`。
  4. 合并策略：到期复习词优先（含日内重学/学习步到期词）+ 穿插或顺接今日新词，形成 `queueIds`。

### 3.3 `src/engine/corpusLoader.ts`（静态语料加载与缓存）

- **常量导出**：
  ```ts
  export const CORPUS_PATHS = {
    core: '/data/kaoyan_core.json',
    polysemy: '/data/polysemy_traps.json',
    confusable: '/data/confusable_groups.json',
    reading: '/data/reading_sentences.json',
    writing: '/data/writing_upgrades.json',
  } as const;
  ```
- **必须导出**：
  - `export const corpusLoader: ICorpusLoader`
  - 具名函数：`loadAllCorpus`, `loadCoreWords`, `loadPolysemyTraps`, `loadConfusableGroups`, `loadReadingSentences`, `loadWritingUpgrades`, `searchWords`, `clearCorpusCache`。
- **实现要求**：
  - `loadAllCorpus()` 使用 `Promise.all` 并行拉取 5 份 JSON，构建 `wordById: Map<string, VocabWord>` 与 `wordByText: Map<string, VocabWord>`（小写 key），并在模块级缓存单例 Promise（防并发重复请求）；失败时清除缓存 Promise 以便 `retryInitialize()` 可重试。

### 3.4 `src/audio/audioEngine.ts`（双音发音与反馈音效）

- **必须导出**：
  - `export const audioEngine: IAudioEngine`
  - 具名函数：`speakWord`, `speakSentence`, `speakChinese`, `stopSpeaking`, `playEffect`, `isSpeechSupported`。
- **发声策略（离线鲁棒优先）**：
  1. 单词发音（`speakWord`）：若 `preferOnline !== false` 且 `navigator.onLine`，可先尝试有道在线真人语音（`https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(word)}&type=${accent === 'uk' ? 1 : 2}`，`HTMLAudioElement` 设短超时如 `2500ms` 并应用 `playbackRate`）；加载失败、离线或非浏览器音频环境时，无缝降级到 `window.speechSynthesis`（优先匹配 `en-US` / `en-GB` 语音）。
  2. 长句朗读（`speakSentence`）：直接使用 `window.speechSynthesis`（支持倍速 `rate` 与取消上一个朗读队列）。
  3. 中文播报（`speakChinese(text, rate?)`）：使用 `window.speechSynthesis`（`lang = 'zh-CN'`，优先匹配中文语音），供 `AudioWalkman`（磨耳朵听背）在英文单词后播报核心中文释义；无语音支持时静默 resolve，不抛异常。
  4. 音效反馈（`playEffect`）：基于 `AudioContext` 合成极克制的柔和短音（`correct` 清脆双音、`wrong` 低沉短提示、`flip` 轻纸翻页感、`complete` 温暖三和弦、`pomodoro` 温柔铃音）；在 `jsdom` 或无 `AudioContext` 环境必须静默安全返回，不抛异常。

### 3.5 `src/stores/useAppStore.ts`（Zustand 全局状态源）

- **必须导出**：`export const useAppStore = create<AppStore>(...)`（完整满足 `@/types` 的 `AppStoreState & AppStoreActions`，含 `notesMap`、`readingBookmarks`、`saveWordNote`、`toggleReadingBookmark`、`pushWordToStudy`、`exportAnkiDeck`、`getReviewForecast`、`getExamQuotaPlan`、`importUserData(payload, mode)`）。
- **关键行为契约**：
  - `initializeApp()`：幂等；并行执行 `corpusLoader.loadAllCorpus()` + `dbService.getSettings()` + `dbService.getAllProgress()` + `dbService.getAllDailyStats()` + `dbService.getRecentReviewLogs(200)`；将词表建索引为 `wordById` 记录表。
  - `recordReview(wordId, rating, mode, elapsedMs = 0)`：
    1. 记录撤销快照（`previousProgress`、`wasNewToday`、`wasCorrect`、`mode`、`dateKey`）压入 `undoStack`（保留最近 20 条）。
    2. 调用 `fsrsEngine.applyReview(...)` 计算 `nextProgress` 与 `reviewLog`。
    3. 写入 Dexie（`saveProgress` + `addReviewLog` + `upsertDailyStats`，并把生成的 `reviewLogId` 回写到撤销快照）。
    4. 更新 Zustand 内存态并触发 `showToast`（例如检测到新晋 `leech` 时轻提示“已自动加入顽固词本，建议对照词根/易混词强化”）。
  - `undoLastReview()`：弹出 `undoStack` 栈顶，恢复或删除 `wordProgress`，删除对应 `reviewLogId`，精确回退当日 `DailyStats` 计数；返回 `true`/`false`。
  - `toggleStarred(wordId)` / `toggleMastered(wordId)`：若该词尚无 `WordProgress` 记录，先用 `fsrsEngine.createInitialProgress(wordId)` 创建再切换对应布尔位并持久化；当 `mastered` 置为 `true` 时同步设 `status = 'mastered'`，取消 `mastered` 时按 `state` 恢复真实 `status`。
  - `getStreakDays()`：从本地今日起向前回溯 `dailyStatsMap` 中 `streakActive === true`（或 `reviewedCount + newWordsCount > 0`）的连续天数；若今天尚未打卡但昨天已打卡，仍保留昨日连续天数避免打击信心。

---

## 4. UI 组件与 8 大功能视图契约

所有 8 大功能组件均采用**具名导出（Named Export）且无必填 Props**，统一通过 `useAppStore` 读写数据与跨页导航；`PomodoroWidget` 接受可选的 `PomodoroWidgetProps`：

| 组件文件 | 精确导出签名 | 核心职责与 UX 必达项 |
| --- | --- | --- |
| `src/components/ui/PomodoroWidget.tsx` | `export const PomodoroWidget: React.FC<PomodoroWidgetProps>` | 支持 `compact` 顶栏徽章（倒计时 MM:SS + 播放/暂停 + 悬停/点击弹出面板切换专注/休息/重置）；完成一个番茄钟自动调用 `recordPomodoroComplete` 与 `audioEngine.playEffect('pomodoro')` |
| `src/features/dashboard/Dashboard.tsx` | `export const Dashboard: React.FC` | 备考倒计时与今日目标进度环、4 格核心 KPI（今日待复习/剩余新词/已掌握/连续打卡）、词本快速切换器、近 12 周学习热力图（GitHub 风格编辑配色）、词库记忆状态分布条、一键直达「开始 FSRS 精背 / 听写拼写 / 语境快测 / 熟词僻义实验室」 |
| `src/features/study/StudySession.tsx` | `export const StudySession: React.FC` | 3D 翻卡（`.flip-scene` / `.flip-card`）、正面音标+自动发音+熟词僻义提示标、背面完整释义（`isExamTrap` 朱砂红印高亮）+ 例句/短语/词根/助记 + 四档动态间隔预览（1-4）；全键盘心流（`Space` 翻面、`1-4` 评分、`Z`/`Ctrl+Z` 撤销、`R` 重读、`S` 标星、`M` 斩词）；完成当日队列时展示今日战报与“再加练 15 词”入口 |
| `src/features/spelling/SpellingTrainer.tsx` | `export const SpellingTrainer: React.FC` | 跟打提示 / 盲打听写双模式切换、逐字母即时高亮、错字触发 `.animate-shake` + 错误音效（支持“错即重打”或“单字纠正”切换）、快捷键重听发音、自动回写 `recordReview(..., 'spelling')` 与展示准确率/连击/本轮错词清单 |
| `src/features/quiz/ContextQuizBlitz.tsx` | `export const ContextQuizBlitz: React.FC` | 3 种出题模式（真题例句挖空 / 词义速辨 / 熟词僻义陷阱题）、智能同词性/形近词干扰项构造、倒计时进度条 + 连击计分 + 即时解析卡片；答错自动按 `Rating.Again` 记录以强化薄弱词 |
| `src/features/flashlist/FlashWordList.tsx` | `export const FlashWordList: React.FC` | 50 词一组的 List 切片导航（模拟《List背单词》减压感）、全局遮罩切换（全显 / 遮中文 / 遮英文）+ 单行点开偷看、S/A/B/C 与状态筛选、行内一键发音/标星/一键标熟（扇贝筛熟词体验） |
| `src/features/lab/KaoyanLab.tsx` | `export const KaoyanLab: React.FC` | 4 子标签页绑定 `activeLabTab`：<br>① `polysemy`：熟词僻义“你以为 vs 考研考”反差翻转卡 + 考频筛选；<br>② `confusable`：形近易混词并排对照矩阵 + 一句话口诀 + 辨析测验；<br>③ `reading`：田静《句句真研》渐进式长难句解剖台（原句 → 仅标主干 → 9 色语法成分展开 → 完整解析与参考译文 + 核心生词点击发音）；<br>④ `writing`：写作高分替换词按 7 大功能分类浏览、普通词→一档替换词对比与范文例句复制 |
| `src/features/dictionary/DictionaryExplorer.tsx` | `export const DictionaryExplorer: React.FC` | 毫秒级模糊检索（词头/中文/短语）、多维筛选（S/A/B/C、状态、星标、顽固词、熟词僻义）、虚拟分页或高效分页列表、右侧/抽屉式完整词条详情（支持响应 `focusedWordId` 自动打开）含 FSRS 记忆稳定度/保留率/复现次数展示与手动标星/标熟/重置 |
| `src/features/settings/SettingsCenter.tsx` | `export const SettingsCenter: React.FC` | 三套编辑级主题预览卡片切换、考研日期、每日新词/复习上限、FSRS `requestRetention` 滑块（0.80–0.97 + 每日预估工作量防雪崩提示）、顽固词阈值、英/美发音与倍速试听、番茄钟时长配置、一键导出/导入 `.json` 备份与二次确认清空数据 |

---

## 5. 视觉与主题系统约定（`src/styles/theme.css`）

- 禁止使用廉价紫色渐变 SaaS 风格；所有颜色均通过语义 CSS 变量（`var(--bg-canvas)`, `var(--bg-surface)`, `var(--text-primary)`, `var(--accent-primary)` 等）或 `src/index.css` 中 `@theme inline` 映射的 Tailwind v4 工具类（`bg-canvas`, `bg-surface`, `text-ink`, `text-ink-muted`, `border-edge-subtle`, `font-editorial`, `font-mono-tech`）引用，确保 **暖纸书卷 (`paper`) / 深夜自习室 (`midnight`) / 护眼墨韵 (`forest`)** 三套主题在所有页面零硬编码、高对比度自适应。
- 字体分工：
  - 英文词头、真题例句、页面主标题 → `.font-editorial`（衬线编辑体）
  - 中文导航、释义、表单控件 → `.font-ui`（清晰中文无衬线）
  - IPA 音标、倒计时、FSRS 间隔、快捷键帽（`.ky-kbd`）→ `.font-mono-tech`（等宽数字对齐）
- `ReadingSentence` 9 种语法成分色块直接使用 `theme.css` 预置类：`.syntax-subject`, `.syntax-verb`, `.syntax-object`, `.syntax-attributive`, `.syntax-adverbial`, `.syntax-inversion`, `.syntax-parenthesis`, `.syntax-connector`, `.syntax-core`。

---

## 6. v2.0 反摩擦与习惯养成增补契约（Additive Contracts）

> 所有 v2.0 字段均为**纯增量（Additive）**设计；`DEFAULT_USER_SETTINGS` 保留 `dailyNewLimit: 30` 与全部 v1 字段，确保既有 Dexie 数据、v1 JSON 备份及既有 23 项 Vitest 测试 100% 无缝兼容。

### 6.1 `UserSettings` 增量字段与默认值（`src/types/study.ts`）

| 字段 | 类型 | 默认值 | 用途 |
| --- | --- | --- | --- |
| `onboardingDone` | `boolean` | `false` | 控制 `OnboardingModal` 首次引导展示状态 |
| `cardDensity` | `'zen' \| 'deep'` | `'zen'` | 词卡密度：禅意精简 vs 深度全信息 |
| `microLoopEnabled` | `boolean` | `true` | 开启微胶囊分组（每 10 词一次正向喘息反馈） |
| `microCapsuleSize` | `number` | `10` | 单个微胶囊词数 |
| `microGoalWords` | `number` | `5` | 低摩擦保底打卡门槛（满 5 词即亮起今日连击） |
| `celebrationEffects` | `boolean` | `true` | 控制 `CelebrationOverlay` 轻量里程碑庆贺开关 |
| `streakFreezes` | `number` | `1` | 连击守护盾库存（抵御偶发断签 1 天） |
| `lastFreezeUsedDate` | `string \| null` | `null` | 最近一次消耗连击盾的本地日期 `YYYY-MM-DD` |
| `lastFreezeEarnedStreak` | `number` | `0` | 上次奖励新连击盾时达成的连击里程碑 |

另导出 `export type PacePreset = 'gentle' | 'steady' | 'sprint'`（温和 / 稳健 / 冲刺三档节奏预设）。

### 6.2 新增路由、领域类型与 Store 契约（`src/types/app.ts`）

- **新增路由**：`AppRoute` 增加 `'radio'`（导航文案「磨耳朵听背」/ 简称「听背」，位于 `core` 分组 `quiz` 之后），对应视图 `src/features/radio/AudioWalkman.tsx`（具名导出 `AudioWalkman`）。
- **扩展 `NavigationOptions`**：增加 `sessionLimit?: number` 与 `rescueMode?: boolean`（用于「5 词极速破冰」「复习债救援」一键直达 `StudySession`）。
- **新增接口**：
  - `MorphologyPart` / `MorphologyBreakdown`（词缀/词根拆解展示）
  - `AchievementId`（8 枚考研成就） / `AchievementBadge`
  - `EffectiveStreakInfo`（含连击盾消耗、昨日守护标记、今日微目标达成进度与下次获盾倒计时）
  - `PendingSessionConfig`（一次性会话启动参数）
  - `CelebrationEvent`（`kind: 'capsule' | 'daily' | 'achievement' | 'streak'`）
- **`AppStoreState` 增量字段**：
  - `confusableByWord: Record<string, ConfusableGroup>`（O(1) 反查易混词组）
  - `pendingSessionConfig: PendingSessionConfig | null`
  - `celebrationEvent: CelebrationEvent | null`
- **`AppStoreActions` 增量方法**：
  - `consumePendingSessionConfig(): PendingSessionConfig | null`
  - `triggerCelebration(title, subtitle, kind?): void` / `dismissCelebration(): void`
  - `getAchievements(): AchievementBadge[]`
  - `getEffectiveStreakInfo(): EffectiveStreakInfo`
  - `applyPacePreset(preset: PacePreset): Promise<void>`
  - `completeOnboarding(patch?: Partial<UserSettings>): Promise<void>`

### 6.3 新增全局 Portal 组件与样式工具（`src/App.tsx` & `src/styles/theme.css`）

- `src/components/ui/OnboardingModal.tsx`（具名导出 `OnboardingModal`，内部 `createPortal(..., document.body)`，在 `App` 中于 `initialized === true` 后挂载）。
- `src/components/ui/CelebrationOverlay.tsx`（具名导出 `CelebrationOverlay`，内部 `createPortal(..., document.body)`，在 `App` 中于 `initialized === true` 后挂载）。
- 动效类（均已纳入 `@media (prefers-reduced-motion: reduce)`）：`.animate-combo-pop`、`.animate-breathe-bar`、`.animate-hint-reveal`。
- 三套主题自适应词源拆解胶囊：`.ky-chip-prefix`、`.ky-chip-root`、`.ky-chip-suffix`。

### 6.4 v2.5 极速查词、真题扫词与记忆曲线对比增补契约

- **`ForgettingCurvePoint`**（`src/types/study.ts`）：`{ day: number; label: string; naturalRetention: number; fsrsRetention: number }`，配合 `src/engine/fsrsEngine.ts` 的 `getForgettingCurveData(...)` 在总览中可视化展示自然遗忘曲线与 FSRS 调度留存曲线对比。
- **音节拆分工具 `splitSyllables(word: string): string[]`**（`src/engine/morphologyHelper.ts`）：将英文单词按自然音节切分（如 `com·pro·mise`），辅助词卡与拼写视觉记忆。
- **`CommandPalette`**（`src/components/ui/CommandPalette.tsx`，具名导出 `CommandPalette`，Portal 挂载于 `App`）：响应 `Ctrl+K` / `Cmd+K` 与顶栏按钮派发的 `window` 自定义事件 `'kaoyanlex:open-palette'`，提供毫秒级全库随手查词、一键推入 FSRS 及全局视图/动作跳转。
- **`PassageScanner`**（`src/features/lab/PassageScanner.tsx`，对应 `KaoyanLabTab` 新增 `'scanner'`）：粘贴任意考研英语一真题段落/外刊文本，自动分词匹配 5,615 大纲词库、高亮 S/A 级高频词与熟词僻义陷阱，支持点击查词并一键批量加入生词复习队列。

### 6.5 v2.6 本地 Studio Neural 真人语音引擎（`server/neuralTtsPlugin.ts`）

- **本地代理中间件（`server/neuralTtsPlugin.ts`）**：注册在 `vite.config.ts`，同时挂载 `configureServer`（开发模式）与 `configurePreviewServer`（`pnpm preview` / `start.bat` 生产模式）：
  - `GET /api/tts/status` → `200 application/json` `{ available: true, engine: 'msedge-tts', cacheCount }`
  - `GET /api/tts?text=...&voice=...&rate=...` → 白名单校验 8 个微软神经人声（6 英语 + 2 中文）、`text` 1–500 字符 XML 转义、`rate` 钳位 `[0.6, 1.5]` 并按 `0.05` 分桶；SHA-1 命中内存 LRU 或 `.tts-cache/<hash>.mp3` 磁盘缓存即秒返 `200 audio/mpeg`（`X-TTS-Cache: HIT`），未命中经 `msedge-tts`（6 秒超时 + 并发去重）合成写入后返回 `MISS`；离线/超时优雅返回 `503 JSON`，绝不崩溃 Vite。
- **声线契约（`src/types/study.ts` & `src/types/app.ts`）**：
  - `VoicePersonaId`（Ava / Andrew / Emma / Brian / Sonia / Ryan）+ `VOICE_PERSONAS`
  - `ZhVoicePersonaId`（晓晓 / 云希）+ `ZH_VOICE_PERSONAS`
  - `UserSettings` 增量字段：`voicePersona`（默认 `'en-US-AvaMultilingualNeural'`）、`zhVoicePersona`（默认 `'zh-CN-XiaoxiaoNeural'`）
  - `IAudioEngine` 扩展：`checkNeuralStatus()`、`isNeuralAvailable()`、`setDefaultVoices(enVoice, zhVoice)`；`SpeakOptions` 增加 `voice?: string`。
- **4 级无缝音频瀑布流（`src/audio/audioEngine.ts`）**：
  1. **Studio Neural TTS**（`/api/tts` 本地代理 + LRU/磁盘缓存，单词/长句/中文全链路真人发声）；
  2. **有道词典在线真人单词音**（`dict.youdao.com/dictvoice`，单词级回退）；
  3. **Free Dictionary API 音频 URL**（次级在线单词回退）；
  4. **浏览器离线 `window.speechSynthesis`**（断网兜底，绝不抛未捕获异常）。
