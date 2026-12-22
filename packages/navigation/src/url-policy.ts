/**
 * Política de navegación: el contenido remoto sólo puede navegar a http/https.
 * Nunca se permite file:, data:, javascript:, blob: ni otros esquemas.
 */
export function isAllowedNavigationUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSecureUrl(rawUrl: string): boolean {
  try {
    return new URL(rawUrl).protocol === 'https:';
  } catch {
    return false;
  }
}
