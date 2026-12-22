import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { closeMada, getUiWindow, launchMada, startTestServer, type TestServer } from './helpers';

interface FakeOllama {
  baseUrl: string;
  generateRequests: Array<Record<string, unknown>>;
  close(): Promise<void>;
}

async function startFakeOllama(): Promise<FakeOllama> {
  const generateRequests: Array<Record<string, unknown>> = [];
  const server = http.createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/api/tags') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ models: [{ name: 'mada-e2e:latest' }] }));
      return;
    }
    if (request.method === 'POST' && request.url === '/api/generate') {
      let body = '';
      request.on('data', (chunk: Buffer) => {
        body += chunk.toString('utf8');
      });
      request.on('end', () => {
        generateRequests.push(JSON.parse(body) as Record<string, unknown>);
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({
            model: 'mada-e2e:latest',
            response: 'Resumen simulado: la página saluda con Hola.',
            done: true,
          }),
        );
      });
      return;
    }
    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('no encontrado');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    generateRequests,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

let app: ElectronApplication;
let page: Page;
let server: TestServer;
let ollama: FakeOllama;

test.beforeAll(async () => {
  server = await startTestServer();
  ollama = await startFakeOllama();
  app = (await launchMada()).app;
  page = await getUiWindow(app);
});

test.afterAll(async () => {
  await closeMada(app);
  if (server) await server.close();
  if (ollama) await ollama.close();
});

test('IA local: configura Ollama, resume la página activa y muestra la respuesta', async () => {
  const address = page.getByLabel('Barra de direcciones');
  await address.fill(server.baseUrl);
  await address.press('Enter');
  await expect(page.locator('[role="tab"][data-active="true"]')).toContainText('Página de prueba');

  await page.getByRole('button', { name: 'IA local' }).click();
  const panel = page.getByRole('complementary', { name: 'IA local' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText('IA local opcional', { exact: false })).toBeVisible();

  await panel.getByLabel('URL de Ollama').fill(ollama.baseUrl);
  await panel.getByRole('button', { name: 'Listar modelos' }).click();
  await expect(panel.getByLabel('Modelo de Ollama')).toHaveValue('mada-e2e:latest');
  await expect(panel.getByText('1 modelo disponible.')).toBeVisible();

  await panel.getByRole('button', { name: 'Resumir página activa' }).click();
  await expect(panel.getByLabel('Respuesta de la IA')).toContainText('Resumen simulado');

  expect(ollama.generateRequests).toHaveLength(1);
  const request = ollama.generateRequests[0] ?? {};
  expect(request.stream).toBe(false);
  expect(request.model).toBe('mada-e2e:latest');
  expect(String(request.prompt)).toContain('Hola');

  // Si Ollama no está disponible, el error es comprensible y el navegador sigue.
  const dead = await startFakeOllama();
  await dead.close();
  await panel.getByLabel('URL de Ollama').fill(dead.baseUrl);
  await panel.getByRole('button', { name: 'Resumir página activa' }).click();
  await expect(panel.getByRole('alert')).toContainText('No se pudo conectar con Ollama');
  await expect(address).toBeVisible();
});
