import { beforeEach, describe, expect, it } from 'vitest';
import { BookmarkManager } from '@bookmarks';
import { Database, MIGRATIONS } from '@storage';

let database: Database;
let bookmarks: BookmarkManager;

beforeEach(() => {
  database = new Database(':memory:');
  database.migrate(MIGRATIONS);
  bookmarks = new BookmarkManager(database);
});

describe('BookmarkManager', () => {
  it('crea carpetas y guarda marcadores en ellas', () => {
    const folder = bookmarks.createFolder('Trabajo');
    const bookmark = bookmarks.add('https://example.com/', 'Example', folder.id);

    expect(bookmarks.listFolders()).toEqual([folder]);
    expect(bookmarks.list(folder.id)).toEqual([bookmark]);
    expect(bookmarks.count()).toBe(1);
  });

  it('evita duplicados exactos en la misma carpeta', () => {
    const first = bookmarks.add('https://example.com/', 'Example');
    const second = bookmarks.add('https://example.com/', 'Otro título');
    expect(second.id).toBe(first.id);
    expect(bookmarks.count()).toBe(1);
  });

  it('mueve marcadores y los deja sin carpeta al borrar la carpeta', () => {
    const folder = bookmarks.createFolder('Trabajo');
    const bookmark = bookmarks.add('https://example.com/', 'Example', folder.id);

    bookmarks.move(bookmark.id, null);
    expect(bookmarks.list()[0]?.folderId).toBeNull();

    const secondFolder = bookmarks.createFolder('Otra');
    bookmarks.move(bookmark.id, secondFolder.id);
    bookmarks.deleteFolder(secondFolder.id);
    expect(bookmarks.list()[0]?.folderId).toBeNull();
  });

  it('rechaza URLs inválidas y carpetas inexistentes', () => {
    expect(() => bookmarks.add('file:///etc/passwd', 'x')).toThrow();
    expect(() => bookmarks.add('https://example.com/', 'x', 999)).toThrow();
  });

  it('busca por título o URL', () => {
    bookmarks.add('https://example.com/', 'Example');
    bookmarks.add('https://developer.mozilla.org/', 'MDN');
    expect(bookmarks.list(undefined, 'mozilla').map((item) => item.title)).toEqual(['MDN']);
  });

  it('elimina marcadores', () => {
    const bookmark = bookmarks.add('https://example.com/', 'Example');
    bookmarks.remove(bookmark.id);
    expect(bookmarks.count()).toBe(0);
  });
});
