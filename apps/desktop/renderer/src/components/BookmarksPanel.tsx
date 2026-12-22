import { useEffect, useRef, useState } from 'react';
import type { Bookmark, BookmarkFolder } from '@shared';
import { PanelShell } from './PanelShell';
import { FolderIcon, PlusIcon, StarIcon, TrashIcon } from './icons';
import styles from './BookmarksPanel.module.css';

interface BookmarksPanelProps {
  onClose: () => void;
  onNavigate: (url: string) => void;
  canBookmark: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

export function BookmarksPanel({ onClose, onNavigate, canBookmark }: BookmarksPanelProps) {
  const [folders, setFolders] = useState<BookmarkFolder[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [filter, setFilter] = useState<number | 'all'>('all');
  const [newFolder, setNewFolder] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = (): void => {
    void Promise.all([window.mada.getBookmarkFolders(), window.mada.getBookmarks()])
      .then(([nextFolders, nextBookmarks]) => {
        setFolders(nextFolders);
        setBookmarks(nextBookmarks);
        setError(null);
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  useEffect(load, []);

  const visible =
    filter === 'all' ? bookmarks : bookmarks.filter((bookmark) => bookmark.folderId === filter);

  const addCurrent = (): void => {
    void window.mada
      .addActiveBookmark(filter === 'all' ? null : filter)
      .then(load)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const createFolder = (): void => {
    const name = newFolder.trim();
    if (!name) return;
    void window.mada
      .createBookmarkFolder(name)
      .then(() => {
        setNewFolder('');
        load();
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const deleteFolder = (folder: BookmarkFolder): void => {
    if (!window.confirm(`¿Eliminar la carpeta "${folder.name}"? Sus marcadores quedarán sin carpeta.`)) {
      return;
    }
    void window.mada
      .deleteBookmarkFolder(folder.id)
      .then(() => {
        if (filter === folder.id) setFilter('all');
        load();
      })
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const move = (bookmark: Bookmark, value: string): void => {
    const folderId = value === '' ? null : Number(value);
    void window.mada
      .moveBookmark(bookmark.id, folderId)
      .then(load)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  const remove = (id: number): void => {
    void window.mada
      .deleteBookmark(id)
      .then(load)
      .catch((reason: unknown) => setError(errorMessage(reason)));
  };

  return (
    <PanelShell title="Marcadores" onClose={onClose}>
      <button
        type="button"
        className={styles.addCurrent}
        onClick={addCurrent}
        disabled={!canBookmark}
        title={canBookmark ? 'Guardar la página actual' : 'Abre una página web para guardarla'}
      >
        <StarIcon size={15} />
        Añadir esta página
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept=".html,.htm,text/html"
        className={styles.fileInput}
        aria-label="Archivo de favoritos HTML"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          void file
            .text()
            .then((html) => window.mada.importBookmarksHtml(html))
            .then((result) => {
              setImportMessage(
                `Importación: ${result.imported} ${
                  result.imported === 1 ? 'marcador' : 'marcadores'
                } en ${result.folders} ${
                  result.folders === 1 ? 'carpeta' : 'carpetas'
                } (${result.skipped} omitidos).`,
              );
              load();
            })
            .catch((reason: unknown) => setError(errorMessage(reason)));
        }}
      />
      <button
        type="button"
        className={styles.importButton}
        onClick={() => fileInputRef.current?.click()}
      >
        <FolderIcon size={14} /> Importar favoritos HTML
      </button>
      {importMessage ? <p className={styles.importMessage}>{importMessage}</p> : null}

      <div className={styles.filters} role="group" aria-label="Carpetas">
        <button
          type="button"
          className={styles.chip}
          data-active={filter === 'all'}
          onClick={() => setFilter('all')}
        >
          Todas
        </button>
        {folders.map((folder) => (
          <span key={folder.id} className={styles.chipGroup}>
            <button
              type="button"
              className={styles.chip}
              data-active={filter === folder.id}
              onClick={() => setFilter(folder.id)}
            >
              {folder.name}
            </button>
            <button
              type="button"
              className={styles.chipDelete}
              onClick={() => deleteFolder(folder)}
              aria-label={`Eliminar carpeta ${folder.name}`}
              title="Eliminar carpeta"
            >
              <TrashIcon size={10} />
            </button>
          </span>
        ))}
      </div>

      <div className={styles.newFolder}>
        <input
          className={styles.input}
          value={newFolder}
          onChange={(event) => setNewFolder(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') createFolder();
          }}
          placeholder="Nueva carpeta"
          aria-label="Nombre de la nueva carpeta"
          maxLength={80}
        />
        <button
          type="button"
          className={styles.iconAction}
          onClick={createFolder}
          aria-label="Crear carpeta"
          title="Crear carpeta"
        >
          <PlusIcon size={14} />
        </button>
      </div>

      {error ? <p className={styles.error}>{error}</p> : null}

      {visible.length === 0 ? (
        <p className={styles.empty}>No hay marcadores en esta vista.</p>
      ) : (
        <ul className={styles.list}>
          {visible.map((bookmark) => (
            <li key={bookmark.id} className={styles.item}>
              <button
                type="button"
                className={styles.open}
                onClick={() => onNavigate(bookmark.url)}
                title={bookmark.url}
              >
                <span className={styles.itemTitle}>{bookmark.title || bookmark.url}</span>
                <span className={styles.itemUrl}>{bookmark.url}</span>
              </button>
              <div className={styles.itemActions}>
                <select
                  className={styles.select}
                  value={bookmark.folderId ?? ''}
                  onChange={(event) => move(bookmark, event.target.value)}
                  aria-label="Mover a carpeta"
                >
                  <option value="">Sin carpeta</option>
                  {folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={styles.delete}
                  onClick={() => remove(bookmark.id)}
                  aria-label="Eliminar marcador"
                  title="Eliminar"
                >
                  <TrashIcon size={12} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className={styles.hint}>
        <FolderIcon size={12} /> {folders.length} carpetas · {bookmarks.length} marcadores
      </p>
    </PanelShell>
  );
}
