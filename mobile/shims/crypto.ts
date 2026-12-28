import { Buffer } from 'buffer';

function getCrypto(): Crypto {
  return globalThis.crypto;
}

export function randomBytes(size: number): Buffer {
  const arr = new Uint8Array(Math.max(0, size));
  getCrypto().getRandomValues(arr);
  return Buffer.from(arr);
}

export function randomUUID(): string {
  const c = getCrypto();
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export function randomInt(minOrMax: number, maybeMax?: number): number {
  const min = maybeMax === undefined ? 0 : Math.floor(minOrMax);
  const max = maybeMax === undefined ? Math.floor(minOrMax) : Math.floor(maybeMax);
  const range = max - min;
  if (range <= 0) return min;
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / range) * range;
  let val = 0;
  do {
    getCrypto().getRandomValues(buf);
    val = buf[0];
  } while (val >= limit);
  return min + (val % range);
}

// Fast deterministic non-crypto FNV-1a + mixing fallback for synchronous createHash('sha1'|'sha256'|'md5')
// (used only for cache keys & short ids in browser standalone engine; Vertex JWT uses WebCrypto subtle)
function syncHashBytes(data: Uint8Array, outLen: number): Buffer {
  const out = Buffer.alloc(outLen);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < data.length; i++) {
    h1 ^= data[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= data[i] + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  for (let i = 0; i < outLen; i++) {
    h1 = Math.imul(h1 ^ (h1 >>> 15), 0x2c1b3c6d) >>> 0;
    h2 = Math.imul(h2 ^ (h2 >>> 13), 0x297a2d39) >>> 0;
    out[i] = ((h1 ^ (h2 >>> ((i % 4) * 8))) + i * 31) & 0xff;
  }
  return out;
}

class SyncHash {
  private chunks: Uint8Array[] = [];
  private outLen: number;

  constructor(alg: string) {
    const a = String(alg || 'sha256').toLowerCase();
    this.outLen = a.includes('md5') ? 16 : a.includes('sha1') ? 20 : 32;
  }

  update(data: string | Uint8Array | Buffer): this {
    if (typeof data === 'string') {
      this.chunks.push(Buffer.from(data, 'utf-8'));
    } else {
      this.chunks.push(data);
    }
    return this;
  }

  digest(encoding?: 'hex' | 'base64' | 'base64url'): Buffer | string {
    const total = this.chunks.reduce((s, c) => s + c.length, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of this.chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    const buf = syncHashBytes(merged, this.outLen);
    if (!encoding) return buf;
    if (encoding === 'base64url') {
      return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    return buf.toString(encoding);
  }
}

export function createHash(algorithm: string): SyncHash {
  return new SyncHash(algorithm);
}

const cryptoDefault = { randomBytes, randomUUID, randomInt, createHash };
export default cryptoDefault;
