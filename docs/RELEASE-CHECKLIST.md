# Lista de pendientes de publicación

Estado a 2026-12-22. Los elementos marcados como bloqueados no se pueden cerrar en esta máquina Linux sin credenciales, herramientas del sistema o hardware adicional.

## Verificado

- [x] Compilación y pruebas: `tsc`, 172 unitarias, 24 e2e (+1 online omitida).
- [x] Paquetes Linux: DEB, AppImage y ZIP en `out/make/`.
- [x] Aplicación empaquetada y AppImage arrancan sin crash.
- [x] `npm audit --omit=dev`: **0 vulnerabilidades** en dependencias de producción.
- [x] Sesión, permisos, bóveda, biblioteca y ajustes con validación defensiva.

## Bloqueado por el entorno

- [ ] **RPM**: instalar `rpm`/`rpmbuild` (`sudo apt install rpm`) y ejecutar `MADA_FORGE_ALL_MAKERS=1 npx electron-forge make --targets @electron-forge/maker-rpm`.
- [ ] **Windows**: compilar y probar en Windows 10/11 real (ZIP/Squirrel, `.ico` ya preparado).
- [ ] **macOS**: compilar y probar en un Mac (ZIP/DMG, `.icns` ya preparado).
- [ ] **Commit inicial**: configurar `git user.name` y `git user.email`.
- [ ] **Auditoría externa** de seguridad.

## Firma de código (certificados)

- [ ] **macOS:** Apple Developer Program (99 USD/año) → certificado *Developer ID Application*, *hardened runtime* y notarización con `notarytool`.
- [ ] **Windows:** elegir vía:
  - SignPath Foundation (gratis para proyectos open source, con integración en GitHub Actions), o
  - Azure Trusted Signing (~10 USD/mes, firma en la nube para CI), o
  - certificado OV/EV de una CA (200–400 USD/año; la clave privada debe estar en token USB/HSM).
- [ ] Guardar certificados y contraseñas **sólo** en secretos de GitHub Actions o en el HSM del proveedor; nunca en el repositorio.
- [ ] Añadir la firma al workflow de CI y verificarla: `signtool verify` (Windows), `codesign -dv` y `spctl -a -vv` (macOS).
- [ ] Mientras no haya firma: publicar sumas SHA-256 y documentar cómo abrir los binarios sin firmar de forma consciente.
- [ ] Conversión a CLP: según el tipo de cambio del día (el Blueprint trabaja en CLP).

## Infraestructura de publicación

- [ ] Autoactualización firmada (requiere canal de publicación y clave de firma).
- [ ] Publicación de versiones y notas de seguridad.

## Notas de seguridad

- `npm audit` completo: 35 avisos en la cadena de herramientas de desarrollo (Electron Forge 7 e `tmp` transitivo). No afectan al código empaquetado de producción.
- No forzar `npm audit fix --force`: instala Forge 8, que exige npm ≥ 10.9 (esta máquina tiene 9.2). Revisar al actualizar el entorno.
- Versión actual: 0.3.0. Antes de publicar conviene subir la versión y regenerar los artefactos.

## Funciones parciales

- Autocompletado de contraseñas en páginas (la bóveda cifrada existe).
- Compatibilidad de extensiones (parcial por diseño de Electron).
- IA local: requiere Ollama en ejecución.
- Sincronización: manual por archivo JSON.
