import { app, dialog, type Session } from 'electron';
import { openExternalSafely } from '@browser-core';
import type { PermissionManager } from '@privacy';

const PROMPTABLE_PERMISSIONS = new Set([
  'notifications',
  'geolocation',
  'media',
  'clipboard-read',
  'fullscreen',
  'pointerLock',
]);

function originFromUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

function describePermission(permission: string): string {
  switch (permission) {
    case 'media':
      return 'usar la cámara o el micrófono';
    case 'geolocation':
      return 'conocer tu ubicación';
    case 'notifications':
      return 'enviar notificaciones';
    case 'clipboard-read':
      return 'leer el portapapeles';
    case 'fullscreen':
      return 'entrar en pantalla completa';
    case 'pointerLock':
      return 'bloquear el puntero';
    default:
      return `usar el permiso "${permission}"`;
  }
}

export interface SessionSecurityOptions {
  persistPermissions: boolean;
}

/**
 * Endurecimiento global. Se ejecuta una sola vez, antes de crear ventanas.
 * No se desactiva sandbox ni webSecurity bajo ninguna circunstancia.
 */
export function installAppSecurity(): void {
  app.on('web-contents-created', (_event, contents) => {
    // Nunca incrustar <webview>.
    contents.on('will-attach-webview', (event) => {
      event.preventDefault();
    });

    // Ventanas emergentes: la app las gestiona como pestañas (TabManager) o las
    // deniega. Este manejador es la última barrera para contenidos sin dueño.
    contents.setWindowOpenHandler(({ url }) => {
      openExternalSafely(url);
      return { action: 'deny' };
    });
  });
}

/**
 * Política aplicada a toda sesión de navegación, incluida la privada.
 * Los permisos se conceden caso por caso mediante un diálogo nativo y, salvo
 * en ventanas privadas, se recuerdan por sitio.
 */
export function configureBrowsingSession(
  browsingSession: Session,
  permissions: PermissionManager,
  options: SessionSecurityOptions = { persistPermissions: true },
): void {
  browsingSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    const requestingOrigin = originFromUrl(details.requestingUrl || contents.getURL() || '');
    if (!requestingOrigin) {
      callback(false);
      return;
    }

    if (options.persistPermissions) {
      const stored = permissions.getDecision(requestingOrigin, permission);
      if (stored !== null) {
        callback(stored);
        return;
      }
    }

    if (!PROMPTABLE_PERMISSIONS.has(permission)) {
      callback(false);
      return;
    }

    const boxOptions = {
      type: 'question' as const,
      title: 'Permiso del sitio',
      message: `${requestingOrigin} solicita permiso`,
      detail: `${requestingOrigin} quiere ${describePermission(permission)}.${
        options.persistPermissions ? '' : ' Esta ventana es privada: la decisión no se guardará.'
      }`,
      buttons: ['Bloquear', 'Permitir'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    };

    void dialog
      .showMessageBox(boxOptions)
      .then((result) => {
        const allowed = result.response === 1;
        if (options.persistPermissions) {
          permissions.setDecision(requestingOrigin, permission, allowed);
        }
        callback(allowed);
      })
      .catch(() => callback(false));
  });

  browsingSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) => {
    if (!options.persistPermissions) return false;
    const origin = originFromUrl(requestingOrigin);
    if (!origin) return false;
    return permissions.getDecision(origin, permission) === true;
  });

  browsingSession.setDevicePermissionHandler(() => false);

  browsingSession.setDisplayMediaRequestHandler((_request, callback) => {
    callback(null);
  });
}
