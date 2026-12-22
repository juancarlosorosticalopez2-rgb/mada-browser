import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { closeMada, launchMada, startTestServer, type TestServer } from './helpers';

let app: ElectronApplication;
let window: Page;
let server: TestServer;

test.beforeAll(async () => {
  server = await startTestServer();
  app = (await launchMada()).app;
  window = await app.firstWindow();
  await window.waitForSelector('input[aria-label="Barra de direcciones"]');
});

test.afterAll(async () => {
  await closeMada(app);
  if (server) await server.close();
});

interface PdfState {
  url: string;
  title: string;
  loading: boolean;
  contentType: string | null;
}

test('abre el visor PDF integrado de Chromium para un PDF servido inline', async () => {
  const pdfUrl = `${server.baseUrl}/documento.pdf`;
  const address = window.getByLabel('Barra de direcciones');

  await address.fill(pdfUrl);
  await address.press('Enter');

  // La navegación se compromete y MADA no sustituye el documento por su error.
  await expect(address).toHaveValue(pdfUrl);
  await expect(window.getByRole('region', { name: 'Error de navegación' })).toHaveCount(0);
  await expect(window.getByText('No se pudo cargar la página')).toHaveCount(0);
  await expect(window.locator('[role="tab"][data-active="true"]')).toContainText('documento.pdf');

  // El WebContents del PDF es un documento real (no HTML) y termina de cargar.
  const pdfState = (): Promise<PdfState | null> =>
    app.evaluate(async ({ webContents }, url) => {
      const contents = webContents
        .getAllWebContents()
        .find((candidate) => !candidate.isDestroyed() && candidate.getURL() === url);
      if (!contents) return null;
      let contentType: string | null = null;
      try {
        contentType = (await contents.executeJavaScript('document.contentType')) as string;
      } catch {
        contentType = null;
      }
      return {
        url: contents.getURL(),
        title: contents.getTitle(),
        loading: contents.isLoadingMainFrame(),
        contentType,
      };
    }, pdfUrl);

  await expect.poll(async () => (await pdfState())?.loading).toBe(false);

  const state = await pdfState();
  expect(state).not.toBeNull();
  expect(state?.url.endsWith('.pdf')).toBe(true);
  expect(state?.title.toLowerCase()).toContain('documento.pdf');
  expect(state?.contentType).toBe('application/pdf');
});
