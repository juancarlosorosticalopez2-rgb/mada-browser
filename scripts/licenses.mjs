import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();

const output = execFileSync('npm', ['ls', '--all', '--parseable'], {
  cwd: root,
  encoding: 'utf8',
});

const packagePaths = [...new Set(output.split('\n').map((line) => line.trim()).filter(Boolean))];
const entries = new Map();

for (const packagePath of packagePaths) {
  if (!packagePath.startsWith(path.join(root, 'node_modules'))) continue;
  try {
    const pkg = JSON.parse(readFileSync(path.join(packagePath, 'package.json'), 'utf8'));
    if (!pkg.name || !pkg.version) continue;
    const license =
      typeof pkg.license === 'string'
        ? pkg.license
        : Array.isArray(pkg.licenses)
          ? pkg.licenses.map((entry) => entry.type).filter(Boolean).join(', ')
          : 'DESCONOCIDA';
    entries.set(`${pkg.name}@${pkg.version}`, { name: pkg.name, version: pkg.version, license });
  } catch {
    // Paquete sin package.json legible: se omite.
  }
}

const sorted = [...entries.values()].sort(
  (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
);

const byLicense = new Map();
for (const entry of sorted) {
  const list = byLicense.get(entry.license) ?? [];
  list.push(entry);
  byLicense.set(entry.license, list);
}

let markdown = '# Inventario de dependencias\n\n';
markdown +=
  '> Generado automáticamente con `npm run licenses`. Incluye dependencias de producción y de desarrollo instaladas en `node_modules`. No editar a mano.\n\n';
markdown += `Total: **${sorted.length}** paquetes únicos.\n\n`;
markdown +=
  'Chromium y sus componentes viajan dentro de Electron y no aparecen aquí; sus licencias están en `node_modules/electron/dist/LICENSES.chromium.html`.\n\n';

for (const [license, list] of [...byLicense.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  markdown += `## ${license} (${list.length})\n\n`;
  for (const entry of list) {
    markdown += `- \`${entry.name}@${entry.version}\`\n`;
  }
  markdown += '\n';
}

mkdirSync(path.join(root, 'docs'), { recursive: true });
writeFileSync(path.join(root, 'docs/DEPENDENCIES.md'), markdown);
console.log(`docs/DEPENDENCIES.md generado con ${sorted.length} paquetes.`);
