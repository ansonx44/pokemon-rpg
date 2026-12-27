#!/usr/bin/env node
/**
 * Versioned GitHub release helper:
 *   pnpm release <version> [commit message]
 * Example:
 *   pnpm release 1.0.1 "修复战斗立绘同步与新增小手机优化"
 *
 * Updates package.json + shared/version.ts -> typecheck -> git commit -> git tag vX.Y.Z -> git push origin main vX.Y.Z
 * (Triggering GitHub Actions to build & publish both Windows zip releases automatically!)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rawVer = (process.argv[2] || '').trim().replace(/^v/i, '');
const note = process.argv.slice(3).join(' ').trim();

if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(rawVer)) {
  console.error('用法：pnpm release <版本号> [更新说明]');
  console.error('示例：pnpm release 1.0.1 "新增检查更新与修复已知问题"');
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, '..');
const pkgPath = path.join(root, 'package.json');
const verPath = path.join(root, 'shared', 'version.ts');
const tag = `v${rawVer}`;

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
pkg.version = rawVer;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');

const verContent = fs.readFileSync(verPath, 'utf-8');
const nextVerContent = verContent.replace(
  /export const APP_VERSION = '[^']+';/,
  `export const APP_VERSION = '${rawVer}';`,
);
fs.writeFileSync(verPath, nextVerContent, 'utf-8');

const run = (cmd) => {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd: root, stdio: 'inherit' });
};

run('pnpm typecheck');
run('git add -A');
const msg = note ? `release: ${tag} - ${note}` : `release: ${tag}`;
run(`git commit -m ${JSON.stringify(msg)}`);
run(`git tag -a ${tag} -m ${JSON.stringify(msg)}`);
run(`git push origin main ${tag}`);
console.log(`\n✅ 已推送版本 ${tag} 至 GitHub！GitHub Actions 将自动编译并发布最新绿色安装包到 Releases。`);
