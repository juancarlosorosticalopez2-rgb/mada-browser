import { beforeEach, describe, expect, it } from 'vitest';
import { CredentialManager, type StringCipher } from '@passwords';
import { Database, MIGRATIONS, decryptString, encryptString } from '@storage';

const key = Buffer.alloc(32, 3);
const cipher: StringCipher = {
  encrypt: (value) => encryptString(value, key),
  decrypt: (payload) => decryptString(payload, key),
};

let database: Database;
let credentials: CredentialManager;

beforeEach(() => {
  database = new Database(':memory:');
  database.migrate(MIGRATIONS);
  credentials = new CredentialManager(database, cipher);
});

describe('CredentialManager', () => {
  it('guarda la contraseña cifrada y la recupera sólo en el main', () => {
    const credential = credentials.save('https://example.com/path', '  usuario  ', 'secreta');
    expect(credential.origin).toBe('https://example.com');
    expect(credential.username).toBe('usuario');
    expect(credentials.list()).toHaveLength(1);
    expect(credentials.getPassword(credential.id)).toBe('secreta');

    const row = database
      .prepare('SELECT password_encrypted FROM credentials WHERE id = ?')
      .get(credential.id) as { password_encrypted: string };
    expect(row.password_encrypted).not.toContain('secreta');
    expect(row.password_encrypted.startsWith('v1:')).toBe(true);
  });

  it('actualiza la misma combinación origen+usuario', () => {
    const first = credentials.save('https://example.com', 'usuario', 'uno');
    const second = credentials.save('https://example.com', 'usuario', 'dos');
    expect(second.id).toBe(first.id);
    expect(credentials.list()).toHaveLength(1);
    expect(credentials.getPassword(second.id)).toBe('dos');
  });

  it('elimina credenciales', () => {
    const credential = credentials.save('https://example.com', 'usuario', 'uno');
    credentials.remove(credential.id);
    expect(credentials.list()).toHaveLength(0);
    expect(credentials.getPassword(credential.id)).toBeNull();
  });

  it('rechaza orígenes y campos inválidos', () => {
    expect(() => credentials.save('file:///etc/passwd', 'u', 'p')).toThrow();
    expect(() => credentials.save('https://example.com', '   ', 'p')).toThrow();
    expect(() => credentials.save('https://example.com', 'u', '')).toThrow();
  });
});
