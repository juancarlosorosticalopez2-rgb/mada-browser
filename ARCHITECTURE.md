# Arquitectura de Mada

Documento vivo. Describe la arquitectura **implementada** hasta la fase 6 y las decisiones que condicionan las fases siguientes.

## 1. Visión general

Mada es una aplicación Electron compuesta por tres contextos con privilegios distintos:

```text
┌──────────────────────────────────────────────────────────────┐
│ MAIN PROCESS (Node.js, privilegiado)                         │
│  WindowManager · TabManager · DownloadManager · IPC · SQLite    │
└───────────────┬──────────────────────────────┬───────────────┘
                │ preload (contextBridge)      │ WebContentsView × N
                ▼                              ▼
┌──────────────────────────────┐  ┌──────────────────────────────┐
│ UI RENDERER (local, React)    │  │ PAGE RENDERERS (web remota)   │
│  TabStrip · Toolbar · Panel  │  │  Sin preload · Sin Node.js    │
│  sandbox + contextIsolation  │  │  sandbox + contextIsolation  │
│  Sesión por defecto          │  │  Sesión "persist:mada-browsing"│
└──────────────────────────────┘  └──────────────────────────────┘
```

La interfaz ocupa toda la ventana. Cada pestaña es una `WebContentsView` independiente superpuesta en la región inferior a la franja de pestañas (40 px) y a la barra de navegación (56 px); sólo la pestaña activa es visible. Cuando se muestra la página de inicio o un error, la vista se oculta y la interfaz React ocupa el área. El panel lateral de descargas reduce el ancho de la vista web en lugar de taparla.

## 2. Principios

1. **Mínimo privilegio:** el contenido remoto no tiene preload, ni Node.js, ni acceso al bridge.
2. **Aislamiento:** sandbox global (`app.enableSandbox()`), `contextIsolation`, `webSecurity`.
3. **Frontera única:** todo lo privilegiado ocurre en el proceso principal; el renderer de UI sólo pide operaciones concretas.
4. **Validación en la frontera:** remitente, marco y forma del mensaje antes de ejecutar cualquier IPC.
5. **Denegar por defecto:** permisos, ventanas emergentes, descargas y esquemas no HTTP(S).
6. **Sin telemetría:** no hay analítica, cuentas ni servidores del proyecto.
7. **Crecer con código real:** los paquetes se crean cuando contienen funcionalidad, no como placeholders.

## 3. Estructura actual del repositorio

```text
apps/desktop/
  main/
    index.ts        ciclo de vida de la app, instancia única
    window.ts       MainWindow: BrowserWindow, layout, panel lateral, broadcast
    window-manager.ts  ventanas activas y persistencia de la sesión de pestañas
    ipc.ts          registro y validación de canales IPC
    menu.ts         menú nativo funcional
    security.ts     endurecimiento global, permisos
    secret-box.ts   clave local y cifrado de datos sensibles
    services.ts     contrato de servicios compartidos por IPC y menú
  preload/
    index.ts        API tipada expuesta como window.mada
  renderer/
    index.html      CSP inyectada por Vite según el modo
    src/
      App.tsx       estado, tema, dirección y composición
      main.tsx      arranque de React y variables de layout
      components/   TabStrip, Toolbar, DownloadsPanel, NewTabPage, ErrorPage, iconos
      styles/       tokens globales y CSS Modules
      assets/fonts/ Space Grotesk (OFL) + licencia
packages/
  shared/           constantes, tipos, canales IPC y validadores
  navigation/       resolución de entrada y política de URLs
  browser-core/     NavigationManager (pestaña), TabManager, DownloadManager,
                    sesión, atajos y apertura segura de enlaces externos
  storage/          SQLite integrada, migraciones y cifrado AES-256-GCM
  history/          historial local con búsqueda
  bookmarks/        marcadores y carpetas
  settings/         ajustes persistentes
  profiles/         perfiles independientes y sus directorios
  library/          biblioteca de páginas guardadas (contenido cifrado)
  extensions/       validación de manifiestos y gestión de extensiones desempaquetadas (sin Electron)
  ai-local/         cliente HTTP de Ollama (sólo loopback), limpieza y prompts acotados,
                    resumen, análisis de documentos y comparación de fuentes
tests/
  unit/             Vitest
  e2e/              Playwright + Electron
scripts/            build.mjs, dev.mjs, licenses.mjs
```

Cada paquete se crea cuando contiene implementación real (ADR-002). En la fase 6 se añadió `ai-local`, que depende sólo de `shared` y de las APIs web estándar (`fetch`, `AbortSignal.timeout`).

## 4. Responsabilidades

| Módulo | Responsabilidad |
| --- | --- |
| `WindowManager` | Dueña de las ventanas abiertas; enrutamiento por `WebContents`, restauración y persistencia de sesión. |
| `MainWindow` | Crear la ventana, cargar la UI, dimensionar las vistas de contenido, gestionar el panel lateral y publicar estado al renderer. |
| `TabManager` | Orquestar las pestañas de una ventana: crear, activar, cerrar, duplicar, reordenar, reabrir y restaurar. |
| `NavigationManager` | Una pestaña: posee su `WebContentsView`, aplica la política de navegación, ejecuta acciones y traduce eventos de Chromium a `TabPageState`. |
| `DownloadManager` | Gestionar descargas de la sesión: destino, progreso, pausa, reanudación, cancelación y apertura. |
| `HistoryManager` · `BookmarkManager` · `SettingsManager` · `LibraryManager` · `ProfileStore` | Dominio persistente: historial, marcadores, ajustes, biblioteca cifrada y perfiles separados. |
| `registerBrowserIpc` | Exponer canales concretos, validar remitente/marco/payload y delegar en `NavigationManager`. |
| `installAppSecurity` | Endurecimiento global, permisos, captura de pantalla y descargas. |
| `installAppMenu` | Acciones nativas (navegación, edición, zoom, herramientas, acerca de). |
| Preload | Implementar `MadaApi` sobre `ipcRenderer`; no expone módulos de Electron ni de Node. |
| Renderer UI | Barra de navegación, página de inicio, error, temas y atajos cuando la UI tiene el foco. |
| `shared` | Contrato común: tipos, canales, constantes y validadores puros. |
| `navigation` | Heurística URL/búsqueda y allowlist de esquemas. |
| `browser-core` | Orquestación del navegador: pestañas, descargas, sesión, atajos y apertura externa. |
| `extensions` | Validar manifiestos V2/V3 con límites y gestionar carga, lista y descarga mediante un adaptador de sesión; nunca expone rutas al renderer. |
| `ai-local` | Cliente HTTP de Ollama confinado a loopback, con timeout y errores tipados; limpia texto, construye prompts acotados y ejecuta resumen, análisis y comparación. |

## 5. Flujo de una navegación

1. El usuario escribe en la barra de direcciones (UI) o en la búsqueda de la página de inicio.
2. El renderer llama `window.mada.navigate(texto)`.
3. El preload envía `browser:navigate` con `{ url: texto }` mediante `ipcRenderer.invoke`.
4. El main valida remitente (mismo `WebContents`, marco principal, URL de la app) y payload (`parseNavigateRequest`).
5. `NavigationManager.navigate` resuelve la entrada:
   - URL HTTP/HTTPS explícita → se normaliza.
   - Host plausible (`example.com`, `localhost:3000`, IPv4/IPv6) → `https://` (o `http://` sólo para hosts locales).
   - Cualquier otra cosa, incluidos `javascript:`, `data:`, `file:` → búsqueda en DuckDuckGo.
6. `TabManager` mantiene la pestaña activa: sólo su vista es visible y recibe los límites de layout.
7. Los eventos `did-start-loading`, `did-navigate`, `page-title-updated`, `did-fail-load`, etc. actualizan `TabPageState` de esa pestaña.
8. `MainWindow` compone `BrowserState` (pestañas + activa + panel lateral) y lo envía por `browser:state-changed`; React actualiza la barra, la franja de pestañas y las páginas internas.
9. Los cambios de pestañas se guardan en SQLite (debounce) y las visitas confirmadas se registran en el historial del perfil activo.

## 6. Contrato IPC

| Canal | Dirección | Payload | Respuesta | Validación |
| --- | --- | --- | --- | --- |
| `browser:navigate` | UI → main | `{ url: string }` | `void` | `parseNavigateRequest` + remitente |
| `browser:back` | UI → main | — | `void` | remitente |
| `browser:forward` | UI → main | — | `void` | remitente |
| `browser:reload` | UI → main | — | `void` | remitente |
| `browser:force-reload` | UI → main | — | `void` | remitente |
| `browser:stop` | UI → main | — | `void` | remitente |
| `browser:home` | UI → main | — | `void` | remitente |
| `browser:get-state` | UI → main | — | `BrowserState` | remitente |
| `ui:set-theme` | UI → main | `{ theme: 'dark' \| 'light' \| 'system' }` | `void` | `parseThemeRequest` + remitente |
| `ui:set-side-panel` | UI → main | `{ panel: 'downloads' \| 'history' \| 'bookmarks' \| 'settings' \| 'library' \| null }` | `void` | `parseSidePanelRequest` + remitente |
| `tabs:new` | UI → main | — | `void` | remitente |
| `tabs:close`, `tabs:activate`, `tabs:duplicate` | UI → main | `{ id }` | `void` | `parseIdRequest` + remitente |
| `tabs:move` | UI → main | `{ id, index }` | `void` | `parseMoveTabRequest` + remitente |
| `tabs:reopen-closed` | UI → main | — | `void` | remitente |
| `downloads:get` | UI → main | — | `DownloadRecord[]` | remitente |
| `downloads:pause`, `resume`, `cancel`, `open`, `show-in-folder` | UI → main | `{ id }` | `void` | `parseIdRequest` + remitente |
| `downloads:clear-finished` | UI → main | — | `void` | remitente |
| `downloads:changed` | main → UI | `DownloadRecord[]` | — | evento |
| `history:*`, `bookmarks:*`, `library:*`, `settings:*`, `profiles:*` | UI → main | payloads acotados | datos o `void` | validadores específicos + remitente |
| `extensions:list` | UI → main | — | `ExtensionSummary[]` | remitente; en ventana privada devuelve `[]` |
| `extensions:load` | UI → main | — (la ruta la fija el diálogo nativo) | `ExtensionLoadResult` | remitente; rechazado en ventana privada |
| `extensions:remove` | UI → main | `{ id: string }` | `void` | `parseExtensionIdRequest` + remitente |
| `ai:get-settings`, `ai:update-settings` | UI → main | — / `{ ollamaUrl, model }` | `AiSettings` / `void` | `parseAiSettingsUpdateRequest` + validación loopback en el main + remitente |
| `ai:list-models` | UI → main | — | `string[]` | remitente; usa el endpoint persistido |
| `ai:summarize-active` | UI → main | — (texto leído en el main) | `string` | remitente; script fijo sobre la pestaña activa |
| `ai:analyze-library`, `ai:compare-library` | UI → main | `{ id }` / `{ firstId, secondId }` | `string` | `parseNumericIdRequest` / `parseAiCompareRequest` + remitente |
| `browser:state-changed` | main → UI | `BrowserState` | — | evento |
| `ui:focus-address-bar` | main → UI | — | — | evento |

No existe un canal genérico del tipo “ejecuta esto”: cada operación es un canal explícito.

### Validación del remitente

`assertTrustedSender` comprueba que:

1. `event.sender` es el `webContents` de la ventana principal.
2. El marco emisor es el marco principal (`event.sender.mainFrame`) y no tiene padre.
3. La URL del marco es la de la aplicación: el servidor Vite en desarrollo o `file:` en producción.

## 7. Modelo de estado

```ts
interface TabPageState {
  url: string;                 // URL actual (vacía en la página de inicio)
  title: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  isSecure: boolean;           // HTTPS
  isHome: boolean;
  error: BrowserError | null;   // { code, description, url }
}

interface TabSummary {
  id: string;
  title: string;
  url: string;
  isLoading: boolean;
  isHome: boolean;
  hasError: boolean;
}

interface BrowserState extends TabPageState {
  tabs: TabSummary[];          // estado de la pestaña activa + resumen de todas
  activeTabId: string | null;
  sidePanel: SidePanel | null; // downloads | history | bookmarks | settings | library | ai
  isPrivate: boolean;
  zoomFactor: number;
}
```

Las descargas viajan por un canal independiente como `DownloadRecord[]` (`id`, nombre, URL, estado, bytes, ruta y fecha). Los datos persistidos se exponen como DTOs acotados: `HistoryEntry`, `Bookmark`, `BookmarkFolder`, `LibraryEntry`, `ProfileSummary`, `ProfilesState`, `BrowserSettings` y `AiSettings`. Es un modelo unidireccional: Chromium es la fuente de verdad de navegación; el main lo proyecta y el renderer sólo lo representa.

## 8. Sesiones y almacenamiento

- **UI:** sesión por defecto. El tema se guarda en `localStorage` de la interfaz.
- **Contenido web:** una partición persistente por perfil (`persist:mada-profile-<id>`), separada de la UI para que las cookies del contenido remoto nunca compartan contexto con la interfaz privilegiada.
- **Base de datos:** una SQLite por perfil en `userData/profiles/<id>/mada.sqlite3` con migraciones versionadas. Contiene historial, marcadores, ajustes (incluidos la URL y el modelo de Ollama), biblioteca cifrada y la sesión de pestañas.
- **Sesión de pestañas:** tablas `session_windows` y `session_tabs`; se valida al leer y se escribe en una transacción. La sesión JSON de 0.2.0 se importa una vez.
- **Cifrado:** el contenido de la biblioteca se cifra con AES-256-GCM. La clave vive en `secret.key`, protegida por `safeStorage` cuando el sistema la ofrece; si no, archivo `0600` con limitación documentada.
- **Perfiles:** índice en `userData/profiles.json` (validado, escritura atómica). Cambiar de perfil se aplica al reiniciar.
- **Descargas:** se guardan donde el usuario elige; la lista vive en memoria y no persiste.
- **Modo privado:** ventana con una partición de sesión en memoria (`private-<uuid>`), sin historial ni persistencia de pestañas; se descarta al cerrar la ventana. La limpieza manual de datos llegará en la fase 4.

## 9. Interfaz y sistema de diseño

- React 19 + TypeScript estricto, CSS Modules y tokens en `styles/global.css`.
- Paleta: grafito profundo, cian eléctrico y violeta; tipografía geométrica Space Grotesk (OFL, incluida localmente).
- Tema oscuro y claro con `data-theme`; el tema se sincroniza con `nativeTheme` para que las webs respeten `prefers-color-scheme`.
- Franja de pestañas compacta y arrastrable, barra de navegación integrada y paneles laterales plegables de descargas, historial, marcadores, biblioteca, IA local y ajustes.
- Sin librería de estado: el estado del navegador llega por IPC y el estado local de la UI es `useState`.
- Iconografía SVG lineal propia; el logotipo es un hexágono con una “N”.

## 10. Compilación y desarrollo

- **Renderer:** Vite, raíz `apps/desktop/renderer`, salida `dist/renderer`.
- **Main y preload:** esbuild en formato CommonJS, salida `dist/main/index.js` y `dist/preload/index.js`, con `electron` como externo.
- **Alias:** `@shared`, `@navigation`, `@browser-core` resueltos de forma idéntica en TypeScript, Vite, Vitest y esbuild.
- **Dev:** `scripts/dev.mjs` levanta Vite, compila main/preload en modo watch y arranca Electron con `VITE_DEV_SERVER_URL`.
- **Empaquetado:** pendiente con Electron Forge en la fase 7.

## 11. Pruebas

- **Unitarias (Vitest):** 172 pruebas de resolución de la barra de direcciones, política de URLs, validación IPC, sanitización de la sesión, atajos, SQLite y migraciones, cifrado AES-GCM, historial, marcadores, ajustes, perfiles, biblioteca, permisos, bloqueo de rastreadores, credenciales y del cliente de Ollama (endpoint loopback, modelos, generación, timeout, errores y prompts).
- **E2E (Playwright + Electron):** 25 pruebas (24 pasadas y 1 omitida sin Internet) que abren ventanas reales, navegan por HTTP local, gestionan pestañas, descargas, historial, marcadores, biblioteca, ajustes, perfiles, ventana privada, restauración de sesión, extensiones, sincronización, PDF, búsqueda en página, zoom, modo desarrollo de Vite e IA local con un Ollama simulado en loopback.
- **Online (opt-in):** `MADA_ONLINE_TESTS=1` navega a `https://example.com` y comprueba título e indicador HTTPS.

## 12. Decisiones de arquitectura (ADR)

### ADR-001 · BrowserWindow con WebContentsView, sin BaseWindow todavía

- **Contexto:** se necesita UI privilegiada y contenido remoto aislado.
- **Decisión:** `BrowserWindow` para la UI y una `WebContentsView` hija para el contenido. `BrowserWindow` ya compone internamente un `BaseWindow`.
- **Consecuencias:** menos complejidad de layout en la fase 1. Se migrará a `BaseWindow` explícito si la personalización del marco o múltiples superficies lo requieren.

### ADR-002 · Paquetes incrementales

- **Contexto:** el prompt maestro enumera diez paquetes de dominio; crearlos vacíos viola la regla de no dejar placeholders.
- **Decisión:** sólo se crean con implementación real. Fase 1: `shared`, `navigation`, `browser-core`.
- **Consecuencias:** la estructura completa se alcanza progresivamente; cada fase documenta lo que añade.

### ADR-003 · Sesión de navegación separada de la UI

- **Contexto:** el contenido remoto es no confiable y no debe compartir cookies con la interfaz.
- **Decisión:** partición persistente `persist:mada-browsing` para las webs; sesión por defecto sólo para la UI.
- **Consecuencias:** el modo privado podrá usar una partición en memoria sin tocar la UI.

### ADR-004 · La barra de direcciones nunca abre esquemas opacos

- **Contexto:** `javascript:`, `data:` y `file:` escritos a mano pueden ejecutar código o leer archivos locales.
- **Decisión:** sólo HTTP(S); todo lo demás se busca. Los hosts plausibles sin esquema reciben HTTPS (HTTP sólo en hosts locales).
- **Consecuencias:** lógica pura y cubierta por pruebas; una URL `file:` intencionada no se abre desde la barra.

### ADR-005 · IPC explícito y validado

- **Contexto:** un bridge amplio anula el aislamiento.
- **Decisión:** canales concretos con `invoke`, validadores estrictos y verificación de remitente/marco/URL.
- **Consecuencias:** añadir una operación exige tocar contrato, preload, main y pruebas.

### ADR-006 · CSS Modules con tokens

- **Contexto:** se necesita una identidad propia sin añadir un framework de estilos.
- **Decisión:** CSS Modules nativo de Vite + variables CSS para temas.
- **Consecuencias:** sin dependencia de Tailwind; los componentes encapsulan estilos.

### ADR-007 · Descargas bloqueadas hasta el gestor

- **Contexto:** Chromium guardaría archivos por defecto sin que el usuario lo vea.
- **Decisión:** cancelar descargas en la fase 1; se implementará el gestor en la fase 2.
- **Consecuencias:** en la fase 1 algunos enlaces de descarga no hacían nada; la fase 2 añadió el gestor de descargas.

### ADR-008 · Permisos denegados por defecto

- **Contexto:** aún no existe diálogo de permisos.
- **Decisión:** cámara, micrófono, ubicación, notificaciones, portapapeles, USB/serie/HID y captura de pantalla se deniegan.
- **Consecuencias:** algunas webs pierden funciones hasta la fase 4; la postura segura se mantiene.

### ADR-009 · Atajos sin doble disparo

- **Contexto:** los aceleradores de menú y `before-input-event` pueden ejecutar dos veces la misma acción.
- **Decisión:** los atajos de navegación se manejan en `before-input-event` (página enfocada) y en el renderer (UI enfocada). El menú ofrece las acciones sin aceleradores duplicados, salvo roles estándar de edición/zoom.

### ADR-010 · CSP inyectada en compilación

- **Contexto:** el HMR de Vite necesita scripts inline en desarrollo, pero producción debe ser estricta.
- **Decisión:** un plugin de Vite inyecta una CSP distinta según `context.server`.
- **Consecuencias:** producción: `script-src 'self'`, `style-src 'self'`, sin `unsafe-inline`; desarrollo: excepciones mínimas para HMR.

### ADR-011 · Una WebContentsView por pestaña

- **Contexto:** las pestañas deben ser independientes en proceso, sesión e historial.
- **Decisión:** `TabManager` crea una `NavigationManager` (y su `WebContentsView`) por pestaña; sólo la activa se hace visible con la misma geometría.
- **Consecuencias:** aislamiento real entre pestañas y un modelo simple de mostrar/ocultar. A cambio, cada pestaña consume memoria de renderer; el límite es 30 por ventana.

### ADR-012 · Sesión de pestañas en JSON hasta SQLite

- **Contexto:** la restauración es necesaria en la fase 2, pero SQLite pertenece a la fase 3.
- **Decisión:** guardar un snapshot validado en `userData/session.json` con escritura atómica y permisos `0600`; sanitizar URLs y límites al leer.
- **Consecuencias:** no se abre ningún esquema peligroso desde un archivo manipulado. Sustituido en la fase 3 por la sesión en SQLite (ADR-015).

### ADR-013 · Ventanas emergentes como pestañas acotadas

- **Contexto:** una página remota puede llamar a `window.open`.
- **Decisión:** convertirlas en pestañas de la misma ventana, con enfriamiento de 1 segundo, límite global de pestañas y allowlist HTTP(S). Los contenidos sin dueño usan la barrera global que deniega o abre fuera de forma segura.
- **Consecuencias:** no se crean ventanas privilegiadas desde contenido remoto. El bloqueo de popups agresivos puede descartar aperturas legítimas rápidas.

### ADR-014 · Descargas con diálogo nativo y override de pruebas

- **Contexto:** el usuario debe elegir el destino y las pruebas no pueden manejar un diálogo nativo.
- **Decisión:** si no se fija una ruta, Electron muestra su diálogo de guardado con opciones propias; `MADA_DOWNLOAD_DIR` fija un directorio sólo en desarrollo/pruebas.
- **Consecuencias:** el flujo real conserva el diálogo; las pruebas verifican el archivo descargado, el progreso y la limpieza de la lista. El historial no persiste.

### ADR-015 · SQLite integrada en Node (`node:sqlite`)

- **Contexto:** se necesita una base local sin servicios ni dependencias nativas que compliquen el empaquetado.
- **Decisión:** usar la SQLite integrada en Electron 45 (Node 24), con una capa propia de migraciones y transacciones.
- **Consecuencias:** cero módulos nativos que reconstruir por plataforma. La API es relativamente reciente; se fija el comportamiento con pruebas y se vigila su evolución.

### ADR-016 · Una base de datos y una sesión de navegación por perfil

- **Contexto:** los perfiles deben ser independientes de verdad.
- **Decisión:** `userData/profiles/<id>/mada.sqlite3` y `persist:mada-profile-<id>` para cada perfil; un índice validado en `profiles.json`.
- **Consecuencias:** no hay filtración de cookies, historial ni ajustes entre perfiles. Cambiar de perfil exige reiniciar la instancia.

### ADR-017 · Cifrado de contenido sensible con AES-256-GCM y safeStorage

- **Contexto:** la biblioteca guarda texto de páginas y debe protegerse en reposo.
- **Decisión:** cifrar cada contenido con una clave aleatoria de 32 bytes; proteger la clave con el llavero del sistema cuando exista. Si no, archivo local `0600` documentado como menor garantía.
- **Consecuencias:** el contenido no es buscable en SQL sin descifrarlo; la UI filtra por metadatos y descifra sólo al abrir una entrada.

### ADR-018 · Paneles laterales para las herramientas de datos

- **Contexto:** historial, marcadores, biblioteca y ajustes necesitan interfaz sin tapar el contenido.
- **Decisión:** reutilizar el panel lateral que reduce el ancho de la `WebContentsView`; un único panel activo por ventana.
- **Consecuencias:** UI consistente y el contenido sigue visible. El espacio horizontal es limitado en ventanas estrechas.

### ADR-019 · Ventana privada con sesión en memoria

- **Contexto:** la navegación privada no debe dejar cookies, caché ni historial.
- **Decisión:** cada ventana privada usa una partición no persistente única (`private-<uuid>`), no registra historial y queda excluida de la sesión de pestañas guardada. Las ventanas normales conviven con ella.
- **Consecuencias:** al cerrar la ventana la sesión desaparece. Las descargas privadas no aparecen en el gestor compartido y usan el diálogo nativo de destino.

### ADR-020 · Extensiones experimentales con soporte parcial de Electron

- **Contexto:** Electron permite cargar extensiones desempaquetadas con `session.loadExtension`, pero sólo implementa una parte de las APIs de Chrome y no admite extensiones en sesiones en memoria (ventanas privadas).
- **Decisión:** validar el manifiesto (V2/V3, `name`, `version` y límites de tamaño) en el paquete puro `@extensions`; cargar sólo tras una acción explícita en Ajustes, con `dialog.showOpenDialog` en el main y `allowFileAccess: false`; listar y quitar desde IPC concreto. El renderer nunca elige ni recibe rutas. No se persisten rutas ni se carga nada al arrancar. En ventanas privadas no se ofrece la carga.
- **Consecuencias:** la compatibilidad es parcial y experimental: no se promete que una extensión funcione; no hay UI de acciones, opciones ni permisos; tras reiniciar hay que volver a cargarla; una extensión es código de terceros y el usuario debe confiar en su origen.

### ADR-021 · IA local opcional confinada a loopback

- **Contexto:** se quiere integrar Ollama sin convertir el proceso principal en un proxy SSRF, sin añadir dependencias y sin que navegar dependa de la IA.
- **Decisión:** paquete `@ai-local` con un cliente propio sobre `fetch`. El endpoint se valida estrictamente: sólo `http:` a 127.0.0.1, localhost o ::1, sin credenciales, ruta, consulta ni fragmento; las peticiones usan `redirect: 'error'`, timeout de 60 s y errores tipados. Los prompts se limpian y se limitan a 20 000 caracteres. El texto de la página activa se lee en el main con un script fijo y acotado (`document.body.innerText`), nunca con texto inyectado desde el renderer. La URL y el modelo se guardan en SQLite y se validan otra vez en el IPC. La respuesta se muestra como texto plano en React.
- **Consecuencias:** no se puede usar un Ollama remoto (deliberado); si Ollama no está disponible sólo falla la consulta pedida y el navegador sigue funcionando. Requiere Ollama instalado con al menos un modelo. No hay chat libre ni historial de conversaciones.

## 13. Limitaciones conocidas (fases 3–6)

- Restauración no perezosa: todas las pestañas restauradas cargan al inicio.
- El cambio de perfil se aplica al reiniciar; no hay UI para eliminar perfiles.
- La búsqueda de la biblioteca usa título y URL; el contenido cifrado se descifra al abrirlo.
- Las descargas no persisten su historial.
- `node:sqlite` es la SQLite integrada de Node; su API aún puede cambiar entre versiones mayores.
- Cuando el llavero del sistema no está disponible, la clave de cifrado queda en un archivo local `0600`.
- Extensiones sólo experimentales: carga manual, compatibilidad parcial, sin persistencia entre reinicios y nunca en ventanas privadas.
- La IA local es opcional y requiere Ollama en ejecución con un modelo instalado; no hay IA remota, chat libre ni historial de conversaciones. El texto analizado se envía únicamente al servicio local.
- El vídeo en pantalla completa del contenido no expande la vista sobre la interfaz.
- Ventana con marco nativo; la personalización visual completa sigue pendiente.
- Sólo probado en Linux (Ubuntu 26.04). Windows y macOS no se han ejecutado.
- Sin instaladores, firma de código ni ruta de actualización.
- DRM, códecs propietarios y compatibilidad de sitios específicos no están garantizados ni probados.
