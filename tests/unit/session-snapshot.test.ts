import { describe, expect, it } from 'vitest';
import {
  MAX_SESSION_TABS_PER_WINDOW,
  MAX_SESSION_WINDOWS,
  SESSION_VERSION,
  sanitizeSessionSnapshot,
} from '../../packages/browser-core/src/session-snapshot';

describe('sanitizeSessionSnapshot', () => {
  it('rechaza entradas inválidas', () => {
    for (const value of [
      null,
      'texto',
      {},
      { version: 2, windows: [{ tabs: [{ url: null }], activeIndex: 0 }] },
      { version: SESSION_VERSION },
      { version: SESSION_VERSION, windows: [] },
      { version: SESSION_VERSION, windows: 'x' },
    ]) {
      expect(sanitizeSessionSnapshot(value)).toBeNull();
    }
  });

  it('conserva URLs http(s) y pestañas de inicio', () => {
    const snapshot = sanitizeSessionSnapshot({
      version: SESSION_VERSION,
      windows: [
        {
          tabs: [{ url: 'https://example.com/' }, { url: null }, { url: 'http://localhost:3000/' }],
          activeIndex: 2,
        },
      ],
    });
    expect(snapshot).toEqual({
      version: SESSION_VERSION,
      windows: [
        {
          tabs: [{ url: 'https://example.com/' }, { url: null }, { url: 'http://localhost:3000/' }],
          activeIndex: 2,
        },
      ],
    });
  });

  it('descarta esquemas peligrosos y deja una pestaña de inicio si no queda nada', () => {
    const snapshot = sanitizeSessionSnapshot({
      version: SESSION_VERSION,
      windows: [
        {
          tabs: [{ url: 'file:///etc/passwd' }, { url: 'javascript:alert(1)' }],
          activeIndex: 5,
        },
      ],
    });
    expect(snapshot?.windows[0]).toEqual({ tabs: [{ url: null }], activeIndex: 0 });
  });

  it('acota el índice activo y los límites de pestañas y ventanas', () => {
    const tabs = Array.from({ length: 100 }, (_, index) => ({
      url: `https://example.com/${index}`,
    }));
    const windowSnapshot = { tabs, activeIndex: 999 };
    const snapshot = sanitizeSessionSnapshot({
      version: SESSION_VERSION,
      windows: Array.from({ length: 20 }, () => windowSnapshot),
    });

    expect(snapshot?.windows).toHaveLength(MAX_SESSION_WINDOWS);
    expect(snapshot?.windows[0]?.tabs).toHaveLength(MAX_SESSION_TABS_PER_WINDOW);
    expect(snapshot?.windows[0]?.activeIndex).toBe(MAX_SESSION_TABS_PER_WINDOW - 1);
  });

  it('normaliza índices no enteros a 0', () => {
    const snapshot = sanitizeSessionSnapshot({
      version: SESSION_VERSION,
      windows: [{ tabs: [{ url: null }, { url: null }], activeIndex: 1.5 }],
    });
    expect(snapshot?.windows[0]?.activeIndex).toBe(0);
  });
});
