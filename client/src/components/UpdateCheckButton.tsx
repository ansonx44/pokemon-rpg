import React, { useEffect, useState } from 'react';
import { RefreshCw, Download, ExternalLink, CheckCircle2, Sparkles, X } from 'lucide-react';
import { APP_VERSION, GITHUB_RELEASES_URL, type UpdateCheckResult } from '@shared/version';

interface UpdateCheckButtonProps {
  endpoint: string;
  showToast?: (msg: string) => void;
}

export const UpdateCheckButton: React.FC<UpdateCheckButtonProps> = ({ endpoint, showToast }) => {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const runCheck = async (silent: boolean) => {
    if (checking) return;
    setChecking(true);
    try {
      const res = await fetch(endpoint);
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
        const msg = `检查更新失败：${err?.message || String(err)}`;
        showToast?.(msg);
      }
    } finally {
      setChecking(false);
    }
  };

  // Silent background check once on startup so players see a gentle badge when a new release exists
  useEffect(() => {
    const timer = window.setTimeout(() => {
      runCheck(true);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [endpoint]);

  const hasUpdate = Boolean(result?.hasUpdate);

  return (
    <>
      <button
        type="button"
        className={`btn ${hasUpdate ? 'btn-gold' : ''}`}
        style={{
          padding: '5px 9px',
          fontSize: 11.5,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          whiteSpace: 'nowrap',
        }}
        title={`当前版本 v${APP_VERSION} · 点击检查 GitHub 最新版本`}
        disabled={checking}
        onClick={() => runCheck(false)}
      >
        {hasUpdate ? (
          <>
            <Sparkles size={13} />
            <span>新版本 v{result?.latestVersion}</span>
          </>
        ) : (
          <>
            <RefreshCw size={12} className={checking ? 'spin' : undefined} />
            <span>v{APP_VERSION} · {checking ? '检查中' : '检查更新'}</span>
          </>
        )}
      </button>

      {modalOpen && result && (
        <div className="modal-backdrop" style={{ zIndex: 1200 }} onClick={() => setModalOpen(false)}>
          <div
            className="modal-panel"
            style={{
              width: 'min(560px, 94vw)',
              maxHeight: '85vh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 15.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {result.hasUpdate ? (
                  <>
                    <Sparkles size={16} color="var(--gold)" /> 发现新版本：{result.releaseName}
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} color="var(--success)" /> 版本更新检查
                  </>
                )}
              </strong>
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 9px', fontSize: 12 }}
                onClick={() => setModalOpen(false)}
              >
                <X size={14} /> 关闭
              </button>
            </div>

            <div
              className="card"
              style={{
                padding: 12,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 10,
                fontSize: 12.5,
              }}
            >
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>当前本地版本</div>
                <strong style={{ fontSize: 15 }}>v{result.currentVersion}</strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>GitHub 最新版本</div>
                <strong style={{ fontSize: 15, color: result.hasUpdate ? 'var(--gold)' : 'var(--success)' }}>
                  v{result.latestVersion}
                </strong>
                {result.publishedAt && (
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    发布于 {new Date(result.publishedAt).toLocaleString()}
                  </div>
                )}
              </div>
            </div>

            {result.error ? (
              <div className="card" style={{ padding: 11, borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 12.5 }}>
                ⚠️ {result.error}
              </div>
            ) : result.hasUpdate ? (
              <div className="card" style={{ padding: 12, borderColor: 'var(--gold)', fontSize: 12.5, lineHeight: 1.65 }}>
                <div style={{ fontWeight: 800, marginBottom: 6, color: 'var(--gold)' }}>📋 更新日志：</div>
                <div style={{ whiteSpace: 'pre-wrap', color: 'var(--text-secondary)', maxHeight: 240, overflowY: 'auto' }}>
                  {result.notes || '点击下方按钮查看完整发布说明与安装包。'}
                </div>
              </div>
            ) : (
              <div className="card" style={{ padding: 12, borderColor: 'var(--success)', fontSize: 12.5 }}>
                ✅ 当前已经是最新版本 <strong>v{result.currentVersion}</strong>，无需更新！
                {result.notes && (
                  <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--text-secondary)' }}>{result.notes}</div>
                )}
              </div>
            )}

            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              💡 <strong>无损覆盖更新说明</strong>：下载新版压缩包后，先关闭本程序，将压缩包解压覆盖到原目录即可，不会覆盖你原有的 <code>data/config.json</code>、<code>data/saves/</code> 与 <code>data/pokemon_home.json</code>。
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="btn"
                style={{ fontSize: 12 }}
                disabled={checking}
                onClick={() => runCheck(false)}
              >
                <RefreshCw size={13} /> 重新检查
              </button>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn"
                  style={{ fontSize: 12 }}
                  onClick={() => window.open(result.releaseUrl || GITHUB_RELEASES_URL, '_blank', 'noopener')}
                >
                  <ExternalLink size={13} /> 打开 Releases 页面
                </button>
                {result.downloadUrl && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ fontSize: 12 }}
                    onClick={() => window.open(result.downloadUrl, '_blank', 'noopener')}
                  >
                    <Download size={13} /> 直接下载新版
                    {result.downloadSizeMb > 0 ? ` (${result.downloadSizeMb} MB)` : ''}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
