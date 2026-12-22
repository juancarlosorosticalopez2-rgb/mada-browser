import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookmarkManager } from '@bookmarks';
import { SettingsManager } from '@settings';
import {
  MAX_SYNC_BOOKMARKS,
  SYNC_FORMAT,
  SYNC_FORMAT_VERSION,
  buildSyncDocument,
  mergeSyncDocument,
  parseSyncDocument,
  serializeSyncDocument,
  type SyncDocument,
} from '@sync';
import { Database, MIGRATIONS } from '@storage';

function validDocument(): SyncDocument {
  return buildSyncDocument({
    folders: [{ id: 1, name: 'Trabajo', createdAt: 1 }],
    bookmarks: [
      {
        id: 1,
        url: 'https://example.com/',
        title: 'Example',
        folderId: 1,
        createdAt: 1,
      },
      {
        id: 2,
        url: 'https://mada.example/',
        title: 'MADA',
        folderId: null,
        createdAt: 2,
      },
    ],
    settings: { searchEngine: 'brave', customSearchTemplate: '' },
    zoomFactor: 1.25,
    appVersion: '0.3.0',
    now: 1_700_000_000_000,
  });
}

describe('buildSyncDocument', () => {
  it('versiona el documento y remapea los ids de carpeta', () => {
    const document = buildSyncDocument({
      folders: [
        { id: 10, name: 'Trabajo', createdAt: 1 },
        { id: 20, name: 'Ocio', createdAt: 2 },
      ],
      bookmarks: [
        { id: 1, url: 'https://example.com/', title: 'Example', folderId: 20, createdAt: 1 },
        { id: 2, url: 'https://mada.example/', title: 'MADA', folderId: null, createdAt: 2 },
        { id: 3, url: 'https://huerfano.example/', title: 'Huérfano', folderId: 99, createdAt: 3 },
      ],
      settings: { searchEngine: 'custom', customSearchTemplate: 'https://search.example/?q=%s' },
      zoomFactor: 1.5,
      appVersion: '0.3.0',
      now: 123,
    });

    expect(document.format).toBe(SYNC_FORMAT);
    expect(document.version).toBe(SYNC_FORMAT_VERSION);
    expect(document.exportedAt).toBe(123);
    expect(document.app).toEqual({ name: 'MADA', version: '0.3.0' });
    expect(document.bookmarks.folders).toEqual([
      { id: 'f1', name: 'Trabajo' },
      { id: 'f2', name: 'Ocio' },
    ]);
    expect(document.bookmarks.items.map((item) => item.folder)).toEqual(['f2', null, null]);
    expect(document.settings).toEqual({
      searchEngine: 'custom',
      customSearchTemplate: 'https://search.example/?q=%s',
      zoomFactor: 1.5,
    });
  });

  it('sólo incluye marcadores y ajustes portables', () => {
    const document = validDocument();
    expect(Object.keys(document).sort()).toEqual([
      'app',
      'bookmarks',
      'exportedAt',
      'format',
      'settings',
      'version',
    ]);
    expect(Object.keys(document.bookmarks).sort()).toEqual(['folders', 'items']);
    const serialized = serializeSyncDocument(document);
    for (const forbidden of ['password', 'historial', 'history', 'cookie', 'session', 'permiso']) {
      expect(serialized.toLowerCase()).not.toContain(forbidden);
    }
  });

  it('normaliza controles y espacios en nombres y títulos', () => {
    const document = buildSyncDocument({
      folders: [{ id: 1, name: '  Tra\u0000bajo  ', createdAt: 1 }],
      bookmarks: [
        { id: 1, url: 'https://example.com/', title: 'Hola\u0007\n mundo', folderId: 1, createdAt: 1 },
      ],
      settings: { searchEngine: 'duckduckgo', customSearchTemplate: '' },
      zoomFactor: 1,
      appVersion: '0.3.0',
    });
    expect(document.bookmarks.folders[0]?.name).toBe('Tra bajo');
    expect(document.bookmarks.items[0]?.title).toBe('Hola mundo');
  });

  it('omite URLs no portables y normaliza ajustes fuera de rango', () => {
    const document = buildSyncDocument({
      folders: [],
      bookmarks: [
        { id: 1, url: 'javascript:alert(1)', title: 'malo', folderId: null, createdAt: 1 },
        { id: 2, url: 'https://ok.example/', title: 'ok', folderId: null, createdAt: 2 },
      ],
      settings: { searchEngine: 'custom', customSearchTemplate: 'sin %s' },
      zoomFactor: 9,
      appVersion: '0.3.0',
    });
    expect(document.bookmarks.items.map((item) => item.url)).toEqual(['https://ok.example/']);
    expect(document.settings).toEqual({
      searchEngine: 'duckduckgo',
      customSearchTemplate: '',
      zoomFactor: 2,
    });
  });
});

describe('parseSyncDocument', () => {
  it('acepta un documento propio serializado (ida y vuelta)', () => {
    const document = validDocument();
    expect(parseSyncDocument(serializeSyncDocument(document))).toEqual(document);
    expect(parseSyncDocument(document)).toEqual(document);
  });

  it('rechaza JSON corrupto y archivos demasiado grandes', () => {
    expect(() => parseSyncDocument('{no-json')).toThrow(/JSON válido/);
    expect(() => parseSyncDocument('x'.repeat(5_000_001))).toThrow(/límite/);
  });

  it('rechaza formatos y versiones desconocidas', () => {
    const document = validDocument();
    expect(() => parseSyncDocument({ ...document, format: 'otro' })).toThrow(/sincronización/);
    expect(() => parseSyncDocument({ ...document, version: 2 })).toThrow(/Versión/);
    expect(() => parseSyncDocument({ ...document, version: '1' })).toThrow(/Versión/);
  });

  it('rechaza esquemas de URL peligrosos', () => {
    for (const url of [
      'javascript:alert(1)',
      'file:///etc/passwd',
      'data:text/html,<script>alert(1)</script>',
      'about:blank',
      'no-es-una-url',
    ]) {
      const document = validDocument();
      document.bookmarks.items = [{ url, title: 'malo', folder: null }];
      expect(() => parseSyncDocument(document)).toThrow(/http\(s\)/);
    }
  });

  it('rechaza carpetas con nombres fuera de límites o ids duplicados', () => {
    const longName = validDocument();
    longName.bookmarks.folders = [{ id: 'f1', name: 'x'.repeat(81) }];
    expect(() => parseSyncDocument(longName)).toThrow(/límite/);

    const control = validDocument();
    control.bookmarks.folders = [{ id: 'f1', name: 'a\u0000b' }];
    expect(() => parseSyncDocument(control)).toThrow(/control/);

    const empty = validDocument();
    empty.bookmarks.folders = [{ id: 'f1', name: '   ' }];
    expect(() => parseSyncDocument(empty)).toThrow(/vacío/);

    const duplicate = validDocument();
    duplicate.bookmarks.folders = [
      { id: 'f1', name: 'Uno' },
      { id: 'f1', name: 'Dos' },
    ];
    expect(() => parseSyncDocument(duplicate)).toThrow(/duplicado/);

    const invalidId = validDocument();
    invalidId.bookmarks.folders = [{ id: 'f 1', name: 'Uno' }];
    expect(() => parseSyncDocument(invalidId)).toThrow(/caracteres/);
  });

  it('rechaza referencias a carpetas inexistentes', () => {
    const document = validDocument();
    document.bookmarks.items = [{ url: 'https://example.com/', title: 'x', folder: 'f9' }];
    expect(() => parseSyncDocument(document)).toThrow(/inexistente/);
  });

  it('rechaza listas desmesuradas y tipos incorrectos', () => {
    const tooMany = validDocument();
    tooMany.bookmarks.items = Array.from({ length: MAX_SYNC_BOOKMARKS + 1 }, (_value, index) => ({
      url: `https://example.com/${index}`,
      title: '',
      folder: null,
    }));
    expect(() => parseSyncDocument(tooMany)).toThrow(/límite/);

    const document = validDocument();
    expect(() =>
      parseSyncDocument({ ...document, bookmarks: { folders: 'x', items: [] } }),
    ).toThrow(/lista/);
    expect(() =>
      parseSyncDocument({ ...document, bookmarks: { folders: [], items: 'x' } }),
    ).toThrow(/lista/);
    expect(() =>
      parseSyncDocument({ ...document, bookmarks: { folders: [], items: [42] } }),
    ).toThrow(/objeto/);
  });

  it('rechaza ajustes inválidos', () => {
    const engine = validDocument();
    engine.settings.searchEngine = 'inventado' as never;
    expect(() => parseSyncDocument(engine)).toThrow(/Buscador/);

    const template = validDocument();
    template.settings.customSearchTemplate = 'sin %s';
    expect(() => parseSyncDocument(template)).toThrow(/plantilla/);

    const custom = validDocument();
    custom.settings.searchEngine = 'custom';
    custom.settings.customSearchTemplate = '';
    expect(() => parseSyncDocument(custom)).toThrow(/personalizado/);

    for (const zoomFactor of [0.49, 2.01, Number.NaN, Number.POSITIVE_INFINITY]) {
      const zoom = validDocument();
      zoom.settings.zoomFactor = zoomFactor;
      expect(() => parseSyncDocument(zoom)).toThrow(/zoom/);
    }
  });
});

describe('mergeSyncDocument', () => {
  let database: Database;
  let bookmarks: BookmarkManager;
  let settings: SettingsManager;

  beforeEach(() => {
    database = new Database(':memory:');
    database.migrate(MIGRATIONS);
    bookmarks = new BookmarkManager(database);
    settings = new SettingsManager(database);
  });

  const dependencies = () => ({ database, bookmarks, settings });

  it('fusiona carpetas por nombre, remapea ids y aplica ajustes', () => {
    const existing = bookmarks.createFolder('trabajo');
    const document = buildSyncDocument({
      folders: [
        { id: 1, name: 'Trabajo', createdAt: 1 },
        { id: 2, name: 'Nueva', createdAt: 2 },
      ],
      bookmarks: [
        { id: 1, url: 'https://a.example/', title: 'A', folderId: 1, createdAt: 1 },
        { id: 2, url: 'https://b.example/', title: 'B', folderId: 2, createdAt: 2 },
        { id: 3, url: 'https://c.example/', title: 'C', folderId: null, createdAt: 3 },
      ],
      settings: { searchEngine: 'custom', customSearchTemplate: 'https://search.example/?q=%s' },
      zoomFactor: 1.5,
      appVersion: '0.3.0',
    });

    const result = mergeSyncDocument(document, dependencies());

    expect(result).toEqual({
      foldersCreated: 1,
      bookmarksImported: 3,
      bookmarksSkipped: 0,
      settingsApplied: true,
      zoomFactor: 1.5,
    });
    expect(bookmarks.listFolders().map((folder) => folder.name).sort()).toEqual([
      'Nueva',
      'trabajo',
    ]);
    const stored = bookmarks.list();
    expect(stored.find((item) => item.url === 'https://a.example/')?.folderId).toBe(existing.id);
    const newFolder = bookmarks.listFolders().find((folder) => folder.name === 'Nueva');
    expect(stored.find((item) => item.url === 'https://b.example/')?.folderId).toBe(newFolder?.id);
    expect(stored.find((item) => item.url === 'https://c.example/')?.folderId).toBeNull();
    expect(settings.getAll()).toEqual({
      searchEngine: 'custom',
      customSearchTemplate: 'https://search.example/?q=%s',
    });
    expect(settings.getZoomFactor()).toBe(1.5);
  });

  it('no duplica al importar dos veces y omite repetidos del mismo archivo', () => {
    const document = buildSyncDocument({
      folders: [],
      bookmarks: [
        { id: 1, url: 'https://a.example/', title: 'A', folderId: null, createdAt: 1 },
        { id: 2, url: 'https://a.example/', title: 'A otra vez', folderId: null, createdAt: 2 },
      ],
      settings: { searchEngine: 'duckduckgo', customSearchTemplate: '' },
      zoomFactor: 1,
      appVersion: '0.3.0',
    });

    expect(mergeSyncDocument(document, dependencies())).toMatchObject({
      bookmarksImported: 1,
      bookmarksSkipped: 1,
    });
    expect(mergeSyncDocument(document, dependencies())).toMatchObject({
      foldersCreated: 0,
      bookmarksImported: 0,
      bookmarksSkipped: 2,
    });
    expect(bookmarks.count()).toBe(1);
  });

  it('revierte todo si falla la aplicación de ajustes', () => {
    const document = buildSyncDocument({
      folders: [{ id: 1, name: 'Nueva', createdAt: 1 }],
      bookmarks: [{ id: 1, url: 'https://a.example/', title: 'A', folderId: 1, createdAt: 1 }],
      settings: { searchEngine: 'brave', customSearchTemplate: '' },
      zoomFactor: 1.25,
      appVersion: '0.3.0',
    });
    vi.spyOn(settings, 'applyPortable').mockImplementation(() => {
      throw new Error('fallo simulado');
    });

    expect(() => mergeSyncDocument(document, dependencies())).toThrow('fallo simulado');
    expect(bookmarks.count()).toBe(0);
    expect(bookmarks.listFolders()).toEqual([]);
    expect(settings.getAll().searchEngine).toBe('duckduckgo');
    expect(settings.getZoomFactor()).toBe(1);
  });
});
