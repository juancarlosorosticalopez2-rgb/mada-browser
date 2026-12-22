import { describe, expect, it } from 'vitest';
import { isAllowedNavigationUrl, isSecureUrl } from '@navigation';

describe('isAllowedNavigationUrl', () => {
  it('permite http y https', () => {
    expect(isAllowedNavigationUrl('http://example.com')).toBe(true);
    expect(isAllowedNavigationUrl('https://example.com/a')).toBe(true);
  });

  it('bloquea otros esquemas y entradas inválidas', () => {
    for (const url of [
      'file:///etc/passwd',
      'javascript:alert(1)',
      'data:text/html,x',
      'about:blank',
      'ftp://example.com',
      'chrome://settings',
      'no es una url',
      '',
    ]) {
      expect(isAllowedNavigationUrl(url)).toBe(false);
    }
  });
});

describe('isSecureUrl', () => {
  it('detecta https', () => {
    expect(isSecureUrl('https://example.com')).toBe(true);
    expect(isSecureUrl('http://example.com')).toBe(false);
    expect(isSecureUrl('javascript:alert(1)')).toBe(false);
  });
});
