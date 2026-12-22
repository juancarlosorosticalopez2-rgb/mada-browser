import type { Session } from 'electron';

/**
 * Lista de bloqueo en formato hosts (0.0.0.0 dominio). Se usa una compilación
 * de listas públicas; los dominios se comparan también por sufijo.
 */
export function parseHostsList(text: string): Set<string> {
  const domains = new Set<string>();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = (rawLine.split('#', 1)[0] ?? '').trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const host = parts[1]?.toLowerCase();
    if (!host || !host.includes('.')) continue;
    if (!/^[a-z0-9.-]+$/.test(host)) continue;
    domains.add(host);
  }
  return domains;
}

export function isBlockedHost(hostname: string, domains: ReadonlySet<string>): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost')) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) return false;

  let candidate = host;
  for (;;) {
    if (domains.has(candidate)) return true;
    const dot = candidate.indexOf('.');
    if (dot === -1) return false;
    candidate = candidate.slice(dot + 1);
  }
}

export class TrackerBlocker {
  constructor(private readonly domains: ReadonlySet<string>) {}

  get ruleCount(): number {
    return this.domains.size;
  }

  attach(session: Session): void {
    session.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
      if (details.resourceType === 'mainFrame') {
        callback({});
        return;
      }
      let hostname = '';
      try {
        hostname = new URL(details.url).hostname;
      } catch {
        callback({});
        return;
      }
      callback(isBlockedHost(hostname, this.domains) ? { cancel: true } : {});
    });
  }
}
