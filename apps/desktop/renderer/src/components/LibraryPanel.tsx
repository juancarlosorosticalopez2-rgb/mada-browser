import { useEffect, useState } from 'react';
import type { LibraryEntry } from '@shared';
import { PanelShell } from './PanelShell';
import { ArrowLeftIcon, BookIcon, TrashIcon } from './icons';
import styles from './LibraryPanel.module.css';

interface LibraryPanelProps {
  onClose: () => void;
  onNavigate: (url: string) => void;
  canSave: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('es-ES', { dateStyle: 'medium' });
}

export function LibraryPanel({ onClose, onNavigate, canSave }: LibraryPanelProps) {
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<LibraryEntry | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = (): void => {
    void window.mada
      .getLibraryEntries()
      .then((next) => {
        setEntries(next);
        setError(null);
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  useEffect(load, []);

  const saveCurrent = (): void => {
    void window.mada
      .saveActivePageToLibrary()
      .then(load)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const openEntry = (entry: LibraryEntry): void => {
    setSelected(entry);
    setContent(null);
    void window.mada
      .getLibraryContent(entry.id)
      .then((text) => setContent(text ?? 'No se pudo descifrar el contenido guardado.'))
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const remove = (id: number): void => {
    if (!window.confirm('¿Eliminar esta página guardada?')) return;
    void window.mada
      .deleteLibraryEntry(id)
      .then(() => {
        if (selected?.id === id) setSelected(null);
        load();
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const normalizedQuery = query.trim().toLowerCase();
  const visible = normalizedQuery
    ? entries.filter(
        (entry) =>
          entry.title.toLowerCase().includes(normalizedQuery) ||
          entry.url.toLowerCase().includes(normalizedQuery),
      )
    : entries;

  return (
    <PanelShell title="Biblioteca" onClose={onClose}>
      {selected ? (
        <>
          <button type="button" className={styles.back} onClick={() => setSelected(null)}>
            <ArrowLeftIcon size={14} /> Volver
          </button>
          <h3 className={styles.viewTitle}>{selected.title}</h3>
          <p className={styles.viewUrl}>{selected.url}</p>
          <p className={styles.viewMeta}>{formatDate(selected.createdAt)} · contenido cifrado</p>
          <button
            type="button"
            className={styles.openOriginal}
            onClick={() => onNavigate(selected.url)}
          >
            Abrir la página original
          </button>
          <pre className={styles.content}>
            {content ?? 'Descifrando…'}
          </pre>
        </>
      ) : (
        <>
          <button
            type="button"
            className={styles.save}
            onClick={saveCurrent}
            disabled={!canSave}
            title={canSave ? 'Guardar el texto de la página actual' : 'Abre una página web primero'}
          >
            <BookIcon size={15} /> Guardar esta página
          </button>

          <input
            className={styles.search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrar por título o dirección"
            aria-label="Filtrar biblioteca"
          />

          {error ? <p className={styles.error}>{error}</p> : null}

          {visible.length === 0 ? (
            <p className={styles.empty}>No hay páginas guardadas.</p>
          ) : (
            <ul className={styles.list}>
              {visible.map((entry) => (
                <li key={entry.id} className={styles.item}>
                  <button
                    type="button"
                    className={styles.open}
                    onClick={() => openEntry(entry)}
                    title={entry.url}
                  >
                    <span className={styles.itemTitle}>{entry.title}</span>
                    <span className={styles.itemUrl}>{entry.url}</span>
                    <span className={styles.itemDate}>{formatDate(entry.createdAt)}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.delete}
                    onClick={() => remove(entry.id)}
                    aria-label="Eliminar página guardada"
                    title="Eliminar"
                  >
                    <TrashIcon size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </PanelShell>
  );
}
