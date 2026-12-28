export const sep = '/';
export const delimiter = ':';

export function normalize(p: string): string {
  const input = String(p || '').replace(/\\/g, '/');
  const isAbs = input.startsWith('/');
  const parts = input.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (out.length > 0 && out[out.length - 1] !== '..') out.pop();
      else if (!isAbs) out.push('..');
    } else {
      out.push(part);
    }
  }
  const res = out.join('/');
  return (isAbs ? '/' : '') + (res || (isAbs ? '' : '.'));
}

export function isAbsolute(p: string): boolean {
  return String(p || '').replace(/\\/g, '/').startsWith('/');
}

export function join(...parts: string[]): string {
  const filtered = parts.filter(p => typeof p === 'string' && p.length > 0);
  if (filtered.length === 0) return '.';
  return normalize(filtered.join('/'));
}

export function resolve(...parts: string[]): string {
  let resolved = '';
  let resolvedAbs = false;
  for (let i = parts.length - 1; i >= 0 && !resolvedAbs; i--) {
    const p = String(parts[i] || '').replace(/\\/g, '/');
    if (!p) continue;
    resolved = resolved ? `${p}/${resolved}` : p;
    resolvedAbs = p.startsWith('/');
  }
  resolved = normalize(resolved);
  return resolvedAbs ? resolved : normalize('/' + resolved);
}

export function dirname(p: string): string {
  const norm = normalize(p);
  if (norm === '/' || norm === '.') return norm;
  const idx = norm.lastIndexOf('/');
  if (idx === -1) return '.';
  if (idx === 0) return '/';
  return norm.slice(0, idx);
}

export function basename(p: string, ext?: string): string {
  const norm = normalize(p).replace(/\/+$/, '');
  const idx = norm.lastIndexOf('/');
  let base = idx === -1 ? norm : norm.slice(idx + 1);
  if (ext && base.endsWith(ext)) base = base.slice(0, -ext.length);
  return base;
}

export function extname(p: string): string {
  const base = basename(p);
  const idx = base.lastIndexOf('.');
  return idx <= 0 ? '' : base.slice(idx);
}

export function relative(from: string, to: string): string {
  const f = resolve(from).split('/').filter(Boolean);
  const t = resolve(to).split('/').filter(Boolean);
  let i = 0;
  while (i < f.length && i < t.length && f[i] === t[i]) i++;
  const ups = f.slice(i).map(() => '..');
  const downs = t.slice(i);
  return [...ups, ...downs].join('/') || '';
}

const pathDefault = {
  sep,
  delimiter,
  normalize,
  isAbsolute,
  join,
  resolve,
  dirname,
  basename,
  extname,
  relative,
};
export default pathDefault;
