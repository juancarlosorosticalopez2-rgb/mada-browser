export const APP_NAME = 'MADA';
export const APP_ID = 'com.mada.browser';
export const APP_VERSION = '0.3.0';

/** Altura de la franja de pestañas en píxeles. */
export const TAB_STRIP_HEIGHT = 40;

/** Altura de la barra de navegación en píxeles. Compartida entre main y renderer. */
export const TOOLBAR_HEIGHT = 56;

/** Anchura del panel lateral plegable. */
export const SIDE_PANEL_WIDTH = 360;

/** Límite de pestañas por ventana para evitar agotar recursos. */
export const MAX_TABS_PER_WINDOW = 30;

/** Plantilla de búsqueda por defecto. %s se sustituye por la consulta codificada. */
export const DEFAULT_SEARCH_TEMPLATE = 'https://duckduckgo.com/?q=%s';

/** Endpoint local por defecto de Ollama (IA opcional). */
export const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434';

/** Límites del factor de zoom de las páginas (50 %–200 %). */
export const MIN_ZOOM_FACTOR = 0.5;
export const MAX_ZOOM_FACTOR = 2;
export const DEFAULT_ZOOM_FACTOR = 1;
