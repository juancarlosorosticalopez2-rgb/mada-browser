import { app, shell } from 'electron';
import type { DownloadItem, Session } from 'electron';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { DownloadRecord, DownloadState } from '@shared';

type Listener = (downloads: DownloadRecord[]) => void;

interface TrackedDownload {
  record: DownloadRecord;
  item: DownloadItem;
}

const EMIT_INTERVAL_MS = 200;

function safeFilename(filename: string): string {
  const base = path.basename(filename).replace(/[\\/:\0]/g, '_').trim();
  if (!base || base === '.' || base === '..') return 'descarga';
  return base;
}

function uniquePath(directory: string, filename: string): string {
  mkdirSync(directory, { recursive: true });
  const name = safeFilename(filename);
  const extension = path.extname(name);
  const stem = name.slice(0, name.length - extension.length);
  let candidate = path.join(directory, name);
  let counter = 1;
  while (existsSync(candidate)) {
    candidate = path.join(directory, `${stem} (${counter})${extension}`);
    counter += 1;
  }
  return candidate;
}

/**
 * Gestiona las descargas de la sesión de navegación. Los archivos sólo se
 * escriben en la ruta elegida por el usuario (o en MADA_DOWNLOAD_DIR, usado
 * por las pruebas automatizadas).
 */
export class DownloadManager {
  private readonly downloads = new Map<string, TrackedDownload>();
  private readonly listeners = new Set<Listener>();
  private emitTimer: NodeJS.Timeout | null = null;

  attach(session: Session): void {
    session.on('will-download', (_event, item) => this.track(item));
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getAll(): DownloadRecord[] {
    return [...this.downloads.values()]
      .map(({ record }) => ({ ...record }))
      .sort((a, b) => b.startedAt - a.startedAt);
  }

  pause(id: string): void {
    const tracked = this.downloads.get(id);
    if (!tracked || tracked.record.state !== 'progressing') return;
    tracked.item.pause();
    tracked.record = { ...tracked.record, state: 'paused' };
    this.flushEmit();
  }

  resume(id: string): void {
    const tracked = this.downloads.get(id);
    if (!tracked) return;
    const canResume =
      tracked.record.state === 'paused' ||
      (tracked.record.state === 'interrupted' && tracked.item.canResume());
    if (!canResume) return;
    tracked.item.resume();
    tracked.record = { ...tracked.record, state: 'progressing' };
    this.flushEmit();
  }

  cancel(id: string): void {
    const tracked = this.downloads.get(id);
    if (!tracked || this.isFinished(tracked.record.state)) return;
    tracked.item.cancel();
  }

  open(id: string): void {
    const tracked = this.downloads.get(id);
    if (!tracked || tracked.record.state !== 'completed') return;
    const filePath = tracked.record.savePath;
    if (!filePath || !existsSync(filePath)) return;
    void shell.openPath(filePath);
  }

  showInFolder(id: string): void {
    const tracked = this.downloads.get(id);
    const filePath = tracked?.record.savePath;
    if (!filePath) return;
    shell.showItemInFolder(filePath);
  }

  clearFinished(): void {
    for (const [id, tracked] of this.downloads) {
      if (this.isFinished(tracked.record.state)) this.downloads.delete(id);
    }
    this.flushEmit();
  }

  private track(item: DownloadItem): void {
    const forcedDirectory = process.env.MADA_DOWNLOAD_DIR;
    if (forcedDirectory) {
      item.setSavePath(uniquePath(forcedDirectory, item.getFilename()));
    } else {
      item.setSaveDialogOptions({
        title: 'Guardar archivo',
        defaultPath: path.join(app.getPath('downloads'), safeFilename(item.getFilename())),
      });
    }

    const id = randomUUID();
    const record: DownloadRecord = {
      id,
      filename: safeFilename(item.getFilename()),
      url: item.getURL(),
      state: item.isPaused() ? 'paused' : 'progressing',
      receivedBytes: item.getReceivedBytes(),
      totalBytes: item.getTotalBytes(),
      savePath: item.getSavePath(),
      startedAt: item.getStartTime() * 1_000,
    };
    this.downloads.set(id, { record, item });

    item.on('updated', (_event, state) => this.update(id, state));
    item.on('done', (_event, state) => {
      this.update(id, state);
      this.flushEmit();
    });

    this.scheduleEmit();
  }

  private update(id: string, state: DownloadState): void {
    const tracked = this.downloads.get(id);
    if (!tracked) return;
    const { item } = tracked;
    tracked.record = {
      ...tracked.record,
      state: state === 'progressing' && item.isPaused() ? 'paused' : state,
      receivedBytes: item.getReceivedBytes(),
      totalBytes: item.getTotalBytes(),
      savePath: item.getSavePath() || tracked.record.savePath,
    };
    this.scheduleEmit();
  }

  private isFinished(state: DownloadState): boolean {
    return state === 'completed' || state === 'cancelled' || state === 'interrupted';
  }

  private scheduleEmit(): void {
    if (this.emitTimer) return;
    this.emitTimer = setTimeout(() => {
      this.emitTimer = null;
      this.emit();
    }, EMIT_INTERVAL_MS);
    this.emitTimer.unref();
  }

  private flushEmit(): void {
    if (this.emitTimer) {
      clearTimeout(this.emitTimer);
      this.emitTimer = null;
    }
    this.emit();
  }

  private emit(): void {
    const snapshot = this.getAll();
    for (const listener of this.listeners) listener(snapshot);
  }
}
