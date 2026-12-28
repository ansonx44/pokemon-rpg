import {
  APP_VERSION,
  GITHUB_RELEASES_URL,
  GITHUB_REPO,
  GITHUB_REPO_URL,
  compareSemver,
  type UpdateCheckResult,
  type UpdateProgressState,
} from '../../shared/version';

const idleProgress: UpdateProgressState = {
  phase: 'idle',
  percent: 0,
  downloadedMb: 0,
  totalMb: 0,
  message: '',
};

export function getUpdateProgress(): UpdateProgressState {
  return { ...idleProgress };
}

/**
 * Checks GitHub Releases for the latest Android APK without requesting the high-risk
 * REQUEST_INSTALL_PACKAGES permission (which triggers Google Play Protect dropper flags).
 * Users tap "下载新版 APK" to download cleanly via Android's system browser.
 */
export async function checkGithubUpdate(): Promise<UpdateCheckResult> {
  const base: UpdateCheckResult = {
    currentVersion: APP_VERSION,
    latestVersion: APP_VERSION,
    hasUpdate: false,
    edition: 'full',
    canAutoUpdate: false,
    isPatchPackage: false,
    releaseName: `v${APP_VERSION}`,
    releaseUrl: GITHUB_RELEASES_URL,
    publishedAt: '',
    notes: '',
    downloadUrl: '',
    downloadAssetName: '',
    downloadSizeMb: 0,
    repoUrl: GITHUB_REPO_URL,
  };

  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) {
      return { ...base, error: `检查 GitHub 更新失败 (HTTP ${res.status})` };
    }
    const rel = (await res.json()) as {
      tag_name?: string;
      name?: string;
      html_url?: string;
      published_at?: string;
      body?: string;
      assets?: { name: string; browser_download_url: string; size: number }[];
    };
    const latestVer = String(rel.tag_name || APP_VERSION).replace(/^v/i, '');
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const apkAsset =
      assets.find(a => /PokemonRPG-.*android.*\.apk$/i.test(a.name)) ||
      assets.find(a => /\.apk$/i.test(a.name));

    return {
      ...base,
      latestVersion: latestVer,
      hasUpdate: compareSemver(latestVer, APP_VERSION) > 0,
      releaseName: rel.name || `v${latestVer}`,
      releaseUrl: rel.html_url || GITHUB_RELEASES_URL,
      publishedAt: rel.published_at || '',
      notes: rel.body || '',
      downloadUrl: apkAsset?.browser_download_url || '',
      downloadAssetName: apkAsset?.name || '',
      downloadSizeMb: apkAsset?.size ? Number((apkAsset.size / 1024 / 1024).toFixed(1)) : 0,
      canAutoUpdate: false,
    };
  } catch (err: any) {
    return { ...base, error: `无法连接 GitHub：${err?.message || String(err)}` };
  }
}

export async function startInPlaceUpdate(): Promise<{ started: boolean; progress: UpdateProgressState }> {
  return {
    started: false,
    progress: {
      ...idleProgress,
      message: '请点击「下载新版 APK」使用手机浏览器直接下载覆盖安装（本地存档自动保留）',
    },
  };
}
