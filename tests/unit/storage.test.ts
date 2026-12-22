import { describe, expect, it } from 'vitest';
import { Database, MIGRATIONS } from '@storage';

describe('Database', () => {
  it('aplica las migraciones y registra la versión', () => {
    const database = new Database(':memory:');
    database.migrate(MIGRATIONS);

    const row = database.prepare('PRAGMA user_version').get() as { user_version: number };
    expect(row.user_version).toBe(2);

    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as Array<{ name: string }>;
    const names = tables.map((table) => table.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'settings',
        'history',
        'bookmark_folders',
        'bookmarks',
        'library_pages',
        'session_windows',
        'session_tabs',
        'site_permissions',
        'credentials',
      ]),
    );

    database.close();
  });

  it('es idempotente al migrar dos veces', () => {
    const database = new Database(':memory:');
    database.migrate(MIGRATIONS);
    database.migrate(MIGRATIONS);
    const row = database.prepare('PRAGMA user_version').get() as { user_version: number };
    expect(row.user_version).toBe(2);
    database.close();
  });

  it('revierte la transacción si la acción falla', () => {
    const database = new Database(':memory:');
    database.migrate(MIGRATIONS);
    expect(() =>
      database.transaction(() => {
        database.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('a', '1');
        throw new Error('fallo');
      }),
    ).toThrow('fallo');
    const count = database.prepare('SELECT COUNT(*) AS total FROM settings').get() as {
      total: number;
    };
    expect(count.total).toBe(0);
    database.close();
  });
});
