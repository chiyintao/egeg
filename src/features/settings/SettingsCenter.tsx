import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Database,
  Download,
  FileSpreadsheet,
  Flame,
  Keyboard,
  Leaf,
  Mic,
  Moon,
  Play,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { audioEngine } from '@/audio/audioEngine';
import { CloudSyncCard } from '@/components/ui/CloudSyncCard';
import { Badge, Card, Keycap, Modal } from '@/components/ui/primitives';
import { estimateDailyWorkload } from '@/engine/fsrsEngine';
import { useAppStore } from '@/stores/useAppStore';
import {
  DECK_CATALOG,
  VOICE_PERSONAS,
  ZH_VOICE_PERSONAS,
  type AnkiExportScope,
  type AppTheme,
  type BackupImportMode,
  type BackupPayload,
  type PacePreset,
  type VoicePersonaId,
  type VoicePersonaMeta,
  type ZhVoicePersonaId,
} from '@/types';

const PACE_PRESETS: readonly {
  id: PacePreset;
  name: string;
  meta: string;
  desc: string;
  badge?: string;
  color: string;
  soft: string;
  border: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'gentle',
    name: '佛系防劝退',
    meta: '10 新词/天 · 5 词微打卡',
    desc: '极低启动阻力，先保持每天摸到英语的不断签手感。',
    color: 'var(--accent-emerald)',
    soft: 'var(--accent-emerald-soft)',
    border: 'var(--accent-emerald-border)',
    icon: Leaf,
  },
  {
    id: 'steady',
    name: '稳扎稳打',
    meta: '25 新词/天 · 10 词微胶囊',
    desc: '经典考研英语一节奏，平衡记忆负荷与大纲推进速度。',
    badge: '推荐',
    color: 'var(--accent-amber)',
    soft: 'var(--accent-amber-soft)',
    border: 'var(--accent-amber-border)',
    icon: Target,
  },
  {
    id: 'sprint',
    name: '硬核冲刺',
    meta: '50 新词/天 · 深度展开视图',
    desc: '高强度刷透大纲，默认展开全部同根词族与语境解析。',
    color: 'var(--accent-crimson)',
    soft: 'var(--accent-crimson-soft)',
    border: 'var(--accent-crimson-border)',
    icon: Flame,
  },
];

const THEME_CARDS: readonly {
  id: AppTheme;
  name: string;
  tagline: string;
  bg: string;
  surface: string;
  ink: string;
  accent: string;
  border: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'paper',
    name: '暖纸书卷',
    tagline: '温润米白纸张与朱砂红印，适合日间沉浸精背',
    bg: '#FAF8F4',
    surface: '#FFFFFF',
    ink: '#1C1917',
    accent: '#C2410C',
    border: '#DFD8C8',
    icon: Sun,
  },
  {
    id: 'midnight',
    name: '深夜自习室',
    tagline: '黑曜石深蓝护眼底色配暖金高光，深夜刷词零刺眼',
    bg: '#0D1117',
    surface: '#161B22',
    ink: '#F0EDE6',
    accent: '#F59E0B',
    border: '#30363D',
    icon: Moon,
  },
  {
    id: 'forest',
    name: '护眼墨韵',
    tagline: '淡青竹韵纸感配松烟墨色，长时间阅读舒缓视觉疲劳',
    bg: '#EEF3EE',
    surface: '#F8FBF8',
    ink: '#1A2E22',
    accent: '#15803D',
    border: '#C9D9CB',
    icon: Leaf,
  },
];

const SHORTCUT_REFERENCE: readonly { keys: string[]; action: string; scope: string }[] = [
  { keys: ['Space'], action: '翻转词卡 / 显示答案', scope: 'FSRS 精背' },
  { keys: ['H'], action: '阶梯提示（例句 → 词根助记）', scope: 'FSRS 精背' },
  { keys: ['1', '2', '3', '4'], action: '重来 / 模糊 / 认识 / 秒过评分', scope: 'FSRS 精背' },
  { keys: ['Z'], action: '撤销上一次评分并精准回退', scope: 'FSRS 精背' },
  { keys: ['R'], action: '重播当前词条发音', scope: '精背 / 拼写' },
  { keys: ['S'], action: '星标收藏 / 取消星标', scope: 'FSRS 精背' },
  { keys: ['M'], action: '斩词标记已彻底掌握', scope: '精背 / 听背' },
  { keys: ['Space'], action: '播放 / 暂停听背电台', scope: '磨耳朵听背' },
  { keys: ['←', '→'], action: '切换上一词 / 下一词', scope: '磨耳朵听背' },
  { keys: ['F'], action: '盲操收藏当前单词', scope: '磨耳朵听背' },
  { keys: ['1'], action: '不熟并立即推入 FSRS 复习', scope: '磨耳朵听背' },
  { keys: ['Esc'], action: '关闭弹窗 / 查词浮窗', scope: '全局' },
];

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const SettingsCenter: React.FC = () => {
  const settings = useAppStore((s) => s.settings);
  const words = useAppStore((s) => s.words);
  const progressMap = useAppStore((s) => s.progressMap);
  const dailyStatsMap = useAppStore((s) => s.dailyStatsMap);
  const notesMap = useAppStore((s) => s.notesMap);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const applyPacePreset = useAppStore((s) => s.applyPacePreset);
  const setActiveDeck = useAppStore((s) => s.setActiveDeck);
  const exportUserData = useAppStore((s) => s.exportUserData);
  const importUserData = useAppStore((s) => s.importUserData);
  const exportAnkiDeck = useAppStore((s) => s.exportAnkiDeck);
  const resetAllProgress = useAppStore((s) => s.resetAllProgress);
  const getExamQuotaPlan = useAppStore((s) => s.getExamQuotaPlan);
  const showToast = useAppStore((s) => s.showToast);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);
  const [importMode, setImportMode] = useState<BackupImportMode>('replace');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [ankiScope, setAnkiScope] = useState<AnkiExportScope>('starred');
  const [neuralReady, setNeuralReady] = useState<boolean | null>(null);
  const [auditioningId, setAuditioningId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void audioEngine.checkNeuralStatus().then((ok) => {
      if (!cancelled) setNeuralReady(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuditionEn = async (e: React.MouseEvent, persona: VoicePersonaMeta): Promise<void> => {
    e.stopPropagation();
    setAuditioningId(persona.id);
    try {
      await audioEngine.speakSentence(persona.previewText, {
        voice: persona.id,
        accent: persona.accent === 'uk' ? 'uk' : 'us',
        rate: settings.audioSpeed,
      });
    } finally {
      setAuditioningId((curr) => (curr === persona.id ? null : curr));
    }
  };

  const handleAuditionZh = async (e: React.MouseEvent, persona: VoicePersonaMeta): Promise<void> => {
    e.stopPropagation();
    setAuditioningId(persona.id);
    try {
      // Preview the clicked host's voice directly without changing persisted settings
      audioEngine.setDefaultVoices(settings.voicePersona, persona.id);
      await audioEngine.speakChinese(persona.previewText, settings.audioSpeed);
    } finally {
      const latest = useAppStore.getState().settings;
      audioEngine.setDefaultVoices(latest.voicePersona, latest.zhVoicePersona);
      setAuditioningId((curr) => (curr === persona.id ? null : curr));
    }
  };

  const activeCardCount = useMemo(
    () =>
      Object.values(progressMap).filter((p) => !p.mastered && p.state !== 0 && p.reps > 0).length,
    [progressMap],
  );

  const workload = useMemo(
    () =>
      estimateDailyWorkload(
        Math.max(activeCardCount, settings.dailyNewLimit * 10),
        settings.requestRetention,
        settings.dailyNewLimit,
      ),
    [activeCardCount, settings.requestRetention, settings.dailyNewLimit],
  );

  const quotaPlan = useMemo(() => {
    void progressMap;
    void settings.examDate;
    void settings.dailyNewLimit;
    return getExamQuotaPlan();
  }, [getExamQuotaPlan, progressMap, settings.examDate, settings.dailyNewLimit]);

  const handleExportJson = async (): Promise<void> => {
    const payload = await exportUserData();
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `kaoyanlex-backup-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    showToast(
      `已导出完整备份（${payload.wordProgress.length} 条学习记录 / ${payload.reviewLogs.length} 条日志）`,
      'success',
    );
  };

  const handlePickBackupFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as BackupPayload;
      if (parsed?.version !== 1 || parsed?.appName !== 'KaoYanLex') {
        showToast('备份文件格式不匹配，请选择由研词破晓导出的 JSON 文件', 'error');
        return;
      }
      setPendingBackup(parsed);
      setImportMode('replace');
    } catch {
      showToast('JSON 解析失败，请确认文件未损坏', 'error');
    }
  };

  const handleConfirmImport = async (): Promise<void> => {
    if (!pendingBackup) return;
    try {
      await importUserData(pendingBackup, importMode);
      showToast(
        importMode === 'replace' ? '已完整覆盖恢复备份数据' : '已将备份数据安全合并至本地库',
        'success',
      );
      setPendingBackup(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入失败', 'error');
    }
  };

  const handleExportAnki = (): void => {
    const tsv = exportAnkiDeck(ankiScope);
    const lines = tsv.trim() ? tsv.trim().split('\n').length : 0;
    if (lines === 0) {
      showToast('当前导出范围下暂无词条可导出', 'warning');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `kaoyanlex-anki-${ankiScope}-${stamp}.tsv`,
      tsv,
      'text/tab-separated-values;charset=utf-8',
    );
    showToast(`已导出 ${lines} 条 Anki TSV 词卡`, 'success');
  };

  const handleConfirmReset = async (): Promise<void> => {
    await resetAllProgress();
    setResetOpen(false);
    setResetConfirmText('');
    showToast('已清空所有本地学习记录，重新启程！', 'info');
  };

  const loadLabel =
    workload.loadLevel === 'light'
      ? { text: '轻松舒适', tone: 'emerald' as const }
      : workload.loadLevel === 'balanced'
        ? { text: '黄金平衡', tone: 'sky' as const }
        : { text: '高压警告', tone: 'crimson' as const };

  return (
    <div className="space-y-6">
      {/* 0. Cross-Device Sync & Mobile/Tablet Install */}
      <CloudSyncCard />

      {/* 1. One-Click Pace Presets & Anti-Quit Experience Tuning */}
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-editorial text-lg font-bold text-ink">
              <Sparkles className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
              一键备考节奏预设
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              点击立即联动调整每日上限、微回合词数与默认卡片视图密度
            </p>
          </div>
          <button
            type="button"
            onClick={() => void updateSettings({ onboardingDone: false })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重新打开新手引导
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {PACE_PRESETS.map((preset) => {
            const Icon = preset.icon;
            const isActive =
              (preset.id === 'gentle' && settings.dailyNewLimit <= 12) ||
              (preset.id === 'steady' && settings.dailyNewLimit >= 20 && settings.dailyNewLimit <= 35) ||
              (preset.id === 'sprint' && settings.dailyNewLimit >= 45);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  void applyPacePreset(preset.id);
                  showToast(`已切换为「${preset.name}」备考节奏`, 'success');
                }}
                className="flex flex-col items-start rounded-2xl border p-4 text-left transition-all"
                style={
                  isActive
                    ? {
                        backgroundColor: preset.soft,
                        borderColor: preset.border,
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-default)',
                      }
                }
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: isActive ? 'var(--bg-surface)' : preset.soft,
                      color: preset.color,
                    }}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  {preset.badge && <Badge tone="accent">{preset.badge}</Badge>}
                </div>
                <div className="mt-2.5 font-editorial text-sm font-bold text-ink">
                  {preset.name}
                </div>
                <div className="mt-0.5 font-mono-tech text-[11px] font-semibold" style={{ color: preset.color }}>
                  {preset.meta}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{preset.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Anti-Quit Comfort Controls */}
        <div className="space-y-3 border-t border-edge-subtle pt-4">
          <h3 className="font-editorial text-sm font-bold text-ink">防劝退与体验微调</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl bg-subtle/70 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-ink">卡片背面默认视图</div>
                <div className="text-[11px] text-ink-muted">Zen 清爽聚焦 / Deep 全量展开</div>
              </div>
              <div className="flex gap-1 rounded-lg bg-surface p-1 border border-edge-subtle">
                {(
                  [
                    { id: 'zen', label: '清爽专注' },
                    { id: 'deep', label: '深度学术' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => void updateSettings({ cardDensity: mode.id })}
                    className="rounded-md px-2.5 py-1 text-xs font-semibold transition-all"
                    style={
                      settings.cardDensity === mode.id
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--text-inverse)',
                          }
                        : { color: 'var(--text-muted)' }
                    }
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-subtle/70 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-ink">微回合词数</div>
                <div className="text-[11px] text-ink-muted">长队列切分为小胶囊推进</div>
              </div>
              <div className="flex gap-1">
                {[5, 7, 10].map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => void updateSettings({ microCapsuleSize: size })}
                    className="rounded-lg border px-2.5 py-1 font-mono-tech text-xs font-semibold transition-all"
                    style={
                      settings.microCapsuleSize === size
                        ? {
                            backgroundColor: 'var(--accent-primary-soft)',
                            borderColor: 'var(--accent-primary-border)',
                            color: 'var(--accent-primary)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)',
                          }
                    }
                  >
                    {size}词
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-subtle/70 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-ink">每日微打卡门槛</div>
                <div className="text-[11px] text-ink-muted">达成即点亮今日不断签印章</div>
              </div>
              <div className="flex gap-1">
                {[5, 10].map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => void updateSettings({ microGoalWords: goal })}
                    className="rounded-lg border px-3 py-1 font-mono-tech text-xs font-semibold transition-all"
                    style={
                      settings.microGoalWords === goal
                        ? {
                            backgroundColor: 'var(--accent-emerald-soft)',
                            borderColor: 'var(--accent-emerald-border)',
                            color: 'var(--accent-emerald)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)',
                          }
                    }
                  >
                    {goal}词
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl bg-subtle/70 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-ink">每 7 词自动巩固闭环</div>
                <div className="text-[11px] text-ink-muted">穿插 30 秒快测与轻填巩固新词</div>
              </div>
              <input
                type="checkbox"
                checked={settings.microLoopEnabled}
                onChange={(e) => void updateSettings({ microLoopEnabled: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl bg-subtle/70 px-3.5 py-2.5 md:col-span-2">
              <div>
                <div className="text-xs font-semibold text-ink">成就与微庆祝彩带动效</div>
                <div className="text-[11px] text-ink-muted">完成微打卡、连胜或解锁里程碑时弹出克制的纸屑祝贺（遵循系统减少动态偏好）</div>
              </div>
              <input
                type="checkbox"
                checked={settings.celebrationEffects}
                onChange={(e) => void updateSettings({ celebrationEffects: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
          </div>
        </div>
      </Card>

      {/* 1. Three Editorial Themes */}
      <Card padding="lg" className="space-y-4">
        <div>
          <h2 className="font-editorial text-lg font-bold text-ink">编辑级自习室主题</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            三套零眩光手工配色方案，切换后立即写入本地并同步所有视图与图表
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {THEME_CARDS.map((card) => {
            const Icon = card.icon;
            const active = settings.theme === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => void updateSettings({ theme: card.id })}
                className="group rounded-2xl border p-4 text-left transition-all"
                style={{
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-default)',
                  boxShadow: active ? '0 0 0 2px var(--accent-primary-soft)' : 'none',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                {/* Live miniature preview */}
                <div
                  className="mb-3 rounded-xl border p-3"
                  style={{ backgroundColor: card.bg, borderColor: card.border }}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className="h-2.5 w-14 rounded-full"
                      style={{ backgroundColor: card.ink, opacity: 0.85 }}
                    />
                    <div
                      className="h-3.5 w-8 rounded-full"
                      style={{ backgroundColor: card.accent }}
                    />
                  </div>
                  <div
                    className="mt-2.5 rounded-lg border p-2"
                    style={{ backgroundColor: card.surface, borderColor: card.border }}
                  >
                    <div
                      className="h-2 w-20 rounded-full"
                      style={{ backgroundColor: card.ink, opacity: 0.7 }}
                    />
                    <div
                      className="mt-1.5 h-1.5 w-28 rounded-full"
                      style={{ backgroundColor: card.ink, opacity: 0.25 }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-editorial text-sm font-bold text-ink">
                    <Icon className="h-4 w-4" />
                    {card.name}
                  </span>
                  {active && <Badge tone="accent">使用中</Badge>}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{card.tagline}</p>
              </button>
            );
          })}
        </div>
      </Card>

      {/* 2. FSRS-6 & Study Plan */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card padding="lg" className="space-y-5">
          <div>
            <h2 className="font-editorial text-lg font-bold text-ink">FSRS-6 记忆算法调优</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              目标留存率越高，复习越频繁；推荐维持在 88%–92% 的黄金效益区间
            </p>
          </div>

          <div className="space-y-2.5 rounded-2xl bg-subtle/70 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">目标记忆留存率</span>
              <div className="flex items-center gap-2">
                <Badge tone={loadLabel.tone}>{loadLabel.text}</Badge>
                <span className="font-mono-tech text-lg font-bold" style={{ color: 'var(--accent-primary)' }}>
                  {Math.round(settings.requestRetention * 100)}%
                </span>
              </div>
            </div>

            <input
              type="range"
              min={80}
              max={97}
              step={1}
              value={Math.round(settings.requestRetention * 100)}
              onChange={(e) =>
                void updateSettings({ requestRetention: Number(e.target.value) / 100 })
              }
              className="w-full accent-[var(--accent-primary)] cursor-pointer"
              aria-label="FSRS 目标记忆留存率滑块"
            />
            <div className="flex justify-between font-mono-tech text-[10px] text-ink-muted">
              <span>80% 省力</span>
              <span>90% 推荐</span>
              <span>97% 极限</span>
            </div>

            <p className="pt-1 text-xs leading-relaxed text-ink-secondary">
              按当前节奏预估稳态日均复习量约{' '}
              <strong className="font-mono-tech text-ink">{workload.estimatedDailyReviews}</strong> 词/天
              （已掌握词不计入复习）。
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-ink-secondary">每日新词上限 (5–200)</span>
              <input
                type="number"
                min={5}
                max={200}
                value={settings.dailyNewLimit}
                onChange={(e) => {
                  const val = Math.max(5, Math.min(200, Number(e.target.value) || 30));
                  void updateSettings({ dailyNewLimit: val });
                }}
                className="w-full rounded-xl border border-edge bg-surface px-3 py-2 font-mono-tech text-sm text-ink outline-none focus:border-accent"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-ink-secondary">每日复习上限 (20–500)</span>
              <input
                type="number"
                min={20}
                max={500}
                value={settings.dailyReviewLimit}
                onChange={(e) => {
                  const val = Math.max(20, Math.min(500, Number(e.target.value) || 150));
                  void updateSettings({ dailyReviewLimit: val });
                }}
                className="w-full rounded-xl border border-edge bg-surface px-3 py-2 font-mono-tech text-sm text-ink outline-none focus:border-accent"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-ink-secondary">考研初试目标日期</span>
              <input
                type="date"
                value={settings.examDate}
                onChange={(e) => {
                  if (e.target.value) void updateSettings({ examDate: e.target.value });
                }}
                className="w-full rounded-xl border border-edge bg-surface px-3 py-2 font-mono-tech text-sm text-ink outline-none focus:border-accent"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-ink-secondary">顽固词遗忘阈值</span>
              <input
                type="number"
                min={3}
                max={15}
                value={settings.leechThreshold}
                onChange={(e) => {
                  const val = Math.max(3, Math.min(15, Number(e.target.value) || 6));
                  void updateSettings({ leechThreshold: val });
                }}
                className="w-full rounded-xl border border-edge bg-surface px-3 py-2 font-mono-tech text-sm text-ink outline-none focus:border-accent"
              />
            </label>
          </div>

          <div className="rounded-xl border border-edge-subtle bg-subtle/50 px-3.5 py-2.5 text-xs text-ink-secondary">
            距初试 <strong className="font-mono-tech text-ink">{quotaPlan.daysLeft}</strong> 天 · 预计首轮刷完日期{' '}
            <strong className="font-mono-tech text-ink">{quotaPlan.projectedCompletionDate}</strong>（建议每日新词{' '}
            <strong className="font-mono-tech" style={{ color: 'var(--accent-primary)' }}>
              {quotaPlan.recommendedDailyNew}
            </strong>{' '}
            词）
          </div>

          <label className="block space-y-1.5 text-xs">
            <span className="font-medium text-ink-secondary">当前主力学习词本</span>
            <select
              value={settings.activeDeck}
              onChange={(e) => void setActiveDeck(e.target.value as typeof settings.activeDeck)}
              className="w-full rounded-xl border border-edge bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-accent"
            >
              {DECK_CATALOG.map((deck) => (
                <option key={deck.id} value={deck.id}>
                  {deck.name}
                </option>
              ))}
            </select>
          </label>
        </Card>

        {/* Audio & Pomodoro */}
        <Card padding="lg" className="space-y-5">
          <div>
            <h2 className="font-editorial text-lg font-bold text-ink">语音朗读与专注偏好</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              支持真人在线发音与离线 Web Speech 自动无缝降级
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-subtle/70 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-ink">默认发音口音</div>
                <div className="text-[11px] text-ink-muted">作用于翻卡自动发音与点击查词</div>
              </div>
              <div className="flex gap-1 rounded-lg bg-surface p-1 border border-edge-subtle">
                {(['us', 'uk'] as const).map((acc) => (
                  <button
                    key={acc}
                    type="button"
                    onClick={() => void updateSettings({ accent: acc })}
                    className="rounded-md px-3 py-1 text-xs font-semibold transition-all"
                    style={
                      settings.accent === acc
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--text-inverse)',
                          }
                        : { color: 'var(--text-muted)' }
                    }
                  >
                    {acc === 'us' ? '美音 US' : '英音 UK'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-subtle/70 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-ink">朗读语速</div>
                <div className="text-[11px] text-ink-muted">听力弱项建议从 0.75x 开始</div>
              </div>
              <div className="flex gap-1">
                {[0.75, 1.0, 1.25].map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    onClick={() => void updateSettings({ audioSpeed: speed })}
                    className="rounded-lg border px-2.5 py-1 font-mono-tech text-xs font-semibold transition-all"
                    style={
                      Math.abs(settings.audioSpeed - speed) < 0.05
                        ? {
                            backgroundColor: 'var(--accent-primary-soft)',
                            borderColor: 'var(--accent-primary-border)',
                            color: 'var(--accent-primary)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)',
                          }
                    }
                  >
                    {speed.toFixed(2).replace(/\.00$/, '.0')}x
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl bg-subtle/70 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-ink">出卡自动发音</div>
                <div className="text-[11px] text-ink-muted">切换新词卡时自动朗读英文词头</div>
              </div>
              <input
                type="checkbox"
                checked={settings.autoPronounce}
                onChange={(e) => void updateSettings({ autoPronounce: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl bg-subtle/70 px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-ink">触觉反馈音效</div>
                <div className="text-[11px] text-ink-muted">翻页、答对/答错及番茄钟完成提示音</div>
              </div>
              <input
                type="checkbox"
                checked={settings.soundEffects}
                onChange={(e) => void updateSettings({ soundEffects: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  void audioEngine.speakWord('resilience', {
                    accent: settings.accent,
                    rate: settings.audioSpeed,
                  })
                }
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-edge bg-surface px-3 py-2 text-xs font-medium text-ink-secondary hover:border-edge-strong hover:text-ink"
              >
                <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                试听单词发音
              </button>
              <button
                type="button"
                onClick={() => audioEngine.playEffect('complete', true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-edge bg-surface px-3 py-2 text-xs font-medium text-ink-secondary hover:border-edge-strong hover:text-ink"
              >
                试听完成音效
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-edge-subtle pt-4">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-secondary">番茄专注时长 (分钟)</span>
              <input
                type="number"
                min={5}
                max={90}
                value={settings.pomodoroMinutes}
                onChange={(e) => {
                  const val = Math.max(5, Math.min(90, Number(e.target.value) || 25));
                  void updateSettings({ pomodoroMinutes: val });
                }}
                className="w-full rounded-xl border border-edge bg-surface px-3 py-2 font-mono-tech text-sm text-ink outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-secondary">短休息时长 (分钟)</span>
              <input
                type="number"
                min={1}
                max={30}
                value={settings.breakMinutes}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(30, Number(e.target.value) || 5));
                  void updateSettings({ breakMinutes: val });
                }}
                className="w-full rounded-xl border border-edge bg-surface px-3 py-2 font-mono-tech text-sm text-ink outline-none"
              />
            </label>
          </div>
        </Card>
      </div>

      {/* 2.5. Studio Neural Voice Picker */}
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-editorial text-lg font-bold text-ink">
              <Mic className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
              真人播音员选声台
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              点击卡片立即设为默认主播，点击「试听」即时播放考研英语一风格样音
            </p>
          </div>
          {neuralReady ? (
            <Badge tone="emerald">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--accent-emerald)' }} />
              真人级神经网络播音引擎 · 高保真 MP3 缓存
            </Badge>
          ) : (
            <Badge tone="outline">
              离线词典与系统优选语音
            </Badge>
          )}
        </div>

        {/* English Studio Voices */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-ink">英文主播音色（美音 4 位 · 英音 2 位）</span>
            <span className="text-[11px] text-ink-muted">切换后自动同步默认口音</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {VOICE_PERSONAS.map((persona) => {
              const selected = settings.voicePersona === persona.id;
              const isAuditioning = auditioningId === persona.id;
              const accentBadgeTone = persona.accent === 'uk' ? 'sky' : 'accent';
              return (
                <div
                  key={persona.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    void updateSettings({
                      voicePersona: persona.id as VoicePersonaId,
                      accent: persona.accent === 'uk' ? 'uk' : 'us',
                    });
                    showToast(`已切换英文主播：${persona.name}`, 'success');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void updateSettings({
                        voicePersona: persona.id as VoicePersonaId,
                        accent: persona.accent === 'uk' ? 'uk' : 'us',
                      });
                    }
                  }}
                  className="flex flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer"
                  style={
                    selected
                      ? {
                          backgroundColor: 'var(--accent-primary-soft)',
                          borderColor: 'var(--accent-primary-border)',
                          boxShadow: '0 0 0 1px var(--accent-primary-border)',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-default)',
                        }
                  }
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={accentBadgeTone}>
                          {persona.accent === 'uk' ? '英音 UK' : '美音 US'}
                        </Badge>
                        <Badge tone="outline">{persona.tag}</Badge>
                      </div>
                      {selected && (
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-ink-inverse"
                          style={{ backgroundColor: 'var(--accent-primary)' }}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center gap-1.5 font-editorial text-sm font-bold text-ink">
                      {isAuditioning && (
                        <Volume2
                          className="h-3.5 w-3.5 shrink-0 animate-pulse"
                          style={{ color: 'var(--accent-primary)' }}
                        />
                      )}
                      <span>{persona.name}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {persona.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-edge-subtle pt-2.5">
                    <span className="text-[11px] text-ink-muted">
                      {persona.gender === 'female' ? '女声' : '男声'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => void handleAuditionEn(e, persona)}
                      className="inline-flex items-center gap-1 rounded-lg border border-edge bg-surface px-2.5 py-1 text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent"
                    >
                      {isAuditioning ? (
                        <Volume2 className="h-3 w-3 animate-pulse" style={{ color: 'var(--accent-primary)' }} />
                      ) : (
                        <Play className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
                      )}
                      <span>{isAuditioning ? '播放中' : '试听'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chinese Studio Hosts */}
        <div className="space-y-3 border-t border-edge-subtle pt-4">
          <div className="text-xs font-semibold text-ink">
            中文解说音色（用于「磨耳朵听背电台」双语播报）
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {ZH_VOICE_PERSONAS.map((persona) => {
              const selected = settings.zhVoicePersona === persona.id;
              const isAuditioning = auditioningId === persona.id;
              return (
                <div
                  key={persona.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    void updateSettings({ zhVoicePersona: persona.id as ZhVoicePersonaId });
                    showToast(`已切换中文主播：${persona.name}`, 'success');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void updateSettings({ zhVoicePersona: persona.id as ZhVoicePersonaId });
                    }
                  }}
                  className="flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer"
                  style={
                    selected
                      ? {
                          backgroundColor: 'var(--accent-emerald-soft)',
                          borderColor: 'var(--accent-emerald-border)',
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-default)',
                        }
                  }
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isAuditioning && (
                        <Volume2
                          className="h-3.5 w-3.5 shrink-0 animate-pulse"
                          style={{ color: 'var(--accent-emerald)' }}
                        />
                      )}
                      <span className="font-editorial text-sm font-bold text-ink">
                        {persona.name}
                      </span>
                      <Badge tone="emerald">{persona.tag}</Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      {persona.description}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {selected && (
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-inverse"
                        style={{ backgroundColor: 'var(--accent-emerald)' }}
                      >
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => void handleAuditionZh(e, persona)}
                      className="inline-flex items-center gap-1 rounded-lg border border-edge bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-edge-strong"
                    >
                      {isAuditioning ? (
                        <Volume2 className="h-3 w-3 animate-pulse" style={{ color: 'var(--accent-emerald)' }} />
                      ) : (
                        <Play className="h-3 w-3" style={{ color: 'var(--accent-emerald)' }} />
                      )}
                      <span>{isAuditioning ? '播放中' : '试听'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* 3. Data Sovereignty: Backup / Restore / Anki TSV / Reset */}
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-editorial text-lg font-bold text-ink">
              <Database className="h-5 w-5" style={{ color: 'var(--accent-emerald)' }} />
              数据主权中心（本地 IndexedDB 持久化）
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              零云端强制账号，全部学习历史、笔记与长难句书签均归你本地掌控
            </p>
          </div>
          <Badge tone="emerald">
            <ShieldCheck className="h-3 w-3" />
            100% 离线可用
          </Badge>
        </div>

        {/* Local storage summary */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: '已收核心词', value: words.length.toLocaleString() },
            { label: '有记录词条', value: Object.keys(progressMap).length.toLocaleString() },
            { label: '打卡天数记录', value: Object.keys(dailyStatsMap).length.toLocaleString() },
            { label: '个人笔记数', value: Object.keys(notesMap).length.toLocaleString() },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl bg-subtle/70 px-3.5 py-2.5">
              <div className="text-[11px] text-ink-muted">{stat.label}</div>
              <div className="mt-0.5 font-mono-tech text-lg font-bold text-ink">{stat.value}</div>
            </div>
          ))}
        </div>

        {/* Backup & Anki Actions */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-edge-subtle bg-subtle/40 p-4 space-y-3">
            <div className="text-xs font-semibold text-ink">JSON 完整备份与恢复</div>
            <p className="text-xs text-ink-muted leading-relaxed">
              一键导出包含全部 FSRS 进度、复习日志、每日统计、个人笔记及书签的便携 JSON 文件。
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleExportJson()}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-ink-inverse hover:opacity-90"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <Download className="h-3.5 w-3.5" />
                导出 JSON 备份
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-4 py-2 text-xs font-medium text-ink-secondary hover:border-edge-strong hover:text-ink"
              >
                <Upload className="h-3.5 w-3.5" />
                导入恢复备份
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handlePickBackupFile(e)}
                className="hidden"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-edge-subtle bg-subtle/40 p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <FileSpreadsheet className="h-3.5 w-3.5" style={{ color: 'var(--accent-sky)' }} />
              导出为 Anki TSV 词卡
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              可直接导入 Anki 桌面端或移动端，自动附带音标、释义、熟词僻义提示与个人笔记。
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={ankiScope}
                onChange={(e) => setAnkiScope(e.target.value as AnkiExportScope)}
                aria-label="Anki 导出范围"
                className="rounded-xl border border-edge bg-surface px-3 py-2 text-xs font-medium text-ink outline-none"
              >
                <option value="starred">已收藏星标词</option>
                <option value="leech">顽固词本</option>
                <option value="polysemy">全部熟词僻义</option>
                <option value="studied">所有学过的词</option>
              </select>
              <button
                type="button"
                onClick={handleExportAnki}
                className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-4 py-2 text-xs font-semibold text-ink hover:border-edge-strong"
              >
                <Download className="h-3.5 w-3.5" />
                下载 TSV
              </button>
            </div>
          </div>
        </div>

        {/* Danger Zone */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5"
          style={{
            backgroundColor: 'var(--accent-crimson-soft)',
            borderColor: 'var(--accent-crimson-border)',
          }}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-crimson)' }} />
            <div>
              <div className="text-xs font-bold" style={{ color: 'var(--accent-crimson)' }}>
                重置所有学习进度
              </div>
              <p className="mt-0.5 text-[11px] text-ink-secondary">
                将不可逆地清空本地 FSRS 记录、打卡历史、个人笔记与设置。建议操作前先导出 JSON 备份。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setResetOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
            style={{ backgroundColor: 'var(--accent-crimson)' }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            清空进度
          </button>
        </div>
      </Card>

      {/* 4. Shortcuts & Offline PWA Guide */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card padding="lg" className="space-y-3">
          <h2 className="flex items-center gap-2 font-editorial text-base font-bold text-ink">
            <Keyboard className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            心流快捷键速查
          </h2>
          <div className="divide-y divide-edge-subtle">
            {SHORTCUT_REFERENCE.map((row) => (
              <div key={row.action} className="flex items-center justify-between gap-3 py-2 text-xs">
                <div className="flex items-center gap-1">
                  {row.keys.map((k) => (
                    <Keycap key={k}>{k}</Keycap>
                  ))}
                  <span className="ml-2 text-ink-secondary">{row.action}</span>
                </div>
                <span className="shrink-0 text-[11px] text-ink-muted">{row.scope}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card padding="lg" className="space-y-3">
          <h2 className="flex items-center gap-2 font-editorial text-base font-bold text-ink">
            <Smartphone className="h-4 w-4" style={{ color: 'var(--accent-emerald)' }} />
            离线 PWA 桌面安装指南
          </h2>
          <div className="space-y-2.5 text-xs leading-relaxed text-ink-secondary">
            <div className="rounded-xl bg-subtle/70 p-3">
              <div className="font-semibold text-ink">Chrome / Edge 桌面端</div>
              <p className="mt-1">
                点击地址栏右侧的「安装 研词破晓」图标，即可独立成窗口运行，断网自习室也可秒开 5,600+ 词库。
              </p>
            </div>
            <div className="rounded-xl bg-subtle/70 p-3">
              <div className="font-semibold text-ink">iPad / iPhone Safari</div>
              <p className="mt-1">
                点击底部分享按钮 → 选择「添加到主屏幕」，获得接近原生应用的无干扰背词体验。
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Import Preview Modal */}
      <Modal
        open={Boolean(pendingBackup)}
        onClose={() => setPendingBackup(null)}
        title="确认导入备份文件"
        subtitle={pendingBackup ? `导出时间：${pendingBackup.exportedAt}` : undefined}
      >
        {pendingBackup && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-subtle p-3">
                <div className="text-ink-muted">词条学习记录</div>
                <div className="mt-0.5 font-mono-tech text-lg font-bold text-ink">
                  {pendingBackup.wordProgress.length}
                </div>
              </div>
              <div className="rounded-xl bg-subtle p-3">
                <div className="text-ink-muted">复习历史日志</div>
                <div className="mt-0.5 font-mono-tech text-lg font-bold text-ink">
                  {pendingBackup.reviewLogs.length}
                </div>
              </div>
              <div className="rounded-xl bg-subtle p-3">
                <div className="text-ink-muted">每日打卡统计</div>
                <div className="mt-0.5 font-mono-tech text-lg font-bold text-ink">
                  {pendingBackup.dailyStats.length}
                </div>
              </div>
              <div className="rounded-xl bg-subtle p-3">
                <div className="text-ink-muted">个人笔记 / 书签</div>
                <div className="mt-0.5 font-mono-tech text-lg font-bold text-ink">
                  {(pendingBackup.customNotes?.length ?? 0)} / {(pendingBackup.readingBookmarks?.length ?? 0)}
                </div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold text-ink">选择导入模式</div>
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-edge bg-surface p-3">
                <input
                  type="radio"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="mt-0.5 accent-[var(--accent-primary)]"
                />
                <div>
                  <div className="font-semibold text-ink">完全覆盖恢复（推荐用于换设备）</div>
                  <div className="text-ink-muted">用备份文件内容完全替换当前浏览器中的记录。</div>
                </div>
              </label>
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-edge bg-surface p-3">
                <input
                  type="radio"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                  className="mt-0.5 accent-[var(--accent-primary)]"
                />
                <div>
                  <div className="font-semibold text-ink">智能合并（按更新时间戳保留较新项）</div>
                  <div className="text-ink-muted">保留本地现有进度，仅补充或更新备份中较新的词条。</div>
                </div>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="rounded-xl border border-edge bg-surface px-4 py-2 text-xs font-medium text-ink-secondary hover:text-ink"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmImport()}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-ink-inverse hover:opacity-90"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                确认导入
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Double-confirmed Reset Modal */}
      <Modal
        open={resetOpen}
        onClose={() => {
          setResetOpen(false);
          setResetConfirmText('');
        }}
        title="危险操作：彻底清空学习进度"
        subtitle="此操作无法撤销，请输入 RESET 以确认"
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-ink-secondary">
            所有已背词条的 FSRS 稳定度、打卡连续天数、顽固词标记、个人笔记与长难句书签都会被永久删除。
          </p>
          <input
            type="text"
            value={resetConfirmText}
            onChange={(e) => setResetConfirmText(e.target.value)}
            placeholder="请输入 RESET 确认清空"
            className="w-full rounded-xl border border-edge bg-subtle px-3.5 py-2.5 font-mono-tech text-sm text-ink outline-none focus:border-crimson"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setResetOpen(false);
                setResetConfirmText('');
              }}
              className="rounded-xl border border-edge bg-surface px-4 py-2 text-xs font-medium text-ink-secondary"
            >
              取消
            </button>
            <button
              type="button"
              disabled={resetConfirmText.trim().toUpperCase() !== 'RESET'}
              onClick={() => void handleConfirmReset()}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-white transition-opacity disabled:opacity-40"
              style={{ backgroundColor: 'var(--accent-crimson)' }}
            >
              确认彻底清空
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
