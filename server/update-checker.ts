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

async function extractCrossVersionChangelogFallback(
  currentVer: string,
  latestVer: string,
  signal: AbortSignal,
): Promise<string> {
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/main/CHANGELOG.md`, {
      signal,
    });
    if (!res.ok) return '';
    const md = await res.text();
    const sections = md.split(/(?=^##\s+\[?v?\d+\.\d+\.\d+)/m);
    const matched: string[] = [];
    for (const sec of sections) {
      const m = sec.match(/^##\s+\[?v?(\d+\.\d+\.\d+)\]?/m);
      if (!m) continue;
      const v = m[1];
      if (compareSemver(v, currentVer) > 0 && compareSemver(v, latestVer) <= 0) {
        matched.push(sec.trim());
      }
    }
    return matched.join('\n\n---\n\n');
  } catch {
    return '';
  }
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
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=30`, {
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

    const listRaw: any = await res.json();
    const releases: any[] = (Array.isArray(listRaw) ? listRaw : [listRaw]).filter(
      r => r && !r.draft && !r.prerelease && r.tag_name,
    );
    if (releases.length === 0) {
      return {
        ...base,
        notes: '仓库尚未发布正式 Release，当前运行的即是最新版本。',
      };
    }

    releases.sort((a, b) =>
      compareSemver(
        String(b.tag_name || '').replace(/^v/i, ''),
        String(a.tag_name || '').replace(/^v/i, ''),
      ),
    );
    const data = releases[0];
    const rawTag = String(data.tag_name || '').trim();
    const latestVersion = rawTag.replace(/^v/i, '') || APP_VERSION;
    const hasUpdate = compareSemver(latestVersion, APP_VERSION) > 0;

    const intermediate = hasUpdate
      ? releases.filter(r => {
          const v = String(r.tag_name || '').replace(/^v/i, '');
          return compareSemver(v, APP_VERSION) > 0 && compareSemver(v, latestVersion) <= 0;
        })
      : [data];

    let aggregatedNotes = intermediate
      .map(r => {
        const v = String(r.tag_name || '').replace(/^v/i, '');
        const title = String(r.name || `v${v}`).trim();
        const dateStr = r.published_at ? String(r.published_at).slice(0, 10) : '';
        const body = String(r.body || '').trim();
        if (!body) return '';
        return intermediate.length > 1
          ? `### 📦 ${title}${dateStr ? ` (${dateStr})` : ''}\n${body}`
          : body;
      })
      .filter(Boolean)
      .join('\n\n---\n\n');

    if (hasUpdate && (!aggregatedNotes || intermediate.length <= 1)) {
      const changelogSlice = await extractCrossVersionChangelogFallback(
        APP_VERSION,
        latestVersion,
        controller.signal,
      );
      if (changelogSlice && changelogSlice.length > aggregatedNotes.length) {
        aggregatedNotes = changelogSlice;
      }
    }

    if (hasUpdate && intermediate.length > 1 && aggregatedNotes) {
      aggregatedNotes = `> 💡 **当前版本 v${APP_VERSION} → 最新版 v${latestVersion}（共跨越 ${intermediate.length} 个版本更新）**\n\n${aggregatedNotes}`;
    }

    const assets: any[] = Array.isArray(data.assets) ? data.assets : [];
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
      releaseName:
        hasUpdate && intermediate.length > 1
          ? `${String(data.name || rawTag || `v${latestVersion}`)}（跨越 ${intermediate.length} 个版本）`
          : String(data.name || rawTag || `v${latestVersion}`),
      releaseUrl: String(data.html_url || GITHUB_RELEASES_URL),
      publishedAt: String(data.published_at || ''),
      notes: aggregatedNotes || String(data.body || '').trim(),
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

export function buildWindowsUpdaterScript(opts: {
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

  return `$ErrorActionPreference = 'Continue'
$parentPid = ${opts.parentPid}
$serverPid = ${opts.serverPid}
$installDir = '${escapePsSingle(opts.installDir)}'
$currentExe = '${escapePsSingle(opts.currentExePath)}'
$extractedDir = '${escapePsSingle(opts.extractedDir)}'
$tempRoot = '${escapePsSingle(opts.tempRoot)}'
$isPatch = $${opts.isPatch ? 'true' : 'false'}
$preferredExe = [System.IO.Path]::Combine($installDir, '${escapePsSingle(preferredExeName)}')
$legacyExe = '${escapePsSingle(legacyExeName)}'
$logPath = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), 'pokemon-rpg-last-update.log')

function Write-UpdLog([string]$msg) {
  try {
    $ts = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss.fff')
    [System.IO.File]::AppendAllText($logPath, "[$ts] $msg\`r\`n", [System.Text.Encoding]::UTF8)
  } catch {}
}

try {
  [System.IO.File]::AppendAllText($logPath, "=== Pokemon RPG Updater PowerShell Started (PID=$PID) ===\`r\`n", [System.Text.Encoding]::UTF8)
} catch {}

Write-UpdLog "installDir=$installDir | currentExe=$currentExe | isPatch=$isPatch | parentPid=$parentPid | serverPid=$serverPid"

# Helper: robust recursive file copy via .NET System.IO (immune to [] wildcard bugs & retries transient file locks)
function Copy-DirWithRetry([string]$srcDir, [string]$dstDir, [string[]]$skipTopNames = @()) {
  if (-not [System.IO.Directory]::Exists($srcDir)) {
    Write-UpdLog "Skip missing srcDir: $srcDir"
    return
  }
  [System.IO.Directory]::CreateDirectory($dstDir) | Out-Null

  foreach ($file in [System.IO.Directory]::GetFiles($srcDir)) {
    $name = [System.IO.Path]::GetFileName($file)
    if ($skipTopNames -contains $name) { continue }
    $targetFile = [System.IO.Path]::Combine($dstDir, $name)
    $copied = $false
    for ($try = 1; $try -le 10; $try++) {
      try {
        [System.IO.File]::Copy($file, $targetFile, $true)
        $copied = $true
        break
      } catch {
        if ($try -eq 10) {
          Write-UpdLog "ERROR copying file '$file' -> '$targetFile': $($_.Exception.Message)"
        } else {
          Start-Sleep -Milliseconds 350
        }
      }
    }
  }

  foreach ($sub in [System.IO.Directory]::GetDirectories($srcDir)) {
    $name = [System.IO.Path]::GetFileName($sub)
    if ($skipTopNames -contains $name) { continue }
    $targetSub = [System.IO.Path]::Combine($dstDir, $name)
    Copy-DirWithRetry -srcDir $sub -dstDir $targetSub
  }
}

# 1. Wait for Electron main, GPU, renderer, utility & embedded Node server processes inside $installDir to exit cleanly
$normInstall = $installDir.TrimEnd('\\') + '\\'
for ($i = 0; $i -lt 36; $i++) {
  $alive = @()
  if ($parentPid -gt 0) {
    $p1 = Get-Process -Id $parentPid -ErrorAction SilentlyContinue
    if ($p1) { $alive += $p1 }
  }
  if ($serverPid -gt 0) {
    $p2 = Get-Process -Id $serverPid -ErrorAction SilentlyContinue
    if ($p2) { $alive += $p2 }
  }
  # Also detect lingering Electron renderer/GPU helper processes running from $installDir
  try {
    $sameDirProcs = Get-Process -ErrorAction SilentlyContinue | Where-Object {
      try { $_.Path -and $_.Path.StartsWith($normInstall, [System.StringComparison]::OrdinalIgnoreCase) } catch { $false }
    }
    if ($sameDirProcs) { $alive += $sameDirProcs }
  } catch {}

  if ($alive.Count -eq 0) {
    Write-UpdLog "All old processes exited cleanly at tick $i."
    break
  }
  # After 7 seconds, force-stop any stuck child process holding locks
  if ($i -ge 14) {
    foreach ($proc in $alive) {
      try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {}
    }
  }
  Start-Sleep -Milliseconds 500
}
Start-Sleep -Milliseconds 600

# 2. Apply extracted files safely WITHOUT touching user's portable ./data folder (wrapped so relaunch ALWAYS runs!)
try {
  if ($isPatch) {
    $srcRes = [System.IO.Path]::Combine($extractedDir, 'resources')
    if (-not [System.IO.Directory]::Exists($srcRes)) { $srcRes = $extractedDir }
    $dstRes = [System.IO.Path]::Combine($installDir, 'resources')
    Write-UpdLog "Applying patch from '$srcRes' -> '$dstRes'"
    Copy-DirWithRetry -srcDir $srcRes -dstDir $dstRes
  } else {
    Write-UpdLog "Applying full update from '$extractedDir' -> '$installDir'"
    Copy-DirWithRetry -srcDir $extractedDir -dstDir $installDir -skipTopNames @('data', 'arena-data')
    if ($legacyExe -and [System.IO.File]::Exists($preferredExe)) {
      $oldPath = [System.IO.Path]::Combine($installDir, $legacyExe)
      if ([System.IO.File]::Exists($oldPath) -and ($oldPath -ine $preferredExe)) {
        try { [System.IO.File]::Delete($oldPath) } catch {}
      }
    }
  }

  # 3. Refresh static seed files in portable ./data (pokedex/world/presets ONLY; never overwrite config.json/saves/home)
  $portableData = [System.IO.Path]::Combine($installDir, 'data')
  $bundledData = [System.IO.Path]::Combine($installDir, 'resources', 'data')
  if ([System.IO.Directory]::Exists($portableData) -and [System.IO.Directory]::Exists($bundledData)) {
    foreach ($sub in @('pokedex', 'world', 'presets')) {
      $s = [System.IO.Path]::Combine($bundledData, $sub)
      $d = [System.IO.Path]::Combine($portableData, $sub)
      if ([System.IO.Directory]::Exists($s)) {
        Copy-DirWithRetry -srcDir $s -dstDir $d
      }
    }
  }
  Write-UpdLog "File replacement finished."
} catch {
  Write-UpdLog "ERROR during file apply: $($_.Exception.Message)"
}

# 4. Relaunch updated app with triple fallback so it ALWAYS reopens cleanly in foreground!
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue

$launchExe = $null
if ([System.IO.File]::Exists($preferredExe)) {
  $launchExe = $preferredExe
} elseif ([System.IO.File]::Exists($currentExe)) {
  $launchExe = $currentExe
} else {
  try {
    $fallbackExe = [System.IO.Directory]::GetFiles($installDir, '*.exe') | Select-Object -First 1
    if ($fallbackExe) { $launchExe = $fallbackExe }
  } catch {}
}

Write-UpdLog "Launching updated exe: $launchExe"
$launched = $false

if ($launchExe) {
  # Attempt 1: Native Win32 ShellExecuteExW via .NET ProcessStartInfo
  # (Immune to PowerShell Start-Process [] wildcard bug AND ANSI codepage issues on Chinese paths!)
  try {
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $launchExe
    $psi.WorkingDirectory = $installDir
    $psi.UseShellExecute = $true
    $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Normal
    $proc = [System.Diagnostics.Process]::Start($psi)
    Start-Sleep -Milliseconds 1200
    if ($proc -and -not $proc.HasExited) {
      $launched = $true
      Write-UpdLog "Attempt 1 (Process.Start ShellExecute) succeeded! PID=$($proc.Id)"
    } else {
      # Electron single-instance or fast launcher might hand off to a sibling process from $installDir
      $aliveNew = Get-Process -ErrorAction SilentlyContinue | Where-Object {
        try { $_.Path -and $_.Path.Equals($launchExe, [System.StringComparison]::OrdinalIgnoreCase) } catch { $false }
      }
      if ($aliveNew) {
        $launched = $true
        Write-UpdLog "Attempt 1 (Process.Start ShellExecute) confirmed running process in installDir!"
      }
    }
  } catch {
    Write-UpdLog "Attempt 1 (Process.Start ShellExecute) failed: $($_.Exception.Message)"
  }

  # Attempt 2: Launch via explorer.exe (completely detached into interactive user desktop session)
  if (-not $launched) {
    try {
      $psi2 = New-Object System.Diagnostics.ProcessStartInfo
      $psi2.FileName = 'explorer.exe'
      $psi2.Arguments = '"' + $launchExe + '"'
      $psi2.UseShellExecute = $false
      [System.Diagnostics.Process]::Start($psi2) | Out-Null
      Start-Sleep -Milliseconds 1500
      $check = Get-Process -ErrorAction SilentlyContinue | Where-Object {
        try { $_.Path -and $_.Path.Equals($launchExe, [System.StringComparison]::OrdinalIgnoreCase) } catch { $false }
      }
      if ($check) {
        $launched = $true
        Write-UpdLog "Attempt 2 (explorer.exe) succeeded!"
      }
    } catch {
      Write-UpdLog "Attempt 2 (explorer.exe) failed: $($_.Exception.Message)"
    }
  }

  # Attempt 3: WScript.Shell COM Run with SW_SHOWNORMAL (1)
  if (-not $launched) {
    try {
      $wsh = New-Object -ComObject WScript.Shell
      $wsh.CurrentDirectory = $installDir
      $wsh.Run('"' + $launchExe + '"', 1, $false) | Out-Null
      $launched = $true
      Write-UpdLog "Attempt 3 (WScript.Shell) invoked."
    } catch {
      Write-UpdLog "Attempt 3 (WScript.Shell) failed: $($_.Exception.Message)"
    }
  }
} else {
  Write-UpdLog "CRITICAL: No launchable exe found in $installDir"
}

# 5. Cleanup temp extracted package in background
Start-Sleep -Seconds 2
try {
  if ([System.IO.Directory]::Exists($tempRoot)) {
    [System.IO.Directory]::Delete($tempRoot, $true)
  }
} catch {}
Write-UpdLog "Updater finished. launched=$launched"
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
