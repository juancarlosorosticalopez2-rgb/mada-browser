import type { HistoryEntry } from '@shared';
import { isAllowedNavigationUrl } from '@navigation';
import type { Database } from '@storage';

interface HistoryRow {
  id: number;
  url: string;
  title: string;
  visited_at: number;
}

const MAX_HISTORY_ENTRIES = 10_000;
const DEDUPE_WINDOW_MS = 30_000;

function toEntry(row: HistoryRow): HistoryEntry {
  return { id: row.id, url: row.url, title: row.title, visitedAt: row.visited_at };
}

/** Historial local en SQLite. No sale del equipo. */
export class HistoryManager {
  constructor(private readonly database: Database) {}

  add(url: string, title: string, visitedAt = Date.now()): void {
    if (!isAllowedNavigationUrl(url)) return;
    const cleanTitle = title.trim().slice(0, 2_048);

    const last = this.database
      .prepare('SELECT id, url, title, visited_at FROM history ORDER BY id DESC LIMIT 1')
      .get() as HistoryRow | undefined;

    if (last && last.url === url && visitedAt - last.visited_at < DEDUPE_WINDOW_MS) {
      this.database
        .prepare('UPDATE history SET visited_at = ?, title = ? WHERE id = ?')
        .run(visitedAt, cleanTitle || last.title, last.id);
      return;
    }

    this.database
      .prepare('INSERT INTO history (url, title, visited_at) VALUES (?, ?, ?)')
      .run(url, cleanTitle, visitedAt);

    this.database
      .prepare(
        `DELETE FROM history WHERE id NOT IN (
           SELECT id FROM history ORDER BY visited_at DESC, id DESC LIMIT ${MAX_HISTORY_ENTRIES}
         )`,
      )
      .run();
  }

  search(query: string, limit = 200): HistoryEntry[] {
    const trimmed = query.trim();
    if (!trimmed) return this.recent(limit);

    const rows = this.database
      .prepare(
        `SELECT id, url, title, visited_at FROM history
         WHERE instr(lower(url), lower(?)) > 0 OR instr(lower(title), lower(?)) > 0
         ORDER BY visited_at DESC, id DESC LIMIT ?`,
      )
      .all(trimmed, trimmed, limit) as unknown as HistoryRow[];

    return rows.map(toEntry);
  }

  recent(limit = 200): HistoryEntry[] {
    const rows = this.database
      .prepare(
        'SELECT id, url, title, visited_at FROM history ORDER BY visited_at DESC, id DESC LIMIT ?',
      )
      .all(limit) as unknown as HistoryRow[];
    return rows.map(toEntry);
  }

  remove(id: number): void {
    this.database.prepare('DELETE FROM history WHERE id = ?').run(id);
  }

  clear(): void {
    this.database.exec('DELETE FROM history');
  }

  count(): number {
    const row = this.database.prepare('SELECT COUNT(*) AS total FROM history').get() as
      | { total: number }
      | undefined;
    return Number(row?.total ?? 0);
  }
}
