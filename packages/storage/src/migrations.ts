import type { DatabaseSync } from 'node:sqlite';
import type { Migration } from './database';

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'esquema-inicial',
    up(database: DatabaseSync): void {
      database.exec(`
        CREATE TABLE settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          url TEXT NOT NULL,
          title TEXT NOT NULL DEFAULT '',
          visited_at INTEGER NOT NULL
        );
        CREATE INDEX idx_history_visited_at ON history (visited_at DESC);
        CREATE INDEX idx_history_url ON history (url);

        CREATE TABLE bookmark_folders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE bookmarks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          url TEXT NOT NULL,
          title TEXT NOT NULL DEFAULT '',
          folder_id INTEGER REFERENCES bookmark_folders (id) ON DELETE SET NULL,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX idx_bookmarks_folder ON bookmarks (folder_id);

        CREATE TABLE library_pages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          url TEXT NOT NULL,
          title TEXT NOT NULL DEFAULT '',
          content_encrypted TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE session_windows (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          position INTEGER NOT NULL,
          active_index INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE session_tabs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          window_id INTEGER NOT NULL REFERENCES session_windows (id) ON DELETE CASCADE,
          position INTEGER NOT NULL,
          url TEXT
        );
        CREATE INDEX idx_session_tabs_window ON session_tabs (window_id, position);
      `);
    },
  },
  {
    version: 2,
    name: 'permisos-y-credenciales',
    up(database: DatabaseSync): void {
      database.exec(`
        CREATE TABLE site_permissions (
          origin TEXT NOT NULL,
          permission TEXT NOT NULL,
          decision INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          PRIMARY KEY (origin, permission)
        );

        CREATE TABLE credentials (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          origin TEXT NOT NULL,
          username TEXT NOT NULL,
          password_encrypted TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          UNIQUE (origin, username)
        );
      `);
    },
  },
];
