import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import type { ViteDevServer } from 'vite';
import { launchMada } from './helpers';

let app: ElectronApplication;
let window: Page;
let server: ViteDevServer;

test.beforeAll(async () => {
  // Import dinámico: Vite es ESM y el runner de Playwright carga el test como CJS.
  const { createServer } = await import('vite');
  server = await createServer({ configFile: 'vite.config.ts' });
  await server.listen();
  const devServerUrl = server.resolvedUrls?.local?.[0];
  if (!devServerUrl) throw new Error('Vite no expuso una URL local');

  app = (
    await launchMada({
      env: { VITE_DEV_SERVER_URL: devServerUrl },
    })
  ).app;
  window = await app.firstWindow();
});

test.afterAll(async () => {
  if (app) await app.close().catch(() => undefined);
  if (server) await server.close();
});

test('la interfaz arranca con el servidor de desarrollo de Vite', async () => {
  await expect(window.getByLabel('Barra de direcciones')).toBeVisible();
  await expect(window.getByRole('img', { name: 'MADA' })).toBeVisible();
});
