export type ThemePreference = 'dark' | 'light' | 'system';

import { DEFAULT_ZOOM_FACTOR } from './constants';

export type SidePanel =
  | 'downloads'
  | 'history'
  | 'bookmarks'
  | 'settings'
  | 'library'
  | 'ai';

export interface BrowserError {
  code: number;
  description: string;
  url: string;
}

/** Estado de la pestaña activa, sin datos de la ventana. */
export interface TabPageState {
  url: string;
  title: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  isSecure: boolean;
  isHome: boolean;
  error: BrowserError | null;
}

export interface TabSummary {
  id: string;
  title: string;
  url: string;
  isLoading: boolean;
  isHome: boolean;
  hasError: boolean;
}

/** Instantánea completa que recibe la interfaz. */
export interface BrowserState extends TabPageState {
  tabs: TabSummary[];
  activeTabId: string | null;
  sidePanel: SidePanel | null;
  isPrivate: boolean;
  /** Factor de zoom vigente; la interfaz lo usa para reflejar atajos y menú. */
  zoomFactor: number;
}

export const INITIAL_TAB_PAGE_STATE: TabPageState = {
  url: '',
  title: 'Nueva pestaña',
  canGoBack: false,
  canGoForward: false,
  isLoading: false,
  isSecure: false,
  isHome: true,
  error: null,
};

export const INITIAL_BROWSER_STATE: BrowserState = {
  ...INITIAL_TAB_PAGE_STATE,
  tabs: [],
  activeTabId: null,
  sidePanel: null,
  isPrivate: false,
  zoomFactor: DEFAULT_ZOOM_FACTOR,
};

export type DownloadState =
  | 'progressing'
  | 'paused'
  | 'completed'
  | 'cancelled'
  | 'interrupted';

export interface DownloadRecord {
  id: string;
  filename: string;
  url: string;
  state: DownloadState;
  receivedBytes: number;
  totalBytes: number;
  savePath: string;
  startedAt: number;
}

import type { SearchEngineId } from './search';

export interface HistoryEntry {
  id: number;
  url: string;
  title: string;
  visitedAt: number;
}

export interface BookmarkFolder {
  id: number;
  name: string;
  createdAt: number;
}

export interface Bookmark {
  id: number;
  url: string;
  title: string;
  folderId: number | null;
  createdAt: number;
}

export interface LibraryEntry {
  id: number;
  url: string;
  title: string;
  createdAt: number;
}

export interface ProfileSummary {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number;
}

export interface ProfilesState {
  profiles: ProfileSummary[];
  /** Perfil que se usará en el próximo arranque. */
  activeProfileId: string;
  /** Perfil con el que se está ejecutando esta instancia. */
  runningProfileId: string;
}

export interface BrowserSettings {
  searchEngine: SearchEngineId;
  customSearchTemplate: string;
}

export interface NavigateRequest {
  url: string;
}

export interface ThemeRequest {
  theme: ThemePreference;
}

export interface IdRequest {
  id: string;
}

export interface NumericIdRequest {
  id: number;
}

export interface MoveTabRequest {
  id: string;
  index: number;
}

export interface SidePanelRequest {
  panel: SidePanel | null;
}

export interface HistoryQueryRequest {
  query: string;
}

export interface BookmarkAddRequest {
  folderId: number | null;
}

export interface BookmarkMoveRequest {
  id: number;
  folderId: number | null;
}

export interface FolderCreateRequest {
  name: string;
}

export interface SettingsUpdateRequest {
  searchEngine: SearchEngineId;
  customSearchTemplate: string;
}

/** Ajustes persistentes de la IA local opcional. */
export interface AiSettings {
  ollamaUrl: string;
  model: string;
}

export interface AiSettingsUpdateRequest {
  ollamaUrl: string;
  model: string;
}

export interface AiCompareRequest {
  firstId: number;
  secondId: number;
}

export interface ZoomRequest {
  factor: number;
}

export interface ProfileCreateRequest {
  name: string;
}

export interface ProfileActivateRequest {
  id: string;
}

export interface ClearDataRequest {
  history: boolean;
  cookies: boolean;
  cache: boolean;
}

export interface PermissionRecord {
  origin: string;
  permission: string;
  allowed: boolean;
  updatedAt: number;
}

export interface PermissionRevokeRequest {
  origin: string;
  permission: string;
}

export interface OriginRequest {
  origin: string;
}

export interface CredentialSummary {
  id: number;
  origin: string;
  username: string;
  createdAt: number;
  updatedAt: number;
}

export interface CredentialCreateRequest {
  origin: string;
  username: string;
  password: string;
}

/**
 * Extensión cargada en la sesión de navegación. La ruta en disco nunca sale
 * del proceso principal.
 */
export interface ExtensionSummary {
  id: string;
  name: string;
  version: string;
}

export interface ExtensionLoadResult {
  canceled: boolean;
  extension: ExtensionSummary | null;
}

export interface BookmarkImportResult {
  imported: number;
  skipped: number;
  folders: number;
}

/** Resumen de una exportación manual de datos entre dispositivos. */
export interface SyncExportSummary {
  folders: number;
  bookmarks: number;
  settings: boolean;
}

export interface SyncExportResult {
  canceled: boolean;
  summary: SyncExportSummary | null;
}

/** Resumen de una importación manual ya fusionada en la base local. */
export interface SyncImportSummary {
  foldersCreated: number;
  bookmarksImported: number;
  bookmarksSkipped: number;
  settingsApplied: boolean;
  zoomFactor: number;
}

export interface SyncImportResult {
  canceled: boolean;
  summary: SyncImportSummary | null;
}

export interface FindRequest {
  text: string;
  forward: boolean;
  findNext: boolean;
}

export interface FindResult {
  requestId: number;
  activeMatchOrdinal: number;
  matches: number;
  finalUpdate: boolean;
}

/**
 * Superficie mínima que el preload expone al renderer de la interfaz.
 * No se expone ninguna API de Node.js ni de Electron.
 */
export interface MadaApi {
  navigate(input: string): Promise<void>;
  back(): Promise<void>;
  forward(): Promise<void>;
  reload(): Promise<void>;
  forceReload(): Promise<void>;
  stop(): Promise<void>;
  home(): Promise<void>;
  getState(): Promise<BrowserState>;
  setTheme(theme: ThemePreference): Promise<void>;

  newTab(): Promise<void>;
  closeTab(id: string): Promise<void>;
  activateTab(id: string): Promise<void>;
  moveTab(id: string, index: number): Promise<void>;
  duplicateTab(id: string): Promise<void>;
  reopenClosedTab(): Promise<void>;

  setSidePanel(panel: SidePanel | null): Promise<void>;

  getDownloads(): Promise<DownloadRecord[]>;
  pauseDownload(id: string): Promise<void>;
  resumeDownload(id: string): Promise<void>;
  cancelDownload(id: string): Promise<void>;
  openDownload(id: string): Promise<void>;
  showDownloadInFolder(id: string): Promise<void>;
  clearFinishedDownloads(): Promise<void>;

  getHistory(query: string): Promise<HistoryEntry[]>;
  deleteHistoryEntry(id: number): Promise<void>;
  clearHistory(): Promise<void>;

  getBookmarkFolders(): Promise<BookmarkFolder[]>;
  getBookmarks(): Promise<Bookmark[]>;
  addActiveBookmark(folderId: number | null): Promise<void>;
  deleteBookmark(id: number): Promise<void>;
  moveBookmark(id: number, folderId: number | null): Promise<void>;
  createBookmarkFolder(name: string): Promise<void>;
  deleteBookmarkFolder(id: number): Promise<void>;
  importBookmarksHtml(html: string): Promise<BookmarkImportResult>;

  getLibraryEntries(): Promise<LibraryEntry[]>;
  saveActivePageToLibrary(): Promise<void>;
  getLibraryContent(id: number): Promise<string | null>;
  deleteLibraryEntry(id: number): Promise<void>;

  getSettings(): Promise<BrowserSettings>;
  updateSettings(input: SettingsUpdateRequest): Promise<void>;
  getAiSettings(): Promise<AiSettings>;
  updateAiSettings(input: AiSettingsUpdateRequest): Promise<void>;
  listAiModels(): Promise<string[]>;
  summarizeActivePage(): Promise<string>;
  analyzeLibraryPage(id: number): Promise<string>;
  compareLibraryPages(firstId: number, secondId: number): Promise<string>;
  getZoomFactor(): Promise<number>;
  setZoomFactor(factor: number): Promise<void>;
  exportSyncData(): Promise<SyncExportResult>;
  importSyncData(): Promise<SyncImportResult>;
  getProfiles(): Promise<ProfilesState>;
  createProfile(name: string): Promise<void>;
  setActiveProfile(id: string): Promise<{ restartRequired: boolean }>;

  clearBrowsingData(input: ClearDataRequest): Promise<void>;
  listPermissions(): Promise<PermissionRecord[]>;
  revokePermission(origin: string, permission: string): Promise<void>;
  clearSiteData(origin: string): Promise<void>;
  listCredentials(): Promise<CredentialSummary[]>;
  saveCredential(input: CredentialCreateRequest): Promise<void>;
  deleteCredential(id: number): Promise<void>;
  copyCredentialPassword(id: number): Promise<boolean>;

  listExtensions(): Promise<ExtensionSummary[]>;
  loadExtension(): Promise<ExtensionLoadResult>;
  removeExtension(id: string): Promise<void>;

  findInPage(text: string, forward: boolean, findNext: boolean): Promise<void>;
  stopFindInPage(): Promise<void>;
  onFindResult(listener: (result: FindResult) => void): () => void;
  onOpenFind(listener: () => void): () => void;

  onState(listener: (state: BrowserState) => void): () => void;
  onFocusAddressBar(listener: () => void): () => void;
  onDownloadsChanged(listener: (downloads: DownloadRecord[]) => void): () => void;
}
