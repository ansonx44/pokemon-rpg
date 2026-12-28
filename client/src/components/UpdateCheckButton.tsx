import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  RefreshCw,
  Download,
  ExternalLink,
  CheckCircle2,
  Sparkles,
  X,
  Zap,
  AlertTriangle,
} from 'lucide-react';
import {
  APP_VERSION,
  GITHUB_RELEASES_URL,
  type UpdateCheckResult,
  type UpdateProgressState,
} from '@shared/version';

interface UpdateCheckButtonProps {
  /** Base update API prefix, e.g. "/api/update" or "/api/arena/update" */
  apiBase: string;
  showToast?: (msg: string) => void;
  compactOnMobile?: boolean;
}

/** Lightweight inline Markdown renderer for GitHub Release notes */
function renderInlineMd(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)]+)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          style={{
            padding: '1px 5px',
            borderRadius: 4,
            background: 'rgba(148,163,184,0.18)',
            fontSize: '0.92em',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: 'var(--accent)', textDecoration: 'underline', wordBreak: 'break-all' }}
        >
          {part}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function ReleaseNotesView({ notes }: { notes: string }) {
  const lines = notes
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(l => l.trimEnd());
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5, lineHeight: 1.6 }}>
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} style={{ height: 3 }} />;
        const heading = line.match(/^#{1,4}\s+(.+)$/);
        if (heading) {
          return (
            <div
              key={i}
              style={{
                fontWeight: 900,
                fontSize: 13,
                color: 'var(--accent)',
                marginTop: i === 0 ? 0 : 6,
                paddingBottom: 2,
                borderBottom: '1px dashed var(--border-color)',
              }}
            >
              {renderInlineMd(heading[1])}
            </div>
          );
        }
        const bullet = line.match(/^[-*]\s+(.+)$/);
        if (bullet) {
          return (
            <div key={i} style={{ display: 'flex', gap: 6, paddingLeft: 4 }}>
              <span style={{ color: 'var(--gold)', flexShrink: 0 }}>•</span>
              <span style={{ color: 'var(--text-primary)' }}>{renderInlineMd(bullet[1])}</span>
            </div>
          );
        }
        return (
          <div key={i} style={{ color: 'var(--text-secondary)' }}>
            {renderInlineMd(line)}
          </div>
        );
      })}
    </div>
  );
}

export const UpdateCheckButton: React.FC<UpdateCheckButtonProps> = ({ apiBase, showToast, compactOnMobile = false }) => {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [progress, setProgress] = useState<UpdateProgressState | null>(null);
  const pollRef = useRef<number | null>(null);

  const isUpdating = Boolean(
    progress &&
      (progress.phase === 'downloading' ||
        progress.phase === 'extracting' ||
        progress.phase === 'applying' ||
        progress.phase === 'restarting'),
  );

  const stopPolling = () => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => () => stopPolling(), []);

  const runCheck = async (silent: boolean) => {
    if (checking) return;
    setChecking(true);
    try {
      const res = await fetch(`${apiBase}/check`);
      const data = (await res.json()) as UpdateCheckResult;
      setResult(data);
      if (!silent) {
        setModalOpen(true);
        if (data.error) {
          showToast?.(data.error);
        } else if (data.hasUpdate) {
          showToast?.(`发现新版本 v${data.latestVersion}！`);
        } else {
          showToast?.(`当前已是最新版本 v${data.currentVersion}`);
        }
      }
    } catch (err: any) {
      if (!silent) {
        showToast?.(`检查更新失败：${err?.message || String(err)}`);
      }
    } finally {
      setChecking(false);
    }
  };

  // Silent background check once on startup
  useEffect(() => {
    const timer = window.setTimeout(() => {
      runCheck(true);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [apiBase]);

  const startAutoUpdate = async () => {
    if (isUpdating) return;
    try {
      const res = await fetch(`${apiBase}/apply`, { method: 'POST' });
      const data = (await res.json()) as { started: boolean; progress: UpdateProgressState };
      setProgress(data.progress);
      if (!data.started) {
        showToast?.(data.progress.error || data.progress.message);
        return;
      }
      stopPolling();
      pollRef.current = window.setInterval(async () => {
        try {
          const pRes = await fetch(`${apiBase}/progress`);
          const pData = (await pRes.json()) as UpdateProgressState;
          setProgress(pData);
          if (pData.phase === 'error' || pData.phase === 'idle') {
            stopPolling();
          }
        } catch {
          // Server likely exited to apply update & restart — keep reassuring restarting UI
          setProgress(prev =>
            prev
              ? {
                  ...prev,
                  phase: 'restarting',
                  percent: 100,
                  message: '正在完成原地文件替换并自动重启至新版，请稍候……',
                }
              : prev,
          );
          stopPolling();
        }
      }, 400);
    } catch (err: any) {
      showToast?.(`启动原地更新失败：${err?.message || String(err)}`);
    }
  };

  const hasUpdate = Boolean(result?.hasUpdate);
  const portalTarget =
    (typeof document !== 'undefined' && (document.querySelector('.app-shell') || document.body)) || null;

  const modalNode =
    modalOpen && result ? (
      <div
        className="modal-backdrop"
        style={{ zIndex: 1400 }}
        onClick={() => {
          if (!isUpdating) setModalOpen(false);
        }}
      >
        <div
          className="modal-panel"
          style={{
            width: 'min(580px, 92vw)',
            maxHeight: '84vh',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <strong style={{ fontSize: 16, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {result.hasUpdate ? (
                <>
                  <Sparkles size={17} color="var(--gold)" /> 发现新版本：{result.releaseName}
                </>
              ) : (
                <>
                  <CheckCircle2 size={17} color="var(--success)" /> 版本更新检查
                </>
              )}
            </strong>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 9px', fontSize: 12 }}
              disabled={isUpdating}
              onClick={() => setModalOpen(false)}
            >
              <X size={14} /> 关闭
            </button>
          </div>

          {/* Version Summary Card */}
          <div
            className="card"
            style={{
              padding: '10px 14px',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 12,
              fontSize: 12.5,
            }}
          >
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>当前本地版本</div>
              <strong style={{ fontSize: 16 }}>v{result.currentVersion}</strong>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>GitHub 最新版本</div>
              <strong style={{ fontSize: 16, color: result.hasUpdate ? 'var(--gold)' : 'var(--success)' }}>
                v{result.latestVersion}
              </strong>
              {result.publishedAt && (
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  发布于 {new Date(result.publishedAt).toLocaleString()}
                </div>
              )}
            </div>
          </div>

          {/* Live In-Place Update Progress Bar */}
          {progress && progress.phase !== 'idle' && (
            <div
              className="card"
              style={{
                padding: 12,
                borderColor: progress.phase === 'error' ? 'var(--danger)' : 'var(--accent)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                <strong style={{ color: progress.phase === 'error' ? 'var(--danger)' : 'var(--accent)' }}>
                  {progress.phase === 'error' ? '⚠️ 更新中断' : `⚡ 正在自动原地更新至 v${progress.targetVersion || result.latestVersion}`}
                </strong>
                {progress.phase !== 'error' && <strong>{progress.percent}%</strong>}
              </div>
              {progress.phase !== 'error' && (
                <div className="mon-stat-bar-track" style={{ height: 10 }}>
                  <div
                    className="mon-stat-bar-fill"
                    style={{
                      width: `${Math.min(100, Math.max(4, progress.percent))}%`,
                      background: progress.phase === 'restarting' ? 'var(--success)' : 'var(--accent)',
                      transition: 'width 0.25s ease',
                    }}
                  />
                </div>
              )}
              <div style={{ fontSize: 12, color: progress.phase === 'error' ? 'var(--danger)' : 'var(--text-secondary)' }}>
                {progress.message}
              </div>
            </div>
          )}

          {/* Status & Formatted Release Notes */}
          {result.error ? (
            <div className="card" style={{ padding: 12, borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 12.5, display: 'flex', gap: 6, alignItems: 'center' }}>
              <AlertTriangle size={15} /> {result.error}
            </div>
          ) : (
            <div
              className="card"
              style={{
                padding: 12,
                borderColor: result.hasUpdate ? 'var(--gold)' : 'var(--success)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ fontWeight: 800, fontSize: 13, color: result.hasUpdate ? 'var(--gold)' : 'var(--success)' }}>
                {result.hasUpdate
                  ? `📋 v${result.latestVersion} 更新内容`
                  : `✅ 当前已是最新版本 v${result.currentVersion}，无需更新`}
              </div>
              {result.notes && (
                <div style={{ maxHeight: 230, overflowY: 'auto', paddingRight: 4 }}>
                  <ReleaseNotesView notes={result.notes} />
                </div>
              )}
            </div>
          )}

          {/* Safety Guarantee */}
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            🛡️ <strong>存档与配置安全保障</strong>：原地自动更新只替换程序核心与静态图鉴数据，不会修改你的 <code>data/config.json</code>、<code>data/saves/</code>、人设档案与云仓数据，更新完毕后将自动重启。
          </div>

          {/* Action Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn"
              style={{ fontSize: 12 }}
              disabled={checking || isUpdating}
              onClick={() => runCheck(false)}
            >
              <RefreshCw size={13} className={checking ? 'spin' : undefined} /> 重新检查
            </button>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn"
                style={{ fontSize: 12 }}
                disabled={isUpdating}
                onClick={() => window.open(result.releaseUrl || GITHUB_RELEASES_URL, '_blank', 'noopener')}
              >
                <ExternalLink size={13} /> Releases 页面
              </button>

              {result.hasUpdate && result.downloadUrl && (
                result.canAutoUpdate ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ fontSize: 12.5, fontWeight: 800 }}
                    disabled={isUpdating}
                    onClick={startAutoUpdate}
                  >
                    <Zap size={14} />{' '}
                    {isUpdating
                      ? '自动更新中…'
                      : `一键原地更新${result.downloadSizeMb > 0 ? ` (${result.isPatchPackage ? '增量 ' : ''}${result.downloadSizeMb} MB)` : ''}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ fontSize: 12 }}
                    title={
                      /\.apk$/i.test(result.downloadAssetName || '')
                        ? '使用手机系统浏览器直接下载最新 APK 并覆盖安装（本地存档自动保留）'
                        : '当前为源码开发模式，请执行 git pull 或点击手动下载打包版'
                    }
                    onClick={() => window.open(result.downloadUrl, '_blank', 'noopener')}
                  >
                    <Download size={13} /> {/\.apk$/i.test(result.downloadAssetName || '') ? '下载新版 APK' : '手动下载新版'}
                    {result.downloadSizeMb > 0 ? ` (${result.downloadSizeMb} MB)` : ''}
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    ) : null;

  return (
    <>
      <button
        type="button"
        className={`btn ${hasUpdate ? 'btn-gold' : ''} ${compactOnMobile ? 'update-btn-compact-mobile' : ''}`}
        style={{
          padding: '5px 9px',
          fontSize: 11.5,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          whiteSpace: 'nowrap',
        }}
        title={`当前版本 v${APP_VERSION} · 点击检查 GitHub 更新`}
        disabled={checking}
        onClick={() => runCheck(false)}
      >
        {hasUpdate ? (
          <>
            <Sparkles size={13} />
            <span className="update-btn-new-full">新版本 v{result?.latestVersion}</span>
            <span className="update-btn-new-short">新v{result?.latestVersion}</span>
          </>
        ) : (
          <>
            <RefreshCw size={12} className={checking ? 'spin' : undefined} />
            <span className="update-btn-idle-text">v{APP_VERSION} · {checking ? '检查中' : '检查更新'}</span>
          </>
        )}
      </button>

      {portalTarget && modalNode ? createPortal(modalNode, portalTarget) : modalNode}
    </>
  );
};
