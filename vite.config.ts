import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const root = process.cwd();

const DEV_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self' ws:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const PROD_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/**
 * Inyecta la CSP adecuada: en desarrollo Vite necesita scripts y estilos
 * inline para el HMR; en producción la política es estricta.
 */
function cspPlugin(): Plugin {
  return {
    name: 'mada-csp',
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        const csp = context.server ? DEV_CSP : PROD_CSP;
        return html.replace(
          '<!-- CSP -->',
          `<meta http-equiv="Content-Security-Policy" content="${csp}" />`,
        );
      },
    },
  };
}

export default defineConfig({
  root: path.join(root, 'apps/desktop/renderer'),
  base: './',
  plugins: [react(), cspPlugin()],
  resolve: {
    alias: {
      '@shared': path.join(root, 'packages/shared/src/index.ts'),
      '@ai-local': path.join(root, 'packages/ai-local/src/index.ts'),
    },
  },
  build: {
    outDir: path.join(root, 'dist/renderer'),
    emptyOutDir: true,
    target: 'esnext',
    sourcemap: true,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
