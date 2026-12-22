import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { launchMada, makeTempDir, startTestServer, type TestServer } from './helpers';

let app: ElectronApplication;
let window: Page;
let server: TestServer;
let downloadDir: string;

test.beforeAll(async () => {
  downloadDir = makeTempDir('mada-downloads-');
  server = await startTestServer();
  app = (await launchMada({ env: { MADA_DOWNLOAD_DIR: downloadDir } })).app;
  window = await app.firstWindow();
  await window.waitForSelector('input[aria-label="Barra de direcciones"]');
});

test.afterAll(async () => {
  if (app) await app.close().catch(() => undefined);
  if (server) await server.close();
});

test('descarga un archivo, muestra el progreso y permite limpiar el historial', async () => {
  await window.getByRole('button', { name: 'Descargas' }).click();
  await expect(window.getByRole('complementary', { name: 'Descargas' })).toBeVisible();

  const address = window.getByLabel('Barra de direcciones');
  await address.fill(`${server.baseUrl}/file.txt`);
  await address.press('Enter');

  await expect(window.getByText('archivo.txt')).toBeVisible();
  await expect(window.getByText('Completada')).toBeVisible({ timeout: 15_000 });

  const filePath = path.join(downloadDir, 'archivo.txt');
  await expect.poll(() => existsSync(filePath)).toBe(true);
  expect(readFileSync(filePath, 'utf8')).toContain('contenido de prueba');

  await window.getByRole('button', { name: 'Borrar finalizadas' }).click();
  await expect(window.getByText('No hay descargas todavía.')).toBeVisible();
});
