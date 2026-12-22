import { useEffect, useState } from 'react';
import type { ExtensionSummary } from '@shared';
import styles from './SettingsPanel.module.css';

interface ExtensionsSectionProps {
  isPrivate: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

export function ExtensionsSection({ isPrivate }: ExtensionsSectionProps) {
  const [items, setItems] = useState<ExtensionSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = (): void => {
    void window.mada
      .listExtensions()
      .then(setItems)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  useEffect(load, []);

  const add = (): void => {
    setBusy(true);
    setMessage(null);
    void window.mada
      .loadExtension()
      .then((result) => {
        if (result.canceled || !result.extension) {
          setMessage('Carga cancelada.');
          return;
        }
        setError(null);
        setMessage(
          `Extensión cargada: ${result.extension.name} ${result.extension.version}.`,
        );
        load();
      })
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => setBusy(false));
  };

  const remove = (item: ExtensionSummary): void => {
    void window.mada
      .removeExtension(item.id)
      .then(() => {
        setError(null);
        setMessage(`Extensión quitada: ${item.name}.`);
        load();
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>Extensiones (experimental)</h3>
      <p className={styles.help}>
        Compatibilidad parcial: sólo se cargan extensiones desempaquetadas y únicamente las APIs
        que Electron implementa. No se cargan solas al iniciar ni en ventanas privadas.
      </p>

      {isPrivate ? (
        <p className={styles.help}>No disponible en ventanas privadas.</p>
      ) : (
        <button type="button" className={styles.primary} onClick={add} disabled={busy}>
          Cargar extensión
        </button>
      )}

      {items.length === 0 ? (
        <p className={styles.help}>No hay extensiones cargadas.</p>
      ) : (
        <ul className={styles.compactList}>
          {items.map((item) => (
            <li key={item.id} className={styles.compactItem}>
              <span className={styles.compactMain} title={item.name}>
                {item.name}
              </span>
              <span className={styles.compactMeta}>v{item.version}</span>
              <button
                type="button"
                className={styles.miniButton}
                onClick={() => remove(item)}
                aria-label={`Quitar ${item.name}`}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}

      {error ? <p className={styles.error}>{error}</p> : null}
      {message ? <p className={styles.message}>{message}</p> : null}
    </section>
  );
}
