import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { KEY_BYTES, decryptString, encryptString } from '@storage';

const key = randomBytes(KEY_BYTES);

describe('cifrado AES-256-GCM', () => {
  it('cifra y descifra texto', () => {
    const payload = encryptString('contenido secreto con ñ y emoji 🔐', key);
    expect(payload).not.toContain('contenido');
    expect(decryptString(payload, key)).toBe('contenido secreto con ñ y emoji 🔐');
  });

  it('genera un IV distinto en cada operación', () => {
    expect(encryptString('mismo texto', key)).not.toBe(encryptString('mismo texto', key));
  });

  it('falla con otra clave', () => {
    const payload = encryptString('secreto', key);
    expect(() => decryptString(payload, randomBytes(KEY_BYTES))).toThrow();
  });

  it('detecta manipulación del texto cifrado', () => {
    const payload = encryptString('secreto', key);
    const parts = payload.split(':');
    const data = parts[3] ?? '';
    const tampered = [...parts.slice(0, 3), `${data.slice(0, -4)}AAAA`].join(':');
    expect(() => decryptString(tampered, key)).toThrow();
  });

  it('rechaza formatos inválidos y claves de tamaño incorrecto', () => {
    expect(() => decryptString('basura', key)).toThrow();
    expect(() => encryptString('x', Buffer.alloc(16))).toThrow();
  });
});
