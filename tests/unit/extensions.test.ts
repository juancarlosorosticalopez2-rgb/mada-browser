import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ExtensionManager,
  MAX_EXTENSION_MANIFEST_BYTES,
  isValidExtensionId,
  parseExtensionIdRequest,
  parseExtensionManifest,
  type ExtensionSessionAdapter,
  type LoadedExtensionRecord,
} from '@extensions';

const createdDirectories: string[] = [];

function makeDirectory(): string {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'mada-ext-'));
  createdDirectories.push(directory);
  return directory;
}

function writeManifest(directory: string, manifest: unknown): void {
  writeFileSync(
    path.join(directory, 'manifest.json'),
    typeof manifest === 'string' ? manifest : JSON.stringify(manifest),
  );
}

interface FakeAdapter {
  adapter: ExtensionSessionAdapter;
  records: LoadedExtensionRecord[];
  loads: Array<{ directory: string; options: { allowFileAccess: boolean } }>;
  removals: string[];
}

function createAdapter(initial: LoadedExtensionRecord[] = []): FakeAdapter {
  const records = [...initial];
  const loads: FakeAdapter['loads'] = [];
  const removals: string[] = [];
  const adapter: ExtensionSessionAdapter = {
    loadExtension: vi.fn(async (directory, options) => {
      loads.push({ directory, options });
      const record: LoadedExtensionRecord = {
        id: 'abcdefghijklmnop',
        name: 'Extensión de prueba',
        version: '1.0.0',
        path: directory,
      };
      records.push(record);
      return record;
    }),
    getAllExtensions: () => [...records],
    removeExtension: vi.fn((id: string) => {
      removals.push(id);
      const index = records.findIndex((record) => record.id === id);
      if (index >= 0) records.splice(index, 1);
    }),
  };
  return { adapter, records, loads, removals };
}

afterEach(() => {
  for (const directory of createdDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('parseExtensionManifest', () => {
  it('acepta manifiestos V2 y V3 mínimos', () => {
    expect(
      parseExtensionManifest(
        JSON.stringify({ manifest_version: 3, name: '  MADA Test  ', version: '1.2.3' }),
      ),
    ).toEqual({ name: 'MADA Test', version: '1.2.3', manifestVersion: 3 });
    expect(
      parseExtensionManifest(
        JSON.stringify({ manifest_version: 2, name: 'Clásica', version: '0.1' }),
      ),
    ).toEqual({ name: 'Clásica', version: '0.1', manifestVersion: 2 });
  });

  it('rechaza manifiestos incompletos o con tipos incorrectos', () => {
    for (const manifest of [
      null,
      '',
      'no es json',
      '[]',
      'null',
      {},
      { name: 'X', version: '1.0' },
      { name: 'X', manifest_version: 3 },
      { version: '1.0', manifest_version: 3 },
      { name: '', version: '1.0', manifest_version: 3 },
      { name: 'X', version: 1, manifest_version: 3 },
      { name: 'X', version: '1.0', manifest_version: '3' },
      { name: 'X', version: '1.0', manifest_version: 4 },
    ]) {
      expect(parseExtensionManifest(manifest)).toBeNull();
    }
  });

  it('acota nombre, versión y tamaño', () => {
    const base = { manifest_version: 3, name: 'X', version: '1.0' };
    expect(parseExtensionManifest(JSON.stringify({ ...base, name: 'x'.repeat(129) }))).toBeNull();
    expect(parseExtensionManifest(JSON.stringify({ ...base, name: 'a\u0000b' }))).toBeNull();
    expect(parseExtensionManifest(JSON.stringify({ ...base, version: '1.2.3.4.5' }))).toBeNull();
    expect(parseExtensionManifest(JSON.stringify({ ...base, version: '70000' }))).toBeNull();
    expect(parseExtensionManifest(JSON.stringify({ ...base, version: 'beta' }))).toBeNull();
    expect(parseExtensionManifest('x'.repeat(MAX_EXTENSION_MANIFEST_BYTES + 1))).toBeNull();
  });
});

describe('isValidExtensionId y parseExtensionIdRequest', () => {
  it('acepta ids opacos acotados', () => {
    expect(isValidExtensionId('abcdefghijklmnop')).toBe(true);
    expect(isValidExtensionId('a-b_C9')).toBe(true);
    expect(parseExtensionIdRequest({ id: 'abcdefghijklmnop' })).toEqual({
      id: 'abcdefghijklmnop',
    });
  });

  it('rechaza ids vacíos, largos o con separadores de ruta', () => {
    for (const id of ['', 'a/b', '../x', 'a b', 'x'.repeat(129), 42, null]) {
      expect(isValidExtensionId(id)).toBe(false);
    }
    for (const payload of [null, {}, { id: '' }, { id: '../x' }, { id: 'ok', extra: true }]) {
      expect(parseExtensionIdRequest(payload)).toBeNull();
    }
  });
});

describe('ExtensionManager.load', () => {
  it('valida el manifiesto y carga con allowFileAccess desactivado', async () => {
    const directory = makeDirectory();
    writeManifest(directory, { manifest_version: 3, name: 'MADA Test', version: '1.0.0' });
    const { adapter, loads } = createAdapter();
    const manager = new ExtensionManager(adapter);

    await expect(manager.load(directory)).resolves.toEqual({
      id: 'abcdefghijklmnop',
      name: 'Extensión de prueba',
      version: '1.0.0',
    });
    expect(loads).toHaveLength(1);
    expect(loads[0]?.options).toEqual({ allowFileAccess: false });
    expect(loads[0]?.directory).toBe(realpathSync(directory));
  });

  it('rechaza un manifiesto inválido sin llamar a Electron', async () => {
    const directory = makeDirectory();
    writeManifest(directory, { name: 'Sin versión', manifest_version: 3 });
    const { adapter, loads } = createAdapter();
    const manager = new ExtensionManager(adapter);

    await expect(manager.load(directory)).rejects.toThrow(/Manifiesto inválido/);
    expect(loads).toHaveLength(0);
  });

  it('rechaza manifiestos que superan el límite de tamaño', async () => {
    const directory = makeDirectory();
    writeManifest(directory, 'x'.repeat(MAX_EXTENSION_MANIFEST_BYTES + 1));
    const manager = new ExtensionManager(createAdapter().adapter);

    await expect(manager.load(directory)).rejects.toThrow(/supera el límite/);
  });

  it('rechaza directorios sin manifest.json, rutas relativas y archivos', async () => {
    const emptyDirectory = makeDirectory();
    const manifestDirectory = makeDirectory();
    writeManifest(manifestDirectory, { manifest_version: 2, name: 'X', version: '1' });
    const filePath = path.join(emptyDirectory, 'archivo.txt');
    writeFileSync(filePath, 'x');
    const manager = new ExtensionManager(createAdapter().adapter);

    await expect(manager.load(emptyDirectory)).rejects.toThrow(/no contiene manifest.json/);
    await expect(manager.load('relativa/extension')).rejects.toThrow(/debe ser absoluta/);
    await expect(manager.load(filePath)).rejects.toThrow(/directorio desempaquetado/);
    await expect(manager.load(path.join(emptyDirectory, 'no-existe'))).rejects.toThrow(
      /no existe/,
    );
  });

  it('no carga dos veces la misma ruta', async () => {
    const directory = makeDirectory();
    writeManifest(directory, { manifest_version: 3, name: 'MADA Test', version: '1.0.0' });
    const resolved = realpathSync(directory);
    const { adapter, loads } = createAdapter([
      { id: 'abcdefghijklmnop', name: 'MADA Test', version: '1.0.0', path: resolved },
    ]);
    const manager = new ExtensionManager(adapter);

    await expect(manager.load(directory)).rejects.toThrow(/ya está cargada/);
    expect(loads).toHaveLength(0);
  });

  it('convierte un fallo de Electron en un mensaje acotado', async () => {
    const directory = makeDirectory();
    writeManifest(directory, { manifest_version: 3, name: 'MADA Test', version: '1.0.0' });
    const adapter: ExtensionSessionAdapter = {
      loadExtension: async () => {
        throw new Error('ruta interna /home/alguien/secreto');
      },
      getAllExtensions: () => [],
      removeExtension: () => undefined,
    };
    const manager = new ExtensionManager(adapter);

    await expect(manager.load(directory)).rejects.toThrow(
      'Electron rechazó la extensión: la compatibilidad es parcial',
    );
  });
});

describe('ExtensionManager.list y remove', () => {
  it('lista sólo resúmenes válidos, ordenados y sin rutas', () => {
    const { adapter } = createAdapter([
      { id: 'bbbb', name: 'Zeta', version: '2.0', path: '/ruta/privada' },
      { id: 'aaaa', name: 'Alfa', version: '1.0', path: '/otra/ruta' },
      { id: 'inválido', name: 'Mala', version: '1.0' },
    ]);
    const manager = new ExtensionManager(adapter);

    expect(manager.list()).toEqual([
      { id: 'aaaa', name: 'Alfa', version: '1.0' },
      { id: 'bbbb', name: 'Zeta', version: '2.0' },
    ]);
  });

  it('quita una extensión cargada y rechaza ids inválidos o desconocidos', () => {
    const { adapter, removals } = createAdapter([
      { id: 'abcdefghijklmnop', name: 'MADA', version: '1.0.0' },
    ]);
    const manager = new ExtensionManager(adapter);

    manager.remove('abcdefghijklmnop');
    expect(removals).toEqual(['abcdefghijklmnop']);
    expect(() => manager.remove('otro-id')).toThrow(/no está cargada/);
    expect(() => manager.remove('a/b')).toThrow(/Identificador/);
  });
});
