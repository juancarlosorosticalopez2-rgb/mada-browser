import { DatabaseSync, type StatementSync } from 'node:sqlite';

export interface Migration {
  version: number;
  name: string;
  up(database: DatabaseSync): void;
}

/**
 * Envoltorio de la SQLite integrada en Node/Electron. Sin dependencias nativas
 * adicionales, lo que simplifica el empaquetado multiplataforma.
 */
export class Database {
  private readonly connection: DatabaseSync;

  constructor(filePath: string) {
    this.connection = new DatabaseSync(filePath);
    this.connection.exec('PRAGMA journal_mode = WAL');
    this.connection.exec('PRAGMA foreign_keys = ON');
    this.connection.exec('PRAGMA busy_timeout = 5000');
    this.connection.exec('PRAGMA synchronous = NORMAL');
  }

  get raw(): DatabaseSync {
    return this.connection;
  }

  migrate(migrations: readonly Migration[]): void {
    const row = this.connection.prepare('PRAGMA user_version').get() as
      | { user_version?: number }
      | undefined;
    const current = Number(row?.user_version ?? 0);

    for (const migration of [...migrations].sort((a, b) => a.version - b.version)) {
      if (migration.version <= current) continue;
      this.transaction(() => {
        migration.up(this.connection);
        this.connection.exec(`PRAGMA user_version = ${migration.version}`);
      });
    }
  }

  prepare(sql: string): StatementSync {
    return this.connection.prepare(sql);
  }

  exec(sql: string): void {
    this.connection.exec(sql);
  }

  transaction<T>(action: () => T): T {
    this.connection.exec('BEGIN IMMEDIATE');
    try {
      const result = action();
      this.connection.exec('COMMIT');
      return result;
    } catch (error) {
      try {
        this.connection.exec('ROLLBACK');
      } catch {
        // La transacción ya pudo haber sido revertida por SQLite.
      }
      throw error;
    }
  }

  close(): void {
    this.connection.close();
  }
}
