import React from 'react';
import { BookOpenText, Flame, GitCompareArrows, PenTool, ScanText } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import type { KaoyanLabTab } from '@/types';
import { ConfusableWall } from './ConfusableWall';
import { PassageScanner } from './PassageScanner';
import { PolysemyArena } from './PolysemyArena';
import { SentenceLab } from './SentenceLab';
import { WritingUpgrades } from './WritingUpgrades';

interface LabTabConfig {
  id: KaoyanLabTab;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}

const LAB_TABS: readonly LabTabConfig[] = [
  {
    id: 'polysemy',
    label: '熟词僻义擂台',
    desc: '常见义 vs 真题陷阱义翻转对决',
    icon: Flame,
  },
  {
    id: 'confusable',
    label: '形近易混墙',
    desc: '词根口诀并排辨析 + 随堂快测',
    icon: GitCompareArrows,
  },
  {
    id: 'reading',
    label: '长难句精读工坊',
    desc: '9 色语法切片 + 点击任意词即查',
    icon: BookOpenText,
  },
  {
    id: 'writing',
    label: '写作一档替换',
    desc: '7 大论证功能 · 平淡 → 高分表达',
    icon: PenTool,
  },
  {
    id: 'scanner',
    label: '段落秒析',
    desc: '粘贴真题段落高亮僻义与生词',
    icon: ScanText,
  },
];

export const KaoyanLab: React.FC = () => {
  const activeLabTab = useAppStore((s) => s.activeLabTab);
  const setActiveLabTab = useAppStore((s) => s.setActiveLabTab);
  const polysemyCount = useAppStore((s) => s.polysemyTraps.length);
  const confusableCount = useAppStore((s) => s.confusableGroups.length);
  const readingCount = useAppStore((s) => s.readingSentences.length);
  const writingCount = useAppStore((s) => s.writingUpgrades.length);

  const countLabelMap: Record<KaoyanLabTab, string> = {
    polysemy: String(polysemyCount),
    confusable: String(confusableCount),
    reading: String(readingCount),
    writing: String(writingCount),
    scanner: 'NEW',
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {LAB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeLabTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveLabTab(tab.id)}
              className="flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all"
              style={
                active
                  ? {
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--accent-primary-border)',
                      boxShadow: 'var(--shadow-sm)',
                    }
                  : {
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }
              }
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent-primary-soft)',
                          color: 'var(--accent-primary)',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-muted)',
                        }
                  }
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span
                  className="rounded-full px-2 py-0.5 font-mono-tech text-[11px] font-semibold"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent-primary-soft)',
                          color: 'var(--accent-primary)',
                        }
                      : {
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-muted)',
                        }
                  }
                >
                  {countLabelMap[tab.id]}
                </span>
              </div>
              <div
                className="mt-2.5 font-editorial text-sm font-bold"
                style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}
              >
                {tab.label}
              </div>
              <div className="mt-0.5 text-[11px] text-ink-muted line-clamp-1">
                {tab.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active sub-tab content */}
      <div key={activeLabTab} className="animate-fade-up">
        {activeLabTab === 'polysemy' && <PolysemyArena />}
        {activeLabTab === 'confusable' && <ConfusableWall />}
        {activeLabTab === 'reading' && <SentenceLab />}
        {activeLabTab === 'writing' && <WritingUpgrades />}
        {activeLabTab === 'scanner' && <PassageScanner />}
      </div>
    </div>
  );
};
