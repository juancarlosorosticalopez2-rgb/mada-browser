# Reporte de la fase 4 · Seguridad, privacidad, permisos y contraseñas

Fecha: 2026-12-21 · Versión: 0.3.0

## Entregado

- **Ventana privada** con partición de sesión en memoria, sin historial, sin restauración de pestañas y sin persistencia de permisos.
- **Limpieza de datos** desde Ajustes: historial, cookies/almacenamiento web y caché.
- **Bloqueo de rastreadores** con la lista pública StevenBlack/hosts (91 974 dominios) aplicada a sesiones normales y privadas; los marcos principales no se bloquean.
- **Permisos por sitio** con diálogo nativo: decisión recordada, revocación y borrado de datos por origen.
- **Bóveda de contraseñas** cifrada con AES-256-GCM y clave protegida con `safeStorage`; la contraseña se copia al portapapeles desde el proceso principal y nunca se envía al renderer.
- **Diálogo seguro de certificados**: muestra emisor y validez y nunca permite continuar.
- **Actualizaciones**: la ruta es manual desde versiones firmadas; el auto-update firmado requiere la infraestructura de publicación de la fase 7.
- **Autoauditoría** documentada en `SECURITY.md`; auditoría externa pendiente.

## Verificación ejecutada

| Prueba | Resultado |
| --- | --- |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ |
| `npm test` | ✅ 15 archivos, 104 pruebas |
| `npx playwright test` | ✅ 17 pasadas, 1 omitida (online) |
| `MADA_ONLINE_TESTS=1 npx playwright test` | ✅ 18/18, incluida `https://example.com` |

## Limitaciones

- Sin autocompletado de contraseñas en páginas.
- Sin actualización automática firmada ni auditoría externa.
- Bloqueo basado en lista hosts, sin allowlist ni estadísticas.
- Sin restauración perezosa de pestañas ni historial persistente de descargas.

## Próxima fase

Fase 5: importación de favoritos y datos, visor PDF verificado, búsqueda en página, zoom persistente, herramientas de desarrollo y compatibilidad progresiva con extensiones.
