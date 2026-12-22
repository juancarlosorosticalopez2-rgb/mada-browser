import type { Session } from 'electron';
import type { ExtensionSessionAdapter } from '@extensions';

/**
 * Adaptador entre el gestor de extensiones (sin dependencia de Electron) y la
 * sesión de navegación real. Las rutas nunca se envían al renderer.
 */
export function createExtensionSessionAdapter(
  browsingSession: Session,
): ExtensionSessionAdapter {
  return {
    loadExtension: (directory, options) =>
      browsingSession.loadExtension(directory, options),
    getAllExtensions: () => browsingSession.getAllExtensions(),
    removeExtension: (id) => browsingSession.removeExtension(id),
  };
}
