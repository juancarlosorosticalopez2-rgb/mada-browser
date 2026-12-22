import type { DownloadRecord } from '@shared';
import {
  CloseIcon,
  DownloadIcon,
  FolderIcon,
  PauseIcon,
  PlayIcon,
  TrashIcon,
} from './icons';
import styles from './DownloadsPanel.module.css';

interface DownloadsPanelProps {
  downloads: DownloadRecord[];
  onClose: () => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onOpen: (id: string) => void;
  onShowInFolder: (id: string) => void;
  onClearFinished: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index] ?? 'B'}`;
}

function stateLabel(download: DownloadRecord): string {
  switch (download.state) {
    case 'progressing':
      return 'Descargando…';
    case 'paused':
      return 'En pausa';
    case 'completed':
      return 'Completada';
    case 'cancelled':
      return 'Cancelada';
    case 'interrupted':
      return 'Interrumpida';
  }
}

function isFinished(download: DownloadRecord): boolean {
  return (
    download.state === 'completed' ||
    download.state === 'cancelled' ||
    download.state === 'interrupted'
  );
}

function DownloadRow(props: {
  download: DownloadRecord;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onOpen: (id: string) => void;
  onShowInFolder: (id: string) => void;
}) {
  const { download } = props;
  const inProgress = download.state === 'progressing' || download.state === 'paused';
  const canResume = download.state === 'paused' || download.state === 'interrupted';

  return (
    <article className={styles.item}>
      <div className={styles.filename} title={download.filename}>
        {download.filename}
      </div>
      <div className={styles.meta}>
        <span>{stateLabel(download)}</span>
        <span>
          {formatBytes(download.receivedBytes)}
          {download.totalBytes > 0 ? ` / ${formatBytes(download.totalBytes)}` : ''}
        </span>
      </div>

      {inProgress ? (
        <progress
          className={styles.progress}
          max={download.totalBytes > 0 ? download.totalBytes : 1}
          value={download.totalBytes > 0 ? download.receivedBytes : undefined}
        />
      ) : null}

      <div className={styles.actions}>
        {download.state === 'progressing' ? (
          <button
            type="button"
            className={styles.action}
            onClick={() => props.onPause(download.id)}
            aria-label="Pausar descarga"
            title="Pausar"
          >
            <PauseIcon size={14} />
          </button>
        ) : null}
        {canResume ? (
          <button
            type="button"
            className={styles.action}
            onClick={() => props.onResume(download.id)}
            aria-label="Reanudar descarga"
            title="Reanudar"
          >
            <PlayIcon size={14} />
          </button>
        ) : null}
        {inProgress ? (
          <button
            type="button"
            className={styles.action}
            onClick={() => props.onCancel(download.id)}
            aria-label="Cancelar descarga"
            title="Cancelar"
          >
            <TrashIcon size={14} />
          </button>
        ) : null}
        {download.state === 'completed' ? (
          <button
            type="button"
            className={styles.action}
            onClick={() => props.onOpen(download.id)}
            aria-label="Abrir archivo"
            title="Abrir archivo"
          >
            <DownloadIcon size={14} />
          </button>
        ) : null}
        {isFinished(download) && download.savePath ? (
          <button
            type="button"
            className={styles.action}
            onClick={() => props.onShowInFolder(download.id)}
            aria-label="Mostrar en la carpeta"
            title="Mostrar en la carpeta"
          >
            <FolderIcon size={14} />
          </button>
        ) : null}
      </div>
    </article>
  );
}

export function DownloadsPanel(props: DownloadsPanelProps) {
  const hasFinished = props.downloads.some(isFinished);

  return (
    <aside className={styles.panel} aria-label="Descargas">
      <header className={styles.header}>
        <h2 className={styles.title}>Descargas</h2>
        <button
          type="button"
          className={styles.iconButton}
          onClick={props.onClose}
          aria-label="Cerrar descargas"
          title="Cerrar"
        >
          <CloseIcon size={15} />
        </button>
      </header>

      <div className={styles.list}>
        {props.downloads.length === 0 ? (
          <p className={styles.empty}>No hay descargas todavía.</p>
        ) : (
          props.downloads.map((download) => (
            <DownloadRow
              key={download.id}
              download={download}
              onPause={props.onPause}
              onResume={props.onResume}
              onCancel={props.onCancel}
              onOpen={props.onOpen}
              onShowInFolder={props.onShowInFolder}
            />
          ))
        )}
      </div>

      {hasFinished ? (
        <footer className={styles.footer}>
          <button type="button" className={styles.clear} onClick={props.onClearFinished}>
            Borrar finalizadas
          </button>
        </footer>
      ) : null}
    </aside>
  );
}
