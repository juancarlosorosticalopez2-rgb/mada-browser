export type SearchEngineId = 'duckduckgo' | 'google' | 'bing' | 'brave' | 'custom';

export interface SearchEngineDefinition {
  id: Exclude<SearchEngineId, 'custom'>;
  name: string;
  template: string;
}

export const SEARCH_ENGINES: readonly SearchEngineDefinition[] = [
  { id: 'duckduckgo', name: 'DuckDuckGo', template: 'https://duckduckgo.com/?q=%s' },
  { id: 'brave', name: 'Brave Search', template: 'https://search.brave.com/search?q=%s' },
  { id: 'google', name: 'Google', template: 'https://www.google.com/search?q=%s' },
  { id: 'bing', name: 'Bing', template: 'https://www.bing.com/search?q=%s' },
];

const MAX_TEMPLATE_LENGTH = 2_048;

/** Una plantilla válida es http(s), contiene %s y no es desmesuradamente larga. */
export function isValidSearchTemplate(template: string): boolean {
  if (!template || template.length > MAX_TEMPLATE_LENGTH || !template.includes('%s')) {
    return false;
  }
  try {
    const url = new URL(template.replace('%s', 'consulta'));
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function resolveSearchTemplate(
  engine: SearchEngineId,
  customTemplate = '',
): string {
  if (engine === 'custom') {
    return isValidSearchTemplate(customTemplate)
      ? customTemplate
      : 'https://duckduckgo.com/?q=%s';
  }
  return SEARCH_ENGINES.find((candidate) => candidate.id === engine)?.template ?? SEARCH_ENGINES[0]?.template ?? 'https://duckduckgo.com/?q=%s';
}
