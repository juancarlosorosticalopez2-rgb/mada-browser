# Reporte de la fase 3 · Datos, sesiones y perfiles

Fecha: 2026-12-21 · Versión: 0.3.0

## Entorno

Ubuntu 26.04 LTS (x86_64), Node.js 22.22.1, npm 9.2.0, Electron 45.8.2 (Chromium 156.0.8078.159, Node 24.24.0), TypeScript 7.1.2, Vite 8.4.5, Vitest 5.1.2, Playwright 1.66.1.

## Entregado

- **SQLite** integrada (`node:sqlite`, sin módulos nativos) con capa propia de transacciones y migraciones versionadas (`PRAGMA user_version`).
- **Historial** local con búsqueda por URL/título, agrupación de visitas cercanas, límite de 10 000 entradas y borrado individual/total.
- **Marcadores** con carpetas: crear/eliminar carpetas, guardar la página activa, mover entre carpetas, eliminar y evitar duplicados.
- **Sesiones** de pestañas migradas de JSON a SQLite (`session_windows`, `session_tabs`), con importación única de la sesión de 0.2.0 y validación defensiva.
- **Perfiles independientes**: `profiles.json` validado, un directorio, una base de datos y una partición de sesión de navegación por perfil. El cambio se aplica al reiniciar.
- **Ajustes persistentes**: buscador configurable (DuckDuckGo, Brave, Google, Bing o plantilla propia validada).
- **Biblioteca de páginas**: guarda el texto de la página activa con AES-256-GCM; la clave se protege con `safeStorage` cuando está disponible.
- **Paneles laterales** de historial, marcadores, biblioteca y ajustes, además del de descargas.
- Pruebas unitarias y e2e de todo lo anterior.

## Verificación ejecutada

| Prueba | Resultado |
| --- | --- |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ Renderer + main + preload |
| `npm test` | ✅ 13 archivos, 88 pruebas |
| `npx playwright test` | ✅ 15 pasadas, 1 omitida (online) |
| `MADA_ONLINE_TESTS=1 npx playwright test` | ✅ 16/16, incluida `https://example.com` |

Las pruebas e2e abren ventanas reales de Electron, navegan por HTTP local, gestionan pestañas, descargan un archivo, consultan historial, crean carpetas y mueven marcadores, guardan y leen una página de la biblioteca, cambian el buscador, crean un perfil y reinician la aplicación para restaurar la sesión.

## Limitaciones pendientes

- `node:sqlite` es la SQLite integrada de Node; su API puede cambiar entre versiones mayores (se usa la incluida en Electron 45).
- La restauración de pestañas no es perezosa.
- El cambio de perfil requiere reiniciar; no hay UI para borrar perfiles.
- La búsqueda en la biblioteca usa título y URL porque el contenido está cifrado.
- El historial de descargas no persiste.
- Si el llavero del sistema no está disponible, la clave de cifrado queda en un archivo local `0600`.
- Sin modo privado, bloqueo de rastreadores, UI de permisos, gestor de contraseñas, extensiones ni IA local.
- Sin empaquetado ni actualización firmada; Windows y macOS sin verificar.

## Próxima fase

Fase 4: navegación privada con sesión efímera, limpieza de historial/cookies/caché, bloqueo de rastreadores con listas públicas, diálogo de permisos por sitio, gestor de contraseñas con llavero del sistema, gestión de certificados y auditoría de seguridad.
