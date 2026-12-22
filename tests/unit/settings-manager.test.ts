import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsManager } from '@settings';
import { Database, MIGRATIONS } from '@storage';
import { DEFAULT_OLLAMA_URL } from '@shared';

let database: Database;
let settings: SettingsManager;

beforeEach(() => {
  database = new Database(':memory:');
  database.migrate(MIGRATIONS);
  settings = new SettingsManager(database);
});

describe('SettingsManager', () => {
  it('usa DuckDuckGo por defecto', () => {
    expect(settings.getAll()).toEqual({
      searchEngine: 'duckduckgo',
      customSearchTemplate: '',
    });
    expect(settings.getSearchTemplate()).toBe('https://duckduckgo.com/?q=%s');
  });

  it('persiste el buscador elegido', () => {
    settings.update({ searchEngine: 'brave', customSearchTemplate: '' });
    expect(settings.getAll().searchEngine).toBe('brave');
    expect(settings.getSearchTemplate()).toBe('https://search.brave.com/search?q=%s');
  });

  it('usa la plantilla personalizada', () => {
    settings.update({
      searchEngine: 'custom',
      customSearchTemplate: 'https://buscador.local/?q=%s',
    });
    expect(settings.getSearchTemplate()).toBe('https://buscador.local/?q=%s');
  });

  it('cae a DuckDuckGo si la plantilla guardada no es válida', () => {
    database
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?)')
      .run('search.customTemplate', 'no-es-una-url');
    expect(settings.getSearchTemplate()).toBe('https://duckduckgo.com/?q=%s');
  });

  it('rechaza motores desconocidos', () => {
    expect(() =>
      settings.update({
        // @ts-expect-error valor inválido a propósito
        searchEngine: 'inventado',
        customSearchTemplate: '',
      }),
    ).toThrow();
  });

  it('usa zoom 100 % por defecto', () => {
    expect(settings.getZoomFactor()).toBe(1);
  });

  it('persiste el factor de zoom', () => {
    settings.setZoomFactor(1.25);
    expect(settings.getZoomFactor()).toBe(1.25);
    // Se guarda en SQLite bajo su propia clave, no en memoria.
    const persisted = new SettingsManager(database);
    expect(persisted.getZoomFactor()).toBe(1.25);
  });

  it('acota el zoom guardado al rango 50 %–200 %', () => {
    settings.setZoomFactor(0.5);
    expect(settings.getZoomFactor()).toBe(0.5);
    settings.setZoomFactor(2);
    expect(settings.getZoomFactor()).toBe(2);

    database
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('zoom.factor', '9');
    expect(settings.getZoomFactor()).toBe(2);
    database
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('zoom.factor', '0.1');
    expect(settings.getZoomFactor()).toBe(0.5);
    database
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('zoom.factor', 'no-es-un-numero');
    expect(settings.getZoomFactor()).toBe(1);
  });

  it('rechaza factores de zoom inválidos', () => {
    for (const factor of [Number.NaN, Number.POSITIVE_INFINITY, 0.49, 2.01, -1]) {
      expect(() => settings.setZoomFactor(factor)).toThrow();
    }
    expect(settings.getZoomFactor()).toBe(1);
  });

  it('usa los ajustes de IA por defecto', () => {
    expect(settings.getAiSettings()).toEqual({
      ollamaUrl: DEFAULT_OLLAMA_URL,
      model: '',
    });
  });

  it('persiste la URL loopback y el modelo de Ollama', () => {
    settings.updateAiSettings({ ollamaUrl: 'http://localhost:11434', model: 'llama3.2:latest' });
    expect(settings.getAiSettings()).toEqual({
      ollamaUrl: 'http://localhost:11434',
      model: 'llama3.2:latest',
    });
    // Se lee de SQLite, no de memoria.
    const persisted = new SettingsManager(database);
    expect(persisted.getAiSettings()).toEqual({
      ollamaUrl: 'http://localhost:11434',
      model: 'llama3.2:latest',
    });
  });

  it('rechaza endpoints no loopback y modelos inválidos', () => {
    for (const ollamaUrl of [
      'https://127.0.0.1:11434',
      'http://192.168.1.20:11434',
      'http://localhost.evil.com',
      'http://127.0.0.1:11434/api',
    ]) {
      expect(() => settings.updateAiSettings({ ollamaUrl, model: '' })).toThrow();
    }
    expect(() =>
      settings.updateAiSettings({ ollamaUrl: DEFAULT_OLLAMA_URL, model: 'modelo con espacios' }),
    ).toThrow();
    expect(settings.getAiSettings()).toEqual({ ollamaUrl: DEFAULT_OLLAMA_URL, model: '' });
  });

  it('cae a valores seguros si lo guardado está corrupto', () => {
    database
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('ai.ollamaUrl', 'http://evil.example.com:11434');
    database
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('ai.model', 'modelo con espacios');
    expect(settings.getAiSettings()).toEqual({ ollamaUrl: DEFAULT_OLLAMA_URL, model: '' });
  });
});
