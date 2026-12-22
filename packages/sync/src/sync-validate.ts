import {
  MAX_ZOOM_FACTOR,
  MIN_ZOOM_FACTOR,
  SEARCH_ENGINES,
  isValidSearchTemplate,
  type SearchEngineId,
} from '@shared';
import { isAllowedNavigationUrl } from '@navigation';
import {
  MAX_SYNC_APP_VERSION_LENGTH,
  MAX_SYNC_BOOKMARKS,
  MAX_SYNC_FILE_BYTES,
  MAX_SYNC_FOLDER_ID_LENGTH,
  MAX_SYNC_FOLDER_NAME_LENGTH,
  MAX_SYNC_FOLDERS,
  MAX_SYNC_TITLE_LENGTH,
  MAX_SYNC_URL_LENGTH,
  SYNC_FORMAT,
  SYNC_FORMAT_VERSION,
  sanitizeSyncText,
  type SyncBookmark,
  type SyncDocument,
  type SyncFolder,
  type SyncSettings,
} from './sync-format';

/** Error de formato: el archivo no es un documento de sincronización válido. */
export class SyncFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncFormatError';
  }
}

const FOLDER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const SEARCH_ENGINE_IDS = new Set<string>([
  ...SEARCH_ENGINES.map((engine) => engine.id),
  'custom',
]);

function fail(message: string): never {
  throw new SyncFormatError(message);
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(`${label} debe ser un objeto`);
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== 'string') fail(`${label} debe ser texto`);
  if (value.length > maxLength) fail(`${label} supera el límite de ${maxLength} caracteres`);
  return value;
}

function asCountedArray(value: unknown, label: string, maxItems: number): unknown[] {
  if (!Array.isArray(value)) fail(`${label} debe ser una lista`);
  if (value.length > maxItems) fail(`${label} supera el límite de ${maxItems} elementos`);
  return value;
}

function parseFolders(value: unknown): SyncFolder[] {
  const folders: SyncFolder[] = [];
  const ids = new Set<string>();
  const rawFolders = asCountedArray(value, 'bookmarks.folders', MAX_SYNC_FOLDERS);

  for (const [index, rawFolder] of rawFolders.entries()) {
    const record = asRecord(rawFolder, `bookmarks.folders[${index}]`);
    const id = asString(record.id, `bookmarks.folders[${index}].id`, MAX_SYNC_FOLDER_ID_LENGTH);
    if (!FOLDER_ID_PATTERN.test(id)) fail('Id de carpeta con caracteres no permitidos');
    if (ids.has(id)) fail(`Id de carpeta duplicado: ${id}`);
    ids.add(id);

    const rawName = asString(
      record.name,
      `bookmarks.folders[${index}].name`,
      MAX_SYNC_FOLDER_NAME_LENGTH,
    );
    if (CONTROL_CHARACTERS.test(rawName)) fail('Nombre de carpeta con caracteres de control');
    const name = rawName.trim();
    if (name.length === 0) fail('Nombre de carpeta vacío');
    folders.push({ id, name });
  }
  return folders;
}

function parseBookmarks(value: unknown, folderIds: ReadonlySet<string>): SyncBookmark[] {
  const items: SyncBookmark[] = [];
  const rawItems = asCountedArray(value, 'bookmarks.items', MAX_SYNC_BOOKMARKS);

  for (const [index, rawItem] of rawItems.entries()) {
    const record = asRecord(rawItem, `bookmarks.items[${index}]`);
    const url = asString(record.url, `bookmarks.items[${index}].url`, MAX_SYNC_URL_LENGTH).trim();
    if (!isAllowedNavigationUrl(url)) {
      fail(`El marcador ${index + 1} no es una URL http(s) válida`);
    }

    const rawTitle = asString(
      record.title,
      `bookmarks.items[${index}].title`,
      MAX_SYNC_TITLE_LENGTH,
    );
    const title = sanitizeSyncText(rawTitle, MAX_SYNC_TITLE_LENGTH);

    const folder = record.folder;
    if (folder !== null && typeof folder !== 'string') {
      fail(`bookmarks.items[${index}].folder debe ser texto o null`);
    }
    if (typeof folder === 'string' && !folderIds.has(folder)) {
      fail(`El marcador ${index + 1} referencia una carpeta inexistente`);
    }

    items.push({ url, title, folder });
  }
  return items;
}

function parseSettings(value: unknown): SyncSettings {
  const record = asRecord(value, 'settings');
  const searchEngine = asString(record.searchEngine, 'settings.searchEngine', 32);
  if (!SEARCH_ENGINE_IDS.has(searchEngine)) fail('Buscador desconocido en settings.searchEngine');

  const template = asString(
    record.customSearchTemplate,
    'settings.customSearchTemplate',
    2_048,
  ).trim();
  if (template !== '' && !isValidSearchTemplate(template)) {
    fail('La plantilla personalizada debe ser http(s) y contener %s');
  }
  if (searchEngine === 'custom' && !isValidSearchTemplate(template)) {
    fail('El buscador personalizado necesita una plantilla válida');
  }

  const zoomFactor = record.zoomFactor;
  if (
    typeof zoomFactor !== 'number' ||
    !Number.isFinite(zoomFactor) ||
    zoomFactor < MIN_ZOOM_FACTOR ||
    zoomFactor > MAX_ZOOM_FACTOR
  ) {
    fail(`settings.zoomFactor debe estar entre ${MIN_ZOOM_FACTOR} y ${MAX_ZOOM_FACTOR}`);
  }

  return {
    searchEngine: searchEngine as SearchEngineId,
    customSearchTemplate: template,
    zoomFactor,
  };
}

/**
 * Valida defensivamente un documento recibido (texto JSON o ya parseado).
 * Lanza `SyncFormatError` ante cualquier versión, tipo, límite o URL no
 * admitidos; nunca devuelve datos parciales.
 */
export function parseSyncDocument(raw: unknown): SyncDocument {
  let value = raw;
  if (typeof raw === 'string') {
    if (raw.length > MAX_SYNC_FILE_BYTES) {
      fail(`El archivo supera el límite de ${MAX_SYNC_FILE_BYTES} bytes`);
    }
    try {
      value = JSON.parse(raw) as unknown;
    } catch {
      fail('El archivo no contiene JSON válido');
    }
  }

  const record = asRecord(value, 'El documento');
  if (record.format !== SYNC_FORMAT) fail('El archivo no es un documento de sincronización de MADA');
  if (record.version !== SYNC_FORMAT_VERSION) {
    fail(`Versión de sincronización no soportada (se espera ${SYNC_FORMAT_VERSION})`);
  }

  const exportedAt = record.exportedAt;
  if (typeof exportedAt !== 'number' || !Number.isFinite(exportedAt) || exportedAt < 0) {
    fail('exportedAt debe ser una marca de tiempo válida');
  }

  const appRecord = asRecord(record.app, 'app');
  const appName = asString(appRecord.name, 'app.name', MAX_SYNC_APP_VERSION_LENGTH).trim();
  const appVersion = asString(
    appRecord.version,
    'app.version',
    MAX_SYNC_APP_VERSION_LENGTH,
  ).trim();
  if (appName.length === 0 || appVersion.length === 0) fail('app.name y app.version no pueden estar vacíos');

  const bookmarksRecord = asRecord(record.bookmarks, 'bookmarks');
  const folders = parseFolders(bookmarksRecord.folders);
  const folderIds = new Set(folders.map((folder) => folder.id));
  const items = parseBookmarks(bookmarksRecord.items, folderIds);
  const settings = parseSettings(record.settings);

  return {
    format: SYNC_FORMAT,
    version: SYNC_FORMAT_VERSION,
    exportedAt,
    app: { name: appName, version: appVersion },
    bookmarks: { folders, items },
    settings,
  };
}
