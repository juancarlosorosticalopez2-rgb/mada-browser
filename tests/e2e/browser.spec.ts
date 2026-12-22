import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { closeMada, launchMada, startTestServer, type TestServer } from './helpers';

let app: ElectronApplication;
let window: Page;
let server: TestServer;
let baseUrl: string;

test.beforeAll(async () => {
  server = await startTestServer();
  baseUrl = server.baseUrl;

  app = (await launchMada()).app;
  window = await app.firstWindow();
  await window.waitForSelector('input[aria-label="Barra de direcciones"]');
});

test.afterAll(async () => {
  await closeMada(app);
  if (server) await server.close();
});

function windowTitle(): Promise<string | undefined> {
  return app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getTitle());
}

async function pressShortcut(
  keyCode: string,
  modifiers: Array<'control' | 'shift'> = [],
): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, input) => {
      const contents = BrowserWindow.getAllWindows()[0]?.webContents;
      contents?.sendInputEvent({ type: 'keyDown', keyCode: input.keyCode, modifiers: input.modifiers });
      contents?.sendInputEvent({ type: 'keyUp', keyCode: input.keyCode, modifiers: input.modifiers });
    },
    { keyCode, modifiers },
  );
}

test('navega a una página real, cambia de dirección y usa atrás', async () => {
  const addressInput = window.getByLabel('Barra de direcciones');

  await addressInput.fill(baseUrl);
  await addressInput.press('Enter');
  await expect.poll(windowTitle).toContain('Página de prueba');
  await expect(addressInput).toHaveValue(`${baseUrl}/`);

  await addressInput.fill(`${baseUrl}/second`);
  await addressInput.press('Enter');
  await expect.poll(windowTitle).toContain('Segunda página');

  const backButton = window.getByRole('button', { name: 'Atrás' });
  await expect(backButton).toBeEnabled();
  await backButton.click();
  await expect.poll(windowTitle).toContain('Página de prueba');
});

test('la página de inicio y el cambio de tema son funcionales', async () => {
  await window.getByRole('button', { name: 'Inicio' }).click();
  await expect(window.getByRole('img', { name: 'MADA' })).toBeVisible();

  const html = window.locator('html');
  const before = await html.getAttribute('data-theme');
  await window.getByRole('button', { name: /Cambiar a tema/ }).click();
  await expect(html).toHaveAttribute('data-theme', before === 'dark' ? 'light' : 'dark');
});

test('busca texto dentro de la página', async () => {
  const addressInput = window.getByLabel('Barra de direcciones');
  await addressInput.fill(baseUrl);
  await addressInput.press('Enter');
  await expect.poll(windowTitle).toContain('Página de prueba');

  await pressShortcut('f', ['control']);
  const findInput = window.getByLabel('Buscar en la página');
  await expect(findInput).toBeVisible();
  await findInput.fill('Hola');
  await expect(window.getByText('1/1')).toBeVisible();

  await window.getByRole('button', { name: 'Cerrar búsqueda' }).click();
  await expect(findInput).toBeHidden();
});

test('carga un sitio real en Internet', async () => {
  test.skip(process.env.MADA_ONLINE_TESTS !== '1', 'Requiere conexión a Internet');
  const addressInput = window.getByLabel('Barra de direcciones');
  await addressInput.fill('https://example.com');
  await addressInput.press('Enter');
  await expect.poll(windowTitle, { timeout: 30_000 }).toContain('Example Domain');
  await expect(addressInput).toHaveValue('https://example.com/');
  await expect(window.getByTitle('Conexión segura (HTTPS)')).toBeVisible();
});
