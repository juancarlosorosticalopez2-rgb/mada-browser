import type { BookmarkManager } from '@bookmarks';
import type { SettingsManager } from '@settings';
import type { Database } from '@storage';
import type { SyncDocument } from './sync-format';

export interface SyncMergeResult {
  foldersCreated: number;
  bookmarksImported: number;
  bookmarksSkipped: number;
  settingsApplied: boolean;
  zoomFactor: number;
}

export interface SyncMergeDependencies {
  database: Database;
  bookmarks: BookmarkManager;
  settings: SettingsManager;
}

/**
 * Fusiona un documento validado en la base local dentro de una única
 * transacción: carpetas por nombre (sin duplicar), marcadores por URL+carpeta
 * y ajustes portables. Si algo falla, no se conserva ningún cambio.
 */
export function mergeSyncDocument(
  document: SyncDocument,
  dependencies: SyncMergeDependencies,
): SyncMergeResult {
  const { database, bookmarks, settings } = dependencies;

  return database.transaction(() => {
    const folderByKey = new Map<string, number>();
    for (const folder of bookmarks.listFolders()) {
      folderByKey.set(folder.name.trim().toLowerCase(), folder.id);
    }

    const folderIds = new Map<string, number>();
    let foldersCreated = 0;
    for (const folder of document.bookmarks.folders) {
      const key = folder.name.toLowerCase();
      let folderId = folderByKey.get(key);
      if (folderId === undefined) {
        folderId = bookmarks.createFolder(folder.name).id;
        folderByKey.set(key, folderId);
        foldersCreated += 1;
      }
      folderIds.set(folder.id, folderId);
    }

    let bookmarksImported = 0;
    let bookmarksSkipped = 0;
    for (const item of document.bookmarks.items) {
      const folderId = item.folder === null ? null : (folderIds.get(item.folder) ?? null);
      if (bookmarks.has(item.url, folderId)) {
        bookmarksSkipped += 1;
        continue;
      }
      bookmarks.add(item.url, item.title, folderId);
      bookmarksImported += 1;
    }

    settings.applyPortable(document.settings);
    return {
      foldersCreated,
      bookmarksImported,
      bookmarksSkipped,
      settingsApplied: true,
      zoomFactor: document.settings.zoomFactor,
    };
  });
}
