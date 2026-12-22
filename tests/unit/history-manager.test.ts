import { beforeEach, describe, expect, it } from 'vitest';
import { HistoryManager } from '@history';
import { Database, MIGRATIONS } from '@storage';

let database: Database;
let history: HistoryManager;

beforeEach(() => {
  database = new Database(':memory:');
  database.migrate(MIGRATIONS);
  history = new HistoryManager(database);
});

describe('HistoryManager', () => {
  it('registra visitas http(s) y las busca', () => {
    history.add('https://example.com/', 'Example');
    history.add('https://developer.mozilla.org/es/', 'MDN en español');

    expect(history.count()).toBe(2);
    expect(history.search('mozilla').map((entry) => entry.title)).toEqual(['MDN en español']);
    expect(history.search('example').map((entry) => entry.url)).toEqual([
      'https://example.com/',
    ]);
    expect(history.search('')).toHaveLength(2);
  });

  it('ignora URLs no navegables', () => {
    history.add('file:///etc/passwd', 'local');
    history.add('javascript:alert(1)', 'x');
    expect(history.count()).toBe(0);
  });

  it('agrupa visitas repetidas cercanas en el tiempo', () => {
    history.add('https://example.com/', 'Example', 1_000);
    history.add('https://example.com/', 'Example actualizado', 2_000);
    expect(history.count()).toBe(1);
    expect(history.recent()[0]?.title).toBe('Example actualizado');
  });

  it('elimina entradas y limpia todo', () => {
    history.add('https://example.com/', 'Example');
    const entry = history.recent()[0];
    expect(entry).toBeDefined();
    history.remove(entry?.id ?? 0);
    expect(history.count()).toBe(0);

    history.add('https://example.com/a', 'A');
    history.add('https://example.com/b', 'B');
    history.clear();
    expect(history.count()).toBe(0);
  });

  it('limita el tamaño de los campos', () => {
    history.add('https://example.com/', 'x'.repeat(5_000));
    expect(history.recent()[0]?.title.length).toBe(2_048);
  });
});
