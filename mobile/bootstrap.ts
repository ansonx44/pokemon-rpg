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

function isSameWebViewOrigin(urlStr: string): boolean {
  try {
    const u = new URL(urlStr, window.location.origin);
    return u.origin === window.location.origin;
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
      // Avoid deserializing huge multi-MB sync JSON strings across the Capacitor JS->Java bridge
      const isHugeSyncPayload = init.body.length > 512 * 1024 || /\/api\/sync\/exchange/i.test(url);
      if (ct.includes('json') && !isHugeSyncPayload) {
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

  const wantsBinary =
    /\/ai\/(generate-image|augment-image|upscale)|music\.126\.net|qqmusic\.qq\.com|enls\.eu|\.(mp3|ogg|flac|m4a|wav|png|jpg|jpeg|webp|zip)(\?|$)|audio/i.test(
      url,
    );
  const res = await CapacitorHttp.request({
    url,
    method,
    headers,
    data,
    responseType: wantsBinary ? 'arraybuffer' : 'text',
    connectTimeout: 25000,
    readTimeout: 300000,
  });

  const resHeaders = new Headers();
  if (res.headers) {
    for (const [k, v] of Object.entries(res.headers)) {
      if (typeof v === 'string') resHeaders.set(k, v);
    }
  }

  if (wantsBinary && typeof res.data === 'string') {
    const trimmed = res.data.trim();
    if ((res.status || 200) >= 400 && trimmed.startsWith('{')) {
      return new Response(res.data, { status: res.status || 400, headers: resHeaders });
    }
    const bytes = base64ToUint8Array(res.data);
    return new Response(bytes.buffer as ArrayBuffer, { status: res.status || 200, headers: resHeaders });
  }
  if (typeof res.data === 'object' && res.data !== null) {
    if (!resHeaders.has('content-type')) resHeaders.set('content-type', 'application/json');
    return new Response(JSON.stringify(res.data), { status: res.status || 200, headers: resHeaders });
  }
  return new Response(String(res.data ?? ''), { status: res.status || 200, headers: resHeaders });
}

const HTTPS_AUDIO_HOSTS = [
  'music.126.net',
  'qq.com',
  'qqmusic.qq.com',
  'enls.eu',
  'injahow.cn',
  'qijieya.cn',
  'vincentzyu233.cn',
  'gdstudio.xyz',
  'myqcloud.com',
];

function upgradeMobileAudioUrl(rawUrl: string): string {
  if (!/^http:\/\//i.test(rawUrl)) return rawUrl;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase();
    if (HTTPS_AUDIO_HOSTS.some(s => host === s || host.endsWith('.' + s))) {
      u.protocol = 'https:';
      return u.toString();
    }
  } catch {
    // ignore
  }
  return rawUrl;
}

function guessAudioMime(url: string, contentType?: string): string {
  if (contentType && /audio\//i.test(contentType)) return contentType.split(';')[0].trim();
  if (/\.ogg(\?|$)/i.test(url)) return 'audio/ogg';
  if (/\.flac(\?|$)/i.test(url)) return 'audio/flac';
  if (/\.wav(\?|$)/i.test(url)) return 'audio/wav';
  if (/\.m4a(\?|$)/i.test(url)) return 'audio/mp4';
  return 'audio/mpeg';
}

export async function bootstrapMobileStandalone(onStatus?: (msg: string) => void): Promise<void> {
  if (bootstrapped) return;
  bootstrapped = true;

  (globalThis as any).__POKEMON_RPG_IS_MOBILE_STANDALONE__ = true;
  if (isNativeCapacitor()) {
    (globalThis as any).__POKEMON_RPG_NATIVE_FETCH__ = nativeHttpFallback;
  }
  (globalThis as any).__POKEMON_RPG_FETCH_AUDIO_BLOB__ = async (rawUrl: string): Promise<string | null> => {
    if (!isNativeCapacitor() || !rawUrl || !/^https?:\/\//i.test(rawUrl)) return null;
    try {
      const targetUrl = upgradeMobileAudioUrl(rawUrl);
      const headers: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      };
      if (/music\.126\.net|music\.163\.com/i.test(targetUrl)) {
        headers.Referer = 'https://music.163.com/';
      } else if (/qqmusic|qq\.com/i.test(targetUrl)) {
        headers.Referer = 'https://y.qq.com/';
      }
      const res = await CapacitorHttp.request({
        url: targetUrl,
        method: 'GET',
        headers,
        responseType: 'arraybuffer',
        connectTimeout: 20000,
        readTimeout: 45000,
      });
      if ((res.status || 0) >= 400 || !res.data) return null;
      const mime = guessAudioMime(
        targetUrl,
        res.headers?.['content-type'] || res.headers?.['Content-Type'],
      );
      let bytes: Uint8Array | null = null;
      if (typeof res.data === 'string') {
        bytes = base64ToUint8Array(res.data);
      } else if (res.data instanceof ArrayBuffer) {
        bytes = new Uint8Array(res.data);
      } else if (ArrayBuffer.isView(res.data)) {
        bytes = new Uint8Array(res.data.buffer, res.data.byteOffset, res.data.byteLength);
      }
      if (!bytes || bytes.byteLength < 1024) return null;
      const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
        type: mime,
      });
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  };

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
      // If external, LAN, or local Termux proxy (e.g. http://127.0.0.1:2048 PG reverse proxy) hit CORS/PNA inside Android WebView, retry transparently via native CapacitorHttp
      if (isNativeCapacitor() && /^https?:\/\//i.test(urlStr) && !isSameWebViewOrigin(urlStr)) {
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
