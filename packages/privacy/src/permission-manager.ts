import type { PermissionRecord } from '@shared';
import type { Database } from '@storage';

const PERMISSION_PATTERN = /^[a-z][a-z0-9-]{0,63}$/;

export function normalizePermissionOrigin(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Decisiones de permisos por sitio, persistidas en SQLite. */
export class PermissionManager {
  constructor(private readonly database: Database) {}

  getDecision(origin: string, permission: string): boolean | null {
    const normalized = normalizePermissionOrigin(origin);
    if (!normalized || !PERMISSION_PATTERN.test(permission)) return null;
    const row = this.database
      .prepare('SELECT decision FROM site_permissions WHERE origin = ? AND permission = ?')
      .get(normalized, permission) as { decision: number } | undefined;
    return row ? row.decision === 1 : null;
  }

  setDecision(origin: string, permission: string, allowed: boolean): void {
    const normalized = normalizePermissionOrigin(origin);
    if (!normalized) throw new Error('Origen inválido');
    if (!PERMISSION_PATTERN.test(permission)) throw new Error('Permiso inválido');
    this.database
      .prepare(
        `INSERT INTO site_permissions (origin, permission, decision, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(origin, permission) DO UPDATE SET
           decision = excluded.decision,
           updated_at = excluded.updated_at`,
      )
      .run(normalized, permission, allowed ? 1 : 0, Date.now());
  }

  list(): PermissionRecord[] {
    const rows = this.database
      .prepare(
        'SELECT origin, permission, decision, updated_at FROM site_permissions ORDER BY updated_at DESC',
      )
      .all() as unknown as Array<{
      origin: string;
      permission: string;
      decision: number;
      updated_at: number;
    }>;
    return rows.map((row) => ({
      origin: row.origin,
      permission: row.permission,
      allowed: row.decision === 1,
      updatedAt: row.updated_at,
    }));
  }

  revoke(origin: string, permission: string): void {
    const normalized = normalizePermissionOrigin(origin);
    if (!normalized) return;
    this.database
      .prepare('DELETE FROM site_permissions WHERE origin = ? AND permission = ?')
      .run(normalized, permission);
  }

  revokeOrigin(origin: string): void {
    const normalized = normalizePermissionOrigin(origin);
    if (!normalized) return;
    this.database.prepare('DELETE FROM site_permissions WHERE origin = ?').run(normalized);
  }
}
