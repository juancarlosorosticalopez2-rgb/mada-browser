import { describe, expect, it } from 'vitest';
import {
  parseAiCompareRequest,
  parseAiSettingsUpdateRequest,
  parseBookmarkAddRequest,
  parseBookmarkMoveRequest,
  parseClearDataRequest,
  parseCredentialCreateRequest,
  parseFolderCreateRequest,
  parseHistoryQueryRequest,
  parseIdRequest,
  parseMoveTabRequest,
  parseNavigateRequest,
  parseNumericIdRequest,
  parsePermissionRevokeRequest,
  parseProfileActivateRequest,
  parseProfileCreateRequest,
  parseSettingsUpdateRequest,
  parseSidePanelRequest,
  parseThemeRequest,
  parseZoomRequest,
} from '@shared';

describe('parseNavigateRequest', () => {
  it('acepta un objeto { url: string } y recorta espacios', () => {
    expect(parseNavigateRequest({ url: '  https://example.com  ' })).toEqual({
      url: 'https://example.com',
    });
  });

  it('rechaza payloads inválidos', () => {
    for (const payload of [
      null,
      undefined,
      'https://example.com',
      [],
      {},
      { url: 42 },
      { url: '' },
      { url: '   ' },
      { url: 'https://example.com', extra: true },
      { url: 'x'.repeat(9000) },
    ]) {
      expect(parseNavigateRequest(payload)).toBeNull();
    }
  });
});

describe('parseThemeRequest', () => {
  it('acepta los temas conocidos', () => {
    expect(parseThemeRequest({ theme: 'dark' })).toEqual({ theme: 'dark' });
    expect(parseThemeRequest({ theme: 'light' })).toEqual({ theme: 'light' });
    expect(parseThemeRequest({ theme: 'system' })).toEqual({ theme: 'system' });
  });

  it('rechaza cualquier otra cosa', () => {
    for (const payload of [null, {}, { theme: 'neon' }, { theme: 1 }, { theme: 'dark', x: 1 }]) {
      expect(parseThemeRequest(payload)).toBeNull();
    }
  });
});

describe('parseIdRequest', () => {
  it('acepta identificadores acotados', () => {
    expect(parseIdRequest({ id: 'abc-123_XYZ' })).toEqual({ id: 'abc-123_XYZ' });
  });

  it('rechaza identificadores vacíos, largos o con caracteres raros', () => {
    for (const payload of [
      null,
      {},
      { id: '' },
      { id: 42 },
      { id: 'a'.repeat(129) },
      { id: 'abc/../def' },
      { id: 'abc def' },
      { id: 'abc', extra: true },
    ]) {
      expect(parseIdRequest(payload)).toBeNull();
    }
  });
});

describe('parseMoveTabRequest', () => {
  it('acepta un índice entero válido', () => {
    expect(parseMoveTabRequest({ id: 'abc', index: 3 })).toEqual({ id: 'abc', index: 3 });
    expect(parseMoveTabRequest({ id: 'abc', index: 0 })).toEqual({ id: 'abc', index: 0 });
  });

  it('rechaza índices inválidos', () => {
    for (const payload of [
      null,
      { id: 'abc' },
      { id: 'abc', index: -1 },
      { id: 'abc', index: 1.5 },
      { id: 'abc', index: 1001 },
      { id: 'abc', index: '3' },
      { id: '', index: 1 },
    ]) {
      expect(parseMoveTabRequest(payload)).toBeNull();
    }
  });
});

describe('parseSidePanelRequest', () => {
  it('acepta los paneles conocidos o null', () => {
    for (const panel of ['downloads', 'history', 'bookmarks', 'settings', 'library', 'ai', null]) {
      expect(parseSidePanelRequest({ panel })).toEqual({ panel });
    }
  });

  it('rechaza paneles desconocidos', () => {
    for (const payload of [null, {}, { panel: 'evil' }, { panel: 'downloads', x: 1 }]) {
      expect(parseSidePanelRequest(payload)).toBeNull();
    }
  });
});

describe('parseNumericIdRequest', () => {
  it('acepta enteros positivos', () => {
    expect(parseNumericIdRequest({ id: 1 })).toEqual({ id: 1 });
  });

  it('rechaza cualquier otra forma', () => {
    for (const payload of [null, {}, { id: 0 }, { id: -1 }, { id: 1.5 }, { id: '1' }, { id: 1, x: 2 }]) {
      expect(parseNumericIdRequest(payload)).toBeNull();
    }
  });
});

describe('parseHistoryQueryRequest', () => {
  it('acepta y recorta la consulta', () => {
    expect(parseHistoryQueryRequest({ query: '  mozilla  ' })).toEqual({ query: 'mozilla' });
    expect(parseHistoryQueryRequest({ query: '' })).toEqual({ query: '' });
  });

  it('rechaza consultas inválidas', () => {
    for (const payload of [null, {}, { query: 42 }, { query: 'x'.repeat(501) }]) {
      expect(parseHistoryQueryRequest(payload)).toBeNull();
    }
  });
});

describe('parseBookmarkAddRequest', () => {
  it('acepta carpeta numérica o null', () => {
    expect(parseBookmarkAddRequest({ folderId: null })).toEqual({ folderId: null });
    expect(parseBookmarkAddRequest({ folderId: 3 })).toEqual({ folderId: 3 });
  });

  it('rechaza carpetas inválidas', () => {
    for (const payload of [null, {}, { folderId: 0 }, { folderId: '3' }, { folderId: null, x: 1 }]) {
      expect(parseBookmarkAddRequest(payload)).toBeNull();
    }
  });
});

describe('parseBookmarkMoveRequest', () => {
  it('acepta id y carpeta válidos', () => {
    expect(parseBookmarkMoveRequest({ id: 2, folderId: null })).toEqual({
      id: 2,
      folderId: null,
    });
  });

  it('rechaza formas inválidas', () => {
    for (const payload of [null, {}, { id: 0, folderId: null }, { id: 2 }, { id: 2, folderId: -1 }]) {
      expect(parseBookmarkMoveRequest(payload)).toBeNull();
    }
  });
});

describe('parseFolderCreateRequest', () => {
  it('acepta nombres razonables', () => {
    expect(parseFolderCreateRequest({ name: '  Trabajo  ' })).toEqual({ name: 'Trabajo' });
  });

  it('rechaza nombres vacíos, largos o con controles', () => {
    for (const payload of [null, {}, { name: '' }, { name: '   ' }, { name: 'x'.repeat(81) }, { name: 'a\u0000b' }]) {
      expect(parseFolderCreateRequest(payload)).toBeNull();
    }
  });
});

describe('parseSettingsUpdateRequest', () => {
  it('acepta motores conocidos', () => {
    expect(
      parseSettingsUpdateRequest({ searchEngine: 'brave', customSearchTemplate: '' }),
    ).toEqual({ searchEngine: 'brave', customSearchTemplate: '' });
  });

  it('exige una plantilla válida para el motor personalizado', () => {
    expect(
      parseSettingsUpdateRequest({
        searchEngine: 'custom',
        customSearchTemplate: 'https://search.example/?q=%s',
      }),
    ).not.toBeNull();
    expect(
      parseSettingsUpdateRequest({ searchEngine: 'custom', customSearchTemplate: 'sin %s' }),
    ).toBeNull();
  });

  it('rechaza motores desconocidos', () => {
    expect(
      parseSettingsUpdateRequest({ searchEngine: 'inventado', customSearchTemplate: '' }),
    ).toBeNull();
  });
});

describe('parseZoomRequest', () => {
  it('acepta factores finitos dentro del rango', () => {
    expect(parseZoomRequest({ factor: 1 })).toEqual({ factor: 1 });
    expect(parseZoomRequest({ factor: 0.5 })).toEqual({ factor: 0.5 });
    expect(parseZoomRequest({ factor: 2 })).toEqual({ factor: 2 });
    expect(parseZoomRequest({ factor: 1.25 })).toEqual({ factor: 1.25 });
  });

  it('rechaza formas inválidas o fuera de rango', () => {
    for (const payload of [
      null,
      undefined,
      {},
      { factor: '1' },
      { factor: Number.NaN },
      { factor: Number.POSITIVE_INFINITY },
      { factor: 0.49 },
      { factor: 2.01 },
      { factor: 1, extra: true },
    ]) {
      expect(parseZoomRequest(payload)).toBeNull();
    }
  });
});

describe('parseProfileCreateRequest', () => {
  it('acepta nombres válidos', () => {
    expect(parseProfileCreateRequest({ name: '  Trabajo ' })).toEqual({ name: 'Trabajo' });
  });

  it('rechaza nombres inválidos', () => {
    for (const payload of [null, {}, { name: '' }, { name: 'x'.repeat(61) }, { name: 'a\u0007' }]) {
      expect(parseProfileCreateRequest(payload)).toBeNull();
    }
  });
});

describe('parseProfileActivateRequest', () => {
  it('acepta ids con el formato permitido', () => {
    expect(parseProfileActivateRequest({ id: 'default' })).toEqual({ id: 'default' });
    expect(
      parseProfileActivateRequest({ id: '123e4567-e89b-12d3-a456-426614174000' }),
    ).not.toBeNull();
  });

  it('rechaza ids inválidos', () => {
    for (const payload of [null, {}, { id: '' }, { id: '../escape' }, { id: 3 }]) {
      expect(parseProfileActivateRequest(payload)).toBeNull();
    }
  });
});

describe('parseClearDataRequest', () => {
  it('acepta las tres casillas booleanas', () => {
    expect(parseClearDataRequest({ history: true, cookies: false, cache: true })).toEqual({
      history: true,
      cookies: false,
      cache: true,
    });
  });

  it('rechaza formas incompletas o no booleanas', () => {
    for (const payload of [
      null,
      {},
      { history: true },
      { history: true, cookies: false, cache: 1 },
      { history: true, cookies: false, cache: false, extra: true },
    ]) {
      expect(parseClearDataRequest(payload)).toBeNull();
    }
  });
});

describe('parsePermissionRevokeRequest', () => {
  it('acepta origen y permiso válidos', () => {
    expect(
      parsePermissionRevokeRequest({ origin: 'https://example.com', permission: 'media' }),
    ).toEqual({ origin: 'https://example.com', permission: 'media' });
  });

  it('rechaza permisos u orígenes inválidos', () => {
    for (const payload of [
      null,
      {},
      { origin: 'https://example.com' },
      { origin: '', permission: 'media' },
      { origin: 'https://example.com', permission: 'MEDIA' },
      { origin: 'https://example.com', permission: 'a b' },
    ]) {
      expect(parsePermissionRevokeRequest(payload)).toBeNull();
    }
  });
});

describe('parseCredentialCreateRequest', () => {
  it('acepta una credencial completa', () => {
    expect(
      parseCredentialCreateRequest({
        origin: 'https://example.com',
        username: 'usuario',
        password: 'secreta',
      }),
    ).toEqual({
      origin: 'https://example.com',
      username: 'usuario',
      password: 'secreta',
    });
  });

  it('rechaza campos vacíos o desmesurados', () => {
    for (const payload of [
      null,
      {},
      { origin: '', username: 'u', password: 'p' },
      { origin: 'https://example.com', username: '   ', password: 'p' },
      { origin: 'https://example.com', username: 'u', password: '' },
      { origin: 'https://example.com', username: 'u', password: 'x'.repeat(4_097) },
    ]) {
      expect(parseCredentialCreateRequest(payload)).toBeNull();
    }
  });
});

describe('parseAiSettingsUpdateRequest', () => {
  it('acepta URL y modelo y recorta espacios', () => {
    expect(
      parseAiSettingsUpdateRequest({
        ollamaUrl: ' http://127.0.0.1:11434 ',
        model: ' llama3.2:latest ',
      }),
    ).toEqual({ ollamaUrl: 'http://127.0.0.1:11434', model: 'llama3.2:latest' });
    expect(parseAiSettingsUpdateRequest({ ollamaUrl: 'http://localhost:11434', model: '' })).toEqual(
      { ollamaUrl: 'http://localhost:11434', model: '' },
    );
  });

  it('rechaza formas, tipos y longitudes inválidas', () => {
    for (const payload of [
      null,
      {},
      { ollamaUrl: 'http://127.0.0.1:11434' },
      { model: 'llama3.2' },
      { ollamaUrl: '', model: '' },
      { ollamaUrl: 42, model: '' },
      { ollamaUrl: 'http://127.0.0.1:11434', model: 42 },
      { ollamaUrl: 'http://127.0.0.1:11434\u0000', model: '' },
      { ollamaUrl: 'http://127.0.0.1:11434', model: 'a\u0007b' },
      { ollamaUrl: `http://127.0.0.1:${'1'.repeat(600)}`, model: '' },
      { ollamaUrl: 'http://127.0.0.1:11434', model: 'x'.repeat(201) },
      { ollamaUrl: 'http://127.0.0.1:11434', model: '', extra: true },
    ]) {
      expect(parseAiSettingsUpdateRequest(payload)).toBeNull();
    }
  });
});

describe('parseAiCompareRequest', () => {
  it('acepta dos identificadores positivos distintos', () => {
    expect(parseAiCompareRequest({ firstId: 1, secondId: 2 })).toEqual({
      firstId: 1,
      secondId: 2,
    });
  });

  it('rechaza ids iguales, no enteros o fuera de rango seguro', () => {
    for (const payload of [
      null,
      {},
      { firstId: 1 },
      { secondId: 2 },
      { firstId: 0, secondId: 2 },
      { firstId: 1, secondId: -1 },
      { firstId: 1.5, secondId: 2 },
      { firstId: 1, secondId: 1 },
      { firstId: '1', secondId: 2 },
      { firstId: Number.MAX_SAFE_INTEGER + 1, secondId: 2 },
      { firstId: 1, secondId: 2, extra: true },
    ]) {
      expect(parseAiCompareRequest(payload)).toBeNull();
    }
  });
});
