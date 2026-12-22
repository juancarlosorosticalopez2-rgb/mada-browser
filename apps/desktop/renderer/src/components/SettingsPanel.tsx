import { useEffect, useState } from 'react';
import {
  SEARCH_ENGINES,
  ZOOM_LEVELS,
  isValidSearchTemplate,
  type ProfilesState,
  type SearchEngineId,
} from '@shared';
import { PanelShell } from './PanelShell';
import { BookIcon } from './icons';
import { CredentialsSection } from './CredentialsSection';
import { ExtensionsSection } from './ExtensionsSection';
import { PrivacySection } from './PrivacySection';
import styles from './SettingsPanel.module.css';

interface SettingsPanelProps {
  onClose: () => void;
  onOpenLibrary: () => void;
  currentUrl: string;
  zoomFactor: number;
  isPrivate: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

const ZOOM_OPTIONS: ReadonlyArray<{ value: number; label: string }> = ZOOM_LEVELS.map(
  (value) => ({ value, label: `${Math.round(value * 100)} %` }),
);

function zoomOptionsFor(current: number): ReadonlyArray<{ value: number; label: string }> {
  if (ZOOM_OPTIONS.some((option) => Math.abs(option.value - current) < 0.001)) {
    return ZOOM_OPTIONS;
  }
  return [...ZOOM_OPTIONS, { value: current, label: `${Math.round(current * 100)} %` }].sort(
    (a, b) => a.value - b.value,
  );
}

export function SettingsPanel({
  onClose,
  onOpenLibrary,
  currentUrl,
  zoomFactor,
  isPrivate,
}: SettingsPanelProps) {
  const [profiles, setProfiles] = useState<ProfilesState | null>(null);
  const [engine, setEngine] = useState<SearchEngineId>('duckduckgo');
  const [template, setTemplate] = useState('');
  const [newProfile, setNewProfile] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadProfiles = (): void => {
    void window.mada
      .getProfiles()
      .then(setProfiles)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  useEffect(() => {
    void Promise.all([window.mada.getSettings(), window.mada.getProfiles()])
      .then(([nextSettings, nextProfiles]) => {
        setEngine(nextSettings.searchEngine);
        setTemplate(nextSettings.customSearchTemplate);
        setProfiles(nextProfiles);
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  }, []);

  const changeZoom = (factor: number): void => {
    void window.mada
      .setZoomFactor(factor)
      .then(() => setError(null))
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const saveSettings = (): void => {
    if (engine === 'custom' && !isValidSearchTemplate(template)) {
      setError('La plantilla personalizada debe ser http(s) y contener %s');
      return;
    }
    void window.mada
      .updateSettings({ searchEngine: engine, customSearchTemplate: template })
      .then(() => {
        setError(null);
        setMessage('Ajustes guardados. El nuevo buscador se aplica al momento.');
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const createProfile = (): void => {
    const name = newProfile.trim();
    if (!name) return;
    void window.mada
      .createProfile(name)
      .then(() => {
        setNewProfile('');
        loadProfiles();
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const activateProfile = (id: string): void => {
    void window.mada
      .setActiveProfile(id)
      .then((result) => {
        setMessage(
          result.restartRequired
            ? 'Perfil seleccionado. Reinicia Mada para usarlo.'
            : 'Ese perfil ya está en uso.',
        );
        loadProfiles();
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const reloadPortableSettings = (): void => {
    void window.mada
      .getSettings()
      .then((nextSettings) => {
        setEngine(nextSettings.searchEngine);
        setTemplate(nextSettings.customSearchTemplate);
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const exportSync = (): void => {
    setSyncBusy(true);
    setMessage(null);
    void window.mada
      .exportSyncData()
      .then((result) => {
        if (result.canceled || !result.summary) {
          setMessage('Exportación cancelada.');
          return;
        }
        const { bookmarks: total, folders } = result.summary;
        setError(null);
        setMessage(
          `Exportado: ${total} ${total === 1 ? 'marcador' : 'marcadores'} en ${folders} ${
            folders === 1 ? 'carpeta' : 'carpetas'
          } y ajustes portables.`,
        );
      })
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => setSyncBusy(false));
  };

  const importSync = (): void => {
    setSyncBusy(true);
    setMessage(null);
    void window.mada
      .importSyncData()
      .then((result) => {
        if (result.canceled || !result.summary) {
          setMessage('Importación cancelada.');
          return;
        }
        const { foldersCreated, bookmarksImported, bookmarksSkipped } = result.summary;
        setError(null);
        setMessage(
          `Importado: ${bookmarksImported} ${
            bookmarksImported === 1 ? 'marcador' : 'marcadores'
          } en ${foldersCreated} ${
            foldersCreated === 1 ? 'carpeta nueva' : 'carpetas nuevas'
          } (${bookmarksSkipped} ${
            bookmarksSkipped === 1 ? 'omitido' : 'omitidos'
          } por duplicado). Ajustes aplicados.`,
        );
        reloadPortableSettings();
      })
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => setSyncBusy(false));
  };

  return (
    <PanelShell title="Ajustes" onClose={onClose}>
      <section className={styles.section}>
        <h3 className={styles.heading}>Buscador</h3>
        <label className={styles.label} htmlFor="search-engine">
          Motor de búsqueda
        </label>
        <select
          id="search-engine"
          className={styles.select}
          value={engine}
          onChange={(event) => setEngine(event.target.value as SearchEngineId)}
        >
          {SEARCH_ENGINES.map((definition) => (
            <option key={definition.id} value={definition.id}>
              {definition.name}
            </option>
          ))}
          <option value="custom">Personalizado</option>
        </select>

        <label className={styles.label} htmlFor="search-template">
          Plantilla personalizada
        </label>
        <input
          id="search-template"
          className={styles.input}
          value={template}
          onChange={(event) => setTemplate(event.target.value)}
          placeholder="https://ejemplo.com/?q=%s"
          spellCheck={false}
        />
        <p className={styles.help}>%s se sustituye por la consulta codificada.</p>

        <button type="button" className={styles.primary} onClick={saveSettings}>
          Guardar buscador
        </button>
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>Zoom</h3>
        <label className={styles.label} htmlFor="zoom-factor">
          Zoom de la página
        </label>
        <select
          id="zoom-factor"
          className={styles.select}
          value={String(zoomFactor)}
          onChange={(event) => changeZoom(Number.parseFloat(event.target.value))}
        >
          {zoomOptionsFor(zoomFactor).map((option) => (
            <option key={option.value} value={String(option.value)}>
              {option.label}
            </option>
          ))}
        </select>
        <p className={styles.help}>
          Se aplica a todas las pestañas y se conserva entre sesiones.
        </p>
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>Sincronización local</h3>
        <p className={styles.help}>
          Exporta marcadores y ajustes portables (buscador, plantilla y zoom) a un archivo JSON
          para llevarlos a otro dispositivo. Nunca se incluyen contraseñas, historial, cookies,
          sesión ni permisos.
        </p>
        <div className={styles.syncActions}>
          <button
            type="button"
            className={styles.secondary}
            onClick={exportSync}
            disabled={syncBusy}
          >
            Exportar datos
          </button>
          <button
            type="button"
            className={styles.secondary}
            onClick={importSync}
            disabled={syncBusy}
          >
            Importar datos
          </button>
        </div>
      </section>

      <PrivacySection />

      <CredentialsSection currentUrl={currentUrl} />

      <ExtensionsSection isPrivate={isPrivate} />

      <section className={styles.section}>
        <h3 className={styles.heading}>Perfiles</h3>
        <p className={styles.help}>
          Cada perfil tiene su propia base de datos, cookies, historial y marcadores.
        </p>
        <ul className={styles.profileList}>
          {profiles?.profiles.map((profile) => (
            <li key={profile.id} className={styles.profile}>
              <div className={styles.profileInfo}>
                <span className={styles.profileName}>{profile.name}</span>
                <span className={styles.profileBadge}>
                  {profile.id === profiles.runningProfileId
                    ? 'En uso'
                    : profile.id === profiles.activeProfileId
                      ? 'Al reiniciar'
                      : '\u00a0'}
                </span>
              </div>
              {profile.id !== profiles.activeProfileId ? (
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => activateProfile(profile.id)}
                >
                  Usar
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        <div className={styles.inlineForm}>
          <input
            className={styles.input}
            value={newProfile}
            onChange={(event) => setNewProfile(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') createProfile();
            }}
            placeholder="Nombre del nuevo perfil"
            aria-label="Nombre del nuevo perfil"
            maxLength={60}
          />
          <button type="button" className={styles.secondary} onClick={createProfile}>
            Crear
          </button>
        </div>
      </section>

      <section className={styles.section}>
        <h3 className={styles.heading}>Biblioteca</h3>
        <p className={styles.help}>
          Guarda el texto de la página actual para leerlo después, sin conexión.
        </p>
        <button type="button" className={styles.libraryButton} onClick={onOpenLibrary}>
          <BookIcon size={15} />
          Abrir biblioteca
        </button>
      </section>

      {error ? <p className={styles.error}>{error}</p> : null}
      {message ? <p className={styles.message}>{message}</p> : null}
    </PanelShell>
  );
}
