import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Cloud,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  QrCode,
  RefreshCw,
  Smartphone,
  Unlink,
  Wifi,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui/primitives';
import {
  checkLanSyncStatus,
  clearSyncConfig,
  decodePairingCode,
  encodePairingCode,
  loadSyncConfig,
  saveSyncConfig,
  syncWithGitHubGist,
  syncWithLanServer,
  type LanSyncStatus,
  type SyncConfig,
} from '@/engine/cloudSync';
import { useAppStore } from '@/stores/useAppStore';

function formatSyncTime(ts: number | null): string {
  if (!ts) return '尚未同步';
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '刚刚';
  }
}

export const CloudSyncCard: React.FC = () => {
  const exportUserData = useAppStore((s) => s.exportUserData);
  const importUserData = useAppStore((s) => s.importUserData);
  const showToast = useAppStore((s) => s.showToast);

  const [config, setConfig] = useState<SyncConfig>(() => loadSyncConfig());
  const [activeTab, setActiveTab] = useState<'github-gist' | 'lan'>(() =>
    config.provider === 'lan' ? 'lan' : 'github-gist',
  );
  const [syncing, setSyncing] = useState(false);
  const [pairingInput, setPairingInput] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [lanStatus, setLanStatus] = useState<LanSyncStatus | null>(null);

  useEffect(() => {
    let active = true;
    void checkLanSyncStatus().then((status) => {
      if (active) setLanStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const hasGistBinding = Boolean(config.githubToken.trim() && config.gistId.trim());

  useEffect(() => {
    let active = true;
    if (!showQr || !hasGistBinding) {
      setQrDataUrl(null);
      return;
    }
    try {
      const code = encodePairingCode(config.githubToken, config.gistId);
      void QRCode.toDataURL(code, { width: 220, margin: 2 }).then((url) => {
        if (active) setQrDataUrl(url);
      });
    } catch {
      if (active) setQrDataUrl(null);
    }
    return () => {
      active = false;
    };
  }, [showQr, hasGistBinding, config.githubToken, config.gistId]);

  const handlePatchConfig = (patch: Partial<SyncConfig>): void => {
    const next = saveSyncConfig(patch);
    setConfig(next);
  };

  const handleGithubSync = async (): Promise<void> => {
    if (!config.githubToken.trim()) {
      showToast('请先填入 GitHub Token（仅需勾选 gist 权限）', 'warning');
      return;
    }
    setSyncing(true);
    try {
      const result = await syncWithGitHubGist(
        config,
        () => exportUserData(),
        (merged) => importUserData(merged, 'replace'),
      );
      setConfig(loadSyncConfig());
      showToast(
        result.createdRemote
          ? `已创建私有同步云库并上传 ${result.progressCount} 条学习进度`
          : `三端同步成功！已合并 ${result.progressCount} 词 · ${result.dailyStatsCount} 天记录`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'GitHub 同步失败', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleLanSync = async (): Promise<void> => {
    setSyncing(true);
    try {
      const result = await syncWithLanServer(
        () => exportUserData(),
        (merged) => importUserData(merged, 'replace'),
      );
      setConfig(loadSyncConfig());
      setLanStatus({ available: true, hasSnapshot: true, updatedAt: new Date(result.syncedAt).toISOString() });
      showToast(`局域网同步成功！已合并 ${result.progressCount} 词进度`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '局域网同步失败', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyPairingCode = async (): Promise<void> => {
    try {
      const code = encodePairingCode(config.githubToken, config.gistId);
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      showToast('已复制三端配对码，在手机/平板「粘贴配对码」即可一键绑定', 'success');
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '复制配对码失败', 'error');
    }
  };

  const handleApplyPairingCode = async (): Promise<void> => {
    try {
      const { token, gistId } = decodePairingCode(pairingInput);
      const next = saveSyncConfig({
        provider: 'github-gist',
        githubToken: token,
        gistId,
        autoSync: true,
      });
      setConfig(next);
      setPairingInput('');
      showToast('配对成功！正在拉取最新进度…', 'success');
      setSyncing(true);
      const result = await syncWithGitHubGist(
        next,
        () => exportUserData(),
        (merged) => importUserData(merged, 'replace'),
      );
      setConfig(loadSyncConfig());
      showToast(`已完成三端绑定并合并 ${result.progressCount} 词进度`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '配对失败', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const handleUnbind = (): void => {
    clearSyncConfig();
    setConfig(loadSyncConfig());
    setShowQr(false);
    showToast('已解除本机同步绑定（本地学习记录完好保留）', 'info');
  };

  return (
    <Card padding="lg" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-editorial text-lg font-bold text-ink">
            <Cloud className="h-5 w-5" style={{ color: 'var(--accent-sky)' }} />
            三端云同步与手机/平板安装
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            电脑 · 手机 · 平板双向智能合并（不覆盖同一天的学习记录，各自保留主题与播音员）
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={config.provider === 'none' ? 'neutral' : 'emerald'}>
            {config.provider === 'github-gist'
              ? `GitHub 私有云 · ${formatSyncTime(config.lastSyncedAt)}`
              : config.provider === 'lan'
                ? `局域网同步 · ${formatSyncTime(config.lastSyncedAt)}`
                : '仅本机离线'}
          </Badge>
          {config.provider !== 'none' && (
            <button
              type="button"
              onClick={handleUnbind}
              title="解除本机绑定"
              className="inline-flex items-center gap-1 rounded-lg border border-edge bg-surface px-2 py-1 text-[11px] text-ink-muted transition-colors hover:border-edge-strong hover:text-ink"
            >
              <Unlink className="h-3 w-3" />
              解绑
            </button>
          )}
        </div>
      </div>

      {/* Sync Mode Tabs */}
      <div className="inline-flex rounded-xl border border-edge-subtle bg-subtle p-1">
        <button
          type="button"
          onClick={() => setActiveTab('github-gist')}
          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all"
          style={
            activeTab === 'github-gist'
              ? {
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--accent-primary)',
                  boxShadow: 'var(--shadow-xs)',
                }
              : { color: 'var(--text-muted)' }
          }
        >
          <KeyRound className="h-3.5 w-3.5" />
          GitHub 私有云（跨网推荐）
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('lan')}
          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all"
          style={
            activeTab === 'lan'
              ? {
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--accent-emerald)',
                  boxShadow: 'var(--shadow-xs)',
                }
              : { color: 'var(--text-muted)' }
          }
        >
          <Wifi className="h-3.5 w-3.5" />
          局域网免账号（同 Wi-Fi）
        </button>
      </div>

      {activeTab === 'github-gist' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block space-y-1">
              <span className="flex items-center justify-between text-xs font-medium text-ink-secondary">
                <span>GitHub Personal Access Token</span>
                <a
                  href="https://github.com/settings/tokens/new?scopes=gist&description=KaoYanLex%20Sync"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-[11px] hover:underline"
                  style={{ color: 'var(--accent-sky)' }}
                >
                  一键生成（仅勾选 gist）
                  <ExternalLink className="h-3 w-3" />
                </a>
              </span>
              <input
                type="password"
                value={config.githubToken}
                onChange={(e) => handlePatchConfig({ githubToken: e.target.value })}
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                className="w-full rounded-xl border border-edge bg-surface px-3 py-2 font-mono-tech text-xs text-ink outline-none focus:border-edge-strong"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-secondary">
                私有 Gist ID（首次同步留空自动创建）
              </span>
              <input
                type="text"
                value={config.gistId}
                onChange={(e) => handlePatchConfig({ gistId: e.target.value })}
                placeholder="留空自动新建私有 Secret Gist"
                className="w-full rounded-xl border border-edge bg-surface px-3 py-2 font-mono-tech text-xs text-ink outline-none focus:border-edge-strong"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
              <input
                type="checkbox"
                checked={config.autoSync}
                onChange={(e) => handlePatchConfig({ autoSync: e.target.checked })}
                className="h-4 w-4 rounded accent-[var(--accent-primary)]"
              />
              <span>打开应用时自动静默双向同步</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {hasGistBinding && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopyPairingCode()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
                  >
                    {copiedCode ? (
                      <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-emerald)' }} />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    复制配对码
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQr((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-edge-strong hover:text-ink"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    {showQr ? '收起二维码' : '配对二维码'}
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={syncing}
                onClick={() => void handleGithubSync()}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-ink-inverse shadow-xs transition-opacity hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? '同步合并中…' : '立即双向同步'}
              </button>
            </div>
          </div>

          {showQr && qrDataUrl && (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-edge-subtle bg-subtle/60 p-4 sm:flex-row sm:gap-5">
              <img
                src={qrDataUrl}
                alt="三端配对二维码"
                className="h-36 w-36 rounded-xl border border-edge bg-white p-1"
              />
              <div className="space-y-1 text-center text-xs text-ink-secondary sm:text-left">
                <div className="font-editorial text-sm font-bold text-ink">
                  扫码提取三端配对码（仅自己保管）
                </div>
                <p className="leading-relaxed text-ink-muted">
                  用手机/平板系统相机扫一扫即可得到 <code className="font-mono-tech">KYLX1:...</code>{' '}
                  配对码，粘贴到下方输入框即可 3 秒绑定同一份私有云库。
                </p>
                <p className="text-[11px]" style={{ color: 'var(--accent-amber)' }}>
                  安全提示：配对码含你的 gist 权限 Token，请勿截图公开分享给他人。
                </p>
              </div>
            </div>
          )}

          {/* Quick Pairing Code Paste Box for Phone/Tablet */}
          <div className="flex flex-col gap-2 rounded-xl border border-dashed border-edge bg-subtle/50 p-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary shrink-0">
              <Link2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-sky)' }} />
              <span>手机/平板一键配对：</span>
            </div>
            <input
              type="text"
              value={pairingInput}
              onChange={(e) => setPairingInput(e.target.value)}
              placeholder="粘贴电脑端复制的 KYLX1:... 配对码"
              className="flex-1 rounded-lg border border-edge bg-surface px-2.5 py-1.5 font-mono-tech text-xs text-ink outline-none focus:border-edge-strong"
            />
            <button
              type="button"
              disabled={!pairingInput.trim() || syncing}
              onClick={() => void handleApplyPairingCode()}
              className="shrink-0 rounded-lg border border-edge bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-edge-strong disabled:opacity-50"
            >
              一键绑定并同步
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-2xl border border-edge-subtle bg-subtle/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-editorial text-sm font-bold text-ink">同 Wi-Fi 免账号直连同步</span>
              <Badge tone={lanStatus?.available ? 'emerald' : 'neutral'}>
                {lanStatus?.available ? '已连接电脑服务' : '未检测到本地服务'}
              </Badge>
            </div>
            <p className="leading-relaxed text-ink-muted">
              在电脑双击 <code className="rounded bg-surface px-1.5 py-0.5 font-mono-tech">start-lan.bat</code>{' '}
              生成二维码，手机/平板扫码打开即自带 <strong>8 位真人神经网络播音员</strong> + 局域网实时合并进度。
              {lanStatus?.updatedAt && (
                <span className="ml-1 font-mono-tech">
                  （最近快照：{formatSyncTime(Date.parse(lanStatus.updatedAt))}）
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={syncing || !lanStatus?.available}
            onClick={() => void handleLanSync()}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-ink-inverse shadow-xs transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent-emerald)' }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? '同步中…' : '立即局域网同步'}
          </button>
        </div>
      )}

      {/* Mobile & Tablet Install Quick Strip */}
      <div className="grid grid-cols-1 gap-3 border-t border-edge-subtle pt-4 md:grid-cols-3">
        <div className="rounded-xl border border-edge-subtle bg-subtle/50 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Smartphone className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
            iPhone / iPad 安装
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            用 <strong>Safari</strong> 打开云端或局域网地址 → 点底部分享图标 → 「添加到主屏幕」，即可全屏离线使用。
          </p>
        </div>
        <div className="rounded-xl border border-edge-subtle bg-subtle/50 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Smartphone className="h-3.5 w-3.5" style={{ color: 'var(--accent-emerald)' }} />
            安卓手机 / 平板安装
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            用 <strong>Chrome / Edge</strong> 打开 → 右上角菜单 → 「安装应用 / 添加到桌面」，体验媲美原生 App。
          </p>
        </div>
        <div className="rounded-xl border border-edge-subtle bg-subtle/50 p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Cloud className="h-3.5 w-3.5" style={{ color: 'var(--accent-sky)' }} />
            GitHub Pages 云端网址
          </div>
          <p className="mt-1 break-all font-mono-tech text-[11px] text-ink-secondary">
            https://chiyintao.github.io/egeg/
          </p>
          <p className="mt-0.5 text-[10px] text-ink-muted">推送后开启 Pages 即可外网随时访问</p>
        </div>
      </div>
    </Card>
  );
};
