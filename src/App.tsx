import React, { Component, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  BookOpenCheck,
  CalendarClock,
  Cloud,
  FlaskConical,
  Headphones,
  Keyboard,
  LayoutDashboard,
  Leaf,
  ListChecks,
  Menu,
  Moon,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { CelebrationOverlay } from '@/components/ui/CelebrationOverlay';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { OnboardingModal } from '@/components/ui/OnboardingModal';
import { PomodoroWidget } from '@/components/ui/PomodoroWidget';
import { loadSyncConfig, syncWithGitHubGist, syncWithLanServer } from '@/engine/cloudSync';
import { Dashboard } from '@/features/dashboard/Dashboard';
import { DictionaryExplorer } from '@/features/dictionary/DictionaryExplorer';
import { FlashWordList } from '@/features/flashlist/FlashWordList';
import { KaoyanLab } from '@/features/lab/KaoyanLab';
import { ContextQuizBlitz } from '@/features/quiz/ContextQuizBlitz';
import { AudioWalkman } from '@/features/radio/AudioWalkman';
import { SettingsCenter } from '@/features/settings/SettingsCenter';
import { SpellingTrainer } from '@/features/spelling/SpellingTrainer';
import { StudySession } from '@/features/study/StudySession';
import { useAppStore } from '@/stores/useAppStore';
import { DECK_CATALOG, type AppRoute, type AppStore, type AppTheme } from '@/types';

interface NavItemConfig {
  route: AppRoute;
  label: string;
  shortLabel: string;
  subtitle: string;
  group: 'core' | 'kaoyan' | 'system';
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: readonly NavItemConfig[] = [
  {
    route: 'dashboard',
    label: '学习总览',
    shortLabel: '总览',
    subtitle: '今日复习计划、遗忘曲线分布与备考进度全景',
    group: 'core',
    icon: LayoutDashboard,
  },
  {
    route: 'study',
    label: 'FSRS 精背',
    shortLabel: '精背',
    subtitle: '基于 FSRS-6 记忆曲线的主动回忆卡片与四档间隔预览',
    group: 'core',
    icon: BookOpenCheck,
  },
  {
    route: 'spelling',
    label: '听写拼写',
    shortLabel: '拼写',
    subtitle: '听音跟打与盲打默写，强化键盘拼写肌肉记忆',
    group: 'core',
    icon: Keyboard,
  },
  {
    route: 'quiz',
    label: '语境快测',
    shortLabel: '快测',
    subtitle: '真题学术语境四选一闪电战，狙击熟词僻义与形近干扰',
    group: 'core',
    icon: Zap,
  },
  {
    route: 'radio',
    label: '磨耳朵听背',
    shortLabel: '听背',
    subtitle: '英汉双语随身听循环播报，通勤闭眼磨耳朵巩固核心词',
    group: 'core',
    icon: Headphones,
  },
  {
    route: 'flashlist',
    label: '考前刷词',
    shortLabel: '刷词',
    subtitle: '高密度分块列表遮罩速刷与一键斩词筛查',
    group: 'kaoyan',
    icon: ListChecks,
  },
  {
    route: 'lab',
    label: '考研实验室',
    shortLabel: '实验室',
    subtitle: '熟词僻义 · 形近易混 · 长难句解剖 · 写作替换 · 真题扫词',
    group: 'kaoyan',
    icon: FlaskConical,
  },
  {
    route: 'dictionary',
    label: '全量词典',
    shortLabel: '词典',
    subtitle: '考研英语一大纲全量词条即时检索与生词收藏',
    group: 'kaoyan',
    icon: BookMarked,
  },
  {
    route: 'settings',
    label: '设置与备份',
    shortLabel: '设置',
    subtitle: '三套自习室主题、FSRS 参数调优、语音引擎与数据备份',
    group: 'system',
    icon: SlidersHorizontal,
  },
] as const;

const THEME_META: Record<
  AppTheme,
  { label: string; shortLabel: string; metaColor: string; icon: React.ComponentType<{ className?: string }> }
> = {
  paper: {
    label: '暖纸书卷',
    shortLabel: '暖纸',
    metaColor: '#FAF8F4',
    icon: Sun,
  },
  midnight: {
    label: '深夜自习室',
    shortLabel: '深夜',
    metaColor: '#0D1117',
    icon: Moon,
  },
  forest: {
    label: '护眼墨韵',
    shortLabel: '墨韵',
    metaColor: '#EEF3EE',
    icon: Leaf,
  },
};

const THEME_ORDER: readonly AppTheme[] = ['paper', 'midnight', 'forest'] as const;

const MOBILE_PRIMARY_ROUTES: readonly AppRoute[] = ['dashboard', 'study', 'spelling', 'lab'] as const;

function computeDaysUntilExam(examDateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(examDateStr);
  if (!match) return 0;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - todayStart.getTime();
  return Math.max(0, Math.ceil(diffMs / 86_400_000));
}

interface ErrorBoundaryProps {
  routeKey: AppRoute;
  onResetToDashboard: () => void;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || '视图渲染出现意外错误',
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (prevProps.routeKey !== this.props.routeKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  handleRecover = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onResetToDashboard();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-12 max-w-lg rounded-2xl p-8 text-center ky-card-elevated animate-pop-in">
          <div
            className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--accent-crimson-soft)', color: 'var(--accent-crimson)' }}
          >
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="font-editorial text-xl font-semibold text-ink">当前模块渲染异常</h2>
          <p className="mt-2 text-sm text-ink-muted">
            本地学习记录已安全保存在 IndexedDB 中，不会丢失。错误信息：
          </p>
          <p className="mt-3 rounded-lg bg-subtle px-3 py-2 font-mono-tech text-xs text-ink-secondary">
            {this.state.errorMessage}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleRecover}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-ink-inverse transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <RefreshCw className="h-4 w-4" />
              返回学习总览
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function CorpusLoadingSkeleton(): React.ReactElement {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 py-12">
      <div className="w-full max-w-2xl rounded-3xl p-8 ky-card-elevated animate-fade-up">
        <div className="flex items-center gap-4">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="研词破晓" className="h-12 w-12 rounded-xl shadow-sm" />
          <div>
            <h1 className="font-editorial text-2xl font-bold tracking-tight text-ink">
              研词破晓 · KaoYanLex
            </h1>
            <p className="mt-0.5 text-sm text-ink-muted">
              正在载入考研英语一全量核心语料与 FSRS 本地记忆库…
            </p>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="h-24 rounded-2xl ky-skeleton" />
          <div className="h-24 rounded-2xl ky-skeleton" />
          <div className="h-24 rounded-2xl ky-skeleton" />
        </div>
        <div className="mt-4 h-44 rounded-2xl ky-skeleton" />
        <div className="mt-4 flex items-center justify-between text-xs text-ink-muted">
          <span className="font-mono-tech">LOADING CORPUS · INDEXEDDB · FSRS-6</span>
          <span>本地离线优先 · 零广告</span>
        </div>
      </div>
    </div>
  );
}

function ActiveRouteView({ route }: { route: AppRoute }): React.ReactElement {
  switch (route) {
    case 'dashboard':
      return <Dashboard />;
    case 'study':
      return <StudySession />;
    case 'spelling':
      return <SpellingTrainer />;
    case 'quiz':
      return <ContextQuizBlitz />;
    case 'flashlist':
      return <FlashWordList />;
    case 'radio':
      return <AudioWalkman />;
    case 'lab':
      return <KaoyanLab />;
    case 'dictionary':
      return <DictionaryExplorer />;
    case 'settings':
      return <SettingsCenter />;
  }
}

export function App(): React.ReactElement {
  const initialized: boolean = useAppStore((s: AppStore) => s.initialized);
  const isLoading: boolean = useAppStore((s: AppStore) => s.isLoading);
  const loadError: string | null = useAppStore((s: AppStore) => s.loadError);
  const route: AppRoute = useAppStore((s: AppStore) => s.route);
  const settings: AppStore['settings'] = useAppStore((s: AppStore) => s.settings);
  const wordsCount: number = useAppStore((s: AppStore) => s.words.length);
  const toastMessage: AppStore['toastMessage'] = useAppStore((s: AppStore) => s.toastMessage);
  const initializeApp: AppStore['initializeApp'] = useAppStore((s: AppStore) => s.initializeApp);
  const retryInitialize: AppStore['retryInitialize'] = useAppStore((s: AppStore) => s.retryInitialize);
  const navigate: AppStore['navigate'] = useAppStore((s: AppStore) => s.navigate);
  const updateSettings: AppStore['updateSettings'] = useAppStore((s: AppStore) => s.updateSettings);
  const dismissToast: AppStore['dismissToast'] = useAppStore((s: AppStore) => s.dismissToast);
  const getQueueSummary: AppStore['getQueueSummary'] = useAppStore((s: AppStore) => s.getQueueSummary);
  // Subscribe to progressMap & dailyStatsMap so the due badge stays live
  const progressMap: AppStore['progressMap'] = useAppStore((s: AppStore) => s.progressMap);
  const dailyStatsMap: AppStore['dailyStatsMap'] = useAppStore((s: AppStore) => s.dailyStatsMap);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [headerSyncing, setHeaderSyncing] = useState(false);
  const autoSyncAttemptedRef = React.useRef(false);

  // Hydrate static corpus + Dexie IndexedDB once on mount
  useEffect(() => {
    void initializeApp();
  }, [initializeApp]);

  // Gentle silent bidirectional auto-sync once app hydrates (if enabled by user)
  useEffect(() => {
    if (!initialized || autoSyncAttemptedRef.current) return;
    autoSyncAttemptedRef.current = true;
    const cfg = loadSyncConfig();
    if (!cfg.autoSync || cfg.provider === 'none') return;
    if (cfg.provider === 'github-gist' && (!cfg.githubToken || !cfg.gistId)) return;

    const runAutoSync = async (): Promise<void> => {
      setHeaderSyncing(true);
      try {
        const st = useAppStore.getState();
        if (cfg.provider === 'github-gist') {
          await syncWithGitHubGist(cfg, () => st.exportUserData(), (p) => st.importUserData(p, 'replace'));
        } else if (cfg.provider === 'lan') {
          await syncWithLanServer(() => st.exportUserData(), (p) => st.importUserData(p, 'replace'));
        }
      } catch {
        // Silent best-effort on startup so offline launches never nag
      } finally {
        setHeaderSyncing(false);
      }
    };
    void runAutoSync();
  }, [initialized]);

  const handleHeaderSyncClick = async (): Promise<void> => {
    const cfg = loadSyncConfig();
    if (cfg.provider === 'none' || (cfg.provider === 'github-gist' && !cfg.githubToken)) {
      handleNavigate('settings');
      return;
    }
    setHeaderSyncing(true);
    try {
      const st = useAppStore.getState();
      if (cfg.provider === 'github-gist') {
        const res = await syncWithGitHubGist(
          cfg,
          () => st.exportUserData(),
          (p) => st.importUserData(p, 'replace'),
        );
        st.showToast(`三端同步完成（${res.progressCount} 词进度已合并）`, 'success');
      } else {
        const res = await syncWithLanServer(
          () => st.exportUserData(),
          (p) => st.importUserData(p, 'replace'),
        );
        st.showToast(`局域网同步完成（${res.progressCount} 词进度已合并）`, 'success');
      }
    } catch (err) {
      useAppStore.getState().showToast(err instanceof Error ? err.message : '同步失败', 'error');
    } finally {
      setHeaderSyncing(false);
    }
  };

  // Keep HTML data-theme attribute & browser theme-color meta synced
  useEffect(() => {
    const theme = settings.theme;
    document.documentElement.dataset.theme = theme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', THEME_META[theme].metaColor);
    }
  }, [settings.theme]);

  // Auto-dismiss transient toast notifications
  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => {
      dismissToast();
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [toastMessage, dismissToast]);

  const queueSummary = useMemo(
    () => (initialized ? getQueueSummary() : null),
    [initialized, getQueueSummary, progressMap, dailyStatsMap, settings.activeDeck, settings.dailyNewLimit, settings.dailyReviewLimit],
  );

  const currentNav = useMemo(
    () => NAV_ITEMS.find((item) => item.route === route) ?? NAV_ITEMS[0],
    [route],
  );

  const activeDeckMeta = useMemo(
    () => DECK_CATALOG.find((d) => d.id === settings.activeDeck) ?? DECK_CATALOG[0],
    [settings.activeDeck],
  );

  const daysUntilExam = useMemo(
    () => computeDaysUntilExam(settings.examDate),
    [settings.examDate],
  );

  const handleNavigate = (target: AppRoute): void => {
    navigate(target);
    setMobileMenuOpen(false);
  };

  const handleCycleTheme = (): void => {
    const idx = THEME_ORDER.indexOf(settings.theme);
    const nextTheme = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    void updateSettings({ theme: nextTheme });
  };

  if (!initialized && isLoading) {
    return <CorpusLoadingSkeleton />;
  }

  if (!initialized && loadError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-6 py-12">
        <div className="w-full max-w-md rounded-3xl p-8 text-center ky-card-elevated animate-pop-in">
          <div
            className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--accent-crimson-soft)', color: 'var(--accent-crimson)' }}
          >
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="font-editorial text-xl font-bold text-ink">语料库加载受阻</h1>
          <p className="mt-2 text-sm text-ink-muted">{loadError}</p>
          <button
            type="button"
            onClick={() => void retryInitialize()}
            className="mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium text-ink-inverse transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <RefreshCw className="h-4 w-4" />
            重新载入语料
          </button>
        </div>
      </div>
    );
  }

  const pendingStudyCount =
    (queueSummary?.dueCount ?? 0) + (queueSummary?.newRemainingCount ?? 0);

  const renderNavSection = (group: NavItemConfig['group'], heading: string): React.ReactElement => {
    const items = NAV_ITEMS.filter((item) => item.group === group);
    return (
      <div key={group} className="space-y-1">
        <div className="px-3 pb-1 pt-2 text-[11px] font-semibold tracking-widest text-ink-muted uppercase">
          {heading}
        </div>
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = route === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNavigate(item.route)}
              aria-current={isActive ? 'page' : undefined}
              className="group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-all"
              style={
                isActive
                  ? {
                      backgroundColor: 'var(--accent-primary-soft)',
                      color: 'var(--accent-primary)',
                      boxShadow: 'inset 0 0 0 1px var(--accent-primary-border)',
                    }
                  : {
                      color: 'var(--text-secondary)',
                    }
              }
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.route === 'study' && pendingStudyCount > 0 && (
                <span
                  className="rounded-full px-2 py-0.5 font-mono-tech text-[11px] font-semibold"
                  style={{
                    backgroundColor: isActive ? 'var(--accent-primary)' : 'var(--bg-muted)',
                    color: isActive ? 'var(--text-inverse)' : 'var(--text-secondary)',
                  }}
                >
                  {pendingStudyCount > 99 ? '99+' : pendingStudyCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const ActiveThemeIcon = THEME_META[settings.theme].icon;

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      {/* Desktop Editorial Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-edge-subtle bg-surface lg:flex">
        {/* Brand Masthead */}
        <div className="flex items-center gap-3 border-b border-edge-subtle px-5 py-4">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="研词破晓" className="h-9 w-9 shrink-0 rounded-lg shadow-xs" />
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="font-editorial text-lg font-bold tracking-tight text-ink">
                研词破晓
              </span>
              <span
                className="rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold"
                style={{
                  backgroundColor: 'var(--accent-primary-soft)',
                  color: 'var(--accent-primary)',
                }}
              >
                英语一
              </span>
            </div>
            <p className="truncate font-mono-tech text-[11px] text-ink-muted">
              KaoYanLex · FSRS-6
            </p>
          </div>
        </div>

        {/* Exam Countdown Ribbon */}
        <div className="mx-3 mt-3 rounded-xl border border-edge-subtle bg-subtle px-3.5 py-2.5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span className="flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              距考研初试
            </span>
            <span className="font-mono-tech text-[11px]">{settings.examDate}</span>
          </div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono-tech text-xl font-bold text-ink">
              {daysUntilExam}
              <span className="ml-1 font-ui text-xs font-normal text-ink-muted">天</span>
            </span>
            <span className="font-mono-tech text-[11px] text-ink-muted">
              已收 {wordsCount.toLocaleString()} 词
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav aria-label="主导航" className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
          {renderNavSection('core', '每日精进')}
          {renderNavSection('kaoyan', '考研专项')}
          {renderNavSection('system', '工作台')}
        </nav>

        {/* Editorial 3-Theme Switcher */}
        <div className="border-t border-edge-subtle p-3">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-subtle p-1">
            {THEME_ORDER.map((themeKey) => {
              const meta = THEME_META[themeKey];
              const Icon = meta.icon;
              const selected = settings.theme === themeKey;
              return (
                <button
                  key={themeKey}
                  type="button"
                  onClick={() => void updateSettings({ theme: themeKey })}
                  title={meta.label}
                  className="flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-all"
                  style={
                    selected
                      ? {
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--accent-primary)',
                          boxShadow: 'var(--shadow-xs)',
                        }
                      : {
                          color: 'var(--text-muted)',
                        }
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-dvh flex-col lg:pl-64">
        {/* Sticky Editorial Top Header */}
        <header
          className="sticky top-0 z-20 border-b border-edge-subtle backdrop-blur-md"
          style={{ backgroundColor: 'var(--bg-glass)' }}
        >
          <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              {/* Mobile Brand Mark */}
              <img
                src={`${import.meta.env.BASE_URL}icon.svg`}
                alt="研词破晓"
                className="h-7 w-7 shrink-0 rounded-md lg:hidden"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate font-editorial text-base font-bold text-ink sm:text-lg">
                    {currentNav.label}
                  </h1>
                  <button
                    type="button"
                    onClick={() => handleNavigate('settings')}
                    title="点击切换当前词本或设置"
                    className="hidden items-center gap-1 rounded-full border border-edge bg-surface px-2.5 py-0.5 text-xs text-ink-secondary transition-colors hover:border-edge-strong sm:inline-flex"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent-emerald)' }}
                    />
                    <span>{activeDeckMeta.shortName}</span>
                  </button>
                </div>
                <p className="hidden truncate text-xs text-ink-muted md:block">
                  {currentNav.subtitle}
                </p>
              </div>
            </div>

            {/* Right Utility Slot: Quick Command Palette Trigger + Pomodoro Badge + Quick Theme Toggle */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('kaoyanlex:open-palette'))}
                aria-label="随手查词或打开快捷指令 (Ctrl+K)"
                title="随手查词 / 快捷指令 (Ctrl+K)"
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-edge-subtle bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink sm:px-3"
              >
                <Search className="h-4 w-4 shrink-0 text-ink-muted" />
                <span className="hidden whitespace-nowrap sm:inline">随手查词 / 指令</span>
                <span className="hidden md:inline-flex">
                  <span className="ky-kbd">Ctrl+K</span>
                </span>
              </button>
              <PomodoroWidget compact />
              <button
                type="button"
                onClick={() => void handleHeaderSyncClick()}
                disabled={headerSyncing}
                aria-label="三端云同步"
                title="三端云同步（已绑定时一键合并，未绑定打开设置）"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-edge-subtle bg-surface text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink disabled:opacity-60"
              >
                {headerSyncing ? (
                  <RefreshCw className="h-4 w-4 animate-spin" style={{ color: 'var(--accent-sky)' }} />
                ) : (
                  <Cloud className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={handleCycleTheme}
                aria-label={`切换主题，当前：${THEME_META[settings.theme].label}`}
                title={`当前主题：${THEME_META[settings.theme].label}（点击切换）`}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-edge-subtle bg-surface text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink lg:hidden"
              >
                <ActiveThemeIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Active Feature View */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 sm:pt-6 lg:pb-10">
          <AppErrorBoundary
            routeKey={route}
            onResetToDashboard={() => handleNavigate('dashboard')}
          >
            <div key={route} className="animate-fade-up">
              <ActiveRouteView route={route} />
            </div>
          </AppErrorBoundary>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="移动端导航"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-edge-subtle bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-5 px-1 py-1.5">
          {MOBILE_PRIMARY_ROUTES.map((r) => {
            const item = NAV_ITEMS.find((n) => n.route === r)!;
            const Icon = item.icon;
            const isActive = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNavigate(item.route)}
                className="relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition-colors"
                style={{
                  color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                <Icon className="h-5 w-5" />
                <span>{item.shortLabel}</span>
                {item.route === 'study' && pendingStudyCount > 0 && (
                  <span
                    className="absolute right-3 top-0.5 h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition-colors"
            style={{
              color: mobileMenuOpen ? 'var(--accent-primary)' : 'var(--text-muted)',
            }}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            <span>更多</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Drawer Sheet */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/40 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-edge bg-surface p-5 pb-8 shadow-xl animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="font-editorial text-base font-bold text-ink">更多学习模块</div>
                <div className="text-xs text-ink-muted">
                  距考研初试 {daysUntilExam} 天 · 词库 {wordsCount.toLocaleString()} 词
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-subtle"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {NAV_ITEMS.filter((item) => !MOBILE_PRIMARY_ROUTES.includes(item.route)).map((item) => {
                const Icon = item.icon;
                const isActive = route === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleNavigate(item.route)}
                    className="flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left text-sm font-medium"
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--accent-primary-soft)',
                            borderColor: 'var(--accent-primary-border)',
                            color: 'var(--accent-primary)',
                          }
                        : {
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* v2.0 / v2.5 Portaled Onboarding, Command Palette & Milestone Celebration Overlays */}
      {initialized && <OnboardingModal />}
      {initialized && <CommandPalette />}
      {initialized && <CelebrationOverlay />}

      {/* Global Editorial Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg animate-pop-in lg:bottom-6 lg:right-6"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor:
              toastMessage.tone === 'error'
                ? 'var(--accent-crimson-border)'
                : toastMessage.tone === 'success'
                  ? 'var(--accent-emerald-border)'
                  : toastMessage.tone === 'warning'
                    ? 'var(--accent-amber-border)'
                    : 'var(--border-default)',
            color: 'var(--text-primary)',
          }}
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{
              backgroundColor:
                toastMessage.tone === 'error'
                  ? 'var(--accent-crimson)'
                  : toastMessage.tone === 'success'
                    ? 'var(--accent-emerald)'
                    : toastMessage.tone === 'warning'
                      ? 'var(--accent-amber)'
                      : 'var(--accent-primary)',
            }}
          />
          <span className="leading-snug">{toastMessage.text}</span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="关闭提示"
            className="ml-1 rounded p-0.5 text-ink-muted hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
