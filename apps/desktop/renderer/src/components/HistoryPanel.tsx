import { useEffect, useState } from 'react';
import type { HistoryEntry } from '@shared';
import { PanelShell } from './PanelShell';
import { SearchIcon, TrashIcon } from './icons';
import styles from './HistoryPanel.module.css';

interface HistoryPanelProps {
  onClose: () => void;
  onNavigate: (url: string) => void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('es-ES', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function HistoryPanel({ onClose, onNavigate }: HistoryPanelProps) {
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void window.mada
        .getHistory(query)
        .then((rows) => {
          if (cancelled) return;
          setEntries(rows);
          setError(null);
        })
        .catch((reason: unknown) => {
          if (!cancelled) setError(errorMessage(reason));
        });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, revision]);

  const refresh = (): void => setRevision((value) => value + 1);

  const remove = (id: number): void => {
    void window.mada
      .deleteHistoryEntry(id)
      .then(refresh)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const clearAll = (): void => {
    if (!window.confirm('¿Borrar todo el historial de este perfil?')) return;
    void window.mada
      .clearHistory()
      .then(refresh)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  return (
    <PanelShell
      title="Historial"
      onClose={onClose}
      footer={
        <div className={styles.footer}>
          <span>{entries.length} entradas</span>
          <button type="button" className={styles.clear} onClick={clearAll}>
            Borrar todo
          </button>
        </div>
      }
    >
      <div className={styles.search}>
        <SearchIcon size={15} />
        <input
          className={styles.searchInput}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar en el historial"
          aria-label="Buscar en el historial"
          spellCheck={false}
        />
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}

      {entries.length === 0 ? (
        <p className={styles.empty}>No hay entradas de historial.</p>
      ) : (
        <ul className={styles.list}>
          {entries.map((entry) => (
            <li key={entry.id} className={styles.entry}>
              <button
                type="button"
                className={styles.open}
                onClick={() => onNavigate(entry.url)}
                title={entry.url}
              >
                <span className={styles.entryTitle}>{entry.title || entry.url}</span>
                <span className={styles.entryUrl}>{entry.url}</span>
                <span className={styles.entryDate}>{formatDate(entry.visitedAt)}</span>
              </button>
              <button
                type="button"
                className={styles.delete}
                onClick={() => remove(entry.id)}
                aria-label="Eliminar del historial"
                title="Eliminar"
              >
                <TrashIcon size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </PanelShell>
  );
}
