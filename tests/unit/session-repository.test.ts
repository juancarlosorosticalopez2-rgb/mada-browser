import { beforeEach, describe, expect, it } from 'vitest';
import { SessionRepository } from '../../packages/browser-core/src/session-repository';
import { Database, MIGRATIONS } from '@storage';

let database: Database;
let sessions: SessionRepository;

beforeEach(() => {
  database = new Database(':memory:');
  database.migrate(MIGRATIONS);
  sessions = new SessionRepository(database);
});

describe('SessionRepository', () => {
  it('devuelve null si no hay sesión', () => {
    expect(sessions.isEmpty()).toBe(true);
    expect(sessions.load()).toBeNull();
  });

  it('guarda y recupera ventanas y pestañas en orden', () => {
    sessions.save({
      version: 1,
      windows: [
        {
          tabs: [{ url: 'https://example.com/' }, { url: null }],
          activeIndex: 1,
        },
        {
          tabs: [{ url: 'http://localhost:3000/' }],
          activeIndex: 0,
        },
      ],
    });

    expect(sessions.isEmpty()).toBe(false);
    expect(sessions.load()).toEqual({
      version: 1,
      windows: [
        { tabs: [{ url: 'https://example.com/' }, { url: null }], activeIndex: 1 },
        { tabs: [{ url: 'http://localhost:3000/' }], activeIndex: 0 },
      ],
    });
  });

  it('reemplaza la sesión anterior al guardar de nuevo', () => {
    sessions.save({ version: 1, windows: [{ tabs: [{ url: null }], activeIndex: 0 }] });
    sessions.save({ version: 1, windows: [{ tabs: [{ url: 'https://example.com/' }], activeIndex: 0 }] });
    expect(sessions.load()?.windows).toHaveLength(1);
    expect(sessions.load()?.windows[0]?.tabs).toEqual([{ url: 'https://example.com/' }]);
  });

  it('sanea filas corruptas o manipuladas al leer', () => {
    database.exec('DELETE FROM session_tabs; DELETE FROM session_windows;');
    const window = database
      .prepare('INSERT INTO session_windows (position, active_index) VALUES (0, 5)')
      .run();
    const windowId = Number(window.lastInsertRowid);
    const insert = database.prepare(
      'INSERT INTO session_tabs (window_id, position, url) VALUES (?, ?, ?)',
    );
    insert.run(windowId, 0, 'file:///etc/passwd');
    insert.run(windowId, 1, 'javascript:alert(1)');

    expect(sessions.load()?.windows[0]).toEqual({ tabs: [{ url: null }], activeIndex: 0 });
  });

  it('no guarda instantáneas inválidas', () => {
    sessions.save({ version: 99, windows: [] });
    expect(sessions.load()).toBeNull();
  });
});
