import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { closeMada, getUiWindow, launchMada, waitForNewUiWindow } from './helpers';

let app: ElectronApplication;
let page: Page;
let extensionDirectory: string;

/** Partición de la sesión de navegación del perfil por defecto (entorno de prueba aislado). */
const DEFAULT_PROFILE_PARTITION = 'persist:mada-profile-default';

test.beforeAll(async () => {
  extensionDirectory = mkdtempSync(path.join(os.tmpdir(), 'mada-extension-'));
  writeFileSync(
    path.join(extensionDirectory, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'MADA E2E Extension',
      version: '1.0.0',
      action: { default_title: 'MADA E2E' },
    }),
  );
  app = (await launchMada()).app;
  page = await getUiWindow(app);
  await page.waitForSelector('input[aria-label="Barra de direcciones"]');
});

test.afterAll(async () => {
  await closeMada(app);
  rmSync(extensionDirectory, { recursive: true, force: true });
});

test('extensiones: carga desde el diálogo nativo, lista y quita', async () => {
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  const section = page.locator('section').filter({ hasText: 'Extensiones (experimental)' });

  // Nada se carga al arrancar: la lista empieza vacía y la sesión no tiene extensiones.
  await expect(section.getByText('No hay extensiones cargadas.')).toBeVisible();
  expect(
    await app.evaluate(
      ({ session }, partition) => session.fromPartition(partition).getAllExtensions().length,
      DEFAULT_PROFILE_PARTITION,
    ),
  ).toBe(0);

  // El renderer nunca elige la ruta: se stubea el diálogo nativo del main.
  await app.evaluate(({ dialog }, directory) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [directory] });
  }, extensionDirectory);

  await section.getByRole('button', { name: 'Cargar extensión' }).click();
  await expect(section.getByText('MADA E2E Extension', { exact: true })).toBeVisible();
  await expect(section.getByText('v1.0.0', { exact: true })).toBeVisible();
  await expect(
    section.getByText('Extensión cargada: MADA E2E Extension 1.0.0.'),
  ).toBeVisible();

  const loaded = await app.evaluate(
    ({ session }, partition) =>
      session
        .fromPartition(partition)
        .getAllExtensions()
        .map((extension) => ({ name: extension.name, version: extension.version })),
    DEFAULT_PROFILE_PARTITION,
  );
  expect(loaded).toEqual([{ name: 'MADA E2E Extension', version: '1.0.0' }]);

  await section.getByRole('button', { name: 'Quitar MADA E2E Extension' }).click();
  await expect(section.getByText('No hay extensiones cargadas.')).toBeVisible();
  await expect(section.getByText('Extensión quitada: MADA E2E Extension.')).toBeVisible();
  expect(
    await app.evaluate(
      ({ session }, partition) => session.fromPartition(partition).getAllExtensions().length,
      DEFAULT_PROFILE_PARTITION,
    ),
  ).toBe(0);

  await page.getByRole('button', { name: 'Cerrar ajustes' }).click();
});

test('extensiones: no se ofrecen en ventanas privadas', async () => {
  const existingWindows = app.windows();
  await app.evaluate(({ Menu }) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById('menu-new-private-window');
    if (!item?.click) throw new Error('No se encontró la acción Nueva ventana privada');
    item.click(item, undefined, {} as never);
  });

  const privatePage = await waitForNewUiWindow(app, existingWindows);
  await privatePage.getByRole('button', { name: 'Ajustes', exact: true }).click();
  const section = privatePage
    .locator('section')
    .filter({ hasText: 'Extensiones (experimental)' });

  await expect(section.getByText('No disponible en ventanas privadas.')).toBeVisible();
  await expect(section.getByRole('button', { name: 'Cargar extensión' })).toHaveCount(0);

  await app.evaluate(({ BrowserWindow }) => {
    const windows = BrowserWindow.getAllWindows();
    windows[windows.length - 1]?.close();
  });
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length))
    .toBe(1);
});
