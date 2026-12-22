import type { DownloadManager } from '@browser-core';
import type { BookmarkManager } from '@bookmarks';
import type { HistoryManager } from '@history';
import type { LibraryManager } from '@library';
import type { ProfileStore } from '@profiles';
import type { SettingsManager } from '@settings';
import type { SyncManager } from '@sync';
import type { WindowManager } from './window-manager';
import type { PermissionManager } from '@privacy';
import type { CredentialManager } from '@passwords';
import type { ExtensionManager } from '@extensions';

export interface BrowserServices {
  windowManager: WindowManager;
  downloads: DownloadManager;
  history: HistoryManager;
  bookmarks: BookmarkManager;
  settings: SettingsManager;
  sync: SyncManager;
  library: LibraryManager;
  profileStore: ProfileStore;
  permissionManager: PermissionManager;
  credentials: CredentialManager;
  extensions: ExtensionManager;
  activeProfileId: string;
}
