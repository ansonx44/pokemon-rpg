import {
  APP_VERSION,
  GITHUB_RELEASES_URL,
  GITHUB_REPO,
  GITHUB_REPO_URL,
  compareSemver,
  type UpdateCheckResult,
} from '../shared/version';

export async function checkGithubUpdate(edition: 'full' | 'arena'): Promise<UpdateCheckResult> {
  const base: UpdateCheckResult = {
    currentVersion: APP_VERSION,
    latestVersion: APP_VERSION,
    hasUpdate: false,
    edition,
    releaseName: `v${APP_VERSION}`,
    releaseUrl: GITHUB_RELEASES_URL,
    publishedAt: '',
    notes: '',
    downloadUrl: '',
    downloadAssetName: '',
    downloadSizeMb: 0,
    repoUrl: GITHUB_REPO_URL,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `pokemon-rpg/${APP_VERSION}`,
      },
      signal: controller.signal,
    });

    if (res.status === 404) {
      return {
        ...base,
        notes: '仓库尚未发布正式 Release，当前运行的即是最新版本。',
      };
    }

    if (!res.ok) {
      return {
        ...base,
        error: `GitHub API 返回状态码 ${res.status}`,
      };
    }

    const data: any = await res.json();
    const rawTag = String(data.tag_name || '').trim();
    const latestVersion = rawTag.replace(/^v/i, '') || APP_VERSION;
    const hasUpdate = compareSemver(latestVersion, APP_VERSION) > 0;

    const assets: any[] = Array.isArray(data.assets) ? data.assets : [];
    const preferRegex = edition === 'arena' ? /arena|对战测试/i : /pokemonrpg|战斗爽|full/i;
    const matchedAsset =
      assets.find(a => typeof a?.name === 'string' && /\.zip$/i.test(a.name) && preferRegex.test(a.name)) ||
      assets.find(a => typeof a?.name === 'string' && /\.zip$/i.test(a.name)) ||
      null;

    return {
      ...base,
      latestVersion,
      hasUpdate,
      releaseName: String(data.name || rawTag || `v${latestVersion}`),
      releaseUrl: String(data.html_url || GITHUB_RELEASES_URL),
      publishedAt: String(data.published_at || ''),
      notes: String(data.body || '').trim(),
      downloadUrl: matchedAsset?.browser_download_url ? String(matchedAsset.browser_download_url) : '',
      downloadAssetName: matchedAsset?.name ? String(matchedAsset.name) : '',
      downloadSizeMb: matchedAsset?.size ? Math.round((Number(matchedAsset.size) / (1024 * 1024)) * 10) / 10 : 0,
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return {
      ...base,
      error: isAbort ? '连接 GitHub 超时（请检查网络或稍后重试）' : `检查更新失败：${err?.message || String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}
