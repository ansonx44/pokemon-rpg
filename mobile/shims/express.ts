import { Buffer } from 'buffer';

type Handler = (req: any, res: any, next: () => void) => any;

interface RouteLayer {
  method: string; // 'USE' | 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  pattern: string | RegExp | null;
  regex: RegExp | null;
  paramNames: string[];
  handlers: Handler[];
}

function compilePathPattern(pattern: string): { regex: RegExp; paramNames: string[] } {
  const paramNames: string[] = [];
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:([a-zA-Z0-9_]+)/g, (_m, name) => {
      paramNames.push(name);
      return '([^/]+)';
    });
  return {
    regex: new RegExp(`^${escaped}\\/?$`),
    paramNames,
  };
}

function createFakeServer(port: number) {
  return {
    listening: true,
    address: () => ({ port: port || 3456, address: '127.0.0.1' }),
    once: (ev: string, cb: () => void) => {
      if (ev === 'listening') queueMicrotask(cb);
    },
    close: (cb?: () => void) => {
      cb?.();
    },
  };
}

function express() {
  const layers: RouteLayer[] = [];

  const addLayer = (method: string, pathOrHandler: any, rest: Handler[]) => {
    if (typeof pathOrHandler === 'function') {
      layers.push({ method, pattern: null, regex: null, paramNames: [], handlers: [pathOrHandler, ...rest] });
    } else if (pathOrHandler instanceof RegExp) {
      layers.push({ method, pattern: pathOrHandler, regex: pathOrHandler, paramNames: [], handlers: rest });
    } else if (typeof pathOrHandler === 'string') {
      const { regex, paramNames } = compilePathPattern(pathOrHandler);
      layers.push({ method, pattern: pathOrHandler, regex, paramNames, handlers: rest });
    }
  };

  async function dispatch(rawUrl: string, init?: RequestInit): Promise<Response> {
    const parsedUrl = new URL(rawUrl, 'http://127.0.0.1');
    const method = String(init?.method || 'GET').toUpperCase();
    const query: Record<string, string> = {};
    parsedUrl.searchParams.forEach((v, k) => {
      query[k] = v;
    });

    const headers: Record<string, string> = {};
    if (init?.headers) {
      const h = new Headers(init.headers);
      h.forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });
    }

    let body: any = {};
    if (init?.body !== undefined && init.body !== null) {
      if (typeof init.body === 'string') {
        const trimmed = init.body.trim();
        if (trimmed && (headers['content-type']?.includes('json') || trimmed.startsWith('{') || trimmed.startsWith('['))) {
          try {
            body = JSON.parse(trimmed);
          } catch {
            body = trimmed;
          }
        } else {
          body = init.body;
        }
      } else {
        body = init.body;
      }
    }

    const req: any = {
      method,
      path: parsedUrl.pathname,
      url: parsedUrl.pathname + parsedUrl.search,
      originalUrl: parsedUrl.pathname + parsedUrl.search,
      query,
      params: {},
      headers,
      body,
      socket: { remoteAddress: '127.0.0.1' },
      ip: '127.0.0.1',
      on: () => {},
    };

    const encoder = new TextEncoder();
    let statusCode = 200;
    const resHeaders = new Headers();
    let ended = false;
    let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
    let responseResolved = false;
    let resolveResponse!: (r: Response) => void;
    const responsePromise = new Promise<Response>(r => {
      resolveResponse = r;
    });

    const finalize = (bodyInit: BodyInit | null) => {
      if (responseResolved) return;
      responseResolved = true;
      resolveResponse(new Response(bodyInit, { status: statusCode, headers: resHeaders }));
    };

    const ensureStream = () => {
      if (streamController) return streamController;
      const stream = new ReadableStream<Uint8Array>({
        start(ctrl) {
          streamController = ctrl;
        },
      });
      if (!resHeaders.has('content-type')) {
        resHeaders.set('content-type', 'text/event-stream; charset=utf-8');
      }
      finalize(stream);
      return streamController!;
    };

    const res: any = {
      get headersSent() {
        return responseResolved;
      },
      status(code: number) {
        statusCode = code;
        return res;
      },
      setHeader(k: string, v: string | string[]) {
        if (Array.isArray(v)) resHeaders.set(k, v.join(', '));
        else resHeaders.set(k, String(v));
        return res;
      },
      set(k: string, v: string) {
        resHeaders.set(k, String(v));
        return res;
      },
      getHeader(k: string) {
        return resHeaders.get(k) || undefined;
      },
      type(mime: string) {
        resHeaders.set('content-type', mime);
        return res;
      },
      json(data: unknown) {
        if (ended) return res;
        ended = true;
        if (!resHeaders.has('content-type')) {
          resHeaders.set('content-type', 'application/json; charset=utf-8');
        }
        finalize(JSON.stringify(data));
        return res;
      },
      send(data: unknown) {
        if (ended) return res;
        ended = true;
        if (data instanceof Uint8Array || Buffer.isBuffer(data)) {
          const copy = new Uint8Array(data.byteLength);
          copy.set(data);
          finalize(copy);
        } else if (typeof data === 'object' && data !== null) {
          if (!resHeaders.has('content-type')) {
            resHeaders.set('content-type', 'application/json; charset=utf-8');
          }
          finalize(JSON.stringify(data));
        } else {
          if (!resHeaders.has('content-type')) {
            resHeaders.set('content-type', 'text/plain; charset=utf-8');
          }
          finalize(String(data ?? ''));
        }
        return res;
      },
      sendFile(filePath: string) {
        if (ended) return res;
        ended = true;
        const mem = (globalThis as any).__POKEMON_RPG_MEMFS__;
        if (mem?.getBlobUrl) {
          const blobUrl = mem.getBlobUrl(filePath);
          if (blobUrl) {
            void fetch(blobUrl).then(async r => {
              const buf = await r.arrayBuffer();
              if (!resHeaders.has('content-type')) {
                resHeaders.set('content-type', r.headers.get('content-type') || 'application/octet-stream');
              }
              finalize(buf);
            });
            return res;
          }
        }
        statusCode = 404;
        finalize('File not found in mobile MemFS');
        return res;
      },
      flushHeaders() {
        ensureStream();
      },
      write(chunk: string | Uint8Array) {
        if (ended) return true;
        const ctrl = ensureStream();
        const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
        ctrl.enqueue(bytes);
        return true;
      },
      end(chunk?: string | Uint8Array) {
        if (ended) return res;
        if (chunk !== undefined) {
          if (streamController) {
            const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
            streamController.enqueue(bytes);
          } else {
            ended = true;
            finalize(chunk as BodyInit);
            return res;
          }
        }
        ended = true;
        if (streamController) {
          try {
            streamController.close();
          } catch {
            // already closed
          }
        } else {
          finalize(null);
        }
        return res;
      },
      redirect(url: string) {
        statusCode = 302;
        resHeaders.set('location', url);
        ended = true;
        finalize(null);
      },
      on: () => {},
    };

    // Walk middleware & route layers sequentially
    let layerIdx = 0;
    const runNext = async (): Promise<void> => {
      while (!ended && layerIdx < layers.length) {
        const layer = layers[layerIdx++];
        if (layer.method !== 'USE' && layer.method !== method) continue;

        let matched = false;
        const params: Record<string, string> = {};
        if (layer.method === 'USE' && !layer.pattern) {
          matched = true;
        } else if (layer.method === 'USE' && typeof layer.pattern === 'string') {
          matched = parsedUrl.pathname.startsWith(layer.pattern);
        } else if (layer.regex) {
          const m = parsedUrl.pathname.match(layer.regex);
          if (m) {
            matched = true;
            layer.paramNames.forEach((name, idx) => {
              params[name] = decodeURIComponent(m[idx + 1] || '');
            });
          }
        }

        if (!matched) continue;
        req.params = params;

        for (const h of layer.handlers) {
          if (ended) break;
          let calledNext = false;
          const next = () => {
            calledNext = true;
          };
          const out = h(req, res, next);
          if (out && typeof out.then === 'function') {
            await out;
          }
          if (ended) return;
          if (!calledNext) {
            // Handler did not call next(); wait briefly in case it resolves asynchronously via callbacks
            if (responseResolved) return;
          }
        }
      }
      if (!ended) {
        statusCode = 404;
        ended = true;
        finalize(JSON.stringify({ error: `Not Found: ${method} ${parsedUrl.pathname}` }));
      }
    };

    void runNext().catch(err => {
      if (!ended) {
        statusCode = 500;
        ended = true;
        resHeaders.set('content-type', 'application/json; charset=utf-8');
        finalize(JSON.stringify({ error: err?.message || String(err) }));
      }
    });

    return responsePromise;
  }

  const app: any = {
    use: (first: any, ...rest: Handler[]) => {
      addLayer('USE', first, rest);
      return app;
    },
    get: (p: any, ...rest: Handler[]) => {
      addLayer('GET', p, rest);
      return app;
    },
    post: (p: any, ...rest: Handler[]) => {
      addLayer('POST', p, rest);
      return app;
    },
    put: (p: any, ...rest: Handler[]) => {
      addLayer('PUT', p, rest);
      return app;
    },
    patch: (p: any, ...rest: Handler[]) => {
      addLayer('PATCH', p, rest);
      return app;
    },
    delete: (p: any, ...rest: Handler[]) => {
      addLayer('DELETE', p, rest);
      return app;
    },
    listen: (port: number, _hostOrCb?: any, maybeCb?: () => void) => {
      const cb = typeof _hostOrCb === 'function' ? _hostOrCb : maybeCb;
      (globalThis as any).__POKEMON_RPG_MOBILE_DISPATCH__ = dispatch;
      const srv = createFakeServer(port);
      if (cb) queueMicrotask(cb);
      return srv;
    },
    dispatch,
  };

  return app;
}

express.json = () => (_req: any, _res: any, next: () => void) => next();
express.urlencoded = () => (_req: any, _res: any, next: () => void) => next();
express.static = () => (_req: any, _res: any, next: () => void) => next();

export default express;
