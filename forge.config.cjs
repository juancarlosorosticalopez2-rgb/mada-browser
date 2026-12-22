// Configuración de empaquetado de MADA con Electron Forge.
//
// El proyecto ya tiene su propio pipeline (scripts/build.mjs): Vite compila el
// renderer y esbuild empaqueta el main y el preload. Forge no vuelve a compilar:
// los scripts `package` y `make` ejecutan `npm run build` antes de invocarlo.
const { execFileSync } = require('node:child_process');

/** Comprueba si un binario del sistema está disponible en PATH. */
function hasBinary(name) {
  try {
    execFileSync('sh', ['-c', `command -v ${name}`], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

// Algunos makers necesitan herramientas del sistema. Se configuran siempre,
// pero sólo se activan si la herramienta existe (o si se fuerza con
// MADA_FORGE_ALL_MAKERS=1) para que `electron-forge make` no aborte por un
// maker que esta máquina no puede construir.
const forceAllMakers = process.env.MADA_FORGE_ALL_MAKERS === '1';

const appDescription =
  'Navegador web de código abierto, multiplataforma y centrado en la privacidad.';

const makers = [
  // ZIP: funciona en Linux, Windows y macOS sin herramientas extra.
  {
    name: '@electron-forge/maker-zip',
    platforms: ['linux', 'win32', 'darwin'],
  },
];

if (forceAllMakers || hasBinary('dpkg')) {
  makers.push({
    name: '@electron-forge/maker-deb',
    config: {
      options: {
        name: 'mada',
        productName: 'MADA',
        genericName: 'Navegador web',
        description: appDescription,
        categories: ['Network'],
        section: 'web',
        priority: 'optional',
        maintainer: 'Mada Browser Contributors',
        bin: 'mada',
        icon: './assets/mada-logo.png',
      },
    },
  });
}

if (forceAllMakers || hasBinary('rpmbuild')) {
  makers.push({
    name: '@electron-forge/maker-rpm',
    config: {
      options: {
        name: 'mada',
        productName: 'MADA',
        genericName: 'Navegador web',
        description: appDescription,
        categories: ['Network'],
        license: 'GPL-3.0-or-later',
        bin: 'mada',
        icon: './assets/mada-logo.png',
      },
    },
  });
}

if (forceAllMakers || hasBinary('mksquashfs')) {
  makers.push({
    name: '@reforged/maker-appimage',
    config: {
      options: {
        name: 'mada',
        productName: 'MADA',
        bin: 'mada',
        categories: ['Network'],
        icon: './assets/mada-logo.png',
      },
    },
  });
}

// Windows: instalador Squirrel (sólo se ejecuta en win32; en Linux/macOS Forge
// lo omite). El icono .ico se genera a partir del logotipo JPEG del proyecto.
makers.push({
  name: '@electron-forge/maker-squirrel',
  platforms: ['win32'],
  config: {
    name: 'mada',
    authors: 'Mada Browser Contributors',
    description: appDescription,
    setupIcon: './assets/mada-logo.ico',
  },
});

// macOS: DMG (sólo se ejecuta en darwin).
makers.push({
  name: '@electron-forge/maker-dmg',
  platforms: ['darwin'],
  config: {
    name: 'MADA',
    title: 'MADA',
    icon: './assets/mada-logo.icns',
    format: 'ULFO',
  },
});

module.exports = {
  packagerConfig: {
    name: 'MADA',
    executableName: 'mada',
    appBundleId: 'com.mada.browser',
    appCategoryType: 'public.app-category.productivity',
    // Sin extensión: @electron/packager elige .ico (Windows), .icns (macOS)
    // o .png (Linux) a partir de los archivos de assets/.
    icon: './assets/mada-logo',
    // Se mantiene el árbol real en resources/app: app.getAppPath() resuelve
    // dist/ y assets/ como rutas de sistema de archivos normales. No hay
    // módulos nativos que necesiten desempaquetarse.
    asar: false,
    prune: true,
    ignore: [
      /^\/(?:apps|packages|tests|docs|scripts)(?:\/|$)/,
      /^\/(?:test-results|playwright-report|coverage|out|release|\.vite)(?:\/|$)/,
      /^\/node_modules\/\.(?:vite|vitest-cache)(?:\/|$)/,
      /^\/node_modules\/\.package-lock\.json$/,
      /^\/(?:README|ROADMAP|ARCHITECTURE|SECURITY)\.md$/,
      /^\/(?:package-lock\.json|tsconfig\.json|vite\.config\.ts|vitest\.config\.ts|playwright\.config\.ts|forge\.config\.cjs|\.gitignore)$/,
    ],
    win32metadata: {
      CompanyName: 'Mada Browser Contributors',
      FileDescription: 'MADA',
      ProductName: 'MADA',
      InternalName: 'mada',
      OriginalFilename: 'mada.exe',
    },
  },
  makers,
};
