import path from 'node:path';
import { existsSync } from 'node:fs';
import { app, BrowserWindow } from 'electron';
import {
  APP_NAME,
  IPC,
  SIDE_PANEL_WIDTH,
  TAB_STRIP_HEIGHT,
  TOOLBAR_HEIGHT,
  type BrowserState,
  type DownloadRecord,
  type SidePanel,
} from '@shared';
import {
  DownloadManager,
  TabManager,
  handleBrowserShortcut,
  openExternalSafely,
  type BrowserShortcutContext,
  type SessionWindowSnapshot,
  type ZoomAction,
} from '@browser-core';
import type { HistoryManager } from '@history';
import type { SettingsManager } from '@settings';
import type { Session } from 'electron';

export interface MainWindowOptions {
  browsingSession: Session;
  downloads: DownloadManager;
  history: HistoryManager;
  settings: SettingsManager;
  initialSession?: SessionWindowSnapshot;
  isPrivate?: boolean;
  onZoom: (action: ZoomAction) => void;
  onStateChanged: () => void;
}

export class MainWindow {
  readonly window: BrowserWindow;
  readonly tabs: TabManager;
  readonly isPrivate: boolean;
  readonly browsingSession: Session;

  private readonly downloads: DownloadManager;
  private readonly history: HistoryManager;
  private readonly settings: SettingsManager;
  private readonly onZoom: (action: ZoomAction) => void;
  private readonly onStateChanged: () => void;
  private sidePanel: SidePanel | null = null;
  private unsubscribeDownloads: (() => void) | null = null;
  private uiReady = false;

  constructor(options: MainWindowOptions) {
    this.downloads = options.downloads;
    this.history = options.history;
    this.settings = options.settings;
    this.onZoom = options.onZoom;
    this.isPrivate = options.isPrivate ?? false;
    this.browsingSession = options.browsingSession;
    this.onStateChanged = options.onStateChanged;

    const iconPath = path.join(app.getAppPath(), 'assets/mada-logo.jpg');

    this.window = new BrowserWindow({
      width: 1280,
      height: 840,
      minWidth: 720,
      minHeight: 480,
      backgroundColor: '#0a0d12',
      show: false,
      title: APP_NAME,
      icon: existsSync(iconPath) ? iconPath : undefined,
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        nodeIntegrationInSubFrames: false,
        webviewTag: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        spellcheck: true,
      },
    });

    this.tabs = new TabManager({
      window: this.window,
      bounds: this.browserBounds(),
      session: options.browsingSession,
      getSearchTemplate: () => this.settings.getSearchTemplate(),
      onStateChange: () => this.publishState(),
      onFocusAddressBar: () => this.focusAddressBar(),
      onPageVisited: (url, title) => {
        if (!this.isPrivate) this.history.add(url, title);
      },
      onFindResult: (result) => {
        const ui = this.window.webContents;
        if (this.uiReady && !ui.isDestroyed()) ui.send(IPC.FindChanged, result);
      },
      onOpenFind: () => this.openFind(),
      onZoom: (action) => this.onZoom(action),
    });

    // El zoom guardado se aplica antes de crear o restaurar las pestañas para
    // que cada nueva WebContentsView nazca con el factor de la ventana.
    this.tabs.setZoomFactor(this.settings.getZoomFactor());

    if (options.initialSession) this.tabs.restore(options.initialSession);
    else this.tabs.createTab({ activate: true });

    this.window.on('resize', () => this.layout());
    this.window.on('enter-full-screen', () => this.layout());
    this.window.on('leave-full-screen', () => this.layout());

    const ui = this.window.webContents;
    ui.on('did-finish-load', () => {
      this.uiReady = true;
      this.broadcast();
      this.sendDownloads(this.downloads.getAll());
    });

    // La interfaz de la aplicación nunca navega a otro origen.
    ui.on('will-navigate', (event) => event.preventDefault());
    ui.setWindowOpenHandler(({ url }) => {
      openExternalSafely(url);
      return { action: 'deny' };
    });
    ui.on('before-input-event', (event, input) =>
      handleBrowserShortcut(event, input, this.shortcutContext()),
    );

    this.unsubscribeDownloads = this.downloads.subscribe((downloads) =>
      this.sendDownloads(downloads),
    );

    this.window.on('closed', () => {
      this.unsubscribeDownloads?.();
      this.unsubscribeDownloads = null;
    });

    this.layout();

    this.window.once('ready-to-show', () => {
      this.window.show();
    });

    const devServerUrl = process.env.VITE_DEV_SERVER_URL;
    if (devServerUrl) {
      void this.window.loadURL(devServerUrl);
    } else {
      void this.window.loadFile(path.join(__dirname, '../renderer/index.html'));
    }
  }

  getState(): BrowserState {
    return { ...this.tabs.getState(), sidePanel: this.sidePanel, isPrivate: this.isPrivate };
  }

  setSidePanel(panel: SidePanel | null): void {
    if (this.sidePanel === panel) return;
    this.sidePanel = panel;
    this.layout();
    this.broadcast();
  }

  toggleSidePanel(panel: SidePanel): void {
    this.setSidePanel(this.sidePanel === panel ? null : panel);
  }

  setZoomFactor(factor: number): void {
    this.tabs.setZoomFactor(factor);
    // El zoom es visible en la interfaz (Ajustes): se reemite el estado.
    this.broadcast();
  }

  toSessionSnapshot(): SessionWindowSnapshot {
    return this.tabs.toSessionSnapshot();
  }

  focus(): void {
    if (this.window.isMinimized()) this.window.restore();
    this.window.show();
    this.window.focus();
  }

  focusAddressBar(): void {
    if (!this.uiReady) return;
    this.window.webContents.focus();
    this.window.webContents.send(IPC.FocusAddressBar);
  }

  openFind(): void {
    if (!this.uiReady) return;
    this.window.webContents.send(IPC.OpenFind);
  }

  private browserBounds(): Electron.Rectangle {
    const size = this.window.getContentSize();
    const width = size[0] ?? 0;
    const height = size[1] ?? 0;
    const top = TAB_STRIP_HEIGHT + TOOLBAR_HEIGHT;
    const panel = this.sidePanel ? SIDE_PANEL_WIDTH : 0;
    return {
      x: 0,
      y: top,
      width: Math.max(0, width - panel),
      height: Math.max(0, height - top),
    };
  }

  private layout(): void {
    this.tabs.setBounds(this.browserBounds());
  }

  private broadcast(): void {
    const state = this.getState();
    const ui = this.window.webContents;
    if (this.uiReady && !ui.isDestroyed()) ui.send(IPC.StateChanged, state);
    this.updateTitle(state);
  }

  private publishState(): void {
    this.broadcast();
    this.onStateChanged();
  }

  private updateTitle(state: BrowserState = this.getState()): void {
    if (this.window.isDestroyed()) return;
    const base = state.isHome ? APP_NAME : state.title ? `${state.title} · ${APP_NAME}` : APP_NAME;
    this.window.setTitle(this.isPrivate ? `Privado · ${base}` : base);
  }

  private sendDownloads(downloads: DownloadRecord[]): void {
    const ui = this.window.webContents;
    if (this.uiReady && !ui.isDestroyed()) ui.send(IPC.DownloadsChanged, downloads);
  }

  private shortcutContext(): BrowserShortcutContext {
    const active = this.tabs.getActiveTab();
    return {
      back: () => active?.back(),
      forward: () => active?.forward(),
      reload: () => active?.reload(),
      forceReload: () => active?.forceReload(),
      stop: () => active?.stop(),
      toggleDevTools: () => active?.toggleDevTools(),
      focusAddressBar: () => this.focusAddressBar(),
      openFind: () => this.openFind(),
      newTab: () => this.tabs.newTab(),
      closeTab: () => {
        const id = this.getState().activeTabId;
        if (id) this.tabs.closeTab(id);
      },
      reopenClosedTab: () => this.tabs.reopenClosedTab(),
      cycleTab: (offset) => this.tabs.cycleTab(offset),
      moveTab: (offset) => this.tabs.moveTab(offset),
      activateTabAt: (index) => this.tabs.activateTabAt(index),
      zoomIn: () => this.onZoom('in'),
      zoomOut: () => this.onZoom('out'),
      zoomReset: () => this.onZoom('reset'),
    };
  }
}
