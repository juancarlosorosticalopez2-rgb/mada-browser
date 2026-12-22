import type { MadaApi } from '@shared';

declare global {
  interface Window {
    mada: MadaApi;
  }
}

export {};
