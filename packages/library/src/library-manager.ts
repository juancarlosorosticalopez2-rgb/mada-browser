import type { LibraryEntry } from '@shared';
import { isAllowedNavigationUrl } from '@navigation';
import type { Database } from '@storage';

export interface StringCipher {
  encrypt(plaintext: string): string;
  decrypt(payload: string): string;
}

interface LibraryRow {
  id: number;
  url: string;
  title: string;
  created_at: number;
}

const MAX_CONTENT_LENGTH = 500_000;

function toEntry(row: LibraryRow): LibraryEntry {
  return { id: row.id, url: row.url, title: row.title, createdAt: row.created_at };
}

/** Biblioteca de páginas guardadas. El contenido se almacena cifrado. */
export class LibraryManager {
  constructor(
    private readonly database: Database,
    private readonly cipher: StringCipher,
  ) {}

  list(): LibraryEntry[] {
    const rows = this.database
      .prepare('SELECT id, url, title, created_at FROM library_pages ORDER BY created_at DESC, id DESC')
      .all() as unknown as LibraryRow[];
    return rows.map(toEntry);
  }

  save(url: string, title: string, content: string): LibraryEntry {
    if (!isAllowedNavigationUrl(url)) throw new Error('URL de biblioteca inválida');
    const cleanContent = content.slice(0, MAX_CONTENT_LENGTH);
    const encrypted = this.cipher.encrypt(cleanContent);
    const createdAt = Date.now();
    const cleanTitle = title.trim().slice(0, 2_048) || url;
    const result = this.database
      .prepare(
        'INSERT INTO library_pages (url, title, content_encrypted, created_at) VALUES (?, ?, ?, ?)',
      )
      .run(url, cleanTitle, encrypted, createdAt);
    return { id: Number(result.lastInsertRowid), url, title: cleanTitle, createdAt };
  }

  getContent(id: number): string | null {
    const row = this.database
      .prepare('SELECT content_encrypted FROM library_pages WHERE id = ?')
      .get(id) as { content_encrypted: string } | undefined;
    if (!row) return null;
    try {
      return this.cipher.decrypt(row.content_encrypted);
    } catch {
      return null;
    }
  }

  remove(id: number): void {
    this.database.prepare('DELETE FROM library_pages WHERE id = ?').run(id);
  }
}
