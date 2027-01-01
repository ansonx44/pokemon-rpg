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
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=30`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) {
      return { ...base, error: `检查 GitHub 更新失败 (HTTP ${res.status})` };
    }
    const rawList = await res.json();
    const releases = (Array.isArray(rawList) ? rawList : [rawList]).filter(
      (r: any) => r && !r.draft && !r.prerelease && r.tag_name,
    );
    if (releases.length === 0) return base;
    releases.sort((a: any, b: any) =>
      compareSemver(
        String(b.tag_name || '').replace(/^v/i, ''),
        String(a.tag_name || '').replace(/^v/i, ''),
      ),
    );
    const rel = releases[0];
    const latestVer = String(rel.tag_name || APP_VERSION).replace(/^v/i, '');
    const hasUpdate = compareSemver(latestVer, APP_VERSION) > 0;
    const intermediate = hasUpdate
      ? releases.filter((r: any) => {
          const v = String(r.tag_name || '').replace(/^v/i, '');
          return compareSemver(v, APP_VERSION) > 0 && compareSemver(v, latestVer) <= 0;
        })
      : [rel];
    let notes = intermediate
      .map((r: any) => {
        const v = String(r.tag_name || '').replace(/^v/i, '');
        const title = String(r.name || `v${v}`).trim();
        const dateStr = r.published_at ? String(r.published_at).slice(0, 10) : '';
        const body = String(r.body || '').trim();
        if (!body) return '';
        return intermediate.length > 1 ? `### 📦 ${title}${dateStr ? ` (${dateStr})` : ''}\n${body}` : body;
      })
      .filter(Boolean)
      .join('\n\n---\n\n');

    if (hasUpdate && (!notes || intermediate.length <= 1)) {
      try {
        const clRes = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/main/CHANGELOG.md`);
        if (clRes.ok) {
          const md = await clRes.text();
          const sections = md.split(/(?=^##\s+\[?v?\d+\.\d+\.\d+)/m);
          const matched: string[] = [];
          for (const sec of sections) {
            const m = sec.match(/^##\s+\[?v?(\d+\.\d+\.\d+)\]?/m);
            if (m && compareSemver(m[1], APP_VERSION) > 0 && compareSemver(m[1], latestVer) <= 0) {
              matched.push(sec.trim());
            }
          }
          if (matched.length > 0) notes = matched.join('\n\n---\n\n');
        }
      } catch {
        // ignore fallback fetch error
      }
    }
    if (hasUpdate && intermediate.length > 1 && notes) {
      notes = `> 💡 **当前版本 v${APP_VERSION} → 最新版 v${latestVer}（共跨越 ${intermediate.length} 个版本更新）**\n\n${notes}`;
    }

    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const apkAsset =
      assets.find((a: any) => /PokemonRPG-.*android.*\.apk$/i.test(a.name)) ||
      assets.find((a: any) => /\.apk$/i.test(a.name));

    return {
      ...base,
      latestVersion: latestVer,
      hasUpdate,
      releaseName:
        hasUpdate && intermediate.length > 1
          ? `${rel.name || `v${latestVer}`}（跨越 ${intermediate.length} 个版本）`
          : rel.name || `v${latestVer}`,
      releaseUrl: rel.html_url || GITHUB_RELEASES_URL,
      publishedAt: rel.published_at || '',
      notes: notes || rel.body || '',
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
