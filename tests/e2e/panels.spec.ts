import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { closeMada, launchMada, makeTempDir, startTestServer, type TestServer } from './helpers';

let app: ElectronApplication;
let page: Page;
let server: TestServer;

const address = () => page.getByLabel('Barra de direcciones');

test.beforeAll(async () => {
  server = await startTestServer();
  app = (await launchMada()).app;
  page = await app.firstWindow();
  await page.waitForSelector('input[aria-label="Barra de direcciones"]');
});

test.afterAll(async () => {
  await closeMada(app);
  if (server) await server.close();
});

test('historial: registra la visita y permite buscar', async () => {
  await address().fill(server.baseUrl);
  await address().press('Enter');
  await expect(page.locator('[role="tab"][data-active="true"]')).toContainText(
    'Página de prueba',
  );

  await page.getByRole('button', { name: 'Historial' }).click();
  const panel = page.getByRole('complementary', { name: 'Historial' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText('Página de prueba')).toBeVisible();

  const search = page.getByLabel('Buscar en el historial');
  await search.fill('Página');
  await expect(panel.getByText('Página de prueba')).toBeVisible();
  await search.fill('no-existe-esta-consulta');
  await expect(panel.getByText('No hay entradas de historial.')).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar historial' }).click();
});

test('marcadores: añade, crea carpeta y mueve', async () => {
  await page.getByRole('button', { name: 'Marcadores' }).click();
  const panel = page.getByRole('complementary', { name: 'Marcadores' });
  await expect(panel).toBeVisible();

  await page.getByRole('button', { name: 'Añadir esta página' }).click();
  await expect(panel.getByText('Página de prueba')).toBeVisible();

  await page.getByLabel('Nombre de la nueva carpeta').fill('Trabajo');
  await page.getByRole('button', { name: 'Crear carpeta' }).click();
  const folderChip = page.getByRole('button', { name: 'Trabajo', exact: true });
  await expect(folderChip).toBeVisible();

  await page.getByLabel('Mover a carpeta').selectOption({ label: 'Trabajo' });
  await folderChip.click();
  await expect(panel.getByText('Página de prueba')).toBeVisible();

  const importFile = path.join(makeTempDir('mada-import-'), 'bookmarks.html');
  writeFileSync(
    importFile,
    '<DL><p><DT><H3>Importada</H3><DL><p><DT><A HREF="https://importada.example/">Importado</A></DL></DL>',
  );
  await page.locator('input[type="file"]').setInputFiles(importFile);
  await expect(page.getByText('Importación: 1 marcador en 1 carpeta (0 omitidos).')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Importada', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar marcadores' }).click();
});

test('biblioteca: guarda el texto de la página y lo muestra', async () => {
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Abrir biblioteca' }).click();
  const panel = page.getByRole('complementary', { name: 'Biblioteca' });
  await expect(panel).toBeVisible();

  await page.getByRole('button', { name: 'Guardar esta página' }).click();
  await expect(panel.getByText('Página de prueba')).toBeVisible();

  await panel.getByText('Página de prueba').click();
  await expect(panel.locator('pre')).toContainText('Hola');

  await page.getByRole('button', { name: 'Volver' }).click();
  await page.getByRole('button', { name: 'Cerrar biblioteca' }).click();
});

test('ajustes: cambia el buscador y persiste', async () => {
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  await page.getByLabel('Motor de búsqueda').selectOption('custom');
  await page.getByLabel('Plantilla personalizada').fill(`${server.baseUrl}/search?q=%s`);
  await page.getByRole('button', { name: 'Guardar buscador' }).click();
  await expect(page.getByText('Ajustes guardados. El nuevo buscador se aplica al momento.')).toBeVisible();

  await address().fill('hola mundo');
  await address().press('Enter');
  await expect(address()).toHaveValue(`${server.baseUrl}/search?q=hola%20mundo`);

  // Restaurar el buscador por defecto del perfil de prueba.
  await page.getByLabel('Motor de búsqueda').selectOption('duckduckgo');
  await page.getByRole('button', { name: 'Guardar buscador' }).click();
  await page.getByRole('button', { name: 'Cerrar ajustes' }).click();
  await expect(page.getByRole('complementary', { name: 'Ajustes' })).toBeHidden();
});

test('zoom: se aplica a las pestañas y se restaura', async () => {
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  const zoom = page.getByLabel('Zoom de la página');
  await expect(zoom).toHaveValue('1');

  const tabZoomFactors = () =>
    app.evaluate(({ webContents }, baseUrl) => {
      return webContents
        .getAllWebContents()
        .filter((contents) => !contents.isDestroyed() && contents.getURL().startsWith(baseUrl))
        .map((contents) => contents.getZoomFactor());
    }, server.baseUrl);

  await zoom.selectOption('1.5');
  await expect
    .poll(async () => {
      const factors = await tabZoomFactors();
      return factors.length > 0 && factors.every((factor) => Math.abs(factor - 1.5) < 0.01);
    })
    .toBe(true);

  await zoom.selectOption('1');
  await expect
    .poll(async () => {
      const factors = await tabZoomFactors();
      return factors.length > 0 && factors.every((factor) => Math.abs(factor - 1) < 0.01);
    })
    .toBe(true);

  // Un atajo actualiza el mismo selector abierto: la UI refleja el cambio.
  const pressShortcut = async (keyCode: string): Promise<void> => {
    await app.evaluate(
      ({ BrowserWindow }, code) => {
        const contents = BrowserWindow.getAllWindows()[0]?.webContents;
        contents?.sendInputEvent({ type: 'keyDown', keyCode: code, modifiers: ['control'] });
        contents?.sendInputEvent({ type: 'keyUp', keyCode: code, modifiers: ['control'] });
      },
      keyCode,
    );
  };

  await pressShortcut('=');
  await expect(zoom).toHaveValue('1.1');
  await expect
    .poll(async () => {
      const factors = await tabZoomFactors();
      return factors.length > 0 && factors.every((factor) => Math.abs(factor - 1.1) < 0.01);
    })
    .toBe(true);

  // El atajo dentro del contenido web usa la misma ruta persistente.
  await app.evaluate(
    ({ webContents }, baseUrl) => {
      const contents = webContents
        .getAllWebContents()
        .find((candidate) => !candidate.isDestroyed() && candidate.getURL().startsWith(baseUrl));
      for (let i = 0; i < 2; i += 1) {
        contents?.sendInputEvent({ type: 'keyDown', keyCode: '-', modifiers: ['control'] });
        contents?.sendInputEvent({ type: 'keyUp', keyCode: '-', modifiers: ['control'] });
      }
    },
    server.baseUrl,
  );
  await expect(zoom).toHaveValue('0.9');

  await pressShortcut('0');
  await expect(zoom).toHaveValue('1');

  await page.getByRole('button', { name: 'Cerrar ajustes' }).click();
  await expect(page.getByRole('complementary', { name: 'Ajustes' })).toBeHidden();
});

test('privacidad y contraseñas: guarda una credencial y borra el historial', async () => {
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();

  await page.getByLabel('Origen de la credencial').fill(server.baseUrl);
  await page.getByLabel('Usuario de la credencial').fill('tester');
  await page.getByLabel('Contraseña de la credencial').fill('secreto-123');
  await page.getByRole('button', { name: 'Guardar credencial' }).click();
  await expect(page.getByText('Credencial guardada cifrada.')).toBeVisible();
  await expect(page.getByText('tester')).toBeVisible();

  await page.getByRole('button', { name: 'Copiar' }).click();
  await expect(page.getByText('Contraseña copiada al portapapeles.')).toBeVisible();
  const clipboard = await app.evaluate(({ clipboard }) => clipboard.readText());
  expect(clipboard).toBe('secreto-123');

  await page.getByRole('button', { name: 'Borrar datos seleccionados' }).click();
  await expect(page.getByText('Datos borrados.')).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar ajustes' }).click();
  await expect(page.getByRole('complementary', { name: 'Ajustes' })).toBeHidden();

  await page.getByRole('button', { name: 'Historial' }).click();
  await expect(page.getByText('No hay entradas de historial.')).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar historial' }).click();
});

test('perfiles: crea uno nuevo y lo marca para el próximo arranque', async () => {
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  await page.getByLabel('Nombre del nuevo perfil').fill('Trabajo');
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByText('Trabajo')).toBeVisible();

  await page.getByRole('button', { name: 'Usar' }).click();
  await expect(page.getByText('Perfil seleccionado. Reinicia Mada para usarlo.')).toBeVisible();
  await expect(page.getByText('Al reiniciar')).toBeVisible();
});
