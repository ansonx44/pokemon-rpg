import { Buffer } from 'buffer';
import { inflateSync as fflateInflateRaw } from 'fflate';

export function inflateRawSync(buf: Uint8Array | Buffer): Buffer {
  const input = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const out = fflateInflateRaw(input);
  return Buffer.from(out.buffer, out.byteOffset, out.byteLength);
}

const zlibDefault = { inflateRawSync };
export default zlibDefault;
