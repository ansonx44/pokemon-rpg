import { Buffer } from 'buffer';
import path from './path';

const IDB_NAME = 'pokemon_rpg_mobile_fs';
const IDB_STORE = 'files';

interface StoredRecord {
  path: string;
  data: Uint8Array;
  mtimeMs: number;
}

const memFiles = new Map<string, { data: Uint8Array; mtimeMs: number }>();
const memDirs = new Set<string>(['/', '/data', '/data/saves', '/data/illustrations', '/data/presets', '/data/presets/packs', '/tmp']);
const blobUrlCache = new Map<string, string>();

let idbPromise: Promise<IDBDatabase | null> | null = null;

function normPath(p: string): string {
  const s = String(p || '').replace(/\\/g, '/');
  if (!s) return '/';
  const resolved = path.resolve(s);
  return resolved === '/' ? '/' : resolved.replace(/\/+$/, '');
}

function shouldPersist(p: string): boolean {
  if (!p.startsWith('/data/')) return false;
  // Static seed data stays immutable in app bundle unless overridden under /data/presets/packs/
  if (p.startsWith('/data/pokedex/') || p.startsWith('/data/world/')) return false;
  return true;
}

function ensureParentDirs(filePath: string) {
  let cur = path.dirname(filePath);
  while (cur && cur !== '/') {
    memDirs.add(cur);
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  memDirs.add('/');
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof globalThis.indexedDB === 'undefined') return Promise.resolve(null);
  if (!idbPromise) {
    idbPromise = new Promise(resolve => {
      try {
        const req = globalThis.indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: 'path' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return idbPromise;
}

function idbPut(p: string, data: Uint8Array, mtimeMs: number) {
  if (!shouldPersist(p)) return;
  void openDb().then(db => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      tx.objectStore(IDB_STORE).put({ path: p, data: copy, mtimeMs } as StoredRecord);
    } catch {
      // ignore quota/idb transient error
    }
  });
}

function idbDelete(p: string) {
  if (!shouldPersist(p)) return;
  void openDb().then(db => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(p);
    } catch {
      // ignore
    }
  });
}

function revokeBlob(p: string) {
  const prev = blobUrlCache.get(p);
  if (prev && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(prev);
    } catch {
      // ignore
    }
  }
  blobUrlCache.delete(p);
}

export function getMobileBlobUrl(virtualPath: string): string | null {
  const p = normPath(virtualPath);
  const cached = blobUrlCache.get(p);
  if (cached) return cached;
  const entry = memFiles.get(p);
  if (!entry || typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  const ext = path.extname(p).toLowerCase();
  const mime =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.svg'
            ? 'image/svg+xml'
            : 'application/octet-stream';
  const ab = new ArrayBuffer(entry.data.byteLength);
  new Uint8Array(ab).set(entry.data);
  const url = URL.createObjectURL(new Blob([ab], { type: mime }));
  blobUrlCache.set(p, url);
  return url;
}

export function seedFileDirect(virtualPath: string, data: Uint8Array | string, persist = false) {
  const p = normPath(virtualPath);
  ensureParentDirs(p);
  const bytes = typeof data === 'string' ? Buffer.from(data, 'utf-8') : data;
  const mtimeMs = Date.now();
  memFiles.set(p, { data: new Uint8Array(bytes), mtimeMs });
  revokeBlob(p);
  if (persist) idbPut(p, bytes, mtimeMs);
}

export async function hydrateMobileFs(onStatus?: (msg: string) => void): Promise<void> {
  // 1. Load bundled static seed data manifest (pokedex, world, default presets)
  onStatus?.('正在载入全国图鉴与世界观数据库……');
  try {
    const manifestRes = await fetch('./static-data/manifest.json');
    if (manifestRes.ok) {
      const files = (await manifestRes.json()) as string[];
      await Promise.all(
        files.map(async rel => {
          const clean = String(rel || '').replace(/^\/+/, '');
          const res = await fetch(`./static-data/${clean}`);
          if (!res.ok) return;
          const buf = new Uint8Array(await res.arrayBuffer());
          seedFileDirect(`/data/${clean}`, buf, false);
        }),
      );
    }
  } catch (err) {
    console.error('[MemFS] Failed to load static-data manifest:', err);
  }

  // 2. Overlay user-persisted files from IndexedDB (saves, config, personas, home, diy, illustrations, custom presets)
  onStatus?.('正在恢复手机本地存档与设置……');
  const db = await openDb();
  if (!db) return;
  await new Promise<void>(resolve => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as StoredRecord[];
        for (const r of rows) {
          if (!r || !r.path || !r.data) continue;
          const p = normPath(r.path);
          ensureParentDirs(p);
          const bytes = r.data instanceof Uint8Array ? r.data : new Uint8Array(r.data as ArrayBuffer);
          memFiles.set(p, { data: bytes, mtimeMs: r.mtimeMs || Date.now() });
        }
        resolve();
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// Expose helper on globalThis for illustration blob URL lookup & external diagnostics
(globalThis as any).__POKEMON_RPG_MEMFS__ = {
  getBlobUrl: getMobileBlobUrl,
  hasFile: (p: string) => memFiles.has(normPath(p)),
  getFileCount: () => memFiles.size,
  seedFileDirect,
  hydrateMobileFs,
};

export function existsSync(p: string): boolean {
  const n = normPath(p);
  return memFiles.has(n) || memDirs.has(n);
}

export function mkdirSync(p: string, _opts?: { recursive?: boolean }): void {
  const n = normPath(p);
  let cur = n;
  while (cur && cur !== '/') {
    memDirs.add(cur);
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  memDirs.add('/');
}

export function readFileSync(p: string, encoding?: string | { encoding?: string }): string | Buffer {
  const n = normPath(p);
  const entry = memFiles.get(n);
  if (!entry) {
    const err = new Error(`ENOENT: no such file or directory, open '${p}'`) as NodeJS.ErrnoException;
    err.code = 'ENOENT';
    throw err;
  }
  const buf = Buffer.from(entry.data.buffer, entry.data.byteOffset, entry.data.byteLength);
  const enc = typeof encoding === 'string' ? encoding : encoding?.encoding;
  if (enc) return buf.toString(enc as BufferEncoding);
  return buf;
}

export function writeFileSync(
  p: string,
  data: string | Uint8Array | Buffer,
  encoding?: string | { encoding?: string },
): void {
  const n = normPath(p);
  ensureParentDirs(n);
  const enc = (typeof encoding === 'string' ? encoding : encoding?.encoding) || 'utf-8';
  const buf = typeof data === 'string' ? Buffer.from(data, enc as BufferEncoding) : Buffer.from(data);
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  const mtimeMs = Date.now();
  memFiles.set(n, { data: copy, mtimeMs });
  revokeBlob(n);
  idbPut(n, copy, mtimeMs);
}

export function unlinkSync(p: string): void {
  const n = normPath(p);
  memFiles.delete(n);
  revokeBlob(n);
  idbDelete(n);
}

export function rmSync(p: string, opts?: { recursive?: boolean; force?: boolean }): void {
  const n = normPath(p);
  if (memFiles.has(n)) {
    unlinkSync(n);
    return;
  }
  if (opts?.recursive) {
    const prefix = n === '/' ? '/' : `${n}/`;
    for (const k of Array.from(memFiles.keys())) {
      if (k.startsWith(prefix)) unlinkSync(k);
    }
    for (const d of Array.from(memDirs.values())) {
      if (d === n || d.startsWith(prefix)) memDirs.delete(d);
    }
  }
}

export function copyFileSync(src: string, dest: string): void {
  const data = readFileSync(src) as Buffer;
  writeFileSync(dest, data);
}

export function statSync(p: string) {
  const n = normPath(p);
  const f = memFiles.get(n);
  if (f) {
    return {
      size: f.data.byteLength,
      mtimeMs: f.mtimeMs,
      mtime: new Date(f.mtimeMs),
      isFile: () => true,
      isDirectory: () => false,
    };
  }
  if (memDirs.has(n)) {
    return {
      size: 0,
      mtimeMs: Date.now(),
      mtime: new Date(),
      isFile: () => false,
      isDirectory: () => true,
    };
  }
  const err = new Error(`ENOENT: no such file or directory, stat '${p}'`) as NodeJS.ErrnoException;
  err.code = 'ENOENT';
  throw err;
}

export interface FakeDirent {
  name: string;
  isFile: () => boolean;
  isDirectory: () => boolean;
}

export function readdirSync(
  p: string,
  opts?: { withFileTypes?: boolean },
): string[] | FakeDirent[] {
  const n = normPath(p);
  const prefix = n === '/' ? '/' : `${n}/`;
  const names = new Map<string, boolean>(); // name -> isDir

  for (const fp of memFiles.keys()) {
    if (!fp.startsWith(prefix)) continue;
    const rest = fp.slice(prefix.length);
    const slash = rest.indexOf('/');
    if (slash === -1) names.set(rest, false);
    else names.set(rest.slice(0, slash), true);
  }
  for (const dp of memDirs.values()) {
    if (!dp.startsWith(prefix)) continue;
    const rest = dp.slice(prefix.length);
    if (!rest) continue;
    const slash = rest.indexOf('/');
    const name = slash === -1 ? rest : rest.slice(0, slash);
    names.set(name, true);
  }

  const sorted = Array.from(names.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  if (opts?.withFileTypes) {
    return sorted.map(([name, isDir]) => ({
      name,
      isFile: () => !isDir,
      isDirectory: () => isDir,
    }));
  }
  return sorted.map(([name]) => name);
}

const fsDefault = {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
  rmSync,
  copyFileSync,
  statSync,
  readdirSync,
};
export default fsDefault;
