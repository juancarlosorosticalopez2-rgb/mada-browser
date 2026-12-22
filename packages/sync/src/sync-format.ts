import {
  clampZoomFactor,
  isValidSearchTemplate,
  type Bookmark,
  type BookmarkFolder,
  type BrowserSettings,
  type SearchEngineId,
} from '@shared';
import { isAllowedNavigationUrl } from '@navigation';

/** Identificador del formato de intercambio manual entre dispositivos. */
export const SYNC_FORMAT = 'mada-sync';
/** Versión del esquema. Un lector sólo acepta esta versión exacta. */
export const SYNC_FORMAT_VERSION = 1;

/** Límite del archivo en disco (5 MB) y de cada colección. */
export const MAX_SYNC_FILE_BYTES = 5_000_000;
export const MAX_SYNC_FOLDERS = 2_000;
export const MAX_SYNC_BOOKMARKS = 20_000;
export const MAX_SYNC_FOLDER_ID_LENGTH = 64;
export const MAX_SYNC_FOLDER_NAME_LENGTH = 80;
export const MAX_SYNC_TITLE_LENGTH = 2_048;
export const MAX_SYNC_URL_LENGTH = 8_192;
export const MAX_SYNC_APP_VERSION_LENGTH = 64;

export interface SyncFolder {
  /** Identificador local al documento; se remapea al importar. */
  id: string;
  name: string;
}

export interface SyncBookmark {
  url: string;
  title: string;
  /** Id de carpeta del documento o null para la raíz. */
  folder: string | null;
}

export interface SyncSettings {
  searchEngine: SearchEngineId;
  customSearchTemplate: string;
  zoomFactor: number;
}

/**
 * Documento de intercambio. Sólo contiene marcadores (carpetas y enlaces) y
 * ajustes portables: nunca contraseñas, historial, cookies, sesión ni permisos.
 */
export interface SyncDocument {
  format: typeof SYNC_FORMAT;
  version: typeof SYNC_FORMAT_VERSION;
  exportedAt: number;
  app: {
    name: string;
    version: string;
  };
  bookmarks: {
    folders: SyncFolder[];
    items: SyncBookmark[];
  };
  settings: SyncSettings;
}

export interface SyncSourceData {
  folders: readonly BookmarkFolder[];
  bookmarks: readonly Bookmark[];
  settings: BrowserSettings;
  zoomFactor: number;
  appVersion: string;
  now?: number;
}

/** Normaliza texto no confiable: sin controles, espacios colapsados y acotado. */
export function sanitizeSyncText(value: string, maxLength: number): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Construye el documento a partir de los datos locales. Los ids de carpeta de
 * la base de datos se sustituyen por ids efímeros del documento (`f1`, `f2`…)
 * para que el archivo sea portable entre perfiles y dispositivos.
 */
export function buildSyncDocument(source: SyncSourceData): SyncDocument {
  const folderIds = new Map<number, string>();
  const folders = source.folders.map((folder, index) => {
    const id = `f${index + 1}`;
    folderIds.set(folder.id, id);
    return { id, name: sanitizeSyncText(folder.name, MAX_SYNC_FOLDER_NAME_LENGTH) };
  });

  const items: SyncBookmark[] = [];
  for (const bookmark of source.bookmarks) {
    const url = bookmark.url.trim();
    if (url.length === 0 || url.length > MAX_SYNC_URL_LENGTH) continue;
    if (!isAllowedNavigationUrl(url)) continue;
    items.push({
      url,
      title: sanitizeSyncText(bookmark.title, MAX_SYNC_TITLE_LENGTH),
      folder: bookmark.folderId === null ? null : (folderIds.get(bookmark.folderId) ?? null),
    });
  }

  const rawTemplate = source.settings.customSearchTemplate.trim();
  const customSearchTemplate =
    rawTemplate !== '' && isValidSearchTemplate(rawTemplate) ? rawTemplate : '';
  const searchEngine: SearchEngineId =
    source.settings.searchEngine === 'custom' && customSearchTemplate === ''
      ? 'duckduckgo'
      : source.settings.searchEngine;

  return {
    format: SYNC_FORMAT,
    version: SYNC_FORMAT_VERSION,
    exportedAt: source.now ?? Date.now(),
    app: {
      name: 'MADA',
      version: sanitizeSyncText(source.appVersion, MAX_SYNC_APP_VERSION_LENGTH) || '0.0.0',
    },
    bookmarks: { folders, items },
    settings: {
      searchEngine,
      customSearchTemplate,
      zoomFactor: clampZoomFactor(source.zoomFactor),
    },
  };
}

/** Serializa el documento con un formato estable y legible. */
export function serializeSyncDocument(document: SyncDocument): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}
