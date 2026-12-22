import type { Bookmark, BookmarkFolder } from '@shared';
import { isAllowedNavigationUrl } from '@navigation';
import type { Database } from '@storage';

interface BookmarkRow {
  id: number;
  url: string;
  title: string;
  folder_id: number | null;
  created_at: number;
}

interface FolderRow {
  id: number;
  name: string;
  created_at: number;
}

const MAX_TITLE_LENGTH = 2_048;

function toBookmark(row: BookmarkRow): Bookmark {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    folderId: row.folder_id,
    createdAt: row.created_at,
  };
}

function toFolder(row: FolderRow): BookmarkFolder {
  return { id: row.id, name: row.name, createdAt: row.created_at };
}

export class BookmarkManager {
  constructor(private readonly database: Database) {}

  listFolders(): BookmarkFolder[] {
    const rows = this.database
      .prepare('SELECT id, name, created_at FROM bookmark_folders ORDER BY name COLLATE NOCASE')
      .all() as unknown as FolderRow[];
    return rows.map(toFolder);
  }

  createFolder(name: string): BookmarkFolder {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 80) throw new Error('Nombre de carpeta inválido');
    const createdAt = Date.now();
    const result = this.database
      .prepare('INSERT INTO bookmark_folders (name, created_at) VALUES (?, ?)')
      .run(trimmed, createdAt);
    return { id: Number(result.lastInsertRowid), name: trimmed, createdAt };
  }

  deleteFolder(id: number): void {
    this.database.prepare('DELETE FROM bookmark_folders WHERE id = ?').run(id);
  }

  list(folderId?: number, query = ''): Bookmark[] {
    const trimmed = query.trim();
    const conditions: string[] = [];
    const parameters: Array<string | number> = [];

    if (folderId !== undefined) {
      conditions.push('folder_id = ?');
      parameters.push(folderId);
    }
    if (trimmed) {
      conditions.push('(instr(lower(url), lower(?)) > 0 OR instr(lower(title), lower(?)) > 0)');
      parameters.push(trimmed, trimmed);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.database
      .prepare(
        `SELECT id, url, title, folder_id, created_at FROM bookmarks ${where}
         ORDER BY created_at DESC, id DESC`,
      )
      .all(...parameters) as unknown as BookmarkRow[];
    return rows.map(toBookmark);
  }

  add(url: string, title: string, folderId: number | null = null): Bookmark {
    if (!isAllowedNavigationUrl(url)) throw new Error('URL de marcador inválida');
    if (folderId !== null) this.assertFolder(folderId);

    const existing = this.database
      .prepare('SELECT id, url, title, folder_id, created_at FROM bookmarks WHERE url = ? AND folder_id IS ? LIMIT 1')
      .get(url, folderId) as BookmarkRow | undefined;
    if (existing) return toBookmark(existing);

    const cleanTitle = title.trim().slice(0, MAX_TITLE_LENGTH);
    const createdAt = Date.now();
    const result = this.database
      .prepare('INSERT INTO bookmarks (url, title, folder_id, created_at) VALUES (?, ?, ?, ?)')
      .run(url, cleanTitle, folderId, createdAt);
    return { id: Number(result.lastInsertRowid), url, title: cleanTitle, folderId, createdAt };
  }

  /** Indica si ya existe un marcador con esa URL en la carpeta indicada. */
  has(url: string, folderId: number | null = null): boolean {
    const row = this.database
      .prepare('SELECT 1 AS found FROM bookmarks WHERE url = ? AND folder_id IS ? LIMIT 1')
      .get(url, folderId);
    return Boolean(row);
  }

  remove(id: number): void {
    this.database.prepare('DELETE FROM bookmarks WHERE id = ?').run(id);
  }

  move(id: number, folderId: number | null): void {
    if (folderId !== null) this.assertFolder(folderId);
    this.database.prepare('UPDATE bookmarks SET folder_id = ? WHERE id = ?').run(folderId, id);
  }

  count(): number {
    const row = this.database.prepare('SELECT COUNT(*) AS total FROM bookmarks').get() as
      | { total: number }
      | undefined;
    return Number(row?.total ?? 0);
  }

  private assertFolder(id: number): void {
    const folder = this.database.prepare('SELECT id FROM bookmark_folders WHERE id = ?').get(id);
    if (!folder) throw new Error('La carpeta no existe');
  }
}
