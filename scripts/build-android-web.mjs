import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'dist', 'android-web');
const staticDataDir = path.join(outDir, 'static-data');
const tempEntry = path.join(root, 'dist', '.mobile-engine-entry.ts');

console.log('[build-android-web] 1/4 Building client web bundle...');
execSync('pnpm build:client', { cwd: root, stdio: 'inherit' });

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(staticDataDir, { recursive: true });
fs.cpSync(path.join(root, 'dist', 'client'), outDir, { recursive: true });

// 2. Copy ONLY clean static game seed data (pokedex, world, default presets) — NEVER config/saves/diy/illustrations!
console.log('[build-android-web] 2/4 Copying clean static seed data...');
const manifest = [];
function copyCleanDir(srcRel, skipRegex) {
  const srcAbs = path.join(root, 'data', srcRel);
  if (!fs.existsSync(srcAbs)) return;
  const walk = curAbs => {
    const entries = fs.readdirSync(curAbs, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(curAbs, e.name);
      const relFromData = path.relative(path.join(root, 'data'), full).replace(/\\/g, '/');
      if (skipRegex && skipRegex.test(relFromData)) continue;
      if (e.isDirectory()) {
        walk(full);
      } else if (e.isFile()) {
        const dest = path.join(staticDataDir, relFromData);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(full, dest);
        manifest.push(relFromData);
      }
    }
  };
  walk(srcAbs);
}

copyCleanDir('pokedex', /_csv_cache/);
copyCleanDir('world', null);
copyCleanDir('presets', null);
fs.writeFileSync(path.join(staticDataDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');
console.log(`[build-android-web] Packed ${manifest.length} clean static data files.`);

// 3. Generate mobile engine wrapper entry that hydrates MemFS+IndexedDB BEFORE booting server/index.ts
console.log('[build-android-web] 3/4 Bundling in-process mobile engine (server + @pkmn/sim)...');
const wrapperSource = `
import { Buffer } from 'buffer';
(globalThis as any).Buffer = (globalThis as any).Buffer || Buffer;
(globalThis as any).process = (globalThis as any).process || {
  env: {
    POKEMON_RPG_ROOT: '/',
    POKEMON_RPG_DATA_DIR: '/data',
    POKEMON_RPG_CLIENT_DIR: '/',
    PORT: '3456',
  },
  cwd: () => '/',
  on: () => {},
  exit: () => {},
  nextTick: (cb: () => void) => queueMicrotask(cb),
};
if (!(globalThis as any).process.env) {
  (globalThis as any).process.env = {};
}
(globalThis as any).process.env.POKEMON_RPG_ROOT = '/';
(globalThis as any).process.env.POKEMON_RPG_DATA_DIR = '/data';
(globalThis as any).process.env.POKEMON_RPG_CLIENT_DIR = '/';

import { hydrateMobileFs } from '../mobile/shims/fs';

let started = false;
export async function hydrateAndStartMobileEngine(onStatus?: (msg: string) => void) {
  if (started) return;
  started = true;
  await hydrateMobileFs(onStatus);
  onStatus?.('正在启动回合制战斗引擎与图鉴索引……');
  await import('../server/index');
  onStatus?.('准备完成！');
}
`;
fs.mkdirSync(path.dirname(tempEntry), { recursive: true });
fs.writeFileSync(tempEntry, wrapperSource, 'utf-8');

const shim = name => path.join(root, 'mobile', 'shims', `${name}.ts`);

const mobileShimPlugin = {
  name: 'mobile-node-shims',
  setup(buildApi) {
    // Redirect server's update-checker to Capacitor Android APK updater
    buildApi.onResolve({ filter: /^\.\/update-checker(\.ts)?$/ }, args => {
      if (args.importer.replace(/\\/g, '/').endsWith('/server/index.ts')) {
        return { path: shim('update-checker') };
      }
      return null;
    });
    // Redirect Node built-ins & server-only packages
    const map = {
      'node:fs': shim('fs'),
      fs: shim('fs'),
      'node:path': shim('path'),
      path: shim('path'),
      'node:os': shim('os'),
      os: shim('os'),
      'node:crypto': shim('crypto'),
      crypto: shim('crypto'),
      'node:zlib': shim('zlib'),
      zlib: shim('zlib'),
      'node:vm': shim('vm'),
      vm: shim('vm'),
      'node:http': shim('http'),
      http: shim('http'),
      'node:stream': shim('stream'),
      stream: shim('stream'),
      express: shim('express'),
      cors: shim('cors'),
      'google-auth-library': shim('google-auth-library'),
    };
    buildApi.onResolve({ filter: /.*/ }, args => {
      if (map[args.path]) {
        return { path: map[args.path] };
      }
      return null;
    });
  },
};

try {
  await build({
    entryPoints: [tempEntry],
    outfile: path.join(outDir, 'mobile-engine.js'),
    bundle: true,
    platform: 'browser',
    target: ['es2020'],
    format: 'esm',
    minify: true,
    sourcemap: false,
    define: {
      'process.env.NODE_ENV': '"production"',
      global: 'globalThis',
    },
    plugins: [mobileShimPlugin],
  });
} finally {
  fs.rmSync(tempEntry, { force: true });
}

const engineMb = (fs.statSync(path.join(outDir, 'mobile-engine.js')).size / 1024 / 1024).toFixed(2);
console.log(`[build-android-web] 4/4 Done! dist/android-web/mobile-engine.js (${engineMb} MB)`);
