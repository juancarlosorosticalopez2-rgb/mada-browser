import { BrowserWindow, session, type Session, type WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, renameSync, statSync } from 'node:fs';
import {
  DownloadManager,
  SESSION_VERSION,
  SessionRepository,
  sanitizeSessionSnapshot,
  type SessionSnapshot,
  type SessionWindowSnapshot,
  type ZoomAction,
} from '@browser-core';
import { DEFAULT_ZOOM_FACTOR, clampZoomFactor, stepZoomFactor } from '@shared';
import type { HistoryManager } from '@history';
import type { SettingsManager } from '@settings';
import type { PermissionManager, TrackerBlocker } from '@privacy';
import { MainWindow } from './window';
import { configureBrowsingSession } from './security';

const MAX_SESSION_FILE_BYTES = 1_000_000;
const PERSIST_DEBOUNCE_MS = 800;

export interface WindowServices {
  browsingSession: Session;
  downloads: DownloadManager;
  history: HistoryManager;
  settings: SettingsManager;
  permissionManager: PermissionManager;
  trackerBlocker: TrackerBlocker;
}

/**
 * Dueña de todas las ventanas. La sesión de pestañas se guarda en SQLite
 * (una base de datos por perfil).
 */
export class WindowManager {
  private readonly windows = new Set<MainWindow>();
  private saveTimer: NodeJS.Timeout | null = null;
  private quitting = false;

  constructor(
    private readonly services: WindowServices,
    private readonly sessions: SessionRepository,
  ) {}

  count(): number {
    return this.windows.size;
  }

  createWindow(snapshot?: SessionWindowSnapshot): MainWindow {
    this.quitting = false;
    const main = new MainWindow({
      ...this.services,
      initialSession: snapshot,
      onZoom: (action) => this.handleZoom(action),
      onStateChanged: () => this.schedulePersist(),
    });
    this.windows.add(main);

    main.window.on('close', () => this.persistNow());
    main.window.on('closed', () => {
      this.windows.delete(main);
      if (!this.quitting) this.persistNow();
    });

    return main;
  }

  /**
   * Ventana privada: sesión en memoria (sin partición persistente), sin
   * historial y sin restauración de pestañas al cerrar.
   */
  createPrivateWindow(): MainWindow {
    const privateSession = session.fromPartition(`private-${randomUUID()}`);
    configureBrowsingSession(privateSession, this.services.permissionManager, {
      persistPermissions: false,
    });
    this.services.trackerBlocker.attach(privateSession);

    const main = new MainWindow({
      ...this.services,
      browsingSession: privateSession,
      isPrivate: true,
      onZoom: (action) => this.handleZoom(action),
      onStateChanged: () => undefined,
    });
    this.windows.add(main);
    main.window.on('closed', () => {
      this.windows.delete(main);
    });
    return main;
  }

  restore(): void {
    const snapshot = this.sessions.load();
    if (snapshot) {
      for (const windowSnapshot of snapshot.windows) this.createWindow(windowSnapshot);
      return;
    }
    this.createWindow();
  }

  fromWebContents(contents: WebContents): MainWindow | null {
    for (const main of this.windows) {
      if (main.window.webContents === contents) return main;
    }
    return null;
  }

  getFocused(): MainWindow | null {
    const focused = BrowserWindow.getFocusedWindow();
    if (focused) {
      for (const main of this.windows) {
        if (main.window === focused) return main;
      }
    }
    return [...this.windows].pop() ?? null;
  }

  focusLastOrCreate(): void {
    const last = [...this.windows].pop();
    if (last) last.focus();
    else this.createWindow();
  }

  /** Aplica un factor de zoom a todas las ventanas abiertas. */
  applyZoomFactor(factor: number): void {
    for (const main of this.windows) main.setZoomFactor(factor);
  }

  getZoomFactor(): number {
    return this.services.settings.getZoomFactor();
  }

  /**
   * Ruta única de zoom para IPC, menú y atajos: normaliza el factor, lo
   * persiste y lo aplica a todas las ventanas (que reemiten su estado).
   */
  setZoomFactor(factor: number): number {
    const next = clampZoomFactor(factor);
    this.services.settings.setZoomFactor(next);
    this.applyZoomFactor(next);
    return next;
  }

  zoomIn(): number {
    return this.setZoomFactor(stepZoomFactor(this.getZoomFactor(), 1));
  }

  zoomOut(): number {
    return this.setZoomFactor(stepZoomFactor(this.getZoomFactor(), -1));
  }

  resetZoom(): number {
    return this.setZoomFactor(DEFAULT_ZOOM_FACTOR);
  }

  private handleZoom(action: ZoomAction): void {
    if (action === 'in') this.zoomIn();
    else if (action === 'out') this.zoomOut();
    else this.resetZoom();
  }

  flush(): void {
    this.quitting = true;
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.persistNow();
  }

  private schedulePersist(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.persistNow();
    }, PERSIST_DEBOUNCE_MS);
    this.saveTimer.unref();
  }

  private persistNow(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    // Al cerrar la última ventana no se sobrescribe la sesión anterior.
    if (this.windows.size === 0) return;

    const persistableWindows = [...this.windows].filter((main) => !main.isPrivate);
    if (persistableWindows.length === 0) return;

    const snapshot: SessionSnapshot = {
      version: SESSION_VERSION,
      windows: persistableWindows.map((main) => main.toSessionSnapshot()),
    };

    try {
      this.sessions.save(snapshot);
    } catch (error) {
      console.error('[sesión] No se pudo guardar la sesión:', error);
    }
  }
}

/**
 * Importa una sola vez la sesión JSON de la fase 2 al almacén SQLite.
 * El archivo original se conserva renombrado para auditoría.
 */
export function importLegacySession(repository: SessionRepository, legacyPath: string): boolean {
  try {
    if (!repository.isEmpty()) return false;
    if (!existsSync(legacyPath) || statSync(legacyPath).size > MAX_SESSION_FILE_BYTES) return false;
    const parsed: unknown = JSON.parse(readFileSync(legacyPath, 'utf8'));
    const snapshot = sanitizeSessionSnapshot(parsed);
    if (!snapshot) return false;
    repository.save(snapshot);
    renameSync(legacyPath, `${legacyPath}.migrated`);
    return true;
  } catch {
    return false;
  }
}
