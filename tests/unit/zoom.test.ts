import { describe, expect, it } from 'vitest';
import { MAX_ZOOM_FACTOR, MIN_ZOOM_FACTOR, ZOOM_LEVELS, clampZoomFactor, stepZoomFactor } from '@shared';

describe('zoom compartido', () => {
  it('normaliza al rango 0.5–2.0', () => {
    expect(clampZoomFactor(Number.NaN)).toBe(1);
    expect(clampZoomFactor(0.1)).toBe(MIN_ZOOM_FACTOR);
    expect(clampZoomFactor(3)).toBe(MAX_ZOOM_FACTOR);
    expect(clampZoomFactor(1.25)).toBe(1.25);
  });

  it('recorre los niveles sin salir de los límites', () => {
    expect(stepZoomFactor(1, 1)).toBe(1.1);
    expect(stepZoomFactor(1, -1)).toBe(0.9);
    expect(stepZoomFactor(MAX_ZOOM_FACTOR, 1)).toBe(MAX_ZOOM_FACTOR);
    expect(stepZoomFactor(MIN_ZOOM_FACTOR, -1)).toBe(MIN_ZOOM_FACTOR);
    expect([...ZOOM_LEVELS]).toEqual([...ZOOM_LEVELS].sort((a, b) => a - b));
  });

  it('avanza desde un factor intermedio guardado', () => {
    expect(stepZoomFactor(0.73, 1)).toBe(0.8);
    expect(stepZoomFactor(0.73, -1)).toBe(0.67);
  });
});
