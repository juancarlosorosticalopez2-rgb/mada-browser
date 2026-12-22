<p align="center"><img src="assets/mada-logo.jpg" width="180" alt="Logotipo de MADA" /></p>

<h1 align="center">MADA</h1>

<p align="center"><em>MADA significa «ojo» en bima, una lengua de Filipinas.</em></p>

<p align="center"><strong>Navegador web de escritorio, de código abierto y multiplataforma.</strong><br />
Electron · Chromium · React · TypeScript</p>

> [!IMPORTANT]
> Mada está en desarrollo activo. Las fases 0–4 y 6 están completas, la 5 sigue en curso y la 7 (empaquetado multiplataforma) está en marcha, pero **todavía no es un navegador completo**. Consulta el [roadmap](ROADMAP.md) para el alcance pendiente.

## Descargas

- **Sitio de descargas:** <https://juancarlosorosticalopez2-rgb.github.io/mada-browser/>
- **Release Linux x64 (v0.3.0-mvp):** <https://github.com/juancarlosorosticalopez2-rgb/mada-browser/releases/tag/v0.3.0-mvp>
- **CI de compilación (Linux, Windows y macOS):** <https://github.com/juancarlosorosticalopez2-rgb/mada-browser/actions/workflows/build.yml>
- **Despliegue del sitio (GitHub Pages):** <https://github.com/juancarlosorosticalopez2-rgb/mada-browser/actions/workflows/pages.yml>

Linux x64 está disponible como AppImage, DEB y ZIP. Windows y macOS se compilan en CI a partir de la matriz de `.github/workflows/build.yml`; al publicar un tag `v*`, los paquetes se adjuntan a la release correspondiente. Todos los binarios son **sin firma de código** hasta que existan certificados.

## Estado actual

| Fase | Estado |
| --- | --- |
| 0 · Fundación del proyecto | Completada |
| 1 · Núcleo navegable | Completada |
| 2 · Pestañas, ventanas y descargas | Completada |
| 3 · Datos, sesiones y perfiles | Completada |
| 4 · Seguridad, privacidad, permisos y contraseñas | Completada (auto-update y auditoría externa pendientes) |
| 5 · Importación, herramientas y extensiones | En curso |
| 6 · Inteligencia artificial local opcional | Completada |
| 7 · Empaquetado, pruebas y auditoría | En curso (Linux empaquetado; Windows/macOS pendientes) |

**Ya funciona:** navegación real a HTTP/HTTPS, búsqueda desde la barra de direcciones, atrás/adelante, recarga y recarga forzada, detener, indicador de carga, página de error con reintento, varias pestañas independientes, múltiples ventanas, duplicar/reordenar/cerrar/reabrir pestañas, restauración de la sesión de pestañas, gestor de descargas con panel lateral, historial con búsqueda, marcadores con carpetas, biblioteca de páginas guardadas con contenido cifrado, ajustes persistentes y buscador configurable, perfiles independientes, **ventana privada con sesión efímera**, **bloqueo de rastreadores con lista pública**, **permisos por sitio con diálogo nativo**, **limpieza de datos de navegación**, **bóveda de contraseñas cifrada**, **IA local opcional con Ollama** (resumen de la página activa, análisis de páginas guardadas y comparación de fuentes en un panel lateral), página de inicio, temas claro y oscuro, atajos de teclado y apertura segura de enlaces externos.

**Todavía no:** autocompletado de contraseñas en páginas, compatibilidad completa con extensiones (sólo carga manual experimental) ni instaladores firmados. Hay paquetes Linux (ZIP, DEB y AppImage) sin firmar; la configuración de Windows y macOS está preparada pero no se ha probado en esos sistemas.

## Requisitos

- Node.js 22 o superior (probado con 22.22.1).
- npm 9 o superior (probado con 9.2.0).
- Una sesión gráfica para ejecutar la aplicación.
- Linux: las bibliotecas de escritorio habituales que requiere Electron (GTK 3, NSS, etc.). Probado en Ubuntu 26.04 LTS.
- Opcional para la IA local: [Ollama](https://ollama.com) en ejecución con al menos un modelo. La aplicación funciona con normalidad sin él.

## Instalación y uso

```bash
npm install
npm run dev      # Vite + Electron en modo desarrollo
```

Para ejecutar la versión compilada:

```bash
npm run build
npm start
```

La búsqueda usa DuckDuckGo por defecto; el motor y la plantilla personalizada se configuran desde Ajustes. La IA local es opcional: se configura en el panel «IA local» con la URL de Ollama (sólo loopback) y el modelo elegido.

## Comandos

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Desarrollo con recarga en caliente de la interfaz. |
| `npm run build` | Compila renderer (Vite), main y preload (esbuild) en `dist/`. |
| `npm start` | Compila y abre la aplicación. |
| `npm run typecheck` | Comprobación estricta de tipos con TypeScript. |
| `npm test` | Pruebas unitarias con Vitest. |
| `npm run test:e2e` | Compila y ejecuta las pruebas de integración con Playwright + Electron. |
| `npm run package` | Empaqueta la aplicación en `out/` con Electron Forge (sin instaladores). |
| `npm run make` | Genera los instaladores/archivos de `out/make/` con Electron Forge. |
| `npm run licenses` | Regenera el inventario de dependencias en `docs/DEPENDENCIES.md`. |

Las pruebas e2e abren una ventana real de Electron. El test contra Internet es opcional: `MADA_ONLINE_TESTS=1 npx playwright test`.

## Empaquetado

Electron Forge (`forge.config.cjs`) empaqueta la aplicación ya compilada por `scripts/build.mjs`. `package.json` mantiene `main: dist/main/index.js`; Forge copia `dist/`, `assets/` (lista de bloqueo de rastreadores y logotipos) y las dependencias de producción, y excluye el código fuente de `apps/` y `packages/`, las pruebas, la documentación y las herramientas de desarrollo.

Makers configurados:

| Plataforma | Formatos |
| --- | --- |
| Linux | ZIP, DEB y AppImage; RPM si existe `rpmbuild` |
| Windows | ZIP y Squirrel (instalador) |
| macOS | ZIP y DMG |

Los artefactos quedan en `out/make/` (por ejemplo `out/make/deb/x64/mada_0.3.0_amd64.deb`). Dependencias del sistema para Linux: `dpkg` para DEB, `mksquashfs` (squashfs-tools) para AppImage y `rpmbuild` (paquete `rpm`) para RPM. Si `/tmp` es pequeño, exporta `TMPDIR` a un disco con espacio antes de `npm run make`. `MADA_FORGE_ALL_MAKERS=1` fuerza todos los makers aunque falte alguna herramienta, para ver el error exacto.

Los iconos de empaquetado (`assets/mada-logo.png`, `.ico` y `.icns`) son conversiones del logotipo JPEG existente, sin rediseño. La compilación para Windows y macOS está configurada pero no se ha probado.

## Estructura

```
apps/desktop/
  main/            proceso principal (ventanas, IPC, menú, seguridad, sesión)
  preload/         puente IPC tipado y limitado
  renderer/        interfaz React + Vite (CSS Modules)
packages/
  shared/          constantes, tipos, buscadores y validación de mensajes IPC
  navigation/      resolución de la barra de direcciones y política de URLs
  browser-core/    pestañas, ventanas de contenido, descargas, sesión y atajos
  storage/         SQLite integrada, migraciones y cifrado AES-256-GCM
  history/         historial local con búsqueda
  bookmarks/       marcadores y carpetas
  settings/        ajustes persistentes
  profiles/        perfiles independientes y sus directorios
  library/         biblioteca de páginas guardadas (contenido cifrado)
  ai-local/        cliente de Ollama (sólo loopback), prompts acotados y casos de uso de IA
tests/
  unit/            lógica pura (Vitest)
  e2e/             integración real con Electron (Playwright)
scripts/           build, desarrollo e inventario de licencias
forge.config.cjs   empaquetado multiplataforma con Electron Forge
assets/            identidad gráfica y lista de bloqueo
docs/              documentación técnica y reportes de fase
```

La estructura crece por fases: cada paquete se crea cuando contiene código real, no como marcador vacío. La justificación está en [ARCHITECTURE.md](ARCHITECTURE.md).

## Seguridad y privacidad

- Sin telemetría ni analítica.
- Contenido remoto aislado: `sandbox`, `contextIsolation`, sin Node.js, `webSecurity` activo.
- IPC validado por remitente y por forma del mensaje.
- Permisos denegados por defecto.
- Política de navegación limitada a HTTP/HTTPS.
- CSP estricta en producción.
- Base de datos local por perfil; el contenido de la biblioteca se cifra con AES-256-GCM y una clave protegida por el llavero del sistema cuando está disponible.
- IA local opcional: sólo se permite HTTP loopback a Ollama, sin seguir redirecciones; el texto de la página se lee en el main con un script fijo y la respuesta se muestra como texto plano.

Detalles, modelo de amenazas y limitaciones en [SECURITY.md](SECURITY.md).

## Licencia

Mada se distribuye bajo **GPL-3.0-or-later** (ver [LICENSE](LICENSE)). Las dependencias usan licencias permisivas compatibles; la fuente Space Grotesk se distribuye bajo SIL OFL 1.1. Ver [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) y el [inventario de dependencias](docs/DEPENDENCIES.md).

"Mada" es el nombre de trabajo del proyecto.
