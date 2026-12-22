import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_PROMPT_LENGTH,
  OllamaClient,
  OllamaError,
  analyzeDocument,
  buildComparisonPrompt,
  buildSummaryPrompt,
  cleanText,
  compareSources,
  isValidOllamaModel,
  parseOllamaBaseUrl,
  summarizeText,
} from '@ai-local';

const servers: http.Server[] = [];

async function startServer(handler: http.RequestListener): Promise<string> {
  const server = http.createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

function readBody(request: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk: Buffer) => {
      body += chunk.toString('utf8');
    });
    request.on('end', () => resolve(body));
    request.on('error', reject);
  });
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
          server.closeAllConnections();
        }),
    ),
  );
});

describe('parseOllamaBaseUrl', () => {
  it('acepta loopback HTTP y normaliza el origen', () => {
    expect(parseOllamaBaseUrl('http://127.0.0.1:11434')).toBe('http://127.0.0.1:11434');
    expect(parseOllamaBaseUrl('http://localhost:11434/')).toBe('http://localhost:11434');
    expect(parseOllamaBaseUrl('http://[::1]:11434')).toBe('http://[::1]:11434');
    expect(parseOllamaBaseUrl('  http://127.0.0.1:11434  ')).toBe('http://127.0.0.1:11434');
  });

  it('rechaza cualquier destino que no sea loopback', () => {
    for (const value of [
      '',
      'no-es-una-url',
      'https://127.0.0.1:11434',
      'http://192.168.1.10:11434',
      'http://10.0.0.1:11434',
      'http://localhost.evil.com:11434',
      'http://127.0.0.1.evil.com:11434',
      'http://127.0.0.1@evil.com',
      'http://evil.com/127.0.0.1',
      'http://[::2]:11434',
      'http://127.0.0.1:11434/api',
      'http://127.0.0.1:11434?x=1',
      'http://127.0.0.1:11434#fragmento',
      'http://usuario:clave@127.0.0.1:11434',
      'file:///etc/passwd',
    ]) {
      expect(parseOllamaBaseUrl(value), value).toBeNull();
    }
  });
});

describe('isValidOllamaModel', () => {
  it('acepta el formato de Ollama y la cadena vacía', () => {
    expect(isValidOllamaModel('')).toBe(true);
    expect(isValidOllamaModel('llama3.2:latest')).toBe(true);
    expect(isValidOllamaModel('library/qwen2.5-coder:7b')).toBe(true);
    expect(isValidOllamaModel('modelo_Q4_K_M')).toBe(true);
  });

  it('rechaza nombres con espacios, controles o demasiado largos', () => {
    for (const value of [' modelo', 'a b', 'a\u0000b', '/modelo', 'x'.repeat(201)]) {
      expect(isValidOllamaModel(value), value).toBe(false);
    }
  });
});

describe('OllamaClient.listModels', () => {
  it('lee /api/tags, descarta entradas inválidas y ordena sin duplicados', async () => {
    let requestedPath = '';
    const url = await startServer((request, response) => {
      requestedPath = request.url ?? '';
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          models: [
            { name: 'zeta:latest' },
            { name: 'alfa:7b' },
            { name: 'zeta:latest' },
            { name: '' },
            { name: 42 },
            {},
          ],
        }),
      );
    });
    const client = new OllamaClient({ baseUrl: url });
    await expect(client.listModels()).resolves.toEqual(['alfa:7b', 'zeta:latest']);
    expect(requestedPath).toBe('/api/tags');
  });

  it('falla con invalid-response si la forma no es la esperada', async () => {
    const url = await startServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ models: 'no-es-una-lista' }));
    });
    const client = new OllamaClient({ baseUrl: url });
    await expect(client.listModels()).rejects.toMatchObject({
      name: 'OllamaError',
      code: 'invalid-response',
    });
  });
});

describe('OllamaClient.generate', () => {
  it('envía stream:false y devuelve el texto limpio', async () => {
    let received: unknown = null;
    const url = await startServer((request, response) => {
      void readBody(request).then((body) => {
        received = JSON.parse(body);
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ response: '  Respuesta local  ', done: true }));
      });
    });
    const client = new OllamaClient({ baseUrl: url, model: 'mada-test:latest' });
    await expect(client.generate('Hola')).resolves.toBe('Respuesta local');
    expect(received).toEqual({
      model: 'mada-test:latest',
      prompt: 'Hola',
      stream: false,
    });
  });

  it('exige un modelo elegido', async () => {
    const client = new OllamaClient({ baseUrl: 'http://127.0.0.1:11434' });
    await expect(client.generate('Hola')).rejects.toMatchObject({ code: 'invalid-model' });
  });

  it('rechaza prompts por encima del límite', async () => {
    const client = new OllamaClient({
      baseUrl: 'http://127.0.0.1:11434',
      model: 'mada-test:latest',
    });
    await expect(client.generate('x'.repeat(MAX_PROMPT_LENGTH + 1))).rejects.toMatchObject({
      code: 'invalid-prompt',
    });
  });

  it('tipifica una respuesta HTTP de error', async () => {
    const url = await startServer((_request, response) => {
      response.writeHead(500, { 'content-type': 'text/plain' });
      response.end('fallo');
    });
    const client = new OllamaClient({ baseUrl: url, model: 'mada-test:latest' });
    await expect(client.generate('Hola')).rejects.toMatchObject({
      name: 'OllamaError',
      code: 'http',
      status: 500,
    });
  });

  it('tipifica un JSON inválido', async () => {
    const url = await startServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('esto no es json');
    });
    const client = new OllamaClient({ baseUrl: url, model: 'mada-test:latest' });
    await expect(client.generate('Hola')).rejects.toMatchObject({ code: 'invalid-response' });
  });

  it('tipifica una respuesta vacía', async () => {
    const url = await startServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ response: '   ', done: true }));
    });
    const client = new OllamaClient({ baseUrl: url, model: 'mada-test:latest' });
    await expect(client.generate('Hola')).rejects.toMatchObject({ code: 'invalid-response' });
  });

  it('aborta con timeout cuando el servidor no responde a tiempo', async () => {
    const url = await startServer((_request, response) => {
      setTimeout(() => {
        if (!response.writableEnded) {
          response.writeHead(200, { 'content-type': 'application/json' });
          response.end(JSON.stringify({ response: 'tarde' }));
        }
      }, 300);
    });
    const client = new OllamaClient({
      baseUrl: url,
      model: 'mada-test:latest',
      timeoutMs: 40,
    });
    await expect(client.generate('Hola')).rejects.toMatchObject({
      name: 'OllamaError',
      code: 'timeout',
    });
  });

  it('tipifica un fallo de red', async () => {
    const url = await startServer((_request, response) => {
      response.end();
    });
    // Se cierra el servidor para que el puerto rechace la conexión.
    const server = servers.pop();
    await new Promise<void>((resolve) => {
      server?.close(() => resolve());
      server?.closeAllConnections();
    });

    const client = new OllamaClient({ baseUrl: url, model: 'mada-test:latest' });
    const error = await client.generate('Hola').catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(OllamaError);
    expect((error as OllamaError).code).toBe('network');
  });
});

describe('prompts y casos de uso', () => {
  it('limpia caracteres de control y líneas repetidas', () => {
    expect(cleanText('  Hola\r\n\r\n\r\nMundo\u0000  ')).toBe('Hola\n\nMundo');
  });

  it('mantiene los prompts dentro del límite', () => {
    const huge = 'palabra '.repeat(20_000);
    expect(buildSummaryPrompt(huge).length).toBeLessThanOrEqual(MAX_PROMPT_LENGTH);
    expect(buildComparisonPrompt(huge, huge).length).toBeLessThanOrEqual(MAX_PROMPT_LENGTH);
  });

  it('resume, analiza y compara usando el cliente', async () => {
    const prompts: string[] = [];
    const url = await startServer((request, response) => {
      void readBody(request).then((body) => {
        prompts.push((JSON.parse(body) as { prompt: string }).prompt);
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ response: `respuesta-${prompts.length}`, done: true }));
      });
    });
    const client = new OllamaClient({ baseUrl: url, model: 'mada-test:latest' });

    await expect(summarizeText(client, 'La página habla de MADA.')).resolves.toBe('respuesta-1');
    await expect(analyzeDocument(client, 'Documento con datos.')).resolves.toBe('respuesta-2');
    await expect(compareSources(client, 'Fuente A', 'Fuente B')).resolves.toBe('respuesta-3');

    expect(prompts[0]).toContain('La página habla de MADA.');
    expect(prompts[0]).toContain('Resume');
    expect(prompts[1]).toContain('Documento con datos.');
    expect(prompts[1]).toContain('Analiza');
    expect(prompts[2]).toContain('Fuente A');
    expect(prompts[2]).toContain('Fuente B');
    expect(prompts[2]).toContain('FUENTE 1');
    expect(prompts[2]).toContain('FUENTE 2');
  });

  it('no llama a Ollama si el texto está vacío', async () => {
    const client = new OllamaClient({
      baseUrl: 'http://127.0.0.1:11434',
      model: 'mada-test:latest',
    });
    await expect(summarizeText(client, '   ')).rejects.toMatchObject({ code: 'invalid-prompt' });
    await expect(analyzeDocument(client, '')).rejects.toMatchObject({ code: 'invalid-prompt' });
    await expect(compareSources(client, 'texto', '  ')).rejects.toMatchObject({
      code: 'invalid-prompt',
    });
  });
});
