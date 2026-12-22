import { expect, test, type ElectronApplication } from '@playwright/test';
import { launchMada, getUiWindow, makeTempDir, startTestServer, type TestServer } from './helpers';

let server: TestServer;
let userDataDir: string;
let firstApp: ElectronApplication | null = null;
let secondApp: ElectronApplication | null = null;

test.beforeAll(async () => {
  server = await startTestServer();
  userDataDir = makeTempDir('mada-session-');
});

test.afterAll(async () => {
  if (firstApp) await firstApp.close().catch(() => undefined);
  if (secondApp) await secondApp.close().catch(() => undefined);
  if (server) await server.close();
});

test('restaura las pestañas tras reiniciar', async () => {
  firstApp = (await launchMada({ userDataDir })).app;
  const firstWindow = await getUiWindow(firstApp);
  await firstWindow.waitForSelector('input[aria-label="Barra de direcciones"]');
  const address = firstWindow.getByLabel('Barra de direcciones');

  await address.fill(server.baseUrl);
  await address.press('Enter');
  await expect
    .poll(() =>
      firstApp?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getTitle()),
    )
    .toContain('Página de prueba');

  await firstWindow.getByRole('button', { name: 'Nueva pestaña', exact: true }).click();
  await expect(address).toBeFocused();
  await expect(address).toHaveValue('');
  await address.fill(`${server.baseUrl}/second`);
  await address.press('Enter');
  await expect
    .poll(() =>
      firstApp?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getTitle()),
    )
    .toContain('Segunda página');

  await firstApp.close();
  firstApp = null;

  secondApp = (await launchMada({ userDataDir })).app;
  const secondWindow = await getUiWindow(secondApp);
  await secondWindow.waitForSelector('input[aria-label="Barra de direcciones"]');

  await expect(secondWindow.locator('[role="tab"]')).toHaveCount(2);
  await expect(secondWindow.getByLabel('Barra de direcciones')).toHaveValue(
    `${server.baseUrl}/second`,
  );
});
