import { useState } from 'react';
import type { TabSummary } from '@shared';
import { AlertTriangleIcon, CloseIcon, GlobeIcon, PlusIcon } from './icons';
import styles from './TabStrip.module.css';

interface TabStripProps {
  tabs: TabSummary[];
  activeTabId: string | null;
  isPrivate: boolean;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onNewTab: () => void;
  onMove: (id: string, index: number) => void;
}

export function TabStrip(props: TabStripProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const resetDrag = (): void => {
    setDraggingId(null);
    setDropIndex(null);
  };

  return (
    <div className={styles.strip}>
      <div className={styles.tabs} role="tablist" aria-label="Pestañas">
        {props.tabs.map((tab, index) => (
          <div
            key={tab.id}
            role="tab"
            aria-selected={tab.id === props.activeTabId}
            tabIndex={0}
            data-tab-id={tab.id}
            data-active={tab.id === props.activeTabId}
            data-drop-target={dropIndex === index}
            className={styles.tab}
            draggable
            onClick={() => props.onActivate(tab.id)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                props.onActivate(tab.id);
              }
            }}
            onAuxClick={(event) => {
              if (event.button === 1) {
                event.preventDefault();
                props.onClose(tab.id);
              }
            }}
            onDragStart={(event) => {
              setDraggingId(tab.id);
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', tab.id);
            }}
            onDragOver={(event) => {
              if (!draggingId) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              setDropIndex(index);
            }}
            onDragLeave={() => {
              setDropIndex((current) => (current === index ? null : current));
            }}
            onDrop={(event) => {
              event.preventDefault();
              const id = event.dataTransfer.getData('text/plain') || draggingId;
              if (id) props.onMove(id, index);
              resetDrag();
            }}
            onDragEnd={resetDrag}
          >
            <span className={styles.tabIcon} aria-hidden="true">
              {tab.isLoading ? (
                <span className={styles.spinner} />
              ) : tab.hasError ? (
                <AlertTriangleIcon size={13} />
              ) : (
                <GlobeIcon size={13} />
              )}
            </span>
            <span className={styles.tabTitle} title={tab.title}>
              {tab.title}
            </span>
            <button
              type="button"
              className={styles.close}
              onClick={(event) => {
                event.stopPropagation();
                props.onClose(tab.id);
              }}
              aria-label={`Cerrar ${tab.title}`}
              title="Cerrar pestaña"
            >
              <CloseIcon size={12} />
            </button>
          </div>
        ))}
      </div>
      {props.isPrivate ? (
        <span className={styles.privateBadge} title="Ventana privada">
          Privado
        </span>
      ) : null}
      <button
        type="button"
        className={styles.newTab}
        onClick={props.onNewTab}
        aria-label="Nueva pestaña"
        title="Nueva pestaña (Ctrl+T)"
      >
        <PlusIcon size={16} />
      </button>
    </div>
  );
}
