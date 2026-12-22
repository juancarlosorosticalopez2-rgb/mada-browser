import {
  DEFAULT_ZOOM_FACTOR,
  MAX_ZOOM_FACTOR,
  MIN_ZOOM_FACTOR,
  isValidSearchTemplate,
  resolveSearchTemplate,
  type AiSettings,
  type BrowserSettings,
  type SearchEngineId,
} from '@shared';
import { DEFAULT_OLLAMA_URL, isValidOllamaModel, parseOllamaBaseUrl } from '@ai-local';
import type { Database } from '@storage';

const KEY_ENGINE = 'search.engine';
const KEY_CUSTOM_TEMPLATE = 'search.customTemplate';
const KEY_ZOOM = 'zoom.factor';
const KEY_AI_URL = 'ai.ollamaUrl';
const KEY_AI_MODEL = 'ai.model';

const ENGINE_IDS: readonly SearchEngineId[] = [
  'duckduckgo',
  'google',
  'bing',
  'brave',
  'custom',
];

function isEngineId(value: string): value is SearchEngineId {
  return (ENGINE_IDS as readonly string[]).includes(value);
}

export class SettingsManager {
  constructor(private readonly database: Database) {}

  getAll(): BrowserSettings {
    const rows = this.database.prepare('SELECT key, value FROM settings').all() as unknown as Array<{
      key: string;
      value: string;
    }>;
    const values = new Map(rows.map((row) => [row.key, row.value]));

    const rawEngine = values.get(KEY_ENGINE) ?? '';
    const searchEngine: SearchEngineId = isEngineId(rawEngine) ? rawEngine : 'duckduckgo';

    return {
      searchEngine,
      customSearchTemplate: values.get(KEY_CUSTOM_TEMPLATE) ?? '',
    };
  }

  getSearchTemplate(): string {
    const settings = this.getAll();
    return resolveSearchTemplate(settings.searchEngine, settings.customSearchTemplate);
  }

  update(settings: BrowserSettings): void {
    if (!isEngineId(settings.searchEngine)) throw new Error('Buscador inválido');
    this.database.transaction(() => {
      this.upsert(KEY_ENGINE, settings.searchEngine);
      this.upsert(KEY_CUSTOM_TEMPLATE, settings.customSearchTemplate.trim());
    });
  }

  /**
   * Factor de zoom guardado. Un valor ausente, corrupto o fuera de rango se
   * normaliza al rango admitido para no dejar la interfaz inutilizable.
   */
  getZoomFactor(): number {
    const row = this.database
      .prepare('SELECT value FROM settings WHERE key = ?')
      .get(KEY_ZOOM) as { value: string } | undefined;
    const raw = row?.value.trim() ?? '';
    const stored = raw === '' ? Number.NaN : Number(raw);
    if (!Number.isFinite(stored)) return DEFAULT_ZOOM_FACTOR;
    return Math.min(Math.max(stored, MIN_ZOOM_FACTOR), MAX_ZOOM_FACTOR);
  }

  setZoomFactor(factor: number): void {
    if (!Number.isFinite(factor) || factor < MIN_ZOOM_FACTOR || factor > MAX_ZOOM_FACTOR) {
      throw new Error('Factor de zoom inválido');
    }
    this.upsert(KEY_ZOOM, String(factor));
  }

  /**
   * Ajustes de IA local. Un endpoint guardado corrupto o no loopback cae al
   * valor por defecto; un modelo inválido se ignora en lugar de romper la UI.
   */
  getAiSettings(): AiSettings {
    const ollamaUrl = parseOllamaBaseUrl(this.read(KEY_AI_URL) ?? '') ?? DEFAULT_OLLAMA_URL;
    const rawModel = this.read(KEY_AI_MODEL) ?? '';
    const model = isValidOllamaModel(rawModel) ? rawModel.trim() : '';
    return { ollamaUrl, model };
  }

  updateAiSettings(settings: AiSettings): void {
    const ollamaUrl = parseOllamaBaseUrl(settings.ollamaUrl);
    if (!ollamaUrl) {
      throw new Error(
        'La URL de Ollama debe apuntar a loopback (http://127.0.0.1, http://localhost o http://[::1])',
      );
    }
    const model = settings.model.trim();
    if (!isValidOllamaModel(model)) throw new Error('Modelo de Ollama inválido');
    this.database.transaction(() => {
      this.upsert(KEY_AI_URL, ollamaUrl);
      this.upsert(KEY_AI_MODEL, model);
    });
  }

  /**
   * Aplica ajustes portables (buscador, plantilla y zoom) sin abrir una
   * transacción propia: la usa la importación de sincronización, que ya
   * envuelve la operación completa en una transacción atómica.
   */
  applyPortable(input: {
    searchEngine: SearchEngineId;
    customSearchTemplate: string;
    zoomFactor: number;
  }): void {
    if (!isEngineId(input.searchEngine)) throw new Error('Buscador inválido');
    const template = input.customSearchTemplate.trim();
    if (template.length > 2_048) throw new Error('Plantilla de búsqueda inválida');
    if (template !== '' && !isValidSearchTemplate(template)) {
      throw new Error('La plantilla personalizada debe ser http(s) y contener %s');
    }
    if (input.searchEngine === 'custom' && !isValidSearchTemplate(template)) {
      throw new Error('El buscador personalizado necesita una plantilla válida');
    }
    if (
      !Number.isFinite(input.zoomFactor) ||
      input.zoomFactor < MIN_ZOOM_FACTOR ||
      input.zoomFactor > MAX_ZOOM_FACTOR
    ) {
      throw new Error('Factor de zoom inválido');
    }

    this.upsert(KEY_ENGINE, input.searchEngine);
    this.upsert(KEY_CUSTOM_TEMPLATE, template);
    this.upsert(KEY_ZOOM, String(input.zoomFactor));
  }

  private read(key: string): string | null {
    const row = this.database.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value ?? null;
  }

  private upsert(key: string, value: string): void {
    this.database
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, value);
  }
}
