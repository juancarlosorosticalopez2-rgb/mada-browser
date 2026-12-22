# Avisos de terceros (THIRD PARTY NOTICES)

Mada se distribuye bajo GNU GPL v3.0 o posterior. Este documento resume las licencias de los componentes de terceros incluidos. **No es asesoría legal.**

## Dependencias directas

| Componente | Versión | Licencia | Uso |
| --- | --- | --- | --- |
| Electron | 45.8.2 | MIT | Contenedor Chromium + Node.js |
| React | 19.3.1 | MIT | Interfaz |
| React DOM | 19.3.1 | MIT | Renderizado de la interfaz |
| Vite | 8.4.5 | MIT | Build del renderer y servidor de desarrollo |
| @vitejs/plugin-react | 6.3.1 | MIT | Plugin de React para Vite |
| TypeScript | 7.1.2 | Apache-2.0 | Tipos y comprobación estática |
| esbuild | 0.28.2 | MIT | Build del proceso principal y del preload |
| Vitest | 5.1.2 | MIT | Pruebas unitarias |
| @playwright/test | 1.66.1 | Apache-2.0 | Pruebas e2e con Electron |
| @types/node | 26.6.12 | MIT | Tipos de Node.js |
| @types/react | 19.3.4 | MIT | Tipos de React |
| @types/react-dom | 19.3.0 | MIT | Tipos de React DOM |
| @electron-forge/cli | 7.11.2 | MIT | Empaquetado y generación de instaladores |
| @electron-forge/maker-zip | 7.11.2 | MIT | Maker ZIP (Linux, Windows, macOS) |
| @electron-forge/maker-deb | 7.11.2 | MIT | Maker DEB (Linux) |
| @electron-forge/maker-rpm | 7.11.2 | MIT | Maker RPM (Linux) |
| @electron-forge/maker-squirrel | 7.11.2 | MIT | Maker Squirrel (Windows) |
| @electron-forge/maker-dmg | 7.11.2 | MIT | Maker DMG (macOS) |
| @reforged/maker-appimage | 6.0.0 | ISC | Maker AppImage (Linux) |

## Tipografía

**Space Grotesk** · Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk) · Licencia SIL Open Font License 1.1.

El texto completo de la OFL acompaña a la fuente en `apps/desktop/renderer/src/assets/fonts/OFL.txt`.

## Electron, Chromium y Node.js

Electron (MIT) incorpora Chromium, Node.js, V8 y múltiples componentes de terceros con sus propias licencias. Los avisos completos se distribuyen con Electron:

- `node_modules/electron/dist/LICENSES.chromium.html`
- `node_modules/electron/LICENSE`

Versiones embebidas verificadas: Chromium 156.0.8078.159, Node.js 24.24.0, V8 15.6.75.113.

## Inventario completo

`docs/DEPENDENCIES.md` contiene el inventario generado automáticamente de las **590** dependencias npm únicas instaladas (producción y desarrollo), agrupadas por licencia. Se regenera con:

```bash
npm run licenses
```

## SQLite

La aplicación usa la SQLite integrada en Node.js/Electron (`node:sqlite`). SQLite es de dominio público. No se añade ninguna dependencia nativa ni servicio externo.

## Lista de bloqueo de rastreadores

`assets/blocklists/hosts.txt` proviene de [StevenBlack/hosts](https://github.com/StevenBlack/hosts), distribuido bajo licencia MIT. Es una compilación de listas públicas; las fuentes y sus avisos figuran en la cabecera del propio archivo. Se usa localmente, sin consultas en tiempo de ejecución.

## Evaluación preliminar de compatibilidad con GPL-3.0-or-later

Las licencias observadas en el árbol npm son: MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, BlueOak-1.0.0, MPL-2.0 (lightningcss, dependencia de compilación de Vite), CC0-1.0, CC-BY-3.0/4.0 (archivos de datos de spdx y caniuse-lite), (MIT OR CC0-1.0) y OFL-1.1 para la fuente. Apache-2.0 y MPL-2.0 son compatibles con GPLv3; las herramientas de Forge y Vite son dependencias de desarrollo y no se distribuyen dentro de la aplicación empaquetada. La OFL se aplica a la fuente como recurso separado y exige conservar el aviso de copyright y la licencia.

Antes de una publicación oficial se repetirá esta auditoría sobre el inventario final y sobre los avisos de Chromium. No se añaden servicios de pago ni dependencias propietarias al código del proyecto.
