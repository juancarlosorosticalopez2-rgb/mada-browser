# Roadmap de Mada

Actualizado: 2026-12-22 · Versión: 0.3.0

Este documento registra el alcance real del proyecto. Una casilla marcada significa que existe código ejecutable y probado; ninguna se marca por haber sido planificada.

## Resumen

| Fase | Estado |
| --- | --- |
| 0 · Fundación | ✅ Completada |
| 1 · Núcleo navegable | ✅ Completada |
| 2 · Pestañas, ventanas y descargas | ✅ Completada |
| 3 · Datos, sesiones y perfiles | ✅ Completada |
| 4 · Seguridad, privacidad, permisos y contraseñas | ✅ Completada (pendiente: actualizaciones firmadas y auditoría externa) |
| 5 · Importación, herramientas y extensiones | 🔄 En progreso |
| 6 · IA local opcional | ✅ Completada |
| 7 · Empaquetado, pruebas y auditoría | 🔄 En progreso (empaquetado Linux; Windows/macOS pendientes) |

---

## Fase 0 · Fundación ✅

- [x] Inspección del entorno: Ubuntu 26.04 LTS, Node 22.22.1, npm 9.2.0, 151 GB libres.
- [x] Repositorio Git inicializado.
- [x] Documentación inicial: `README.md`, `ROADMAP.md`, `ARCHITECTURE.md`, `SECURITY.md`.
- [x] Licencia GPL-3.0-or-later y avisos de terceros.
- [x] Proyecto npm con TypeScript estricto, Vite, React, Electron 45.8.2, Vitest y Playwright.

## Fase 1 · Núcleo navegable ✅

- [x] Ventana Electron con la interfaz React.
- [x] `WebContentsView` independiente para el contenido web remoto.
- [x] Separación main / preload / renderer con `contextIsolation`, sandbox y sin Node.js en contenido remoto.
- [x] Navegación real a HTTP y HTTPS (verificada contra `https://example.com`).
- [x] Barra de direcciones que distingue URL de búsqueda (DuckDuckGo por defecto).
- [x] Atrás, adelante, recargar, recarga forzada, detener e inicio.
- [x] Indicador de carga, indicador HTTPS/HTTP y página de error con reintento.
- [x] Página de nueva pestaña y temas claro/oscuro.
- [x] Atajos de teclado y menú nativo funcional.
- [x] Ventanas emergentes denegadas; enlaces externos validados y limitados por frecuencia.
- [x] Permisos denegados por defecto; descargas bloqueadas hasta que exista su gestor.
- [x] CSP estricta en producción; validación de remitente y payload en IPC.
- [x] 17 pruebas unitarias y 4 pruebas e2e (3 offline deterministas, incluida la interfaz servida por Vite, + 1 contra Internet).

Limitaciones conocidas de la fase: una sola vista de contenido por ventana, sin pestañas múltiples, sin historial persistente, sin gestor de descargas y sin diálogo de permisos.

## Fase 2 · Pestañas, ventanas y descargas ✅

- [x] Tab Manager con pestañas reales e independientes (cada una con su `WebContentsView`).
- [x] Crear, duplicar, cerrar, reordenar (arrastrar y soltar) y restaurar pestañas.
- [x] Barra de pestañas con indicador de carga, título y estado de error.
- [x] Nueva ventana y múltiples ventanas seguras.
- [x] Restauración de la sesión de pestañas entre reinicios.
- [x] Gestor de descargas: diálogo de destino, progreso, pausa/reanudación, cancelación, apertura y panel lateral.
- [x] Manejo de ventanas emergentes como pestañas seguras, con límite y enfriamiento.
- [x] Pruebas unitarias y e2e de pestañas, ventanas, descargas y restauración.

Notas: la restauración carga todas las pestañas al inicio (sin restauración perezosa); el historial de descargas no persiste; el diálogo nativo de destino se sustituye en pruebas por `MADA_DOWNLOAD_DIR`.

## Fase 3 · Datos, sesiones y perfiles ✅

- [x] SQLite con migraciones versionadas (`node:sqlite`, una base por perfil).
- [x] History Manager con búsqueda.
- [x] Bookmark Manager con carpetas.
- [x] Sesiones y restauración tras cierre (migradas de JSON a SQLite).
- [x] Profile Manager con directorios, bases de datos y sesiones de navegación separadas.
- [x] Ajustes persistentes y buscador configurable desde la interfaz.
- [x] Biblioteca de páginas guardadas con contenido cifrado.
- [x] Cifrado de información sensible (AES-256-GCM; clave protegida con safeStorage).
- [x] Pruebas unitarias de almacenamiento, cifrado y gestores; e2e de paneles y sesión.

Notas: el cambio de perfil se aplica al reiniciar; la búsqueda de la biblioteca filtra por título/URL porque el contenido está cifrado; el historial de descargas sigue sin persistir.

## Fase 4 · Seguridad, privacidad, permisos y contraseñas ✅

- [x] Navegación privada con sesión efímera (partición en memoria, sin historial ni restauración de pestañas).
- [x] Limpieza de historial, cookies, almacenamiento web y caché desde la interfaz.
- [x] Bloqueador de publicidad y rastreadores con lista hosts pública (StevenBlack/hosts) aplicada a sesiones normales y privadas.
- [x] Diálogo nativo de permisos por sitio, con decisión persistida, revocación y borrado de datos por sitio.
- [x] Control de almacenamiento web por sitio.
- [x] Bóveda de contraseñas cifrada con AES-256-GCM y clave protegida por el llavero del sistema (`safeStorage`); copia al portapapeles desde el main. Autocompletado en páginas pendiente.
- [x] Diálogo seguro de errores de certificado TLS; nunca se permite continuar.
- [ ] Ruta de actualizaciones firmadas: requiere infraestructura de publicación y empaquetado (fase 7). Documentada como actualización manual desde versiones firmadas.
- [x] Autoauditoría de seguridad documentada en `SECURITY.md`; auditoría externa pendiente.

Notas: la lista de bloqueo se descarga al repositorio y funciona sin conexión. Los permisos concedidos en ventanas privadas no se guardan. La gestión avanzada de certificados se delega en Chromium y el sistema operativo.

## Fase 5 · Importación, herramientas y extensiones 🔄 En progreso

- [ ] Importación de favoritos HTML y de datos cuando la API de origen lo permita.
- [x] Visor PDF verificado: un PDF servido inline se abre en el visor integrado de Chromium (navegación comprometida con URL terminada en `.pdf`, título del documento, `document.contentType === 'application/pdf'` y sin página de error de MADA). La prueba no valida el render visual del lienzo del PDF.
- [x] Buscar dentro de la página (Ctrl+F, contador de coincidencias, anterior/siguiente).
- [x] Zoom persistente (selección en Ajustes, atajos Ctrl/Cmd + `+`/`=`/`-`/`0`, menú nativo, aplicado a todas las pestañas y guardado en SQLite; límites 50 %–200 %).
- [ ] Atajos completos (los de zoom ya están incluidos).
- [ ] Herramientas de desarrollo integradas.
- [x] Compatibilidad progresiva con extensiones (experimental): carga manual de una extensión desempaquetada elegida con el diálogo nativo del main (manifiesto V2/V3 validado: `name`, `version`, `manifest_version`, máximo 256 KB), lista de cargadas y descarga con `session.removeExtension`; se carga con `session.loadExtension(ruta, { allowFileAccess: false })`. Soporte parcial: Electron sólo implementa una parte de las APIs de Chrome. No se cargan en ventanas privadas ni automáticamente al arrancar (hay que volver a cargarlas tras reiniciar).
- [x] Sincronización opcional sin servidor obligatorio: exportación/importación manual en JSON versionado (`mada-sync.json`, versión 1) de marcadores y ajustes portables (buscador, plantilla y zoom), con validación defensiva, fusión transaccional sin duplicados y diálogos nativos en el main. Nunca se exportan contraseñas, historial, cookies, sesión ni permisos.

Notas: las extensiones son experimentales y de compatibilidad parcial. Se cargan sólo tras una acción explícita desde Ajustes, nunca en ventanas privadas (Electron no admite extensiones en sesiones en memoria) y no se persisten rutas: tras reiniciar la lista vuelve a estar vacía. No hay interfaz para acciones, opciones ni permisos de extensiones; la seguridad depende de que el usuario elija una extensión de confianza. La prueba e2e usa un fixture V3 mínimo (`manifest_version: 3`, `name`, `version` y `action`): comprueba que la lista empieza vacía, que el diálogo nativo stubbeado carga la extensión desde la UI, que aparece con su versión, que `session.getAllExtensions` la ve y que se quita sin dejar rastro; otra prueba comprueba que una ventana privada no ofrece la carga.

## Fase 6 · IA local opcional ✅

- [x] Integración opcional con Ollama: paquete `@ai-local` con cliente HTTP propio sobre `fetch` (sin dependencias), endpoint configurable **sólo loopback** (`http://127.0.0.1`, `http://localhost`, `http://[::1]`), `GET /api/tags`, `POST /api/generate` con `stream:false`, timeout de 60 s y errores tipados (`OllamaError`).
- [x] Resumen de páginas: el main lee el texto visible de la pestaña activa con un script fijo y acotado (`document.body.innerText`, máx. 200 000 caracteres); nunca se inyecta texto del renderer.
- [x] Análisis de documentos: páginas guardadas de la biblioteca por id numérico (contenido descifrado en el main).
- [x] Comparación de fuentes: dos páginas guardadas distintas por id numérico.
- [x] La navegación nunca dependerá de la IA: si Ollama no está disponible, sólo falla la consulta y la UI muestra un error comprensible.
- [x] Ajustes persistentes en SQLite (URL y modelo) validados en el IPC, y panel lateral `ai` con aviso, configuración, listado de modelos, resumen de la página activa, análisis y comparación.
- [x] Límite de prompt (20 000 caracteres) y limpieza de texto antes de enviarlo.
- [x] Pruebas unitarias del cliente contra servidores HTTP locales simulados, de validación IPC y e2e con un Ollama simulado en loopback.

Notas: la IA es opcional y nunca interviene en la navegación. Ollama debe estar instalado y en ejecución con al menos un modelo; la calidad de las respuestas depende del modelo elegido. Sólo se admite HTTP loopback, sin redirecciones, y el texto de la página se envía únicamente al servicio local. No hay historial de conversaciones ni chat libre: sólo las tres acciones del panel.

## Fase 7 · Empaquetado, pruebas y auditoría 🔄

- [x] Electron Forge 7.11.2 configurado (`forge.config.cjs`) sobre el pipeline propio: `npm run package` y `npm run make` ejecutan antes `npm run build`.
- [x] Paquete Linux generado y arrancado en esta máquina (`out/MADA-linux-x64/`): el binario empaquetado encuentra `assets/blocklists/hosts.txt` y el icono en `app.getAppPath()`.
- [x] Linux: ZIP, DEB y AppImage generados en `out/make/`. AppImage mediante `@reforged/maker-appimage` (mantenido y compatible con Forge 8; usa `mksquashfs`).
- [ ] Linux: RPM configurado pero no generado: esta máquina no tiene `rpmbuild` (`Cannot make for rpm, the following external binaries need to be installed: rpmbuild`). Instalar el paquete `rpm` requiere sudo.
- [ ] Windows: ZIP y Squirrel configurados, no probados (no se puede compilar ni ejecutar en Linux sin wine/mono).
- [ ] macOS: ZIP y DMG configurados, no probados (DMG requiere herramientas de macOS).
- [ ] Pruebas de integración y e2e ampliadas.
- [ ] Auditoría de licencias y de seguridad (inventario de licencias actualizado con `npm run licenses`).
- [ ] Documentación de compilación reproducible (comandos de empaquetado documentados en el README).

Notas de la fase: los instaladores no están firmados ni tienen auto-actualización. Si `/tmp` es pequeño, `npm run make` necesita `TMPDIR` en un disco con espacio. `MADA_FORGE_ALL_MAKERS=1` fuerza los makers cuya herramienta del sistema falta para reproducir el error exacto.

---

## Criterios de aceptación del proyecto

| Criterio | Estado |
| --- | --- |
| Navega correctamente por Internet | ✅ Verificado en Linux con `https://example.com` |
| Múltiples pestañas | ✅ Implementadas y probadas |
| Favoritos e historial | ✅ Implementados y probados (fase 3) |
| Descargas | ✅ Gestor básico (sin historial persistente) |
| Gestión de permisos | ✅ Diálogo por sitio, persistencia, revocación y borrado de datos |
| Protección de datos del usuario | Parcial: aislamiento por perfil, SQLite local, biblioteca y contraseñas cifradas; limpieza implementada |
| Sin servicios de pago | ✅ |
| Compilaciones verificadas para los tres sistemas | ❌ Fase 7; solo Linux probado |
| Pruebas y documentación | Parcial: 172 unitarias + 25 e2e (1 omitida sin Internet) |
| Ruta de actualización de seguridad | ❌ Manual hasta la fase 7 (sin auto-update firmado) |

## Desviaciones registradas

- La estructura de paquetes crece por fases para no crear directorios vacíos (ver `ARCHITECTURE.md`, decisión ADR-002).
- La sesión de pestañas vive ahora en SQLite; la sesión JSON de 0.2.0 se importa una vez y se conserva como `.migrated`.
- El contenido de la biblioteca se cifra, por lo que la búsqueda sobre él se hace tras descifrar en memoria (la UI filtra por título/URL).
- El cambio de perfil requiere reiniciar la aplicación.
- El diálogo nativo de destino de descarga se sustituye por `MADA_DOWNLOAD_DIR` en las pruebas automatizadas.
- Electron Forge se apoya en el pipeline propio (`scripts/build.mjs`) en lugar de un plugin de empaquetado, y el árbol se distribuye sin ASAR (`asar: false`) para que `app.getAppPath()` resuelva `assets/` como archivos reales y sea verificable.
- El marco de ventana es nativo en esta fase; la personalización visual completa llegará más adelante.
