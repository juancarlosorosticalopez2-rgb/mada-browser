import { OllamaError } from './errors';
import { isValidOllamaModel, parseOllamaBaseUrl } from './ollama-endpoint';
import { MAX_PROMPT_LENGTH } from './prompt';

/** Tiempo máximo de una petición a Ollama. */
export const OLLAMA_REQUEST_TIMEOUT_MS = 60_000;

const MAX_TIMEOUT_MS = 600_000;

export interface OllamaClientOptions {
  /** Endpoint base; sólo se admite loopback HTTP. */
  baseUrl: string;
  /** Modelo elegido. Puede faltar para listar modelos. */
  model?: string;
  timeoutMs?: number;
  /** Inyección para pruebas; por defecto se usa `fetch` global. */
  fetchImpl?: typeof fetch;
}

type JsonRecord = Record<string, unknown>;

function isAbortError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const name = (error as { name?: unknown }).name;
  return name === 'TimeoutError' || name === 'AbortError';
}

function asRecord(value: unknown): JsonRecord | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as JsonRecord;
}

/**
 * Cliente mínimo de la API HTTP de Ollama basado en `fetch`, sin dependencias.
 * Nunca sale de loopback y nunca sigue redirecciones.
 */
export class OllamaClient {
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OllamaClientOptions) {
    const baseUrl = parseOllamaBaseUrl(options.baseUrl);
    if (!baseUrl) {
      throw new OllamaError(
        'invalid-endpoint',
        'La URL de Ollama debe ser loopback: http://127.0.0.1, http://localhost o http://[::1].',
      );
    }
    const model = (options.model ?? '').trim();
    if (!isValidOllamaModel(model)) {
      throw new OllamaError('invalid-model', 'El nombre del modelo de Ollama no es válido.');
    }
    const timeoutMs = options.timeoutMs ?? OLLAMA_REQUEST_TIMEOUT_MS;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > MAX_TIMEOUT_MS) {
      throw new RangeError('El timeout de Ollama debe estar entre 1 ms y 10 minutos');
    }

    this.baseUrl = baseUrl;
    this.model = model;
    this.timeoutMs = timeoutMs;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  get endpoint(): string {
    return this.baseUrl;
  }

  get selectedModel(): string {
    return this.model;
  }

  /** `GET /api/tags`: nombres de modelo instalados, ordenados y sin duplicados. */
  async listModels(): Promise<string[]> {
    const payload = await this.request('/api/tags', { method: 'GET' });
    const raw = payload.models;
    if (!Array.isArray(raw)) {
      throw new OllamaError('invalid-response', 'Ollama no devolvió una lista de modelos válida.');
    }
    const names = new Set<string>();
    for (const item of raw) {
      const record = asRecord(item);
      const name = record?.name;
      if (typeof name === 'string' && name !== '' && isValidOllamaModel(name)) names.add(name);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }

  /** `POST /api/generate` sin streaming y con timeout. */
  async generate(prompt: string): Promise<string> {
    if (this.model === '') {
      throw new OllamaError(
        'invalid-model',
        'Elige un modelo de Ollama antes de pedir una respuesta.',
      );
    }
    const cleanPrompt = prompt.trim();
    if (cleanPrompt.length === 0) {
      throw new OllamaError('invalid-prompt', 'El texto para la IA está vacío.');
    }
    if (cleanPrompt.length > MAX_PROMPT_LENGTH) {
      throw new OllamaError(
        'invalid-prompt',
        `El texto supera el límite de ${MAX_PROMPT_LENGTH} caracteres.`,
      );
    }

    const payload = await this.request('/api/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: this.model, prompt: cleanPrompt, stream: false }),
    });

    const response = payload.response;
    if (typeof response !== 'string') {
      throw new OllamaError('invalid-response', 'Ollama no devolvió texto en la respuesta.');
    }
    const text = response.trim();
    if (text === '') {
      throw new OllamaError('invalid-response', 'Ollama devolvió una respuesta vacía.');
    }
    return text;
  }

  private async request(path: string, init: RequestInit): Promise<JsonRecord> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw new OllamaError(
          'timeout',
          `Ollama no respondió en ${Math.round(this.timeoutMs / 1000)} s.`,
          { cause: error },
        );
      }
      throw new OllamaError(
        'network',
        `No se pudo conectar con Ollama en ${this.baseUrl}. Comprueba que está en ejecución.`,
        { cause: error },
      );
    }

    if (!response.ok) {
      throw new OllamaError('http', `Ollama respondió con estado ${response.status}.`, {
        status: response.status,
      });
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      throw new OllamaError('invalid-response', 'Ollama devolvió una respuesta que no es JSON.', {
        cause: error,
      });
    }
    const record = asRecord(payload);
    if (!record) {
      throw new OllamaError('invalid-response', 'Ollama devolvió una respuesta con forma inválida.');
    }
    return record;
  }
}
