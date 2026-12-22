import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';

export function makeTempDir(prefix: string): string {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

interface LaunchOptions {
  userDataDir?: string;
  env?: Record<string, string>;
}

/**
 * Lanza la app compilada con un directorio de usuario aislado para no tocar la
 * sesión real del desarrollador.
 */
export async function launchMada(
  options: LaunchOptions = {},
): Promise<{ app: ElectronApplication; userDataDir: string }> {
  const userDataDir = options.userDataDir ?? makeTempDir('mada-e2e-');
  const app = await electron.launch({
    args: ['.'],
    cwd: process.cwd(),
    env: { ...process.env, MADA_USER_DATA_DIR: userDataDir, ...options.env },
  });
  return { app, userDataDir };
}

/**
 * Cierra Electron sin dejar colgado el worker de Playwright. Si el cierre
 * ordenado no termina en 20 s, se fuerza la terminación del proceso.
 */
export async function closeMada(app: ElectronApplication | null): Promise<void> {
  if (!app) return;
  let timer: NodeJS.Timeout | undefined;
  let timedOut = false;
  await Promise.race([
    app.close().catch(() => undefined),
    new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        timedOut = true;
        resolve();
      }, 20_000);
      timer.unref();
    }),
  ]);
  if (timer) clearTimeout(timer);
  if (timedOut) app.process().kill('SIGKILL');
}

export interface TestServer {
  baseUrl: string;
  close(): Promise<void>;
}

async function hasAddressBar(page: Page): Promise<boolean> {
  try {
    return (await page.locator('input[aria-label="Barra de direcciones"]').count()) > 0;
  } catch {
    return false;
  }
}

/**
 * Devuelve la ventana que contiene la interfaz (no las WebContentsView de las
 * pestañas). Tras restaurar una sesión, Playwright puede registrar primero las
 * vistas de contenido, así que no se puede confiar en firstWindow().
 */
export async function getUiWindow(app: ElectronApplication): Promise<Page> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    for (const candidate of app.windows()) {
      if (await hasAddressBar(candidate)) return candidate;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('No se encontró la ventana de la interfaz');
}

/** Espera una ventana de interfaz distinta de las ya conocidas. */
export async function waitForNewUiWindow(
  app: ElectronApplication,
  known: Page[],
): Promise<Page> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    for (const candidate of app.windows()) {
      if (known.includes(candidate)) continue;
      if (await hasAddressBar(candidate)) return candidate;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('No se encontró la nueva ventana de la interfaz');
}

/**
 * PDF mínimo válido (una página con texto) generado con offsets xref reales,
 * para que Chromium lo acepte en su visor integrado.
 */
function buildMinimalPdf(): Buffer {
  const stream = 'BT /F1 24 Tf 72 720 Td (Documento de prueba MADA) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

/** Servidor HTTP local determinista para las pruebas e2e. */
export async function startTestServer(): Promise<TestServer> {
  const pdf = buildMinimalPdf();
  const server = http.createServer((request, response) => {
    const pathname = request.url ?? '/';

    if (pathname === '/documento.pdf') {
      response.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="documento.pdf"',
        'Content-Length': pdf.length,
      });
      response.end(pdf);
      return;
    }

    if (pathname.startsWith('/file.txt')) {
      response.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': 'attachment; filename="archivo.txt"',
      });
      response.end('contenido de prueba\n');
      return;
    }

    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (pathname.startsWith('/popup')) {
      response.end(
        '<!doctype html><html><head><title>Popup</title></head><body><a id="open" href="/second" target="_blank">Abrir</a></body></html>',
      );
    } else if (pathname.startsWith('/second')) {
      response.end(
        '<!doctype html><html><head><title>Segunda página</title></head><body><h1>Segunda</h1><a href="/">Volver</a></body></html>',
      );
    } else {
      response.end(
        '<!doctype html><html><head><title>Página de prueba</title></head><body><h1>Hola</h1><a href="/second">Siguiente</a></body></html>',
      );
    }
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        // Evita que una conexión keep-alive de Electron bloquee el cierre.
        server.closeAllConnections();
      }),
  };
}
