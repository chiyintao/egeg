# 更新日志 · Changelog

本项目遵循 [语义化版本（SemVer）](https://semver.org/lang/zh-CN/)。

## [v2.7.0] - 2026-12-24
### 手机/平板便捷打包、GitHub Pages 自动部署与三端同步
- **完整 PWA 桌面/主屏幕安装**：生成 `icon-180.png`、`icon-192.png`、`icon-512.png` 高清图标，升级 `manifest.webmanifest` 与 `sw.js`（`kaoyanlex-v2`，安全绕过 `/api/*` 并支持 `/egeg/` 子路径离线缓存）。
- **GitHub Pages 一键云端发布**：新增 `.github/workflows/deploy.yml` 与 `VITE_BASE` 子路径构建支持，推送 `main` 后自动部署至 `https://chiyintao.github.io/egeg/`。
- **局域网扫码直连（`start-lan.bat`）**：新增 `scripts/print_lan_qr.mjs`（终端实时打印可扫描二维码）与 `server/lanSyncPlugin.ts`（`/api/sync` 原子快照同步），同 Wi-Fi 下手机/平板扫码即用且共享电脑端 8 位真人神经网络播音。
- **三端智能合并云同步（电脑 · 手机 · 平板）**：新增 `src/engine/cloudSync.ts` 与设置页 `CloudSyncCard`，支持 **GitHub 私有 Secret Gist**（跨网推荐，支持 `KYLX1:` 配对码与二维码 3 秒绑定）及 **局域网免账号同步**；顶栏新增一键同步图标与静默启动自动同步；智能合并确保同一天多端背词不丢失，各端保留自身主题与音色偏好。
- **移动端触控体验优化**：精背卡片翻面后支持左滑「重来」/ 右滑「认识」手势，底栏与悬浮评分栏适配 iPhone/iPad `safe-area-inset-bottom`。
- 单元测试扩展至 **7 个文件 / 41 项全部通过**。

## [v2.6.0] - 2026-12-24
### 真人播音室级神经网络语音引擎（Studio Neural Human Voice）
- 新增本地 Vite 服务端插件 `server/neuralTtsPlugin.ts`（同时支持 `dev` 与 `preview` / `start.bat`），集成 `msedge-tts@2.1.1` 提供 `/api/tts/status` 与 `/api/tts` 接口。
- 上线 **8 位真人级播音员音色**：美音 4 位（Ava / Andrew / Emma / Brian）、英音 2 位（Sonia / Ryan）、中文 2 位（晓晓 / 云希）。
- 增加内存 LRU + `.tts-cache/` 磁盘永久缓存（二次命中 `X-TTS-Cache: HIT`，实测 ~1ms），并实现 4 级无感离线兜底（本地 `/api/tts` → 有道词典 → 浏览器优选神经网络语音 `pickBestBrowserVoice` 自动过滤机械音）。
- 设置页新增「🎙️ 真人播音员选声台」（状态徽章、一键试听、英美口音联动）；磨耳朵听背电台新增顶栏音色快切。
- 单元测试扩展至 **6 个文件 / 37 项全部通过**。

## [v2.5.0] - 2026-12-24
### 精英学习方法论与效率工具（Elite Methodology Polish）
- 新增全局 **`Ctrl+K` / `Cmd+K` 命令面板**（`CommandPalette`）：秒搜 5,615 词、一键发音/收藏/推入 FSRS 及快捷指令。
- 新增 **真题段落秒析台**（`PassageScanner`，考研实验室第 5 标签）：本地 <20ms 离线标红熟词僻义陷阱与 S/A/B 未学高频词，支持划词弹窗与一键批量加入今日 FSRS 队列。
- 新增 **长难词音节拆读**（`splitSyllables`，如 `in·fra·struc·ture`）与 3 词音频零延迟预加载。
- 控制台新增 **FSRS-6 双遗忘曲线对比图**；词典详情新增 **4 阶段记忆生命周期条**；精背结算支持薄弱词跨模式一键转入磨耳朵或拼写强化。

## [v2.0.0] - 2026-12-24
### 防劝退与习惯养成体系（Anti-Friction & Habit Engine）
- 新增 **20 秒新手节奏引导**（`OnboardingModal`：佛系防劝退 / 稳扎稳打 / 硬核冲刺），主按钮直通「立刻破冰 · 先背 5 个词」。
- 新增 **复习积压温和救援模式**（待复习 >40 词时一键暂停新词、温和消化最紧急 15 词）。
- 新增 **连签复活盾（Streak Freeze）**（开局赠送 1 枚，每连签 3 天自动获赠，漏签 1 天自动护盾不断签）、**8 枚真实成就徽章** 与轻量书卷风庆祝彩带（`CelebrationOverlay`）。
- 精背模式新增 **微胶囊进度点**、**连胜火焰徽章**、**`H` 两阶梯提示**（英文语境 → 词根拆解 + 助记）、**174 前缀 / 246 词根 / 81 后缀自动拆解器**（`morphologyHelper.ts`）、**`Zen / Deep` 卡片视图切换**、**自动形近词防踩坑提醒**、**每 7 词 30 秒巩固微闭环**（支持轻填关键字母与一键跳过）。
- 拼写训练新增 **半遮挡轻填（Cloze）** 模式；新增全新 **磨耳朵听背电台**（`AudioWalkman`：免盯屏自动播报、呼吸进度条、定时睡眠、盲操快捷键）。

## [v1.0.0] - 2026-12-24
### 首个完整可用版本（Initial Release）
- 构建真实开源考研英语一五维语料库：**5,615 个核心词汇**（S=1,021 / A=1,974 / B=1,225 / C=1,395）、**294 条熟词僻义**、**68 组形近易混词（228 词）**、**42 句真题风格长难句**、**112 组写作高分替换词**，并附带可复现构建与严格校验脚本。
- 基于 `ts-fsrs@6.0.1`（FSRS-6）与 `dexie`（IndexedDB）构建本地优先、零广告、无限词量学习引擎，支持 JSON 全量备份合并/覆盖与 Anki TSV 导出。
- 交付 8 大功能模块与 **暖纸书卷 / 深夜自习室 / 护眼墨韵** 三套书卷主题、常驻番茄钟、PWA 离线安装清单及 Windows 一键启动脚本 `start.bat`。
