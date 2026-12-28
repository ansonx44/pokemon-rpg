/**
 * Cross-platform background keep-alive bridge for in-flight AI story / illustration tasks.
 * - On Android Capacitor APK: activates compliant dataSync foreground service (silent notification + capped WakeLock)
 * - On regular browsers: best-effort Screen Wake Lock API (no-op when unsupported)
 */
let refCount = 0;
let webWakeLock: { release: () => Promise<void> } | null = null;

export function isNativeMobileApp(): boolean {
  const cap = (globalThis as any).Capacitor;
  return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

function getNativeKeepAlivePlugin(): {
  start?: (opts: { title?: string; text?: string }) => Promise<unknown>;
  stop?: () => Promise<unknown>;
} | null {
  const cap = (globalThis as any).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap?.Plugins?.BackgroundKeepAlive || null;
}

export async function acquireBackgroundKeepAlive(
  title = '宝可梦RPG · AI 正在后台生成',
  text = '切到其他应用时也会继续生成并自动保存存档',
): Promise<void> {
  refCount += 1;
  const plugin = getNativeKeepAlivePlugin();
  if (plugin && typeof plugin.start === 'function') {
    try {
      await plugin.start({ title, text });
    } catch {
      // Never break generation if OEM battery manager blocks foreground service
    }
    return;
  }

  if (refCount === 1 && typeof navigator !== 'undefined' && (navigator as any).wakeLock?.request) {
    try {
      webWakeLock = await (navigator as any).wakeLock.request('screen');
    } catch {
      webWakeLock = null;
    }
  }
}

export async function releaseBackgroundKeepAlive(): Promise<void> {
  refCount = Math.max(0, refCount - 1);
  const plugin = getNativeKeepAlivePlugin();
  if (plugin && typeof plugin.stop === 'function') {
    try {
      await plugin.stop();
    } catch {
      // ignore
    }
    return;
  }

  if (refCount === 0 && webWakeLock) {
    try {
      await webWakeLock.release();
    } catch {
      // ignore
    }
    webWakeLock = null;
  }
}
