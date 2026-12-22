import { useEffect, useState } from 'react';
import type { PermissionRecord } from '@shared';
import styles from './SettingsPanel.module.css';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

export function PrivacySection() {
  const [clearHistory, setClearHistory] = useState(true);
  const [clearCookies, setClearCookies] = useState(false);
  const [clearCache, setClearCache] = useState(false);
  const [permissions, setPermissions] = useState<PermissionRecord[]>([]);
  const [siteOrigin, setSiteOrigin] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPermissions = (): void => {
    void window.mada
      .listPermissions()
      .then(setPermissions)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  useEffect(loadPermissions, []);

  const clearData = (): void => {
    if (!clearHistory && !clearCookies && !clearCache) {
      setError('Selecciona al menos un tipo de dato');
      return;
    }
    if (
      (clearCookies || clearCache) &&
      !window.confirm('Se cerrarán las sesiones de los sitios abiertos. ¿Continuar?')
    ) {
      return;
    }
    void window.mada
      .clearBrowsingData({
        history: clearHistory,
        cookies: clearCookies,
        cache: clearCache,
      })
      .then(() => {
        setMessage('Datos borrados.');
        setError(null);
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const revoke = (record: PermissionRecord): void => {
    void window.mada
      .revokePermission(record.origin, record.permission)
      .then(loadPermissions)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const clearSite = (): void => {
    const origin = siteOrigin.trim();
    if (!origin) return;
    void window.mada
      .clearSiteData(origin)
      .then(() => {
        setMessage(`Datos y permisos de ${origin} borrados.`);
        setSiteOrigin('');
        loadPermissions();
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>Privacidad</h3>

      <div className={styles.checkRow}>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={clearHistory}
            onChange={(event) => setClearHistory(event.target.checked)}
          />
          Historial
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={clearCookies}
            onChange={(event) => setClearCookies(event.target.checked)}
          />
          Cookies y almacenamiento
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={clearCache}
            onChange={(event) => setClearCache(event.target.checked)}
          />
          Caché
        </label>
      </div>
      <button type="button" className={styles.primary} onClick={clearData}>
        Borrar datos seleccionados
      </button>

      <h4 className={styles.subheading}>Permisos por sitio</h4>
      {permissions.length === 0 ? (
        <p className={styles.help}>No hay decisiones de permisos guardadas.</p>
      ) : (
        <ul className={styles.compactList}>
          {permissions.map((record) => (
            <li key={`${record.origin}:${record.permission}`} className={styles.compactItem}>
              <span className={styles.compactMain} title={record.origin}>
                {record.origin}
              </span>
              <span className={styles.compactMeta}>
                {record.permission} · {record.allowed ? 'permitido' : 'bloqueado'}
              </span>
              <button type="button" className={styles.miniButton} onClick={() => revoke(record)}>
                Revocar
              </button>
            </li>
          ))}
        </ul>
      )}

      <h4 className={styles.subheading}>Datos de un sitio</h4>
      <div className={styles.inlineForm}>
        <input
          className={styles.input}
          value={siteOrigin}
          onChange={(event) => setSiteOrigin(event.target.value)}
          placeholder="https://sitio.com"
          aria-label="Origen del sitio"
          spellCheck={false}
        />
        <button type="button" className={styles.secondary} onClick={clearSite}>
          Borrar
        </button>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}
      {message ? <p className={styles.message}>{message}</p> : null}
    </section>
  );
}
