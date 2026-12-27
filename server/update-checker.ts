import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  APP_VERSION,
  GITHUB_RELEASES_URL,
  GITHUB_REPO,
  GITHUB_REPO_URL,
  compareSemver,
  type UpdateCheckResult,
  type UpdateProgressState,
} from '../shared/version';

const execFileAsync = promisify(execFile);

let currentProgress: UpdateProgressState = {
  phase: 'idle',
  percent: 0,
  downloadedMb: 0,
  totalMb: 0,
  message: '',
};

let updateRunning = false;

export function getUpdateProgress(): UpdateProgressState {
  return { ...currentProgress };
}

function canSelfUpdate(): boolean {
  return Boolean(
    process.platform === 'win32' &&
      process.env.POKEMON_RPG_INSTALL_DIR &&
      process.env.POKEMON_RPG_EXE_PATH &&
      fs.existsSync(process.env.POKEMON_RPG_INSTALL_DIR),
  );
}

export async function checkGithubUpdate(edition: 'full' | 'arena'): Promise<UpdateCheckResult> {
  const base: UpdateCheckResult = {
    currentVersion: APP_VERSION,
    latestVersion: APP_VERSION,
    hasUpdate: false,
    edition,
    canAutoUpdate: canSelfUpdate(),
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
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
    // Prefer lightweight incremental patch zip (~5 MB) for instant in-place updates; fall back to full zip
    const patchRegex = edition === 'arena' ? /pokemonarena-patch-.*\.zip$/i : /pokemonrpg-patch-.*\.zip$/i;
    const fullRegex = edition === 'arena' ? /arena|对战测试/i : /pokemonrpg|宝可梦rpg|战斗爽|full/i;

    const patchAsset = assets.find(a => typeof a?.name === 'string' && patchRegex.test(a.name)) || null;
    const fullAsset =
      assets.find(
        a =>
          typeof a?.name === 'string' &&
          /\.zip$/i.test(a.name) &&
          !/patch/i.test(a.name) &&
          fullRegex.test(a.name),
      ) ||
      assets.find(a => typeof a?.name === 'string' && /\.zip$/i.test(a.name)) ||
      null;

    const chosen = patchAsset || fullAsset;

    return {
      ...base,
      latestVersion,
      hasUpdate,
      isPatchPackage: Boolean(patchAsset),
      releaseName: String(data.name || rawTag || `v${latestVersion}`),
      releaseUrl: String(data.html_url || GITHUB_RELEASES_URL),
      publishedAt: String(data.published_at || ''),
      notes: String(data.body || '').trim(),
      downloadUrl: chosen?.browser_download_url ? String(chosen.browser_download_url) : '',
      downloadAssetName: chosen?.name ? String(chosen.name) : '',
      downloadSizeMb: chosen?.size ? Math.round((Number(chosen.size) / (1024 * 1024)) * 10) / 10 : 0,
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

function escapePsSingle(s: string): string {
  return s.replace(/'/g, "''");
}

function buildWindowsUpdaterScript(opts: {
  parentPid: number;
  serverPid: number;
  installDir: string;
  currentExePath: string;
  extractedDir: string;
  isPatch: boolean;
  edition: 'full' | 'arena';
  tempRoot: string;
}): string {
  const preferredExeName = opts.edition === 'arena' ? '宝可梦全图鉴对战测试版.exe' : '宝可梦RPG.exe';
  const legacyExeName = opts.edition === 'arena' ? '' : '宝可梦战斗爽14.5.exe';

  return `$ErrorActionPreference = 'Stop'
$parentPid = ${opts.parentPid}
$serverPid = ${opts.serverPid}
$installDir = '${escapePsSingle(opts.installDir)}'
$currentExe = '${escapePsSingle(opts.currentExePath)}'
$extractedDir = '${escapePsSingle(opts.extractedDir)}'
$tempRoot = '${escapePsSingle(opts.tempRoot)}'
$isPatch = $${opts.isPatch ? 'true' : 'false'}
$preferredExe = Join-Path $installDir '${escapePsSingle(preferredExeName)}'
$legacyExe = '${escapePsSingle(legacyExeName)}'

# 1. Wait for Electron + embedded Node server to exit cleanly (up to 20s)
for ($i = 0; $i -lt 40; $i++) {
  $p1 = Get-Process -Id $parentPid -ErrorAction SilentlyContinue
  $p2 = Get-Process -Id $serverPid -ErrorAction SilentlyContinue
  if (-not $p1 -and -not $p2) { break }
  Start-Sleep -Milliseconds 500
}
Start-Sleep -Milliseconds 600

# 2. Apply extracted files safely WITHOUT touching user's portable ./data folder!
if ($isPatch) {
  $srcRes = Join-Path $extractedDir 'resources'
  if (-not (Test-Path $srcRes)) { $srcRes = $extractedDir }
  $dstRes = Join-Path $installDir 'resources'
  Copy-Item -Path (Join-Path $srcRes '*') -Destination $dstRes -Recurse -Force
} else {
  $items = Get-ChildItem -Path $extractedDir -Force
  foreach ($item in $items) {
    if ($item.Name -ieq 'data') { continue }
    $dest = Join-Path $installDir $item.Name
    Copy-Item -Path $item.FullName -Destination $dest -Recurse -Force
  }
  # Remove renamed old exe if new exe exists
  if ($legacyExe -and (Test-Path $preferredExe)) {
    $oldPath = Join-Path $installDir $legacyExe
    if ((Test-Path $oldPath) -and ($oldPath -ine $preferredExe)) {
      Remove-Item -Path $oldPath -Force -ErrorAction SilentlyContinue
    }
  }
}

# 3. Refresh static seed files in portable ./data (pokedex/world/presets ONLY; never overwrite config.json/saves/home)
$portableData = Join-Path $installDir 'data'
$bundledData = Join-Path $installDir 'resources\\data'
if ((Test-Path $portableData) -and (Test-Path $bundledData)) {
  foreach ($sub in @('pokedex', 'world', 'presets')) {
    $s = Join-Path $bundledData $sub
    $d = Join-Path $portableData $sub
    if (Test-Path $s) {
      Copy-Item -Path $s -Destination $portableData -Recurse -Force
    }
  }
}

# 4. Relaunch updated app!
$launchExe = if (Test-Path $preferredExe) { $preferredExe } else { $currentExe }
Start-Process -FilePath $launchExe -WorkingDirectory $installDir

# 5. Cleanup temp files in background
Start-Sleep -Seconds 2
Remove-Item -Path $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
`;
}

export async function startInPlaceUpdate(edition: 'full' | 'arena'): Promise<{ started: boolean; progress: UpdateProgressState }> {
  if (updateRunning) {
    return { started: true, progress: getUpdateProgress() };
  }
  if (!canSelfUpdate()) {
    currentProgress = {
      phase: 'error',
      percent: 0,
      downloadedMb: 0,
      totalMb: 0,
      message: '当前为源码开发模式，无法原地替换打包文件，请直接执行 git pull 更新。',
      error: '当前为源码开发模式，请通过 git pull 更新。',
    };
    return { started: false, progress: getUpdateProgress() };
  }

  const check = await checkGithubUpdate(edition);
  if (check.error) {
    currentProgress = {
      phase: 'error',
      percent: 0,
      downloadedMb: 0,
      totalMb: 0,
      message: check.error,
      error: check.error,
    };
    return { started: false, progress: getUpdateProgress() };
  }
  if (!check.downloadUrl) {
    currentProgress = {
      phase: 'error',
      percent: 0,
      downloadedMb: 0,
      totalMb: 0,
      message: '未找到可用的更新包资产，请前往 Releases 页面查看。',
      error: '未找到更新包下载链接',
    };
    return { started: false, progress: getUpdateProgress() };
  }

  updateRunning = true;
  currentProgress = {
    phase: 'downloading',
    percent: 2,
    downloadedMb: 0,
    totalMb: check.downloadSizeMb,
    targetVersion: check.latestVersion,
    message: `正在连接 GitHub 下载 ${check.isPatchPackage ? '增量热更包' : '更新包'} (${check.downloadAssetName})……`,
  };

  void (async () => {
    const tempRoot = path.join(os.tmpdir(), `pokemon-rpg-upd-${Date.now()}`);
    const zipPath = path.join(tempRoot, 'update.zip');
    const extractedDir = path.join(tempRoot, 'extracted');
    try {
      fs.mkdirSync(tempRoot, { recursive: true });

      const res = await fetch(check.downloadUrl, {
        headers: { 'User-Agent': `pokemon-rpg/${APP_VERSION}` },
        redirect: 'follow',
      });
      if (!res.ok || !res.body) {
        throw new Error(`下载更新包失败（HTTP ${res.status}）`);
      }

      const contentLen = Number(res.headers.get('content-length') || 0);
      const totalBytes = contentLen > 0 ? contentLen : Math.round(check.downloadSizeMb * 1024 * 1024);
      const totalMb = totalBytes > 0 ? Math.round((totalBytes / (1024 * 1024)) * 10) / 10 : check.downloadSizeMb;

      const ws = fs.createWriteStream(zipPath);
      const reader = res.body.getReader();
      let downloaded = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          downloaded += value.byteLength;
          if (!ws.write(Buffer.from(value))) {
            await new Promise<void>(resolve => ws.once('drain', resolve));
          }
          const dlMb = Math.round((downloaded / (1024 * 1024)) * 10) / 10;
          const pct = totalBytes > 0 ? Math.min(80, Math.max(3, Math.round((downloaded / totalBytes) * 80))) : 40;
          currentProgress = {
            phase: 'downloading',
            percent: pct,
            downloadedMb: dlMb,
            totalMb,
            targetVersion: check.latestVersion,
            message: `正在下载 v${check.latestVersion} ${check.isPatchPackage ? '增量补丁' : '更新包'}：${dlMb} / ${totalMb || '?'} MB`,
          };
        }
      }
      await new Promise<void>((resolve, reject) => {
        ws.on('finish', resolve);
        ws.on('error', reject);
        ws.end();
      });

      // Extract & verify integrity
      currentProgress = {
        phase: 'extracting',
        percent: 86,
        downloadedMb: totalMb,
        totalMb,
        targetVersion: check.latestVersion,
        message: '下载完成，正在解压并校验更新文件完整性……',
      };
      fs.mkdirSync(extractedDir, { recursive: true });
      await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          `Expand-Archive -LiteralPath '${escapePsSingle(zipPath)}' -DestinationPath '${escapePsSingle(extractedDir)}' -Force`,
        ],
        { timeout: 120000 },
      );

      // Integrity check: ensure expected server bundle exists inside extracted package
      const expectedBundleRel =
        edition === 'arena'
          ? path.join('resources', 'dist-arena', 'server', 'arena-server.mjs')
          : path.join('resources', 'dist', 'server', 'server.mjs');
      const altBundleRel =
        edition === 'arena'
          ? path.join('dist-arena', 'server', 'arena-server.mjs')
          : path.join('dist', 'server', 'server.mjs');
      if (!fs.existsSync(path.join(extractedDir, expectedBundleRel)) && !fs.existsSync(path.join(extractedDir, altBundleRel))) {
        throw new Error('更新包校验失败：缺少核心程序文件，已中止替换以确保当前版本不受损。');
      }

      // Generate handoff updater script and signal Electron main process
      currentProgress = {
        phase: 'applying',
        percent: 96,
        downloadedMb: totalMb,
        totalMb,
        targetVersion: check.latestVersion,
        message: '校验通过！正在准备覆盖更新并自动重启程序……',
      };

      const scriptPath = path.join(tempRoot, 'apply-update.ps1');
      const scriptContent = buildWindowsUpdaterScript({
        parentPid: Number(process.env.POKEMON_RPG_PARENT_PID || 0),
        serverPid: process.pid,
        installDir: process.env.POKEMON_RPG_INSTALL_DIR!,
        currentExePath: process.env.POKEMON_RPG_EXE_PATH!,
        extractedDir,
        isPatch: check.isPatchPackage,
        edition,
        tempRoot,
      });
      fs.writeFileSync(scriptPath, '\uFEFF' + scriptContent, 'utf-8');

      currentProgress = {
        phase: 'restarting',
        percent: 100,
        downloadedMb: totalMb,
        totalMb,
        targetVersion: check.latestVersion,
        message: `即将自动关闭并重启至最新版 v${check.latestVersion}，请稍候 2 秒……`,
      };

      // Give frontend 900ms to read the final 100% progress state before Electron exits and launches the updater
      setTimeout(() => {
        console.log(`POKEMON_RPG_APPLY_UPDATE:${scriptPath}`);
      }, 900);
    } catch (err: any) {
      updateRunning = false;
      currentProgress = {
        phase: 'error',
        percent: 0,
        downloadedMb: 0,
        totalMb: 0,
        targetVersion: check.latestVersion,
        message: `自动更新失败：${err?.message || String(err)}`,
        error: err?.message || String(err),
      };
      try {
        fs.rmSync(tempRoot, { recursive: true, force: true });
      } catch {}
    }
  })();

  return { started: true, progress: getUpdateProgress() };
}
