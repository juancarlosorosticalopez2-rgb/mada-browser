import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import {
  launchMada,
  startTestServer,
  waitForNewUiWindow,
  type TestServer,
} from './helpers';

let app: ElectronApplication;
let page: Page;
let server: TestServer;

const tabs = () => page.locator('[role="tab"]');
const activeTab = () => page.locator('[role="tab"][data-active="true"]');
const address = () => page.getByLabel('Barra de direcciones');

async function pressKey(
  keyCode: string,
  modifiers: Array<'control' | 'shift' | 'alt'> = [],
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

async function pageWithUrl(fragment: string): Promise<Page> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    for (const candidate of app.windows()) {
      if (candidate.url().includes(fragment)) return candidate;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`No se encontró la página ${fragment}`);
}

test.beforeAll(async () => {
  server = await startTestServer();
  app = (await launchMada()).app;
  page = await app.firstWindow();
  await page.waitForSelector('input[aria-label="Barra de direcciones"]');
});

test.afterAll(async () => {
  if (app) await app.close().catch(() => undefined);
  if (server) await server.close();
});

test('crea pestañas, navega y cambia entre ellas', async () => {
  await expect(tabs()).toHaveCount(1);

  await page.getByRole('button', { name: 'Nueva pestaña', exact: true }).click();
  await expect(tabs()).toHaveCount(2);
  await expect(address()).toBeFocused();

  await address().fill(server.baseUrl);
  await address().press('Enter');
  await expect(activeTab()).toContainText('Página de prueba');
  await expect(address()).toHaveValue(`${server.baseUrl}/`);

  await tabs().nth(0).click();
  await expect(address()).toHaveValue('');
  await expect(page.getByRole('img', { name: 'MADA' })).toBeVisible();

  await tabs().nth(1).click();
  await expect(address()).toHaveValue(`${server.baseUrl}/`);
});

test('duplica, reordena, cierra y reabre pestañas', async () => {
  const sourceId = await activeTab().getAttribute('data-tab-id');
  if (!sourceId) throw new Error('La pestaña activa no tiene id');

  await page.evaluate((tabId) => window.mada.duplicateTab(tabId), sourceId);
  await expect(tabs()).toHaveCount(3);

  const ids = await tabs().evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('data-tab-id')),
  );
  expect(ids[1]).toBe(sourceId);
  const duplicatedId = ids[2];
  expect(duplicatedId).not.toBe(sourceId);
  if (!duplicatedId) throw new Error('La pestaña duplicada no tiene id');

  await tabs().nth(2).dragTo(tabs().nth(0));
  await expect.poll(async () => tabs().first().getAttribute('data-tab-id')).toBe(duplicatedId);

  await activeTab().getByRole('button', { name: /Cerrar/ }).click();
  await expect(tabs()).toHaveCount(2);

  await page.evaluate(() => window.mada.reopenClosedTab());
  await expect(tabs()).toHaveCount(3);
});

test('los atajos de teclado de pestañas funcionan', async () => {
  const before = await tabs().count();

  await pressKey('t', ['control']);
  await expect(tabs()).toHaveCount(before + 1);
  await expect(address()).toBeFocused();

  await pressKey('w', ['control']);
  await expect(tabs()).toHaveCount(before);
});

test('las ventanas emergentes se abren como pestañas', async () => {
  await address().fill(`${server.baseUrl}/popup`);
  await address().press('Enter');
  await expect(activeTab()).toContainText('Popup');

  const before = await tabs().count();
  const contentPage = await pageWithUrl('/popup');
  await contentPage.click('#open');

  await expect(tabs()).toHaveCount(before + 1);
  await expect(activeTab()).toContainText('Segunda página');
});

test('abre una ventana privada sin registrar historial', async () => {
  const existingWindows = app.windows();
  await app.evaluate(({ Menu }) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById('menu-new-private-window');
    if (!item?.click) throw new Error('No se encontró la acción Nueva ventana privada');
    item.click(item, undefined, {} as never);
  });

  const privatePage = await waitForNewUiWindow(app, existingWindows);
  await expect(privatePage.getByText('Privado', { exact: true })).toBeVisible();

  const uniqueUrl = `${server.baseUrl}/private-${Date.now()}`;
  const privateAddress = privatePage.getByLabel('Barra de direcciones');
  await privateAddress.fill(uniqueUrl);
  await privateAddress.press('Enter');
  await expect(privatePage.locator('[role="tab"][data-active="true"]')).toContainText(
    'Página de prueba',
  );

  const historyMatches = await privatePage.evaluate(
    async (query) => (await window.mada.getHistory(query)).length,
    uniqueUrl,
  );
  expect(historyMatches).toBe(0);

  await app.evaluate(({ BrowserWindow }) => {
    const windows = BrowserWindow.getAllWindows();
    windows[windows.length - 1]?.close();
  });
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length))
    .toBe(1);
});

test('abre una segunda ventana', async () => {
  const windowCount = () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);

  await expect.poll(windowCount).toBe(1);

  const existingWindows = app.windows();
  await app.evaluate(({ Menu }) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById('menu-new-window');
    if (!item?.click) throw new Error('No se encontró la acción Nueva ventana');
    item.click(item, undefined, {} as never);
  });
  const second = await waitForNewUiWindow(app, existingWindows);
  await expect(second.getByLabel('Barra de direcciones')).toBeVisible();
  await expect.poll(windowCount).toBe(2);

  await app.evaluate(({ BrowserWindow }) => {
    const windows = BrowserWindow.getAllWindows();
    windows[windows.length - 1]?.close();
  });
  await expect.poll(windowCount).toBe(1);
});
