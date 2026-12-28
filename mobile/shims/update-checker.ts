import { registerPlugin } from '@capacitor/core';
import {
  APP_VERSION,
  GITHUB_RELEASES_URL,
  GITHUB_REPO,
  GITHUB_REPO_URL,
  compareSemver,
  type UpdateCheckResult,
  type UpdateProgressState,
} from '../../shared/version';

interface ApkUpdaterNativePlugin {
  downloadAndInstall(opts: { url: string; fileName: string; version: string }): Promise<{ started: boolean; needsPermission?: boolean; message?: string }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (data: { percent: number; downloadedMb: number; totalMb: number; phase?: string; message?: string }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const ApkUpdater = registerPlugin<ApkUpdaterNativePlugin>('ApkUpdater');

function hasNativeApkUpdater(): boolean {
  try {
    const cap = (globalThis as any).Capacitor;
    return Boolean(cap?.isNativePlatform?.() && cap?.getPlatform?.() === 'android');
  } catch {
    return false;
  }
}

let cachedCheck: UpdateCheckResult | null = null;
let progressState: UpdateProgressState = {
  phase: 'idle',
  percent: 0,
  downloadedMb: 0,
  totalMb: 0,
  message: '',
};
let listenerRegistered = false;

export function getUpdateProgress(): UpdateProgressState {
  return { ...progressState };
}

export async function checkGithubUpdate(): Promise<UpdateCheckResult> {
  const canAuto = hasNativeApkUpdater();
  const base: UpdateCheckResult = {
    currentVersion: APP_VERSION,
    latestVersion: APP_VERSION,
    hasUpdate: false,
    edition: 'full',
    canAutoUpdate: canAuto,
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

    const result: UpdateCheckResult = {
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
      canAutoUpdate: canAuto && Boolean(apkAsset?.browser_download_url),
    };
    cachedCheck = result;
    return result;
  } catch (err: any) {
    return { ...base, error: `无法连接 GitHub：${err?.message || String(err)}` };
  }
}

export async function startInPlaceUpdate(): Promise<{ started: boolean; progress: UpdateProgressState }> {
  if (!hasNativeApkUpdater()) {
    progressState = {
      phase: 'error',
      percent: 0,
      downloadedMb: 0,
      totalMb: 0,
      message: '当前非 Android APK 环境，请点击下载按钮手动更新',
      error: '当前非 Android APK 环境',
    };
    return { started: false, progress: getUpdateProgress() };
  }

  const check = cachedCheck || (await checkGithubUpdate());
  if (!check.hasUpdate || !check.downloadUrl) {
    progressState = {
      phase: 'error',
      percent: 0,
      downloadedMb: 0,
      totalMb: 0,
      message: check.error || '未找到可自动拉取的 Android APK 更新包',
      error: check.error || '未找到 APK 资产',
    };
    return { started: false, progress: getUpdateProgress() };
  }

  if (!listenerRegistered) {
    listenerRegistered = true;
    await ApkUpdater.addListener('downloadProgress', data => {
      progressState = {
        phase: (data.phase as UpdateProgressState['phase']) || 'downloading',
        percent: Math.min(100, Math.max(0, Math.round(data.percent || 0))),
        downloadedMb: Number((data.downloadedMb || 0).toFixed(1)),
        totalMb: Number((data.totalMb || check.downloadSizeMb || 0).toFixed(1)),
        targetVersion: check.latestVersion,
        message:
          data.message ||
          `正在拉取新版 APK (${(data.downloadedMb || 0).toFixed(1)} / ${(data.totalMb || check.downloadSizeMb || 0).toFixed(1)} MB)……`,
      };
    });
  }

  progressState = {
    phase: 'downloading',
    percent: 2,
    downloadedMb: 0,
    totalMb: check.downloadSizeMb,
    targetVersion: check.latestVersion,
    message: `正在连接 GitHub 拉取 ${check.downloadAssetName || `v${check.latestVersion} APK`}……`,
  };

  try {
    const res = await ApkUpdater.downloadAndInstall({
      url: check.downloadUrl,
      fileName: check.downloadAssetName || `PokemonRPG-v${check.latestVersion}-android.apk`,
      version: check.latestVersion,
    });
    if (res?.needsPermission) {
      progressState = {
        phase: 'idle',
        percent: 100,
        downloadedMb: check.downloadSizeMb,
        totalMb: check.downloadSizeMb,
        targetVersion: check.latestVersion,
        message: res.message || '请在系统设置中允许本应用安装未知来源应用，然后再次点击安装更新',
      };
    }
    return { started: true, progress: getUpdateProgress() };
  } catch (err: any) {
    progressState = {
      phase: 'error',
      percent: 0,
      downloadedMb: 0,
      totalMb: 0,
      message: `拉取 APK 更新失败：${err?.message || String(err)}`,
      error: err?.message || String(err),
    };
    return { started: false, progress: getUpdateProgress() };
  }
}
