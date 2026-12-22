import React from 'react';
import { createRoot } from 'react-dom/client';
import { SIDE_PANEL_WIDTH, TAB_STRIP_HEIGHT, TOOLBAR_HEIGHT } from '@shared';
import { App } from './App';
import './styles/global.css';

const root = document.documentElement;
root.style.setProperty('--toolbar-height', `${TOOLBAR_HEIGHT}px`);
root.style.setProperty('--tab-strip-height', `${TAB_STRIP_HEIGHT}px`);
root.style.setProperty('--side-panel-width', `${SIDE_PANEL_WIDTH}px`);

const container = document.getElementById('root');
if (!container) {
  throw new Error('No se encontró el contenedor raíz');
}

createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
