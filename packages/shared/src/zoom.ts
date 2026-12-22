import { DEFAULT_ZOOM_FACTOR, MAX_ZOOM_FACTOR, MIN_ZOOM_FACTOR } from './constants';

/** Niveles de zoom compartidos por Ajustes, los atajos y el menú nativo. */
export const ZOOM_LEVELS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;

/** Normaliza un factor al rango admitido; un valor no finito vuelve al 100 %. */
export function clampZoomFactor(factor: number): number {
  if (!Number.isFinite(factor)) return DEFAULT_ZOOM_FACTOR;
  return Math.min(Math.max(factor, MIN_ZOOM_FACTOR), MAX_ZOOM_FACTOR);
}

/** Siguiente nivel de zoom en la dirección indicada, sin salir de los límites. */
export function stepZoomFactor(current: number, direction: 1 | -1): number {
  const value = clampZoomFactor(current);
  if (direction > 0) {
    return ZOOM_LEVELS.find((level) => level > value + 0.001) ?? MAX_ZOOM_FACTOR;
  }
  for (let index = ZOOM_LEVELS.length - 1; index >= 0; index -= 1) {
    const level = ZOOM_LEVELS[index];
    if (level !== undefined && level < value - 0.001) return level;
  }
  return MIN_ZOOM_FACTOR;
}
