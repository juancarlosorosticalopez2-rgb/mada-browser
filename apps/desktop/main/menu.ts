import { app, Menu, type MenuItemConstructorOptions } from 'electron';
import { APP_NAME } from '@shared';
import { openExternalSafely } from '@browser-core';
import type { WindowManager } from './window-manager';

/**
 * Menú nativo. Los aceleradores de navegación y pestañas se gestionan en
 * `handleBrowserShortcut` (main), por lo que el menú evita duplicarlos.
 */
export function installAppMenu(windows: WindowManager): void {
  const isMac = process.platform === 'darwin';

  const focused = () => windows.getFocused();
  const activeTab = () => focused()?.tabs.getActiveTab() ?? null;
  const activeTabId = () => focused()?.getState().activeTabId ?? null;

  // Los atajos de zoom los gestiona handleBrowserShortcut. En Linux/Windows el
  // acelerador del menú sólo se muestra; en macOS no se declara para no
  // registrar dos veces la misma combinación.
  const zoomAccelerator = (accelerator: string) =>
    isMac ? {} : { accelerator, registerAccelerator: false };

  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'Archivo',
      submenu: [
        {
          id: 'menu-new-window',
          label: 'Nueva ventana',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            windows.createWindow().focus();
          },
        },
        {
          id: 'menu-new-private-window',
          label: 'Nueva ventana privada',
          accelerator: 'CmdOrCtrl+Shift+N',
          click: () => {
            windows.createPrivateWindow().focus();
          },
        },
        { type: 'separator' },
        {
          label: 'Paneles',
          submenu: [
            { label: 'Descargas', click: () => focused()?.toggleSidePanel('downloads') },
            { label: 'Historial', click: () => focused()?.toggleSidePanel('history') },
            { label: 'Marcadores', click: () => focused()?.toggleSidePanel('bookmarks') },
            { label: 'Biblioteca', click: () => focused()?.toggleSidePanel('library') },
            { label: 'Ajustes', click: () => focused()?.toggleSidePanel('settings') },
          ],
        },
        { type: 'separator' },
        ...(isMac
          ? []
          : [{ role: 'quit' as const, label: 'Salir' }]),
      ],
    },
    {
      label: 'Edición',
      submenu: [
        { role: 'undo', label: 'Deshacer' },
        { role: 'redo', label: 'Rehacer' },
        { type: 'separator' },
        { role: 'cut', label: 'Cortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Pegar' },
        { role: 'selectAll', label: 'Seleccionar todo' },
      ],
    },
    {
      label: 'Navegación',
      submenu: [
        { label: 'Atrás', click: () => activeTab()?.back() },
        { label: 'Adelante', click: () => activeTab()?.forward() },
        { type: 'separator' },
        { label: 'Recargar', click: () => activeTab()?.reload() },
        { label: 'Forzar recarga', click: () => activeTab()?.forceReload() },
        { label: 'Detener', click: () => activeTab()?.stop() },
        { type: 'separator' },
        { label: 'Inicio', click: () => activeTab()?.home() },
        { label: 'Enfocar barra de direcciones', click: () => focused()?.focusAddressBar() },
        {
          label: 'Abrir la dirección actual en el navegador del sistema',
          click: () => openExternalSafely(activeTab()?.getState().url ?? ''),
        },
        { type: 'separator' },
        {
          label: 'Herramientas de desarrollo de la página',
          click: () => activeTab()?.toggleDevTools(),
        },
      ],
    },
    {
      label: 'Pestañas',
      submenu: [
        { label: 'Nueva pestaña', click: () => focused()?.tabs.newTab() },
        {
          label: 'Duplicar pestaña',
          click: () => {
            const id = activeTabId();
            if (id) focused()?.tabs.duplicateTab(id);
          },
        },
        {
          label: 'Cerrar pestaña',
          click: () => {
            const id = activeTabId();
            if (id) focused()?.tabs.closeTab(id);
          },
        },
        { label: 'Reabrir pestaña cerrada', click: () => focused()?.tabs.reopenClosedTab() },
        { type: 'separator' },
        { label: 'Pestaña siguiente', click: () => focused()?.tabs.cycleTab(1) },
        { label: 'Pestaña anterior', click: () => focused()?.tabs.cycleTab(-1) },
        { label: 'Mover pestaña a la izquierda', click: () => focused()?.tabs.moveTab(-1) },
        { label: 'Mover pestaña a la derecha', click: () => focused()?.tabs.moveTab(1) },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        {
          label: 'Acercar',
          ...zoomAccelerator('CmdOrCtrl+Plus'),
          click: () => windows.zoomIn(),
        },
        {
          label: 'Alejar',
          ...zoomAccelerator('CmdOrCtrl+-'),
          click: () => windows.zoomOut(),
        },
        {
          label: 'Zoom normal',
          ...zoomAccelerator('CmdOrCtrl+0'),
          click: () => windows.resetZoom(),
        },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Pantalla completa' },
        { type: 'separator' },
        {
          label: 'Herramientas de desarrollo de la interfaz',
          click: () => focused()?.window.webContents.toggleDevTools(),
        },
      ],
    },
    {
      label: 'Ventana',
      submenu: [
        { role: 'minimize', label: 'Minimizar' },
        ...(isMac ? [{ role: 'zoom' as const, label: 'Zoom' }] : []),
      ],
    },
    {
      role: 'help',
      label: 'Ayuda',
      submenu: [{ label: `Acerca de ${APP_NAME}`, click: () => app.showAboutPanel() }],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
