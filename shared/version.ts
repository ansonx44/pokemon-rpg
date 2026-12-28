// Single source of truth for app version and GitHub update source.
// Keep APP_VERSION in sync with package.json (managed automatically by `pnpm release <version>`).
export const APP_VERSION = '1.6.15';
export const GITHUB_REPO = 'ansonx44/pokemon-rpg';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  edition: 'full' | 'arena';
  canAutoUpdate: boolean;
  isPatchPackage: boolean;
  releaseName: string;
  releaseUrl: string;
  publishedAt: string;
  notes: string;
  downloadUrl: string;
  downloadAssetName: string;
  downloadSizeMb: number;
  repoUrl: string;
  error?: string;
}

export type UpdateApplyPhase = 'idle' | 'downloading' | 'extracting' | 'applying' | 'restarting' | 'error';

export interface UpdateProgressState {
  phase: UpdateApplyPhase;
  percent: number;
  downloadedMb: number;
  totalMb: number;
  message: string;
  targetVersion?: string;
  error?: string;
}

/** Compare two semver strings like "1.0.0" vs "v1.2.3". Returns 1 if a > b, -1 if a < b, 0 if equal. */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    String(v || '0.0.0')
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map(n => parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}
