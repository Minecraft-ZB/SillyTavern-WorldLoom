// Bundles the isolated M25 Three.js 3D Spacetime Conduit renderer to dist/spacetime-3d.mjs.
// Loaded lazily via dynamic import ONLY when the user switches Worldline -> Causal Graph -> 3D 时空.
import { build } from 'esbuild';
import { statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

await build({
  entryPoints: ['src/spacetime3d/index.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  platform: 'browser',
  minify: true,
  treeShaking: true,
  outfile: 'dist/spacetime-3d.mjs',
  legalComments: 'none',
});

const raw = readFileSync('dist/spacetime-3d.mjs');
const rawKb = (statSync('dist/spacetime-3d.mjs').size / 1024).toFixed(1);
const gzKb = (gzipSync(raw).length / 1024).toFixed(1);
console.log(`built dist/spacetime-3d.mjs (${rawKb} KB, gzip ${gzKb} KB)`);
