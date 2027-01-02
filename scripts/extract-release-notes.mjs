#!/usr/bin/env node
/**
 * Extract structured Chinese release notes for a given git tag (e.g. v1.9.3) from CHANGELOG.md,
 * falling back to the annotated git tag message / commit log since the previous tag,
 * and assemble the complete GitHub Release body (CHANGELOG section FIRST so in-app update modals
 * immediately display what changed in this version!).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rawTag = String(process.argv[2] || '').trim();
const extraNotes = String(process.env.EXTRA_NOTES || '').trim();
const outFile = String(process.argv[3] || '').trim();

if (!rawTag) {
  console.error('Usage: node scripts/extract-release-notes.mjs <tag> [outFile]');
  process.exit(1);
}

const tag = rawTag.startsWith('v') ? rawTag : `v${rawTag}`;
const root = path.resolve(import.meta.dirname, '..');
const changelogPath = path.join(root, 'CHANGELOG.md');

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Extract the exact markdown body under `## [vX.Y.Z]...` from CHANGELOG.md */
function extractFromChangelog(targetTag) {
  if (!fs.existsSync(changelogPath)) return '';
  const md = fs.readFileSync(changelogPath, 'utf-8').replace(/\r\n/g, '\n');
  const lines = md.split('\n');
  const headingRe = new RegExp(`^##\\s+\\[?${escapeRegExp(targetTag)}\\]?(?:\\([^)]*\\))?(?:\\s|$)`, 'i');

  let startIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (headingRe.test(lines[i].trim())) {
      startIdx = i + 1;
      break;
    }
  }
  if (startIdx < 0) return '';

  const collected = [];
  for (let i = startIdx; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) break;
    collected.push(lines[i]);
  }
  return collected.join('\n').trim();
}

/** Fallback: read annotated tag message or commits since previous tag */
function extractFromGit(targetTag) {
  const safeRun = cmd => {
    try {
      return execSync(cmd, { cwd: root, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      return '';
    }
  };
  const tagMsg = safeRun(`git tag -l --format="%(contents)" ${JSON.stringify(targetTag)}`);
  if (tagMsg) {
    const cleaned = tagMsg.replace(/^release:\s*v[\d.]+(?:\s*-\s*)?/i, '').trim();
    if (cleaned) return `- ${cleaned}`;
  }
  const prevTag = safeRun(`git describe --tags --abbrev=0 ${JSON.stringify(`${targetTag}^`)}`);
  const range = prevTag ? `${prevTag}..${targetTag}` : `${targetTag} -n 10`;
  const log = safeRun(`git log ${range} --pretty=format:"- %s"`);
  return log;
}

const changelogSection = extractFromChangelog(tag);
const fallbackSection = changelogSection ? '' : extractFromGit(tag);
const notesBody = [extraNotes, changelogSection || fallbackSection].filter(Boolean).join('\n\n').trim();

const fullMarkdown = [
  notesBody ? `### ✨ ${tag} 更新内容\n\n${notesBody}` : `### ✨ ${tag} 版本发布\n\n- 常规功能优化与问题修复。`,
  '',
  '---',
  '',
  '### 💻 桌面端下载与更新（Windows 绿色免安装）',
  '- **已有玩家推荐直接原地更新**：点游戏顶栏 **「检查更新 → 一键原地更新」**，自动拉取轻量 `*-patch-*.zip` 热更包完成升级重启，存档与配置 100% 保留。',
  `- **\`PokemonRPG-${tag}-win-x64.zip\`**：完整正式版（AI 剧情冒险 + 回合制战斗 + 全图鉴 + 洛托姆小手机）。`,
  `- **\`PokemonArena-Test-${tag}-win-x64.zip\`**：纯对战测试版（免 API Key，离线全图鉴配队 + 12 档身份生态与宿敌自适应 AI）。`,
  '',
  '### 📱 Android 手机离线独立版（APK）',
  `- **\`PokemonRPG-${tag}-android.apk\`**：纯离线独立安卓 App，自带全图鉴、世界书与 \`@pkmn/sim\` 单双打战斗引擎，支持直连 AI / NovelAI 生图。`,
  '- **手机端更新**：在 App 内点右下角 **「更多 → 检查更新」**，直接下载新版 APK 覆盖升级，本地存档 100% 保留。',
  '- **与电脑同步**：进入 **「AI与预设 → 手机与同步」**，支持导出/导入 `.json` 同步包或同一 Wi-Fi 下配对码一键双向同步。',
].join('\n');

if (outFile) {
  fs.writeFileSync(path.resolve(outFile), fullMarkdown + '\n', 'utf-8');
  console.log(`[extract-release-notes] Wrote ${fullMarkdown.length} chars to ${outFile} (source: ${changelogSection ? 'CHANGELOG.md' : 'git-fallback'})`);
} else {
  process.stdout.write(fullMarkdown + '\n');
}
