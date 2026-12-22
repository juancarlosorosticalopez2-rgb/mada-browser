# Reporte de la fase 1 · Núcleo navegable

Fecha: 2026-12-21

## Entorno

| Elemento | Valor |
| --- | --- |
| Sistema | Ubuntu 26.04 LTS (x86_64), sesión gráfica Wayland/X11 |
| Node.js | 22.22.1 |
| npm | 9.2.0 |
| Electron | 45.8.2 |
| Chromium embebido | 156.0.8078.159 |
| Node.js embebido en Electron | 24.24.0 |
| TypeScript | 7.1.2 (estricto) |
| Vite | 8.4.5 |
| React | 19.3.1 |
| Vitest | 5.1.2 |
| Playwright | 1.66.1 |

Nota: la sesión gráfica emitió una advertencia de VA-API (`vaInitialize failed`). No impide arrancar ni navegar; la decodificación de vídeo por hardware puede no estar disponible.

## Entregado

- Aplicación Electron con ventana React y `WebContentsView` para contenido remoto.
- Navegación HTTP/HTTPS, búsqueda en la barra de direcciones, atrás/adelante, recarga, recarga forzada, detener e inicio.
- Indicador de carga y de conexión segura, página de error con reintento.
- Página de inicio, temas claro/oscuro, atajos y menú nativo.
- Endurecimiento: sandbox, context isolation, sin Node.js remoto, sesión separada, permisos denegados, ventanas emergentes denegadas, descargas bloqueadas, CSP estricta, IPC validado.
- Documentación: README, ROADMAP, ARCHITECTURE, SECURITY, avisos de terceros, inventario de dependencias.

## Comandos

```bash
npm install
npm run dev
npm run build && npm start
npm run typecheck
npm test
npm run test:e2e
MADA_ONLINE_TESTS=1 npx playwright test
```

## Verificación ejecutada

| Prueba | Resultado |
| --- | --- |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ Renderer + main + preload |
| `npx vitest run` | ✅ 3 archivos, 17 pruebas |
| `npx playwright test` (offline) | ✅ 3 pruebas (incluye la UI servida por Vite en modo desarrollo) |
| `MADA_ONLINE_TESTS=1 npx playwright test` | ✅ 4 pruebas, incluida `https://example.com` con título “Example Domain” e indicador HTTPS |
| Arranque manual de Electron en Linux | ✅ Ventana abierta; advertencia VA-API no fatal |

Las pruebas e2e abren una ventana real de Electron y navegan a un servidor HTTP local; la prueba online es opt-in.

## Limitaciones pendientes

- Una sola superficie de contenido por ventana (sin pestañas múltiples).
- Sin historial, favoritos, descargas, perfiles, modo privado, bloqueo de rastreadores, diálogo de permisos, contraseñas, extensiones ni IA local.
- Descargas bloqueadas hasta la fase 2.
- Sin empaquetado ni instaladores; sin actualización firmada.
- Windows y macOS no se han ejecutado.
- Sin auditoría externa de seguridad.

## Próxima fase

Fase 2: Tab Manager con pestañas independientes, múltiples ventanas, restauración de sesión de pestañas y gestor de descargas, con pruebas unitarias y e2e.
