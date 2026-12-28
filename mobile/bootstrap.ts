import { CapacitorHttp } from '@capacitor/core';

let bootstrapped = false;

function isNativeCapacitor(): boolean {
  const cap = (globalThis as any).Capacitor;
  return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
}

function isSameOriginApi(urlStr: string): boolean {
  if (urlStr.startsWith('/api/')) return true;
  try {
    const u = new URL(urlStr, window.location.origin);
    return u.origin === window.location.origin && u.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

function isLocalHostOrLan(urlStr: string): boolean {
  try {
    const u = new URL(urlStr, window.location.origin);
    return (
      u.hostname === 'localhost' ||
      u.hostname === '127.0.0.1' ||
      /^192\.168\./.test(u.hostname) ||
      /^10\./.test(u.hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(u.hostname)
    );
  } catch {
    return false;
  }
}

function base64ToUint8Array(b64: string): Uint8Array {
  const clean = b64.replace(/^data:[^;]+;base64,/, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function nativeHttpFallback(url: string, init?: RequestInit): Promise<Response> {
  const method = String(init?.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {};
  if (init?.headers) {
    new Headers(init.headers).forEach((v, k) => {
      headers[k] = v;
    });
  }
  let data: any = undefined;
  if (init?.body !== undefined && init?.body !== null) {
    if (typeof init.body === 'string') {
      const ct = headers['content-type'] || headers['Content-Type'] || '';
      if (ct.includes('json')) {
        try {
          data = JSON.parse(init.body);
        } catch {
          data = init.body;
        }
      } else {
        data = init.body;
      }
    } else {
      data = init.body;
    }
  }

  const wantsBinary = /image\.novelai\.net|audio|mp3|ogg|flac/i.test(url);
  const res = await CapacitorHttp.request({
    url,
    method,
    headers,
    data,
    responseType: wantsBinary ? 'arraybuffer' : 'text',
    connectTimeout: 25000,
    readTimeout: 120000,
  });

  const resHeaders = new Headers();
  if (res.headers) {
    for (const [k, v] of Object.entries(res.headers)) {
      if (typeof v === 'string') resHeaders.set(k, v);
    }
  }

  if (wantsBinary && typeof res.data === 'string') {
    const bytes = base64ToUint8Array(res.data);
    return new Response(bytes.buffer as ArrayBuffer, { status: res.status || 200, headers: resHeaders });
  }
  if (typeof res.data === 'object' && res.data !== null) {
    if (!resHeaders.has('content-type')) resHeaders.set('content-type', 'application/json');
    return new Response(JSON.stringify(res.data), { status: res.status || 200, headers: resHeaders });
  }
  return new Response(String(res.data ?? ''), { status: res.status || 200, headers: resHeaders });
}

export async function bootstrapMobileStandalone(onStatus?: (msg: string) => void): Promise<void> {
  if (bootstrapped) return;
  bootstrapped = true;

  const rawFetch = window.fetch.bind(window);
  (globalThis as any).__POKEMON_RPG_RAW_FETCH__ = rawFetch;

  // Intercept fetch:
  // 1) Same-origin /api/* -> in-process MemFS + @pkmn/sim Express router
  // 2) External HTTPS/HTTP -> try native WebView fetch first (SSE streaming!), fallback to CapacitorHttp on CORS block
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (isSameOriginApi(urlStr)) {
      const dispatch = (globalThis as any).__POKEMON_RPG_MOBILE_DISPATCH__;
      if (typeof dispatch !== 'function') {
        throw new Error('手机内置游戏引擎尚未就绪，请稍候重试');
      }
      const reqInit: RequestInit =
        init ||
        (typeof input !== 'string' && !(input instanceof URL)
          ? { method: input.method, headers: input.headers }
          : {});
      return dispatch(urlStr, reqInit);
    }

    try {
      return await rawFetch(input as any, init);
    } catch (err) {
      // If external request hit CORS inside Android WebView, retry transparently via native CapacitorHttp
      if (isNativeCapacitor() && /^https?:\/\//i.test(urlStr) && !isLocalHostOrLan(urlStr)) {
        return nativeHttpFallback(urlStr, init);
      }
      throw err;
    }
  };

  onStatus?.('正在唤醒手机内置游戏核心……');
  const engineUrl = new URL('/mobile-engine.js', window.location.origin).href;
  const engineMod = (await import(/* @vite-ignore */ engineUrl)) as {
    hydrateAndStartMobileEngine?: (cb?: (msg: string) => void) => Promise<void>;
  };

  if (typeof engineMod?.hydrateAndStartMobileEngine === 'function') {
    await engineMod.hydrateAndStartMobileEngine(onStatus);
  }
}
