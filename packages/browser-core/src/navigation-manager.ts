import { WebContentsView } from 'electron';
import type { BrowserWindow, Rectangle, Session } from 'electron';
import type { FindResult, TabPageState, TabSummary } from '@shared';
import { INITIAL_TAB_PAGE_STATE } from '@shared';
import { isAllowedNavigationUrl, isSecureUrl, resolveAddressBarInput } from '@navigation';
import { handleBrowserShortcut, type BrowserShortcutContext, type ZoomAction } from './shortcuts';

export interface TabActions {
  newTab(): void;
  closeTab(id: string): void;
  reopenClosedTab(): void;
  cycleTab(offset: number): void;
  moveTab(offset: number): void;
  activateTabAt(index: number): void;
}

export interface NavigationManagerOptions {
  id: string;
  window: BrowserWindow;
  bounds: Rectangle;
  session: Session;
  getSearchTemplate: () => string;
  onChanged: () => void;
  onOpenUrlInNewTab: (url: string) => void;
  onFocusAddressBar: () => void;
  onPageVisited: (url: string, title: string) => void;
  onFindResult: (result: FindResult) => void;
  onOpenFind: () => void;
  onZoom: (action: ZoomAction) => void;
  tabActions: TabActions;
}

const ABORTED = -3;

/**
 * Cada instancia posee una WebContentsView y representa una pestaña.
 * TabManager orquesta varias instancias y decide cuál es visible.
 */
export class NavigationManager {
  readonly id: string;
  readonly view: WebContentsView;

  private readonly window: BrowserWindow;
  private readonly getSearchTemplate: () => string;
  private readonly onChanged: () => void;
  private readonly onOpenUrlInNewTab: (url: string) => void;
  private readonly onFocusAddressBar: () => void;
  private readonly onPageVisited: (url: string, title: string) => void;
  private readonly onFindResult: (result: FindResult) => void;
  private readonly onOpenFind: () => void;
  private readonly onZoom: (action: ZoomAction) => void;
  private readonly tabActions: TabActions;

  private active = false;
  private destroyed = false;
  private homeMode = true;
  private error: TabPageState['error'] = null;
  private pageTitle = INITIAL_TAB_PAGE_STATE.title;

  constructor(options: NavigationManagerOptions) {
    this.id = options.id;
    this.window = options.window;
    this.getSearchTemplate = options.getSearchTemplate;
    this.onChanged = options.onChanged;
    this.onOpenUrlInNewTab = options.onOpenUrlInNewTab;
    this.onFocusAddressBar = options.onFocusAddressBar;
    this.onPageVisited = options.onPageVisited;
    this.onFindResult = options.onFindResult;
    this.onOpenFind = options.onOpenFind;
    this.onZoom = options.onZoom;
    this.tabActions = options.tabActions;

    this.view = new WebContentsView({
      webPreferences: {
        session: options.session,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        nodeIntegrationInSubFrames: false,
        webviewTag: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        experimentalFeatures: false,
        spellcheck: true,
      },
    });

    this.window.contentView.addChildView(this.view);
    this.view.setBounds(options.bounds);
    this.view.setVisible(false);
    this.wireEvents();
  }

  setActive(active: boolean): void {
    this.active = active;
    this.syncVisibility();
  }

  getState(): TabPageState {
    const contents = this.view.webContents;
    const history = contents.navigationHistory;
    const base = {
      canGoBack: history.canGoBack(),
      canGoForward: history.canGoForward(),
    };

    if (this.error) {
      return {
        ...INITIAL_TAB_PAGE_STATE,
        ...base,
        url: this.error.url,
        title: 'No se pudo cargar la página',
        isSecure: isSecureUrl(this.error.url),
        isHome: false,
        error: this.error,
      };
    }

    if (this.homeMode) {
      return {
        ...INITIAL_TAB_PAGE_STATE,
        ...base,
      };
    }

    const url = contents.getURL();
    return {
      ...base,
      url,
      title: this.pageTitle || INITIAL_TAB_PAGE_STATE.title,
      isLoading: contents.isLoading(),
      isSecure: isSecureUrl(url),
      isHome: false,
      error: null,
    };
  }

  getSummary(): TabSummary {
    const state = this.getState();
    return {
      id: this.id,
      title: state.title,
      url: state.url,
      isLoading: state.isLoading,
      isHome: state.isHome,
      hasError: state.error !== null,
    };
  }

  navigate(input: string): void {
    const target = resolveAddressBarInput(input, { searchTemplate: this.getSearchTemplate() });
    if (!target) return;
    this.loadUrl(target);
  }

  loadUrl(url: string): void {
    if (!isAllowedNavigationUrl(url)) return;
    this.homeMode = false;
    this.error = null;
    this.syncVisibility();
    this.emit();
    this.view.webContents.loadURL(url).catch(() => {
      // did-fail-load informa del error real; la promesa se rechaza en paralelo.
    });
  }

  back(): void {
    const history = this.view.webContents.navigationHistory;
    if (!history.canGoBack()) return;
    this.homeMode = false;
    this.error = null;
    this.syncVisibility();
    history.goBack();
  }

  forward(): void {
    const history = this.view.webContents.navigationHistory;
    if (!history.canGoForward()) return;
    this.homeMode = false;
    this.error = null;
    this.syncVisibility();
    history.goForward();
  }

  reload(): void {
    if (this.homeMode) return;
    if (this.error) {
      this.loadUrl(this.error.url);
      return;
    }
    this.syncVisibility();
    this.view.webContents.reload();
  }

  forceReload(): void {
    if (this.homeMode) return;
    if (this.error) {
      this.loadUrl(this.error.url);
      return;
    }
    this.syncVisibility();
    this.view.webContents.reloadIgnoringCache();
  }

  stop(): void {
    this.view.webContents.stop();
  }

  home(): void {
    this.homeMode = true;
    this.error = null;
    this.pageTitle = INITIAL_TAB_PAGE_STATE.title;
    this.view.webContents.stop();
    this.syncVisibility();
    this.emit();
  }

  toggleDevTools(): void {
    const contents = this.view.webContents;
    if (contents.isDevToolsOpened()) contents.closeDevTools();
    else contents.openDevTools({ mode: 'detach' });
  }

  setBounds(bounds: Rectangle): void {
    this.view.setBounds(bounds);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.window.isDestroyed()) return;
    this.window.contentView.removeChildView(this.view);
    if (!this.view.webContents.isDestroyed()) this.view.webContents.close();
  }

  private syncVisibility(): void {
    if (this.destroyed) return;
    this.view.setVisible(this.active && !this.homeMode && !this.error);
  }

  private emit(): void {
    if (this.destroyed) return;
    this.onChanged();
  }

  private wireEvents(): void {
    const contents = this.view.webContents;

    contents.on('did-start-loading', () => this.emit());

    contents.on('did-stop-loading', () => {
      // Una navegación que termina como descarga no compromete URL alguna:
      // se vuelve a la página de inicio si la pestaña no tenía contenido.
      if (!this.homeMode && !this.error && !contents.getURL()) {
        this.homeMode = true;
        this.pageTitle = INITIAL_TAB_PAGE_STATE.title;
        this.syncVisibility();
      }
      this.emit();
    });

    contents.on('did-navigate', () => {
      this.homeMode = false;
      this.error = null;
      this.pageTitle = contents.getTitle() || INITIAL_TAB_PAGE_STATE.title;
      this.syncVisibility();
      this.onPageVisited(contents.getURL(), this.pageTitle);
      this.emit();
    });

    contents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
      if (!isMainFrame) return;
      this.error = null;
      this.onPageVisited(url, contents.getTitle() || this.pageTitle);
      this.emit();
    });

    contents.on('page-title-updated', (event, title) => {
      event.preventDefault();
      this.pageTitle = title;
      // Actualiza el título de la entrada de historial recién creada (la URL
      // aún no tenía título en did-navigate).
      if (!this.homeMode && !this.error) {
        this.onPageVisited(contents.getURL(), title);
      }
      this.emit();
    });

    contents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === ABORTED) return;
      const failedUrl = validatedURL || contents.getURL();
      this.error = { code: errorCode, description: errorDescription, url: failedUrl };
      this.syncVisibility();
      this.emit();
    });

    contents.on('render-process-gone', (_event, details) => {
      this.error = {
        code: -1,
        description: `El proceso de la página terminó (${details.reason})`,
        url: contents.getURL(),
      };
      this.syncVisibility();
      this.emit();
    });

    contents.setWindowOpenHandler(({ url }) => {
      if (isAllowedNavigationUrl(url)) this.onOpenUrlInNewTab(url);
      return { action: 'deny' };
    });

    contents.on('will-navigate', (event, url) => {
      if (!isAllowedNavigationUrl(url)) event.preventDefault();
    });

    contents.on('will-frame-navigate', (details) => {
      if (!isAllowedNavigationUrl(details.url)) details.preventDefault();
    });

    contents.on('will-redirect', (event, url) => {
      if (!isAllowedNavigationUrl(url)) event.preventDefault();
    });

    contents.on('before-input-event', (event, input) =>
      handleBrowserShortcut(event, input, this.shortcutContext()),
    );

    contents.on('found-in-page', (_event, result) => {
      this.onFindResult({
        requestId: result.requestId,
        activeMatchOrdinal: result.activeMatchOrdinal,
        matches: result.matches,
        finalUpdate: result.finalUpdate,
      });
    });
  }

  private shortcutContext(): BrowserShortcutContext {
    return {
      back: () => this.back(),
      forward: () => this.forward(),
      reload: () => this.reload(),
      forceReload: () => this.forceReload(),
      stop: () => this.stop(),
      toggleDevTools: () => this.toggleDevTools(),
      focusAddressBar: () => this.onFocusAddressBar(),
      openFind: () => this.onOpenFind(),
      newTab: () => this.tabActions.newTab(),
      closeTab: () => this.tabActions.closeTab(this.id),
      reopenClosedTab: () => this.tabActions.reopenClosedTab(),
      cycleTab: (offset) => this.tabActions.cycleTab(offset),
      moveTab: (offset) => this.tabActions.moveTab(offset),
      activateTabAt: (index) => this.tabActions.activateTabAt(index),
      zoomIn: () => this.onZoom('in'),
      zoomOut: () => this.onZoom('out'),
      zoomReset: () => this.onZoom('reset'),
    };
  }
}
