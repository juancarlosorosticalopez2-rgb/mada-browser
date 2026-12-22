import { beforeEach, describe, expect, it } from 'vitest';
import { BookmarkManager, importBookmarksHtml } from '@bookmarks';
import { Database, MIGRATIONS } from '@storage';

const HTML = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="1">Herramientas</H3>
    <DL><p>
        <DT><A HREF="https://example.com/" ADD_DATE="2">Example &amp; más</A>
        <DT><A HREF="javascript:alert(1)">malo</A>
        <DT><H3>Sub</H3>
        <DL><p>
            <DT><A HREF="https://sub.example.com/path">Sub p&#225;gina</A>
        </DL><p>
    </DL><p>
    <DT><A HREF="https://root.example.com/">Ra&#237;z</A>
</DL><p>`;

let database: Database;
let bookmarks: BookmarkManager;

beforeEach(() => {
  database = new Database(':memory:');
  database.migrate(MIGRATIONS);
  bookmarks = new BookmarkManager(database);
});

describe('importBookmarksHtml', () => {
  it('importa enlaces y carpetas del formato Netscape', () => {
    const result = importBookmarksHtml(HTML, bookmarks);

    expect(result).toEqual({ imported: 3, skipped: 1, folders: 2 });
    expect(bookmarks.listFolders().map((folder) => folder.name).sort()).toEqual([
      'Herramientas',
      'Sub',
    ]);

    const titles = bookmarks.list().map((bookmark) => bookmark.title).sort();
    expect(titles).toEqual(['Example & más', 'Raíz', 'Sub página']);
  });

  it('asigna los enlaces a su carpeta', () => {
    importBookmarksHtml(HTML, bookmarks);
    const tools = bookmarks.listFolders().find((folder) => folder.name === 'Herramientas');
    expect(bookmarks.list(tools?.id).map((bookmark) => bookmark.title)).toEqual([
      'Example & más',
    ]);
  });

  it('no duplica al importar dos veces', () => {
    importBookmarksHtml(HTML, bookmarks);
    const second = importBookmarksHtml(HTML, bookmarks);
    expect(second.imported).toBe(0);
    expect(bookmarks.count()).toBe(3);
  });

  it('ignora archivos vacíos o sin enlaces válidos', () => {
    expect(importBookmarksHtml('', bookmarks)).toEqual({
      imported: 0,
      skipped: 0,
      folders: 0,
    });
    const result = importBookmarksHtml(
      '<DL><p><DT><A HREF="file:///etc/passwd">x</A></DL>',
      bookmarks,
    );
    expect(result).toEqual({ imported: 0, skipped: 1, folders: 0 });
  });
});
