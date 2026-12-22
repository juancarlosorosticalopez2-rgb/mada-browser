import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { app, dialog, session } from 'electron';
import { APP_ID, APP_NAME, APP_VERSION } from '@shared';
import { DownloadManager, SessionRepository } from '@browser-core';
import { BookmarkManager } from '@bookmarks';
import { HistoryManager } from '@history';
import { LibraryManager } from '@library';
import { CredentialManager } from '@passwords';
import { ExtensionManager } from '@extensions';
import { PermissionManager, TrackerBlocker, parseHostsList } from '@privacy';
import { ProfileStore } from '@profiles';
import { SettingsManager } from '@settings';
import { SyncManager } from '@sync';
import { Database, MIGRATIONS } from '@storage';
import { registerBrowserIpc } from './ipc';
import { installAppMenu } from './menu';
import { SecretBox } from './secret-box';
import { installAppSecurity, configureBrowsingSession } from './security';
import { createExtensionSessionAdapter } from './extensions';
import { importLegacySession, WindowManager } from './window-manager';

// Override usado por las pruebas automatizadas y por desarrollo aislado.
const userDataOverride = process.env.MADA_USER_DATA_DIR;
if (userDataOverride) {
  app.setPath('userData', path.resolve(userDataOverride));
}

app.enableSandbox();
app.setName(APP_NAME);
app.setAboutPanelOptions({
  applicationName: APP_NAME,
  applicationVersion: APP_VERSION,
  copyright: 'GPL-3.0-or-later · Mada Browser Contributors',
});
if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}

// Los errores de certificado nunca se saltan: se informa y se cancela.
app.on('certificate-error', (event, _contents, url, error, certificate, callback) => {
  event.preventDefault();
  let host = url;
  try {
    host = new URL(url).host;
  } catch {
    // Se muestra la URL tal cual.
  }
  void dialog
    .showMessageBox({
      type: 'error',
      title: 'Certificado no válido',
      message: `No se puede conectar de forma segura a ${host}`,
      detail: `${error}\nEmisor: ${certificate.issuerName}\nVálido hasta: ${new Date(
        certificate.validExpiry * 1_000,
      ).toLocaleString('es-ES')}`,
      buttons: ['Volver'],
      defaultId: 0,
      noLink: true,
    })
    .finally(() => callback(false));
});

let windowManager: WindowManager | null = null;

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    windowManager?.focusLastOrCreate();
  });

  void app.whenReady().then(() => {
    const profileStore = new ProfileStore(app.getPath('userData'));
    const activeProfile = profileStore.getActive();
    const profileDirectory = profileStore.getProfileDirectory(activeProfile.id);
    mkdirSync(profileDirectory, { recursive: true });

    const database = new Database(path.join(profileDirectory, 'mada.sqlite3'));
    database.migrate(MIGRATIONS);

    const browsingSession = session.fromPartition(`persist:mada-profile-${activeProfile.id}`);
    installAppSecurity();

    const permissionManager = new PermissionManager(database);
    configureBrowsingSession(browsingSession, permissionManager, { persistPermissions: true });

    const blocklistPath = path.join(app.getAppPath(), 'assets/blocklists/hosts.txt');
    const trackerBlocker = existsSync(blocklistPath)
      ? new TrackerBlocker(parseHostsList(readFileSync(blocklistPath, 'utf8')))
      : new TrackerBlocker(new Set());
    trackerBlocker.attach(browsingSession);

    const downloads = new DownloadManager();
    downloads.attach(browsingSession);

    const history = new HistoryManager(database);
    const bookmarks = new BookmarkManager(database);
    const settings = new SettingsManager(database);
    const sync = new SyncManager(database, bookmarks, settings);
    const secretBox = new SecretBox(profileDirectory);
    const library = new LibraryManager(database, secretBox);
    const credentials = new CredentialManager(database, secretBox);
    const extensions = new ExtensionManager(createExtensionSessionAdapter(browsingSession));
    const sessionRepository = new SessionRepository(database);
    importLegacySession(sessionRepository, path.join(app.getPath('userData'), 'session.json'));

    windowManager = new WindowManager(
      {
        browsingSession,
        downloads,
        history,
        settings,
        permissionManager,
        trackerBlocker,
      },
      sessionRepository,
    );

    registerBrowserIpc({
      windowManager,
      downloads,
      history,
      bookmarks,
      settings,
      sync,
      library,
      profileStore,
      permissionManager,
      credentials,
      extensions,
      activeProfileId: activeProfile.id,
    });
    installAppMenu(windowManager);
    windowManager.restore();

    app.on('activate', () => {
      if (windowManager && windowManager.count() === 0) {
        windowManager.createWindow();
      }
    });

    app.on('before-quit', () => {
      windowManager?.flush();
    });

    app.on('will-quit', () => {
      database.close();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
