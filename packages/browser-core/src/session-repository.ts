import type { Database } from '@storage';
import {
  SESSION_VERSION,
  sanitizeSessionSnapshot,
  type SessionSnapshot,
} from './session-snapshot';

/**
 * Persistencia de la sesión de pestañas en SQLite (una fila por ventana y
 * pestaña). Sustituye al JSON provisional de la fase 2.
 */
export class SessionRepository {
  constructor(private readonly database: Database) {}

  isEmpty(): boolean {
    const row = this.database.prepare('SELECT COUNT(*) AS total FROM session_windows').get() as
      | { total: number }
      | undefined;
    return Number(row?.total ?? 0) === 0;
  }

  load(): SessionSnapshot | null {
    const windows = this.database
      .prepare('SELECT id, active_index FROM session_windows ORDER BY position')
      .all() as unknown as Array<{ id: number; active_index: number }>;
    if (windows.length === 0) return null;

    const tabsStatement = this.database.prepare(
      'SELECT url FROM session_tabs WHERE window_id = ? ORDER BY position',
    );

    const raw = {
      version: SESSION_VERSION,
      windows: windows.map((window) => ({
        activeIndex: window.active_index,
        tabs: (tabsStatement.all(window.id) as unknown as Array<{ url: string | null }>).map(
          (tab) => ({ url: tab.url }),
        ),
      })),
    };

    return sanitizeSessionSnapshot(raw);
  }

  save(snapshot: SessionSnapshot): void {
    const clean = sanitizeSessionSnapshot(snapshot);
    if (!clean) return;

    this.database.transaction(() => {
      this.database.exec('DELETE FROM session_tabs; DELETE FROM session_windows;');
      const insertWindow = this.database.prepare(
        'INSERT INTO session_windows (position, active_index) VALUES (?, ?)',
      );
      const insertTab = this.database.prepare(
        'INSERT INTO session_tabs (window_id, position, url) VALUES (?, ?, ?)',
      );

      clean.windows.forEach((window, windowIndex) => {
        const result = insertWindow.run(windowIndex, window.activeIndex);
        const windowId = Number(result.lastInsertRowid);
        window.tabs.forEach((tab, tabIndex) => {
          insertTab.run(windowId, tabIndex, tab.url);
        });
      });
    });
  }
}
