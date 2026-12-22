import { DEFAULT_SEARCH_TEMPLATE } from '@shared';

const EXPLICIT_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const IPV4_HOST = /^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/;
const IPV6_HOST = /^\[[0-9a-f:]+\](:\d+)?$/i;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

export interface ResolveAddressOptions {
  searchTemplate?: string;
}

export function buildSearchUrl(query: string, searchTemplate: string = DEFAULT_SEARCH_TEMPLATE): string {
  if (!searchTemplate.includes('%s')) {
    throw new Error('La plantilla del buscador debe contener %s');
  }
  return searchTemplate.replace('%s', encodeURIComponent(query));
}

function toHttpUrl(candidate: string, secure: boolean): string | null {
  try {
    const url = new URL(`${secure ? 'https' : 'http'}://${candidate}`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}

/**
 * Heurística de autoridad: ejemplo.com, ejemplo.com:8080/ruta, localhost:3000,
 * 192.168.1.10, [::1]:8080. Los correos y las credenciales se buscan, no se
 * interpretan como URL.
 */
function looksLikeHostInput(raw: string): boolean {
  if (/\s/.test(raw)) return false;
  const authority = raw.split(/[/?#]/, 1)[0] ?? '';
  if (!authority || authority.includes('@')) return false;
  if (LOCAL_HOST.test(authority)) return true;
  if (IPV4_HOST.test(authority)) return true;
  if (IPV6_HOST.test(authority)) return true;
  const hostname = authority.split(':', 1)[0] ?? '';
  return hostname.includes('.') && /^[^\s@:]+(:\d+)?$/.test(authority);
}

/**
 * Convierte lo escrito en la barra de direcciones en una URL navegable o en
 * una búsqueda. Sólo se permiten esquemas http/https: esquemas opacos como
 * javascript:, data: o file: se tratan como texto de búsqueda, nunca se abren.
 */
export function resolveAddressBarInput(
  input: string,
  options: ResolveAddressOptions = {},
): string | null {
  const searchTemplate = options.searchTemplate ?? DEFAULT_SEARCH_TEMPLATE;
  const raw = input.trim();
  if (!raw) return null;

  if (EXPLICIT_SCHEME.test(raw)) {
    try {
      const url = new URL(raw);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
    } catch {
      // Cae al buscador.
    }
    return buildSearchUrl(raw, searchTemplate);
  }

  if (looksLikeHostInput(raw)) {
    const authority = raw.split(/[/?#]/, 1)[0] ?? '';
    const isLocal = LOCAL_HOST.test(authority);
    const url = toHttpUrl(raw, !isLocal);
    if (url) return url;
  }

  // Esquemas opacos (javascript:, data:, file:, mailto:…) y texto suelto van al buscador.
  return buildSearchUrl(raw, searchTemplate);
}
