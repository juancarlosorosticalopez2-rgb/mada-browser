import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ProfileStore } from '@profiles';

const directories: string[] = [];

function createStore(): { store: ProfileStore; directory: string } {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'mada-profiles-'));
  directories.push(directory);
  return { store: new ProfileStore(directory), directory };
}

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('ProfileStore', () => {
  it('crea un perfil por defecto', () => {
    const { store } = createStore();
    const profiles = store.list();
    expect(profiles).toHaveLength(1);
    expect(profiles[0]?.name).toBe('Personal');
    expect(store.getActive().id).toBe(profiles[0]?.id);
  });

  it('crea perfiles y activa uno distinto de forma persistente', () => {
    const { store, directory } = createStore();
    const created = store.create('Trabajo');
    store.setActive(created.id);

    const reloaded = new ProfileStore(directory);
    expect(reloaded.list().map((profile) => profile.name)).toEqual(['Personal', 'Trabajo']);
    expect(reloaded.getActive().id).toBe(created.id);
  });

  it('genera directorios separados por perfil', () => {
    const { store } = createStore();
    const first = store.getActive();
    const second = store.create('Trabajo');
    expect(store.getProfileDirectory(first.id)).not.toBe(store.getProfileDirectory(second.id));
    expect(() => store.getProfileDirectory('../escape')).toThrow();
  });

  it('rechaza nombres inválidos y activaciones inexistentes', () => {
    const { store } = createStore();
    expect(() => store.create('   ')).toThrow();
    expect(() => store.create('x'.repeat(61))).toThrow();
    expect(() => store.setActive('no-existe')).toThrow();
  });

  it('recupera el perfil por defecto si el archivo está corrupto', () => {
    const { store, directory } = createStore();
    writeFileSync(path.join(directory, 'profiles.json'), '{ roto');
    expect(store.list()).toHaveLength(1);
    expect(store.getActive().id).toBe('default');
  });
});
