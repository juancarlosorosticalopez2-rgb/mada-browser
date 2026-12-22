import path from 'node:path';
import { build as esbuild } from 'esbuild';
import { build as viteBuild } from 'vite';

const root = process.cwd();

const alias = {
  '@shared': path.join(root, 'packages/shared/src/index.ts'),
  '@navigation': path.join(root, 'packages/navigation/src/index.ts'),
  '@browser-core': path.join(root, 'packages/browser-core/src/index.ts'),
  '@storage': path.join(root, 'packages/storage/src/index.ts'),
  '@history': path.join(root, 'packages/history/src/index.ts'),
  '@bookmarks': path.join(root, 'packages/bookmarks/src/index.ts'),
  '@settings': path.join(root, 'packages/settings/src/index.ts'),
  '@sync': path.join(root, 'packages/sync/src/index.ts'),
  '@profiles': path.join(root, 'packages/profiles/src/index.ts'),
  '@library': path.join(root, 'packages/library/src/index.ts'),
  '@privacy': path.join(root, 'packages/privacy/src/index.ts'),
  '@passwords': path.join(root, 'packages/passwords/src/index.ts'),
  '@extensions': path.join(root, 'packages/extensions/src/index.ts'),
  '@ai-local': path.join(root, 'packages/ai-local/src/index.ts'),
};

const common = {
  bundle: true,
  platform: 'node',
  target: 'node24',
  external: ['electron'],
  format: 'cjs',
  sourcemap: true,
  alias,
  logLevel: 'info',
};

console.log('[build] Renderer (Vite)…');
await viteBuild({ configFile: path.join(root, 'vite.config.ts') });

console.log('[build] Main process (esbuild)…');
await esbuild({
  ...common,
  entryPoints: [path.join(root, 'apps/desktop/main/index.ts')],
  outfile: path.join(root, 'dist/main/index.js'),
});

console.log('[build] Preload (esbuild)…');
await esbuild({
  ...common,
  entryPoints: [path.join(root, 'apps/desktop/preload/index.ts')],
  outfile: path.join(root, 'dist/preload/index.js'),
});

console.log('[build] Listo: dist/main, dist/preload, dist/renderer');
