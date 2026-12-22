import { describe, expect, it } from 'vitest';
import { buildSearchUrl, resolveAddressBarInput } from '@navigation';

const SEARCH = 'https://duckduckgo.com/?q=';

describe('buildSearchUrl', () => {
  it('codifica la consulta', () => {
    expect(buildSearchUrl('hola mundo')).toBe(`${SEARCH}hola%20mundo`);
  });

  it('rechaza plantillas sin %s', () => {
    expect(() => buildSearchUrl('x', 'https://example.com/search')).toThrow();
  });
});

describe('resolveAddressBarInput', () => {
  it('devuelve null para entradas vacías', () => {
    expect(resolveAddressBarInput('')).toBeNull();
    expect(resolveAddressBarInput('   ')).toBeNull();
  });

  it('respeta URLs http y https explícitas', () => {
    expect(resolveAddressBarInput('https://example.com')).toBe('https://example.com/');
    expect(resolveAddressBarInput('http://example.com/a?b=1')).toBe('http://example.com/a?b=1');
    expect(resolveAddressBarInput('  https://example.com  ')).toBe('https://example.com/');
  });

  it('prepende https a dominios sin esquema', () => {
    expect(resolveAddressBarInput('example.com')).toBe('https://example.com/');
    expect(resolveAddressBarInput('example.com/ruta?q=1')).toBe('https://example.com/ruta?q=1');
    expect(resolveAddressBarInput('sub.example.com:8080/x')).toBe('https://sub.example.com:8080/x');
  });

  it('usa http para hosts locales', () => {
    expect(resolveAddressBarInput('localhost:3000')).toBe('http://localhost:3000/');
    expect(resolveAddressBarInput('127.0.0.1:8080/a')).toBe('http://127.0.0.1:8080/a');
  });

  it('convierte texto suelto en búsqueda', () => {
    expect(resolveAddressBarInput('hola mundo')).toBe(`${SEARCH}hola%20mundo`);
    expect(resolveAddressBarInput('electron')).toBe(`${SEARCH}electron`);
    expect(resolveAddressBarInput('user@example.com')).toBe(`${SEARCH}user%40example.com`);
  });

  it('nunca abre esquemas peligrosos u opacos', () => {
    const dangerous = [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,<h1>x</h1>',
      'file:///etc/passwd',
      'ftp://example.com/archivo',
      'mailto:user@example.com',
      'about:blank',
    ];
    for (const input of dangerous) {
      expect(resolveAddressBarInput(input)).toBe(buildSearchUrl(input));
    }
  });

  it('admite una plantilla de búsqueda personalizada', () => {
    expect(
      resolveAddressBarInput('privacidad', { searchTemplate: 'https://search.example/?q=%s' }),
    ).toBe('https://search.example/?q=privacidad');
  });

  it('no lanza con dominios internacionales', () => {
    const result = resolveAddressBarInput('ñandú.com');
    expect(result).toMatch(/^https:\/\//);
  });
});
