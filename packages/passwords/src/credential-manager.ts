import type { CredentialSummary } from '@shared';
import type { Database } from '@storage';

export interface StringCipher {
  encrypt(value: string): string;
  decrypt(payload: string): string;
}

interface CredentialRow {
  id: number;
  origin: string;
  username: string;
  created_at: number;
  updated_at: number;
}

function normalizeOrigin(raw: string): string {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error();
    return url.origin;
  } catch {
    throw new Error('Origen inválido');
  }
}

function toSummary(row: CredentialRow): CredentialSummary {
  return {
    id: row.id,
    origin: row.origin,
    username: row.username,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Bóveda de credenciales. Las contraseñas se cifran antes de tocar SQLite y
 * nunca se envían al renderer.
 */
export class CredentialManager {
  constructor(
    private readonly database: Database,
    private readonly cipher: StringCipher,
  ) {}

  list(): CredentialSummary[] {
    const rows = this.database
      .prepare('SELECT id, origin, username, created_at, updated_at FROM credentials ORDER BY origin, username')
      .all() as unknown as CredentialRow[];
    return rows.map(toSummary);
  }

  save(origin: string, username: string, password: string): CredentialSummary {
    const normalized = normalizeOrigin(origin);
    const cleanUser = username.trim();
    if (!cleanUser || cleanUser.length > 320) throw new Error('Usuario inválido');
    if (!password || password.length > 4_096) throw new Error('Contraseña inválida');

    const encrypted = this.cipher.encrypt(password);
    const now = Date.now();
    this.database
      .prepare(
        `INSERT INTO credentials (origin, username, password_encrypted, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(origin, username) DO UPDATE SET
           password_encrypted = excluded.password_encrypted,
           updated_at = excluded.updated_at`,
      )
      .run(normalized, cleanUser, encrypted, now, now);

    const row = this.database
      .prepare('SELECT id, origin, username, created_at, updated_at FROM credentials WHERE origin = ? AND username = ?')
      .get(normalized, cleanUser) as unknown as CredentialRow;
    return toSummary(row);
  }

  remove(id: number): void {
    this.database.prepare('DELETE FROM credentials WHERE id = ?').run(id);
  }

  /** Uso interno del proceso principal (portapapeles); nunca cruza el IPC. */
  getPassword(id: number): string | null {
    const row = this.database
      .prepare('SELECT password_encrypted FROM credentials WHERE id = ?')
      .get(id) as { password_encrypted: string } | undefined;
    if (!row) return null;
    try {
      return this.cipher.decrypt(row.password_encrypted);
    } catch {
      return null;
    }
  }
}
