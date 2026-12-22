import { safeStorage } from 'electron';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  KEY_BYTES,
  decryptString,
  encryptString,
  generateEncryptionKey,
} from '@storage';

const KEY_FILENAME = 'secret.key';
const PLAIN_PREFIX = 'plain:';

/**
 * Cifra datos sensibles (por ejemplo el contenido de la biblioteca) con
 * AES-256-GCM. La clave se protege con safeStorage cuando el sistema lo
 * soporta; si no, se guarda un archivo local con permisos 0600 y se documenta
 * la limitación.
 */
export class SecretBox {
  private readonly key: Buffer;

  constructor(directory: string) {
    mkdirSync(directory, { recursive: true });
    const keyPath = path.join(directory, KEY_FILENAME);

    if (existsSync(keyPath)) {
      const stored = readFileSync(keyPath);
      const asText = stored.toString('utf8');
      if (asText.startsWith(PLAIN_PREFIX)) {
        this.key = Buffer.from(asText.slice(PLAIN_PREFIX.length), 'base64');
      } else if (safeStorage.isEncryptionAvailable()) {
        this.key = Buffer.from(safeStorage.decryptString(stored), 'base64');
      } else {
        throw new Error(
          'La clave de cifrado está protegida por el llavero del sistema, pero no está disponible',
        );
      }
    } else {
      this.key = generateEncryptionKey();
      if (safeStorage.isEncryptionAvailable()) {
        writeFileSync(keyPath, safeStorage.encryptString(this.key.toString('base64')), {
          mode: 0o600,
        });
      } else {
        writeFileSync(keyPath, `${PLAIN_PREFIX}${this.key.toString('base64')}`, { mode: 0o600 });
      }
    }

    if (this.key.length !== KEY_BYTES) {
      throw new Error('La clave de cifrado local está corrupta');
    }
  }

  encrypt(value: string): string {
    return encryptString(value, this.key);
  }

  decrypt(payload: string): string {
    return decryptString(payload, this.key);
  }
}
