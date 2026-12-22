import {
  DEFAULT_ZOOM_FACTOR,
  MAX_TABS_PER_WINDOW,
  MAX_ZOOM_FACTOR,
  MIN_ZOOM_FACTOR,
  INITIAL_TAB_PAGE_STATE,
  type BrowserState,
  type FindResult,
  type TabPageState,
} from '@shared';
import type { BrowserWindow, Rectangle, Session } from 'electron';
import { randomUUID } from 'node:crypto';
import { isAllowedNavigationUrl } from '@navigation';
import { NavigationManager, type TabActions } from './navigation-manager';
import type { ZoomAction } from './shortcuts';
import type { SessionWindowSnapshot } from './session-snapshot';

export interface TabManagerOptions {
  window: BrowserWindow;
  bounds: Rectangle;
  session: Session;
  getSearchTemplate: () => string;
  onStateChange: () => void;
  onFocusAddressBar: () => void;
  onPageVisited: (url: string, title: string) => void;
  onFindResult: (result: FindResult) => void;
  onOpenFind: () => void;
  onZoom: (action: ZoomAction) => void;
}

interface ClosedTab {
  url: string | null;
  index: number;
}

const MAX_CLOSED_TABS = 20;
const POPUP_COOLDOWN_MS = 1_000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Orquesta las pestañas de una ventana. Cada pestaña es una WebContentsView
 * independiente; sólo la activa es visible.
 */
export class TabManager implements TabActions {
  private readonly tabs: NavigationManager[] = [];
  private readonly closedTabs: ClosedTab[] = [];
  private activeId: string | null = null;
  private bounds: Rectangle;
  private lastPopupAt = 0;
  private zoomFactor = DEFAULT_ZOOM_FACTOR;

  private readonly window: BrowserWindow;
  private readonly session: Session;
  private readonly getSearchTemplate: () => string;
  private readonly onStateChange: () => void;
  private readonly onFocusAddressBar: () => void;
  private readonly onPageVisited: (url: string, title: string) => void;
  private readonly onFindResult: (result: FindResult) => void;
  private readonly onOpenFind: () => void;
  private readonly onZoom: (action: ZoomAction) => void;

  constructor(options: TabManagerOptions) {
    this.window = options.window;
    this.bounds = options.bounds;
    this.session = options.session;
    this.getSearchTemplate = options.getSearchTemplate;
    this.onStateChange = options.onStateChange;
    this.onFocusAddressBar = options.onFocusAddressBar;
    this.onPageVisited = options.onPageVisited;
    this.onFindResult = options.onFindResult;
    this.onOpenFind = options.onOpenFind;
    this.onZoom = options.onZoom;
  }

  get count(): number {
    return this.tabs.length;
  }

  getZoomFactor(): number {
    return this.zoomFactor;
  }

  /** Aplica el factor de zoom de la ventana a todas las pestañas, actuales y futuras. */
  setZoomFactor(factor: number): void {
    this.zoomFactor = Number.isFinite(factor)
      ? clamp(factor, MIN_ZOOM_FACTOR, MAX_ZOOM_FACTOR)
      : DEFAULT_ZOOM_FACTOR;
    for (const tab of this.tabs) this.applyZoom(tab);
  }

  getActiveTab(): NavigationManager | null {
    return this.tabs.find((tab) => tab.id === this.activeId) ?? null;
  }

  getState(): Omit<BrowserState, 'sidePanel' | 'isPrivate'> {
    const active = this.getActiveTab();
    const activeState: TabPageState = active?.getState() ?? INITIAL_TAB_PAGE_STATE;
    return {
      ...activeState,
      tabs: this.tabs.map((tab) => tab.getSummary()),
      activeTabId: this.activeId,
      zoomFactor: this.zoomFactor,
    };
  }

  createTab(
    options: { url?: string | null; activate?: boolean; index?: number } = {},
  ): NavigationManager | null {
    if (this.tabs.length >= MAX_TABS_PER_WINDOW) return null;

    const tab = new NavigationManager({
      id: randomUUID(),
      window: this.window,
      bounds: this.bounds,
      session: this.session,
      getSearchTemplate: this.getSearchTemplate,
      onChanged: () => this.onStateChange(),
      onOpenUrlInNewTab: (url) => this.openPopupTab(url),
      onFocusAddressBar: () => this.onFocusAddressBar(),
      onPageVisited: (url, title) => this.onPageVisited(url, title),
      onFindResult: (result) => this.onFindResult(result),
      onOpenFind: () => this.onOpenFind(),
      onZoom: (action) => this.onZoom(action),
      tabActions: this,
    });

    const index = clamp(options.index ?? this.tabs.length, 0, this.tabs.length);
    this.tabs.splice(index, 0, tab);
    this.applyZoom(tab);
    // El zoom de Chromium es por origen: al navegar se reaplica el de la ventana.
    tab.view.webContents.on('did-navigate', () => this.applyZoom(tab));

    if (options.url) tab.loadUrl(options.url);

    if (options.activate ?? true) {
      this.activateTab(tab.id);
    } else {
      this.onStateChange();
    }
    return tab;
  }

  activateTab(id: string): void {
    const tab = this.tabs.find((candidate) => candidate.id === id);
    if (!tab) return;
    this.activeId = id;
    for (const candidate of this.tabs) {
      candidate.setActive(candidate === tab);
    }
    this.onStateChange();
  }

  closeTab(id: string): void {
    const index = this.tabs.findIndex((tab) => tab.id === id);
    if (index === -1) return;

    const [tab] = this.tabs.splice(index, 1);
    if (!tab) return;

    const summary = tab.getSummary();
    this.closedTabs.push({
      url: summary.isHome || !summary.url ? null : summary.url,
      index,
    });
    if (this.closedTabs.length > MAX_CLOSED_TABS) this.closedTabs.shift();

    const wasActive = this.activeId === id;
    if (wasActive) this.activeId = null;
    tab.destroy();

    if (this.tabs.length === 0) {
      this.createTab({ activate: true });
      return;
    }

    if (wasActive) {
      const next = this.tabs[Math.min(index, this.tabs.length - 1)];
      if (next) this.activateTab(next.id);
    } else {
      this.onStateChange();
    }
  }

  reopenClosedTab(): void {
    const entry = this.closedTabs.pop();
    if (!entry) return;
    this.createTab({ url: entry.url, index: entry.index, activate: true });
  }

  duplicateTab(id: string): void {
    const index = this.tabs.findIndex((tab) => tab.id === id);
    const source = this.tabs[index];
    if (!source) return;
    const summary = source.getSummary();
    this.createTab({
      url: summary.isHome ? null : summary.url,
      index: index + 1,
      activate: true,
    });
  }

  moveTabById(id: string, toIndex: number): void {
    const fromIndex = this.tabs.findIndex((tab) => tab.id === id);
    if (fromIndex === -1) return;
    const [tab] = this.tabs.splice(fromIndex, 1);
    if (!tab) return;
    this.tabs.splice(clamp(toIndex, 0, this.tabs.length), 0, tab);
    this.onStateChange();
  }

  setBounds(bounds: Rectangle): void {
    this.bounds = bounds;
    for (const tab of this.tabs) tab.setBounds(bounds);
  }

  restore(snapshot: SessionWindowSnapshot): void {
    for (const tab of snapshot.tabs) {
      this.createTab({ url: tab.url, activate: false });
    }
    if (this.tabs.length === 0) {
      this.createTab({ activate: true });
      return;
    }
    const target = this.tabs[clamp(snapshot.activeIndex, 0, this.tabs.length - 1)];
    if (target) this.activateTab(target.id);
  }

  toSessionSnapshot(): SessionWindowSnapshot {
    const activeIndex = Math.max(
      0,
      this.tabs.findIndex((tab) => tab.id === this.activeId),
    );
    return {
      tabs: this.tabs.map((tab) => {
        const summary = tab.getSummary();
        return { url: summary.isHome || !summary.url ? null : summary.url };
      }),
      activeIndex,
    };
  }

  // --- TabActions: usadas por los atajos del contenido web ---

  newTab(): void {
    this.createTab({ activate: true });
    this.onFocusAddressBar();
  }

  cycleTab(offset: number): void {
    if (this.tabs.length === 0) return;
    const current = Math.max(
      0,
      this.tabs.findIndex((tab) => tab.id === this.activeId),
    );
    const next = (current + offset + this.tabs.length) % this.tabs.length;
    const target = this.tabs[next];
    if (target) this.activateTab(target.id);
  }

  moveTab(offset: number): void {
    if (!this.activeId) return;
    const fromIndex = this.tabs.findIndex((tab) => tab.id === this.activeId);
    if (fromIndex === -1) return;
    this.moveTabById(this.activeId, fromIndex + offset);
  }

  activateTabAt(index: number): void {
    if (this.tabs.length === 0) return;
    const target = this.tabs[Math.min(index, this.tabs.length - 1)];
    if (target) this.activateTab(target.id);
  }

  private applyZoom(tab: NavigationManager): void {
    const contents = tab.view.webContents;
    if (!contents.isDestroyed()) contents.setZoomFactor(this.zoomFactor);
  }

  private openPopupTab(url: string): void {    if (!isAllowedNavigationUrl(url)) return;
    const now = Date.now();
    if (now - this.lastPopupAt < POPUP_COOLDOWN_MS) return;
    this.lastPopupAt = now;

    const activeIndex = this.tabs.findIndex((tab) => tab.id === this.activeId);
    this.createTab({
      url,
      index: activeIndex === -1 ? this.tabs.length : activeIndex + 1,
      activate: true,
    });
  }
}
