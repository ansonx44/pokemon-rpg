const { app, BrowserWindow, Menu, globalShortcut, nativeImage, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');

let mainWindow = null;
let serverProc = null;
let isApplyingUpdate = false;

function launchDetachedWindowsUpdater(scriptPath) {
  const cleanEnv = { ...process.env, POKEMON_RPG_UPDATER_PS1: scriptPath };
  delete cleanEnv.ELECTRON_RUN_AS_NODE;
  const logPath = path.join(os.tmpdir(), 'pokemon-rpg-last-update.log');
  const ts = new Date().toISOString();
  try {
    fs.writeFileSync(
      logPath,
      `=== Pokemon RPG Auto-Update Handoff ===\r\n[${ts}] [ElectronMain] pid=${process.pid} scriptPath=${scriptPath}\r\n`,
      'utf8',
    );
  } catch {}

  const cmdExe =
    process.env.ComSpec || path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe');
  // Windows PowerShell 5.1 silently exits 0 without executing -File if directly spawned with DETACHED_PROCESS.
  // Launching via cmd.exe /d /c with a pure-ASCII outer-quoted command + native UTF-16 env var avoids both
  // the detached PowerShell bug AND any Unicode / [] / & / quote escaping issues.
  const psCmd =
    '""%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "& ([Environment]::GetEnvironmentVariable(\'POKEMON_RPG_UPDATER_PS1\'))""';

  const helper = spawn(cmdExe, ['/d', '/c', psCmd], {
    cwd: os.tmpdir(),
    env: cleanEnv,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    windowsVerbatimArguments: true,
  });
  helper.unref();
  try {
    fs.appendFileSync(
      logPath,
      `[${new Date().toISOString()}] [ElectronMain] Spawned detached updater launcher PID=${helper.pid}\r\n`,
      'utf8',
    );
  } catch {}
  return helper;
}

function createPokeballIcon() {
  // 32x32 Pokeball SVG data URL icon for Windows taskbar/titlebar
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <circle cx="32" cy="32" r="29" fill="#ffffff" stroke="#111827" stroke-width="5"/>
    <path d="M3 32 A29 29 0 0 1 61 32 Z" fill="#ef4444" stroke="#111827" stroke-width="5"/>
    <line x1="3" y1="32" x2="61" y2="32" stroke="#111827" stroke-width="5"/>
    <circle cx="32" cy="32" r="9" fill="#ffffff" stroke="#111827" stroke-width="5"/>
  </svg>`;
  return nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
}

function resolvePaths() {
  const isPackaged = app.isPackaged;
  const appRoot = isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  const exeDir = path.dirname(app.getPath('exe'));
  // If running from <project>/release/win-unpacked, share <project>/data seamlessly; otherwise portable ./data beside .exe
  const parentWorkspaceData = path.resolve(exeDir, '..', '..', 'data');
  let dataDir;
  if (!isPackaged) {
    dataDir = path.join(appRoot, 'data');
  } else if (fs.existsSync(path.join(parentWorkspaceData, 'pokedex', 'species.json'))) {
    dataDir = parentWorkspaceData;
  } else {
    dataDir = path.join(exeDir, 'data');
  }

  // If packaged and portable data dir beside .exe doesn't exist yet, copy bundled seed data there
  if (isPackaged && !fs.existsSync(path.join(dataDir, 'pokedex', 'species.json'))) {
    const bundledData = path.join(process.resourcesPath, 'data');
    if (fs.existsSync(bundledData)) {
      fs.cpSync(bundledData, dataDir, { recursive: true, force: false });
    }
  }

  const clientDir = isPackaged
    ? path.join(process.resourcesPath, 'dist', 'client')
    : path.join(appRoot, 'dist', 'client');

  const serverBundle = isPackaged
    ? path.join(process.resourcesPath, 'dist', 'server', 'server.mjs')
    : path.join(appRoot, 'dist', 'server', 'server.mjs');

  return { appRoot, dataDir, clientDir, serverBundle, isPackaged };
}

function startEmbeddedServer() {
  return new Promise((resolve, reject) => {
    const { appRoot, dataDir, clientDir, serverBundle, isPackaged } = resolvePaths();
    if (!fs.existsSync(serverBundle)) {
      reject(new Error(`未找到编译后的后端核心文件：${serverBundle}，请先执行 pnpm build:app`));
      return;
    }

    // Spawn Node using Electron's own built-in Node runtime (ELECTRON_RUN_AS_NODE=1)!
    // Zero external Node.js installation needed on any Windows machine!
    const exePath = app.getPath('exe');
    const env = {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PORT: '0',
      POKEMON_RPG_ROOT: appRoot,
      POKEMON_RPG_DATA_DIR: dataDir,
      POKEMON_RPG_CLIENT_DIR: clientDir,
      ...(isPackaged
        ? {
            POKEMON_RPG_EXE_PATH: exePath,
            POKEMON_RPG_INSTALL_DIR: path.dirname(exePath),
            POKEMON_RPG_PARENT_PID: String(process.pid),
          }
        : {}),
    };

    const child = spawn(process.execPath, [serverBundle], {
      cwd: appRoot,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    serverProc = child;

    let resolved = false;
    let errBuf = '';

    child.stdout.on('data', chunk => {
      const text = chunk.toString('utf-8');
      process.stdout.write(`[GameCore] ${text}`);
      const m = text.match(/POKEMON_RPG_READY:(\d+)/);
      if (m && !resolved) {
        resolved = true;
        resolve(Number(m[1]));
      }
      const upd = text.match(/POKEMON_RPG_APPLY_UPDATE:(.+)/);
      if (upd && upd[1] && !isApplyingUpdate) {
        const scriptPath = upd[1].trim();
        if (fs.existsSync(scriptPath)) {
          isApplyingUpdate = true;
          launchDetachedWindowsUpdater(scriptPath);
          setTimeout(() => {
            if (serverProc && !serverProc.killed) {
              serverProc.kill();
              serverProc = null;
            }
            app.quit();
            setTimeout(() => app.exit(0), 1200);
          }, 250);
        }
      }
    });

    child.stderr.on('data', chunk => {
      const text = chunk.toString('utf-8');
      errBuf += text;
      process.stderr.write(`[GameCore ERR] ${text}`);
    });

    child.on('exit', code => {
      if (!resolved) {
        reject(new Error(`内置游戏核心异常退出 (code ${code}): ${errBuf.slice(0, 400)}`));
      }
    });

    setTimeout(() => {
      if (!resolved) reject(new Error('内置游戏核心启动超时 (15s)'));
    }, 15000);
  });
}

async function createMainWindow() {
  Menu.setApplicationMenu(null);

  const port = await startEmbeddedServer();
  const url = `http://127.0.0.1:${port}/`;

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    title: '宝可梦RPG',
    icon: createPokeballIcon(),
    backgroundColor: '#090e1c',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Open external links (e.g. GitHub Releases download) in the user's system browser
  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (/^https?:\/\//i.test(targetUrl)) {
      shell.openExternal(targetUrl);
    }
    return { action: 'deny' };
  });

  // F11 fullscreen, F12 devtools
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') {
      mainWindow.webContents.toggleDevTools();
    } else if (input.type === 'keyDown' && input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  await mainWindow.loadURL(url);
}

app.whenReady().then(async () => {
  try {
    await createMainWindow();
  } catch (err) {
    dialog.showErrorBox('宝可梦RPG 启动失败', String(err && err.message ? err.message : err));
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
    serverProc = null;
  }
  app.quit();
});

app.on('before-quit', () => {
  globalShortcut.unregisterAll();
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
    serverProc = null;
  }
});
