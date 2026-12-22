import { readFile, stat, writeFile } from 'node:fs/promises';
import {
  app,
  clipboard,
  dialog,
  ipcMain,
  nativeTheme,
  type IpcMainInvokeEvent,
} from 'electron';
import {
  IPC,
  parseAiCompareRequest,
  parseAiSettingsUpdateRequest,
  parseBookmarkAddRequest,
  parseBookmarkImportRequest,
  parseBookmarkMoveRequest,
  parseClearDataRequest,
  parseCredentialCreateRequest,
  parseFindRequest,
  parseFolderCreateRequest,
  parseHistoryQueryRequest,
  parseIdRequest,
  parseMoveTabRequest,
  parseNavigateRequest,
  parseNumericIdRequest,
  parseOriginRequest,
  parsePermissionRevokeRequest,
  parseProfileActivateRequest,
  parseProfileCreateRequest,
  parseSettingsUpdateRequest,
  parseSidePanelRequest,
  parseThemeRequest,
  parseZoomRequest,
  type ExtensionLoadResult,
  type SyncExportResult,
  type SyncImportResult,
} from '@shared';
import type { BrowserServices } from './services';
import type { MainWindow } from './window';
import { importBookmarksHtml } from '@bookmarks';
import { MAX_SYNC_FILE_BYTES, serializeSyncDocument } from '@sync';
import { parseExtensionIdRequest } from '@extensions';
import { OllamaClient, analyzeDocument, compareSources, summarizeText } from '@ai-local';

type Handler = (main: MainWindow, payload: unknown) => unknown;

/**
 * Script fijo para leer el texto visible de la página activa. Nunca se
 * interpola texto del renderer y el resultado queda acotado antes de salir
 * del proceso de la página.
 */
const MAX_PAGE_TEXT_LENGTH = 200_000;
const READ_PAGE_TEXT_SCRIPT = `(() => {
  const body = document.body;
  if (!body) return '';
  const text = body.innerText;
  return typeof text === 'string' ? text.slice(0, ${MAX_PAGE_TEXT_LENGTH}) : '';
})()`;

function isTrustedFrameUrl(frameUrl: string, appUrl: string): boolean {
  try {
    const frame = new URL(frameUrl);
    const app = new URL(appUrl);
    if (app.protocol === 'http:' || app.protocol === 'https:') {
      return frame.origin === app.origin;
    }
    if (app.protocol === 'file:') {
      return frame.protocol === 'file:' && frame.pathname === app.pathname;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Sólo se aceptan mensajes del renderer de la interfaz: mismo WebContents,
 * marco principal (sin iframes) y la misma URL que cargó el proceso principal.
 */
function assertTrustedSender(event: IpcMainInvokeEvent, main: MainWindow): void {
  const frame = event.senderFrame;
  if (event.sender !== main.window.webContents) {
    throw new Error('IPC rechazado: remitente desconocido');
  }
  if (!frame || frame !== event.sender.mainFrame || frame.parent !== null) {
    throw new Error('IPC rechazado: marco no confiable');
  }
  if (!isTrustedFrameUrl(frame.url, main.window.webContents.getURL())) {
    throw new Error(`IPC rechazado: origen no confiable (${frame.url})`);
  }
}

export function registerBrowserIpc(services: BrowserServices): void {
  const {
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
    activeProfileId,
  } = services;

  const handle = (channel: string, handler: Handler): void => {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, payload: unknown) => {
      const main = windowManager.fromWebContents(event.sender);
      if (!main) throw new Error('Ventana desconocida');
      assertTrustedSender(event, main);
      return handler(main, payload);
    });
  };

  const requireActiveTab = (main: MainWindow) => {
    const tab = main.tabs.getActiveTab();
    if (!tab) throw new Error('No hay pestaña activa');
    return tab;
  };

  const requireActivePage = (main: MainWindow) => {
    const tab = requireActiveTab(main);
    const state = main.getState();
    if (!state.url || state.isHome || state.error) {
      throw new Error('No hay una página web activa');
    }
    return { tab, state };
  };

  /** Lee el texto de la página activa con un script fijo y acotado. */
  const readActivePageText = async (main: MainWindow): Promise<string> => {
    const { tab } = requireActivePage(main);
    const text: unknown = await tab.view.webContents.executeJavaScript(
      READ_PAGE_TEXT_SCRIPT,
      false,
    );
    if (typeof text !== 'string' || text.trim().length === 0) {
      throw new Error('La página activa no tiene texto que analizar');
    }
    return text;
  };

  /** Cliente de IA con el endpoint y el modelo persistidos. */
  const createAiClient = (): OllamaClient => {
    const ai = settings.getAiSettings();
    if (!ai.model) throw new Error('Elige un modelo de Ollama en el panel de IA local');
    return new OllamaClient({ baseUrl: ai.ollamaUrl, model: ai.model });
  };

  // --- Navegación ---

  handle(IPC.Navigate, (main, payload) => {
    const request = parseNavigateRequest(payload);
    if (!request) throw new Error('Solicitud de navegación inválida');
    requireActiveTab(main).navigate(request.url);
  });
  handle(IPC.Back, (main) => main.tabs.getActiveTab()?.back());
  handle(IPC.Forward, (main) => main.tabs.getActiveTab()?.forward());
  handle(IPC.Reload, (main) => main.tabs.getActiveTab()?.reload());
  handle(IPC.ForceReload, (main) => main.tabs.getActiveTab()?.forceReload());
  handle(IPC.Stop, (main) => main.tabs.getActiveTab()?.stop());
  handle(IPC.Home, (main) => main.tabs.getActiveTab()?.home());
  handle(IPC.GetState, (main) => main.getState());

  handle(IPC.FindStart, (main, payload) => {
    const request = parseFindRequest(payload);
    if (!request) throw new Error('Solicitud de búsqueda inválida');
    const tab = main.tabs.getActiveTab();
    const state = main.getState();
    if (!tab || state.isHome || state.error) return;
    tab.view.webContents.findInPage(request.text, {
      forward: request.forward,
      findNext: request.findNext,
    });
  });

  handle(IPC.FindStop, (main) => {
    main.tabs.getActiveTab()?.view.webContents.stopFindInPage('clearSelection');
  });

  handle(IPC.SetTheme, (_main, payload) => {
    const request = parseThemeRequest(payload);
    if (!request) throw new Error('Preferencia de tema inválida');
    nativeTheme.themeSource = request.theme;
  });

  handle(IPC.SetSidePanel, (main, payload) => {
    const request = parseSidePanelRequest(payload);
    if (!request) throw new Error('Panel lateral inválido');
    main.setSidePanel(request.panel);
  });

  // --- Pestañas ---

  handle(IPC.TabNew, (main) => main.tabs.newTab());
  handle(IPC.TabClose, (main, payload) => {
    const request = parseIdRequest(payload);
    if (!request) throw new Error('Identificador de pestaña inválido');
    main.tabs.closeTab(request.id);
  });
  handle(IPC.TabActivate, (main, payload) => {
    const request = parseIdRequest(payload);
    if (!request) throw new Error('Identificador de pestaña inválido');
    main.tabs.activateTab(request.id);
  });
  handle(IPC.TabMove, (main, payload) => {
    const request = parseMoveTabRequest(payload);
    if (!request) throw new Error('Movimiento de pestaña inválido');
    main.tabs.moveTabById(request.id, request.index);
  });
  handle(IPC.TabDuplicate, (main, payload) => {
    const request = parseIdRequest(payload);
    if (!request) throw new Error('Identificador de pestaña inválido');
    main.tabs.duplicateTab(request.id);
  });
  handle(IPC.TabReopenClosed, (main) => main.tabs.reopenClosedTab());

  // --- Descargas ---

  const withDownloadId = (action: (id: string) => void): Handler => {
    return (_main, payload) => {
      const request = parseIdRequest(payload);
      if (!request) throw new Error('Identificador de descarga inválido');
      action(request.id);
    };
  };

  handle(IPC.DownloadsGet, () => downloads.getAll());
  handle(IPC.DownloadsPause, withDownloadId((id) => downloads.pause(id)));
  handle(IPC.DownloadsResume, withDownloadId((id) => downloads.resume(id)));
  handle(IPC.DownloadsCancel, withDownloadId((id) => downloads.cancel(id)));
  handle(IPC.DownloadsOpen, withDownloadId((id) => downloads.open(id)));
  handle(IPC.DownloadsShowInFolder, withDownloadId((id) => downloads.showInFolder(id)));
  handle(IPC.DownloadsClearFinished, () => downloads.clearFinished());

  // --- Historial ---

  handle(IPC.HistoryGet, (_main, payload) => {
    const request = parseHistoryQueryRequest(payload);
    if (!request) throw new Error('Consulta de historial inválida');
    return history.search(request.query);
  });
  handle(IPC.HistoryDelete, (_main, payload) => {
    const request = parseNumericIdRequest(payload);
    if (!request) throw new Error('Identificador de historial inválido');
    history.remove(request.id);
  });
  handle(IPC.HistoryClear, () => history.clear());

  // --- Marcadores ---

  handle(IPC.BookmarksGetFolders, () => bookmarks.listFolders());
  handle(IPC.BookmarksGet, () => bookmarks.list());

  handle(IPC.BookmarksAddActive, (main, payload) => {
    const request = parseBookmarkAddRequest(payload);
    if (!request) throw new Error('Solicitud de marcador inválida');
    const { state } = requireActivePage(main);
    bookmarks.add(state.url, state.title, request.folderId);
  });
  handle(IPC.BookmarksDelete, (_main, payload) => {
    const request = parseNumericIdRequest(payload);
    if (!request) throw new Error('Identificador de marcador inválido');
    bookmarks.remove(request.id);
  });
  handle(IPC.BookmarksMove, (_main, payload) => {
    const request = parseBookmarkMoveRequest(payload);
    if (!request) throw new Error('Movimiento de marcador inválido');
    bookmarks.move(request.id, request.folderId);
  });
  handle(IPC.BookmarkFolderCreate, (_main, payload) => {
    const request = parseFolderCreateRequest(payload);
    if (!request) throw new Error('Nombre de carpeta inválido');
    bookmarks.createFolder(request.name);
  });
  handle(IPC.BookmarkFolderDelete, (_main, payload) => {
    const request = parseNumericIdRequest(payload);
    if (!request) throw new Error('Identificador de carpeta inválido');
    bookmarks.deleteFolder(request.id);
  });
  handle(IPC.BookmarksImportHtml, (_main, payload) => {
    const request = parseBookmarkImportRequest(payload);
    if (!request) throw new Error('Archivo de marcadores inválido');
    return importBookmarksHtml(request.html, bookmarks);
  });

  // --- Biblioteca ---

  handle(IPC.LibraryGet, () => library.list());
  handle(IPC.LibrarySaveActive, async (main) => {
    const { tab, state } = requireActivePage(main);
    const text: unknown = await tab.view.webContents.executeJavaScript(
      'document.body ? document.body.innerText : ""',
      false,
    );
    if (typeof text !== 'string') throw new Error('No se pudo leer el contenido de la página');
    library.save(state.url, state.title, text);
  });
  handle(IPC.LibraryGetContent, (_main, payload) => {
    const request = parseNumericIdRequest(payload);
    if (!request) throw new Error('Identificador de biblioteca inválido');
    return library.getContent(request.id);
  });
  handle(IPC.LibraryDelete, (_main, payload) => {
    const request = parseNumericIdRequest(payload);
    if (!request) throw new Error('Identificador de biblioteca inválido');
    library.remove(request.id);
  });

  // --- Ajustes ---

  handle(IPC.SettingsGet, () => settings.getAll());
  handle(IPC.SettingsUpdate, (_main, payload) => {
    const request = parseSettingsUpdateRequest(payload);
    if (!request) throw new Error('Ajustes inválidos');
    settings.update(request);
  });

  handle(IPC.ZoomGet, () => settings.getZoomFactor());
  handle(IPC.ZoomSet, (_main, payload) => {
    const request = parseZoomRequest(payload);
    if (!request) throw new Error('Factor de zoom inválido');
    windowManager.setZoomFactor(request.factor);
  });

  // --- IA local opcional (Ollama) ---
  // La IA nunca forma parte de la navegación: si Ollama no está, sólo falla
  // la operación solicitada. El endpoint se valida de nuevo en SettingsManager.

  handle(IPC.AiGetSettings, () => settings.getAiSettings());

  handle(IPC.AiUpdateSettings, (_main, payload) => {
    const request = parseAiSettingsUpdateRequest(payload);
    if (!request) throw new Error('Ajustes de IA inválidos');
    settings.updateAiSettings(request);
  });

  handle(IPC.AiListModels, () => {
    const client = new OllamaClient({ baseUrl: settings.getAiSettings().ollamaUrl });
    return client.listModels();
  });

  handle(IPC.AiSummarizeActive, async (main) => {
    const text = await readActivePageText(main);
    return summarizeText(createAiClient(), text);
  });

  handle(IPC.AiAnalyzeLibrary, (_main, payload) => {
    const request = parseNumericIdRequest(payload);
    if (!request) throw new Error('Identificador de biblioteca inválido');
    const content = library.getContent(request.id);
    if (!content || content.trim().length === 0) {
      throw new Error('La página guardada no tiene contenido analizable');
    }
    return analyzeDocument(createAiClient(), content);
  });

  handle(IPC.AiCompareLibrary, (_main, payload) => {
    const request = parseAiCompareRequest(payload);
    if (!request) throw new Error('Solicitud de comparación inválida');
    const first = library.getContent(request.firstId);
    const second = library.getContent(request.secondId);
    if (!first || !second) throw new Error('No se pudo leer alguna de las páginas guardadas');
    return compareSources(createAiClient(), first, second);
  });

  // --- Sincronización manual ---
  // El renderer nunca elige rutas: los diálogos nativos del main las fijan.

  handle(IPC.SyncExport, async (main) => {
    const document = sync.createDocument(app.getVersion());
    const result = await dialog.showSaveDialog(main.window, {
      title: 'Exportar datos de MADA',
      defaultPath: 'mada-sync.json',
      filters: [{ name: 'Datos de MADA (JSON)', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) {
      return { canceled: true, summary: null } satisfies SyncExportResult;
    }
    await writeFile(result.filePath, serializeSyncDocument(document), {
      encoding: 'utf8',
      mode: 0o600,
    });
    return {
      canceled: false,
      summary: {
        folders: document.bookmarks.folders.length,
        bookmarks: document.bookmarks.items.length,
        settings: true,
      },
    } satisfies SyncExportResult;
  });

  handle(IPC.SyncImport, async (main) => {
    const result = await dialog.showOpenDialog(main.window, {
      title: 'Importar datos de MADA',
      properties: ['openFile'],
      filters: [{ name: 'Datos de MADA (JSON)', extensions: ['json'] }],
    });
    const filePath = result.filePaths[0];
    if (result.canceled || !filePath) {
      return { canceled: true, summary: null } satisfies SyncImportResult;
    }

    const info = await stat(filePath);
    if (!info.isFile()) throw new Error('La ruta seleccionada no es un archivo');
    if (info.size > MAX_SYNC_FILE_BYTES) {
      throw new Error('El archivo de sincronización supera el límite de 5 MB');
    }
    const content = await readFile(filePath, 'utf8');
    const merged = sync.importDocument(content);
    // El zoom importado se aplica a las pestañas abiertas, no sólo a SQLite.
    windowManager.setZoomFactor(merged.zoomFactor);
    return { canceled: false, summary: merged } satisfies SyncImportResult;
  });

  // --- Perfiles ---

  handle(IPC.ProfilesGet, () => ({
    profiles: profileStore.list(),
    activeProfileId: profileStore.getActive().id,
    runningProfileId: activeProfileId,
  }));
  handle(IPC.ProfilesCreate, (_main, payload) => {
    const request = parseProfileCreateRequest(payload);
    if (!request) throw new Error('Nombre de perfil inválido');
    profileStore.create(request.name);
  });
  handle(IPC.ProfilesSetActive, (_main, payload) => {
    const request = parseProfileActivateRequest(payload);
    if (!request) throw new Error('Perfil inválido');
    profileStore.setActive(request.id);
    return { restartRequired: request.id !== activeProfileId };
  });

  // --- Privacidad y datos por sitio ---

  handle(IPC.PrivacyClearData, async (main, payload) => {
    const request = parseClearDataRequest(payload);
    if (!request) throw new Error('Solicitud de limpieza inválida');
    if (request.history) history.clear();
    if (request.cookies) await main.browsingSession.clearStorageData();
    if (request.cache) await main.browsingSession.clearCache();
  });

  handle(IPC.PermissionsList, () => permissionManager.list());

  handle(IPC.PermissionsRevoke, (_main, payload) => {
    const request = parsePermissionRevokeRequest(payload);
    if (!request) throw new Error('Permiso inválido');
    permissionManager.revoke(request.origin, request.permission);
  });

  handle(IPC.SiteDataClear, async (main, payload) => {
    const request = parseOriginRequest(payload);
    if (!request) throw new Error('Origen inválido');
    const url = new URL(request.origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Origen inválido');
    await main.browsingSession.clearStorageData({ origin: url.origin });
    permissionManager.revokeOrigin(url.origin);
  });

  // --- Contraseñas ---

  handle(IPC.CredentialsList, () => credentials.list());

  handle(IPC.CredentialsCreate, (_main, payload) => {
    const request = parseCredentialCreateRequest(payload);
    if (!request) throw new Error('Credencial inválida');
    credentials.save(request.origin, request.username, request.password);
  });

  handle(IPC.CredentialsDelete, (_main, payload) => {
    const request = parseNumericIdRequest(payload);
    if (!request) throw new Error('Identificador de credencial inválido');
    credentials.remove(request.id);
  });

  // La contraseña se descifra en el main y se copia al portapapeles:
  // nunca se envía al renderer.
  handle(IPC.CredentialsCopy, (_main, payload) => {
    const request = parseNumericIdRequest(payload);
    if (!request) throw new Error('Identificador de credencial inválido');
    const password = credentials.getPassword(request.id);
    if (!password) return false;
    clipboard.writeText(password);
    return true;
  });

  // --- Extensiones (experimental) ---
  // El renderer nunca elige rutas: el diálogo nativo del main las fija.
  // En ventanas privadas no se cargan extensiones: la sesión es efímera y
  // Electron no admite extensiones en sesiones en memoria.

  const requireExtensionSession = (main: MainWindow): void => {
    if (main.isPrivate) {
      throw new Error('Las extensiones no están disponibles en ventanas privadas');
    }
  };

  handle(IPC.ExtensionsList, (main) => (main.isPrivate ? [] : extensions.list()));

  handle(IPC.ExtensionsLoad, async (main) => {
    requireExtensionSession(main);
    const result = await dialog.showOpenDialog(main.window, {
      title: 'Seleccionar extensión desempaquetada',
      buttonLabel: 'Cargar extensión',
      properties: ['openDirectory'],
    });
    const directory = result.filePaths[0];
    if (result.canceled || !directory) {
      return { canceled: true, extension: null } satisfies ExtensionLoadResult;
    }
    const extension = await extensions.load(directory);
    return { canceled: false, extension } satisfies ExtensionLoadResult;
  });

  handle(IPC.ExtensionsRemove, (main, payload) => {
    requireExtensionSession(main);
    const request = parseExtensionIdRequest(payload);
    if (!request) throw new Error('Identificador de extensión inválido');
    extensions.remove(request.id);
  });
}
