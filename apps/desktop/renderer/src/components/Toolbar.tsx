import type { RefObject } from 'react';
import type { BrowserState, FindResult, SidePanel } from '@shared';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ClockIcon,
  CloseIcon,
  DownloadIcon,
  GlobeIcon,
  HomeIcon,
  LockIcon,
  MoonIcon,
  ReloadIcon,
  SearchIcon,
  SettingsIcon,
  ShieldAlertIcon,
  SparklesIcon,
  StarIcon,
  SunIcon,
} from './icons';
import styles from './Toolbar.module.css';

export type Theme = 'dark' | 'light';

interface ToolbarProps {
  state: BrowserState;
  addressValue: string;
  addressInputRef: RefObject<HTMLInputElement | null>;
  theme: Theme;
  onAddressChange: (value: string) => void;
  onAddressSubmit: () => void;
  onAddressFocus: () => void;
  onAddressBlur: () => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onStop: () => void;
  onHome: () => void;
  onToggleTheme: () => void;
  sidePanel: SidePanel | null;
  onTogglePanel: (panel: SidePanel) => void;
  downloadsCount: number;
  findOpen: boolean;
  findText: string;
  findResult: FindResult | null;
  onFindTextChange: (value: string) => void;
  onFindNext: () => void;
  onFindPrevious: () => void;
  onFindClose: () => void;
}

function SecurityIndicator({ state }: { state: BrowserState }) {
  if (state.isHome) {
    return (
      <span className={styles.security} title="Página de inicio">
        <GlobeIcon size={15} />
      </span>
    );
  }
  if (state.error || !state.isSecure) {
    return (
      <span className={styles.security} data-insecure="true" title="Conexión no segura (HTTP)">
        <ShieldAlertIcon size={15} />
      </span>
    );
  }
  return (
    <span className={styles.security} data-secure="true" title="Conexión segura (HTTPS)">
      <LockIcon size={15} />
    </span>
  );
}

export function Toolbar(props: ToolbarProps) {
  const { state } = props;

  return (
    <header className={styles.toolbar}>
      <div className={styles.navGroup}>
        <button
          type="button"
          className={styles.iconButton}
          onClick={props.onBack}
          disabled={!state.canGoBack}
          aria-label="Atrás"
          title="Atrás (Alt+←)"
        >
          <ArrowLeftIcon />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          onClick={props.onForward}
          disabled={!state.canGoForward}
          aria-label="Adelante"
          title="Adelante (Alt+→)"
        >
          <ArrowRightIcon />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          onClick={state.isLoading ? props.onStop : props.onReload}
          aria-label={state.isLoading ? 'Detener' : 'Recargar'}
          title={state.isLoading ? 'Detener' : 'Recargar (Ctrl+R)'}
        >
          {state.isLoading ? <CloseIcon /> : <ReloadIcon />}
        </button>
        <button
          type="button"
          className={styles.iconButton}
          data-active={state.isHome}
          onClick={props.onHome}
          aria-label="Inicio"
          title="Inicio"
        >
          <HomeIcon />
        </button>
      </div>

      {props.findOpen ? (
        <form
          className={styles.addressBar}
          onSubmit={(event) => {
            event.preventDefault();
            props.onFindNext();
          }}
        >
          <SearchIcon size={15} />
          <input
            className={styles.addressInput}
            value={props.findText}
            onChange={(event) => props.onFindTextChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                props.onFindClose();
              } else if (event.key === 'Enter' && event.shiftKey) {
                event.preventDefault();
                props.onFindPrevious();
              }
            }}
            placeholder="Buscar en la página"
            aria-label="Buscar en la página"
            autoFocus
            spellCheck={false}
          />
          <span className={styles.findCount} aria-live="polite">
            {props.findResult ? `${props.findResult.activeMatchOrdinal}/${props.findResult.matches}` : '0/0'}
          </span>
          <button
            type="button"
            className={styles.inlineButton}
            onClick={props.onFindPrevious}
            aria-label="Coincidencia anterior"
            title="Anterior (Shift+Enter)"
          >
            <ArrowLeftIcon size={14} />
          </button>
          <button
            type="button"
            className={styles.inlineButton}
            onClick={props.onFindNext}
            aria-label="Coincidencia siguiente"
            title="Siguiente (Enter)"
          >
            <ArrowRightIcon size={14} />
          </button>
          <button
            type="button"
            className={styles.inlineButton}
            onClick={props.onFindClose}
            aria-label="Cerrar búsqueda"
            title="Cerrar (Esc)"
          >
            <CloseIcon size={14} />
          </button>
        </form>
      ) : (
        <form
          className={styles.addressBar}
          onSubmit={(event) => {
            event.preventDefault();
            props.onAddressSubmit();
          }}
        >
          <SecurityIndicator state={state} />
          <input
            ref={props.addressInputRef}
            className={styles.addressInput}
            value={props.addressValue}
            onChange={(event) => props.onAddressChange(event.target.value)}
            onFocus={props.onAddressFocus}
            onBlur={props.onAddressBlur}
            placeholder="Busca o escribe una dirección"
            aria-label="Barra de direcciones"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
          />
        </form>
      )}

      <button
        type="button"
        className={styles.themeButton}
        data-active={props.sidePanel === 'bookmarks'}
        onClick={() => props.onTogglePanel('bookmarks')}
        aria-label="Marcadores"
        title="Marcadores"
      >
        <StarIcon />
      </button>

      <button
        type="button"
        className={styles.themeButton}
        data-active={props.sidePanel === 'history'}
        onClick={() => props.onTogglePanel('history')}
        aria-label="Historial"
        title="Historial"
      >
        <ClockIcon />
      </button>

      <button
        type="button"
        className={styles.themeButton}
        data-active={props.sidePanel === 'downloads'}
        onClick={() => props.onTogglePanel('downloads')}
        aria-label="Descargas"
        title="Descargas"
      >
        <DownloadIcon />
        {props.downloadsCount > 0 ? (
          <span className={styles.badge}>{props.downloadsCount > 9 ? '9+' : props.downloadsCount}</span>
        ) : null}
      </button>

      <button
        type="button"
        className={styles.themeButton}
        data-active={props.sidePanel === 'ai'}
        onClick={() => props.onTogglePanel('ai')}
        aria-label="IA local"
        title="IA local (Ollama)"
      >
        <SparklesIcon />
      </button>

      <button
        type="button"
        className={styles.themeButton}
        data-active={props.sidePanel === 'settings'}
        onClick={() => props.onTogglePanel('settings')}
        aria-label="Ajustes"
        title="Ajustes"
      >
        <SettingsIcon />
      </button>

      <button
        type="button"
        className={styles.themeButton}
        onClick={props.onToggleTheme}
        aria-label={props.theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
        title={props.theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
      >
        {props.theme === 'dark' ? <SunIcon /> : <MoonIcon />}
      </button>

      {state.isLoading ? <div className={styles.loadingBar} aria-hidden="true" /> : null}
    </header>
  );
}
