/**
 * Validación pura del manifiesto de una extensión desempaquetada.
 *
 * MADA no implementa un motor de extensiones propio: delega en Electron, que
 * sólo soporta una parte de las APIs de Chrome. Estas comprobaciones son la
 * primera barrera antes de entregar una ruta a `session.loadExtension`.
 */

/** Un manifiesto real ronda unos pocos KB; 256 KB deja margen de sobra. */
export const MAX_EXTENSION_MANIFEST_BYTES = 256 * 1024;
export const MAX_EXTENSION_PATH_LENGTH = 4_096;
export const MAX_EXTENSION_NAME_LENGTH = 128;
export const MAX_EXTENSION_VERSION_LENGTH = 32;
export const MAX_EXTENSION_ID_LENGTH = 128;

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
/** Chrome admite de 1 a 4 componentes numéricos, cada uno de 0 a 65535. */
const VERSION_PATTERN = /^\d{1,5}(\.\d{1,5}){0,3}$/;
const EXTENSION_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

export type ExtensionManifestVersion = 2 | 3;

export interface ExtensionManifestSummary {
  name: string;
  version: string;
  manifestVersion: ExtensionManifestVersion;
}

/**
 * Valida `manifest.json` (ya leído como texto): JSON objeto, `name` acotado y
 * sin controles, `version` numérica tipo Chrome y `manifest_version` 2 o 3.
 * Devuelve null si no es válido.
 */
export function parseExtensionManifest(raw: unknown): ExtensionManifestSummary | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  if (Buffer.byteLength(raw, 'utf8') > MAX_EXTENSION_MANIFEST_BYTES) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;

  const record = parsed as Record<string, unknown>;
  const name = record.name;
  const version = record.version;
  const manifestVersion = record.manifest_version;

  if (typeof name !== 'string') return null;
  const trimmedName = name.trim();
  if (
    trimmedName.length === 0 ||
    trimmedName.length > MAX_EXTENSION_NAME_LENGTH ||
    CONTROL_CHARACTERS.test(trimmedName)
  ) {
    return null;
  }

  if (
    typeof version !== 'string' ||
    version.length > MAX_EXTENSION_VERSION_LENGTH ||
    !VERSION_PATTERN.test(version) ||
    version.split('.').some((part) => Number(part) > 65_535)
  ) {
    return null;
  }

  if (manifestVersion !== 2 && manifestVersion !== 3) return null;

  return { name: trimmedName, version, manifestVersion };
}

/** Un id de extensión es opaco, pero acotado y sin separadores de ruta. */
export function isValidExtensionId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_EXTENSION_ID_LENGTH &&
    EXTENSION_ID_PATTERN.test(value)
  );
}

/** Valida `{ id: string }` para quitar una extensión. */
export function parseExtensionIdRequest(payload: unknown): { id: string } | null {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return null;
  const record = payload as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== 1 || !keys.includes('id')) return null;
  return isValidExtensionId(record.id) ? { id: record.id } : null;
}
