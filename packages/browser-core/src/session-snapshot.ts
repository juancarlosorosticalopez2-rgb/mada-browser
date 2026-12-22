import { isAllowedNavigationUrl } from '@navigation';

export const SESSION_VERSION = 1;
export const MAX_SESSION_WINDOWS = 5;
export const MAX_SESSION_TABS_PER_WINDOW = 30;
const MAX_URL_LENGTH = 8_192;

export interface SessionTabSnapshot {
  /** null representa una pestaña de inicio sin URL. */
  url: string | null;
}

export interface SessionWindowSnapshot {
  tabs: SessionTabSnapshot[];
  activeIndex: number;
}

export interface SessionSnapshot {
  version: number;
  windows: SessionWindowSnapshot[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function sanitizeTab(value: unknown): SessionTabSnapshot | null {
  const record = asRecord(value);
  if (!record) return null;
  const url = record.url;
  if (url === null) return { url: null };
  if (typeof url !== 'string' || url.length > MAX_URL_LENGTH || !isAllowedNavigationUrl(url)) {
    return null;
  }
  return { url };
}

function sanitizeWindow(value: unknown): SessionWindowSnapshot | null {
  const record = asRecord(value);
  if (!record || !Array.isArray(record.tabs)) return null;

  const tabs: SessionTabSnapshot[] = [];
  for (const rawTab of record.tabs.slice(0, MAX_SESSION_TABS_PER_WINDOW)) {
    const tab = sanitizeTab(rawTab);
    if (tab) tabs.push(tab);
  }
  if (tabs.length === 0) tabs.push({ url: null });

  const rawIndex = record.activeIndex;
  const activeIndex =
    typeof rawIndex === 'number' && Number.isInteger(rawIndex)
      ? Math.min(Math.max(rawIndex, 0), tabs.length - 1)
      : 0;

  return { tabs, activeIndex };
}

/**
 * Valida y normaliza el archivo de sesión. Un archivo corrupto o manipulado
 * nunca debe provocar la apertura de esquemas peligrosos ni un consumo
 * desmedido de recursos.
 */
export function sanitizeSessionSnapshot(value: unknown): SessionSnapshot | null {
  const record = asRecord(value);
  if (!record || record.version !== SESSION_VERSION || !Array.isArray(record.windows)) {
    return null;
  }

  const windows: SessionWindowSnapshot[] = [];
  for (const rawWindow of record.windows.slice(0, MAX_SESSION_WINDOWS)) {
    const windowSnapshot = sanitizeWindow(rawWindow);
    if (windowSnapshot) windows.push(windowSnapshot);
  }

  if (windows.length === 0) return null;
  return { version: SESSION_VERSION, windows };
}
