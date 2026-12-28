/**
 * Lightweight runtime helpers shared by desktop & Android standalone WebView.
 * Zero Capacitor dependency so desktop builds remain completely clean.
 */

export function isMobileStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (globalThis as any).Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
    return true;
  }
  try {
    return new URLSearchParams(window.location.search).get('standalone') === '1';
  } catch {
    return false;
  }
}

/**
 * Resolves `/api/illustrations/:saveId/:fileName` into a Blob URL when running inside
 * the offline Android MemFS engine, because WebView `<img src="...">` bypasses `window.fetch`.
 */
export function resolveIllustrationUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  if (!rawUrl.startsWith('/api/illustrations/')) return rawUrl;
  const mem = (globalThis as any).__POKEMON_RPG_MEMFS__;
  if (!mem || typeof mem.getBlobUrl !== 'function') return rawUrl;
  const clean = rawUrl.split('?')[0];
  const rest = clean.slice('/api/illustrations/'.length);
  const parts = rest.split('/').map(s => decodeURIComponent(s));
  if (parts.length !== 2) return rawUrl;
  const blobUrl = mem.getBlobUrl(`/data/illustrations/${parts[0]}/${parts[1]}`);
  return blobUrl || rawUrl;
}
