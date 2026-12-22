export const IPC = {
  Navigate: 'browser:navigate',
  Back: 'browser:back',
  Forward: 'browser:forward',
  Reload: 'browser:reload',
  ForceReload: 'browser:force-reload',
  Stop: 'browser:stop',
  Home: 'browser:home',
  GetState: 'browser:get-state',
  SetTheme: 'ui:set-theme',
  SetSidePanel: 'ui:set-side-panel',
  StateChanged: 'browser:state-changed',
  FocusAddressBar: 'ui:focus-address-bar',

  TabNew: 'tabs:new',
  TabClose: 'tabs:close',
  TabActivate: 'tabs:activate',
  TabMove: 'tabs:move',
  TabDuplicate: 'tabs:duplicate',
  TabReopenClosed: 'tabs:reopen-closed',

  DownloadsGet: 'downloads:get',
  DownloadsPause: 'downloads:pause',
  DownloadsResume: 'downloads:resume',
  DownloadsCancel: 'downloads:cancel',
  DownloadsOpen: 'downloads:open',
  DownloadsShowInFolder: 'downloads:show-in-folder',
  DownloadsClearFinished: 'downloads:clear-finished',
  DownloadsChanged: 'downloads:changed',

  HistoryGet: 'history:get',
  HistoryDelete: 'history:delete',
  HistoryClear: 'history:clear',

  BookmarksGetFolders: 'bookmarks:get-folders',
  BookmarksGet: 'bookmarks:get',
  BookmarksAddActive: 'bookmarks:add-active',
  BookmarksDelete: 'bookmarks:delete',
  BookmarksMove: 'bookmarks:move',
  BookmarkFolderCreate: 'bookmarks:create-folder',
  BookmarkFolderDelete: 'bookmarks:delete-folder',
  BookmarksImportHtml: 'bookmarks:import-html',

  LibraryGet: 'library:get',
  LibrarySaveActive: 'library:save-active',
  LibraryGetContent: 'library:get-content',
  LibraryDelete: 'library:delete',

  SettingsGet: 'settings:get',
  SettingsUpdate: 'settings:update',
  ZoomGet: 'zoom:get',
  ZoomSet: 'zoom:set',

  AiGetSettings: 'ai:get-settings',
  AiUpdateSettings: 'ai:update-settings',
  AiListModels: 'ai:list-models',
  AiSummarizeActive: 'ai:summarize-active',
  AiAnalyzeLibrary: 'ai:analyze-library',
  AiCompareLibrary: 'ai:compare-library',

  SyncExport: 'sync:export',
  SyncImport: 'sync:import',

  ProfilesGet: 'profiles:get',
  ProfilesCreate: 'profiles:create',
  ProfilesSetActive: 'profiles:set-active',

  PrivacyClearData: 'privacy:clear-data',
  PermissionsList: 'permissions:list',
  PermissionsRevoke: 'permissions:revoke',
  SiteDataClear: 'site-data:clear',

  CredentialsList: 'credentials:list',
  CredentialsCreate: 'credentials:create',
  CredentialsDelete: 'credentials:delete',
  CredentialsCopy: 'credentials:copy',

  ExtensionsList: 'extensions:list',
  ExtensionsLoad: 'extensions:load',
  ExtensionsRemove: 'extensions:remove',

  FindStart: 'find:start',
  FindStop: 'find:stop',
  FindChanged: 'find:changed',
  OpenFind: 'ui:open-find',
} as const;

export type IpcChannel = (typeof IPC)[keyof typeof IPC];
