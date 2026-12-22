import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { ProfileSummary } from '@shared';

const FILE_VERSION = 1;
const MAX_PROFILES = 20;
const MAX_FILE_BYTES = 100_000;
const DEFAULT_PROFILE_ID = 'default';
const DEFAULT_PROFILE_NAME = 'Personal';
const ID_PATTERN = /^[a-z0-9-]{1,64}$/;

export interface ProfileRecord {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number;
}

interface ProfilesFile {
  version: number;
  activeProfileId: string;
  profiles: ProfileRecord[];
}

function validName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.trim().length <= 60 &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

function sanitizeFile(value: unknown): ProfilesFile | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (record.version !== FILE_VERSION || !Array.isArray(record.profiles)) return null;

  const seen = new Set<string>();
  const profiles: ProfileRecord[] = [];
  for (const entry of record.profiles.slice(0, MAX_PROFILES)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const profile = entry as Record<string, unknown>;
    const id = profile.id;
    const name = profile.name;
    if (typeof id !== 'string' || !ID_PATTERN.test(id) || seen.has(id) || !validName(name)) {
      continue;
    }
    seen.add(id);
    profiles.push({
      id,
      name: name.trim(),
      createdAt: typeof profile.createdAt === 'number' ? profile.createdAt : Date.now(),
      lastUsedAt: typeof profile.lastUsedAt === 'number' ? profile.lastUsedAt : Date.now(),
    });
  }

  if (profiles.length === 0) return null;
  const activeProfileId =
    typeof record.activeProfileId === 'string' &&
    profiles.some((profile) => profile.id === record.activeProfileId)
      ? record.activeProfileId
      : (profiles[0]?.id ?? DEFAULT_PROFILE_ID);

  return { version: FILE_VERSION, activeProfileId, profiles };
}

function defaultFile(): ProfilesFile {
  const now = Date.now();
  return {
    version: FILE_VERSION,
    activeProfileId: DEFAULT_PROFILE_ID,
    profiles: [
      { id: DEFAULT_PROFILE_ID, name: DEFAULT_PROFILE_NAME, createdAt: now, lastUsedAt: now },
    ],
  };
}

/**
 * Índice de perfiles y directorios de datos. Cada perfil tiene su propia base de
 * datos, sesión de navegación y almacenamiento.
 */
export class ProfileStore {
  private readonly filePath: string;
  private readonly profilesDirectory: string;

  constructor(private readonly baseDirectory: string) {
    this.filePath = path.join(baseDirectory, 'profiles.json');
    this.profilesDirectory = path.join(baseDirectory, 'profiles');
  }

  list(): ProfileSummary[] {
    return this.load().profiles.map((profile) => ({ ...profile }));
  }

  getActive(): ProfileRecord {
    const file = this.load();
    const active = file.profiles.find((profile) => profile.id === file.activeProfileId);
    const fallback = file.profiles[0];
    if (!active && !fallback) throw new Error('No hay perfiles disponibles');
    return { ...(active ?? fallback!) };
  }

  getProfileDirectory(id: string): string {
    if (!ID_PATTERN.test(id)) throw new Error('Identificador de perfil inválido');
    return path.join(this.profilesDirectory, id);
  }

  create(name: string): ProfileRecord {
    if (!validName(name)) throw new Error('Nombre de perfil inválido');
    const file = this.load();
    if (file.profiles.length >= MAX_PROFILES) throw new Error('Se alcanzó el máximo de perfiles');

    const now = Date.now();
    const profile: ProfileRecord = {
      id: randomUUID(),
      name: name.trim(),
      createdAt: now,
      lastUsedAt: now,
    };
    file.profiles.push(profile);
    this.save(file);
    return { ...profile };
  }

  setActive(id: string): void {
    const file = this.load();
    const profile = file.profiles.find((candidate) => candidate.id === id);
    if (!profile) throw new Error('El perfil no existe');
    file.activeProfileId = id;
    profile.lastUsedAt = Date.now();
    this.save(file);
  }

  private load(): ProfilesFile {
    try {
      if (existsSync(this.filePath) && statSync(this.filePath).size <= MAX_FILE_BYTES) {
        const parsed: unknown = JSON.parse(readFileSync(this.filePath, 'utf8'));
        const sanitized = sanitizeFile(parsed);
        if (sanitized) return sanitized;
      }
    } catch {
      // Archivo corrupto o ilegible: se usa el perfil por defecto en memoria.
    }
    return defaultFile();
  }

  private save(file: ProfilesFile): void {
    mkdirSync(this.baseDirectory, { recursive: true });
    const temporary = `${this.filePath}.tmp`;
    writeFileSync(temporary, JSON.stringify(file, null, 2), { mode: 0o600 });
    renameSync(temporary, this.filePath);
  }
}

export { DEFAULT_PROFILE_ID };
