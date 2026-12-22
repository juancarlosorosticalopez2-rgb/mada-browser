# Seguridad de Mada

## 1. Alcance y versiones soportadas

| Versión | Soporte |
| --- | --- |
| 0.3.x | Desarrollo activo (fase 3). Sólo Linux probado. |

El proyecto todavía no publica versiones estables ni actualizaciones automáticas. No hay instaladores firmados.

## 2. Notificar una vulnerabilidad

Cuando el repositorio esté publicado, usa un **aviso de seguridad privado de GitHub** en el repositorio oficial del proyecto. No abras un issue público con detalles explotables. No se inventa aquí una dirección de correo que no exista.

Incluye: versión, sistema operativo, pasos de reproducción, impacto y cualquier prueba de concepto.

## 3. Modelo de amenazas

| Elemento | Confianza | Privilegios |
| --- | --- | --- |
| Proceso principal (main) | Confiable | Node.js, Electron, sistema operativo |
| Renderer de la interfaz | Local, pero no privilegiado | React, IPC limitado; sandbox; sin Node.js |
| Preload | Frontera | Sólo `contextBridge` + `ipcRenderer` |
| Contenido web remoto | **No confiable** | Sandbox, sin preload, sin Node.js, sesión separada |
| Servidor web remoto | **No confiable** | Puede enviar HTML, JS, redirecciones y popups maliciosos |
| Extensiones de terceros | Parcial y experimental: código de terceros cargado a mano por el usuario | Modelo de extensiones de Chromium/Electron; `allowFileAccess: false`; nunca en ventanas privadas |

Amenazas principales: ejecución de código remoto en el renderer, escape del sandbox, IPC malformado, navegación a esquemas peligrosos, permisos abusivos, apertura de ventanas del sistema en cascada, filtración de datos entre la UI y las webs, y cadena de suministro de dependencias.

## 4. Principios

- Mínimo privilegio y denegación por defecto.
- El contenido remoto nunca comparte proceso privilegiado con la app.
- Toda la frontera IPC se valida en el proceso principal.
- Sin telemetría, analítica ni cuentas.
- No se desactiva `sandbox` ni `webSecurity` para “arreglar” errores.
- Las afirmaciones de seguridad se limitan a lo probado.

## 5. Controles implementados

| Control | Implementación |
| --- | --- |
| Sandbox en todos los renderers | `app.enableSandbox()` + `sandbox: true` |
| Aislamiento de contexto | `contextIsolation: true` en UI y contenido |
| Sin Node.js en contenido remoto | `nodeIntegration: false`, `nodeIntegrationInSubFrames: false` |
| Sin `<webview>` | `webviewTag: false` + `will-attach-webview` cancelado |
| `webSecurity` activo | No se modifica |
| Sesión separada | `persist:mada-browsing` para webs; UI aparte |
| Permisos | Denegados por defecto: petición, comprobación, dispositivos y captura |
| Ventanas emergentes | Convertidas en pestañas HTTP(S) con límite de pestañas y enfriamiento; contenidos sin dueño denegados o abiertos fuera de forma segura |
| Navegación | Sólo HTTP(S); redirecciones y `will-navigate`/`will-frame-navigate` verificados |
| Esquemas peligrosos | `javascript:`, `data:`, `file:`, `blob:`, etc. nunca pasan a `loadURL` |
| Enlaces externos | Sólo `http:`/`https:`, máximo uno cada 1,5 s |
| Descargas | Diálogo de destino nativo; escritura sólo en la ruta elegida; lista en memoria |
| Pestañas | Una `WebContentsView` aislada por pestaña, mismo sandbox, límite de 30 por ventana |
| Ventana privada | Partición de sesión en memoria, sin historial ni restauración de pestañas; misma política de permisos |
| Almacenamiento | SQLite local por perfil, migraciones versionadas y consultas parametrizadas |
| Cifrado | AES-256-GCM para contenido sensible; clave protegida con `safeStorage` (o archivo `0600` documentado) |
| Perfiles | Base de datos, cookies y sesión de navegación separadas por perfil |
| Permisos | Diálogo nativo por sitio; decisiones persistidas y revocables; las ventanas privadas no las guardan |
| Rastreadores | Lista hosts pública aplicada con `webRequest`; el marco principal nunca se bloquea |
| Contraseñas | AES-256-GCM; clave protegida con `safeStorage`; nunca cruzan el IPC al renderer |
| Extensiones | Carga manual con diálogo nativo en el main; manifiesto V2/V3 validado y acotado; `allowFileAccess: false`; sin rutas en el renderer; nunca en ventanas privadas ni automáticamente al arrancar |
| Certificados | Errores TLS con diálogo informativo; nunca se permite continuar |
| IPC | Canales explícitos, remitente/marco/URL verificados y payload validado |
| CSP | Estricta en producción; mínima para HMR en desarrollo |
| Certificados | Verificación nativa de Chromium; no se ignoran errores TLS |
| Telemetría | Ninguna |

## 6. Lista de verificación de seguridad de Electron

| Recomendación | Estado |
| --- | --- |
| Usar sólo contenido seguro | La interfaz se carga localmente. El navegador permite HTTP por ser su función, pero se marca como conexión no segura. |
| `nodeIntegration: false` en contenido remoto | ✅ |
| `contextIsolation: true` | ✅ |
| Sandbox de procesos | ✅ |
| Gestionar peticiones de permiso | ✅ (denegación por defecto; UI en fase 4) |
| No desactivar `webSecurity` | ✅ |
| Definir una CSP | ✅ |
| No usar el módulo `remote` | ✅ (no existe en versiones modernas) |
| Validar el remitente del IPC | ✅ |
| Limitar la navegación | ✅ |
| Limitar ventanas emergentes | ✅ |
| Cuidado con `shell.openExternal` | ✅ (allowlist HTTP(S) + límite de frecuencia) |

## 7. Validación IPC

Cada `ipcMain.handle` pasa por `assertTrustedSender`:

1. El emisor debe ser el `webContents` de la ventana principal.
2. El marco debe ser el principal y no tener padre.
3. La URL del marco debe pertenecer a la aplicación (Vite en desarrollo, `file:` en producción).

Después se valida la forma del payload con funciones puras (`parseNavigateRequest`, `parseThemeRequest`) cubiertas por pruebas unitarias. No hay canales genéricos de ejecución.

El preload expone únicamente `window.mada` con métodos acotados; no expone `ipcRenderer`, `require`, `process` ni rutas del sistema.

## 8. Content Security Policy

- **Producción:** `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`.
- **Desarrollo:** añade `'unsafe-inline'` para el HMR de Vite y `ws:` para su WebSocket. No se usa en producción.

La CSP se inyecta en tiempo de compilación (`vite.config.ts`), no se relaja la de producción para comodidad.

## 9. Permisos

Todavía no existe diálogo de permisos (fase 4). La sesión de navegación deniega:

- cámara, micrófono, ubicación, notificaciones;
- portapapeles, MIDI, sensores;
- USB, serial, HID y Bluetooth;
- captura de pantalla (`setDisplayMediaRequestHandler` sin fuentes).

La UI de permisos por sitio llegará en la fase 4. Los permisos seguirán siendo denegados por defecto.

## 10. Navegación, ventanas y enlaces externos

- Cada pestaña es una `WebContentsView` independiente y aislada; sólo la activa es visible.
- `window.open` de una página se convierte en una pestaña HTTP(S) de la misma ventana, con enfriamiento de 1 segundo y límite de 30 pestañas. Nunca se crean ventanas privilegiadas desde contenido remoto.
- La interfaz nunca navega: `will-navigate` se cancela y las ventanas emergentes de la UI también se deniegan o se abren fuera de forma segura.

## 11. Certificados y TLS

No se anula `certificate-error` ni se acepta ningún certificado inválido. Un error TLS muestra un diálogo con emisor, fecha de validez y el error, con una única opción de volver; después se cancela la carga y aparece la página de error. La gestión avanzada del almacén de certificados se delega en Chromium y el sistema operativo.

## 12. Datos y privacidad

- No se recopilan datos de navegación ni se envían a servidores del proyecto.
- Las cookies y el almacenamiento web del contenido remoto viven en la partición de navegación del perfil.
- La base de datos SQLite y `profiles.json` son locales por perfil. La sesión de pestañas se guarda en SQLite; el contenido de la biblioteca se cifra en reposo.
- La clave de cifrado se protege con el llavero del sistema cuando está disponible; si no, queda un archivo `0600` (limitación documentada).
- Las descargas se escriben únicamente en la ruta elegida por el usuario; la lista de descargas vive en memoria y no persiste.
- El tema se guarda en `localStorage` de la interfaz.
- Limpieza de cookies/caché y modo privado: fase 4.
- Contraseñas: todavía no hay gestor; no se almacena ninguna contraseña.

## 13. Cadena de suministro y actualizaciones

- Dependencias bajo licencias permisivas; inventario generado en `docs/DEPENDENCIES.md`.
- `package-lock.json` fija las versiones instaladas.
- `npm audit --omit=dev`: 0 vulnerabilidades en producción. El árbol completo muestra 35 avisos en la cadena de herramientas de desarrollo (Electron Forge 7 y `tmp` transitivo); se documentan en `docs/RELEASE-CHECKLIST.md`.
- **Brecha importante:** no existe todavía actualización automática firmada. Hasta la fase 7, una instalación debe actualizarse manualmente desde el repositorio.
- Electron recibe parches de seguridad del proyecto Electron; la versión se revisará en cada fase.

## 14. Brechas conocidas y no implementado

- Sin actualización automática ni binarios firmados; las actualizaciones son manuales hasta la fase 7.
- Sin autocompletado de contraseñas en páginas (la bóveda cifrada y la copia al portapapeles sí existen).
- El bloqueo de rastreadores usa una lista hosts sin UI de allowlist ni estadísticas.
- Permisos con diálogo nativo; sin control granular por tipo de media (cámara y micrófono comparten "media").
- Sin historial persistente de descargas ni restauración perezosa de pestañas.
- Sin UI para eliminar perfiles; el cambio de perfil requiere reinicio.
- Sin auditoría externa del esquema SQLite, del cifrado local ni de la seguridad general.
- Extensiones experimentales con compatibilidad parcial: el usuario carga manualmente una extensión desempaquetada, es código de terceros con las APIs que Electron implemente, no se cargan en ventanas privadas ni se recuerdan entre reinicios. No hay UI de acciones, opciones ni permisos de extensión.
- Sólo probado en Linux; Windows y macOS sin verificar.
- DRM, códecs propietarios y compatibilidad con sitios concretos no están garantizados ni probados.

Este documento describe lo implementado, no una promesa de seguridad total.
