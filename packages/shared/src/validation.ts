import type {
  AiCompareRequest,
  AiSettingsUpdateRequest,
  BookmarkAddRequest,
  BookmarkMoveRequest,
  ClearDataRequest,
  CredentialCreateRequest,
  FindRequest,
  FolderCreateRequest,
  HistoryQueryRequest,
  IdRequest,
  MoveTabRequest,
  NavigateRequest,
  NumericIdRequest,
  OriginRequest,
  PermissionRevokeRequest,
  ProfileActivateRequest,
  ProfileCreateRequest,
  SettingsUpdateRequest,
  SidePanelRequest,
  ThemeRequest,
  ZoomRequest,
} from './types';
import { SEARCH_ENGINES, isValidSearchTemplate, type SearchEngineId } from './search';
import { MAX_ZOOM_FACTOR, MIN_ZOOM_FACTOR } from './constants';

const MAX_ADDRESS_INPUT_LENGTH = 8_192;
const MAX_ID_LENGTH = 128;
const ID_PATTERN = /^[A-Za-z0-9_-]+$/;

function asRecord(payload: unknown): Record<string, unknown> | null {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return null;
  }
  return payload as Record<string, unknown>;
}

function hasExactKeys(record: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(record);
  return actual.length === keys.length && keys.every((key) => actual.includes(key));
}

function parseId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.length === 0 || value.length > MAX_ID_LENGTH) return null;
  return ID_PATTERN.test(value) ? value : null;
}

/**
 * Valida el payload de `browser:navigate`. Devuelve null si no es exactamente
 * un objeto { url: string } con una cadena no vacía y de longitud acotada.
 */
export function parseNavigateRequest(payload: unknown): NavigateRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['url'])) return null;
  const url = record.url;
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ADDRESS_INPUT_LENGTH) return null;
  return { url: trimmed };
}

/** Valida el payload de `ui:set-theme`. */
export function parseThemeRequest(payload: unknown): ThemeRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['theme'])) return null;
  const theme = record.theme;
  if (theme !== 'dark' && theme !== 'light' && theme !== 'system') return null;
  return { theme };
}

/** Valida `{ id: string }` para operaciones de pestañas y descargas. */
export function parseIdRequest(payload: unknown): IdRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['id'])) return null;
  const id = parseId(record.id);
  return id ? { id } : null;
}

/** Valida `{ id: string, index: number }` para reordenar pestañas. */
export function parseMoveTabRequest(payload: unknown): MoveTabRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['id', 'index'])) return null;
  const id = parseId(record.id);
  const index = record.index;
  if (!id || typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index > 1_000) {
    return null;
  }
  return { id, index };
}

/** Valida `{ panel: 'downloads' | 'history' | 'bookmarks' | 'settings' | 'library' | null }`. */
export function parseSidePanelRequest(payload: unknown): SidePanelRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['panel'])) return null;
  const panel = record.panel;
  if (
    panel !== null &&
    panel !== 'downloads' &&
    panel !== 'history' &&
    panel !== 'bookmarks' &&
    panel !== 'settings' &&
    panel !== 'library' &&
    panel !== 'ai'
  ) {
    return null;
  }
  return { panel };
}

/** Valida `{ id: number }` para entidades de la base de datos. */
export function parseNumericIdRequest(payload: unknown): NumericIdRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['id'])) return null;
  const id = record.id;
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return null;
  return { id };
}

/** Valida `{ query: string }` para el buscador de historial. */
export function parseHistoryQueryRequest(payload: unknown): HistoryQueryRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['query'])) return null;
  const query = record.query;
  if (typeof query !== 'string' || query.length > 500) return null;
  return { query: query.trim() };
}

function parseFolderId(value: unknown): number | null | undefined {
  if (value === null) return null;
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
  return undefined;
}

/** Valida `{ folderId: number | null }` al guardar la página activa. */
export function parseBookmarkAddRequest(payload: unknown): BookmarkAddRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['folderId'])) return null;
  const folderId = parseFolderId(record.folderId);
  return folderId === undefined ? null : { folderId };
}

/** Valida `{ id, folderId }` al mover un marcador. */
export function parseBookmarkMoveRequest(payload: unknown): BookmarkMoveRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['id', 'folderId'])) return null;
  const id = record.id;
  const folderId = parseFolderId(record.folderId);
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return null;
  if (folderId === undefined) return null;
  return { id, folderId };
}

/** Valida `{ name: string }` para crear una carpeta de marcadores. */
export function parseFolderCreateRequest(payload: unknown): FolderCreateRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['name'])) return null;
  const name = record.name;
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > 80 || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return null;
  }
  return { name: trimmed };
}

const SEARCH_ENGINE_IDS = new Set<string>([
  ...SEARCH_ENGINES.map((engine) => engine.id),
  'custom',
]);

/** Valida la actualización de ajustes del buscador. */
export function parseSettingsUpdateRequest(payload: unknown): SettingsUpdateRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['searchEngine', 'customSearchTemplate'])) return null;
  const searchEngine = record.searchEngine;
  const customSearchTemplate = record.customSearchTemplate;
  if (typeof searchEngine !== 'string' || !SEARCH_ENGINE_IDS.has(searchEngine)) return null;
  if (typeof customSearchTemplate !== 'string' || customSearchTemplate.length > 2_048) {
    return null;
  }
  if (searchEngine === 'custom' && !isValidSearchTemplate(customSearchTemplate)) return null;
  return {
    searchEngine: searchEngine as SearchEngineId,
    customSearchTemplate: customSearchTemplate.trim(),
  };
}

/** Valida `{ factor: number }` para el zoom (número finito entre 50 % y 200 %). */
export function parseZoomRequest(payload: unknown): ZoomRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['factor'])) return null;
  const factor = record.factor;
  if (typeof factor !== 'number' || !Number.isFinite(factor)) return null;
  if (factor < MIN_ZOOM_FACTOR || factor > MAX_ZOOM_FACTOR) return null;
  return { factor };
}

/** Valida `{ name: string }` al crear un perfil. */export function parseProfileCreateRequest(payload: unknown): ProfileCreateRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['name'])) return null;
  const name = record.name;
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > 60 || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return null;
  }
  return { name: trimmed };
}

/** Valida `{ id: string }` al activar un perfil. */
export function parseProfileActivateRequest(payload: unknown): ProfileActivateRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['id'])) return null;
  const id = parseId(record.id);
  return id ? { id } : null;
}

/** Valida las casillas de limpieza de datos. */
export function parseClearDataRequest(payload: unknown): ClearDataRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['history', 'cookies', 'cache'])) return null;
  const { history, cookies, cache } = record;
  if (typeof history !== 'boolean' || typeof cookies !== 'boolean' || typeof cache !== 'boolean') {
    return null;
  }
  return { history, cookies, cache };
}

/** Valida `{ origin: string }` (http/https). */
export function parseOriginRequest(payload: unknown): OriginRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['origin'])) return null;
  const origin = record.origin;
  if (typeof origin !== 'string' || origin.length === 0 || origin.length > 2_048) return null;
  return { origin };
}

/** Valida `{ origin, permission }` al revocar un permiso. */
export function parsePermissionRevokeRequest(payload: unknown): PermissionRevokeRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['origin', 'permission'])) return null;
  const origin = record.origin;
  const permission = record.permission;
  if (typeof origin !== 'string' || origin.length === 0 || origin.length > 2_048) return null;
  if (typeof permission !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(permission)) return null;
  return { origin, permission };
}

/** Valida una credencial nueva (la contraseña sólo viaja a la bóveda del main). */
export function parseCredentialCreateRequest(payload: unknown): CredentialCreateRequest | null {  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['origin', 'username', 'password'])) return null;
  const { origin, username, password } = record;
  if (typeof origin !== 'string' || origin.length === 0 || origin.length > 2_048) return null;
  if (typeof username !== 'string' || username.trim().length === 0 || username.length > 320) {
    return null;
  }
  if (typeof password !== 'string' || password.length === 0 || password.length > 4_096) {
    return null;
  }
  return { origin, username, password };
}

/** Valida una operación de búsqueda dentro de la página. */
export function parseFindRequest(payload: unknown): FindRequest | null {  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['text', 'forward', 'findNext'])) return null;
  const { text, forward, findNext } = record;
  if (typeof text !== 'string' || text.length === 0 || text.length > 1_000) return null;
  if (typeof forward !== 'boolean' || typeof findNext !== 'boolean') return null;
  return { text, forward, findNext };
}

/** Valida el HTML de un archivo de favoritos (máx. 5 MB). */
export function parseBookmarkImportRequest(payload: unknown): { html: string } | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['html'])) return null;
  const html = record.html;
  if (typeof html !== 'string' || html.length === 0 || html.length > 5_000_000) return null;
  return { html };
}

/**
 * Valida la forma de los ajustes de IA. La comprobación estricta del endpoint
 * (sólo loopback) la hace el proceso principal con `parseOllamaBaseUrl` antes
 * de tocar SQLite.
 */
export function parseAiSettingsUpdateRequest(payload: unknown): AiSettingsUpdateRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['ollamaUrl', 'model'])) return null;
  const { ollamaUrl, model } = record;
  if (typeof ollamaUrl !== 'string' || ollamaUrl.length === 0 || ollamaUrl.length > 512) {
    return null;
  }
  if (/[\u0000-\u001f\u007f]/.test(ollamaUrl)) return null;
  if (typeof model !== 'string' || model.length > 200) return null;
  if (/[\u0000-\u001f\u007f]/.test(model)) return null;
  return { ollamaUrl: ollamaUrl.trim(), model: model.trim() };
}

/** Valida `{ firstId, secondId }` para comparar dos páginas guardadas. */
export function parseAiCompareRequest(payload: unknown): AiCompareRequest | null {
  const record = asRecord(payload);
  if (!record || !hasExactKeys(record, ['firstId', 'secondId'])) return null;
  const { firstId, secondId } = record;
  if (typeof firstId !== 'number' || !Number.isSafeInteger(firstId) || firstId <= 0) return null;
  if (typeof secondId !== 'number' || !Number.isSafeInteger(secondId) || secondId <= 0) return null;
  if (firstId === secondId) return null;
  return { firstId, secondId };
}
