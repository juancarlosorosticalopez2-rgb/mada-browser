import { DEFAULT_OLLAMA_URL } from '@shared';

export { DEFAULT_OLLAMA_URL };

/**
 * Sólo loopback. La URL de Ollama la controla el usuario, así que se valida de
 * forma estricta para que el proceso principal nunca pueda usarse como proxy
 * SSRF hacia la red local o Internet.
 */
const LOOPBACK_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const MAX_ENDPOINT_LENGTH = 512;
const MAX_MODEL_NAME_LENGTH = 200;

/**
 * Normaliza y valida el endpoint de Ollama. Devuelve el origen canónico
 * (`http://host:puerto`) o `null` si no es un loopback HTTP limpio.
 *
 * Se rechazan credenciales embebidas, rutas, consultas, fragmentos, esquemas
 * distintos de `http:` y cualquier host que no sea 127.0.0.1, localhost o ::1.
 * El parser de URL normaliza formas numéricas (`127.1`, `2130706433`), que
 * siguen siendo loopback, y descarta hosts como `localhost.evil.com`.
 */
export function parseOllamaBaseUrl(input: string): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ENDPOINT_LENGTH) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:') return null;
  if (url.username !== '' || url.password !== '') return null;
  if (url.pathname !== '/' && url.pathname !== '') return null;
  if (url.search !== '' || url.hash !== '') return null;
  if (!LOOPBACK_HOSTNAMES.has(url.hostname.toLowerCase())) return null;

  return url.origin;
}

/**
 * Valida un nombre de modelo de Ollama. La cadena vacía es válida (modelo aún
 * sin elegir); los nombres admiten el formato `namespace/modelo:etiqueta`.
 */
export function isValidOllamaModel(model: string): boolean {
  if (typeof model !== 'string') return false;
  if (model === '') return true;
  if (model.length > MAX_MODEL_NAME_LENGTH || model !== model.trim()) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(model);
}
