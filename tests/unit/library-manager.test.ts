import { beforeEach, describe, expect, it } from 'vitest';
import { LibraryManager, type StringCipher } from '@library';
import { Database, MIGRATIONS, decryptString, encryptString } from '@storage';

const key = Buffer.alloc(32, 7);
const cipher: StringCipher = {
  encrypt: (value) => encryptString(value, key),
  decrypt: (payload) => decryptString(payload, key),
};

let database: Database;
let library: LibraryManager;

beforeEach(() => {
  database = new Database(':memory:');
  database.migrate(MIGRATIONS);
  library = new LibraryManager(database, cipher);
});

describe('LibraryManager', () => {
  it('guarda contenido cifrado y lo recupera', () => {
    const entry = library.save('https://example.com/', 'Example', 'texto de la página');
    expect(library.list()).toEqual([entry]);
    expect(library.getContent(entry.id)).toBe('texto de la página');

    const row = database
      .prepare('SELECT content_encrypted FROM library_pages WHERE id = ?')
      .get(entry.id) as { content_encrypted: string };
    expect(row.content_encrypted).not.toContain('texto de la página');
    expect(row.content_encrypted.startsWith('v1:')).toBe(true);
  });

  it('recorta contenido desmesurado', () => {
    const entry = library.save('https://example.com/', 'Example', 'x'.repeat(600_000));
    expect(library.getContent(entry.id)?.length).toBe(500_000);
  });

  it('devuelve null si el contenido no se puede descifrar', () => {
    const entry = library.save('https://example.com/', 'Example', 'secreto');
    database
      .prepare('UPDATE library_pages SET content_encrypted = ? WHERE id = ?')
      .run('v1:AAAA:BBBB:CCCC', entry.id);
    expect(library.getContent(entry.id)).toBeNull();
  });

  it('rechaza URLs no navegables y elimina entradas', () => {
    expect(() => library.save('file:///etc/passwd', 'x', 'y')).toThrow();
    const entry = library.save('https://example.com/', 'Example', 'texto');
    library.remove(entry.id);
    expect(library.list()).toHaveLength(0);
    expect(library.getContent(entry.id)).toBeNull();
  });
});
