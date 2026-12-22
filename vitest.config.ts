import path from 'node:path';
import { defineConfig } from 'vitest/config';

const root = process.cwd();

export default defineConfig({
  resolve: {
    alias: {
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
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
