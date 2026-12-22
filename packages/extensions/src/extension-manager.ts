import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { ExtensionSummary } from '@shared';
import {
  MAX_EXTENSION_MANIFEST_BYTES,
  MAX_EXTENSION_PATH_LENGTH,
  isValidExtensionId,
  parseExtensionManifest,
} from './manifest';

/**
 * Registro mínimo que el adaptador de Electron entrega al gestor. `path` sólo
 * se usa dentro del proceso principal para detectar duplicados: nunca se envía
 * al renderer.
 */
export interface LoadedExtensionRecord {
  id: string;
  name: string;
  version: string;
  path?: string;
}

/**
 * Frontera con Electron. El paquete de extensiones es puro respecto a Electron:
 * el proceso principal implementa este adaptador sobre `session`.
 */
export interface ExtensionSessionAdapter {
  loadExtension(
    directory: string,
    options: { allowFileAccess: boolean },
  ): Promise<LoadedExtensionRecord>;
  getAllExtensions(): LoadedExtensionRecord[];
  removeExtension(id: string): void;
}

async function resolveExtensionDirectory(directory: unknown): Promise<string> {
  if (typeof directory !== 'string') throw new Error('Ruta de extensión inválida');
  const trimmed = directory.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_EXTENSION_PATH_LENGTH ||
    trimmed.includes('\u0000')
  ) {
    throw new Error('Ruta de extensión inválida');
  }
  if (!path.isAbsolute(trimmed)) {
    throw new Error('La ruta de la extensión debe ser absoluta');
  }

  const info = await stat(trimmed).catch(() => null);
  if (!info) throw new Error('La extensión seleccionada no existe');
  if (!info.isDirectory()) {
    throw new Error('La extensión debe ser un directorio desempaquetado');
  }

  const resolved = await realpath(trimmed);
  if (resolved.length > MAX_EXTENSION_PATH_LENGTH) {
    throw new Error('Ruta de extensión inválida');
  }
  return resolved;
}

async function readExtensionManifest(directory: string): Promise<string> {
  const manifestPath = path.join(directory, 'manifest.json');
  const info = await stat(manifestPath).catch(() => null);
  if (!info) throw new Error('La extensión no contiene manifest.json');
  if (!info.isFile()) throw new Error('manifest.json no es un archivo');
  if (info.size > MAX_EXTENSION_MANIFEST_BYTES) {
    throw new Error(
      `manifest.json supera el límite de ${MAX_EXTENSION_MANIFEST_BYTES} bytes`,
    );
  }
  try {
    return await readFile(manifestPath, 'utf8');
  } catch {
    throw new Error('No se pudo leer manifest.json');
  }
}

function toSummary(extension: LoadedExtensionRecord): ExtensionSummary {
  return {
    id: extension.id,
    name: extension.name.slice(0, 128),
    version: extension.version.slice(0, 32),
  };
}

/**
 * Carga, lista y quita extensiones desempaquetadas en una sesión concreta.
 * Siempre carga con `allowFileAccess: false` y valida el manifiesto antes de
 * tocar Electron. No persiste rutas: tras reiniciar no se carga nada solo.
 */
export class ExtensionManager {
  constructor(private readonly adapter: ExtensionSessionAdapter) {}

  async load(directory: string): Promise<ExtensionSummary> {
    const resolved = await resolveExtensionDirectory(directory);
    const manifest = parseExtensionManifest(await readExtensionManifest(resolved));
    if (!manifest) {
      throw new Error(
        'Manifiesto inválido: se requieren name, version y manifest_version 2 o 3',
      );
    }
    if (this.adapter.getAllExtensions().some((extension) => extension.path === resolved)) {
      throw new Error('La extensión ya está cargada');
    }

    let loaded: LoadedExtensionRecord;
    try {
      loaded = await this.adapter.loadExtension(resolved, { allowFileAccess: false });
    } catch (error) {
      throw new Error('Electron rechazó la extensión: la compatibilidad es parcial', {
        cause: error,
      });
    }
    if (!isValidExtensionId(loaded.id)) {
      throw new Error('Electron devolvió un identificador de extensión inválido');
    }
    return toSummary(loaded);
  }

  list(): ExtensionSummary[] {
    return this.adapter
      .getAllExtensions()
      .filter((extension) => isValidExtensionId(extension.id))
      .map(toSummary)
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  }

  remove(id: string): void {
    if (!isValidExtensionId(id)) throw new Error('Identificador de extensión inválido');
    if (!this.adapter.getAllExtensions().some((extension) => extension.id === id)) {
      throw new Error('La extensión no está cargada');
    }
    this.adapter.removeExtension(id);
  }
}
