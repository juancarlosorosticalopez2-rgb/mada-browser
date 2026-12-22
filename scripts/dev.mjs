import { spawn } from 'node:child_process';
import path from 'node:path';
import { context } from 'esbuild';
import electronPath from 'electron';
import { createServer } from 'vite';

const root = process.cwd();

const alias = {
  '@shared': path.join(root, 'packages/shared/src/index.ts'),
  '@navigation': path.join(root, 'packages/navigation/src/index.ts'),
  '@browser-core': path.join(root, 'packages/browser-core/src/index.ts'),
  '@storage': path.join(root, 'packages/storage/src/index.ts'),
  '@history': path.join(root, 'packages/history/src/index.ts'),
  '@bookmarks': path.join(root, 'packages/bookmarks/src/index.ts'),
  '@settings': path.join(root, 'packages/settings/src/index.ts'),
  '@profiles': path.join(root, 'packages/profiles/src/index.ts'),
  '@library': path.join(root, 'packages/library/src/index.ts'),
  '@privacy': path.join(root, 'packages/privacy/src/index.ts'),
  '@passwords': path.join(root, 'packages/passwords/src/index.ts'),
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

const server = await createServer({ configFile: path.join(root, 'vite.config.ts') });
await server.listen();
server.printUrls();
const devServerUrl = server.resolvedUrls?.local?.[0] ?? 'http://localhost:5173/';

const mainContext = await context({
  ...common,
  entryPoints: [path.join(root, 'apps/desktop/main/index.ts')],
  outfile: path.join(root, 'dist/main/index.js'),
});
const preloadContext = await context({
  ...common,
  entryPoints: [path.join(root, 'apps/desktop/preload/index.ts')],
  outfile: path.join(root, 'dist/preload/index.js'),
});

await Promise.all([mainContext.rebuild(), preloadContext.rebuild()]);
await Promise.all([mainContext.watch(), preloadContext.watch()]);

const electron = spawn(electronPath, ['.'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: 'development',
    VITE_DEV_SERVER_URL: devServerUrl,
  },
});

let stopping = false;

async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  if (!electron.killed) electron.kill();
  await Promise.allSettled([mainContext.dispose(), preloadContext.dispose(), server.close()]);
  process.exit(code);
}

electron.on('exit', (code) => {
  void shutdown(code ?? 0);
});
process.on('SIGINT', () => void shutdown(0));
process.on('SIGTERM', () => void shutdown(0));
