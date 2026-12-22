import type { BookmarkManager } from '@bookmarks';
import type { SettingsManager } from '@settings';
import type { Database } from '@storage';
import { buildSyncDocument, type SyncDocument } from './sync-format';
import { mergeSyncDocument, type SyncMergeResult } from './sync-merge';
import { parseSyncDocument } from './sync-validate';

/**
 * Fachada de la sincronización manual: construye el documento de exportación
 * y aplica un documento importado sobre la base del perfil activo.
 */
export class SyncManager {
  constructor(
    private readonly database: Database,
    private readonly bookmarks: BookmarkManager,
    private readonly settings: SettingsManager,
  ) {}

  createDocument(appVersion: string): SyncDocument {
    return buildSyncDocument({
      folders: this.bookmarks.listFolders(),
      bookmarks: this.bookmarks.list(),
      settings: this.settings.getAll(),
      zoomFactor: this.settings.getZoomFactor(),
      appVersion,
    });
  }

  importDocument(raw: string): SyncMergeResult {
    const document = parseSyncDocument(raw);
    return mergeSyncDocument(document, {
      database: this.database,
      bookmarks: this.bookmarks,
      settings: this.settings,
    });
  }
}
