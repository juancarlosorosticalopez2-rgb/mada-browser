import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  IPC,
  type AiSettings,
  type AiSettingsUpdateRequest,
  type Bookmark,
  type BookmarkFolder,
  type BookmarkImportResult,
  type BrowserSettings,
  type BrowserState,
  type ClearDataRequest,
  type CredentialCreateRequest,
  type CredentialSummary,
  type DownloadRecord,
  type ExtensionLoadResult,
  type ExtensionSummary,
  type FindResult,
  type HistoryEntry,
  type LibraryEntry,
  type MadaApi,
  type PermissionRecord,
  type ProfilesState,
  type SettingsUpdateRequest,
  type SidePanel,
  type SyncExportResult,
  type SyncImportResult,
  type ThemePreference,
} from '@shared';

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, payload: T): void => listener(payload);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

const invoke = (channel: string, payload?: unknown): Promise<unknown> =>
  ipcRenderer.invoke(channel, payload) as Promise<unknown>;

const api: MadaApi = {
  navigate: (input: string) => invoke(IPC.Navigate, { url: input }) as Promise<void>,
  back: () => invoke(IPC.Back) as Promise<void>,
  forward: () => invoke(IPC.Forward) as Promise<void>,
  reload: () => invoke(IPC.Reload) as Promise<void>,
  forceReload: () => invoke(IPC.ForceReload) as Promise<void>,
  stop: () => invoke(IPC.Stop) as Promise<void>,
  home: () => invoke(IPC.Home) as Promise<void>,
  getState: () => invoke(IPC.GetState) as Promise<BrowserState>,
  setTheme: (theme: ThemePreference) => invoke(IPC.SetTheme, { theme }) as Promise<void>,

  newTab: () => invoke(IPC.TabNew) as Promise<void>,
  closeTab: (id: string) => invoke(IPC.TabClose, { id }) as Promise<void>,
  activateTab: (id: string) => invoke(IPC.TabActivate, { id }) as Promise<void>,
  moveTab: (id: string, index: number) => invoke(IPC.TabMove, { id, index }) as Promise<void>,
  duplicateTab: (id: string) => invoke(IPC.TabDuplicate, { id }) as Promise<void>,
  reopenClosedTab: () => invoke(IPC.TabReopenClosed) as Promise<void>,

  setSidePanel: (panel: SidePanel | null) => invoke(IPC.SetSidePanel, { panel }) as Promise<void>,

  getDownloads: () => invoke(IPC.DownloadsGet) as Promise<DownloadRecord[]>,
  pauseDownload: (id: string) => invoke(IPC.DownloadsPause, { id }) as Promise<void>,
  resumeDownload: (id: string) => invoke(IPC.DownloadsResume, { id }) as Promise<void>,
  cancelDownload: (id: string) => invoke(IPC.DownloadsCancel, { id }) as Promise<void>,
  openDownload: (id: string) => invoke(IPC.DownloadsOpen, { id }) as Promise<void>,
  showDownloadInFolder: (id: string) =>
    invoke(IPC.DownloadsShowInFolder, { id }) as Promise<void>,
  clearFinishedDownloads: () => invoke(IPC.DownloadsClearFinished) as Promise<void>,

  getHistory: (query: string) => invoke(IPC.HistoryGet, { query }) as Promise<HistoryEntry[]>,
  deleteHistoryEntry: (id: number) => invoke(IPC.HistoryDelete, { id }) as Promise<void>,
  clearHistory: () => invoke(IPC.HistoryClear) as Promise<void>,

  getBookmarkFolders: () => invoke(IPC.BookmarksGetFolders) as Promise<BookmarkFolder[]>,
  getBookmarks: () => invoke(IPC.BookmarksGet) as Promise<Bookmark[]>,
  addActiveBookmark: (folderId: number | null) =>
    invoke(IPC.BookmarksAddActive, { folderId }) as Promise<void>,
  deleteBookmark: (id: number) => invoke(IPC.BookmarksDelete, { id }) as Promise<void>,
  moveBookmark: (id: number, folderId: number | null) =>
    invoke(IPC.BookmarksMove, { id, folderId }) as Promise<void>,
  createBookmarkFolder: (name: string) =>
    invoke(IPC.BookmarkFolderCreate, { name }) as Promise<void>,
  deleteBookmarkFolder: (id: number) => invoke(IPC.BookmarkFolderDelete, { id }) as Promise<void>,
  importBookmarksHtml: (html: string) =>
    invoke(IPC.BookmarksImportHtml, { html }) as Promise<BookmarkImportResult>,

  getLibraryEntries: () => invoke(IPC.LibraryGet) as Promise<LibraryEntry[]>,
  saveActivePageToLibrary: () => invoke(IPC.LibrarySaveActive) as Promise<void>,
  getLibraryContent: (id: number) =>
    invoke(IPC.LibraryGetContent, { id }) as Promise<string | null>,
  deleteLibraryEntry: (id: number) => invoke(IPC.LibraryDelete, { id }) as Promise<void>,

  getSettings: () => invoke(IPC.SettingsGet) as Promise<BrowserSettings>,
  updateSettings: (input: SettingsUpdateRequest) =>
    invoke(IPC.SettingsUpdate, input) as Promise<void>,
  getAiSettings: () => invoke(IPC.AiGetSettings) as Promise<AiSettings>,
  updateAiSettings: (input: AiSettingsUpdateRequest) =>
    invoke(IPC.AiUpdateSettings, input) as Promise<void>,
  listAiModels: () => invoke(IPC.AiListModels) as Promise<string[]>,
  summarizeActivePage: () => invoke(IPC.AiSummarizeActive) as Promise<string>,
  analyzeLibraryPage: (id: number) => invoke(IPC.AiAnalyzeLibrary, { id }) as Promise<string>,
  compareLibraryPages: (firstId: number, secondId: number) =>
    invoke(IPC.AiCompareLibrary, { firstId, secondId }) as Promise<string>,
  getZoomFactor: () => invoke(IPC.ZoomGet) as Promise<number>,
  setZoomFactor: (factor: number) => invoke(IPC.ZoomSet, { factor }) as Promise<void>,
  exportSyncData: () => invoke(IPC.SyncExport) as Promise<SyncExportResult>,
  importSyncData: () => invoke(IPC.SyncImport) as Promise<SyncImportResult>,
  getProfiles: () => invoke(IPC.ProfilesGet) as Promise<ProfilesState>,
  createProfile: (name: string) => invoke(IPC.ProfilesCreate, { name }) as Promise<void>,
  setActiveProfile: (id: string) =>
    invoke(IPC.ProfilesSetActive, { id }) as Promise<{ restartRequired: boolean }>,

  clearBrowsingData: (input: ClearDataRequest) =>
    invoke(IPC.PrivacyClearData, input) as Promise<void>,
  listPermissions: () => invoke(IPC.PermissionsList) as Promise<PermissionRecord[]>,
  revokePermission: (origin: string, permission: string) =>
    invoke(IPC.PermissionsRevoke, { origin, permission }) as Promise<void>,
  clearSiteData: (origin: string) => invoke(IPC.SiteDataClear, { origin }) as Promise<void>,
  listCredentials: () => invoke(IPC.CredentialsList) as Promise<CredentialSummary[]>,
  saveCredential: (input: CredentialCreateRequest) =>
    invoke(IPC.CredentialsCreate, input) as Promise<void>,
  deleteCredential: (id: number) => invoke(IPC.CredentialsDelete, { id }) as Promise<void>,
  copyCredentialPassword: (id: number) =>
    invoke(IPC.CredentialsCopy, { id }) as Promise<boolean>,

  listExtensions: () => invoke(IPC.ExtensionsList) as Promise<ExtensionSummary[]>,
  loadExtension: () => invoke(IPC.ExtensionsLoad) as Promise<ExtensionLoadResult>,
  removeExtension: (id: string) => invoke(IPC.ExtensionsRemove, { id }) as Promise<void>,

  findInPage: (text: string, forward: boolean, findNext: boolean) =>
    invoke(IPC.FindStart, { text, forward, findNext }) as Promise<void>,
  stopFindInPage: () => invoke(IPC.FindStop) as Promise<void>,

  onState: (listener: (state: BrowserState) => void) => subscribe(IPC.StateChanged, listener),
  onFocusAddressBar: (listener: () => void) =>
    subscribe<undefined>(IPC.FocusAddressBar, () => listener()),
  onDownloadsChanged: (listener: (downloads: DownloadRecord[]) => void) =>
    subscribe(IPC.DownloadsChanged, listener),
  onFindResult: (listener: (result: FindResult) => void) =>
    subscribe(IPC.FindChanged, listener),
  onOpenFind: (listener: () => void) => subscribe<undefined>(IPC.OpenFind, () => listener()),
};

contextBridge.exposeInMainWorld('mada', api);
