import { describe, expect, it } from 'vitest';
import type { Input } from 'electron';
import {
  handleBrowserShortcut,
  type BrowserShortcutContext,
} from '../../packages/browser-core/src/shortcuts';

interface Harness {
  calls: string[];
  context: BrowserShortcutContext;
  event: { preventDefault(): void; prevented: boolean };
}

function harness(): Harness {
  const calls: string[] = [];
  const context: BrowserShortcutContext = {
    back: () => calls.push('back'),
    forward: () => calls.push('forward'),
    reload: () => calls.push('reload'),
    forceReload: () => calls.push('forceReload'),
    stop: () => calls.push('stop'),
    toggleDevTools: () => calls.push('devtools'),
    focusAddressBar: () => calls.push('focusAddress'),
    openFind: () => calls.push('openFind'),
    newTab: () => calls.push('newTab'),
    closeTab: () => calls.push('closeTab'),
    reopenClosedTab: () => calls.push('reopen'),
    cycleTab: (offset) => calls.push(`cycle:${offset}`),
    moveTab: (offset) => calls.push(`move:${offset}`),
    activateTabAt: (index) => calls.push(`activate:${index}`),
    zoomIn: () => calls.push('zoomIn'),
    zoomOut: () => calls.push('zoomOut'),
    zoomReset: () => calls.push('zoomReset'),
  };
  const event = {
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  };
  return { calls, context, event };
}

function key(pressed: string, modifiers: Partial<Input> = {}): Input {
  return {
    type: 'keyDown',
    key: pressed,
    code: pressed,
    isAutoRepeat: false,
    isComposing: false,
    shift: false,
    control: false,
    alt: false,
    meta: false,
    location: 0,
    modifiers: [],
    ...modifiers,
  } as Input;
}

describe('handleBrowserShortcut', () => {
  it('no consume teclas normales', () => {
    const { calls, context, event } = harness();
    expect(handleBrowserShortcut(event, key('a'), context)).toBe(false);
    expect(calls).toEqual([]);
    expect(event.prevented).toBe(false);
  });

  it('ignora keyUp y auto-repetición', () => {
    const { calls, context } = harness();
    expect(handleBrowserShortcut(harness().event, key('r', { type: 'keyUp', control: true }), context)).toBe(false);
    expect(handleBrowserShortcut(harness().event, key('r', { control: true, isAutoRepeat: true }), context)).toBe(false);
    expect(calls).toEqual([]);
  });

  it('gestiona navegación', () => {
    const { calls, context, event } = harness();
    handleBrowserShortcut(event, key('l', { control: true }), context);
    handleBrowserShortcut(event, key('f', { control: true }), context);
    handleBrowserShortcut(event, key('r', { control: true }), context);
    handleBrowserShortcut(event, key('r', { control: true, shift: true }), context);
    handleBrowserShortcut(event, key('ArrowLeft', { alt: true }), context);
    handleBrowserShortcut(event, key('ArrowRight', { alt: true }), context);
    handleBrowserShortcut(event, key('Escape'), context);
    expect(calls).toEqual([
      'focusAddress',
      'openFind',
      'reload',
      'forceReload',
      'back',
      'forward',
      'stop',
    ]);
    expect(event.prevented).toBe(true);
  });

  it('gestiona pestañas', () => {
    const { calls, context, event } = harness();
    handleBrowserShortcut(event, key('t', { control: true }), context);
    handleBrowserShortcut(event, key('t', { control: true, shift: true }), context);
    handleBrowserShortcut(event, key('w', { control: true }), context);
    handleBrowserShortcut(event, key('Tab', { control: true }), context);
    handleBrowserShortcut(event, key('Tab', { control: true, shift: true }), context);
    handleBrowserShortcut(event, key('PageDown', { control: true }), context);
    handleBrowserShortcut(event, key('PageUp', { control: true, shift: true }), context);
    handleBrowserShortcut(event, key('3', { control: true }), context);
    expect(calls).toEqual([
      'newTab',
      'reopen',
      'closeTab',
      'cycle:1',
      'cycle:-1',
      'cycle:1',
      'move:-1',
      'activate:2',
    ]);
  });

  it('gestiona el zoom con los límites compartidos', () => {
    const { calls, context, event } = harness();
    handleBrowserShortcut(event, key('+', { control: true }), context);
    handleBrowserShortcut(event, key('=', { control: true }), context);
    handleBrowserShortcut(event, key('-', { control: true }), context);
    handleBrowserShortcut(event, key('0', { control: true }), context);
    expect(calls).toEqual(['zoomIn', 'zoomIn', 'zoomOut', 'zoomReset']);
    expect(event.prevented).toBe(true);
  });

  it('gestiona herramientas de desarrollo', () => {
    const { calls, context, event } = harness();
    handleBrowserShortcut(event, key('F12'), context);
    handleBrowserShortcut(event, key('i', { control: true, shift: true }), context);
    expect(calls).toEqual(['devtools', 'devtools']);
  });
});
