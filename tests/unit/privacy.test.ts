import { beforeEach, describe, expect, it } from 'vitest';
import { PermissionManager, isBlockedHost, parseHostsList } from '@privacy';
import { Database, MIGRATIONS } from '@storage';

let database: Database;
let permissions: PermissionManager;

beforeEach(() => {
  database = new Database(':memory:');
  database.migrate(MIGRATIONS);
  permissions = new PermissionManager(database);
});

describe('PermissionManager', () => {
  it('normaliza, guarda, lista y revoca decisiones', () => {
    expect(permissions.getDecision('https://example.com/path', 'geolocation')).toBeNull();

    permissions.setDecision('https://example.com/path', 'geolocation', true);
    expect(permissions.getDecision('https://example.com', 'geolocation')).toBe(true);
    expect(permissions.list()).toEqual([
      {
        origin: 'https://example.com',
        permission: 'geolocation',
        allowed: true,
        updatedAt: expect.any(Number),
      },
    ]);

    permissions.revoke('https://example.com', 'geolocation');
    expect(permissions.getDecision('https://example.com', 'geolocation')).toBeNull();
  });

  it('revoca todos los permisos de un origen', () => {
    permissions.setDecision('https://example.com', 'media', false);
    permissions.setDecision('https://example.com', 'notifications', true);
    permissions.setDecision('https://otro.com', 'notifications', true);

    permissions.revokeOrigin('https://example.com');
    expect(permissions.list()).toHaveLength(1);
    expect(permissions.list()[0]?.origin).toBe('https://otro.com');
  });

  it('rechaza orígenes no http(s)', () => {
    expect(() => permissions.setDecision('file:///etc/passwd', 'media', true)).toThrow();
    expect(permissions.getDecision('file:///etc/passwd', 'media')).toBeNull();
  });
});

describe('bloqueo de rastreadores', () => {
  const list = parseHostsList(
    [
      '# comentario',
      '0.0.0.0 ads.example.com',
      '127.0.0.1 tracker.test',
      '0.0.0.0 sub.only.test # inline',
      '0.0.0.0 localhost',
      'basura sin formato',
    ].join('\n'),
  );

  it('interpreta el formato hosts', () => {
    expect(list.has('ads.example.com')).toBe(true);
    expect(list.has('tracker.test')).toBe(true);
    expect(list.has('sub.only.test')).toBe(true);
    expect(list.has('localhost')).toBe(false);
  });

  it('bloquea el dominio y sus subdominios', () => {
    expect(isBlockedHost('ads.example.com', list)).toBe(true);
    expect(isBlockedHost('x.ads.example.com', list)).toBe(true);
    expect(isBlockedHost('example.com', list)).toBe(false);
    expect(isBlockedHost('otro.test', list)).toBe(false);
  });

  it('nunca bloquea localhost ni direcciones IP', () => {
    expect(isBlockedHost('localhost', list)).toBe(false);
    expect(isBlockedHost('127.0.0.1', list)).toBe(false);
    expect(isBlockedHost('[::1]', list)).toBe(false);
  });
});
