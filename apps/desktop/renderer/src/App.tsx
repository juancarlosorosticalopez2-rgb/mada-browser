import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INITIAL_BROWSER_STATE,
  type BrowserState,
  type DownloadRecord,
  type FindResult,
  type SidePanel,
  type ThemePreference,
} from '@shared';
import { BookmarksPanel } from './components/BookmarksPanel';
import { AiPanel } from './components/AiPanel';
import { DownloadsPanel } from './components/DownloadsPanel';
import { ErrorPage } from './components/ErrorPage';
import { HistoryPanel } from './components/HistoryPanel';
import { LibraryPanel } from './components/LibraryPanel';
import { NewTabPage } from './components/NewTabPage';
import { SettingsPanel } from './components/SettingsPanel';
import { TabStrip } from './components/TabStrip';
import { Toolbar, type Theme } from './components/Toolbar';
import styles from './App.module.css';

const THEME_STORAGE_KEY = 'mada.theme';

function resolveInitialTheme(): Theme {
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function run(action: () => Promise<void>): void {
  void action().catch((error: unknown) => {
    console.error('[mada] Acción rechazada:', error);
  });
}

export function App() {
  const [state, setState] = useState<BrowserState>(INITIAL_BROWSER_STATE);
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [theme, setTheme] = useState<Theme>(resolveInitialTheme);
  const [addressValue, setAddressValue] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [findResult, setFindResult] = useState<FindResult | null>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);
  const editingAddress = useRef(false);

  const focusAddressBar = useCallback(() => {
    setFindOpen(false);
    requestAnimationFrame(() => {
      const input = addressInputRef.current;
      if (!input) return;
      input.focus();
      input.select();
    });
  }, []);

  useEffect(() => {
    const unsubscribe = window.mada.onState((next) => setState(next));
    void window.mada
      .getState()
      .then((next) => setState(next))
      .catch((error: unknown) => console.error('[mada] No se pudo leer el estado:', error));
    return unsubscribe;
  }, []);

  useEffect(() => {
    const unsubscribe = window.mada.onDownloadsChanged((next) => setDownloads(next));
    void window.mada
      .getDownloads()
      .then((next) => setDownloads(next))
      .catch((error: unknown) => console.error('[mada] No se pudieron leer las descargas:', error));
    return unsubscribe;
  }, []);

  useEffect(() => window.mada.onFocusAddressBar(focusAddressBar), [focusAddressBar]);

  useEffect(() => {
    const unsubscribeResult = window.mada.onFindResult((result) => setFindResult(result));
    const unsubscribeOpen = window.mada.onOpenFind(() => setFindOpen(true));
    return () => {
      unsubscribeResult();
      unsubscribeOpen();
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    const preference: ThemePreference = theme;
    run(() => window.mada.setTheme(preference));
  }, [theme]);

  useEffect(() => {
    editingAddress.current = false;
    setAddressValue(state.url);
  }, [state.activeTabId]);

  useEffect(() => {
    if (!editingAddress.current) setAddressValue(state.url);
  }, [state.url]);

  const navigate = (value: string): void => {
    const trimmed = value.trim();
    if (!trimmed) return;
    editingAddress.current = false;
    run(() => window.mada.navigate(trimmed));
  };

  const startFind = (text: string, forward: boolean, findNext: boolean): void => {
    if (!text) {
      setFindResult(null);
      run(() => window.mada.stopFindInPage());
      return;
    }
    run(() => window.mada.findInPage(text, forward, findNext));
  };

  const closeFind = (): void => {
    setFindOpen(false);
    setFindText('');
    setFindResult(null);
    run(() => window.mada.stopFindInPage());
  };

  const activeDownloads = downloads.filter(
    (download) => download.state === 'progressing' || download.state === 'paused',
  ).length;

  const canBookmark = !state.isHome && !state.error && Boolean(state.url);

  const closePanel = (): void => run(() => window.mada.setSidePanel(null));

  const togglePanel = (panel: SidePanel): void => {
    run(() => window.mada.setSidePanel(state.sidePanel === panel ? null : panel));
  };

  const navigateFromPanel = (url: string): void => {
    navigate(url);
    closePanel();
  };

  const renderSidePanel = () => {
    switch (state.sidePanel) {
      case 'downloads':
        return (
          <DownloadsPanel
            downloads={downloads}
            onClose={closePanel}
            onPause={(id) => run(() => window.mada.pauseDownload(id))}
            onResume={(id) => run(() => window.mada.resumeDownload(id))}
            onCancel={(id) => run(() => window.mada.cancelDownload(id))}
            onOpen={(id) => run(() => window.mada.openDownload(id))}
            onShowInFolder={(id) => run(() => window.mada.showDownloadInFolder(id))}
            onClearFinished={() => run(() => window.mada.clearFinishedDownloads())}
          />
        );
      case 'history':
        return <HistoryPanel onClose={closePanel} onNavigate={navigateFromPanel} />;
      case 'bookmarks':
        return (
          <BookmarksPanel
            onClose={closePanel}
            onNavigate={navigateFromPanel}
            canBookmark={canBookmark}
          />
        );
      case 'library':
        return (
          <LibraryPanel
            onClose={closePanel}
            onNavigate={navigateFromPanel}
            canSave={canBookmark}
          />
        );
      case 'ai':
        return <AiPanel onClose={closePanel} canUseActivePage={canBookmark} />;
      case 'settings':
        return (
          <SettingsPanel
            onClose={closePanel}
            onOpenLibrary={() => run(() => window.mada.setSidePanel('library'))}
            currentUrl={state.url}
            zoomFactor={state.zoomFactor}
            isPrivate={state.isPrivate}
          />
        );
      case null:
        return null;
    }
  };

  return (
    <div className={styles.app}>
      <TabStrip
        tabs={state.tabs}
        activeTabId={state.activeTabId}
        isPrivate={state.isPrivate}
        onActivate={(id) => run(() => window.mada.activateTab(id))}
        onClose={(id) => run(() => window.mada.closeTab(id))}
        onNewTab={() => run(() => window.mada.newTab())}
        onMove={(id, index) => run(() => window.mada.moveTab(id, index))}
      />
      <Toolbar
        state={state}
        addressValue={addressValue}
        addressInputRef={addressInputRef}
        theme={theme}
        onAddressChange={(value) => {
          editingAddress.current = true;
          setAddressValue(value);
        }}
        onAddressSubmit={() => navigate(addressValue)}
        onAddressFocus={() => {
          editingAddress.current = true;
        }}
        onAddressBlur={() => {
          editingAddress.current = false;
          setAddressValue(state.url);
        }}
        onBack={() => run(window.mada.back)}
        onForward={() => run(window.mada.forward)}
        onReload={() => run(window.mada.reload)}
        onStop={() => run(window.mada.stop)}
        onHome={() => run(window.mada.home)}
        onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
        sidePanel={state.sidePanel}
        onTogglePanel={togglePanel}
        downloadsCount={activeDownloads}
        findOpen={findOpen}
        findText={findText}
        findResult={findResult}
        onFindTextChange={(value) => {
          setFindText(value);
          startFind(value, true, false);
        }}
        onFindNext={() => startFind(findText, true, true)}
        onFindPrevious={() => startFind(findText, false, true)}
        onFindClose={closeFind}
      />
      <div className={styles.body}>
        <main className={styles.content}>
          {state.error ? (
            <ErrorPage
              error={state.error}
              onRetry={() => run(window.mada.reload)}
              onHome={() => run(window.mada.home)}
            />
          ) : state.isHome ? (
            <NewTabPage onNavigate={navigate} isPrivate={state.isPrivate} />
          ) : null}
        </main>
        {renderSidePanel()}
      </div>
    </div>
  );
}
