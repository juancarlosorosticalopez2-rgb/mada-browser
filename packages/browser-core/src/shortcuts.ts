import type { Input } from 'electron';

export interface BrowserShortcutContext {
  back(): void;
  forward(): void;
  reload(): void;
  forceReload(): void;
  stop(): void;
  toggleDevTools(): void;
  focusAddressBar(): void;
  openFind(): void;
  newTab(): void;
  closeTab(): void;
  reopenClosedTab(): void;
  cycleTab(offset: number): void;
  moveTab(offset: number): void;
  activateTabAt(index: number): void;
  zoomIn(): void;
  zoomOut(): void;
  zoomReset(): void;
}

export type ZoomAction = 'in' | 'out' | 'reset';

interface ShortcutEvent {
  preventDefault(): void;
}

/**
 * Atajos comunes a la interfaz y al contenido web. Se instala sobre
 * `before-input-event` de cada WebContents para que funcionen con independencia
 * de qué superficie tenga el foco. Devuelve true si consumió la tecla.
 */
export function handleBrowserShortcut(
  event: ShortcutEvent,
  input: Input,
  context: BrowserShortcutContext,
): boolean {
  if (input.type !== 'keyDown' || input.isAutoRepeat) return false;

  const key = input.key.toLowerCase();
  const primary = input.control || input.meta;

  const run = (action: () => void): true => {
    event.preventDefault();
    action();
    return true;
  };

  if (primary && key === 'l') return run(context.focusAddressBar);
  if (primary && key === 'f') return run(context.openFind);
  if (primary && key === 'r') return run(input.shift ? context.forceReload : context.reload);
  if (key === 'f5') return run(input.shift ? context.forceReload : context.reload);

  if (primary && key === 't') return run(input.shift ? context.reopenClosedTab : context.newTab);
  if (primary && key === 'w') return run(context.closeTab);
  if (primary && key === 'tab') return run(() => context.cycleTab(input.shift ? -1 : 1));
  if (primary && key === 'pagedown') {
    return run(() => (input.shift ? context.moveTab(1) : context.cycleTab(1)));
  }
  if (primary && key === 'pageup') {
    return run(() => (input.shift ? context.moveTab(-1) : context.cycleTab(-1)));
  }
  if (primary && /^[1-9]$/.test(key)) {
    const index = Number(key) - 1;
    return run(() => context.activateTabAt(index));
  }

  if (primary && (key === '+' || key === '=')) return run(context.zoomIn);
  if (primary && key === '-') return run(context.zoomOut);
  if (primary && key === '0') return run(context.zoomReset);

  if (input.alt && key === 'arrowleft') return run(context.back);
  if (input.alt && key === 'arrowright') return run(context.forward);

  if (key === 'escape') return run(context.stop);
  if (key === 'f12') return run(context.toggleDevTools);
  if (primary && input.shift && key === 'i') return run(context.toggleDevTools);

  return false;
}
