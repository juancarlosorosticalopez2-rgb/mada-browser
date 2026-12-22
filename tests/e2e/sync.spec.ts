import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import {
  closeMada,
  getUiWindow,
  launchMada,
  makeTempDir,
  startTestServer,
  type TestServer,
} from './helpers';

let app: ElectronApplication;
let page: Page;
let server: TestServer;

test.beforeAll(async () => {
  server = await startTestServer();
  app = (await launchMada()).app;
  page = await getUiWindow(app);
  await page.waitForSelector('input[aria-label="Barra de direcciones"]');
});

test.afterAll(async () => {
  await closeMada(app);
  if (server) await server.close();
});

test('sincronización local: exporta, importa, aplica ajustes y no duplica', async () => {
  const address = page.getByLabel('Barra de direcciones');
  await address.fill(server.baseUrl);
  await address.press('Enter');
  await expect(page.locator('[role="tab"][data-active="true"]')).toContainText(
    'Página de prueba',
  );

  await page.getByRole('button', { name: 'Marcadores' }).click();
  await page.getByRole('button', { name: 'Añadir esta página' }).click();
  await expect(
    page.getByRole('complementary', { name: 'Marcadores' }).getByText('Página de prueba'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar marcadores' }).click();

  const directory = makeTempDir('mada-sync-');
  const exportPath = path.join(directory, 'mada-sync.json');
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, exportPath);

  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  await page.getByRole('button', { name: 'Exportar datos' }).click();
  await expect(page.getByText(/^Exportado: 1 marcador en 0 carpetas/)).toBeVisible();

  const exported = JSON.parse(readFileSync(exportPath, 'utf8')) as {
    format: string;
    version: number;
    bookmarks: { items: Array<{ url: string }> };
  };
  expect(exported.format).toBe('mada-sync');
  expect(exported.version).toBe(1);
  expect(
    exported.bookmarks.items.some((item) => item.url.startsWith(server.baseUrl)),
  ).toBe(true);
  expect(exported).not.toHaveProperty('history');
  expect(exported).not.toHaveProperty('credentials');

  const importPath = path.join(directory, 'import.json');
  writeFileSync(
    importPath,
    JSON.stringify({
      format: 'mada-sync',
      version: 1,
      exportedAt: Date.now(),
      app: { name: 'MADA', version: '0.3.0' },
      bookmarks: {
        folders: [{ id: 'f1', name: 'Sincronizada' }],
        items: [
          {
            url: 'https://sincronizada.example/',
            title: 'Sitio sincronizado',
            folder: 'f1',
          },
        ],
      },
      settings: {
        searchEngine: 'brave',
        customSearchTemplate: '',
        zoomFactor: 1.25,
      },
    }),
  );

  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
  }, importPath);

  await page.getByRole('button', { name: 'Importar datos' }).click();
  await expect(
    page.getByText(
      'Importado: 1 marcador en 1 carpeta nueva (0 omitidos por duplicado). Ajustes aplicados.',
    ),
  ).toBeVisible();
  await expect(page.getByLabel('Motor de búsqueda')).toHaveValue('brave');
  await expect(page.getByLabel('Zoom de la página')).toHaveValue('1.25');

  // Un segundo import del mismo archivo no duplica nada.
  await page.getByRole('button', { name: 'Importar datos' }).click();
  await expect(
    page.getByText(
      'Importado: 0 marcadores en 0 carpetas nuevas (1 omitido por duplicado). Ajustes aplicados.',
    ),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Marcadores' }).click();
  const bookmarksPanel = page.getByRole('complementary', { name: 'Marcadores' });
  await expect(bookmarksPanel.getByRole('button', { name: 'Sincronizada', exact: true })).toBeVisible();
  await expect(bookmarksPanel.getByText('Sitio sincronizado')).toBeVisible();
});
