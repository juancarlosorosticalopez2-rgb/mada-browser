# Reporte de la fase 2 · Pestañas, ventanas y descargas

Fecha: 2026-12-21 · Versión: 0.2.0

## Entorno

Ubuntu 26.04 LTS (x86_64), Node.js 22.22.1, npm 9.2.0, Electron 45.8.2 (Chromium 156.0.8078.159), TypeScript 7.1.2, Vite 8.4.5, Vitest 5.1.2, Playwright 1.66.1.

## Entregado

- **Tab Manager** con pestañas reales e independientes: cada una posee su propia `WebContentsView`; sólo la activa es visible.
- Crear, activar, cerrar, duplicar, reordenar (arrastrar y soltar) y reabrir pestañas cerradas.
- **Múltiples ventanas**, cada una con su propio TabManager, barra de pestañas y panel lateral.
- **Restauración de sesión** entre reinicios (`userData/session.json`, escritura atómica con permisos 0600) y validación defensiva del archivo.
- **Gestor de descargas**: diálogo nativo de destino, progreso, pausa, reanudación, cancelación, apertura del archivo y de su carpeta, y panel lateral con insignia.
- **Ventanas emergentes** convertidas en pestañas seguras, con límite de pestañas y enfriamiento de 1 segundo.
- Atajos centralizados para la interfaz y el contenido: Ctrl+T/W/Shift+T, Ctrl+Tab, Ctrl+1–9, Ctrl+PageUp/PageDown, Ctrl+Shift+PageUp/PageDown, Ctrl+L/R, F5, Alt+←/→, F12.
- Panel lateral que ajusta los límites de la vista web en tiempo real.
- Pruebas unitarias y e2e nuevas para pestañas, ventanas, descargas y restauración.

## Verificación ejecutada

| Prueba | Resultado |
| --- | --- |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ Renderer + main + preload |
| `npm test` | ✅ 5 archivos, 33 pruebas |
| `npx playwright test` | ✅ 10 pasadas, 1 omitida (online) |
| `MADA_ONLINE_TESTS=1 npx playwright test` | ✅ 11/11, incluida `https://example.com` |

Las pruebas e2e abren ventanas reales de Electron, navegan a un servidor HTTP local, descargan un archivo real en un directorio temporal y reinician la aplicación para comprobar la restauración de pestañas.

## Limitaciones pendientes

- Restauración no perezosa: todas las pestañas restauradas cargan al inicio (optimización futura).
- La sesión de pestañas usa JSON; migrará a SQLite en la fase 3.
- El historial de descargas no persiste entre reinicios.
- El diálogo nativo de destino no puede automatizarse; las pruebas usan `MADA_DOWNLOAD_DIR`.
- Vídeo en pantalla completa del contenido no expande la vista sobre la interfaz.
- Sin favoritos, historial, perfiles, modo privado, bloqueo de rastreadores, UI de permisos, contraseñas, extensiones ni IA.
- Sin empaquetado ni actualización firmada; Windows y macOS sin verificar.

## Próxima fase

Fase 3: SQLite con migraciones, historial, favoritos con carpetas, sesiones y perfiles independientes, ajustes persistentes y buscador configurable.
