import { shell } from 'electron';

const MIN_INTERVAL_MS = 1_500;
let lastOpenedAt = 0;

/**
 * Abre una URL http(s) en el navegador del sistema. Rechaza cualquier otro
 * esquema y limita la frecuencia para que una página remota no pueda abrir
 * ventanas del sistema en cascada.
 */
export function openExternalSafely(rawUrl: string): void {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const now = Date.now();
  if (now - lastOpenedAt < MIN_INTERVAL_MS) return;
  lastOpenedAt = now;
  void shell.openExternal(url.href);
}
