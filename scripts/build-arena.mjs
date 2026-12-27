import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

fs.mkdirSync(path.resolve('dist-arena/server'), { recursive: true });

await build({
  entryPoints: ['server/arena-server.ts'],
  outfile: 'dist-arena/server/arena-server.mjs',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: false,
  minify: false,
  banner: {
    js: `import { createRequire as __createRequire } from 'node:module';
import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __dirnameFn } from 'node:path';
const require = __createRequire(import.meta.url);
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __dirnameFn(__filename);`,
  },
});

const sizeKb = (fs.statSync('dist-arena/server/arena-server.mjs').size / 1024).toFixed(1);
console.log(`[build-arena] Built dist-arena/server/arena-server.mjs (${sizeKb} KB)`);
